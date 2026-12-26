import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const BIBLE_ROOT = path.join(REPO_ROOT, 'bible');
const EXISTING_APPROVED_DIR =
  'C:\\Users\\e4ric\\.gemini\\antigravity\\brain\\382d544e-fe81-4bf6-bbeb-492fe8d38ec0';

const EXISTING_APPROVED_FILES = [
  'yum_yums_bakery_act1_concept_v2_1798249676659.jpg',
  'yum_yums_bakery_act2_corridor_1798249654362.jpg',
  'yum_yums_bakery_act3_mess_hall_v2_1798249675238.jpg',
  'yum_yums_bakery_act4_galley_bridge_boss_1798249655963.jpg',
  'flour_sifter_scattergun_turnaround_v2_1798250316857.jpg',
  'retro_hand_mixer_turnaround_v3_1798250340872.jpg',
  'cookie_press_spritz_gun_turnaround_1798250377753.jpg',
  'whipped_cream_siphon_turnaround_final_1798250335014.jpg',
  'heavy_wooden_rolling_pin_turnaround_v2_1798250317737.jpg',
];

const GENERATED_ASSET_FILES = [
  // 6 new weapons
  'assets/weapons/chef_knife_turnaround.png',
  'assets/weapons/frosting_piping_bag_turnaround.png',
  'assets/weapons/kitchen_blowtorch_turnaround.png',
  'assets/weapons/waffle_iron_shield_turnaround.png',
  'assets/weapons/espresso_steam_wand_turnaround.png',
  'assets/weapons/pie_server_boomerang_turnaround.png',
  // 4 hero props
  'assets/props/prop_stand_mixer_turnaround.png',
  'assets/props/prop_brick_oven_turnaround.png',
  'assets/props/prop_recipe_pedestal_turnaround.png',
  'assets/props/prop_laser_lock_turnaround.png',
  // 5 separated riggable character sheets
  'assets/characters/alien_trooper_rig_sheet.png',
  'assets/characters/alien_scavenger_rig_sheet.png',
  'assets/characters/gordon_x9_rig_sheet.png',
  'assets/characters/chef_protagonist_body_rig_sheet.png',
  'assets/characters/chef_protagonist_fp_arms_rig_sheet.png',
  // 2 seamless texture swatch grids
  'assets/textures/textures_bakery_swatches.png',
  'assets/textures/textures_epicurean_swatches.png',
  // 2 character action/pose keyframe sheets
  'assets/poses/poses_chef_keyframes.png',
  'assets/poses/poses_aliens_comedy_keyframes.png',
  // 1 wing environment concept render
  'assets/concepts/concept_holding_cell_cryo_wing.png',
];

const BLUEPRINT_FILES = [
  'blueprints/bakery_topdown_blueprint.svg',
  'blueprints/bakery_topdown_blueprint.png',
  'blueprints/bakery_side_cutaway_blueprint.svg',
  'blueprints/bakery_side_cutaway_blueprint.png',
  'blueprints/epicurean_topdown_blueprint.svg',
  'blueprints/epicurean_topdown_blueprint.png',
  'blueprints/epicurean_side_cutaway_blueprint.svg',
  'blueprints/epicurean_side_cutaway_blueprint.png',
];

const SPEC_FILES = [
  'specs/weapons_moving_parts.md',
  'specs/character_parts_rigging.md',
  'specs/level_layout_metrics.md',
];

const GRAYBOX_SCREENSHOT_FILES = [
  'screenshots/graybox/poi_01_bakery_spawn_overview.png',
  'screenshots/graybox/poi_02_bakery_prep_island.png',
  'screenshots/graybox/poi_03_bakery_brick_oven_backwall.png',
  'screenshots/graybox/poi_04_bakery_storefront_window.png',
  'screenshots/graybox/poi_05_bakery_skylight_vertical.png',
  'screenshots/graybox/poi_06_ship_holding_cell_vent.png',
  'screenshots/graybox/poi_07_ship_detention_cellblock.png',
  'screenshots/graybox/poi_08_ship_cargo_trench_entry.png',
  'screenshots/graybox/poi_09_ship_cargo_crossbridge.png',
  'screenshots/graybox/poi_10_ship_atrium_3tier_hub.png',
  'screenshots/graybox/poi_11_ship_atrium_tier3_gantry.png',
  'screenshots/graybox/poi_12_ship_messhall_overlook.png',
  'screenshots/graybox/poi_13_ship_messhall_mixer_vent.png',
  'screenshots/graybox/poi_14_ship_subzero_freezer.png',
  'screenshots/graybox/poi_15_ship_hydroponics_sunken_basin.png',
  'screenshots/graybox/poi_16_ship_hydroponics_control_deck.png',
  'screenshots/graybox/poi_17_ship_orbital_promenade.png',
  'screenshots/graybox/poi_18_ship_bridge_entrance_runway.png',
  'screenshots/graybox/poi_19_ship_bridge_upper_catwalk.png',
  'screenshots/graybox/poi_20_ship_bridge_boss_shuttle.png',
  'screenshots/graybox/mobile_hud_graybox_check.png',
];

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

function normalizeTargetPath(rawTarget) {
  let t = rawTarget.trim();
  if (t.startsWith('<') && t.endsWith('>')) {
    t = t.slice(1, -1).trim();
  } else {
    // Strip optional markdown link title: path/to/file "title"
    const titleMatch = t.match(/^(\S+)\s+["'(]/);
    if (titleMatch) t = titleMatch[1];
  }
  // Ignore external protocols or same-page anchors
  if (!t || t.startsWith('#') || /^(https?:|mailto:|data:|javascript:)/i.test(t)) {
    return null;
  }
  // Strip #fragment or ?query
  t = t.split('#')[0].split('?')[0].trim();
  if (!t) return null;

  if (/^file:\/\//i.test(t)) {
    t = fileURLToPath(t);
  }
  try {
    t = decodeURIComponent(t);
  } catch {
    // Keep as-is if not URI-encoded
  }
  return t;
}

function extractMarkdownFileLinks(markdownContent) {
  const links = [];

  // 1. Standard Markdown links & images: [label](target) or ![alt](target)
  const mdRegex = /!?\[[^\]]*\]\(([^)\n]+)\)/g;
  let match;
  while ((match = mdRegex.exec(markdownContent)) !== null) {
    const norm = normalizeTargetPath(match[1]);
    if (norm) links.push({ raw: match[1], resolvedRaw: norm });
  }

  // 2. HTML src="..." / href="..."
  const htmlRegex = /\b(?:src|href)\s*=\s*["']([^"']+)["']/gi;
  while ((match = htmlRegex.exec(markdownContent)) !== null) {
    const norm = normalizeTargetPath(match[1]);
    if (norm) links.push({ raw: match[1], resolvedRaw: norm });
  }

  return links;
}

function resolveLinkTarget(mdFilePath, target) {
  // Windows drive-letter path (C:\... or C:/...) or UNC path (\\...)
  if (/^[a-zA-Z]:[\\/]/.test(target) || target.startsWith('\\\\')) {
    return path.normalize(target);
  }
  // POSIX-style drive path from git-bash (/c/Users/...)
  const posixDrive = target.match(/^\/([a-zA-Z])\/(.*)$/);
  if (posixDrive) {
    return path.normalize(`${posixDrive[1].toUpperCase()}:/${posixDrive[2]}`);
  }
  // Relative path resolved against the markdown file's directory
  return path.resolve(path.dirname(mdFilePath), target);
}

function run() {
  const failures = [];

  const checkNonEmpty = (relPath) => {
    const full = path.join(BIBLE_ROOT, relPath);
    if (!fs.existsSync(full)) {
      failures.push(`Missing required file: bible/${relPath}`);
      return null;
    }
    const stat = fs.statSync(full);
    if (!stat.isFile() || stat.size === 0) {
      failures.push(`File is empty or not a regular file: bible/${relPath}`);
      return null;
    }
    return full;
  };

  console.log('[1/4] Checking required Bible deliverables exist and are non-empty...');
  const expectedBibleRelPaths = [
    'README.md',
    ...GENERATED_ASSET_FILES,
    ...BLUEPRINT_FILES,
    ...SPEC_FILES,
    ...GRAYBOX_SCREENSHOT_FILES,
  ];
  for (const rel of expectedBibleRelPaths) {
    checkNonEmpty(rel);
  }

  console.log('[2/4] Checking non-duplication of the 9 existing approved images...');
  const approvedEntries = new Map();
  for (const name of EXISTING_APPROVED_FILES) {
    const full = path.join(EXISTING_APPROVED_DIR, name);
    if (!fs.existsSync(full)) {
      failures.push(`Existing approved image missing on disk: ${full}`);
    } else {
      approvedEntries.set(name, {
        fullPath: path.normalize(full),
        sha256: sha256File(full),
      });
    }
  }

  const allBibleFiles = walkFiles(BIBLE_ROOT);
  const approvedHashes = new Map([...approvedEntries.entries()].map(([name, info]) => [info.sha256, name]));
  for (const bibleFile of allBibleFiles) {
    const base = path.basename(bibleFile);
    if (approvedEntries.has(base)) {
      failures.push(`Duplicated approved image filename inside bible/: ${bibleFile}`);
      continue;
    }
    const ext = path.extname(bibleFile).toLowerCase();
    if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
      const digest = sha256File(bibleFile);
      if (approvedHashes.has(digest)) {
        failures.push(
          `Duplicated approved image content (SHA-256 match with ${approvedHashes.get(digest)}) inside bible/: ${bibleFile}`
        );
      }
    }
  }

  console.log('[3/4] Validating all local links in bible/README.md and bible/specs/*.md...');
  const markdownFiles = [
    path.join(BIBLE_ROOT, 'README.md'),
    ...SPEC_FILES.map((s) => path.join(BIBLE_ROOT, s)),
  ].filter((f) => fs.existsSync(f));

  const readmePath = path.join(BIBLE_ROOT, 'README.md');
  const readmeLinkedPaths = new Set();

  for (const mdFile of markdownFiles) {
    const content = fs.readFileSync(mdFile, 'utf8');
    const links = extractMarkdownFileLinks(content);
    for (const link of links) {
      const resolved = resolveLinkTarget(mdFile, link.resolvedRaw);
      if (!fs.existsSync(resolved)) {
        failures.push(
          `Broken local file link in ${path.relative(REPO_ROOT, mdFile)}: "${link.raw}" -> ${resolved}`
        );
      } else if (path.resolve(mdFile) === path.resolve(readmePath)) {
        readmeLinkedPaths.add(path.normalize(resolved).toLowerCase());
      }
    }
  }

  console.log('[4/4] Verifying bible/README.md links all assets, blueprints, specs, POIs, and 9 approved images...');
  if (fs.existsSync(readmePath)) {
    const readmeText = fs.readFileSync(readmePath, 'utf8');

    for (const rel of [...GENERATED_ASSET_FILES, ...BLUEPRINT_FILES, ...SPEC_FILES, ...GRAYBOX_SCREENSHOT_FILES]) {
      const expectedFull = path.normalize(path.join(BIBLE_ROOT, rel)).toLowerCase();
      if (!readmeLinkedPaths.has(expectedFull)) {
        failures.push(`bible/README.md is missing a valid Markdown/HTML link to: bible/${rel}`);
      }
    }

    for (const [name, info] of approvedEntries.entries()) {
      const linkedDirect = readmeLinkedPaths.has(info.fullPath.toLowerCase());
      const mentioned = readmeText.includes(name);
      if (!linkedDirect && !mentioned) {
        failures.push(`bible/README.md does not link to existing approved asset: ${info.fullPath}`);
      } else if (!linkedDirect) {
        failures.push(
          `bible/README.md mentions ${name} without a valid resolvable link to ${info.fullPath}`
        );
      }
    }
  }

  if (failures.length > 0) {
    console.error(`\nverify-bible FAILED with ${failures.length} issue(s):`);
    for (const f of failures) {
      console.error(`  - ${f}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    `\nALL BIBLE INTEGRITY CHECKS PASSED (${GENERATED_ASSET_FILES.length} generated assets, ${BLUEPRINT_FILES.length} blueprint files, ${SPEC_FILES.length} spec docs, ${GRAYBOX_SCREENSHOT_FILES.length} gray-box screenshots, ${EXISTING_APPROVED_FILES.length} non-duplicated approved assets linked, 0 broken links).`
  );
}

run();
