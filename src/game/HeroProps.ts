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
  // Layered painterly organic licking flame tongues (tall warm golden-orange campfire tongues over dark charred logs!)
  const tongues: [number, number, number, number, string, string][] = [
    [54, 240, 48, 134, 'rgba(218, 88, 18, 0.86)', 'rgba(170, 46, 8, 0)'],
    [200, 240, 46, 128, 'rgba(212, 84, 18, 0.84)', 'rgba(165, 42, 8, 0)'],
    [128, 242, 70, 204, 'rgba(236, 126, 28, 0.92)', 'rgba(190, 62, 12, 0)'],
    [94, 242, 48, 162, 'rgba(246, 166, 46, 0.9)', 'rgba(205, 88, 18, 0)'],
    [160, 242, 46, 156, 'rgba(244, 162, 44, 0.9)', 'rgba(200, 84, 18, 0)'],
    [128, 244, 34, 114, 'rgba(255, 224, 136, 0.94)', 'rgba(235, 160, 48, 0)'],
    [106, 244, 22, 88, 'rgba(255, 232, 154, 0.9)', 'rgba(235, 168, 56, 0)'],
    [148, 244, 20, 82, 'rgba(255, 232, 154, 0.9)', 'rgba(235, 168, 56, 0)'],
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
  // Warmer golden-terracotta kiln brick tint so the vaulted hearth oven pops boldly forward against the darker shadowed back wall!
  const brickMat = createStylizedMaterial({
    map: brickPbr.map,
    normalMap: brickPbr.normalMap,
    normalScale: 1.35,
    roughnessMap: brickPbr.roughnessMap,
    color: 0xf4bc90,
    emissive: 0x321406,
    emissiveIntensity: 0.22,
    rimColor: 0xffa652,
    rimStrength: 0.2,
  });
  brickMat.vertexColors = true;

  const paintVerticalSoot = (geo: THREE.BufferGeometry, minY: number, maxY: number, baseWarm = 1.0, topDark = 0.56) => {
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const t = THREE.MathUtils.clamp((y - minY) / Math.max(0.01, maxY - minY), 0, 1);
      // Darker smoked soot on recessed side returns (z < 0.72) & outer flanks, warm glowing brick on front face for bold 3D chimney relief!
      const sideReturnShade = z < 0.72 ? 0.62 : 1.0;
      const sideShade = (1.0 - Math.min(0.24, (Math.abs(x) / 1.72) * 0.24)) * sideReturnShade;
      const hearthGlow = Math.exp(-((x * x) * 0.85 + (y - 1.85) * (y - 1.85) * 1.05)) * 0.38;
      const v = THREE.MathUtils.lerp(baseWarm, topDark, t * t) * sideShade;
      cols[i * 3] = Math.min(1.24, v + hearthGlow * 1.15);
      cols[i * 3 + 1] = Math.min(1.14, v * 0.95 + hearthGlow * 0.72);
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
    color: 0xb6a793,
    roughness: 0.78,
    rimColor: 0xffd296,
    rimStrength: 0.2,
  });
  const stoneTrimMat = createStylizedMaterial({
    map: getStoneMasonryTex(),
    color: 0x7a6e5e,
    roughness: 0.84,
    rimColor: 0xe6bc84,
    rimStrength: 0.12,
  });
  const sootMat = createStylizedMaterial({ color: 0x0e0806, roughness: 0.98, metalness: 0.04, rimStrength: 0.0 });
  const ironMat = createStylizedMaterial({ color: 0x1b1614, metalness: 0.42, roughness: 0.68, rimColor: 0xffa64d, rimStrength: 0.08 });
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
    plinthUV.setXY(i, plinthUV.getX(i) * 0.27, plinthUV.getY(i) * 0.27);
  }
  paintVerticalSoot(plinthGeo, 0.0, 1.2, 0.82, 0.62);
  const plinthMesh = new THREE.Mesh(plinthGeo, brickMat);
  const cubbyBack = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.02, 0.16), sootMat);
  cubbyBack.position.set(0, 0.51, -0.58);
  const cubbyFloor = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.06, 1.4), sootMat);
  cubbyFloor.position.set(0, 0.03, 0.08);
  g.add(plinthMesh, cubbyBack, cubbyFloor);

  // Flush-mounted radial brick voussoir arch stones + carved central limestone keystone framing lower firewood cubby (ZERO protruding gear-tooth wedges!)
  for (let i = 0; i < 15; i++) {
    const a = (i / 14) * Math.PI;
    const isKeystone = i === 7;
    const vBrick = new THREE.Mesh(
      new THREE.BoxGeometry(isKeystone ? 0.16 : 0.115, isKeystone ? 0.21 : 0.165, 0.075),
      isKeystone ? stoneMat : i % 2 === 0 ? brickArchMat : brickArchDarkMat
    );
    vBrick.position.set(Math.cos(a) * 0.82, 0.34 + Math.sin(a) * 0.52, isKeystone ? 0.778 : 0.768);
    vBrick.rotation.z = a - Math.PI / 2;
    vBrick.userData.skipNormalOutline = true;
    g.add(vBrick);
  }

  // 22 Split Firewood Logs stacked neatly & recessed inside the dark arched lower cubby (matte varied natural wood end-caps — ZERO bright vertical orange center blob!)
  const barkMat = createStylizedMaterial({ color: 0x351e10, roughness: 0.94, rimStrength: 0.0 });
  const cutWoodMatA = createStylizedMaterial({ color: 0x9b6d3c, roughness: 0.92, rimStrength: 0.04 });
  const cutWoodMatB = createStylizedMaterial({ color: 0x825830, roughness: 0.94, rimStrength: 0.04 });
  const woodRows: [number, number, number][] = [
    [-0.54, 0.1, 0.02], [-0.36, 0.1, -0.02], [-0.18, 0.1, 0.03], [0.02, 0.1, -0.02], [0.2, 0.1, 0.02], [0.38, 0.1, -0.03], [0.54, 0.1, 0.01],
    [-0.44, 0.23, -0.02], [-0.26, 0.23, 0.02], [-0.08, 0.23, -0.02], [0.11, 0.23, 0.02], [0.28, 0.23, -0.01], [0.44, 0.23, 0.01],
    [-0.34, 0.36, 0.02], [-0.16, 0.36, -0.02], [0.03, 0.36, 0.01], [0.19, 0.36, -0.02], [0.34, 0.36, 0.01],
    [-0.22, 0.48, -0.01], [-0.06, 0.48, 0.02], [0.1, 0.48, -0.02], [0.23, 0.48, 0.01],
  ];
  woodRows.forEach(([lx, ly, lz], idx) => {
    const endMat = idx % 2 === 0 ? cutWoodMatA : cutWoodMatB;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.074, 0.76, 8), [barkMat, endMat, endMat]);
    log.rotation.x = Math.PI / 2;
    log.rotation.z = (lx * 2.1 + idx * 0.4) % 1.2;
    log.position.set(lx, ly, 0.14 + lz);
    log.userData.skipNormalOutline = true;
    g.add(log);
  });

  // 2. Thick Overhanging Chamfered Honed-Limestone Hearth Slab Mantle (y = 1.12..1.30) + Stone Corbel Molding & Deep Underside Shadow!
  const hearthDeck = new THREE.Mesh(new THREE.BoxGeometry(3.68, 0.16, 2.02), stoneMat);
  hearthDeck.position.set(0, 1.22, 0.08);
  const hearthChamfer = new THREE.Mesh(new THREE.BoxGeometry(3.58, 0.055, 1.9), stoneTrimMat);
  hearthChamfer.position.set(0, 1.13, 0.06);
  const hearthLip = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.68, 12), stoneMat);
  hearthLip.rotation.z = Math.PI / 2;
  hearthLip.position.set(0, 1.22, 1.07);
  hearthLip.userData.skipNormalOutline = true;
  const hearthUnderShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.54, 0.2),
    new THREE.MeshBasicMaterial({ color: 0x0b0503, transparent: true, opacity: 0.72, depthWrite: false })
  );
  hearthUnderShadow.position.set(0, 1.03, 0.8);
  hearthUnderShadow.userData.skipNormalOutline = true;
  g.add(hearthDeck, hearthChamfer, hearthLip, hearthUnderShadow);

  // 3. Commanding Bell-Curved Vaulted Brick Breast with TRUE Open Arched Firebox Mouth (bevelEnabled: false eliminates floating 1px black wireframe arc!)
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

  const domeFrontGeo = new THREE.ExtrudeGeometry(domeShape, { depth: 1.66, bevelEnabled: false, curveSegments: 28 });
  domeFrontGeo.translate(0, 1.3, -0.78);
  const domeUV = domeFrontGeo.attributes.uv;
  for (let i = 0; i < domeUV.count; i++) {
    domeUV.setXY(i, domeUV.getX(i) * 0.27, domeUV.getY(i) * 0.27);
  }
  paintVerticalSoot(domeFrontGeo, 1.3, 4.75, 1.04, 0.56);
  const domeFront = new THREE.Mesh(domeFrontGeo, brickMat);
  domeFront.userData.skipNormalOutline = true;
  g.add(domeFront);

  // Crisp dark AO shadow planes flanking the vaulted chimney breast against the back brick wall for strong 3D depth separation!
  const chimneyAO = new THREE.MeshBasicMaterial({ color: 0x0b0503, transparent: true, opacity: 0.68, depthWrite: false });
  for (const sx of [-1, 1]) {
    const sideShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 3.2), chimneyAO);
    sideShadow.position.set(sx * 0.94, 3.2, -0.74);
    sideShadow.userData.skipNormalOutline = true;
    g.add(sideShadow);
  }

  // Clean recessed soot-brick back closure sealing behind the open firebox cavern (z = -0.82)
  const fireRearSeal = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.18, 0.16), sootMat);
  fireRearSeal.position.set(0, 1.82, -0.78);
  g.add(fireRearSeal);

  // Corbel brick trim shelf where the bell vault transitions into the chimney breast (projects cleanly proud!)
  const chimneyCorbel = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.15, 1.76), brickArchDarkMat);
  chimneyCorbel.position.set(0, 3.34, 0.04);
  chimneyCorbel.userData.skipNormalOutline = true;
  g.add(chimneyCorbel);

  // 4. Deep Soot-Blackened Firebox Cavern + Flush Radial Brick Voussoirs & Carved Limestone Keystone + Painterly Roaring Hearth Fire!
  const fireVaultBack = new THREE.Mesh(new THREE.BoxGeometry(1.76, 1.06, 0.14), sootMat);
  fireVaultBack.position.set(0, 1.78, -0.06);
  const fireVaultFloor = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.06, 0.92), sootMat);
  fireVaultFloor.position.set(0, 1.32, 0.36);
  g.add(fireVaultBack, fireVaultFloor);

  for (let i = 0; i < 17; i++) {
    const a = (i / 16) * Math.PI;
    const isKeystone = i === 8;
    const vStone = new THREE.Mesh(
      new THREE.BoxGeometry(isKeystone ? 0.175 : 0.125, isKeystone ? 0.26 : 0.2, 0.08),
      isKeystone ? stoneMat : i % 2 === 0 ? brickArchMat : brickArchDarkMat
    );
    vStone.position.set(Math.cos(a) * 0.91, 1.46 + Math.sin(a) * 0.77, isKeystone ? 0.795 : 0.785);
    vStone.rotation.z = a - Math.PI / 2;
    vStone.userData.skipNormalOutline = true;
    vStone.castShadow = false;
    g.add(vStone);
  }

  // Luminous golden-orange firebox dome backdrop glow + organic glowing charcoal ember bed (ZERO rectangular box!)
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
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  fireHaloFront.position.set(0, 1.78, 0.62);
  fireHaloFront.userData.skipNormalOutline = true;

  const emberFloorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.42, 0.78),
    new THREE.MeshBasicMaterial({
      map: fireGlowTex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  emberFloorGlow.rotation.x = -Math.PI / 2;
  emberFloorGlow.position.set(0, 1.355, 0.36);
  emberFloorGlow.userData.skipNormalOutline = true;

  const darkCoalMat = createStylizedMaterial({ color: 0x26120c, roughness: 0.96, emissive: 0x7c2208, emissiveIntensity: 0.55 });
  for (let c = 0; c < 11; c++) {
    const cx = -0.46 + (c / 10) * 0.92 + Math.sin(c * 2.7) * 0.05;
    const cz = 0.28 + Math.cos(c * 3.1) * 0.14;
    const coal = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.06 + (c % 3) * 0.018, 0),
      c % 3 === 0 ? emberLightMat : darkCoalMat
    );
    coal.scale.set(1.25, 0.52, 1.1);
    coal.position.set(cx, 1.36, cz);
    coal.rotation.set(c * 0.4, c * 0.9, 0.2);
    coal.userData.skipNormalOutline = true;
    g.add(coal);
  }
  g.add(fireChamberGlow, fireHaloFront, emberFloorGlow);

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

  // Wooden baker's pizza peel leaning cleanly against the OUTER right side of the stone mantle (x = 1.94 > 1.84 overhang — ZERO mantle clipping!)
  const peelGroup = new THREE.Group();
  peelGroup.position.set(1.94, 0.0, 0.38);
  peelGroup.rotation.y = Math.PI / 2;
  peelGroup.rotation.x = -0.05;
  peelGroup.rotation.z = 0.05;
  const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.46, 0.028), peelWoodMat);
  paddle.position.y = 0.24;
  const peelShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 1.38, 8), peelWoodMat);
  peelShaft.position.y = 1.12;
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
