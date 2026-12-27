import * as THREE from 'three';
import {
  addBalancedInkOutline,
  applyHandPose,
  createArticulatedChefHand,
  createPainterlyPuffCloud,
  earthMat,
  getDamascusTex,
  getPakkawoodTex,
  HandPose,
  makeCenteredLathe,
  makeFingers,
  WeaponRig,
} from './WeaponModels';

// ============================================================================
// Shared Procedural CanvasTextures for the 7 Newly Concepted Bakery Weapons
// ============================================================================

let texMapleWood: THREE.CanvasTexture | null = null;
let texCookieDough: THREE.CanvasTexture | null = null;
let texPressureDial: THREE.CanvasTexture | null = null;

function getMapleWoodTex(): THREE.CanvasTexture {
  if (texMapleWood) return texMapleWood;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#cfa06b';
  ctx.fillRect(0, 0, 256, 256);
  const tones = ['#c18e58', '#d9ad78', '#b8834d', '#dcb483'];
  for (let i = 0; i < 46; i++) {
    ctx.strokeStyle = tones[i % tones.length];
    ctx.lineWidth = 2 + (i % 4);
    const y = (i * 7) % 256;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + 6, 170, y - 6, 256, y);
    ctx.stroke();
  }
  // Subtle baker's flour dusting patches
  for (let i = 0; i < 24; i++) {
    const x = ((i * 73) % 220) + 18;
    const y = ((i * 41) % 220) + 18;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, 22);
    grad.addColorStop(0, 'rgba(252, 246, 232, 0.45)');
    grad.addColorStop(1, 'rgba(252, 246, 232, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  texMapleWood = tex;
  return tex;
}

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
    map: getDamascusTex(),
    metalness: 0.38,
    roughness: 0.2,
    envMapIntensity: 0.38,
  });
  const woodMat = earthMat({
    color: 0xffffff,
    map: getPakkawoodTex(),
    roughness: 0.48,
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
      color: 0x272a33,
      roughness: 0.62,
      metalness: 0.28,
      envMapIntensity: 0.26,
    });
    const seasonedIron = earthMat({
      color: 0x353944,
      roughness: 0.54,
      metalness: 0.32,
      envMapIntensity: 0.28,
    });
    const walnutMat = earthMat({
      color: 0xffffff,
      map: getPakkawoodTex(),
      roughness: 0.48,
      metalness: 0.04,
      envMapIntensity: 0.18,
    });
    const brassMat = earthMat({
      color: 0xd9a84e,
      metalness: 0.38,
      roughness: 0.26,
      envMapIntensity: 0.34,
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

    // Signature Waffle Grid Pockets on BOTH inner/outer faces (visible to camera & enemies!)
    const gridGroup = new THREE.Group();
    gridGroup.position.set(0, -0.168, 0);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.012, 0.032), seasonedIron);
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.3, 0.032), seasonedIron);
    gridGroup.add(barH, barV);
    for (let gx = -2; gx <= 2; gx++) {
      for (let gy = -2; gy <= 2; gy++) {
        if (gx === 0 || gy === 0) continue;
        const px = gx * 0.044;
        const py = gy * 0.044;
        if (Math.hypot(px, py) > 0.132) continue;
        const nub = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.046), seasonedIron);
        nub.position.set(px, py, 0.0);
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

    // Left & right side walnut grip handles
    for (const sx of [-1, 1]) {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.028, 10), brassMat);
      collar.rotation.z = Math.PI / 2;
      collar.position.set(sx * 0.184, 0, 0);
      const knob = buildWoodHandle(0.072);
      knob.position.set(sx * 0.228, 0, 0);
      shieldRoot.add(collar, knob);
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
        pos: [0.248, -0.010, 0.058],
        rot: [0.12, -0.18, -1.46],
        wristPitch: 0.05,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.06, 1.28, 0.84, -0.04],
          [1.12, 1.34, 0.88, 0.0],
          [1.14, 1.34, 0.88, 0.02],
          [1.08, 1.26, 0.82, 0.05]
        ),
        thumb: { cmcPitch: 0.38, cmcOppose: 0.40, mcpCurl: 0.44, ipCurl: 0.46 },
        visible: true,
      },
      left: {
        pos: [-0.248, -0.010, 0.058],
        rot: [0.12, 0.18, 1.46],
        wristPitch: 0.05,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.06, 1.28, 0.84, -0.04],
          [1.12, 1.34, 0.88, 0.0],
          [1.14, 1.34, 0.88, 0.02],
          [1.08, 1.26, 0.82, 0.05]
        ),
        thumb: { cmcPitch: 0.38, cmcOppose: 0.40, mcpCurl: 0.44, ipCurl: 0.46 },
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
      color: 0xf1f5fa,
      metalness: 0.38,
      roughness: 0.16,
      envMapIntensity: 0.38,
    });
    const brassMat = earthMat({
      color: 0xe3b145,
      metalness: 0.38,
      roughness: 0.24,
      envMapIntensity: 0.36,
    });
    const walnutMat = earthMat({
      color: 0xffffff,
      map: getPakkawoodTex(),
      roughness: 0.48,
      metalness: 0.04,
      envMapIntensity: 0.18,
    });
    const rubberMat = earthMat({ color: 0x24252e, roughness: 0.72, metalness: 0.04 });
    const copperMat = earthMat({ color: 0xc97642, metalness: 0.36, roughness: 0.28 });
    const dialFaceMat = earthMat({ color: 0xffffff, map: getPressureDialTex(), roughness: 0.35, metalness: 0.05 });

    // 1. Angled Walnut Portafilter Handle Grip (right-hand anchor)
    const { geo: handleGeo } = makeCenteredLathe(
      [
        [0.014, 0.0],
        [0.019, 0.03],
        [0.022, 0.095],
        [0.019, 0.135],
        [0.008, 0.146],
      ],
      16
    );
    const handleGroup = new THREE.Group();
    handleGroup.position.set(0, -0.065, 0.045);
    handleGroup.rotation.x = 0.26;
    const woodHandle = new THREE.Mesh(handleGeo, walnutMat);
    woodHandle.position.y = -0.045;
    addBalancedInkOutline(woodHandle, 0.0016);
    const chromeFerrule = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.017, 0.024, 14), chromeMat);
    chromeFerrule.position.y = 0.032;
    const pommelCap = new THREE.Mesh(new THREE.SphereGeometry(0.019, 12, 10), chromeMat);
    pommelCap.scale.set(1, 0.55, 1);
    pommelCap.position.y = -0.115;
    handleGroup.add(woodHandle, chromeFerrule, pommelCap);
    g.add(handleGroup);

    // 2. Heavy Machined Brass Steam-Valve Manifold + Hex Nuts (straight rifle-lance geometry matching 06_fp_espresso_steam_wand!)
    const manifold = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.024, 0.078, 14), brassMat);
    manifold.position.set(0, 0.026, 0.016);
    addBalancedInkOutline(manifold, 0.0015);
    const breechBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.025, 0.095, 14), brassMat);
    breechBlock.rotation.x = Math.PI / 2;
    breechBlock.position.set(0, 0.036, -0.022);
    addBalancedInkOutline(breechBlock, 0.0015);
    const crossTee = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.056, 10), brassMat);
    crossTee.rotation.z = Math.PI / 2;
    crossTee.position.set(-0.018, 0.036, 0.008);
    const frontHex = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.022, 6), brassMat);
    frontHex.rotation.x = Math.PI / 2;
    frontHex.position.set(0, 0.036, -0.072);
    g.add(manifold, breechBlock, crossTee, frontHex);

    // Knurled Black Rotary Steam Valve Knob (parts.valveKnob, spins around X)
    const valveKnob = new THREE.Group();
    valveKnob.position.set(-0.048, 0.036, 0.008);
    const knobBody = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.021, 0.022, 14), rubberMat);
    knobBody.rotation.z = Math.PI / 2;
    addBalancedInkOutline(knobBody, 0.0014);
    const knobCap = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.026, 10), brassMat);
    knobCap.rotation.z = Math.PI / 2;
    const knobMarker = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.006, 0.04), brassMat);
    valveKnob.add(knobBody, knobCap, knobMarker);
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

    // Black Heat-Insulated Rubber Grip Sleeve (cradled cleanly by left hand!)
    const rubberSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.135, 14), rubberMat);
    rubberSleeve.rotation.x = Math.PI / 2;
    rubberSleeve.position.set(0, 0, -0.132);
    addBalancedInkOutline(rubberSleeve, 0.0015);
    wandBallJoint.add(rubberSleeve);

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

    // Pressurized White-Cyan Cryo-Steam Muzzle Jet (soft additive cones + billowing painterly steam sprites — ZERO black outlines!)
    const muzzleFx = new THREE.Group();
    muzzleFx.position.set(0, 0, -0.352);
    const outerJet = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.28, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xdffbff,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    outerJet.rotation.x = Math.PI / 2;
    outerJet.position.z = -0.13;
    outerJet.userData.skipNormalOutline = true;
    const innerJet = new THREE.Mesh(
      new THREE.ConeGeometry(0.024, 0.2, 12),
      new THREE.MeshBasicMaterial({
        color: 0x3ef5ff,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    innerJet.rotation.x = Math.PI / 2;
    innerJet.position.z = -0.09;
    innerJet.userData.skipNormalOutline = true;
    const steamJetPuffs = createPainterlyPuffCloud([
      [0, 0, -0.05, 0.13, 0xe8feff],
      [-0.02, 0.015, -0.12, 0.16, 0x9cf7ff],
      [0.02, -0.012, -0.18, 0.18, 0xf2feff],
    ]);
    muzzleFx.add(outerJet, innerJet, steamJetPuffs);
    muzzleFx.visible = false;
    wandBallJoint.add(muzzleFx);
    g.add(wandBallJoint);

    // === SUBTLE ALIEN TECH (< 8%): Top-mounted horizontal teal cryo-condenser vial (magazine) + rear analog dial ===
    const magazine = new THREE.Group();
    magazine.position.set(0.0, 0.084, -0.025);
    const glassShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.021, 0.021, 0.098, 14),
      earthMat({ color: 0x9cf7ff, transparent: true, opacity: 0.44, roughness: 0.14, depthWrite: false })
    );
    glassShell.rotation.x = Math.PI / 2;
    const capFront = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.014, 12), chromeMat);
    capFront.rotation.x = Math.PI / 2;
    capFront.position.z = -0.052;
    const capRear = capFront.clone();
    capRear.position.z = 0.052;
    // Glowing teal cryo fluid column (diegetic gauge!)
    const gaugeGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.088, 12);
    gaugeGeo.rotateX(Math.PI / 2);
    const gauge = new THREE.Mesh(gaugeGeo, new THREE.MeshBasicMaterial({ color: 0x2cf4e6 }));

    // Twin copper clamp brackets
    const tubeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.02, -0.008, -0.038),
      new THREE.Vector3(-0.032, -0.026, -0.02),
      new THREE.Vector3(-0.02, -0.044, 0.0),
    ]);
    const copperTube = new THREE.Mesh(new THREE.TubeGeometry(tubeCurve, 10, 0.004, 6, false), copperMat);
    magazine.add(glassShell, capFront, capRear, gauge, copperTube);
    g.add(magazine);

    // Soft painterly cryo-vapor hiss cloud when popping out depleted vial
    const steamVentFx = createPainterlyPuffCloud([
      [0.0, 0.015, 0.0, 0.14, 0xd8fcff],
      [-0.03, 0.025, 0.01, 0.1, 0x7ef6ff],
      [0.03, 0.02, -0.01, 0.1, 0xf2feff],
    ]);
    steamVentFx.position.set(0.0, 0.088, -0.025);
    steamVentFx.visible = false;
    g.add(steamVentFx);

    // Rear-facing Analog Pressure Gauge + Pivoting Needle right behind vial (parts.needle)
    const dialCase = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.014, 16), chromeMat);
    dialCase.rotation.x = Math.PI / 2;
    dialCase.position.set(-0.034, 0.072, 0.026);
    const dialFace = new THREE.Mesh(new THREE.CircleGeometry(0.0195, 16), dialFaceMat);
    dialFace.position.set(-0.034, 0.072, 0.034);
    const needle = new THREE.Group();
    needle.position.set(-0.034, 0.072, 0.0355);
    const needleBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.0028, 0.0145, 0.002),
      new THREE.MeshBasicMaterial({ color: 0xe03131 })
    );
    needleBar.position.y = 0.0055;
    needle.add(needleBar);
    g.add(dialCase, dialFace, needle);

    // Matches Ref C (06_fp_espresso_steam_wand.jpg): Left hand SUPINATED (palm-up, rot.z=2.22) cradling black rubber foregrip from underneath; Right hand raised squarely on walnut pistol grip!
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.036, -0.042, 0.056],
        rot: [0.16, 0.14, -1.42],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.48, 0.72, 0.44, 0.08], // index extended forward onto brass manifold trigger zone
          [1.14, 1.36, 0.9, 0.0],
          [1.16, 1.36, 0.9, 0.02],
          [1.1, 1.28, 0.84, 0.05]
        ),
        thumb: { cmcPitch: 0.36, cmcOppose: 0.46, mcpCurl: 0.48, ipCurl: 0.5 },
        visible: true,
      },
      left: {
        pos: [-0.042, -0.016, -0.148],
        rot: [0.16, -0.32, 2.22],
        wristPitch: 0.05,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.04, 1.28, 0.86, -0.04],
          [1.1, 1.32, 0.9, 0.0],
          [1.12, 1.34, 0.9, 0.02],
          [1.06, 1.26, 0.84, 0.05]
        ),
        thumb: { cmcPitch: 0.34, cmcOppose: 0.40, mcpCurl: 0.38, ipCurl: 0.42 },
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
      map: getDamascusTex(),
      metalness: 0.38,
      roughness: 0.2,
      envMapIntensity: 0.38,
    });
    const brightSteel = earthMat({ color: 0xeef4fa, metalness: 0.38, roughness: 0.18, envMapIntensity: 0.38 });
    const rosewood = earthMat({
      color: 0xffffff,
      map: getPakkawoodTex(),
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

    // Subtle serrated teeth ridge along left cutting edge
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.0038, 0.008, 4), brightSteel);
      tooth.rotation.z = Math.PI / 2;
      tooth.position.set(THREE.MathUtils.lerp(-0.066, -0.015, t), -0.022, THREE.MathUtils.lerp(-0.085, -0.295, t));
      bladeFlex.add(tooth);
    }

    // === SUBTLE ALIEN TECH (< 8%): Gyro-return stabilizer ring around offset tang ===
    const gyroRing = new THREE.Group();
    gyroRing.position.set(0, 0.002, -0.038);
    const ringHousing = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 8, 20), slateTech);
    const gauge = new THREE.Mesh(
      new THREE.TorusGeometry(0.035, 0.003, 6, 20),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    gyroRing.add(ringHousing, gauge);
    bladePivot.add(gyroRing);

    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.044, -0.016, 0.126],
        rot: [0.08, -0.14, -1.42],
        wristPitch: 0.04,
        wristYaw: -0.04,
        fingers: makeFingers(
          [0.72, 0.90, 0.56, -0.04],
          [0.76, 0.94, 0.58, 0.0],
          [0.78, 0.96, 0.60, 0.02],
          [0.74, 0.90, 0.56, 0.05]
        ),
        thumb: { cmcPitch: 0.34, cmcOppose: 0.38, mcpCurl: 0.40, ipCurl: 0.44 },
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

    const creamMat = earthMat({ color: 0xf4ebd9, roughness: 0.32, metalness: 0.06, envMapIntensity: 0.24 });
    const cherryRed = earthMat({ color: 0xcf2f35, roughness: 0.28, metalness: 0.14, envMapIntensity: 0.28 });
    const chromeMat = earthMat({ color: 0xedf3f9, metalness: 0.38, roughness: 0.16, envMapIntensity: 0.38 });
    const darkPlastic = earthMat({ color: 0x26252e, roughness: 0.52, metalness: 0.06 });
    const copperMat = earthMat({ color: 0xc97642, metalness: 0.36, roughness: 0.28 });

    // 1. Lower Cherry-Red Motor Tub (z: -0.11 to +0.10)
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.052, 0.21), cherryRed);
    lowerHull.position.set(0, -0.025, 0);
    addBalancedInkOutline(lowerHull, 0.0016);
    g.add(lowerHull);

    // Chrome Center Trim Band
    const trimBand = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.014, 0.216), chromeMat);
    trimBand.position.set(0, 0.004, 0);
    g.add(trimBand);

    // Cream Upper Body Dome + Arched Carry Handle
    const upperBody = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.048, 0.16), creamMat);
    upperBody.position.set(0, 0.032, -0.022);
    addBalancedInkOutline(upperBody, 0.0016);
    g.add(upperBody);

    // Swept Top Carry Handle Arch (ExtrudeGeometry in YZ plane)
    const handleArch = new THREE.Shape();
    handleArch.moveTo(-0.085, 0.01);
    handleArch.quadraticCurveTo(-0.075, 0.095, -0.01, 0.1);
    handleArch.lineTo(0.085, 0.092);
    handleArch.quadraticCurveTo(0.115, 0.085, 0.105, 0.0);
    handleArch.lineTo(0.075, 0.0);
    handleArch.quadraticCurveTo(0.082, 0.062, 0.062, 0.068);
    handleArch.lineTo(-0.015, 0.072);
    handleArch.quadraticCurveTo(-0.048, 0.068, -0.055, 0.01);
    handleArch.closePath();

    const archGeo = new THREE.ExtrudeGeometry(handleArch, {
      depth: 0.042,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2,
    });
    archGeo.center();
    const archMesh = new THREE.Mesh(archGeo, creamMat);
    archMesh.rotation.y = -Math.PI / 2;
    archMesh.position.set(0, 0.058, 0.01);
    addBalancedInkOutline(archMesh, 0.0016);
    g.add(archMesh);

    // Red Top Handle Spine Cap
    const topRedCap = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.018, 0.125), cherryRed);
    topRedCap.position.set(0, 0.104, 0.015);
    g.add(topRedCap);

    // Cooling Louver Slots on Sides
    for (const sx of [-0.047, 0.047]) {
      for (let i = 0; i < 4; i++) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.005, 0.034), darkPlastic);
        slot.position.set(sx, 0.024 + i * 0.008, -0.06);
        g.add(slot);
      }
    }

    // Tactile 5-Speed Thumb Slider (parts.bolt) + Eject Button
    const bolt = new THREE.Group();
    bolt.position.set(0, 0.114, -0.02);
    const sliderKnob = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.024), darkPlastic);
    addBalancedInkOutline(sliderKnob, 0.0012);
    bolt.add(sliderKnob);
    g.add(bolt);

    const ejectBtn = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.01, 0.018), darkPlastic);
    ejectBtn.position.set(0, 0.111, -0.052);
    g.add(ejectBtn);

    // 2. Twin Counter-Rotating Chrome Wire Beaters (parts.agitator & parts.spinCore)
    const buildBeater = (xPos: number) => {
      const beater = new THREE.Group();
      beater.position.set(xPos, -0.025, -0.108);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.145, 8), chromeMat);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = -0.072;
      beater.add(shaft);

      // Crossed stainless wire whisk paddles at front (-0.11 to -0.20)
      for (let w = 0; w < 2; w++) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0032, 6, 16), chromeMat);
        hoop.scale.set(0.82, 1.5, 1.0);
        hoop.rotation.x = Math.PI / 2;
        hoop.rotation.y = (w * Math.PI) / 2;
        hoop.position.z = -0.155;
        beater.add(hoop);
      }
      return beater;
    };

    const agitator = buildBeater(-0.025);
    const spinCore = buildBeater(0.025);
    g.add(agitator, spinCore);

    // High-RPM Cyan Plasma Arc Burst & Beater Spin-Blur Discs (additive, depthWrite:false, skipNormalOutline!)
    const muzzleFx = new THREE.Group();
    muzzleFx.position.set(0, -0.025, -0.265);
    const mixerSparks = createPainterlyPuffCloud([
      [0.0, 0.0, -0.02, 0.13, 0x56f7ff],
      [-0.025, 0.012, -0.03, 0.095, 0xd8feff],
      [0.025, -0.012, -0.03, 0.095, 0x3ef3ff],
    ]);
    const blurL = new THREE.Mesh(
      new THREE.RingGeometry(0.01, 0.032, 16),
      new THREE.MeshBasicMaterial({
        color: 0xdaf8ff,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    blurL.position.set(-0.025, 0, 0.01);
    blurL.userData.skipNormalOutline = true;
    const blurR = blurL.clone();
    blurR.position.x = 0.025;
    blurR.userData.skipNormalOutline = true;
    muzzleFx.add(mixerSparks, blurL, blurR);
    muzzleFx.visible = false;
    g.add(muzzleFx);

    // === SUBTLE ALIEN TECH (< 8%): Hose-clamped glowing cyan battery cell at rear cord port (magazine) ===
    const magazine = new THREE.Group();
    magazine.position.set(0, 0.015, 0.125);
    magazine.rotation.x = -0.52;
    const clampBand = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.016, 12), chromeMat);
    const cellShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.072, 12),
      earthMat({ color: 0xaef9ff, transparent: true, opacity: 0.45, roughness: 0.14, depthWrite: false })
    );
    cellShell.position.y = 0.032;
    const gauge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.062, 12),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    gauge.position.y = 0.032;
    const cellCap = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.01, 12), darkPlastic);
    cellCap.position.y = 0.068;
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.045, 6), copperMat);
    wire.position.set(0.02, 0.01, -0.015);
    magazine.add(clampBand, cellShell, gauge, cellCap, wire);
    g.add(magazine);

    // Right hand cleanly above top cream arch handle (clearing red speed slider!); Left hand SUPINATED cradling underside of front housing!
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.038, 0.084, 0.106],
        rot: [0.12, -0.20, -1.42],
        wristPitch: 0.05,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.96, 1.18, 0.76, -0.04],
          [1.00, 1.22, 0.78, 0.0],
          [1.02, 1.24, 0.80, 0.02],
          [0.96, 1.16, 0.74, 0.05]
        ),
        thumb: { cmcPitch: 0.38, cmcOppose: 0.40, mcpCurl: 0.40, ipCurl: 0.44 },
        visible: true,
      },
      left: {
        pos: [-0.048, -0.072, -0.028],
        rot: [0.14, -0.26, 2.26],
        wristPitch: 0.05,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.84, 1.04, 0.68, -0.04],
          [0.90, 1.10, 0.72, 0.0],
          [0.94, 1.12, 0.74, 0.02],
          [0.88, 1.04, 0.68, 0.05]
        ),
        thumb: { cmcPitch: 0.30, cmcOppose: 0.36, mcpCurl: 0.34, ipCurl: 0.38 },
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
      color: 0xd9e1ea,
      metalness: 0.38,
      roughness: 0.24,
      envMapIntensity: 0.36,
    });
    const darkGrip = earthMat({ color: 0x252630, roughness: 0.56, metalness: 0.08 });
    const clearAcrylic = earthMat({
      color: 0xf4fbff,
      transparent: true,
      opacity: 0.36,
      roughness: 0.14,
      metalness: 0.04,
      depthWrite: false,
    });
    const doughMat = earthMat({
      color: 0xffffff,
      map: getCookieDoughTex(),
      roughness: 0.62,
      metalness: 0.0,
    });
    const slateTech = earthMat({ color: 0x262d47, metalness: 0.34, roughness: 0.34 });

    // 1. Pistol Grip & Ratchet Housing (centered around z = +0.02)
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.042), darkGrip);
    grip.position.set(0, -0.068, 0.035);
    grip.rotation.x = 0.26;
    addBalancedInkOutline(grip, 0.0015);
    g.add(grip);

    const frameRear = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.065, 0.085), darkGrip);
    frameRear.position.set(0, 0.005, 0.012);
    addBalancedInkOutline(frameRear, 0.0015);
    g.add(frameRear);

    // Ratchet Squeeze Trigger (parts.trigger)
    const trigger = new THREE.Group();
    trigger.position.set(0, -0.015, -0.005);
    const trigBar = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.068, 0.018), darkGrip);
    trigBar.position.set(0, -0.032, -0.012);
    trigBar.rotation.x = -0.32;
    addBalancedInkOutline(trigBar, 0.0012);
    trigger.add(trigBar);
    g.add(trigger);

    // Exposed Ratchet Pinion Gear (parts.spinCore)
    const spinCore = new THREE.Group();
    spinCore.position.set(0, 0.012, 0.015);
    const pinion = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.044, 12), brushedAlum);
    pinion.rotation.z = Math.PI / 2;
    spinCore.add(pinion);
    g.add(spinCore);

    // Advancing Notched Steel Plunger Rod (parts.bolt)
    const bolt = new THREE.Group();
    bolt.position.set(0, 0.025, 0.09);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.012, 0.16), brushedAlum);
    const thumbPad = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.014, 14), brushedAlum);
    thumbPad.rotation.x = Math.PI / 2;
    thumbPad.position.z = 0.082;
    addBalancedInkOutline(thumbPad, 0.0012);
    bolt.add(rod, thumbPad);
    g.add(bolt);

    // 2. Clear Acrylic Tubular Cookie Press Barrel (z = -0.035 to -0.285)
    const rearCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.039, 0.034, 18), brushedAlum);
    rearCollar.rotation.x = Math.PI / 2;
    rearCollar.position.set(0, 0.025, -0.042);
    addBalancedInkOutline(rearCollar, 0.0015);
    g.add(rearCollar);

    const acrylicTube = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.23, 20), clearAcrylic);
    acrylicTube.rotation.x = Math.PI / 2;
    acrylicTube.position.set(0, 0.025, -0.17);
    acrylicTube.renderOrder = 2;
    addBalancedInkOutline(acrylicTube, 0.0015);
    g.add(acrylicTube);

    // Visible Stacked Cookie Dough Discs inside clear barrel (magazine + gauge!)
    const magazine = new THREE.Group();
    magazine.position.set(0, 0.025, -0.28);
    const gaugeGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.205, 16);
    gaugeGeo.rotateX(-Math.PI / 2);
    gaugeGeo.translate(0, 0, 0.1025); // anchored at front die cap end, scales Z 1.0 -> 0.05!
    const gauge = new THREE.Mesh(gaugeGeo, doughMat);
    gauge.renderOrder = 1;
    magazine.add(gauge);
    g.add(magazine);

    // Knurled Star-Cut Stainless Front Die Cap (parts.hopperLid)
    const hopperLid = new THREE.Group();
    hopperLid.position.set(0, 0.025, -0.295);
    const capRing = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.041, 0.032, 20), brushedAlum);
    capRing.rotation.x = Math.PI / 2;
    addBalancedInkOutline(capRing, 0.0015);
    const starBore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.034, 8),
      new THREE.MeshBasicMaterial({ color: 0x161421 })
    );
    starBore.rotation.x = Math.PI / 2;
    hopperLid.add(capRing, starBore);
    g.add(hopperLid);

    // === SUBTLE ALIEN TECH (< 8%): Top magnetic rail-stabilizer bar + twin magenta/cyan coils ===
    const railBar = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.295), slateTech);
    railBar.position.set(0, 0.072, -0.155);
    addBalancedInkOutline(railBar, 0.0012);
    const coilMagenta = new THREE.Mesh(
      new THREE.TorusGeometry(0.015, 0.004, 8, 16),
      new THREE.MeshBasicMaterial({ color: 0xff5da2 })
    );
    coilMagenta.position.set(0, 0.072, -0.275);
    const coilCyan = new THREE.Mesh(
      new THREE.TorusGeometry(0.015, 0.004, 8, 16),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    coilCyan.position.set(0, 0.072, -0.295);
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
        pos: [0.036, -0.068, 0.072],
        rot: [0.16, 0.14, -1.46],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.64, 0.88, 0.56, 0.04], // index tip seated squarely on ratchet squeeze bar
          [1.1, 1.34, 0.88, 0.0],
          [1.12, 1.34, 0.88, 0.02],
          [1.06, 1.26, 0.82, 0.05]
        ),
        thumb: { cmcPitch: 0.38, cmcOppose: 0.44, mcpCurl: 0.44, ipCurl: 0.48 },
        visible: true,
      },
      left: {
        pos: [-0.044, -0.034, -0.125],
        rot: [0.16, -0.34, 2.24],
        wristPitch: 0.05,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.74, 0.92, 0.6, -0.04],
          [0.8, 0.98, 0.64, 0.0],
          [0.84, 1.0, 0.66, 0.02],
          [0.8, 0.94, 0.62, 0.05]
        ),
        thumb: { cmcPitch: 0.24, cmcOppose: 0.26, mcpCurl: 0.28, ipCurl: 0.32 },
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
      color: 0xc9262c,
      metalness: 0.34,
      roughness: 0.26,
      envMapIntensity: 0.34,
    });
    const chromeMat = earthMat({ color: 0xeef3f8, metalness: 0.38, roughness: 0.16, envMapIntensity: 0.38 });
    const dialFaceMat = earthMat({ color: 0xffffff, map: getPressureDialTex(), roughness: 0.35, metalness: 0.05 });

    // 1. Anodized Brushed Cherry-Red Café Siphon Canister Body
    const { geo: bodyGeo } = makeCenteredLathe(
      [
        [0.001, 0.0],
        [0.05, 0.006],
        [0.054, 0.02],
        [0.054, 0.135],
        [0.046, 0.175],
        [0.042, 0.19],
      ],
      22
    );
    const bodyMesh = new THREE.Mesh(bodyGeo, cherryAluminum);
    bodyMesh.position.set(0, -0.095, 0);
    addBalancedInkOutline(bodyMesh, 0.0018);
    g.add(bodyMesh);

    // Knurled Chrome Screw Head Collar + Dome Cap
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.028, 20), chromeMat);
    collar.position.set(0, 0.015, 0);
    addBalancedInkOutline(collar, 0.0016);
    const headDome = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.044, 0.048, 18), chromeMat);
    headDome.position.set(0, 0.052, 0);
    addBalancedInkOutline(headDome, 0.0016);
    g.add(collar, headDome);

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
      new THREE.CylinderGeometry(0.013, 0.013, 0.064, 12),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    gauge.position.y = 0.042;
    magazine.add(holderNut, cryoTube, cryoCap, gauge);
    g.add(magazine);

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
        pos: [0.068, 0.028, 0.104],
        rot: [0.16, -0.26, -1.24],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.84, 1.08, 0.70, 0.04],
          [0.94, 1.18, 0.78, 0.0],
          [0.98, 1.20, 0.80, 0.02],
          [0.92, 1.14, 0.74, 0.05]
        ),
        thumb: { cmcPitch: 0.26, cmcOppose: 0.32, mcpCurl: 0.28, ipCurl: 0.32 },
        visible: true,
      },
      left: {
        pos: [-0.056, -0.094, 0.044],
        rot: [0.12, 0.26, 1.16],
        wristPitch: 0.04,
        wristYaw: 0.0,
        fingers: makeFingers(
          [0.88, 1.08, 0.72, -0.04],
          [0.94, 1.14, 0.76, 0.0],
          [0.96, 1.16, 0.78, 0.02],
          [0.92, 1.1, 0.74, 0.05]
        ),
        thumb: { cmcPitch: 0.38, cmcOppose: 0.38, mcpCurl: 0.4, ipCurl: 0.44 },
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
      color: 0xffffff,
      map: getMapleWoodTex(),
      roughness: 0.52,
      metalness: 0.02,
      envMapIntensity: 0.18,
    });
    const brassMat = earthMat({ color: 0xc99c42, metalness: 0.38, roughness: 0.3, envMapIntensity: 0.34 });
    const redHandleMat = earthMat({ color: 0xc92c2c, roughness: 0.44, metalness: 0.06, envMapIntensity: 0.22 });
    const steelAxle = earthMat({ color: 0xdce4ee, metalness: 0.38, roughness: 0.22 });
    const slateTech = earthMat({ color: 0x24293d, metalness: 0.36, roughness: 0.34 });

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

    // === SUBTLE ALIEN TECH (< 8%): Bolted gravity-accelerator center collar + 4 flare-out micro-fins ===
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.054, 20), slateTech);
    collar.rotation.z = Math.PI / 2;
    addBalancedInkOutline(collar, 0.0016);
    g.add(collar);

    // Recessed Violet Gravity Energy Vents (gauge)
    const gauge = new THREE.Mesh(
      new THREE.TorusGeometry(0.057, 0.0042, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xa86bff })
    );
    gauge.rotation.y = Math.PI / 2;
    g.add(gauge);

    // 4 Hinged Flare-Out Shockwave Micro-Fins (parts.shellPips)
    const shellPips: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.012, 0.016), slateTech);
      const r = 0.058;
      fin.position.set(0, Math.cos(ang) * r, Math.sin(ang) * r);
      fin.rotation.x = ang;
      fin.userData.baseAngle = ang;
      g.add(fin);
      shellPips.push(fin);
    }

    // Both hands gripping over-top of the horizontal X-axis red rotating handles w/ forearms angled cleanly DOWN toward bottom corners!
    const defaultPoses: { right: HandPose; left: HandPose } = {
      right: {
        pos: [0.236, 0.014, 0.056],
        rot: [0.34, -0.14, -0.22],
        wristPitch: -0.18,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.06, 1.28, 0.86, -0.04],
          [1.10, 1.32, 0.88, 0.0],
          [1.12, 1.32, 0.88, 0.02],
          [1.06, 1.26, 0.82, 0.05]
        ),
        thumb: { cmcPitch: 0.42, cmcOppose: 0.46, mcpCurl: 0.48, ipCurl: 0.52 },
        visible: true,
      },
      left: {
        pos: [-0.236, 0.014, 0.056],
        rot: [0.34, 0.14, 0.22],
        wristPitch: -0.18,
        wristYaw: 0.0,
        fingers: makeFingers(
          [1.06, 1.28, 0.86, -0.04],
          [1.10, 1.32, 0.88, 0.0],
          [1.12, 1.32, 0.88, 0.02],
          [1.06, 1.26, 0.82, 0.05]
        ),
        thumb: { cmcPitch: 0.42, cmcOppose: 0.46, mcpCurl: 0.48, ipCurl: 0.52 },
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
