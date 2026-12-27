import * as THREE from 'three';
import { createStylizedMaterial, addInkOutline, ProceduralTextures } from '../engine/SpiderVerseShader';
import { ProceduralPBR } from '../engine/ProceduralPBR';
import { createVolumetricBeamMaterial } from '../engine/CausticsShader';
import { createStandMixer } from './HeroProps';

const characterTexCache = new Map<string, THREE.CanvasTexture>();
let cachedParticleSpriteTex: THREE.CanvasTexture | null = null;

function getParticleSpriteTexture(): THREE.CanvasTexture {
  if (cachedParticleSpriteTex) return cachedParticleSpriteTex;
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
  cachedParticleSpriteTex = new THREE.CanvasTexture(c);
  return cachedParticleSpriteTex;
}

function getHoundstoothTexture(): THREE.CanvasTexture {
  const key = 'chef_houndstooth';
  const cached = characterTexCache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e2e4e8';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#1f232c';
  const step = 16;
  for (let y = 0; y < 128; y += step) {
    for (let x = 0; x < 128; x += step) {
      if (((x / step) + (y / step)) % 2 === 0) {
        ctx.fillRect(x, y, step, step);
        ctx.fillRect(x + step * 0.5, y - step * 0.5, step * 0.5, step * 0.5);
      } else {
        ctx.fillRect(x, y + step * 0.5, step * 0.5, step * 0.5);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  characterTexCache.set(key, tex);
  return tex;
}

function getFlourApronTexture(torn = false): THREE.CanvasTexture {
  const key = torn ? 'scavenger_apron_tex' : 'chef_apron_tex';
  const cached = characterTexCache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = torn ? '#ddd7cb' : '#ece7dc';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle fabric weave
  ctx.fillStyle = 'rgba(130, 115, 95, 0.08)';
  for (let y = 0; y < 256; y += 6) ctx.fillRect(0, y, 256, 2);
  // Flour smudge patches
  for (const [fx, fy, fr, a] of [
    [90, 110, 48, 0.55],
    [165, 160, 56, 0.48],
    [128, 210, 42, 0.42],
  ]) {
    const g = ctx.createRadialGradient(fx, fy, 4, fx, fy, fr);
    g.addColorStop(0, `rgba(255, 252, 245, ${a})`);
    g.addColorStop(1, 'rgba(255, 252, 245, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
  }
  if (torn) {
    // Dirt / grease stains for Alien Scavenger
    for (const [dx, dy, dr] of [
      [180, 145, 38],
      [75, 195, 32],
    ]) {
      const g = ctx.createRadialGradient(dx, dy, 2, dx, dy, dr);
      g.addColorStop(0, 'rgba(105, 86, 62, 0.42)');
      g.addColorStop(1, 'rgba(105, 86, 62, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(dx - dr, dy - dr, dr * 2, dr * 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  characterTexCache.set(key, tex);
  return tex;
}

function addBalancedPartOutline(
  mesh: THREE.Mesh,
  padMeters = 0.008,
  color: THREE.ColorRepresentation = 0x090714
): THREE.Mesh {
  const geo = mesh.geometry;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const sx = Math.max(0.02, bb.max.x - bb.min.x);
  const sy = Math.max(0.02, bb.max.y - bb.min.y);
  const sz = Math.max(0.02, bb.max.z - bb.min.z);
  const outlineMat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  const outline = new THREE.Mesh(geo, outlineMat);
  outline.scale.set(1 + (padMeters * 2) / sx, 1 + (padMeters * 2) / sy, 1 + (padMeters * 2) / sz);
  outline.raycast = () => {};
  mesh.add(outline);
  return outline;
}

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
  // 2. GASTRONOME TROOPER — Modular Bio-Trooper (alien_trooper_rig_sheet.png)
  // =========================================================================
  createTrooperModel(): { group: THREE.Group; body: THREE.Mesh; head: THREE.Mesh; limbs: THREE.Object3D[] } {
    const g = new THREE.Group();
    const skinPbr = ProceduralPBR.alienChitin(2, 2);
    const skin = createStylizedMaterial({
      color: 0x337673,
      normalMap: skinPbr.normalMap,
      normalScale: 0.72,
      roughnessMap: skinPbr.roughnessMap,
      rimColor: 0x3ef5ff,
      rimStrength: 0.58,
      sssColor: 0x58ffd2,
      sssStrength: 0.24,
    });
    const suit = createStylizedMaterial({ color: 0x1b2430, metalness: 0.62, roughness: 0.32, rimColor: 0x52c8e0, rimStrength: 0.45 });
    const mittMat = createStylizedMaterial({ color: 0xffcf33, roughness: 0.78, rimColor: 0xff5da2 });
    const steelMat = createStylizedMaterial({ color: 0xd4e2f0, metalness: 0.85, roughness: 0.2 });

    // trooper_torso_armor (part = 'body')
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.25, 0.94, 12), suit);
    body.name = 'trooper_torso_armor';
    body.position.set(0, 1.25, 0);
    addInkOutline(body, 1.04);
    g.add(body);

    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.24), skin);
    chestPlate.position.set(0, 0.17, 0.22);
    addInkOutline(chestPlate, 1.04);
    const chestCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6 })
    );
    chestCore.rotation.x = Math.PI / 2;
    chestCore.position.set(0, 0.17, 0.35);
    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 14), suit);
    collarRing.rotation.x = Math.PI / 2;
    collarRing.position.set(0, 0.48, 0);
    body.add(chestPlate, chestCore, collarRing);

    // trooper_pelvis: Waist belt & chitin codpiece
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.22, 0.22, 10), suit);
    pelvis.name = 'trooper_pelvis';
    pelvis.position.set(0, 0.78, 0);
    const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.08), steelMat);
    beltBuckle.position.set(0, 0.04, 0.25);
    pelvis.add(beltBuckle);
    g.add(pelvis);

    // trooper_cryo_pack: Twin-cylinder dorsal cryo oxygen backpack (z = -0.34m)
    const packGroup = new THREE.Group();
    packGroup.name = 'trooper_cryo_pack';
    packGroup.position.set(0, 1.38, -0.34);
    const packRack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.16), suit);
    packGroup.add(packRack);
    const tankMat = createStylizedMaterial({ color: 0x2f9aa8, metalness: 0.45, roughness: 0.28, rimColor: 0x2cf4e6 });
    for (const tx of [-0.12, 0.12]) {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.42, 6, 10), tankMat);
      tank.position.set(tx, 0, -0.08);
      addBalancedPartOutline(tank, 0.01);
      packGroup.add(tank);
    }
    g.add(packGroup);

    // trooper_pauldron_L/R: Detached spiked carapace shoulder guards
    for (const side of [-1, 1]) {
      const pld = new THREE.Group();
      pld.name = side < 0 ? 'trooper_pauldron_L' : 'trooper_pauldron_R';
      pld.position.set(side * 0.46, 1.62, 0);
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65), skin);
      shell.rotation.z = side * -0.45;
      addInkOutline(shell, 1.05);
      pld.add(shell);
      for (let s = 0; s < 3; s++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.14, 6), steelMat);
        spike.position.set(side * (0.04 + s * 0.04), 0.18 - s * 0.03, (s - 1) * 0.06);
        spike.rotation.z = side * -0.45;
        pld.add(spike);
      }
      g.add(pld);
    }

    // trooper_head_helmet (part = 'head'): Elongated teal cranium + crest + triple visor + chin breathing hose!
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 12), skin);
    head.name = 'trooper_head_helmet';
    head.scale.set(0.88, 1.15, 1.24);
    head.position.set(0, 1.98, 0.08);
    addInkOutline(head, 1.05);
    g.add(head);

    const helmetCrest = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.56), suit);
    helmetCrest.position.set(0, 0.22, -0.06);
    head.add(helmetCrest);

    for (const [ex, ey, r, col] of [
      [-0.13, 0.04, 0.072, 0xffae2b],
      [0.13, 0.04, 0.072, 0xffae2b],
      [0, 0.14, 0.055, 0x2cf4e6],
    ] as const) {
      const lens = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), new THREE.MeshBasicMaterial({ color: col }));
      lens.position.set(ex, ey, 0.31);
      head.add(lens);
    }

    // Breathing Hose from Chin to Backpack
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.14, 1.82, 0.26),
      new THREE.Vector3(0.36, 1.68, 0.04),
      new THREE.Vector3(0.16, 1.56, -0.32),
    ]);
    const hose = new THREE.Mesh(
      new THREE.TubeGeometry(hoseCurve, 10, 0.032, 6, false),
      createStylizedMaterial({ color: 0x2cf4e6, metalness: 0.35, roughness: 0.35 })
    );
    g.add(hose);

    // Articulated Legs + Arms Wearing Puffy Quilted Yellow Oven Mitts + Multi-Wire Whisk Plasma Rifle!
    // limbs order: [legL, armL, legR, armR]
    const limbs: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.21, 0.82, 0);
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.4, 6, 10), suit);
      thigh.position.y = -0.22;
      const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.18), steelMat);
      kneePad.position.set(0, -0.42, 0.08);
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.38, 6, 10), skin);
      shin.position.set(0, -0.62, 0.04);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.34), suit);
      boot.position.set(0, -0.78, 0.08);
      leg.add(thigh, kneePad, shin, boot);
      g.add(leg);
      limbs.push(leg);

      const arm = new THREE.Group();
      arm.position.set(side * 0.48, 1.56, 0.05);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.22, 6, 8), skin);
      upper.position.set(0, -0.14, 0.06);
      upper.rotation.x = -0.45;
      const bracer = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.22, 6, 8), suit);
      bracer.position.set(0, -0.28, 0.2);
      bracer.rotation.x = -0.85;
      // Quilted Yellow Oven Mitt + Thumb Pocket + Quilt Bands!
      const mitt = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.22, 6, 10), mittMat);
      mitt.position.set(0, -0.4, 0.38);
      mitt.rotation.x = -Math.PI / 2;
      addInkOutline(mitt, 1.05);
      const thumbMitt = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.12, 4, 8), mittMat);
      thumbMitt.position.set(-side * 0.12, -0.34, 0.34);
      thumbMitt.rotation.z = side * 0.6;
      const mittCuff = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.024, 6, 12), mittMat);
      mittCuff.position.set(0, -0.38, 0.27);
      arm.add(upper, bracer, mitt, thumbMitt, mittCuff);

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
  // 2B. ALIEN SCAVENGER / BAKER — Lanky 3-Eyed Scavenger (alien_scavenger_rig_sheet.png)
  // =========================================================================
  createScavengerModel(
    propType: 'whisk' | 'ladle' | 'rollingPin' = 'whisk'
  ): {
    group: THREE.Group;
    body: THREE.Mesh;
    head: THREE.Mesh;
    limbs: THREE.Object3D[];
    jaw: THREE.Object3D;
    hat: THREE.Object3D;
    apron: THREE.Object3D;
  } {
    const g = new THREE.Group();
    const skinPbr = ProceduralPBR.alienChitin(2, 2);
    const skinMat = createStylizedMaterial({
      color: 0x7c8568,
      normalMap: skinPbr.normalMap,
      normalScale: 0.55,
      roughnessMap: skinPbr.roughnessMap,
      roughness: 0.62,
      rimColor: 0x7dff5b,
      rimStrength: 0.45,
      sssColor: 0xa4b882,
      sssStrength: 0.25,
    });
    const apronMat = createStylizedMaterial({
      map: getFlourApronTexture(true),
      roughness: 0.85,
      side: THREE.DoubleSide,
      rimColor: 0xfff3d6,
      rimStrength: 0.25,
    });
    const hatMat = createStylizedMaterial({ color: 0xf2eee4, roughness: 0.72, rimColor: 0xffffff, rimStrength: 0.22 });
    const mittMat = createStylizedMaterial({ color: 0xffcf33, roughness: 0.78, rimColor: 0xfff3d6, rimStrength: 0.28 });
    const steelMat = createStylizedMaterial({ color: 0xd4e2f0, metalness: 0.86, roughness: 0.2 });
    const woodMat = createStylizedMaterial({ color: 0xc28044, roughness: 0.55, rimColor: 0xffd27d, rimStrength: 0.25 });

    // scavenger_torso (lean ribbed torso without heavy armor plating, part = 'body')
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.82, 12), skinMat);
    body.name = 'scavenger_torso';
    body.position.set(0, 1.24, 0);
    addInkOutline(body, 1.045);
    g.add(body);

    // Subtle ribcage contours
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.22 - r * 0.015, 0.024, 6, 12, Math.PI * 1.1), skinMat);
      rib.rotation.x = Math.PI / 2;
      rib.rotation.z = -Math.PI * 0.05;
      rib.position.set(0, 0.18 - r * 0.11, 0.06);
      body.add(rib);
    }

    // scavenger_pelvis
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.17, 0.2, 10), skinMat);
    pelvis.name = 'scavenger_pelvis';
    pelvis.position.set(0, 0.78, 0);
    g.add(pelvis);

    // scavenger_apron: Separate torn flour-stained white kitchen apron + waist tie straps
    const apron = new THREE.Group();
    apron.name = 'scavenger_apron';
    apron.position.set(0, 0.92, 0.04);
    const apronBelt = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.024, 6, 16), apronMat);
    apronBelt.rotation.x = Math.PI / 2;
    const apronSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.28, 0.56, 12, 1, true, -Math.PI * 0.42, Math.PI * 0.84), apronMat);
    apronSkirt.position.set(0, -0.26, 0.02);
    addBalancedPartOutline(apronSkirt, 0.008);
    // Side tie straps
    for (const side of [-1, 1]) {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.02), apronMat);
      tie.position.set(side * 0.24, -0.1, -0.06);
      tie.rotation.z = side * -0.32;
      apron.add(tie);
    }
    apron.add(apronBelt, apronSkirt);
    g.add(apron);

    // scavenger_head (lanky olive-gray cranium with 3 wide panicked bulbous eyes + hinged jaw, part = 'head')
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), skinMat);
    head.name = 'scavenger_head';
    head.scale.set(0.92, 1.24, 1.04);
    head.position.set(0, 1.92, 0.06);
    addInkOutline(head, 1.05);
    g.add(head);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.2, 8), skinMat);
    neck.position.set(0, -0.32, -0.02);
    head.add(neck);

    // 3 Wide Panicked Bulbous Eyes
    const scleraMat = new THREE.MeshBasicMaterial({ color: 0xf7f7ee });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0b0b12 });
    for (const [ex, ey, ez, er] of [
      [-0.14, 0.06, 0.22, 0.088],
      [0.14, 0.06, 0.22, 0.088],
      [0, 0.18, 0.21, 0.078],
    ]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(er, 10, 8), scleraMat);
      eye.position.set(ex, ey, ez);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(er * 0.36, 8, 8), pupilMat);
      pupil.position.set(0, 0, er * 0.85);
      eye.add(pupil);
      head.add(eye);
    }

    // Hinged Jaw (scavenger_jaw)
    const jaw = new THREE.Group();
    jaw.name = 'scavenger_jaw';
    jaw.position.set(0, -0.14, 0.14);
    const lowerLip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.16), skinMat);
    lowerLip.position.set(0, -0.04, 0.06);
    const mouthCavity = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.08, 0.08),
      new THREE.MeshBasicMaterial({ color: 0x3b121c })
    );
    mouthCavity.position.set(0, 0.01, 0.05);
    jaw.add(lowerLip, mouthCavity);
    head.add(jaw);

    // scavenger_chef_hat: Crooked pleated white baker's toque atop hat_socket
    const hat = new THREE.Group();
    hat.name = 'scavenger_chef_hat';
    hat.position.set(0.05, 0.3, -0.02);
    hat.rotation.z = -0.24;
    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.14, 14), hatMat);
    const hatPuff = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), hatMat);
    hatPuff.scale.set(1.05, 0.72, 1.05);
    hatPuff.position.y = 0.14;
    addBalancedPartOutline(hatBand, 0.008);
    addBalancedPartOutline(hatPuff, 0.008);
    hat.add(hatBand, hatPuff);
    head.add(hat);

    // Lean limbs: [legL, armL, legR, armR]
    const limbs: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.15, 0.76, 0);
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.34, 6, 8), skinMat);
      thigh.position.y = -0.19;
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.34, 6, 8), skinMat);
      shin.position.set(0, -0.52, 0.02);
      // 3-toed splayed alien foot
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.24), skinMat);
      foot.position.set(0, -0.72, 0.07);
      leg.add(thigh, shin, foot);
      g.add(leg);
      limbs.push(leg);

      const arm = new THREE.Group();
      arm.position.set(side * 0.34, 1.56, 0.03);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.24, 6, 8), skinMat);
      upper.position.set(0, -0.15, 0.04);
      upper.rotation.x = -0.35;
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.24, 6, 8), skinMat);
      forearm.position.set(0, -0.34, 0.16);
      forearm.rotation.x = -0.75;
      arm.add(upper, forearm);

      // Flour-dusted oven mitt on left hand, 3-fingered bare hand or mitt on right
      if (side === -1) {
        const mitt = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.16, 6, 8), mittMat);
        mitt.position.set(0, -0.45, 0.3);
        mitt.rotation.x = -Math.PI / 2;
        addInkOutline(mitt, 1.05);
        arm.add(mitt);
      } else {
        const palm = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), skinMat);
        palm.position.set(0, -0.45, 0.28);
        arm.add(palm);
        for (let f = -1; f <= 1; f++) {
          const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.08, 4, 6), skinMat);
          finger.position.set(f * 0.035, -0.47, 0.36);
          finger.rotation.x = Math.PI * 0.45;
          arm.add(finger);
        }

        // Comedic stolen bakery prop on weapon_r_socket
        const propGroup = new THREE.Group();
        propGroup.position.set(0, -0.44, 0.34);
        if (propType === 'whisk') {
          const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.28, 8), steelMat);
          handle.rotation.x = Math.PI / 2;
          handle.position.z = 0.14;
          propGroup.add(handle);
          for (let w = 0; w < 3; w++) {
            const loop = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.01, 6, 14), steelMat);
            loop.position.z = 0.38;
            loop.rotation.y = (w / 3) * Math.PI;
            propGroup.add(loop);
          }
        } else if (propType === 'ladle') {
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.54, 8), steelMat);
          stem.rotation.x = Math.PI / 2;
          stem.position.z = 0.25;
          const cup = new THREE.Mesh(
            new THREE.SphereGeometry(0.11, 10, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
            steelMat
          );
          cup.position.set(0, -0.02, 0.54);
          propGroup.add(stem, cup);
        } else {
          // 'rollingPin'
          const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.46, 12), woodMat);
          barrel.rotation.z = Math.PI / 2;
          barrel.position.z = 0.14;
          addBalancedPartOutline(barrel, 0.008);
          for (const hs of [-1, 1]) {
            const hnd = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.12, 8), woodMat);
            hnd.rotation.z = Math.PI / 2;
            hnd.position.set(hs * 0.29, 0, 0.14);
            propGroup.add(hnd);
          }
          propGroup.add(barrel);
        }
        arm.add(propGroup);
      }

      g.add(arm);
      limbs.push(arm);
    }

    return { group: g, body, head, limbs, jaw, hat, apron };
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
  createBossGordonX9Model(): {
    group: THREE.Group;
    body: THREE.Mesh;
    head: THREE.Mesh;
    limbs: THREE.Object3D[];
    innerChest: THREE.Object3D;
    jaw: THREE.Object3D;
  } {
    const g = new THREE.Group();
    const coatArmor = createStylizedMaterial({
      color: 0x272233,
      metalness: 0.74,
      roughness: 0.26,
      rimColor: 0xd9a84e,
      rimStrength: 0.78,
    });
    const goldMat = createStylizedMaterial({
      color: 0xdeb042,
      metalness: 0.86,
      roughness: 0.22,
      rimColor: 0xfff0b8,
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

    // boss_coat_torso (part = 'body'): Double-Breasted Executive Chef Armor Coat
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 0.78, 2.25, 16), coatArmor);
    body.name = 'boss_coat_torso';
    body.position.set(0, 2.08, 0);
    addInkOutline(body, 1.028);
    g.add(body);

    // boss_inner_chest: Cybernetic dark-alloy under-chassis with glowing cyan/magenta conduits
    // Revealed at Phase II (<65% HP) / Phase III (<32% HP)!
    const innerChest = new THREE.Group();
    innerChest.name = 'boss_inner_chest';
    innerChest.position.set(0, 2.08, 0);
    innerChest.visible = false;
    const alloyChassisMat = createStylizedMaterial({
      color: 0x16192b,
      metalness: 0.88,
      roughness: 0.2,
      rimColor: 0x2cf4e6,
      rimStrength: 1.0,
    });
    const cyanConduitMat = new THREE.MeshBasicMaterial({ color: 0x2cf4e6 });
    const magentaConduitMat = new THREE.MeshBasicMaterial({ color: 0xff2e88 });
    const chassisChest = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 0.8, 1.75, 16), alloyChassisMat);
    chassisChest.position.y = 0.08;
    innerChest.add(chassisChest);
    for (let r = 0; r < 4; r++) {
      const ribRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.16 - r * 0.08, 0.055, 8, 20),
        r % 2 === 0 ? cyanConduitMat : magentaConduitMat
      );
      ribRing.rotation.x = Math.PI / 2;
      ribRing.position.set(0, 0.56 - r * 0.32, 0.06);
      innerChest.add(ribRing);
    }
    for (const side of [-1, 1]) {
      const conduitCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.14, 1.18),
        new THREE.Vector3(side * 0.64, 0.42, 0.94),
        new THREE.Vector3(side * 1.12, 0.72, 0.24),
      ]);
      const conduit = new THREE.Mesh(new THREE.TubeGeometry(conduitCurve, 12, 0.055, 6, false), cyanConduitMat);
      const shoulderNode = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), magentaConduitMat);
      shoulderNode.position.set(side * 0.72, 0.46, 0.86);
      innerChest.add(conduit, shoulderNode);
    }
    const innerCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 1), cyanConduitMat);
    innerCore.position.set(0, 0.16, 1.18);
    innerChest.add(innerCore);
    g.add(innerChest);

    const lapel = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.16, 10, 20), crimsonMat);
    lapel.rotation.x = Math.PI / 2;
    lapel.position.set(0, 3.06, 0.05);
    addInkOutline(lapel, 1.04);
    const waistBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.96, 0.34, 16), goldMat);
    waistBelt.position.set(0, 1.06, 0);
    g.add(lapel, waistBelt);

    // Segmented dark-plated waist apron + cleaver scabbard on left hip
    const waistApron = new THREE.Mesh(
      new THREE.CylinderGeometry(0.94, 1.08, 0.72, 12, 1, true, -Math.PI * 0.45, Math.PI * 0.9),
      coatArmor
    );
    waistApron.name = 'boss_waist_apron';
    waistApron.position.set(0, 0.72, 0.04);
    const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.12), goldMat);
    beltBuckle.position.set(0, 1.06, 0.92);
    const scabbard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.85, 0.32), coatArmor);
    scabbard.position.set(-1.02, 0.78, 0.12);
    scabbard.rotation.z = 0.22;
    g.add(waistApron, beltBuckle, scabbard);

    // 8 Double-Breasted Golden Chef Jacket Buttons + 3-Ring Chest Plasma Reactor!
    for (let row = 0; row < 4; row++) {
      for (const bx of [-0.4, 0.4]) {
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), goldMat);
        btn.position.set(bx, 2.72 - row * 0.38, 0.96);
        g.add(btn);
      }
    }
    // Circular Glowing Cyan-Core & Magenta-Ring Chest Reactor (exact gordon_x9_rig_sheet.png & Act 4 concept art!)
    const coreHousing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.1, 10, 22), coatArmor);
    coreHousing.position.set(0, 2.24, 1.08);
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.12, 20),
      new THREE.MeshBasicMaterial({ color: 0x52f6ff })
    );
    core.rotation.x = Math.PI / 2;
    core.position.set(0, 2.24, 1.13);
    const coreRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.47, 0.055, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0xff4fa8 })
    );
    coreRing.position.set(0, 2.24, 1.14);
    g.add(coreHousing, core, coreRing);

    // Layered Ornate Golden Pauldrons + Spiked Epaulettes (boss_pauldron_L/R)
    for (const side of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.66, 16, 14), goldMat);
      sh.scale.set(1.22, 0.85, 1.02);
      sh.position.set(side * 1.42, 2.88, 0);
      addInkOutline(sh, 1.035);
      const epaulette = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, 0.42), crimsonMat);
      epaulette.position.set(side * 1.48, 3.32, 0);
      epaulette.rotation.z = side * -0.25;
      g.add(sh, epaulette);
      for (let sp = 0; sp < 2; sp++) {
        const pSpike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.36, 8), goldMat);
        pSpike.position.set(side * (1.35 + sp * 0.28), 3.48 - sp * 0.08, 0);
        pSpike.rotation.z = side * -0.35;
        g.add(pSpike);
      }
    }

    // Furious Horned Alien Critic Head + Hinged Jaw + Cyan Monocle + Towering 12-Pleat Holographic Toque (CRIT WEAKSPOT!)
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
    head.name = 'boss_head';
    head.position.set(0, 3.68, 0.14);
    addInkOutline(head, 1.04);
    g.add(head);

    // Hinged Armored Jaw (jaw)
    const jaw = new THREE.Group();
    jaw.name = 'boss_jaw';
    jaw.position.set(0, -0.32, 0.26);
    const jawMesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.42), coatArmor);
    jawMesh.position.set(0, -0.04, 0.1);
    const teethMat = new THREE.MeshBasicMaterial({ color: 0xfff3d6 });
    for (let t = -2; t <= 2; t++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 6), teethMat);
      tooth.position.set(t * 0.11, 0.1, 0.28);
      jaw.add(tooth);
    }
    jaw.add(jawMesh);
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
    // Glowing Cyan Monocle Visor over right eye
    const monocleRim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.032, 8, 18), goldMat);
    monocleRim.position.set(-0.25, 0.06, 0.64);
    const monocleGlass = new THREE.Mesh(
      new THREE.CircleGeometry(0.18, 16),
      new THREE.MeshBasicMaterial({ color: 0x2cf4e6, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    monocleGlass.position.set(-0.25, 0.06, 0.65);
    head.add(monocleRim, monocleGlass);

    // Towering 12-Pleat Icy-Cyan Holographic Chef's Toque (exact gordon_x9_rig_sheet.png & Act 4 concept art!)
    const holoToqueMat = createStylizedMaterial({
      color: 0xdffbff,
      emissive: 0x3ef5ff,
      emissiveIntensity: 0.92,
      transparent: true,
      opacity: 0.86,
      rimColor: 0xffffff,
      rimStrength: 0.9,
    });
    const toqueBand = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.56, 0.86, 20), holoToqueMat);
    toqueBand.name = 'boss_holo_toque';
    toqueBand.position.y = 0.78;
    head.add(toqueBand);
    // Crisp fluted vertical holographic pleats flaring up to the iconic chef crown!
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const pleat = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.65, 6, 10), holoToqueMat);
      pleat.position.set(Math.cos(a) * 0.52, 1.48, Math.sin(a) * 0.52);
      pleat.rotation.z = -Math.cos(a) * 0.24;
      pleat.rotation.x = Math.sin(a) * 0.24;
      head.add(pleat);
    }
    const topPuff = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 12), holoToqueMat);
    topPuff.scale.set(1.12, 0.72, 1.12);
    topPuff.position.y = 1.82;
    const toqueHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.04, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x70f8ff })
    );
    toqueHalo.rotation.x = Math.PI / 2;
    toqueHalo.position.y = 0.42;
    head.add(topPuff, toqueHalo);

    // Armored Boots & Dual Weapon Arms: limbs = [legL, armL, legR, armR]
    // Left arm = Plasma Butcher's Cleaver, Right arm = Stand-Mixer Planetary Whisk Flail!
    const limbs: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.58, 1.05, 0);
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.66, 6, 12), coatArmor);
      thigh.position.y = -0.38;
      addInkOutline(thigh, 1.04);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.72), goldMat);
      boot.position.set(0, -0.88, 0.14);
      leg.add(thigh, boot);
      g.add(leg);
      limbs.push(leg);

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
        // Giant Iconic Cyan-to-Magenta Energy Butcher's Cleaver angled dramatically outward (Act 4 concept art!)
        const cleaverGroup = new THREE.Group();
        cleaverGroup.position.set(-0.22, -0.88, 0.92);
        cleaverGroup.rotation.set(0.18, -0.58, -0.45);
        const handleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.85), coatArmor);
        handleMesh.position.set(0, 0.18, -0.12);
        const cleaverShape = new THREE.Shape();
        cleaverShape.moveTo(0, 0);
        cleaverShape.lineTo(2.05, 0.08);
        cleaverShape.lineTo(2.12, 0.96);
        cleaverShape.lineTo(0, 0.84);
        cleaverShape.closePath();
        const cleaverBlade = new THREE.Mesh(
          new THREE.ExtrudeGeometry(cleaverShape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 }),
          createStylizedMaterial({ color: 0x52f6ff, emissive: 0x2ec8e6, emissiveIntensity: 0.92, metalness: 0.72 })
        );
        cleaverBlade.rotation.y = Math.PI / 2;
        cleaverBlade.position.set(-0.04, -0.52, 2.25);
        addInkOutline(cleaverBlade, 1.03);
        // Glowing Magenta Plasma Cutting Edge + Cyan Tip Highlight!
        const plasmaEdge = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.18, 2.12),
          new THREE.MeshBasicMaterial({ color: 0xff4fa8 })
        );
        plasmaEdge.position.set(0, -0.48, 1.2);
        const cyanTipEdge = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.94, 0.14),
          new THREE.MeshBasicMaterial({ color: 0x70f8ff })
        );
        cyanTipEdge.position.set(0, -0.02, 2.28);
        cleaverGroup.add(handleMesh, cleaverBlade, plasmaEdge, cyanTipEdge);
        arm.add(cleaverGroup);
      }
      g.add(arm);
      limbs.push(arm);
    }

    return { group: g, body, head, limbs, innerChest, jaw };
  },

  // =========================================================================
  // 6. HUMAN CHEF PROTAGONIST — Full Body (chef_protagonist_body_rig_sheet.png)
  // =========================================================================
  createChefBodyModel(): { group: THREE.Group; headGroup: THREE.Group; limbs: THREE.Object3D[] } {
    const g = new THREE.Group();
    const jacketMat = createStylizedMaterial({
      color: 0xf4f1ea,
      roughness: 0.68,
      rimColor: 0xfff5e0,
      rimStrength: 0.2,
    });
    const crimsonMat = createStylizedMaterial({
      color: 0xc92c3e,
      roughness: 0.55,
      rimColor: 0xffb3ba,
      rimStrength: 0.18,
    });
    const skinMat = createStylizedMaterial({
      color: 0xde9f78,
      roughness: 0.62,
      rimColor: 0xffd7ba,
      rimStrength: 0.18,
      sssColor: 0xff7a5c,
      sssStrength: 0.22,
    });
    const apronMat = createStylizedMaterial({
      map: getFlourApronTexture(false),
      roughness: 0.82,
      side: THREE.DoubleSide,
      rimColor: 0xfff5e0,
      rimStrength: 0.16,
    });
    const trousersMat = createStylizedMaterial({
      map: getHoundstoothTexture(),
      roughness: 0.72,
      rimColor: 0xd0d8e8,
      rimStrength: 0.16,
    });
    const clogMat = createStylizedMaterial({ color: 0x18181f, roughness: 0.36, metalness: 0.15 });
    const hairMat = createStylizedMaterial({ color: 0x2b1e19, roughness: 0.85 });

    // chef_jacket_torso: White double-breasted cotton-twill chef coat + crimson piping + buttons
    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.58, 14), jacketMat);
    jacket.name = 'chef_jacket_torso';
    jacket.position.set(0, 1.18, 0);
    jacket.castShadow = true;
    addBalancedPartOutline(jacket, 0.008);
    g.add(jacket);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.09, 12), jacketMat);
    collar.position.set(0, 0.32, 0.01);
    const piping = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.014, 6, 14), crimsonMat);
    piping.rotation.x = Math.PI / 2;
    piping.position.set(0, 0.36, 0.01);
    jacket.add(collar, piping);

    // Double-breasted placket seam + twin button columns
    const seamLine = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.52, 0.03), crimsonMat);
    seamLine.position.set(0.055, 0.02, 0.21);
    jacket.add(seamLine);
    const btnMat = createStylizedMaterial({ color: 0xfaf7f0, roughness: 0.3 });
    for (let row = 0; row < 3; row++) {
      for (const bx of [-0.06, 0.075]) {
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), btnMat);
        btn.position.set(bx, 0.18 - row * 0.15, 0.215);
        jacket.add(btn);
      }
    }

    // chef_apron: Separate flour-dusted canvas waist apron + rear tie tails
    const apronGroup = new THREE.Group();
    apronGroup.name = 'chef_apron';
    apronGroup.position.set(0, 0.92, 0.01);
    const apronWaist = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.022, 6, 16), clogMat);
    apronWaist.rotation.x = Math.PI / 2;
    const apronSkirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.26, 0.5, 14, 1, true, -Math.PI * 0.44, Math.PI * 0.88),
      apronMat
    );
    apronSkirt.position.set(0, -0.25, 0.02);
    apronSkirt.castShadow = true;
    addBalancedPartOutline(apronSkirt, 0.006);
    for (const side of [-1, 1]) {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.02), clogMat);
      tie.position.set(side * 0.1, -0.1, -0.22);
      tie.rotation.z = side * 0.25;
      apronGroup.add(tie);
    }
    apronGroup.add(apronWaist, apronSkirt);
    g.add(apronGroup);

    // headGroup: Human Baker Head + Flour Smudge + Tall Pleated Baker's Toque
    const headGroup = new THREE.Group();
    headGroup.name = 'chef_head_group';
    headGroup.position.set(0, 1.56, 0.02);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.085, 0.12, 10), skinMat);
    neck.position.set(0, -0.05, 0);
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), skinMat);
    cranium.name = 'chef_head';
    cranium.scale.set(0.92, 1.12, 0.98);
    cranium.position.set(0, 0.09, 0.01);
    cranium.castShadow = true;
    addBalancedPartOutline(cranium, 0.006);

    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.148, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hairMat
    );
    hairCap.position.set(0, 0.11, -0.01);
    hairCap.rotation.x = -0.25;

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a1512 });
    const flourMat = new THREE.MeshBasicMaterial({ color: 0xfff8eb, transparent: true, opacity: 0.72 });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), eyeMat);
      eye.position.set(side * 0.052, 0.11, 0.132);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.014, 0.02), hairMat);
      brow.position.set(side * 0.052, 0.138, 0.132);
      brow.rotation.z = side * -0.18;
      const flourDust = new THREE.Mesh(new THREE.CircleGeometry(0.028, 8), flourMat);
      flourDust.position.set(side * 0.078, 0.06, 0.125);
      flourDust.rotation.y = side * 0.4;
      headGroup.add(eye, brow, flourDust);
    }

    // Tall Pleated White Baker's Toque (chef_toque)
    const toqueBand = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.142, 0.11, 16), jacketMat);
    toqueBand.name = 'chef_toque';
    toqueBand.position.set(0, 0.25, 0);
    toqueBand.castShadow = true;
    addBalancedPartOutline(toqueBand, 0.006);
    const toqueCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.148, 0.26, 16), jacketMat);
    toqueCrown.position.set(0, 0.42, 0);
    toqueCrown.castShadow = true;
    addBalancedPartOutline(toqueCrown, 0.006);
    const toqueCap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), jacketMat);
    toqueCap.scale.set(1, 0.35, 1);
    toqueCap.position.set(0, 0.54, 0);
    headGroup.add(neck, cranium, hairCap, toqueBand, toqueCrown, toqueCap);
    g.add(headGroup);

    // limbs: [legL, armL, legR, armR]
    const limbs: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.11, 0.88, 0);
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.3, 6, 10), trousersMat);
      thigh.position.y = -0.2;
      thigh.castShadow = true;
      addBalancedPartOutline(thigh, 0.006);
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.32, 6, 10), trousersMat);
      shin.position.y = -0.54;
      shin.castShadow = true;
      addBalancedPartOutline(shin, 0.006);
      const clog = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.095, 0.24), clogMat);
      clog.position.set(0, -0.78, 0.05);
      clog.castShadow = true;
      addBalancedPartOutline(clog, 0.006);
      leg.add(thigh, shin, clog);
      g.add(leg);
      limbs.push(leg);

      const arm = new THREE.Group();
      arm.position.set(side * 0.28, 1.42, 0);
      const sleeveBell = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.18, 6, 8), jacketMat);
      sleeveBell.position.set(side * 0.03, -0.1, 0);
      sleeveBell.rotation.z = side * 0.16;
      sleeveBell.castShadow = true;
      addBalancedPartOutline(sleeveBell, 0.006);
      const cuffRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.064, 0.07, 10), jacketMat);
      cuffRoll.position.set(side * 0.05, -0.23, 0.03);
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.17, 6, 8), skinMat);
      forearm.position.set(side * 0.05, -0.34, 0.06);
      forearm.rotation.x = -0.25;
      forearm.castShadow = true;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.054, 8, 8), skinMat);
      hand.scale.set(0.85, 1.15, 0.7);
      hand.position.set(side * 0.05, -0.47, 0.1);
      arm.add(sleeveBell, cuffRoll, forearm, hand);
      g.add(arm);
      limbs.push(arm);
    }

    return { group: g, headGroup, limbs };
  },

  // =========================================================================
  // SCULPTED BAKERY & ALIEN SHIP HERO ENVIRONMENT PROPS
  // =========================================================================
  createPastryAssortment(): THREE.Group {
    // Two-tier Parisian/Brooklyn artisan pâtisserie showcase assortment (zero neon primitives!):
    // Lower deck (y = 0.0): Flaky segmented croissants, pain au chocolat, glazed brioche donuts with sprinkles,
    // chocolate ganache éclairs, fresh berry custard tarts, scored sourdough boules, brass-rimmed porcelain trays & price cards!
    // Upper glass shelf (y = 0.37, z = 0.14): Pastel macaron stacks, gourmet swirled cupcakes in kraft liners & mini cake under glass cloche!
    const g = new THREE.Group();

    const brassMat = createStylizedMaterial({ color: 0xc9963a, metalness: 0.82, roughness: 0.26, rimColor: 0xffe4a8, rimStrength: 0.22 });
    const porcelainMat = createStylizedMaterial({ color: 0xf4eee2, roughness: 0.22, metalness: 0.05, rimColor: 0xffffff, rimStrength: 0.16 });
    const parchmentMat = createStylizedMaterial({ color: 0xebdcc0, roughness: 0.82, rimColor: 0xfff4de, rimStrength: 0.08 });
    const darkBoardMat = createStylizedMaterial({ color: 0x6b4122, roughness: 0.62, rimColor: 0xd8a872, rimStrength: 0.12 });

    const goldCrust = createStylizedMaterial({ color: 0xc87d2e, roughness: 0.42, rimColor: 0xffd894, rimStrength: 0.22 });
    const deepCrust = createStylizedMaterial({ color: 0xa45d20, roughness: 0.48, rimColor: 0xf5be72, rimStrength: 0.18 });
    // Cached hand-painted artisan sourdough crust texture (caramelized amber blisters, snowy flour dusting & crispy score slashes — ZERO smooth brown eggs!)
    let sourdoughTex = (ModelFactory as unknown as { _sourdoughTex?: THREE.CanvasTexture })._sourdoughTex;
    if (!sourdoughTex) {
      const sc = document.createElement('canvas');
      sc.width = 256;
      sc.height = 256;
      const sctx = sc.getContext('2d')!;
      const bg = sctx.createRadialGradient(128, 110, 18, 128, 128, 130);
      bg.addColorStop(0.0, '#d89a4a');
      bg.addColorStop(0.55, '#b66c28');
      bg.addColorStop(1.0, '#784018');
      sctx.fillStyle = bg;
      sctx.fillRect(0, 0, 256, 256);
      // Crispy golden blister speckles + flour dust patches
      for (let i = 0; i < 220; i++) {
        const bx = (i * 53) % 256;
        const by = (i * 89) % 256;
        sctx.fillStyle = i % 3 === 0 ? 'rgba(248, 238, 218, 0.36)' : 'rgba(84, 38, 14, 0.28)';
        sctx.beginPath();
        sctx.arc(bx, by, 2 + (i % 5) * 1.6, 0, Math.PI * 2);
        sctx.fill();
      }
      // Signature artisan wheat-leaf scoring slashes across loaf crown!
      sctx.strokeStyle = '#f5e4c2';
      sctx.lineWidth = 10;
      sctx.lineCap = 'round';
      for (const [x1, y1, x2, y2] of [[68, 74, 188, 108], [62, 122, 192, 156], [76, 168, 178, 194]]) {
        sctx.beginPath();
        sctx.moveTo(x1, y1);
        sctx.lineTo(x2, y2);
        sctx.stroke();
        sctx.strokeStyle = '#6c3412';
        sctx.lineWidth = 4;
        sctx.beginPath();
        sctx.moveTo(x1, y1 - 6);
        sctx.lineTo(x2, y2 - 6);
        sctx.stroke();
        sctx.strokeStyle = '#f5e4c2';
        sctx.lineWidth = 10;
      }
      sourdoughTex = new THREE.CanvasTexture(sc);
      sourdoughTex.colorSpace = THREE.SRGBColorSpace;
      (ModelFactory as unknown as { _sourdoughTex?: THREE.CanvasTexture })._sourdoughTex = sourdoughTex;
    }
    let priceCardTex = (ModelFactory as unknown as { _priceCardTex?: THREE.CanvasTexture })._priceCardTex;
    if (!priceCardTex) {
      const pc = document.createElement('canvas');
      pc.width = 128;
      pc.height = 64;
      const pctx = pc.getContext('2d')!;
      pctx.fillStyle = '#182220';
      pctx.fillRect(0, 0, 128, 64);
      pctx.strokeStyle = '#cfa04c';
      pctx.lineWidth = 4;
      pctx.strokeRect(3, 3, 122, 58);
      pctx.fillStyle = '#fff3d4';
      pctx.font = 'bold 16px Georgia, serif';
      pctx.textAlign = 'center';
      pctx.fillText('FRESH DAILY', 64, 24);
      pctx.fillStyle = '#ffd478';
      pctx.font = 'bold 22px Georgia, serif';
      pctx.fillText('$4.50', 64, 50);
      priceCardTex = new THREE.CanvasTexture(pc);
      priceCardTex.colorSpace = THREE.SRGBColorSpace;
      (ModelFactory as unknown as { _priceCardTex?: THREE.CanvasTexture })._priceCardTex = priceCardTex;
    }
    const sourdoughMat = createStylizedMaterial({ map: sourdoughTex, roughness: 0.72, rimColor: 0xf6d8a6, rimStrength: 0.18 });
    const flourScoreMat = createStylizedMaterial({ color: 0xf2e8d4, roughness: 0.94 });
    const donutDough = createStylizedMaterial({ color: 0xc88a42, roughness: 0.62, rimColor: 0xfad294, rimStrength: 0.16 });

    const strawberryGlaze = createStylizedMaterial({ color: 0xd96b88, roughness: 0.18, rimColor: 0xffdce6, rimStrength: 0.28 });
    const chocGanache = createStylizedMaterial({ color: 0x3b1e14, roughness: 0.16, rimColor: 0xc48b60, rimStrength: 0.24 });
    const vanillaGlaze = createStylizedMaterial({ color: 0xf5ead2, roughness: 0.2, rimColor: 0xffffff, rimStrength: 0.24 });
    const caramelGlaze = createStylizedMaterial({ color: 0xb86d28, roughness: 0.2, rimColor: 0xffe0a8, rimStrength: 0.22 });
    const pistachioMat = createStylizedMaterial({ color: 0x9ab07c, roughness: 0.42, rimColor: 0xe6f2d4, rimStrength: 0.16 });
    const roseMacMat = createStylizedMaterial({ color: 0xdf8ea2, roughness: 0.38, rimColor: 0xffdfe8, rimStrength: 0.18 });
    const berryRedMat = createStylizedMaterial({ color: 0xb21e2b, roughness: 0.18, rimColor: 0xff98a4, rimStrength: 0.26 });
    const blueberryMat = createStylizedMaterial({ color: 0x262c4a, roughness: 0.24, rimColor: 0x8ea4d6, rimStrength: 0.24 });
    const custardMat = createStylizedMaterial({ color: 0xf6df96, roughness: 0.28, rimColor: 0xfff8d8, rimStrength: 0.18 });
    const kraftLinerMat = createStylizedMaterial({ color: 0x9b6e44, roughness: 0.85, rimColor: 0xdfb98e, rimStrength: 0.1 });
    const chalkTagMat = createStylizedMaterial({ color: 0x1e2226, roughness: 0.88, rimColor: 0x7c8690, rimStrength: 0.12 });

    const addBrassTray = (x: number, y: number, z: number, w: number, d: number, parchment = true, slimUpper = false) => {
      const trayGrp = new THREE.Group();
      trayGrp.position.set(x, y, z);
      if (slimUpper) {
        // Ultra-slim white porcelain doily platter flush on the continuous clear glass shelf (ZERO visual shelf-stepping!)
        const plate = new THREE.Mesh(new THREE.BoxGeometry(w, 0.008, d), porcelainMat);
        plate.position.y = 0.004;
        trayGrp.add(plate);
        g.add(trayGrp);
        return;
      }
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.022, d), porcelainMat);
      base.position.y = 0.011;
      const rimF = new THREE.Mesh(new THREE.BoxGeometry(w + 0.024, 0.032, 0.016), brassMat);
      rimF.position.set(0, 0.018, -d * 0.5);
      const rimB = rimF.clone();
      rimB.position.z = d * 0.5;
      const rimL = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.032, d + 0.024), brassMat);
      rimL.position.set(-w * 0.5, 0.018, 0);
      const rimR = rimL.clone();
      rimR.position.x = w * 0.5;
      trayGrp.add(base, rimF, rimB, rimL, rimR);
      if (parchment) {
        const paper = new THREE.Mesh(new THREE.BoxGeometry(w - 0.05, 0.004, d - 0.05), parchmentMat);
        paper.position.y = 0.024;
        trayGrp.add(paper);
      }
      // Crisp readable mini chalkboard price card recessed cleanly inside front edge (NEVER clipped by front glass rail!)
      const cardStand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.045), brassMat);
      cardStand.position.set(w * 0.28, 0.028, -d * 0.28);
      const card = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.072, 0.008), chalkTagMat);
      card.position.set(w * 0.28, 0.064, -d * 0.27);
      card.rotation.x = 0.34;
      const cardFace = new THREE.Mesh(
        new THREE.PlaneGeometry(0.12, 0.068),
        new THREE.MeshBasicMaterial({ map: priceCardTex })
      );
      cardFace.rotation.y = Math.PI;
      cardFace.position.z = -0.005;
      cardFace.userData.skipNormalOutline = true;
      card.add(cardFace);
      trayGrp.add(cardStand, card);
      g.add(trayGrp);
    };

    // --- LOWER TIER (y = 0.0) ---
    // 1. LEFT BAY (x = -1.24): Lush Flaky Segmented French Croissants (scaled up 1.22x for appetizing readability!) + Pain au Chocolat
    addBrassTray(-1.24, 0, -0.04, 1.18, 0.78, true);
    const buildCroissant = (x: number, y: number, z: number, rotY: number) => {
      const cg = new THREE.Group();
      cg.position.set(x, y, z);
      cg.rotation.y = rotY;
      cg.scale.setScalar(1.22);
      // 5 overlapping curved flaky dough segments tapering from plump center to pointed horns!
      const segs: [number, number, number, number, number][] = [
        [-0.088, 0.032, 0.032, 0.026, -0.58],
        [-0.046, 0.046, 0.012, 0.038, -0.28],
        [0.0, 0.054, 0.0, 0.046, 0.0],
        [0.046, 0.046, 0.012, 0.038, 0.28],
        [0.088, 0.032, 0.032, 0.026, 0.58],
      ];
      for (let i = 0; i < segs.length; i++) {
        const [sx, sy, sz, rad, rz] = segs[i];
        const seg = new THREE.Mesh(
          new THREE.SphereGeometry(rad, 10, 8),
          i % 2 === 0 ? goldCrust : deepCrust
        );
        seg.scale.set(0.88, 0.78, 1.18);
        seg.position.set(sx, sy, sz);
        seg.rotation.y = rz;
        addInkOutline(seg, 1.05);
        cg.add(seg);
      }
      g.add(cg);
    };
    buildCroissant(-1.56, 0.026, -0.18, 0.25);
    buildCroissant(-1.24, 0.026, -0.2, -0.18);
    buildCroissant(-0.92, 0.026, -0.16, 0.32);
    buildCroissant(-1.42, 0.026, 0.14, -0.22);
    // Two glossy Pain au Chocolat beside croissants
    for (const [px, pz] of [[-1.08, 0.14], [-0.84, 0.16]]) {
      const pac = new THREE.Group();
      pac.position.set(px, 0.052, pz);
      pac.rotation.y = 0.15;
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.056, 0.1), goldCrust);
      const topRib = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.14, 10), deepCrust);
      topRib.rotation.z = Math.PI / 2;
      topRib.scale.set(1.0, 1.0, 0.52);
      topRib.position.y = 0.018;
      for (const cz of [-0.022, 0.022]) {
        const chocEnd = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.146, 8), chocGanache);
        chocEnd.rotation.z = Math.PI / 2;
        chocEnd.position.set(0, -0.004, cz);
        pac.add(chocEnd);
      }
      pac.add(body, topRib);
      g.add(pac);
    }

    // 2. CENTER BAY (x = 0.0): Artisan Brioche Donuts (separate dough + glossy glaze + sprinkles) & Chocolate Éclairs!
    addBrassTray(0.0, 0, -0.04, 1.18, 0.78, true);
    const donutGlazes = [strawberryGlaze, chocGanache, vanillaGlaze, caramelGlaze];
    const sprinkleMats = [strawberryGlaze, custardMat, vanillaGlaze, pistachioMat];
    for (let i = 0; i < 4; i++) {
      const dg = new THREE.Group();
      dg.position.set(-0.37 + i * 0.25, 0.062, -0.16 + (i % 2) * 0.05);
      dg.scale.setScalar(1.18);
      const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.036, 10, 18), donutDough);
      baseRing.rotation.x = Math.PI / 2;
      const glazeCap = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.033, 10, 18), donutGlazes[i]);
      glazeCap.rotation.x = Math.PI / 2;
      glazeCap.scale.set(1.02, 1.02, 0.58);
      glazeCap.position.y = 0.018;
      dg.add(baseRing, glazeCap);
      // Tiny colorful nonpareil sprinkles on top of glaze
      for (let s = 0; s < 7; s++) {
        const a = (s / 7) * Math.PI * 2 + i * 0.5;
        const sp = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.0045, 0.012, 3, 5),
          sprinkleMats[(s + i) % sprinkleMats.length]
        );
        sp.position.set(Math.cos(a) * 0.072, 0.039, Math.sin(a) * 0.072);
        sp.rotation.set(Math.PI / 2, 0, a + 0.6);
        dg.add(sp);
      }
      g.add(dg);
    }
    // 3 Glossy Chocolate Ganache Éclairs in rear row of center tray
    for (let i = 0; i < 3; i++) {
      const eg = new THREE.Group();
      eg.position.set(-0.28 + i * 0.28, 0.052, 0.16);
      eg.rotation.y = 0.14 - i * 0.08;
      const choux = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.13, 6, 10), goldCrust);
      choux.rotation.z = Math.PI / 2;
      choux.scale.set(1.0, 1.0, 0.82);
      const icing = new THREE.Mesh(new THREE.CapsuleGeometry(0.031, 0.125, 6, 10), chocGanache);
      icing.rotation.z = Math.PI / 2;
      icing.scale.set(0.6, 1.0, 0.78);
      icing.position.y = 0.018;
      const drizzle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.006, 0.008), vanillaGlaze);
      drizzle.position.y = 0.036;
      eg.add(choux, icing, drizzle);
      g.add(eg);
    }

    // 3. RIGHT BAY (x = +1.24): Fresh Berry Custard Tarts + Rustic Scored Sourdough Boules!
    addBrassTray(1.24, 0, -0.04, 1.18, 0.78, false);
    for (let i = 0; i < 3; i++) {
      const tg = new THREE.Group();
      tg.position.set(0.86 + i * 0.26, 0.026, -0.15);
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.082, 0.042, 16), goldCrust);
      shell.position.y = 0.021;
      const cream = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.084, 0.012, 14), custardMat);
      cream.position.y = 0.042;
      tg.add(shell, cream);
      // Glazed fresh berries crowned in center
      for (let b = 0; b < 5; b++) {
        const a = (b / 5) * Math.PI * 2;
        const berry = new THREE.Mesh(
          new THREE.SphereGeometry(0.022, 8, 6),
          (b + i) % 2 === 0 ? berryRedMat : blueberryMat
        );
        berry.position.set(Math.cos(a) * 0.038, 0.056, Math.sin(a) * 0.038);
        tg.add(berry);
      }
      const centerBerry = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), berryRedMat);
      centerBerry.position.y = 0.068;
      tg.add(centerBerry);
      g.add(tg);
    }
    // Two Rustic Scored Sourdough Boules on a dark walnut cutting board
    const breadBoard = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.022, 0.34), darkBoardMat);
    breadBoard.position.set(1.24, 0.032, 0.16);
    g.add(breadBoard);
    for (const [bx, sc] of [[1.06, 1.0], [1.4, 0.92]]) {
      const boule = new THREE.Group();
      boule.position.set(bx, 0.044, 0.16);
      boule.scale.setScalar(sc);
      const loaf = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 10), sourdoughMat);
      loaf.scale.set(1.12, 0.64, 0.96);
      loaf.position.y = 0.052;
      const score1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.018), flourScoreMat);
      score1.position.set(0, 0.132, -0.02);
      score1.rotation.y = 0.35;
      const score2 = score1.clone();
      score2.position.z = 0.025;
      boule.add(loaf, score1, score2);
      g.add(boule);
    }

    // --- UPPER GLASS SHELF TIER (y = 0.31, z = 0.16) — Seated cleanly below eye level so EVERY pastry & cake stand foot sits unmistakably ON TOP of ONE continuous glass shelf! ---
    const doilyMat = createStylizedMaterial({ color: 0xf4ede0, roughness: 0.78, rimStrength: 0.06 });
    const addLaceDoily = (x: number, y: number, z: number, r: number) => {
      const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.0025, 20), doilyMat);
      d.position.set(x, y + 0.0015, z);
      d.userData.skipNormalOutline = true;
      g.add(d);
    };

    // 4. LEFT UPPER: Parisian Pastel Macarons on delicate circular lace doilies flush on the continuous glass shelf!
    const macMats = [roseMacMat, pistachioMat, caramelGlaze, vanillaGlaze];
    for (let col = 0; col < 4; col++) {
      const mx = -1.5 + col * 0.2;
      const mz = 0.15 + (col % 2) * 0.04;
      addLaceDoily(mx, 0.31, mz, 0.072);
      const stackH = col === 1 || col === 2 ? 3 : 2;
      for (let row = 0; row < stackH; row++) {
        const mg = new THREE.Group();
        mg.position.set(mx, 0.319 + row * 0.044, mz);
        const botShell = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.014, 14), macMats[col]);
        const filling = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 14), vanillaGlaze);
        filling.position.y = 0.012;
        const topShell = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), macMats[col]);
        topShell.scale.set(1, 0.48, 1);
        topShell.position.y = 0.018;
        mg.add(botShell, filling, topShell);
        g.add(mg);
      }
    }

    // 5. CENTER UPPER: 4 Gourmet Frosted Cupcakes in Pleated Kraft Liners directly on lace doilies flush on the continuous glass shelf!
    const swirlMats = [strawberryGlaze, vanillaGlaze, chocGanache, roseMacMat];
    for (let i = 0; i < 4; i++) {
      const cx = -0.3 + i * 0.2;
      const cz = 0.16 + (i % 2 === 0 ? -0.04 : 0.04);
      addLaceDoily(cx, 0.31, cz, 0.078);
      const cg = new THREE.Group();
      cg.position.set(cx, 0.313, cz);
      const liner = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.042, 0.068, 12), kraftLinerMat);
      liner.position.y = 0.034;
      const cakeDome = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), i % 2 === 0 ? chocGanache : donutDough);
      cakeDome.scale.set(1, 0.45, 1);
      cakeDome.position.y = 0.068;
      // 3-tier sculpted piped rosette swirl (NEVER a sharp primitive cone!)
      const sw1 = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.018, 8, 14), swirlMats[i]);
      sw1.rotation.x = Math.PI / 2;
      sw1.position.y = 0.088;
      const sw2 = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.015, 8, 12), swirlMats[i]);
      sw2.rotation.x = Math.PI / 2;
      sw2.position.y = 0.11;
      const sw3 = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), swirlMats[i]);
      sw3.position.y = 0.128;
      const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), berryRedMat);
      cherry.position.set(0.008, 0.144, 0);
      cg.add(liner, cakeDome, sw1, sw2, sw3, cherry);
      g.add(cg);
    }

    // 6. RIGHT UPPER: Signature Mini Velvet Cake on Low-Profile Shaded Stoneware Stand firmly seated ON TOP of glass shelf under Ultra-Clear Museum Crystal Cloche!
    const cakeStand = new THREE.Group();
    cakeStand.position.set(1.18, 0.312, 0.16);
    const shadedStandMat = createStylizedMaterial({ color: 0xd2c7b8, roughness: 0.36, metalness: 0.04, rimColor: 0xefe6d6, rimStrength: 0.1 });
    const pedFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.092, 0.026, 18), shadedStandMat);
    pedFoot.position.y = 0.013;
    const pedPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.185, 0.02, 20), shadedStandMat);
    pedPlate.position.y = 0.036;
    const miniCake = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.14, 0.108, 20), roseMacMat);
    miniCake.position.y = 0.098;
    const dripTop = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.142, 0.02, 20), chocGanache);
    dripTop.position.y = 0.148;
    for (let b = 0; b < 6; b++) {
      const a = (b / 6) * Math.PI * 2;
      const ros = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 6), vanillaGlaze);
      ros.position.set(Math.cos(a) * 0.092, 0.166, Math.sin(a) * 0.092);
      cakeStand.add(ros);
    }
    // Ultra-clear museum crystal glass bell-jar cloche (crystal transparent center, delicate Fresnel edge + single curved glint — generous headroom below top glass!)
    const clochePts = [
      new THREE.Vector2(0.194, 0.0),
      new THREE.Vector2(0.192, 0.105),
      new THREE.Vector2(0.182, 0.155),
      new THREE.Vector2(0.148, 0.198),
      new THREE.Vector2(0.094, 0.228),
      new THREE.Vector2(0.032, 0.242),
      new THREE.Vector2(0.001, 0.245),
    ];
    const clocheFresnelMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      uniforms: {},
      vertexShader: /* glsl */ `
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          float ndv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
          float fresnel = pow(1.0 - ndv, 3.2);
          float spec = pow(clamp(dot(normalize(vNormalW), normalize(vec3(0.45, 0.72, -0.52))), 0.0, 1.0), 28.0);
          vec3 col = mix(vec3(0.88, 0.97, 0.96), vec3(1.0, 0.99, 0.96), spec);
          float alpha = clamp(0.012 + fresnel * 0.22 + spec * 0.30, 0.0, 0.38);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const clocheDome = new THREE.Mesh(new THREE.LatheGeometry(clochePts, 36), clocheFresnelMat);
    clocheDome.position.y = 0.046;
    clocheDome.renderOrder = 9;
    clocheDome.userData.skipNormalOutline = true;
    const clocheKnobMat = createStylizedMaterial({ color: 0x343840, metalness: 0.65, roughness: 0.46, rimStrength: 0.08 });
    const clocheKnob = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0052, 8, 16), clocheKnobMat);
    clocheKnob.position.y = 0.304;
    clocheKnob.userData.skipNormalOutline = true;
    cakeStand.add(pedFoot, pedPlate, miniCake, dripTop, clocheDome, clocheKnob);
    g.add(cakeStand);

    return g;
  },

  createDetailedStandMixer(chaotic = false): THREE.Group {
    return createStandMixer(chaotic).group;
  },

  createCopperPanRack(): THREE.Group {
    // Concept-exact open wrought-iron rectangular ceiling pot rack on chains with hammered burnished French copperware!
    const g = new THREE.Group();
    const iron = createStylizedMaterial({ color: 0x1b1a1f, metalness: 0.78, roughness: 0.38, rimColor: 0x8eaac4, rimStrength: 0.25 });

    // Rich 512px hammered burnished copper patina canvas texture (warm gold specular sheen + dark bronze shadow patina + hammered dimples!)
    let copperTex = (ModelFactory as unknown as { _copperTex?: THREE.CanvasTexture })._copperTex;
    if (!copperTex) {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      const bg = ctx.createLinearGradient(0, 0, 512, 0);
      // Heirloom burnished French copperware (rich dark bronze shadow + glowing champagne-copper specular highlight band!)
      bg.addColorStop(0.0, '#542c1a');
      bg.addColorStop(0.2, '#a8603a');
      bg.addColorStop(0.35, '#f0c492');
      bg.addColorStop(0.5, '#8e4e2e');
      bg.addColorStop(0.74, '#472517');
      bg.addColorStop(0.9, '#ba6d42');
      bg.addColorStop(1.0, '#542c1a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 256);
      // Hammered artisan copper dimples & aged heat patina
      for (let i = 0; i < 240; i++) {
        const dx = (i * 67) % 512;
        const dy = (i * 43) % 256;
        const dr = 6 + (i % 5) * 3;
        const dg = ctx.createRadialGradient(dx - 2, dy - 2, 1, dx, dy, dr);
        dg.addColorStop(0, 'rgba(235, 206, 176, 0.16)');
        dg.addColorStop(0.6, 'rgba(84, 42, 24, 0.16)');
        dg.addColorStop(1, 'rgba(84, 42, 24, 0)');
        ctx.fillStyle = dg;
        ctx.fillRect(dx - dr, dy - dr, dr * 2, dr * 2);
      }
      // Darkened heat-charred patina rim band along pan base
      const sootG = ctx.createLinearGradient(0, 0, 0, 256);
      sootG.addColorStop(0.0, 'rgba(28, 15, 10, 0.5)');
      sootG.addColorStop(0.28, 'rgba(28, 15, 10, 0)');
      sootG.addColorStop(0.78, 'rgba(28, 15, 10, 0)');
      sootG.addColorStop(1.0, 'rgba(28, 15, 10, 0.42)');
      ctx.fillStyle = sootG;
      ctx.fillRect(0, 0, 512, 256);

      copperTex = new THREE.CanvasTexture(c);
      copperTex.wrapS = THREE.RepeatWrapping;
      copperTex.colorSpace = THREE.SRGBColorSpace;
      (ModelFactory as unknown as { _copperTex?: THREE.CanvasTexture })._copperTex = copperTex;
    }

    const copper = createStylizedMaterial({
      color: 0xffffff,
      map: copperTex,
      metalness: 0.72,
      roughness: 0.28,
      rimColor: 0xdcc4a2,
      rimStrength: 0.24,
    });
    copper.envMapIntensity = 1.05;
    const tinInner = createStylizedMaterial({ color: 0x342f2c, metalness: 0.74, roughness: 0.34, rimColor: 0xc2b4a2, rimStrength: 0.24 });
    const brass = createStylizedMaterial({ color: 0xd4a448, metalness: 0.85, roughness: 0.22 });

    const rackW = 3.2;
    const rackD = 0.82;
    // Open rectangular wrought-iron perimeter bars (NEVER a solid flat ceiling slab!)
    for (const fz of [-rackD / 2, rackD / 2]) {
      const longBar = new THREE.Mesh(new THREE.BoxGeometry(rackW, 0.055, 0.04), iron);
      longBar.position.set(0, 0, fz);
      g.add(longBar);
    }
    for (const fx of [-rackW / 2, rackW / 2]) {
      const endBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.055, rackD), iron);
      endBar.position.set(fx, 0, 0);
      g.add(endBar);
    }
    // Open interior grid slats
    for (let x = -1.2; x <= 1.21; x += 0.48) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, rackD - 0.04), iron);
      slat.position.set(x, 0, 0);
      g.add(slat);
    }
    // 4 Corner Heavy Forged Wrought-Iron Hanging Chains + Ceiling Anchor Brackets rising cleanly into rafters
    for (const [cx, cz] of [[-1.48, -0.38], [1.48, -0.38], [-1.48, 0.38], [1.48, 0.38]]) {
      const eyelet = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.014, 6, 12), iron);
      eyelet.position.set(cx, 0.03, cz);
      const ceilPlate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.14), iron);
      ceilPlate.position.set(cx, 1.08, cz);
      g.add(eyelet, ceilPlate);
      for (let lk = 0; lk < 8; lk++) {
        const link = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.013, 6, 12), iron);
        link.position.set(cx, 0.08 + lk * 0.132, cz);
        link.rotation.y = lk % 2 === 0 ? 0 : Math.PI / 2;
        g.add(link);
      }
    }

    // 7 Varied Eclectic 3D LatheGeometry Hammered French Copper Saucepans & Open Skillets hung at natural staggered heights!
    const panSpecs: [number, number, number, number, number, number][] = [
      [-1.34, 0.36, 0.23, 0.085, 0.38, 0.38], // Far-left open frying skillet angled toward camera showing seasoned pewter interior (concept art!)
      [-0.78, 0.36, 0.24, 0.22, 1.12, 0.32], // Deep hammered copper saucepan
      [-0.14, 0.36, 0.25, 0.24, 1.04, 0.26], // Hero tall copper stockpot
      [0.44, 0.36, 0.2, 0.11, 0.82, 0.42], // Mid-right shallow skillet
      [1.08, 0.36, 0.27, 0.25, 1.18, 0.3], // Hero right gleaming copper saucepan
      [-0.44, -0.36, 0.19, 0.16, 1.24, 0.46], // Back-left small saucepot
      [0.72, -0.36, 0.22, 0.12, 0.96, 0.38], // Back-right skillet
    ];
    for (const [px, pz, rad, depth, yaw, handleLen] of panSpecs) {
      const pGrp = new THREE.Group();
      pGrp.position.set(px, -0.02, pz);
      pGrp.rotation.y = yaw;
      // S-hook
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 6, 12, Math.PI * 1.45), iron);
      hook.position.y = -0.05;
      // Forged iron pan handle hanging downward from S-hook
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.032, handleLen, 0.015), iron);
      handle.position.set(0, -0.07 - handleLen * 0.5, 0);
      // Rivet tab connecting handle to deep copper pan body
      const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.025, 8), brass);
      rivet.rotation.x = Math.PI / 2;
      rivet.position.set(0, -0.07 - handleLen + 0.02, 0.01);
      // Deep sculpted 3D cylindrical hammered copper saucepan / skillet
      const panPts = [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(rad * 0.92, 0),
        new THREE.Vector2(rad, 0.022),
        new THREE.Vector2(rad * 1.03, depth),
        new THREE.Vector2(rad * 0.96, depth),
      ];
      const panBody = new THREE.Mesh(new THREE.LatheGeometry(panPts, 20), copper);
      panBody.rotation.x = Math.PI / 2;
      panBody.position.set(0, -0.07 - handleLen - rad * 0.86, -depth * 0.45);
      // Recessed warm dark-pewter interior lining
      const inner = new THREE.Mesh(new THREE.CircleGeometry(rad * 0.93, 18), tinInner);
      inner.position.set(0, -0.07 - handleLen - rad * 0.86, depth * 0.46);
      // Gleaming copper rim lip
      const rim = new THREE.Mesh(new THREE.TorusGeometry(rad * 1.0, 0.013, 8, 20), copper);
      rim.position.set(0, -0.07 - handleLen - rad * 0.86, depth * 0.54);
      pGrp.add(hook, handle, rivet, panBody, inner, rim);
      g.add(pGrp);
    }
    return g;
  },

  createSciFiCorridorArch(width: number, height: number, accentColor = 0x2cf4e6): THREE.Group {
    // Concept-matched heavy chamfered industrial gunmetal steel bulkhead rib (Acts 2 & 4 concept art!)
    const g = new THREE.Group();
    const ribMat = createStylizedMaterial({
      color: 0x1e2631,
      metalness: 0.68,
      roughness: 0.34,
      rimColor: accentColor,
      rimStrength: 0.32,
    });
    const trimMat = createStylizedMaterial({
      color: 0x2a3544,
      metalness: 0.74,
      roughness: 0.28,
      rimColor: 0x82b8d0,
      rimStrength: 0.22,
    });
    const leftGlowMat = new THREE.MeshBasicMaterial({ color: accentColor });
    const rightGlowMat = new THREE.MeshBasicMaterial({ color: accentColor === 0x2cf4e6 ? 0xff4fa8 : accentColor });

    const chamfer = Math.min(2.6, Math.min(width, height) * 0.22);
    for (const side of [-1, 1]) {
      // Heavy stepped industrial side stanchion
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.68, height - chamfer * 0.6, 0.92), ribMat);
      post.position.set(side * (width * 0.5 - 0.34), (height - chamfer * 0.6) * 0.5, 0);
      addInkOutline(post, 1.018);

      // Lower armored base kickplate
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.15, 1.08), trimMat);
      foot.position.set(side * (width * 0.5 - 0.46), 0.58, 0);

      // Chamfered 45-degree octagonal upper bulkhead knee strut (signature Prey / Dead Space silhouette!)
      const knee = new THREE.Mesh(new THREE.BoxGeometry(0.62, chamfer * 1.48, 0.88), ribMat);
      knee.position.set(side * (width * 0.5 - chamfer * 0.58), height - chamfer * 0.54, 0);
      knee.rotation.z = side * 0.74;
      addInkOutline(knee, 1.02);

      // Angled dual-tone sconce light bar tucked inside the chamfered knee (cyan left / magenta right!)
      const sconce = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, chamfer * 0.85, 0.18),
        side < 0 ? leftGlowMat : rightGlowMat
      );
      sconce.position.set(side * (width * 0.5 - chamfer * 0.78), height - chamfer * 0.68, 0);
      sconce.rotation.z = side * 0.74;

      // Twin industrial vertical hydraulic pipes flanking each rib
      for (const pz of [-0.34, 0.34]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, height - chamfer * 0.8, 8), trimMat);
        pipe.position.set(side * (width * 0.5 - 0.74), (height - chamfer * 0.8) * 0.5, pz);
        g.add(pipe);
      }
      g.add(post, foot, knee, sconce);
    }

    // Heavy overhead ceiling header beam + twin overhead conduit manifolds
    const header = new THREE.Mesh(new THREE.BoxGeometry(width - chamfer * 1.4, 0.62, 0.92), ribMat);
    header.position.set(0, height - 0.31, 0);
    addInkOutline(header, 1.018);
    for (const pz of [-0.55, 0.55]) {
      const topPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, width - chamfer * 1.6, 8), trimMat);
      topPipe.rotation.z = Math.PI / 2;
      topPipe.position.set(0, height - 0.55, pz);
      g.add(topPipe);
    }
    const topStrip = new THREE.Mesh(new THREE.BoxGeometry(Math.min(width * 0.38, 6.2), 0.1, 0.18), leftGlowMat);
    topStrip.position.set(0, height - 0.64, 0);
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
    const sprite = getParticleSpriteTexture();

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
