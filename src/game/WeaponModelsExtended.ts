import * as THREE from 'three';
import { ProceduralPBR } from '../engine/ProceduralPBR';
import {
  addBalancedInkOutline,
  applyHandPose,
  createArticulatedChefHand,
  createPainterlyPuffCloud,
  earthMat,
  HandPose,
  makeCenteredLathe,
  makeFingers,
  WeaponRig,
} from './WeaponModels';
import {
  getBrushedSteelTex,
  getCastIronWaffleTex,
  getCrimsonAnodizedTex,
  getCryoBubbleTex,
  getFlourMapleTex,
  getVintageCreamEnamelTex,
  getWalnutWoodTex,
  getWeatheredBrassTex,
} from './WeaponTextures';

// ============================================================================
// Shared Procedural CanvasTextures for the 7 Newly Concepted Bakery Weapons
// ============================================================================

let texCookieDough: THREE.CanvasTexture | null = null;
let texPressureDial: THREE.CanvasTexture | null = null;

function getCookieDoughTex(): THREE.CanvasTexture {
  if (texCookieDough) return texCookieDough;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e5be7e';
  ctx.fillRect(0, 0, 256, 512);
  // Chunky stacked golden butter-cookie dough discs with rich dark chocolate chunks & warm sugar speckles!
  for (let y = 0; y < 512; y += 52) {
    ctx.fillStyle = '#a87436';
    ctx.fillRect(0, y, 256, 7);
    const dg = ctx.createLinearGradient(0, y + 7, 0, y + 48);
    dg.addColorStop(0, '#f4d498');
    dg.addColorStop(0.55, '#e2b672');
    dg.addColorStop(1, '#c99752');
    ctx.fillStyle = dg;
    ctx.fillRect(0, y + 7, 256, 42);
  }
  // Sculpted chunky dark chocolate chips embedded across the cookie dough discs!
  for (let i = 0; i < 64; i++) {
    const cx = (i * 59 + 19) % 244;
    const cy = (i * 83 + 11) % 496;
    const r = 4.5 + (i % 4) * 2.2;
    ctx.fillStyle = '#2d180e';
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 1.15, r * 0.88, (i * 0.7) % 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(138, 88, 56, 0.6)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.3, cy - r * 0.25, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  texCookieDough = tex;
  return tex;
}

function getPressureDialTex(): THREE.CanvasTexture {
  if (texPressureDial) return texPressureDial;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const bg = ctx.createRadialGradient(116, 110, 12, 128, 128, 122);
  bg.addColorStop(0, '#fffcf2');
  bg.addColorStop(0.78, '#ede4ce');
  bg.addColorStop(1, '#c8bca2');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e222d';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Green safe arc & red overpressure danger zone arc
  ctx.strokeStyle = '#2b9c72';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(128, 128, 92, Math.PI * 0.75, Math.PI * 1.55);
  ctx.stroke();
  ctx.strokeStyle = '#e03131';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 92, -Math.PI * 0.2, Math.PI * 0.28);
  ctx.stroke();

  // Crisp precision tick marks + "BAR" label
  ctx.strokeStyle = '#222632';
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI * 0.75 + (i / 16) * Math.PI * 1.5;
    const major = i % 4 === 0;
    ctx.lineWidth = major ? 5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * (major ? 66 : 78), 128 + Math.sin(a) * (major ? 66 : 78));
    ctx.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100);
    ctx.stroke();
  }
  ctx.fillStyle = '#222632';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('BAR', 128, 186);

  // Diagonal curved glass specular highlight across gauge face!
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.beginPath();
  ctx.ellipse(98, 86, 62, 24, -0.55, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  texPressureDial = tex;
  return tex;
}

/**
 * Shared Pie Server world-space projectile mesh for airborne boomerang flight.
 */
export function createPieServerWorldMesh(): { group: THREE.Group; spinPivot: THREE.Group; gyroRing: THREE.Object3D } {
  const group = new THREE.Group();
  const spinPivot = new THREE.Group();
  group.add(spinPivot);

  const bladeMat = earthMat({
    color: 0xffffff,
    map: getBrushedSteelTex(),
    metalness: 0.40,
    roughness: 0.18,
    envMapIntensity: 0.40,
  });
  const woodMat = earthMat({
    color: 0xffffff,
    map: getWalnutWoodTex(),
    roughness: 0.46,
    metalness: 0.04,
  });
  const brassMat = earthMat({ color: 0xe3b959, metalness: 0.38, roughness: 0.24 });
  const slateTech = earthMat({ color: 0x262d47, metalness: 0.34, roughness: 0.36 });

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.072, -0.02);
  bladeShape.lineTo(0.072, -0.02);
  bladeShape.lineTo(0.014, 0.22);
  bladeShape.quadraticCurveTo(0, 0.245, -0.014, 0.22);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.005,
    bevelEnabled: true,
    bevelThickness: 0.001,
    bevelSize: 0.001,
    bevelSegments: 1,
  });
  bladeGeo.center();
  const blade = new THREE.Mesh(bladeGeo, bladeMat);
  blade.rotation.x = Math.PI / 2;
  blade.position.set(0, 0, -0.08);
  addBalancedInkOutline(blade, 0.002);

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.018, 0.145), woodMat);
  handle.position.set(0, 0.015, 0.12);
  addBalancedInkOutline(handle, 0.0018);

  const tang = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.006, 0.065), bladeMat);
  tang.position.set(0, 0.008, 0.035);

  for (const rz of [0.075, 0.12, 0.165]) {
    const riv = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.022, 8), brassMat);
    riv.position.set(0, 0.015, rz);
    spinPivot.add(riv);
  }

  const gyroRing = new THREE.Group();
  gyroRing.position.set(0, 0.01, 0.045);
  const ringBody = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.007, 8, 18), slateTech);
  const ringGlow = new THREE.Mesh(
    new THREE.TorusGeometry(0.036, 0.0028, 6, 18),
    new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
  );
  gyroRing.add(ringBody, ringGlow);

  // High-RPM cyan-silver spinning motion-blur disc so airborne boomerang reads crisply!
  const spinBlur = new THREE.Mesh(
    new THREE.RingGeometry(0.06, 0.23, 24),
    new THREE.MeshBasicMaterial({
      color: 0x8ef7ff,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  spinBlur.rotation.x = Math.PI / 2;
  spinBlur.userData.skipNormalOutline = true;

  spinPivot.add(blade, handle, tang, gyroRing, spinBlur);
  return { group, spinPivot, gyroRing };
}

// ============================================================================
// 7 Newly Concepted Retrofitted Bakery Weapons (§3 R2 of SPEC.md)
// ============================================================================

export const WeaponModelsExtended = {
  // =========================================================================
  // 5. CAST-IRON WAFFLE IRON SHIELD (Slot 5)
  // =========================================================================
  createWaffleIronShield(): WeaponRig {
    const g = new THREE.Group();

    const castIron = earthMat({
      color: 0xdce2ee,
      map: getCastIronWaffleTex(),
      roughness: 0.46,
      metalness: 0.40,
      envMapIntensity: 0.42,
    });
    const seasonedIron = earthMat({
      color: 0x545d72,
      roughness: 0.36,
      metalness: 0.44,
      envMapIntensity: 0.46,
    });
    const walnutMat = earthMat({
      color: 0xffffff,
      map: getWalnutWoodTex(),
      roughness: 0.46,
      metalness: 0.04,
      envMapIntensity: 0.18,
    });
    const brassMat = earthMat({
      color: 0xffffff,
      map: getWeatheredBrassTex(),
      metalness: 0.38,
      roughness: 0.24,
      envMapIntensity: 0.36,
    });
    const slateTech = earthMat({ color: 0x27314a, metalness: 0.34, roughness: 0.36 });

    const shieldRoot = new THREE.Group();
    g.add(shieldRoot);

    // Helper: Cast-iron waffle disc WITH A GENEROUS REAL SEE-THROUGH CUTOUT VIEWPORT WINDOW at y = +0.086 (0.176 x 0.060m) for effortless target acquisition while guarding!
    const buildShieldDiscWithViewport = (radius: number, thickness: number): THREE.ExtrudeGeometry => {
      const discShape = new THREE.Shape();
      discShape.absarc(0, 0, radius, 0, Math.PI * 2, false);
      const vw = 0.088;
      const vh = 0.030;
      const vy = 0.086;
      const vr = 0.010;
      const hole = new THREE.Path();
      hole.moveTo(-vw + vr, vy - vh);
      hole.lineTo(vw - vr, vy - vh);
      hole.quadraticCurveTo(vw, vy - vh, vw, vy - vh + vr);
      hole.lineTo(vw, vy + vh - vr);
      hole.quadraticCurveTo(vw, vy + vh, vw - vr, vy + vh);
      hole.lineTo(-vw + vr, vy + vh);
      hole.quadraticCurveTo(-vw, vy + vh, -vw, vy + vh - vr);
      hole.lineTo(-vw, vy - vh + vr);
      hole.quadraticCurveTo(-vw, vy - vh, -vw + vr, vy - vh);
      discShape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(discShape, {
        depth: thickness,
        curveSegments: 24,
        bevelEnabled: true,
        bevelThickness: 0.002,
        bevelSize: 0.002,
        bevelSegments: 2,
      });
      geo.translate(0, 0, -thickness * 0.5);
      geo.computeVertexNormals();
      geo.computeBoundingBox();
      return geo;
    };

    // Lower cast-iron waffle plate with real cut-out tactical sightline window!
    const backPlate = new THREE.Mesh(buildShieldDiscWithViewport(0.168, 0.016), castIron);
    backPlate.position.z = 0.01;
    addBalancedInkOutline(backPlate, 0.002);
    shieldRoot.add(backPlate);

    // Sizzling heated interior waffle grid plate (also cut out for the see-through visor!)
    const heatedInnerPlate = new THREE.Mesh(
      buildShieldDiscWithViewport(0.145, 0.006),
      earthMat({
        color: 0x4a2214,
        emissive: 0xff6a1a,
        emissiveIntensity: 0.92,
        roughness: 0.5,
        metalness: 0.18,
      })
    );
    heatedInnerPlate.position.z = 0.001;
    shieldRoot.add(heatedInnerPlate);

    // Outer cast-iron rim collar
    const rimTorus = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.013, 10, 28), seasonedIron);
    rimTorus.position.z = 0.0;
    addBalancedInkOutline(rimTorus, 0.0018);
    shieldRoot.add(rimTorus);

    // Permanent Armored Cast-Iron Rear Shield Backing Plate (kept cleanly BELOW visor cutout y=0.066 so sight window is 100% unobstructed!)
    const rearRing = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.008, 8, 28), seasonedIron);
    rearRing.position.z = 0.020;
    const rearHeatRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.128, 0.0032, 6, 28),
      new THREE.MeshBasicMaterial({ color: 0xff8224 })
    );
    rearHeatRing.position.z = 0.021;
    const rearRibH = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.016, 0.010), seasonedIron);
    rearRibH.position.z = 0.021;
    const rearRibV = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.195, 0.010), seasonedIron);
    rearRibV.position.set(0, -0.044, 0.021);
    const rearHub = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.014, 18), brassMat);
    rearHub.rotation.x = Math.PI / 2;
    rearHub.position.z = 0.024;
    addBalancedInkOutline(rearHub, 0.0014);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.022, 0.012), brassMat);
    brace.position.set(0, -0.056, 0.027);
    addBalancedInkOutline(brace, 0.0012);
    shieldRoot.add(rearRing, rearHeatRing, rearRibH, rearRibV, rearHub, brace);

    // Clamshell hinged upper waffle plate (cracks open 0° -> 46° FORWARD on vent/reload!)
    const clamshellPivot = new THREE.Group();
    clamshellPivot.position.set(0, 0.168, 0.0);
    shieldRoot.add(clamshellPivot);

    const hingeBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.068, 12), seasonedIron);
    hingeBarrel.rotation.z = Math.PI / 2;
    const hingePin = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.082, 10), brassMat);
    hingePin.rotation.z = Math.PI / 2;
    clamshellPivot.add(hingeBarrel, hingePin);

    const frontDisc = new THREE.Mesh(buildShieldDiscWithViewport(0.162, 0.014), castIron);
    frontDisc.position.set(0, -0.168, -0.014);
    addBalancedInkOutline(frontDisc, 0.002);
    clamshellPivot.add(frontDisc);

    // Deep 4-Quadrant Belgian Cast-Iron Waffle Grid seated CLEANLY around the real see-through viewport cutout!
    const gridGroup = new THREE.Group();
    gridGroup.position.set(0, -0.168, -0.014);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(0.304, 0.016, 0.016), seasonedIron);
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.200, 0.016), seasonedIron);
    barV.position.y = -0.044;
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.009, 10, 28), seasonedIron);
    const heatRingInner = new THREE.Mesh(
      new THREE.TorusGeometry(0.134, 0.0030, 6, 28),
      new THREE.MeshBasicMaterial({ color: 0xff7b1c })
    );
    heatRingInner.position.z = 0.007;
    gridGroup.add(barH, barV, innerRing, heatRingInner);
    for (const coord of [-0.092, -0.048, 0.048]) {
      const span = Math.sqrt(Math.max(0.001, 0.140 * 0.140 - coord * coord)) * 2;
      const wallH = new THREE.Mesh(new THREE.BoxGeometry(span, 0.007, 0.016), seasonedIron);
      wallH.position.set(0, coord, 0);
      gridGroup.add(wallH);
    }
    const pocketMat = earthMat({ color: 0x3b414e, map: getCastIronWaffleTex(), roughness: 0.36, metalness: 0.48 });
    for (let gx = -3; gx <= 3; gx++) {
      for (let gy = -3; gy <= 3; gy++) {
        if (gx === 0 || gy === 0) continue;
        const px = gx * 0.036 + (gx > 0 ? 0.004 : -0.004);
        const py = gy * 0.036 + (gy > 0 ? 0.004 : -0.004);
        if (Math.hypot(px, py) > 0.126) continue;
        if (py > 0.046 && Math.abs(px) < 0.098) continue; // Keep wide tactical crystal visor 100% clear!
        const nub = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.016, 0.016, 4), pocketMat);
        nub.rotation.x = Math.PI / 2;
        nub.rotation.z = Math.PI / 4;
        nub.position.set(px, py, 0);
        gridGroup.add(nub);
      }
    }
    clamshellPivot.add(gridGroup);

    // Helper for turned walnut & brass wire loop handles (top, bottom, left, right)
    const buildWoodHandle = (width: number) => {
      const hg = new THREE.Group();
      const { geo: woodGeo } = makeCenteredLathe(
        [
          [0.01, 0.0],
          [0.016, 0.025],
          [0.018, width * 0.5],
          [0.016, width - 0.025],
          [0.01, width],
        ],
        12
      );
      const grip = new THREE.Mesh(woodGeo, walnutMat);
      grip.rotation.z = Math.PI / 2;
      addBalancedInkOutline(grip, 0.0015);
      hg.add(grip);
      return hg;
    };

    // Upper handle on clamshell
    const topStrutL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.048, 0.014), brassMat);
    topStrutL.position.set(-0.042, 0.024, 0);
    const topStrutR = topStrutL.clone();
    topStrutR.position.x = 0.042;
    const topWood = buildWoodHandle(0.088);
    topWood.position.set(0, 0.048, 0);
    clamshellPivot.add(topStrutL, topStrutR, topWood);

    // Lower hinged walnut & brass loop handle (parts.lowerHandle)
    const lowerHandle = new THREE.Group();
    lowerHandle.position.set(0, -0.168, 0.0);
    const botStrutL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.048, 0.014), brassMat);
    botStrutL.position.set(-0.042, -0.024, 0);
    const botStrutR = botStrutL.clone();
    botStrutR.position.x = 0.042;
    const botWood = buildWoodHandle(0.088);
    botWood.position.set(0, -0.048, 0);
    lowerHandle.add(botStrutL, botStrutR, botWood);
    shieldRoot.add(lowerHandle);

    // Twin Clean Cylindrical Rear-Mounted Insulated Walnut Tactical Shield Handles on Brass Stand-Off Brackets (zero club ends, zero bracket clipping!)
    for (const sx of [-1, 1]) {
      const mountTop = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.044), brassMat);
      mountTop.position.set(sx * 0.146, 0.052, 0.036);
      const mountBot = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.044), brassMat);
      mountBot.position.set(sx * 0.146, -0.052, 0.036);
      const rearGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.104, 16), walnutMat);
      rearGrip.position.set(sx * 0.146, 0, 0.056);
      addBalancedInkOutline(rearGrip, 0.0014);
      const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0155, 0.010, 14), brassMat);
      capTop.position.set(sx * 0.146, 0.052, 0.056);
      const capBot = capTop.clone();
      capBot.position.y = -0.052;
      shieldRoot.add(mountTop, mountBot, rearGrip, capTop, capBot);
    }

    // Warm amber-orange heated seam coil peeking subtly around clamshell rim + 4 gleaming brass perimeter rivets
    const heatSeam = new THREE.Mesh(
      new THREE.TorusGeometry(0.164, 0.0032, 6, 28),
      new THREE.MeshBasicMaterial({ color: 0xff8224 })
    );
    heatSeam.position.z = -0.004;
    shieldRoot.add(heatSeam);
    for (const deg of [0, 90, 180, 270]) {
      const r = (deg * Math.PI) / 180;
      const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.022, 10), brassMat);
      stud.rotation.x = Math.PI / 2;
      stud.position.set(Math.cos(r) * 0.152, Math.sin(r) * 0.152, 0.012);
      shieldRoot.add(stud);
    }

    // === SUBTLE ALIEN TECH (< 8%): Electromagnetic perimeter rim coil + 4 cyan nodes (shellPips) ===
    const rimCoil = new THREE.Mesh(new THREE.TorusGeometry(0.182, 0.005, 8, 32), slateTech);
    shieldRoot.add(rimCoil);

    const shellPips: THREE.Mesh[] = [];
    const deflectorArcs: THREE.Mesh[] = [];
    for (const deg of [45, 135, 225, 315]) {
      const rad = (deg * Math.PI) / 180;
      const nx = Math.cos(rad) * 0.182;
      const ny = Math.sin(rad) * 0.182;
      const emitterMount = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.024), slateTech);
      emitterMount.position.set(nx, ny, 0);
      emitterMount.rotation.z = rad;
      shieldRoot.add(emitterMount);

      const node = new THREE.Mesh(
        new THREE.SphereGeometry(0.011, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
      );
      node.position.set(Math.cos(rad) * 0.19, Math.sin(rad) * 0.19, 0.0);
      node.userData.baseX = Math.cos(rad) * 0.19;
      node.userData.baseY = Math.sin(rad) * 0.19;
      node.userData.dirX = Math.cos(rad);
      node.userData.dirY = Math.sin(rad);
      shieldRoot.add(node);
      shellPips.push(node);

      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(0.192, 0.004, 6, 16, Math.PI * 0.36),
        new THREE.MeshBasicMaterial({ color: 0x2cf4e6, transparent: true, opacity: 0.75 })
      );
      arc.rotation.z = rad - Math.PI * 0.18;
      arc.visible = false;
      shieldRoot.add(arc);
      deflectorArcs.push(arc);
    }

    // Diegetic central hinge charge bar (gauge) + REAL SEE-THROUGH Crystal Energy Sightline Visor mounted inside the cutout!
    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.078, 0.008, 0.008),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    gauge.position.set(0, 0.142, 0.022);
    // Open hollow armored bezel frame around generous cut-out viewport (ZERO opaque backplate, ultra-clear glass!)
    const visorTopBar = new THREE.Mesh(new THREE.BoxGeometry(0.184, 0.006, 0.026), slateTech);
    visorTopBar.position.set(0, 0.118, 0.002);
    const visorBotBar = new THREE.Mesh(new THREE.BoxGeometry(0.184, 0.006, 0.026), slateTech);
    visorBotBar.position.set(0, 0.054, 0.002);
    const visorLeftBar = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.066, 0.026), slateTech);
    visorLeftBar.position.set(-0.090, 0.086, 0.002);
    const visorRightBar = visorLeftBar.clone();
    visorRightBar.position.x = 0.090;
    const guardVisorGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.174, 0.058),
      new THREE.MeshBasicMaterial({
        color: 0x52f8ff,
        transparent: true,
        opacity: 0.10,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    guardVisorGlass.position.set(0, 0.086, 0.008);
    guardVisorGlass.userData.skipNormalOutline = true;
    const guardVisorTick = new THREE.Mesh(
      new THREE.RingGeometry(0.0055, 0.0078, 18),
      new THREE.MeshBasicMaterial({ color: 0xffae2b, side: THREE.DoubleSide })
    );
    guardVisorTick.position.set(0, 0.086, 0.012);
    guardVisorTick.userData.skipNormalOutline = true;
    shieldRoot.add(gauge, visorTopBar, visorBotBar, visorLeftBar, visorRightBar, guardVisorGlass, guardVisorTick);

    // Saturated Superheated Amber-Gold & White Steam Plume venting cleanly behind waffle iron bash & clamshell reload!
    const steamVentFx = createPainterlyPuffCloud([
      [-0.08, 0.02, -0.01, 0.22, 0xffb838],
      [0.08, 0.01, -0.01, 0.21, 0xffd268],
      [0.0, -0.04, -0.015, 0.24, 0xff9c24],
      [-0.05, 0.08, -0.01, 0.16, 0xfff4d6],
      [0.05, 0.07, -0.01, 0.16, 0x3ef5ff],
    ]);
    steamVentFx.position.set(0, -0.02, -0.015);
    steamVentFx.visible = false;
    shieldRoot.add(steamVentFx);

    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.166, -0.010, 0.092],
        rot: [0.10, -0.14, -1.48],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.36, 1.58, 1.02, 0.0],
          [1.40, 1.62, 1.04, 0.0],
          [1.40, 1.60, 1.02, 0.0],
          [1.34, 1.54, 0.98, 0.02]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.36, mcpCurl: 0.52, ipCurl: 0.54 },
        visible: true,
      },
      left: {
        pos: [-0.166, -0.010, 0.092],
        rot: [0.10, 0.14, 1.48],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.36, 1.58, 1.02, 0.0],
          [1.40, 1.62, 1.04, 0.0],
          [1.40, 1.60, 1.02, 0.0],
          [1.34, 1.54, 0.98, 0.02]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.36, mcpCurl: 0.52, ipCurl: 0.54 },
        visible: false,
      },
    };

    const rightHandRig = createArticulatedChefHand('right');
    rightHandRig.root.userData.handRig = rightHandRig;
    applyHandPose(rightHandRig, defaultPoses.right, 1);

    const leftHandRig = createArticulatedChefHand('left');
    leftHandRig.root.userData.handRig = leftHandRig;
    applyHandPose(leftHandRig, defaultPoses.left, 1);

    g.add(rightHandRig.root, leftHandRig.root);

    return {
      group: g,
      gauge,
      parts: {
        leftHand: leftHandRig.root,
        rightHand: rightHandRig.root,
        leftHandRig,
        rightHandRig,
        clamshellPivot,
        lowerHandle,
        shellPips,
        deflectorArcs,
        steamVentFx,
        defaultPoses,
      },
    };
  },

  // =========================================================================
  // 6. ESPRESSO STEAM WAND (Slot 6)
  // =========================================================================
  createEspressoSteamWand(): WeaponRig {
    const g = new THREE.Group();

    const chromeMat = earthMat({
      color: 0xffffff,
      map: getBrushedSteelTex(),
      metalness: 0.40,
      roughness: 0.18,
      envMapIntensity: 0.40,
    });
    const brassMat = earthMat({
      color: 0xffecc4,
      map: getWeatheredBrassTex(),
      metalness: 0.46,
      roughness: 0.20,
      envMapIntensity: 0.48,
    });
    const walnutMat = earthMat({
      color: 0xffffff,
      map: getWalnutWoodTex(),
      roughness: 0.46,
      metalness: 0.04,
      envMapIntensity: 0.18,
    });
    const rubberMat = earthMat({ color: 0x20222a, roughness: 0.72, metalness: 0.04 });
    const copperMat = earthMat({ color: 0xd47d48, metalness: 0.38, roughness: 0.26 });
    const dialFaceMat = earthMat({ color: 0xffffff, map: getPressureDialTex(), roughness: 0.35, metalness: 0.05 });

    // 1. Angled Walnut Portafilter Handle Grip + Curved Chrome Trigger Paddle (steam_wand_keyframe_v2!)
    const { geo: handleGeo } = makeCenteredLathe(
      [
        [0.014, 0.0],
        [0.019, 0.03],
        [0.022, 0.095],
        [0.019, 0.135],
        [0.008, 0.146],
      ],
      18
    );
    const handleGroup = new THREE.Group();
    handleGroup.position.set(0, -0.065, 0.045);
    handleGroup.rotation.x = 0.26;
    const woodHandle = new THREE.Mesh(handleGeo, walnutMat);
    woodHandle.position.y = -0.045;
    addBalancedInkOutline(woodHandle, 0.0016);
    const chromeFerrule = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.017, 0.024, 16), chromeMat);
    chromeFerrule.position.y = 0.032;
    const pommelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.014, 16), chromeMat);
    pommelCap.position.y = -0.116;
    // Curved chrome trigger paddle right in front of walnut handle
    const trigCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.024, -0.022),
      new THREE.Vector3(0, -0.004, -0.034),
      new THREE.Vector3(0, -0.026, -0.028),
    ]);
    const steamTrigger = new THREE.Mesh(new THREE.TubeGeometry(trigCurve, 8, 0.0055, 8, false), chromeMat);
    addBalancedInkOutline(steamTrigger, 0.0012);
    handleGroup.add(woodHandle, chromeFerrule, pommelCap, steamTrigger);
    g.add(handleGroup);

    // 2. Gleaming Machined Espresso Brass Steam-Valve Manifold w/ Chamfered Collars & Chrome Socket Bolts (NO low-poly 6-sided hexagon blocks!)
    const manifold = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.023, 0.078, 22), brassMat);
    manifold.position.set(0, 0.026, 0.016);
    addBalancedInkOutline(manifold, 0.0015);
    const breechBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.024, 0.108, 22), brassMat);
    breechBlock.rotation.x = Math.PI / 2;
    breechBlock.position.set(0, 0.036, -0.020);
    addBalancedInkOutline(breechBlock, 0.0015);
    const rearHexCap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.020, 18), brassMat);
    rearHexCap.rotation.x = Math.PI / 2;
    rearHexCap.position.set(0, 0.036, 0.042);
    addBalancedInkOutline(rearHexCap, 0.0013);
    const rearChromeNut = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.012, 14), chromeMat);
    rearChromeNut.rotation.x = Math.PI / 2;
    rearChromeNut.position.set(0, 0.036, 0.053);
    const midHexNut = new THREE.Mesh(new THREE.TorusGeometry(0.0255, 0.0042, 8, 22), chromeMat);
    midHexNut.position.set(0, 0.036, -0.026);
    const crossTee = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.056, 16), brassMat);
    crossTee.rotation.z = Math.PI / 2;
    crossTee.position.set(-0.018, 0.036, 0.008);
    const frontHex = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.025, 0.022, 20), chromeMat);
    frontHex.rotation.x = Math.PI / 2;
    frontHex.position.set(0, 0.036, -0.072);
    addBalancedInkOutline(frontHex, 0.0013);
    g.add(manifold, breechBlock, rearHexCap, rearChromeNut, midHexNut, crossTee, frontHex);

    // Scalloped 6-Lobe Black Bakelite Rotary Steam Valve Wheel (parts.valveKnob, steam_wand_keyframe_v2!)
    const valveKnob = new THREE.Group();
    valveKnob.position.set(-0.048, 0.036, 0.008);
    const knobBody = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.019, 0.018, 16), rubberMat);
    knobBody.rotation.z = Math.PI / 2;
    addBalancedInkOutline(knobBody, 0.0013);
    for (let l = 0; l < 6; l++) {
      const a = (l / 6) * Math.PI * 2;
      const lobe = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.019, 10), rubberMat);
      lobe.rotation.z = Math.PI / 2;
      lobe.position.set(0, Math.cos(a) * 0.018, Math.sin(a) * 0.018);
      valveKnob.add(lobe);
    }
    const knobCap = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.024, 12), brassMat);
    knobCap.rotation.z = Math.PI / 2;
    valveKnob.add(knobBody, knobCap);
    g.add(valveKnob);

    // 3. Sleek Straight Horizontal Polished-Chrome Steam Wand Barrel + Ball-Joint Knuckle (parts.wandBallJoint)
    const wandBallJoint = new THREE.Group();
    wandBallJoint.position.set(0, 0.036, -0.082);
    const ballKnuckle = new THREE.Mesh(new THREE.SphereGeometry(0.021, 14, 12), chromeMat);
    addBalancedInkOutline(ballKnuckle, 0.0015);
    wandBallJoint.add(ballKnuckle);

    // Single straight polished-chrome rifle barrel extending forward along -Z
    const armPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0135, 0.315, 14), chromeMat);
    armPipe.rotation.x = Math.PI / 2;
    armPipe.position.set(0, 0, -0.158);
    addBalancedInkOutline(armPipe, 0.0014);
    wandBallJoint.add(armPipe);

    // Chunky Heat-Insulated Ribbed Foregrip Shroud w/ Brass Heat-Sink Collars (gives left hand true Destiny Trace-Rifle mass!)
    const rubberSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.0245, 0.0255, 0.148, 18), rubberMat);
    rubberSleeve.rotation.x = Math.PI / 2;
    rubberSleeve.position.set(0, 0, -0.132);
    addBalancedInkOutline(rubberSleeve, 0.0016);
    wandBallJoint.add(rubberSleeve);
    for (const cz of [-0.058, -0.206]) {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0275, 0.0275, 0.014, 18), brassMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0, cz);
      addBalancedInkOutline(collar, 0.0012);
      wandBallJoint.add(collar);
    }
    for (let r = 0; r < 5; r++) {
      const gripRib = new THREE.Mesh(new THREE.TorusGeometry(0.0256, 0.0024, 6, 18), rubberMat);
      gripRib.position.set(0, 0, -0.084 - r * 0.024);
      wandBallJoint.add(gripRib);
    }

    // 4-Hole Fluted Stainless Frothing Nozzle Tip
    const { geo: tipGeo } = makeCenteredLathe(
      [
        [0.014, 0.0],
        [0.0185, 0.014],
        [0.0195, 0.034],
        [0.012, 0.048],
      ],
      14
    );
    const frothingTip = new THREE.Mesh(tipGeo, chromeMat);
    frothingTip.rotation.x = Math.PI / 2;
    frothingTip.position.set(0, 0, -0.326);
    addBalancedInkOutline(frothingTip, 0.0015);
    wandBallJoint.add(frothingTip);

    // High-Velocity Elongated Directional Cryo-Steam Lance Beam (1.65m downrange) + 4 Staggered Shock-Pressure Rings + Linear Condensate Streaks!
    const muzzleFx = new THREE.Group();
    muzzleFx.position.set(0, 0, -0.352);
    const outerJet = new THREE.Mesh(
      new THREE.ConeGeometry(0.145, 1.65, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xe6fdff,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    outerJet.rotation.x = Math.PI / 2;
    outerJet.position.z = -0.82;
    outerJet.userData.skipNormalOutline = true;
    const innerJet = new THREE.Mesh(
      new THREE.ConeGeometry(0.048, 1.35, 16),
      new THREE.MeshBasicMaterial({
        color: 0x3ef5ff,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    innerJet.rotation.x = Math.PI / 2;
    innerJet.position.z = -0.66;
    innerJet.userData.skipNormalOutline = true;
    for (const [rz, rr, col] of [
      [-0.16, 0.048, 0x56f7ff],
      [-0.42, 0.078, 0xe8feff],
      [-0.74, 0.112, 0x56f7ff],
      [-1.10, 0.146, 0xd8feff],
    ] as const) {
      const sRing = new THREE.Mesh(
        new THREE.TorusGeometry(rr, 0.006, 8, 22),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.88,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      sRing.position.z = rz;
      sRing.userData.skipNormalOutline = true;
      muzzleFx.add(sRing);
    }
    muzzleFx.add(outerJet, innerJet);
    muzzleFx.visible = false;
    wandBallJoint.add(muzzleFx);
    g.add(wandBallJoint);

    // === SUBTLE ALIEN TECH (< 8%): Top horizontal bubbling cryo-condenser vial w/ RIGHT-ROUTED copper loops & RIGHT-SIDE pressure gauge (100% open left breech!) ===
    const magazine = new THREE.Group();
    magazine.position.set(0.0, 0.084, -0.025);
    const glassShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.021, 0.021, 0.098, 18),
      earthMat({ color: 0xb8fcff, transparent: true, opacity: 0.36, roughness: 0.12, depthWrite: false })
    );
    glassShell.rotation.x = Math.PI / 2;
    const capFront = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.016, 16), chromeMat);
    capFront.rotation.x = Math.PI / 2;
    capFront.position.z = -0.054;
    addBalancedInkOutline(capFront, 0.0013);
    const capRear = capFront.clone();
    capRear.position.z = 0.054;
    const gaugeGeo = new THREE.CylinderGeometry(0.0165, 0.0165, 0.088, 16);
    gaugeGeo.rotateX(Math.PI / 2);
    const gauge = new THREE.Mesh(gaugeGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, map: getCryoBubbleTex() }));

    // Both copper return loops tucked cleanly on the RIGHT side (+X) so left-hand reload path has ZERO metal intersection!
    const tubeFront = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.006, 0.080, -0.084),
          new THREE.Vector3(0.024, 0.078, -0.096),
          new THREE.Vector3(0.024, 0.054, -0.088),
          new THREE.Vector3(0.006, 0.040, -0.066),
        ]),
        12,
        0.0038,
        8,
        false
      ),
      copperMat
    );
    const tubeRear = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.006, 0.080, 0.036),
          new THREE.Vector3(0.026, 0.074, 0.048),
          new THREE.Vector3(0.026, 0.048, 0.024),
          new THREE.Vector3(0.008, 0.038, -0.006),
        ]),
        12,
        0.0038,
        8,
        false
      ),
      copperMat
    );
    magazine.add(glassShell, capFront, capRear, gauge);
    g.add(magazine, tubeFront, tubeRear);

    // Dedicated depleted/frosted spent cryo-boiler vial (popped out & flick-tossed away on reload!)
    const spentMagazine = new THREE.Group();
    spentMagazine.visible = false;
    const spentGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0205, 0.0205, 0.098, 16),
      earthMat({ color: 0x5c6876, roughness: 0.45, metalness: 0.14 })
    );
    spentGlass.rotation.x = Math.PI / 2;
    addBalancedInkOutline(spentGlass, 0.0014);
    const spentCapF = capFront.clone();
    const spentCapR = capRear.clone();
    spentMagazine.add(spentGlass, spentCapF, spentCapR);
    g.add(spentMagazine);

    // Soft painterly cryo-vapor hiss cloud when popping out depleted vial
    const steamVentFx = createPainterlyPuffCloud([
      [0.0, 0.015, 0.0, 0.14, 0xd8fcff],
      [-0.03, 0.025, 0.01, 0.1, 0x7ef6ff],
      [0.03, 0.02, -0.01, 0.1, 0xf2feff],
    ]);
    steamVentFx.position.set(0.0, 0.088, -0.025);
    steamVentFx.visible = false;
    g.add(steamVentFx);

    // RIGHT-SIDE Mounted Chrome Analog Pressure Gauge (x = +0.064 -> 100% clear of BOTH ADS sightline AND left-hand vial reload!)
    const gaugeBracket = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.018, 0.044, 0.012),
          new THREE.Vector3(0.056, 0.062, 0.006),
          new THREE.Vector3(0.064, 0.088, -0.004),
        ]),
        10,
        0.0046,
        8,
        false
      ),
      brassMat
    );
    const dialCase = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.014, 20), chromeMat);
    dialCase.rotation.x = Math.PI / 2;
    dialCase.position.set(0.064, 0.098, -0.006);
    addBalancedInkOutline(dialCase, 0.0013);
    const dialFace = new THREE.Mesh(new THREE.CircleGeometry(0.0185, 20), dialFaceMat);
    dialFace.position.set(0.064, 0.098, 0.002);
    const needle = new THREE.Group();
    needle.position.set(0.064, 0.098, 0.0035);
    const needleBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.0026, 0.014, 0.002),
      new THREE.MeshBasicMaterial({ color: 0xe03131 })
    );
    needleBar.position.y = 0.0052;
    needle.add(needleBar);
    // Low-Profile Centered Brass Front Bead & Open U-Notch Rear Sight (leaves top breech 100% unobstructed for vertical drop-in vial reload!)
    const steamFrontPost = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.026, 0.008), brassMat);
    steamFrontPost.position.set(0, 0.056, -0.358);
    const steamFrontBead = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 8, 8), new THREE.MeshBasicMaterial({ color: 0x3ef5ff }));
    steamFrontBead.position.set(0, 0.072, -0.358);
    for (const sx of [-0.011, 0.011]) {
      const notchPost = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.014, 0.006), brassMat);
      notchPost.position.set(sx, 0.098, 0.052);
      g.add(notchPost);
    }
    g.add(gaugeBracket, dialCase, dialFace, needle, steamFrontPost, steamFrontBead);

    // Firm natural right-hand wrap cleanly seated around walnut portafilter handle + left hand firmly gripping ribbed forend sleeve!
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.016, -0.046, 0.042],
        rot: [0.14, 0.02, -1.48],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.92, 1.18, 0.72, 0.0],
          [1.40, 1.62, 1.04, 0.0],
          [1.42, 1.64, 1.04, 0.0],
          [1.36, 1.56, 1.00, 0.01]
        ),
        thumb: { cmcPitch: 0.24, cmcOppose: 0.38, mcpCurl: 0.54, ipCurl: 0.56 },
        visible: true,
      },
      left: {
        pos: [-0.034, -0.004, -0.186],
        rot: [0.12, 0.24, 1.56],
        wristPitch: 0.02,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.26, 1.50, 0.96, -0.02],
          [1.32, 1.54, 1.00, 0.0],
          [1.34, 1.56, 1.00, 0.01],
          [1.28, 1.48, 0.94, 0.03]
        ),
        thumb: { cmcPitch: 0.26, cmcOppose: 0.38, mcpCurl: 0.48, ipCurl: 0.50 },
        visible: true,
      },
    };

    const rightHandRig = createArticulatedChefHand('right');
    rightHandRig.root.userData.handRig = rightHandRig;
    applyHandPose(rightHandRig, defaultPoses.right, 1);

    const leftHandRig = createArticulatedChefHand('left');
    leftHandRig.root.userData.handRig = leftHandRig;
    applyHandPose(leftHandRig, defaultPoses.left, 1);

    g.add(rightHandRig.root, leftHandRig.root);

    return {
      group: g,
      gauge,
      parts: {
        leftHand: leftHandRig.root,
        rightHand: rightHandRig.root,
        leftHandRig,
        rightHandRig,
        magazine,
        spentMagazine,
        valveKnob,
        wandBallJoint,
        needle,
        muzzleFx,
        steamVentFx,
        defaultPoses,
      },
    };
  },

  // =========================================================================
  // 7. PIE SERVER BOOMERANG (Slot 7)
  // =========================================================================
  createPieServerBoomerang(): WeaponRig {
    const g = new THREE.Group();

    const bladeMat = earthMat({
      color: 0xffffff,
      map: getBrushedSteelTex(),
      metalness: 0.50,
      roughness: 0.14,
      envMapIntensity: 0.54,
    });
    const brightSteel = earthMat({ color: 0xffffff, map: getBrushedSteelTex(), metalness: 0.40, roughness: 0.18, envMapIntensity: 0.40 });
    const rosewood = earthMat({
      color: 0xffffff,
      map: getWalnutWoodTex(),
      roughness: 0.46,
      metalness: 0.04,
      envMapIntensity: 0.18,
    });
    const brassRivet = earthMat({ color: 0xe3b959, metalness: 0.38, roughness: 0.25 });
    const slateTech = earthMat({ color: 0x262d47, metalness: 0.34, roughness: 0.36 });

    // Whole throwable Pie Server lives inside bladePivot (hidden while airborne!)
    const bladePivot = new THREE.Group();
    bladePivot.position.set(0, -0.02, 0.02);
    g.add(bladePivot);

    // Compact Ergonomic Rosewood Handle (0.115m — balanced pie-server proportion, NOT broomstick!) + 3 Brass Rivets
    const handleShape = new THREE.Shape();
    handleShape.moveTo(-0.014, 0);
    handleShape.quadraticCurveTo(-0.018, 0.058, -0.015, 0.115);
    handleShape.lineTo(0.015, 0.115);
    handleShape.quadraticCurveTo(0.018, 0.058, 0.014, 0);
    handleShape.closePath();

    const handleGeo = new THREE.ExtrudeGeometry(handleShape, {
      depth: 0.015,
      bevelEnabled: true,
      bevelThickness: 0.0024,
      bevelSize: 0.0024,
      bevelSegments: 2,
    });
    handleGeo.center();
    const handle = new THREE.Mesh(handleGeo, rosewood);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0, 0.01, 0.038);
    addBalancedInkOutline(handle, 0.0016);
    bladePivot.add(handle);

    for (const rz of [0.002, 0.038, 0.074]) {
      const riv = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.021, 10), brassRivet);
      riv.position.set(0, 0.01, rz);
      bladePivot.add(riv);
    }

    // Blade Flex Group (tang spring whip upon catch!)
    const bladeFlex = new THREE.Group();
    bladeFlex.position.set(0, 0.008, -0.022);
    bladePivot.add(bladeFlex);

    // Cranked Offset Stainless Tang Neck
    const tangCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.002, 0),
      new THREE.Vector3(0, -0.006, -0.032),
      new THREE.Vector3(0, -0.022, -0.068),
    ]);
    const tang = new THREE.Mesh(new THREE.TubeGeometry(tangCurve, 8, 0.0085, 8, false), brightSteel);
    bladeFlex.add(tang);

    // Wide Triangular Pie Server Wedge Blade + Flush Chamfered Glowing Inlay Spine (ZERO stray protruding wireframe tubes!)
    const wedgeShape = new THREE.Shape();
    wedgeShape.moveTo(-0.092, 0.0);
    wedgeShape.quadraticCurveTo(0, -0.015, 0.092, 0.0);
    wedgeShape.lineTo(0.016, 0.275);
    wedgeShape.quadraticCurveTo(0, 0.300, -0.016, 0.275);
    wedgeShape.closePath();

    const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, {
      depth: 0.0046,
      bevelEnabled: true,
      bevelThickness: 0.0014,
      bevelSize: 0.0014,
      bevelSegments: 2,
    });
    wedgeGeo.center();
    const wedge = new THREE.Mesh(wedgeGeo, bladeMat);
    wedge.rotation.x = Math.PI / 2;
    wedge.position.set(0, -0.022, -0.205);
    addBalancedInkOutline(wedge, 0.0018);
    bladeFlex.add(wedge);

    // Flush glowing cyan-violet kinetic energy ridge recessed cleanly along center spine of pie-server wedge!
    const centerEnergyStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.0056, 0.195),
      new THREE.MeshBasicMaterial({ color: 0x3ef5ff })
    );
    centerEnergyStrip.position.set(0, -0.022, -0.195);
    bladeFlex.add(centerEnergyStrip);

    // Subtle flush beveled micro-serrations tucked cleanly along both wedge edges (ZERO protruding underside spurs!)
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      for (const sx of [-1, 1]) {
        const notch = new THREE.Mesh(new THREE.BoxGeometry(0.0024, 0.0026, 0.0075), brightSteel);
        notch.position.set(sx * THREE.MathUtils.lerp(0.060, 0.022, t), -0.022, THREE.MathUtils.lerp(-0.100, -0.252, t));
        notch.rotation.y = sx * 0.24;
        bladeFlex.add(notch);
      }
    }

    // Machined Brass Bolster, Pommel Cap & 2 Recessed Weight-Relief Aero Slots + Glowing Gyro Core on Offset Elbow!
    const piePommel = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.020, 0.014), brassRivet);
    piePommel.position.set(0, 0.01, 0.122);
    const pieBolster = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.020, 0.016), brassRivet);
    pieBolster.position.set(0, 0.01, -0.022);
    bladePivot.add(piePommel, pieBolster);

    // Aerodynamic recessed fuller weight-relief slots & glowing violet-cyan gyro core node on wedge blade!
    for (const sx of [-0.022, 0.022]) {
      const aeroSlot = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.0052, 0.088), slateTech);
      aeroSlot.position.set(sx, -0.022, -0.156);
      aeroSlot.rotation.y = sx < 0 ? -0.18 : 0.18;
      bladeFlex.add(aeroSlot);
    }
    const elbowCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.009, 14),
      slateTech
    );
    elbowCore.position.set(0, -0.016, -0.072);
    const elbowGlow = new THREE.Mesh(
      new THREE.TorusGeometry(0.013, 0.0028, 8, 18),
      new THREE.MeshBasicMaterial({ color: 0xb068ff })
    );
    elbowGlow.rotation.x = Math.PI / 2;
    elbowGlow.position.set(0, -0.012, -0.072);
    bladeFlex.add(elbowCore, elbowGlow);

    // === SUBTLE ALIEN TECH (< 8%): Tactile Knurled Brass Finger-Ring Gyro Bolster (nudged 4mm forward for crisp knuckle clearance!) ===
    const gyroRing = new THREE.Group();
    gyroRing.position.set(0, 0.004, -0.030);
    const ringHousing = new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.0048, 10, 24), brassRivet);
    const gauge = new THREE.Mesh(
      new THREE.TorusGeometry(0.029, 0.0022, 6, 24),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    gyroRing.add(ringHousing, gauge);
    bladePivot.add(gyroRing);

    // Kinetic Purple-Cyan Spin Flourish Halo activated during reload finger-ring spin (zero detached-prop feel!)
    const muzzleFx = new THREE.Group();
    muzzleFx.position.set(0, 0.004, -0.030);
    const spinHaloOuter = new THREE.Mesh(
      new THREE.RingGeometry(0.095, 0.175, 28),
      new THREE.MeshBasicMaterial({
        color: 0xb068ff,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    spinHaloOuter.rotation.x = Math.PI / 2;
    spinHaloOuter.userData.skipNormalOutline = true;
    const spinHaloInner = new THREE.Mesh(
      new THREE.TorusGeometry(0.135, 0.0055, 8, 28),
      new THREE.MeshBasicMaterial({
        color: 0x4ef6ff,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    spinHaloInner.rotation.x = Math.PI / 2;
    spinHaloInner.userData.skipNormalOutline = true;
    muzzleFx.add(spinHaloOuter, spinHaloInner);
    muzzleFx.visible = false;
    bladePivot.add(muzzleFx);

    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.020, 0.006, 0.062],
        rot: [0.06, -0.08, -1.32],
        wristPitch: 0.04,
        wristYaw: -0.02,
        fingers: makeFingers(
          [1.08, 1.32, 0.86, -0.03], // index hooks cleanly through brass gyro spin-ring!
          [1.30, 1.52, 0.98, 0.0],
          [1.32, 1.52, 0.98, 0.01],
          [1.26, 1.44, 0.92, 0.03]
        ),
        thumb: { cmcPitch: 0.28, cmcOppose: 0.42, mcpCurl: 0.48, ipCurl: 0.50 },
        visible: true,
      },
      left: {
        pos: [-0.2, -0.16, -0.06],
        rot: [0.16, 0.35, 1.35],
        fingers: makeFingers(
          [0.35, 0.4, 0.25, 0.05],
          [0.4, 0.45, 0.3, 0.0],
          [0.45, 0.5, 0.32, 0.02],
          [0.5, 0.55, 0.35, 0.05]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.24, mcpCurl: 0.2, ipCurl: 0.2 },
        visible: false,
      },
    };

    const rightHandRig = createArticulatedChefHand('right');
    rightHandRig.root.userData.handRig = rightHandRig;
    applyHandPose(rightHandRig, defaultPoses.right, 1);

    const leftHandRig = createArticulatedChefHand('left');
    leftHandRig.root.userData.handRig = leftHandRig;
    applyHandPose(leftHandRig, defaultPoses.left, 1);

    g.add(rightHandRig.root, leftHandRig.root);

    return {
      group: g,
      gauge,
      parts: {
        leftHand: leftHandRig.root,
        rightHand: rightHandRig.root,
        leftHandRig,
        rightHandRig,
        bladePivot,
        bladeFlex,
        gyroRing,
        spinCore: gyroRing,
        muzzleFx,
        defaultPoses,
      },
    };
  },

  // =========================================================================
  // 8. RETRO ELECTRIC HAND MIXER (Slot 8)
  // =========================================================================
  createRetroHandMixer(): WeaponRig {
    const g = new THREE.Group();

    const creamMat = earthMat({
      color: 0xffffff,
      map: getVintageCreamEnamelTex(),
      roughness: 0.18,
      metalness: 0.10,
      envMapIntensity: 0.52,
    });
    const cherryRed = earthMat({
      color: 0xffffff,
      map: getCrimsonAnodizedTex(),
      roughness: 0.18,
      metalness: 0.24,
      envMapIntensity: 0.48,
    });
    const chromeMat = earthMat({
      color: 0xffffff,
      map: getBrushedSteelTex(),
      metalness: 0.40,
      roughness: 0.16,
      envMapIntensity: 0.40,
    });
    const darkPlastic = earthMat({ color: 0x22222b, roughness: 0.48, metalness: 0.08 });
    const copperMat = earthMat({ color: 0xd47d48, metalness: 0.38, roughness: 0.26 });

    // 1. Sleek 0.80x Scaled Streamlined 1950s Sculpted Cherry-Red & Cream Mixer Shell (slim arch handle so right fingers genuinely wrap THROUGH cutout!)
    const bodyGroup = new THREE.Group();
    bodyGroup.scale.set(0.78, 0.82, 0.84);
    g.add(bodyGroup);

    const lowerShape = new THREE.Shape();
    lowerShape.moveTo(-0.105, 0.004);
    lowerShape.lineTo(0.105, 0.004);
    lowerShape.quadraticCurveTo(0.108, -0.036, 0.072, -0.044);
    lowerShape.lineTo(-0.018, -0.044);
    lowerShape.quadraticCurveTo(-0.045, -0.056, -0.078, -0.054);
    lowerShape.quadraticCurveTo(-0.108, -0.048, -0.105, 0.004);
    const lowerGeo = new THREE.ExtrudeGeometry(lowerShape, {
      depth: 0.054,
      curveSegments: 24,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.013,
      bevelSegments: 6,
    });
    lowerGeo.center();
    const lowerHull = new THREE.Mesh(lowerGeo, cherryRed);
    lowerHull.rotation.y = -Math.PI / 2;
    lowerHull.position.set(0, -0.024, 0.0);
    addBalancedInkOutline(lowerHull, 0.0017);
    bodyGroup.add(lowerHull);

    // Swept Gleaming Chrome Waistband Trim Strip wrapping smoothly around curved body
    const trimShape = new THREE.Shape();
    trimShape.moveTo(-0.108, -0.006);
    trimShape.lineTo(0.108, -0.006);
    trimShape.lineTo(0.108, 0.007);
    trimShape.lineTo(-0.108, 0.007);
    trimShape.closePath();
    const trimGeo = new THREE.ExtrudeGeometry(trimShape, {
      depth: 0.064,
      curveSegments: 20,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.004,
      bevelSegments: 4,
    });
    trimGeo.center();
    const trimBand = new THREE.Mesh(trimGeo, chromeMat);
    trimBand.rotation.y = -Math.PI / 2;
    trimBand.position.set(0, 0.004, 0.0);
    addBalancedInkOutline(trimBand, 0.0012);
    bodyGroup.add(trimBand);

    // 2. One-Piece Curved Vintage Cream Upper Teardrop Body + Generous Open Arch Handle Cutout (retro_hand_mixer_fps_keyframe_v2!)
    const upperShape = new THREE.Shape();
    upperShape.moveTo(-0.104, 0.006);
    upperShape.bezierCurveTo(-0.106, 0.064, -0.076, 0.108, -0.020, 0.112);
    upperShape.lineTo(0.076, 0.100);
    upperShape.bezierCurveTo(0.112, 0.092, 0.112, 0.042, 0.104, 0.006);
    upperShape.closePath();

    // Generous open handle arch hole so curled right fingers visibly wrap THROUGH the handle!
    const handleHole = new THREE.Path();
    handleHole.moveTo(-0.042, 0.034);
    handleHole.bezierCurveTo(-0.042, 0.080, -0.006, 0.086, 0.036, 0.080);
    handleHole.bezierCurveTo(0.076, 0.074, 0.080, 0.054, 0.072, 0.030);
    handleHole.bezierCurveTo(0.064, 0.022, 0.020, 0.024, -0.016, 0.024);
    handleHole.bezierCurveTo(-0.034, 0.024, -0.042, 0.028, -0.042, 0.034);
    upperShape.holes.push(handleHole);

    const upperGeo = new THREE.ExtrudeGeometry(upperShape, {
      depth: 0.046,
      curveSegments: 24,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.010,
      bevelSegments: 6,
    });
    upperGeo.center();
    const archMesh = new THREE.Mesh(upperGeo, creamMat);
    archMesh.rotation.y = -Math.PI / 2;
    archMesh.position.set(0, 0.056, 0.0);
    addBalancedInkOutline(archMesh, 0.0017);
    bodyGroup.add(archMesh);

    // Sculpted Curved Cherry-Red Top Handle Ridge Crest sitting cleanly atop cream arch
    const crestCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.096, -0.074),
      new THREE.Vector3(0, 0.122, -0.022),
      new THREE.Vector3(0, 0.116, 0.042),
      new THREE.Vector3(0, 0.100, 0.086),
    ]);
    const topRedCap = new THREE.Mesh(new THREE.TubeGeometry(crestCurve, 20, 0.014, 12, false), cherryRed);
    topRedCap.scale.set(1.22, 0.65, 1.0);
    addBalancedInkOutline(topRedCap, 0.0012);
    bodyGroup.add(topRedCap);

    // Curved Cooling Louver Slots on Front Nose & Rear Vent Grille
    for (const sx of [-0.042, 0.042]) {
      for (let i = 0; i < 4; i++) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.0045, 0.032), darkPlastic);
        slot.position.set(sx, 0.018 + i * 0.009, -0.068);
        bodyGroup.add(slot);
      }
    }
    for (let i = 0; i < 3; i++) {
      const rearSlot = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.0045, 0.006), darkPlastic);
      rearSlot.position.set(0, 0.014 + i * 0.009, 0.112);
      bodyGroup.add(rearSlot);
    }

    // Tactile 5-Speed Thumb Slider (parts.bolt) + Round Eject Button
    const bolt = new THREE.Group();
    bolt.position.set(0, 0.104, -0.016);
    const sliderKnob = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.012, 0.022), darkPlastic);
    addBalancedInkOutline(sliderKnob, 0.0012);
    bolt.add(sliderKnob);
    g.add(bolt);

    const ejectBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0105, 0.011, 16), darkPlastic);
    ejectBtn.position.set(0, 0.098, -0.048);
    addBalancedInkOutline(ejectBtn, 0.0011);
    g.add(ejectBtn);

    // 2. Heavy-Gauge Twin Counter-Rotating Gleaming Chrome Turbo-Whisk Beaters w/ Machined Chuck Collars & Glowing Arc Coils!
    const buildBeater = (xPos: number) => {
      const beater = new THREE.Group();
      beater.position.set(xPos, -0.022, -0.092);
      const chuckCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 0.018, 14), chromeMat);
      chuckCollar.rotation.x = Math.PI / 2;
      chuckCollar.position.z = -0.008;
      addBalancedInkOutline(chuckCollar, 0.0011);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0056, 0.0056, 0.175, 10), chromeMat);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = -0.088;
      const arcCoil = new THREE.Mesh(
        new THREE.TorusGeometry(0.016, 0.0028, 6, 16),
        new THREE.MeshBasicMaterial({ color: 0x3ef5ff })
      );
      arcCoil.position.z = -0.186;
      beater.add(chuckCollar, shaft, arcCoil);

      for (let w = 0; w < 2; w++) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0056, 8, 22), chromeMat);
        hoop.scale.set(0.84, 1.48, 1.0);
        hoop.rotation.x = Math.PI / 2;
        hoop.rotation.y = (w * Math.PI) / 2;
        hoop.position.z = -0.188;
        addBalancedInkOutline(hoop, 0.0012);
        beater.add(hoop);
      }
      return beater;
    };

    const agitator = buildBeater(-0.032);
    const spinCore = buildBeater(0.032);
    g.add(agitator, spinCore);

    // Jagged Cyan Electric Lightning Arcs Bridging BOTH Beaters + Plasma Spark Burst (retro_hand_mixer_fps_keyframe_v2!)
    const muzzleFx = new THREE.Group();
    muzzleFx.position.set(0, -0.022, -0.285);
    const arcMat = new THREE.MeshBasicMaterial({
      color: 0x62f8ff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const arcPaths = [
      [[-0.058, 0.022, 0.02], [-0.024, 0.038, -0.01], [0.004, 0.012, 0.015], [0.032, 0.036, -0.012], [0.058, 0.018, 0.01]],
      [[-0.054, -0.018, -0.01], [-0.018, -0.034, 0.02], [0.010, -0.008, -0.015], [0.042, -0.032, 0.015], [0.062, -0.012, -0.01]],
      [[-0.032, 0.002, -0.045], [-0.010, 0.024, -0.058], [0.016, -0.018, -0.052], [0.038, 0.010, -0.042]],
    ];
    for (const pts of arcPaths) {
      const curve = new THREE.CatmullRomCurve3(pts.map(([ax, ay, az]) => new THREE.Vector3(ax, ay, az)));
      const boltMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.0032, 6, false), arcMat);
      boltMesh.userData.skipNormalOutline = true;
      muzzleFx.add(boltMesh);
    }
    const mixerSparks = createPainterlyPuffCloud([
      [0.0, 0.0, -0.02, 0.19, 0x56f7ff],
      [-0.036, 0.016, -0.03, 0.14, 0xd8feff],
      [0.036, -0.016, -0.03, 0.14, 0x3ef3ff],
    ]);
    const blurL = new THREE.Mesh(
      new THREE.RingGeometry(0.016, 0.046, 18),
      new THREE.MeshBasicMaterial({
        color: 0xdaf8ff,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    blurL.position.set(-0.032, 0, 0.01);
    blurL.userData.skipNormalOutline = true;
    const blurR = blurL.clone();
    blurR.position.x = 0.032;
    blurR.userData.skipNormalOutline = true;
    muzzleFx.add(mixerSparks, blurL, blurR);
    muzzleFx.visible = false;
    g.add(muzzleFx);

    // Pop-Up Brass & Cyan Top ADS Sighting Ring perched cleanly above front nose crest (unobstructed ADS sightline!)
    const mixerSightPost = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.022, 0.008), chromeMat);
    mixerSightPost.position.set(0, 0.106, -0.068);
    const mixerSightRing = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.0030, 8, 20), chromeMat);
    mixerSightRing.position.set(0, 0.124, -0.068);
    const mixerSightDot = new THREE.Mesh(new THREE.SphereGeometry(0.0034, 8, 8), new THREE.MeshBasicMaterial({ color: 0x3ef5ff }));
    mixerSightDot.position.set(0, 0.124, -0.068);
    // Ergonomic Rear Vertical Rubberized Pistol Grip Extension behind mixer heel (keeps right hand & forearm tucked DOWNWARD cleanly out of ADS sightline with ZERO housing clip & ZERO dangling cuff!)
    const rearGripPost = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.095, 16), darkPlastic);
    rearGripPost.rotation.x = 0.24;
    rearGripPost.position.set(0, -0.024, 0.092);
    addBalancedInkOutline(rearGripPost, 0.0014);
    const foregripStub = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.013, 0.066, 14), darkPlastic);
    foregripStub.rotation.set(0.28, 0, 0.32);
    foregripStub.position.set(-0.022, -0.062, -0.026);
    addBalancedInkOutline(foregripStub, 0.0013);
    g.add(mixerSightPost, mixerSightRing, mixerSightDot, rearGripPost, foregripStub);

    // === SUBTLE ALIEN TECH (< 8%): Heroic Mid-Flank Lateral Cryo-Battery Bay (z = -0.012 -> 100% centered in reload frame & locked into left fingertips!) ===
    const hoseStrap = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.0038, 8, 22), chromeMat);
    hoseStrap.scale.set(0.84, 0.92, 1.0);
    hoseStrap.position.set(0, 0.004, -0.010);
    const coilWire = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.044, 0.012, -0.012),
          new THREE.Vector3(-0.042, 0.002, -0.042),
          new THREE.Vector3(-0.034, -0.010, -0.068),
        ]),
        10,
        0.0028,
        6,
        false
      ),
      copperMat
    );
    const baySocket = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.020, 0.018, 16), chromeMat);
    baySocket.rotation.z = Math.PI / 2;
    baySocket.position.set(-0.046, 0.014, -0.012);
    const bayGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.008, 14),
      new THREE.MeshBasicMaterial({ color: 0x3ef5ff })
    );
    bayGlow.rotation.z = Math.PI / 2;
    bayGlow.position.set(-0.052, 0.014, -0.012);
    g.add(hoseStrap, coilWire, baySocket, bayGlow);

    const magazine = new THREE.Group();
    magazine.position.set(-0.056, 0.014, -0.012);
    magazine.rotation.set(0, 0, Math.PI / 2);
    const clampBand = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.012, 14), chromeMat);
    const cellShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0155, 0.0155, 0.056, 16),
      earthMat({ color: 0xb8fcff, transparent: true, opacity: 0.36, roughness: 0.12, depthWrite: false })
    );
    cellShell.position.y = 0.026;
    const gauge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0125, 0.0125, 0.048, 14),
      new THREE.MeshBasicMaterial({ color: 0xffffff, map: getCryoBubbleTex() })
    );
    gauge.position.y = 0.026;
    const cellCap = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.010, 14), chromeMat);
    cellCap.position.y = 0.054;
    addBalancedInkOutline(cellCap, 0.0012);
    magazine.add(clampBand, cellShell, gauge, cellCap);
    g.add(magazine);

    const spentMagazine = new THREE.Group();
    spentMagazine.visible = false;
    const spentCellBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0155, 0.0155, 0.056, 14),
      earthMat({ color: 0x3b4150, roughness: 0.55, metalness: 0.18 })
    );
    spentCellBody.position.y = 0.026;
    addBalancedInkOutline(spentCellBody, 0.0012);
    const spentClamp = clampBand.clone();
    const spentCellCap = cellCap.clone();
    spentMagazine.add(spentClamp, spentCellBody, spentCellCap);
    g.add(spentMagazine);

    // Right hand cleanly gripping rear pistol heel (standard downward forearm tuck -> ZERO ADS sleeve block, ZERO dangling cuff, ZERO housing clip!); Left hand on lower foregrip!
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.026, -0.036, 0.122],
        rot: [0.12, -0.06, -1.44],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.26, 1.50, 0.96, -0.02],
          [1.32, 1.56, 1.00, 0.0],
          [1.34, 1.56, 1.00, 0.01],
          [1.28, 1.48, 0.94, 0.03]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.34, mcpCurl: 0.42, ipCurl: 0.46 },
        visible: true,
      },
      left: {
        pos: [-0.046, -0.074, 0.014],
        rot: [0.14, 0.24, 1.46],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.18, 1.42, 0.92, -0.02],
          [1.24, 1.48, 0.96, 0.0],
          [1.26, 1.48, 0.96, 0.01],
          [1.20, 1.42, 0.90, 0.03]
        ),
        thumb: { cmcPitch: 0.24, cmcOppose: 0.36, mcpCurl: 0.46, ipCurl: 0.50 },
        visible: true,
      },
    };

    const rightHandRig = createArticulatedChefHand('right');
    rightHandRig.root.userData.handRig = rightHandRig;
    applyHandPose(rightHandRig, defaultPoses.right, 1);

    const leftHandRig = createArticulatedChefHand('left');
    leftHandRig.root.userData.handRig = leftHandRig;
    applyHandPose(leftHandRig, defaultPoses.left, 1);

    g.add(rightHandRig.root, leftHandRig.root);

    return {
      group: g,
      gauge,
      parts: {
        leftHand: leftHandRig.root,
        rightHand: rightHandRig.root,
        leftHandRig,
        rightHandRig,
        magazine,
        spentMagazine,
        bolt,
        agitator,
        spinCore,
        muzzleFx,
        defaultPoses,
      },
    };
  },

  // =========================================================================
  // 9. COOKIE PRESS / SPRITZ GUN (Slot 9)
  // =========================================================================
  createCookiePressRailgun(): WeaponRig {
    const g = new THREE.Group();

    const brushedAlum = earthMat({
      color: 0xffffff,
      map: getBrushedSteelTex(),
      metalness: 0.40,
      roughness: 0.22,
      envMapIntensity: 0.38,
    });
    const gunmetalPbr = ProceduralPBR.structuralSteelPbr(1, 1);
    const darkGrip = earthMat({
      color: 0x6c7c92,
      map: gunmetalPbr.map,
      normalMap: gunmetalPbr.normalMap,
      normalScale: 0.9,
      roughnessMap: gunmetalPbr.roughnessMap,
      metalness: 0.56,
      envMapIntensity: 0.68,
    });
    const clearAcrylic = earthMat({
      color: 0xf4fbff,
      transparent: true,
      opacity: 0.22,
      roughness: 0.10,
      metalness: 0.06,
      depthWrite: false,
    });
    const doughMat = earthMat({
      color: 0xffffff,
      map: getCookieDoughTex(),
      roughness: 0.58,
      metalness: 0.0,
    });

    // 1. Sculpted Ergonomic Pistol Grip & Open Mechanical Cast-Aluminum Ratchet Frame (ZERO black boxes! cookie_press_fps_keyframe_v3!)
    const gripShape = new THREE.Shape();
    gripShape.moveTo(-0.016, 0.055);
    gripShape.lineTo(0.022, 0.055);
    gripShape.quadraticCurveTo(0.032, 0.012, 0.026, -0.056);
    gripShape.quadraticCurveTo(0.012, -0.064, -0.012, -0.058);
    gripShape.quadraticCurveTo(-0.022, -0.005, -0.016, 0.055);
    const gripGeo = new THREE.ExtrudeGeometry(gripShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.003,
      bevelSegments: 3,
    });
    gripGeo.center();
    const grip = new THREE.Mesh(gripGeo, darkGrip);
    grip.rotation.y = Math.PI / 2;
    grip.position.set(0, -0.068, 0.036);
    grip.rotation.x = 0.24;
    addBalancedInkOutline(grip, 0.0015);
    g.add(grip);

    // Open-Frame Arched Ratchet Housing Cheek Plates w/ Visible Window & Silver Pivot Rivets
    const frameShape = new THREE.Shape();
    frameShape.moveTo(-0.042, -0.024);
    frameShape.lineTo(0.038, -0.024);
    frameShape.quadraticCurveTo(0.048, 0.018, 0.026, 0.042);
    frameShape.lineTo(-0.034, 0.046);
    frameShape.quadraticCurveTo(-0.048, 0.018, -0.042, -0.024);
    const frameHole = new THREE.Path();
    frameHole.absellipse(0.0, 0.012, 0.020, 0.016, 0, Math.PI * 2, false, 0);
    frameShape.holes.push(frameHole);
    const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.0025,
      bevelSegments: 2,
    });
    frameGeo.center();
    const frameRear = new THREE.Mesh(frameGeo, darkGrip);
    frameRear.rotation.y = Math.PI / 2;
    frameRear.position.set(0, 0.012, 0.014);
    addBalancedInkOutline(frameRear, 0.0014);
    g.add(frameRear);

    // Silver Mechanical Pivot Bolts & Return Coil Spring inside open frame
    for (const [py, pz] of [[-0.008, 0.002], [0.038, 0.028], [-0.016, 0.030]] as const) {
      const boltPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.032, 10), brushedAlum);
      boltPin.rotation.z = Math.PI / 2;
      boltPin.position.set(0, py, pz);
      g.add(boltPin);
    }

    // Curved Hinged Squeeze Trigger Lever (parts.trigger, cookie_press_fps_keyframe_v3!)
    const trigger = new THREE.Group();
    trigger.position.set(0, -0.012, -0.004);
    const trigCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.004, 0),
      new THREE.Vector3(0, -0.026, -0.016),
      new THREE.Vector3(0, -0.062, -0.026),
      new THREE.Vector3(0, -0.080, -0.036),
    ]);
    const trigBar = new THREE.Mesh(new THREE.TubeGeometry(trigCurve, 10, 0.0065, 8, false), darkGrip);
    addBalancedInkOutline(trigBar, 0.0012);
    trigger.add(trigBar);
    g.add(trigger);

    // Exposed Toothed Steel Ratchet Pinion Gear (parts.spinCore)
    const spinCore = new THREE.Group();
    spinCore.position.set(0, 0.016, 0.014);
    const pinion = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.036, 16), brushedAlum);
    pinion.rotation.z = Math.PI / 2;
    spinCore.add(pinion);
    for (let t = 0; t < 10; t++) {
      const ang = (t / 10) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.0045, 0.0055), brushedAlum);
      tooth.position.set(0, Math.cos(ang) * 0.0175, Math.sin(ang) * 0.0175);
      tooth.rotation.x = ang;
      spinCore.add(tooth);
    }
    g.add(spinCore);

    // Advancing Compact Notched Stainless Ratchet Plunger Rod + Turned Rear Disc Knob (tucked cleanly inside Destiny receiver length!)
    const bolt = new THREE.Group();
    bolt.position.set(0, 0.025, 0.068);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.010, 0.108), brushedAlum);
    addBalancedInkOutline(rod, 0.0011);
    for (let n = 0; n < 8; n++) {
      const notch = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.0045, 0.004), brushedAlum);
      notch.position.set(0, -0.0065, -0.042 + n * 0.0115);
      bolt.add(notch);
    }
    const { geo: knobGeo } = makeCenteredLathe(
      [
        [0.008, 0.0],
        [0.014, 0.014],
        [0.024, 0.020],
        [0.025, 0.028],
        [0.001, 0.029],
      ],
      18
    );
    const thumbPad = new THREE.Mesh(knobGeo, brushedAlum);
    thumbPad.rotation.x = Math.PI / 2;
    thumbPad.position.z = 0.056;
    addBalancedInkOutline(thumbPad, 0.0013);
    bolt.add(rod, thumbPad);
    g.add(bolt);

    // 2. Crystal-Clear Acrylic Tubular Cookie Press Barrel w/ Knurled Stainless Rear Collar
    const rearCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.041, 0.032, 24), brushedAlum);
    rearCollar.rotation.x = Math.PI / 2;
    rearCollar.position.set(0, 0.025, -0.042);
    addBalancedInkOutline(rearCollar, 0.0015);
    g.add(rearCollar);

    const acrylicTube = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.23, 24), clearAcrylic);
    acrylicTube.rotation.x = Math.PI / 2;
    acrylicTube.position.set(0, 0.025, -0.17);
    acrylicTube.renderOrder = 2;
    addBalancedInkOutline(acrylicTube, 0.0015);
    g.add(acrylicTube);
    // 3 External Brushed-Steel Barrel Tie-Rods + Brass Barrel Clamp Ring (pro mechanical pastry press hardware!)
    const brassAccent = earthMat({ color: 0xffffff, map: getWeatheredBrassTex(), metalness: 0.46, roughness: 0.22, envMapIntensity: 0.48 });
    for (const deg of [35, 145, 270]) {
      const a = (deg * Math.PI) / 180;
      const tieRod = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.24, 8), brushedAlum);
      tieRod.rotation.x = Math.PI / 2;
      tieRod.position.set(Math.cos(a) * 0.039, 0.025 + Math.sin(a) * 0.039, -0.17);
      g.add(tieRod);
    }
    const midBrassBand = new THREE.Mesh(new THREE.TorusGeometry(0.0395, 0.0038, 8, 24), brassAccent);
    midBrassBand.position.set(0, 0.025, -0.17);
    g.add(midBrassBand);

    // Visible Stack of Sculpted Golden Butter-Cookie Dough Discs + Internal Plunger Shaft inside Clear Barrel!
    const magazine = new THREE.Group();
    magazine.position.set(0, 0.025, -0.28);
    const shaftGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.21, 10);
    shaftGeo.rotateX(Math.PI / 2);
    shaftGeo.translate(0, 0, 0.105);
    const gauge = new THREE.Mesh(shaftGeo, brushedAlum);
    for (let d = 0; d < 8; d++) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.0305, 0.0305, 0.017, 18), doughMat);
      disc.rotation.x = Math.PI / 2;
      disc.position.z = 0.014 + d * 0.021;
      gauge.add(disc);
    }
    const pusherPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.008, 18), brushedAlum);
    pusherPlate.rotation.x = Math.PI / 2;
    pusherPlate.position.z = 0.184;
    gauge.add(pusherPlate);
    gauge.renderOrder = 1;
    magazine.add(gauge);
    g.add(magazine);

    // Knurled Star-Cut Stainless Front Die Cap (parts.hopperLid)
    const hopperLid = new THREE.Group();
    hopperLid.position.set(0, 0.025, -0.295);
    const { geo: dieCapGeo } = makeCenteredLathe(
      [
        [0.037, 0.0],
        [0.042, 0.005],
        [0.042, 0.028],
        [0.037, 0.033],
      ],
      28
    );
    const dcPos = dieCapGeo.attributes.position;
    for (let i = 0; i < dcPos.count; i++) {
      const dx = dcPos.getX(i);
      const dz = dcPos.getZ(i);
      const th = Math.atan2(dz, dx);
      const knurl = 1 + Math.cos(th * 24) * 0.032;
      dcPos.setX(i, dx * knurl);
      dcPos.setZ(i, dz * knurl);
    }
    dieCapGeo.computeVertexNormals();
    const capRing = new THREE.Mesh(dieCapGeo, brushedAlum);
    capRing.rotation.x = Math.PI / 2;
    addBalancedInkOutline(capRing, 0.0015);
    const starBore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.035, 8),
      new THREE.MeshBasicMaterial({ color: 0x161421 })
    );
    starBore.rotation.x = Math.PI / 2;
    // Chunky Brass Star-Die Extruder Turret Collar + Glowing Thermal Oven-Coil Muzzle Ring!
    const brassTurret = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.0046, 8, 24), brassAccent);
    brassTurret.position.z = -0.008;
    const ovenCoil = new THREE.Mesh(
      new THREE.TorusGeometry(0.028, 0.0032, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0xff62b4 })
    );
    ovenCoil.position.z = -0.017;
    hopperLid.add(capRing, starBore, brassTurret, ovenCoil);
    g.add(hopperLid);

    // === EXOTIC DESTINY HOLOGRAPHIC RAILGUN REFLEX SIGHT + ACCELERATOR COILS ===
    const bridgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.056, 0.016),
      new THREE.Vector3(0, 0.076, -0.036),
      new THREE.Vector3(0, 0.075, -0.255),
      new THREE.Vector3(0, 0.068, -0.292),
    ]);
    const railBar = new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 16, 0.0072, 8, false), brushedAlum);
    addBalancedInkOutline(railBar, 0.0012);
    // Generous Crystal-Clear Bungie Holographic Reflex Optic Housing (wide unobstructed additive sight window!)
    const holoHoodL = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.058, 0.040), darkGrip);
    holoHoodL.position.set(-0.038, 0.102, -0.074);
    const holoHoodR = holoHoodL.clone();
    holoHoodR.position.x = 0.038;
    const holoHoodTop = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.006, 0.040), darkGrip);
    holoHoodTop.position.set(0, 0.132, -0.074);
    const holoLens = new THREE.Mesh(
      new THREE.PlaneGeometry(0.070, 0.054),
      new THREE.MeshBasicMaterial({
        color: 0x3ef5ff,
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    holoLens.position.set(0, 0.102, -0.074);
    holoLens.userData.skipNormalOutline = true;
    const holoRetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.014, 0.0168, 28),
      new THREE.MeshBasicMaterial({ color: 0xff5da2, side: THREE.DoubleSide })
    );
    holoRetRing.position.set(0, 0.102, -0.075);
    holoRetRing.userData.skipNormalOutline = true;
    const holoRetDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.0034, 14),
      new THREE.MeshBasicMaterial({ color: 0x3ef5ff, side: THREE.DoubleSide })
    );
    holoRetDot.position.set(0, 0.102, -0.076);
    holoRetDot.userData.skipNormalOutline = true;
    const frontSightRing = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0028, 8, 18), brassAccent);
    frontSightRing.position.set(0, 0.095, -0.280);
    const coilMagenta = new THREE.Mesh(
      new THREE.TorusGeometry(0.011, 0.0036, 8, 16),
      new THREE.MeshBasicMaterial({ color: 0xb068ff })
    );
    coilMagenta.position.set(0, 0.074, -0.268);
    const coilCyan = new THREE.Mesh(
      new THREE.TorusGeometry(0.011, 0.0036, 8, 16),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    coilCyan.position.set(0, 0.072, -0.284);
    g.add(railBar, holoHoodL, holoHoodR, holoHoodTop, holoLens, holoRetRing, holoRetDot, frontSightRing, coilMagenta, coilCyan);

    // Signature Golden-Amber Buttery Cookie Artillery Muzzle Pop + Crisp Flying Cookie-Disc Projectile + Toasted Crumb Sparks (NO pink frosting glow!)
    const muzzleFx = new THREE.Group();
    muzzleFx.position.set(0, 0.025, -0.33);
    const cookieBlastCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.042, 0.38, 12),
      new THREE.MeshBasicMaterial({
        color: 0xffb838,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    cookieBlastCone.rotation.x = -Math.PI / 2;
    cookieBlastCone.position.z = -0.17;
    cookieBlastCone.userData.skipNormalOutline = true;
    const flyingCookie = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.011, 16), doughMat);
    flyingCookie.rotation.x = Math.PI / 2 + 0.36;
    flyingCookie.position.set(0, 0.014, -0.36);
    addBalancedInkOutline(flyingCookie, 0.0014);
    const cookieShock = new THREE.Mesh(
      new THREE.TorusGeometry(0.056, 0.0055, 8, 20),
      new THREE.MeshBasicMaterial({
        color: 0xffe084,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    cookieShock.position.z = -0.09;
    cookieShock.userData.skipNormalOutline = true;
    const railPuff = createPainterlyPuffCloud([
      [0, 0, -0.02, 0.22, 0xffd268],
      [-0.045, 0.028, -0.08, 0.14, 0xffa632],
      [0.045, -0.024, -0.08, 0.14, 0xffe8a6],
      [0.0, 0.036, -0.14, 0.12, 0x8f5222],
    ]);
    muzzleFx.add(cookieBlastCone, flyingCookie, cookieShock, railPuff);
    muzzleFx.visible = false;
    g.add(muzzleFx);

    // Right palm seated cleanly behind pistol backstrap; Left palm cradled 1.2cm lower beneath acrylic tube (ZERO fingertips poking into barrel!)
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.015, -0.058, 0.044],
        rot: [0.16, 0.04, -1.48],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.90, 1.16, 0.72, 0.01], // index tip seated squarely on ratchet squeeze bar
          [1.38, 1.60, 1.04, 0.0],
          [1.40, 1.62, 1.04, 0.01],
          [1.32, 1.54, 0.98, 0.03]
        ),
        thumb: { cmcPitch: 0.24, cmcOppose: 0.40, mcpCurl: 0.56, ipCurl: 0.58 },
        visible: true,
      },
      left: {
        pos: [-0.048, -0.054, -0.118],
        rot: [0.14, 0.34, 1.48],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.74, 0.90, 0.58, -0.03],
          [0.80, 0.96, 0.62, 0.0],
          [0.84, 0.98, 0.64, 0.02],
          [0.80, 0.92, 0.60, 0.04]
        ),
        thumb: { cmcPitch: 0.24, cmcOppose: 0.34, mcpCurl: 0.36, ipCurl: 0.38 },
        visible: true,
      },
    };

    const rightHandRig = createArticulatedChefHand('right');
    rightHandRig.root.userData.handRig = rightHandRig;
    applyHandPose(rightHandRig, defaultPoses.right, 1);

    const leftHandRig = createArticulatedChefHand('left');
    leftHandRig.root.userData.handRig = leftHandRig;
    applyHandPose(leftHandRig, defaultPoses.left, 1);

    g.add(rightHandRig.root, leftHandRig.root);

    return {
      group: g,
      gauge,
      parts: {
        leftHand: leftHandRig.root,
        rightHand: rightHandRig.root,
        leftHandRig,
        rightHandRig,
        magazine,
        bolt,
        trigger,
        spinCore,
        hopperLid,
        muzzleFx,
        defaultPoses,
      },
    };
  },

  // =========================================================================
  // 10. CAFÉ WHIPPED CREAM SIPHON (Slot 10)
  // =========================================================================
  createWhippedCreamSiphon(): WeaponRig {
    const g = new THREE.Group();

    const cherryAluminum = earthMat({
      color: 0xffffff,
      map: getCrimsonAnodizedTex(),
      metalness: 0.44,
      roughness: 0.16,
      envMapIntensity: 0.56,
    });
    const chromeMat = earthMat({
      color: 0xffffff,
      map: getBrushedSteelTex(),
      metalness: 0.46,
      roughness: 0.14,
      envMapIntensity: 0.48,
    });
    const rubberBandMat = earthMat({ color: 0x20222a, roughness: 0.72, metalness: 0.06 });
    const dialFaceMat = earthMat({ color: 0xffffff, map: getPressureDialTex(), roughness: 0.25, metalness: 0.08 });

    // 1. Glossy Anodized Brushed Crimson Café Siphon Canister Body + Twin Chrome Accent Rings & Tactile Grip Band!
    const { geo: bodyGeo } = makeCenteredLathe(
      [
        [0.001, 0.0],
        [0.05, 0.006],
        [0.054, 0.02],
        [0.054, 0.135],
        [0.046, 0.175],
        [0.042, 0.19],
      ],
      28
    );
    const bodyMesh = new THREE.Mesh(bodyGeo, cherryAluminum);
    bodyMesh.position.set(0, -0.095, 0);
    addBalancedInkOutline(bodyMesh, 0.0018);
    const gripBand = new THREE.Mesh(new THREE.CylinderGeometry(0.0552, 0.0552, 0.054, 28), rubberBandMat);
    gripBand.position.set(0, -0.092, 0);
    const stripeTop = new THREE.Mesh(new THREE.TorusGeometry(0.0546, 0.0026, 8, 28), chromeMat);
    stripeTop.rotation.x = Math.PI / 2;
    stripeTop.position.set(0, -0.058, 0);
    const stripeBot = stripeTop.clone();
    stripeBot.position.y = -0.126;
    g.add(bodyMesh, gripBand, stripeTop, stripeBot);

    // Real 32-Rib Knurled Chrome Screw Head Collar + Sculpted Dome Cap + Top Valve Piston
    const { geo: collarGeo } = makeCenteredLathe(
      [
        [0.047, 0.0],
        [0.051, 0.004],
        [0.051, 0.024],
        [0.047, 0.028],
      ],
      32
    );
    const colPos = collarGeo.attributes.position;
    for (let i = 0; i < colPos.count; i++) {
      const cx = colPos.getX(i);
      const cz = colPos.getZ(i);
      const th = Math.atan2(cz, cx);
      const rib = 1 + Math.cos(th * 32) * 0.028;
      colPos.setX(i, cx * rib);
      colPos.setZ(i, cz * rib);
    }
    collarGeo.computeVertexNormals();
    const collar = new THREE.Mesh(collarGeo, chromeMat);
    collar.position.set(0, 0.015, 0);
    addBalancedInkOutline(collar, 0.0016);
    const headDome = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.044, 0.048, 22), chromeMat);
    headDome.position.set(0, 0.052, 0);
    addBalancedInkOutline(headDome, 0.0016);
    const valvePiston = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.013, 0.024, 14), chromeMat);
    valvePiston.position.set(0, 0.084, 0.008);
    addBalancedInkOutline(valvePiston, 0.0012);
    g.add(collar, headDome, valvePiston);

    // 12-Point Fluted Chrome Tulip Decorator Star Nozzle + Exploding Pressurized Cryo-Whipped-Cream Muzzle Blast!
    const { geo: nozzleGeo } = makeCenteredLathe(
      [
        [0.014, 0.0],
        [0.012, 0.045],
        [0.018, 0.082],
        [0.025, 0.108],
      ],
      24
    );
    const nPos = nozzleGeo.attributes.position;
    for (let i = 0; i < nPos.count; i++) {
      const nx = nPos.getX(i);
      const ny = nPos.getY(i);
      const nz = nPos.getZ(i);
      const th = Math.atan2(nz, nx);
      const tipW = THREE.MathUtils.clamp((ny + 0.054) / 0.108, 0, 1);
      const flute = 1 + Math.cos(th * 12) * 0.14 * tipW;
      nPos.setX(i, nx * flute);
      nPos.setZ(i, nz * flute);
    }
    nozzleGeo.computeVertexNormals();
    const nozzle = new THREE.Mesh(nozzleGeo, chromeMat);
    nozzle.rotation.x = -Math.PI * 0.50;
    nozzle.scale.set(1.16, 1.38, 1.16);
    nozzle.position.set(0, 0.068, -0.094);
    addBalancedInkOutline(nozzle, 0.0016);
    // Glowing cyan cryo-muzzle ring on the extended forward tulip nozzle so down-range firing axis is 100% unmistakable!
    const nozzleCryoRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.024, 0.0032, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0x3ef5ff })
    );
    nozzleCryoRing.position.set(0, 0.068, -0.155);
    g.add(nozzle, nozzleCryoRing);

    // Curved Squeeze Trigger Lever (parts.trigger)
    const trigger = new THREE.Group();
    trigger.position.set(0, 0.068, 0.015);
    const leverCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.006, 0),
      new THREE.Vector3(0, 0.002, 0.052),
      new THREE.Vector3(0, -0.038, 0.075),
      new THREE.Vector3(0, -0.082, 0.068),
    ]);
    const leverMesh = new THREE.Mesh(new THREE.TubeGeometry(leverCurve, 12, 0.009, 8, false), chromeMat);
    addBalancedInkOutline(leverMesh, 0.0013);
    trigger.add(leverMesh);
    g.add(trigger);

    // === SUBTLE ALIEN TECH (< 8%): Sleek chassis-hugging side cryogenic N2O charger cartridge (tucked parallel — NEVER sticking 45° up-left!) ===
    const magazine = new THREE.Group();
    magazine.position.set(-0.058, -0.018, -0.008);
    magazine.rotation.z = 0.14;
    const holderNut = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.024, 12), chromeMat);
    const cryoTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.017, 0.017, 0.072, 14),
      earthMat({ color: 0xa2f9ff, transparent: true, opacity: 0.48, roughness: 0.14, depthWrite: false })
    );
    cryoTube.position.y = 0.042;
    const cryoCap = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 8), chromeMat);
    cryoCap.position.y = 0.078;
    const gauge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.013, 0.064, 14),
      new THREE.MeshBasicMaterial({ color: 0xffffff, map: getCryoBubbleTex() })
    );
    gauge.position.y = 0.042;
    magazine.add(holderNut, cryoTube, cryoCap, gauge);
    g.add(magazine);

    // Dedicated empty dull-steel spent N2O charger bulb (unscrewed & tossed out-left on reload!)
    const spentMagazine = new THREE.Group();
    spentMagazine.visible = false;
    const spentBulb = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0165, 0.0165, 0.070, 14),
      earthMat({ color: 0x626b78, roughness: 0.48, metalness: 0.32 })
    );
    spentBulb.position.y = 0.042;
    addBalancedInkOutline(spentBulb, 0.0012);
    const spentNut = holderNut.clone();
    const spentBulbCap = cryoCap.clone();
    spentMagazine.add(spentNut, spentBulb, spentBulbCap);
    g.add(spentMagazine);

    // Side Micro-Pressure Dial + Needle (parts.needle)
    const dialCase = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.014, 16), chromeMat);
    dialCase.rotation.x = Math.PI / 2;
    dialCase.position.set(-0.052, 0.012, 0.022);
    const dialFace = new THREE.Mesh(new THREE.CircleGeometry(0.0175, 16), dialFaceMat);
    dialFace.position.set(-0.052, 0.012, 0.03);
    const needle = new THREE.Group();
    needle.position.set(-0.052, 0.012, 0.0315);
    const needleBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.0026, 0.013, 0.002),
      new THREE.MeshBasicMaterial({ color: 0xe03131 })
    );
    needleBar.position.y = 0.005;
    needle.add(needleBar);
    g.add(dialCase, dialFace, needle);

    // Flip-Up Chrome & Cyan Sight Ring atop Dispenser Head for crisp ADS alignment!
    const siphonSightStem = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.024, 0.006), chromeMat);
    siphonSightStem.position.set(0, 0.098, -0.026);
    const siphonSightRing = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.0028, 8, 20), chromeMat);
    siphonSightRing.position.set(0, 0.116, -0.026);
    const siphonSightDot = new THREE.Mesh(new THREE.SphereGeometry(0.0034, 8, 8), new THREE.MeshBasicMaterial({ color: 0x3ef5ff }));
    siphonSightDot.position.set(0, 0.116, -0.026);
    g.add(siphonSightStem, siphonSightRing, siphonSightDot);

    // Tight Directional Helical Cryo-Foam Tulip Nozzle Launch Jet + Frothy Cream Rings (ZERO screen-washout square fog!)
    const muzzleFx = new THREE.Group();
    muzzleFx.position.set(0, 0.095, -0.115);
    const foamCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.056, 0.42, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xc2fcff,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    foamCone.rotation.x = Math.PI / 2;
    foamCone.position.z = -0.20;
    foamCone.userData.skipNormalOutline = true;
    for (const [rz, rr, col] of [[-0.08, 0.048, 0xffffff], [-0.20, 0.074, 0x56f7ff], [-0.32, 0.096, 0xd8feff]] as const) {
      const fRing = new THREE.Mesh(
        new THREE.TorusGeometry(rr, 0.0065, 8, 22),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.86,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      fRing.position.z = rz;
      fRing.userData.skipNormalOutline = true;
      muzzleFx.add(fRing);
    }
    const foamBurst = createPainterlyPuffCloud([
      [0.0, 0.008, -0.04, 0.14, 0xf2feff],
      [-0.032, 0.020, -0.12, 0.12, 0x7ef7ff],
      [0.032, -0.016, -0.16, 0.12, 0xf6feff],
    ]);
    muzzleFx.add(foamCone, foamBurst);
    muzzleFx.visible = false;
    g.add(muzzleFx);

    const steamVentFx = createPainterlyPuffCloud([
      [0.0, 0.01, 0.0, 0.15, 0xd8fcff],
      [-0.03, 0.025, 0.01, 0.11, 0x7ef6ff],
      [0.02, -0.015, -0.01, 0.11, 0xf4feff],
    ]);
    steamVentFx.position.set(-0.078, 0.072, -0.01);
    steamVentFx.visible = false;
    g.add(steamVentFx);

    // Right hand lifted HIGH onto the curved silver squeeze trigger lever (fingers visibly gripping trigger lever!); Left palm cradling canister!
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.026, 0.016, 0.088],
        rot: [0.12, -0.08, -1.46],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.18, 1.42, 0.90, 0.0],
          [1.36, 1.58, 1.02, 0.0],
          [1.38, 1.60, 1.02, 0.01],
          [1.32, 1.52, 0.96, 0.03]
        ),
        thumb: { cmcPitch: 0.28, cmcOppose: 0.42, mcpCurl: 0.52, ipCurl: 0.54 },
        visible: true,
      },
      left: {
        pos: [-0.062, -0.074, 0.026],
        rot: [0.16, 0.34, 1.38],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.92, 1.12, 0.72, -0.02],
          [0.98, 1.18, 0.76, 0.0],
          [1.00, 1.20, 0.78, 0.01],
          [0.94, 1.14, 0.74, 0.03]
        ),
        thumb: { cmcPitch: 0.24, cmcOppose: 0.36, mcpCurl: 0.42, ipCurl: 0.44 },
        visible: true,
      },
    };

    const rightHandRig = createArticulatedChefHand('right');
    rightHandRig.root.userData.handRig = rightHandRig;
    applyHandPose(rightHandRig, defaultPoses.right, 1);

    const leftHandRig = createArticulatedChefHand('left');
    leftHandRig.root.userData.handRig = leftHandRig;
    applyHandPose(leftHandRig, defaultPoses.left, 1);

    g.add(rightHandRig.root, leftHandRig.root);

    return {
      group: g,
      gauge,
      parts: {
        leftHand: leftHandRig.root,
        rightHand: rightHandRig.root,
        leftHandRig,
        rightHandRig,
        magazine,
        spentMagazine,
        trigger,
        needle,
        muzzleFx,
        steamVentFx,
        defaultPoses,
      },
    };
  },

  // =========================================================================
  // 11. HEAVY WOODEN ROLLING PIN (Slot 11)
  // =========================================================================
  createHeavyRollingPin(): WeaponRig {
    const g = new THREE.Group();

    const mapleMat = earthMat({
      color: 0xffebd0,
      map: getFlourMapleTex(),
      roughness: 0.46,
      metalness: 0.0,
      envMapIntensity: 0.22,
    });
    const brassMat = earthMat({
      color: 0xffffff,
      map: getWeatheredBrassTex(),
      metalness: 0.38,
      roughness: 0.26,
      envMapIntensity: 0.36,
    });
    const redHandleMat = earthMat({
      color: 0xffffff,
      map: getCrimsonAnodizedTex(),
      roughness: 0.42,
      metalness: 0.06,
      envMapIntensity: 0.22,
    });
    const steelAxle = earthMat({ color: 0xffffff, map: getBrushedSteelTex(), metalness: 0.40, roughness: 0.20 });
    const slateTech = earthMat({ color: 0x262c3f, metalness: 0.38, roughness: 0.32 });

    // Central Steel Axle (aligned along X axis, width 0.56m)
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.56, 12), steelAxle);
    axle.rotation.z = Math.PI / 2;
    g.add(axle);

    // Independently Spinning Maple Hardwood Barrel (parts.spinCore rotates around X)
    const spinCore = new THREE.Group();
    const { geo: barrelGeo } = makeCenteredLathe(
      [
        [0.036, 0.0],
        [0.047, 0.015],
        [0.049, 0.145],
        [0.049, 0.275],
        [0.036, 0.29],
      ],
      20
    );
    const barrel = new THREE.Mesh(barrelGeo, mapleMat);
    barrel.rotation.z = Math.PI / 2;
    addBalancedInkOutline(barrel, 0.0018);
    spinCore.add(barrel);
    // Bolted Forged-Iron End-Ferrule Collars + 4 Lengthwise Recessed Violet Gravity Energy Inlays along Hardwood Barrel!
    for (const fx of [-0.138, 0.138]) {
      const endFerrule = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.046, 0.018, 22), slateTech);
      endFerrule.rotation.z = Math.PI / 2;
      endFerrule.position.x = fx;
      const ferruleBrass = new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.003, 8, 22), brassMat);
      ferruleBrass.rotation.y = Math.PI / 2;
      ferruleBrass.position.x = fx > 0 ? fx - 0.009 : fx + 0.009;
      spinCore.add(endFerrule, ferruleBrass);
    }
    for (let ci = 0; ci < 4; ci++) {
      const ca = (ci / 4) * Math.PI * 2;
      const channel = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.0055, 0.0055),
        new THREE.MeshBasicMaterial({ color: 0xa664ff })
      );
      channel.position.set(0, Math.cos(ca) * 0.0495, Math.sin(ca) * 0.0495);
      spinCore.add(channel);
    }
    g.add(spinCore);

    // Longer Contoured Turned Handles w/ Dark Leather Grip Wraps & Hammered Brass Pommel Caps (ZERO wrist jamming!)
    const leatherMat = earthMat({ color: 0x3b2218, roughness: 0.78, metalness: 0.04 });
    for (const sx of [-1, 1]) {
      const bearing = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.023, 0.026, 16), brassMat);
      bearing.rotation.z = Math.PI / 2;
      bearing.position.set(sx * 0.158, 0, 0);
      addBalancedInkOutline(bearing, 0.0014);
      g.add(bearing);

      const { geo: hGeo } = makeCenteredLathe(
        [
          [0.015, 0.0],
          [0.022, 0.028],
          [0.017, 0.068],
          [0.023, 0.110],
          [0.014, 0.132],
        ],
        16
      );
      const handle = new THREE.Mesh(hGeo, redHandleMat);
      handle.rotation.z = sx === 1 ? -Math.PI / 2 : Math.PI / 2;
      handle.position.set(sx * 0.236, 0, 0);
      addBalancedInkOutline(handle, 0.0015);
      const gripWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.0205, 0.0205, 0.056, 14), leatherMat);
      gripWrap.rotation.z = Math.PI / 2;
      gripWrap.position.set(sx * 0.236, 0, 0);
      const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), brassMat);
      pommel.position.set(sx * 0.304, 0, 0);
      g.add(handle, gripWrap, pommel);
    }

    // === EXOTIC GRAVITY CORE: Heavy Bolted Singularity Collar w/ 4 Armored Cage Struts & Pulsing Recessed Violet Core ===
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.056, 24), slateTech);
    collar.rotation.z = Math.PI / 2;
    addBalancedInkOutline(collar, 0.0016);
    g.add(collar);
    for (const fx of [-0.028, 0.028]) {
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.060, 0.008, 24), brassMat);
      flange.rotation.z = Math.PI / 2;
      flange.position.x = fx;
      addBalancedInkOutline(flange, 0.0012);
      g.add(flange);
      for (let bi = 0; bi < 6; bi++) {
        const ba = (bi / 6) * Math.PI * 2;
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.0036, 0.0036, 0.012, 6), steelAxle);
        bolt.rotation.z = Math.PI / 2;
        bolt.position.set(fx, Math.cos(ba) * 0.054, Math.sin(ba) * 0.054);
        g.add(bolt);
      }
    }

    // Recessed Violet Gravity Energy Vents (gauge) + 4 Armored Cage Bars
    const gauge = new THREE.Mesh(
      new THREE.TorusGeometry(0.0585, 0.0052, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xc280ff })
    );
    gauge.rotation.y = Math.PI / 2;
    g.add(gauge);

    // 4 Hinged Flare-Out Armored Brass Shockwave Fins (parts.shellPips)
    const shellPips: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.011, 0.014), brassMat);
      const r = 0.061;
      fin.position.set(0, Math.cos(ang) * r, Math.sin(ang) * r);
      fin.rotation.x = ang;
      fin.userData.baseAngle = ang;
      g.add(fin);
      shellPips.push(fin);
    }

    // Symmetrical mirrored grips squarely over both leather-wrapped handles (zero twisted off-edge right hand!)
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.236, 0.008, 0.044],
        rot: [0.18, -0.06, -0.14],
        wristPitch: -0.06,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.34, 1.56, 1.00, 0.0],
          [1.38, 1.60, 1.02, 0.0],
          [1.38, 1.58, 1.02, 0.0],
          [1.32, 1.52, 0.96, 0.02]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.36, mcpCurl: 0.56, ipCurl: 0.58 },
        visible: true,
      },
      left: {
        pos: [-0.236, 0.008, 0.044],
        rot: [0.18, 0.06, 0.14],
        wristPitch: -0.06,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.34, 1.56, 1.00, 0.0],
          [1.38, 1.60, 1.02, 0.0],
          [1.38, 1.58, 1.02, 0.0],
          [1.32, 1.52, 0.96, 0.02]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.36, mcpCurl: 0.56, ipCurl: 0.58 },
        visible: true,
      },
    };

    const rightHandRig = createArticulatedChefHand('right');
    rightHandRig.root.userData.handRig = rightHandRig;
    applyHandPose(rightHandRig, defaultPoses.right, 1);

    const leftHandRig = createArticulatedChefHand('left');
    leftHandRig.root.userData.handRig = leftHandRig;
    applyHandPose(leftHandRig, defaultPoses.left, 1);

    g.add(rightHandRig.root, leftHandRig.root);

    return {
      group: g,
      gauge,
      parts: {
        leftHand: leftHandRig.root,
        rightHand: rightHandRig.root,
        leftHandRig,
        rightHandRig,
        spinCore,
        shellPips,
        defaultPoses,
      },
    };
  },
};
