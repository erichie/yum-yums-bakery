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
    color: 0xd92b32,
    metalness: 0.34,
    roughness: 0.22,
    rimColor: 0xffe6d2,
    rimStrength: 0.42,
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

export function createBrickHearthOven(): {
  group: THREE.Group;
  doorPivot: THREE.Group;
  emberLightMat: THREE.MeshBasicMaterial;
} {
  const g = new THREE.Group();

  const brickPbr = ProceduralPBR.brickWall(3, 2);
  const brickMat = createStylizedMaterial({
    map: brickPbr.map,
    normalMap: brickPbr.normalMap,
    normalScale: 1.25,
    roughnessMap: brickPbr.roughnessMap,
    rimColor: 0xff9a44,
    rimStrength: 0.24,
  });
  const stoneMat = createStylizedMaterial({
    map: getStoneMasonryTex(),
    roughness: 0.85,
    rimColor: 0xffc785,
    rimStrength: 0.16,
  });
  const copperMat = createStylizedMaterial({
    color: 0xd1723b,
    metalness: 0.72,
    roughness: 0.24,
    rimColor: 0xffd27d,
  });
  const ironMat = createStylizedMaterial({ color: 0x26262e, metalness: 0.65, roughness: 0.4 });
  const peelWoodMat = createStylizedMaterial({ color: 0xc28a4f, roughness: 0.65, rimColor: 0xffe0a8 });
  const emberLightMat = new THREE.MeshBasicMaterial({ color: 0xff7b1c });

  // Lower stone masonry plinth with arched firewood storage nook
  const baseLeft = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.05, 1.85), stoneMat);
  baseLeft.position.set(-1.12, 0.525, 0);
  const baseRight = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.05, 1.85), stoneMat);
  baseRight.position.set(1.12, 0.525, 0);
  const baseBack = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.05, 0.45), stoneMat);
  baseBack.position.set(0, 0.525, -0.7);
  const nookHeader = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.22, 1.85), stoneMat);
  nookHeader.position.set(0, 0.94, 0);
  // Sculpted brick arch trim framing the lower firewood cubby
  const lowerArch = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.095, 8, 18, Math.PI), brickMat);
  lowerArch.position.set(0, 0.42, 0.92);
  g.add(baseLeft, baseRight, baseBack, nookHeader, lowerArch);

  // Stacked split firewood logs tucked neatly inside the lower cubby (concept-matched!)
  const barkMat = createStylizedMaterial({ color: 0x4b2e1b, roughness: 0.88, rimColor: 0xffb36b, rimStrength: 0.14 });
  const cutWoodMat = createStylizedMaterial({ color: 0xd19f66, roughness: 0.72, rimColor: 0xffe2a8, rimStrength: 0.16 });
  const woodRows: [number, number, number][] = [
    [-0.44, 0.12, 0.02], [-0.22, 0.12, -0.04], [0.0, 0.12, 0.05], [0.22, 0.12, -0.02], [0.44, 0.12, 0.03],
    [-0.33, 0.27, 0.04], [-0.11, 0.27, -0.03], [0.11, 0.27, 0.02], [0.33, 0.27, -0.04],
    [-0.22, 0.42, -0.02], [0.0, 0.42, 0.04], [0.22, 0.42, -0.01],
    [-0.1, 0.55, 0.02], [0.11, 0.55, -0.02],
  ];
  for (const [lx, ly, lz] of woodRows) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.094, 0.78, 8), [barkMat, cutWoodMat, cutWoodMat]);
    log.rotation.x = Math.PI / 2;
    log.rotation.z = (lx * 1.7) % 0.6;
    log.position.set(lx, ly, 0.28 + lz);
    g.add(log);
  }

  // Brick hearth ledge
  const hearthDeck = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.18, 2.05), brickMat);
  hearthDeck.position.set(0, 1.14, 0.05);
  addInkOutline(hearthDeck, 1.02);
  g.add(hearthDeck);

  // Hemispherical brick oven dome + vaulted brick chimney breast rising to the ceiling
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1.38, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    brickMat
  );
  dome.scale.set(1.08, 0.96, 0.98);
  dome.position.set(0, 1.2, -0.08);
  addInkOutline(dome, 1.02);
  const chimneyBreast = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.25, 0.88), brickMat);
  chimneyBreast.position.set(0, 3.35, -0.35);
  addInkOutline(chimneyBreast, 1.02);
  g.add(dome, chimneyBreast);

  // Front arched brick surround + dark firebox + layered flickering flames
  const archFrame = new THREE.Mesh(new THREE.BoxGeometry(1.74, 1.08, 0.48), brickMat);
  archFrame.position.set(0, 1.72, 0.82);
  addInkOutline(archFrame, 1.02);
  const upperArch = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.11, 8, 18, Math.PI), brickMat);
  upperArch.position.set(0, 1.56, 1.05);
  g.add(archFrame, upperArch);

  const emberBack = new THREE.Mesh(new THREE.CircleGeometry(0.6, 18, 0, Math.PI), emberLightMat);
  emberBack.position.set(0, 1.54, 1.07);
  const emberFloor = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.34, 0.12), emberLightMat);
  emberFloor.position.set(0, 1.38, 1.01);
  const flameGoldMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  const flameOrangeMat = new THREE.MeshBasicMaterial({ color: 0xff8c24 });
  for (const [fx, fh, fr, mat] of [
    [-0.24, 0.44, 0.14, flameOrangeMat],
    [0.0, 0.58, 0.17, flameGoldMat],
    [0.24, 0.42, 0.13, flameOrangeMat],
    [-0.1, 0.36, 0.11, flameGoldMat],
    [0.12, 0.38, 0.11, flameGoldMat],
  ] as const) {
    const fl = new THREE.Mesh(new THREE.ConeGeometry(fr, fh, 7), mat);
    fl.position.set(fx, 1.34 + fh * 0.46, 1.05);
    g.add(fl);
  }
  g.add(emberBack, emberFloor);

  // Burning firewood logs inside hearth mouth
  for (const [lx, ry] of [
    [-0.22, 0.28],
    [0.18, -0.32],
  ]) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.55, 8), ironMat);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = ry;
    log.position.set(lx, 1.32, 0.92);
    g.add(log);
  }

  // Hinged Cast-Iron Hearth Door (pivots cleanly around Y at right edge!)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(0.62, 1.58, 1.08);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.74, 0.07), ironMat);
  doorLeaf.position.set(-0.61, 0, 0);
  addInkOutline(doorLeaf, 1.03);
  const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.08), copperMat);
  doorHandle.position.set(-1.08, 0, 0.06);
  doorPivot.add(doorLeaf, doorHandle);
  // Start swung wide open outward to the right (~125° open) so the glowing hearth fire shines unobstructed!
  doorPivot.rotation.y = 2.15;
  g.add(doorPivot);

  // Copper Chimney Flue
  const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 1.35, 16), copperMat);
  flue.position.set(0, 2.75, 0.58);
  addInkOutline(flue, 1.03);
  const flueRim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.03, 8, 16), copperMat);
  flueRim.rotation.x = Math.PI / 2;
  flueRim.position.set(0, 3.42, 0.58);
  g.add(flue, flueRim);

  // Wooden Baker's Peel leaning beside oven
  const peelGroup = new THREE.Group();
  peelGroup.position.set(1.52, 0.0, 1.02);
  peelGroup.rotation.z = 0.08;
  peelGroup.rotation.x = -0.14;
  const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.035), peelWoodMat);
  paddle.position.y = 0.28;
  addInkOutline(paddle, 1.04);
  const peelShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.35, 8), peelWoodMat);
  peelShaft.position.y = 1.15;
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
