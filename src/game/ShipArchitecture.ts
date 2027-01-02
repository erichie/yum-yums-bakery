import * as THREE from 'three';
import { createStylizedMaterial, addInkOutline } from '../engine/SpiderVerseShader';
import { ProceduralPBR } from '../engine/ProceduralPBR';
import { createVolumetricBeamMaterial } from '../engine/CausticsShader';
import { LAYER_SKIP_NORMAL } from '../engine/SceneOptimizer';
import { getBrushedSteelTex } from './WeaponTextures';

let cachedShatteredBarrierTex: THREE.CanvasTexture | null = null;
let cachedLowMistTex: THREE.CanvasTexture | null = null;
let cachedMonitorBankTex: THREE.CanvasTexture | null = null;
let cachedVentGrilleTex: THREE.CanvasTexture | null = null;
let cachedBatterPuddleTex: THREE.CanvasTexture | null = null;
let cachedFlourDustFloorTex: THREE.CanvasTexture | null = null;
let cachedBioScreenTex: THREE.CanvasTexture | null = null;
let cachedRecipeParchmentTex: THREE.CanvasTexture | null = null;

export function getBioDiagnosticScreenTex(): THREE.CanvasTexture {
  if (cachedBioScreenTex) return cachedBioScreenTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#120818';
  ctx.fillRect(0, 0, 512, 384);
  // Dark chamfered interior screen margin & subtle magenta diagnostic grid
  ctx.strokeStyle = '#4e1d4a';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 364);
  ctx.strokeStyle = 'rgba(255, 72, 196, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 24; x < 488; x += 28) {
    ctx.beginPath(); ctx.moveTo(x, 24); ctx.lineTo(x, 360); ctx.stroke();
  }
  for (let y = 24; y < 360; y += 28) {
    ctx.beginPath(); ctx.moveTo(24, y); ctx.lineTo(488, y); ctx.stroke();
  }
  // Header strip
  ctx.fillStyle = 'rgba(255, 72, 196, 0.24)';
  ctx.fillRect(22, 22, 468, 38);
  ctx.fillStyle = '#ff72d2';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('BIO-SPICE VAT TELEMETRY // SEC-4B', 34, 48);

  // Left: 4 Vertical Bio-Vat Fluid Level Gauges
  const vatLevels = [0.84, 0.92, 0.68, 0.78];
  vatLevels.forEach((lvl, i) => {
    const bx = 36 + i * 52;
    ctx.strokeStyle = '#ff48c4';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, 82, 34, 150);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(72, 255, 180, 0.72)' : 'rgba(255, 72, 196, 0.72)';
    const bh = Math.round(lvl * 142);
    ctx.fillRect(bx + 4, 82 + (146 - bh), 26, bh);
    ctx.fillStyle = '#e8b6dc';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`V0${i + 1}`, bx + 4, 250);
  });

  // Right: Spore Waveform Monitor & Molecular Containment Ring
  ctx.strokeStyle = '#4ef6ff';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(256, 82, 222, 118);
  ctx.beginPath();
  for (let x = 0; x <= 206; x += 6) {
    const y = 141 + Math.sin(x * 0.14) * 28 + Math.cos(x * 0.37) * 12;
    if (x === 0) ctx.moveTo(264 + x, y);
    else ctx.lineTo(264 + x, y);
  }
  ctx.strokeStyle = '#ff58c8';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Bottom status bar & CRT scanlines
  ctx.fillStyle = '#4ef6ff';
  ctx.font = 'bold 15px monospace';
  ctx.fillText('SPORE DENSITY: 98.4%  •  CORE BEAM: NOMINAL', 34, 304);
  ctx.fillStyle = '#ff58c8';
  ctx.fillText('WARNING: ALIEN KELP OVERGROWTH DETECTED', 34, 336);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  for (let y = 0; y < 384; y += 4) ctx.fillRect(0, y, 512, 1);

  cachedBioScreenTex = new THREE.CanvasTexture(c);
  cachedBioScreenTex.colorSpace = THREE.SRGBColorSpace;
  return cachedBioScreenTex;
}

export function getRecipeParchmentTex(): THREE.CanvasTexture {
  if (cachedRecipeParchmentTex) return cachedRecipeParchmentTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Warm aged bakery parchment with toasted amber borders (exact Act 3 concept art!)
  const rad = ctx.createRadialGradient(256, 256, 40, 256, 256, 340);
  rad.addColorStop(0, '#fff5d8');
  rad.addColorStop(0.72, '#f2d9a2');
  rad.addColorStop(1, '#b88346');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 512, 512);
  // Hand-inked recipe border & header
  ctx.strokeStyle = '#5c3818';
  ctx.lineWidth = 6;
  ctx.strokeRect(28, 28, 456, 456);
  ctx.fillStyle = '#4a2810';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText("YUM YUM'S SECRET", 92, 86);
  ctx.fillStyle = '#7c4820';
  ctx.fillRect(58, 102, 396, 4);
  // Hand-drawn recipe illustration box (cake/swirl diagram)
  ctx.strokeStyle = '#6c3e1a';
  ctx.lineWidth = 4;
  ctx.strokeRect(64, 128, 152, 152);
  ctx.beginPath();
  ctx.arc(140, 204, 48, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(140, 204, 24, 0, Math.PI * 1.5);
  ctx.stroke();
  // Handwritten recipe lines
  ctx.fillStyle = '#583416';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(240, 142 + i * 24, 195 - (i % 3) * 28, 7);
  }
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(64, 314 + i * 25, 372 - (i % 2) * 44, 7);
  }
  cachedRecipeParchmentTex = new THREE.CanvasTexture(c);
  cachedRecipeParchmentTex.colorSpace = THREE.SRGBColorSpace;
  return cachedRecipeParchmentTex;
}

function getShatteredBarrierTex(): THREE.CanvasTexture {
  if (cachedShatteredBarrierTex) return cachedShatteredBarrierTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  // Authentic Asymmetric Shattered Crystalline Energy-Glass Breach (exact concept_holding_cell_cryo_wing.png — ZERO cartoon "POW!" starburst!)
  const rad = ctx.createRadialGradient(256, 256, 65, 256, 256, 330);
  rad.addColorStop(0.0, 'rgba(30, 224, 240, 0.08)');
  rad.addColorStop(0.55, 'rgba(38, 232, 248, 0.26)');
  rad.addColorStop(0.86, 'rgba(72, 248, 255, 0.56)');
  rad.addColorStop(1.0, 'rgba(182, 255, 255, 0.90)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 512, 512);

  // Diagonal refractive glass sheen bands across the intact outer crystal panes
  ctx.fillStyle = 'rgba(210, 255, 255, 0.22)';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(190, 0); ctx.lineTo(75, 275); ctx.lineTo(0, 210); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(512, 40); ctx.lineTo(355, 0); ctx.lineTo(410, 260); ctx.lineTo(512, 320); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, 512); ctx.lineTo(195, 512); ctx.lineTo(110, 340); ctx.lineTo(0, 395); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(512, 512); ctx.lineTo(310, 512); ctx.lineTo(435, 345); ctx.lineTo(512, 390); ctx.closePath(); ctx.fill();

  // Organic ASYMMETRICAL shattered containment glass (exact concept_holding_cell_cryo_wing.png:
  // large irregular broken glass wedges anchored along jambs + wide open gaps where pane sheared clean to the steel frame — ZERO uniform starburst!)
  const holePts: [number, number][] = [
    [138, 12], [236, 22], [268, 96], [322, 16], [462, 24],
    [488, 124], [386, 178], [492, 258], [412, 318], [478, 444],
    [354, 488], [292, 388], [218, 492], [92, 468],
    [156, 368], [32, 312], [128, 232], [26, 148], [148, 118],
  ];
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  holePts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crisp luminous cyan crystal fracture edge + fine white-hot beveled rim
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = 'rgba(46, 240, 255, 0.92)';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  holePts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(244, 255, 255, 0.98)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Fine dark-ink spiderweb fracture cracks branching from major shard roots into the intact corner glass
  const cracks: [number, number][][] = [
    [[268, 96], [282, 38], [296, 0]],
    [[386, 178], [448, 152], [512, 118]],
    [[412, 318], [468, 342], [512, 366]],
    [[292, 388], [318, 452], [336, 512]],
    [[156, 368], [84, 412], [28, 512]],
    [[128, 232], [62, 248], [0, 238]],
    [[148, 118], [88, 72], [22, 0]],
  ];
  for (const pts of cracks) {
    ctx.strokeStyle = 'rgba(10, 32, 46, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    ctx.strokeStyle = 'rgba(175, 253, 255, 0.92)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  // Suspended mid-air crystalline splinters inside the breach hole (exact concept_holding_cell_cryo_wing!)
  const splinters: [number, number, number, number][] = [
    [248, 216, 18, 0.4], [292, 268, 15, -0.6], [218, 304, 14, 0.9], [286, 188, 12, -0.2], [234, 258, 10, 1.3],
  ];
  for (const [sx, sy, sr, rot] of splinters) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(110, 250, 255, 0.74)';
    ctx.strokeStyle = 'rgba(235, 255, 255, 0.96)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -sr);
    ctx.lineTo(sr * 0.62, sr * 0.28);
    ctx.lineTo(-sr * 0.48, sr * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Luminous beveled energy border along the steel jamb
  ctx.strokeStyle = 'rgba(135, 254, 255, 0.90)';
  ctx.lineWidth = 7;
  ctx.strokeRect(4, 4, 504, 504);

  cachedShatteredBarrierTex = new THREE.CanvasTexture(c);
  cachedShatteredBarrierTex.colorSpace = THREE.SRGBColorSpace;
  return cachedShatteredBarrierTex;
}

function getLowMistTex(): THREE.CanvasTexture {
  if (cachedLowMistTex) return cachedLowMistTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 18; i++) {
    const x = 64 + ((i * 53) % 128);
    const y = 64 + ((i * 71) % 128);
    const r = 44 + (i % 4) * 16;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, 'rgba(225, 240, 255, 0.18)');
    g.addColorStop(0.55, 'rgba(195, 224, 245, 0.08)');
    g.addColorStop(1, 'rgba(180, 212, 240, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  cachedLowMistTex = new THREE.CanvasTexture(c);
  cachedLowMistTex.colorSpace = THREE.SRGBColorSpace;
  return cachedLowMistTex;
}

function getMonitorBankTex(): THREE.CanvasTexture {
  if (cachedMonitorBankTex) return cachedMonitorBankTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // Moody Industrial Galley Steel Console Housing (exact Act 3 Mess Hall concept art — recessed dark CRT schematics, ZERO loud neon zig-zags!)
  ctx.fillStyle = '#1b2022';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#0c0f10';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 250);

  const screens: [number, number, number, number, string, string, string][] = [
    [18, 18, 152, 114, '#d99846', '#2a1d0d', 'GALLEY SCHEMATIC'],
    [184, 18, 148, 114, '#44b8c8', '#0d2228', 'CRYO-VENT -40C'],
    [346, 18, 148, 114, '#cc8438', '#261a0c', 'MIXER TORQUE'],
    [18, 146, 224, 92, '#48b8c4', '#0d2026', 'ATMOS SCRUBBER OK'],
    [256, 146, 238, 92, '#d89a44', '#261c0e', 'RECIPE DECODE 84%'],
  ];
  for (const [x, y, w, h, col, bgTint, label] of screens) {
    ctx.fillStyle = bgTint;
    ctx.fillRect(x, y, w, h);
    // Subtle blueprint grid inside CRT
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = 1;
    for (let gx = x + 16; gx < x + w; gx += 18) {
      ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + h); ctx.stroke();
    }
    for (let gy = y + 16; gy < y + h; gy += 18) {
      ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Recessed heavy metal monitor bezel
    ctx.strokeStyle = '#323c42';
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = col;
    ctx.font = 'bold 12px monospace';
    ctx.fillText(label, x + 10, y + 20);
    // Clean schematic blocks & horizontal telemetry bars (grounded industrial look!)
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(x + 12, y + 32, w * 0.42, h * 0.44);
    for (let row = 0; row < 4; row++) {
      const bw = (w * 0.36) * (0.45 + ((row * 37 + x) % 55) / 100);
      ctx.fillStyle = col;
      ctx.fillRect(x + w * 0.52, y + 34 + row * 12, bw, 6);
    }
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#000000';
    for (let sy = y; sy < y + h; sy += 4) ctx.fillRect(x, sy, w, 1);
    ctx.globalAlpha = 1;
  }
  cachedMonitorBankTex = new THREE.CanvasTexture(c);
  cachedMonitorBankTex.colorSpace = THREE.SRGBColorSpace;
  return cachedMonitorBankTex;
}

function getVentGrilleTex(): THREE.CanvasTexture {
  if (cachedVentGrilleTex) return cachedVentGrilleTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#252e3a';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#48586c';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);
  // 2x2 recessed dark louvered vent bays (Act 2 Corridor ceiling!)
  for (const [bx, by] of [[18, 18], [134, 18], [18, 134], [134, 134]]) {
    ctx.fillStyle = '#0c1118';
    ctx.fillRect(bx, by, 104, 104);
    for (let sy = by + 8; sy < by + 98; sy += 12) {
      ctx.fillStyle = '#3c4b5c';
      ctx.fillRect(bx + 4, sy, 96, 5);
    }
  }
  cachedVentGrilleTex = new THREE.CanvasTexture(c);
  cachedVentGrilleTex.colorSpace = THREE.SRGBColorSpace;
  return cachedVentGrilleTex;
}

function getBatterPuddleTex(): THREE.CanvasTexture {
  if (cachedBatterPuddleTex) return cachedBatterPuddleTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  // Organic glossy cake-batter splash with satellite droplets (Act 3 Mess Hall concept!)
  ctx.fillStyle = '#efe0b8';
  const blobs: [number, number, number][] = [
    [128, 128, 56], [166, 114, 34], [88, 146, 36], [142, 174, 28],
    [102, 94, 26], [198, 152, 16], [56, 118, 14], [168, 206, 12],
    [72, 192, 11], [212, 92, 9], [46, 166, 8],
  ];
  for (const [x, y, r] of blobs) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Crisp comic ink rim & cream highlight
  ctx.strokeStyle = 'rgba(42, 34, 26, 0.52)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(128, 128, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 252, 236, 0.55)';
  ctx.beginPath();
  ctx.ellipse(116, 114, 26, 14, -0.4, 0, Math.PI * 2);
  ctx.fill();
  cachedBatterPuddleTex = new THREE.CanvasTexture(c);
  cachedBatterPuddleTex.colorSpace = THREE.SRGBColorSpace;
  return cachedBatterPuddleTex;
}

export function getFlourDustFloorTex(): THREE.CanvasTexture {
  if (cachedFlourDustFloorTex) return cachedFlourDustFloorTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 24; i++) {
    const x = 60 + ((i * 47) % 136);
    const y = 60 + ((i * 67) % 136);
    const r = 24 + (i % 4) * 14;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(250, 245, 232, 0.42)');
    g.addColorStop(0.55, 'rgba(244, 238, 224, 0.16)');
    g.addColorStop(1, 'rgba(240, 234, 220, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  cachedFlourDustFloorTex = new THREE.CanvasTexture(c);
  cachedFlourDustFloorTex.colorSpace = THREE.SRGBColorSpace;
  return cachedFlourDustFloorTex;
}

export interface ShipPaletteMats {
  gunmetalRib: THREE.MeshStandardMaterial;
  gunmetalTrim: THREE.MeshStandardMaterial;
  pipeSteel: THREE.MeshStandardMaterial;
  stainlessSteel: THREE.MeshStandardMaterial;
  oliveIndustrial: THREE.MeshStandardMaterial;
  hazardMat: THREE.MeshStandardMaterial;
  hydroBarkMat: THREE.MeshStandardMaterial;
}

export function createShipPaletteMats(): ShipPaletteMats {
  const hazardPbr = ProceduralPBR.hazardStripePbr(2, 1);
  const hydroPbr = ProceduralPBR.hydroBarkPbr(2, 2);
  const steelPbr = ProceduralPBR.structuralSteelPbr(1, 2);
  const brushedSteel = getBrushedSteelTex();
  return {
    gunmetalRib: createStylizedMaterial({
      color: 0x8ea2b8,
      map: steelPbr.map,
      normalMap: steelPbr.normalMap,
      normalScale: 1.05,
      roughnessMap: steelPbr.roughnessMap,
      metalness: 0.64,
      envMapIntensity: 1.05,
      rimColor: 0x8cc8e0,
      rimStrength: 0.30,
    }),
    gunmetalTrim: createStylizedMaterial({
      color: 0xaec2d8,
      map: steelPbr.map,
      normalMap: steelPbr.normalMap,
      normalScale: 0.95,
      roughnessMap: steelPbr.roughnessMap,
      metalness: 0.72,
      envMapIntensity: 1.12,
      rimColor: 0xb4dcf0,
      rimStrength: 0.28,
    }),
    pipeSteel: createStylizedMaterial({
      color: 0xb2c4d6,
      map: brushedSteel,
      metalness: 0.78,
      envMapIntensity: 1.15,
      rimColor: 0xaad6ec,
      rimStrength: 0.28,
    }),
    stainlessSteel: createStylizedMaterial({
      color: 0xe6eff8,
      map: brushedSteel,
      metalness: 0.84,
      envMapIntensity: 1.18,
      rimColor: 0xeaf6ff,
      rimStrength: 0.28,
    }),
    oliveIndustrial: createStylizedMaterial({
      color: 0x9fa89d,
      map: steelPbr.map,
      normalMap: steelPbr.normalMap,
      normalScale: 1.0,
      roughnessMap: steelPbr.roughnessMap,
      metalness: 0.46,
      envMapIntensity: 0.82,
      rimColor: 0xd8cdb4,
      rimStrength: 0.24,
    }),
    hazardMat: createStylizedMaterial({
      map: hazardPbr.map,
      normalMap: hazardPbr.normalMap,
      normalScale: 1.15,
      roughnessMap: hazardPbr.roughnessMap,
      metalness: 0.24,
      rimColor: 0xffae2b,
      rimStrength: 0.32,
    }),
    hydroBarkMat: createStylizedMaterial({
      map: hydroPbr.map,
      normalMap: hydroPbr.normalMap,
      normalScale: 1.35,
      roughnessMap: hydroPbr.roughnessMap,
      metalness: 0.14,
      rimColor: 0x6dffb4,
      rimStrength: 0.42,
      sssColor: 0x3eff96,
      sssStrength: 0.28,
    }),
  };
}

export type ArchStyle = 'corridor' | 'messhall' | 'bridge' | 'hydro' | 'atrium' | 'cargo' | 'freezer';

/**
 * Heavy Sculpted Beveled Octagonal Bulkhead Arch Rib (Acts 2, 3, 4 concept art!):
 * - Thick stepped gunmetal columns + 45° chamfered upper & lower corner gussets
 * - Diagonal hydraulic piston struts with clevis brackets
 * - Overhead longitudinal pipe bundles + recessed louvered ceiling air-vent grille
 * - Style-matched recessed lighting:
 *     'corridor': Cool Cyan LEFT / Hot Magenta RIGHT angled chamfer lights + 4-pipe bundles + ceiling louvers
 *     'cargo':    Heavy overhead X-braced steel gantry crane truss + bay pendant floodlights
 *     'messhall': Warm overhead kitchen fluorescent troffer + olive-steel industrial finish
 *     'bridge':   Soaring curved octagonal cathedral arch packed with dense alternating CYAN & MAGENTA ceiling louvers
 *     'hydro':    Dense ceiling pipe canopy + angled cylindrical spotlight cans + diagonal volumetric shafts + draping cables
 */
export function createCathedralBulkheadArch(
  width: number,
  height: number,
  style: ArchStyle,
  mats: ShipPaletteMats,
  spanDepth = 4.6
): THREE.Group {
  const g = new THREE.Group();
  const isBridge = style === 'bridge';
  const isMess = style === 'messhall';
  const isCargo = style === 'cargo';
  const bodyMat = isMess ? mats.oliveIndustrial : mats.gunmetalRib;
  const trimMat = mats.gunmetalTrim;
  const pipeMat = mats.pipeSteel;

  const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x52f6ff });
  const magGlow = new THREE.MeshBasicMaterial({ color: 0xff44c4 });
  const warmWhiteGlow = new THREE.MeshBasicMaterial({ color: 0xfff0cc });
  const amberGlow = new THREE.MeshBasicMaterial({ color: 0xffb84d });

  const chamfer = Math.min(isBridge ? 6.2 : 2.5, Math.min(width, height) * (isBridge ? 0.36 : 0.25));
  const postW = isBridge ? 1.68 : 0.84;
  const ribD = isBridge ? 1.62 : 0.98;

  for (const side of [-1, 1]) {
    const outerX = side * (width * 0.5);

    // 1. Heavy stepped vertical bulkhead stanchion + inner armor flange step (exact Acts 2 & 4 monumental rib depth!)
    const postH = Math.max(1.2, height - chamfer * 0.76);
    const post = new THREE.Mesh(new THREE.BoxGeometry(postW, postH, ribD), bodyMat);
    post.position.set(outerX - side * (postW * 0.5), postH * 0.5, 0);
    addInkOutline(post, 1.015);
    g.add(post);

    const innerStep = new THREE.Mesh(new THREE.BoxGeometry(postW * 0.38, postH * 0.92, ribD * 0.56), trimMat);
    innerStep.position.set(outerX - side * (postW + postW * 0.14), postH * 0.48, 0);
    g.add(innerStep);

    // 2. Armored chamfered kickplate plinth at floor base
    const foot = new THREE.Mesh(new THREE.BoxGeometry(postW * 1.55, Math.min(1.45, height * 0.24), ribD * 1.26), trimMat);
    foot.position.set(outerX - side * (postW * 0.76), Math.min(0.72, height * 0.12), 0);
    addInkOutline(foot, 1.016);
    g.add(foot);

    // 3. Diagonal 45° Octagonal Upper Bulkhead Knee Haunch + inner stepped rib
    const kneeLen = chamfer * 1.58;
    const knee = new THREE.Mesh(new THREE.BoxGeometry(postW * 0.98, kneeLen, ribD * 0.98), bodyMat);
    knee.position.set(outerX - side * (chamfer * 0.58), height - chamfer * 0.54, 0);
    knee.rotation.z = side * 0.78;
    addInkOutline(knee, 1.016);
    g.add(knee);

    // 4. Heavy Articulated Hydraulic Piston Strut + Bolted Clevis Brackets reinforcing every rib (exact Act 2 Corridor!)
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, kneeLen * 0.68, 8), pipeMat);
    strut.position.set(outerX - side * (chamfer * 0.76), height - chamfer * 0.68, ribD * 0.48);
    strut.rotation.z = side * 0.78;
    const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, kneeLen * 0.92, 8), mats.stainlessSteel);
    pistonRod.position.copy(strut.position);
    pistonRod.rotation.copy(strut.rotation);
    const clevisTop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.26), trimMat);
    clevisTop.position.set(outerX - side * (chamfer * 1.08), height - chamfer * 0.36, ribD * 0.48);
    const clevisBot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.26), trimMat);
    clevisBot.position.set(outerX - side * (chamfer * 0.44), height - chamfer * 0.98, ribD * 0.48);
    g.add(strut, pistonRod, clevisTop, clevisBot);

    // 5. Recessed Angled Haunch Light Fixtures matching exact concept art!
    if (isBridge) {
      // Exact Act 4 Concept: Deeply Coffered Ribbed Gunmetal Cathedral Vault + Crisp Alternating Cyan/Magenta Recessed Ceiling Bars!
      const bridgeCyanBar = new THREE.MeshBasicMaterial({ color: 0x5ef8ff });
      const bridgeMagBar = new THREE.MeshBasicMaterial({ color: 0xf052c4 });
      for (let k = -1; k <= 1; k++) {
        const zSlot = k * (spanDepth * 0.28);
        // Heavy dark-gunmetal coffer louver frame between main arches
        const cofferRib = new THREE.Mesh(new THREE.BoxGeometry(0.42, kneeLen * 0.88, 0.24), bodyMat);
        cofferRib.position.set(outerX - side * (chamfer * 0.74), height - chamfer * 0.62, zSlot + spanDepth * 0.14);
        cofferRib.rotation.z = side * 0.78;
        const channel = new THREE.Mesh(new THREE.BoxGeometry(0.32, kneeLen * 0.66, 0.38), trimMat);
        channel.position.set(outerX - side * (chamfer * 0.80), height - chamfer * 0.66, zSlot);
        channel.rotation.z = side * 0.78;
        const slit = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, kneeLen * 0.50, 0.16),
          k === 0 ? bridgeMagBar : bridgeCyanBar
        );
        slit.position.set(outerX - side * (chamfer * 0.88), height - chamfer * 0.72, zSlot);
        slit.rotation.z = side * 0.78;
        g.add(cofferRib, channel, slit);
      }
    } else if (style === 'corridor' || style === 'atrium') {
      // Act 2 Corridor exact dual-tone sconce: Cool Cyan LEFT / Hot Magenta RIGHT recessed in dark housing!
      const sconceMat = side < 0 ? cyanGlow : magGlow;
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.30, chamfer * 0.74, 0.54), trimMat);
      housing.position.set(outerX - side * (chamfer * 0.76), height - chamfer * 0.68, 0);
      housing.rotation.z = side * 0.78;
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.14, chamfer * 0.60, 0.34), sconceMat);
      bulb.position.set(outerX - side * (chamfer * 0.86), height - chamfer * 0.74, 0);
      bulb.rotation.z = side * 0.78;
      g.add(housing, bulb);
    } else if (isCargo || style === 'freezer') {
      // Disciplined industrial cool cryo-cyan wall sconces on BOTH sides of Cargo Trench & Sub-Zero Freezer (ZERO purple/magenta cast in Freezer!)
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.26, chamfer * 0.68, 0.48), trimMat);
      housing.position.set(outerX - side * (chamfer * 0.76), height - chamfer * 0.68, 0);
      housing.rotation.z = side * 0.78;
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.14, chamfer * 0.56, 0.30), cyanGlow);
      bulb.position.set(outerX - side * (chamfer * 0.85), height - chamfer * 0.74, 0);
      bulb.rotation.z = side * 0.78;
      g.add(housing, bulb);
    } else if (style === 'hydro') {
      // Hydroponics concept: dual angled cylindrical spotlight cans + soft Fresnel Volumetric Light Shafts!
      for (const frac of [0.85, 1.55]) {
        const sx = outerX - side * (chamfer * frac);
        const sy = height - (frac < 1.1 ? chamfer * 0.75 : 0.72);
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.62, 10), trimMat);
        can.position.set(sx, sy, 0);
        can.rotation.z = side * 0.46;
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.24, 10), warmWhiteGlow);
        lens.position.set(sx - side * 0.14, sy - 0.24, 0);
        lens.rotation.x = Math.PI / 2;
        lens.rotation.y = side * 0.46;
        const coneMat = createVolumetricBeamMaterial(0xd4f8ff, 0.18);
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 2.2, 8.0, 16, 1, true), coneMat);
        cone.position.set(sx - side * 1.85, sy - 3.65, 0);
        cone.rotation.z = side * 0.44;
        cone.userData.skipNormalOutline = true;
        cone.layers.set(LAYER_SKIP_NORMAL);
        g.add(can, lens, cone);
      }
    } else if (isMess) {
      // Subtle warm amber diagnostic strip on Mess Hall ribs
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, chamfer * 0.45, 0.22), amberGlow);
      strip.position.set(outerX - side * (chamfer * 0.82), height - chamfer * 0.72, 0);
      strip.rotation.z = side * 0.78;
      g.add(strip);
    }

    // 6. Twin Vertical Hydraulic Side Risers + Bolted Clamp Collars flanking each column
    for (const pz of [-ribD * 0.42, ribD * 0.42]) {
      const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, postH * 0.94, 8), pipeMat);
      riser.position.set(outerX - side * (postW + 0.18), postH * 0.48, pz);
      g.add(riser);
    }
  }

  // 7. Heavy Overhead Ceiling Header Beam + Dense Longitudinal Pipe Bundles + Center Louvered Vent Grate!
  const headerW = Math.max(2.0, width - chamfer * 1.42);
  const header = new THREE.Mesh(new THREE.BoxGeometry(headerW, isBridge ? 1.12 : 0.64, ribD), bodyMat);
  header.position.set(0, height - (isBridge ? 0.56 : 0.32), 0);
  addInkOutline(header, 1.015);
  g.add(header);

  // Dense Industrial Ceiling Pipe Bundles (12 thick parallel conduits in Hydro, 8 in Bridge/Corridor, 6 in MessHall!)
  const pipeOffsets = isBridge
    ? [-headerW * 0.42, -headerW * 0.34, -headerW * 0.26, -headerW * 0.18, -headerW * 0.06, headerW * 0.06, headerW * 0.18, headerW * 0.26, headerW * 0.34, headerW * 0.42]
    : style === 'hydro'
      ? [-headerW * 0.44, -headerW * 0.36, -headerW * 0.28, -headerW * 0.20, -headerW * 0.12, -headerW * 0.04, headerW * 0.04, headerW * 0.12, headerW * 0.20, headerW * 0.28, headerW * 0.36, headerW * 0.44]
      : style === 'corridor'
        ? [-headerW * 0.43, -headerW * 0.35, -headerW * 0.27, -headerW * 0.20, headerW * 0.20, headerW * 0.27, headerW * 0.35, headerW * 0.43]
        : [-headerW * 0.38, -headerW * 0.29, -headerW * 0.21, headerW * 0.21, headerW * 0.29, headerW * 0.38];
  for (let pi = 0; pi < pipeOffsets.length; pi++) {
    const px = pipeOffsets[pi];
    const rad = isBridge ? (Math.abs(px) < headerW * 0.1 ? 0.26 : 0.19) : style === 'hydro' ? 0.24 : style === 'corridor' ? 0.115 : 0.14;
    const cPipe = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, spanDepth, 8), pipeMat);
    cPipe.rotation.x = Math.PI / 2;
    cPipe.position.set(px, height - (isBridge ? 1.04 : style === 'hydro' ? 0.92 : 0.66), 0);
    g.add(cPipe);
  }
  // Transverse bolted ceiling pipe clamp rack every arch bay
  if (style === 'hydro' || style === 'corridor' || isBridge) {
    const clampBar = new THREE.Mesh(new THREE.BoxGeometry(headerW * 0.92, 0.16, 0.24), trimMat);
    clampBar.position.set(0, height - (isBridge ? 1.12 : style === 'hydro' ? 1.02 : 0.74), spanDepth * 0.35);
    g.add(clampBar);
  }

  // Deep Recessed Louvered Ceiling Vent Grilles spanning the entire corridor & mess hall ceiling spine (with readable metallic ambient bounce!)
  if (style === 'corridor' || style === 'messhall') {
    const ventMat = new THREE.MeshStandardMaterial({
      map: getVentGrilleTex(),
      roughness: 0.44,
      metalness: 0.52,
      emissive: 0x1a2838,
      emissiveIntensity: 0.52,
    });
    const ventW = Math.min(headerW * 0.36, 3.8);
    const vent = new THREE.Mesh(new THREE.PlaneGeometry(ventW, Math.min(spanDepth * 0.84, 3.4)), ventMat);
    vent.rotation.x = Math.PI / 2;
    vent.position.set(0, height - 0.54, spanDepth * 0.32);
    // Flanking steel louver rail frames + cross louvers so the ceiling spine looks richly recessed
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, spanDepth), trimMat);
      rail.position.set(s * (ventW * 0.5 + 0.08), height - 0.60, 0);
      g.add(rail);
    }
    g.add(vent);
  }

  // Heavy Overhead X-Braced Steel Gantry Truss & Industrial Bay Pendant Floodlights for Cargo Trench (true soft Fresnel Volumetric Beams!)
  if (isCargo) {
    const lowerChord = new THREE.Mesh(new THREE.BoxGeometry(headerW * 0.92, 0.36, 0.42), trimMat);
    lowerChord.position.set(0, height - 1.85, 0);
    g.add(lowerChord);
    const webCount = 6;
    for (let i = 0; i < webCount; i++) {
      const x1 = -headerW * 0.44 + (i / webCount) * (headerW * 0.88);
      const x2 = -headerW * 0.44 + ((i + 1) / webCount) * (headerW * 0.88);
      const midX = (x1 + x2) * 0.5;
      const strutLen = Math.hypot(x2 - x1, 1.5);
      const diag = new THREE.Mesh(new THREE.BoxGeometry(0.16, strutLen, 0.22), bodyMat);
      diag.position.set(midX, height - 1.08, 0);
      diag.rotation.z = (i % 2 === 0 ? 1 : -1) * Math.atan2(x2 - x1, 1.5);
      g.add(diag);
    }
    // Dual industrial bay pendant floodlights with silky Fresnel-faded volumetric shafts (ZERO hard trapezoids!)
    for (const fx of [-headerW * 0.24, headerW * 0.24]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.26, 0.65), trimMat);
      lamp.position.set(fx, height - 2.12, 0);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.08, 0.48), fx < 0 ? cyanGlow : amberGlow);
      lens.position.set(fx, height - 2.26, 0);
      const shaftMat = createVolumetricBeamMaterial(fx < 0 ? 0x6ceeff : 0xffcf88, 0.10);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 2.35, 6.0, 16, 1, true), shaftMat);
      shaft.position.set(fx, height - 5.25, 0);
      shaft.userData.skipNormalOutline = true;
      shaft.layers.set(LAYER_SKIP_NORMAL);
      g.add(lamp, lens, shaft);
    }
  }

  // Overhead central light troffer (Warm-White in Mess Hall, Sleek Recessed Cathedral Crown Slits in Bridge!)
  if (isMess) {
    const trofferFrame = new THREE.Mesh(new THREE.BoxGeometry(Math.min(headerW * 0.34, 4.2), 0.18, 0.78), trimMat);
    trofferFrame.position.set(0, height - 0.62, 0);
    const trofferLight = new THREE.Mesh(new THREE.BoxGeometry(Math.min(headerW * 0.30, 3.8), 0.08, 0.56), warmWhiteGlow);
    trofferLight.position.set(0, height - 0.72, 0);
    g.add(trofferFrame, trofferLight);
  } else if (isBridge) {
    // Exact Act 4 Concept: Deeply Coffered Vaulted Cathedral Ceiling + LONGITUDINAL Recessed Cyan/Magenta Ceiling Slits (ZERO horizontal disco zebra ladder rungs!)
    const bridgeCyanSlit = new THREE.MeshStandardMaterial({
      color: 0x162632,
      emissive: 0x42e4f8,
      emissiveIntensity: 0.76,
      roughness: 0.35,
    });
    const bridgeMagSlit = new THREE.MeshStandardMaterial({
      color: 0x241428,
      emissive: 0xd846ac,
      emissiveIntensity: 0.68,
      roughness: 0.35,
    });
    // Central heavy recessed armored spine beams framing the boss spotlight channel
    const centerSpineL = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.90, spanDepth), bodyMat);
    centerSpineL.position.set(-headerW * 0.11, height - 0.84, 0);
    const centerSpineR = centerSpineL.clone();
    centerSpineR.position.x = headerW * 0.11;
    g.add(centerSpineL, centerSpineR);

    for (const side of [-1, 1]) {
      const longRib = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.68, spanDepth), bodyMat);
      longRib.position.set(side * (headerW * 0.30), height - 0.84, 0);
      g.add(longRib);
      // Sleek longitudinal recessed ceiling strips running parallel to the hall ribs (matches Act 4 concept ceiling rhythm!)
      const innerMagHousing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, spanDepth * 0.56), trimMat);
      innerMagHousing.position.set(side * (headerW * 0.16), height - 0.96, 0);
      const innerMagBar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, spanDepth * 0.44), bridgeMagSlit);
      innerMagBar.position.set(side * (headerW * 0.16), height - 1.07, 0);

      const outerCyanHousing = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, spanDepth * 0.62), trimMat);
      outerCyanHousing.position.set(side * (headerW * 0.24), height - 0.96, 0);
      const outerCyanBar = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, spanDepth * 0.48), bridgeCyanSlit);
      outerCyanBar.position.set(side * (headerW * 0.24), height - 1.07, 0);
      g.add(innerMagHousing, innerMagBar, outerCyanHousing, outerCyanBar);
    }
  }

  // Draping industrial power cables under Hydroponics arches!
  if (style === 'hydro') {
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.72, metalness: 0.25 });
    for (const zOff of [-0.55, 0.55]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-headerW * 0.44, height - 0.72, zOff),
        new THREE.Vector3(-headerW * 0.18, height - 1.95, zOff * 1.25),
        new THREE.Vector3(headerW * 0.18, height - 1.82, zOff * 0.8),
        new THREE.Vector3(headerW * 0.44, height - 0.72, zOff),
      ]);
      const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.055, 6, false), cableMat);
      g.add(cable);
    }
  }

  return g;
}

/**
 * Heavy Beveled Octagonal Bulkhead Doorway Frame (concept_holding_cell_cryo_wing.png & Act 3 Mess Hall!)
 */
export function createOctagonalPortalFrame(
  openW: number,
  openH: number,
  wallThick: number,
  mats: ShipPaletteMats,
  rimColorL = 0xff9b42,
  rimColorR = 0x4ef6ff
): THREE.Group {
  const g = new THREE.Group();
  const frameT = 0.46;
  const depth = wallThick + 0.36;
  const chamfer = Math.min(1.15, Math.min(openW, openH) * 0.22);

  for (const side of [-1, 1]) {
    // Vertical jamb
    const jambH = openH - chamfer;
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(frameT, jambH, depth), mats.gunmetalTrim);
    jamb.position.set(side * (openW * 0.5 + frameT * 0.35), jambH * 0.5, 0);
    addInkOutline(jamb, 1.02);
    // 45° beveled upper corner cheek
    const corner = new THREE.Mesh(new THREE.BoxGeometry(frameT * 1.05, chamfer * 1.52, depth * 0.96), mats.gunmetalTrim);
    corner.position.set(side * (openW * 0.5 - chamfer * 0.34), openH - chamfer * 0.36, 0);
    corner.rotation.z = side * 0.785;
    addInkOutline(corner, 1.02);
    // Subtle colored rim indicator strip inside jamb bevel
    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, jambH * 0.7, 0.12),
      new THREE.MeshBasicMaterial({ color: side < 0 ? rimColorL : rimColorR })
    );
    rim.position.set(side * (openW * 0.5 - 0.02), jambH * 0.48, depth * 0.42);
    g.add(jamb, corner, rim);
  }

  // Top lintel beam
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(openW - chamfer * 1.1, frameT, depth), mats.gunmetalTrim);
  lintel.position.set(0, openH + frameT * 0.32, 0);
  addInkOutline(lintel, 1.02);
  // Floor armored steel threshold sill
  const sill = new THREE.Mesh(new THREE.BoxGeometry(openW + frameT * 1.4, 0.08, depth * 1.06), mats.gunmetalRib);
  sill.position.set(0, 0.04, 0);
  g.add(lintel, sill);

  return g;
}

/**
 * Exact Holding Cell #4 Shattered/Glowing Cyan Force-Field Barrier + Overhead Amber Bar + Sparking Arcs!
 * (Matches concept_holding_cell_cryo_wing.png 1:1!)
 */
export function createShatteredCellBarrier(width: number, height: number, mats: ShipPaletteMats): {
  frame: THREE.Group;
  barrierMeshes: THREE.Object3D[];
} {
  const frame = createOctagonalPortalFrame(width - 0.4, height - 0.2, 0.46, mats, 0xff9b42, 0x4ef6ff);

  // Overhead warm amber holding-cell status beacon + slim cyan indicator bar directly beneath it (exact concept_holding_cell_cryo_wing!)
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xff9234 });
  const cyanSlotMat = new THREE.MeshBasicMaterial({ color: 0x56f6ff });
  for (const zSide of [-1, 1]) {
    const amberBox = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.30, 0.34), mats.gunmetalTrim);
    amberBox.position.set(0, height + 0.22, zSide * 0.24);
    addInkOutline(amberBox, 1.02);
    const amberLens = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.16, 0.10), amberMat);
    amberLens.position.set(0, height + 0.22, zSide * 0.39);
    const cyanBar = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.055, 0.08), cyanSlotMat);
    cyanBar.position.set(0, height - 0.06, zSide * 0.36);
    frame.add(amberBox, amberLens, cyanBar);
  }
  // Armored conduit pipe climbing neatly up the right jamb toward the overhead amber beacon (exact concept_holding_cell_cryo_wing!)
  const condVert = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, height * 0.85, 8), mats.pipeSteel);
  condVert.position.set(width * 0.5 + 0.42, height * 0.52, 0.34);
  frame.add(condVert);
  // Heavy angled dark-steel baseboard scupper brackets housing thin recessed 0.05m magenta LED slots (ZERO raw pink floor bricks!)
  const magTrim = new THREE.MeshBasicMaterial({ color: 0xff48ba });
  for (const s of [-1, 1]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.24, 0.44), mats.gunmetalTrim);
    housing.position.set(s * (width * 0.5 + 0.44), 0.12, 0.28);
    addInkOutline(housing, 1.02);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.08), magTrim);
    slot.position.set(s * (width * 0.5 + 0.44), 0.14, 0.49);
    frame.add(housing, slot);
  }

  // Crystal-clear cyan energy barrier with an ACTUAL blown-out jagged central breach + 3D beveled perimeter glass teeth + floor threshold shards!
  const barrierMeshes: THREE.Object3D[] = [];
  const glassMat = new THREE.MeshBasicMaterial({
    map: getShatteredBarrierTex(),
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.5, height - 0.3), glassMat);
  glassPane.position.set(0, height * 0.5, 0);
  glassPane.userData.skipNormalOutline = true;
  glassPane.layers.set(LAYER_SKIP_NORMAL);
  barrierMeshes.push(glassPane);

  // Sculpted 3D Beveled Glowing Cyan Shattered Glass Teeth jutting inward from the steel doorframe (exact concept_holding_cell_cryo_wing.png!)
  const crystalMat = createStylizedMaterial({
    color: 0x52f2ff,
    emissive: 0x26c8e8,
    emissiveIntensity: 0.65,
    transparent: true,
    opacity: 0.62,
    roughness: 0.08,
    metalness: 0.15,
    rimColor: 0xe6ffff,
    rimStrength: 0.85,
  });
  crystalMat.depthWrite = false;
  const toothSpecs: [number, number, number, number, number][] = [
    [-width * 0.44, height * 0.25, 0.68, 0.42, 0.18],
    [-width * 0.44, height * 0.64, 0.78, 0.48, -0.22],
    [width * 0.44, height * 0.32, 0.72, 0.46, Math.PI - 0.15],
    [width * 0.44, height * 0.70, 0.66, 0.44, Math.PI + 0.24],
    [-width * 0.18, height * 0.90, 0.56, 0.38, -Math.PI / 2 + 0.16],
    [width * 0.18, height * 0.90, 0.62, 0.40, -Math.PI / 2 - 0.18],
    [-width * 0.20, 0.22, 0.58, 0.38, Math.PI / 2 - 0.22],
    [width * 0.22, 0.22, 0.54, 0.36, Math.PI / 2 + 0.20],
  ];
  for (const [tx, ty, tLen, tWid, tRot] of toothSpecs) {
    const sh = new THREE.Shape();
    sh.moveTo(0, -tWid * 0.5);
    sh.lineTo(tLen, 0.04);
    sh.lineTo(0, tWid * 0.5);
    sh.closePath();
    const toothGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.055, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1 });
    toothGeo.center();
    const tooth = new THREE.Mesh(toothGeo, crystalMat);
    tooth.position.set(tx, ty, 0.02);
    tooth.rotation.z = tRot;
    tooth.userData.skipNormalOutline = true;
    tooth.layers.set(LAYER_SKIP_NORMAL);
    barrierMeshes.push(tooth);
  }

  // Crisp glowing shattered cyan glass shards resting along both sides of the wet floor threshold (exact concept_holding_cell_cryo_wing!)
  const shardMat = new THREE.MeshBasicMaterial({
    color: 0x7ef8ff,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (let i = 0; i < 12; i++) {
    const sh = new THREE.Shape();
    const s = 0.14 + (i % 4) * 0.06;
    sh.moveTo(0, s);
    sh.lineTo(s * 0.92, -s * 0.22);
    sh.lineTo(-s * 0.52, -s * 0.78);
    sh.closePath();
    const fShard = new THREE.Mesh(new THREE.ShapeGeometry(sh), shardMat);
    fShard.rotation.x = -Math.PI / 2;
    fShard.rotation.z = i * 1.15;
    const zSide = i % 2 === 0 ? 0.52 + (i % 3) * 0.34 : -0.48 - (i % 3) * 0.28;
    fShard.position.set(-2.3 + i * 0.42, 0.032, zSide);
    fShard.userData.skipNormalOutline = true;
    fShard.layers.set(LAYER_SKIP_NORMAL);
    frame.add(fShard);
  }

  return { frame, barrierMeshes };
}

/**
 * Wheeled Stainless-Steel Culinary Evidence Cart holding the Chef's Knife outside Holding Cell #4!
 * (Exact match to concept_holding_cell_cryo_wing.png!)
 */
export function createEvidenceCart(mats: ShipPaletteMats): THREE.Group {
  const g = new THREE.Group();
  const w = 1.68;
  const d = 1.02;
  const h = 0.96;

  // 2 brushed stainless tray shelves with raised containment rims
  for (const sy of [0.28, h - 0.04]) {
    const tray = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), mats.stainlessSteel);
    tray.position.y = sy;
    tray.castShadow = true;
    tray.receiveShadow = true;
    addInkOutline(tray, 1.02);
    g.add(tray);
    // Raised lip rails
    for (const fz of [-d * 0.48, d * 0.48]) {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.055, 0.03), mats.gunmetalTrim);
      lip.position.set(0, sy + 0.04, fz);
      g.add(lip);
    }
    for (const fx of [-w * 0.48, w * 0.48]) {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.055, d), mats.gunmetalTrim);
      lip.position.set(fx, sy + 0.04, 0);
      g.add(lip);
    }
  }

  // 4 tubular stainless legs + bent push-handles + swivel rubber caster wheels!
  const wheelMat = createStylizedMaterial({ color: 0x161a20, roughness: 0.78 });
  for (const [lx, lz] of [
    [-w * 0.46, -d * 0.45],
    [w * 0.46, -d * 0.45],
    [-w * 0.46, d * 0.45],
    [w * 0.46, d * 0.45],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, h + 0.14, 8), mats.stainlessSteel);
    leg.position.set(lx, (h + 0.14) * 0.5 + 0.06, lz);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.042, 12), wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(lx, 0.065, lz);
    g.add(leg, wheel);
  }
  // Curved tubular push bars on left & right ends
  for (const side of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, d * 0.92, 8), mats.stainlessSteel);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(side * (w * 0.46), h + 0.18, 0);
    g.add(bar);
  }

  return g;
}

/**
 * Industrial Corrugated Freight Container for Cargo Conveyor Trench (replaces flat stretched boxes!)
 */
export function createFreightContainer(
  w: number,
  h: number,
  d: number,
  variant: 'cryo' | 'hazard',
  mats: ShipPaletteMats
): THREE.Group {
  const g = new THREE.Group();
  const baseMat =
    variant === 'cryo'
      ? createStylizedMaterial({ color: 0x2d4860, metalness: 0.55, roughness: 0.36, rimColor: 0x62e8ff, rimStrength: 0.28 })
      : createStylizedMaterial({ color: 0x454d58, metalness: 0.52, roughness: 0.42, rimColor: 0xffb84d, rimStrength: 0.28 });

  const core = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, h - 0.14, d - 0.14), baseMat);
  core.castShadow = true;
  core.receiveShadow = true;
  addInkOutline(core, 1.015);
  g.add(core);

  // Heavy structural corner bumper frame rails
  for (const sy of [-h * 0.47, h * 0.47]) {
    const rL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, d), mats.gunmetalTrim);
    rL.position.set(-w * 0.47, sy, 0);
    const rR = rL.clone();
    rR.position.x = w * 0.47;
    const rF = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, 0.18), mats.gunmetalTrim);
    rF.position.set(0, sy, d * 0.47);
    const rB = rF.clone();
    rB.position.z = -d * 0.47;
    g.add(rL, rR, rF, rB);
  }
  for (const [cx, cz] of [[-w * 0.47, -d * 0.47], [w * 0.47, -d * 0.47], [-w * 0.47, d * 0.47], [w * 0.47, d * 0.47]]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.2, h, 0.2), mats.gunmetalTrim);
    col.position.set(cx, 0, cz);
    g.add(col);
  }

  // Corrugated vertical steel ribs along both long sides
  const ribCount = Math.max(4, Math.floor(d / 0.85));
  for (let i = 1; i < ribCount; i++) {
    const rz = -d * 0.44 + (i / ribCount) * d * 0.88;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, h * 0.78, 0.14), mats.gunmetalRib);
    rib.position.set(0, 0, rz);
    g.add(rib);
  }

  // Lower hazard or glowing cryo accent stripe
  const bandMat = variant === 'hazard' ? mats.hazardMat : new THREE.MeshBasicMaterial({ color: 0x4ef6ff });
  const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, variant === 'hazard' ? 0.42 : 0.14, d * 0.86), bandMat);
  band.position.y = variant === 'hazard' ? -h * 0.28 : h * 0.26;
  g.add(band);

  return g;
}

/**
 * Industrial Conveyor Belt Spine for Cargo Trench (beveled steel rails + rolling drums + hazard edge!)
 */
export function createConveyorDeckSpine(length: number, width: number, mats: ShipPaletteMats): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(width - 0.3, 0.72, length), mats.gunmetalRib);
  base.position.y = 0.36;
  base.receiveShadow = true;
  g.add(base);

  // Side armored guide rails + hazard trim
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.92, length + 0.1), mats.gunmetalTrim);
    rail.position.set(side * (width * 0.5 - 0.12), 0.46, 0);
    const haz = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, length), mats.hazardMat);
    haz.position.set(side * (width * 0.5 + 0.01), 0.24, 0);
    g.add(rail, haz);
  }

  // Steel conveyor roller bars every 1.4m
  const count = Math.floor(length / 1.4);
  for (let i = 0; i < count; i++) {
    const rz = -length * 0.48 + (i + 0.5) * (length / count);
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, width - 0.56, 8), mats.pipeSteel);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(0, 0.79, rz);
    g.add(roller);
  }
  return g;
}

/**
 * Sculpted Atrium Culinary Reactor Core:
 * Armored octagonal holo-emitter pedestal + glowing cyan containment rings + glazed pink holographic donut with sprinkles!
 */
export function createAtriumReactorCore(mats: ShipPaletteMats): {
  pedestal: THREE.Group;
  holoSpinner: THREE.Group;
} {
  const pedestal = new THREE.Group();
  const baseOct = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.7, 0.9, 8), mats.gunmetalRib);
  baseOct.position.y = 0.45;
  baseOct.receiveShadow = true;
  addInkOutline(baseOct, 1.015);
  const topDeck = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.1, 0.48, 8), mats.gunmetalTrim);
  topDeck.position.y = 1.14;
  topDeck.receiveShadow = true;
  const hazCollar = new THREE.Mesh(new THREE.CylinderGeometry(4.32, 4.32, 0.24, 8), mats.hazardMat);
  hazCollar.position.y = 0.22;
  const emitterDish = new THREE.Mesh(
    new THREE.CylinderGeometry(2.4, 2.8, 0.18, 16),
    new THREE.MeshBasicMaterial({ color: 0x3ef3ff })
  );
  emitterDish.position.y = 1.42;
  pedestal.add(baseOct, topDeck, hazCollar, emitterDish);

  // 4 angled holographic projector pylons + luminous upward cyan projection beams into the Holo-Donut!
  const projBeamMat = createVolumetricBeamMaterial(0x52f6ff, 0.22, { topFade: 0.92, bottomFade: 0.15, edgePower: 1.6 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.9, 0.55), mats.gunmetalTrim);
    pylon.position.set(Math.cos(a) * 3.55, 1.5, Math.sin(a) * 3.55);
    pylon.rotation.y = -a;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0x62f6ff }));
    tip.position.set(Math.cos(a) * 3.55, 2.52, Math.sin(a) * 3.55);
    const pBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.14, 3.1, 12, 1, true), projBeamMat);
    pBeam.position.set(Math.cos(a) * 2.45, 3.55, Math.sin(a) * 2.45);
    pBeam.lookAt(0, 4.4, 0);
    pBeam.rotateX(Math.PI / 2);
    pBeam.userData.skipNormalOutline = true;
    pBeam.layers.set(LAYER_SKIP_NORMAL);
    pedestal.add(pylon, tip, pBeam);
  }

  // Vivid High-Contrast Luminous Holographic Glazed Culinary Donut (Electric Cyan + Hot Magenta Fresnel Rim + Scanlines!)
  const holoSpinner = new THREE.Group();
  holoSpinner.position.y = 4.4;
  const holoDoughMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColorA: { value: new THREE.Color(0x2cf4ff) },
      uColorB: { value: new THREE.Color(0xff42b8) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
        float fres = pow(max(1.0 - ndv, 1e-4), 1.65);
        float scan = 0.62 + 0.38 * sin(vLocalPos.y * 36.0);
        vec3 col = mix(uColorA, uColorB, fres * 0.65) * (0.42 + fres * 1.85) * scan;
        gl_FragColor = vec4(col, clamp(0.18 + fres * 0.80, 0.0, 0.94));
      }
    `,
  });
  const holoGlazeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColorA: { value: new THREE.Color(0xff34a8) },
      uColorB: { value: new THREE.Color(0x52f8ff) },
    },
    vertexShader: holoDoughMat.vertexShader,
    fragmentShader: holoDoughMat.fragmentShader,
  });
  const donutBody = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.68, 16, 32), holoDoughMat);
  donutBody.userData.skipNormalOutline = true;
  const donutGlaze = new THREE.Mesh(new THREE.TorusGeometry(1.98, 0.60, 14, 32), holoGlazeMat);
  donutGlaze.position.z = 0.14;
  donutGlaze.scale.set(1.01, 1.01, 0.84);
  donutGlaze.userData.skipNormalOutline = true;
  const holoWire = new THREE.Mesh(
    new THREE.TorusGeometry(1.97, 0.70, 10, 24),
    new THREE.MeshBasicMaterial({ color: 0x62f6ff, wireframe: true, transparent: true, opacity: 0.22, depthWrite: false })
  );
  holoWire.userData.skipNormalOutline = true;
  holoSpinner.add(donutBody, donutGlaze, holoWire);

  // Luminous holographic sprinkles
  const sprinkleCols = [0x62f6ff, 0xffe458, 0x7dff8a, 0xff70c8];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const sp = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.065, 0.24, 4, 6),
      new THREE.MeshBasicMaterial({ color: sprinkleCols[i % sprinkleCols.length] })
    );
    sp.position.set(Math.cos(a) * 1.98, Math.sin(a) * 1.98, 0.72);
    sp.rotation.z = a + 0.6;
    sp.userData.skipNormalOutline = true;
    holoSpinner.add(sp);
  }

  // Thick beveled glowing cyan & magenta gyroscopic orbital rings
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x52f6ff, transparent: true, opacity: 0.88 });
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.095, 8, 40), ringMat);
  r1.rotation.x = 0.42;
  r1.userData.skipNormalOutline = true;
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(3.65, 0.075, 8, 40), new THREE.MeshBasicMaterial({ color: 0xff48ba, transparent: true, opacity: 0.82 }));
  r2.rotation.y = 0.52;
  r2.rotation.x = -0.35;
  r2.userData.skipNormalOutline = true;
  holoSpinner.add(r1, r2);

  // 4 Bolted Radial Cryo-Conduit Floor Manifolds OUTSIDE the 8.2m Mirror Curb (exact -a rotation so pipes align 100% radially into both bolted flanges!)
  const collarGlowMat = new THREE.MeshBasicMaterial({ color: 0x4ef6ff });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.8, 10), mats.pipeSteel);
    feed.rotation.z = Math.PI / 2;
    feed.rotation.y = -a;
    feed.position.set(Math.cos(a) * 10.35, 0.16, Math.sin(a) * 10.35);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.16, 10), collarGlowMat);
    collar.rotation.z = Math.PI / 2;
    collar.rotation.y = -a;
    collar.position.set(Math.cos(a) * 10.35, 0.16, Math.sin(a) * 10.35);
    const flangeInner = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.56), mats.gunmetalTrim);
    flangeInner.position.set(Math.cos(a) * 8.45, 0.18, Math.sin(a) * 8.45);
    flangeInner.rotation.y = -a;
    const flangeOuter = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.40, 0.62), mats.gunmetalRib);
    flangeOuter.position.set(Math.cos(a) * 12.25, 0.20, Math.sin(a) * 12.25);
    flangeOuter.rotation.y = -a;
    pedestal.add(feed, collar, flangeInner, flangeOuter);
  }

  return { pedestal, holoSpinner };
}

/**
 * Exact Act 3 Mess Hall Commercial Stainless-Steel Prep Table:
 * - Brushed stainless top, 2 left-side drawers + 1 right cabinet door with handles
 * - Open slatted lower shelf with a stainless mixing bowl tucked underneath
 * - Optional Speed-10 Batter Chaos: sculpted 3D flying batter splash arcs, dripping strands over front edge,
 *   organic batter puddles on tabletop & floor, flour dusting clouds, wooden rolling pin & wire whisk!
 */
export function createIndustrialPrepTable(
  sx: number,
  sz: number,
  mats: ShipPaletteMats,
  withBatterChaos = false
): THREE.Group {
  const g = new THREE.Group();
  const topY = 1.04;

  // Brushed stainless countertop slab with beveled bullnose edge
  const top = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.09, sz), mats.stainlessSteel);
  top.position.y = topY;
  top.castShadow = true;
  top.receiveShadow = true;
  addInkOutline(top, 1.015);
  g.add(top);

  // Left-side 2-drawer + Right-side cabinet bay (offset cleanly leaving open shelf space on left end like Act 3 concept!)
  const cabW = sx * 0.62;
  const cabH = 0.68;
  const cabD = sz * 0.84;
  const cabX = sx * 0.14;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, cabD), mats.oliveIndustrial);
  cab.position.set(cabX, 0.64, 0);
  cab.castShadow = true;
  cab.receiveShadow = true;
  addInkOutline(cab, 1.015);
  g.add(cab);

  // Recessed drawer faces, cabinet door & chrome bar pulls on BOTH front (+Z) & back (-Z) faces!
  for (const side of [-1, 1]) {
    const fz = side * (cabD * 0.5 + 0.015);
    // 2 stacked drawers on left half of cabinet
    for (const dy of [0.80, 0.50]) {
      const drw = new THREE.Mesh(new THREE.BoxGeometry(cabW * 0.44, 0.24, 0.03), mats.gunmetalTrim);
      drw.position.set(cabX - cabW * 0.24, dy, fz);
      const pull = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.032, 0.05), mats.stainlessSteel);
      pull.position.set(cabX - cabW * 0.24, dy, fz + side * 0.025);
      g.add(drw, pull);
    }
    // Single taller cabinet door on right half
    const door = new THREE.Mesh(new THREE.BoxGeometry(cabW * 0.44, 0.56, 0.03), mats.gunmetalTrim);
    door.position.set(cabX + cabW * 0.24, 0.65, fz);
    const doorPull = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.24, 0.05), mats.stainlessSteel);
    doorPull.position.set(cabX + cabW * 0.08, 0.68, fz + side * 0.025);
    g.add(door, doorPull);
  }

  // Open tubular lower shelf spanning the left open bay + stainless mixing bowl tucked underneath!
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.92, 0.05, sz * 0.86), mats.gunmetalRib);
  shelf.position.y = 0.20;
  g.add(shelf);
  const underBowl = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.18, 0),
        new THREE.Vector2(0.27, 0.14),
        new THREE.Vector2(0.29, 0.24),
        new THREE.Vector2(0.26, 0.24),
        new THREE.Vector2(0.17, 0.04),
      ],
      16
    ),
    mats.stainlessSteel
  );
  underBowl.position.set(-sx * 0.30, 0.23, 0.12);
  addInkOutline(underBowl, 1.03);
  g.add(underBowl);

  // 4 tubular stainless table legs
  for (const [lx, lz] of [
    [-sx * 0.46, -sz * 0.44],
    [sx * 0.46, -sz * 0.44],
    [-sx * 0.46, sz * 0.44],
    [sx * 0.46, sz * 0.44],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, topY, 8), mats.stainlessSteel);
    leg.position.set(lx, topY * 0.5, lz);
    g.add(leg);
  }

  if (withBatterChaos) {
    // Glossy translucent depthWrite:false batter drip material -> ZERO black Depth-Sobel stalactite/spider-leg outlines!
    const batterDripMat = new THREE.MeshStandardMaterial({
      color: 0xf4dfb2,
      emissive: 0x2b200e,
      emissiveIntensity: 0.22,
      roughness: 0.16,
      metalness: 0.04,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    // Lit glossy floor & tabletop batter puddles (catches warm specular light & shadows — NOT flat unlit paper stickers!)
    const puddleMat = new THREE.MeshStandardMaterial({
      map: getBatterPuddleTex(),
      roughness: 0.15,
      metalness: 0.05,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const flourMat = new THREE.MeshStandardMaterial({
      map: getFlourDustFloorTex(),
      roughness: 0.92,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    // Physically Continuous Batter Cascade: Tabletop Pool under Mixer -> Front Lip Drips -> Lower Shelf Spill -> Floor Puddle Directly Underneath!
    const mixerSideX = -sx * 0.20;
    const puddles: [number, number, number, number][] = [
      [mixerSideX, topY + 0.052, sz * 0.5 - 0.36, 1.32],     // Directly under & spilling to front lip!
      [mixerSideX + 0.08, 0.232, sz * 0.5 - 0.22, 0.88],     // Secondary spill pooling on open lower shelf!
      [mixerSideX + 0.04, 0.018, sz * 0.5 + 0.14, 1.38],     // Glossy floor puddle directly vertically beneath drips!
    ];
    for (const [px, py, pz, ps] of puddles) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(ps, ps), puddleMat);
      p.rotation.x = -Math.PI / 2;
      p.rotation.z = px * 1.4;
      p.position.set(px, py, pz);
      p.receiveShadow = true;
      p.userData.skipNormalOutline = true;
      p.layers.set(LAYER_SKIP_NORMAL);
      g.add(p);
    }

    // Subtle flour dusting on the stainless tabletop ONLY
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.05), flourMat);
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(sx * 0.24, topY + 0.053, 0.06);
    fl.userData.skipNormalOutline = true;
    fl.layers.set(LAYER_SKIP_NORMAL);
    g.add(fl);

    // Continuous glossy batter drips cascading from Tabletop Front Lip -> Lower Shelf -> Floor Puddle!
    for (const [dx, topStart, botEnd] of [
      [mixerSideX - 0.22, topY + 0.04, 0.24],
      [mixerSideX + 0.04, topY + 0.04, 0.02],
      [mixerSideX + 0.26, topY + 0.04, 0.56],
      [mixerSideX - 0.12, 0.23, 0.02],
    ]) {
      const lipZ = sz * 0.506;
      const dCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(dx, topStart, lipZ - 0.10),
        new THREE.Vector3(dx, topStart - 0.04, lipZ),
        new THREE.Vector3(dx + 0.012, (topStart + botEnd) * 0.5, lipZ + 0.014),
        new THREE.Vector3(dx, botEnd, lipZ + 0.01),
      ]);
      const drip = new THREE.Mesh(new THREE.TubeGeometry(dCurve, 8, 0.015, 6, false), batterDripMat);
      drip.userData.skipNormalOutline = true;
      drip.layers.set(LAYER_SKIP_NORMAL);
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), batterDripMat);
      drop.position.set(dx, botEnd + 0.012, lipZ + 0.01);
      drop.userData.skipNormalOutline = true;
      drop.layers.set(LAYER_SKIP_NORMAL);
      g.add(drip, drop);
    }

    // Wooden Rolling Pin + Wire Balloon Whisk resting on tabletop
    const woodMat = createStylizedMaterial({ color: 0xba7c42, roughness: 0.58, rimColor: 0xffe2b0 });
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.44, 12), woodMat);
    pin.rotation.z = Math.PI / 2;
    pin.rotation.y = 0.28;
    pin.position.set(1.05, topY + 0.09, 0.22);
    addInkOutline(pin, 1.04);
    for (const side of [-1, 1]) {
      const hdl = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8), woodMat);
      hdl.rotation.z = Math.PI / 2;
      hdl.rotation.y = 0.28;
      hdl.position.set(1.05 + Math.cos(0.28) * side * 0.28, topY + 0.09, 0.22 - Math.sin(0.28) * side * 0.28);
      g.add(hdl);
    }
    const whiskHdl = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.22, 8), mats.stainlessSteel);
    whiskHdl.rotation.z = Math.PI / 2;
    whiskHdl.rotation.y = -0.45;
    whiskHdl.position.set(0.75, topY + 0.075, -0.32);
    const whiskHead = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), mats.stainlessSteel);
    whiskHead.scale.set(1.5, 0.72, 0.72);
    whiskHead.position.set(0.58, topY + 0.095, -0.24);
    g.add(pin, whiskHdl, whiskHead);
  }

  return g;
}

/**
 * Exact Act 3 Mess Hall Overhead Stainless Pot & Utensil Hook Rack!
 */
export function createHangingPotHookRack(width: number, mats: ShipPaletteMats): THREE.Group {
  const g = new THREE.Group();
  const copperMat = createStylizedMaterial({ color: 0xc87442, metalness: 0.74, roughness: 0.26, rimColor: 0xffe4b8 });
  // Beefy rectangular tubular stainless pot rack frame (exact Act 3 Mess Hall concept!)
  for (const rz of [-0.26, 0.26]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, width, 10), mats.stainlessSteel);
    bar.rotation.z = Math.PI / 2;
    bar.position.z = rz;
    g.add(bar);
  }
  for (const rx of [-width * 0.5, 0, width * 0.5]) {
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.56, 8), mats.stainlessSteel);
    cross.rotation.x = Math.PI / 2;
    cross.position.x = rx;
    g.add(cross);
  }
  // 4 sturdy ceiling suspension rods rising to the galley rafters
  for (const sx of [-width * 0.44, width * 0.44]) {
    for (const sz of [-0.24, 0.24]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 4.1, 8), mats.pipeSteel);
      rod.position.set(sx, 2.05, sz);
      g.add(rod);
    }
  }
  // 7 heavy S-hooks + 2 cast-iron skillets + copper saucepan + stainless ladle & whisk!
  const hooks = [-0.42, -0.28, -0.14, 0.0, 0.14, 0.28, 0.42];
  hooks.forEach((f, i) => {
    const hx = f * width;
    const hz = i % 2 === 0 ? 0.26 : -0.26;
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 6, 12, Math.PI * 1.45), mats.stainlessSteel);
    hook.position.set(hx, -0.10, hz);
    g.add(hook);
    if (i === 0 || i === 5) {
      // Sculpted 3D Deep Cast-Iron Skillet turned 3/4 sideways so flared pan depth & curved rim read unmistakably (ZERO flat camera-facing discs!)
      const skillet = new THREE.Group();
      skillet.position.set(hx, -0.34, hz);
      skillet.rotation.set(0.18, i === 0 ? 1.15 : -1.08, 0.08);
      const hdl = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.36, 0.026), mats.gunmetalTrim);
      const panPts = [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(0.21, 0),
        new THREE.Vector2(0.28, 0.095),
        new THREE.Vector2(0.26, 0.105),
        new THREE.Vector2(0.19, 0.025),
        new THREE.Vector2(0.001, 0.025),
      ];
      const pan = new THREE.Mesh(new THREE.LatheGeometry(panPts, 18), mats.gunmetalRib);
      pan.rotation.x = Math.PI / 2;
      pan.position.set(0, -0.38, -0.02);
      addInkOutline(pan, 1.03);
      skillet.add(hdl, pan);
      g.add(skillet);
    } else if (i === 2) {
      // Gleaming 3D Hollow Hammered-Copper Saucepan turned 3/4 sideways so deep cylindrical pot body catches warm rim speculars!
      const sauce = new THREE.Group();
      sauce.position.set(hx, -0.32, hz);
      sauce.rotation.set(0.16, -1.12, -0.08);
      const hdl = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.36, 0.022), mats.stainlessSteel);
      const potPts = [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(0.19, 0),
        new THREE.Vector2(0.21, 0.22),
        new THREE.Vector2(0.23, 0.24),
        new THREE.Vector2(0.19, 0.24),
        new THREE.Vector2(0.17, 0.025),
        new THREE.Vector2(0.001, 0.025),
      ];
      const pot = new THREE.Mesh(new THREE.LatheGeometry(potPts, 18), copperMat);
      pot.rotation.x = Math.PI / 2;
      pot.position.set(0, -0.34, -0.06);
      addInkOutline(pot, 1.03);
      sauce.add(hdl, pot);
      g.add(sauce);
    } else if (i === 4) {
      // Stainless soup ladle
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.52, 6), mats.stainlessSteel);
      stem.position.set(hx, -0.40, hz);
      const cup = new THREE.Mesh(new THREE.SphereGeometry(0.10, 10, 8, 0, Math.PI * 2, Math.PI * 0.4, Math.PI * 0.6), mats.stainlessSteel);
      cup.position.set(hx, -0.68, hz + 0.03);
      g.add(stem, cup);
    } else if (i === 6) {
      // Hanging balloon whisk
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.30, 6), mats.stainlessSteel);
      stem.position.set(hx, -0.30, hz);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), mats.stainlessSteel);
      head.scale.set(0.75, 1.45, 0.75);
      head.position.set(hx, -0.54, hz);
      g.add(stem, head);
    }
  });
  return g;
}

/**
 * Exact Act 3 Mess Hall Left-Wall Angled Retro-Futuristic Kitchen Diagnostic Monitor Bank!
 */
export function createWallMonitorBank(width: number, mats: ShipPaletteMats): THREE.Group {
  const g = new THREE.Group();
  const housing = new THREE.Mesh(new THREE.BoxGeometry(width, 2.2, 0.55), mats.oliveIndustrial);
  housing.position.y = 1.95;
  addInkOutline(housing, 1.015);
  const screenPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(width - 0.32, 1.85),
    new THREE.MeshBasicMaterial({ map: getMonitorBankTex() })
  );
  screenPanel.position.set(0, 2.02, 0.29);
  screenPanel.rotation.x = 0.06;
  const desk = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.96, 0.88), mats.gunmetalRib);
  desk.position.set(0, 0.48, 0.24);
  const keypadSlope = new THREE.Mesh(new THREE.BoxGeometry(width - 0.16, 0.12, 0.64), mats.gunmetalTrim);
  keypadSlope.position.set(0, 1.0, 0.38);
  keypadSlope.rotation.x = 0.28;
  g.add(housing, screenPanel, desk, keypadSlope);
  return g;
}

/**
 * Sub-Zero Walk-In Cryo Freezer Frost-Covered Stainless Shelving Rack:
 * Frosted stainless sheet-pan stacks, cryo-sealed stenciled ingredient tubs, pressurized silver coolant canisters,
 * AND dramatic translucent hanging icicle stalactite clusters (ZERO plain black/white cubes!)
 */
export function createFreezerFrostRack(w: number, h: number, d: number, mats: ShipPaletteMats): THREE.Group {
  const g = new THREE.Group();
  const iceMat = createStylizedMaterial({
    color: 0xd4f8ff,
    emissive: 0x3894ba,
    emissiveIntensity: 0.42,
    transparent: true,
    opacity: 0.72,
    roughness: 0.10,
    metalness: 0.15,
    rimColor: 0xffffff,
    rimStrength: 0.70,
  });
  iceMat.depthWrite = false;
  const tubMat = createStylizedMaterial({
    color: 0x385268,
    roughness: 0.38,
    metalness: 0.44,
    rimColor: 0x9ceeff,
    rimStrength: 0.35,
  });
  const doughMat = createStylizedMaterial({
    color: 0xe6d4b0,
    roughness: 0.62,
    rimColor: 0xb8f0ff,
    rimStrength: 0.28,
  });

  // 4 corner stainless rack posts + diagonal side cross-braces
  for (const [px, pz] of [[-w * 0.47, -d * 0.47], [w * 0.47, -d * 0.47], [-w * 0.47, d * 0.47], [w * 0.47, d * 0.47]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, h, 8), mats.stainlessSteel);
    post.position.set(px, h * 0.5, pz);
    g.add(post);
  }
  for (let s = 0; s < 4; s++) {
    const sy = 0.28 + s * (h - 0.52) / 3;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(w, 0.075, d), mats.stainlessSteel);
    shelf.position.y = sy;
    g.add(shelf);
    // Frosted ice rim glaze along shelf front edges
    const frostStrip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.045, d + 0.04), iceMat);
    frostStrip.position.y = sy + 0.04;
    g.add(frostStrip);

    if (s < 3) {
      for (let b = 0; b < 3; b++) {
        const bz = -d * 0.31 + b * (d * 0.31);
        const kind = (s + b) % 3;
        if (kind === 0) {
          // Stacked commercial stainless sheet pans loaded with frozen pastry/dough rounds!
          for (let p = 0; p < 3; p++) {
            const pan = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.035, d * 0.24), mats.stainlessSteel);
            pan.position.set(0, sy + 0.08 + p * 0.14, bz);
            g.add(pan);
            for (const dx of [-0.22, 0.0, 0.22]) {
              const bun = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), doughMat);
              bun.scale.set(1.0, 0.52, 1.0);
              bun.position.set(dx, sy + 0.12 + p * 0.14, bz);
              g.add(bun);
            }
          }
        } else if (kind === 1) {
          // Pressurized cylindrical silver cryo-coolant canisters with cyan pressure rings & top valves!
          for (const cz of [-0.32, 0.32]) {
            const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.62, 12), mats.pipeSteel);
            tank.position.set(0, sy + 0.35, bz + cz);
            addInkOutline(tank, 1.03);
            const band = new THREE.Mesh(new THREE.CylinderGeometry(0.228, 0.228, 0.08, 12), new THREE.MeshBasicMaterial({ color: 0x58f0ff }));
            band.position.set(0, sy + 0.52, bz + cz);
            const valve = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 6, 10), mats.stainlessSteel);
            valve.rotation.x = Math.PI / 2;
            valve.position.set(0, sy + 0.70, bz + cz);
            g.add(tank, band, valve);
          }
        } else {
          // Ribbed cryo-sealed ingredient storage tub with frosted translucent lid & clamps!
          const tub = new THREE.Mesh(new THREE.BoxGeometry(w * 0.74, 0.42, d * 0.25), tubMat);
          tub.position.set(0, sy + 0.25, bz);
          addInkOutline(tub, 1.02);
          const lid = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.08, d * 0.27), iceMat);
          lid.position.set(0, sy + 0.48, bz);
          const haz = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, 0.10, d * 0.20), mats.hazardMat);
          haz.position.set(0, sy + 0.16, bz);
          g.add(tub, lid, haz);
        }
      }
    }
    // Organic multi-spike 3D crystalline icicle stalactite clusters (varied irregular lengths & clustered side needles — ZERO flat paper bunting!)
    for (let ic = 0; ic < 7; ic++) {
      const iz = -d * 0.42 + ic * (d * 0.14);
      const mainLen = 0.22 + ((ic * 23 + s * 11) % 6) * 0.095;
      const sx = (ic % 2 === 0 ? 1 : -1) * w * 0.47;
      const mainIc = new THREE.Mesh(new THREE.ConeGeometry(0.036 + (ic % 3) * 0.012, mainLen, 7), iceMat);
      mainIc.rotation.set(Math.PI + ((ic % 3) - 1) * 0.06, ic * 0.7, 0);
      mainIc.position.set(sx, sy - mainLen * 0.46, iz);
      mainIc.userData.skipNormalOutline = true;
      g.add(mainIc);
      // Paired companion micro-icicle needle for organic cluster silhouette
      const subLen = mainLen * 0.56;
      const subIc = new THREE.Mesh(new THREE.ConeGeometry(0.022, subLen, 6), iceMat);
      subIc.rotation.x = Math.PI;
      subIc.position.set(sx, sy - subLen * 0.46, iz + 0.07);
      subIc.userData.skipNormalOutline = true;
      g.add(subIc);
    }
  }
  return g;
}

/**
 * Heavy Ceiling-Mounted Industrial Cryo Evaporator Fan Coil Unit + Frosted Coolant Manifold Pipes!
 */
export function createFreezerEvaporatorUnit(mats: ShipPaletteMats): THREE.Group {
  const g = new THREE.Group();
  const iceMat = createStylizedMaterial({
    color: 0xd8f8ff,
    emissive: 0x3a94ba,
    emissiveIntensity: 0.38,
    transparent: true,
    opacity: 0.72,
    roughness: 0.10,
  });
  iceMat.depthWrite = false;
  const housing = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.05, 1.4), mats.stainlessSteel);
  addInkOutline(housing, 1.02);
  g.add(housing);
  // 3 recessed industrial blower fan shrouds with dark cages & cyan status LEDs
  for (const fx of [-1.45, 0, 1.45]) {
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.22, 16), mats.gunmetalRib);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(fx, 0, 0.72);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.28, 10), mats.gunmetalTrim);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(fx, 0, 0.72);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.10, 0.03), mats.pipeSteel);
      blade.position.set(fx, 0, 0.74);
      blade.rotation.z = (b / 4) * Math.PI;
      g.add(blade);
    }
    g.add(shroud, hub);
  }
  // Frosted copper/steel coolant return pipes + hanging icicles underneath the evaporator
  for (const py of [-0.25, 0.25]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 5.4, 8), iceMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(0, py, -0.78);
    g.add(pipe);
  }
  for (let i = 0; i < 8; i++) {
    const len = 0.30 + (i % 3) * 0.14;
    const ic = new THREE.Mesh(new THREE.ConeGeometry(0.048, len, 6), iceMat);
    ic.rotation.x = Math.PI;
    ic.position.set(-2.0 + i * 0.56, -0.52 - len * 0.5, 0.62);
    ic.userData.skipNormalOutline = true;
    g.add(ic);
  }
  return g;
}

/**
 * Translucent Overlapping Industrial Walk-In Freezer PVC Strip Curtain!
 */
export function createFreezerStripCurtain(width: number, height: number, mats: ShipPaletteMats): THREE.Group {
  const g = new THREE.Group();
  const header = new THREE.Mesh(new THREE.BoxGeometry(width + 0.2, 0.18, 0.22), mats.stainlessSteel);
  header.position.y = height;
  g.add(header);
  const stripMat = new THREE.MeshStandardMaterial({
    color: 0xc2f0ff,
    transparent: true,
    opacity: 0.28,
    roughness: 0.14,
    metalness: 0.08,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const count = Math.max(6, Math.floor(width / 0.42));
  for (let i = 0; i < count; i++) {
    const sx = -width * 0.46 + (i / (count - 1)) * (width * 0.92);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.38, height - 0.14), stripMat);
    strip.position.set(sx, height * 0.5 - 0.04, (i % 2 === 0 ? 0.03 : -0.03));
    strip.rotation.y = (i % 3 - 1) * 0.08;
    strip.userData.skipNormalOutline = true;
    strip.layers.set(LAYER_SKIP_NORMAL);
    g.add(strip);
  }
  return g;
}

/**
 * Exact Hydroponics Illuminated Emerald-Turquoise Cylindrical Bio-Spice Containment Vat
 * (concept_holding_cell_cryo_wing.png + Swatch #5!):
 * - Heavy bolted gunmetal flanged base & top collar with compression tie-rods
 * - Organic tapered branching alien kelp/vine tendrils with curled fiddlehead spiral tips & Swatch #5 root trunks!
 * - Clustered glowing bioluminescent emerald spore pods & rising suspended bubbles inside translucent fluid!
 */
export function createBioSpiceVat(height: number, radius: number, seed: number, mats: ShipPaletteMats): THREE.Group {
  const g = new THREE.Group();

  // Heavy multi-stepped flanged gunmetal bottom & top compression collars (exact concept_holding_cell_cryo_wing.png!)
  const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.44, radius * 1.54, 0.42, 18), mats.gunmetalRib);
  basePlinth.position.y = 0.21;
  addInkOutline(basePlinth, 1.018);
  const baseFlange = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.28, radius * 1.38, 0.48, 18), mats.gunmetalRib);
  baseFlange.position.y = 0.60;
  addInkOutline(baseFlange, 1.018);
  const baseLip = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.18, radius * 1.26, 0.24, 18), mats.gunmetalTrim);
  baseLip.position.y = 0.92;
  const topLip = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.28, radius * 1.18, 0.34, 18), mats.gunmetalTrim);
  topLip.position.y = height - 0.66;
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.42, radius * 1.32, 0.46, 18), mats.gunmetalRib);
  topCap.position.y = height - 0.32;
  addInkOutline(topCap, 1.018);
  const topCrown = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.16, radius * 1.34, 0.28, 18), mats.gunmetalTrim);
  topCrown.position.y = height + 0.02;
  g.add(basePlinth, baseFlange, baseLip, topLip, topCap, topCrown);

  // 4 Vertical exterior steel compression tie-rods + bolted flange gussets clamping the glass cylinder
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, height - 0.4, 6), mats.pipeSteel);
    rod.position.set(Math.cos(a) * radius * 1.20, height * 0.5, Math.sin(a) * radius * 1.20);
    g.add(rod);
  }

  // Sculpted ORGANIC Thick Swirling Alien Tentacle / Kelp Specimen Mass + Curled Fiddlehead Fronds + Clustered Emerald Spore Pods!
  const sporeGlowMat = new THREE.MeshBasicMaterial({ color: 0x8effc4 });
  const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xc8fff2, transparent: true, opacity: 0.62, depthWrite: false });
  const cylH = height - 1.6;

  // Inner luminous emerald bioluminescent core glow column so every tank radiates deep radioactive emerald-turquoise!
  const innerFluidMat = new THREE.MeshBasicMaterial({
    color: 0x1ef49e,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const innerFluid = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.86, radius * 0.86, cylH, 16), innerFluidMat);
  innerFluid.position.y = 0.98 + cylH * 0.5;
  innerFluid.userData.skipNormalOutline = true;
  innerFluid.layers.set(LAYER_SKIP_NORMAL);
  g.add(innerFluid);

  // Helper to smoothly taper any TubeGeometry along its curve down to a crisp pointed organic tip (ZERO flat blunt tube ends!)
  const makeTaperedOrganicTendril = (
    pts: THREE.Vector3[],
    tubularSegs: number,
    baseRad: number,
    radialSegs: number,
    endTaper = 0.04
  ): THREE.BufferGeometry => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, tubularSegs, baseRad, radialSegs, false);
    const pos = geo.attributes.position;
    const rings = tubularSegs + 1;
    const vertsPerRing = radialSegs + 1;
    const center = new THREE.Vector3();
    for (let r = 0; r < rings; r++) {
      const t = r / tubularSegs;
      curve.getPointAt(t, center);
      const scale = Math.max(endTaper, Math.pow(1 - t, 0.85) * (1.0 + Math.sin(t * Math.PI * 3) * 0.12));
      for (let v = 0; v < vertsPerRing; v++) {
        const idx = r * vertsPerRing + v;
        if (idx >= pos.count) continue;
        pos.setXYZ(
          idx,
          center.x + (pos.getX(idx) - center.x) * scale,
          center.y + (pos.getY(idx) - center.y) * scale,
          center.z + (pos.getZ(idx) - center.z) * scale
        );
      }
    }
    geo.computeVertexNormals();
    return geo;
  };

  // Central sinuous Swatch #5 organic kelp/tentacle specimen tapering smoothly into a curled spiral crown!
  const trunkPts: THREE.Vector3[] = [];
  for (let s = 0; s <= 9; s++) {
    const t = s / 9;
    const swayX = Math.sin(t * 4.6 + seed * 1.9) * radius * 0.30;
    const swayZ = Math.cos(t * 3.8 + seed * 1.3) * radius * 0.30;
    trunkPts.push(new THREE.Vector3(swayX, 0.96 + t * cylH * 0.86, swayZ));
  }
  g.add(new THREE.Mesh(makeTaperedOrganicTendril(trunkPts, 24, 0.34, 8, 0.05), mats.hydroBarkMat));

  // Sculpted curled fiddlehead spiral crest crowning the specimen (smoothly tapering to a crisp tip!)
  const spiralPts: THREE.Vector3[] = [];
  for (let s = 0; s <= 14; s++) {
    const t = s / 14;
    const ang = t * Math.PI * 2.5 + seed;
    const sr = radius * (0.44 * (1 - t * 0.78));
    spiralPts.push(new THREE.Vector3(Math.cos(ang) * sr, 0.98 + cylH * 0.72 + Math.sin(ang) * sr * 0.82, Math.sin(ang * 0.6) * 0.22));
  }
  g.add(new THREE.Mesh(makeTaperedOrganicTendril(spiralPts, 20, 0.16, 7, 0.04), mats.hydroBarkMat));

  // 6 Organic Asymmetric Branching Tentacles tapering cleanly to curled points + bulbous Swatch #5 spore sacs!
  for (let v = 0; v < 6; v++) {
    const a0 = seed * 2.1 + (v / 6) * Math.PI * 2 + (v % 2) * 0.35;
    const startH = 1.0 + (v % 3) * 0.68;
    const reachH = cylH * (0.48 + ((v * 13 + seed) % 5) * 0.10);
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 8; s++) {
      const t = s / 8;
      const curl = t > 0.62 ? (t - 0.62) * 5.2 : 0;
      const ang = a0 + Math.sin(t * 3.1 + v) * 0.9 + curl;
      const rad = radius * (0.14 + Math.sin(t * Math.PI * 0.85) * 0.56 - (t > 0.7 ? (t - 0.7) * 0.52 : 0));
      pts.push(new THREE.Vector3(Math.cos(ang) * rad, startH + t * reachH, Math.sin(ang) * rad));
    }
    g.add(new THREE.Mesh(makeTaperedOrganicTendril(pts, 18, 0.13 - (v % 3) * 0.018, 6, 0.04), mats.hydroBarkMat));

    // Dark-inked bulbous pod housing clustered luminous emerald-mint spores (exact Swatch #5!)
    const forkPt = pts[3];
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 7), mats.hydroBarkMat);
    bulb.scale.set(0.85, 1.35, 0.85);
    bulb.position.copy(forkPt);
    g.add(bulb);
    for (let p = 0; p < 3; p++) {
      const pod = new THREE.Mesh(new THREE.SphereGeometry(0.068 + (p === 0 ? 0.032 : 0), 7, 6), sporeGlowMat);
      pod.position.set(
        forkPt.x + Math.cos(p * 2.1 + v) * 0.11,
        forkPt.y + (p - 1) * 0.07,
        forkPt.z + Math.sin(p * 2.1 + v) * 0.11
      );
      pod.userData.skipNormalOutline = true;
      g.add(pod);
    }
  }

  // Rising translucent fluid bubbles inside the glowing vat
  for (let b = 0; b < 14; b++) {
    const ba = seed * 3.1 + b * 1.4;
    const br = radius * (0.32 + (b % 4) * 0.15);
    const bub = new THREE.Mesh(new THREE.SphereGeometry(0.032 + (b % 3) * 0.018, 7, 6), bubbleMat);
    bub.position.set(Math.cos(ba) * br, 1.15 + (b / 14) * (cylH - 0.5), Math.sin(ba) * br);
    bub.userData.skipNormalOutline = true;
    g.add(bub);
  }

  // Luminous translucent emerald-turquoise glass cylinder housing + Curved Glossy Specular Highlight Streaks (concept_holding_cell_cryo_wing!)
  const glassMat = createStylizedMaterial({
    color: 0x24f5a4,
    emissive: 0x10b876,
    emissiveIntensity: 0.78,
    transparent: true,
    opacity: 0.36,
    roughness: 0.08,
    metalness: 0.10,
    rimColor: 0x8effe2,
    rimStrength: 0.82,
    sssColor: 0x52ffb8,
    sssStrength: 0.48,
  });
  glassMat.depthWrite = false;
  const glassCyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, cylH + 0.24, 24), glassMat);
  glassCyl.position.y = 0.94 + cylH * 0.5;
  glassCyl.userData.skipNormalOutline = true;
  glassCyl.layers.set(LAYER_SKIP_NORMAL);
  g.add(glassCyl);

  // Curved vertical glossy cyan-white specular reflection streaks across the cylindrical vat glass!
  const streakMat = new THREE.MeshBasicMaterial({
    color: 0xdcffff,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const [thetaStart, thetaLen] of [[0.45, 0.22], [3.65, 0.18]] as [number, number][]) {
    const streak = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.015, radius * 1.015, cylH * 0.86, 8, 1, true, thetaStart, thetaLen),
      streakMat
    );
    streak.position.y = 0.94 + cylH * 0.5;
    streak.userData.skipNormalOutline = true;
    streak.layers.set(LAYER_SKIP_NORMAL);
    g.add(streak);
  }

  // Heavy curved black industrial power cables draping gracefully from top cap toward catwalk
  const hoseMat = new THREE.MeshStandardMaterial({ color: 0x121820, roughness: 0.68, metalness: 0.22 });
  for (const side of [-1, 1]) {
    const hc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * radius * 0.72, height - 0.15, 0),
      new THREE.Vector3(side * radius * 1.48, height + 0.95, side * 0.35),
      new THREE.Vector3(side * radius * 2.15, height - 1.35, side * 0.60),
    ]);
    const hose = new THREE.Mesh(new THREE.TubeGeometry(hc, 12, 0.068, 6, false), hoseMat);
    g.add(hose);
  }

  return g;
}

/**
 * Exact Act 4 Grand Galley Bridge 2-Story Side Observation Balcony Architecture:
 * Heavy beveled vertical pilasters + 2 tiers of recessed ROUNDED-CORNER armored observation porthole bays
 * with illuminated cyan interior observation galleries & dual cyan/magenta soffit cove strips!
 */
export function createBridgeSideBalconyBay(length: number, side: -1 | 1, mats: ShipPaletteMats): THREE.Group {
  // Exact Act 4 Grand Galley Bridge Concept: Dark Brooding 2-Story Recessed Gunmetal Galleries (ZERO loud pastel-blue flat boxes!)
  const g = new THREE.Group();
  const cyanCoveMat = new THREE.MeshBasicMaterial({ color: 0x56f0ff });
  const darkRecessMat = createStylizedMaterial({
    color: 0x0d1520,
    emissive: 0x0a2232,
    emissiveIntensity: 0.18,
    roughness: 0.58,
    metalness: 0.32,
    rimColor: 0x3b8ca8,
    rimStrength: 0.18,
  });

  // Heavy rounded-arch armored observation portal frame (matches Act 4 concept art curved gallery niches!)
  const makeRoundedRect = (w: number, h: number, r: number): THREE.Shape => {
    const s = new THREE.Shape();
    const hw = w * 0.5;
    const hh = h * 0.5;
    s.moveTo(-hw + r, -hh);
    s.lineTo(hw - r, -hh);
    s.quadraticCurveTo(hw, -hh, hw, -hh + r);
    s.lineTo(hw, hh - r);
    s.quadraticCurveTo(hw, hh, hw - r, hh);
    s.lineTo(-hw + r, hh);
    s.quadraticCurveTo(-hw, hh, -hw, hh - r);
    s.lineTo(-hw, -hh + r);
    s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    return s;
  };
  const outerGeo = new THREE.ExtrudeGeometry(makeRoundedRect(5.6, 2.85, 0.62), { depth: 0.44, bevelEnabled: false });
  outerGeo.center();
  const paneGeo = new THREE.ShapeGeometry(makeRoundedRect(4.7, 2.15, 0.48));

  const bays = Math.max(4, Math.floor(length / 7.8));
  for (let i = 0; i < bays; i++) {
    const bz = -length * 0.5 + (i + 0.5) * (length / bays);
    // Heavy stepped vertical architectural pilaster dividing gallery bays
    const pil = new THREE.Mesh(new THREE.BoxGeometry(1.12, 11.8, 0.96), mats.gunmetalRib);
    pil.position.set(-side * 0.42, 8.8, bz - (length / bays) * 0.5);
    addInkOutline(pil, 1.015);
    g.add(pil);

    for (const wy of [5.15, 9.65]) {
      // Recessed dark gallery backing cleanly separated by +0.18m behind the inner bezel face (ZERO z-fighting or shadow-acne comb!)
      const frame = new THREE.Mesh(outerGeo, mats.gunmetalTrim);
      frame.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      frame.position.set(-side * 0.16, wy, bz);
      frame.castShadow = false;
      frame.receiveShadow = false;
      const recess = new THREE.Mesh(paneGeo, darkRecessMat);
      recess.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      recess.position.set(-side * 0.48, wy, bz);
      recess.castShadow = false;
      recess.receiveShadow = false;
      // Recessed subtle cool-cyan gallery ceiling light strip tucked neatly INSIDE the upper niche lintel
      const nicheLight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 2.4), cyanCoveMat);
      nicheLight.position.set(-side * 0.50, wy + 1.00, bz);
      g.add(frame, recess, nicheLight);
    }
    // Clean horizontal dark armored dado band & recessed under-balcony cyan cove strip (ZERO loud magenta laser streaks!)
    const dadoBand = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.48, length / bays), mats.gunmetalTrim);
    dadoBand.position.set(-side * 0.52, 7.36, bz);
    const lowerLight = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 3.2), cyanCoveMat);
    lowerLight.position.set(-side * 1.45, 7.12, bz);
    g.add(dadoBand, lowerLight);
  }
  return g;
}

/**
 * Structural Steel I-Beam Catwalk Support Girder & Angled Gusset Brackets (so ZERO catwalks float!)
 */
export function createCatwalkSupportGirder(spanWidth: number, dropHeight: number, mats: ShipPaletteMats): THREE.Group {
  const g = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.BoxGeometry(spanWidth, 0.36, 0.44), mats.gunmetalRib);
  beam.position.y = -0.22;
  g.add(beam);
  for (const side of [-1, 1]) {
    const strutLen = Math.hypot(2.2, Math.min(dropHeight, 2.6));
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.24, strutLen, 0.28), mats.gunmetalTrim);
    brace.position.set(side * (spanWidth * 0.5 - 1.15), -Math.min(dropHeight, 2.6) * 0.52, 0);
    brace.rotation.z = side * 0.72;
    g.add(brace);
  }
  return g;
}

/**
 * Sculpted Alien Frosted Bio-Cactus in Riveted Steel Planter Pot (replaces neon-green pill capsule in Hydroponics!)
 */
export function createFrostedBioCactus(mats: ShipPaletteMats): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.42, 0.56, 12), mats.gunmetalTrim);
  pot.position.y = 0.28;
  addInkOutline(pot, 1.03);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.48, 0.08, 12), createStylizedMaterial({ color: 0x2a2432, roughness: 0.9 }));
  soil.position.y = 0.56;
  const cactusMat = createStylizedMaterial({ color: 0x2c6e49, roughness: 0.58, rimColor: 0x62ffb8, rimStrength: 0.34 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.32, 10), cactusMat);
  trunk.position.y = 1.22;
  addInkOutline(trunk, 1.035);
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), cactusMat);
  crown.position.y = 1.88;
  // Two iconic curved side cactus arms
  for (const [side, ay] of [[-1, 1.18], [1, 1.38]] as [number, number][]) {
    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.36, 8), cactusMat);
    elbow.rotation.z = Math.PI / 2;
    elbow.position.set(side * 0.34, ay, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.48, 8), cactusMat);
    arm.position.set(side * 0.48, ay + 0.24, 0);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), cactusMat);
    tip.position.set(side * 0.48, ay + 0.48, 0);
    addInkOutline(arm, 1.04);
    g.add(elbow, arm, tip);
  }
  // Comedy pink piped buttercream frosting swirl piped right onto the cactus top!
  const icingMat = createStylizedMaterial({ color: 0xff72b6, roughness: 0.32, rimColor: 0xffd0e8, rimStrength: 0.32 });
  for (let i = 0; i < 3; i++) {
    const swirl = new THREE.Mesh(new THREE.TorusGeometry(0.18 - i * 0.045, 0.055, 8, 14), icingMat);
    swirl.rotation.x = Math.PI / 2;
    swirl.position.y = 2.02 + i * 0.08;
    g.add(swirl);
  }
  g.add(pot, soil, trunk, crown);
  return g;
}

/**
 * Diegetic 3D Bakery Weapon Pickup Meshes (replaces giant arcade neon octahedrons & white boxes!)
 */
export function createDiegeticWeaponPickup(weaponId: string, accentHex: number): THREE.Group {
  const g = new THREE.Group();
  const steelMat = createStylizedMaterial({ color: 0xdbe6f2, metalness: 0.84, roughness: 0.16, rimColor: 0xffffff, rimStrength: 0.55 });
  const woodMat = createStylizedMaterial({ color: 0x7c4a26, roughness: 0.54, rimColor: 0xffd8a8 });
  const pinkBagMat = createStylizedMaterial({ color: 0xff78b8, roughness: 0.34, rimColor: 0xffd2ea, rimStrength: 0.42 });
  const redTankMat = createStylizedMaterial({ color: 0xd4382c, roughness: 0.28, metalness: 0.35, rimColor: 0xffc896 });
  const darkIronMat = createStylizedMaterial({ color: 0x2c3440, metalness: 0.65, roughness: 0.36, rimColor: accentHex });
  const glowMat = new THREE.MeshBasicMaterial({ color: accentHex });

  if (weaponId === 'knife') {
    // Iconic Forged Steel Chef's Knife resting cleanly on the Stainless Evidence Cart!
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.055, 0.068), woodMat);
    handle.position.set(-0.24, 0, 0);
    const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.075, 0.072), steelMat);
    bolster.position.set(-0.08, 0, 0);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.016, 0.13), steelMat);
    blade.position.set(0.22, 0.005, 0.01);
    const cyanEdge = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.018, 0.016), glowMat);
    cyanEdge.position.set(0.22, 0.006, 0.076);
    addInkOutline(blade, 1.04);
    addInkOutline(handle, 1.04);
    g.add(handle, bolster, blade, cyanEdge);
    g.rotation.y = 0.45;
  } else if (weaponId === 'frosting') {
    // Grounded Pink Piping Bag with Stainless Star Tip!
    const bag = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.62, 12), pinkBagMat);
    bag.rotation.z = -Math.PI / 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 10), steelMat);
    tip.rotation.z = -Math.PI / 2;
    tip.position.x = 0.36;
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.032, 8, 16), glowMat);
    cuff.rotation.y = Math.PI / 2;
    cuff.position.x = -0.26;
    addInkOutline(bag, 1.04);
    g.add(bag, tip, cuff);
  } else if (weaponId === 'torch') {
    // Kitchen Culinary Blowtorch Cylinder + Brass Nozzle!
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.42, 12), redTankMat);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.12), darkIronMat);
    head.position.set(0.04, 0.24, 0);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.28, 10), steelMat);
    nozzle.rotation.z = -Math.PI / 2;
    nozzle.position.set(0.22, 0.25, 0);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 8), glowMat);
    flame.rotation.z = -Math.PI / 2;
    flame.position.set(0.42, 0.25, 0);
    addInkOutline(tank, 1.04);
    g.add(tank, head, nozzle, flame);
  } else if (weaponId === 'rollingpin') {
    // Solid Maple Rolling Pin with Alien Energy Rings!
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.56, 12), woodMat);
    barrel.rotation.z = Math.PI / 2;
    addInkOutline(barrel, 1.04);
    for (const s of [-1, 1]) {
      const hdl = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 8), woodMat);
      hdl.rotation.z = Math.PI / 2;
      hdl.position.x = s * 0.36;
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.014, 6, 12), glowMat);
      band.rotation.y = Math.PI / 2;
      band.position.x = s * 0.22;
      g.add(hdl, band);
    }
    g.add(barrel);
  } else if (weaponId === 'waffle') {
    // Cast-Iron Waffle Iron Shield!
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.09, 16), darkIronMat);
    disc.rotation.x = Math.PI / 2;
    addInkOutline(disc, 1.04);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 6, 20), glowMat);
    g.add(disc, rim);
  } else {
    // Compact Stylized Bakery Tool Crate / Hardware Emblem (Whisk, Steam Wand, Sifter, Siphon, Cookie Press)
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.46, 12), steelMat);
    body.rotation.z = Math.PI / 2;
    addInkOutline(body, 1.04);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.08), darkIronMat);
    grip.position.set(-0.14, -0.14, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 6, 16), glowMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = 0.18;
    g.add(body, grip, ring);
  }

  // Subtle low-profile diegetic base shimmer ring (NO giant neon octahedron or white bar!)
  const glint = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.36, 24),
    new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })
  );
  glint.rotation.x = -Math.PI / 2;
  glint.position.y = -0.14;
  glint.userData.skipNormalOutline = true;
  g.add(glint);

  return g;
}

/**
 * Soft Radial-Feathered Low-Lying Atmospheric Ground Mist Sheet (zero hard borders, LAYER_SKIP_NORMAL!)
 */
export function createLowGroundMistPlane(
  w: number,
  d: number,
  color = 0x9ecce6,
  opacity = 0.24
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: getLowMistTex(),
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.userData.skipNormalOutline = true;
  mesh.layers.set(LAYER_SKIP_NORMAL);
  return mesh;
}

/**
 * Eye-Level Visible Volumetric Mist Bank (3–4 staggered upright/gently-tilted soft-feathered radial cloud cards!)
 * Solves edge-on collapse of horizontal mist planes on Bridge Dais, Hydroponics Beam & Freezer Racks!
 */
export function createVolumetricMistBank(
  width: number,
  height: number,
  color = 0xd8ecfc,
  opacity = 0.26,
  cardCount = 4
): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    map: getLowMistTex(),
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
  for (let i = 0; i < cardCount; i++) {
    const t = cardCount > 1 ? i / (cardCount - 1) - 0.5 : 0;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(width * (0.72 + (i % 2) * 0.24), height), mat);
    card.position.set(t * width * 0.42, height * 0.42 + (i % 2) * 0.16, (i - cardCount * 0.5) * 0.65);
    card.rotation.x = -0.22;
    card.rotation.y = t * 0.35;
    card.userData.skipNormalOutline = true;
    card.layers.set(LAYER_SKIP_NORMAL);
    g.add(card);
  }
  return g;
}

/**
 * Holding Cell #4 Armored Prison Bunk Shelf (bolted to the SW cell wall with ribbed cryo-foam pad & dented meal tray!)
 */
export function createHoldingCellBunk(mats: ShipPaletteMats): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.14, 1.05), mats.gunmetalRib);
  frame.position.y = 0.58;
  frame.castShadow = true;
  frame.receiveShadow = true;
  addInkOutline(frame, 1.02);
  const padMat = createStylizedMaterial({ color: 0x3b4859, roughness: 0.78, rimColor: 0x62c6e8, rimStrength: 0.22 });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.12, 0.88), padMat);
  pad.position.set(0, 0.70, 0.02);
  addInkOutline(pad, 1.02);
  // 2 heavy angled wall-support gusset brackets
  for (const sx of [-0.95, 0.95]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.58, 0.16), mats.gunmetalTrim);
    leg.position.set(sx, 0.29, 0.38);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.76, 0.12), mats.gunmetalTrim);
    brace.position.set(sx, 0.34, 0.02);
    brace.rotation.x = 0.72;
    g.add(leg, brace);
  }
  // Small dented stainless alien ration tray resting at right end of bunk
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.34), mats.stainlessSteel);
  tray.position.set(0.76, 0.78, 0.08);
  tray.rotation.y = 0.18;
  g.add(frame, pad, tray);
  return g;
}

/**
 * Holding Cell #4 Scrap Assembly Workbench on South Wall (lights up bright cyan blueprint glow once all 3 knife parts are found!)
 */
export function createCellWorkbench(mats: ShipPaletteMats): {
  group: THREE.Group;
  holoPadMat: THREE.MeshBasicMaterial;
  setReady: (ready: boolean) => void;
} {
  const g = new THREE.Group();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.92), mats.stainlessSteel);
  slab.position.y = 0.92;
  slab.castShadow = true;
  slab.receiveShadow = true;
  addInkOutline(slab, 1.02);
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.86, 0.78), mats.gunmetalRib);
  body.position.y = 0.45;
  addInkOutline(body, 1.02);
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.26), mats.gunmetalTrim);
  clamp.position.set(-0.78, 1.06, 0.16);
  addInkOutline(clamp, 1.03);
  const holoPadMat = new THREE.MeshBasicMaterial({
    color: 0xffa838,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const holoPad = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.56), holoPadMat);
  holoPad.rotation.x = -Math.PI / 2;
  holoPad.position.set(0.18, 0.99, 0.02);
  holoPad.userData.skipNormalOutline = true;
  holoPad.layers.set(LAYER_SKIP_NORMAL);
  // Subtle silhouette guide slots on the assembly mat
  const outlineMat = new THREE.MeshBasicMaterial({ color: 0x4ef6ff, transparent: true, opacity: 0.65 });
  const guideBar = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.015, 0.08), outlineMat);
  guideBar.position.set(0.18, 0.995, 0.02);
  // Overhead industrial gooseneck worklamp illuminating the Cell Workbench & South cell wall!
  const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.92, 8), mats.gunmetalTrim);
  lampPost.position.set(0.88, 1.38, -0.34);
  const lampHood = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.24), mats.gunmetalRib);
  lampHood.position.set(0.18, 1.84, -0.18);
  addInkOutline(lampHood, 1.03);
  const lampTube = new THREE.Mesh(
    new THREE.BoxGeometry(1.02, 0.055, 0.14),
    new THREE.MeshBasicMaterial({ color: 0xffe4a0 })
  );
  lampTube.position.set(0.18, 1.77, -0.16);
  lampTube.userData.skipNormalOutline = true;
  g.add(slab, body, clamp, holoPad, guideBar, lampPost, lampHood, lampTube);

  const setReady = (ready: boolean) => {
    holoPadMat.color.setHex(ready ? 0x4ef6ff : 0xffa838);
    holoPadMat.opacity = ready ? 0.82 : 0.42;
  };
  return { group: g, holoPadMat, setReady };
}

/**
 * 3 Distinct Scavengeable Chef's Knife Parts inside Holding Cell #4:
 * - 'handle': Contoured Walnut Knife Handle & Brass Full-Tang Spine (on Cell Bunk)
 * - 'blade': Snapped Forged Japanese Santoku Steel Blade (tossed by Gordon-X9 onto cell floor!)
 * - 'capacitor': Sparking Alien Plasma Capacitor Core (wedged in East wall junction box!)
 */
export function createKnifePartProp(part: 'handle' | 'blade' | 'capacitor'): THREE.Group {
  const g = new THREE.Group();
  const steelMat = createStylizedMaterial({ color: 0xe2ecf6, metalness: 0.86, roughness: 0.14, rimColor: 0xffffff, rimStrength: 0.6 });
  const woodMat = createStylizedMaterial({ color: 0x7c4622, roughness: 0.52, rimColor: 0xffd296, rimStrength: 0.42 });
  const brassMat = createStylizedMaterial({ color: 0xdca84a, metalness: 0.78, roughness: 0.24, rimColor: 0xfff0b8 });
  const cyanMat = new THREE.MeshBasicMaterial({ color: 0x52f6ff });

  if (part === 'handle') {
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.068, 0.085), woodMat);
    addInkOutline(grip, 1.05);
    const tang = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.042, 0.036), steelMat);
    tang.position.x = 0.24;
    const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.085, 0.092), brassMat);
    bolster.position.x = 0.16;
    for (const rx of [-0.10, 0.0, 0.08]) {
      const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.092, 8), brassMat);
      rivet.rotation.x = Math.PI / 2;
      rivet.position.x = rx;
      g.add(rivet);
    }
    g.add(grip, tang, bolster);
  } else if (part === 'blade') {
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.34, -0.065);
    bladeShape.lineTo(0.28, -0.052);
    bladeShape.quadraticCurveTo(0.40, -0.01, 0.42, 0.058);
    bladeShape.lineTo(-0.32, 0.062);
    bladeShape.lineTo(-0.36, 0.01);
    bladeShape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 1 });
    bladeGeo.center();
    const blade = new THREE.Mesh(bladeGeo, steelMat);
    blade.rotation.x = -Math.PI / 2;
    blade.scale.setScalar(1.38);
    addInkOutline(blade, 1.06);
    const edgeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.018, 0.024), new THREE.MeshBasicMaterial({ color: 0xffd258 }));
    edgeGlow.position.set(0.02, 0.018, 0.088);
    g.add(blade, edgeGlow);
  } else {
    // Glowing Alien Plasma Capacitor Core (glass vial + brass end-caps + electric cyan core!)
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.34, 12), cyanMat);
    core.rotation.z = Math.PI / 2;
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.092, 0.092, 0.30, 12),
      createStylizedMaterial({ color: 0x3ef4ff, transparent: true, opacity: 0.36, roughness: 0.1, rimColor: 0xffffff })
    );
    shell.rotation.z = Math.PI / 2;
    shell.userData.skipNormalOutline = true;
    for (const sx of [-0.18, 0.18]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.096, 0.06, 12), brassMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = sx;
      addInkOutline(cap, 1.05);
      g.add(cap);
    }
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.016, 6, 14), brassMat);
    coil.rotation.y = Math.PI / 2;
    g.add(core, shell, coil);
  }

  // Diegetic pulsing floor/shelf beacon halo so every part reads effortlessly inside the dark cell!
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.44, 24),
    new THREE.MeshBasicMaterial({
      color: part === 'capacitor' ? 0x52f6ff : 0xffbe48,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = -0.06;
  halo.userData.skipNormalOutline = true;
  halo.layers.set(LAYER_SKIP_NORMAL);
  g.add(halo);
  return g;
}

/**
 * Heavy Bolted Industrial West Vent Grate sealing the Holding Cell #4 Flank Vent!
 * Features 4 glowing red titanium weld-bolts that shear off as the player slices it with their Plasma Chef's Knife!
 */
export function createBoltedVentGrate(mats: ShipPaletteMats): {
  group: THREE.Group;
  bolts: THREE.Mesh[];
  hitMeshes: THREE.Object3D[];
} {
  const g = new THREE.Group();
  const w = 2.94;
  const h = 2.12;
  const hitMeshes: THREE.Object3D[] = [];

  // Heavy outer riveted steel grate frame (faces +X into Holding Cell #4 when placed at x = -5.0!)
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, w), mats.gunmetalTrim);
  frameTop.position.set(0, h * 0.5 - 0.09, 0);
  const frameBot = frameTop.clone();
  frameBot.position.set(0, -h * 0.5 + 0.09, 0);
  const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.16, h, 0.18), mats.gunmetalTrim);
  frameL.position.set(0, 0, -w * 0.5 + 0.09);
  const frameR = frameL.clone();
  frameR.position.set(0, 0, w * 0.5 - 0.09);
  addInkOutline(frameTop, 1.02);
  addInkOutline(frameBot, 1.02);
  g.add(frameTop, frameBot, frameL, frameR);

  // 7 Angled Heavy Gunmetal Ventilation Louver Slats + Central Vertical Spine Bar
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.14, h - 0.2, 0.14), mats.gunmetalRib);
  g.add(spine);
  for (let i = 0; i < 7; i++) {
    const sy = -h * 0.36 + (i / 6) * (h * 0.72);
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, w - 0.24), mats.gunmetalRib);
    slat.position.set(0, sy, 0);
    slat.rotation.z = 0.36;
    slat.userData.cellTarget = 'vent';
    hitMeshes.push(slat);
    g.add(slat);
  }
  // Invisible easy-raycast melee hit proxy covering the whole grate face (excluded from Normal outline pass!)
  const proxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, h, w),
    new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })
  );
  proxy.userData.cellTarget = 'vent';
  proxy.userData.skipNormalOutline = true;
  proxy.layers.set(LAYER_SKIP_NORMAL);
  hitMeshes.push(proxy);
  g.add(proxy);

  // 4 Glowing Red Plasma-Welded Corner Titanium Bolts (top 2 pop on Hit 1, bottom 2 shear off on Hit 2!)
  const boltMat = new THREE.MeshBasicMaterial({ color: 0xff3b52 });
  const boltCoords: [number, number][] = [
    [h * 0.42, -w * 0.42],
    [h * 0.42, w * 0.42],
    [-h * 0.42, -w * 0.42],
    [-h * 0.42, w * 0.42],
  ];
  const bolts: THREE.Mesh[] = [];
  for (const [by, bz] of boltCoords) {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.24, 8), boltMat);
    bolt.rotation.z = Math.PI / 2;
    bolt.position.set(0.04, by, bz);
    addInkOutline(bolt, 1.06);
    bolt.userData.cellTarget = 'vent';
    bolts.push(bolt);
    hitMeshes.push(bolt);
    g.add(bolt);
  }

  return { group: g, bolts, hitMeshes };
}
