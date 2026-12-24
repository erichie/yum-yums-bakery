import * as THREE from 'three';
import { createStylizedMaterial, addInkOutline, ProceduralTextures } from '../engine/SpiderVerseShader';

export interface WeaponRigParts {
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  magazine?: THREE.Object3D;
  bagBody?: THREE.Object3D;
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

function makePipingBagClothTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f6ebd6';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#f09db9';
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 0, 12, 256);
  }
  ctx.strokeStyle = 'rgba(120, 92, 72, 0.14)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y < 256; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = '#c45478';
  ctx.setLineDash([8, 5]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSifterCupTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 512, 0);
  g.addColorStop(0, '#c8d3de');
  g.addColorStop(0.28, '#eef5fc');
  g.addColorStop(0.55, '#b6c3d0');
  g.addColorStop(0.82, '#e6eef7');
  g.addColorStop(1, '#c8d3de');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = 'rgba(60, 76, 96, 0.14)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y < 256; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  ctx.strokeStyle = '#2a3545';
  ctx.fillStyle = '#1b2430';
  ctx.font = 'bold 22px sans-serif';
  const marks = [
    { y: 74, label: '3 CUP' },
    { y: 136, label: '2 CUP' },
    { y: 198, label: '1 CUP' },
  ];
  for (const m of marks) {
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(20, m.y);
    ctx.lineTo(492, m.y);
    ctx.stroke();
    ctx.fillText(m.label, 38, m.y - 8);
    ctx.fillText(m.label, 210, m.y - 8);
    ctx.fillText(m.label, 380, m.y - 8);
  }

  ctx.fillStyle = '#a82638';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText("YUM YUM'S SIFTER", 120, 40);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.offset.x = 0.22;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeButaneLabelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c8342b';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#faf0da';
  ctx.fillRect(0, 56, 512, 144);
  // Repeat label twice around cylinder so it is ALWAYS readable from any rotation!
  for (const cx of [128, 384]) {
    ctx.fillStyle = '#1b1724';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CHEF', cx, 106);
    ctx.fillStyle = '#c8342b';
    ctx.font = 'bold 38px sans-serif';
    ctx.fillText('BUTANE', cx, 148);
    ctx.fillStyle = '#3b3347';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('CULINARY FUEL', cx, 182);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.offset.x = 0.22;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFlourBagTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f2e3c2';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#cc333f';
  ctx.fillRect(0, 22, 256, 32);
  ctx.fillRect(0, 202, 256, 24);
  ctx.strokeStyle = '#3a2b24';
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 64, 232, 128);
  ctx.fillStyle = '#241c2c';
  ctx.font = 'bold 32px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('PASTRY', 128, 112);
  ctx.fillStyle = '#cc333f';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.fillText('FLOUR', 128, 158);
  ctx.fillStyle = '#4f3f36';
  ctx.font = 'bold 16px monospace';
  ctx.fillText("YUM YUM'S FINE", 128, 182);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeDialTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff6e0';
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#221c2e';
  ctx.lineWidth = 6;
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i >= 8 ? '#e63946' : '#221c2e';
    ctx.lineWidth = i % 2 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40);
    ctx.lineTo(64 + Math.cos(a) * 53, 64 + Math.sin(a) * 53);
    ctx.stroke();
  }
  ctx.fillStyle = '#221c2e';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PSI', 64, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let texPipingCloth: THREE.CanvasTexture | null = null;
let texSifterCup: THREE.CanvasTexture | null = null;
let texButaneLabel: THREE.CanvasTexture | null = null;
let texFlourBag: THREE.CanvasTexture | null = null;
let texDial: THREE.CanvasTexture | null = null;

function getPipingClothTex() {
  return (texPipingCloth ??= makePipingBagClothTexture());
}
function getSifterCupTex() {
  return (texSifterCup ??= makeSifterCupTexture());
}
function getButaneLabelTex() {
  return (texButaneLabel ??= makeButaneLabelTexture());
}
function getFlourBagTex() {
  return (texFlourBag ??= makeFlourBagTexture());
}
function getDialTex() {
  return (texDial ??= makeDialTexture());
}

export function createDetailedChefHand(side: 'left' | 'right'): THREE.Group {
  const g = new THREE.Group();
  const s = side === 'right' ? 1 : -1;

  const jacketMat = createStylizedMaterial({ color: 0xf2ece0, roughness: 0.7, rimColor: 0xffd29d, rimStrength: 0.25 });
  const redPipingMat = createStylizedMaterial({ color: 0xc92c3e, roughness: 0.45 });
  const skinMat = createStylizedMaterial({ color: 0xe0a27d, roughness: 0.54, rimColor: 0xffd2a6, rimStrength: 0.28 });
  const brassMat = createStylizedMaterial({ color: 0xf4be47, metalness: 0.85, roughness: 0.22 });

  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.066, 0.28, 14), jacketMat);
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.set(0, -0.015, 0.19);
  addInkOutline(sleeve, 1.04);
  g.add(sleeve);

  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.058, 0.055, 14), jacketMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(0, -0.015, 0.065);
  addInkOutline(cuff, 1.04);
  const piping = new THREE.Mesh(new THREE.TorusGeometry(0.059, 0.007, 8, 16), redPipingMat);
  piping.position.set(0, -0.015, 0.038);
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 8), brassMat);
  button.position.set(s * 0.056, 0.008, 0.065);
  g.add(cuff, piping, button);

  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.044, 0.048, 12), skinMat);
  wrist.rotation.x = Math.PI / 2;
  wrist.position.set(0, -0.015, 0.02);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.058, 0.092), skinMat);
  palm.position.set(0, -0.014, -0.032);
  addInkOutline(palm, 1.05);
  g.add(wrist, palm);

  for (let i = 0; i < 4; i++) {
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0115, 0.038, 4, 8), skinMat);
    finger.position.set(-0.026 + i * 0.018, -0.024, -0.084);
    finger.rotation.x = 0.62;
    g.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0135, 0.04, 4, 8), skinMat);
  thumb.position.set(-s * 0.044, 0.016, -0.044);
  thumb.rotation.set(0.35, 0, s * 0.65);
  g.add(thumb);

  return g;
}

export const WeaponModels = {
  // =========================================================================
  // 1. CHEF'S KNIFE (ARC-CLIP)
  // Framed diagonally in a crisp 3/4 chef-ready stance showing the full curved
  // Damascus blade face, 6 granton dimples, rosewood handle + 3 brass rivets,
  // forged bolster, and small hose-clamped alien arc-battery!
  // =========================================================================
  createChefKnifeSword(): WeaponRig {
    const g = new THREE.Group();

    const steelMat = createStylizedMaterial({
      map: ProceduralTextures.damascusSteel(),
      metalness: 0.9,
      roughness: 0.16,
      rimColor: 0xfff5e0,
      rimStrength: 0.42,
    });
    const rosewoodMat = createStylizedMaterial({
      map: ProceduralTextures.woodCounter(1, 1),
      color: 0x7a3d28,
      roughness: 0.48,
      rimColor: 0xffd099,
      rimStrength: 0.35,
    });
    const brassMat = createStylizedMaterial({ color: 0xf4be47, metalness: 0.88, roughness: 0.2 });
    const clampMat = createStylizedMaterial({ color: 0x8692a6, metalness: 0.85, roughness: 0.25 });
    const alienPodMat = createStylizedMaterial({ color: 0x262b4a, metalness: 0.65, roughness: 0.3, rimColor: 0x2cf4e6 });

    // Contoured Western Rosewood Handle + Full Steel Tang + 3 Flush Brass Rivets
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.19, 0.056), rosewoodMat);
    handle.position.set(0, -0.105, 0.068);
    addInkOutline(handle, 1.04);
    g.add(handle);

    const tang = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.193, 0.06), steelMat);
    tang.position.set(0, -0.105, 0.068);
    g.add(tang);

    for (let i = 0; i < 3; i++) {
      const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.044, 10), brassMat);
      rivet.rotation.z = Math.PI / 2;
      rivet.position.set(0, -0.155 + i * 0.048, 0.068);
      g.add(rivet);
    }

    // Forged Stainless Bolster
    const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.036, 0.088), steelMat);
    bolster.position.set(0, 0.005, 0.048);
    addInkOutline(bolster, 1.04);
    g.add(bolster);

    // Classic 8-Inch Forged Chef's Knife Blade (ExtrudeGeometry)
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.lineTo(0.116, 0.008);
    bladeShape.quadraticCurveTo(0.11, 0.3, 0.018, 0.49);
    bladeShape.lineTo(0.0, 0.515);
    bladeShape.lineTo(-0.006, 0.0);

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.009,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
    });
    bladeGeo.center();
    const blade = new THREE.Mesh(bladeGeo, steelMat);
    blade.rotation.y = Math.PI / 2;
    blade.position.set(0, 0.27, 0.012);
    blade.rotation.z = 0.03;
    addInkOutline(blade, 1.028);
    g.add(blade);

    // 6 Granton Air-Pocket Dimples clearly visible on the broad steel blade face!
    const dimpleMat = createStylizedMaterial({ color: 0x5c687a, metalness: 0.85, roughness: 0.35 });
    for (let i = 0; i < 6; i++) {
      const dimple = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.017, 8), dimpleMat);
      dimple.rotation.z = Math.PI / 2;
      dimple.scale.set(1, 1, 1.6);
      dimple.position.set(0, 0.095 + i * 0.062, -0.01 + i * 0.004);
      g.add(dimple);
    }

    // Small Hose-Clamped Alien Micro-Battery at Blade Heel + Single Thin Edge Filament
    const alienPod = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.065, 0.042), alienPodMat);
    alienPod.position.set(-0.016, 0.052, 0.064);
    addInkOutline(alienPod, 1.05);
    g.add(alienPod);

    for (const cy of [0.032, 0.07]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.01, 0.056), clampMat);
      band.position.set(-0.008, cy, 0.056);
      g.add(band);
    }

    const spinCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.016, 0),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    spinCore.position.set(-0.036, 0.052, 0.064);
    g.add(spinCore);

    const wireCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.02, 0.072, 0.064),
      new THREE.Vector3(-0.02, 0.22, 0.062),
      new THREE.Vector3(-0.012, 0.39, 0.05),
      new THREE.Vector3(-0.004, 0.495, 0.022),
    ]);
    const wire = new THREE.Mesh(
      new THREE.TubeGeometry(wireCurve, 14, 0.004, 6, false),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    g.add(wire);

    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.42, 0.007),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    gauge.position.set(0, 0.255, -0.05);
    g.add(gauge);

    const rightHand = createDetailedChefHand('right');
    rightHand.position.set(0.01, -0.115, 0.12);
    // Keep left hand neatly out of sight in knife idle (no detached hand peeking!)
    const leftHand = createDetailedChefHand('left');
    leftHand.visible = false;
    g.add(rightHand, leftHand);

    return { group: g, gauge, parts: { leftHand, rightHand, spinCore } };
  },

  // =========================================================================
  // 2. PASTRY PIPING BAG (CRYO-MOD)
  // Slimmer, sculpted striped cloth piping bag angled 3/4 so the fluted
  // Stainless Star-Tip #1M + pink buttercream dab + white coupler + brass PSI
  // dial are ALL clearly visible! Right Hand holds the coupler collar brace
  // so zero parts ever float mid-air during bag-swap reloads!
  // =========================================================================
  createFrostingCannon(): WeaponRig {
    const g = new THREE.Group();

    const steelMat = createStylizedMaterial({
      map: ProceduralTextures.damascusSteel(),
      metalness: 0.9,
      roughness: 0.16,
      rimColor: 0xfff5e0,
      rimStrength: 0.45,
    });
    const plasticCouplerMat = createStylizedMaterial({ color: 0xf6f1e6, roughness: 0.4, rimColor: 0xff8fbd });
    const clothBagMat = createStylizedMaterial({
      map: getPipingClothTex(),
      roughness: 0.85,
      metalness: 0.02,
      rimColor: 0xffa6ca,
      rimStrength: 0.25,
    });
    const brassMat = createStylizedMaterial({ color: 0xf0ba48, metalness: 0.88, roughness: 0.22 });
    const alienPodMat = createStylizedMaterial({ color: 0x252c4a, metalness: 0.7, roughness: 0.28, rimColor: 0x2cf4e6 });
    const icingMat = createStylizedMaterial({
      color: 0xff5da2,
      emissive: 0xb81f62,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      rimColor: 0xffffff,
    });

    // === FRONT COUPLER & STAR-TIP #1M ASSEMBLY (held steady by a stainless pistol-brace handle!) ===
    const tipPts = [
      new THREE.Vector2(0.052, 0),
      new THREE.Vector2(0.044, 0.045),
      new THREE.Vector2(0.024, 0.175),
      new THREE.Vector2(0.017, 0.245),
      new THREE.Vector2(0.028, 0.27),
    ];
    const nozzle = new THREE.Mesh(new THREE.LatheGeometry(tipPts, 10), steelMat);
    nozzle.rotation.x = -Math.PI / 2;
    nozzle.position.set(0, 0.05, -0.35);
    addInkOutline(nozzle, 1.04);
    g.add(nozzle);

    // Glossy Pink Buttercream Swirl Dab peeking cleanly out of the stainless star tip!
    const tipDab = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.068, 10), icingMat);
    tipDab.rotation.x = -Math.PI / 2;
    tipDab.position.set(0, 0.05, -0.64);
    addInkOutline(tipDab, 1.05);
    g.add(tipDab);

    // White Threaded Plastic Pastry Coupler Nut
    const coupler = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.054, 0.075, 16), plasticCouplerMat);
    coupler.rotation.x = Math.PI / 2;
    coupler.position.set(0, 0.05, -0.32);
    addInkOutline(coupler, 1.04);
    g.add(coupler);

    // Stainless Baker's Ergonomic Under-Brace linking Coupler to Right-Hand Grip (nothing ever floats on reload!)
    const braceRail = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.02, 0.36), steelMat);
    braceRail.position.set(0, -0.055, -0.14);
    const couplerStrut = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.095, 0.026), steelMat);
    couplerStrut.position.set(0, -0.005, -0.32);
    const oakHandle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.028, 0.14, 12),
      createStylizedMaterial({ color: 0x7d4128, roughness: 0.55 })
    );
    oakHandle.position.set(0, -0.11, 0.02);
    oakHandle.rotation.x = 0.22;
    addInkOutline(oakHandle, 1.04);
    g.add(braceRail, couplerStrut, oakHandle);

    // === REMOVABLE PUFFY STRIPED CLOTH PASTRY PIPING BAG ===
    const magazine = new THREE.Group();
    magazine.position.set(0, 0.05, -0.29);

    const bagBody = new THREE.Group();
    // Sleeker plump baker's cloth piping cone so nozzle & coupler are super visible out front!
    const bagPts = [
      new THREE.Vector2(0.052, 0.0),
      new THREE.Vector2(0.082, 0.08),
      new THREE.Vector2(0.104, 0.18),
      new THREE.Vector2(0.102, 0.28),
      new THREE.Vector2(0.078, 0.37),
      new THREE.Vector2(0.036, 0.44),
      new THREE.Vector2(0.058, 0.5),
      new THREE.Vector2(0.052, 0.51),
    ];
    const bagMesh = new THREE.Mesh(new THREE.LatheGeometry(bagPts, 20), clothBagMat);
    bagMesh.rotation.x = Math.PI / 2;
    addInkOutline(bagMesh, 1.03);
    bagBody.add(bagMesh);

    // Silicone Bag-Tie Ring
    const tieClip = new THREE.Mesh(new THREE.TorusGeometry(0.039, 0.01, 8, 16), icingMat);
    tieClip.position.z = 0.435;
    bagBody.add(tieClip);

    // Flush Curved Diegetic Buttercream Fill-Level Strip inlaid sleekly along the bag seam!
    const gauge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.24, 10),
      new THREE.MeshStandardMaterial({
        color: 0xff5da2,
        emissive: 0xd62474,
        emissiveIntensity: 0.72,
        roughness: 0.25,
      })
    );
    gauge.rotation.x = Math.PI / 2;
    gauge.position.set(-0.035, 0.092, 0.21);
    bagBody.add(gauge);

    magazine.add(bagBody);
    g.add(magazine);

    // === 10% SMALL JURY-RIGGED ALIEN TECH: Compact Cryo-CO2 Pod + Tiny Analog Brass PSI Dial ===
    const cryoPod = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.12, 12), alienPodMat);
    cryoPod.rotation.x = Math.PI / 2;
    cryoPod.position.set(-0.078, 0.05, -0.33);
    addInkOutline(cryoPod, 1.05);
    const cryoGlowRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.029, 0.0055, 6, 14),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    cryoGlowRing.position.set(-0.078, 0.05, -0.37);
    const podClamp = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.02, 0.03), steelMat);
    podClamp.position.set(-0.054, 0.05, -0.33);
    g.add(cryoPod, cryoGlowRing, podClamp);

    const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.02, 0.042), brassMat);
    bolt.position.set(-0.098, 0.075, -0.32);
    g.add(bolt);

    const dialHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.015, 16), brassMat);
    dialHousing.rotation.x = Math.PI / 2;
    dialHousing.position.set(-0.078, 0.1, -0.29);
    const dialFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.024, 16),
      new THREE.MeshBasicMaterial({ map: getDialTex() })
    );
    dialFace.position.set(-0.078, 0.1, -0.28);
    const needle = new THREE.Group();
    needle.position.set(-0.078, 0.1, -0.278);
    const needleBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.0035, 0.019, 0.003),
      new THREE.MeshBasicMaterial({ color: 0xe63946 })
    );
    needleBar.position.y = 0.007;
    needle.add(needleBar);
    g.add(dialHousing, dialFace, needle);

    // Right Hand grips the solid wooden brace handle; Left Hand cradles & squeezes the cloth bag!
    const rightHand = createDetailedChefHand('right');
    rightHand.position.set(0.01, -0.1, 0.07);
    const leftHand = createDetailedChefHand('left');
    leftHand.position.set(-0.092, -0.02, -0.11);
    leftHand.rotation.set(0.1, 0.25, 0.45);
    g.add(rightHand, leftHand);

    return { group: g, gauge, parts: { leftHand, rightHand, magazine, bagBody, bolt, needle } };
  },

  // =========================================================================
  // 3. CRÈME BRÛLÉE TORCH (LENS-MOD)
  // Authentic Brushed-Copper & Matte-Charcoal Kitchen Blowtorch with clearly
  // readable red-and-cream "CHEF BUTANE" canister, glowing flame jet on fire,
  // red piezo lever, black dial, and small alien focusing crystal collar!
  // =========================================================================
  createCremeBruleeTorch(): WeaponRig {
    const g = new THREE.Group();

    const copperMat = createStylizedMaterial({
      color: 0xe07b42,
      metalness: 0.85,
      roughness: 0.2,
      rimColor: 0xffd599,
      rimStrength: 0.48,
    });
    const charcoalMat = createStylizedMaterial({
      color: 0x30303b,
      roughness: 0.58,
      metalness: 0.22,
      rimColor: 0xffae2b,
      rimStrength: 0.32,
    });
    const steelMat = createStylizedMaterial({
      map: ProceduralTextures.damascusSteel(),
      metalness: 0.9,
      roughness: 0.18,
    });
    const brassMat = createStylizedMaterial({ color: 0xf4be47, metalness: 0.88, roughness: 0.2 });
    const redTriggerMat = createStylizedMaterial({ color: 0xe63240, roughness: 0.38 });

    // Brushed-Copper Upper Torch Collar & Grip Shell
    const bodyOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.058, 0.14, 18), charcoalMat);
    bodyOuter.position.set(0, -0.015, 0.02);
    addInkOutline(bodyOuter, 1.035);
    g.add(bodyOuter);

    const copperCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.056, 0.068, 18), copperMat);
    copperCollar.position.set(0, 0.062, 0.02);
    addInkOutline(copperCollar, 1.04);
    g.add(copperCollar);

    // Removable Red-and-Cream "CHEF BUTANE" Refill Canister (clearly visible even in idle & reload!)
    const magazine = new THREE.Group();
    magazine.position.set(0, -0.155, 0.02);
    const butaneCan = new THREE.Mesh(
      new THREE.CylinderGeometry(0.053, 0.055, 0.185, 20),
      createStylizedMaterial({ map: getButaneLabelTex(), roughness: 0.34, metalness: 0.2, rimColor: 0xffe4b8 })
    );
    butaneCan.rotation.y = Math.PI * 0.65; // Face "CHEF BUTANE" text straight toward the camera!
    addInkOutline(butaneCan, 1.04);
    const standFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.078, 0.02, 18), charcoalMat);
    standFoot.position.y = -0.1;
    addInkOutline(standFoot, 1.04);
    magazine.add(butaneCan, standFoot);
    g.add(magazine);

    // Red Piezo Ignition Lever
    const piezoTrigger = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.052, 0.044), redTriggerMat);
    piezoTrigger.position.set(0, 0.045, -0.055);
    piezoTrigger.rotation.x = 0.25;
    g.add(piezoTrigger);

    // Kitchen Burner Head + Stainless Neck + Brass Burner Nozzle
    const headBase = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.07, 0.14), charcoalMat);
    headBase.position.set(0, 0.118, -0.01);
    addInkOutline(headBase, 1.04);
    g.add(headBase);

    const burnerTube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.28, 16), steelMat);
    burnerTube.rotation.x = Math.PI / 2;
    burnerTube.position.set(0, 0.118, -0.19);
    addInkOutline(burnerTube, 1.04);
    g.add(burnerTube);

    const brassTip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.034, 0.068, 16), brassMat);
    brassTip.rotation.x = Math.PI / 2;
    brassTip.position.set(0, 0.118, -0.35);
    addInkOutline(brassTip, 1.04);
    g.add(brassTip);

    // Side Knurled Culinary Flame-Adjust Dial
    const wheel = new THREE.Group();
    wheel.position.set(-0.052, 0.118, 0.015);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.022, 12), charcoalMat);
    knob.rotation.z = Math.PI / 2;
    const knobDot = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.008, 0.044), redTriggerMat);
    wheel.add(knob, knobDot);
    g.add(wheel);

    // Small 10% Alien Augmentation: Compact Focusing Crystal Collar clipped to Brass Tip!
    const spinCore = new THREE.Group();
    spinCore.position.set(0, 0.118, -0.39);
    const lensRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.044, 0.0065, 8, 18),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    spinCore.add(lensRing);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const prong = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.055), brassMat);
      prong.position.set(Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.015);
      spinCore.add(prong);
    }
    g.add(spinCore);

    // Small Diegetic Fuel Strip on Torch Top
    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.012, 0.14),
      new THREE.MeshBasicMaterial({ color: 0xffae2b })
    );
    gauge.position.set(0, 0.158, -0.02);
    g.add(gauge);

    // Vibrant Blue-Core + Caramel-Gold Kitchen Torch Flame (flares 2.6x long when firing!)
    const flame = new THREE.Group();
    const outerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.036, 0.24, 12),
      new THREE.MeshBasicMaterial({ color: 0xff8c1a, transparent: true, opacity: 0.65 })
    );
    outerFlame.rotation.x = -Math.PI / 2;
    outerFlame.position.z = -0.1;
    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.022, 0.18, 12),
      new THREE.MeshBasicMaterial({ color: 0x3ef3ff, transparent: true, opacity: 0.96 })
    );
    innerFlame.rotation.x = -Math.PI / 2;
    innerFlame.position.z = -0.06;
    flame.add(outerFlame, innerFlame);
    flame.position.set(0, 0.118, -0.4);
    g.add(flame);

    const rightHand = createDetailedChefHand('right');
    rightHand.position.set(0.01, -0.06, 0.11);
    const leftHand = createDetailedChefHand('left');
    leftHand.visible = false; // only appears during butane canister reload!
    g.add(rightHand, leftHand);

    return { group: g, gauge, parts: { leftHand, rightHand, magazine, spinCore, wheel, flame } };
  },

  // =========================================================================
  // 4. FLOUR SIFTER (PULSE-MOD)
  // Angled 3/4 so you clearly see the 1/2/3 CUP graduated stainless cup,
  // side red-knobbed rotary crank, strapped maple wooden rolling pin, recessed
  // machined rear backplate, compact alien pulse-ring on the rim, AND a true
  // sculpted folded-top cream & red "PASTRY FLOUR" paper sack on reload!
  // =========================================================================
  createFlourShotgun(): WeaponRig {
    const g = new THREE.Group();

    const sifterSteelMat = createStylizedMaterial({
      map: getSifterCupTex(),
      metalness: 0.85,
      roughness: 0.22,
      rimColor: 0xfff5e0,
      rimStrength: 0.48,
      side: THREE.DoubleSide,
    });
    const chromeMat = createStylizedMaterial({
      map: ProceduralTextures.damascusSteel(),
      metalness: 0.92,
      roughness: 0.15,
    });
    const mapleMat = createStylizedMaterial({
      map: ProceduralTextures.woodCounter(1, 1),
      color: 0xd99b5e,
      roughness: 0.48,
      rimColor: 0xffd29d,
      rimStrength: 0.32,
    });
    const redWoodMat = createStylizedMaterial({ color: 0xd12e40, roughness: 0.4, rimColor: 0xfff3d6 });
    const brassMat = createStylizedMaterial({ color: 0xf4be47, metalness: 0.88, roughness: 0.2 });

    // Graduated 3-Cup Stainless Bakery Flour Sifter Cup (100% concentric with rims & mesh!)
    const sifterCup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.114, 0.108, 0.34, 24, 1, true),
      sifterSteelMat
    );
    sifterCup.rotation.x = Math.PI / 2;
    sifterCup.position.set(0, 0.055, -0.22);
    addInkOutline(sifterCup, 1.028);
    g.add(sifterCup);

    for (const zr of [-0.39, -0.05]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.01, 8, 24), chromeMat);
      rim.position.set(0, 0.055, zr);
      g.add(rim);
    }

    // Recessed Machined Rear Cup Backplate with Concentric Stamped Rings & Central Agitator Axle Hub (NOT a blank disc!)
    const backCap = new THREE.Mesh(new THREE.CircleGeometry(0.108, 20), chromeMat);
    backCap.position.set(0, 0.055, -0.065);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.008, 8, 20), brassMat);
    innerRing.position.set(0, 0.055, -0.062);
    const centerHub = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.024, 12), redWoodMat);
    centerHub.rotation.x = Math.PI / 2;
    centerHub.position.set(0, 0.055, -0.058);
    g.add(backCap, innerRing, centerHub);

    // Criss-Cross Stainless Wire Mesh Screen + Rotating Internal Wire Agitator Blades!
    const meshGroup = new THREE.Group();
    meshGroup.position.set(0, 0.055, -0.37);
    for (let i = -3; i <= 3; i++) {
      const offset = i * 0.028;
      const halfLen = Math.sqrt(Math.max(0.001, 0.108 * 0.108 - offset * offset)) * 2;
      const hWire = new THREE.Mesh(new THREE.BoxGeometry(halfLen, 0.004, 0.004), chromeMat);
      hWire.position.y = offset;
      const vWire = new THREE.Mesh(new THREE.BoxGeometry(0.004, halfLen, 0.004), chromeMat);
      vWire.position.x = offset;
      meshGroup.add(hWire, vWire);
    }
    g.add(meshGroup);

    const agitator = new THREE.Group();
    agitator.position.set(0, 0.055, -0.355);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.012, 0.008), chromeMat);
      blade.rotation.z = (b / 3) * Math.PI;
      agitator.add(blade);
    }
    g.add(agitator);

    // Stainless Bakery Sifter Squeeze-Grip Handle
    const handleLoop = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.014, 8, 16, Math.PI * 1.15), chromeMat);
    handleLoop.rotation.y = Math.PI / 2;
    handleLoop.rotation.z = -Math.PI * 0.65;
    handleLoop.position.set(0, -0.045, 0.01);
    addInkOutline(handleLoop, 1.05);
    g.add(handleLoop);

    // Hinged Top Tin Flour-Fill Hatch Lid
    const hopperLid = new THREE.Group();
    hopperLid.position.set(0, 0.172, -0.1);
    const lidPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.016, 16), chromeMat);
    lidPlate.position.set(0, 0, -0.075);
    addInkOutline(lidPlate, 1.04);
    const lidKnob = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), redWoodMat);
    lidKnob.position.set(0, 0.018, -0.075);
    hopperLid.add(lidPlate, lidKnob);
    g.add(hopperLid);

    // SCULPTED FOLDED PAPER "PASTRY FLOUR" SACK (pours cleanly ABOVE the open hatch during reload!)
    const magazine = new THREE.Group();
    const sackMat = createStylizedMaterial({ map: getFlourBagTex(), roughness: 0.85, rimColor: 0xffd29d });
    const sackBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.072), sackMat);
    addInkOutline(sackBody, 1.04);
    // Folded-over crimped top paper lip
    const foldedTop = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.028, 0.032), redWoodMat);
    foldedTop.position.set(0, 0.08, 0);
    magazine.add(sackBody, foldedTop);
    magazine.position.set(-0.04, 0.38, -0.18);
    magazine.visible = false;
    g.add(magazine);

    // Classic Side Rotary Hand-Crank with Painted Red Wooden Knob — placed on LEFT side so it's 100% visible in 3/4 view!
    const crank = new THREE.Group();
    crank.position.set(-0.118, 0.055, -0.22);
    const crankShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 8), chromeMat);
    crankShaft.rotation.z = Math.PI / 2;
    const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.082, 0.014), chromeMat);
    crankArm.position.set(-0.016, 0.036, 0);
    const crankKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.05, 12), redWoodMat);
    crankKnob.rotation.z = Math.PI / 2;
    crankKnob.position.set(-0.042, 0.072, 0);
    addInkOutline(crankKnob, 1.05);
    crank.add(crankShaft, crankArm, crankKnob);
    g.add(crank);

    // Strapped Turned-Maple Wooden Rolling Pin Pump Foregrip!
    const pump = new THREE.Group();
    pump.position.set(0, -0.088, -0.24);
    const pinBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.21, 16), mapleMat);
    pinBarrel.rotation.x = Math.PI / 2;
    addInkOutline(pinBarrel, 1.04);
    pump.add(pinBarrel);
    for (const pz of [-0.14, 0.14]) {
      const redHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.068, 12), redWoodMat);
      redHandle.rotation.x = Math.PI / 2;
      redHandle.position.z = pz;
      addInkOutline(redHandle, 1.05);
      pump.add(redHandle);
    }
    for (const cz of [-0.29, -0.15]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.042, 0.014), brassMat);
      strap.position.set(0, -0.052, cz);
      g.add(strap);
    }
    g.add(pump);

    // Compact 10% Alien Kinetic Pulse-Ring clipped to Front Rolled Sifter Rim
    const pulseRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.122, 0.008, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    pulseRing.position.set(0, 0.055, -0.395);
    g.add(pulseRing);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const clip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.042), brassMat);
      clip.position.set(Math.cos(a) * 0.12, 0.055 + Math.sin(a) * 0.12, -0.38);
      g.add(clip);
    }

    // 6 Compact LED Charge Pips tucked neatly along top-left rim
    const shellPips: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const pip = new THREE.Mesh(
        new THREE.BoxGeometry(0.012, 0.02, 0.016),
        new THREE.MeshStandardMaterial({
          color: 0xffd24d,
          emissive: 0xff9b26,
          emissiveIntensity: 0.65,
        })
      );
      pip.position.set(-0.088, 0.125, -0.11 - i * 0.036);
      g.add(pip);
      shellPips.push(pip);
    }

    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.014, 0.014),
      new THREE.MeshBasicMaterial({ color: 0xfff3d6 })
    );
    gauge.position.set(0, 0.132, -0.05);
    g.add(gauge);

    const rightHand = createDetailedChefHand('right');
    rightHand.position.set(0.01, -0.075, 0.1);
    const leftHand = createDetailedChefHand('left');
    leftHand.position.set(-0.068, -0.105, -0.23);
    leftHand.rotation.set(0.08, 0.2, 0.52);
    g.add(rightHand, leftHand);

    return {
      group: g,
      gauge,
      parts: { leftHand, rightHand, magazine, pump, hopperLid, crank, agitator, shellPips },
    };
  },
};
