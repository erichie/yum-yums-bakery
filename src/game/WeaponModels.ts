import * as THREE from 'three';
import { createStylizedMaterial, addInkOutline } from '../engine/SpiderVerseShader';

export interface WeaponRigParts {
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  magazine?: THREE.Object3D;
  bagBody?: THREE.Object3D;
  flourMound?: THREE.Object3D;
  bolt?: THREE.Object3D;
  pump?: THREE.Object3D;
  hopperLid?: THREE.Object3D;
  crank?: THREE.Object3D;
  agitator?: THREE.Object3D;
  spinCore?: THREE.Object3D;
  wheel?: THREE.Object3D;
  needle?: THREE.Object3D;
  flame?: THREE.Group;
  shellPips?: THREE.Mesh[];
}

export interface WeaponRig {
  group: THREE.Group;
  gauge: THREE.Mesh;
  parts: WeaponRigParts;
}

/**
 * Clean, bright Earth-item material helper:
 * Keeps low-to-moderate metalness so silver steel, white cloth, wood, plastic,
 * and painted red labels stay bright, natural, and instantly recognizable
 * even inside dark blue/violet alien spaceship corridors!
 */
function earthMat(opts: {
  color: THREE.ColorRepresentation;
  roughness?: number;
  metalness?: number;
  map?: THREE.Texture | null;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
}): THREE.MeshStandardMaterial {
  const m = createStylizedMaterial({
    color: opts.color,
    roughness: opts.roughness ?? 0.48,
    metalness: opts.metalness ?? 0.12,
    map: opts.map ?? null,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1.0,
    side: opts.side ?? THREE.FrontSide,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0.0,
    rimColor: 0xfff4e0,
    rimStrength: 0.16,
    halftoneStrength: 0.14,
  });
  m.envMapIntensity = 0.22; // Prevent neon ship walls from tinting Earth items blue/purple!
  return m;
}

// --- Clean, High-Contrast Everyday Earth Kitchen Textures ---

function makeSifterLabelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // Bright clean brushed Earth stainless steel
  const g = ctx.createLinearGradient(0, 0, 512, 0);
  g.addColorStop(0, '#dde4ec');
  g.addColorStop(0.3, '#f6f9fc');
  g.addColorStop(0.6, '#cfd8e2');
  g.addColorStop(1, '#e8eef5');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Clean crisp measurement lines & "FLOUR" stamp repeated around cup
  ctx.strokeStyle = '#2d3748';
  ctx.lineWidth = 4;
  for (const y of [82, 142, 202]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#1f2937';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  for (const x of [128, 384]) {
    ctx.fillStyle = '#c53030';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText('FLOUR', x, 54);
    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('3 CUP', x, 75);
    ctx.fillText('2 CUP', x, 135);
    ctx.fillText('1 CUP', x, 195);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeButaneCanTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // Classic bright red & cream kitchen torch bottle
  ctx.fillStyle = '#d6362c';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#fff5e0';
  ctx.fillRect(0, 58, 512, 138);
  ctx.fillStyle = '#1e1b26';
  ctx.fillRect(0, 52, 512, 6);
  ctx.fillRect(0, 196, 512, 6);

  for (const cx of [128, 384]) {
    ctx.fillStyle = '#1e1b26';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KITCHEN', cx, 102);
    ctx.fillStyle = '#d6362c';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText('TORCH', cx, 148);
    ctx.fillStyle = '#474054';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('BUTANE FUEL', cx, 180);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFlourSackTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f5e8cc';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#d1343e';
  ctx.fillRect(0, 20, 256, 30);
  ctx.fillRect(0, 206, 256, 22);
  ctx.fillStyle = '#241d29';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('ALL-PURPOSE', 128, 108);
  ctx.fillStyle = '#d1343e';
  ctx.font = 'bold 48px Georgia, serif';
  ctx.fillText('FLOUR', 128, 162);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let texSifter: THREE.CanvasTexture | null = null;
let texButane: THREE.CanvasTexture | null = null;
let texFlourSack: THREE.CanvasTexture | null = null;

function getSifterTex() {
  return (texSifter ??= makeSifterLabelTexture());
}
function getButaneTex() {
  return (texButane ??= makeButaneCanTexture());
}
function getFlourSackTex() {
  return (texFlourSack ??= makeFlourSackTexture());
}

/**
 * Clean Human Baker Hand + Crisp White Chef Coat Sleeve
 */
export function createDetailedChefHand(side: 'left' | 'right'): THREE.Group {
  const g = new THREE.Group();
  const s = side === 'right' ? 1 : -1;

  const jacketMat = earthMat({ color: 0xf5f2eb, roughness: 0.78, metalness: 0.0 });
  const redTrimMat = earthMat({ color: 0xc92c3e, roughness: 0.5, metalness: 0.0 });
  const skinMat = earthMat({ color: 0xe3a885, roughness: 0.6, metalness: 0.0 });

  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.062, 0.26, 14), jacketMat);
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.set(0, -0.01, 0.17);
  addInkOutline(sleeve, 1.028);
  g.add(sleeve);

  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.053, 0.048, 14), jacketMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(0, -0.01, 0.055);
  const piping = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.006, 8, 16), redTrimMat);
  piping.position.set(0, -0.01, 0.032);
  g.add(cuff, piping);

  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.054, 0.088), skinMat);
  palm.position.set(0, -0.012, -0.025);
  addInkOutline(palm, 1.035);
  g.add(palm);

  for (let i = 0; i < 4; i++) {
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0105, 0.036, 4, 8), skinMat);
    finger.position.set(-0.024 + i * 0.016, -0.02, -0.076);
    finger.rotation.x = 0.65;
    g.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.038, 4, 8), skinMat);
  thumb.position.set(-s * 0.04, 0.014, -0.038);
  thumb.rotation.set(0.35, 0, s * 0.65);
  g.add(thumb);

  return g;
}

export const WeaponModels = {
  // =========================================================================
  // 1. BASIC EARTH CHEF'S KNIFE (+ 1 tiny duct-taped alien battery on handle!)
  // Clean bright silver triangular kitchen blade + matte black riveted handle.
  // =========================================================================
  createChefKnifeSword(): WeaponRig {
    const g = new THREE.Group();

    const brightSteel = earthMat({ color: 0xecf2f8, metalness: 0.34, roughness: 0.24 });
    const blackHandle = earthMat({ color: 0x2a2930, metalness: 0.05, roughness: 0.62 });
    const silverRivet = earthMat({ color: 0xf4f7fa, metalness: 0.4, roughness: 0.22 });
    const ductTape = earthMat({ color: 0x9aa4b0, metalness: 0.15, roughness: 0.55 });

    // Classic Black Ergonomic Kitchen Knife Handle + 3 Bright Silver Rivets
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.175, 0.048), blackHandle);
    handle.position.set(0, -0.1, 0.06);
    addInkOutline(handle, 1.035);
    g.add(handle);

    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.038, 10), silverRivet);
      r.rotation.z = Math.PI / 2;
      r.position.set(0, -0.145 + i * 0.045, 0.06);
      g.add(r);
    }

    // Simple Steel Bolster
    const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.072), brightSteel);
    bolster.position.set(0, 0.0, 0.044);
    addInkOutline(bolster, 1.03);
    g.add(bolster);

    // Classic Iconic Triangular Earth Chef's Knife Blade!
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.115, 0.0); // wide heel
    shape.quadraticCurveTo(0.105, 0.24, 0.01, 0.45); // classic curved chef edge
    shape.lineTo(0.0, 0.47); // pointy tip
    shape.lineTo(0.0, 0.0); // straight flat spine

    const bladeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.008,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.0025,
      bevelSegments: 2,
    });
    bladeGeo.center();
    const blade = new THREE.Mesh(bladeGeo, brightSteel);
    blade.rotation.y = Math.PI / 2;
    blade.position.set(0, 0.245, 0.015);
    addInkOutline(blade, 1.022);
    g.add(blade);

    // === TINY JURY-RIGGED ALIEN MOD: 1 little glowing battery duct-taped to the bolster! ===
    const tapeWrap = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.032, 0.056), ductTape);
    tapeWrap.position.set(-0.004, 0.025, 0.056);
    const tinyCell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.046, 10),
      earthMat({ color: 0x384366, metalness: 0.35 })
    );
    tinyCell.position.set(-0.024, 0.025, 0.056);
    const spinCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.011, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    spinCore.position.set(-0.024, 0.052, 0.056);
    g.add(tapeWrap, tinyCell, spinCore);

    // Subtle thin cyan charge filament flush along the STRAIGHT back spine (zero floating gap!)
    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.007, 0.36, 0.006),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    gauge.position.set(0, 0.235, 0.068);
    g.add(gauge);

    const rightHand = createDetailedChefHand('right');
    rightHand.position.set(0.01, -0.11, 0.11);
    const leftHand = createDetailedChefHand('left');
    leftHand.visible = false;
    g.add(rightHand, leftHand);

    return { group: g, gauge, parts: { leftHand, rightHand, spinCore } };
  },

  // =========================================================================
  // 2. BASIC EARTH PASTRY PIPING BAG (+ 1 tiny alien pressure-clip on tip!)
  // Clean iconic triangular translucent-white pastry bag brimming with bright
  // pink frosting + silver cone piping tip — angled cleanly so you see the
  // ENTIRE triangle silhouette from folded top cuff to silver piping tip!
  // =========================================================================
  createFrostingCannon(): WeaponRig {
    const g = new THREE.Group();

    const clearBagMat = earthMat({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.0,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
    });
    const whiteCuffMat = earthMat({ color: 0xf7f4ec, roughness: 0.65, metalness: 0.0, side: THREE.DoubleSide });
    const brightPinkFrosting = earthMat({
      color: 0xff6eb0,
      emissive: 0x991f56,
      emissiveIntensity: 0.22,
      roughness: 0.32,
      metalness: 0.0,
    });
    const brightSilver = earthMat({ color: 0xeef3f8, metalness: 0.35, roughness: 0.22 });
    const redElastic = earthMat({ color: 0xd93848, roughness: 0.5 });
    const ductTape = earthMat({ color: 0x9aa4b0, roughness: 0.55 });

    // === REMOVABLE CLEAN TRIANGULAR EARTH PASTRY PIPING BAG ===
    // Built along local -Z (tip at z = -0.34, wide folded cuff at z = +0.16)
    const magazine = new THREE.Group();
    magazine.position.set(0, 0, 0);

    const bagBody = new THREE.Group();

    // Inner Solid Bright Strawberry-Pink Frosting Cone (diegetic ammo gauge literally shrinks as bag empties!)
    const gauge = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.34, 18), brightPinkFrosting);
    gauge.rotation.x = -Math.PI / 2;
    gauge.position.set(0, 0, -0.14);
    bagBody.add(gauge);

    // Outer Translucent Clear/White Plastic Pastry Piping Bag Cone!
    const outerCone = new THREE.Mesh(new THREE.ConeGeometry(0.098, 0.38, 18, 1, true), clearBagMat);
    outerCone.rotation.x = -Math.PI / 2;
    outerCone.position.set(0, 0, -0.15);
    addInkOutline(outerCone, 1.025);
    bagBody.add(outerCone);

    // Classic Twisted Bag Tail & Flared White Cuff Behind the Red Rubber Band!
    const rubberBand = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.011, 8, 16), redElastic);
    rubberBand.position.set(0, 0, 0.045);
    const flaredCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.048, 0.11, 14, 1, true), whiteCuffMat);
    flaredCuff.rotation.x = Math.PI / 2;
    flaredCuff.position.set(0, 0, 0.1);
    addInkOutline(flaredCuff, 1.028);
    bagBody.add(rubberBand, flaredCuff);

    magazine.add(bagBody);
    g.add(magazine);

    // Classic Bright Silver Metal Star Piping Tip Cone clearly protruding at the front!
    const metalTip = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.13, 10), brightSilver);
    metalTip.rotation.x = -Math.PI / 2;
    metalTip.position.set(0, 0, -0.37);
    addInkOutline(metalTip, 1.035);
    // Cute swirl of bright pink buttercream right on the tip!
    const swirlDab = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), brightPinkFrosting);
    swirlDab.position.set(0, 0, -0.44);
    g.add(metalTip, swirlDab);

    // === TINY JURY-RIGGED ALIEN MOD: 1 small glowing cyan pressure-clip taped right behind the silver tip! ===
    const clipBand = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.024, 14), ductTape);
    clipBand.rotation.x = Math.PI / 2;
    clipBand.position.set(0, 0, -0.31);
    const bolt = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.026, 0.048),
      earthMat({ color: 0x2f3a5c, metalness: 0.3 })
    );
    bolt.position.set(-0.045, 0.018, -0.31);
    const tinyGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    tinyGlow.position.set(-0.045, 0.036, -0.31);
    g.add(clipBand, bolt, tinyGlow);

    // Clean Natural Two-Hand Pastry Decorating Hold (Right hand twists/pushes back, Left hand guides tip!)
    const rightHand = createDetailedChefHand('right');
    rightHand.position.set(0.04, -0.055, 0.09);
    rightHand.rotation.set(0.1, -0.2, -0.3);
    const leftHand = createDetailedChefHand('left');
    leftHand.position.set(-0.085, -0.05, -0.18);
    leftHand.rotation.set(0.05, 0.35, 0.35);
    g.add(rightHand, leftHand);

    return { group: g, gauge, parts: { leftHand, rightHand, magazine, bagBody, bolt } };
  },

  // =========================================================================
  // 3. BASIC EARTH KITCHEN BLOWTORCH (+ 1 tiny alien spark-ring on tip!)
  // Unmistakable everyday upright red & cream "KITCHEN TORCH" butane bottle
  // with a simple silver L-shaped burner pipe, black trigger & blue flame!
  // =========================================================================
  createCremeBruleeTorch(): WeaponRig {
    const g = new THREE.Group();

    const brightSilver = earthMat({ color: 0xebf1f7, metalness: 0.36, roughness: 0.22 });
    const brassMat = earthMat({ color: 0xf0be4d, metalness: 0.42, roughness: 0.25 });
    const matteBlack = earthMat({ color: 0x2f2e38, metalness: 0.08, roughness: 0.6 });
    const redPlastic = earthMat({ color: 0xde3535, roughness: 0.42 });

    // Classic Upright Red & Cream "KITCHEN TORCH" Butane Bottle (swaps on reload!)
    const magazine = new THREE.Group();
    magazine.position.set(0, -0.12, 0.0);
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.058, 0.24, 20),
      earthMat({ color: 0xffffff, map: getButaneTex(), roughness: 0.38, metalness: 0.1 })
    );
    bottle.rotation.y = Math.PI * 0.72;
    addInkOutline(bottle, 1.03);
    const bottleShoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.055, 0.042, 18), brightSilver);
    bottleShoulder.position.y = 0.14;
    const baseFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.072, 0.022, 18), matteBlack);
    baseFoot.position.y = -0.125;
    magazine.add(bottle, bottleShoulder, baseFoot);
    g.add(magazine);

    // Simple Black Culinary Torch Head Collar + Red Trigger + Side Knob
    const torchHead = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.064, 0.12), matteBlack);
    torchHead.position.set(0, 0.062, -0.015);
    addInkOutline(torchHead, 1.035);
    const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.046, 0.038), redPlastic);
    trigger.position.set(0, 0.015, -0.062);
    trigger.rotation.x = 0.25;
    g.add(torchHead, trigger);

    // Classic Simple Silver & Brass Horizontal Burner Pipe (iconic L-shape!)
    const burnerPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.24, 14), brightSilver);
    burnerPipe.rotation.x = Math.PI / 2;
    burnerPipe.position.set(0, 0.068, -0.17);
    addInkOutline(burnerPipe, 1.035);
    const brassNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.055, 14), brassMat);
    brassNozzle.rotation.x = Math.PI / 2;
    brassNozzle.position.set(0, 0.068, -0.31);
    addInkOutline(brassNozzle, 1.035);
    g.add(burnerPipe, brassNozzle);

    // Simple Black Side Flame-Adjust Dial
    const wheel = new THREE.Group();
    wheel.position.set(-0.044, 0.062, 0.0);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.02, 12), matteBlack);
    knob.rotation.z = Math.PI / 2;
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.007, 0.036), redPlastic);
    wheel.add(knob, mark);
    g.add(wheel);

    // === TINY JURY-RIGGED ALIEN MOD: 1 slim glowing cyan coil ring clipped onto the brass nozzle! ===
    const spinCore = new THREE.Group();
    spinCore.position.set(0, 0.068, -0.33);
    const alienRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.032, 0.0055, 8, 16),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    spinCore.add(alienRing);
    g.add(spinCore);

    // Tiny fuel indicator LED bar on top of torch head
    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.01, 0.095),
      new THREE.MeshBasicMaterial({ color: 0xffae2b })
    );
    gauge.position.set(0, 0.098, -0.015);
    g.add(gauge);

    // Clean Bright Blue-Core Kitchen Blowtorch Flame!
    const flame = new THREE.Group();
    const outerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.03, 0.2, 12),
      new THREE.MeshBasicMaterial({ color: 0xff9429, transparent: true, opacity: 0.65 })
    );
    outerFlame.rotation.x = -Math.PI / 2;
    outerFlame.position.z = -0.09;
    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.017, 0.14, 12),
      new THREE.MeshBasicMaterial({ color: 0x3ef3ff, transparent: true, opacity: 0.96 })
    );
    innerFlame.rotation.x = -Math.PI / 2;
    innerFlame.position.z = -0.05;
    flame.add(outerFlame, innerFlame);
    flame.position.set(0, 0.068, -0.35);
    g.add(flame);

    const rightHand = createDetailedChefHand('right');
    rightHand.position.set(0.02, -0.08, 0.09);
    const leftHand = createDetailedChefHand('left');
    leftHand.visible = false;
    g.add(rightHand, leftHand);

    return { group: g, gauge, parts: { leftHand, rightHand, magazine, spinCore, wheel, flame } };
  },

  // =========================================================================
  // 4. BASIC EARTH BAKERY FLOUR SIFTER (+ 1 tiny duct-taped alien blast-chip!)
  // Held UPRIGHT-TILTED like a real Earth stainless-steel kitchen flour sifter!
  // You immediately see the bright silver "FLOUR / 1-2-3 CUP" mug cup, the
  // fluffy white mound of flour inside the open top, the simple silver side
  // loop handle, the red wooden crank on the side, and ONE tiny glowing cyan
  // alien blast-chip duct-taped to the front lip!
  // =========================================================================
  createFlourShotgun(): WeaponRig {
    const g = new THREE.Group();

    const sifterCupMat = earthMat({
      color: 0xffffff,
      map: getSifterTex(),
      metalness: 0.28,
      roughness: 0.28,
      side: THREE.DoubleSide,
    });
    const brightSilver = earthMat({ color: 0xeef3f8, metalness: 0.35, roughness: 0.22 });
    const whiteFlourMat = earthMat({ color: 0xfbf8f0, roughness: 0.95, metalness: 0.0 });
    const redWoodMat = earthMat({ color: 0xd6323e, roughness: 0.42, metalness: 0.05 });
    const ductTape = earthMat({ color: 0x9aa4b0, roughness: 0.55 });

    // === 95% AUTHENTIC UPRIGHT EARTH KITCHEN FLOUR SIFTER MUG ===
    // Stands upright tilted slightly toward player so you clearly see BOTH the bright silver
    // "FLOUR / 1-2-3 CUP" label AND the fluffy white flour mound + sifter wires inside the top!
    const sifterTilt = new THREE.Group();
    sifterTilt.rotation.x = 0.26;
    sifterTilt.position.set(0, -0.04, -0.14);

    // Bright Silver 3-Cup Stainless Sifter Cup
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.25, 24, 1, true), sifterCupMat);
    cup.rotation.y = Math.PI * 1.18; // Center bold "FLOUR / 1-2-3 CUP" dead-center facing camera!
    addInkOutline(cup, 1.024);
    sifterTilt.add(cup);

    // Rolled Top & Bottom Silver Rims
    for (const ry of [0.125, -0.125]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(ry > 0 ? 0.115 : 0.105, 0.0085, 8, 24), brightSilver);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = ry;
      sifterTilt.add(rim);
    }

    // Fluffy White Mound of Pastry Flour clearly visible inside the open sifter top!
    const flourMound = new THREE.Mesh(new THREE.SphereGeometry(0.102, 16, 12), whiteFlourMat);
    flourMound.scale.set(1.0, 0.48, 1.0);
    flourMound.position.y = 0.082;
    sifterTilt.add(flourMound);

    // Internal Criss-Cross Sifter Wire Mesh & Spinning Agitator peeking through bottom/top
    const agitator = new THREE.Group();
    agitator.position.y = 0.11;
    for (let i = 0; i < 2; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.008, 0.008), brightSilver);
      bar.rotation.y = (i * Math.PI) / 2;
      agitator.add(bar);
    }
    sifterTilt.add(agitator);

    // Classic Simple Silver D-Loop Sifter Handle on the Right/Rear Side (held by Right Hand!)
    const dHandle = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.014, 8, 16, Math.PI), brightSilver);
    dHandle.rotation.y = Math.PI / 2;
    dHandle.rotation.z = -Math.PI / 2;
    dHandle.position.set(0.01, -0.01, 0.11);
    addInkOutline(dHandle, 1.04);
    sifterTilt.add(dHandle);

    // Classic Rotary Side Hand-Crank with Painted Red Wooden Knob sticking cleanly out the LEFT side!
    const crank = new THREE.Group();
    crank.position.set(-0.116, 0.02, 0);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.036, 8), brightSilver);
    shaft.rotation.z = Math.PI / 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.085, 0.012), brightSilver);
    arm.position.set(-0.02, 0.038, 0);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.056, 12), redWoodMat);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(-0.05, 0.078, 0);
    addInkOutline(knob, 1.04);
    crank.add(shaft, arm, knob);
    sifterTilt.add(crank);

    // === TINY JURY-RIGGED ALIEN MOD: 1 compact alien pulse-chip duct-taped to the front lip! ===
    const tapeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.03, 0.016), ductTape);
    tapeStrip.position.set(0, 0.075, -0.116);
    const alienChip = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.042, 0.024),
      earthMat({ color: 0x2d3556, metalness: 0.35 })
    );
    alienChip.position.set(0, 0.075, -0.125);
    const chipGlow = new THREE.Mesh(
      new THREE.TorusGeometry(0.026, 0.0055, 6, 14),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    chipGlow.position.set(0, 0.075, -0.138);
    sifterTilt.add(tapeStrip, alienChip, chipGlow);

    // Tiny Diegetic Flour-Charge LED strip on the rear lip facing the chef
    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.014, 0.012),
      new THREE.MeshBasicMaterial({ color: 0xfff3d6 })
    );
    gauge.position.set(0, 0.09, 0.116);
    sifterTilt.add(gauge);

    g.add(sifterTilt);

    // Classic Paper "ALL-PURPOSE FLOUR" Bag (appears above the sifter & pours fresh white flour on reload!)
    const magazine = new THREE.Group();
    const sackBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.115, 0.15, 0.075),
      earthMat({ color: 0xffffff, map: getFlourSackTex(), roughness: 0.85, metalness: 0.0 })
    );
    addInkOutline(sackBody, 1.035);
    const sackTop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.026, 0.032), redWoodMat);
    sackTop.position.y = 0.084;
    magazine.add(sackBody, sackTop);
    magazine.position.set(-0.08, 0.3, -0.14);
    magazine.visible = false;
    g.add(magazine);

    const rightHand = createDetailedChefHand('right');
    rightHand.position.set(0.02, -0.05, 0.06);
    const leftHand = createDetailedChefHand('left');
    leftHand.visible = false; // appears to pour the flour bag & spin the red crank on reload!
    g.add(rightHand, leftHand);

    return {
      group: g,
      gauge,
      parts: { leftHand, rightHand, magazine, flourMound, crank, agitator },
    };
  },
};
