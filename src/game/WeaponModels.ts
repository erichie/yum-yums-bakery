import * as THREE from 'three';
import { createStylizedMaterial, addInkOutline, ProceduralTextures } from '../engine/SpiderVerseShader';

export interface WeaponRigParts {
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  magazine?: THREE.Object3D; // glass icing cylinder, copper butane tank, or flour charge pack
  bolt?: THREE.Object3D; // reciprocating slide / charging handle
  pump?: THREE.Object3D; // rolling-pin pump foregrip
  hopperLid?: THREE.Object3D; // hinged sifter lid
  crank?: THREE.Object3D; // sifter side hand-crank
  spinCore?: THREE.Object3D; // knife capacitor crystal / torch plasma rings
  wheel?: THREE.Object3D; // torch brass regulator valve wheel
  needle?: THREE.Object3D; // frosting cannon analog pressure gauge needle
  flame?: THREE.Group; // dual-layer animated torch flame
  shellPips?: THREE.Mesh[]; // individual shotgun side-saddle shells
}

export interface WeaponRig {
  group: THREE.Group;
  gauge: THREE.Mesh;
  parts: WeaponRigParts;
}

/**
 * Procedural Quilted/Brushed Textures specifically for AAA first-person weapon close-ups
 */
function makeDialTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff5dc';
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1a1526';
  ctx.lineWidth = 6;
  ctx.stroke();
  // Pressure ticks
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i >= 8 ? '#ff2e55' : '#1a1526';
    ctx.lineWidth = i % 2 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40);
    ctx.lineTo(64 + Math.cos(a) * 53, 64 + Math.sin(a) * 53);
    ctx.stroke();
  }
  ctx.fillStyle = '#1a1526';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PSI', 64, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFrostingSwirlTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ff4b98';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#ff99c8';
  ctx.lineWidth = 22;
  for (let i = -256; i < 512; i += 52) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
  }
  ctx.strokeStyle = '#5cf5eb';
  ctx.lineWidth = 8;
  for (let i = -256; i < 512; i += 104) {
    ctx.beginPath();
    ctx.moveTo(i + 22, 0);
    ctx.lineTo(i + 278, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGunGripTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1c1d2e';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#2d314d';
  for (let y = 0; y < 128; y += 16) {
    for (let x = 0; x < 128; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 2);
      ctx.lineTo(x + 14, y + 8);
      ctx.lineTo(x + 8, y + 14);
      ctx.lineTo(x + 2, y + 8);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let cachedDialTex: THREE.CanvasTexture | null = null;
let cachedFrostTex: THREE.CanvasTexture | null = null;
let cachedGripTex: THREE.CanvasTexture | null = null;

function getDialTex() {
  return (cachedDialTex ??= makeDialTexture());
}
function getFrostTex() {
  return (cachedFrostTex ??= makeFrostingSwirlTexture());
}
function getGripTex() {
  return (cachedGripTex ??= makeGunGripTexture());
}

/**
 * Detailed Stylized Chef Hand + Double-Breasted Jacket Sleeve, Red Piping Cuff,
 * Brass Cufflink, Fingerless Kitchen Wrap & Articulated Fingers!
 */
export function createDetailedChefHand(side: 'left' | 'right'): THREE.Group {
  const g = new THREE.Group();
  const s = side === 'right' ? 1 : -1;

  const jacketMat = createStylizedMaterial({ color: 0xf0eadc, roughness: 0.7, rimColor: 0x2cf4e6, rimStrength: 0.35 });
  const redPipingMat = createStylizedMaterial({ color: 0xc92c3e, roughness: 0.45 });
  const gloveMat = createStylizedMaterial({ color: 0x262438, roughness: 0.65, rimColor: 0xffae2b, rimStrength: 0.35 });
  const skinMat = createStylizedMaterial({ color: 0xdfa07b, roughness: 0.55, rimColor: 0xffd2a6, rimStrength: 0.3 });
  const brassMat = createStylizedMaterial({ color: 0xf4be47, metalness: 0.85, roughness: 0.22 });

  // Tapered Chef Jacket Forearm Sleeve
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.28, 14), jacketMat);
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.set(0, -0.015, 0.19);
  addInkOutline(sleeve, 1.04);
  g.add(sleeve);

  // Turned-Back French Cuff with Crimson Piping & Brass Button!
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.06, 0.058, 14), jacketMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(0, -0.015, 0.065);
  addInkOutline(cuff, 1.04);
  const piping = new THREE.Mesh(new THREE.TorusGeometry(0.061, 0.007, 8, 16), redPipingMat);
  piping.position.set(0, -0.015, 0.038);
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), brassMat);
  button.position.set(s * 0.058, 0.008, 0.065);
  g.add(cuff, piping, button);

  // Wrist Tactical Kitchen Strap + Fingerless Glove Palm
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.045, 12), gloveMat);
  wrist.rotation.x = Math.PI / 2;
  wrist.position.set(0, -0.015, 0.02);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.062, 0.095), gloveMat);
  palm.position.set(0, -0.014, -0.032);
  addInkOutline(palm, 1.05);
  g.add(wrist, palm);

  // 4 Curled Fingers + Opposable Thumb!
  for (let i = 0; i < 4; i++) {
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.04, 4, 8), skinMat);
    finger.position.set(-0.028 + i * 0.019, -0.025, -0.088);
    finger.rotation.x = 0.62;
    g.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.042, 4, 8), skinMat);
  thumb.position.set(-s * 0.046, 0.016, -0.045);
  thumb.rotation.set(0.35, 0, s * 0.65);
  g.add(thumb);

  return g;
}

export const WeaponModels = {
  // =========================================================================
  // 1. CHEF KNIFE SWORD — "SANTŌKU-X PLASMA CLEAVER"
  // =========================================================================
  createChefKnifeSword(): WeaponRig {
    const g = new THREE.Group();

    const damascusMat = createStylizedMaterial({
      map: ProceduralTextures.damascusSteel(),
      metalness: 0.9,
      roughness: 0.16,
      rimColor: 0x2cf4e6,
      rimStrength: 0.72,
    });
    const kurouchiMat = createStylizedMaterial({
      color: 0x1e2130,
      metalness: 0.72,
      roughness: 0.42,
      rimColor: 0xff5da2,
    });
    const walnutMat = createStylizedMaterial({ color: 0x45261c, roughness: 0.55, rimColor: 0xffae2b });
    const brassMat = createStylizedMaterial({ color: 0xf4be47, metalness: 0.88, roughness: 0.2 });
    const darkTiMat = createStylizedMaterial({ color: 0x252945, metalness: 0.75, roughness: 0.3, rimColor: 0x2cf4e6 });

    // Octagonal Japanese Wa-Handle + Mosaic Brass Rivets + Pommel Ring
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.033, 0.19, 8), walnutMat);
    handle.position.set(0, -0.105, 0.068);
    addInkOutline(handle, 1.05);
    g.add(handle);

    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.031, 0.036, 8), brassMat);
    ferrule.position.set(0, -0.018, 0.068);
    g.add(ferrule);

    for (let i = 0; i < 3; i++) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.062, 8), brassMat);
      pin.rotation.z = Math.PI / 2;
      pin.position.set(0, -0.155 + i * 0.045, 0.068);
      g.add(pin);
    }

    const pommelRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 8, 14), brassMat);
    pommelRing.rotation.y = Math.PI / 2;
    pommelRing.position.set(0, -0.215, 0.068);
    g.add(pommelRing);

    // Alien Plasma-Capacitor Tsuba Guard + Spinning Crystal Core!
    const tsuba = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.032, 0.145), darkTiMat);
    tsuba.position.set(0, 0.012, 0.038);
    addInkOutline(tsuba, 1.04);
    g.add(tsuba);

    // Copper Inductor Prongs framing spinning energy crystal
    const spinCore = new THREE.Group();
    spinCore.position.set(0, 0.055, 0.072);
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.028, 0),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    const crystalRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.038, 0.005, 6, 14),
      new THREE.MeshBasicMaterial({ color: 0xff5da2 })
    );
    spinCore.add(crystal, crystalRing);
    g.add(spinCore);

    // Curved Sculpted Santoku/Gyuto Chef Blade (ExtrudeGeometry!)
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.lineTo(0.132, 0.01); // wide chopping heel
    bladeShape.quadraticCurveTo(0.128, 0.36, 0.024, 0.59); // razor curved belly
    bladeShape.lineTo(0.0, 0.62); // precision tip
    bladeShape.lineTo(-0.008, 0.0); // forged spine

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.011,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    bladeGeo.center();
    const blade = new THREE.Mesh(bladeGeo, damascusMat);
    blade.rotation.y = Math.PI / 2;
    blade.position.set(0, 0.32, 0.008);
    blade.rotation.z = 0.04;
    addInkOutline(blade, 1.028);
    g.add(blade);

    // Forged Kurouchi Spine Strip + 7 Granton Scallop Dimples along blade!
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.54, 0.024), kurouchiMat);
    spine.position.set(0, 0.31, 0.066);
    g.add(spine);

    for (let i = 0; i < 7; i++) {
      const dimple = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.021, 8), kurouchiMat);
      dimple.rotation.z = Math.PI / 2;
      dimple.scale.set(1, 1, 1.65);
      dimple.position.set(0, 0.1 + i * 0.068, -0.015 + i * 0.005);
      g.add(dimple);
    }

    // Twin Braided Plasma Conduits (TubeGeometry) feeding from Capacitor to Blade Edge
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, 0.055, 0.072),
      new THREE.Vector3(0.034, 0.16, 0.088),
      new THREE.Vector3(0.022, 0.36, 0.08),
      new THREE.Vector3(0.008, 0.54, 0.052),
    ]);
    const cable = new THREE.Mesh(
      new THREE.TubeGeometry(cableCurve, 16, 0.0085, 8, false),
      new THREE.MeshBasicMaterial({ color: 0xff5da2 })
    );
    g.add(cable);

    // Diegetic Curved Plasma Edge Charge Strip along cutting edge
    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.017, 0.52, 0.014),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    gauge.position.set(0, 0.3, -0.062);
    g.add(gauge);

    const rightHand = createDetailedChefHand('right');
    rightHand.position.set(0.01, -0.1, 0.125);
    const leftHand = createDetailedChefHand('left');
    leftHand.position.set(-0.56, -0.34, 0.14);
    leftHand.rotation.set(0.18, 0.45, -0.25);
    g.add(rightHand, leftHand);

    return { group: g, gauge, parts: { leftHand, rightHand, spinCore } };
  },

  // =========================================================================
  // 2. FROSTING CANNON MK-IV — "STAR-TIP CRYO PIPER"
  // =========================================================================
  createFrostingCannon(): WeaponRig {
    const g = new THREE.Group();

    const receiverMat = createStylizedMaterial({
      color: 0x262c4d,
      metalness: 0.72,
      roughness: 0.28,
      rimColor: 0x2cf4e6,
      rimStrength: 0.55,
    });
    const ceramicWhiteMat = createStylizedMaterial({
      color: 0xe8e2d5,
      roughness: 0.35,
      metalness: 0.15,
      rimColor: 0xff5da2,
      rimStrength: 0.4,
    });
    const gripMat = createStylizedMaterial({
      map: getGripTex(),
      roughness: 0.75,
      metalness: 0.1,
    });
    const brassMat = createStylizedMaterial({ color: 0xf4be47, metalness: 0.88, roughness: 0.2 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xe6fbff,
      transparent: true,
      opacity: 0.26,
      roughness: 0.06,
      metalness: 0.2,
    });

    // Sculpted Ergonomic Sci-Fi Carbine Lower Receiver (ExtrudeGeometry!)
    const recShape = new THREE.Shape();
    recShape.moveTo(-0.22, -0.06);
    recShape.lineTo(0.24, -0.06);
    recShape.lineTo(0.29, 0.01);
    recShape.lineTo(0.25, 0.065);
    recShape.lineTo(-0.18, 0.065);
    recShape.lineTo(-0.26, 0.015);
    recShape.closePath();

    const recGeo = new THREE.ExtrudeGeometry(recShape, {
      depth: 0.095,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    recGeo.center();
    const receiver = new THREE.Mesh(recGeo, receiverMat);
    receiver.rotation.y = Math.PI / 2;
    receiver.position.set(0, -0.015, -0.08);
    addInkOutline(receiver, 1.03);
    g.add(receiver);

    // Textured Pistol Grip + Trigger Guard + Side Ceramic Shroud Plates
    const pistolGrip = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.15, 0.072), gripMat);
    pistolGrip.position.set(0, -0.11, 0.085);
    pistolGrip.rotation.x = 0.28;
    addInkOutline(pistolGrip, 1.04);
    g.add(pistolGrip);

    for (const sx of [-0.062, 0.062]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.065, 0.29), ceramicWhiteMat);
      panel.position.set(sx, -0.002, -0.12);
      addInkOutline(panel, 1.04);
      g.add(panel);
    }

    // Reciprocating Pneumatic Bolt / Side Charging Handle (animates on EVERY shot + reload!)
    const bolt = new THREE.Group();
    bolt.position.set(-0.072, 0.028, -0.04);
    const boltBar = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.09), brassMat);
    const boltKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.048, 10), brassMat);
    boltKnob.rotation.z = Math.PI / 2;
    boltKnob.position.set(-0.026, 0, 0);
    bolt.add(boltBar, boltKnob);
    g.add(bolt);

    // REMOVABLE ARTICULATED GLASS BUTTERCREAM CARTRIDGE (ejects & swaps on reload!)
    const magazine = new THREE.Group();
    magazine.position.set(0, 0.105, -0.12);

    const glassTube = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.35, 20), glassMat);
    glassTube.rotation.x = Math.PI / 2;
    magazine.add(glassTube);

    for (const zCap of [-0.175, 0.175]) {
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.069, 0.069, 0.028, 16), brassMat);
      flange.rotation.x = Math.PI / 2;
      flange.position.z = zCap;
      addInkOutline(flange, 1.04);
      magazine.add(flange);
    }

    // Diegetic Live Swirling Pink Buttercream Column inside the glass cylinder!
    const gauge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.049, 0.049, 0.315, 16),
      new THREE.MeshStandardMaterial({
        map: getFrostTex(),
        color: 0xff62a8,
        emissive: 0xd62474,
        emissiveIntensity: 0.72,
        roughness: 0.25,
      })
    );
    gauge.rotation.x = Math.PI / 2;
    magazine.add(gauge);

    // 3 External Brass Rib Cage Struts around the glass chamber
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.35, 6), brassMat);
      strut.rotation.x = Math.PI / 2;
      strut.position.set(Math.cos(a) * 0.066, Math.sin(a) * 0.066, 0);
      magazine.add(strut);
    }
    g.add(magazine);

    // Fluted Star-Tip #1M Brass Piping Nozzle Barrel (LatheGeometry + 6 Flutes!)
    const nozzlePts = [
      new THREE.Vector2(0.064, 0),
      new THREE.Vector2(0.056, 0.05),
      new THREE.Vector2(0.036, 0.17),
      new THREE.Vector2(0.026, 0.25),
      new THREE.Vector2(0.038, 0.28),
    ];
    const nozzle = new THREE.Mesh(new THREE.LatheGeometry(nozzlePts, 12), brassMat);
    nozzle.rotation.x = -Math.PI / 2;
    nozzle.position.set(0, 0.075, -0.31);
    addInkOutline(nozzle, 1.04);
    g.add(nozzle);

    // 3 Glowing Cryo-Accelerator Coils along Barrel
    for (let i = 0; i < 3; i++) {
      const coil = new THREE.Mesh(
        new THREE.TorusGeometry(0.052 - i * 0.006, 0.008, 8, 18),
        new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
      );
      coil.position.set(0, 0.075, -0.35 - i * 0.075);
      g.add(coil);
    }

    // Working Diegetic Analog Brass Pressure Dial mounted on Rear-Left!
    const dialHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.02, 16), brassMat);
    dialHousing.rotation.x = Math.PI / 2;
    dialHousing.position.set(-0.074, 0.095, 0.055);
    const dialFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.031, 16),
      new THREE.MeshBasicMaterial({ map: getDialTex() })
    );
    dialFace.position.set(-0.074, 0.095, 0.067);
    const needle = new THREE.Group();
    needle.position.set(-0.074, 0.095, 0.07);
    const needleBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.004, 0.025, 0.003),
      new THREE.MeshBasicMaterial({ color: 0xff2e55 })
    );
    needleBar.position.y = 0.01;
    needle.add(needleBar);
    g.add(dialHousing, dialFace, needle);

    // Twin Braided Icing Feed Hoses (TubeGeometry)
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.064, -0.01, 0.02),
      new THREE.Vector3(-0.115, 0.03, -0.1),
      new THREE.Vector3(-0.07, 0.08, -0.24),
    ]);
    const hose = new THREE.Mesh(
      new THREE.TubeGeometry(hoseCurve, 14, 0.013, 8, false),
      createStylizedMaterial({ color: 0xff5da2, emissive: 0x70143d, emissiveIntensity: 0.45 })
    );
    g.add(hose);

    // 3D Holographic Sight Frame + Floating Glowing Cyan Reticle
    const opticMount = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.018, 0.085), receiverMat);
    opticMount.position.set(0, 0.168, 0.045);
    const opticFrame = new THREE.Mesh(
      new THREE.TorusGeometry(0.036, 0.0055, 8, 16),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    opticFrame.position.set(0, 0.205, 0.045);
    const opticDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.004, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xff5da2 })
    );
    opticDot.position.set(0, 0.205, 0.045);
    g.add(opticMount, opticFrame, opticDot);

    const rightHand = createDetailedChefHand('right');
    rightHand.position.set(0.01, -0.11, 0.125);
    const leftHand = createDetailedChefHand('left');
    leftHand.position.set(-0.095, -0.075, -0.22);
    leftHand.rotation.set(0.12, 0.25, 0.42);
    g.add(rightHand, leftHand);

    return { group: g, gauge, parts: { leftHand, rightHand, magazine, bolt, needle } };
  },

  // =========================================================================
  // 3. CRÈME BRÛLÉE TORCH — "SOLAR CARAMELIZER MK-II"
  // =========================================================================
  createCremeBruleeTorch(): WeaponRig {
    const g = new THREE.Group();

    const copperMat = createStylizedMaterial({
      color: 0xd9743b,
      metalness: 0.88,
      roughness: 0.2,
      rimColor: 0xffae2b,
      rimStrength: 0.62,
    });
    const titaniumMat = createStylizedMaterial({
      color: 0x222640,
      metalness: 0.72,
      roughness: 0.32,
      rimColor: 0x2cf4e6,
    });
    const brassMat = createStylizedMaterial({ color: 0xf4be47, metalness: 0.88, roughness: 0.2 });

    // REMOVABLE SCULPTED COPPER BUTANE CANISTER (unscrews & swaps on reload!)
    const magazine = new THREE.Group();
    magazine.position.set(0, -0.02, -0.02);
    const tankPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.064, 0.0),
      new THREE.Vector2(0.068, 0.22),
      new THREE.Vector2(0.046, 0.28),
      new THREE.Vector2(0.028, 0.34),
    ];
    const tank = new THREE.Mesh(new THREE.LatheGeometry(tankPts, 18), copperMat);
    tank.position.set(0, -0.24, 0.04);
    addInkOutline(tank, 1.04);
    const tankBand = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.048, 18), brassMat);
    tankBand.position.set(0, -0.1, 0.04);
    const hazardRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.069, 0.069, 0.036, 18),
      createStylizedMaterial({ map: ProceduralTextures.hazardStripe(2, 1) })
    );
    hazardRing.position.set(0, -0.16, 0.04);
    magazine.add(tank, tankBand, hazardRing);
    g.add(magazine);

    // Main Torch Manifold & Vented Titanium Heat Shroud
    const manifold = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.095, 0.19), titaniumMat);
    manifold.position.set(0, 0.072, -0.01);
    addInkOutline(manifold, 1.035);
    g.add(manifold);

    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.06, 0.48, 14), titaniumMat);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, 0.072, -0.26);
    addInkOutline(shroud, 1.035);
    g.add(shroud);

    // 6 Glowing Orange Ceramic Heat Vent Slots along the shroud!
    for (let i = 0; i < 3; i++) {
      for (const sx of [-0.052, 0.052]) {
        const vent = new THREE.Mesh(
          new THREE.BoxGeometry(0.012, 0.016, 0.065),
          new THREE.MeshBasicMaterial({ color: 0xff8c1a })
        );
        vent.position.set(sx, 0.072, -0.15 - i * 0.095);
        g.add(vent);
      }
    }

    // SPINNING TRIPLE MAGNETIC PLASMA-FOCUSING RINGS at muzzle!
    const spinCore = new THREE.Group();
    spinCore.position.set(0, 0.072, -0.46);
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.06 - i * 0.008, 0.008, 8, 18), brassMat);
      r.position.z = -i * 0.036;
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.14 - i * 0.015, 0.012, 0.012),
        new THREE.MeshBasicMaterial({ color: 0xffae2b })
      );
      fin.position.z = -i * 0.036;
      fin.rotation.z = (i * Math.PI) / 3;
      spinCore.add(r, fin);
    }
    g.add(spinCore);

    // Side Knurled Brass Regulator Valve Wheel (spins during reload!)
    const wheel = new THREE.Group();
    wheel.position.set(-0.068, 0.065, 0.015);
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.009, 8, 14), brassMat);
    wheelRim.rotation.y = Math.PI / 2;
    const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.07, 0.01), brassMat);
    const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.07), brassMat);
    wheel.add(wheelRim, spoke1, spoke2);
    g.add(wheel);

    // Braided Copper Fuel Line (TubeGeometry)
    const fuelCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.048, -0.02, 0.02),
      new THREE.Vector3(0.088, 0.04, -0.08),
      new THREE.Vector3(0.052, 0.072, -0.22),
    ]);
    const fuelLine = new THREE.Mesh(new THREE.TubeGeometry(fuelCurve, 12, 0.01, 8, false), copperMat);
    g.add(fuelLine);

    // Diegetic Top Fuel Cell Bar
    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.022, 0.34),
      new THREE.MeshBasicMaterial({ color: 0xffae2b })
    );
    gauge.position.set(0, 0.132, -0.17);
    g.add(gauge);

    // Volumetric Dual-Layer Cyan Core + Gold Corona Animated Torch Flame!
    const flame = new THREE.Group();
    const outerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.048, 0.25, 12),
      new THREE.MeshBasicMaterial({ color: 0xff8c1a, transparent: true, opacity: 0.68 })
    );
    outerFlame.rotation.x = -Math.PI / 2;
    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.026, 0.17, 12),
      new THREE.MeshBasicMaterial({ color: 0x3ef3ff, transparent: true, opacity: 0.94 })
    );
    innerFlame.rotation.x = -Math.PI / 2;
    innerFlame.position.z = 0.025;
    flame.add(outerFlame, innerFlame);
    flame.position.set(0, 0.072, -0.62);
    g.add(flame);

    const rightHand = createDetailedChefHand('right');
    rightHand.position.set(0.01, -0.12, 0.115);
    const leftHand = createDetailedChefHand('left');
    leftHand.position.set(-0.095, -0.05, -0.16);
    leftHand.rotation.set(0.15, 0.3, 0.35);
    g.add(rightHand, leftHand);

    return { group: g, gauge, parts: { leftHand, rightHand, magazine, spinCore, wheel, flame } };
  },

  // =========================================================================
  // 4. FLOUR-BLAST SIFTER 12 — "BAKER'S THUNDER SCATTERGUN"
  // =========================================================================
  createFlourShotgun(): WeaponRig {
    const g = new THREE.Group();

    const steelMat = createStylizedMaterial({
      map: ProceduralTextures.damascusSteel(),
      metalness: 0.88,
      roughness: 0.2,
      rimColor: 0xfff3d6,
      rimStrength: 0.55,
    });
    const oakMat = createStylizedMaterial({
      map: ProceduralTextures.woodCounter(1, 1),
      color: 0xc27942,
      roughness: 0.52,
      rimColor: 0xffae2b,
    });
    const enamelRedMat = createStylizedMaterial({
      color: 0xd93044,
      metalness: 0.35,
      roughness: 0.3,
      rimColor: 0x2cf4e6,
    });
    const brassMat = createStylizedMaterial({ color: 0xf4be47, metalness: 0.88, roughness: 0.2 });

    // Twin Heavy Ribbed Stainless Barrels + Flared Slotted Brass Chokes + Front Fiber Sight!
    for (const sx of [-0.042, 0.042]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.62, 16), steelMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(sx, 0.042, -0.26);
      addInkOutline(barrel, 1.035);
      const choke = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.035, 0.085, 12), brassMat);
      choke.rotation.x = Math.PI / 2;
      choke.position.set(sx, 0.042, -0.59);
      addInkOutline(choke, 1.04);
      g.add(barrel, choke);
    }

    // Ventilated Top Sight Rib + Glowing Red Fiber-Optic Bead!
    const topRib = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.016, 0.5), steelMat);
    topRib.position.set(0, 0.082, -0.34);
    const frontBead = new THREE.Mesh(
      new THREE.SphereGeometry(0.011, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2e55 })
    );
    frontBead.position.set(0, 0.095, -0.58);
    g.add(topRib, frontBead);

    // Top-Mounted Stainless Flour-Sifter Drum Hopper + Hinged Lid + Spinning Crank!
    const hopPts = [
      new THREE.Vector2(0.048, 0),
      new THREE.Vector2(0.082, 0.13),
      new THREE.Vector2(0.09, 0.16),
    ];
    const hopper = new THREE.Mesh(new THREE.LatheGeometry(hopPts, 18), steelMat);
    hopper.position.set(0, 0.075, -0.1);
    addInkOutline(hopper, 1.04);
    g.add(hopper);

    // Hinged Sifter Lid (flips open during reload!)
    const hopperLid = new THREE.Group();
    hopperLid.position.set(0, 0.235, -0.01); // rear hinge pivot
    const lidDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.018, 18), brassMat);
    lidDisc.position.set(0, 0, -0.09);
    addInkOutline(lidDisc, 1.04);
    const lidKnob = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), enamelRedMat);
    lidKnob.position.set(0, 0.018, -0.09);
    hopperLid.add(lidDisc, lidKnob);
    g.add(hopperLid);

    // Hidden Flour Charge Pack (drops into the open hopper during reload!)
    const magazine = new THREE.Group();
    const flourPack = new THREE.Mesh(
      new THREE.BoxGeometry(0.095, 0.12, 0.075),
      createStylizedMaterial({ color: 0xf7eed8, rimColor: 0xffae2b })
    );
    const packStripe = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.028, 0.078), enamelRedMat);
    magazine.add(flourPack, packStripe);
    magazine.position.set(0, 0.36, -0.1);
    magazine.visible = false;
    g.add(magazine);

    // Spinning Side Flour-Sifter Hand Crank!
    const crank = new THREE.Group();
    crank.position.set(0.086, 0.15, -0.1);
    const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.068, 0.014), brassMat);
    crankArm.position.y = 0.03;
    const crankKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.042, 10), enamelRedMat);
    crankKnob.rotation.z = Math.PI / 2;
    crankKnob.position.set(0.022, 0.06, 0);
    crank.add(crankArm, crankKnob);
    g.add(crank);

    // ARTICULATED TURNED-OAK ROLLING-PIN PUMP FOREGRIP (Left Hand grips & racks it!)
    const pump = new THREE.Group();
    pump.position.set(0, -0.032, -0.34);
    const pinPts = [
      new THREE.Vector2(0.022, -0.14),
      new THREE.Vector2(0.022, -0.1),
      new THREE.Vector2(0.048, -0.08),
      new THREE.Vector2(0.048, 0.08),
      new THREE.Vector2(0.022, 0.1),
      new THREE.Vector2(0.022, 0.14),
    ];
    const pinMesh = new THREE.Mesh(new THREE.LatheGeometry(pinPts, 16), oakMat);
    pinMesh.rotation.x = Math.PI / 2;
    addInkOutline(pinMesh, 1.04);
    const pinRing = new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.007, 6, 16), brassMat);
    pump.add(pinMesh, pinRing);
    g.add(pump);

    // Sculpted Retro Red Enamel Receiver + Side 6-Shell Brass Saddle (live ammo display!)
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.125, 0.26), enamelRedMat);
    rec.position.set(0, 0.012, 0.03);
    addInkOutline(rec, 1.035);
    g.add(rec);

    const shellPips: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const shell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.011, 0.058, 10),
        new THREE.MeshStandardMaterial({
          color: 0xffd24d,
          emissive: 0xff9b26,
          emissiveIntensity: 0.45,
          metalness: 0.7,
          roughness: 0.25,
        })
      );
      shell.position.set(-0.076, 0.016, -0.055 + i * 0.032);
      g.add(shell);
      shellPips.push(shell);
    }

    // Diegetic Rear Pressure / Shell Light Bar
    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.105, 0.026, 0.024),
      new THREE.MeshBasicMaterial({ color: 0xfff3d6 })
    );
    gauge.position.set(0, 0.095, 0.12);
    g.add(gauge);

    const rightHand = createDetailedChefHand('right');
    rightHand.position.set(0.01, -0.115, 0.15);
    const leftHand = createDetailedChefHand('left');
    leftHand.position.set(-0.068, -0.078, -0.32);
    leftHand.rotation.set(0.08, 0.18, 0.48);
    g.add(rightHand, leftHand);

    return {
      group: g,
      gauge,
      parts: { leftHand, rightHand, magazine, pump, hopperLid, crank, shellPips },
    };
  },
};
