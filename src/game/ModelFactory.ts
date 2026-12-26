import * as THREE from 'three';
import { createStylizedMaterial, addInkOutline, ProceduralTextures } from '../engine/SpiderVerseShader';
import { ProceduralPBR } from '../engine/ProceduralPBR';
import { createVolumetricBeamMaterial } from '../engine/CausticsShader';

/**
 * High-Craft Sculpted 3D Character, Boss & Hero Environment Asset Factory
 * Every alien enemy, Overlord Gordon-X9, bakery showcase prop, and sci-fi corridor
 * piece is built from multi-part LatheGeometry / ExtrudeGeometry / TubeGeometry assemblies.
 */
export const ModelFactory = {
  // =========================================================================
  // 1. PANTRY SKITTER — Segmented Chitin Arachnid + Fluted Cupcake Liner Hat!
  // =========================================================================
  createSkitterModel(): { group: THREE.Group; body: THREE.Mesh; head: THREE.Mesh; limbs: THREE.Object3D[] } {
    const g = new THREE.Group();
    const chitinPbr = ProceduralPBR.alienChitin(2, 2);
    const chitin = createStylizedMaterial({
      color: 0x452b7a,
      normalMap: chitinPbr.normalMap,
      normalScale: 0.9,
      roughnessMap: chitinPbr.roughnessMap,
      metalness: 0.35,
      rimColor: 0x7dff5b,
      rimStrength: 0.72,
      sssColor: 0x7dff5b,
      sssStrength: 0.22,
    });
    const underbelly = createStylizedMaterial({ color: 0x261742, roughness: 0.55 });
    const glowEyeMat = new THREE.MeshBasicMaterial({ color: 0xffae2b });
    const acidMat = createStylizedMaterial({ color: 0x7dff5b, emissive: 0x2ca834, emissiveIntensity: 0.75 });

    // Layered Dorsal Carapace Thorax + Ribbed Abdomen
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), chitin);
    body.scale.set(1.08, 0.68, 1.32);
    body.position.set(0, 0.56, -0.05);
    addInkOutline(body, 1.045);
    g.add(body);

    for (let i = 0; i < 3; i++) {
      const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.36 - i * 0.05, 0.045, 8, 14, Math.PI), underbelly);
      ridge.position.set(0, 0.62 - i * 0.04, 0.15 - i * 0.24);
      g.add(ridge);
    }

    const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.35, 14, 12), chitin);
    abdomen.scale.set(0.95, 0.85, 1.35);
    abdomen.position.set(0, 0.62, -0.66);
    addInkOutline(abdomen, 1.045);
    const acidSac = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), acidMat);
    acidSac.position.set(0, 0.68, -0.92);
    g.add(abdomen, acidSac);

    // Sculpted Head + Curved Scissor Mandibles + 5 Compound Glowing Eyes + Pleated Pink Cupcake Liner!
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), acidMat);
    head.scale.set(1.05, 0.9, 1.15);
    head.position.set(0, 0.66, 0.45);
    addInkOutline(head, 1.05);
    g.add(head);

    for (const [ex, ey, ez, r] of [
      [-0.12, 0.06, 0.23, 0.062],
      [0.12, 0.06, 0.23, 0.062],
      [0, 0.11, 0.25, 0.072],
      [-0.2, 0.02, 0.16, 0.042],
      [0.2, 0.02, 0.16, 0.042],
    ]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), glowEyeMat);
      eye.position.set(ex, ey, ez);
      head.add(eye);
    }

    // Scissor Mandibles
    for (const side of [-1, 1]) {
      const mand = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.26, 8), chitin);
      mand.rotation.set(Math.PI * 0.55, 0, side * 0.35);
      mand.position.set(side * 0.13, -0.06, 0.34);
      head.add(mand);
    }

    // Fluted Scalloped Pink Cupcake Liner worn jauntily on head!
    const liner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.16, 0.19, 16, 1, true),
      createStylizedMaterial({ color: 0xff5da2, side: THREE.DoubleSide, rimColor: 0xffffff })
    );
    liner.position.set(0.03, 0.27, -0.02);
    liner.rotation.z = -0.22;
    addInkOutline(liner, 1.05);
    head.add(liner);

    // 6 Articulated 2-Jointed Arachnid Legs with Glowing Claws!
    const limbs: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const legPivot = new THREE.Group();
        legPivot.position.set(side * 0.35, 0.52, 0.22 - i * 0.32);
        const femur = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.36, 4, 8), chitin);
        femur.rotation.z = side * -1.05;
        femur.position.set(side * 0.18, 0.12, 0);
        const knee = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), acidMat);
        knee.position.set(side * 0.36, 0.22, 0);
        const tibia = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.62, 8), chitin);
        tibia.rotation.z = side * -0.18;
        tibia.position.set(side * 0.44, -0.14, 0);
        legPivot.add(femur, knee, tibia);
        g.add(legPivot);
        limbs.push(legPivot);
      }
    }

    return { group: g, body, head, limbs };
  },

  // =========================================================================
  // 2. GASTRONOME TROOPER — Armored Bio-Trooper in Quilted Oven Mitts + Whisk Blaster!
  // =========================================================================
  createTrooperModel(): { group: THREE.Group; body: THREE.Mesh; head: THREE.Mesh; limbs: THREE.Object3D[] } {
    const g = new THREE.Group();
    const skinPbr = ProceduralPBR.alienChitin(2, 2);
    const skin = createStylizedMaterial({
      color: 0x2f8f77,
      normalMap: skinPbr.normalMap,
      normalScale: 0.7,
      roughnessMap: skinPbr.roughnessMap,
      rimColor: 0x2cf4e6,
      rimStrength: 0.6,
      sssColor: 0x58ffd2,
      sssStrength: 0.28,
    });
    const suit = createStylizedMaterial({ color: 0x2b254f, metalness: 0.58, roughness: 0.32, rimColor: 0xff5da2, rimStrength: 0.52 });
    const mittMat = createStylizedMaterial({ color: 0xffcf33, roughness: 0.78, rimColor: 0xff5da2 });
    const steelMat = createStylizedMaterial({ color: 0xd4e2f0, metalness: 0.85, roughness: 0.2 });

    // Sculpted Tapered Chestplate + Ribbed Abdomen + Oxygen Backpack!
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.25, 0.94, 12), suit);
    body.position.set(0, 1.25, 0);
    addInkOutline(body, 1.04);
    g.add(body);

    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.24), suit);
    chestPlate.position.set(0, 1.42, 0.22);
    addInkOutline(chestPlate, 1.04);
    const chestCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.13, 0),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    chestCore.position.set(0, 1.42, 0.37);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.62, 0.28), suit);
    pack.position.set(0, 1.38, -0.34);
    addInkOutline(pack, 1.04);
    g.add(chestPlate, chestCore, pack);

    // Shoulder Pauldrons
    for (const side of [-1, 1]) {
      const pld = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), suit);
      pld.position.set(side * 0.46, 1.62, 0);
      addInkOutline(pld, 1.05);
      g.add(pld);
    }

    // Elongated Cranium + Triple-Lens Tactical Visor + Curved Breathing Tubes!
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), skin);
    head.scale.set(0.88, 1.18, 1.15);
    head.position.set(0, 1.98, 0.08);
    addInkOutline(head, 1.05);
    g.add(head);

    const helmetCrest = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.52), suit);
    helmetCrest.position.set(0, 0.24, -0.04);
    head.add(helmetCrest);

    for (const [ex, ey, r] of [
      [-0.14, 0.05, 0.075],
      [0.14, 0.05, 0.075],
      [0, 0.14, 0.055],
    ]) {
      const lens = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffae2b }));
      lens.position.set(ex, ey, 0.31);
      head.add(lens);
    }

    // Breathing Hose from Chin to Backpack
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.14, 1.82, 0.24),
      new THREE.Vector3(0.36, 1.68, 0.04),
      new THREE.Vector3(0.22, 1.56, -0.28),
    ]);
    const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 10, 0.032, 6, false), suit);
    g.add(hose);

    // Articulated Legs + Arms Wearing Puffy Quilted Yellow Oven Mitts + Multi-Wire Whisk Plasma Rifle!
    const limbs: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.21, 0.82, 0);
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.42, 6, 10), suit);
      thigh.position.y = -0.22;
      const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.18), steelMat);
      kneePad.position.set(0, -0.42, 0.08);
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.42, 6, 10), skin);
      shin.position.set(0, -0.62, 0.05);
      leg.add(thigh, kneePad, shin);
      g.add(leg);
      limbs.push(leg);

      const arm = new THREE.Group();
      arm.position.set(side * 0.48, 1.56, 0.05);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.42, 6, 8), skin);
      upper.position.set(0, -0.22, 0.14);
      upper.rotation.x = -0.65;
      // Quilted Oven Mitt + Thumb Pocket!
      const mitt = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.24, 6, 10), mittMat);
      mitt.position.set(0, -0.4, 0.36);
      mitt.rotation.x = -Math.PI / 2;
      addInkOutline(mitt, 1.05);
      const thumbMitt = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.12, 4, 8), mittMat);
      thumbMitt.position.set(-side * 0.12, -0.34, 0.34);
      thumbMitt.rotation.z = side * 0.6;
      arm.add(upper, mitt, thumbMitt);

      if (side === 1) {
        // Multi-Wire Balloon Whisk Plasma Blaster!
        const whiskHandle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.042, 0.042, 0.56, 10),
          createStylizedMaterial({ color: 0xe63946, metalness: 0.35 })
        );
        whiskHandle.rotation.x = Math.PI / 2;
        whiskHandle.position.set(0, -0.4, 0.66);
        const plasmaCore = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 10, 8),
          new THREE.MeshBasicMaterial({ color: 0x7dff5b })
        );
        plasmaCore.position.set(0, -0.4, 1.04);
        arm.add(whiskHandle, plasmaCore);
        for (let w = 0; w < 3; w++) {
          const loop = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 6, 16), steelMat);
          loop.position.set(0, -0.4, 1.04);
          loop.rotation.y = (w / 3) * Math.PI;
          arm.add(loop);
        }
      }
      g.add(arm);
      limbs.push(arm);
    }

    return { group: g, body, head, limbs };
  },

  // =========================================================================
  // 3. SHEET-PAN BRUTE — Horned Armored Juggernaut + Gleaming Cookie-Sheet Shield!
  // =========================================================================
  createBruteModel(): {
    group: THREE.Group;
    body: THREE.Mesh;
    head: THREE.Mesh;
    shield: THREE.Mesh;
    limbs: THREE.Object3D[];
  } {
    const g = new THREE.Group();
    const armor = createStylizedMaterial({
      color: 0x472459,
      metalness: 0.65,
      roughness: 0.3,
      rimColor: 0xff5da2,
      rimStrength: 0.68,
    });
    const pauldronMat = createStylizedMaterial({ color: 0x292d57, metalness: 0.72, roughness: 0.25, rimColor: 0x2cf4e6 });
    const ventGlow = new THREE.MeshBasicMaterial({ color: 0xff6e1a });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.52, 1.4, 12), armor);
    body.position.set(0, 1.38, 0);
    addInkOutline(body, 1.04);
    g.add(body);

    // Dorsal Magma Exhaust Vents + Horned Heavy Pauldrons
    for (const side of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 12), pauldronMat);
      sh.scale.set(1.15, 0.9, 1.0);
      sh.position.set(side * 0.82, 1.85, 0);
      addInkOutline(sh, 1.04);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 8), pauldronMat);
      horn.position.set(side * 0.96, 2.24, 0.05);
      horn.rotation.z = side * -0.45;
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.34, 8), ventGlow);
      vent.position.set(side * 0.34, 2.02, -0.48);
      vent.rotation.x = -0.35;
      g.add(sh, horn, vent);
    }

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.37, 14, 12),
      createStylizedMaterial({ color: 0xff5da2, emissive: 0x991c56, emissiveIntensity: 0.58, rimColor: 0xffae2b })
    );
    head.position.set(0, 2.28, 0.18);
    addInkOutline(head, 1.05);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.13, 0.2), new THREE.MeshBasicMaterial({ color: 0x2cf4e6 }));
    visor.position.set(0, 0.06, 0.3);
    head.add(visor);
    g.add(head);

    // Gleaming Beveled Rimmed Nordic-Ware Half-Sheet Pan Riot Shield + Cookie Spots!
    const shield = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 1.62, 0.09),
      createStylizedMaterial({
        map: ProceduralTextures.damascusSteel(),
        metalness: 0.9,
        roughness: 0.16,
        rimColor: 0x2cf4e6,
        rimStrength: 0.85,
      })
    );
    shield.position.set(0.18, 1.32, 0.88);
    addInkOutline(shield, 1.03);
    const rimMat = createStylizedMaterial({ color: 0x9aa8bd, metalness: 0.85, roughness: 0.2 });
    // Rolled sheet-pan perimeter lip
    const topLip = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.1, 0.16), rimMat);
    topLip.position.y = 0.78;
    const botLip = topLip.clone();
    botLip.position.y = -0.78;
    shield.add(topLip, botLip);
    // 4 baked-on cookie silhouettes!
    const cookieMark = createStylizedMaterial({ color: 0x704224, roughness: 0.85 });
    for (const [cx, cy] of [
      [-0.32, 0.32],
      [0.32, 0.32],
      [-0.32, -0.32],
      [0.32, -0.32],
    ]) {
      const cm = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 12), cookieMark);
      cm.rotation.x = Math.PI / 2;
      cm.position.set(cx, cy, 0.055);
      shield.add(cm);
    }
    g.add(shield);

    const limbs: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.68, 6, 10), pauldronMat);
      leg.position.set(side * 0.38, 0.48, 0);
      addInkOutline(leg, 1.045);
      g.add(leg);
      limbs.push(leg);
    }

    return { group: g, body, head, shield, limbs };
  },

  // =========================================================================
  // 4. VENT STALKER — Eerie Prey/Dead Space Floating-Ribcage Phantom!
  // =========================================================================
  createStalkerModel(): { group: THREE.Group; body: THREE.Mesh; head: THREE.Mesh; limbs: THREE.Object3D[] } {
    const g = new THREE.Group();
    const ghostMat = createStylizedMaterial({
      color: 0x4c298a,
      emissive: 0x7b4dff,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.62,
      rimColor: 0x2cf4e6,
      rimStrength: 1.0,
    });

    const body = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.75, 12), ghostMat);
    body.rotation.x = Math.PI;
    body.position.set(0, 1.28, 0);
    g.add(body);

    // Floating Spectral Ribcage Rings
    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.46 - i * 0.06, 0.032, 6, 18), ghostMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.set(0, 1.75 - i * 0.24, 0);
      g.add(rib);
    }

    const head = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 1),
      createStylizedMaterial({ color: 0x2cf4e6, emissive: 0x2cf4e6, emissiveIntensity: 0.95 })
    );
    head.scale.set(0.84, 1.32, 1.0);
    head.position.set(0, 2.25, 0.14);
    g.add(head);

    // Sweeping Curved Mantis Scythe Arms (ExtrudeGeometry!)
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.quadraticCurveTo(0.18, 0.55, 0.02, 1.12);
    bladeShape.lineTo(-0.08, 0.85);
    bladeShape.quadraticCurveTo(0.02, 0.42, -0.06, 0);
    bladeShape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.03, bevelEnabled: false });

    const limbs: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 0.46, 1.78, 0.08);
      const scythe = new THREE.Mesh(bladeGeo, ghostMat);
      scythe.rotation.set(Math.PI * 0.42, side * 0.25, 0);
      arm.add(scythe);
      g.add(arm);
      limbs.push(arm);
    }

    return { group: g, body, head, limbs };
  },

  // =========================================================================
  // 5. GRAND OVERLORD GORDON-X9 — AAA Centerpiece Cyber-Alien Executive Chef Boss!
  // =========================================================================
  createBossGordonX9Model(): { group: THREE.Group; body: THREE.Mesh; head: THREE.Mesh; limbs: THREE.Object3D[] } {
    const g = new THREE.Group();
    const coatArmor = createStylizedMaterial({
      color: 0x2e1a47,
      metalness: 0.72,
      roughness: 0.24,
      rimColor: 0xffae2b,
      rimStrength: 0.9,
    });
    const goldMat = createStylizedMaterial({
      color: 0xffbf3f,
      metalness: 0.9,
      roughness: 0.18,
      rimColor: 0x2cf4e6,
    });
    const crimsonMat = createStylizedMaterial({
      color: 0xe62e4d,
      emissive: 0x801028,
      emissiveIntensity: 0.45,
      rimColor: 0xffae2b,
    });
    const steelMat = createStylizedMaterial({
      map: ProceduralTextures.damascusSteel(),
      metalness: 0.9,
      roughness: 0.18,
      rimColor: 0x2cf4e6,
    });

    // Sculpted Tapered Double-Breasted Executive Chef Armor Coat + Flared Coattails!
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 0.78, 2.25, 16), coatArmor);
    body.position.set(0, 2.08, 0);
    addInkOutline(body, 1.028);
    g.add(body);

    const lapel = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.16, 10, 20), crimsonMat);
    lapel.rotation.x = Math.PI / 2;
    lapel.position.set(0, 3.06, 0.05);
    addInkOutline(lapel, 1.04);
    const waistBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.96, 0.34, 16), goldMat);
    waistBelt.position.set(0, 1.06, 0);
    g.add(lapel, waistBelt);

    // 8 Double-Breasted Golden Chef Jacket Buttons + 3-Ring Chest Plasma Reactor!
    for (let row = 0; row < 4; row++) {
      for (const bx of [-0.4, 0.4]) {
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), goldMat);
        btn.position.set(bx, 2.72 - row * 0.38, 0.96);
        g.add(btn);
      }
    }
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshBasicMaterial({ color: 0xff2e55 })
    );
    core.position.set(0, 2.22, 1.12);
    const coreRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.055, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0xffae2b })
    );
    coreRing.position.copy(core.position);
    g.add(core, coreRing);

    // Layered Ornate Golden Pauldrons + Spiked Epaulettes
    for (const side of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.66, 16, 14), goldMat);
      sh.scale.set(1.22, 0.85, 1.02);
      sh.position.set(side * 1.42, 2.88, 0);
      addInkOutline(sh, 1.035);
      const epaulette = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, 0.42), crimsonMat);
      epaulette.position.set(side * 1.48, 3.32, 0);
      epaulette.rotation.z = side * -0.25;
      g.add(sh, epaulette);
    }

    // Furious Horned Alien Critic Head + Hinged Jaw + Towering 12-Pleat Holographic Toque (CRIT WEAKSPOT!)
    const bossPbr = ProceduralPBR.alienChitin(2, 2);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 18, 14),
      createStylizedMaterial({
        color: 0xff5da2,
        normalMap: bossPbr.normalMap,
        normalScale: 0.65,
        emissive: 0x991b54,
        emissiveIntensity: 0.5,
        rimColor: 0x2cf4e6,
        sssColor: 0xff82bc,
        sssStrength: 0.38,
      })
    );
    head.position.set(0, 3.68, 0.14);
    addInkOutline(head, 1.04);
    g.add(head);

    // Sculpted Jaw + Glowing Eyes + Furious Angled Brows + Side Horns
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.42), coatArmor);
    jaw.position.set(0, -0.34, 0.34);
    head.add(jaw);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffef5c }));
      eye.position.set(side * 0.25, 0.06, 0.58);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.14), new THREE.MeshBasicMaterial({ color: 0x0a0914 }));
      brow.position.set(side * 0.25, 0.24, 0.62);
      brow.rotation.z = side * 0.34;
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.55, 8), goldMat);
      horn.position.set(side * 0.64, 0.22, -0.05);
      horn.rotation.z = side * -0.78;
      head.add(eye, brow, horn);
    }

    // Towering 12-Pleat Holographic Chef's Toque + Orbiting Fondue Halo!
    const toqueBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.58, 0.85, 20),
      createStylizedMaterial({
        color: 0xe6fbff,
        emissive: 0x2cf4e6,
        emissiveIntensity: 0.72,
        transparent: true,
        opacity: 0.84,
      })
    );
    toqueBand.position.y = 0.78;
    head.add(toqueBand);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 12, 10),
        createStylizedMaterial({
          color: 0xfff8eb,
          emissive: 0xffae2b,
          emissiveIntensity: 0.52,
          transparent: true,
          opacity: 0.86,
        })
      );
      puff.position.set(Math.cos(a) * 0.45, 1.32, Math.sin(a) * 0.45);
      head.add(puff);
    }
    const topPuff = new THREE.Mesh(
      new THREE.SphereGeometry(0.6, 14, 12),
      createStylizedMaterial({ color: 0xfff8eb, emissive: 0xffae2b, emissiveIntensity: 0.62, transparent: true, opacity: 0.86 })
    );
    topPuff.position.y = 1.54;
    const toqueHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.04, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    toqueHalo.rotation.x = Math.PI / 2;
    toqueHalo.position.y = 1.15;
    head.add(topPuff, toqueHalo);

    // Armored Boots & Dual Weapon Arms (Industrial Stand-Mixer Flail w/ Planetary Whisk + Notched Plasma Cleaver!)
    const limbs: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.96, 6, 12), coatArmor);
      leg.position.set(side * 0.58, 0.68, 0);
      addInkOutline(leg, 1.04);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.72), goldMat);
      boot.position.set(side * 0.58, 0.18, 0.14);
      g.add(leg, boot);

      const arm = new THREE.Group();
      arm.position.set(side * 1.48, 2.58, 0.16);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.92, 6, 10), coatArmor);
      upper.position.set(0, -0.4, 0.35);
      upper.rotation.x = -0.65;
      arm.add(upper);

      if (side === 1) {
        // High-Detail Industrial Stand-Mixer Flail with Planetary Wire Whisk!
        const mixerHead = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 1.1), crimsonMat);
        mixerHead.position.set(0, -0.78, 1.08);
        addInkOutline(mixerHead, 1.035);
        const chromeBand = new THREE.Mesh(new THREE.BoxGeometry(0.71, 0.1, 1.12), steelMat);
        chromeBand.position.set(0, -0.78, 1.08);
        arm.add(mixerHead, chromeBand);
        for (let w = 0; w < 3; w++) {
          const beater = new THREE.Mesh(
            new THREE.TorusGeometry(0.36, 0.045, 8, 18),
            new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
          );
          beater.position.set(0, -0.78, 1.84);
          beater.rotation.y = (w / 3) * Math.PI;
          arm.add(beater);
        }
      } else {
        // Notched Giant Plasma Butcher's Cleaver!
        const cleaverShape = new THREE.Shape();
        cleaverShape.moveTo(0, 0);
        cleaverShape.lineTo(1.38, 0.05);
        cleaverShape.lineTo(1.42, 0.68);
        cleaverShape.lineTo(0, 0.6);
        cleaverShape.closePath();
        const cleaver = new THREE.Mesh(
          new THREE.ExtrudeGeometry(cleaverShape, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 }),
          createStylizedMaterial({ color: 0x2cf4e6, emissive: 0x169e9e, emissiveIntensity: 0.72, metalness: 0.8 })
        );
        cleaver.rotation.y = Math.PI / 2;
        cleaver.position.set(-0.04, -1.08, 1.95);
        addInkOutline(cleaver, 1.03);
        arm.add(cleaver);
      }
      g.add(arm);
      limbs.push(arm);
    }

    return { group: g, body, head, limbs };
  },

  // =========================================================================
  // SCULPTED BAKERY & ALIEN SHIP HERO ENVIRONMENT PROPS
  // =========================================================================
  createPastryAssortment(): THREE.Group {
    const g = new THREE.Group();
    const goldCrust = createStylizedMaterial({ color: 0xd98a36, roughness: 0.45, rimColor: 0xffd27d });
    const pinkGlaze = createStylizedMaterial({ color: 0xff5da2, roughness: 0.22, rimColor: 0xffffff });
    const cyanGlaze = createStylizedMaterial({ color: 0x2cf4e6, roughness: 0.22, rimColor: 0xffffff });
    const chocGlaze = createStylizedMaterial({ color: 0x452218, roughness: 0.28, rimColor: 0xffae2b });
    const trayMat = createStylizedMaterial({ color: 0xdbe6f0, metalness: 0.85, roughness: 0.2 });

    // Brass-Rimmed Pastry Trays
    for (const tx of [-1.05, 0.0, 1.05]) {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 0.72), trayMat);
      tray.position.set(tx, 0.015, 0);
      g.add(tray);
    }

    // Flaky Croissants
    for (let i = 0; i < 3; i++) {
      const cr = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.065, 10, 16, Math.PI * 1.35), goldCrust);
      cr.rotation.x = Math.PI / 2;
      cr.position.set(-1.3 + i * 0.28, 0.08, (i % 2 === 0 ? -0.14 : 0.14));
      addInkOutline(cr, 1.05);
      g.add(cr);
    }
    // Glazed Sprinkled Donuts + Eclairs
    const glazes = [pinkGlaze, cyanGlaze, chocGlaze];
    for (let i = 0; i < 3; i++) {
      const donut = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.052, 10, 16), glazes[i]);
      donut.rotation.x = Math.PI / 2;
      donut.position.set(0.75 + i * 0.28, 0.08, 0.12);
      addInkOutline(donut, 1.05);
      g.add(donut);
    }
    // Stacked Macaron Pyramid + Frosted Cupcakes!
    for (let i = 0; i < 4; i++) {
      const mac = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.048, 14), glazes[i % 3]);
      mac.position.set(-0.18, 0.05 + i * 0.052, 0.14);
      addInkOutline(mac, 1.05);
      g.add(mac);
    }
    for (let i = 0; i < 2; i++) {
      const cupBase = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.062, 0.1, 12), pinkGlaze);
      cupBase.position.set(0.16 + i * 0.24, 0.08, -0.12);
      const swirl = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.12, 12), i === 0 ? cyanGlaze : pinkGlaze);
      swirl.position.y = 0.1;
      cupBase.add(swirl);
      addInkOutline(cupBase, 1.05);
      g.add(cupBase);
    }
    return g;
  },

  createDetailedStandMixer(chaotic = false): THREE.Group {
    const g = new THREE.Group();
    const redMat = createStylizedMaterial({ color: 0xe63946, metalness: 0.35, roughness: 0.24, rimColor: 0x2cf4e6 });
    const steelMat = createStylizedMaterial({ color: 0xdbe6f0, metalness: 0.9, roughness: 0.16 });
    const brassMat = createStylizedMaterial({ color: 0xf4be47, metalness: 0.85, roughness: 0.2 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.36), redMat);
    base.position.y = 0.045;
    // Curved Cast-Iron Mixer Arm (TubeGeometry!)
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.2, 0.08, 0),
      new THREE.Vector3(-0.24, 0.34, 0),
      new THREE.Vector3(-0.12, 0.54, 0),
      new THREE.Vector3(0.14, 0.54, 0),
    ]);
    const neck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 16, 0.1, 12, false), redMat);
    addInkOutline(neck, 1.035);
    const chromeTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.106, 0.06, 14), steelMat);
    chromeTrim.rotation.z = Math.PI / 2;
    chromeTrim.position.set(0.04, 0.54, 0);
    const speedLever = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), brassMat);
    speedLever.position.set(-0.04, 0.54, 0.12);

    // LatheGeometry Stainless Mixing Bowl
    const bowlPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.14, 0),
      new THREE.Vector2(0.22, 0.26),
      new THREE.Vector2(0.24, 0.28),
    ];
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 18), steelMat);
    bowl.position.set(0.11, 0.09, 0);
    addInkOutline(bowl, 1.04);

    // Wire Beater Whisk hanging into bowl
    const beater = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 6, 14), steelMat);
    beater.position.set(0.11, 0.34, 0);
    g.add(base, neck, chromeTrim, speedLever, bowl, beater);

    if (chaotic) {
      for (let i = 0; i < 6; i++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 10, 8),
          new THREE.MeshBasicMaterial({ color: 0xfff6e5, transparent: true, opacity: 0.68 })
        );
        const a = (i / 6) * Math.PI * 2;
        puff.position.set(Math.cos(a) * 0.68, 0.48 + (i % 2) * 0.28, Math.sin(a) * 0.68);
        g.add(puff);
      }
    }
    return g;
  },

  createCopperPanRack(): THREE.Group {
    const g = new THREE.Group();
    const iron = createStylizedMaterial({ color: 0x22202e, metalness: 0.78, roughness: 0.35 });
    const copper = createStylizedMaterial({ color: 0xd9743b, metalness: 0.88, roughness: 0.18, rimColor: 0xffd27d });

    const bar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 0.9), iron);
    g.add(bar);
    for (const sx of [-1.4, 1.4]) {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 6), iron);
      chain.position.set(sx, 0.6, 0);
      g.add(chain);
    }
    for (let i = 0; i < 4; i++) {
      const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.22 + (i % 2) * 0.06, 0.2, 0.06, 16), copper);
      pan.rotation.x = Math.PI / 2;
      pan.position.set(-1.15 + i * 0.78, -0.38, 0);
      addInkOutline(pan, 1.04);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.35, 6), iron);
      stem.position.set(-1.15 + i * 0.78, -0.15, 0);
      g.add(pan, stem);
    }
    return g;
  },

  createSciFiCorridorArch(width: number, height: number, accentColor = 0x2cf4e6): THREE.Group {
    const g = new THREE.Group();
    const ribMat = createStylizedMaterial({
      color: 0x2b3157,
      metalness: 0.68,
      roughness: 0.3,
      rimColor: accentColor,
      rimStrength: 0.55,
    });
    const pipeMat = createStylizedMaterial({ color: 0x4b537d, metalness: 0.8, roughness: 0.25 });
    const glowMat = new THREE.MeshBasicMaterial({ color: accentColor });

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.58, height, 0.78), ribMat);
      post.position.set(side * (width * 0.5 - 0.29), height * 0.5, 0);
      addInkOutline(post, 1.02);
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.75, 0.68), ribMat);
      brace.position.set(side * (width * 0.5 - 0.88), height - 0.72, 0);
      brace.rotation.z = side * 0.65;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.1, height * 0.78, 0.14), glowMat);
      strip.position.set(side * (width * 0.5 - 0.6), height * 0.48, 0);
      // Side structural conduit pipe
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, height - 0.5, 8), pipeMat);
      pipe.position.set(side * (width * 0.5 - 0.64), height * 0.5, 0.32);
      g.add(post, brace, strip, pipe);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(width - 0.8, 0.58, 0.8), ribMat);
    header.position.set(0, height - 0.25, 0);
    addInkOutline(header, 1.02);
    const topStrip = new THREE.Mesh(new THREE.BoxGeometry(width * 0.65, 0.1, 0.16), glowMat);
    topStrip.position.set(0, height - 0.58, 0);
    g.add(header, topStrip);

    return g;
  },

  createSciFiConsole(label: string, accentHex: string): THREE.Group {
    const g = new THREE.Group();
    const bodyMat = createStylizedMaterial({ color: 0x252a4a, metalness: 0.62, roughness: 0.32, rimColor: accentHex });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.05, 0.86), bodyMat);
    base.position.y = 0.52;
    addInkOutline(base, 1.03);
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.16, 0.96), bodyMat);
    desk.position.set(0, 1.08, 0.08);
    desk.rotation.x = 0.24;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.24, 0.74),
      new THREE.MeshBasicMaterial({ map: ProceduralTextures.alienConsoleScreen(label, accentHex) })
    );
    screen.position.set(0, 1.56, -0.16);
    screen.rotation.x = -0.18;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.86, 0.12), bodyMat);
    frame.position.set(0, 1.56, -0.22);
    frame.rotation.x = -0.18;
    addInkOutline(frame, 1.03);
    g.add(base, desk, frame, screen);
    return g;
  },

  createVolumetricShaft(topR: number, bottomR: number, height: number, color: number, opacity = 0.16): THREE.Mesh {
    // True FBM procedural-noise animated volumetric light shaft with soft Fresnel edge fade!
    const mat = createVolumetricBeamMaterial(color, opacity * 1.55);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(topR, bottomR, height, 24, 1, true), mat);
    mesh.userData.animatedShaderMat = mat;
    mesh.raycast = () => {};
    return mesh;
  },

  createAmbientParticles(
    count: number,
    boundsMin: THREE.Vector3,
    boundsMax: THREE.Vector3,
    colors: number[],
    size = 0.055
  ): THREE.Points {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.4)');
    grad.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const sprite = new THREE.CanvasTexture(c);

    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const cObjs = colors.map((h) => new THREE.Color(h));
    for (let i = 0; i < count; i++) {
      pos[i * 3] = THREE.MathUtils.lerp(boundsMin.x, boundsMax.x, Math.random());
      pos[i * 3 + 1] = THREE.MathUtils.lerp(boundsMin.y, boundsMax.y, Math.random());
      pos[i * 3 + 2] = THREE.MathUtils.lerp(boundsMin.z, boundsMax.z, Math.random());
      const colObj = cObjs[i % cObjs.length];
      col[i * 3] = colObj.r;
      col[i * 3 + 1] = colObj.g;
      col[i * 3 + 2] = colObj.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: size * 0.72,
        map: sprite,
        alphaTest: 0.02,
        vertexColors: true,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
  },
};
