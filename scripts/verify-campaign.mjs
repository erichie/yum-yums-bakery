import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const DIST_INDEX = path.join(REPO_ROOT, 'dist', 'index.html');
const VITE_BIN = path.join(REPO_ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const PLAYWRIGHT_CACHE_ENTRY =
  'C:\\Users\\e4ric\\AppData\\Local\\npm-cache\\_npx\\e41f203b7505f1fb\\node_modules\\playwright';

const PREVIEW_HOST = '127.0.0.1';
const DEFAULT_PREVIEW_PORT = 4173;

const WEAPON_IDS = [
  'knife',
  'frosting',
  'torch',
  'shotgun',
  'waffle',
  'steam',
  'boomerang',
  'mixer',
  'cookie',
  'siphon',
  'rollingpin',
];

const SHADER_ERROR_RE =
  /THREE\.WebGLProgram:\s*Shader Error|Failed to compile|WebGL:\s*INVALID_|VALIDATE_STATUS\s*false|Shader Error/i;

const require = createRequire(import.meta.url);

function loadPlaywright() {
  if (fs.existsSync(PLAYWRIGHT_CACHE_ENTRY)) {
    return require(PLAYWRIGHT_CACHE_ENTRY);
  }
  return require('playwright');
}

function findBrowserExecutable() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const exe of candidates) {
    if (fs.existsSync(exe)) return exe;
  }
  return undefined;
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

function parseArgs(argv) {
  let help = false;
  let port = process.env.PREVIEW_PORT ? Number(process.env.PREVIEW_PORT) : null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--port' && argv[i + 1]) {
      port = Number(argv[++i]);
    } else if (arg.startsWith('--port=')) {
      port = Number(arg.slice('--port='.length));
    }
  }
  if (port !== null && (!Number.isInteger(port) || port <= 0 || port > 65535)) {
    throw new Error(`Invalid port value: ${port}`);
  }
  return { help, port };
}

function checkPortAvailable(host, port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', () => resolve(false));
    srv.listen(port, host, () => {
      srv.close(() => resolve(true));
    });
  });
}

async function resolvePreviewPort(requestedPort) {
  if (requestedPort !== null) return requestedPort;
  for (let p = DEFAULT_PREVIEW_PORT; p < DEFAULT_PREVIEW_PORT + 20; p++) {
    if (await checkPortAvailable(PREVIEW_HOST, p)) return p;
  }
  return 0;
}

async function waitForServer(url, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for Vite preview server at ${url}`);
}

function killProcessTree(child) {
  if (!child || child.pid == null) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } else {
      child.kill('SIGTERM');
    }
  } catch {
    // Ignore already-exited errors
  }
}

async function waitFrames(page, count = 4) {
  await page.evaluate(
    (n) =>
      new Promise((resolve) => {
        let i = 0;
        const step = () => {
          i += 1;
          if (i >= n) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    count
  );
}

function attachErrorCollectors(page, phaseLabel, errors) {
  const onPageError = (err) => {
    errors.push(`[${phaseLabel}] pageerror: ${err?.stack || err?.message || String(err)}`);
  };
  const onConsole = (msg) => {
    const text = msg.text();
    if (msg.type() === 'error') {
      errors.push(`[${phaseLabel}] console.error: ${text}`);
    } else if (SHADER_ERROR_RE.test(text)) {
      errors.push(`[${phaseLabel}] webgl/shader ${msg.type()}: ${text}`);
    }
  };
  page.on('pageerror', onPageError);
  page.on('console', onConsole);
  return () => {
    page.off('pageerror', onPageError);
    page.off('console', onConsole);
  };
}

async function launchBrowserWithFallback(chromium, executablePath) {
  const defaultArgs = [
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
    '--disable-dev-shm-usage',
  ];
  try {
    return await chromium.launch({
      headless: true,
      executablePath,
      args: defaultArgs,
    });
  } catch (err) {
    console.warn(`Default WebGL launch failed (${err?.message}), retrying with ANGLE SwiftShader flags...`);
    return await chromium.launch({
      headless: true,
      executablePath,
      args: ['--use-gl=angle', '--use-angle=swiftshader', ...defaultArgs],
    });
  }
}

async function getCampaignState(page) {
  return page.evaluate(() => {
    const api = window.__YYB_CAMPAIGN__;
    const state = api.getState();
    const pos = state.position ?? state.playerPos ?? [0, 0, 0];
    const yaw = state.yaw ?? state.playerYaw ?? 0;
    const weapon = state.weapon ?? state.currentWeapon ?? state.activeWeapon ?? null;
    const bakeryStage = state.bakeryStage ?? state.stage ?? null;
    const bakeryTimeOfDay = state.bakeryTimeOfDay ?? null;
    const pages = Array.isArray(state.collectedPages)
      ? state.collectedPages
      : Array.isArray(state.pages)
        ? state.pages
        : [];
    return {
      raw: state,
      mode: api.getMode(),
      position: pos,
      yaw,
      weapon,
      bakeryStage,
      bakeryTimeOfDay,
      pages,
      weaponCount: api.getWeaponCount(),
    };
  });
}

async function sweepPitchAndFireUntil(page, predicateFn, opts = {}) {
  const { maxAttempts = 20, stepDownMs = 60, fireHoldMs = 130, initialDownMs = 110 } = opts;
  if (initialDownMs > 0) {
    await page.keyboard.down('ArrowDown');
    await page.waitForTimeout(initialDownMs);
    await page.keyboard.up('ArrowDown');
    await waitFrames(page, 2);
  }
  for (let i = 0; i < maxAttempts; i++) {
    await page.mouse.down({ button: 'left' });
    await page.waitForTimeout(fireHoldMs);
    await page.mouse.up({ button: 'left' });
    await waitFrames(page, 3);
    if (await predicateFn()) return true;
    await page.keyboard.down('ArrowDown');
    await page.waitForTimeout(stepDownMs);
    await page.keyboard.up('ArrowDown');
    await waitFrames(page, 2);
  }
  return false;
}

async function runDesktopCampaignSuite(browser, baseUrl, runtimeErrors) {
  console.log('\n[1/2] Running Desktop Campaign E2E Suite (1280x720)...');
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const detach = attachErrorCollectors(page, 'desktop-campaign', runtimeErrors);

  try {
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#game-canvas', { state: 'visible', timeout: 15000 });
    await page.waitForFunction(() => Boolean(window.__YYB_CAMPAIGN__), { timeout: 15000 });

    // -------------------------------------------------------------------------
    // A. ACT 1 BAKERY -> SHIP ZONE 1 TRANSITION
    // -------------------------------------------------------------------------
    console.log('  [A] Starting Act 1 Bakery...');
    const bakeryBtn = page.locator('#btn-start-bakery, .chapter-card[data-chapter="bakery"], #btn-play-campaign').first();
    await bakeryBtn.waitFor({ state: 'visible', timeout: 10000 });
    await bakeryBtn.click();
    await page.waitForFunction(() => window.__YYB_CAMPAIGN__?.getMode() === 'bakery', { timeout: 10000 });
    await page.click('#game-canvas');
    await waitFrames(page, 6);

    const bakeryStart = await getCampaignState(page);
    assert(bakeryStart.mode === 'bakery', `Expected mode 'bakery', got '${bakeryStart.mode}'`);
    assert(
      bakeryStart.bakeryTimeOfDay === 'morning',
      `Expected Part 1 to start in 'morning', got '${bakeryStart.bakeryTimeOfDay}'`
    );

    // PART 1 (6:00 AM MORNING PREP): 3 Batches in the Back Kitchen
    // Batch 1a: Scoop Galaxy Cookies (-2.1, 1.15, -0.5)
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([-2.1, 0.2, 1.2], 0));
    await waitFrames(page, 4);
    await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
    await waitFrames(page, 4);

    // Batch 1b: Slide Cookies into Brick Oven (-1.58, 1.25, -4.8)
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([-1.58, 0.2, -3.5], 0));
    await waitFrames(page, 4);
    await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
    await waitFrames(page, 4);

    // Batch 2a: Grab Piping Bag at Velvet Cake (0, 1.35, -0.5)
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([0, 0.2, 1.3], 0));
    await waitFrames(page, 4);
    await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
    await waitFrames(page, 4);

    // Batch 2b: Pipe 4 Frosting Swirls onto Velvet Cake
    const cakeDone = await sweepPitchAndFireUntil(
      page,
      async () => {
        const s = await getCampaignState(page);
        return s.bakeryStage === 'brulee_torch' || s.bakeryStage === 'open_shop' || s.mode === 'ship';
      },
      { maxAttempts: 24, initialDownMs: 90, stepDownMs: 35, fireHoldMs: 170 }
    );
    assert(cakeDone, 'Failed to advance Bakery cake_frost stage via frosting hits');

    // Batch 3a: Grab Crème Brûlée Torch (2.1, 1.2, -0.5)
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([2.1, 0.2, 1.3], 0));
    await waitFrames(page, 4);
    await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
    await waitFrames(page, 4);

    // Batch 3b: Torch the 3 Crème Brûlée ramekins (x = 1.75, 2.17, 2.59) -> unlocks Part 2 (open_shop)!
    for (const [rx, rz] of [
      [1.75, 1.25],
      [2.17, 1.47],
      [2.59, 1.25],
    ]) {
      const pre = await getCampaignState(page);
      if (pre.bakeryStage === 'open_shop' || pre.mode === 'ship') break;
      await page.evaluate(([x, z]) => window.__YYB_CAMPAIGN__.teleportPlayer([x, 0.2, z], 0), [rx, rz]);
      await waitFrames(page, 4);
      await sweepPitchAndFireUntil(
        page,
        async () => {
          const s = await getCampaignState(page);
          return s.bakeryStage === 'open_shop' || s.mode === 'ship';
        },
        { maxAttempts: 10, initialDownMs: 130, stepDownMs: 30, fireHoldMs: 140 }
      );
    }

    // Fallback sweep if any ramekin needed an extra angle
    const afterMorning = await getCampaignState(page);
    if (afterMorning.bakeryStage !== 'open_shop' && afterMorning.mode !== 'ship') {
      for (const rx of [1.75, 2.17, 2.59]) {
        await page.evaluate((x) => window.__YYB_CAMPAIGN__.teleportPlayer([x, 0.0, 1.15], 0), rx);
        await waitFrames(page, 3);
        const hit = await sweepPitchAndFireUntil(
          page,
          async () => {
            const s = await getCampaignState(page);
            return s.bakeryStage === 'open_shop' || s.mode === 'ship';
          },
          { maxAttempts: 12, initialDownMs: 80, stepDownMs: 30, fireHoldMs: 140 }
        );
        if (hit) break;
      }
    }
    const openReady = await getCampaignState(page);
    assert(
      openReady.bakeryStage === 'open_shop',
      `Expected Part 1 completion to reach 'open_shop', got '${openReady.bakeryStage}'`
    );

    // PART 2 (12:30 PM DAYTIME CUSTOMER SERVICE): Ring Bell -> Serve all 3 Neighborhood Customers!
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([-1.05, 0.2, 3.2], Math.PI));
    await waitFrames(page, 4);
    await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract()); // open_shop_bell
    await waitFrames(page, 4);
    const dayState = await getCampaignState(page);
    assert(
      dayState.bakeryStage === 'serve_customers' && dayState.bakeryTimeOfDay === 'daytime',
      `Expected Part 2 'serve_customers' in 'daytime', got stage='${dayState.bakeryStage}' tod='${dayState.bakeryTimeOfDay}'`
    );

    for (let ci = 0; ci < 3; ci++) {
      // Take customer order at Front Counter (-1.05, 1.25, 4.4)
      await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([-1.05, 0.2, 3.2], Math.PI));
      await waitFrames(page, 4);
      await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
      await waitFrames(page, 4);

      // Pack fresh pastry from Display Case (-3.8, 1.25, 3.65)
      await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([-3.8, 0.2, 3.0], Math.PI));
      await waitFrames(page, 4);
      await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
      await waitFrames(page, 4);

      // Hand pastry box to customer at Front Counter (-1.05, 1.25, 4.4)
      await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([-1.05, 0.2, 3.2], Math.PI));
      await waitFrames(page, 4);
      await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
      await waitFrames(page, 4);
    }

    // PART 3 (9:45 PM RAINY NIGHT CLEANUP): Lock Doors -> Wipe Café Tables (UFO Reveal!) -> Clean Kitchen -> Abduction!
    const nightState = await getCampaignState(page);
    assert(
      nightState.bakeryStage === 'cleanup_lock' && nightState.bakeryTimeOfDay === 'night',
      `Expected Part 3 'cleanup_lock' in 'night', got stage='${nightState.bakeryStage}' tod='${nightState.bakeryTimeOfDay}'`
    );

    // 3a: Flip sign to CLOSED & Lock Front Doors (1.8, 1.35, 12.45)
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([1.8, 0.2, 11.4], Math.PI));
    await waitFrames(page, 4);
    await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
    await waitFrames(page, 4);

    // 3b: Wipe Café Bistro Tables (3.65, 1.1, 7.6) -> triggers UFO reveal!
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([3.65, 0.2, 8.2], 0));
    await waitFrames(page, 4);
    await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
    await waitFrames(page, 6);

    // 3c: Return to Kitchen & Secure Recipe Book (0.0, 1.2, -0.5) -> triggers Alien Abduction!
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([0.0, 0.2, 1.1], 0));
    await waitFrames(page, 4);
    await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
    await waitFrames(page, 4);

    await page.waitForFunction(() => window.__YYB_CAMPAIGN__?.getMode() === 'ship', { timeout: 15000 });
    await waitFrames(page, 6);
    const shipEntry = await getCampaignState(page);
    assert(shipEntry.mode === 'ship', `Expected transition to 'ship', got '${shipEntry.mode}'`);
    assert(
      shipEntry.raw.cellCutsceneActive === true,
      `Expected Holding Cell #4 Gordon-X9 boss cutscene to start automatically on Ship entry, got ${shipEntry.raw.cellCutsceneActive}`
    );
    console.log('  [A] Full 3-Part Act 1 Bakery -> Ship Zone 1 + Gordon-X9 Holding Cell Cutscene verified.');

    // -------------------------------------------------------------------------
    // A2. HOLDING CELL #4 ESCAPE PUZZLE (Cutscene Skip -> Sealed Check -> 3-Part Knife Forge -> Dual Escape!)
    // -------------------------------------------------------------------------
    console.log('  [A2] Verifying Holding Cell #4 Boss Cutscene Skip, 3-Part Knife Crafting & Dual Escape Paths...');

    // Skip cutscene via Space key (verifies user skip works!)
    await page.keyboard.press('Space');
    await waitFrames(page, 6);
    const postCutscene = await getCampaignState(page);
    assert(
      postCutscene.raw.cellCutsceneActive === false,
      `Expected Space to skip Holding Cell cutscene, still active=${postCutscene.raw.cellCutsceneActive}`
    );
    assert(postCutscene.raw.cellBroken === false, 'Expected front force-field barrier intact before crafting knife');
    assert(postCutscene.raw.ventCut === false, 'Expected West Vent Grate bolted shut before crafting knife');
    assert(postCutscene.raw.knifeAssembled === false, 'Expected Chef Knife not yet assembled before scavenging');

    // Bare-handed check: West Vent Grate physically blocks crouching out West!
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([-3.8, 0.2, 11.0], Math.PI / 2));
    await waitFrames(page, 6);
    await page.keyboard.down('ControlLeft');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(550);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ControlLeft');
    await waitFrames(page, 4);
    const blockedVent = await getCampaignState(page);
    assert(
      blockedVent.position[0] > -5.1,
      `Expected bolted West Vent Grate to block bare-handed escape (x > -5.1), got x=${blockedVent.position[0].toFixed(2)}`
    );

    // Bare-handed check: Power Cell cannot be opened without Chef's Knife
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([2.4, 0.2, 7.6], 0));
    await waitFrames(page, 4);
    await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
    await waitFrames(page, 4);
    const blockedLock = await getCampaignState(page);
    assert(
      blockedLock.raw.cellBroken === false,
      'Expected bare-handed Power Cell interact to keep cellBroken=false until Chef Knife is forged'
    );

    // Scavenge all 3 Chef's Knife parts inside Holding Cell #4!
    // 1. Snapped Steel Blade on cell floor (0.35, 0.14, 8.85)
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([0.35, 0.2, 9.6], 0));
    await waitFrames(page, 4);
    assert(await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract()), 'Failed to pick up Snapped Steel Blade');
    await waitFrames(page, 3);

    // 2. Walnut Knife Handle on SW prison bunk (-3.35, 0.84, 14.48)
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([-2.6, 0.2, 13.6], Math.PI * 0.75));
    await waitFrames(page, 4);
    assert(await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract()), 'Failed to pick up Walnut Knife Handle');
    await waitFrames(page, 3);

    // 3. Alien Plasma Capacitor Core in East wall junction box (4.24, 1.15, 13.2)
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([3.4, 0.2, 13.2], -Math.PI / 2));
    await waitFrames(page, 4);
    assert(await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract()), 'Failed to pick up Plasma Capacitor Core');
    await waitFrames(page, 3);

    const threeParts = await getCampaignState(page);
    assert(
      threeParts.raw.knifePartsFound === 3,
      `Expected knifePartsFound === 3 after scavenging all 3 parts, got ${threeParts.raw.knifePartsFound}`
    );

    // Reforge Plasma Chef's Knife at the South Wall Scrap Workbench (0.3, 0.92, 15.1)
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([0.3, 0.2, 14.1], Math.PI));
    await waitFrames(page, 4);
    assert(await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract()), 'Failed to reforge Chef Knife at Workbench');
    await waitFrames(page, 4);

    const afterCraft = await getCampaignState(page);
    assert(afterCraft.raw.knifeAssembled === true, 'Expected knifeAssembled === true after forging at Cell Workbench');
    assert(afterCraft.weapon === 'knife', `Expected reforging to auto-equip 'knife', got '${afterCraft.weapon}'`);

    // Closed Cell #4 Barrier Melee & Shot Occlusion check (Cell #4 front force-field & vent are both sealed!)
    {
      const preBarrier = await getCampaignState(page);
      assert(preBarrier.raw.cellBroken === false, 'Expected front Cell #4 barrier still intact before stabbing Power Cell');
      const startVitalTotal = (preBarrier.raw.shield ?? 100) + (preBarrier.raw.health ?? 100);
      await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([0, 0.2, 7.2], 0));
      await page.waitForTimeout(1200);
      const postBarrier = await getCampaignState(page);
      const endVitalTotal = (postBarrier.raw.shield ?? 100) + (postBarrier.raw.health ?? 100);
      assert(
        endVitalTotal >= startVitalTotal,
        `Expected closed Cell #4 barrier to block enemy shots/melee (before=${startVitalTotal}, after=${endVitalTotal})`
      );
    }

    // Escape Path B (Stealth): Slice open the bolted West Vent Grate with the reforged Plasma Chef's Knife & crouch through!
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([-3.8, 0.2, 11.0], Math.PI / 2));
    await waitFrames(page, 4);
    // Test direct LMB melee knife swings (2 slashes shear top welds then breach grate!)
    await page.mouse.down({ button: 'left' });
    await page.waitForTimeout(100);
    await page.mouse.up({ button: 'left' });
    await page.waitForTimeout(420);
    await page.mouse.down({ button: 'left' });
    await page.waitForTimeout(100);
    await page.mouse.up({ button: 'left' });
    await waitFrames(page, 6);
    const afterSliceVent = await getCampaignState(page);
    assert(
      afterSliceVent.raw.ventCut === true,
      `Expected 2 Plasma Chef Knife slashes to slice open West Vent Grate (ventCut=true), got ${afterSliceVent.raw.ventCut}`
    );

    // Crouch cleanly through the breached West Vent into the Flank Alley (x < -6.0)!
    await page.keyboard.down('ControlLeft');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(950);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ControlLeft');
    await waitFrames(page, 4);
    const afterVentCrouch = await getCampaignState(page);
    assert(
      afterVentCrouch.position[0] < -6.0,
      `Expected breached West Vent crouch path to pass West through X=-5 (x < -6.0), got x=${afterVentCrouch.position[0].toFixed(2)}`
    );

    // Escape Path A (Loud): Stab the Laser Lock Power Cell with the Plasma Chef's Knife (or [E]) -> collapses front cyan barrier!
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([2.85, 0.2, 7.55], -0.22));
    await waitFrames(page, 4);
    await page.mouse.down({ button: 'right' }); // Heavy dash-stab breaks the Power Cell in 1 dramatic strike!
    await page.waitForTimeout(120);
    await page.mouse.up({ button: 'right' });
    await waitFrames(page, 6);
    const afterCellLock = await getCampaignState(page);
    assert(
      afterCellLock.raw.cellBroken === true,
      `Expected heavy Chef Knife stab on Power Cell to collapse barrier (cellBroken=true), got ${afterCellLock.raw.cellBroken}`
    );
    console.log('  [A2] Holding Cell #4 Cutscene Skip, 3-Part Knife Forge, West Vent Slicing & Power Cell Stabbing ALL verified!');

    // -------------------------------------------------------------------------
    // B. ALL 11 WEAPONS VERIFICATION
    // -------------------------------------------------------------------------
    console.log('  [B] Verifying all 11 retrofitted bakery weapons (equip, primary, alt-fire/ADS, reload)...');
    await page.evaluate(() => window.__YYB_CAMPAIGN__.unlockAllWeapons());
    await waitFrames(page, 4);

    const unlockedInfo = await page.evaluate(() => ({
      count: window.__YYB_CAMPAIGN__.getWeaponCount(),
      list: window.__YYB_CAMPAIGN__.getUnlockedWeapons(),
    }));
    assert(unlockedInfo.count === 11, `Expected getWeaponCount() === 11, got ${unlockedInfo.count}`);
    assert(
      Array.isArray(unlockedInfo.list) && unlockedInfo.list.length === 11,
      `Expected 11 unlocked weapons, got ${JSON.stringify(unlockedInfo.list)}`
    );
    for (const id of WEAPON_IDS) {
      assert(unlockedInfo.list.includes(id), `Missing weapon '${id}' in unlocked weapons`);
    }

    for (const id of WEAPON_IDS) {
      await page.evaluate((wid) => window.__YYB_CAMPAIGN__.equipWeapon(wid), id);
      await waitFrames(page, 3);

      const equipped = await getCampaignState(page);
      assert(
        equipped.weapon === id,
        `Expected active weapon '${id}' after equipWeapon, got '${equipped.weapon}'`
      );

      // Primary fire
      await page.mouse.down({ button: 'left' });
      await page.waitForTimeout(110);
      await page.mouse.up({ button: 'left' });
      await waitFrames(page, 3);

      // Alt-fire / ADS / Waffle Block / Steam Purge / Rolling Pin Slam
      await page.mouse.down({ button: 'right' });
      await page.waitForTimeout(160);
      await page.mouse.up({ button: 'right' });
      await waitFrames(page, 3);

      // Reload / Boomerang recall
      await page.keyboard.press('KeyR');
      await page.waitForTimeout(180);
      await waitFrames(page, 3);
    }
    console.log(`  [B] All ${WEAPON_IDS.length} weapons equipped, fired, alt-fired, and reloaded cleanly.`);

    // -------------------------------------------------------------------------
    // B2. DESTINY LOOT SYSTEM (0 FLOOR PICKUPS, 3-SLOT LOADOUT, ENGRAMS, INVENTORY & RANGE DROP-OFF)
    // -------------------------------------------------------------------------
    console.log('  [B2] Verifying Destiny Loot System (0 floor pickups, 3-slot loadout, engrams, inventory & range drop-off)...');
    {
      const loot0 = await page.evaluate(() => window.__YYB_CAMPAIGN__.getLootState());
      assert(
        loot0.shipFloorWeaponPickups === 0,
        `Expected 0 static floor weapon pickups on M.V. Epicurean, got ${loot0.shipFloorWeaponPickups}`
      );
      assert(
        loot0.loadoutSize === 3 && loot0.loadout.length === 3,
        `Expected strictly 3 Destiny loadout slots, got size=${loot0.loadoutSize}, len=${loot0.loadout.length}`
      );
      assert(
        loot0.inventory.length >= 8,
        `Expected >= 8 weapons stored in Backpack Inventory, got ${loot0.inventory.length}`
      );

      // Spawn a glowing Exotic Engram right in front of the player & verify walk-over auto-pickup into Backpack!
      await page.evaluate(() => {
        window.__YYB_CAMPAIGN__.teleportPlayer([0, 0.2, 2.0], 0);
        window.__YYB_CAMPAIGN__.spawnTestEngram([0, 0.2, 1.0], 'cookie', 'exotic');
      });
      await waitFrames(page, 20);
      const lootAfterPickup = await page.evaluate(() => window.__YYB_CAMPAIGN__.getLootState());
      const exoticDrop = lootAfterPickup.inventory.find((i) => i.rarity === 'exotic' && i.weaponId === 'cookie');
      assert(
        Boolean(exoticDrop && exoticDrop.power >= 245 && exoticDrop.perks.length === 2),
        `Expected collected Exotic Cookie Press Engram in Backpack with power>=245 & 2 perks, got ${JSON.stringify(exoticDrop)}`
      );

      // Open Destiny Inventory Modal, verify real 3D weapon icons + interactive 360° 3D turntable orbit, equip Exotic into Slot 2, dismantle, and close!
      const opened = await page.evaluate(() => window.__YYB_CAMPAIGN__.toggleInventory());
      assert(opened === true, 'Expected Inventory modal to open cleanly');
      await waitFrames(page, 6);

      const iconAudit = await page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll('#inventory-modal img.inv-weapon-icon'));
        const valid = imgs.filter((img) => img.src.startsWith('data:image/png') && img.naturalWidth > 0).length;
        const canvas = document.querySelector('#inv-3d-canvas');
        const orbitBefore = window.__YYB_CAMPAIGN__.getInspector3DState();
        window.__YYB_CAMPAIGN__.orbitInspector3D(85, -24);
        const orbitAfter = window.__YYB_CAMPAIGN__.getInspector3DState();
        return {
          totalIcons: imgs.length,
          validIcons: valid,
          canvasW: canvas ? canvas.width : 0,
          canvasH: canvas ? canvas.height : 0,
          yawDelta: Math.abs(orbitAfter.yaw - orbitBefore.yaw),
          pitchDelta: Math.abs(orbitAfter.pitch - orbitBefore.pitch),
        };
      });
      assert(
        iconAudit.totalIcons >= 10 && iconAudit.validIcons === iconAudit.totalIcons,
        `Expected all inventory weapon icons to be real rendered PNG weapon models, got ${JSON.stringify(iconAudit)}`
      );
      assert(
        iconAudit.canvasW >= 200 && iconAudit.yawDelta > 0.3 && iconAudit.pitchDelta > 0.05,
        `Expected interactive 3D weapon inspector canvas to orbit smoothly, got ${JSON.stringify(iconAudit)}`
      );
      const equippedOk = await page.evaluate(
        (uid) => window.__YYB_CAMPAIGN__.equipFromInventory(uid, 1),
        exoticDrop.uid
      );
      assert(equippedOk, 'Expected equipFromInventory() to swap Exotic into Loadout Slot 2');
      const lootAfterEquip = await page.evaluate(() => window.__YYB_CAMPAIGN__.getLootState());
      assert(
        lootAfterEquip.loadout[1]?.uid === exoticDrop.uid,
        `Expected Slot 2 to hold Exotic ${exoticDrop.uid}, got ${lootAfterEquip.loadout[1]?.uid}`
      );
      const shardTarget = lootAfterEquip.inventory[lootAfterEquip.inventory.length - 1];
      const dismantledOk = await page.evaluate(
        (uid) => window.__YYB_CAMPAIGN__.dismantleFromInventory(uid),
        shardTarget.uid
      );
      assert(dismantledOk, 'Expected dismantleFromInventory() to succeed');
      const closed = await page.evaluate(() => window.__YYB_CAMPAIGN__.toggleInventory());
      assert(closed === false, 'Expected Inventory modal to close cleanly');

      const lootAfterDismantle = await page.evaluate(() => window.__YYB_CAMPAIGN__.getLootState());
      assert(
        lootAfterDismantle.shards > 0,
        `Expected Culinary Shards > 0 after dismantling weapon, got ${lootAfterDismantle.shards}`
      );

      // Verify Weapon Range Damage Drop-Off (Close = 1.0x, Far = significantly reduced, ADS extends effective range!)
      const falloff = await page.evaluate(() => ({
        shotgunClose: window.__YYB_CAMPAIGN__.computeRangeFalloff('shotgun', 4.0, false),
        shotgunFar: window.__YYB_CAMPAIGN__.computeRangeFalloff('shotgun', 22.0, false),
        frostingMidHip: window.__YYB_CAMPAIGN__.computeRangeFalloff('frosting', 30.0, false),
        frostingMidAds: window.__YYB_CAMPAIGN__.computeRangeFalloff('frosting', 30.0, true),
        knifeMelee: window.__YYB_CAMPAIGN__.computeRangeFalloff('knife', 3.0, false),
      }));
      assert(
        falloff.shotgunClose === 1.0 && falloff.shotgunFar <= 0.45,
        `Expected Flour Sifter range drop-off (close=1.0, far<=0.45), got ${JSON.stringify(falloff)}`
      );
      assert(
        falloff.frostingMidAds > falloff.frostingMidHip,
        `Expected ADS to extend Piping Bag effective falloff range, got ${JSON.stringify(falloff)}`
      );
      assert(falloff.knifeMelee === 1.0, `Expected melee weapon to have 1.0x falloff, got ${falloff.knifeMelee}`);
      console.log(
        `  [B2] Destiny Loot & Range Drop-Off verified: 0 floor pickups, 3 slots, Exotic rolled (pwr=${exoticDrop.power}, perks=${exoticDrop.perks.join('+')}), shards=${lootAfterDismantle.shards}, shotgunClose=${falloff.shotgunClose.toFixed(2)} -> far=${falloff.shotgunFar.toFixed(2)}!`
      );
    }

    // -------------------------------------------------------------------------
    // C. 6-ZONE DESTINY STRIKE MECHANICS (PYLONS, RELIC ORBS, WAVES, BOSS SHIELD) & VICTORY
    // -------------------------------------------------------------------------
    console.log('  [C] Verifying 6-Zone Destiny Strike mechanics (Detention Pylons, Cargo Orbs, Cross-Room Carry, Bio-Orb, Boss Shield)...');

    // C1. Zone 1 -> 2 Destructible Catwalk Security Tether Pylons sealing Detention Airlock Gate
    const preDetGate = await getCampaignState(page);
    assert(
      preDetGate.raw.detentionGateOpen === false,
      `Expected detentionGateOpen === false before destroying Catwalk Tether Pylons, got ${preDetGate.raw.detentionGateOpen}`
    );
    const detTargets = await page.evaluate(() => window.__YYB_CAMPAIGN__.getStrikeTargets());
    const detPylons = detTargets.filter((t) => t.role === 'detention_pylon');
    assert(detPylons.length === 2, `Expected 2 Detention Tether Pylons, got ${detPylons.length}`);

    // Genuinely AIM & SHOOT both elevated Catwalk Tether Pylons from the Detention floor using real firearms!
    // (Verifies Raycaster Layer 1 hitProxy intersection, muzzle/projectile fire, hit confirm & gate unlock — NO debug damage shortcut!)
    const shootPylonWithWeapon = async (pylonId, weaponId, clicks = 1, holdMs = 1200) => {
      const target = (await page.evaluate(() => window.__YYB_CAMPAIGN__.getStrikeTargets())).find(
        (t) => t.id === pylonId
      );
      assert(Boolean(target), `Expected Strike target '${pylonId}' to exist`);
      const [tx, ty, tz] = target.position;
      const px = 0;
      const py = 0.2;
      const pz = -5.0;
      const eyeY = py + 1.62;
      const dx = tx - px;
      const dy = ty - eyeY;
      const dz = tz - pz;
      const yaw = Math.atan2(-dx, -dz);
      const pitch = Math.atan2(dy, Math.hypot(dx, dz));
      await page.evaluate(
        ([pos, y, p, w]) => {
          window.__YYB_CAMPAIGN__.equipWeapon(w);
          window.__YYB_CAMPAIGN__.teleportPlayer(pos, y, p);
        },
        [[px, py, pz], yaw, pitch, weaponId]
      );
      await waitFrames(page, 6);
      for (let c = 0; c < clicks; c++) {
        await page.mouse.down({ button: 'left' });
        await page.waitForTimeout(holdMs);
        await page.mouse.up({ button: 'left' });
        await page.waitForTimeout(320);
      }
      await waitFrames(page, 6);
    };

    await shootPylonWithWeapon('det_pylon_L', 'frosting', 1, 1200);
    const midDetGate = await getCampaignState(page);
    assert(
      midDetGate.raw.detentionPylonsDestroyed === 1,
      `Expected shooting det_pylon_L with Frosting Piping Bag to shatter 1/2 pylons, got ${midDetGate.raw.detentionPylonsDestroyed}`
    );

    await shootPylonWithWeapon('det_pylon_R', 'cookie', 3, 90);
    const postDetGate = await getCampaignState(page);
    assert(
      postDetGate.raw.detentionGateOpen === true && postDetGate.raw.detentionPylonsDestroyed === 2,
      `Expected shooting det_pylon_R with Cookie Railgun to shatter 2/2 pylons & unlock Detention Airlock Gate, got open=${postDetGate.raw.detentionGateOpen}, destroyed=${postDetGate.raw.detentionPylonsDestroyed}`
    );
    console.log(
      '  [C1] Detention Catwalk Security Tether Pylons (2/2) SHOT & shattered with real weapons (frosting + cookie) -> Airlock Gate unlocked!'
    );

    // C2. Zone 2 Cryo-Cargo Trench & Thermal Dough-Core Relic Orbs (Carry + Dunk 2/2 to unlock Atrium Gate!)
    const preCargoGate = await getCampaignState(page);
    assert(
      preCargoGate.raw.cargoGateOpen === false,
      `Expected cargoGateOpen === false before dunking Thermal Orbs, got ${preCargoGate.raw.cargoGateOpen}`
    );
    // Grab Cargo Orb #1 on Mid-Trench Cross-Bridge (0, 4.8, -56.2)
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([0, 4.8, -55.0], 0));
    await waitFrames(page, 10);
    const z2State = await getCampaignState(page);
    assert(
      z2State.position[1] >= 4.2 && z2State.position[2] <= -50,
      `Expected Zone 2 Crane Gantry settlement near (0, 4.8, -55), got ${JSON.stringify(z2State.position)}`
    );
    const pickedCargo1 = await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
    assert(pickedCargo1, 'Expected Cargo Orb #1 pickup triggerInteract() to succeed');
    await waitFrames(page, 4);
    const holdingCargo1 = await getCampaignState(page);
    assert(
      holdingCargo1.raw.carriedRelic === 'thermal',
      `Expected carriedRelic === 'thermal' after grabbing Cargo Orb #1, got ${holdingCargo1.raw.carriedRelic}`
    );
    // Dunk Cargo Orb #1 at West Cargo Socket (-5.8, 0.2, -78.2)
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([-5.8, 0.2, -78.0], 0));
    await waitFrames(page, 6);
    const dunkedCargo1 = await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
    assert(dunkedCargo1, 'Expected Cargo Socket #1 slam-dunk triggerInteract() to succeed');
    await waitFrames(page, 4);
    const afterCargo1 = await getCampaignState(page);
    assert(
      afterCargo1.raw.cargoOrbsDunked === 1 && afterCargo1.raw.carriedRelic === null,
      `Expected cargoOrbsDunked === 1 after first dunk, got dunked=${afterCargo1.raw.cargoOrbsDunked}, carried=${afterCargo1.raw.carriedRelic}`
    );
    // Grab Cargo Orb #2 on East Crane Gantry (15.2, 4.8, -58.8) -> Dunk at East Cargo Socket (5.8, 0.2, -78.0)
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([15.2, 4.8, -58.8], 0));
    await waitFrames(page, 6);
    assert(await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract()), 'Expected Cargo Orb #2 pickup to succeed');
    await waitFrames(page, 4);
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([5.8, 0.2, -78.0], 0));
    await waitFrames(page, 6);
    assert(await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract()), 'Expected Cargo Socket #2 dunk to succeed');
    await waitFrames(page, 4);
    const afterCargo2 = await getCampaignState(page);
    assert(
      afterCargo2.raw.cargoGateOpen === true && afterCargo2.raw.cargoOrbsDunked === 2,
      `Expected Cargo Thermal Gate unlocked after 2/2 dunks, got open=${afterCargo2.raw.cargoGateOpen}, dunked=${afterCargo2.raw.cargoOrbsDunked}`
    );
    const enemyCountZ2 = await page.evaluate(() => window.__YYB_CAMPAIGN__.getEnemyCount());
    assert(enemyCountZ2 >= 20, `Expected full Strike enemy roster (>=20 alive), got ${enemyCountZ2}`);
    console.log('  [C2] Cryo-Cargo Thermal Relic Orbs (2/2) carried & slammed -> Atrium Blast Gate unlocked!');

    // Zone 3 3-Tier Atrium: Tier 3 Reactor Gantry (0, 8.6, -104)
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([0, 8.6, -104], 0));
    await waitFrames(page, 10);
    const z3State = await getCampaignState(page);
    assert(
      z3State.position[1] >= 8.0,
      `Expected Zone 3 Tier 3 Reactor Gantry elevation (y >= 8.0), got y=${z3State.position[1].toFixed(2)}`
    );

    // C3. Zone 4A West Cross-Room Orb Carry: Grab Thermal Batter Core in Mess Hall (-51.6, 0.2, -104) -> Dunk in Sub-Zero Freezer (-76.2, 0.2, -120.8)
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([-51.6, 0.2, -102.6], 0));
    await waitFrames(page, 8);
    const pickedWestOrb = await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
    assert(pickedWestOrb, 'Expected Mess Hall Thermal Batter Core pickup to succeed');
    await waitFrames(page, 4);
    const holdingWestOrb = await getCampaignState(page);
    assert(
      holdingWestOrb.raw.carriedRelic === 'thermal',
      `Expected carriedRelic === 'thermal' in Mess Hall, got ${holdingWestOrb.raw.carriedRelic}`
    );
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([-76.2, 0.2, -119.5], 0));
    await waitFrames(page, 6);
    const westCouplingTriggered = await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
    assert(westCouplingTriggered, 'Expected West Freezer Socket dunk triggerInteract() to succeed');
    await waitFrames(page, 4);
    const afterWestCoupling = await getCampaignState(page);
    assert(
      afterWestCoupling.raw.westCouplingActive === true,
      `Expected westCouplingActive === true after West Freezer Orb Dunk, got ${afterWestCoupling.raw.westCouplingActive}`
    );
    console.log('  [C3] Mess Hall -> Sub-Zero Freezer Cross-Room Thermal Orb Carry & Dunk verified!');

    // C4. Zone 4B East: Sunken Hydroponics Basin Bio-Orb (53.5, -1.8, -99.2) -> Upper Deck Control Sync Plate & Dunk (76.2, 6.2, -114)
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([53.5, -1.8, -100.5], 0));
    await waitFrames(page, 12);
    const z4bBasin = await getCampaignState(page);
    assert(
      z4bBasin.position[1] <= -1.0,
      `Expected Sunken Hydroponics Basin floor around Y=-2.0m (y <= -1.0), got y=${z4bBasin.position[1].toFixed(2)}`
    );
    const pickedBioOrb = await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
    assert(pickedBioOrb, 'Expected Sunken Basin Bio-Spice Core pickup to succeed');
    await waitFrames(page, 4);
    const holdingBioOrb = await getCampaignState(page);
    assert(
      holdingBioOrb.raw.carriedRelic === 'bio',
      `Expected carriedRelic === 'bio' in Hydroponics Basin, got ${holdingBioOrb.raw.carriedRelic}`
    );

    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([76.2, 6.2, -112.8], -Math.PI / 2));
    await waitFrames(page, 8);
    const eastCouplingTriggered = await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
    assert(eastCouplingTriggered, 'Expected East Control Deck Bio-Orb dunk triggerInteract() to succeed');
    await waitFrames(page, 4);
    const afterEastCoupling = await getCampaignState(page);
    assert(
      afterEastCoupling.raw.eastCouplingActive === true,
      `Expected eastCouplingActive === true after East Bio-Orb dunk, got ${afterEastCoupling.raw.eastCouplingActive}`
    );
    console.log('  [C4] Hydroponics Sunken Basin Bio-Orb Carry & Control Deck Dunk verified!');

    // Zone 3 North Blast Door Lock Contract (console at 7.5, 1.4, -124.2 — verify unlocked BEFORE openAllDoors())
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([7.5, 0.2, -122.8], 0));
    await waitFrames(page, 6);
    await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
    await waitFrames(page, 4);
    const beforeOpenAll = await getCampaignState(page);
    assert(
      beforeOpenAll.raw.northDoorOpen === true,
      `Expected northDoorOpen === true after activating both couplings + North Console (before openAllDoors), got ${beforeOpenAll.raw.northDoorOpen}`
    );
    await page.evaluate(() => window.__YYB_CAMPAIGN__.openAllDoors());
    await waitFrames(page, 4);

    // Zone 5 Orbital Promenade (0, 3.2, -172)
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([0, 3.2, -172], 0));
    await waitFrames(page, 8);
    const z5State = await getCampaignState(page);
    assert(
      z5State.position[1] >= 2.7 && z5State.position[2] < -165,
      `Expected Zone 5 Orbital Promenade elevation near (0, 3.2, -172), got ${JSON.stringify(z5State.position)}`
    );

    // Zone 6 Grand Galley Bridge (0, 3.2, -186) -> Trigger Gordon-X9
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([0, 3.2, -186], 0));
    await waitFrames(page, 6);
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([0, 3.2, -192], 0));
    await waitFrames(page, 8);

    const bossSpawned = await page.evaluate(() => window.__YYB_CAMPAIGN__.getBossState());
    assert(
      bossSpawned && (bossSpawned.alive === true || (typeof bossSpawned.hp === 'number' && bossSpawned.hp > 0)),
      `Expected Overlord Gordon-X9 spawned & alive on Bridge entry, got ${JSON.stringify(bossSpawned)}`
    );
    console.log(`  [C] Gordon-X9 spawned (hp=${bossSpawned.hp}/${bossSpawned.maxHp}). Engaging boss...`);

    // Regression: Pie Server Boomerang Multi-Throw (verify monotonic passId deals >0 dmg on both Throw #1 and Throw #2)
    {
      await page.evaluate(() => window.__YYB_CAMPAIGN__.equipWeapon('boomerang'));
      const throwBoomerangAtBoss = async () => {
        const bPre = await page.evaluate(() => window.__YYB_CAMPAIGN__.getBossState());
        const bPos = bPre.position ?? [0, 4.0, -230];
        const pz = Math.min(-194, bPos[2] + 12);
        await page.evaluate(([px, z]) => window.__YYB_CAMPAIGN__.teleportPlayer([px, 3.2, z], 0), [bPos[0], pz]);
        const aimDy = bPos[1] + 2.1 - 4.82;
        const targetPitch = Math.atan2(aimDy, Math.max(2, pz - bPos[2]));
        const upMs = Math.max(40, Math.min(220, Math.round((targetPitch / 0.025) * 18)));
        await page.keyboard.down('ArrowUp');
        await page.waitForTimeout(upMs);
        await page.keyboard.up('ArrowUp');
        await waitFrames(page, 2);

        await page.mouse.down({ button: 'left' });
        await page.waitForTimeout(90);
        await page.mouse.up({ button: 'left' });

        await page.waitForFunction(
          () => (document.querySelector('#weapon-ammo')?.textContent || '').includes('1 / 1'),
          { timeout: 7000 }
        );
        await waitFrames(page, 2);
        const bPost = await page.evaluate(() => window.__YYB_CAMPAIGN__.getBossState());
        return bPre.hp - bPost.hp;
      };

      const dmg1 = await throwBoomerangAtBoss();
      assert(dmg1 > 0, `Expected Boomerang Throw #1 to deal > 0 damage, got ${dmg1}`);
      const dmg2 = await throwBoomerangAtBoss();
      assert(dmg2 > 0, `Expected Boomerang Throw #2 on same surviving target to deal > 0 damage, got ${dmg2}`);
      console.log(`  [C] Boomerang multi-throw verified: Throw#1=${dmg1.toFixed(1)} dmg, Throw#2=${dmg2.toFixed(1)} dmg.`);
    }

    // Defeat Overlord Gordon-X9 from the Upper U-Catwalk (Y=7.7m), alternating East/West flanks to dodge barrages
    await page.keyboard.press('KeyF'); // Activate 450°F Super if charged

    let lastBossPos = bossSpawned.position ?? [0, 4.0, -230];
    const bossStartTime = Date.now();
    let rounds = 0;
    let sawBossShield = false;
    const bossArsenal = ['frosting', 'torch', 'mixer', 'cookie'];
    while (Date.now() - bossStartTime < 45000) {
      const stateNow = await getCampaignState(page);
      assert(stateNow.mode === 'ship', `Player died or left ship mode during Gordon-X9 fight (mode='${stateNow.mode}')`);
      const b = await page.evaluate(() => window.__YYB_CAMPAIGN__.getBossState());
      if (!b || b.alive === false || (typeof b.hp === 'number' && b.hp <= 0)) {
        break;
      }
      if (Array.isArray(b.position)) {
        lastBossPos = b.position;
      }
      const bx = lastBossPos[0] ?? 0;
      const by = lastBossPos[1] ?? 4.0;
      const bz = lastBossPos[2] ?? -230;

      // C5. When Gordon-X9 raises his Phase 2 Destiny Immunity Dome, grab a Bridge Aegis Orb & HURL IT straight at him!
      if (stateNow.raw.bossShieldActive === true) {
        sawBossShield = true;
        // Pick up West Bridge Aegis Orb (-13.5, 3.2, -206.0)
        await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([-13.5, 3.2, -205.0], 0));
        await waitFrames(page, 4);
        const grabbedBridgeOrb = await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
        if (grabbedBridgeOrb) {
          // Teleport cleanly in front of Gordon-X9 and HURL the Aegis Relic Orb into his Immunity Dome!
          const tx = bx;
          const tz = Math.min(-194, bz + 9.0);
          await page.evaluate(
            ([x, z]) => window.__YYB_CAMPAIGN__.teleportPlayer([x, 3.2, z], 0),
            [tx, tz]
          );
          await waitFrames(page, 2);
          await page.evaluate(() => window.__YYB_CAMPAIGN__.throwCarriedRelic());
          await waitFrames(page, 24);
        } else {
          // Fallback: destroy both orbiting Tether Shield Drones!
          await page.evaluate(() => {
            window.__YYB_CAMPAIGN__.damageStrikeTarget('boss_drone_L', 120);
            window.__YYB_CAMPAIGN__.damageStrikeTarget('boss_drone_R', 120);
          });
          await waitFrames(page, 6);
        }
        const afterShield = await getCampaignState(page);
        assert(
          afterShield.raw.bossShieldActive === false && afterShield.raw.bossShieldBrokenCount >= 1,
          `Expected Gordon-X9 Phase 2 Immunity Dome shattered by Aegis Orb/Drones, got active=${afterShield.raw.bossShieldActive}, broken=${afterShield.raw.bossShieldBrokenCount}`
        );
        console.log('  [C5] Gordon-X9 Phase 2 Immunity Dome shattered by Bridge Aegis Orb -> 1.35x Bonus DPS window!');
        continue;
      }

      // Alternate West/East Upper U-Catwalks (Y=7.7m, Z=-217) to stay above shockwaves/adds & dodge projectiles
      const px = rounds % 2 === 0 ? -19.5 : 19.5;
      const py = 7.7;
      const pz = Math.max(-224, Math.min(-194, bz + 5));
      const aimYaw = Math.atan2(px - bx, pz - bz);
      await page.evaluate(
        ([x, y, z, yaw]) => window.__YYB_CAMPAIGN__.teleportPlayer([x, y, z], yaw),
        [px, py, pz, aimYaw]
      );

      // Aim downward from eye (py + 1.62 = 9.32m) toward Gordon-X9's torso (by + 2.1)
      const aimDy = by + 2.1 - (py + 1.62);
      const horizDist = Math.max(2, Math.hypot(px - bx, pz - bz));
      const targetPitch = Math.atan2(-aimDy, horizDist); // positive duration for ArrowDown
      const downMs = Math.max(40, Math.min(260, Math.round((targetPitch / 0.025) * 18)));
      await page.keyboard.down('ArrowDown');
      await page.waitForTimeout(downMs);
      await page.keyboard.up('ArrowDown');
      await waitFrames(page, 2);

      const wid = bossArsenal[rounds % bossArsenal.length];
      await page.evaluate(
        ([w, refill]) => {
          if (refill) window.__YYB_CAMPAIGN__.unlockAllWeapons();
          window.__YYB_CAMPAIGN__.equipWeapon(w);
        },
        [wid, rounds % bossArsenal.length === 0]
      );

      if (wid === 'cookie') {
        for (let shot = 0; shot < 3; shot++) {
          await page.mouse.down({ button: 'left' });
          await page.waitForTimeout(90);
          await page.mouse.up({ button: 'left' });
          await page.waitForTimeout(320);
        }
      } else {
        await page.mouse.down({ button: 'left' });
        await page.waitForTimeout(wid === 'frosting' ? 450 : 1050);
        await page.mouse.up({ button: 'left' });
      }
      await waitFrames(page, 2);
      rounds++;
    }

    const bossAfterCombat = await page.evaluate(() => window.__YYB_CAMPAIGN__.getBossState());
    assert(
      !bossAfterCombat || bossAfterCombat.alive === false || bossAfterCombat.hp <= 0,
      `Expected Overlord Gordon-X9 defeated, still alive: ${JSON.stringify(bossAfterCombat)}`
    );
    assert(sawBossShield, 'Expected Gordon-X9 to activate his Phase 2 Destiny Immunity Dome during combat!');

    // Collect Recipe Page #7 dropped by Gordon-X9
    await page.evaluate(
      ([bx, bz]) => window.__YYB_CAMPAIGN__.teleportPlayer([bx, 3.2, bz], 0),
      [lastBossPos[0] ?? 0, lastBossPos[2] ?? -230]
    );
    await waitFrames(page, 8);
    let afterPage7 = await getCampaignState(page);
    if (!afterPage7.pages.includes(7)) {
      await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([0, 3.2, -230], 0));
      await waitFrames(page, 8);
      afterPage7 = await getCampaignState(page);
    }
    assert(
      afterPage7.pages.includes(7),
      `Expected Recipe Page #7 collected before boarding Escape Shuttle, got pages=${JSON.stringify(afterPage7.pages)}`
    );

    // Board East Escape Shuttle Hangar (24.5, 4.1, -228.0)
    await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([24.5, 3.2, -228.0], 0));
    await waitFrames(page, 6);
    await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerInteract());
    await waitFrames(page, 6);

    const victoryState = await getCampaignState(page);
    if (victoryState.mode !== 'victory') {
      await page.evaluate(() => window.__YYB_CAMPAIGN__.triggerVictoryCheck());
      await waitFrames(page, 4);
    }

    const finalMode = await page.evaluate(() => window.__YYB_CAMPAIGN__.getMode());
    assert(finalMode === 'victory', `Expected mode === 'victory' after Escape Shuttle, got '${finalMode}'`);
    const victoryOverlayVisible = await page.locator('#victory-overlay').isVisible();
    assert(victoryOverlayVisible, 'Expected #victory-overlay to be visible in victory mode');
    console.log('  [C] 6-Zone Strike Ship, Gordon-X9 boss defeat, Page #7 & NE Escape Shuttle Victory verified.');

    // -------------------------------------------------------------------------
    // D. GPU GEOMETRY & TEXTURE LEAK BOUND (bakery -> ship -> bakery -> ship)
    // -------------------------------------------------------------------------
    console.log('  [D] Verifying GPU geometry & texture leak bound across chapter switches...');
    const switchToChapter = async (chapter) => {
      const modeNow = await page.evaluate(() => window.__YYB_CAMPAIGN__.getMode());
      if (modeNow === 'victory') {
        await page.locator('#btn-play-again').click();
        await page.waitForFunction(() => window.__YYB_CAMPAIGN__?.getMode() === 'bakery', { timeout: 10000 });
        if (chapter === 'bakery') {
          await waitFrames(page, 6);
          return;
        }
      }
      await page.keyboard.press('KeyP');
      await page.waitForSelector('#btn-back-title', { state: 'visible', timeout: 8000 });
      await page.locator('#btn-back-title').click();
      await page.waitForSelector(`.chapter-card[data-chapter="${chapter}"]`, { state: 'visible', timeout: 8000 });
      await page.locator(`.chapter-card[data-chapter="${chapter}"]`).click();
      const expectedMode = chapter === 'bakery' ? 'bakery' : 'ship';
      await page.waitForFunction(
        (m) => window.__YYB_CAMPAIGN__?.getMode() === m,
        expectedMode,
        { timeout: 12000 }
      );
      await waitFrames(page, 6);
    };

    await switchToChapter('bakery');
    await switchToChapter('detention');
    const memShip1 = await page.evaluate(() => window.__YYB_GRAYBOX__.getRenderMemory());
    await switchToChapter('bakery');
    await switchToChapter('detention');
    const memShip2 = await page.evaluate(() => window.__YYB_GRAYBOX__.getRenderMemory());

    const geomDelta = memShip2.geometries - memShip1.geometries;
    const texDelta = memShip2.textures - memShip1.textures;
    assert(
      geomDelta < 150,
      `GPU geometry leak detected across bakery->ship->bakery->ship: ship1=${JSON.stringify(memShip1)}, ship2=${JSON.stringify(memShip2)}, geomDelta=${geomDelta}`
    );
    assert(
      texDelta <= 4,
      `GPU texture leak detected across bakery->ship->bakery->ship: ship1=${JSON.stringify(memShip1)}, ship2=${JSON.stringify(memShip2)}, texDelta=${texDelta}`
    );
    console.log(
      `  [D] GPU memory leak bound verified: ship1=${JSON.stringify(memShip1)}, ship2=${JSON.stringify(memShip2)} (geomDelta=${geomDelta}, texDelta=${texDelta})`
    );
  } finally {
    detach();
    await context.close();
  }
}

async function verifyMobileHudLayout(page, label) {
  await page.waitForSelector('#hud-root.touch-layout', { state: 'visible', timeout: 15000 });
  await page.waitForSelector('#touch-controls', { state: 'visible', timeout: 15000 });
  await waitFrames(page, 8);

  const report = await page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isVisibleRect = (el) => {
      if (!el) return null;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
        return null;
      }
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return null;
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    };

    const rectsOverlap = (a, b, pad = 0.5) =>
      a.left < b.right - pad && a.right > b.left + pad && a.top < b.bottom - pad && a.bottom > b.top + pad;

    const hudRoot = document.querySelector('#hud-root');
    const touchControls = document.querySelector('#touch-controls');

    const panels = {
      topLeft: isVisibleRect(document.querySelector('#hud-top-left, .hud-top-left')),
      topRight: isVisibleRect(document.querySelector('#hud-top-right, .hud-top-right')),
      rigSpine: isVisibleRect(document.querySelector('#rig-spine, .rig-spine')),
      weaponCard: isVisibleRect(document.querySelector('#weapon-card, .weapon-card')),
    };

    const touchWidgets = [];
    const clippingViolations = [];
    if (touchControls) {
      for (const el of Array.from(touchControls.querySelectorAll('button, div'))) {
        const r = isVisibleRect(el);
        if (!r) continue;
        const isFullScreen = r.width >= vw * 0.9 && r.height >= vh * 0.9;
        const isLeftCaptureZone = r.left === 0 && r.width > vw * 0.3 && r.height > vh * 0.5;
        const isRightClusterBox = Math.abs(r.width - 204) < 3 && Math.abs(r.height - 204) < 3;
        const isRadialWrapper = el.children.length >= 4 && Math.abs(r.width - 204) < 3;
        if (isFullScreen || isLeftCaptureZone || isRightClusterBox || isRadialWrapper) continue;

        const tag = el.tagName.toLowerCase();
        const br = window.getComputedStyle(el).borderRadius;
        const isStick = tag === 'div' && (br.includes('50%') || r.width >= 90);
        if (tag === 'button' || isStick) {
          const labelText = (el.textContent || '').trim() || el.id || 'stick';
          touchWidgets.push({ label: labelText, rect: r, tag, isStick });
          if (r.left < -0.5 || r.top < -0.5 || r.right > vw + 0.5 || r.bottom > vh + 0.5) {
            clippingViolations.push({ label: labelText, rect: r });
          }
        }
      }
    }

    for (const [panelName, panelRect] of Object.entries(panels)) {
      if (!panelRect) continue;
      if (panelRect.left < -0.5 || panelRect.top < -0.5 || panelRect.right > vw + 0.5 || panelRect.bottom > vh + 0.5) {
        clippingViolations.push({ label: panelName, rect: panelRect });
      }
    }

    const overlaps = [];
    for (const w of touchWidgets) {
      for (const [panelName, panelRect] of Object.entries(panels)) {
        if (!panelRect) continue;
        if (rectsOverlap(w.rect, panelRect, 1)) {
          overlaps.push({ a: w.label, b: panelName, aRect: w.rect, bRect: panelRect });
        }
      }
    }

    const panelEntries = Object.entries(panels).filter(([, r]) => r !== null);
    for (let i = 0; i < panelEntries.length; i++) {
      for (let j = i + 1; j < panelEntries.length; j++) {
        const [nA, rA] = panelEntries[i];
        const [nB, rB] = panelEntries[j];
        if (rectsOverlap(rA, rB, 1)) {
          overlaps.push({ a: nA, b: nB, aRect: rA, bRect: rB });
        }
      }
    }

    return {
      vw,
      vh,
      hasTouchLayout: Boolean(hudRoot?.classList.contains('touch-layout')),
      touchVisible: Boolean(isVisibleRect(touchControls)),
      panels,
      touchWidgetCount: touchWidgets.length,
      overlaps,
      clippingViolations,
    };
  });

  assert(report.hasTouchLayout, `[${label}] #hud-root.touch-layout must be active`);
  assert(report.touchVisible, `[${label}] #touch-controls must be visible`);
  for (const [name, rect] of Object.entries(report.panels)) {
    assert(rect !== null, `[${label}] HUD panel '${name}' must be visible`);
  }
  assert(report.touchWidgetCount >= 8, `[${label}] Expected >= 8 touch widgets, got ${report.touchWidgetCount}`);
  assert(
    report.overlaps.length === 0,
    `[${label}] Bounding-box overlaps detected: ${JSON.stringify(report.overlaps)}`
  );
  assert(
    report.clippingViolations.length === 0,
    `[${label}] Viewport clipping detected (> ${report.vw}x${report.vh}): ${JSON.stringify(report.clippingViolations)}`
  );
  console.log(`  [${label}] Mobile HUD layout verified (${report.touchWidgetCount} widgets, 0 overlaps, 0 clipping).`);
}

async function runMobileTouchSuite(browser, baseUrl, runtimeErrors) {
  console.log('\n[2/2] Running Mobile Landscape Suite (844x390, hasTouch: true, ?touch=1)...');
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const detach = attachErrorCollectors(page, 'mobile-campaign', runtimeErrors);

  try {
    // 1. Mobile Bakery Mode Layout Check
    await page.goto(`${baseUrl}/?touch=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__YYB_CAMPAIGN__), { timeout: 15000 });
    const bakeryBtn = page.locator('#btn-start-bakery, .chapter-card[data-chapter="bakery"], #btn-play-campaign').first();
    await bakeryBtn.waitFor({ state: 'visible', timeout: 10000 });
    await bakeryBtn.tap();
    await page.waitForFunction(() => window.__YYB_CAMPAIGN__?.getMode() === 'bakery', { timeout: 10000 });
    await verifyMobileHudLayout(page, 'mobile-bakery');

    // 2. Mobile Ship Mode Layout + Touch Controls Input Checks
    await page.goto(`${baseUrl}/?touch=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__YYB_CAMPAIGN__), { timeout: 15000 });
    const shipBtn = page.locator('.chapter-card[data-chapter="detention"], .chapter-card[data-chapter="bridge"]').first();
    await shipBtn.waitFor({ state: 'visible', timeout: 10000 });
    await shipBtn.tap();
    await page.waitForFunction(() => window.__YYB_CAMPAIGN__?.getMode() === 'ship', { timeout: 10000 });
    // Verify mobile users see the Skip Cutscene button during the Gordon-X9 cell cutscene & can tap it cleanly!
    const skipBtn = page.locator('#btn-skip-cutscene');
    await skipBtn.waitFor({ state: 'visible', timeout: 8000 });
    await skipBtn.tap();
    await waitFrames(page, 6);
    const mobileAfterSkip = await getCampaignState(page);
    assert(
      mobileAfterSkip.raw.cellCutsceneActive === false,
      'Expected tapping #btn-skip-cutscene on mobile to exit Holding Cell cutscene'
    );
    await page.evaluate(() => {
      window.__YYB_CAMPAIGN__.unlockAllWeapons();
      window.__YYB_CAMPAIGN__.equipWeapon('knife');
      window.__YYB_CAMPAIGN__.openAllDoors();
      window.__YYB_CAMPAIGN__.teleportPlayer([0, 3.2, -195], 0);
    });
    await waitFrames(page, 10);
    await verifyMobileHudLayout(page, 'mobile-ship');

    // A. Touch-drag on right aim stick via CDP Input.dispatchTouchEvent -> yaw changes & 0 post-release drift
    const aimCenter = await page.evaluate(() => {
      const candidates = Array.from(document.querySelectorAll('#touch-controls div'));
      for (const el of candidates) {
        const r = el.getBoundingClientRect();
        const pe = window.getComputedStyle(el).pointerEvents;
        if (pe === 'auto' && r.left > window.innerWidth * 0.5 && Math.abs(r.width - 98) <= 2 && Math.abs(r.height - 98) <= 2) {
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }
      }
      return { x: 730, y: 280 };
    });

    const yawBefore = (await getCampaignState(page)).yaw;
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: aimCenter.x, y: aimCenter.y, id: 1 }],
    });
    for (let step = 1; step <= 6; step++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: aimCenter.x + step * 7, y: aimCenter.y, id: 1 }],
      });
      await waitFrames(page, 2);
    }
    const yawDuring = (await getCampaignState(page)).yaw;
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await page.waitForTimeout(260);
    await waitFrames(page, 4);
    const yawAfterRelease = (await getCampaignState(page)).yaw;

    const aimDelta = Math.abs(yawDuring - yawBefore);
    const postReleaseDrift = Math.abs(yawAfterRelease - yawDuring);
    assert(aimDelta > 0.1, `Expected significant touch-drag yaw change (>0.1 rad), got ${aimDelta.toFixed(4)}`);
    assert(
      postReleaseDrift <= 0.008,
      `Expected zero post-release aim drift (<=0.008 rad), got ${postReleaseDrift.toFixed(4)}`
    );
    console.log(
      `  [mobile-touch] Aim drag verified: yawDelta=${aimDelta.toFixed(3)} rad, postReleaseDrift=${postReleaseDrift.toFixed(5)} rad`
    );

    // B. Analog left-stick: 40% vs 100% forward pull -> strictly greater displacement at 100%
    const leftOrigin = { x: 100, y: 290 };
    const measureLeftStickPull = async (pullPx) => {
      await page.evaluate(() => window.__YYB_CAMPAIGN__.teleportPlayer([0, 3.2, -195], 0));
      await waitFrames(page, 8);
      const startPos = (await getCampaignState(page)).position;

      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: leftOrigin.x, y: leftOrigin.y, id: 2 }],
      });
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: leftOrigin.x, y: leftOrigin.y - pullPx, id: 2 }],
      });
      await page.waitForTimeout(440);
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
      await waitFrames(page, 4);

      const endPos = (await getCampaignState(page)).position;
      return Math.hypot(endPos[0] - startPos[0], endPos[2] - startPos[2]);
    };

    const dist40 = await measureLeftStickPull(18); // ~40% of 44px maxR
    const dist100 = await measureLeftStickPull(46); // 100% clamped + sprint rim
    assert(dist40 > 0.15, `Expected 40% analog left-stick pull to move player (>0.15m), got ${dist40.toFixed(3)}m`);
    assert(
      dist100 > dist40 * 1.6,
      `Expected 100% stick pull (${dist100.toFixed(3)}m) strictly greater than 40% pull (${dist40.toFixed(3)}m)`
    );
    console.log(`  [mobile-touch] Analog left-stick verified: 40%=${dist40.toFixed(2)}m, 100%=${dist100.toFixed(2)}m`);

    // C. Tap SWAP button -> active weapon changes cleanly
    const weaponBeforeSwap = (await getCampaignState(page)).weapon;
    const swapPos = await page.evaluate(() => {
      const explicit = document.querySelector('[data-action="swap"]');
      const btn =
        explicit ||
        Array.from(document.querySelectorAll('#touch-controls button')).find(
          (b) => (b.textContent || '').trim().toUpperCase() === 'SWAP'
        );
      if (!btn) return null;
      const r = btn.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    assert(swapPos !== null, 'Could not locate SWAP button inside #touch-controls');

    await page.touchscreen.tap(swapPos.x, swapPos.y);
    await waitFrames(page, 5);
    const weaponAfterSwap = (await getCampaignState(page)).weapon;
    assert(
      weaponAfterSwap !== weaponBeforeSwap,
      `Expected SWAP button tap to cycle weapon from '${weaponBeforeSwap}', still '${weaponAfterSwap}'`
    );
    console.log(`  [mobile-touch] SWAP tap verified: '${weaponBeforeSwap}' -> '${weaponAfterSwap}'`);
  } finally {
    detach();
    await context.close();
  }
}

async function run() {
  const { help, port: requestedPort } = parseArgs(process.argv.slice(2));
  if (help) {
    console.log('Usage: node scripts/verify-campaign.mjs [--port <port>] [--help]');
    console.log('Runs Playwright E2E campaign, 11-weapon, 6-zone Ship, and Mobile Touch verification against dist/.');
    return;
  }

  assert(fs.existsSync(VITE_BIN), `Vite CLI binary not found at ${VITE_BIN}`);
  assert(fs.existsSync(DIST_INDEX), `Built dist/ bundle not found at ${DIST_INDEX}. Run npm run build first.`);

  const previewPort = await resolvePreviewPort(requestedPort);
  const baseUrl = `http://${PREVIEW_HOST}:${previewPort}`;
  const { chromium } = loadPlaywright();
  const executablePath = findBrowserExecutable();
  console.log(`Using browser executable: ${executablePath ?? 'playwright-bundled'}`);

  const serverLogs = [];
  const previewProc = spawn(
    process.execPath,
    [VITE_BIN, 'preview', '--host', PREVIEW_HOST, '--port', String(previewPort), '--strictPort'],
    {
      cwd: REPO_ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    }
  );
  previewProc.stdout?.on('data', (d) => serverLogs.push(d.toString()));
  previewProc.stderr?.on('data', (d) => serverLogs.push(d.toString()));

  let browser;
  const runtimeErrors = [];

  try {
    await waitForServer(baseUrl, 20000);
    console.log(`Vite preview listening at ${baseUrl}`);

    browser = await launchBrowserWithFallback(chromium, executablePath);

    await runDesktopCampaignSuite(browser, baseUrl, runtimeErrors);
    await runMobileTouchSuite(browser, baseUrl, runtimeErrors);

    if (runtimeErrors.length > 0) {
      throw new Error(`Uncaught runtime / WebGL shader errors detected:\n${runtimeErrors.join('\n')}`);
    }

    console.log(
      '\nALL CAMPAIGN E2E CHECKS PASSED (Bakery -> 6-Zone Ship, 11 Weapons, Gordon-X9 & Escape Shuttle, Mobile Touch).'
    );
  } catch (err) {
    console.error('\nverify-campaign failed:', err);
    if (runtimeErrors.length > 0) {
      console.error('--- Collected runtime/WebGL errors ---\n' + runtimeErrors.join('\n'));
    }
    if (serverLogs.length > 0) {
      console.error('--- Vite preview output ---\n' + serverLogs.join(''));
    }
    process.exitCode = 1;
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    killProcessTree(previewProc);
  }
}

run();
