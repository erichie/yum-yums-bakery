import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'bible', 'blueprints');

// ============================================================================
// 1. TOP-DOWN 6-ZONE STRIKE BLUEPRINT (2560 x 1440)
// World span: X in [-84, +84] (168m), Z in [+16, -248] (264m)
// Map viewport: left=70, top=115, width=1560, height=1255
// Scale: 4.55 px/m -> 168m = 764.4px (X), 264m = 1201.2px (Z)
// Wait: let's orient Z horizontally (South on left -> North on right) OR keep North UP!
// Keeping North UP with generous horizontal width for the 168m West-East wings:
// Scale s = 4.65 px/m:
//   Width: 168 * 4.65 = 781.2px -> center X at cx = 860 (spans x=469..1251, plenty of room!)
//   Height: 264 * 4.65 = 1227.6px -> Z=+16 at y=1365, Z=-248 at y=137.4!
// Even better: use s = 4.75 px/m -> 168m = 798px, 264m = 1254px (y=1380 down to y=126)!
// Wait: if cx = 780, then West (-84) = 381, East (+84) = 1179.
// Left margin (40..360) holds Zone Callouts & Strike Pacing Beat Chart!
// Right margin (1210..2510) holds Canonical POI-06..POI-20 Directory, Encounter Roster & Legend!
// Wait: let's make the map HUGE and crystal-clear! Use s = 4.75 px/m, cx = 820 (map spans x=421..1219, y=126..1380)!
// ============================================================================

function generateTopDownSvg() {
  const S = 4.72;
  const CX = 860;
  const Z_TOP = -248;
  const Y_TOP = 128;

  const mx = (wx) => +(CX + wx * S).toFixed(1);
  const my = (wz) => +(Y_TOP + (wz - Z_TOP) * S).toFixed(1);
  const rect = (xMin, xMax, zNorth, zSouth, attrs) => {
    const x = mx(xMin);
    const y = my(zNorth);
    const w = +((xMax - xMin) * S).toFixed(1);
    const h = +((zSouth - zNorth) * S).toFixed(1);
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${attrs}/>`;
  };
  const line = (x1, z1, x2, z2, attrs) =>
    `<line x1="${mx(x1)}" y1="${my(z1)}" x2="${mx(x2)}" y2="${my(z2)}" ${attrs}/>`;
  const circ = (wx, wz, rPx, attrs) =>
    `<circle cx="${mx(wx)}" cy="${my(wz)}" r="${rPx}" ${attrs}/>`;
  const poly = (pts, attrs) =>
    `<polyline points="${pts.map(([x, z]) => `${mx(x)},${my(z)}`).join(' ')}" ${attrs}/>`;

  // Room shells (walkable floor regions)
  const rooms = [
    // Zone 1: Holding Cell #4 + Secret Vent Alley + Cellblock Pit + Exit Airlock
    rect(-5, 5, 6, 16, 'fill="#142336" stroke="#4cc9f0" stroke-width="2"'),
    rect(-13, -5, 6, 13, 'fill="#182b3f" stroke="#f72585" stroke-width="1.5" stroke-dasharray="5,4"'),
    rect(-14, 14, -16, 6, 'fill="#142336" stroke="#4cc9f0" stroke-width="2.2"'),
    rect(-5, 5, -26, -16, 'fill="#132033" stroke="#4cc9f0" stroke-width="2"'),
    // Zone 2: Cryo-Cargo Conveyor Trench
    rect(-18, 18, -82, -26, 'fill="#142238" stroke="#4cc9f0" stroke-width="2.4"'),
    // Zone 3: 3-Tier Central Culinary Atrium
    rect(-22, 22, -126, -82, 'fill="#182742" stroke="#56cfe1" stroke-width="2.6"'),
    // Zone 4A: West Mess Hall + Entry + Test Kitchen + Dry Goods Vault + Sub-Zero Freezer + Cryo Return
    rect(-38, -22, -112, -88, 'fill="#1a223a" stroke="#b5179e" stroke-width="2"'),
    rect(-68, -38, -124, -86, 'fill="#1c223c" stroke="#f72585" stroke-width="2.4"'),
    rect(-64, -48, -86, -76, 'fill="#221f3d" stroke="#ffbe0b" stroke-width="1.8" stroke-dasharray="6,4"'),
    rect(-84, -68, -134, -94, 'fill="#142b42" stroke="#48cae4" stroke-width="2.4"'),
    rect(-68, -22, -134, -124, 'fill="#15263d" stroke="#72efdd" stroke-width="1.8" stroke-dasharray="6,4"'),
    // Zone 4B: East Hydroponics Entry + Sunken Bio-Dome + Upper Control Deck + High Return Walkway
    rect(22, 38, -110, -98, 'fill="#132b3b" stroke="#2ec4b6" stroke-width="2"'),
    rect(38, 70, -124, -86, 'fill="#0f2f3f" stroke="#2cf4e6" stroke-width="2.4"'),
    rect(68, 84, -124, -90, 'fill="#15324a" stroke="#4cc9f0" stroke-width="2.4"'),
    rect(22, 70, -134, -124, 'fill="#162d47" stroke="#72efdd" stroke-width="1.8" stroke-dasharray="6,4"'),
    // Zone 5: Orbital Viewing Promenade (Pre-Boss Gauntlet)
    rect(-16, 16, -184, -126, 'fill="#192542" stroke="#90e0ef" stroke-width="2.4"'),
    // Zone 6: Grand Galley Bridge Sanctum + Escape Shuttle Hangar Bay
    rect(-24, 24, -236, -184, 'fill="#1a2144" stroke="#ff5da2" stroke-width="2.8"'),
    rect(12, 24, -248, -236, 'fill="#192e42" stroke="#ffbe0b" stroke-width="2.2"'),
  ].join('\n    ');

  // Elevated catwalks / mezzanines / bridges (dashed cyan-blue overlay)
  const catwalks = [
    // Zone 1 Upper Security Catwalk (Y=3.8m)
    rect(-14, 14, -16, -12, 'fill="#2cf4e6" fill-opacity="0.16" stroke="#2cf4e6" stroke-width="1.5" stroke-dasharray="4,3"'),
    rect(-14, -9, -12, 2, 'fill="#2cf4e6" fill-opacity="0.14" stroke="#2cf4e6" stroke-width="1.4" stroke-dasharray="4,3"'),
    rect(9, 14, -12, 2, 'fill="#2cf4e6" fill-opacity="0.14" stroke="#2cf4e6" stroke-width="1.4" stroke-dasharray="4,3"'),
    // Zone 2 Overhead Crane Gantries & Cross-Bridge (Y=4.4m)
    rect(-18, -12.5, -76, -32, 'fill="#2cf4e6" fill-opacity="0.16" stroke="#2cf4e6" stroke-width="1.5" stroke-dasharray="5,3"'),
    rect(12.5, 18, -76, -32, 'fill="#2cf4e6" fill-opacity="0.16" stroke="#2cf4e6" stroke-width="1.5" stroke-dasharray="5,3"'),
    rect(-12.5, 12.5, -56.5, -51.5, 'fill="#2cf4e6" fill-opacity="0.22" stroke="#2cf4e6" stroke-width="1.8"'),
    // Zone 3 Tier 2 Mezzanine Ring (Y=4.2m) + Tier 3 Upper Reactor Gantry (Y=8.4m)
    rect(-22, -17.5, -126, -82, 'fill="#2cf4e6" fill-opacity="0.15" stroke="#2cf4e6" stroke-width="1.3" stroke-dasharray="4,3"'),
    rect(17.5, 22, -126, -82, 'fill="#2cf4e6" fill-opacity="0.15" stroke="#2cf4e6" stroke-width="1.3" stroke-dasharray="4,3"'),
    rect(-17.5, 17.5, -86.5, -82, 'fill="#2cf4e6" fill-opacity="0.15" stroke="#2cf4e6" stroke-width="1.3" stroke-dasharray="4,3"'),
    rect(-17.5, 17.5, -126, -121.5, 'fill="#2cf4e6" fill-opacity="0.15" stroke="#2cf4e6" stroke-width="1.3" stroke-dasharray="4,3"'),
    rect(-18, 18, -106, -102, 'fill="#ffbe0b" fill-opacity="0.22" stroke="#ffbe0b" stroke-width="1.8"'),
    // Zone 4A Cafeteria Overlook Balcony (Y=3.8m)
    rect(-48, -36, -93, -86, 'fill="#2cf4e6" fill-opacity="0.18" stroke="#2cf4e6" stroke-width="1.5"'),
    // Zone 4B Mid-Tier Chasm Bridges (Y=2.2m) & Upper Control Deck (Y=6.0m)
    rect(42, 68, -106, -102, 'fill="#2cf4e6" fill-opacity="0.22" stroke="#2cf4e6" stroke-width="1.6"'),
    rect(53, 57, -118, -90, 'fill="#2cf4e6" fill-opacity="0.22" stroke="#2cf4e6" stroke-width="1.6"'),
    rect(68, 84, -124, -90, 'fill="#ffbe0b" fill-opacity="0.14" stroke="#ffbe0b" stroke-width="1.6" stroke-dasharray="5,3"'),
    // Zone 5 Elevated Sniper Alcoves (Y=4.5m)
    rect(-16, -11, -166, -152, 'fill="#2cf4e6" fill-opacity="0.18" stroke="#2cf4e6" stroke-width="1.5"'),
    rect(11, 16, -166, -152, 'fill="#2cf4e6" fill-opacity="0.18" stroke="#2cf4e6" stroke-width="1.5"'),
    // Zone 6 Wraparound Upper U-Catwalks (Y=7.4m)
    rect(-22, -17, -226, -190, 'fill="#2cf4e6" fill-opacity="0.18" stroke="#2cf4e6" stroke-width="1.6"'),
    rect(17, 22, -226, -190, 'fill="#2cf4e6" fill-opacity="0.18" stroke="#2cf4e6" stroke-width="1.6"'),
    rect(-17, 17, -194, -190, 'fill="#2cf4e6" fill-opacity="0.18" stroke="#2cf4e6" stroke-width="1.6"'),
  ].join('\n    ');

  // Cover blocks, conveyor, pillars, boss dais, spice vats, islands
  const cover = [
    // Zone 2 Center Conveyor + Shipping Crates
    rect(-2.4, 2.4, -74, -32, 'fill="#334155" stroke="#64748b" stroke-width="1.2"'),
    rect(-10, -7, -41, -35, 'fill="#475569" stroke="#94a3b8" stroke-width="1.1"'),
    rect(7, 10, -41, -35, 'fill="#475569" stroke="#94a3b8" stroke-width="1.1"'),
    rect(-10, -7, -53, -47, 'fill="#475569" stroke="#94a3b8" stroke-width="1.1"'),
    rect(7, 10, -53, -47, 'fill="#475569" stroke="#94a3b8" stroke-width="1.1"'),
    rect(-10, -7, -65, -59, 'fill="#475569" stroke="#94a3b8" stroke-width="1.1"'),
    rect(7, 10, -65, -59, 'fill="#475569" stroke="#94a3b8" stroke-width="1.1"'),
    rect(-4, 4, -71.5, -68.5, 'fill="#475569" stroke="#94a3b8" stroke-width="1.2"'),
    // Zone 3 Reactor Core Plinth + Barricades
    rect(-4, 4, -108, -100, 'fill="#3b2c5c" stroke="#ff5da2" stroke-width="1.8"'),
    circ(0, -104, 12, 'fill="none" stroke="#ffbe0b" stroke-width="2.2"'),
    rect(-13, -9, -96, -92, 'fill="#475569" stroke="#94a3b8" stroke-width="1"'),
    rect(9, 13, -96, -92, 'fill="#475569" stroke="#94a3b8" stroke-width="1"'),
    rect(-13, -9, -116, -112, 'fill="#475569" stroke="#94a3b8" stroke-width="1"'),
    rect(9, 13, -116, -112, 'fill="#475569" stroke="#94a3b8" stroke-width="1"'),
    // Zone 4A Test Kitchen Prep Islands + Freezer Racks
    rect(-56, -52, -106, -102, 'fill="#5c3a4d" stroke="#ff5da2" stroke-width="1.4"'),
    rect(-50, -46, -98, -94, 'fill="#475569" stroke="#94a3b8" stroke-width="1"'),
    rect(-62, -58, -114, -110, 'fill="#475569" stroke="#94a3b8" stroke-width="1"'),
    rect(-50, -46, -116, -112, 'fill="#475569" stroke="#94a3b8" stroke-width="1"'),
    rect(-77, -75, -108, -100, 'fill="#334e68" stroke="#72efdd" stroke-width="1"'),
    rect(-77, -75, -120, -112, 'fill="#334e68" stroke="#72efdd" stroke-width="1"'),
    // Zone 4B Spice Vats
    ...[
      [46, -94],
      [46, -114],
      [56, -104],
      [64, -94],
      [64, -114],
      [56, -90],
    ].map(([vx, vz]) => circ(vx, vz, 7, 'fill="#0e7490" stroke="#2cf4e6" stroke-width="1.4"')),
    // Zone 5 Promenade Ramps & Cover Shields
    rect(-6, 6, -150, -142, 'fill="#263859" stroke="#90e0ef" stroke-width="1.2" stroke-dasharray="3,2"'),
    rect(-6, 6, -172, -164, 'fill="#263859" stroke="#90e0ef" stroke-width="1.2" stroke-dasharray="3,2"'),
    rect(-10, -5, -137, -135, 'fill="#475569" stroke="#94a3b8" stroke-width="1"'),
    rect(5, 10, -137, -135, 'fill="#475569" stroke="#94a3b8" stroke-width="1"'),
    rect(-9, -4, -158, -156, 'fill="#475569" stroke="#94a3b8" stroke-width="1"'),
    rect(4, 9, -158, -156, 'fill="#475569" stroke="#94a3b8" stroke-width="1"'),
    // Zone 6 Bridge Cover Pillars + Center Mirror Runway + Boss Dais + Escape Shuttle
    rect(-4.5, 4.5, -225, -187, 'fill="#0f3d56" fill-opacity="0.55" stroke="#2cf4e6" stroke-width="1.4"'),
    ...[
      [-10, -196],
      [10, -196],
      [-10, -210],
      [10, -210],
      [-10, -224],
      [10, -224],
    ].map(([px, pz]) => rect(px - 1.3, px + 1.3, pz - 1.3, pz + 1.3, 'fill="#475569" stroke="#cbd5e1" stroke-width="1.2"')),
    rect(-6, 6, -234, -226, 'fill="#591c3e" stroke="#ff5da2" stroke-width="2"'),
    rect(16, 20, -244, -240, 'fill="#3b4c63" stroke="#ffbe0b" stroke-width="1.8"'),
  ].join('\n    ');

  // Flow arrows (Main Strike Push, Flank Loops, Return Shortcuts)
  const flows = [
    // Primary Spine (Detention -> Cargo -> Atrium -> Promenade -> Bridge)
    poly([[0, 12], [0, -20], [0, -82], [0, -126], [0, -184], [0, -226]], 'fill="none" stroke="#38bdf8" stroke-width="2.4" stroke-dasharray="10,6" marker-end="url(#arrowCyan)"'),
    // West Branch Exploration & Zero-Backtrack Loop
    poly([[-18, -104], [-54, -104], [-76, -108], [-76, -129], [-20, -129], [-14, -122]], 'fill="none" stroke="#f472b6" stroke-width="2.2" stroke-dasharray="8,5" marker-end="url(#arrowPink)"'),
    // East Branch Exploration & Zero-Backtrack High Return Loop
    poly([[18, -104], [55, -104], [76, -104], [76, -129], [20, -129], [16, -122]], 'fill="none" stroke="#2dd4bf" stroke-width="2.2" stroke-dasharray="8,5" marker-end="url(#arrowTeal)"'),
    // Secret Vent Bypasses (Detention & Mess Hall Dry Goods Vault)
    poly([[-5, 11], [-9, 11], [-9, 4]], 'fill="none" stroke="#ffbe0b" stroke-width="1.8" stroke-dasharray="4,3"'),
    poly([[-56, -88], [-56, -80]], 'fill="none" stroke="#ffbe0b" stroke-width="1.8" stroke-dasharray="4,3"'),
  ].join('\n    ');

  // Jump pads (cyan rings)
  const jumpPads = [
    [10.5, -1.5],
    [15.0, -33],
    [-15.5, -88],
    [15.5, -88],
    [-15.5, -120],
    [15.5, -120],
    [-18.5, -104],
    [18.5, -104],
    [44, -104],
    [64, -104],
    [62, -96],
    [62, -112],
    [-19.5, -188],
    [19.5, -188],
    [-19.5, -230],
    [19.5, -230],
  ]
    .map(([x, z]) => circ(x, z, 5.2, 'fill="#06b6d4" fill-opacity="0.35" stroke="#2cf4e6" stroke-width="1.8"'))
    .join('\n    ');

  // Power Couplings + Recipe Pages (#1-#7)
  const pickups = [
    // Recipe Pages #1..#7 (gold diamonds)
    [10.5, -3.5, 'P1'],
    [-15.5, -72, 'P2'],
    [0, -104, 'P3'],
    [-56, -80, 'P4'],
    [-80, -98, 'P5'],
    [56, -120, 'P6'],
    [0, -230, 'P7'],
  ]
    .map(([x, z, lbl]) => {
      const cx = mx(x);
      const cy = my(z);
      return `<g><polygon points="${cx},${cy - 7} ${cx + 7},${cy} ${cx},${cy + 7} ${cx - 7},${cy}" fill="#ffbe0b" stroke="#0f172a" stroke-width="1.2"/><text x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="8" font-weight="800" fill="#0f172a">${lbl}</text></g>`;
    })
    .join('\n    ');

  const couplings = [
    [-78, -126, 'W-PWR'],
    [78, -114, 'E-PWR'],
  ]
    .map(([x, z, lbl]) => {
      const cx = mx(x);
      const cy = my(z);
      return `<g><rect x="${cx - 10}" y="${cy - 8}" width="20" height="16" rx="3" fill="#ff5da2" stroke="#fff" stroke-width="1.3"/><text x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="7" font-weight="800" fill="#fff">${lbl}</text></g>`;
    })
    .join('\n    ');

  // Enemy Encounter Dots (37 enemies across 6 encounters + Boss)
  const enemies = [
    // Enc 1: Detention
    [-3, -4], [4, -7], [0, -12], [-8, -14],
    // Enc 2: Cargo Trench
    [-4, -40], [5, -44], [-6, -54], [6, -54], [12, -62], [0, -68],
    // Enc 3: Atrium
    [-8, -94], [8, -98], [-18, -104], [18, -108], [0, -114], [10, -118],
    // Enc 4A: Mess Hall & Freezer
    [-46, -98], [-53, -104], [-44, -112], [-58, -114], [-64, -104], [-74, -104], [-76, -118], [-74, -126],
    // Enc 4B: Hydroponics
    [46, -100], [52, -114], [55, -96], [60, -108], [72, -100], [74, -112], [76, -118],
    // Enc 5: Orbital Promenade
    [-6, -138], [6, -144], [-13, -158], [13, -158], [0, -162], [-5, -176], [5, -176],
    // Enc 6: Boss + Bridge Add Spawns
    [0, -230],
  ]
    .map(([x, z], i) => {
      const isBoss = i === 38;
      return circ(x, z, isBoss ? 8 : 3.4, isBoss ? 'fill="#ff2a6d" stroke="#fff" stroke-width="2"' : 'fill="#fb7185" stroke="#1e1b4b" stroke-width="0.9"');
    })
    .join('\n    ');

  // Zone Titles on Map
  const zoneLabels = [
    [0, 14, 'ZONE 1: DETENTION BLOCK', '#4cc9f0'],
    [0, -29, 'ZONE 2: CRYO-CARGO CONVEYOR TRENCH', '#4cc9f0'],
    [0, -84.5, 'ZONE 3: 3-TIER CULINARY ATRIUM', '#56cfe1'],
    [-53, -89, 'ZONE 4A: MESS HALL & TEST KITCHEN', '#f472b6'],
    [-76, -96.5, 'FREEZER', '#72efdd'],
    [54, -89, 'ZONE 4B: HYDROPONICS BIO-DOME', '#2cf4e6'],
    [76, -92.5, 'CTRL DECK', '#ffbe0b'],
    [0, -130, 'ZONE 5: ORBITAL PROMENADE GAUNTLET', '#90e0ef'],
    [0, -187.5, 'ZONE 6: GRAND GALLEY BRIDGE SANCTUM', '#ff5da2'],
    [18, -246, 'SHUTTLE BAY', '#ffbe0b'],
  ]
    .map(
      ([x, z, txt, col]) =>
        `<text x="${mx(x)}" y="${my(z)}" text-anchor="middle" font-size="11" font-weight="800" letter-spacing="1.1" fill="${col}">${txt}</text>`
    )
    .join('\n    ');

  // POI Callout Markers on Map
  const pois = [
    ['POI-06', 0, 12, 'Z1: Holding Cell #4 + Secret Vent Bypass'],
    ['POI-07', -8, -14, 'Z1: 2-Tier Cellblock Pit & Security Catwalk (Y=3.8m)'],
    ['POI-08', 0, -34, 'Z2: Cryo-Cargo 3-Lane Conveyor Entry'],
    ['POI-09', 0, -54, 'Z2: Mid-Trench Cross-Bridge & Crane Gantries (Y=4.4m)'],
    ['POI-10', -11, -94, 'Z3: 3-Tier Central Atrium & Holo-Donut Reactor'],
    ['POI-11', 12, -104, 'Z3: Tier 3 Upper Reactor Gantry (Y=8.4m) & Page #3'],
    ['POI-12', -42, -90, 'Z4A: Cafeteria Overlook Balcony (Y=3.8m)'],
    ['POI-13', -54, -104, 'Z4A: Speed-10 Stand Mixer Arena & Secret Pantry Vent'],
    ['POI-14', -78, -126, 'Z4A: Sub-Zero Freezer & West Power Coupling'],
    ['POI-15', 52, -110, 'Z4B: Hydroponics Sunken Basin (Y=-2.0m) & Spice Vats'],
    ['POI-16', 76, -114, 'Z4B: Upper Control Deck (Y=6.0m) & East Power Coupling'],
    ['POI-17', 0, -154, 'Z5: Orbital Viewing Promenade Ascending Gauntlet'],
    ['POI-18', 0, -190, 'Z6: Grand Galley Bridge Runway & Cover Pillars'],
    ['POI-19', 19.5, -206, 'Z6: Bridge Upper U-Catwalk Overlook (Y=7.4m)'],
    ['POI-20', 0, -230, 'Z6: Boss Dais (Gordon-X9) & Escape Shuttle Hangar'],
  ];

  const poiDots = pois
    .map(([id, x, z]) => {
      const cx = mx(x);
      const cy = my(z);
      const num = id.replace('POI-', '');
      return `<g><circle cx="${cx}" cy="${cy}" r="8.5" fill="#0f172a" stroke="#ffbe0b" stroke-width="1.6"/><text x="${cx}" y="${cy + 3.2}" text-anchor="middle" font-size="8.5" font-weight="800" fill="#ffbe0b">${num}</text></g>`;
    })
    .join('\n    ');

  const poiDirectoryLines = pois
    .map(
      ([id, x, z, desc], i) =>
        `<text x="1480" y="${215 + i * 33}" font-size="15.5" font-family="Consolas, monospace" fill="#e2e8f0"><tspan fill="#ffbe0b" font-weight="700">${id}</tspan> <tspan fill="#7dd3fc">[${x}, ${z}]</tspan> — ${desc}</text>`
    )
    .join('\n    ');

  const strikeBeats = [
    ['BEAT 1 · BREAKOUT', 'Zone 1 Detention', '4 enemies · Secret cell vent + upper security catwalk'],
    ['BEAT 2 · PUSH', 'Zone 2 Cargo Trench', '6 enemies · 3-lane push + overhead crane cross-bridge'],
    ['BEAT 3 · HUB LOCK', 'Zone 3 3-Tier Atrium', '6 enemies · 3 decks (0 / 4.2 / 8.4m) + North Blast Lock'],
    ['BEAT 4A · WEST LOOP', 'Mess Hall & Freezer', '8 enemies · Comedy arena + Pantry Vault + West Coupling'],
    ['BEAT 4B · EAST LOOP', 'Hydroponics Chasm', '7 enemies · Sunken basin (-2m) → Control Deck (+6m)'],
    ['BEAT 5 · GAUNTLET', 'Orbital Promenade', '7 enemies · Stepped climb (0→3m) + Honor Guard Brutes'],
    ['BEAT 6 · FINALE', 'Grand Galley Bridge', 'Gordon-X9 Boss · Wraparound U-catwalks + Shuttle Bay'],
  ]
    .map(
      ([b, z, d], i) => `
    <rect x="44" y="${180 + i * 112}" width="370" height="96" rx="8" fill="#111c30" stroke="#334155" stroke-width="1.5"/>
    <text x="60" y="${206 + i * 112}" font-size="14" font-weight="800" fill="#ffbe0b" letter-spacing="0.8">${b}</text>
    <text x="60" y="${228 + i * 112}" font-size="15" font-weight="700" fill="#e2e8f0">${z}</text>
    <text x="60" y="${252 + i * 112}" font-size="13" fill="#94a3b8">${d}</text>`
    )
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="2560" height="1440" viewBox="0 0 2560 1440">
  <defs>
    <pattern id="grid" width="47.2" height="47.2" patternUnits="userSpaceOnUse">
      <path d="M 47.2 0 L 0 0 0 47.2" fill="none" stroke="#1e293b" stroke-width="1"/>
    </pattern>
    <marker id="arrowCyan" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8"/>
    </marker>
    <marker id="arrowPink" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#f472b6"/>
    </marker>
    <marker id="arrowTeal" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#2dd4bf"/>
    </marker>
  </defs>

  <rect width="2560" height="1440" fill="#0b1220"/>
  <rect x="430" y="106" width="995" height="1296" fill="url(#grid)" stroke="#334155" stroke-width="2"/>

  <!-- Header Title Block -->
  <rect x="0" y="0" width="2560" height="86" fill="#0f172a"/>
  <line x1="0" y1="86" x2="2560" y2="86" stroke="#38bdf8" stroke-width="2"/>
  <text x="44" y="42" font-family="Segoe UI, Arial, sans-serif" font-size="28" font-weight="900" fill="#f8fafc" letter-spacing="1.8">M.V. EPICUREAN — 6-ZONE HALO / DESTINY STRIKE TOP-DOWN ARENA BLUEPRINT</text>
  <text x="44" y="68" font-family="Consolas, monospace" font-size="15" fill="#7dd3fc">FOOTPRINT: 168m E-W (X: -84..+84) × 264m N-S (Z: +16..-248)  ·  38+ ENEMIES ACROSS 6 ENCOUNTERS  ·  1:1 PARITY WITH GrayboxWorld.ts  ·  SCALE: 1m = 4.72px</text>
  <text x="2516" y="44" text-anchor="end" font-family="Consolas, monospace" font-size="16" font-weight="700" fill="#ffbe0b">SHEET A-201 · REV 2.0 (STRIKE)</text>
  <text x="2516" y="68" text-anchor="end" font-family="Consolas, monospace" font-size="14" fill="#94a3b8">NORTH = -Z (UP) · UNITS: METERS</text>

  <!-- Left Column: Strike Progression Pacing -->
  <text x="44" y="152" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="800" fill="#38bdf8" letter-spacing="1.4">STRIKE ENCOUNTER PACING</text>
  ${strikeBeats}

  <!-- Scale Bar & Compass (Bottom Left) -->
  <rect x="44" y="990" width="370" height="390" rx="8" fill="#111c30" stroke="#334155" stroke-width="1.5"/>
  <text x="64" y="1024" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="800" fill="#38bdf8" letter-spacing="1">LEGEND &amp; SCALE (1m = 4.72px)</text>
  <line x1="64" y1="1062" x2="252.8" y2="1062" stroke="#f8fafc" stroke-width="3"/>
  <line x1="64" y1="1054" x2="64" y2="1070" stroke="#f8fafc" stroke-width="2"/>
  <line x1="158.4" y1="1056" x2="158.4" y2="1068" stroke="#f8fafc" stroke-width="2"/>
  <line x1="252.8" y1="1054" x2="252.8" y2="1070" stroke="#f8fafc" stroke-width="2"/>
  <text x="64" y="1086" font-family="Consolas, monospace" font-size="13" fill="#cbd5e1">0m</text>
  <text x="148" y="1086" font-family="Consolas, monospace" font-size="13" fill="#cbd5e1">20m</text>
  <text x="242" y="1086" font-family="Consolas, monospace" font-size="13" fill="#cbd5e1">40m</text>

  <g font-family="Consolas, monospace" font-size="13.5" fill="#cbd5e1">
    <rect x="64" y="1110" width="22" height="14" fill="#2cf4e6" fill-opacity="0.22" stroke="#2cf4e6" stroke-width="1.5"/>
    <text x="98" y="1122">Elevated Catwalk / Mezzanine / Bridge</text>
    <rect x="64" y="1142" width="22" height="14" fill="#ffbe0b" fill-opacity="0.24" stroke="#ffbe0b" stroke-width="1.5"/>
    <text x="98" y="1154">Tier 3 High Deck (Y=6.0m / 8.4m)</text>
    <circle cx="75" cy="1182" r="6" fill="#06b6d4" fill-opacity="0.4" stroke="#2cf4e6" stroke-width="1.8"/>
    <text x="98" y="1187">Anti-Grav Jump Pad (16 total)</text>
    <circle cx="75" cy="1214" r="5" fill="#fb7185" stroke="#1e1b4b"/>
    <text x="98" y="1219">Enemy Spawn (37 adds + Gordon-X9)</text>
    <polygon points="75,1239 82,1246 75,1253 68,1246" fill="#ffbe0b"/>
    <text x="98" y="1251">Recipe Book Page (#1..#7)</text>
    <rect x="64" y="1272" width="22" height="14" rx="3" fill="#ff5da2" stroke="#fff"/>
    <text x="98" y="1284">Power Coupling (Unlocks Zone 5)</text>
    <line x1="64" y1="1312" x2="88" y2="1312" stroke="#38bdf8" stroke-width="2.5" stroke-dasharray="6,4"/>
    <text x="98" y="1317">Main Strike Route &amp; Loop Shortcuts</text>
    <line x1="64" y1="1344" x2="88" y2="1344" stroke="#ffbe0b" stroke-width="2" stroke-dasharray="4,3"/>
    <text x="98" y="1349">Secret Crouch/Slide Vent Bypass</text>
  </g>

  <!-- Map Drawing Layer -->
  <g font-family="Segoe UI, Arial, sans-serif">
    ${rooms}
    ${catwalks}
    ${cover}
    ${flows}
    ${jumpPads}
    ${enemies}
    ${pickups}
    ${couplings}
    ${poiDots}
    ${zoneLabels}
  </g>

  <!-- Right Column: POI Directory & Exploration Design Notes -->
  <rect x="1455" y="106" width="1065" height="635" rx="10" fill="#111c30" stroke="#334155" stroke-width="1.8"/>
  <text x="1480" y="146" font-family="Segoe UI, Arial, sans-serif" font-size="20" font-weight="800" fill="#ffbe0b" letter-spacing="1.2">CANONICAL STRIKE POI DIRECTORY (POI-06 .. POI-20)</text>
  <line x1="1480" y1="162" x2="2495" y2="162" stroke="#334155" stroke-width="1.5"/>
  ${poiDirectoryLines}

  <rect x="1455" y="766" width="1065" height="636" rx="10" fill="#111c30" stroke="#334155" stroke-width="1.8"/>
  <text x="1480" y="806" font-family="Segoe UI, Arial, sans-serif" font-size="20" font-weight="800" fill="#38bdf8" letter-spacing="1.2">HALO / DESTINY STRIKE ARCHITECTURE &amp; EXPLORATION NOTES</text>
  <line x1="1480" y1="822" x2="2495" y2="822" stroke="#334155" stroke-width="1.5"/>
  <g font-family="Consolas, monospace" font-size="15.5" fill="#cbd5e1">
    <text x="1480" y="860" fill="#7dd3fc" font-weight="700">1. SCALE &amp; BREATHING ROOM (3.1× LARGER THAN V1):</text>
    <text x="1480" y="888">   • Total journey exceeds 420m including West &amp; East branching loops (up from ~86m linear).</text>
    <text x="1480" y="914">   • Alternates tight Prey/Dead Space airlocks (10m wide) with massive 44m–48m combat arenas.</text>

    <text x="1480" y="958" fill="#f472b6" font-weight="700">2. ZERO-BACKTRACK LOOPING EXPLORATION:</text>
    <text x="1480" y="986">   • West Wing loops: Atrium → Cafeteria Overlook / Test Kitchen → Sub-Zero Freezer →</text>
    <text x="1480" y="1012">     North-West Cryo Service Bypass straight back to Atrium North-West (no U-turn slog).</text>
    <text x="1480" y="1038">   • East Wing loops: Atrium → Sunken Bio-Dome (-2m) → Mid Bridges (+2.2m) → Control Deck</text>
    <text x="1480" y="1064">     (+6.0m) → Elevated North-East Irrigation Walkway directly onto Atrium Tier 2 (+4.2m).</text>

    <text x="1480" y="1108" fill="#ffbe0b" font-weight="700">3. SECRET DETOURS &amp; REWARDING COLLECTIBLES:</text>
    <text x="1480" y="1136">   • Detention Slide Vent (X=-5, Z=+11) bypasses cell front &amp; flanks guard pit from West.</text>
    <text x="1480" y="1162">   • Mess Hall Pantry Vent (X=-56, Z=-86) hides Dry Goods Vault &amp; Recipe Page #4.</text>
    <text x="1480" y="1188">   • Atrium Tier-3 Reactor Gantry (Y=+8.4m) rewards double-jump / jump-pad mastery (Page #3).</text>

    <text x="1480" y="1232" fill="#2cf4e6" font-weight="700">4. VERTICAL COMBAT &amp; MULTI-PHASE FINALE:</text>
    <text x="1480" y="1260">   • Every single arena offers at least 2 elevation tiers with sniper lanes &amp; flank drops.</text>
    <text x="1480" y="1286">   • Zone 5 Orbital Promenade climbs 0m → 1.5m → 3.0m into the 2-Story Bridge Sanctum.</text>
    <text x="1480" y="1312">   • Zone 6 Bridge features full U-shaped upper catwalks (Y=7.4m), 4 jump pads, 6 cover</text>
    <text x="1480" y="1338">     pillars, Boss Gordon-X9 Dais, and an unobstructed NE Escape Shuttle Hangar Bay.</text>
  </g>
</svg>`;
}

// ============================================================================
// 2. SIDE CUT-THROUGH VERTICALITY BLUEPRINT (2560 x 1440)
// Top Panel: South-to-North Longitudinal Spine Cutaway (Z: +16 .. -248, Y: -3 .. +16)
// Bottom Panel: West-to-East Wing Cross-Section at Z = -104 (X: -84 .. +84, Y: -3 .. +16)
// ============================================================================
function generateSideCutawaySvg() {
  // Top Panel: Z from +16 (left x=110) to -248 (right x=2486) => 264m across 2376px => 9.0 px/m!
  const SZ = 8.9;
  const SY = 24.0;
  const X0_TOP = 115;
  const Y0_TOP = 540; // Y = 0.0m line in top panel

  const tz = (wz) => +(X0_TOP + (16 - wz) * SZ).toFixed(1);
  const ty = (wy) => +(Y0_TOP - wy * SY).toFixed(1);
  const trect = (zSouth, zNorth, yBot, yTop, attrs) => {
    const x = tz(zSouth);
    const w = +((zSouth - zNorth) * SZ).toFixed(1);
    const y = ty(yTop);
    const h = +((yTop - yBot) * SY).toFixed(1);
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${attrs}/>`;
  };

  // Bottom Panel: X from -84 (left x=115) to +84 (right x=2467) => 168m across 2352px => 14.0 px/m!
  const SX = 13.8;
  const X0_BOT = 1280; // X = 0m center in bottom panel
  const Y0_BOT = 1230; // Y = 0.0m line in bottom panel

  const bx = (wx) => +(X0_BOT + wx * SX).toFixed(1);
  const by = (wy) => +(Y0_BOT - wy * SY).toFixed(1);
  const brect = (xMin, xMax, yBot, yTop, attrs) => {
    const x = bx(xMin);
    const w = +((xMax - xMin) * SX).toFixed(1);
    const y = by(yTop);
    const h = +((yTop - yBot) * SY).toFixed(1);
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${attrs}/>`;
  };

  const spineShells = [
    // Zone 1 Cell + Cellblock + Airlock
    trect(16, 6, 0, 4.5, 'fill="#132236" stroke="#4cc9f0" stroke-width="2"'),
    trect(6, -16, 0, 8.0, 'fill="#142338" stroke="#4cc9f0" stroke-width="2"'),
    trect(-16, -26, 0, 4.6, 'fill="#111d30" stroke="#4cc9f0" stroke-width="2"'),
    // Zone 2 Cargo Trench
    trect(-26, -82, 0, 11.0, 'fill="#14223a" stroke="#4cc9f0" stroke-width="2.2"'),
    // Zone 3 3-Tier Atrium
    trect(-82, -126, 0, 14.0, 'fill="#182742" stroke="#56cfe1" stroke-width="2.4"'),
    // Zone 5 Stepped Orbital Promenade
    trect(-126, -142, 0, 9.0, 'fill="#192542" stroke="#90e0ef" stroke-width="2.2"'),
    trect(-142, -164, 1.5, 10.5, 'fill="#192542" stroke="#90e0ef" stroke-width="2.2"'),
    trect(-164, -184, 3.0, 12.0, 'fill="#192542" stroke="#90e0ef" stroke-width="2.2"'),
    // Zone 6 Grand Galley Bridge + Shuttle Bay
    trect(-184, -236, 3.0, 15.0, 'fill="#1a2144" stroke="#ff5da2" stroke-width="2.6"'),
    trect(-236, -248, 3.0, 10.0, 'fill="#192e42" stroke="#ffbe0b" stroke-width="2.2"'),
  ].join('\n    ');

  const spineDecks = [
    // Zone 1 Upper Security Catwalk (Y=3.8m)
    trect(-12, -16, 3.4, 3.85, 'fill="#2cf4e6" fill-opacity="0.55" stroke="#2cf4e6" stroke-width="1.5"'),
    // Zone 2 Conveyor Spine + Crane Gantries & Cross-Bridge (Y=4.4m)
    trect(-32, -74, 0, 0.85, 'fill="#475569" stroke="#94a3b8" stroke-width="1.2"'),
    trect(-32, -76, 4.0, 4.45, 'fill="#2cf4e6" fill-opacity="0.35" stroke="#2cf4e6" stroke-width="1.4" stroke-dasharray="6,4"'),
    trect(-51.5, -56.5, 3.95, 4.45, 'fill="#2cf4e6" fill-opacity="0.75" stroke="#fff" stroke-width="1.5"'),
    // Zone 3 Tier 2 Mezzanine (Y=4.2m) + Tier 3 Reactor Gantry (Y=8.4m) + Reactor Core
    trect(-82, -86.5, 3.75, 4.2, 'fill="#2cf4e6" fill-opacity="0.65" stroke="#2cf4e6" stroke-width="1.5"'),
    trect(-121.5, -126, 3.75, 4.2, 'fill="#2cf4e6" fill-opacity="0.65" stroke="#2cf4e6" stroke-width="1.5"'),
    trect(-102, -106, 7.95, 8.4, 'fill="#ffbe0b" fill-opacity="0.75" stroke="#ffbe0b" stroke-width="1.8"'),
    trect(-100, -108, 0, 1.4, 'fill="#4c1d95" stroke="#ff5da2" stroke-width="1.5"'),
    `<line x1="${tz(-104)}" y1="${ty(1.4)}" x2="${tz(-104)}" y2="${ty(14)}" stroke="#ff5da2" stroke-width="4" stroke-opacity="0.45" stroke-dasharray="8,5"/>`,
    // Zone 5 Ramps & Sniper Alcoves (Y=4.5m)
    `<polygon points="${tz(-142)},${ty(0)} ${tz(-150)},${ty(1.5)} ${tz(-150)},${ty(0)}" fill="#475569" stroke="#90e0ef" stroke-width="1.4"/>`,
    `<polygon points="${tz(-164)},${ty(1.5)} ${tz(-172)},${ty(3.0)} ${tz(-172)},${ty(1.5)}" fill="#475569" stroke="#90e0ef" stroke-width="1.4"/>`,
    trect(-152, -166, 4.1, 4.55, 'fill="#2cf4e6" fill-opacity="0.45" stroke="#2cf4e6" stroke-width="1.4"'),
    // Zone 6 Bridge Upper U-Catwalk (Y=7.4m) + Boss Dais (Y=3.9m) + Jump Arcs
    trect(-190, -226, 6.95, 7.45, 'fill="#2cf4e6" fill-opacity="0.5" stroke="#2cf4e6" stroke-width="1.8"'),
    trect(-226, -234, 3.0, 3.9, 'fill="#701a4e" stroke="#ff5da2" stroke-width="2"'),
    // Jump pad launch arc into Bridge catwalk
    `<path d="M ${tz(-188)},${ty(3.2)} Q ${tz(-190)},${ty(9.6)} ${tz(-193)},${ty(7.5)}" fill="none" stroke="#2cf4e6" stroke-width="2.2" stroke-dasharray="5,4"/>`,
    `<path d="M ${tz(-230)},${ty(3.2)} Q ${tz(-228)},${ty(9.6)} ${tz(-224)},${ty(7.5)}" fill="none" stroke="#2cf4e6" stroke-width="2.2" stroke-dasharray="5,4"/>`,
    // Boss Gordon-X9 silhouette marker
    `<rect x="${tz(-230) - 9}" y="${ty(6.9)}" width="18" height="${(3.0 * SY).toFixed(1)}" rx="4" fill="#ff2a6d" fill-opacity="0.7" stroke="#fff" stroke-width="1.5"/>`,
  ].join('\n    ');

  const crossShells = [
    // West Sub-Zero Freezer (-84..-68)
    brect(-84, -68, 0, 7.0, 'fill="#142b42" stroke="#48cae4" stroke-width="2.2"'),
    // West Test Kitchen (-68..-38)
    brect(-68, -38, 0, 8.5, 'fill="#1c223c" stroke="#f72585" stroke-width="2.4"'),
    // West Entry Corridor (-38..-22)
    brect(-38, -22, 0, 6.0, 'fill="#1a223a" stroke="#b5179e" stroke-width="2"'),
    // Center 3-Tier Atrium (-22..+22)
    brect(-22, 22, 0, 14.0, 'fill="#182742" stroke="#56cfe1" stroke-width="2.6"'),
    // East Entry Overlook (+22..+38)
    brect(22, 38, 0, 6.0, 'fill="#132b3b" stroke="#2ec4b6" stroke-width="2"'),
    // East Sunken Bio-Dome Basin (+38..+70, Y=-2.0..+12.5)
    brect(38, 70, -2.0, 12.5, 'fill="#0f2f3f" stroke="#2cf4e6" stroke-width="2.4"'),
    // East Upper Irrigation Control Deck (+68..+84, Y=6.0..+12.5)
    brect(68, 84, 6.0, 12.5, 'fill="#15324a" stroke="#ffbe0b" stroke-width="2.4"'),
  ].join('\n    ');

  const crossDecks = [
    // West Cafeteria Overlook Balcony (Y=3.8m) + Mixer Table
    brect(-48, -36, 3.4, 3.85, 'fill="#2cf4e6" fill-opacity="0.55" stroke="#2cf4e6" stroke-width="1.5"'),
    brect(-56, -52, 0, 1.1, 'fill="#5c3a4d" stroke="#ff5da2" stroke-width="1.5"'),
    // Center Atrium Tier 2 Mezzanine (Y=4.2m) & Tier 3 Reactor Gantry (Y=8.4m)
    brect(-22, -17.5, 3.75, 4.2, 'fill="#2cf4e6" fill-opacity="0.65" stroke="#2cf4e6" stroke-width="1.5"'),
    brect(17.5, 22, 3.75, 4.2, 'fill="#2cf4e6" fill-opacity="0.65" stroke="#2cf4e6" stroke-width="1.5"'),
    brect(-18, 18, 7.95, 8.4, 'fill="#ffbe0b" fill-opacity="0.7" stroke="#ffbe0b" stroke-width="1.8"'),
    brect(-4, 4, 0, 1.4, 'fill="#4c1d95" stroke="#ff5da2" stroke-width="1.5"'),
    // Atrium jump pad arcs Tier 1 -> Tier 2 -> Tier 3
    `<path d="M ${bx(-15.5)},${by(0.2)} Q ${bx(-18)},${by(5.8)} ${bx(-19.5)},${by(4.3)}" fill="none" stroke="#2cf4e6" stroke-width="2" stroke-dasharray="5,4"/>`,
    `<path d="M ${bx(-18.5)},${by(4.3)} Q ${bx(-15)},${by(10.2)} ${bx(-11)},${by(8.5)}" fill="none" stroke="#ffbe0b" stroke-width="2" stroke-dasharray="5,4"/>`,
    // East Bio-Dome Sunken Water Surface (Y=-1.75m), Mid Bridges (Y=2.2m), Upper Control Deck (Y=6.0m)
    brect(38.5, 69.5, -2.0, -1.65, 'fill="#06b6d4" fill-opacity="0.45" stroke="#2cf4e6" stroke-width="1.4"'),
    brect(42, 68, 1.8, 2.25, 'fill="#2cf4e6" fill-opacity="0.6" stroke="#2cf4e6" stroke-width="1.6"'),
    // Jump arcs Sunken Basin (-2m) -> Mid Bridge (+2.2m) -> Upper Control Deck (+6.0m)
    `<path d="M ${bx(44)},${by(-1.8)} Q ${bx(46)},${by(4.2)} ${bx(49)},${by(2.3)}" fill="none" stroke="#2cf4e6" stroke-width="2.2" stroke-dasharray="5,4"/>`,
    `<path d="M ${bx(62)},${by(2.3)} Q ${bx(66)},${by(8.2)} ${bx(71)},${by(6.1)}" fill="none" stroke="#ffbe0b" stroke-width="2.2" stroke-dasharray="5,4"/>`,
    // East High Return Walkway back to Atrium Tier 2 (Y=4.2m)
    brect(22, 68, 3.85, 4.25, 'fill="#72efdd" fill-opacity="0.28" stroke="#72efdd" stroke-width="1.5" stroke-dasharray="6,4"'),
  ].join('\n    ');

  const elevTicksTop = [-2, 0, 3, 4.4, 7.4, 8.4, 11, 14]
    .map(
      (y) =>
        `<line x1="95" y1="${ty(y)}" x2="2495" y2="${ty(y)}" stroke="#1e293b" stroke-width="1" stroke-dasharray="4,4"/><text x="86" y="${ty(y) + 4}" text-anchor="end" font-family="Consolas, monospace" font-size="12.5" fill="#94a3b8">${y >= 0 ? '+' : ''}${y.toFixed(1)}m</text>`
    )
    .join('\n    ');

  const elevTicksBot = [-2, 0, 2.2, 4.2, 6.0, 8.4, 12.5, 14]
    .map(
      (y) =>
        `<line x1="95" y1="${by(y)}" x2="2495" y2="${by(y)}" stroke="#1e293b" stroke-width="1" stroke-dasharray="4,4"/><text x="86" y="${by(y) + 4}" text-anchor="end" font-family="Consolas, monospace" font-size="12.5" fill="#94a3b8">${y >= 0 ? '+' : ''}${y.toFixed(1)}m</text>`
    )
    .join('\n    ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="2560" height="1440" viewBox="0 0 2560 1440">
  <rect width="2560" height="1440" fill="#0b1220"/>

  <!-- Header -->
  <rect x="0" y="0" width="2560" height="86" fill="#0f172a"/>
  <line x1="0" y1="86" x2="2560" y2="86" stroke="#38bdf8" stroke-width="2"/>
  <text x="44" y="42" font-family="Segoe UI, Arial, sans-serif" font-size="28" font-weight="900" fill="#f8fafc" letter-spacing="1.8">M.V. EPICUREAN — 6-ZONE STRIKE SIDE CUT-THROUGH &amp; VERTICALITY BLUEPRINT</text>
  <text x="44" y="68" font-family="Consolas, monospace" font-size="15" fill="#7dd3fc">SECTION A-A: SOUTH-TO-NORTH SPINE (264m)  ·  SECTION B-B: WEST-TO-EAST WINGS AT Z=-104 (168m)  ·  4 VERTICAL TIERS (-2.0m TO +8.4m)</text>
  <text x="2516" y="44" text-anchor="end" font-family="Consolas, monospace" font-size="16" font-weight="700" fill="#ffbe0b">SHEET A-202 · REV 2.0 (STRIKE)</text>
  <text x="2516" y="68" text-anchor="end" font-family="Consolas, monospace" font-size="14" fill="#94a3b8">VERTICAL SCALE: 1m = 24px</text>

  <!-- TOP PANEL: Longitudinal Spine Section A-A -->
  <rect x="30" y="106" width="2500" height="600" rx="10" fill="#0e1729" stroke="#334155" stroke-width="1.8"/>
  <text x="54" y="140" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="800" fill="#38bdf8" letter-spacing="1.2">SECTION A-A — LONGITUDINAL STRIKE SPINE (SOUTH Z=+16 → NORTH Z=-248)</text>
  ${elevTicksTop}
  ${spineShells}
  ${spineDecks}
  <g font-family="Segoe UI, Arial, sans-serif" font-size="13" font-weight="800" text-anchor="middle">
    <text x="${tz(-5)}" y="625" fill="#4cc9f0">Z1: DETENTION</text>
    <text x="${tz(-54)}" y="625" fill="#4cc9f0">Z2: CRYO-CARGO TRENCH (Y=0 / 4.4m)</text>
    <text x="${tz(-104)}" y="625" fill="#56cfe1">Z3: 3-TIER ATRIUM (0 / 4.2 / 8.4m)</text>
    <text x="${tz(-155)}" y="625" fill="#90e0ef">Z5: PROMENADE (0 → 1.5 → 3.0m)</text>
    <text x="${tz(-210)}" y="625" fill="#ff5da2">Z6: GRAND BRIDGE (3.0 / 7.4m) + SHUTTLE</text>
    <text x="${tz(-104)}" y="${ty(9.4)}" fill="#ffbe0b" font-size="12">TIER 3 GANTRY + PAGE #3</text>
    <text x="${tz(-210)}" y="${ty(8.2)}" fill="#2cf4e6" font-size="12">WRAPAROUND U-CATWALK (Y=7.4m)</text>
    <text x="${tz(-230)}" y="${ty(10.8)}" fill="#ff5da2" font-size="12">GORDON-X9 DAIS</text>
  </g>

  <!-- BOTTOM PANEL: East-West Cross Section B-B at Z = -104 -->
  <rect x="30" y="732" width="2500" height="678" rx="10" fill="#0e1729" stroke="#334155" stroke-width="1.8"/>
  <text x="54" y="766" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="800" fill="#f472b6" letter-spacing="1.2">SECTION B-B — WEST-TO-EAST BRANCHING WINGS CROSS-SECTION AT Z = -104 (X: -84m WEST → +84m EAST)</text>
  ${elevTicksBot}
  ${crossShells}
  ${crossDecks}
  <g font-family="Segoe UI, Arial, sans-serif" font-size="13.5" font-weight="800" text-anchor="middle">
    <text x="${bx(-76)}" y="1355" fill="#48cae4">Z4A-3: FREEZER</text>
    <text x="${bx(-53)}" y="1355" fill="#f472b6">Z4A-2: TEST KITCHEN &amp; OVERLOOK</text>
    <text x="${bx(0)}" y="1355" fill="#56cfe1">Z3: 3-TIER CENTRAL ATRIUM CORE</text>
    <text x="${bx(54)}" y="1355" fill="#2cf4e6">Z4B-2: SUNKEN BIO-DOME (-2m / +2.2m)</text>
    <text x="${bx(76)}" y="1355" fill="#ffbe0b">Z4B-3: CTRL DECK (+6m)</text>
    <text x="${bx(54)}" y="${by(3.0)}" fill="#2cf4e6" font-size="12">MID CHASM BRIDGES (+2.2m)</text>
    <text x="${bx(76)}" y="${by(7.0)}" fill="#ffbe0b" font-size="12">EAST COUPLING (+6.0m)</text>
    <text x="${bx(-42)}" y="${by(4.6)}" fill="#2cf4e6" font-size="12">CAFETERIA BALCONY (+3.8m)</text>
    <text x="${bx(45)}" y="${by(5.0)}" fill="#72efdd" font-size="12">HIGH RETURN WALKWAY (+4.2m → ATRIUM T2)</text>
  </g>
</svg>`;
}

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, 'epicurean_topdown_blueprint.svg'), generateTopDownSvg(), 'utf8');
fs.writeFileSync(path.join(OUT_DIR, 'epicurean_side_cutaway_blueprint.svg'), generateSideCutawaySvg(), 'utf8');
console.log('Generated 6-Zone Strike SVGs in bible/blueprints/');
