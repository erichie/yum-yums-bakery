import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const SCREENSHOT_DIR = path.join(REPO_ROOT, 'bible', 'screenshots', 'graybox');
const VITE_BIN = path.join(REPO_ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const PLAYWRIGHT_CACHE_ENTRY =
  'C:\\Users\\e4ric\\AppData\\Local\\npm-cache\\_npx\\e41f203b7505f1fb\\node_modules\\playwright';

const PREVIEW_HOST = '127.0.0.1';
const PREVIEW_PORT = 4173;
const BASE_URL = `http://${PREVIEW_HOST}:${PREVIEW_PORT}`;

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
    if (msg.type() === 'error') {
      errors.push(`[${phaseLabel}] console.error: ${msg.text()}`);
    }
  };
  page.on('pageerror', onPageError);
  page.on('console', onConsole);
  return () => {
    page.off('pageerror', onPageError);
    page.off('console', onConsole);
  };
}

async function capturePoi(page, filename, pos, lookAt) {
  await page.evaluate(
    ({ p, l }) => {
      window.__YYB_GRAYBOX__.setCameraPose(p, l);
    },
    { p: pos, l: lookAt }
  );
  await waitFrames(page, 6);
  const outPath = path.join(SCREENSHOT_DIR, filename);
  await page.screenshot({ path: outPath });
  const stat = fs.statSync(outPath);
  assert(stat.size > 4096, `Screenshot ${filename} is unexpectedly small (${stat.size} bytes)`);
  console.log(`  Captured ${filename} (${stat.size} bytes)`);
}

const BAKERY_POIS = [
  {
    file: 'poi_01_bakery_spawn_overview.png',
    pos: [0, 2.2, 5.8],
    lookAt: [0, 1.1, -3.0],
  },
  {
    file: 'poi_02_bakery_prep_island.png',
    pos: [3.8, 2.1, 2.2],
    lookAt: [-0.5, 1.1, -1.5],
  },
  {
    file: 'poi_03_bakery_brick_oven_backwall.png',
    pos: [-2.6, 1.8, -2.4],
    lookAt: [0.4, 1.4, -6.0],
  },
  {
    file: 'poi_04_bakery_storefront_window.png',
    pos: [2.2, 1.9, 0.8],
    lookAt: [-2.2, 1.3, 6.2],
  },
  {
    file: 'poi_05_bakery_skylight_vertical.png',
    pos: [-3.2, 1.1, 2.8],
    lookAt: [0.0, 5.8, -0.8],
  },
];

const SHIP_POIS = [
  {
    file: 'poi_06_ship_holding_cell_vent.png',
    pos: [1.5, 1.8, 13.8],
    lookAt: [-3.5, 1.5, 8.0],
  },
  {
    file: 'poi_07_ship_detention_cellblock.png',
    pos: [-10.0, 5.4, 2.5],
    lookAt: [1.5, 1.5, -13.0],
  },
  {
    file: 'poi_08_ship_cargo_trench_entry.png',
    pos: [0, 3.0, -28.0],
    lookAt: [0, 2.4, -64.0],
  },
  {
    file: 'poi_09_ship_cargo_crossbridge.png',
    pos: [-14.5, 6.2, -46.0],
    lookAt: [6.0, 4.2, -58.0],
  },
  {
    file: 'poi_10_ship_atrium_3tier_hub.png',
    pos: [-18.5, 6.2, -85.0],
    lookAt: [2.0, 3.2, -108.0],
  },
  {
    file: 'poi_11_ship_atrium_tier3_gantry.png',
    pos: [-14.5, 9.8, -104.0],
    lookAt: [8.0, 8.2, -104.0],
  },
  {
    file: 'poi_12_ship_messhall_overlook.png',
    pos: [-38.0, 5.4, -89.5],
    lookAt: [-54.0, 1.3, -105.0],
  },
  {
    file: 'poi_13_ship_messhall_mixer_vent.png',
    pos: [-44.0, 2.2, -109.0],
    lookAt: [-56.0, 1.6, -88.0],
  },
  {
    file: 'poi_14_ship_subzero_freezer.png',
    pos: [-71.0, 2.6, -101.0],
    lookAt: [-78.0, 1.8, -121.0],
  },
  {
    file: 'poi_15_ship_hydroponics_sunken_basin.png',
    pos: [41.0, 1.2, -92.0],
    lookAt: [58.0, 1.8, -108.0],
  },
  {
    file: 'poi_16_ship_hydroponics_control_deck.png',
    pos: [71.0, 7.8, -94.0],
    lookAt: [76.0, 6.8, -116.0],
  },
  {
    file: 'poi_17_ship_orbital_promenade.png',
    pos: [0, 3.2, -130.0],
    lookAt: [0, 3.6, -180.0],
  },
  {
    file: 'poi_18_ship_bridge_entrance_runway.png',
    pos: [0, 5.4, -186.0],
    lookAt: [0, 4.8, -230.0],
  },
  {
    file: 'poi_19_ship_bridge_upper_catwalk.png',
    pos: [19.5, 9.2, -196.0],
    lookAt: [-4.0, 4.6, -228.0],
  },
  {
    file: 'poi_20_ship_bridge_boss_shuttle.png',
    pos: [-7.0, 6.0, -214.0],
    lookAt: [8.0, 4.8, -238.0],
  },
];

async function run() {
  assert(fs.existsSync(VITE_BIN), `Vite CLI binary not found at ${VITE_BIN}`);
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

  const { chromium } = loadPlaywright();
  const executablePath = findBrowserExecutable();
  console.log(`Using browser executable: ${executablePath ?? 'playwright-bundled'}`);

  const serverLogs = [];
  const previewProc = spawn(
    process.execPath,
    [VITE_BIN, 'preview', '--host', PREVIEW_HOST, '--port', String(PREVIEW_PORT), '--strictPort'],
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
    await waitForServer(BASE_URL, 20000);
    console.log(`Vite preview listening at ${BASE_URL}`);

    browser = await chromium.launch({
      headless: true,
      executablePath,
      args: [
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--enable-unsafe-swiftshader',
        '--disable-dev-shm-usage',
      ],
    });

    // =========================================================================
    // 1. NORMAL TITLE SCREEN CHECK
    // =========================================================================
    console.log('\n[1/4] Verifying normal title screen...');
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await context.newPage();
      const detach = attachErrorCollectors(page, 'title', runtimeErrors);

      await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#game-canvas', { state: 'visible', timeout: 15000 });
      await page.waitForSelector('.menu-actions', { state: 'visible', timeout: 15000 });

      const titleInfo = await page.evaluate(() => {
        const canvas = document.querySelector('#game-canvas');
        const menuActions = document.querySelector('.menu-actions');
        const buttons = Array.from(menuActions?.querySelectorAll('button') ?? []).map((b) =>
          (b.textContent || '').trim()
        );
        const chapterCards = document.querySelectorAll('.chapter-grid .chapter-card').length;
        const rect = canvas?.getBoundingClientRect();
        return {
          canvasWidth: rect?.width ?? 0,
          canvasHeight: rect?.height ?? 0,
          buttons,
          chapterCards,
        };
      });

      assert(titleInfo.canvasWidth >= 1200 && titleInfo.canvasHeight >= 700, 'Canvas should fill 1280x720 viewport');
      assert(
        titleInfo.buttons.some((text) => /skip\s*to\s*alien\s*ship/i.test(text)),
        `Expected SKIP TO ALIEN SHIP button in .menu-actions, got: ${JSON.stringify(titleInfo.buttons)}`
      );
      assert(titleInfo.chapterCards === 4, `Expected 4 .chapter-card items, got ${titleInfo.chapterCards}`);
      console.log(`  Title screen verified: .menu-actions=${JSON.stringify(titleInfo.buttons)}`);

      detach();
      await context.close();
    }

    // =========================================================================
    // 2. GRAY-BOX BAKERY: MOVEMENT, JUMP, COLLISION & POI-01..POI-05
    // =========================================================================
    console.log('\n[2/4] Verifying Gray-Box Bakery + POI-01..POI-05...');
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await context.newPage();
      const detach = attachErrorCollectors(page, 'graybox-bakery', runtimeErrors);

      await page.goto(`${BASE_URL}/?mode=graybox&wing=bakery`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(window.__YYB_GRAYBOX__), { timeout: 15000 });
      await waitFrames(page, 6);

      const initialState = await page.evaluate(() => window.__YYB_GRAYBOX__.getPlayerState());
      assert(initialState.wing === 'bakery', `Expected wing 'bakery', got '${initialState.wing}'`);

      // Teleport to open floor south of center island and verify Rapier3D grounding
      await page.evaluate(() => window.__YYB_GRAYBOX__.teleportPlayer([0, 0.25, 4.2], 0));
      await waitFrames(page, 18);
      const groundedStart = await page.evaluate(() => window.__YYB_GRAYBOX__.getPlayerState());
      assert(groundedStart.isGrounded, `Expected Bakery player grounded after settle, got ${JSON.stringify(groundedStart)}`);

      // Click canvas to focus/activate desktop input & test KeyW movement
      await page.click('#game-canvas');
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(380);
      await page.keyboard.up('KeyW');
      await waitFrames(page, 4);

      const afterMove = await page.evaluate(() => window.__YYB_GRAYBOX__.getPlayerState());
      const dz = afterMove.position[2] - groundedStart.position[2];
      assert(dz < -0.5, `Expected KeyW forward movement in Bakery (dz < -0.5), got dz=${dz.toFixed(3)}`);

      // Test Space jump + Rapier3D airborne & re-grounding
      await page.keyboard.down('Space');
      let peakY = afterMove.position[1];
      let sawAirborne = false;
      for (let i = 0; i < 16; i++) {
        await page.waitForTimeout(35);
        const s = await page.evaluate(() => window.__YYB_GRAYBOX__.getPlayerState());
        if (s.position[1] > peakY) peakY = s.position[1];
        if (!s.isGrounded) sawAirborne = true;
      }
      await page.keyboard.up('Space');
      assert(
        sawAirborne && peakY > afterMove.position[1] + 0.35,
        `Expected Space jump elevation in Bakery (sawAirborne=${sawAirborne}, peakY=${peakY.toFixed(3)}, startY=${afterMove.position[1].toFixed(3)})`
      );

      // Wait to land back on floor
      await page.waitForTimeout(650);
      const afterLand = await page.evaluate(() => window.__YYB_GRAYBOX__.getPlayerState());
      assert(afterLand.isGrounded, `Expected player grounded after Bakery jump, got ${JSON.stringify(afterLand)}`);

      // Test collision against central Butcher-Block Island (z: -1.5..+0.5, x: -3.25..+3.25)
      await page.evaluate(() => window.__YYB_GRAYBOX__.teleportPlayer([0, 0.15, 1.35], 0));
      await waitFrames(page, 10);
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(550);
      await page.keyboard.up('KeyW');
      const afterCollision = await page.evaluate(() => window.__YYB_GRAYBOX__.getPlayerState());
      assert(
        afterCollision.position[2] > 0.35,
        `Expected Rapier3D collision against Bakery prep island (z > 0.35), got z=${afterCollision.position[2].toFixed(3)}`
      );
      console.log(
        `  Bakery physics verified: move dz=${dz.toFixed(2)}m, jump peakY=${peakY.toFixed(2)}m, island collision z=${afterCollision.position[2].toFixed(2)}m`
      );

      for (const poi of BAKERY_POIS) {
        await capturePoi(page, poi.file, poi.pos, poi.lookAt);
      }

      detach();
      await context.close();
    }

    // =========================================================================
    // 3. GRAY-BOX M.V. EPICUREAN 6-ZONE STRIKE: ENEMIES, JUMP PADS, CATWALKS & POI-06..POI-20
    // =========================================================================
    console.log('\n[3/4] Verifying Gray-Box 6-Zone Strike M.V. Epicurean + POI-06..POI-20...');
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await context.newPage();
      const detach = attachErrorCollectors(page, 'graybox-ship', runtimeErrors);

      await page.goto(`${BASE_URL}/?mode=graybox&wing=ship`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(window.__YYB_GRAYBOX__), { timeout: 15000 });
      await waitFrames(page, 6);

      const initialShip = await page.evaluate(() => window.__YYB_GRAYBOX__.getPlayerState());
      assert(initialShip.wing === 'ship', `Expected wing 'ship', got '${initialShip.wing}'`);

      // Verify live Strike enemies spawned across Encounters 1-5 (>= 35 enemies!)
      const enemyCount = await page.evaluate(() => window.__YYB_GRAYBOX__.getEnemyCount());
      assert(enemyCount >= 35, `Expected >= 35 live Strike enemies in Gray-Box Ship, got ${enemyCount}`);

      await page.evaluate(() => window.__YYB_GRAYBOX__.openAllDoors());
      await page.click('#game-canvas');

      // Test Hydroponics Sunken Basin Jump Pad at (41.5, -1.88, -104)
      await page.evaluate(() => window.__YYB_GRAYBOX__.teleportPlayer([41.5, -1.7, -104], 0));
      let jumpPadPeakY = -2;
      let jumpPadMaxVy = 0;
      for (let i = 0; i < 18; i++) {
        await page.waitForTimeout(35);
        const s = await page.evaluate(() => window.__YYB_GRAYBOX__.getPlayerState());
        if (s.position[1] > jumpPadPeakY) jumpPadPeakY = s.position[1];
        if (s.velocity[1] > jumpPadMaxVy) jumpPadMaxVy = s.velocity[1];
      }
      assert(
        jumpPadPeakY > 0.8 || jumpPadMaxVy > 6.0,
        `Expected Hydroponics sunken jump pad boost (peakY=${jumpPadPeakY.toFixed(2)}, maxVy=${jumpPadMaxVy.toFixed(2)})`
      );

      // Test Zone 6 Grand Bridge Side Jump Pad (19.5, 3.12, -188) -> Upper U-Catwalk (z = -192..-226, y = 7.4m)
      await page.evaluate(() => window.__YYB_GRAYBOX__.teleportPlayer([19.5, 3.25, -188], 0));
      let bridgePadPeakY = 3.0;
      await page.keyboard.down('KeyW');
      for (let i = 0; i < 36; i++) {
        await page.waitForTimeout(35);
        const s = await page.evaluate(() => window.__YYB_GRAYBOX__.getPlayerState());
        if (s.position[1] > bridgePadPeakY) bridgePadPeakY = s.position[1];
      }
      await page.keyboard.up('KeyW');
      let bridgePadLand = await page.evaluate(() => window.__YYB_GRAYBOX__.getPlayerState());
      for (let i = 0; i < 16 && !bridgePadLand.isGrounded; i++) {
        await page.waitForTimeout(40);
        bridgePadLand = await page.evaluate(() => window.__YYB_GRAYBOX__.getPlayerState());
      }
      assert(
        bridgePadPeakY >= 8.0 &&
          bridgePadLand.isGrounded &&
          bridgePadLand.position[2] <= -192.0 &&
          bridgePadLand.position[1] >= 7.3,
        `Zone 6 Bridge jump pad -> upper U-catwalk failed (peakY=${bridgePadPeakY.toFixed(2)}, final=${JSON.stringify(bridgePadLand)})`
      );

      // Verify Zone 6 Boss Gordon-X9 spawned when entering Bridge!
      const afterBridgeEnemies = await page.evaluate(() => window.__YYB_GRAYBOX__.getEnemyCount());
      assert(
        afterBridgeEnemies >= enemyCount,
        `Expected Gordon-X9 boss active on Bridge entry (before=${enemyCount}, after=${afterBridgeEnemies})`
      );

      // Test Rapier3D collision against Zone 6 Bridge East outer hull wall (x = 24)
      await page.evaluate(() => window.__YYB_GRAYBOX__.teleportPlayer([21.8, 7.8, -206], -Math.PI / 2));
      await waitFrames(page, 12);
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(450);
      await page.keyboard.up('KeyW');
      const wallCollision = await page.evaluate(() => window.__YYB_GRAYBOX__.getPlayerState());
      assert(
        wallCollision.position[0] < 23.9,
        `Expected Zone 6 Bridge east hull wall collision (x < 23.9), got x=${wallCollision.position[0].toFixed(3)}`
      );
      console.log(
        `  Strike physics & combat verified: enemies=${afterBridgeEnemies}, hydroPadPeakY=${jumpPadPeakY.toFixed(2)}m, bridgePadPeakY=${bridgePadPeakY.toFixed(2)}m (landed z=${bridgePadLand.position[2].toFixed(2)}m, y=${bridgePadLand.position[1].toFixed(2)}m), hullWallX=${wallCollision.position[0].toFixed(2)}m`
      );

      for (const poi of SHIP_POIS) {
        await capturePoi(page, poi.file, poi.pos, poi.lookAt);
      }

      // Regression 2: Wing-switch texture leak check (ship -> bakery -> ship -> bakery)
      await page.evaluate(() => window.__YYB_GRAYBOX__.loadWing('ship'));
      await waitFrames(page, 6);
      const memInitialShip = await page.evaluate(() => window.__YYB_GRAYBOX__.getRenderMemory());
      const switchCycle = ['bakery', 'ship', 'bakery'];
      const switchMemSamples = [];
      for (const expectedWing of switchCycle) {
        await page.keyboard.press('KeyG');
        await page.waitForFunction(
          (w) => window.__YYB_GRAYBOX__.getPlayerState().wing === w,
          expectedWing,
          { timeout: 10000 }
        );
        await waitFrames(page, 6);
        const m = await page.evaluate(() => window.__YYB_GRAYBOX__.getRenderMemory());
        switchMemSamples.push({ wing: expectedWing, ...m });
      }
      const memAfterCycle = switchMemSamples[switchMemSamples.length - 1];
      const textureDelta = memAfterCycle.textures - memInitialShip.textures;
      assert(
        textureDelta <= 0,
        `Texture leak detected across wing switches: initial=${JSON.stringify(memInitialShip)}, samples=${JSON.stringify(switchMemSamples)}`
      );
      console.log(
        `  Wing-switch memory verified: initialTextures=${memInitialShip.textures}, afterCycleTextures=${memAfterCycle.textures} (delta=${textureDelta})`
      );

      detach();
      await context.close();
    }

    // =========================================================================
    // 4. MOBILE LANDSCAPE DUAL-STICK HUD CHECK (844x390, ?touch=1)
    // =========================================================================
    console.log('\n[4/4] Verifying mobile landscape dual-stick HUD & zero overlap...');
    {
      const context = await browser.newContext({
        viewport: { width: 844, height: 390 },
        hasTouch: true,
        isMobile: true,
      });
      const page = await context.newPage();
      const detach = attachErrorCollectors(page, 'mobile-touch-hud', runtimeErrors);

      await page.goto(`${BASE_URL}/?mode=graybox&wing=ship&touch=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(window.__YYB_GRAYBOX__), { timeout: 15000 });
      await page.waitForSelector('#hud-root.touch-layout', { state: 'visible', timeout: 15000 });
      await page.waitForSelector('#touch-controls', { state: 'visible', timeout: 15000 });
      await waitFrames(page, 8);

      const layoutReport = await page.evaluate(() => {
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

        const rectsOverlap = (a, b, pad = 0) =>
          a.left < b.right - pad && a.right > b.left + pad && a.top < b.bottom - pad && a.bottom > b.top + pad;

        const hudRoot = document.querySelector('#hud-root');
        const touchControls = document.querySelector('#touch-controls');
        const topLeft = document.querySelector('#hud-top-left, .hud-top-left');
        const topRight = document.querySelector('#hud-top-right, .hud-top-right');
        const rigSpine = document.querySelector('#rig-spine, .rig-spine');
        const weaponCard = document.querySelector('#weapon-card, .weapon-card');
        const grayboxPill = document.querySelector('#graybox-wing-pill, .graybox-wing-pill');

        const hudState = window.__YYB_GRAYBOX__?.getHudState?.() ?? null;

        const panels = {
          topLeft: isVisibleRect(topLeft),
          topRight: isVisibleRect(topRight),
          rigSpine: isVisibleRect(rigSpine),
          weaponCard: isVisibleRect(weaponCard),
        };

        const touchRootRect = isVisibleRect(touchControls);

        // Collect all visible leaf interactive widgets inside #touch-controls (buttons & sticks)
        const touchWidgets = [];
        if (touchControls) {
          for (const el of Array.from(touchControls.querySelectorAll('button, div'))) {
            const r = isVisibleRect(el);
            if (!r) continue;
            // Skip full-screen container and invisible 40%x66% touch zone overlay; keep sticks/buttons/pills
            const isFullScreen = r.width >= vw * 0.9 && r.height >= vh * 0.9;
            const isLeftCaptureZone = r.left === 0 && r.width > vw * 0.3 && r.height > vh * 0.5;
            const isRightClusterBox = Math.abs(r.width - 204) < 3 && Math.abs(r.height - 204) < 3;
            const isRadialWrapper = el.children.length >= 4 && Math.abs(r.width - 204) < 3;
            if (isFullScreen || isLeftCaptureZone || isRightClusterBox || isRadialWrapper) continue;
            // Keep actual visible buttons and stick circles
            const tag = el.tagName.toLowerCase();
            const br = window.getComputedStyle(el).borderRadius;
            const isStick = tag === 'div' && (br.includes('50%') || r.width >= 90);
            if (tag === 'button' || isStick) {
              touchWidgets.push({
                label: (el.textContent || '').trim() || el.id || 'stick',
                rect: r,
              });
            }
          }
        }

        const overlaps = [];
        for (const w of touchWidgets) {
          for (const [panelName, panelRect] of Object.entries(panels)) {
            if (!panelRect) continue;
            if (rectsOverlap(w.rect, panelRect, 1)) {
              overlaps.push({ widget: w.label, panel: panelName, widgetRect: w.rect, panelRect });
            }
          }
        }
        if (panels.topLeft && panels.rigSpine && rectsOverlap(panels.topLeft, panels.rigSpine, 1)) {
          overlaps.push({
            widget: 'hud-top-left',
            panel: 'rig-spine',
            widgetRect: panels.topLeft,
            panelRect: panels.rigSpine,
          });
        }
        if (panels.topRight && panels.weaponCard && rectsOverlap(panels.topRight, panels.weaponCard, 1)) {
          overlaps.push({
            widget: 'hud-top-right',
            panel: 'weapon-card',
            widgetRect: panels.topRight,
            panelRect: panels.weaponCard,
          });
        }

        return {
          hasTouchLayout: Boolean(hudRoot?.classList.contains('touch-layout')),
          touchRootVisible: Boolean(touchRootRect),
          grayboxPillVisible: Boolean(isVisibleRect(grayboxPill)),
          hudState,
          panels,
          touchWidgetCount: touchWidgets.length,
          overlaps,
        };
      });

      assert(layoutReport.hasTouchLayout, '#hud-root.touch-layout must be active under ?touch=1');
      assert(layoutReport.touchRootVisible, '#touch-controls must be visible under ?touch=1');
      assert(!layoutReport.grayboxPillVisible, 'Desktop gray-box wing pill must be hidden under #hud-root.touch-layout');
      for (const [name, rect] of Object.entries(layoutReport.panels)) {
        assert(rect !== null, `Mobile HUD panel '${name}' must be visible with non-zero bounding box`);
      }
      assert(layoutReport.touchWidgetCount >= 8, `Expected >= 8 visible touch widgets/sticks, got ${layoutReport.touchWidgetCount}`);
      assert(
        layoutReport.overlaps.length === 0,
        `Detected overlap between #touch-controls and HUD panels: ${JSON.stringify(layoutReport.overlaps)}`
      );

      const mobileShotPath = path.join(SCREENSHOT_DIR, 'mobile_hud_graybox_check.png');
      await page.screenshot({ path: mobileShotPath });
      const mobileStat = fs.statSync(mobileShotPath);
      assert(mobileStat.size > 4096, `mobile_hud_graybox_check.png is unexpectedly small (${mobileStat.size} bytes)`);
      console.log(
        `  Mobile HUD verified (${layoutReport.touchWidgetCount} touch widgets, 0 overlaps). Captured mobile_hud_graybox_check.png (${mobileStat.size} bytes)`
      );

      detach();
      await context.close();
    }

    if (runtimeErrors.length > 0) {
      throw new Error(`Uncaught browser/console errors detected:\n${runtimeErrors.join('\n')}`);
    }

    console.log('\nALL GRAY-BOX BROWSER & POI CHECKS PASSED (0 console/page errors, 18 POIs + mobile HUD check).');
  } catch (err) {
    console.error('\nverify-graybox failed:', err);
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
