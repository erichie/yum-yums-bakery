import * as THREE from 'three';
import { createStylizedMaterial, getSharedInkOutlineMaterial } from '../engine/SpiderVerseShader';
import { LAYER_SKIP_NORMAL, assignRenderLayers, optimizeRigidBone } from '../engine/SceneOptimizer';
import {
  getBruteArmorTex,
  getCleaverEnergyTex,
  getCookieSheetTex,
  getCupcakeLinerTex,
  getGordonCoatTex,
  getGordonFaceTex,
  getHoloToqueTex,
  getQuiltedOvenMittTex,
  getScavengerSkinTex,
  getSkitterCarapaceTex,
  getTrooperArmorTex,
} from './EnemyTextures';

export interface EnemySubLimbs {
  kneeL?: THREE.Object3D;
  kneeR?: THREE.Object3D;
  elbowL?: THREE.Object3D;
  elbowR?: THREE.Object3D;
  weaponPivot?: THREE.Object3D;
  weaponSpinner?: THREE.Object3D;
  mandibleL?: THREE.Object3D;
  mandibleR?: THREE.Object3D;
  telegraphGlow?: THREE.Object3D;
  cloakMeshes?: THREE.Mesh[];
  cloakOutlines?: THREE.Object3D[];
  cloakCoreMats?: THREE.MeshBasicMaterial[];
  shieldArmPivot?: THREE.Object3D;
  toqueHalo?: THREE.Object3D;
  frostSplatters?: THREE.Group;
  exhaustFlames?: THREE.Group;
}

export interface EnemyRig {
  group: THREE.Group;
  body: THREE.Mesh;
  head: THREE.Mesh;
  shield?: THREE.Mesh;
  innerChest?: THREE.Object3D;
  jaw?: THREE.Object3D;
  hat?: THREE.Object3D;
  apron?: THREE.Object3D;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  limbs: THREE.Object3D[];
  subLimbs: EnemySubLimbs;
  hitFlashMaterials: THREE.MeshStandardMaterial[];
}

function addBalancedOutline(
  mesh: THREE.Mesh,
  padMeters = 0.010,
  color: THREE.ColorRepresentation = 0x0a0814
): THREE.Mesh {
  const geo = mesh.geometry;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const sx = Math.max(0.03, bb.max.x - bb.min.x);
  const sy = Math.max(0.03, bb.max.y - bb.min.y);
  const sz = Math.max(0.03, bb.max.z - bb.min.z);
  const outlineMat = getSharedInkOutlineMaterial(color);
  const outline = new THREE.Mesh(geo, outlineMat);
  outline.scale.set(1 + (padMeters * 2) / sx, 1 + (padMeters * 2) / sy, 1 + (padMeters * 2) / sz);
  outline.layers.set(LAYER_SKIP_NORMAL);
  outline.raycast = () => {};
  mesh.add(outline);
  return outline;
}

/**
 * Lossless per-bone sub-mesh batching for all 6 alien enemy rigs:
 * Merges rigid same-material sub-parts inside each articulated bone pivot (collapsing ~100 draw calls/enemy -> ~15)
 * while preserving 100% identical 2-bone articulation, outline ink, hit-flash materials, raycast hitboxes, and Stalker cloak fade!
 */
export function optimizeEnemyRig(rig: EnemyRig): void {
  const isStalker = Boolean(rig.subLimbs.cloakMeshes);
  const animatedPivots = new Set<THREE.Object3D>([
    rig.torsoPivot,
    rig.headPivot,
    ...rig.limbs,
  ]);
  const optionalBones: (THREE.Object3D | undefined)[] = [
    rig.subLimbs.kneeL,
    rig.subLimbs.kneeR,
    rig.subLimbs.elbowL,
    rig.subLimbs.elbowR,
    rig.subLimbs.weaponPivot,
    rig.subLimbs.weaponSpinner,
    rig.subLimbs.mandibleL,
    rig.subLimbs.mandibleR,
    rig.subLimbs.telegraphGlow,
    rig.subLimbs.toqueHalo,
    rig.subLimbs.frostSplatters,
    rig.subLimbs.exhaustFlames,
    rig.innerChest,
    rig.jaw,
    rig.hat,
    rig.apron,
    rig.shield,
  ];
  for (const b of optionalBones) {
    if (b) animatedPivots.add(b);
  }

  // Keep raycast target meshes intact as distinct objects (their sibling meshes still merge cleanly!)
  const preserveMeshes = new Set<THREE.Object3D>([rig.body, rig.head]);
  if (rig.shield) preserveMeshes.add(rig.shield);

  // Optimize every rigid bone container (bottom-up / independent buckets since animatedPivots exclude child bones!)
  const bonesToOptimize: THREE.Object3D[] = [rig.group, ...animatedPivots];
  for (const bone of bonesToOptimize) {
    // Skip hidden-at-build containers unless we temporarily show them? Wait: frostSplatters, innerChest, telegraphGlow, exhaustFlames start hidden — merge their internals too!
    const wasVisible = bone.visible;
    if (!wasVisible) bone.visible = true;
    optimizeRigidBone(bone, animatedPivots, preserveMeshes);
    if (!wasVisible) bone.visible = false;
  }

  // Re-sync Vent Stalker's active-camo cloakMeshes & cloakOutlines arrays with the newly merged bone meshes!
  if (isStalker) {
    const newCloakMeshes: THREE.Mesh[] = [];
    const newCloakOutlines: THREE.Object3D[] = [];
    const skipSubtrees = new Set<THREE.Object3D>();
    if (rig.subLimbs.frostSplatters) skipSubtrees.add(rig.subLimbs.frostSplatters);
    if (rig.subLimbs.telegraphGlow) skipSubtrees.add(rig.subLimbs.telegraphGlow);
    const coreSet = new Set<THREE.Material>(rig.subLimbs.cloakCoreMats ?? []);

    const scanStalker = (obj: THREE.Object3D): void => {
      if (skipSubtrees.has(obj)) return;
      const m = obj as THREE.Mesh;
      if (m.isMesh && !Array.isArray(m.material) && m.material) {
        if (m.material.side === THREE.BackSide) {
          newCloakOutlines.push(m);
        } else if (m.material.transparent && !coreSet.has(m.material)) {
          newCloakMeshes.push(m);
        }
      }
      for (let i = 0; i < obj.children.length; i++) {
        scanStalker(obj.children[i]);
      }
    };
    scanStalker(rig.group);
    rig.subLimbs.cloakMeshes = newCloakMeshes;
    rig.subLimbs.cloakOutlines = newCloakOutlines;
  }

  assignRenderLayers(rig.group);
}

const enemyRigTemplateCache = new Map<string, EnemyRig>();

/**
 * Clones a cached, bone-merged EnemyRig template so all instances of an archetype share 100% of GPU BufferGeometries
 * and immutable static materials (8x less GPU VRAM, 60x faster ship spawning, geomDelta=0 across chapter switches!),
 * while cloning ONLY the per-instance mutable materials (hitFlashMaterials, Stalker cloak/core mats).
 */
export function createCachedOptimizedEnemyRig(
  cacheKey: string,
  builder: () => EnemyRig
): EnemyRig {
  let template = enemyRigTemplateCache.get(cacheKey);
  if (!template) {
    template = builder();
    optimizeEnemyRig(template);
    // Mark all template geometries & non-mutable static materials as sharedCached so disposeObjectTree keeps them alive!
    const mutableOnTemplate = new Set<THREE.Material>([
      ...template.hitFlashMaterials,
      ...(template.subLimbs.cloakCoreMats ?? []),
    ]);
    if (template.subLimbs.cloakMeshes) {
      for (const cm of template.subLimbs.cloakMeshes) {
        if (cm.material && !Array.isArray(cm.material)) mutableOnTemplate.add(cm.material);
      }
    }
    template.group.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.userData.sharedCached = true;
      if (m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          if (mat && !mutableOnTemplate.has(mat)) {
            mat.userData.sharedCached = true;
          }
        }
      }
    });
    enemyRigTemplateCache.set(cacheKey, template);
  }

  // Deep-clone transform hierarchy while sharing all GPU BufferGeometries & immutable materials
  const clonedRoot = template.group.clone(true);
  const nodeMap = new Map<THREE.Object3D, THREE.Object3D>();
  const mapPair = (a: THREE.Object3D, b: THREE.Object3D): void => {
    nodeMap.set(a, b);
    for (let i = 0; i < a.children.length; i++) {
      mapPair(a.children[i], b.children[i]);
    }
  };
  mapPair(template.group, clonedRoot);

  // Clone ONLY the 1–3 per-instance mutable materials (hitFlash / frosted / Stalker cloak)
  const mutableSet = new Set<THREE.Material>([
    ...template.hitFlashMaterials,
    ...(template.subLimbs.cloakCoreMats ?? []),
  ]);
  if (template.subLimbs.cloakMeshes) {
    for (const cm of template.subLimbs.cloakMeshes) {
      if (cm.material && !Array.isArray(cm.material)) mutableSet.add(cm.material);
    }
  }
  const matCloneMap = new Map<THREE.Material, THREE.Material>();
  for (const m of mutableSet) {
    const c = m.clone();
    c.userData = { ...m.userData, sharedCached: false };
    // Preserve custom shader hook for MeshStandardMaterial (createStylizedMaterial)
    if (m.onBeforeCompile) c.onBeforeCompile = m.onBeforeCompile;
    if (m.customProgramCacheKey) c.customProgramCacheKey = m.customProgramCacheKey;
    matCloneMap.set(m, c);
  }

  clonedRoot.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => matCloneMap.get(m) ?? m);
      } else {
        const rep = matCloneMap.get(mesh.material);
        if (rep) mesh.material = rep;
      }
    }
  });

  const remap = <T extends THREE.Object3D>(o: T | undefined): T | undefined =>
    o ? (nodeMap.get(o) as T | undefined) : undefined;

  return {
    group: clonedRoot,
    body: nodeMap.get(template.body) as THREE.Mesh,
    head: nodeMap.get(template.head) as THREE.Mesh,
    shield: remap(template.shield),
    innerChest: remap(template.innerChest),
    jaw: remap(template.jaw),
    hat: remap(template.hat),
    apron: remap(template.apron),
    torsoPivot: nodeMap.get(template.torsoPivot) as THREE.Group,
    headPivot: nodeMap.get(template.headPivot) as THREE.Group,
    limbs: template.limbs.map((l) => nodeMap.get(l)!),
    subLimbs: {
      kneeL: remap(template.subLimbs.kneeL),
      kneeR: remap(template.subLimbs.kneeR),
      elbowL: remap(template.subLimbs.elbowL),
      elbowR: remap(template.subLimbs.elbowR),
      weaponPivot: remap(template.subLimbs.weaponPivot),
      weaponSpinner: remap(template.subLimbs.weaponSpinner),
      mandibleL: remap(template.subLimbs.mandibleL),
      mandibleR: remap(template.subLimbs.mandibleR),
      telegraphGlow: remap(template.subLimbs.telegraphGlow),
      cloakMeshes: template.subLimbs.cloakMeshes?.map((m) => nodeMap.get(m) as THREE.Mesh),
      cloakOutlines: template.subLimbs.cloakOutlines?.map((o) => nodeMap.get(o)!),
      cloakCoreMats: template.subLimbs.cloakCoreMats?.map((m) => (matCloneMap.get(m) ?? m) as THREE.MeshBasicMaterial),
      shieldArmPivot: remap(template.subLimbs.shieldArmPivot),
      toqueHalo: remap(template.subLimbs.toqueHalo),
      frostSplatters: remap(template.subLimbs.frostSplatters),
      exhaustFlames: remap(template.subLimbs.exhaustFlames),
    },
    hitFlashMaterials: template.hitFlashMaterials.map((m) => (matCloneMap.get(m) ?? m) as THREE.MeshStandardMaterial),
  };
}

function makeCenteredLathe(pts: [number, number][], segs = 20): THREE.LatheGeometry {
  const v2 = pts.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(v2, segs);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const cy = (bb.min.y + bb.max.y) * 0.5;
  geo.translate(0, -cy, 0);
  geo.computeBoundingBox();
  return geo;
}

/**
 * Rich multi-lobe glossy strawberry-pink buttercream frosting splatters + icing drips + rainbow sprinkles!
 * Readable instantly from 15m in live FPS combat while keeping all underlying armor/skin/visors 100% crisp.
 */
function buildFrostingSplatters(
  spots: Array<[number, number, number, number]>,
  parent: THREE.Object3D
): THREE.Group {
  const grp = new THREE.Group();
  grp.visible = false;
  const icingMat = createStylizedMaterial({
    color: 0xff7ec2,
    emissive: 0x86184c,
    emissiveIntensity: 0.24,
    roughness: 0.20,
    metalness: 0.02,
    rimColor: 0xfff0f8,
    rimStrength: 0.72,
  });
  const swirlCreamMat = createStylizedMaterial({
    color: 0xffb6de,
    emissive: 0x6c1440,
    emissiveIntensity: 0.16,
    roughness: 0.22,
    rimColor: 0xffffff,
    rimStrength: 0.65,
  });
  const sprinkleCols = [0x3ef5ff, 0xffe44d, 0xffffff, 0x8eff66];

  spots.forEach(([x, y, z, r], idx) => {
    // Multi-lobe organic icing splash cluster
    const mainSplat = new THREE.Mesh(new THREE.SphereGeometry(r * 1.15, 10, 8), icingMat);
    mainSplat.scale.set(1.32, 0.78, 0.88);
    mainSplat.position.set(x, y, z);
    addBalancedOutline(mainSplat, 0.005, 0x521032);
    grp.add(mainSplat);

    const sideLobe = new THREE.Mesh(new THREE.SphereGeometry(r * 0.78, 8, 7), swirlCreamMat);
    sideLobe.scale.set(1.15, 0.72, 0.82);
    sideLobe.position.set(x + (idx % 2 === 0 ? r * 0.72 : -r * 0.72), y + r * 0.16, z + r * 0.14);
    grp.add(sideLobe);

    // 2 glossy icing drip ribbons hanging below splat
    for (let d = 0; d < 2; d++) {
      const drip = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.30, r * (0.9 + d * 0.45), 4, 6), icingMat);
      drip.position.set(x + (d === 0 ? -r * 0.42 : r * 0.36), y - r * (0.85 + d * 0.25), z + r * 0.18);
      grp.add(drip);
    }

    // 3 bold colorful rainbow sprinkles per splash (vividly legible at combat distance!)
    for (let s = 0; s < 3; s++) {
      const spr = new THREE.Mesh(
        new THREE.CapsuleGeometry(r * 0.145, r * 0.48, 4, 6),
        new THREE.MeshBasicMaterial({ color: sprinkleCols[(idx + s) % sprinkleCols.length] })
      );
      spr.position.set(
        x + (s - 1) * r * 0.50,
        y + (s === 1 ? r * 0.26 : -r * 0.06),
        z + r * 0.92
      );
      spr.rotation.set(0.3, 0.2, (s - 1) * 0.85);
      grp.add(spr);
    }
  });
  parent.add(grp);
  return grp;
}

/**
 * Bible-accurate quilted oven mitt with prominent separated thumb pocket & matching stitched cuff + hanging loop!
 */
function makeOvenMittMesh(floury: boolean, side: number): THREE.Group {
  const g = new THREE.Group();
  const mittMat = createStylizedMaterial({
    color: 0xffffff,
    map: getQuiltedOvenMittTex(floury),
    roughness: 0.76,
    metalness: 0.02,
    rimColor: floury ? 0xfff5e4 : 0xffe484,
    rimStrength: 0.38,
  });
  const cuffMat = createStylizedMaterial({
    color: floury ? 0xa68c6e : 0xd69e20,
    roughness: 0.74,
  });

  // Broad padded mitt palm/finger pouch (flattened mitten silhouette, NOT a corn cob!)
  const mittGeo = makeCenteredLathe(
    [
      [0.001, 0.0],
      [0.095, 0.014],
      [0.122, 0.065],
      [0.126, 0.155],
      [0.114, 0.245],
      [0.100, 0.305],
      [0.106, 0.325],
    ],
    20
  );
  mittGeo.rotateX(-Math.PI / 2);
  mittGeo.scale(1.16, 0.56, 1.0);
  mittGeo.computeBoundingBox();
  const mitt = new THREE.Mesh(mittGeo, mittMat);
  mitt.position.set(0, 0, 0.08);
  addBalancedOutline(mitt, 0.009);

  // Prominent distinct articulated thumb pouch jutting cleanly out the inner side!
  const thumbGeo = makeCenteredLathe(
    [
      [0.001, 0.0],
      [0.052, 0.02],
      [0.066, 0.085],
      [0.058, 0.16],
    ],
    14
  );
  thumbGeo.scale(1.0, 1.0, 0.68);
  const thumb = new THREE.Mesh(thumbGeo, mittMat);
  thumb.position.set(-side * 0.125, 0.025, 0.055);
  thumb.rotation.set(Math.PI * 0.36, 0, side * 0.76);
  addBalancedOutline(thumb, 0.008);

  // Matching stitched mustard/linen cuff band + hanging cloth loop (matches alien_trooper_rig_sheet.png!)
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.102, 0.018, 8, 16), cuffMat);
  cuff.scale.set(1.12, 0.64, 1.0);
  cuff.position.set(0, 0, -0.075);
  const hangLoop = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 12), cuffMat);
  hangLoop.position.set(side * 0.115, 0, -0.085);
  hangLoop.rotation.y = Math.PI / 2;

  g.add(mitt, thumb, cuff, hangLoop);
  return g;
}

function makeClawedBoot(side: number, bootMat: THREE.Material, clawMat: THREE.Material, scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  // Chamfered tapered armored boot vamp (not a raw box!)
  const vampGeo = makeCenteredLathe(
    [
      [0.001, 0.0],
      [0.10 * scale, 0.03 * scale],
      [0.12 * scale, 0.12 * scale],
      [0.11 * scale, 0.24 * scale],
      [0.001, 0.27 * scale],
    ],
    12
  );
  vampGeo.rotateX(Math.PI / 2);
  vampGeo.scale(0.95, 0.54, 1.0);
  const foot = new THREE.Mesh(vampGeo, bootMat);
  foot.position.set(0, -0.03 * scale, 0.04 * scale);
  addBalancedOutline(foot, 0.008 * scale);
  const ankleGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.092 * scale, 0.112 * scale, 0.11 * scale, 12), bootMat);
  ankleGuard.position.set(0, 0.04 * scale, -0.02 * scale);
  g.add(foot, ankleGuard);
  for (const [cx, cz, yaw] of [
    [-0.078 * scale, 0.20 * scale, 0.26],
    [0, 0.235 * scale, 0],
    [0.078 * scale, 0.20 * scale, -0.26],
  ]) {
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.033 * scale, 0.15 * scale, 7), clawMat);
    claw.rotation.set(Math.PI * 0.46, yaw, 0);
    claw.position.set(cx, -0.055 * scale, cz);
    addBalancedOutline(claw, 0.005 * scale);
    g.add(claw);
  }
  const spur = new THREE.Mesh(new THREE.ConeGeometry(0.026 * scale, 0.11 * scale, 6), clawMat);
  spur.rotation.x = -Math.PI * 0.42;
  spur.position.set(side * 0.0, -0.05 * scale, -0.13 * scale);
  g.add(spur);
  return g;
}

function makeClosedPauldron(
  side: number,
  radius: number,
  mainMat: THREE.Material,
  trimMat: THREE.Material,
  spikeMat: THREE.Material,
  spikeCount = 3
): THREE.Group {
  const pld = new THREE.Group();
  const shellGeo = makeCenteredLathe(
    [
      [0.001, 0.0],
      [radius * 0.65, radius * 0.06],
      [radius * 1.0, radius * 0.24],
      [radius * 1.04, radius * 0.46],
      [radius * 0.78, radius * 0.68],
      [radius * 0.34, radius * 0.80],
      [0.001, radius * 0.84],
    ],
    18
  );
  shellGeo.scale(1.12, 0.88, 1.08);
  shellGeo.computeBoundingBox();
  const shell = new THREE.Mesh(shellGeo, mainMat);
  shell.rotation.z = side * -0.44;
  addBalancedOutline(shell, radius * 0.038);

  const lowerRim = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.96, radius * 0.11, 8, 18), trimMat);
  lowerRim.rotation.set(Math.PI / 2, side * 0.44, 0);
  lowerRim.position.set(side * radius * 0.12, -radius * 0.12, 0);
  pld.add(shell, lowerRim);

  for (let i = 0; i < spikeCount; i++) {
    const t = spikeCount === 1 ? 0 : (i / (spikeCount - 1)) * 2 - 1;
    const h = radius * (i === Math.floor(spikeCount / 2) ? 0.86 : 0.66);
    const sp = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.155, h, 8), spikeMat);
    sp.position.set(
      side * (radius * 0.18 + Math.abs(t) * radius * 0.24),
      radius * 0.48 - Math.abs(t) * radius * 0.14,
      t * radius * 0.46
    );
    sp.rotation.set(t * 0.28, 0, side * (-0.28 - Math.abs(t) * 0.25));
    addBalancedOutline(sp, radius * 0.022);
    pld.add(sp);
  }
  return pld;
}

// ============================================================================
// 1. PANTRY SKITTER — Detailed Armored Acid Tail, Non-Obscuring Mandible Telegraph & Bold 3D Frosting!
// ============================================================================
export function createSculptedSkitterRig(): EnemyRig {
  const g = new THREE.Group();
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.56, 0);
  g.add(torsoPivot);

  const chitinMat = createStylizedMaterial({
    color: 0xffffff,
    map: getSkitterCarapaceTex(),
    metalness: 0.34,
    roughness: 0.32,
    rimColor: 0x64f6ff,
    rimStrength: 0.82,
    sssColor: 0x6dff4c,
    sssStrength: 0.20,
  });
  const darkChitin = createStylizedMaterial({
    color: 0x2c1b4e,
    metalness: 0.40,
    roughness: 0.38,
    rimColor: 0x8eff66,
    rimStrength: 0.58,
  });
  const acidSacMat = createStylizedMaterial({
    color: 0x76f452,
    emissive: 0x228426,
    emissiveIntensity: 0.52,
    roughness: 0.24,
    metalness: 0.06,
    rimColor: 0xd8ff96,
    rimStrength: 0.85,
  });
  const headCarapaceMat = createStylizedMaterial({
    color: 0xffffff,
    map: getSkitterCarapaceTex(),
    roughness: 0.30,
    metalness: 0.30,
    rimColor: 0x64f6ff,
    rimStrength: 0.80,
  });
  const glowEyeMat = new THREE.MeshBasicMaterial({ color: 0xffc034 });
  const clawMat = createStylizedMaterial({ color: 0x1c1430, metalness: 0.55, roughness: 0.24, rimColor: 0x8eff66 });

  const thoraxGeo = makeCenteredLathe(
    [
      [0.001, 0.0],
      [0.24, 0.05],
      [0.39, 0.20],
      [0.44, 0.40],
      [0.38, 0.58],
      [0.24, 0.72],
      [0.001, 0.76],
    ],
    20
  );
  thoraxGeo.rotateX(Math.PI / 2);
  thoraxGeo.scale(1.06, 0.64, 1.06);
  thoraxGeo.computeBoundingBox();
  const body = new THREE.Mesh(thoraxGeo, chitinMat);
  body.name = 'skitter_thorax';
  addBalancedOutline(body, 0.011);
  torsoPivot.add(body);

  for (let i = 0; i < 3; i++) {
    const scute = new THREE.Mesh(new THREE.SphereGeometry(0.32 - i * 0.025, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), darkChitin);
    scute.scale.set(1.16, 0.72, 0.65);
    scute.position.set(0, 0.09 - i * 0.015, 0.14 - i * 0.19);
    addBalancedOutline(scute, 0.007);
    torsoPivot.add(scute);
  }
  const waistCollar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 8, 16), darkChitin);
  waistCollar.position.set(0, 0.04, -0.34);
  torsoPivot.add(waistCollar);

  // Detailed Tapered Bioluminescent Acid Abdomen with Overlapping Chitin Ribs & Rear Acid Stinger (ZERO flat hemisphere seam!)
  const abdGroup = new THREE.Group();
  abdGroup.position.set(0, 0.09, -0.52);
  const abdGeo = makeCenteredLathe(
    [
      [0.001, 0.0],
      [0.20, 0.05],
      [0.32, 0.20],
      [0.33, 0.36],
      [0.24, 0.52],
      [0.10, 0.64],
      [0.001, 0.68],
    ],
    20
  );
  abdGeo.rotateX(Math.PI / 2);
  abdGeo.scale(1.0, 0.88, 1.0);
  const abdMesh = new THREE.Mesh(abdGeo, acidSacMat);
  addBalancedOutline(abdMesh, 0.010);
  abdGroup.add(abdMesh);
  for (let r = 0; r < 4; r++) {
    const ribRing = new THREE.Mesh(new THREE.TorusGeometry(0.33 - r * 0.055, 0.028, 7, 18, Math.PI * 1.25), darkChitin);
    ribRing.rotation.z = -Math.PI * 0.125;
    ribRing.position.set(0, 0.02, 0.18 - r * 0.14);
    addBalancedOutline(ribRing, 0.005);
    abdGroup.add(ribRing);
  }
  const stinger = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 8), darkChitin);
  stinger.rotation.x = -Math.PI * 0.42;
  stinger.position.set(0, 0.04, -0.38);
  abdGroup.add(stinger);
  torsoPivot.add(abdGroup);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.06, 0.42);
  torsoPivot.add(headPivot);

  const headGeo = makeCenteredLathe(
    [
      [0.001, 0.0],
      [0.18, 0.05],
      [0.28, 0.18],
      [0.29, 0.34],
      [0.20, 0.46],
      [0.001, 0.48],
    ],
    18
  );
  headGeo.rotateX(Math.PI / 2);
  headGeo.scale(1.12, 0.86, 1.0);
  headGeo.computeBoundingBox();
  const head = new THREE.Mesh(headGeo, headCarapaceMat);
  head.name = 'skitter_head';
  addBalancedOutline(head, 0.010);
  headPivot.add(head);

  for (const [ex, ey, ez, r] of [
    [-0.125, 0.045, 0.21, 0.058],
    [0.125, 0.045, 0.21, 0.058],
    [0, 0.11, 0.23, 0.068],
    [-0.21, 0.015, 0.14, 0.040],
    [0.21, 0.015, 0.14, 0.040],
  ]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 1.12, 0.016, 6, 12), darkChitin);
    rim.position.set(ex, ey, ez - 0.012);
    rim.lookAt(ex * 2, ey * 2, ez + 0.5);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), glowEyeMat);
    eye.position.set(ex, ey, ez);
    head.add(rim, eye);
  }

  const makeMandible = (side: number): THREE.Group => {
    const mp = new THREE.Group();
    mp.position.set(side * 0.13, -0.07, 0.19);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.11, -0.02, 0.14),
      new THREE.Vector3(side * 0.04, -0.01, 0.30),
    ]);
    const pincer = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.036, 8, false), darkChitin);
    addBalancedOutline(pincer, 0.006);
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.030, 0.12, 7), acidSacMat);
    fang.position.set(side * 0.015, -0.01, 0.34);
    fang.rotation.set(Math.PI * 0.5, 0, -side * 0.42);
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.020, 0.07, 6), acidSacMat);
    tooth.position.set(side * 0.05, -0.01, 0.20);
    tooth.rotation.z = side * Math.PI * 0.45;
    mp.add(pincer, fang, tooth);
    return mp;
  };
  const mandibleL = makeMandible(-1);
  const mandibleR = makeMandible(1);
  headPivot.add(mandibleL, mandibleR);

  // Sleek Non-Obscuring Mandible Bio-Charge Spark nestled cleanly BETWEEN open pincer tips (leaves ALL 5 yellow eyes 100% readable!)
  const telegraphGlow = new THREE.Group();
  telegraphGlow.visible = false;
  const mouthFlare = new THREE.Mesh(
    new THREE.SphereGeometry(0.052, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xff8c24, transparent: true, opacity: 0.92 })
  );
  mouthFlare.position.set(0, -0.15, 0.41);
  const lungeArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.145, 0.014, 6, 18, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0xffae2b, transparent: true, opacity: 0.88 })
  );
  lungeArc.rotation.z = Math.PI;
  lungeArc.position.set(0, -0.17, 0.45);
  telegraphGlow.add(mouthFlare, lungeArc);
  headPivot.add(telegraphGlow);

  // Jaunty 24-Flute Pink Paper Cupcake Liner Hat with Pink Buttercream Swirl
  const hat = new THREE.Group();
  hat.position.set(0.04, 0.23, -0.02);
  hat.rotation.set(-0.10, 0.15, -0.24);
  const linerGeo = new THREE.CylinderGeometry(0.27, 0.155, 0.19, 48, 2, true);
  const lp = linerGeo.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i);
    const y = lp.getY(i);
    const z = lp.getZ(i);
    const ang = Math.atan2(z, x);
    const topFactor = (y + 0.095) / 0.19;
    const pleat = 1 + Math.sin(ang * 24) * (0.048 + topFactor * 0.048);
    lp.setX(i, x * pleat);
    lp.setZ(i, z * pleat);
  }
  linerGeo.computeVertexNormals();
  linerGeo.computeBoundingBox();
  const linerMat = createStylizedMaterial({
    color: 0xffffff,
    map: getCupcakeLinerTex(),
    roughness: 0.80,
    side: THREE.DoubleSide,
    rimColor: 0xffeef6,
    rimStrength: 0.35,
  });
  const liner = new THREE.Mesh(linerGeo, linerMat);
  addBalancedOutline(liner, 0.007);
  const swirlIcing = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.14, 14),
    createStylizedMaterial({ color: 0xffb6de, roughness: 0.26, rimColor: 0xffffff, rimStrength: 0.45 })
  );
  swirlIcing.position.y = 0.08;
  hat.add(liner, swirlIcing);
  headPivot.add(hat);

  // 6 Widely-Splayed Grounded Arachnid Legs (clean side-profile separation, zero tibia overlap!)
  const limbs: THREE.Object3D[] = [];
  const legZOffsets = [0.32, 0.0, -0.34];
  const legYawSplay = [0.68, 0.04, -0.70];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const legPivot = new THREE.Group();
      legPivot.position.set(side * 0.36, 0.02, legZOffsets[i]);
      legPivot.rotation.y = side * legYawSplay[i];

      const femur = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, 0.34, 6, 10), chitinMat);
      femur.rotation.z = side * -1.04;
      femur.position.set(side * 0.20, 0.14, 0);
      addBalancedOutline(femur, 0.008);

      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.076, 10, 8), darkChitin);
      knee.position.set(side * 0.39, 0.24, 0);
      const kneeGlow = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), acidSacMat);
      kneeGlow.position.set(side * 0.42, 0.26, 0.04);

      const tibiaCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.39, 0.24, 0),
        new THREE.Vector3(side * 0.58, -0.06, 0),
        new THREE.Vector3(side * 0.56, -0.54, 0),
      ]);
      const tibia = new THREE.Mesh(new THREE.TubeGeometry(tibiaCurve, 10, 0.042, 8, false), darkChitin);
      addBalancedOutline(tibia, 0.007);

      const footPad = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.12, 7), clawMat);
      footPad.rotation.z = Math.PI;
      footPad.position.set(side * 0.56, -0.56, 0);

      legPivot.add(femur, knee, kneeGlow, tibia, footPad);
      torsoPivot.add(legPivot);
      limbs.push(legPivot);
    }
  }

  // Prominent Glossy Pink Frosting Dollops clearly visible on front head, dorsal carapace & abdomen!
  const frostSplatters = buildFrostingSplatters(
    [
      [-0.14, 0.16, 0.56, 0.12],
      [0.24, 0.28, 0.18, 0.14],
      [-0.26, 0.24, -0.08, 0.14],
      [0.08, 0.32, -0.44, 0.15],
      [0.14, -0.14, 0.26, 0.12],
    ],
    torsoPivot
  );

  return {
    group: g,
    body,
    head,
    hat,
    torsoPivot,
    headPivot,
    limbs,
    subLimbs: { mandibleL, mandibleR, telegraphGlow, frostSplatters },
    hitFlashMaterials: [chitinMat, headCarapaceMat],
  };
}

// ============================================================================
// 2. GASTRONOME TROOPER — Bible Respirator Snout & Hose, True 2H Rifle Grip & Thumbed Quilted Mitts!
// ============================================================================
export function createSculptedTrooperRig(): EnemyRig {
  const g = new THREE.Group();

  const armorMat = createStylizedMaterial({
    color: 0xffffff,
    map: getTrooperArmorTex(),
    metalness: 0.44,
    roughness: 0.30,
    rimColor: 0x52f6ff,
    rimStrength: 0.66,
  });
  const underSuit = createStylizedMaterial({
    color: 0x222c3e,
    metalness: 0.34,
    roughness: 0.48,
    rimColor: 0x56c8e8,
    rimStrength: 0.42,
  });
  const steelMat = createStylizedMaterial({
    color: 0xd4e2f0,
    metalness: 0.78,
    roughness: 0.24,
    rimColor: 0xffffff,
    rimStrength: 0.38,
  });
  const visorCyan = new THREE.MeshBasicMaterial({ color: 0x42f8ff });
  const visorAmber = new THREE.MeshBasicMaterial({ color: 0xffb830 });

  const pelvis = new THREE.Mesh(
    makeCenteredLathe(
      [
        [0.15, 0.0],
        [0.25, 0.08],
        [0.29, 0.20],
        [0.26, 0.26],
      ],
      16
    ),
    underSuit
  );
  pelvis.position.set(0, 0.86, 0);
  addBalancedOutline(pelvis, 0.010);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.295, 0.09, 16), underSuit);
  belt.position.set(0, 0.09, 0);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.095, 0.07), steelMat);
  buckle.position.set(0, 0.09, 0.28);
  const codpiece = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.20, 8), armorMat);
  codpiece.position.set(0, -0.02, 0.21);
  addBalancedOutline(codpiece, 0.008);
  pelvis.add(belt, buckle, codpiece);
  g.add(pelvis);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.98, 0);
  g.add(torsoPivot);

  // Dark matte waist-seal sphere eliminates rear-3/4 horizontal waist seam rim flash!
  const trooperWaistSeal = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 14, 10),
    createStylizedMaterial({ color: 0x181c28, roughness: 0.80, metalness: 0.16, rimColor: 0x222836, rimStrength: 0.08 })
  );
  trooperWaistSeal.scale.set(1.06, 0.72, 0.88);
  trooperWaistSeal.position.set(0, 0.0, 0);
  torsoPivot.add(trooperWaistSeal);

  const torsoGeo = makeCenteredLathe(
    [
      [0.24, 0.0],
      [0.27, 0.16],
      [0.35, 0.36],
      [0.42, 0.56],
      [0.37, 0.72],
      [0.22, 0.79],
    ],
    20
  );
  torsoGeo.scale(1.08, 1.0, 0.80);
  torsoGeo.computeBoundingBox();
  const body = new THREE.Mesh(torsoGeo, armorMat);
  body.name = 'trooper_torso_armor';
  body.position.set(0, 0.40, 0);
  addBalancedOutline(body, 0.011);
  torsoPivot.add(body);

  for (const side of [-1, 1]) {
    const pec = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 10), armorMat);
    pec.scale.set(1.05, 0.92, 0.52);
    pec.position.set(side * 0.16, 0.54, 0.26);
    addBalancedOutline(pec, 0.008);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.24, 0.14), steelMat);
    strap.position.set(side * 0.20, 0.72, 0.14);
    strap.rotation.x = 0.42;
    torsoPivot.add(pec, strap);
  }
  for (let i = 0; i < 2; i++) {
    const abBand = new THREE.Mesh(new THREE.CylinderGeometry(0.29 - i * 0.02, 0.27 - i * 0.02, 0.095, 16), underSuit);
    abBand.scale.set(1.05, 1.0, 0.84);
    abBand.position.set(0, 0.24 - i * 0.11, 0.03);
    torsoPivot.add(abBand);
  }

  const reactorRing = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.028, 8, 18), underSuit);
  reactorRing.position.set(0, 0.54, 0.34);
  const reactorCore = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.04, 16), visorCyan);
  reactorCore.rotation.x = Math.PI / 2;
  reactorCore.position.set(0, 0.54, 0.35);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.048, 8, 18), underSuit);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.80, 0.02);
  torsoPivot.add(reactorRing, reactorCore, collar);

  // Weathered Metallic Teal Twin-Tank Cryo Backpack + Dark Straps + Looping Cyan Hose (exact alien_trooper_rig_sheet.png!)
  const pack = new THREE.Group();
  pack.position.set(0, 0.44, -0.32);
  const packFrame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.14), underSuit);
  addBalancedOutline(packFrame, 0.009);
  pack.add(packFrame);
  const tankMat = createStylizedMaterial({
    color: 0x358c96,
    metalness: 0.54,
    roughness: 0.32,
    rimColor: 0x62f2ff,
    rimStrength: 0.52,
  });
  for (const tx of [-0.14, 0.14]) {
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.46, 8, 14), tankMat);
    tank.position.set(tx, 0, -0.10);
    addBalancedOutline(tank, 0.009);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.06, 12), steelMat);
    cap.position.set(tx, 0.31, -0.10);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.020, 6, 14), underSuit);
    strap.rotation.x = Math.PI / 2;
    strap.position.set(tx, 0.10, -0.10);
    const strap2 = strap.clone();
    strap2.position.y = -0.12;
    pack.add(tank, cap, strap, strap2);
  }
  const packHose = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.14, 0.34, -0.10),
        new THREE.Vector3(0, 0.46, -0.10),
        new THREE.Vector3(0.14, 0.34, -0.10),
        new THREE.Vector3(0.32, 0.22, -0.06),
        new THREE.Vector3(0.28, -0.06, 0.08),
      ]),
      18,
      0.025,
      8,
      false
    ),
    visorCyan
  );
  pack.add(packHose);
  torsoPivot.add(pack);

  for (const side of [-1, 1]) {
    const pld = makeClosedPauldron(side, 0.22, armorMat, underSuit, steelMat, 3);
    pld.position.set(side * 0.45, 0.68, 0.0);
    torsoPivot.add(pld);
  }

  // Exact Bible Alien Gas-Mask Helmet + Prominent Respirator Snout + Curved Corrugated Breathing Hose!
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.98, 0.06);
  torsoPivot.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.13, 0.20, 12), underSuit);
  neck.position.set(0, -0.14, -0.02);
  headPivot.add(neck);

  const craniumGeo = makeCenteredLathe(
    [
      [0.001, 0.0],
      [0.14, 0.05],
      [0.23, 0.18],
      [0.25, 0.38],
      [0.23, 0.56],
      [0.15, 0.70],
      [0.001, 0.74],
    ],
    22
  );
  craniumGeo.rotateX(-Math.PI * 0.32);
  craniumGeo.scale(0.90, 0.96, 1.05);
  craniumGeo.computeBoundingBox();
  const head = new THREE.Mesh(craniumGeo, armorMat);
  head.name = 'trooper_head_helmet';
  head.position.set(0, 0.08, -0.08);
  addBalancedOutline(head, 0.010);
  headPivot.add(head);

  const facePlate = new THREE.Mesh(new THREE.SphereGeometry(0.20, 14, 12), underSuit);
  facePlate.scale.set(0.96, 1.04, 0.88);
  facePlate.position.set(0, -0.04, 0.13);
  const browCrest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.42), underSuit);
  browCrest.position.set(0, 0.18, -0.04);
  browCrest.rotation.x = 0.36;
  head.add(facePlate, browCrest);

  // 3 Iconic Cyan-Rimmed Amber-Core Lenses
  for (const [ex, ey, ez, r] of [
    [-0.105, -0.01, 0.275, 0.058],
    [0.105, -0.01, 0.275, 0.058],
    [0, 0.115, 0.26, 0.052],
  ]) {
    const outerBezel = new THREE.Mesh(new THREE.TorusGeometry(r * 1.10, 0.017, 6, 14), underSuit);
    outerBezel.position.set(ex, ey, ez - 0.01);
    const cyanRing = new THREE.Mesh(new THREE.TorusGeometry(r * 0.85, 0.016, 6, 14), visorCyan);
    cyanRing.position.set(ex, ey, ez);
    const coreLens = new THREE.Mesh(new THREE.SphereGeometry(r * 0.72, 10, 8), visorAmber);
    coreLens.scale.set(1.0, 0.9, 0.65);
    coreLens.position.set(ex, ey, ez + 0.008);
    head.add(outerBezel, cyanRing, coreLens);
  }

  // Prominent Sculpted Alien Gas-Mask Respirator Snout + Curved Corrugated Breathing Hose looping cleanly into collar!
  const snoutBase = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.095, 0.16, 14), armorMat);
  snoutBase.rotation.x = Math.PI * 0.42;
  snoutBase.position.set(0, -0.14, 0.26);
  addBalancedOutline(snoutBase, 0.007);
  const snoutNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.064, 0.07, 12), steelMat);
  snoutNozzle.rotation.x = Math.PI * 0.42;
  snoutNozzle.position.set(0, -0.16, 0.34);
  head.add(snoutBase, snoutNozzle);

  // Iconic S-Curved Corrugated Respirator Hose curving down from snout & cleanly back into right neck collar (ZERO pauldron poke-through!)
  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, -0.10, 0.27),
    new THREE.Vector3(0.08, -0.22, 0.34),
    new THREE.Vector3(0.18, -0.26, 0.24),
    new THREE.Vector3(0.19, -0.20, 0.08),
    new THREE.Vector3(0.12, -0.14, -0.02),
  ]);
  const hoseMesh = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 18, 0.030, 8, false), armorMat);
  addBalancedOutline(hoseMesh, 0.006);
  headPivot.add(hoseMesh);
  for (let h = 1; h <= 7; h++) {
    const pt = hoseCurve.getPoint(h / 8);
    const tangent = hoseCurve.getTangent(h / 8);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 5, 10), underSuit);
    ring.position.copy(pt);
    ring.lookAt(pt.clone().add(tangent));
    headPivot.add(ring);
  }

  // Athletic Legs + Chamfered Octagonal Kneepads + Raptor-Toed Greaves
  const limbs: THREE.Object3D[] = [];
  let kneeL: THREE.Object3D | undefined;
  let kneeR: THREE.Object3D | undefined;
  let elbowL: THREE.Object3D | undefined;
  let elbowR: THREE.Object3D | undefined;
  let weaponPivot: THREE.Object3D | undefined;
  let weaponSpinner: THREE.Object3D | undefined;
  let telegraphGlow: THREE.Object3D | undefined;

  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.24, 0.84, 0);
    leg.rotation.z = side * 0.06;
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.28, 8, 12), underSuit);
    thigh.position.y = -0.20;
    addBalancedOutline(thigh, 0.009);
    const thighArmor = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.10, 0.30, 8), armorMat);
    thighArmor.scale.set(0.85, 1.0, 0.92);
    thighArmor.position.set(side * 0.04, -0.20, 0.04);
    addBalancedOutline(thighArmor, 0.007);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.40, 0);
    const kneeOct = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.065, 8), steelMat);
    kneeOct.rotation.x = Math.PI / 2;
    kneeOct.position.set(0, 0.0, 0.09);
    addBalancedOutline(kneeOct, 0.007);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.32, 10), armorMat);
    shin.position.set(0, -0.20, 0);
    addBalancedOutline(shin, 0.008);

    const boot = makeClawedBoot(side, underSuit, steelMat, 1.08);
    boot.position.set(0, -0.37, 0.02);
    kneePivot.add(kneeOct, shin, boot);
    leg.add(thigh, thighArmor, kneePivot);
    g.add(leg);
    limbs.push(leg);
    if (side === -1) kneeL = kneePivot;
    else kneeR = kneePivot;

    const arm = new THREE.Group();
    arm.position.set(side * 0.44, 0.62, 0.02);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.086, 0.22, 6, 10), underSuit);
    upper.position.set(0, -0.14, 0.02);
    addBalancedOutline(upper, 0.008);
    const bicepPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.18, 8), armorMat);
    bicepPlate.position.set(side * 0.03, -0.14, 0.02);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.28, 0.04);
    // Right elbow braces trigger; Left elbow reaches across chest to cradle UNDER rifle barrel forend!
    elbowPivot.rotation.set(side === 1 ? -0.92 : -0.96, side === 1 ? -0.06 : 0.62, side === 1 ? 0 : -0.22);
    const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.072, 0.24, 10), armorMat);
    bracer.position.set(0, -0.12, 0);
    addBalancedOutline(bracer, 0.008);

    const mitt = makeOvenMittMesh(false, side);
    mitt.position.set(side === -1 ? 0.06 : 0, -0.27, side === -1 ? 0.09 : 0.06);
    mitt.rotation.set(Math.PI * 0.44, side === -1 ? 0.42 : 0, 0);
    elbowPivot.add(bracer, mitt);

    if (side === 1) {
      weaponPivot = new THREE.Group();
      weaponPivot.position.set(-0.08, -0.28, 0.16);
      weaponPivot.rotation.set(Math.PI * 0.46, 0.22, 0);

      const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.42), underSuit);
      receiver.position.set(0, 0.02, 0.24);
      addBalancedOutline(receiver, 0.008);
      const grip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.040, 0.18, 10),
        createStylizedMaterial({ color: 0xd93848, roughness: 0.36, metalness: 0.16 })
      );
      grip.position.set(0, -0.06, 0.06);
      grip.rotation.x = -0.25;
      const foregrip = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.16, 10), steelMat);
      foregrip.rotation.x = Math.PI / 2;
      foregrip.position.set(0, -0.02, 0.46);
      const barrelShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.24, 12), steelMat);
      barrelShroud.rotation.x = Math.PI / 2;
      barrelShroud.position.set(0, 0.02, 0.56);

      weaponSpinner = new THREE.Group();
      weaponSpinner.position.set(0, 0.02, 0.80);
      const plasmaCore = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), new THREE.MeshBasicMaterial({ color: 0x8eff56 }));
      weaponSpinner.add(plasmaCore);
      for (let w = 0; w < 4; w++) {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.011, 6, 18), steelMat);
        loop.scale.set(0.82, 1.38, 0.82);
        loop.rotation.x = Math.PI / 2;
        loop.rotation.z = (w / 4) * Math.PI;
        weaponSpinner.add(loop);
      }

      telegraphGlow = new THREE.Group();
      telegraphGlow.visible = false;
      const chargeRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.22, 0.022, 8, 20),
        new THREE.MeshBasicMaterial({ color: 0x9eff52 })
      );
      chargeRing.position.set(0, 0.02, 0.84);
      const aimLaser = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 3.6, 8),
        new THREE.MeshBasicMaterial({ color: 0x8eff52, transparent: true, opacity: 0.72 })
      );
      aimLaser.rotation.x = Math.PI / 2;
      aimLaser.position.set(0, 0.02, 2.65);
      telegraphGlow.add(chargeRing, aimLaser);

      weaponPivot.add(receiver, grip, foregrip, barrelShroud, weaponSpinner, telegraphGlow);
      elbowPivot.add(weaponPivot);
    }

    arm.add(upper, bicepPlate, elbowPivot);
    torsoPivot.add(arm);
    limbs.push(arm);
    if (side === -1) elbowL = elbowPivot;
    else elbowR = elbowPivot;
  }

  const frostSplatters = buildFrostingSplatters(
    [
      [0.24, 0.60, 0.24, 0.14],
      [-0.22, 0.38, 0.27, 0.13],
      [0.44, 0.74, 0.08, 0.14],
      [-0.44, 0.72, 0.08, 0.13],
      [-0.08, 1.08, 0.19, 0.12],
    ],
    torsoPivot
  );

  return {
    group: g,
    body,
    head,
    torsoPivot,
    headPivot,
    limbs,
    subLimbs: { kneeL, kneeR, elbowL, elbowR, weaponPivot, weaponSpinner, telegraphGlow, frostSplatters },
    hitFlashMaterials: [armorMat, underSuit],
  };
}

// ============================================================================
// 3. ALIEN SCAVENGER / BAKER — Olive Hip Pelvis, Tightly Gripped Tools, Recessed Jaw & Bold Frosting!
// ============================================================================
export function createSculptedScavengerRig(
  propType: 'whisk' | 'ladle' | 'rollingPin' = 'whisk',
  apronTex: THREE.Texture
): EnemyRig {
  const g = new THREE.Group();

  const skinMat = createStylizedMaterial({
    color: 0xffffff,
    map: getScavengerSkinTex(),
    roughness: 0.68,
    metalness: 0.02,
    rimColor: 0x9ab872,
    rimStrength: 0.28,
    sssColor: 0x8ea668,
    sssStrength: 0.22,
  });
  const pelvisSkinMat = createStylizedMaterial({
    color: 0x768062,
    roughness: 0.74,
    metalness: 0.0,
    rimColor: 0x7a8c62,
    rimStrength: 0.18,
  });
  const apronMat = createStylizedMaterial({
    map: apronTex,
    roughness: 0.86,
    side: THREE.DoubleSide,
    rimColor: 0xfff3d6,
    rimStrength: 0.20,
  });
  const hatMat = createStylizedMaterial({
    color: 0xf4f0e6,
    roughness: 0.74,
    rimColor: 0xffffff,
    rimStrength: 0.26,
  });
  const steelMat = createStylizedMaterial({ color: 0xd4e2f0, metalness: 0.76, roughness: 0.26 });
  const woodMat = createStylizedMaterial({ color: 0xc68646, roughness: 0.54, rimColor: 0xffd27d, rimStrength: 0.25 });

  // Matte Olive-Green Gaunt Pelvis (NO shiny white diaper from behind!)
  const pelvis = new THREE.Mesh(
    makeCenteredLathe(
      [
        [0.10, 0.0],
        [0.16, 0.08],
        [0.17, 0.18],
        [0.14, 0.22],
      ],
      14
    ),
    pelvisSkinMat
  );
  pelvis.position.set(0, 0.78, 0);
  addBalancedOutline(pelvis, 0.008);
  g.add(pelvis);

  // Slim Cloth-Tied Waist-Only Tattered Apron (flared cleanly in front of pitched thighs/knees -> ZERO thigh clipping!)
  const apron = new THREE.Group();
  apron.position.set(0, 0.86, 0.02);
  const waistString = new THREE.Mesh(new THREE.TorusGeometry(0.184, 0.015, 6, 18), apronMat);
  waistString.rotation.x = Math.PI / 2;

  const skirtGeo = new THREE.CylinderGeometry(0.22, 0.34, 0.56, 20, 4, true, -Math.PI * 0.46, Math.PI * 0.92);
  const sp = skirtGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const y = sp.getY(i);
    if (y < -0.20) {
      const ang = Math.atan2(sp.getX(i), sp.getZ(i));
      const tear = Math.sin(ang * 7) * 0.065 + Math.cos(ang * 13) * 0.035;
      sp.setY(i, y + tear);
    }
  }
  skirtGeo.computeVertexNormals();
  skirtGeo.computeBoundingBox();
  const apronSkirt = new THREE.Mesh(skirtGeo, apronMat);
  apronSkirt.position.set(0, -0.30, 0.055);
  apronSkirt.rotation.x = -0.18;
  addBalancedOutline(apronSkirt, 0.007);

  // Rear cloth bow knot & draping waist ribbons
  for (const side of [-1, 1]) {
    const tieCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.04, 0.0, -0.18),
      new THREE.Vector3(side * 0.14, -0.14, -0.22),
      new THREE.Vector3(side * 0.18, -0.34, -0.20),
    ]);
    const tie = new THREE.Mesh(new THREE.TubeGeometry(tieCurve, 8, 0.013, 6, false), apronMat);
    apron.add(tie);
  }
  apron.add(waistString, apronSkirt);
  g.add(apron);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.88, 0);
  torsoPivot.rotation.x = 0.26;
  g.add(torsoPivot);

  // Matte olive waist-seal sphere eliminates any torso-to-apron separation gap during violent backward stagger!
  const waistSeal = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), pelvisSkinMat);
  waistSeal.scale.set(1.06, 0.92, 0.80);
  waistSeal.position.set(0, 0.02, 0);
  torsoPivot.add(waistSeal);

  const torsoGeo = makeCenteredLathe(
    [
      [0.14, 0.0],
      [0.125, 0.16],
      [0.18, 0.34],
      [0.25, 0.54],
      [0.22, 0.66],
      [0.10, 0.72],
    ],
    18
  );
  torsoGeo.scale(1.06, 1.0, 0.72);
  torsoGeo.computeBoundingBox();
  const body = new THREE.Mesh(torsoGeo, skinMat);
  body.name = 'scavenger_torso';
  body.position.set(0, 0.36, 0);
  addBalancedOutline(body, 0.009);
  torsoPivot.add(body);

  for (let r = 0; r < 3; r++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.19 - r * 0.018, 0.020, 6, 14, Math.PI * 0.92), skinMat);
    rib.rotation.x = Math.PI / 2;
    rib.rotation.z = -Math.PI * 0.04;
    rib.position.set(0, 0.48 - r * 0.085, 0.04);
    torsoPivot.add(rib);
  }
  for (const side of [-1, 1]) {
    const clav = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.16, 4, 6), skinMat);
    clav.rotation.z = Math.PI * 0.44 * side;
    clav.position.set(side * 0.12, 0.62, 0.12);
    torsoPivot.add(clav);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.86, 0.10);
  torsoPivot.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.092, 0.24, 10), skinMat);
  neck.rotation.x = 0.24;
  neck.position.set(0, -0.10, -0.04);
  headPivot.add(neck);

  const headGeo = makeCenteredLathe(
    [
      [0.001, 0.0],
      [0.11, 0.06],
      [0.16, 0.18],
      [0.24, 0.34],
      [0.25, 0.48],
      [0.18, 0.60],
      [0.001, 0.64],
    ],
    20
  );
  headGeo.scale(0.95, 1.0, 0.94);
  headGeo.computeBoundingBox();
  const head = new THREE.Mesh(headGeo, skinMat);
  head.name = 'scavenger_head';
  head.position.set(0, 0.08, 0);
  addBalancedOutline(head, 0.009);
  headPivot.add(head);

  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xf9f8ee });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0b0b12 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const socketMat = createStylizedMaterial({ color: 0x505842, roughness: 0.78 });
  for (const [ex, ey, ez, er] of [
    [-0.125, 0.075, 0.165, 0.082],
    [0.125, 0.065, 0.165, 0.074],
    [0, 0.195, 0.165, 0.070],
  ]) {
    const socket = new THREE.Mesh(new THREE.TorusGeometry(er * 1.02, 0.024, 8, 16), socketMat);
    socket.position.set(ex, ey, ez + 0.015);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(er, 12, 10), scleraMat);
    eye.scale.set(1.0, 1.0, 0.78);
    eye.position.set(ex, ey, ez + 0.025);
    addBalancedOutline(eye, 0.004);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(er * 0.30, 8, 8), pupilMat);
    pupil.position.set(0, 0, er * 0.74);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(er * 0.12, 6, 6), glintMat);
    glint.position.set(er * 0.16, er * 0.20, er * 0.78);
    eye.add(pupil, glint);
    head.add(socket, eye);
  }

  // Recessed Screaming Hinged Jaw (cleanly seated inside face profile — NO protruding maroon cylinder!)
  const jaw = new THREE.Group();
  jaw.name = 'scavenger_jaw';
  jaw.position.set(0, -0.09, 0.06);
  jaw.rotation.x = 0.24;
  const mouthHole = new THREE.Mesh(
    new THREE.SphereGeometry(0.082, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0x320a14 })
  );
  mouthHole.scale.set(0.95, 1.18, 0.58);
  mouthHole.position.set(0, -0.02, 0.11);
  const chinLip = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.022, 8, 16, Math.PI), skinMat);
  chinLip.rotation.z = Math.PI;
  chinLip.position.set(0, -0.04, 0.135);
  const tongue = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 8, 6),
    createStylizedMaterial({ color: 0xd45270, roughness: 0.42 })
  );
  tongue.scale.set(1.0, 0.55, 1.0);
  tongue.position.set(0, -0.065, 0.125);
  const toothMat = new THREE.MeshBasicMaterial({ color: 0xfbf4dc });
  for (const tx of [-0.036, 0, 0.036]) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.032, 5), toothMat);
    tooth.position.set(tx, -0.07, 0.145);
    jaw.add(tooth);
  }
  jaw.add(mouthHole, chinLip, tongue);
  head.add(jaw);

  const hat = new THREE.Group();
  hat.name = 'scavenger_chef_hat';
  hat.position.set(0.07, 0.35, -0.02);
  hat.rotation.set(-0.10, 0, -0.32);
  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.13, 18), hatMat);
  addBalancedOutline(hatBand, 0.008);
  hat.add(hatBand);
  for (let p = 0; p < 7; p++) {
    const a = (p / 7) * Math.PI * 2;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), hatMat);
    puff.position.set(Math.cos(a) * 0.12, 0.15, Math.sin(a) * 0.12);
    addBalancedOutline(puff, 0.007);
    hat.add(puff);
  }
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), hatMat);
  crown.scale.set(1.0, 0.72, 1.0);
  crown.position.y = 0.20;
  hat.add(crown);
  headPivot.add(hat);

  const limbs: THREE.Object3D[] = [];
  let kneeL: THREE.Object3D | undefined;
  let kneeR: THREE.Object3D | undefined;
  let elbowL: THREE.Object3D | undefined;
  let elbowR: THREE.Object3D | undefined;
  let weaponPivot: THREE.Object3D | undefined;
  let telegraphGlow: THREE.Object3D | undefined;

  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.16, 0.76, 0);
    leg.rotation.x = -0.22;
    const hipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), skinMat);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.38, 10), skinMat);
    thigh.position.y = -0.18;
    addBalancedOutline(thigh, 0.007);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.38, 0);
    kneePivot.rotation.x = 0.36;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), skinMat);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.040, 0.36, 10), skinMat);
    shin.position.y = -0.18;
    addBalancedOutline(shin, 0.007);

    const footGroup = new THREE.Group();
    footGroup.position.set(0, -0.36, 0.04);
    footGroup.rotation.x = -0.14;
    const heel = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.14), skinMat);
    footGroup.add(heel);
    for (const [tx, yaw] of [
      [-0.075, 0.38],
      [0, 0],
      [0.075, -0.38],
    ]) {
      const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.12, 4, 6), skinMat);
      toe.rotation.set(Math.PI / 2, yaw, 0);
      toe.position.set(tx, -0.01, 0.11);
      addBalancedOutline(toe, 0.005);
      footGroup.add(toe);
    }
    kneePivot.add(knee, shin, footGroup);
    leg.add(hipJoint, thigh, kneePivot);
    g.add(leg);
    limbs.push(leg);
    if (side === -1) kneeL = kneePivot;
    else kneeR = kneePivot;

    // Tapered Organic Arms + Tightly Gripped Tools (ZERO floating rolling pin!)
    const arm = new THREE.Group();
    arm.position.set(side * 0.29, 0.60, 0.02);
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.064, 8, 8), skinMat);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.042, 0.30, 10), skinMat);
    upper.position.y = -0.15;
    addBalancedOutline(upper, 0.007);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.30, 0);
    elbowPivot.rotation.x = -0.78;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.28, 10), skinMat);
    forearm.position.y = -0.14;
    addBalancedOutline(forearm, 0.006);
    elbowPivot.add(forearm);

    if (side === -1) {
      const mitt = makeOvenMittMesh(true, side);
      mitt.scale.setScalar(0.86);
      mitt.position.set(0, -0.28, 0.05);
      mitt.rotation.x = Math.PI * 0.45;
      elbowPivot.add(mitt);
    } else {
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), skinMat);
      palm.position.set(0, -0.28, 0.02);
      elbowPivot.add(palm);
      for (let f = -1; f <= 1; f++) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.08, 4, 6), skinMat);
        finger.position.set(f * 0.028, -0.30, 0.06);
        finger.rotation.x = Math.PI * 0.48;
        elbowPivot.add(finger);
      }

      // Weapon parented DIRECTLY at right palm grip socket (y = -0.29, z = 0.05) -> 100% locked in hand!
      weaponPivot = new THREE.Group();
      weaponPivot.position.set(0, -0.29, 0.05);
      weaponPivot.rotation.x = Math.PI * 0.45;
      let telPosZ = 0.42;
      if (propType === 'whisk') {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.30, 10), steelMat);
        handle.rotation.x = Math.PI / 2;
        handle.position.z = 0.12;
        addBalancedOutline(handle, 0.006);
        weaponPivot.add(handle);
        for (let w = 0; w < 5; w++) {
          const loop = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.011, 6, 18), steelMat);
          loop.scale.set(0.82, 1.42, 0.82);
          loop.rotation.x = Math.PI / 2;
          loop.rotation.z = (w / 5) * Math.PI;
          loop.position.z = 0.40;
          weaponPivot.add(loop);
        }
      } else if (propType === 'ladle') {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.56, 8), steelMat);
        stem.rotation.x = Math.PI / 2;
        stem.position.z = 0.24;
        const cup = new THREE.Mesh(
          new THREE.SphereGeometry(0.125, 12, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
          steelMat
        );
        cup.position.set(0, -0.02, 0.54);
        addBalancedOutline(cup, 0.007);
        weaponPivot.add(stem, cup);
        telPosZ = 0.54;
      } else {
        // Right hand firmly grips RIGHT wooden handle at x = 0; barrel extends cleanly LEFT to x = -0.28 where left mitt meets it!
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.36, 14), woodMat);
        barrel.rotation.z = Math.PI / 2;
        barrel.position.set(-0.26, 0, 0.03);
        addBalancedOutline(barrel, 0.007);
        const rightHnd = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.14, 10), woodMat);
        rightHnd.rotation.z = Math.PI / 2;
        rightHnd.position.set(-0.02, 0, 0.03); // Sits RIGHT inside right fist!
        const leftHnd = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.14, 10), woodMat);
        leftHnd.rotation.z = Math.PI / 2;
        leftHnd.position.set(-0.50, 0, 0.03); // Sits cleanly in left oven mitt!
        addBalancedOutline(rightHnd, 0.005);
        addBalancedOutline(leftHnd, 0.005);
        weaponPivot.add(barrel, rightHnd, leftHnd);
        telPosZ = 0.04;
      }

      // Telegraph energy ring mounted directly on the weapon tip (NEVER floating on chef hat!)
      telegraphGlow = new THREE.Mesh(
        new THREE.TorusGeometry(0.19, 0.022, 6, 18),
        new THREE.MeshBasicMaterial({ color: 0xffd264, transparent: true, opacity: 0.90 })
      );
      telegraphGlow.position.set(propType === 'rollingPin' ? -0.26 : 0, 0, telPosZ);
      telegraphGlow.visible = false;
      weaponPivot.add(telegraphGlow);
      elbowPivot.add(weaponPivot);
    }

    arm.add(deltoid, upper, elbowPivot);
    torsoPivot.add(arm);
    limbs.push(arm);
    if (side === -1) elbowL = elbowPivot;
    else elbowR = elbowPivot;
  }

  const frostSplatters = buildFrostingSplatters(
    [
      [0.14, 0.54, 0.17, 0.13],
      [-0.14, 0.34, 0.18, 0.12],
      [0.12, 0.98, 0.19, 0.12],
      [-0.18, 0.62, 0.12, 0.11],
    ],
    torsoPivot
  );

  return {
    group: g,
    body,
    head,
    jaw,
    hat,
    apron,
    torsoPivot,
    headPivot,
    limbs,
    subLimbs: { kneeL, kneeR, elbowL, elbowR, weaponPivot, telegraphGlow, frostSplatters },
    hitFlashMaterials: [skinMat],
  };
}

// ============================================================================
// 4. SHEET-PAN BRUTE — Non-Glare Cast-Iron Mallet, Sealed Waist, Aligned 6 Cookies & Clean Shield!
// ============================================================================
export function createSculptedBruteRig(): EnemyRig {
  const g = new THREE.Group();

  const armorMat = createStylizedMaterial({
    color: 0xffffff,
    map: getBruteArmorTex(),
    metalness: 0.50,
    roughness: 0.38,
    rimColor: 0xff6cb4,
    rimStrength: 0.62,
  });
  const darkAlloy = createStylizedMaterial({
    color: 0x24283e,
    metalness: 0.58,
    roughness: 0.38,
    rimColor: 0x3ef5ff,
    rimStrength: 0.38,
  });
  const matteWaistCore = createStylizedMaterial({
    color: 0x1a1c2a,
    metalness: 0.25,
    roughness: 0.72,
    rimColor: 0x262a3c,
    rimStrength: 0.10,
  });
  const steelMat = createStylizedMaterial({
    color: 0xb6c4d4,
    metalness: 0.62,
    roughness: 0.38,
    rimColor: 0xe6f2ff,
    rimStrength: 0.28,
  });
  // Dedicated non-blowout dark brushed cast-iron material for the Meat-Tenderizer Mallet Head (ZERO #FFFFFF glare!)
  const castIronMalletMat = createStylizedMaterial({
    color: 0x525c6e,
    metalness: 0.38,
    roughness: 0.56,
    rimColor: 0x9ec0de,
    rimStrength: 0.32,
  });
  const headSkin = createStylizedMaterial({
    color: 0xffffff,
    map: getGordonFaceTex(),
    roughness: 0.42,
    metalness: 0.14,
    rimColor: 0xffb84d,
    rimStrength: 0.58,
  });
  const ventGlow = new THREE.MeshBasicMaterial({ color: 0xff7a1e });
  const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x3ef5ff });

  // Sealed Pelvis + Dark Matte Waist Ball Joint (NEVER exposes bright cyan cylinder cap during stagger!)
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.54, 0.36, 16), darkAlloy);
  pelvis.position.set(0, 0.98, 0);
  addBalancedOutline(pelvis, 0.013);
  const waistSeal = new THREE.Mesh(new THREE.SphereGeometry(0.58, 14, 12), matteWaistCore);
  waistSeal.scale.set(1.04, 0.72, 0.88);
  waistSeal.position.set(0, 0.16, 0);
  pelvis.add(waistSeal);
  g.add(pelvis);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.08, 0);
  g.add(torsoPivot);

  const bodyGeo = makeCenteredLathe(
    [
      [0.52, 0.0],
      [0.62, 0.28],
      [0.78, 0.66],
      [0.82, 0.98],
      [0.66, 1.26],
      [0.36, 1.38],
    ],
    18
  );
  bodyGeo.scale(1.06, 1.0, 0.84);
  bodyGeo.computeBoundingBox();
  const body = new THREE.Mesh(bodyGeo, armorMat);
  body.name = 'brute_torso';
  body.position.set(0, 0.64, 0);
  addBalancedOutline(body, 0.014);
  torsoPivot.add(body);

  const chestGrille = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.50, 0.16), darkAlloy);
  chestGrille.position.set(0, 0.78, 0.56);
  addBalancedOutline(chestGrille, 0.010);
  torsoPivot.add(chestGrille);
  for (let i = 0; i < 3; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.055, 0.04), ventGlow);
    slot.position.set(0, 0.92 - i * 0.13, 0.64);
    torsoPivot.add(slot);
  }

  const exhaustFlames = new THREE.Group();
  exhaustFlames.visible = false;
  torsoPivot.add(exhaustFlames);

  for (const side of [-1, 1]) {
    const pld = makeClosedPauldron(side, 0.42, darkAlloy, armorMat, steelMat, 2);
    pld.position.set(side * 0.88, 1.04, 0);
    torsoPivot.add(pld);

    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, 0.54, 12), darkAlloy);
    stack.position.set(side * 0.36, 1.24, -0.44);
    stack.rotation.x = -0.32;
    addBalancedOutline(stack, 0.009);
    const flameCap = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.105, 0.08, 10), ventGlow);
    flameCap.position.set(side * 0.36, 1.48, -0.52);
    flameCap.rotation.x = -0.32;
    torsoPivot.add(stack, flameCap);

    const flare = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.62, 10),
      new THREE.MeshBasicMaterial({ color: 0xff9224, transparent: true, opacity: 0.90 })
    );
    flare.position.set(side * 0.36, 1.76, -0.62);
    flare.rotation.x = -0.32;
    exhaustFlames.add(flare);
  }

  // Snarling Armored Horned Helmet (bumped browArmor radius +3cm -> ZERO pink/black z-fighting triangles!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.38, 0.16);
  torsoPivot.add(headPivot);

  const headGeo = makeCenteredLathe(
    [
      [0.001, 0.0],
      [0.24, 0.06],
      [0.34, 0.22],
      [0.35, 0.42],
      [0.27, 0.58],
      [0.001, 0.64],
    ],
    18
  );
  headGeo.scale(1.02, 1.0, 1.06);
  headGeo.computeBoundingBox();
  const head = new THREE.Mesh(headGeo, headSkin);
  head.name = 'brute_head';
  addBalancedOutline(head, 0.012);
  headPivot.add(head);

  const browArmor = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.41, 0.24, 16, 1, false, -Math.PI * 0.65, Math.PI * 1.3), darkAlloy);
  browArmor.position.set(0, 0.17, -0.02);
  addBalancedOutline(browArmor, 0.010);
  const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.15, 0.14), darkAlloy);
  visorFrame.position.set(0, 0.04, 0.32);
  const visorSlit = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.085, 0.06), cyanGlow);
  visorSlit.position.set(0, 0.04, 0.38);
  const chinGuard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.22), castIronMalletMat);
  chinGuard.position.set(0, -0.18, 0.25);
  addBalancedOutline(chinGuard, 0.008);
  head.add(browArmor, visorFrame, visorSlit, chinGuard);

  for (const side of [-1, 1]) {
    const ramCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.34, 0.17, 0.0),
      new THREE.Vector3(side * 0.56, 0.33, 0.08),
      new THREE.Vector3(side * 0.46, 0.47, 0.26),
    ]);
    const ramHorn = new THREE.Mesh(new THREE.TubeGeometry(ramCurve, 10, 0.056, 8, false), steelMat);
    addBalancedOutline(ramHorn, 0.007);
    head.add(ramHorn);
  }

  // Massive Wide-Stanced Tank Legs + Sculpted Beveled Dark-Iron Kneecaps (NO raw grey boxes!)
  const limbs: THREE.Object3D[] = [];
  let kneeL: THREE.Object3D | undefined;
  let kneeR: THREE.Object3D | undefined;
  let elbowL: THREE.Object3D | undefined;
  let elbowR: THREE.Object3D | undefined;

  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.46, 0.92, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.48, 14), darkAlloy);
    thigh.position.y = -0.22;
    addBalancedOutline(thigh, 0.013);
    const thighPlate = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.38, 0.16), armorMat);
    thighPlate.position.set(side * 0.08, -0.22, 0.16);
    addBalancedOutline(thighPlate, 0.009);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.46, 0);
    const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.31, 0.40, 14), armorMat);
    greave.position.y = -0.20;
    addBalancedOutline(greave, 0.012);
    // Beveled octagonal dark-iron siege kneecap!
    const kneeShield = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.12, 8), castIronMalletMat);
    kneeShield.rotation.x = Math.PI / 2;
    kneeShield.position.set(0, 0.02, 0.23);
    addBalancedOutline(kneeShield, 0.009);

    const boot = makeClawedBoot(side, darkAlloy, steelMat, 1.72);
    boot.position.set(0, -0.40, 0.06);
    kneePivot.add(greave, kneeShield, boot);
    leg.add(thigh, thighPlate, kneePivot);
    g.add(leg);
    limbs.push(leg);
    if (side === -1) kneeL = kneePivot;
    else kneeR = kneePivot;
  }

  // ARTICULATED LEFT SHIELD ARM — Gauntlet 100% BEHIND Shield Backplane + 6 Cookies PERFECTLY Aligned to Pan Texture!
  const armL = new THREE.Group();
  armL.position.set(-0.88, 0.92, 0.12);
  const upperL = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.38, 8, 12), armorMat);
  upperL.position.set(-0.04, -0.22, 0.10);
  upperL.rotation.x = -0.35;
  addBalancedOutline(upperL, 0.011);

  elbowL = new THREE.Group();
  elbowL.position.set(-0.06, -0.44, 0.22);
  elbowL.rotation.set(-0.88, 0.34, 0.0);
  const foreL = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.34, 8, 12), darkAlloy);
  foreL.position.set(0, -0.20, -0.02);
  addBalancedOutline(foreL, 0.010);
  const gauntletL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.20, 0.20), castIronMalletMat);
  gauntletL.position.set(0, -0.36, -0.04); // Cleanly tucked BEHIND the shield backplane!
  addBalancedOutline(gauntletL, 0.009);
  elbowL.add(foreL, gauntletL);

  const shieldHolder = new THREE.Group();
  shieldHolder.position.set(0.38, -0.34, 0.48); // +6cm further forward -> ZERO hand/spike poke-through!
  shieldHolder.rotation.set(0.88, -0.22, 0.0);

  const shieldMat = createStylizedMaterial({
    color: 0xffffff,
    map: getCookieSheetTex(),
    metalness: 0.54,
    roughness: 0.38,
    rimColor: 0x3ef5ff,
    rimStrength: 0.62,
  });
  const shield = new THREE.Mesh(new THREE.BoxGeometry(1.24, 1.48, 0.08), shieldMat);
  shield.name = 'brute_sheet_pan_shield';
  addBalancedOutline(shield, 0.013);

  const rimH = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, 1.28, 10), steelMat);
  rimH.rotation.z = Math.PI / 2;
  rimH.position.set(0, 0.74, 0.02);
  const rimBot = rimH.clone();
  rimBot.position.y = -0.74;
  const rimL = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, 1.50, 10), steelMat);
  rimL.position.set(-0.62, 0, 0.02);
  const rimR = rimL.clone();
  rimR.position.x = 0.62;
  const alienDeflectBar = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.08, 0.07), darkAlloy);
  alienDeflectBar.position.set(0, 0.58, 0.055);
  const alienDeflectGlow = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.036, 0.082), cyanGlow);
  alienDeflectGlow.position.set(0, 0.58, 0.062);

  // 6 3D Domed Chocolate-Chip Cookies aligned EXACTLY to getCookieSheetTex() UV centers:
  // tex X = 152/512 -> -0.252m, 360/512 -> +0.252m; tex Y = 118/512 -> +0.399m, 256/512 -> 0.0m, 394/512 -> -0.399m!
  const cookieMat = createStylizedMaterial({ color: 0xb26d2a, roughness: 0.80, rimColor: 0xffe0a6, rimStrength: 0.25 });
  const chipMat = createStylizedMaterial({ color: 0x2c170b, roughness: 0.62 });
  for (const [cx, cy] of [
    [-0.252, 0.399],
    [0.252, 0.399],
    [-0.252, 0.0],
    [0.252, 0.0],
    [-0.252, -0.399],
    [0.252, -0.399],
  ]) {
    const cookie = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 8), cookieMat);
    cookie.scale.set(1.0, 1.0, 0.24);
    cookie.position.set(cx, cy, 0.044);
    addBalancedOutline(cookie, 0.005, 0x3b200c);
    shield.add(cookie);
    for (const [dx, dy] of [
      [-0.048, 0.038],
      [0.048, 0.022],
      [-0.008, -0.048],
    ]) {
      const chip = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 5), chipMat);
      chip.position.set(cx + dx, cy + dy, 0.070);
      shield.add(chip);
    }
  }
  const rearStrut = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.14), darkAlloy);
  rearStrut.position.set(-0.14, 0, -0.11); // Cleanly centered behind pan, NEVER near front rim!
  shield.add(rimH, rimBot, rimL, rimR, alienDeflectBar, alienDeflectGlow, rearStrut);
  shieldHolder.add(shield);
  elbowL.add(shieldHolder);
  armL.add(upperL, elbowL);
  torsoPivot.add(armL);

  // ARTICULATED RIGHT CRUSHER ARM WIELDING NON-GLARE CAST-IRON MEAT-TENDERIZER MALLET!
  const armR = new THREE.Group();
  armR.position.set(0.88, 0.92, 0.06);
  const upperR = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.38, 8, 12), armorMat);
  upperR.position.set(0.06, -0.24, 0.08);
  upperR.rotation.set(-0.22, 0, 0.18);
  addBalancedOutline(upperR, 0.011);

  elbowR = new THREE.Group();
  elbowR.position.set(0.12, -0.46, 0.16);
  elbowR.rotation.set(-0.56, 0, 0.16);
  const foreR = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.38, 8, 12), darkAlloy);
  foreR.position.set(0, -0.22, 0);
  addBalancedOutline(foreR, 0.010);
  const fistR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.28), castIronMalletMat);
  fistR.position.set(0, -0.44, 0.04);
  addBalancedOutline(fistR, 0.009);

  const malletPivot = new THREE.Group();
  malletPivot.position.set(0.04, -0.46, 0.10);
  malletPivot.rotation.set(Math.PI * 0.56, 0, -0.22);
  const malletShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.048, 1.15, 10),
    createStylizedMaterial({ color: 0x704224, roughness: 0.62 })
  );
  malletShaft.position.set(0, 0.32, 0);
  addBalancedOutline(malletShaft, 0.007);
  const malletCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.14, 10), darkAlloy);
  malletCollar.position.set(0, 0.64, 0);

  // Beveled dark cast-iron tenderizer head + reinforcement straps (ZERO pure-white blowout!)
  const malletHead = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.58), castIronMalletMat);
  malletHead.position.set(0, 0.86, 0);
  addBalancedOutline(malletHead, 0.011);
  const headBand = new THREE.Mesh(new THREE.BoxGeometry(0.385, 0.385, 0.16), darkAlloy);
  headBand.position.set(0, 0.86, 0);
  for (const fz of [-0.33, 0.33]) {
    for (const tx of [-0.11, 0, 0.11]) {
      for (const ty of [-0.11, 0, 0.11]) {
        const stud = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.105, 4), darkAlloy);
        stud.rotation.x = fz > 0 ? Math.PI / 2 : -Math.PI / 2;
        stud.position.set(tx, 0.86 + ty, fz);
        addBalancedOutline(stud, 0.004);
        malletPivot.add(stud);
      }
    }
  }
  const telegraphGlow = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.045, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xff9224, transparent: true, opacity: 0.90 })
  );
  telegraphGlow.position.set(0, 0.86, 0);
  telegraphGlow.visible = false;
  malletPivot.add(malletShaft, malletCollar, malletHead, headBand, telegraphGlow);
  elbowR.add(foreR, fistR, malletPivot);
  armR.add(upperR, elbowR);
  torsoPivot.add(armR);

  const frostSplatters = buildFrostingSplatters(
    [
      [0.36, 0.88, 0.56, 0.18],
      [-0.36, 0.52, 0.54, 0.17],
      [0.88, 1.14, 0.18, 0.18],
      [-0.86, 1.12, 0.18, 0.16],
      [0.10, 1.56, 0.34, 0.15],
    ],
    torsoPivot
  );

  return {
    group: g,
    body,
    head,
    shield,
    torsoPivot,
    headPivot,
    limbs: [limbs[0], armL, limbs[1], armR],
    subLimbs: {
      kneeL,
      kneeR,
      elbowL,
      elbowR,
      weaponPivot: malletPivot,
      telegraphGlow,
      shieldArmPivot: armL,
      frostSplatters,
      exhaustFlames,
    },
    hitFlashMaterials: [armorMat, headSkin],
  };
}

// ============================================================================
// 5. VENT STALKER — Fused Mantis Gauntlet->Blade Socket, Draped Opaque Hooded Cowl & True Active-Camo Cloak!
// ============================================================================
export function createSculptedStalkerRig(): EnemyRig {
  const g = new THREE.Group();
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.12, 0);
  torsoPivot.rotation.x = 0.24;
  g.add(torsoPivot);

  const cloakMat = createStylizedMaterial({
    color: 0x261848,
    emissive: 0x321476,
    emissiveIntensity: 0.30,
    transparent: true,
    opacity: 0.98,
    side: THREE.DoubleSide,
    rimColor: 0x52f6ff,
    rimStrength: 0.92,
  });
  const carapaceMat = createStylizedMaterial({
    color: 0x353256,
    metalness: 0.58,
    roughness: 0.30,
    transparent: true,
    opacity: 0.98,
    rimColor: 0x52f6ff,
    rimStrength: 0.85,
  });
  const skullMat = createStylizedMaterial({
    color: 0xb6c6e8,
    emissive: 0x22325a,
    emissiveIntensity: 0.28,
    transparent: true,
    opacity: 0.98,
    roughness: 0.28,
    metalness: 0.34,
    rimColor: 0x52f6ff,
    rimStrength: 0.92,
  });
  const bladeMat = createStylizedMaterial({
    color: 0xffffff,
    map: getCleaverEnergyTex(),
    emissive: 0x34a8d8,
    emissiveIntensity: 0.62,
    transparent: true,
    opacity: 0.96,
    metalness: 0.62,
    roughness: 0.18,
    rimColor: 0xff62c8,
    rimStrength: 1.0,
  });
  const eyeGlow = new THREE.MeshBasicMaterial({ color: 0x52f6ff, transparent: true, opacity: 1.0 });
  const magentaGlow = new THREE.MeshBasicMaterial({ color: 0xff4fa8, transparent: true, opacity: 1.0 });

  const cloakMeshes: THREE.Mesh[] = [];
  const cloakOutlines: THREE.Object3D[] = [];
  const cloakCoreMats: THREE.MeshBasicMaterial[] = [eyeGlow, magentaGlow];

  const trackOutline = (mesh: THREE.Mesh, pad = 0.010, col: THREE.ColorRepresentation = 0x0c061c) => {
    cloakOutlines.push(addBalancedOutline(mesh, pad, col));
  };

  // 1. Hunched Predatory Armored Torso Core
  const bodyGeo = makeCenteredLathe(
    [
      [0.06, 0.0],
      [0.18, 0.24],
      [0.29, 0.56],
      [0.36, 0.82],
      [0.26, 0.98],
      [0.12, 1.04],
    ],
    18
  );
  bodyGeo.scale(1.12, 1.0, 0.78);
  bodyGeo.computeBoundingBox();
  const body = new THREE.Mesh(bodyGeo, carapaceMat);
  body.name = 'stalker_torso';
  body.position.set(0, 0.28, 0);
  trackOutline(body, 0.011);
  torsoPivot.add(body);
  cloakMeshes.push(body);

  // Tighter Draped Armored Shoulder Cowl (NO wide translucent UFO collar!)
  const mantleGeo = makeCenteredLathe(
    [
      [0.42, 0.0],
      [0.46, 0.14],
      [0.40, 0.30],
      [0.26, 0.42],
      [0.14, 0.48],
    ],
    22
  );
  mantleGeo.scale(1.14, 0.92, 0.82);
  const mantle = new THREE.Mesh(mantleGeo, cloakMat);
  mantle.position.set(0, 0.66, -0.02);
  trackOutline(mantle, 0.010);
  torsoPivot.add(mantle);
  cloakMeshes.push(mantle);

  const voidHeart = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 1), eyeGlow);
  voidHeart.position.set(0, 0.44, 0.24);
  const heartCage = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.024, 6, 16), carapaceMat);
  heartCage.position.set(0, 0.44, 0.24);
  torsoPivot.add(voidHeart, heartCage);
  cloakMeshes.push(heartCage);

  for (let r = 0; r < 4; r++) {
    for (const side of [-1, 1]) {
      const ribCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.56 - r * 0.13, -0.18),
        new THREE.Vector3(side * (0.37 - r * 0.04), 0.52 - r * 0.13, 0.02),
        new THREE.Vector3(side * (0.20 - r * 0.02), 0.48 - r * 0.13, 0.25),
      ]);
      const rib = new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 10, 0.022, 6, false), skullMat);
      torsoPivot.add(rib);
      cloakMeshes.push(rib);
    }
  }

  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const len = 0.86 + (i % 2) * 0.22;
    const tailShape = new THREE.Shape();
    tailShape.moveTo(-0.11, 0);
    tailShape.lineTo(0.11, 0);
    tailShape.quadraticCurveTo(0.08, -len * 0.6, 0.0, -len);
    tailShape.quadraticCurveTo(-0.09, -len * 0.55, -0.11, 0);
    const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.018, bevelEnabled: false });
    const tail = new THREE.Mesh(tailGeo, cloakMat);
    tail.position.set(Math.cos(a) * 0.25, 0.02, Math.sin(a) * 0.21);
    tail.rotation.set(0.18 + Math.sin(a) * 0.12, -a + Math.PI / 2, 0);
    trackOutline(tail, 0.006);
    torsoPivot.add(tail);
    cloakMeshes.push(tail);
  }

  // 2. Angular Hooded Vent-Grate Assassin Head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.96, 0.16);
  torsoPivot.add(headPivot);

  const hoodGeo = makeCenteredLathe(
    [
      [0.001, 0.0],
      [0.24, 0.10],
      [0.32, 0.30],
      [0.28, 0.54],
      [0.14, 0.72],
      [0.001, 0.78],
    ],
    14
  );
  hoodGeo.rotateX(-Math.PI * 0.22);
  hoodGeo.scale(1.0, 0.98, 1.18);
  const hood = new THREE.Mesh(hoodGeo, cloakMat);
  hood.position.set(0, 0.08, -0.10);
  trackOutline(hood, 0.010);
  headPivot.add(hood);
  cloakMeshes.push(hood);

  const maskGeo = new THREE.OctahedronGeometry(0.24, 1);
  maskGeo.scale(0.84, 1.24, 0.96);
  maskGeo.computeBoundingBox();
  const head = new THREE.Mesh(maskGeo, skullMat);
  head.name = 'stalker_mask_head';
  head.position.set(0, 0.02, 0.06);
  trackOutline(head, 0.010);
  headPivot.add(head);
  cloakMeshes.push(head);

  for (const side of [-1, 1]) {
    const eyeSlit = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.036, 0.04), eyeGlow);
    eyeSlit.position.set(side * 0.085, 0.06, 0.21);
    eyeSlit.rotation.z = side * 0.28;
    const subEye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.022, 0.04), magentaGlow);
    subEye.position.set(side * 0.10, -0.01, 0.21);
    subEye.rotation.z = side * 0.22;
    head.add(eyeSlit, subEye);
  }
  for (let s = 0; s < 3; s++) {
    const ventSlat = new THREE.Mesh(new THREE.BoxGeometry(0.16 - s * 0.03, 0.018, 0.04), carapaceMat);
    ventSlat.position.set(0, -0.09 - s * 0.04, 0.20 - s * 0.01);
    head.add(ventSlat);
  }

  // 3. FUSED MANTIS ARMS: Deltoid -> UpperArm -> Elbow -> Forearm -> Armored Gauntlet -> Razor-Tapered Mezzaluna Scythe!
  const scytheShape = new THREE.Shape();
  scytheShape.moveTo(0, 0);
  scytheShape.quadraticCurveTo(0.22, 0.32, 0.11, 0.78);
  scytheShape.quadraticCurveTo(0.05, 0.96, 0.0, 1.04);
  scytheShape.quadraticCurveTo(0.07, 0.48, -0.07, 0.02);
  scytheShape.closePath();
  const scytheGeo = new THREE.ExtrudeGeometry(scytheShape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelSize: 0.008,
    bevelThickness: 0.008,
    bevelSegments: 2,
  });
  scytheGeo.computeBoundingBox();
  const sbb = scytheGeo.boundingBox!;
  const sPos = scytheGeo.attributes.position;
  const sUv = scytheGeo.attributes.uv;
  for (let i = 0; i < sPos.count; i++) {
    sUv.setXY(
      i,
      (sPos.getX(i) - sbb.min.x) / Math.max(0.01, sbb.max.x - sbb.min.x),
      1 - (sPos.getY(i) - sbb.min.y) / Math.max(0.01, sbb.max.y - sbb.min.y)
    );
  }
  sUv.needsUpdate = true;

  const limbs: THREE.Object3D[] = [];
  let elbowL: THREE.Object3D | undefined;
  let elbowR: THREE.Object3D | undefined;
  const telegraphGlow = new THREE.Group();
  telegraphGlow.visible = false;
  torsoPivot.add(telegraphGlow);

  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.46, 0.70, 0.02);

    const deltoidSphere = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), carapaceMat);
    deltoidSphere.position.set(0, -0.02, 0);
    trackOutline(deltoidSphere, 0.008);
    const shBlade = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.30, 6), carapaceMat);
    shBlade.rotation.z = side * -0.58;
    shBlade.position.set(side * 0.05, 0.10, -0.02);
    trackOutline(shBlade, 0.008);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.068, 0.42, 10), carapaceMat);
    upper.position.set(side * 0.09, -0.19, 0.02);
    upper.rotation.z = side * 0.22;
    trackOutline(upper, 0.008);
    arm.add(deltoidSphere, shBlade, upper);
    cloakMeshes.push(deltoidSphere, shBlade, upper);

    // Elbow -> Forearm -> Sculpted Armored Wrist Gauntlet -> Physically Fused Blade Tang & Mezzaluna Scythe!
    const elbow = new THREE.Group();
    elbow.position.set(side * 0.14, -0.38, 0.04);
    elbow.rotation.x = -0.32;
    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), carapaceMat);
    const elbowSpur = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.22, 6), skullMat);
    elbowSpur.rotation.x = -Math.PI * 0.65;
    elbowSpur.position.set(0, -0.02, -0.10);

    // Forearm extends cleanly along +Z from z=0 to z=+0.38
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.40, 10), skullMat);
    fore.rotation.x = Math.PI / 2;
    fore.position.set(0, 0, 0.19);
    trackOutline(fore, 0.007);

    // Sculpted Armored Gauntlet Cuff + 3 Gripping Claws + Emitter Bolster right at z = +0.38!
    const gauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.066, 0.14, 10), carapaceMat);
    gauntlet.rotation.x = Math.PI / 2;
    gauntlet.position.set(0, 0, 0.39);
    trackOutline(gauntlet, 0.007);
    const emitterRing = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.016, 6, 14), eyeGlow);
    emitterRing.position.set(0, 0, 0.44);
    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.11, 5), skullMat);
      claw.rotation.x = Math.PI / 2;
      claw.position.set(c * 0.036, -0.04, 0.49);
      elbow.add(claw);
      cloakMeshes.push(claw);
    }

    // Mezzaluna Scythe Blade anchored DIRECTLY inside the gauntlet emitter bolster at (0, 0, 0.43)!
    const scythe = new THREE.Mesh(scytheGeo, bladeMat);
    scythe.rotation.set(Math.PI * 0.50, side * 0.14, 0);
    scythe.position.set(-0.018, 0.0, 0.43);
    trackOutline(scythe, 0.008);

    elbow.add(elbowJoint, elbowSpur, fore, gauntlet, emitterRing, scythe);
    cloakMeshes.push(elbowJoint, elbowSpur, fore, gauntlet, scythe);

    // Symmetric Outer-Blade Slash Energy Arcs (cleanly framing BOTH outer flanks — NEVER touching skull!)
    const slashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.72, 0.28, 0.38),
      new THREE.Vector3(side * 0.96, 0.66, 0.42),
      new THREE.Vector3(side * 0.80, 1.06, 0.36),
    ]);
    const arcStreak = new THREE.Mesh(
      new THREE.TubeGeometry(slashCurve, 14, 0.024, 6, false),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0x52f6ff : 0xff52b8 })
    );
    telegraphGlow.add(arcStreak);

    arm.add(elbow);
    torsoPivot.add(arm);
    limbs.push(arm);
    if (side === -1) elbowL = elbow;
    else elbowR = elbow;
  }

  const frostSplatters = buildFrostingSplatters(
    [
      [0.22, 0.72, 0.26, 0.14],
      [-0.24, 0.52, 0.26, 0.14],
      [0.0, 0.34, 0.28, 0.15],
      [-0.16, 0.88, 0.24, 0.14],
      [0.08, 1.06, 0.22, 0.13],
    ],
    torsoPivot
  );

  return {
    group: g,
    body,
    head,
    torsoPivot,
    headPivot,
    limbs,
    subLimbs: { elbowL, elbowR, telegraphGlow, cloakMeshes, cloakOutlines, cloakCoreMats, frostSplatters },
    hitFlashMaterials: [cloakMat, carapaceMat],
  };
}

// ============================================================================
// 6. GRAND OVERLORD GORDON-X9 — Articulated Cleaver Gauntlet, Sealed Waist, Recessed Snarl & Dorsal Reactor!
// ============================================================================
export function createSculptedBossGordonX9Rig(): EnemyRig {
  const g = new THREE.Group();

  const coatMat = createStylizedMaterial({
    color: 0xffffff,
    map: getGordonCoatTex(),
    metalness: 0.46,
    roughness: 0.32,
    rimColor: 0xebb952,
    rimStrength: 0.70,
  });
  const darkAlloy = createStylizedMaterial({
    color: 0x201f34,
    metalness: 0.72,
    roughness: 0.28,
    rimColor: 0x4ef8ff,
    rimStrength: 0.48,
  });
  const matteWaistCore = createStylizedMaterial({
    color: 0x161422,
    metalness: 0.22,
    roughness: 0.74,
    rimColor: 0x262236,
    rimStrength: 0.10,
  });
  const goldMat = createStylizedMaterial({
    color: 0xe6b646,
    metalness: 0.80,
    roughness: 0.24,
    rimColor: 0xfff2be,
    rimStrength: 0.52,
  });
  const crimsonMat = createStylizedMaterial({
    color: 0xb82442,
    metalness: 0.38,
    roughness: 0.30,
    rimColor: 0xffae2b,
    rimStrength: 0.44,
  });
  const steelMat = createStylizedMaterial({
    color: 0xd4e2f0,
    metalness: 0.80,
    roughness: 0.22,
    rimColor: 0x52f6ff,
    rimStrength: 0.42,
  });
  const faceMat = createStylizedMaterial({
    color: 0xffffff,
    map: getGordonFaceTex(),
    roughness: 0.38,
    metalness: 0.08,
    rimColor: 0x52f6ff,
    rimStrength: 0.55,
    sssColor: 0xff82bc,
    sssStrength: 0.34,
  });
  const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x4ef8ff });
  const magentaGlow = new THREE.MeshBasicMaterial({ color: 0xff44a2 });

  // Sealed Pelvis + Oversized Dark Matte Waist Joint Sphere (ZERO light wedge gap even under 22° lateral stagger tilt!)
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.84, 0.44, 18), darkAlloy);
  pelvis.position.set(0, 1.24, 0);
  addBalancedOutline(pelvis, 0.016);
  const waistSeal = new THREE.Mesh(new THREE.SphereGeometry(0.94, 16, 12), matteWaistCore);
  waistSeal.scale.set(1.08, 0.88, 0.92);
  waistSeal.position.set(0, 0.30, 0);
  const goldBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.98, 0.24, 18), goldMat);
  goldBelt.position.set(0, 0.08, 0);
  addBalancedOutline(goldBelt, 0.012);
  const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.30, 0.16), goldMat);
  beltBuckle.position.set(0, 0.08, 0.96);
  addBalancedOutline(beltBuckle, 0.010);
  pelvis.add(waistSeal, goldBelt, beltBuckle);
  g.add(pelvis);

  const apron = new THREE.Group();
  apron.position.set(0, 1.18, 0);
  for (const ang of [-1.25, -0.62, 0, 0.62, 1.25]) {
    const tasset = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.13), darkAlloy);
    tasset.position.set(Math.sin(ang) * 0.96, -0.34, Math.cos(ang) * 0.96);
    tasset.rotation.set(-0.14, ang, 0);
    addBalancedOutline(tasset, 0.011);
    const goldEdge = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.075, 0.14), goldMat);
    goldEdge.position.y = -0.33;
    tasset.add(goldEdge);
    apron.add(tasset);
  }
  const scabbard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.02, 0.38), darkAlloy);
  scabbard.position.set(-1.14, -0.30, 0.14);
  scabbard.rotation.z = 0.24;
  addBalancedOutline(scabbard, 0.011);
  apron.add(scabbard);
  g.add(apron);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.32, 0);
  g.add(torsoPivot);

  // Dark matte under-hem skirt seal inside torsoPivot keeps waist 100% light-tight during deep lateral stagger!
  const coatSkirtSeal = new THREE.Mesh(new THREE.CylinderGeometry(0.90, 0.92, 0.34, 18), matteWaistCore);
  coatSkirtSeal.scale.set(1.04, 1.0, 0.84);
  coatSkirtSeal.position.set(0, -0.06, 0);
  torsoPivot.add(coatSkirtSeal);

  const coatGeo = makeCenteredLathe(
    [
      [0.86, 0.0],
      [0.92, 0.44],
      [1.16, 1.08],
      [1.36, 1.68],
      [1.24, 2.02],
      [0.76, 2.20],
    ],
    24
  );
  coatGeo.scale(1.06, 1.0, 0.82);
  coatGeo.computeBoundingBox();
  const body = new THREE.Mesh(coatGeo, coatMat);
  body.name = 'boss_coat_torso';
  body.position.set(0, 1.06, 0);
  addBalancedOutline(body, 0.018);
  torsoPivot.add(body);

  // Dorsal Culinary Power-Pack + Twin Cyan/Magenta Heat-Sink Fins (rich rear 3/4 silhouette!)
  const backPack = new THREE.Group();
  backPack.position.set(0, 1.24, -0.96);
  const backCore = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.12, 0.38), darkAlloy);
  addBalancedOutline(backCore, 0.014);
  const backGoldRim = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 0.42), goldMat);
  backGoldRim.position.y = 0.54;
  backPack.add(backCore, backGoldRim);
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 0.28), goldMat);
    fin.position.set(side * 0.42, 0.04, -0.14);
    const ventBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.08), side < 0 ? cyanGlow : magentaGlow);
    ventBar.position.set(side * 0.22, 0.04, -0.22);
    backPack.add(fin, ventBar);
  }
  torsoPivot.add(backPack);

  // Open-Front Executive Chef High Collar + Rear-Only Gold Piping Arc (leaves snarling jaw & teeth 100% UNOBSTRUCTED!)
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.86, 0.34, 20, 1, false, -Math.PI * 0.72, Math.PI * 1.44), crimsonMat);
  collar.rotation.y = Math.PI;
  collar.position.set(0, 2.12, -0.02);
  addBalancedOutline(collar, 0.012);
  const collarRimPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const ang = Math.PI * 0.28 + t * (Math.PI * 1.44); // Sweeps around -Z rear arc ONLY (open front V-notch!)
    collarRimPts.push(new THREE.Vector3(Math.sin(ang) * 0.79, 2.28, Math.cos(ang) * 0.79 - 0.02));
  }
  const collarGoldRim = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(collarRimPts), 22, 0.054, 8, false),
    goldMat
  );
  torsoPivot.add(collar, collarGoldRim);

  for (const side of [-1, 1]) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.14), coatMat);
    lapel.position.set(side * 0.44, 1.92, 0.90);
    lapel.rotation.set(-0.18, side * 0.24, side * -0.34);
    addBalancedOutline(lapel, 0.009);
    const lapelTrim = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.58, 0.16), goldMat);
    lapelTrim.position.set(-side * 0.15, 0, 0.01);
    lapel.add(lapelTrim);
    torsoPivot.add(lapel);
  }
  for (let row = 0; row < 4; row++) {
    for (const bx of [-0.48, 0.48]) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.096, 0.06, 12), goldMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(bx, 1.66 - row * 0.38, 0.96 - row * 0.04);
      addBalancedOutline(btn, 0.007);
      torsoPivot.add(btn);
    }
  }

  const reactorGroup = new THREE.Group();
  reactorGroup.position.set(0, 1.32, 1.02);
  const rBezel = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.085, 10, 24), darkAlloy);
  addBalancedOutline(rBezel, 0.011);
  const rMagRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.050, 8, 22), magentaGlow);
  rMagRing.position.z = 0.04;
  const rCore = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.09, 20), cyanGlow);
  rCore.rotation.x = Math.PI / 2;
  rCore.position.z = 0.03;
  reactorGroup.add(rBezel, rMagRing, rCore);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 6;
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.14), steelMat);
    clamp.position.set(Math.cos(a) * 0.44, Math.sin(a) * 0.44, 0.04);
    clamp.rotation.z = a + Math.PI / 2;
    reactorGroup.add(clamp);
  }
  torsoPivot.add(reactorGroup);

  // Unmistakable Phase 2/3 Overheat Cyber-Alloy Rib Rings & Vertical Jacket Seam Conduits!
  const innerChest = new THREE.Group();
  innerChest.name = 'boss_inner_chest';
  innerChest.position.set(0, 1.08, 0);
  innerChest.visible = false;
  for (let r = 0; r < 3; r++) {
    const ribRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.20 - r * 0.09, 0.054, 8, 22),
      r % 2 === 0 ? cyanGlow : magentaGlow
    );
    ribRing.rotation.x = Math.PI / 2;
    ribRing.scale.set(1.06, 0.84, 1.0);
    ribRing.position.set(0, 0.58 - r * 0.34, 0.05);
    innerChest.add(ribRing);
  }
  for (const side of [-1, 1]) {
    const cond = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.34, 0.28, 1.06),
          new THREE.Vector3(side * 0.84, 0.62, 0.84),
          new THREE.Vector3(side * 1.24, 0.92, 0.24),
        ]),
        10,
        0.056,
        8,
        false
      ),
      magentaGlow
    );
    const seamGlow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.48, 0.06), cyanGlow);
    seamGlow.position.set(side * 0.56, 0.18, 0.94);
    const node = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), cyanGlow);
    node.position.set(side * 0.84, 0.62, 0.84);
    innerChest.add(cond, seamGlow, node);
  }
  torsoPivot.add(innerChest);

  for (const side of [-1, 1]) {
    const pld = makeClosedPauldron(side, 0.64, goldMat, crimsonMat, goldMat, 3);
    pld.position.set(side * 1.48, 1.82, 0.0);
    torsoPivot.add(pld);
  }

  // Sculpted Snarling Critic Head + Recessed Mouth Cavity + Wider Horns Clear of Toque Halo!
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 2.56, 0.12);
  torsoPivot.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.40, 0.34, 14), faceMat);
  neck.position.set(0, -0.34, -0.02);
  headPivot.add(neck);

  const headGeo = makeCenteredLathe(
    [
      [0.001, 0.0],
      [0.36, 0.08],
      [0.54, 0.26],
      [0.62, 0.56],
      [0.58, 0.88],
      [0.42, 1.10],
      [0.001, 1.18],
    ],
    22
  );
  headGeo.scale(1.04, 1.0, 0.98);
  headGeo.computeBoundingBox();
  const head = new THREE.Mesh(headGeo, faceMat);
  head.name = 'boss_head';
  head.position.set(0, 0.04, 0);
  addBalancedOutline(head, 0.015);
  headPivot.add(head);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 6), faceMat);
  nose.rotation.x = Math.PI * 0.44;
  nose.position.set(0, -0.04, 0.60);
  head.add(nose);

  // Upper Lip Ridge framing recessed snarling mouth cavity (NO sticker teeth!)
  const upperLip = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 16, Math.PI), faceMat);
  upperLip.position.set(0, -0.20, 0.50);
  head.add(upperLip);

  for (const side of [-1, 1]) {
    const eyeSocket = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), darkAlloy);
    eyeSocket.scale.set(1.1, 0.8, 0.5);
    eyeSocket.position.set(side * 0.23, 0.09, 0.53);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), cyanGlow);
    eye.position.set(side * 0.23, 0.09, 0.57);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), new THREE.MeshBasicMaterial({ color: 0x0b0816 }));
    pupil.position.set(side * 0.22, 0.09, 0.67);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.095, 0.14), darkAlloy);
    brow.position.set(side * 0.23, 0.24, 0.58);
    brow.rotation.z = side * 0.36;
    addBalancedOutline(brow, 0.007);

    // Prominent pointed alien ears + beefy tapered bull horns clearing toqueHalo cleanly (matching gordon_x9_rig_sheet.png!)
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 6), faceMat);
    ear.rotation.z = side * -1.16;
    ear.position.set(side * 0.68, 0.06, -0.02);
    addBalancedOutline(ear, 0.008);
    const hornBase = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.135, 0.40, 10), darkAlloy);
    hornBase.position.set(side * 0.66, 0.44, 0.02);
    hornBase.rotation.z = side * -1.10;
    addBalancedOutline(hornBase, 0.010);
    const hornTip = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.56, 10), darkAlloy);
    hornTip.position.set(side * 0.90, 0.76, 0.10);
    hornTip.rotation.set(0.18, 0, side * -0.18);
    addBalancedOutline(hornTip, 0.010);
    const hornRing = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.032, 6, 12), goldMat);
    hornRing.position.set(side * 0.62, 0.42, 0.02);
    hornRing.rotation.y = Math.PI / 2;
    head.add(eyeSocket, eye, pupil, brow, ear, hornBase, hornTip, hornRing);
  }

  const monocleRim = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.034, 8, 20), goldMat);
  monocleRim.position.set(-0.23, 0.09, 0.64);
  const monocleGlass = new THREE.Mesh(
    new THREE.CircleGeometry(0.175, 18),
    new THREE.MeshBasicMaterial({ color: 0x3ef5ff, transparent: true, opacity: 0.68, side: THREE.DoubleSide })
  );
  monocleGlass.position.set(-0.23, 0.09, 0.65);
  const micCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.42, 0.08, 0.54),
    new THREE.Vector3(-0.48, -0.18, 0.52),
    new THREE.Vector3(-0.24, -0.34, 0.62),
  ]);
  const micArm = new THREE.Mesh(new THREE.TubeGeometry(micCurve, 8, 0.022, 6, false), darkAlloy);
  head.add(monocleRim, monocleGlass, micArm);

  // Recessed Articulated Snarling Lower Jaw with Inset Fangs!
  const jaw = new THREE.Group();
  jaw.name = 'boss_jaw';
  jaw.position.set(0, -0.28, 0.22);
  const jawPlate = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 0.36), faceMat);
  jawPlate.position.set(0, -0.07, 0.12);
  addBalancedOutline(jawPlate, 0.009);
  const mouthDark = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.16), new THREE.MeshBasicMaterial({ color: 0x240610 }));
  mouthDark.position.set(0, 0.03, 0.24);
  const toothMat = new THREE.MeshBasicMaterial({ color: 0xfff6de });
  for (let t = -2; t <= 2; t++) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.09, 6), toothMat);
    tooth.position.set(t * 0.088, 0.06, 0.30);
    jaw.add(tooth);
  }
  jaw.add(jawPlate, mouthDark);
  head.add(jaw);

  const holoToqueMat = createStylizedMaterial({
    color: 0xffffff,
    map: getHoloToqueTex(),
    emissive: 0x1ca8c8,
    emissiveIntensity: 0.44,
    transparent: true,
    opacity: 0.84,
    rimColor: 0xa6fbff,
    rimStrength: 0.85,
  });
  const toqueGeo = makeCenteredLathe(
    [
      [0.48, 0.0],
      [0.52, 0.30],
      [0.64, 0.62],
      [0.72, 0.96],
      [0.68, 1.18],
      [0.44, 1.28],
      [0.001, 1.30],
    ],
    36
  );
  const tp = toqueGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i);
    const y = tp.getY(i);
    const z = tp.getZ(i);
    const ang = Math.atan2(z, x);
    const puffEnv = THREE.MathUtils.clamp((y + 0.50) / 1.0, 0, 1);
    const flute = 1 + Math.sin(ang * 12) * 0.075 * puffEnv;
    tp.setX(i, x * flute);
    tp.setZ(i, z * flute);
  }
  toqueGeo.computeVertexNormals();
  toqueGeo.computeBoundingBox();
  const toque = new THREE.Mesh(toqueGeo, holoToqueMat);
  toque.name = 'boss_holo_toque';
  toque.position.set(0, 1.32, -0.02);
  addBalancedOutline(toque, 0.012, 0x126688);
  const toqueHalo = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.036, 8, 28), cyanGlow);
  toqueHalo.rotation.x = Math.PI / 2;
  toqueHalo.position.set(0, 0.78, -0.02);
  head.add(toque, toqueHalo);

  // Massive Wide-Stanced Cyber-Armored Legs + Dual Hydraulic Arms (with Articulated Cyber-Gauntlet Gripping Cleaver!)
  const limbs: THREE.Object3D[] = [];
  let kneeL: THREE.Object3D | undefined;
  let kneeR: THREE.Object3D | undefined;
  let elbowL: THREE.Object3D | undefined;
  let elbowR: THREE.Object3D | undefined;
  let weaponSpinner: THREE.Object3D | undefined;
  let telegraphGlow: THREE.Object3D | undefined;

  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.62, 1.14, 0);
    leg.rotation.z = side * 0.05;
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.30, 0.56, 16), darkAlloy);
    thigh.position.y = -0.26;
    addBalancedOutline(thigh, 0.015);
    const thighGold = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.18), coatMat);
    thighGold.position.set(side * 0.08, -0.26, 0.24);
    addBalancedOutline(thighGold, 0.010);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.56, 0);
    const kneeGreave = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.24), goldMat);
    kneeGreave.position.set(0, 0.02, 0.26);
    addBalancedOutline(kneeGreave, 0.011);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, 0.46, 16), darkAlloy);
    shin.position.y = -0.24;
    addBalancedOutline(shin, 0.014);
    const shinBand = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.05, 8, 18), goldMat);
    shinBand.rotation.x = Math.PI / 2;
    shinBand.position.y = -0.36;
    const boot = makeClawedBoot(side, darkAlloy, goldMat, 2.05);
    boot.position.set(0, -0.46, 0.08);

    kneePivot.add(kneeGreave, shin, shinBand, boot);
    leg.add(thigh, thighGold, kneePivot);
    g.add(leg);
    limbs.push(leg);
    if (side === -1) kneeL = kneePivot;
    else kneeR = kneePivot;

    const arm = new THREE.Group();
    arm.position.set(side * 1.54, 1.58, 0.08);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.50, 8, 14), coatMat);
    upper.position.set(0, -0.32, 0.06);
    upper.rotation.x = -0.22;
    addBalancedOutline(upper, 0.014);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.64, 0.16);
    elbow.rotation.x = -0.68;
    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), goldMat);
    const gauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.23, 0.60, 14), darkAlloy);
    gauntlet.position.set(0, -0.32, 0);
    addBalancedOutline(gauntlet, 0.014);
    const cuffTrim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.052, 8, 16), goldMat);
    cuffTrim.rotation.x = Math.PI / 2;
    cuffTrim.position.y = -0.06;
    const cuffBot = cuffTrim.clone();
    cuffBot.position.y = -0.56;
    elbow.add(elbowJoint, gauntlet, cuffTrim, cuffBot);

    if (side === 1) {
      const mixerGroup = new THREE.Group();
      mixerGroup.position.set(0, -0.66, 0.24);
      mixerGroup.rotation.x = Math.PI * 0.44;

      const emitterHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.68, 16), darkAlloy);
      emitterHousing.rotation.x = Math.PI / 2;
      emitterHousing.position.set(0, 0, 0.34);
      addBalancedOutline(emitterHousing, 0.014);
      const goldBand = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 18), goldMat);
      goldBand.rotation.x = Math.PI / 2;
      goldBand.position.set(0, 0, 0.44);
      const plasmaRing = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.042, 8, 20), magentaGlow);
      plasmaRing.position.set(0, 0, 0.24);
      const noseHub = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.25, 0.18, 16), steelMat);
      noseHub.rotation.x = Math.PI / 2;
      noseHub.position.set(0, 0, 0.78);

      weaponSpinner = new THREE.Group();
      weaponSpinner.position.set(0, 0, 1.20);
      const whiskCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), cyanGlow);
      weaponSpinner.add(whiskCore);
      for (let w = 0; w < 4; w++) {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.032, 8, 22), cyanGlow);
        loop.scale.set(0.84, 1.32, 0.84);
        loop.rotation.x = Math.PI / 2;
        loop.rotation.z = (w / 4) * Math.PI;
        weaponSpinner.add(loop);
      }

      telegraphGlow = new THREE.Group();
      telegraphGlow.visible = false;
      const vortexRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.048, 8, 24), cyanGlow);
      vortexRing1.position.set(0, 0, 1.24);
      const vortexRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.042, 8, 20), magentaGlow);
      vortexRing2.position.set(0, 0, 1.38);
      telegraphGlow.add(vortexRing1, vortexRing2);

      mixerGroup.add(emitterHousing, goldBand, plasmaRing, noseHub, weaponSpinner, telegraphGlow);
      elbow.add(mixerGroup);
    } else {
      // ARTICULATED HEAVY CYBER-GAUNTLET HAND (palm, gold knuckle bar, 4 wrapped armored fingers & thumb gripping Cleaver!)
      const handGroup = new THREE.Group();
      handGroup.position.set(0, -0.66, 0.08);
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.24), darkAlloy);
      addBalancedOutline(palm, 0.010);
      const knuckleBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.12), goldMat);
      knuckleBar.position.set(0, -0.04, 0.12);
      handGroup.add(palm, knuckleBar);
      for (let f = 0; f < 4; f++) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.16, 4, 6), darkAlloy);
        finger.rotation.x = Math.PI * 0.44;
        finger.position.set(-0.09 + f * 0.06, -0.11, 0.14);
        handGroup.add(finger);
      }
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.14, 4, 6), goldMat);
      thumb.rotation.set(0.3, 0, -0.75);
      thumb.position.set(0.14, -0.02, 0.10);
      handGroup.add(thumb);
      elbow.add(handGroup);

      // Iconic Iridescent Cyan-to-Magenta Plasma Butcher's Cleaver cleanly gripped by cyber-gauntlet (ZERO forearm clipping!)
      const cleaverGroup = new THREE.Group();
      cleaverGroup.position.set(-0.04, -0.72, 0.22);
      cleaverGroup.rotation.set(Math.PI * 0.44, -0.34, -0.28);

      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.62), darkAlloy);
      handle.position.set(0, 0.10, 0.06);
      addBalancedOutline(handle, 0.009);
      for (const rz of [-0.14, 0.06, 0.24]) {
        const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.16, 8), goldMat);
        rivet.rotation.z = Math.PI / 2;
        rivet.position.set(0, 0.10, rz);
        cleaverGroup.add(rivet);
      }
      const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.30, 0.14), goldMat);
      bolster.position.set(0, 0.06, 0.38);

      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(0, 0);
      bladeShape.lineTo(1.78, 0.06);
      bladeShape.lineTo(1.86, 0.88);
      bladeShape.lineTo(0, 0.78);
      bladeShape.closePath();
      const holePath = new THREE.Path();
      holePath.absarc(1.58, 0.66, 0.10, 0, Math.PI * 2, false);
      bladeShape.holes.push(holePath);

      const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
        depth: 0.075,
        bevelEnabled: true,
        bevelSize: 0.022,
        bevelThickness: 0.022,
        bevelSegments: 2,
      });
      bladeGeo.computeBoundingBox();
      const bbb = bladeGeo.boundingBox!;
      const bPos = bladeGeo.attributes.position;
      const bUv = bladeGeo.attributes.uv;
      const bw = Math.max(0.001, bbb.max.x - bbb.min.x);
      const bh = Math.max(0.001, bbb.max.y - bbb.min.y);
      for (let i = 0; i < bPos.count; i++) {
        bUv.setXY(i, (bPos.getX(i) - bbb.min.x) / bw, 1 - (bPos.getY(i) - bbb.min.y) / bh);
      }
      bUv.needsUpdate = true;

      const bladeMat = createStylizedMaterial({
        color: 0xffffff,
        map: getCleaverEnergyTex(),
        emissive: 0x26486c,
        emissiveIntensity: 0.36,
        metalness: 0.56,
        roughness: 0.16,
        rimColor: 0xff52b8,
        rimStrength: 0.95,
      });
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.rotation.y = Math.PI / 2;
      blade.position.set(-0.038, -0.44, 2.18);
      addBalancedOutline(blade, 0.012);

      const edgeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.09, 1.84), magentaGlow);
      edgeStrip.position.set(0, -0.46, 1.26);

      cleaverGroup.add(handle, bolster, blade, edgeStrip);
      elbow.add(cleaverGroup);
    }

    arm.add(upper, elbow);
    torsoPivot.add(arm);
    limbs.push(arm);
    if (side === -1) elbowL = elbow;
    else elbowR = elbow;
  }

  // Prominent Multi-Clump Pink Frosting Splatters across dark-plum coat, gold pauldrons & monocle!
  const frostSplatters = buildFrostingSplatters(
    [
      [0.64, 1.48, 1.02, 0.31],
      [-0.60, 1.00, 1.00, 0.30],
      [0.06, 0.72, 1.08, 0.28],
      [1.48, 2.02, 0.28, 0.29],
      [-1.46, 1.98, 0.28, 0.28],
      [-0.28, 2.66, 0.72, 0.21],
    ],
    torsoPivot
  );

  return {
    group: g,
    body,
    head,
    innerChest,
    jaw,
    apron,
    torsoPivot,
    headPivot,
    limbs,
    subLimbs: { kneeL, kneeR, elbowL, elbowR, weaponSpinner, telegraphGlow, toqueHalo, frostSplatters },
    hitFlashMaterials: [coatMat, faceMat],
  };
}
