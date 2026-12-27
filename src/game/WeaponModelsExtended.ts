import * as THREE from 'three';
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
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e5be7e';
  ctx.fillRect(0, 0, 128, 256);
  // Stacked golden butter-cookie disc bands
  for (let y = 0; y < 256; y += 26) {
    ctx.fillStyle = '#b98645';
    ctx.fillRect(0, y, 128, 4);
    ctx.fillStyle = '#f2d094';
    ctx.fillRect(0, y + 5, 128, 16);
  }
  // Tiny vanilla bean / butter flecks
  ctx.fillStyle = '#6e4722';
  for (let i = 0; i < 38; i++) {
    ctx.fillRect((i * 37) % 120, (i * 53) % 248, 3, 3);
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
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f5f2ea';
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e222d';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Red danger zone arc on upper right
  ctx.strokeStyle = '#e03131';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(64, 64, 44, -Math.PI * 0.15, Math.PI * 0.35);
  ctx.stroke();

  // Tick marks
  ctx.strokeStyle = '#252936';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 36, 64 + Math.sin(a) * 36);
    ctx.lineTo(64 + Math.cos(a) * 48, 64 + Math.sin(a) * 48);
    ctx.stroke();
  }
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

    // Lower cast-iron waffle plate (stays anchored to forearm/handles)
    const backPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.172, 0.018, 24), castIron);
    backPlate.rotation.x = Math.PI / 2;
    backPlate.position.z = 0.01;
    addBalancedInkOutline(backPlate, 0.002);
    shieldRoot.add(backPlate);

    // Sizzling heated interior waffle grid plate (glows warm amber-orange when clamshell cracks open to vent!)
    const heatedInnerPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.145, 0.008, 20),
      earthMat({
        color: 0x4a2214,
        emissive: 0xff6a1a,
        emissiveIntensity: 0.92,
        roughness: 0.5,
        metalness: 0.18,
      })
    );
    heatedInnerPlate.rotation.x = Math.PI / 2;
    heatedInnerPlate.position.z = 0.001;
    shieldRoot.add(heatedInnerPlate);

    // Outer cast-iron rim collar
    const rimTorus = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.013, 10, 28), seasonedIron);
    rimTorus.position.z = 0.0;
    addBalancedInkOutline(rimTorus, 0.0018);
    shieldRoot.add(rimTorus);

    // Rear forearm brace bar
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.024, 0.014), brassMat);
    brace.position.set(0, 0.0, 0.036);
    shieldRoot.add(brace);

    // Clamshell hinged upper waffle plate (cracks open 0° -> 28° on vent/reload!)
    const clamshellPivot = new THREE.Group();
    clamshellPivot.position.set(0, 0.168, 0.0);
    shieldRoot.add(clamshellPivot);

    const hingeBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.068, 12), seasonedIron);
    hingeBarrel.rotation.z = Math.PI / 2;
    const hingePin = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.082, 10), brassMat);
    hingePin.rotation.z = Math.PI / 2;
    clamshellPivot.add(hingeBarrel, hingePin);

    const frontDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.166, 0.016, 24), castIron);
    frontDisc.rotation.x = Math.PI / 2;
    frontDisc.position.set(0, -0.168, -0.012);
    addBalancedInkOutline(frontDisc, 0.002);
    clamshellPivot.add(frontDisc);

    // Signature Deep 4-Quadrant Belgian Cast-Iron Waffle Grid Pockets (36 sculpted pockets matching turnaround!)
    const gridGroup = new THREE.Group();
    gridGroup.position.set(0, -0.168, 0);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(0.305, 0.014, 0.036), seasonedIron);
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.305, 0.036), seasonedIron);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.008, 8, 28), seasonedIron);
    gridGroup.add(barH, barV, innerRing);
    const pocketMat = earthMat({ color: 0xe2e8f2, map: getCastIronWaffleTex(), roughness: 0.42, metalness: 0.42 });
    const pocketCapMat = earthMat({ color: 0x8692ab, roughness: 0.28, metalness: 0.48, envMapIntensity: 0.52 });
    for (let gx = -3; gx <= 3; gx++) {
      for (let gy = -3; gy <= 3; gy++) {
        if (gx === 0 || gy === 0) continue;
        const px = gx * 0.036 + (gx > 0 ? 0.004 : -0.004);
        const py = gy * 0.036 + (gy > 0 ? 0.004 : -0.004);
        if (Math.hypot(px, py) > 0.134) continue;
        const nub = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.044), pocketMat);
        nub.position.set(px, py, 0.0);
        gridGroup.add(nub);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.017, 0.049), pocketCapMat);
        cap.position.set(px, py, 0.0);
        gridGroup.add(cap);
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

    // Left & right side walnut grip handles (compact proportions so tips seat cleanly inside curled fists with ZERO dorsal clip!)
    for (const sx of [-1, 1]) {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.024, 10), brassMat);
      collar.rotation.z = Math.PI / 2;
      collar.position.set(sx * 0.180, 0, 0);
      const knob = buildWoodHandle(0.052);
      knob.position.set(sx * 0.208, 0, 0);
      shieldRoot.add(collar, knob);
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

    // Diegetic central hinge charge bar (gauge)
    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(0.078, 0.008, 0.008),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    gauge.position.set(0, 0.142, 0.022);
    shieldRoot.add(gauge);

    // Soft painterly white steam + glowing ember vent cloud escaping cracked clamshell grid during reload/parry!
    const steamVentFx = createPainterlyPuffCloud([
      [-0.08, -0.03, -0.01, 0.16, 0xf2fbff],
      [0.08, -0.04, -0.01, 0.15, 0xf2fbff],
      [0.0, -0.1, -0.015, 0.19, 0xd4f7ff],
      [-0.045, -0.07, -0.01, 0.09, 0xffae2b],
      [0.045, -0.06, -0.01, 0.09, 0x3ef5ff],
    ]);
    steamVentFx.position.set(0, -0.02, -0.015);
    steamVentFx.visible = false;
    shieldRoot.add(steamVentFx);

    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.224, -0.016, 0.048],
        rot: [0.12, -0.14, -1.48],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.36, 1.58, 1.02, 0.0],
          [1.40, 1.62, 1.04, 0.0],
          [1.40, 1.60, 1.02, 0.0],
          [1.34, 1.54, 0.98, 0.02]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.36, mcpCurl: 0.56, ipCurl: 0.58 },
        visible: true,
      },
      left: {
        pos: [-0.224, -0.016, 0.048],
        rot: [0.12, 0.14, 1.48],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.36, 1.58, 1.02, 0.0],
          [1.40, 1.62, 1.04, 0.0],
          [1.40, 1.60, 1.02, 0.0],
          [1.34, 1.54, 0.98, 0.02]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.36, mcpCurl: 0.56, ipCurl: 0.58 },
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

    // 2. Heavy Machined Multi-Hex Brass Steam-Valve Manifold (steam_wand_keyframe_v2!)
    const manifold = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.024, 0.078, 16), brassMat);
    manifold.position.set(0, 0.026, 0.016);
    addBalancedInkOutline(manifold, 0.0015);
    const breechBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.025, 0.105, 16), brassMat);
    breechBlock.rotation.x = Math.PI / 2;
    breechBlock.position.set(0, 0.036, -0.020);
    addBalancedInkOutline(breechBlock, 0.0015);
    const rearHexCap = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.020, 6), brassMat);
    rearHexCap.rotation.x = Math.PI / 2;
    rearHexCap.position.set(0, 0.036, 0.042);
    addBalancedInkOutline(rearHexCap, 0.0013);
    const midHexNut = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.016, 6), brassMat);
    midHexNut.rotation.x = Math.PI / 2;
    midHexNut.position.set(0, 0.036, -0.026);
    const crossTee = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.056, 12), brassMat);
    crossTee.rotation.z = Math.PI / 2;
    crossTee.position.set(-0.018, 0.036, 0.008);
    const frontHex = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.022, 6), brassMat);
    frontHex.rotation.x = Math.PI / 2;
    frontHex.position.set(0, 0.036, -0.072);
    addBalancedInkOutline(frontHex, 0.0013);
    g.add(manifold, breechBlock, rearHexCap, midHexNut, crossTee, frontHex);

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

    // Black Heat-Insulated Ribbed Rubber Grip Sleeve (cradled cleanly by left hand — unmistakably insulated!)
    const rubberSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.0195, 0.0195, 0.135, 16), rubberMat);
    rubberSleeve.rotation.x = Math.PI / 2;
    rubberSleeve.position.set(0, 0, -0.132);
    addBalancedInkOutline(rubberSleeve, 0.0015);
    wandBallJoint.add(rubberSleeve);
    for (let r = 0; r < 5; r++) {
      const gripRib = new THREE.Mesh(new THREE.TorusGeometry(0.0202, 0.0022, 6, 16), rubberMat);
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

    // Pressurized White-Cyan Cryo-Steam Muzzle Jet (1.8x bolder plume & cyan core glow — ZERO black outlines!)
    const muzzleFx = new THREE.Group();
    muzzleFx.position.set(0, 0, -0.352);
    const outerJet = new THREE.Mesh(
      new THREE.ConeGeometry(0.088, 0.48, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xe6fdff,
        transparent: true,
        opacity: 0.56,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    outerJet.rotation.x = Math.PI / 2;
    outerJet.position.z = -0.22;
    outerJet.userData.skipNormalOutline = true;
    const innerJet = new THREE.Mesh(
      new THREE.ConeGeometry(0.038, 0.34, 14),
      new THREE.MeshBasicMaterial({
        color: 0x3ef5ff,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    innerJet.rotation.x = Math.PI / 2;
    innerJet.position.z = -0.15;
    innerJet.userData.skipNormalOutline = true;
    const steamJetPuffs = createPainterlyPuffCloud([
      [0, 0, -0.06, 0.19, 0xe8feff],
      [-0.03, 0.02, -0.16, 0.24, 0x9cf7ff],
      [0.03, -0.018, -0.26, 0.28, 0xf2feff],
    ]);
    muzzleFx.add(outerJet, innerJet, steamJetPuffs);
    muzzleFx.visible = false;
    wandBallJoint.add(muzzleFx);
    g.add(wandBallJoint);

    // === SUBTLE ALIEN TECH (< 8%): Top horizontal bubbling cryo-condenser vial + twin copper pipes + top-mounted chrome gauge! ===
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
    // Glowing bubbling teal cryo fluid column (diegetic gauge!)
    const gaugeGeo = new THREE.CylinderGeometry(0.0165, 0.0165, 0.088, 16);
    gaugeGeo.rotateX(Math.PI / 2);
    const gauge = new THREE.Mesh(gaugeGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, map: getCryoBubbleTex() }));

    // Twin sculpted copper pressure feed loops anchored to manifold (g) so they NEVER pierce left hand during vial swap!
    const tubeFront = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.084, -0.087),
          new THREE.Vector3(-0.014, 0.086, -0.101),
          new THREE.Vector3(-0.016, 0.060, -0.093),
          new THREE.Vector3(0, 0.042, -0.067),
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
          new THREE.Vector3(0, 0.084, 0.037),
          new THREE.Vector3(0.018, 0.078, 0.053),
          new THREE.Vector3(0.022, 0.052, 0.027),
          new THREE.Vector3(0.004, 0.040, -0.007),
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

    // Top-Mounted Chrome Analog Pressure Gauge canted ~12° right so ADS sightline stays razor-clear!
    const gaugeBracket = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.0, 0.056, 0.018),
          new THREE.Vector3(0.026, 0.088, 0.014),
          new THREE.Vector3(0.016, 0.118, -0.006),
        ]),
        10,
        0.0048,
        8,
        false
      ),
      brassMat
    );
    const dialCase = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.014, 20), chromeMat);
    dialCase.rotation.x = Math.PI / 2;
    dialCase.position.set(0.016, 0.132, -0.008);
    addBalancedInkOutline(dialCase, 0.0013);
    const dialFace = new THREE.Mesh(new THREE.CircleGeometry(0.0185, 20), dialFaceMat);
    dialFace.position.set(0.016, 0.132, 0.000);
    const needle = new THREE.Group();
    needle.position.set(0.016, 0.132, 0.0015);
    const needleBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.0026, 0.014, 0.002),
      new THREE.MeshBasicMaterial({ color: 0xe03131 })
    );
    needleBar.position.y = 0.0052;
    needle.add(needleBar);
    g.add(gaugeBracket, dialCase, dialFace, needle);

    // Matches Ref C (06_fp_espresso_steam_wand.jpg): Left hand SUPINATED (palm-up, rot.z=2.22) cradling black rubber foregrip from underneath; Right hand raised squarely on walnut pistol grip!
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.026, -0.040, 0.046],
        rot: [0.16, 0.10, -1.46],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.64, 0.90, 0.56, 0.04], // index curled cleanly onto brass manifold trigger
          [1.26, 1.50, 0.98, 0.0],
          [1.28, 1.52, 0.98, 0.01],
          [1.22, 1.44, 0.92, 0.03]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.36, mcpCurl: 0.50, ipCurl: 0.52 },
        visible: true,
      },
      left: {
        pos: [-0.042, -0.022, -0.148],
        rot: [0.16, -0.18, 2.08],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.16, 1.40, 0.92, -0.02],
          [1.22, 1.46, 0.96, 0.0],
          [1.24, 1.46, 0.96, 0.01],
          [1.18, 1.38, 0.90, 0.03]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.34, mcpCurl: 0.42, ipCurl: 0.46 },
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

    // Ergonomic Rosewood Handle + 3 Brass Rivets
    const handleShape = new THREE.Shape();
    handleShape.moveTo(-0.015, 0);
    handleShape.quadraticCurveTo(-0.019, 0.075, -0.016, 0.145);
    handleShape.lineTo(0.016, 0.145);
    handleShape.quadraticCurveTo(0.019, 0.075, 0.015, 0);
    handleShape.closePath();

    const handleGeo = new THREE.ExtrudeGeometry(handleShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.0025,
      bevelSegments: 2,
    });
    handleGeo.center();
    const handle = new THREE.Mesh(handleGeo, rosewood);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0, 0.01, 0.05);
    addBalancedInkOutline(handle, 0.0016);
    bladePivot.add(handle);

    for (const rz of [0.005, 0.05, 0.095]) {
      const riv = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.022, 10), brassRivet);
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

    // Wide Triangular Pie Server Wedge Blade + Serrated Edge Teeth
    const wedgeShape = new THREE.Shape();
    wedgeShape.moveTo(-0.072, 0.0);
    wedgeShape.quadraticCurveTo(0, -0.012, 0.072, 0.0);
    wedgeShape.lineTo(0.012, 0.245);
    wedgeShape.quadraticCurveTo(0, 0.268, -0.012, 0.245);
    wedgeShape.closePath();

    const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, {
      depth: 0.0038,
      bevelEnabled: true,
      bevelThickness: 0.001,
      bevelSize: 0.001,
      bevelSegments: 1,
    });
    wedgeGeo.center();
    const wedge = new THREE.Mesh(wedgeGeo, bladeMat);
    wedge.rotation.x = Math.PI / 2;
    wedge.position.set(0, -0.022, -0.19);
    addBalancedInkOutline(wedge, 0.0016);
    bladeFlex.add(wedge);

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

    // === SUBTLE ALIEN TECH (< 8%): Sleek forged brass/steel aerodynamic finger-ring gyro bolster ===
    const gyroRing = new THREE.Group();
    gyroRing.position.set(0, 0.002, -0.038);
    const ringHousing = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0044, 8, 22), brassRivet);
    const gauge = new THREE.Mesh(
      new THREE.TorusGeometry(0.031, 0.0020, 6, 22),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    gyroRing.add(ringHousing, gauge);
    bladePivot.add(gyroRing);

    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.030, -0.016, 0.114],
        rot: [0.08, -0.12, -1.48],
        wristPitch: 0.04,
        wristYaw: -0.02,
        fingers: makeFingers(
          [1.22, 1.44, 0.94, -0.02],
          [1.28, 1.50, 0.98, 0.0],
          [1.30, 1.50, 0.98, 0.01],
          [1.24, 1.42, 0.92, 0.03]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.36, mcpCurl: 0.52, ipCurl: 0.56 },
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
      roughness: 0.30,
      metalness: 0.06,
      envMapIntensity: 0.28,
    });
    const cherryRed = earthMat({
      color: 0xffffff,
      map: getCrimsonAnodizedTex(),
      roughness: 0.26,
      metalness: 0.16,
      envMapIntensity: 0.32,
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

    // 2. Heroic 1.7x Enlarged Twin Counter-Rotating Gleaming Chrome 4-Wire Egg Beaters (dominate front silhouette!)
    const buildBeater = (xPos: number) => {
      const beater = new THREE.Group();
      beater.position.set(xPos, -0.022, -0.092);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0046, 0.175, 10), chromeMat);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = -0.088;
      beater.add(shaft);

      for (let w = 0; w < 2; w++) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.0042, 8, 22), chromeMat);
        hoop.scale.set(0.84, 1.48, 1.0);
        hoop.rotation.x = Math.PI / 2;
        hoop.rotation.y = (w * Math.PI) / 2;
        hoop.position.z = -0.188;
        addBalancedInkOutline(hoop, 0.0011);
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

    // === SUBTLE ALIEN TECH (< 8%): Hose-clamped glowing bubbling cyan cryo-battery cell on LEFT-REAR FLANK (retro_hand_mixer_fps_keyframe_v2!) ===
    const hoseStrap = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.0038, 8, 22), chromeMat);
    hoseStrap.scale.set(0.84, 0.92, 1.0);
    hoseStrap.position.set(0, 0.004, 0.046);
    g.add(hoseStrap);

    const magazine = new THREE.Group();
    magazine.position.set(-0.052, 0.008, 0.042);
    magazine.rotation.set(-0.36, -0.35, 0.58);
    const clampBand = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.014, 14), chromeMat);
    const cellShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0145, 0.0145, 0.048, 16),
      earthMat({ color: 0xb8fcff, transparent: true, opacity: 0.36, roughness: 0.12, depthWrite: false })
    );
    cellShell.position.y = 0.022;
    const gauge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0115, 0.0115, 0.040, 14),
      new THREE.MeshBasicMaterial({ color: 0xffffff, map: getCryoBubbleTex() })
    );
    gauge.position.y = 0.022;
    const cellCap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.009, 14), chromeMat);
    cellCap.position.y = 0.046;
    addBalancedInkOutline(cellCap, 0.0012);
    const coilWire = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.015, 0.008, -0.01),
          new THREE.Vector3(0.024, 0.004, -0.028),
          new THREE.Vector3(0.014, -0.006, -0.048),
        ]),
        10,
        0.0028,
        6,
        false
      ),
      copperMat
    );
    magazine.add(clampBand, cellShell, gauge, cellCap, coilWire);
    g.add(magazine);

    // Dedicated spent/drained dark cryo-battery cell (popped out & flicked away on reload!)
    const spentMagazine = new THREE.Group();
    spentMagazine.visible = false;
    const spentCellBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0145, 0.0145, 0.048, 14),
      earthMat({ color: 0x3b4150, roughness: 0.55, metalness: 0.18 })
    );
    spentCellBody.position.y = 0.022;
    addBalancedInkOutline(spentCellBody, 0.0012);
    const spentClamp = clampBand.clone();
    const spentCellCap = cellCap.clone();
    spentMagazine.add(spentClamp, spentCellBody, spentCellCap);
    g.add(spentMagazine);

    // Right hand cleanly wrapped THROUGH the open arch handle cutout w/ thumb on speed switch; Left hand cradling underside!
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.026, 0.056, 0.060],
        rot: [0.14, -0.18, -1.46],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.32, 1.54, 1.00, -0.02],
          [1.36, 1.58, 1.02, 0.0],
          [1.38, 1.58, 1.02, 0.01],
          [1.32, 1.50, 0.96, 0.03]
        ),
        thumb: { cmcPitch: 0.18, cmcOppose: 0.28, mcpCurl: 0.26, ipCurl: 0.28 },
        visible: true,
      },
      left: {
        pos: [-0.048, -0.062, -0.016],
        rot: [0.14, -0.20, 2.12],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.92, 1.12, 0.74, -0.02],
          [0.98, 1.18, 0.78, 0.0],
          [1.02, 1.20, 0.80, 0.01],
          [0.96, 1.12, 0.74, 0.03]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.34, mcpCurl: 0.42, ipCurl: 0.46 },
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
    const darkGrip = earthMat({ color: 0x24262e, roughness: 0.50, metalness: 0.12 });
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

    // Advancing Notched/Toothed Stainless Steel Ratchet Plunger Rod + Turned Rear Disc Knob (parts.bolt)
    const bolt = new THREE.Group();
    bolt.position.set(0, 0.025, 0.095);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.010, 0.175), brushedAlum);
    addBalancedInkOutline(rod, 0.0011);
    for (let n = 0; n < 12; n++) {
      const notch = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.0045, 0.004), brushedAlum);
      notch.position.set(0, -0.0065, -0.068 + n * 0.0115);
      bolt.add(notch);
    }
    const { geo: knobGeo } = makeCenteredLathe(
      [
        [0.008, 0.0],
        [0.014, 0.014],
        [0.025, 0.022],
        [0.026, 0.030],
        [0.001, 0.031],
      ],
      18
    );
    const thumbPad = new THREE.Mesh(knobGeo, brushedAlum);
    thumbPad.rotation.x = Math.PI / 2;
    thumbPad.position.z = 0.088;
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
    hopperLid.add(capRing, starBore);
    g.add(hopperLid);

    // === SUBTLE ALIEN TECH (< 8%): Sleek Brushed-Steel Arched Top Rail Bridge + Violet-Cyan Accelerator Sight Node ===
    const bridgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.056, 0.016),
      new THREE.Vector3(0, 0.076, -0.036),
      new THREE.Vector3(0, 0.075, -0.255),
      new THREE.Vector3(0, 0.068, -0.292),
    ]);
    const railBar = new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 16, 0.0072, 8, false), brushedAlum);
    addBalancedInkOutline(railBar, 0.0012);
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
    g.add(railBar, coilMagenta, coilCyan);

    // Railgun Magenta-Cyan Star Muzzle Flash VFX (soft painterly flash + golden crumb sparks — ZERO black outlines!)
    const muzzleFx = new THREE.Group();
    muzzleFx.position.set(0, 0.025, -0.325);
    const railPuff = createPainterlyPuffCloud([
      [0, 0, -0.02, 0.14, 0xff78ba],
      [0, 0, -0.045, 0.11, 0x56f7ff],
      [-0.02, 0.015, -0.035, 0.085, 0xffd78c],
      [0.02, -0.015, -0.035, 0.085, 0xffd78c],
    ]);
    muzzleFx.add(railPuff);
    muzzleFx.visible = false;
    g.add(muzzleFx);

    // Right palm seated cleanly behind pistol backstrap w/ fingers wrapping front grip; Left hand SUPINATED palm-up (rot.z=2.24) cradling clear acrylic barrel!
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.022, -0.056, 0.052],
        rot: [0.16, 0.08, -1.48],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.82, 1.06, 0.68, 0.02], // index tip seated squarely on ratchet squeeze bar
          [1.32, 1.54, 1.00, 0.0],
          [1.34, 1.56, 1.00, 0.01],
          [1.26, 1.48, 0.94, 0.03]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.36, mcpCurl: 0.52, ipCurl: 0.54 },
        visible: true,
      },
      left: {
        pos: [-0.048, -0.044, -0.125],
        rot: [0.16, -0.24, 2.12],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.64, 0.80, 0.52, -0.03],
          [0.70, 0.86, 0.56, 0.0],
          [0.74, 0.88, 0.58, 0.02],
          [0.72, 0.84, 0.54, 0.04]
        ),
        thumb: { cmcPitch: 0.20, cmcOppose: 0.30, mcpCurl: 0.32, ipCurl: 0.34 },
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
      metalness: 0.36,
      roughness: 0.24,
      envMapIntensity: 0.38,
    });
    const chromeMat = earthMat({
      color: 0xffffff,
      map: getBrushedSteelTex(),
      metalness: 0.40,
      roughness: 0.16,
      envMapIntensity: 0.40,
    });
    const dialFaceMat = earthMat({ color: 0xffffff, map: getPressureDialTex(), roughness: 0.35, metalness: 0.05 });

    // 1. Anodized Brushed Crimson Café Siphon Canister Body (siphon_keyframe_v3!)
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
    g.add(bodyMesh);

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

    // Fluted Stainless Tulip Dispensing Nozzle (angled forward toward -Z)
    const { geo: nozzleGeo } = makeCenteredLathe(
      [
        [0.014, 0.0],
        [0.012, 0.045],
        [0.016, 0.078],
        [0.022, 0.105],
      ],
      16
    );
    const nozzle = new THREE.Mesh(nozzleGeo, chromeMat);
    nozzle.rotation.x = -Math.PI * 0.42;
    nozzle.position.set(0, 0.072, -0.052);
    addBalancedInkOutline(nozzle, 0.0015);
    g.add(nozzle);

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

    // === SUBTLE ALIEN TECH (< 8%): Side cryogenic N2O charger cartridge (magazine) + pressure dial ===
    const magazine = new THREE.Group();
    magazine.position.set(-0.048, 0.052, -0.01);
    magazine.rotation.z = 0.72;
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

    // Soft painterly Cryo-Foam Tulip Nozzle Launch Burst VFX (ZERO hard torus rings!) + Side N2O Unscrew Hiss Puff
    const muzzleFx = new THREE.Group();
    muzzleFx.position.set(0, 0.095, -0.115);
    const foamBurst = createPainterlyPuffCloud([
      [0.0, 0.012, -0.02, 0.17, 0xd8feff],
      [-0.032, 0.022, -0.032, 0.13, 0x7ef7ff],
      [0.03, -0.01, -0.03, 0.13, 0xf2feff],
      [0.0, 0.032, -0.04, 0.11, 0x56f5ff],
    ]);
    muzzleFx.add(foamBurst);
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

    // Right hand cleanly OUTSIDE silver trigger lever w/ thumb pressing ON TOP of lever (Matches siphon_keyframe_v3!); Left palm cradling lower-left red bottle curve!
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.038, -0.004, 0.070],
        rot: [0.16, -0.16, -1.38],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.14, 1.38, 0.90, 0.0],
          [1.22, 1.46, 0.94, 0.0],
          [1.24, 1.48, 0.96, 0.01],
          [1.18, 1.40, 0.90, 0.03]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.34, mcpCurl: 0.46, ipCurl: 0.50 },
        visible: true,
      },
      left: {
        pos: [-0.054, -0.094, 0.040],
        rot: [0.12, 0.22, 1.24],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.04, 1.24, 0.82, -0.02],
          [1.10, 1.30, 0.86, 0.0],
          [1.12, 1.32, 0.86, 0.01],
          [1.06, 1.24, 0.82, 0.03]
        ),
        thumb: { cmcPitch: 0.22, cmcOppose: 0.34, mcpCurl: 0.44, ipCurl: 0.48 },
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
    g.add(spinCore);

    // Tarnished Knurled Brass Bearings & Worn Cherry-Red Rotating End Handles
    for (const sx of [-1, 1]) {
      const bearing = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.022, 0.026, 14), brassMat);
      bearing.rotation.z = Math.PI / 2;
      bearing.position.set(sx * 0.158, 0, 0);
      addBalancedInkOutline(bearing, 0.0014);
      g.add(bearing);

      const { geo: hGeo } = makeCenteredLathe(
        [
          [0.015, 0.0],
          [0.021, 0.024],
          [0.016, 0.056],
          [0.022, 0.092],
          [0.012, 0.112],
        ],
        14
      );
      const handle = new THREE.Mesh(hGeo, redHandleMat);
      handle.rotation.z = sx === 1 ? -Math.PI / 2 : Math.PI / 2;
      handle.position.set(sx * 0.226, 0, 0);
      addBalancedInkOutline(handle, 0.0015);
      g.add(handle);
    }

    // === SUBTLE ALIEN TECH (< 8%): Chamfered forged-iron & brass gravity gyro collar + 4 sleek micro-fins ===
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.048, 22), slateTech);
    collar.rotation.z = Math.PI / 2;
    addBalancedInkOutline(collar, 0.0016);
    g.add(collar);
    for (const fx of [-0.025, 0.025]) {
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.0575, 0.0575, 0.0065, 22), brassMat);
      flange.rotation.z = Math.PI / 2;
      flange.position.x = fx;
      addBalancedInkOutline(flange, 0.0012);
      g.add(flange);
    }

    // Recessed Violet Gravity Energy Vents (gauge)
    const gauge = new THREE.Mesh(
      new THREE.TorusGeometry(0.0565, 0.0040, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xb678ff })
    );
    gauge.rotation.y = Math.PI / 2;
    g.add(gauge);

    // 4 Sleek Hinged Flare-Out Shockwave Micro-Fins (parts.shellPips)
    const shellPips: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.009, 0.012), brassMat);
      const r = 0.057;
      fin.position.set(0, Math.cos(ang) * r, Math.sin(ang) * r);
      fin.rotation.x = ang;
      fin.userData.baseAngle = ang;
      g.add(fin);
      shellPips.push(fin);
    }

    // Both hands gripping over-top of the horizontal X-axis red rotating handles w/ forearms angled cleanly DOWN toward bottom corners!
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.232, 0.008, 0.044],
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
        pos: [-0.232, 0.008, 0.044],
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
