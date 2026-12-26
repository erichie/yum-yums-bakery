import * as THREE from 'three';
import { addInkOutline, createStylizedMaterial, ProceduralTextures } from '../engine/SpiderVerseShader';
import { ProceduralPBR } from '../engine/ProceduralPBR';

let texParchmentPage: THREE.CanvasTexture | null = null;
let texStoneMasonry: THREE.CanvasTexture | null = null;

function getParchmentPageTex(): THREE.CanvasTexture {
  if (texParchmentPage) return texParchmentPage;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, '#f8e6b4');
  g.addColorStop(0.5, '#ebd08c');
  g.addColorStop(1, '#dcba72');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle weathered border
  ctx.strokeStyle = '#9c6e3b';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 228, 228);

  // Cinnamon roll / sourdough swirl illustration in center
  ctx.strokeStyle = '#6b4222';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let t = 0; t < 3.8 * Math.PI; t += 0.12) {
    const r = 4 + t * 3.8;
    const x = 128 + Math.cos(t) * r;
    const y = 112 + Math.sin(t) * r * 0.72;
    if (t === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Handwritten recipe lines
  ctx.strokeStyle = 'rgba(92, 54, 28, 0.55)';
  ctx.lineWidth = 2;
  for (let y = 178; y <= 214; y += 12) {
    ctx.beginPath();
    ctx.moveTo(44, y);
    ctx.lineTo(212, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  texParchmentPage = tex;
  return tex;
}

function getStoneMasonryTex(): THREE.CanvasTexture {
  if (texStoneMasonry) return texStoneMasonry;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5c554c';
  ctx.fillRect(0, 0, 256, 256);
  const tones = ['#7d7468', '#6e665b', '#8b8173', '#635c52'];
  const rows = 5;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 32;
    for (let x = -64; x < 256; x += 64) {
      ctx.fillStyle = tones[(r + Math.abs(Math.floor(x / 64))) % tones.length];
      ctx.fillRect(x + offset + 3, r * rowH + 3, 58, rowH - 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  texStoneMasonry = tex;
  return tex;
}

// ============================================================================
// 1. CHERRY-RED STAND MIXER (prop_stand_mixer_turnaround.png)
// ============================================================================

export function createStandMixer(chaotic = false): {
  group: THREE.Group;
  headPivot: THREE.Group;
  whiskPivot: THREE.Group;
  speedLever: THREE.Object3D;
} {
  const g = new THREE.Group();
  const redEnamel = createStylizedMaterial({
    color: 0x8f3034,
    metalness: 0.28,
    roughness: 0.3,
    rimColor: 0xd9b8ae,
    rimStrength: 0.16,
  });
  const steelMat = createStylizedMaterial({
    color: 0xdde6f0,
    metalness: 0.85,
    roughness: 0.16,
    rimColor: 0xffffff,
  });
  const darkKnurl = createStylizedMaterial({ color: 0x22202a, roughness: 0.5, metalness: 0.2 });

  // Heavy teardrop cast-iron base
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 0.38), redEnamel);
  basePlate.position.set(0, 0.035, 0);
  addInkOutline(basePlate, 1.03);
  const frontFootPad = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.04, 18), redEnamel);
  frontFootPad.position.set(0.12, 0.055, 0);
  g.add(basePlate, frontFootPad);

  // Curved rear pedestal column
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, 0.06, 0),
    new THREE.Vector3(-0.22, 0.24, 0),
    new THREE.Vector3(-0.17, 0.42, 0),
  ]);
  const pedestal = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 12, 0.088, 12, false), redEnamel);
  addInkOutline(pedestal, 1.035);
  g.add(pedestal);

  // LatheGeometry Stainless Mixing Bowl
  const bowlPts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.135, 0),
    new THREE.Vector2(0.175, 0.08),
    new THREE.Vector2(0.215, 0.22),
    new THREE.Vector2(0.232, 0.28),
    new THREE.Vector2(0.218, 0.28),
  ];
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 20), steelMat);
  bowl.position.set(0.12, 0.075, 0);
  addInkOutline(bowl, 1.035);
  g.add(bowl);

  // Tilt-head hinge at (-0.16, 0.42, 0)
  const headPivot = new THREE.Group();
  headPivot.position.set(-0.16, 0.42, 0);
  g.add(headPivot);

  // Rounded motor head body
  const headMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.108, 0.34, 8, 14), redEnamel);
  headMain.rotation.z = Math.PI / 2;
  headMain.position.set(0.18, 0.08, 0);
  addInkOutline(headMain, 1.03);

  // Brushed chrome trim band wrapping motor head
  const chromeBand = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.036, 0.222), steelMat);
  chromeBand.position.set(0.18, 0.032, 0);

  // Front attachment hub cap
  const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.06, 14), steelMat);
  hubCap.rotation.z = Math.PI / 2;
  hubCap.position.set(0.45, 0.08, 0);

  // Speed selector lever on left/front-facing side of motor head
  const speedLever = new THREE.Group();
  speedLever.position.set(0.18, 0.035, 0.115);
  const leverStem = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.014, 0.024), darkKnurl);
  const leverKnob = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), darkKnurl);
  leverKnob.position.set(0.012, 0, 0.015);
  speedLever.add(leverStem, leverKnob);
  if (chaotic) {
    speedLever.rotation.z = 0.35;
  }

  // Planetary gearbox collar underneath front head
  const planetaryCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.064, 0.05, 14), steelMat);
  planetaryCollar.position.set(0.28, -0.02, 0);

  headPivot.add(headMain, chromeBand, hubCap, speedLever, planetaryCollar);

  // Planetary Wire Whisk pivoting inside bowl
  const whiskPivot = new THREE.Group();
  whiskPivot.position.set(0.28, -0.05, 0);
  const whiskChuck = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.04, 12), steelMat);
  whiskPivot.add(whiskChuck);
  for (let i = 0; i < 4; i++) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.008, 6, 16), steelMat);
    hoop.scale.set(0.88, 1.35, 1.0);
    hoop.position.y = -0.11;
    hoop.rotation.y = (i / 4) * Math.PI;
    whiskPivot.add(hoop);
  }
  headPivot.add(whiskPivot);

  if (chaotic) {
    for (let i = 0; i < 6; i++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xfff6e5, transparent: true, opacity: 0.72 })
      );
      const a = (i / 6) * Math.PI * 2;
      puff.position.set(0.12 + Math.cos(a) * 0.62, 0.42 + (i % 2) * 0.24, Math.sin(a) * 0.62);
      g.add(puff);
    }
  }

  return { group: g, headPivot, whiskPivot, speedLever };
}

// ============================================================================
// 2. BRICK HEARTH OVEN (prop_brick_oven_turnaround.png)
// ============================================================================

let cachedFireGlowTex: THREE.CanvasTexture | null = null;
let cachedFlamePlumeTex: THREE.CanvasTexture | null = null;

function getFireGlowTex(): THREE.CanvasTexture {
  if (cachedFireGlowTex) return cachedFireGlowTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 175, 10, 128, 155, 128);
  g.addColorStop(0.0, 'rgba(255, 250, 205, 0.98)');
  g.addColorStop(0.28, 'rgba(255, 168, 48, 0.9)');
  g.addColorStop(0.62, 'rgba(188, 68, 14, 0.56)');
  g.addColorStop(1.0, 'rgba(24, 10, 5, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  cachedFireGlowTex = new THREE.CanvasTexture(c);
  cachedFireGlowTex.colorSpace = THREE.SRGBColorSpace;
  return cachedFireGlowTex;
}

function getFlamePlumeTex(): THREE.CanvasTexture {
  if (cachedFlamePlumeTex) return cachedFlamePlumeTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  // Layered painterly organic licking flame tongues (deep moody hearth amber-orange -> warm gold core — ZERO blown-out neon!)
  const tongues: [number, number, number, number, string, string][] = [
    [64, 240, 44, 112, 'rgba(218, 92, 22, 0.82)', 'rgba(180, 52, 10, 0)'],
    [192, 240, 42, 108, 'rgba(210, 88, 20, 0.8)', 'rgba(175, 48, 10, 0)'],
    [128, 242, 62, 174, 'rgba(232, 128, 32, 0.88)', 'rgba(195, 68, 14, 0)'],
    [98, 242, 44, 140, 'rgba(242, 166, 52, 0.86)', 'rgba(210, 96, 20, 0)'],
    [156, 242, 42, 134, 'rgba(240, 162, 50, 0.86)', 'rgba(205, 92, 20, 0)'],
    [128, 244, 30, 96, 'rgba(255, 228, 148, 0.92)', 'rgba(235, 168, 56, 0)'],
    [108, 244, 20, 74, 'rgba(255, 234, 164, 0.88)', 'rgba(235, 174, 62, 0)'],
    [146, 244, 18, 68, 'rgba(255, 234, 164, 0.88)', 'rgba(235, 174, 62, 0)'],
  ];
  for (const [cx, baseY, rx, h, c0, c1] of tongues) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - rx, baseY);
    ctx.bezierCurveTo(cx - rx * 0.9, baseY - h * 0.52, cx - rx * 0.25, baseY - h * 0.82, cx + (cx > 128 ? 8 : -8), baseY - h);
    ctx.bezierCurveTo(cx + rx * 0.35, baseY - h * 0.72, cx + rx * 0.9, baseY - h * 0.44, cx + rx, baseY);
    ctx.closePath();
    const g = ctx.createRadialGradient(cx, baseY - h * 0.22, 6, cx, baseY - h * 0.45, h * 0.88);
    g.addColorStop(0, c0);
    g.addColorStop(0.65, c0);
    g.addColorStop(1, c1);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }
  // Floating glowing ember sparks above fire
  for (let i = 0; i < 18; i++) {
    const sx = 54 + (i * 41) % 148;
    const sy = 34 + (i * 29) % 110;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 232, 130, 0.88)' : 'rgba(255, 148, 42, 0.82)';
    ctx.beginPath();
    ctx.arc(sx, sy, 1.8 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  cachedFlamePlumeTex = new THREE.CanvasTexture(c);
  cachedFlamePlumeTex.colorSpace = THREE.SRGBColorSpace;
  return cachedFlamePlumeTex;
}

export function createBrickHearthOven(): {
  group: THREE.Group;
  doorPivot: THREE.Group;
  emberLightMat: THREE.MeshBasicMaterial;
} {
  // Concept-exact monolithic vaulted artisan brick hearth oven (media_1798305036612_ec0dda44.jpg):
  // - TRUE arched cutouts via ExtrudeGeometry with warm soot-gradient vertex coloring (darker smoked chimney, glowing hearth!)
  // - Deep soot-blackened lower arched firewood cubby framed by 15 radial brick voussoirs + 22 split oak logs
  // - Thick weathered overhanging stone hearth slab ledge with warm underside shadow
  // - Painterly layered glowing hearth fire plumes (ZERO sharp geometric cones!)
  const g = new THREE.Group();

  const brickPbr = ProceduralPBR.brickWall(2.4, 1.8);
  const brickMat = createStylizedMaterial({
    map: brickPbr.map,
    normalMap: brickPbr.normalMap,
    normalScale: 1.35,
    roughnessMap: brickPbr.roughnessMap,
    color: 0xd6b09a,
    rimColor: 0xff9438,
    rimStrength: 0.22,
  });
  brickMat.vertexColors = true;

  const paintVerticalSoot = (geo: THREE.BufferGeometry, minY: number, maxY: number, baseWarm = 1.0, topDark = 0.48) => {
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const x = pos.getX(i);
      const t = THREE.MathUtils.clamp((y - minY) / Math.max(0.01, maxY - minY), 0, 1);
      // Darker smoked soot at upper chimney & outer flanks, warm glowing brick near central hearth!
      const sideShade = 1.0 - Math.min(0.28, (Math.abs(x) / 1.72) * 0.28);
      const hearthGlow = Math.exp(-((x * x) * 0.9 + (y - 1.85) * (y - 1.85) * 1.1)) * 0.36;
      const v = THREE.MathUtils.lerp(baseWarm, topDark, t * t) * sideShade;
      cols[i * 3] = Math.min(1.22, v + hearthGlow * 1.15);
      cols[i * 3 + 1] = Math.min(1.12, v * 0.95 + hearthGlow * 0.72);
      cols[i * 3 + 2] = Math.min(1.0, v * 0.88 + hearthGlow * 0.28);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  };

  const brickArchMat = createStylizedMaterial({
    color: 0x7a483a,
    roughness: 0.92,
    rimColor: 0xd99e68,
    rimStrength: 0.14,
  });
  const brickArchDarkMat = createStylizedMaterial({
    color: 0x543228,
    roughness: 0.94,
    rimColor: 0xc28654,
    rimStrength: 0.1,
  });
  const stoneMat = createStylizedMaterial({
    map: getStoneMasonryTex(),
    color: 0x998c7c,
    roughness: 0.88,
    rimColor: 0xffc785,
    rimStrength: 0.16,
  });
  const sootMat = createStylizedMaterial({ color: 0x0e0806, roughness: 0.98, metalness: 0.04 });
  const ironMat = createStylizedMaterial({ color: 0x1b1614, metalness: 0.42, roughness: 0.68 });
  const peelWoodMat = createStylizedMaterial({ color: 0x946334, roughness: 0.72, rimColor: 0xffe0a8 });
  const emberLightMat = new THREE.MeshBasicMaterial({ color: 0xff9426 });
  const fireGlowTex = getFireGlowTex();
  const flamePlumeTex = getFlamePlumeTex();

  // 1. Lower Brick Plinth with TRUE Arched Firewood Cubby Cutout (ExtrudeGeometry, width 3.44m, height 1.12m, depth 1.68m)
  const plinthShape = new THREE.Shape();
  plinthShape.moveTo(-1.72, 0);
  plinthShape.lineTo(1.72, 0);
  plinthShape.lineTo(1.72, 1.12);
  plinthShape.lineTo(-1.72, 1.12);
  plinthShape.closePath();

  const cubbyHole = new THREE.Path();
  cubbyHole.moveTo(-0.78, 0.0);
  cubbyHole.lineTo(-0.78, 0.34);
  cubbyHole.absellipse(0, 0.34, 0.78, 0.48, Math.PI, 0, true, 0);
  cubbyHole.lineTo(0.78, 0.0);
  cubbyHole.closePath();
  plinthShape.holes.push(cubbyHole);

  const plinthGeo = new THREE.ExtrudeGeometry(plinthShape, { depth: 1.56, bevelEnabled: false, curveSegments: 16 });
  plinthGeo.translate(0, 0, -0.78);
  const plinthUV = plinthGeo.attributes.uv;
  for (let i = 0; i < plinthUV.count; i++) {
    plinthUV.setXY(i, plinthUV.getX(i) * 0.42, plinthUV.getY(i) * 0.42);
  }
  paintVerticalSoot(plinthGeo, 0.0, 1.2, 0.82, 0.62);
  const plinthMesh = new THREE.Mesh(plinthGeo, brickMat);
  const cubbyBack = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.02, 0.16), sootMat);
  cubbyBack.position.set(0, 0.51, -0.58);
  const cubbyFloor = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.06, 1.4), sootMat);
  cubbyFloor.position.set(0, 0.03, 0.08);
  g.add(plinthMesh, cubbyBack, cubbyFloor);

  // Sculpted ring of 15 angled brick voussoir stones framing the lower firewood arch
  for (let i = 0; i < 15; i++) {
    const a = (i / 14) * Math.PI;
    const vBrick = new THREE.Mesh(
      new THREE.BoxGeometry(0.135, 0.21, 0.22),
      i % 2 === 0 ? brickArchMat : brickArchDarkMat
    );
    vBrick.position.set(Math.cos(a) * 0.84, 0.34 + Math.sin(a) * 0.54, 0.76);
    vBrick.rotation.z = a - Math.PI / 2;
    g.add(vBrick);
  }

  // 22 Split Firewood Logs stacked tightly inside the dark arched lower cubby (concept art!)
  const barkMat = createStylizedMaterial({ color: 0x3b2112, roughness: 0.92, rimColor: 0xffb36b, rimStrength: 0.1 });
  const cutWoodMat = createStylizedMaterial({ color: 0xb8844c, roughness: 0.78, rimColor: 0xffe2a8, rimStrength: 0.12 });
  const woodRows: [number, number, number][] = [
    [-0.58, 0.11, 0.04], [-0.39, 0.11, -0.02], [-0.2, 0.11, 0.05], [0.0, 0.11, -0.01], [0.2, 0.11, 0.03], [0.39, 0.11, -0.03], [0.58, 0.11, 0.02],
    [-0.48, 0.25, -0.02], [-0.29, 0.25, 0.04], [-0.1, 0.25, -0.03], [0.1, 0.25, 0.03], [0.29, 0.25, -0.01], [0.48, 0.25, 0.02],
    [-0.38, 0.39, 0.03], [-0.19, 0.39, -0.02], [0.0, 0.39, 0.04], [0.19, 0.39, -0.03], [0.38, 0.39, 0.01],
    [-0.25, 0.52, -0.01], [-0.08, 0.52, 0.03], [0.1, 0.52, -0.02], [0.26, 0.52, 0.02],
  ];
  for (const [lx, ly, lz] of woodRows) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.084, 0.96, 7), [barkMat, cutWoodMat, cutWoodMat]);
    log.rotation.x = Math.PI / 2;
    log.rotation.z = (lx * 2.1) % 0.8;
    log.position.set(lx, ly, 0.22 + lz);
    g.add(log);
  }

  // 2. Thick Overhanging Weathered Stone Hearth Slab Counter (y = 1.12..1.30) + Deep Shadow Strip Beneath!
  const hearthDeck = new THREE.Mesh(new THREE.BoxGeometry(3.68, 0.18, 2.02), stoneMat);
  hearthDeck.position.set(0, 1.21, 0.08);
  const hearthUnderShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.52, 0.18),
    new THREE.MeshBasicMaterial({ color: 0x0d0705, transparent: true, opacity: 0.62, depthWrite: false })
  );
  hearthUnderShadow.position.set(0, 1.04, 0.8);
  hearthUnderShadow.userData.skipNormalOutline = true;
  g.add(hearthDeck, hearthUnderShadow);

  // 3. Commanding Bell-Curved Vaulted Brick Breast with TRUE Open Arched Firebox Mouth (ExtrudeGeometry!)
  const domeShape = new THREE.Shape();
  domeShape.moveTo(-1.66, 0.0);
  domeShape.lineTo(-1.66, 0.56);
  domeShape.bezierCurveTo(-1.66, 1.28, -1.24, 1.76, -0.78, 2.02);
  domeShape.lineTo(-0.78, 3.45);
  domeShape.lineTo(0.78, 3.45);
  domeShape.lineTo(0.78, 2.02);
  domeShape.bezierCurveTo(1.24, 1.76, 1.66, 1.28, 1.66, 0.56);
  domeShape.lineTo(1.66, 0.0);
  domeShape.closePath();

  const mouthHole = new THREE.Path();
  mouthHole.moveTo(-0.84, 0.0);
  mouthHole.lineTo(-0.84, 0.16);
  mouthHole.absellipse(0, 0.16, 0.84, 0.72, Math.PI, 0, true, 0);
  mouthHole.lineTo(0.84, 0.0);
  mouthHole.closePath();
  domeShape.holes.push(mouthHole);

  const domeFrontGeo = new THREE.ExtrudeGeometry(domeShape, { depth: 0.72, bevelEnabled: true, bevelThickness: 0.055, bevelSize: 0.045, bevelSegments: 3, curveSegments: 22 });
  domeFrontGeo.translate(0, 1.3, 0.02);
  const domeUV = domeFrontGeo.attributes.uv;
  for (let i = 0; i < domeUV.count; i++) {
    domeUV.setXY(i, domeUV.getX(i) * 0.42, domeUV.getY(i) * 0.42);
  }
  paintVerticalSoot(domeFrontGeo, 1.3, 4.75, 0.98, 0.44);
  const domeFront = new THREE.Mesh(domeFrontGeo, brickMat);
  g.add(domeFront);

  // Solid brick rear oven body behind the open firebox cavern (z = -0.85..+0.05) + chimney back
  const rearDomeShape = new THREE.Shape();
  rearDomeShape.moveTo(-1.66, 0.0);
  rearDomeShape.lineTo(-1.66, 0.56);
  rearDomeShape.bezierCurveTo(-1.66, 1.28, -1.24, 1.76, -0.78, 2.02);
  rearDomeShape.lineTo(-0.78, 3.45);
  rearDomeShape.lineTo(0.78, 3.45);
  rearDomeShape.lineTo(0.78, 2.02);
  rearDomeShape.bezierCurveTo(1.24, 1.76, 1.66, 1.28, 1.66, 0.56);
  rearDomeShape.lineTo(1.66, 0.0);
  rearDomeShape.closePath();
  const rearDomeGeo = new THREE.ExtrudeGeometry(rearDomeShape, { depth: 0.85, bevelEnabled: false, curveSegments: 16 });
  rearDomeGeo.translate(0, 1.3, -0.83);
  const rUV = rearDomeGeo.attributes.uv;
  for (let i = 0; i < rUV.count; i++) {
    rUV.setXY(i, rUV.getX(i) * 0.42, rUV.getY(i) * 0.42);
  }
  paintVerticalSoot(rearDomeGeo, 1.3, 4.75, 0.85, 0.38);
  const rearDome = new THREE.Mesh(rearDomeGeo, brickMat);
  g.add(rearDome);

  // Corbel brick trim shelf where the bell vault transitions into the chimney breast
  const chimneyCorbel = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.14, 1.62), brickArchDarkMat);
  chimneyCorbel.position.set(0, 3.34, -0.02);
  g.add(chimneyCorbel);

  // 4. Deep Soot-Blackened Firebox Cavern + 17 Radial Brick Voussoir Arch Stones + Painterly Roaring Hearth Fire!
  const fireVaultBack = new THREE.Mesh(new THREE.BoxGeometry(1.76, 1.06, 0.14), sootMat);
  fireVaultBack.position.set(0, 1.78, -0.06);
  const fireVaultFloor = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.06, 0.92), sootMat);
  fireVaultFloor.position.set(0, 1.32, 0.36);
  g.add(fireVaultBack, fireVaultFloor);

  for (let i = 0; i < 17; i++) {
    const a = (i / 16) * Math.PI;
    const vStone = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.25, 0.22),
      i % 2 === 0 ? brickArchMat : brickArchDarkMat
    );
    vStone.position.set(Math.cos(a) * 0.91, 1.46 + Math.sin(a) * 0.78, 0.74);
    vStone.rotation.z = a - Math.PI / 2;
    g.add(vStone);
  }

  // Luminous golden-orange firebox dome backdrop glow + soft hearth floor fire-spill!
  const fireChamberGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.68, 1.04),
    new THREE.MeshBasicMaterial({ map: fireGlowTex, transparent: true, opacity: 0.96, depthWrite: false })
  );
  fireChamberGlow.position.set(0, 1.74, 0.08);
  fireChamberGlow.userData.skipNormalOutline = true;

  const fireHaloFront = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 1.3),
    new THREE.MeshBasicMaterial({
      map: fireGlowTex,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  fireHaloFront.position.set(0, 1.78, 0.64);
  fireHaloFront.userData.skipNormalOutline = true;

  const coalBed = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.1, 0.52), emberLightMat);
  coalBed.position.set(0, 1.36, 0.38);
  g.add(fireChamberGlow, fireHaloFront, coalBed);

  // Charred crossed oak firewood logs burning inside the open hearth
  for (const [lx, ly, lz, ry, rz] of [
    [-0.32, 1.42, 0.48, 0.34, Math.PI / 2 - 0.12],
    [0.26, 1.43, 0.46, -0.44, Math.PI / 2 + 0.14],
    [0.02, 1.47, 0.36, 0.12, Math.PI / 2 - 0.06],
    [-0.08, 1.4, 0.56, -0.22, Math.PI / 2 + 0.05],
  ]) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.74, 8), ironMat);
    log.rotation.set(0, ry, rz);
    log.position.set(lx, ly, lz);
    g.add(log);
  }

  // Painterly Organic Layered Flame Plume Cards (zero geometric cone pyramids — soft licking golden-amber hearth fire!)
  const flamePlumeMat = new THREE.MeshBasicMaterial({
    map: flamePlumeTex,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const [fx, fy, fz, fw, fh, ry] of [
    [0.0, 1.74, 0.46, 1.28, 0.88, 0.0],
    [-0.06, 1.7, 0.54, 1.05, 0.74, 0.24],
    [0.08, 1.71, 0.4, 1.12, 0.78, -0.22],
  ]) {
    const plume = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), flamePlumeMat);
    plume.position.set(fx, fy, fz);
    plume.rotation.y = ry;
    plume.userData.skipNormalOutline = true;
    g.add(plume);
  }

  const doorPivot = new THREE.Group();
  doorPivot.position.set(0.84, 1.56, 0.68);
  doorPivot.rotation.y = 2.48;
  g.add(doorPivot);

  const peelGroup = new THREE.Group();
  peelGroup.position.set(1.78, 0.0, 0.72);
  peelGroup.rotation.z = 0.06;
  peelGroup.rotation.x = -0.08;
  const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.03), peelWoodMat);
  paddle.position.y = 0.28;
  const peelShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.42, 8), peelWoodMat);
  peelShaft.position.y = 1.18;
  peelGroup.add(paddle, peelShaft);
  g.add(peelGroup);

  return { group: g, doorPivot, emberLightMat };
}

// ============================================================================
// 3. RECIPE BOOK PAGE & BAKING PEDESTAL (prop_recipe_pedestal_turnaround.png)
// ============================================================================

export function createRecipePedestal(
  _pageId = 1,
  accentHex = 0x2cf4e6
): {
  group: THREE.Group;
  pageMesh: THREE.Object3D;
  ringMesh: THREE.Object3D;
} {
  const g = new THREE.Group();

  const slateMetal = createStylizedMaterial({
    color: 0x252b3b,
    metalness: 0.62,
    roughness: 0.34,
    rimColor: accentHex,
    rimStrength: 0.45,
  });
  const brassMat = createStylizedMaterial({
    color: 0xc29346,
    metalness: 0.78,
    roughness: 0.28,
    rimColor: 0xffe4a8,
  });
  const parchmentMat = createStylizedMaterial({
    map: getParchmentPageTex(),
    emissive: 0xffae2b,
    emissiveIntensity: 0.32,
    roughness: 0.55,
    side: THREE.DoubleSide,
    rimColor: 0xfff0b8,
  });

  // Stepped brass base with rivets
  const baseFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.12, 24), brassMat);
  baseFoot.position.y = 0.06;
  addInkOutline(baseFoot, 1.03);
  g.add(baseFoot);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), brassMat);
    rivet.position.set(Math.cos(a) * 0.42, 0.07, Math.sin(a) * 0.42);
    g.add(rivet);
  }

  // Dark-alloy cylindrical pedestal drum
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.37, 0.56, 24), slateMetal);
  drum.position.y = 0.4;
  addInkOutline(drum, 1.03);
  const topLip = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.032, 10, 24), slateMetal);
  topLip.rotation.x = Math.PI / 2;
  topLip.position.y = 0.68;
  g.add(drum, topLip);

  // 4 glowing cyan containment pins around collar
  const pinMat = new THREE.MeshBasicMaterial({ color: accentHex });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), pinMat);
    pin.position.set(Math.cos(a) * 0.36, 0.24, Math.sin(a) * 0.36);
    g.add(pin);
  }

  // Hovering Containment Halo Ring (ringMesh)
  const ringMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.38, 0.018, 8, 28),
    new THREE.MeshBasicMaterial({ color: accentHex })
  );
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.position.y = 0.72;
  g.add(ringMesh);

  // Hovering Golden Parchment Recipe Page (pageMesh)
  const pageMesh = new THREE.Group();
  pageMesh.position.y = 1.05;
  const pageLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.016, 0.58), parchmentMat);
  pageLeaf.rotation.x = -0.52;
  addInkOutline(pageLeaf, 1.04);
  pageMesh.add(pageLeaf);
  g.add(pageMesh);

  return { group: g, pageMesh, ringMesh };
}

// ============================================================================
// 4. HOLDING CELL LASER LOCK & OVERRIDE PANEL (prop_laser_lock_turnaround.png)
// ============================================================================

export function createHoldingCellLaserLock(): {
  group: THREE.Group;
  coverPivot: THREE.Group;
  buttonMesh: THREE.Object3D;
  conduitMat: THREE.MeshBasicMaterial;
  setUnlocked: (unlocked: boolean) => void;
} {
  const g = new THREE.Group();

  const housingMat = createStylizedMaterial({
    color: 0x242a3d,
    metalness: 0.58,
    roughness: 0.36,
    rimColor: 0x2cf4e6,
    rimStrength: 0.42,
  });
  const hazardMat = createStylizedMaterial({
    map: ProceduralTextures.hazardStripe(2, 1),
    roughness: 0.48,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xbfefff,
    transparent: true,
    opacity: 0.34,
    roughness: 0.1,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
  const buttonMat = createStylizedMaterial({
    color: 0xd92e3a,
    emissive: 0x99121e,
    emissiveIntensity: 0.45,
    roughness: 0.32,
  });
  const conduitMat = new THREE.MeshBasicMaterial({ color: 0xff2e55 });
  const barTopMat = new THREE.MeshBasicMaterial({ color: 0xff2e55 });
  const barBotMat = new THREE.MeshBasicMaterial({ color: 0x2cf4e6 });

  // Chamfered industrial control housing
  const mainBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.22), housingMat);
  addInkOutline(mainBox, 1.03);
  g.add(mainBox);

  // Hazard stripe trim bands on left/right & bottom
  const hazL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.23), hazardMat);
  hazL.position.x = -0.28;
  const hazR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.23), hazardMat);
  hazR.position.x = 0.28;
  const hazBot = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.23), hazardMat);
  hazBot.position.y = -0.36;
  g.add(hazL, hazR, hazBot);

  // Recessed upper plasma conduit bay + dual-end caps + glowing tube (conduitMat)
  const bayBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.22, 0.06),
    createStylizedMaterial({ color: 0x101321, roughness: 0.7 })
  );
  bayBack.position.set(0, 0.14, 0.09);
  const conduitTube = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.34, 14), conduitMat);
  conduitTube.rotation.z = Math.PI / 2;
  conduitTube.position.set(0, 0.14, 0.11);
  for (const cx of [-0.18, 0.18]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 12), housingMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(cx, 0.14, 0.11);
    g.add(cap);
  }
  g.add(bayBack, conduitTube);

  // Hinged Fractured Glass Safety Cover (coverPivot at top of conduit bay)
  const coverPivot = new THREE.Group();
  coverPivot.position.set(0, 0.27, 0.12);
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.03), housingMat);
  frameTop.position.set(0, -0.01, 0);
  const glassPane = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.22, 0.015), glassMat);
  glassPane.position.set(0, -0.12, 0);
  coverPivot.add(frameTop, glassPane);
  // Initially resting closed (0 rad); swings up (+1.05 rad) when unlocked!
  g.add(coverPivot);

  // Depressible Red Emergency Override Button (buttonMesh)
  const collarRing = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.088, 0.04, 16), housingMat);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.set(-0.14, -0.16, 0.11);
  const buttonMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.055, 16), buttonMat);
  buttonMesh.rotation.x = Math.PI / 2;
  buttonMesh.position.set(-0.14, -0.16, 0.135);
  addInkOutline(buttonMesh, 1.04);
  g.add(collarRing, buttonMesh);

  // Geometric Status Bars (top bar = lock state, bottom bar = power)
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.025), barTopMat);
  topBar.position.set(0.11, -0.12, 0.115);
  const botBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.025), barBotMat);
  botBar.position.set(0.11, -0.2, 0.115);
  g.add(topBar, botBar);

  const setUnlocked = (unlocked: boolean) => {
    coverPivot.rotation.x = unlocked ? -1.05 : 0;
    buttonMesh.position.z = unlocked ? 0.115 : 0.135;
    conduitMat.color.setHex(unlocked ? 0x2cf4e6 : 0xff2e55);
    barTopMat.color.setHex(unlocked ? 0x2cf4e6 : 0xff2e55);
    barBotMat.color.setHex(unlocked ? 0x7dff5b : 0x2cf4e6);
    buttonMat.emissive.setHex(unlocked ? 0x168a7a : 0x99121e);
  };

  return { group: g, coverPivot, buttonMesh, conduitMat, setUnlocked };
}

export const HeroProps = {
  createStandMixer,
  createBrickHearthOven,
  createRecipePedestal,
  createHoldingCellLaserLock,
};
