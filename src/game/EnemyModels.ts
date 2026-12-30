import * as THREE from 'three';
import { createStylizedMaterial, getSharedInkOutlineMaterial } from '../engine/SpiderVerseShader';
import { LAYER_SKIP_NORMAL, assignRenderLayers, optimizeRigidBone } from '../engine/SceneOptimizer';
import {
  getBruteArmorTex,
  getBruteMalletTex,
  getCleaverEnergyTex,
  getCookieSheetTex,
  getCupcakeLinerTex,
  getGordonCoatTex,
  getGordonCyberTex,
  getGordonFaceTex,
  getHoloToqueTex,
  getQuiltedOvenMittTex,
  getScavengerApronTex,
  getScavengerSkinTex,
  getSkitterCarapaceTex,
  getStalkerChitinTex,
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
  phase1Armor?: THREE.Object3D;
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
    rig.subLimbs.phase1Armor,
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
      phase1Armor: remap(template.subLimbs.phase1Armor),
    },
    hitFlashMaterials: template.hitFlashMaterials.map((m) => (matCloneMap.get(m) ?? m) as THREE.MeshStandardMaterial),
  };
}

function makeCenteredLathe(pts: [number, number][], segs = 20): THREE.LatheGeometry {
  const v2 = pts.map(([r, y]) => new THREE.Vector2(r, y));
  // phiStart = Math.PI puts UV seam cleanly on -Z back & u=0.5 (center x=256 of 512px textures) DEAD-CENTER on +Z front!
  const geo = new THREE.LatheGeometry(v2, segs, Math.PI, Math.PI * 2);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const cy = (bb.min.y + bb.max.y) * 0.5;
  geo.translate(0, -cy, 0);
  geo.computeBoundingBox();
  return geo;
}

/**
 * Smoothly tapered organic horn, claw, spine, or talon along a CatmullRomCurve3.
 * Eliminates uniform-radius "bent pipe" horns and straight-stick claws!
 */
function makeTaperedCurveGeo(
  pts: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  tubularSegs = 14,
  radialSegs = 8
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const p = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = Math.max(0.002, THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.85)));
    for (let j = 0; j <= radialSegs; j++) {
      const ang = (j / radialSegs) * Math.PI * 2;
      const sin = Math.sin(ang);
      const cos = -Math.cos(ang);
      v.copy(p)
        .addScaledVector(N, cos * r)
        .addScaledVector(B, sin * r);
      positions.push(v.x, v.y, v.z);
      uvs.push(j / radialSegs, t);
    }
  }
  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  return geo;
}

/**
 * Heavy bolted armored siege/overlord sabaton combat boot (matches gordon_x9_rig_sheet.png right bottom!).
 */
function makeArmoredSabatonBoot(
  bootMat: THREE.Material,
  trimMat: THREE.Material,
  scale = 1.0
): THREE.Group {
  const g = new THREE.Group();
  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.24 * scale, 0.065 * scale, 0.36 * scale), bootMat);
  sole.position.set(0, -0.055 * scale, 0.05 * scale);
  addBalancedOutline(sole, 0.008 * scale);

  const toeCapGeo = makeCenteredLathe(
    [
      [0.001, 0.0],
      [0.115 * scale, 0.04 * scale],
      [0.125 * scale, 0.16 * scale],
      [0.11 * scale, 0.28 * scale],
      [0.001, 0.31 * scale],
    ],
    14
  );
  toeCapGeo.rotateX(Math.PI / 2);
  toeCapGeo.scale(1.04, 0.68, 1.0);
  const toeCap = new THREE.Mesh(toeCapGeo, bootMat);
  toeCap.position.set(0, -0.005 * scale, 0.07 * scale);
  addBalancedOutline(toeCap, 0.008 * scale);

  const toeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.22 * scale, 0.05 * scale, 0.11 * scale), trimMat);
  toeTrim.position.set(0, -0.025 * scale, 0.20 * scale);
  addBalancedOutline(toeTrim, 0.005 * scale);

  const ankleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.115 * scale, 0.132 * scale, 0.12 * scale, 12), trimMat);
  ankleCollar.position.set(0, 0.06 * scale, -0.02 * scale);
  addBalancedOutline(ankleCollar, 0.006 * scale);

  g.add(sole, toeCap, toeTrim, ankleCollar);
  return g;
}

/**
 * True teardrop kitchen balloon wire whisk (matches alien_scavenger_rig_sheet.png — ZERO spirograph atoms!).
 */
function makeBalloonWhiskMesh(steelMat: THREE.Material, darkMat: THREE.Material): THREE.Group {
  const wg = new THREE.Group();
  const handleGeo = makeCenteredLathe(
    [
      [0.016, 0.0],
      [0.028, 0.05],
      [0.026, 0.24],
      [0.019, 0.30],
    ],
    12
  );
  handleGeo.rotateX(Math.PI / 2);
  const handle = new THREE.Mesh(handleGeo, steelMat);
  handle.position.z = 0.08;
  addBalancedOutline(handle, 0.005);
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.021, 0.04, 10), darkMat);
  ferrule.rotation.x = Math.PI / 2;
  ferrule.position.z = 0.23;
  const hangLoop = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.004, 6, 10), steelMat);
  hangLoop.position.z = -0.08;
  wg.add(handle, ferrule, hangLoop);

  // 6 true teardrop balloon wire loops converging smoothly into the ferrule!
  for (let w = 0; w < 6; w++) {
    const ang = (w / 6) * Math.PI;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const pts = [
      new THREE.Vector3(ca * 0.010, sa * 0.010, 0.23),
      new THREE.Vector3(ca * 0.072, sa * 0.072, 0.34),
      new THREE.Vector3(ca * 0.098, sa * 0.098, 0.48),
      new THREE.Vector3(0, 0, 0.56),
      new THREE.Vector3(-ca * 0.098, -sa * 0.098, 0.48),
      new THREE.Vector3(-ca * 0.072, -sa * 0.072, 0.34),
      new THREE.Vector3(-ca * 0.010, -sa * 0.010, 0.23),
    ];
    const wire = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.0058, 5, false), steelMat);
    wg.add(wire);
  }
  return wg;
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

  const lowerRim = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.94, radius * 0.095, 8, 18), trimMat);
  lowerRim.rotation.x = Math.PI / 2;
  lowerRim.position.set(0, -radius * 0.16, 0);
  shell.add(lowerRim);
  pld.add(shell);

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
    metalness: 0.22,
    roughness: 0.56,
    rimColor: 0x64f6ff,
    rimStrength: 0.52,
    sssColor: 0x6dff4c,
    sssStrength: 0.16,
  });
  const darkChitin = createStylizedMaterial({
    color: 0x2c1b4e,
    metalness: 0.26,
    roughness: 0.62,
    rimColor: 0x8eff66,
    rimStrength: 0.42,
  });
  const acidSacMat = createStylizedMaterial({
    color: 0x76f452,
    emissive: 0x228426,
    emissiveIntensity: 0.52,
    roughness: 0.36,
    metalness: 0.04,
    rimColor: 0xd8ff96,
    rimStrength: 0.68,
  });
  const headCarapaceMat = createStylizedMaterial({
    color: 0xffffff,
    map: getSkitterCarapaceTex(),
    roughness: 0.54,
    metalness: 0.20,
    rimColor: 0x64f6ff,
    rimStrength: 0.52,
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
    const scuteR = 0.34 - r * 0.052;
    const scute = new THREE.Mesh(
      new THREE.SphereGeometry(scuteR, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.44),
      darkChitin
    );
    scute.scale.set(1.06, 0.72, 0.58);
    scute.position.set(0, 0.07 - r * 0.014, 0.16 - r * 0.14);
    addBalancedOutline(scute, 0.006);
    abdGroup.add(scute);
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

  const eyeGlintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const [ex, ey, ez, r] of [
    [-0.125, 0.045, 0.21, 0.058],
    [0.125, 0.045, 0.21, 0.058],
    [0, 0.11, 0.23, 0.068],
    [-0.21, 0.015, 0.14, 0.040],
    [0.21, 0.015, 0.14, 0.040],
  ]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 1.14, 0.020, 7, 14), darkChitin);
    rim.position.set(ex, ey, ez - 0.012);
    rim.lookAt(ex * 2, ey * 2, ez + 0.5);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), glowEyeMat);
    eye.position.set(ex, ey, ez);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(r * 0.26, 6, 6), eyeGlintMat);
    glint.position.set(ex + r * 0.28, ey + r * 0.30, ez + r * 0.86);
    head.add(rim, eye, glint);
  }

  // Sculpted chitin brow overhang framing the 5 glowing eyes
  const eyeBrow = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.34), darkChitin);
  eyeBrow.scale.set(1.16, 0.58, 0.92);
  eyeBrow.position.set(0, 0.14, 0.08);
  eyeBrow.rotation.x = 0.22;
  head.add(eyeBrow);

  const makeMandible = (side: number): THREE.Group => {
    const mp = new THREE.Group();
    mp.position.set(side * 0.16, -0.06, 0.16);
    // Curved inward-sweeping serrated arachnid pincer mandible (NO straight forward pipes!)
    const pincerGeo = makeTaperedCurveGeo(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.16, -0.02, 0.12),
        new THREE.Vector3(side * 0.13, -0.03, 0.27),
        new THREE.Vector3(side * 0.015, -0.02, 0.34),
      ],
      0.044,
      0.008,
      14,
      8
    );
    const pincer = new THREE.Mesh(pincerGeo, darkChitin);
    addBalancedOutline(pincer, 0.006);
    const fangTip = new THREE.Mesh(
      makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.12, -0.025, 0.25),
          new THREE.Vector3(side * 0.04, -0.02, 0.33),
          new THREE.Vector3(-side * 0.02, -0.015, 0.36),
        ],
        0.026,
        0.005,
        8,
        6
      ),
      acidSacMat
    );
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.065, 6), acidSacMat);
    tooth.position.set(side * 0.10, -0.02, 0.19);
    tooth.rotation.z = side * Math.PI * 0.48;
    mp.add(pincer, fangTip, tooth);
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

  // Jaunty 24-Flute Pink Paper Cupcake Liner Hat seated cleanly on dome with Pink Buttercream Swirl
  const hat = new THREE.Group();
  hat.position.set(0.03, 0.25, -0.02);
  hat.rotation.set(-0.08, 0.14, -0.22);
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

  // 6 Radially-Splayed Articulated Arachnid Spider Legs (wide +48° / 0° / -52° fan -> ZERO parallel vertical fork curtain!)
  const limbs: THREE.Object3D[] = [];
  const legZOffsets = [0.24, -0.02, -0.28];
  const legYawSplay = [0.84, 0.02, -0.92];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const legPivot = new THREE.Group();
      legPivot.position.set(side * 0.34, 0.04, legZOffsets[i]);
      legPivot.rotation.y = side * -legYawSplay[i];

      const femurGeo = makeTaperedCurveGeo(
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(side * 0.22, 0.24, 0),
          new THREE.Vector3(side * 0.42, 0.32, 0),
        ],
        0.058,
        0.044,
        10,
        8
      );
      const femur = new THREE.Mesh(femurGeo, chitinMat);
      addBalancedOutline(femur, 0.007);

      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 8), darkChitin);
      knee.position.set(side * 0.42, 0.32, 0);
      const kneeGlow = new THREE.Mesh(new THREE.SphereGeometry(0.030, 8, 8), acidSacMat);
      kneeGlow.position.set(side * 0.44, 0.34, 0.03);

      // Sharply tapered spider tibia -> needle-tip tarsus splayed cleanly outward to the floor!
      const tibiaGeo = makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.42, 0.32, 0),
          new THREE.Vector3(side * 0.64, 0.02, 0),
          new THREE.Vector3(side * 0.72, -0.58, 0),
        ],
        0.048,
        0.014,
        12,
        8
      );
      const tibia = new THREE.Mesh(tibiaGeo, darkChitin);
      addBalancedOutline(tibia, 0.006);

      const clawTip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.10, 6), clawMat);
      clawTip.rotation.z = Math.PI;
      clawTip.position.set(side * 0.72, -0.59, 0);

      // Small sharp chitinous leg barbs along outer spider tibia
      const barb1 = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.095, 5), darkChitin);
      barb1.position.set(side * 0.61, 0.08, 0);
      barb1.rotation.z = side * -1.25;
      const barb2 = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.075, 5), darkChitin);
      barb2.position.set(side * 0.68, -0.18, 0);
      barb2.rotation.z = side * -1.35;

      legPivot.add(femur, knee, kneeGlow, tibia, clawTip, barb1, barb2);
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
    metalness: 0.22,
    roughness: 0.58,
    rimColor: 0x52f6ff,
    rimStrength: 0.44,
  });
  const underSuit = createStylizedMaterial({
    color: 0x20293a,
    metalness: 0.20,
    roughness: 0.68,
    rimColor: 0x56c8e8,
    rimStrength: 0.28,
  });
  const steelMat = createStylizedMaterial({
    color: 0xc2d2e0,
    metalness: 0.52,
    roughness: 0.42,
    rimColor: 0xffffff,
    rimStrength: 0.30,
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
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.285, 0.085, 16), underSuit);
  belt.position.set(0, 0.09, 0);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.055), steelMat);
  buckle.position.set(0, 0.09, 0.27);
  addBalancedOutline(buckle, 0.005);
  const codpiece = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.045, 0.20, 6), armorMat);
  codpiece.scale.set(1.0, 1.0, 0.72);
  codpiece.position.set(0, -0.02, 0.21);
  addBalancedOutline(codpiece, 0.007);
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

  // Sleek V-Tapered Tactical Chestplate (exact alien_trooper_rig_sheet.png — angular sculpted pectoral armor, ZERO balloon spheres!)
  const torsoGeo = makeCenteredLathe(
    [
      [0.21, 0.0],
      [0.24, 0.16],
      [0.32, 0.38],
      [0.39, 0.58],
      [0.35, 0.72],
      [0.21, 0.79],
    ],
    20
  );
  torsoGeo.scale(1.06, 1.0, 0.74);
  torsoGeo.computeBoundingBox();
  const body = new THREE.Mesh(torsoGeo, underSuit);
  body.name = 'trooper_torso_armor';
  body.position.set(0, 0.40, 0);
  addBalancedOutline(body, 0.011);
  torsoPivot.add(body);

  // Form-Fitting Contoured Teal Chest Cuirass wrapping snugly around torso (exact alien_trooper_rig_sheet.png — ZERO flat slab!)
  const cuirassGeo = makeCenteredLathe(
    [
      [0.24, 0.0],
      [0.31, 0.14],
      [0.38, 0.34],
      [0.36, 0.48],
      [0.24, 0.54],
    ],
    22
  );
  cuirassGeo.scale(1.06, 1.0, 0.80);
  const chestPlate = new THREE.Mesh(cuirassGeo, armorMat);
  chestPlate.position.set(0, 0.54, 0.02);
  addBalancedOutline(chestPlate, 0.009);
  torsoPivot.add(chestPlate);

  // Sculpted Curved Left & Right Pectoral Armor Flanges + Angled Buckled Shoulder Straps
  for (const side of [-1, 1]) {
    const pecWing = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), armorMat);
    pecWing.scale.set(1.06, 0.92, 0.62);
    pecWing.position.set(side * 0.16, 0.58, 0.21);
    pecWing.rotation.set(-0.08, side * 0.30, side * -0.14);
    addBalancedOutline(pecWing, 0.007);

    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.26, 0.09), underSuit);
    strap.position.set(side * 0.20, 0.72, 0.15);
    strap.rotation.set(0.38, 0, side * -0.16);
    addBalancedOutline(strap, 0.005);
    const buckleClip = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.056, 0.108), steelMat);
    buckleClip.position.set(side * 0.20, 0.68, 0.20);
    buckleClip.rotation.set(0.38, 0, side * -0.16);

    const flankStrap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.068, 0.26), armorMat);
    flankStrap.position.set(side * 0.33, 0.33, 0.04);
    flankStrap.rotation.z = side * 0.20;
    torsoPivot.add(pecWing, strap, buckleClip, flankStrap);
  }
  for (let i = 0; i < 3; i++) {
    const abBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24 - i * 0.014, 0.23 - i * 0.014, 0.072, 16, 1, false, -Math.PI * 0.44, Math.PI * 0.88),
      underSuit
    );
    abBand.scale.set(1.06, 1.0, 0.86);
    abBand.position.set(0, 0.26 - i * 0.085, 0.05);
    addBalancedOutline(abBand, 0.006);
    torsoPivot.add(abBand);
  }

  const reactorRing = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.028, 8, 18), underSuit);
  reactorRing.position.set(0, 0.56, 0.31);
  const reactorCore = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.038, 16), visorCyan);
  reactorCore.rotation.x = Math.PI / 2;
  reactorCore.position.set(0, 0.56, 0.32);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.215, 0.12, 16), underSuit);
  collar.position.set(0, 0.80, 0.01);
  addBalancedOutline(collar, 0.007);
  const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.026, 8, 18), armorMat);
  collarTrim.rotation.x = Math.PI / 2;
  collarTrim.position.set(0, 0.84, 0.01);
  torsoPivot.add(reactorRing, reactorCore, collar, collarTrim);

  // Weathered Metallic Teal Twin-Tank Cryo Backpack + Smooth CatmullRom Loop & Right Feed Hose (exact alien_trooper_rig_sheet.png!)
  const pack = new THREE.Group();
  pack.position.set(0, 0.44, -0.32);
  const packFrame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.14), underSuit);
  addBalancedOutline(packFrame, 0.009);
  pack.add(packFrame);
  const tankMat = createStylizedMaterial({
    color: 0x358c96,
    metalness: 0.54,
    roughness: 0.34,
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
  const topBridgeHose = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.14, 0.33, -0.10),
        new THREE.Vector3(-0.08, 0.47, -0.10),
        new THREE.Vector3(0.08, 0.47, -0.10),
        new THREE.Vector3(0.14, 0.33, -0.10),
      ]),
      18,
      0.024,
      8,
      false
    ),
    visorCyan
  );
  const sideFeedHose = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.14, 0.28, -0.10),
        new THREE.Vector3(0.36, 0.18, -0.12),
        new THREE.Vector3(0.42, -0.06, -0.06),
        new THREE.Vector3(0.30, -0.24, 0.08),
      ]),
      18,
      0.022,
      8,
      false
    ),
    visorCyan
  );
  pack.add(topBridgeHose, sideFeedHose);
  torsoPivot.add(pack);

  // Sleek Cupped Deltoid Pauldrons with Thick Beveled Trim & Bold Chunky Armored Cones (exact alien_trooper_rig_sheet.png!)
  for (const side of [-1, 1]) {
    const pld = new THREE.Group();
    pld.position.set(side * 0.41, 0.65, 0.0);
    const bellGeo = new THREE.SphereGeometry(0.185, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
    bellGeo.scale(1.04, 0.88, 1.06);
    const bell = new THREE.Mesh(bellGeo, armorMat);
    bell.rotation.z = side * -0.58;
    addBalancedOutline(bell, 0.009);
    const bellRim = new THREE.Mesh(new THREE.TorusGeometry(0.182, 0.028, 8, 18), underSuit);
    bellRim.rotation.x = Math.PI / 2;
    bellRim.position.set(0, -0.015, 0);
    bell.add(bellRim);
    pld.add(bell);
    for (let s = 0; s < 4; s++) {
      const t = s / 3 - 0.5;
      const isCenter = s === 1 || s === 2;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(isCenter ? 0.044 : 0.036, isCenter ? 0.19 : 0.145, 8), steelMat);
      sp.position.set(side * (0.06 + Math.abs(t) * 0.06), 0.16 - Math.abs(t) * 0.05, t * 0.22);
      sp.rotation.set(t * 0.42, 0, side * (-0.30 - Math.abs(t) * 0.34));
      addBalancedOutline(sp, 0.005);
      const collarRing = new THREE.Mesh(new THREE.TorusGeometry(isCenter ? 0.042 : 0.034, 0.010, 6, 10), underSuit);
      collarRing.rotation.x = Math.PI / 2;
      collarRing.position.y = -0.06;
      sp.add(collarRing);
      pld.add(sp);
    }
    torsoPivot.add(pld);
  }

  // Exact Bible Swept-Back Elongated Xenomorph-Style Gas-Mask Helmet (smooth rear dome, ZERO UV pinch, FLUSH recessed 3-eye visor!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.96, 0.06);
  torsoPivot.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.135, 0.22, 12), underSuit);
  neck.position.set(0, -0.14, -0.02);
  headPivot.add(neck);

  // Vertex-sculpted swept-back sleek alien cranium (ZERO pole pinch at rear, sleek tapered rear crest!)
  const craniumGeo = new THREE.SphereGeometry(0.22, 22, 18, -Math.PI * 0.5);
  const cp = craniumGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    let x = cp.getX(i);
    let y = cp.getY(i);
    let z = cp.getZ(i);
    if (z < 0) {
      // Elongate smooth swept-back Xenomorph cranium rear
      const bt = -z / 0.22;
      z *= 1.85;
      y += bt * 0.11;
      x *= 1.0 - bt * 0.28;
    } else {
      // Sleek forward brow & tapered face mask contour
      const ft = z / 0.22;
      x *= 1.0 - ft * 0.16;
      if (y < 0) z *= 1.08;
    }
    cp.setXYZ(i, x * 0.92, y * 0.96, z);
  }
  craniumGeo.computeVertexNormals();
  craniumGeo.computeBoundingBox();
  const head = new THREE.Mesh(craniumGeo, armorMat);
  head.name = 'trooper_head_helmet';
  head.position.set(0, 0.08, -0.04);
  addBalancedOutline(head, 0.010);
  headPivot.add(head);

  const faceMask = new THREE.Mesh(new THREE.SphereGeometry(0.185, 14, 12), underSuit);
  faceMask.scale.set(0.88, 1.02, 0.92);
  faceMask.position.set(0, -0.05, 0.12);
  const browHood = new THREE.Mesh(new THREE.SphereGeometry(0.20, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.44), armorMat);
  browHood.scale.set(0.96, 0.72, 1.08);
  browHood.position.set(0, 0.07, 0.07);
  browHood.rotation.x = 0.22;
  head.add(faceMask, browHood);

  for (const side of [-1, 1]) {
    const earDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.036, 12), steelMat);
    earDisc.rotation.z = Math.PI / 2;
    earDisc.position.set(side * 0.185, -0.03, 0.02);
    addBalancedOutline(earDisc, 0.005);
    head.add(earDisc);
  }

  // 3 Flush Recessed Cyan-Core / Orange-Rimmed Almond Lenses seated cleanly ON the dark recessed faceMask (all 3 crisp & legible, zero protrusion past helmet!)
  for (const [ex, ey, ez, r, rotY, rotZ] of [
    [-0.084, -0.012, 0.274, 0.046, -0.34, 0.24],
    [0.084, -0.012, 0.274, 0.046, 0.34, -0.24],
    [0, 0.088, 0.282, 0.042, 0, 0],
  ]) {
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(ex, ey, ez);
    eyeGrp.rotation.set(0, rotY, rotZ);
    const socket = new THREE.Mesh(new THREE.TorusGeometry(r * 1.12, 0.016, 6, 14), underSuit);
    socket.scale.set(1.16, 0.80, 0.70);
    const amberRim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.86, 0.013, 6, 14), visorAmber);
    amberRim.scale.set(1.12, 0.78, 0.65);
    amberRim.position.z = 0.006;
    const cyanLens = new THREE.Mesh(new THREE.SphereGeometry(r * 0.70, 10, 8), visorCyan);
    cyanLens.scale.set(1.10, 0.76, 0.45);
    cyanLens.position.z = 0.010;
    eyeGrp.add(socket, amberRim, cyanLens);
    head.add(eyeGrp);
  }

  // Sculpted Angled Cylindrical Respirator Snout + Corrugated Breathing Hose plugging cleanly into chest collar!
  const snoutBase = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.082, 0.14, 14), armorMat);
  snoutBase.rotation.x = Math.PI * 0.44;
  snoutBase.position.set(0, -0.14, 0.24);
  addBalancedOutline(snoutBase, 0.007);
  const snoutNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.054, 0.06, 12), underSuit);
  snoutNozzle.rotation.x = Math.PI * 0.44;
  snoutNozzle.position.set(0, -0.16, 0.30);
  head.add(snoutBase, snoutNozzle);

  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, -0.10, 0.24),
    new THREE.Vector3(0.08, -0.21, 0.30),
    new THREE.Vector3(0.17, -0.24, 0.21),
    new THREE.Vector3(0.17, -0.18, 0.07),
    new THREE.Vector3(0.10, -0.14, -0.02),
  ]);
  const hoseMesh = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 18, 0.026, 8, false), armorMat);
  addBalancedOutline(hoseMesh, 0.006);
  headPivot.add(hoseMesh);
  for (let h = 1; h <= 7; h++) {
    const pt = hoseCurve.getPoint(h / 8);
    const tangent = hoseCurve.getTangent(h / 8);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 5, 10), underSuit);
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
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.112, 0.28, 8, 12), underSuit);
    thigh.position.y = -0.20;
    addBalancedOutline(thigh, 0.009);
    // Curved wrap-around partial-cylinder armored thigh shell (NO flat plank!)
    const thighShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132, 0.112, 0.31, 12, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
      armorMat
    );
    thighShell.rotation.y = side * 0.24;
    thighShell.position.set(side * 0.015, -0.20, 0.015);
    addBalancedOutline(thighShell, 0.006);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.40, 0);
    // 3D Domed Beveled Silver Kneepad with Rivets (NO flat octagonal disc!)
    const kneeDome = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), steelMat);
    kneeDome.scale.set(0.96, 1.12, 0.62);
    kneeDome.position.set(0, 0.0, 0.095);
    addBalancedOutline(kneeDome, 0.007);
    const kneeTrim = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.014, 6, 14), underSuit);
    kneeTrim.position.set(0, 0.0, 0.092);

    const shinGeo = makeCenteredLathe(
      [
        [0.092, 0.0],
        [0.118, 0.14],
        [0.105, 0.32],
      ],
      12
    );
    const shin = new THREE.Mesh(shinGeo, armorMat);
    shin.position.set(0, -0.20, 0);
    addBalancedOutline(shin, 0.008);

    const boot = makeClawedBoot(side, underSuit, steelMat, 1.18);
    boot.position.set(0, -0.37, 0.02);
    kneePivot.add(kneeDome, kneeTrim, shin, boot);
    leg.add(thigh, thighShell, kneePivot);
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
      // Dedicated Alien Cryo-Plasma Carbine carried cleanly at low-ready so glowing cyan chest core is 100% visible & left mitt meets foregrip!
      weaponPivot = new THREE.Group();
      weaponPivot.position.set(-0.08, -0.28, 0.14);
      weaponPivot.rotation.set(Math.PI * 0.34, -0.26, 0);

      const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.48), underSuit);
      receiver.position.set(0, 0.02, 0.24);
      addBalancedOutline(receiver, 0.008);
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.055, 0.42), armorMat);
      topRail.position.set(0, 0.10, 0.26);
      addBalancedOutline(topRail, 0.006);
      const cryoCell = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.20, 10), visorCyan);
      cryoCell.rotation.x = Math.PI / 2;
      cryoCell.position.set(0.062, 0.02, 0.26);
      const grip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.036, 0.16, 10),
        underSuit
      );
      grip.position.set(0, -0.07, 0.06);
      grip.rotation.x = -0.25;
      const foregrip = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.18, 10), armorMat);
      foregrip.rotation.x = Math.PI / 2;
      foregrip.position.set(0, -0.02, 0.48);
      const barrelOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.044, 0.34, 12), steelMat);
      barrelOuter.rotation.x = Math.PI / 2;
      barrelOuter.position.set(0, 0.03, 0.60);
      addBalancedOutline(barrelOuter, 0.006);

      weaponSpinner = new THREE.Group();
      weaponSpinner.position.set(0, 0.03, 0.78);
      const muzzleCore = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.10, 10), visorCyan);
      muzzleCore.rotation.x = Math.PI / 2;
      weaponSpinner.add(muzzleCore);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        const prong = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.14), steelMat);
        prong.position.set(Math.cos(a) * 0.042, Math.sin(a) * 0.042, 0.04);
        weaponSpinner.add(prong);
      }

      telegraphGlow = new THREE.Group();
      telegraphGlow.visible = false;
      const chargeRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.020, 8, 20),
        new THREE.MeshBasicMaterial({ color: 0x9eff52 })
      );
      chargeRing.position.set(0, 0.03, 0.84);
      const aimLaser = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 3.6, 8),
        new THREE.MeshBasicMaterial({ color: 0x8eff52, transparent: true, opacity: 0.72 })
      );
      aimLaser.rotation.x = Math.PI / 2;
      aimLaser.position.set(0, 0.03, 2.65);
      telegraphGlow.add(chargeRing, aimLaser);

      weaponPivot.add(receiver, topRail, cryoCell, grip, foregrip, barrelOuter, weaponSpinner, telegraphGlow);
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
  _apronTex?: THREE.Texture
): EnemyRig {
  const g = new THREE.Group();

  const skinMat = createStylizedMaterial({
    color: 0xffffff,
    map: getScavengerSkinTex(),
    roughness: 0.80,
    metalness: 0.0,
    rimColor: 0x9ab872,
    rimStrength: 0.24,
    sssColor: 0x8ea668,
    sssStrength: 0.18,
  });
  const pelvisSkinMat = createStylizedMaterial({
    color: 0x747e60,
    roughness: 0.82,
    metalness: 0.0,
    rimColor: 0x7a8c62,
    rimStrength: 0.14,
  });
  const apronMat = createStylizedMaterial({
    color: 0xffffff,
    map: getScavengerApronTex(),
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
    rimColor: 0xfff3d6,
    rimStrength: 0.18,
  });
  const hatMat = createStylizedMaterial({
    color: 0xf0ece0,
    roughness: 0.82,
    metalness: 0.0,
    rimColor: 0xffffff,
    rimStrength: 0.22,
  });
  const steelMat = createStylizedMaterial({ color: 0xc2d2e0, metalness: 0.56, roughness: 0.36 });
  const woodMat = createStylizedMaterial({ color: 0xb67638, roughness: 0.64, rimColor: 0xffd27d, rimStrength: 0.20 });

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

  // Draped Tattered Flour-Stained Apron with Jagged Torn Hem + 2 Fluttering Side Hip Waist-Tie Ribbons (alien_scavenger_rig_sheet.png!)
  const skirtGeo = new THREE.CylinderGeometry(0.19, 0.31, 0.58, 26, 6, true, -Math.PI * 0.44, Math.PI * 0.88);
  const sp = skirtGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i);
    const y = sp.getY(i);
    const z = sp.getZ(i);
    const ang = Math.atan2(x, z);
    const drapeFactor = THREE.MathUtils.clamp((0.29 - y) / 0.58, 0, 1);
    const fold = Math.sin(ang * 5.0) * 0.020 * drapeFactor;
    sp.setZ(i, z + fold);
    if (y < -0.18) {
      // Jagged ragged tears along bottom hem
      const jag = Math.sin(ang * 7.0) * 0.042 + Math.cos(ang * 13.0) * 0.026;
      sp.setY(i, y + jag);
    }
  }
  skirtGeo.computeVertexNormals();
  skirtGeo.computeBoundingBox();
  const apronSkirt = new THREE.Mesh(skirtGeo, apronMat);
  apronSkirt.position.set(0, -0.30, 0.048);
  apronSkirt.rotation.x = -0.14;
  addBalancedOutline(apronSkirt, 0.006);

  // Two Fluttering Side Hip Waist-Tie Ribbons visible cleanly from front 3/4 view (exact alien_scavenger_rig_sheet.png!)
  for (const side of [-1, 1]) {
    const tieCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.17, 0.0, 0.02),
      new THREE.Vector3(side * 0.28, -0.09, -0.04),
      new THREE.Vector3(side * 0.34, -0.26, -0.06),
      new THREE.Vector3(side * 0.29, -0.44, -0.02),
    ]);
    const tie = new THREE.Mesh(new THREE.TubeGeometry(tieCurve, 12, 0.016, 6, false), apronMat);
    addBalancedOutline(tie, 0.004);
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

  // Emaciated Organic Sculpted Ribcage Torso (visible collarbones + sunken chest + protruding horizontal ribs!)
  const torsoGeo = makeCenteredLathe(
    [
      [0.11, 0.0],
      [0.095, 0.16],
      [0.175, 0.36],
      [0.235, 0.56],
      [0.220, 0.67],
      [0.095, 0.73],
    ],
    26
  );
  torsoGeo.scale(1.06, 1.04, 0.66);
  const tp = torsoGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i);
    const y = tp.getY(i);
    const z = tp.getZ(i);
    if (z > 0.01 && y > -0.10 && y < 0.24) {
      const ribWave = Math.sin((y + 0.10) * 52) * 0.018 * Math.min(1, Math.abs(x) * 6.0);
      const sternumDip = Math.exp(-x * x * 140) * -0.020;
      tp.setZ(i, z + ribWave + sternumDip);
    }
  }
  torsoGeo.computeVertexNormals();
  torsoGeo.computeBoundingBox();
  const body = new THREE.Mesh(torsoGeo, skinMat);
  body.name = 'scavenger_torso';
  body.position.set(0, 0.36, 0);
  addBalancedOutline(body, 0.009);
  torsoPivot.add(body);

  // Sculpted gaunt collarbones sweeping smoothly into deltoids (NO weird horizontal dots!)
  for (const side of [-1, 1]) {
    const clav = new THREE.Mesh(
      makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.02, 0.64, 0.11),
          new THREE.Vector3(side * 0.12, 0.65, 0.10),
          new THREE.Vector3(side * 0.21, 0.63, 0.04),
        ],
        0.015,
        0.020,
        8,
        6
      ),
      skinMat
    );
    torsoPivot.add(clav);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.86, 0.10);
  torsoPivot.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.092, 0.24, 10), skinMat);
  neck.rotation.x = 0.24;
  neck.position.set(0, -0.10, -0.04);
  headPivot.add(neck);

  // Pear-Shaped Screaming Alien Skull with Sunken Hollow Cheekbones & Narrow Tapered Jaw (alien_scavenger_rig_sheet.png!)
  const headGeo = makeCenteredLathe(
    [
      [0.001, 0.0],
      [0.095, 0.06],
      [0.125, 0.20],
      [0.245, 0.38],
      [0.248, 0.50],
      [0.175, 0.62],
      [0.001, 0.66],
    ],
    22
  );
  headGeo.scale(0.94, 1.04, 0.92);
  const hp = headGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const x = hp.getX(i);
    const y = hp.getY(i);
    const z = hp.getZ(i);
    // Hollow out sunken cheekbones below the side eyes
    if (y > -0.14 && y < 0.02 && Math.abs(x) > 0.07) {
      hp.setX(i, x * 0.86);
    }
    if (z > 0.05 && y < -0.05) {
      hp.setZ(i, z * 0.92);
    }
  }
  headGeo.computeVertexNormals();
  headGeo.computeBoundingBox();
  const head = new THREE.Mesh(headGeo, skinMat);
  head.name = 'scavenger_head';
  head.position.set(0, 0.08, 0);
  addBalancedOutline(head, 0.009);
  headPivot.add(head);

  // Twin sunken slit nostrils between eyes and screaming mouth
  for (const nx of [-0.024, 0.024]) {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), new THREE.MeshBasicMaterial({ color: 0x24281c }));
    nostril.scale.set(0.65, 1.5, 0.5);
    nostril.position.set(nx, -0.01, 0.175);
    head.add(nostril);
  }

  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xf7f4e4 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0b0b12 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const socketMat = createStylizedMaterial({ color: 0x4b533e, roughness: 0.80 });
  for (const [ex, ey, ez, er] of [
    [-0.135, 0.075, 0.155, 0.086],
    [0.135, 0.068, 0.155, 0.078],
    [0, 0.195, 0.165, 0.072],
  ]) {
    const socket = new THREE.Mesh(new THREE.TorusGeometry(er * 1.02, 0.024, 8, 16), socketMat);
    socket.position.set(ex, ey, ez + 0.015);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(er, 12, 10), scleraMat);
    eye.scale.set(1.0, 1.0, 0.82);
    eye.position.set(ex, ey, ez + 0.025);
    addBalancedOutline(eye, 0.004);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(er * 0.24, 8, 8), pupilMat);
    pupil.position.set(0, 0, er * 0.78);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(er * 0.11, 6, 6), glintMat);
    glint.position.set(er * 0.15, er * 0.19, er * 0.80);
    eye.add(pupil, glint);
    head.add(socket, eye);
  }

  // Recessed Screaming Hinged Jaw with Upper & Lower Teeth Rows + Arched Tongue (alien_scavenger_rig_sheet.png!)
  const jaw = new THREE.Group();
  jaw.name = 'scavenger_jaw';
  jaw.position.set(0, -0.10, 0.06);
  jaw.rotation.x = 0.24;
  const mouthHole = new THREE.Mesh(
    new THREE.SphereGeometry(0.078, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0x2c0812 })
  );
  mouthHole.scale.set(0.92, 1.32, 0.58);
  mouthHole.position.set(0, -0.02, 0.10);
  const chinLip = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.020, 8, 16, Math.PI), skinMat);
  chinLip.rotation.z = Math.PI;
  chinLip.position.set(0, -0.055, 0.125);
  const tongue = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 8, 6),
    createStylizedMaterial({ color: 0xd45270, roughness: 0.45 })
  );
  tongue.scale.set(1.0, 0.52, 1.0);
  tongue.position.set(0, -0.072, 0.115);
  const toothMat = new THREE.MeshBasicMaterial({ color: 0xfbf4dc });
  for (const tx of [-0.036, -0.012, 0.012, 0.036]) {
    const loTooth = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.024, 0.014), toothMat);
    loTooth.position.set(tx, -0.088, 0.132);
    const hiTooth = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.022, 0.014), toothMat);
    hiTooth.position.set(tx, 0.052, 0.132);
    jaw.add(loTooth, hiTooth);
  }
  jaw.add(mouthHole, chinLip, tongue);
  head.add(jaw);

  // Compact Jauntily-Tilted Puffy Multi-Lobed White Baker's Toque (exact alien_scavenger_rig_sheet.png proportion!)
  const hat = new THREE.Group();
  hat.name = 'scavenger_chef_hat';
  hat.position.set(0.05, 0.34, -0.01);
  hat.rotation.set(-0.08, 0, -0.32);
  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.138, 0.11, 18), hatMat);
  hatBand.position.y = 0.06;
  addBalancedOutline(hatBand, 0.007);
  const toqueGeo = makeCenteredLathe(
    [
      [0.142, 0.0],
      [0.215, 0.08],
      [0.235, 0.18],
      [0.175, 0.25],
      [0.001, 0.27],
    ],
    28
  );
  const hPos = toqueGeo.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    const x = hPos.getX(i);
    const y = hPos.getY(i);
    const z = hPos.getZ(i);
    const puff = THREE.MathUtils.clamp((y + 0.09) / 0.22, 0, 1);
    const ang = Math.atan2(z, x);
    const flute = 1 + Math.sin(ang * 5) * 0.12 * puff;
    hPos.setX(i, x * flute);
    hPos.setZ(i, z * flute);
  }
  toqueGeo.computeVertexNormals();
  toqueGeo.computeBoundingBox();
  const toqueMesh = new THREE.Mesh(toqueGeo, hatMat);
  toqueMesh.position.y = 0.21;
  addBalancedOutline(toqueMesh, 0.008);
  hat.add(hatBand, toqueMesh);
  headPivot.add(hat);

  const limbs: THREE.Object3D[] = [];
  let kneeL: THREE.Object3D | undefined;
  let kneeR: THREE.Object3D | undefined;
  let elbowL: THREE.Object3D | undefined;
  let elbowR: THREE.Object3D | undefined;
  let weaponPivot: THREE.Object3D | undefined;
  let telegraphGlow: THREE.Object3D | undefined;

  for (const side of [-1, 1]) {
    // Slightly splayed hunched bent-knee gremlin stance with knobby knees & tapered calves!
    const leg = new THREE.Group();
    leg.position.set(side * 0.17, 0.76, 0);
    leg.rotation.set(-0.34, side * -0.14, side * 0.10);
    const hipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.070, 8, 8), skinMat);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.048, 0.38, 10), skinMat);
    thigh.position.y = -0.18;
    addBalancedOutline(thigh, 0.007);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.38, 0);
    kneePivot.rotation.x = 0.52;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 8), skinMat);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.036, 0.36, 10), skinMat);
    shin.position.y = -0.18;
    addBalancedOutline(shin, 0.007);

    const footGroup = new THREE.Group();
    footGroup.position.set(0, -0.36, 0.04);
    footGroup.rotation.x = -0.18;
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

    // Seamless Organic Tapered Alien Arms with Rounded Deltoid & Elbow Joints (ZERO detached pipe seams!)
    const arm = new THREE.Group();
    arm.position.set(side * 0.22, 0.62, 0.02);
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), skinMat);
    deltoid.scale.set(1.0, 1.15, 0.92);
    addBalancedOutline(deltoid, 0.006);
    const upperGeo = makeTaperedCurveGeo(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.02, -0.15, -0.01),
        new THREE.Vector3(side * 0.01, -0.30, 0.01),
      ],
      0.048,
      0.036,
      10,
      8
    );
    const upper = new THREE.Mesh(upperGeo, skinMat);
    addBalancedOutline(upper, 0.006);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(side * 0.01, -0.30, 0.01);
    elbowPivot.rotation.x = -0.78;
    const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat);
    addBalancedOutline(elbowBall, 0.005);
    const forearmGeo = makeTaperedCurveGeo(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -0.14, 0.02),
        new THREE.Vector3(0, -0.28, 0.02),
      ],
      0.040,
      0.028,
      10,
      8
    );
    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    addBalancedOutline(forearm, 0.006);
    elbowPivot.add(elbowBall, forearm);

    if (side === -1) {
      const mitt = makeOvenMittMesh(true, side);
      mitt.scale.setScalar(0.86);
      mitt.position.set(0, -0.28, 0.05);
      mitt.rotation.x = Math.PI * 0.45;
      elbowPivot.add(mitt);
    } else {
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), skinMat);
      palm.position.set(0.04, -0.28, 0.03);
      addBalancedOutline(palm, 0.005);
      elbowPivot.add(palm);
      for (let f = -1.5; f <= 1.5; f += 1) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.09, 4, 6), skinMat);
        finger.position.set(0.04 + f * 0.022, -0.30, 0.08);
        finger.rotation.x = Math.PI * 0.42;
        addBalancedOutline(finger, 0.004);
        elbowPivot.add(finger);
      }

      // Weapon held cleanly OUTWARD & ANGLED so full teardrop balloon whisk profile reads clearly off the apron!
      weaponPivot = new THREE.Group();
      weaponPivot.position.set(0.06, -0.29, 0.07);
      weaponPivot.rotation.set(-0.36, 0.42, -0.48);
      let telPosZ = 0.48;
      if (propType === 'whisk') {
        const whisk = makeBalloonWhiskMesh(steelMat, pelvisSkinMat);
        weaponPivot.add(whisk);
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
    metalness: 0.28,
    roughness: 0.58,
    rimColor: 0xff6cb4,
    rimStrength: 0.44,
  });
  const darkAlloy = createStylizedMaterial({
    color: 0x222638,
    metalness: 0.34,
    roughness: 0.56,
    rimColor: 0x3ef5ff,
    rimStrength: 0.32,
  });
  const matteWaistCore = createStylizedMaterial({
    color: 0x1a1c2a,
    metalness: 0.20,
    roughness: 0.78,
    rimColor: 0x262a3c,
    rimStrength: 0.10,
  });
  const steelMat = createStylizedMaterial({
    color: 0x9aa8b8,
    metalness: 0.46,
    roughness: 0.48,
    rimColor: 0xe6f2ff,
    rimStrength: 0.24,
  });
  // Textured dark cast-iron meat-tenderizer mallet head (waffle-tooth texture + comic ink facets — ZERO flat white cube!)
  const castIronMalletMat = createStylizedMaterial({
    color: 0xffffff,
    map: getBruteMalletTex(),
    metalness: 0.38,
    roughness: 0.54,
    rimColor: 0x8eb0d2,
    rimStrength: 0.28,
  });
  const headSkin = createStylizedMaterial({
    color: 0xffffff,
    map: getGordonFaceTex(),
    roughness: 0.64,
    metalness: 0.04,
    rimColor: 0xffb84d,
    rimStrength: 0.44,
  });
  const ventGlow = new THREE.MeshBasicMaterial({ color: 0xff7a1e });
  const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x3ef5ff });

  // Towering Juggernaut Pelvis (y = 1.24m -> +32% longer armored legs!) + Matte Waist Seal
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 0.54, 0.36, 16), darkAlloy);
  pelvis.position.set(0, 1.24, 0);
  addBalancedOutline(pelvis, 0.013);
  const waistSeal = new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 12), matteWaistCore);
  waistSeal.scale.set(1.04, 0.72, 0.88);
  waistSeal.position.set(0, 0.16, 0);
  pelvis.add(waistSeal);
  g.add(pelvis);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.34, 0);
  g.add(torsoPivot);

  // Broad Hunched Inverted-Trapezoid Heavy Siege Chestplate + Armored Gorget Collar (NO trash-can barrel!)
  const bodyGeo = makeCenteredLathe(
    [
      [0.48, 0.0],
      [0.58, 0.28],
      [0.80, 0.72],
      [0.88, 1.06],
      [0.72, 1.30],
      [0.38, 1.40],
    ],
    18
  );
  bodyGeo.scale(1.10, 1.0, 0.84);
  bodyGeo.computeBoundingBox();
  const body = new THREE.Mesh(bodyGeo, armorMat);
  body.name = 'brute_torso';
  body.position.set(0, 0.64, 0);
  addBalancedOutline(body, 0.014);
  torsoPivot.add(body);

  // Heavy Armored Neck Gorget framing the bull-helm (eliminates bare pink neck cylinder!)
  const gorget = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.24, 14), darkAlloy);
  gorget.position.set(0, 1.30, 0.06);
  addBalancedOutline(gorget, 0.010);
  torsoPivot.add(gorget);

  const chestGrille = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.50, 0.16), darkAlloy);
  chestGrille.position.set(0, 0.78, 0.58);
  addBalancedOutline(chestGrille, 0.010);
  torsoPivot.add(chestGrille);
  for (let i = 0; i < 3; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.055, 0.04), ventGlow);
    slot.position.set(0, 0.92 - i * 0.13, 0.66);
    torsoPivot.add(slot);
  }

  const exhaustFlames = new THREE.Group();
  exhaustFlames.visible = false;
  torsoPivot.add(exhaustFlames);

  for (const side of [-1, 1]) {
    // Curved 2-Tier Layered Siege Pauldron hugging deltoid cleanly (NO flattened UFO saucer!)
    const pld = new THREE.Group();
    pld.position.set(side * 0.90, 1.06, 0.0);
    const upperCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      darkAlloy
    );
    upperCap.scale.set(1.06, 0.94, 1.12);
    upperCap.rotation.z = side * -0.58;
    addBalancedOutline(upperCap, 0.011);
    const lowerTier = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 0.18, 12, 1, true, -Math.PI * 0.55, Math.PI * 1.1),
      armorMat
    );
    lowerTier.position.set(side * 0.12, -0.14, 0);
    lowerTier.rotation.set(0, side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, side * -0.22);
    addBalancedOutline(lowerTier, 0.008);
    pld.add(upperCap, lowerTier);
    for (let s = 0; s < 2; s++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.28 - s * 0.04, 8), steelMat);
      sp.position.set(side * (0.12 + s * 0.10), 0.28 - s * 0.06, (s - 0.5) * 0.16);
      sp.rotation.z = side * (-0.34 - s * 0.20);
      addBalancedOutline(sp, 0.007);
      pld.add(sp);
    }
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

  // Armored Bull-Helm with Beveled Crown Dome, Recessed Cyan Visor, Bolted Jaw-Grill & Smoothly Tapered Curved Bull Horns!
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

  // Beveled Armored Bull-Helm Dome (NO soup-can cylinder!)
  const helmDomeGeo = makeCenteredLathe(
    [
      [0.39, 0.0],
      [0.42, 0.10],
      [0.39, 0.24],
      [0.28, 0.34],
      [0.001, 0.38],
    ],
    16
  );
  helmDomeGeo.scale(1.04, 1.0, 1.08);
  const helmDome = new THREE.Mesh(helmDomeGeo, darkAlloy);
  helmDome.position.set(0, 0.24, -0.02);
  addBalancedOutline(helmDome, 0.010);
  const helmCrest = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.52), steelMat);
  helmCrest.position.set(0, 0.39, 0.0);
  addBalancedOutline(helmCrest, 0.006);
  const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.14, 0.16), darkAlloy);
  visorFrame.position.set(0, 0.05, 0.32);
  const visorSlit = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.068, 0.05), cyanGlow);
  visorSlit.position.set(0, 0.05, 0.39);
  const chinGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.22, 8), castIronMalletMat);
  chinGuard.scale.set(1.16, 1.0, 0.92);
  chinGuard.position.set(0, -0.14, 0.18);
  addBalancedOutline(chinGuard, 0.008);
  head.add(helmDome, helmCrest, visorFrame, visorSlit, chinGuard);
  for (const side of [-1, 1]) {
    const cheekGuard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.26), darkAlloy);
    cheekGuard.position.set(side * 0.31, -0.06, 0.14);
    cheekGuard.rotation.y = side * -0.22;
    addBalancedOutline(cheekGuard, 0.007);
    head.add(cheekGuard);
  }

  for (const side of [-1, 1]) {
    // Thick Smoothly Tapered Curved Bull Horns (ZERO pipe tubes!)
    const ramHornGeo = makeTaperedCurveGeo(
      [
        new THREE.Vector3(side * 0.33, 0.20, 0.0),
        new THREE.Vector3(side * 0.54, 0.28, 0.06),
        new THREE.Vector3(side * 0.58, 0.44, 0.18),
        new THREE.Vector3(side * 0.44, 0.56, 0.30),
      ],
      0.088,
      0.012,
      14,
      10
    );
    const ramHorn = new THREE.Mesh(ramHornGeo, steelMat);
    addBalancedOutline(ramHorn, 0.007);
    const hornCollar = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.024, 6, 12), darkAlloy);
    hornCollar.position.set(side * 0.36, 0.21, 0.01);
    hornCollar.rotation.y = Math.PI / 2;
    head.add(ramHorn, hornCollar);
  }

  // Massive Wide-Stanced Tank Legs + Sculpted Beveled Dark-Iron Kneecaps (NO raw grey boxes!)
  const limbs: THREE.Object3D[] = [];
  let kneeL: THREE.Object3D | undefined;
  let kneeR: THREE.Object3D | undefined;
  let elbowL: THREE.Object3D | undefined;
  let elbowR: THREE.Object3D | undefined;

  for (const side of [-1, 1]) {
    // Towering Armored Juggernaut Legs (+32% taller, sculpted beveled thigh plates & curved shinguards!)
    const leg = new THREE.Group();
    leg.position.set(side * 0.44, 1.18, 0);
    const thighGeo = makeCenteredLathe(
      [
        [0.22, 0.0],
        [0.29, 0.26],
        [0.28, 0.54],
        [0.24, 0.62],
      ],
      14
    );
    const thigh = new THREE.Mesh(thighGeo, darkAlloy);
    thigh.position.y = -0.30;
    addBalancedOutline(thigh, 0.013);
    const thighPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.48, 0.18), armorMat);
    thighPlate.position.set(side * 0.08, -0.30, 0.18);
    addBalancedOutline(thighPlate, 0.009);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.62, 0);
    const greaveGeo = makeCenteredLathe(
      [
        [0.24, 0.0],
        [0.31, 0.14],
        [0.28, 0.44],
        [0.24, 0.54],
      ],
      14
    );
    const greave = new THREE.Mesh(greaveGeo, armorMat);
    greave.position.y = -0.26;
    addBalancedOutline(greave, 0.012);
    const kneeShield = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.12, 8), castIronMalletMat);
    kneeShield.rotation.x = Math.PI / 2;
    kneeShield.position.set(0, 0.02, 0.24);
    addBalancedOutline(kneeShield, 0.009);

    const boot = makeArmoredSabatonBoot(darkAlloy, steelMat, 1.58);
    boot.position.set(0, -0.49, 0.06);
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
  shieldHolder.position.set(0.44, -0.36, 0.54); // Cleared cleanly from helmet & shoulder!
  shieldHolder.rotation.set(0.88, -0.24, 0.0);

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

  // ARTICULATED RIGHT CRUSHER ARM WIELDING CAST-IRON MEAT-TENDERIZER WARHAMMER OUTWARD (ZERO bicep hoop / torso clip!)
  const armR = new THREE.Group();
  armR.position.set(0.92, 0.94, 0.04);
  const upperR = new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.38, 8, 12), armorMat);
  upperR.position.set(0.08, -0.22, 0.04);
  upperR.rotation.set(-0.18, 0, 0.24);
  addBalancedOutline(upperR, 0.011);

  elbowR = new THREE.Group();
  elbowR.position.set(0.16, -0.44, 0.10);
  elbowR.rotation.set(-0.48, 0, 0.22);
  const elbowPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 8), steelMat);
  elbowPiston.position.set(0.10, -0.02, -0.08);
  const foreR = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.38, 8, 12), darkAlloy);
  foreR.position.set(0, -0.22, 0);
  addBalancedOutline(foreR, 0.010);
  // Chunky Articulated Armored Gauntlet gripping Heavy SQUARE-HEADED Cast-Iron Meat-Tenderizer Warhammer!
  const gauntletR = new THREE.Group();
  gauntletR.position.set(0, -0.44, 0.04);
  const palmR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.22), darkAlloy);
  addBalancedOutline(palmR, 0.009);
  const knuckleGuardR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.12), steelMat);
  knuckleGuardR.position.set(0, -0.02, 0.10);
  gauntletR.add(palmR, knuckleGuardR);
  for (let f = 0; f < 4; f++) {
    const fg = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.12, 4, 6), darkAlloy);
    fg.rotation.x = Math.PI * 0.46;
    fg.position.set(-0.075 + f * 0.05, -0.07, 0.12);
    gauntletR.add(fg);
  }

  const malletPivot = new THREE.Group();
  malletPivot.position.set(0.08, -0.46, 0.12);
  malletPivot.rotation.set(Math.PI * 0.16, 0.22, -0.44);
  const malletShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.046, 1.32, 10),
    createStylizedMaterial({ color: 0x6e4022, roughness: 0.66 })
  );
  malletShaft.position.set(0, 0.46, 0);
  addBalancedOutline(malletShaft, 0.007);
  const malletCollar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.22), steelMat);
  malletCollar.position.set(0, 0.84, 0);
  addBalancedOutline(malletCollar, 0.007);

  // Heavy SQUARE-HEADED Cast-Iron Meat-Tenderizer Hammer + Glowing Molten Orange Side Vents + 4x4 Pyramid Stud Faces!
  const malletHead = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.62), castIronMalletMat);
  malletHead.position.set(0, 1.06, 0);
  addBalancedOutline(malletHead, 0.011);
  const headCenterBand = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.16), darkAlloy);
  headCenterBand.position.set(0, 1.06, 0);
  addBalancedOutline(headCenterBand, 0.008);
  for (const sx of [-0.23, 0.23]) {
    const heatVent = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.36), ventGlow);
    heatVent.position.set(sx, 1.06, 0);
    malletPivot.add(heatVent);
  }
  for (const fz of [-0.35, 0.35]) {
    for (let ix = 0; ix < 4; ix++) {
      for (let iy = 0; iy < 4; iy++) {
        const tx = -0.135 + ix * 0.09;
        const ty = -0.135 + iy * 0.09;
        const stud = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.095, 4), darkAlloy);
        stud.rotation.x = fz > 0 ? Math.PI / 2 : -Math.PI / 2;
        stud.rotation.z = Math.PI / 4;
        stud.position.set(tx, 1.06 + ty, fz);
        malletPivot.add(stud);
      }
    }
  }
  const telegraphGlow = new THREE.Mesh(
    new THREE.TorusGeometry(0.44, 0.045, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xff9224, transparent: true, opacity: 0.90 })
  );
  telegraphGlow.position.set(0, 1.06, 0);
  telegraphGlow.visible = false;
  malletPivot.add(malletShaft, malletCollar, malletHead, headCenterBand, telegraphGlow);
  elbowR.add(elbowPiston, foreR, gauntletR, malletPivot);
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
// 5. VENT STALKER — Exact act2_corridor.jpg Wet Abyssal-Teal Apex Predator + Active Optical Camo!
// ============================================================================
export function createSculptedStalkerRig(): EnemyRig {
  const g = new THREE.Group();

  const chitinMat = createStylizedMaterial({
    color: 0xffffff,
    map: getStalkerChitinTex(),
    metalness: 0.36,
    roughness: 0.25,
    transparent: true,
    opacity: 0.98,
    rimColor: 0x52f8ff,
    rimStrength: 0.86,
  });
  const darkChitinMat = createStylizedMaterial({
    color: 0x0d2129,
    metalness: 0.40,
    roughness: 0.28,
    transparent: true,
    opacity: 0.98,
    rimColor: 0x46ecff,
    rimStrength: 0.70,
  });
  const clawMat = createStylizedMaterial({
    color: 0x46747d,
    metalness: 0.62,
    roughness: 0.22,
    transparent: true,
    opacity: 0.98,
    rimColor: 0x9cfaff,
    rimStrength: 0.86,
  });
  const eyeGlow = new THREE.MeshBasicMaterial({ color: 0x4ef9ff, transparent: true, opacity: 1.0 });
  const veinGlow = new THREE.MeshBasicMaterial({ color: 0x26e6ff, transparent: true, opacity: 0.92 });

  const cloakMeshes: THREE.Mesh[] = [];
  const cloakOutlines: THREE.Object3D[] = [];
  const cloakCoreMats: THREE.MeshBasicMaterial[] = [eyeGlow, veinGlow];

  const trackOutline = (mesh: THREE.Mesh, pad = 0.009, col: THREE.ColorRepresentation = 0x040c10) => {
    cloakOutlines.push(addBalancedOutline(mesh, pad, col));
  };

  // 1. Narrow Angular Tapered Pelvic V-Chassis (NO giant round ball pelvis!)
  const pelvisGeo = makeCenteredLathe(
    [
      [0.08, 0.0],
      [0.16, 0.08],
      [0.21, 0.20],
      [0.14, 0.28],
    ],
    10
  );
  pelvisGeo.scale(1.06, 1.0, 0.74);
  const pelvis = new THREE.Mesh(pelvisGeo, darkChitinMat);
  pelvis.position.set(0, 0.96, -0.02);
  trackOutline(pelvis, 0.009);
  g.add(pelvis);
  cloakMeshes.push(pelvis);

  // 2. Forward-Hunched Wide Muscular V-Tapered Sinewy Predator Torso (angled V-ribs, NO floating macaroni rings!)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.04, 0.0);
  torsoPivot.rotation.x = 0.28;
  g.add(torsoPivot);

  const torsoGeo = makeCenteredLathe(
    [
      [0.12, 0.0],
      [0.15, 0.18],
      [0.27, 0.44],
      [0.44, 0.72],
      [0.39, 0.88],
      [0.20, 0.96],
    ],
    24
  );
  torsoGeo.scale(1.18, 1.0, 0.72);
  const stp = torsoGeo.attributes.position;
  for (let i = 0; i < stp.count; i++) {
    const x = stp.getX(i);
    const y = stp.getY(i);
    const z = stp.getZ(i);
    if (z > 0.01 && y > -0.26 && y < 0.08) {
      // Angled V-shaped ribcage grooves converging downward toward sternum
      const vY = y + Math.abs(x) * 0.45;
      const rib = Math.sin((vY + 0.26) * 52) * 0.024 * Math.min(1, Math.abs(x) * 5.5);
      stp.setZ(i, z + rib);
    }
    if (z > 0.05 && y >= 0.08 && y < 0.34) {
      const pecBulge = Math.sin(Math.min(Math.PI, Math.abs(x) * 7.5)) * 0.052;
      stp.setZ(i, z + pecBulge);
    }
  }
  torsoGeo.computeVertexNormals();
  torsoGeo.computeBoundingBox();
  const body = new THREE.Mesh(torsoGeo, chitinMat);
  body.name = 'stalker_torso';
  body.position.set(0, 0.46, 0);
  trackOutline(body, 0.010);
  torsoPivot.add(body);
  cloakMeshes.push(body);

  // Sculpted Angled Overlapping V-Shaped Chitin Pectoral & Rib Carapace Plates + Sweeping Dorsal Spines!
  for (const side of [-1, 1]) {
    const pecPlate = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 10), darkChitinMat);
    pecPlate.scale.set(1.16, 0.76, 0.50);
    pecPlate.position.set(side * 0.19, 0.68, 0.20);
    pecPlate.rotation.set(-0.14, side * 0.36, side * -0.24);
    trackOutline(pecPlate, 0.007);
    torsoPivot.add(pecPlate);
    cloakMeshes.push(pecPlate);

    // 3 Angled V-Shaped Rib Carapace Plates hugging flanks (NO horizontal floating torus rings!)
    for (let r = 0; r < 3; r++) {
      const ribPlate = new THREE.Mesh(
        makeTaperedCurveGeo(
          [
            new THREE.Vector3(side * (0.25 - r * 0.03), 0.50 - r * 0.11, -0.02),
            new THREE.Vector3(side * (0.22 - r * 0.025), 0.45 - r * 0.11, 0.16),
            new THREE.Vector3(side * 0.05, 0.40 - r * 0.11, 0.21 - r * 0.015),
          ],
          0.028,
          0.014,
          8,
          6
        ),
        darkChitinMat
      );
      torsoPivot.add(ribPlate);
      cloakMeshes.push(ribPlate);
    }

    // Sweeping Curved Tapered Shoulder & Dorsal Carapace Spines (exact act2_corridor.jpg!)
    for (let s = 0; s < 3; s++) {
      const spineGeo = makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * (0.26 + s * 0.12), 0.84 - s * 0.09, -0.06 - s * 0.03),
          new THREE.Vector3(side * (0.42 + s * 0.14), 1.00 - s * 0.10, -0.16 - s * 0.04),
          new THREE.Vector3(side * (0.54 + s * 0.15), 1.14 - s * 0.16, -0.28 - s * 0.04),
        ],
        0.048 - s * 0.008,
        0.005,
        10,
        7
      );
      const spine = new THREE.Mesh(spineGeo, darkChitinMat);
      trackOutline(spine, 0.006);
      torsoPivot.add(spine);
      cloakMeshes.push(spine);
    }
  }
  const sternumFissure = new THREE.Mesh(new THREE.ConeGeometry(0.030, 0.24, 6), veinGlow);
  sternumFissure.rotation.z = Math.PI;
  sternumFissure.position.set(0, 0.56, 0.29);
  torsoPivot.add(sternumFissure);

  // 3. Bladed Diamond Xenomorph/Predator Skull + Swept-Back Crest + Recessed Slit Eyes + 4 Articulated Mandible Fangs!
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.94, 0.24);
  torsoPivot.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.15, 0.22, 10), darkChitinMat);
  neck.rotation.x = 0.44;
  neck.position.set(0, -0.06, -0.08);
  headPivot.add(neck);
  cloakMeshes.push(neck);

  // Stretched Forward-Tapered Angular Diamond Predator Skull (NO round onion!)
  const skullGeo = new THREE.SphereGeometry(0.21, 20, 16, -Math.PI * 0.5);
  const skp = skullGeo.attributes.position;
  for (let i = 0; i < skp.count; i++) {
    let x = skp.getX(i);
    let y = skp.getY(i);
    let z = skp.getZ(i);
    // Swept-back angular diamond cranial blade crest + pinched aggressive predator snout/chin
    if (y > 0) {
      const ct = y / 0.21;
      z -= ct * 0.22;
      y *= 1.46;
      // Flared mid-temple diamond crest tapering sharply to top blade
      x *= 0.92 + Math.sin(ct * Math.PI) * 0.46 - ct * 0.62;
    } else {
      const jt = -y / 0.21;
      x *= 0.92 - jt * 0.56;
      z += jt * 0.10;
      y *= 1.12;
    }
    if (z < 0) z *= 1.42;
    skp.setXYZ(i, x * 0.88, y, z * 1.18);
  }
  skullGeo.computeVertexNormals();
  skullGeo.computeBoundingBox();
  const head = new THREE.Mesh(skullGeo, chitinMat);
  head.name = 'stalker_predator_head';
  head.position.set(0, 0.08, 0.04);
  head.rotation.x = -0.22;
  trackOutline(head, 0.010);
  headPivot.add(head);
  cloakMeshes.push(head);

  // Swept-back bladed dorsal cranial fin + dark recessed orbital hood
  const crownBlade = new THREE.Mesh(
    makeTaperedCurveGeo(
      [
        new THREE.Vector3(0, 0.24, 0.02),
        new THREE.Vector3(0, 0.36, -0.18),
        new THREE.Vector3(0, 0.34, -0.40),
      ],
      0.062,
      0.008,
      10,
      6
    ),
    darkChitinMat
  );
  trackOutline(crownBlade, 0.006);
  const orbitalHood = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.16), darkChitinMat);
  orbitalHood.position.set(0, 0.04, 0.16);
  head.add(crownBlade, orbitalHood);
  cloakMeshes.push(crownBlade, orbitalHood);

  for (const side of [-1, 1]) {
    // Swept-back flared cheekbone/temple carapace blades (integrated into diamond silhouette, NOT sticking straight sideways!)
    const templeBlade = new THREE.Mesh(
      makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.14, 0.10, 0.02),
          new THREE.Vector3(side * 0.24, 0.18, -0.14),
          new THREE.Vector3(side * 0.20, 0.24, -0.32),
        ],
        0.048,
        0.006,
        10,
        6
      ),
      darkChitinMat
    );
    trackOutline(templeBlade, 0.005);

    const browPlate = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.032, 0.12), darkChitinMat);
    browPlate.position.set(side * 0.072, 0.048, 0.205);
    browPlate.rotation.set(0.20, side * -0.30, side * 0.34);

    // Razor-thin slanted glowing cyan predator eyes
    const eyeSlit = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), eyeGlow);
    eyeSlit.scale.set(1.65, 0.32, 0.50);
    eyeSlit.position.set(side * 0.068, 0.018, 0.232);
    eyeSlit.rotation.set(0, side * -0.26, side * 0.34);

    // 4 Articulated Curved Mandible Fangs (2 upper + 2 lower framing predator jaws!)
    const upperMand = new THREE.Mesh(
      makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.11, -0.07, 0.16),
          new THREE.Vector3(side * 0.13, -0.14, 0.25),
          new THREE.Vector3(side * 0.05, -0.20, 0.26),
        ],
        0.030,
        0.005,
        8,
        6
      ),
      clawMat
    );
    const lowerMand = new THREE.Mesh(
      makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.08, -0.16, 0.14),
          new THREE.Vector3(side * 0.09, -0.21, 0.23),
          new THREE.Vector3(side * 0.03, -0.22, 0.25),
        ],
        0.022,
        0.004,
        8,
        6
      ),
      clawMat
    );
    trackOutline(upperMand, 0.004);
    head.add(templeBlade, browPlate, eyeSlit, upperMand, lowerMand);
    cloakMeshes.push(templeBlade, browPlate, upperMand, lowerMand);
  }

  // 4. TRUE 3-SEGMENT DIGITIGRADE S-CURVE RAPTOR LEGS & SINEWY ELBOW-BLADED SICKLE-TALON ARMS!
  const limbs: THREE.Object3D[] = [];
  let kneeL: THREE.Object3D | undefined;
  let kneeR: THREE.Object3D | undefined;
  let elbowL: THREE.Object3D | undefined;
  let elbowR: THREE.Object3D | undefined;
  const telegraphGlow = new THREE.Group();
  telegraphGlow.visible = false;
  torsoPivot.add(telegraphGlow);

  for (const side of [-1, 1]) {
    // True 3-Segment Digitigrade S-Curve Predator Leg (forward muscular thigh -> sharp knee spur -> swept-back shin -> elevated hock -> 3 raptor talons!)
    const leg = new THREE.Group();
    leg.position.set(side * 0.26, 0.94, -0.02);
    leg.rotation.set(-0.52, side * -0.18, side * 0.12);
    const thighGeo = makeCenteredLathe(
      [
        [0.082, 0.0],
        [0.146, 0.16],
        [0.132, 0.36],
        [0.084, 0.48],
      ],
      12
    );
    const thigh = new THREE.Mesh(thighGeo, chitinMat);
    thigh.position.y = -0.24;
    trackOutline(thigh, 0.009);
    const kneeArmor = new THREE.Mesh(new THREE.SphereGeometry(0.092, 10, 8), darkChitinMat);
    kneeArmor.scale.set(0.88, 1.18, 1.18);
    kneeArmor.position.set(0, -0.46, 0.06);
    const kneeSpur = new THREE.Mesh(
      makeTaperedCurveGeo(
        [
          new THREE.Vector3(0, -0.44, 0.08),
          new THREE.Vector3(0, -0.32, 0.24),
        ],
        0.040,
        0.006,
        6,
        6
      ),
      darkChitinMat
    );
    leg.add(thigh, kneeArmor, kneeSpur);
    cloakMeshes.push(thigh, kneeArmor, kneeSpur);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.46, 0.04);
    kneePivot.rotation.x = 1.06;
    const shinGeo = makeCenteredLathe(
      [
        [0.046, 0.0],
        [0.062, 0.20],
        [0.086, 0.38],
        [0.068, 0.46],
      ],
      10
    );
    const shin = new THREE.Mesh(shinGeo, darkChitinMat);
    shin.position.y = -0.23;
    trackOutline(shin, 0.008);

    // Elevated Digitigrade Ankle Hock + Angled Metatarsus + Splayed 3-Talon Raptor Claws (NO flat frog boots!)
    const hockPivot = new THREE.Group();
    hockPivot.position.set(0, -0.44, 0.0);
    hockPivot.rotation.x = -0.68;
    const hockSpur = new THREE.Mesh(
      makeTaperedCurveGeo(
        [
          new THREE.Vector3(0, 0.0, -0.02),
          new THREE.Vector3(0, 0.06, -0.14),
        ],
        0.032,
        0.006,
        6,
        6
      ),
      darkChitinMat
    );
    const metatarsus = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.24, 8), darkChitinMat);
    metatarsus.position.set(0, -0.12, 0.04);
    metatarsus.rotation.x = 0.24;
    trackOutline(metatarsus, 0.006);
    hockPivot.add(hockSpur, metatarsus);
    cloakMeshes.push(hockSpur, metatarsus);

    for (const [tx, yaw] of [
      [-0.085, 0.36],
      [0, 0],
      [0.085, -0.36],
    ]) {
      const toeGeo = makeTaperedCurveGeo(
        [
          new THREE.Vector3(tx * 0.45, -0.22, 0.08),
          new THREE.Vector3(tx, -0.25, 0.22),
          new THREE.Vector3(tx * 1.15, -0.28, 0.32),
        ],
        0.030,
        0.006,
        8,
        6
      );
      const toe = new THREE.Mesh(toeGeo, clawMat);
      toe.rotation.y = yaw * 0.2;
      trackOutline(toe, 0.004);
      hockPivot.add(toe);
      cloakMeshes.push(toe);
    }

    kneePivot.add(shin, hockPivot);
    cloakMeshes.push(shin);
    leg.add(kneePivot);
    g.add(leg);
    limbs.push(leg);
    if (side === -1) kneeL = kneePivot;
    else kneeR = kneePivot;

    // Sinewy Muscular Predator Arm with Swept Elbow Bone-Blade & Thick-to-Razor Curved Sickle Talons (NO white wrist balls!)
    const arm = new THREE.Group();
    arm.position.set(side * 0.46, 0.76, 0.04);
    arm.rotation.set(-0.20, 0, side * 0.26);

    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.138, 12, 10), chitinMat);
    deltoid.scale.set(1.14, 1.0, 0.96);
    trackOutline(deltoid, 0.008);
    const upperGeo = makeCenteredLathe(
      [
        [0.068, 0.0],
        [0.104, 0.16],
        [0.094, 0.34],
        [0.066, 0.44],
      ],
      10
    );
    const upper = new THREE.Mesh(upperGeo, chitinMat);
    upper.position.set(side * 0.05, -0.22, 0.02);
    trackOutline(upper, 0.008);
    arm.add(deltoid, upper);
    cloakMeshes.push(deltoid, upper);

    const elbow = new THREE.Group();
    elbow.position.set(side * 0.07, -0.42, 0.04);
    elbow.rotation.set(-0.64, side * -0.18, side * -0.16);
    const elbowBlade = new THREE.Mesh(
      makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.02, 0.02, -0.04),
          new THREE.Vector3(side * 0.18, 0.10, -0.16),
          new THREE.Vector3(side * 0.26, 0.20, -0.24),
        ],
        0.046,
        0.005,
        8,
        6
      ),
      darkChitinMat
    );
    trackOutline(elbowBlade, 0.006);

    const foreGeo = makeCenteredLathe(
      [
        [0.050, 0.0],
        [0.074, 0.18],
        [0.082, 0.36],
        [0.058, 0.44],
      ],
      10
    );
    const fore = new THREE.Mesh(foreGeo, darkChitinMat);
    fore.position.set(0, -0.22, 0.04);
    trackOutline(fore, 0.007);

    // Sweeping Forearm Dorsal Fin + Dark Sculpted Chitinous Clawed Palm (NO white wrist ball!)
    const foreSpur = new THREE.Mesh(
      makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.04, -0.16, -0.02),
          new THREE.Vector3(side * 0.20, -0.12, -0.12),
        ],
        0.036,
        0.005,
        6,
        6
      ),
      darkChitinMat
    );
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.11), darkChitinMat);
    palm.position.set(0, -0.44, 0.06);
    trackOutline(palm, 0.006);
    elbow.add(elbowBlade, fore, foreSpur, palm);
    cloakMeshes.push(elbowBlade, fore, foreSpur, palm);

    // 3 Thick-at-Base Smoothly Tapering Curved Sickle Raptor Talons + Opposable Dewclaw!
    for (const [cx, splayX, fwdZ, lenY] of [
      [-0.048, -0.10, 0.18, -0.82],
      [0.0, 0.0, 0.23, -0.89],
      [0.048, 0.10, 0.18, -0.82],
    ]) {
      const talonGeo = makeTaperedCurveGeo(
        [
          new THREE.Vector3(cx, -0.46, 0.07),
          new THREE.Vector3(cx + splayX * 0.72, -0.62, fwdZ),
          new THREE.Vector3(cx + splayX * 0.25, lenY, 0.04),
        ],
        0.032,
        0.004,
        10,
        7
      );
      const talon = new THREE.Mesh(talonGeo, clawMat);
      trackOutline(talon, 0.004);
      elbow.add(talon);
      cloakMeshes.push(talon);
    }
    const dewclaw = new THREE.Mesh(
      makeTaperedCurveGeo(
        [
          new THREE.Vector3(-side * 0.05, -0.44, 0.08),
          new THREE.Vector3(-side * 0.15, -0.54, 0.15),
          new THREE.Vector3(-side * 0.10, -0.66, 0.08),
        ],
        0.026,
        0.004,
        8,
        6
      ),
      clawMat
    );
    trackOutline(dewclaw, 0.004);
    elbow.add(dewclaw);
    cloakMeshes.push(dewclaw);

    // Telegraph cyan slash energy streaks flanking the talons
    const slashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.68, 0.26, 0.36),
      new THREE.Vector3(side * 0.92, 0.66, 0.42),
      new THREE.Vector3(side * 0.74, 1.08, 0.34),
    ]);
    const arcStreak = new THREE.Mesh(
      new THREE.TubeGeometry(slashCurve, 12, 0.022, 6, false),
      new THREE.MeshBasicMaterial({ color: 0x52f8ff })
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
      [0.20, 0.68, 0.26, 0.14],
      [-0.22, 0.48, 0.26, 0.14],
      [0.0, 0.34, 0.26, 0.15],
      [-0.14, 0.88, 0.22, 0.13],
      [0.08, 1.08, 0.22, 0.12],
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
    subLimbs: { kneeL, kneeR, elbowL, elbowR, telegraphGlow, cloakMeshes, cloakOutlines, cloakCoreMats, frostSplatters },
    hitFlashMaterials: [chitinMat, darkChitinMat],
  };
}

// ============================================================================
// 6. GRAND OVERLORD GORDON-X9 — Exact gordon_x9_rig_sheet.png & act4_galley_bridge_boss.jpg!
//    - Sculpted Demon-Overlord Face (NO LEGO cylinder!), Heroic 43% Legs, Compact Pleated Holo-Toque
//    - TRUE Phase 2 Armor Shed (hides Phase 1 Chef Coat + Pauldrons + Kilt -> reveals Cyber-Exoskeleton!)
//    - Heavy 5-Fingered Cyber-Gauntlet Plasma Emitter (ZERO spirograph!) + Iconic Plasma Butcher's Cleaver!
// ============================================================================
export function createSculptedBossGordonX9Rig(): EnemyRig {
  const g = new THREE.Group();

  const coatMat = createStylizedMaterial({
    color: 0xffffff,
    map: getGordonCoatTex(),
    metalness: 0.16,
    roughness: 0.64,
    rimColor: 0xebb952,
    rimStrength: 0.48,
  });
  const cyberChestMat = createStylizedMaterial({
    color: 0xffffff,
    map: getGordonCyberTex(),
    metalness: 0.48,
    roughness: 0.38,
    rimColor: 0x52f8ff,
    rimStrength: 0.72,
  });
  const darkAlloy = createStylizedMaterial({
    color: 0x262438,
    metalness: 0.46,
    roughness: 0.46,
    rimColor: 0x4ef8ff,
    rimStrength: 0.36,
  });
  const matteWaistCore = createStylizedMaterial({
    color: 0x161422,
    metalness: 0.18,
    roughness: 0.78,
    rimColor: 0x262236,
    rimStrength: 0.08,
  });
  const goldMat = createStylizedMaterial({
    color: 0xe6b646,
    metalness: 0.66,
    roughness: 0.34,
    rimColor: 0xfff2be,
    rimStrength: 0.44,
  });
  const steelMat = createStylizedMaterial({
    color: 0xc2d2e0,
    metalness: 0.62,
    roughness: 0.34,
    rimColor: 0x52f6ff,
    rimStrength: 0.34,
  });
  const faceMat = createStylizedMaterial({
    color: 0xffffff,
    map: getGordonFaceTex(),
    roughness: 0.66,
    metalness: 0.04,
    rimColor: 0xff84c4,
    rimStrength: 0.40,
    sssColor: 0xff70b4,
    sssStrength: 0.24,
  });
  const hornMat = createStylizedMaterial({
    color: 0x3a2034,
    metalness: 0.32,
    roughness: 0.50,
    rimColor: 0xff62b2,
    rimStrength: 0.42,
  });
  const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x4ef8ff });
  const magentaGlow = new THREE.MeshBasicMaterial({ color: 0xff44a2 });

  // HEROIC PROPORTION PELVIS (y = 2.12m -> legs are ~45% of total height, matching gordon_x9_rig_sheet.png!)
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.68, 0.44, 18), darkAlloy);
  pelvis.position.set(0, 2.12, 0);
  addBalancedOutline(pelvis, 0.015);
  const waistSeal = new THREE.Mesh(new THREE.SphereGeometry(0.76, 16, 12), matteWaistCore);
  waistSeal.scale.set(1.06, 0.86, 0.88);
  waistSeal.position.set(0, 0.28, 0);
  const goldBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.81, 0.83, 0.22, 18), darkAlloy);
  goldBelt.position.set(0, 0.08, 0);
  addBalancedOutline(goldBelt, 0.011);
  const beltGoldTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.84, 0.08, 18), goldMat);
  beltGoldTrim.position.set(0, 0.08, 0);
  const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.26, 0.16), goldMat);
  beltBuckle.position.set(0, 0.08, 0.81);
  addBalancedOutline(beltBuckle, 0.010);
  pelvis.add(waistSeal, goldBelt, beltGoldTrim, beltBuckle);
  g.add(pelvis);

  // Open-Front Segmented Armored Waist Kilt + Left-Hip Cleaver Scabbard (hidden in Phase 2 to expose cyber-thighs!)
  const apron = new THREE.Group();
  apron.position.set(0, 2.06, 0);
  for (const ang of [-1.42, -0.78, 0.78, 1.42, Math.PI]) {
    const tasset = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.82, 0.12), darkAlloy);
    tasset.position.set(Math.sin(ang) * 0.80, -0.38, Math.cos(ang) * 0.78);
    tasset.rotation.set(-0.14, ang, 0);
    addBalancedOutline(tasset, 0.011);
    const goldEdge = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.13), goldMat);
    goldEdge.position.y = -0.37;
    tasset.add(goldEdge);
    apron.add(tasset);
  }
  const frontTabard = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.68, 0.12), darkAlloy);
  frontTabard.position.set(0, -0.32, 0.77);
  frontTabard.rotation.x = -0.10;
  addBalancedOutline(frontTabard, 0.011);
  const tabardTrim = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.13), goldMat);
  tabardTrim.position.y = -0.31;
  frontTabard.add(tabardTrim);
  apron.add(frontTabard);

  const scabbard = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.98, 0.34), darkAlloy);
  scabbard.position.set(-0.96, -0.32, 0.12);
  scabbard.rotation.z = 0.28;
  addBalancedOutline(scabbard, 0.011);
  const scabbardTrim = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.14, 0.37), goldMat);
  scabbardTrim.position.y = 0.42;
  scabbard.add(scabbardTrim);
  apron.add(scabbard);
  g.add(apron);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 2.22, 0);
  g.add(torsoPivot);

  // Inner Structural Core Mesh (V-tapered cyber-chassis, always raycastable `rig.body` in BOTH Phase 1 and Phase 2!)
  const coreTorsoGeo = makeCenteredLathe(
    [
      [0.60, 0.0],
      [0.68, 0.42],
      [0.98, 1.04],
      [1.18, 1.60],
      [1.08, 1.90],
      [0.62, 2.02],
    ],
    22
  );
  coreTorsoGeo.scale(1.06, 1.0, 0.74);
  coreTorsoGeo.computeBoundingBox();
  const body = new THREE.Mesh(coreTorsoGeo, cyberChestMat);
  body.name = 'boss_coat_torso';
  body.position.set(0, 0.98, 0);
  addBalancedOutline(body, 0.016);
  torsoPivot.add(body);

  // ====================================================================
  // PHASE 1 OUTER GARMENTS GROUP (Tailored V-Tapered Coat — NO beer barrel!)
  // ====================================================================
  const phase1Armor = new THREE.Group();
  phase1Armor.name = 'boss_phase1_coat';
  torsoPivot.add(phase1Armor);

  const coatGeo = makeCenteredLathe(
    [
      [0.68, 0.0],
      [0.74, 0.42],
      [1.04, 1.04],
      [1.28, 1.64],
      [1.18, 1.94],
      [0.68, 2.06],
    ],
    24
  );
  coatGeo.scale(1.08, 1.0, 0.76);
  coatGeo.computeBoundingBox();
  const coatShell = new THREE.Mesh(coatGeo, coatMat);
  coatShell.position.set(0, 1.00, 0);
  addBalancedOutline(coatShell, 0.018);
  phase1Armor.add(coatShell);

  // Curved Double-Breasted Coat Lapel Flap + Gold Trim Piping + 3-Bar Gold Shoulder Epaulettes + 8 Brass Buttons!
  const lapelPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 0.78, 1.76, 18, 1, false, -Math.PI * 0.20, Math.PI * 0.40),
    coatMat
  );
  lapelPlate.scale.set(1.08, 1.0, 0.96);
  lapelPlate.position.set(0, 0.94, 0.06);
  phase1Armor.add(lapelPlate);

  for (const side of [-1, 1]) {
    const pipeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.56, 1.92, 0.66),
      new THREE.Vector3(side * 0.52, 1.24, 0.88),
      new THREE.Vector3(side * 0.44, 0.54, 0.80),
      new THREE.Vector3(side * 0.42, 0.06, 0.72),
    ]);
    const pipeStrip = new THREE.Mesh(new THREE.TubeGeometry(pipeCurve, 14, 0.036, 8, false), goldMat);
    addBalancedOutline(pipeStrip, 0.005);
    phase1Armor.add(pipeStrip);

    // 3-Bar Gold Shoulder Epaulette Harness
    for (let eb = 0; eb < 3; eb++) {
      const epBar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.34), goldMat);
      epBar.position.set(side * (0.62 + eb * 0.16), 1.96 - eb * 0.04, 0.16);
      epBar.rotation.set(0.24, 0, side * -0.22);
      addBalancedOutline(epBar, 0.005);
      phase1Armor.add(epBar);
    }

    // Ornate Spiked Gold Pauldrons (shed in Phase 2 to reveal sleek cyber-pauldrons!)
    const pld = makeClosedPauldron(side, 0.56, goldMat, darkAlloy, goldMat, 3);
    pld.position.set(side * 1.36, 1.72, 0.0);
    phase1Armor.add(pld);
  }
  const hemGoldBand = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.86, 0.09, 20), goldMat);
  hemGoldBand.scale.set(1.06, 1.0, 0.80);
  hemGoldBand.position.set(0, 0.06, 0);
  phase1Armor.add(hemGoldBand);

  // 8 Raised Round Brass Double-Breasted Buttons (4 rows x 2 columns matching gordon_x9_rig_sheet.png!)
  for (let row = 0; row < 4; row++) {
    for (const bx of [-0.42, 0.42]) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.052, 12), goldMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(bx, 1.66 - row * 0.44, 0.90 - row * 0.045);
      addBalancedOutline(btn, 0.006);
      phase1Armor.add(btn);
    }
  }

  // Tailored High Mandarin Chef Collar with Gold Rim (shared across Phase 1 & 2)
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 0.26, 20, 1, false, -Math.PI * 0.72, Math.PI * 1.44), darkAlloy);
  collar.rotation.y = Math.PI;
  collar.position.set(0, 2.02, -0.02);
  addBalancedOutline(collar, 0.011);
  const collarRimPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const ang = Math.PI * 0.28 + t * (Math.PI * 1.44);
    collarRimPts.push(new THREE.Vector3(Math.sin(ang) * 0.69, 2.15, Math.cos(ang) * 0.69 - 0.02));
  }
  const collarGoldRim = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(collarRimPts), 22, 0.045, 8, false),
    goldMat
  );
  torsoPivot.add(collar, collarGoldRim);

  // Dorsal Culinary Power-Pack + Twin Cyan/Magenta Heat-Sink Fins
  const backPack = new THREE.Group();
  backPack.position.set(0, 1.14, -0.84);
  const backCore = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.04, 0.32), darkAlloy);
  addBalancedOutline(backCore, 0.014);
  const backGoldRim = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.14, 0.36), goldMat);
  backGoldRim.position.y = 0.50;
  backPack.add(backCore, backGoldRim);
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.86, 0.24), goldMat);
    fin.position.set(side * 0.38, 0.04, -0.14);
    const ventBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.66, 0.08), side < 0 ? cyanGlow : magentaGlow);
    ventBar.position.set(side * 0.19, 0.04, -0.19);
    backPack.add(fin, ventBar);
  }
  torsoPivot.add(backPack);

  // Central 3-Prong Cyan-Magenta Chest Plasma Reactor
  const reactorGroup = new THREE.Group();
  reactorGroup.position.set(0, 1.28, 0.90);
  const rBezel = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.078, 10, 24), darkAlloy);
  addBalancedOutline(rBezel, 0.011);
  const rMagRing = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.046, 8, 22), magentaGlow);
  rMagRing.position.z = 0.04;
  const rCore = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 20), cyanGlow);
  rCore.rotation.x = Math.PI / 2;
  rCore.position.z = 0.03;
  reactorGroup.add(rBezel, rMagRing, rCore);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 6;
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.19, 0.12), steelMat);
    clamp.position.set(Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0.04);
    clamp.rotation.z = a + Math.PI / 2;
    reactorGroup.add(clamp);
  }
  torsoPivot.add(reactorGroup);

  // ====================================================================
  // TRUE PHASE 2/3 CYBER-CHITIN EXOSKELETON (revealed when phase1Armor hides!)
  // Matches RIGHT HALF of gordon_x9_rig_sheet.png & act4_galley_bridge_boss.jpg!
  // ====================================================================
  const innerChest = new THREE.Group();
  innerChest.name = 'boss_inner_chest';
  innerChest.position.set(0, 0, 0);
  innerChest.visible = false;

  // Sculpted Dark-Gunmetal Cyber Pectoral Armor Plates & Segmented Cyber-Abs + Gold Shoulder Trim
  for (const side of [-1, 1]) {
    const cyberPec = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.64, 0.28), darkAlloy);
    cyberPec.position.set(side * 0.56, 1.38, 0.64);
    cyberPec.rotation.set(-0.10, side * 0.32, side * -0.14);
    addBalancedOutline(cyberPec, 0.011);

    const goldShoulderArch = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.66), goldMat);
    goldShoulderArch.position.set(side * 0.86, 1.92, 0.04);
    goldShoulderArch.rotation.z = side * -0.34;
    addBalancedOutline(goldShoulderArch, 0.008);

    // Beefy Sleek Gunmetal Cyber-Shoulder Cap (replaces bulky gold spiked pauldron in Phase 2 — matches gordon_x9_rig_sheet.png right!)
    const cyberDeltoid = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      darkAlloy
    );
    cyberDeltoid.scale.set(1.12, 0.96, 1.08);
    cyberDeltoid.rotation.z = side * -0.52;
    cyberDeltoid.position.set(side * 1.34, 1.72, 0.02);
    addBalancedOutline(cyberDeltoid, 0.011);
    const deltoidCore = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.036, 6, 16), magentaGlow);
    deltoidCore.rotation.y = Math.PI / 2;
    deltoidCore.position.set(side * 1.72, 1.66, 0.02);

    // Glowing Magenta Diagonal Power Conduit + Cyan Clavicle Node (exact gordon_x9_rig_sheet.png right side!)
    const cond = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.32, 1.32, 0.88),
          new THREE.Vector3(side * 0.68, 1.56, 0.78),
          new THREE.Vector3(side * 0.96, 1.80, 0.42),
        ]),
        12,
        0.056,
        8,
        false
      ),
      magentaGlow
    );
    const clavNode = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), cyanGlow);
    clavNode.position.set(side * 0.68, 1.56, 0.78);
    innerChest.add(cyberPec, goldShoulderArch, cyberDeltoid, deltoidCore, cond, clavNode);
  }
  for (let a = 0; a < 3; a++) {
    const cyberAb = new THREE.Mesh(new THREE.BoxGeometry(0.84 - a * 0.10, 0.18, 0.24), darkAlloy);
    cyberAb.position.set(0, 0.76 - a * 0.24, 0.68 - a * 0.03);
    addBalancedOutline(cyberAb, 0.009);
    const abGlow = new THREE.Mesh(new THREE.BoxGeometry(0.42 - a * 0.06, 0.04, 0.06), cyanGlow);
    abGlow.position.set(0, 0.76 - a * 0.24, 0.80 - a * 0.03);
    innerChest.add(cyberAb, abGlow);
  }
  torsoPivot.add(innerChest);

  // SCULPTED DEMON-OVERLORD HEAD (vertex-sculpted angry brow, angular cheekbones, recessed fanged snarl, tapered bull horns, tech monocle!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 2.40, 0.10);
  torsoPivot.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.32, 14), faceMat);
  neck.position.set(0, -0.30, -0.02);
  headPivot.add(neck);

  // Vertex-sculpted demonic overlord skull (phiStart = -PI/2 maps getGordonFaceTex() brow furrows & snarl creases DEAD-CENTER on +Z!)
  const headGeo = new THREE.SphereGeometry(0.54, 26, 22, -Math.PI * 0.5);
  const ghp = headGeo.attributes.position;
  for (let i = 0; i < ghp.count; i++) {
    let x = ghp.getX(i);
    let y = ghp.getY(i);
    let z = ghp.getZ(i);
    if (y > 0.12 && z > 0.12) {
      // Heavy angled V-brow overhang
      z += 0.11 * Math.max(0, 1 - Math.abs(x) * 1.3);
    }
    if (y > -0.06 && y < 0.14 && Math.abs(x) > 0.22 && z > 0.08) {
      // Prominent angular overlord cheekbones
      x *= 1.18;
      z += 0.06;
    }
    if (y < -0.08) {
      // Hollowed cheeks tapering into a strong boxy scowling overlord jaw
      const jt = Math.min(1, (-y - 0.08) / 0.46);
      x *= 1.0 - jt * 0.26;
      if (z > 0.10 && Math.abs(x) < 0.24) z += jt * 0.11;
    }
    ghp.setXYZ(i, x * 1.0, y * 1.08, z * 0.96);
  }
  headGeo.computeVertexNormals();
  headGeo.computeBoundingBox();
  const head = new THREE.Mesh(headGeo, faceMat);
  head.name = 'boss_head';
  head.position.set(0, 0.04, 0);
  addBalancedOutline(head, 0.014);
  headPivot.add(head);

  // Sculpted Angry Snarling Nose & Curved Upper Lip Sneer
  const noseBridge = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.20, 6), faceMat);
  noseBridge.rotation.x = Math.PI * 0.44;
  noseBridge.position.set(0, -0.02, 0.55);
  addBalancedOutline(noseBridge, 0.005);
  const upperLip = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.046, 8, 16, Math.PI), faceMat);
  upperLip.position.set(0, -0.17, 0.48);
  head.add(noseBridge, upperLip);

  for (const side of [-1, 1]) {
    const eyeSocket = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), darkAlloy);
    eyeSocket.scale.set(1.18, 0.58, 0.52);
    eyeSocket.position.set(side * 0.20, 0.08, 0.49);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.096, 10, 8), cyanGlow);
    eye.scale.set(1.18, 0.58, 0.78);
    eye.position.set(side * 0.20, 0.08, 0.53);
    eye.rotation.z = side * 0.22;
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), new THREE.MeshBasicMaterial({ color: 0x0b0816 }));
    pupil.position.set(side * 0.19, 0.08, 0.60);

    // Sculpted 3D Angry Fleshy Demon Brow Ridge pressing fiercely over narrowed eyes!
    const brow = new THREE.Mesh(
      makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.02, 0.13, 0.57),
          new THREE.Vector3(side * 0.20, 0.21, 0.57),
          new THREE.Vector3(side * 0.36, 0.20, 0.45),
        ],
        0.050,
        0.026,
        8,
        6
      ),
      faceMat
    );
    addBalancedOutline(brow, 0.006);

    // Pointed Goblin-Demon Ears + Segmented Ridged Tapered Curved Bull Horns!
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.40, 6), faceMat);
    ear.rotation.set(0.12, 0, side * -1.12);
    ear.position.set(side * 0.62, 0.04, -0.02);
    addBalancedOutline(ear, 0.008);

    const hornPts = [
      new THREE.Vector3(side * 0.38, 0.32, 0.0),
      new THREE.Vector3(side * 0.68, 0.46, 0.04),
      new THREE.Vector3(side * 0.80, 0.76, 0.12),
      new THREE.Vector3(side * 0.62, 1.02, 0.20),
    ];
    const hornGeo = makeTaperedCurveGeo(hornPts, 0.135, 0.016, 16, 10);
    const hornMesh = new THREE.Mesh(hornGeo, hornMat);
    addBalancedOutline(hornMesh, 0.009);
    const hornCurve = new THREE.CatmullRomCurve3(hornPts);
    for (let hr = 1; hr <= 3; hr++) {
      const t = hr * 0.22;
      const pt = hornCurve.getPoint(t);
      const tan = hornCurve.getTangent(t);
      const ridge = new THREE.Mesh(
        new THREE.TorusGeometry(THREE.MathUtils.lerp(0.13, 0.06, t), 0.018, 6, 12),
        hr === 1 ? goldMat : darkAlloy
      );
      ridge.position.copy(pt);
      ridge.lookAt(pt.clone().add(tan));
      head.add(ridge);
    }
    head.add(eyeSocket, eye, pupil, brow, ear, hornMesh);
  }

  // Crisp Thin Metallic Silver/Gold Monocle Rim + Translucent Cyan Lens + Fine Curved Chain dropping to collar!
  const monocleRim = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.016, 8, 22), steelMat);
  monocleRim.position.set(-0.20, 0.08, 0.60);
  const monocleGoldBezel = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.009, 6, 20), goldMat);
  monocleGoldBezel.position.set(-0.20, 0.08, 0.595);
  const monocleGlass = new THREE.Mesh(
    new THREE.CircleGeometry(0.148, 18),
    new THREE.MeshBasicMaterial({ color: 0x4ef8ff, transparent: true, opacity: 0.48, side: THREE.DoubleSide })
  );
  monocleGlass.position.set(-0.20, 0.08, 0.605);
  const chainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.36, 0.07, 0.56),
    new THREE.Vector3(-0.43, -0.14, 0.50),
    new THREE.Vector3(-0.34, -0.36, 0.42),
    new THREE.Vector3(-0.20, -0.44, 0.34),
  ]);
  const monocleChain = new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 12, 0.011, 6, false), goldMat);
  head.add(monocleRim, monocleGoldBezel, monocleGlass, monocleChain);

  // Sculpted Snarling Jaw with Jagged Tapered Fangs & Canines (NO picket-fence square teeth!)
  const jaw = new THREE.Group();
  jaw.name = 'boss_jaw';
  jaw.position.set(0, -0.22, 0.22);
  const jawChin = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), faceMat);
  jawChin.scale.set(1.16, 0.54, 0.80);
  jawChin.position.set(0, -0.15, 0.12);
  addBalancedOutline(jawChin, 0.008);
  const mouthDark = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.10), new THREE.MeshBasicMaterial({ color: 0x20040e }));
  mouthDark.position.set(0, -0.01, 0.30);
  const toothMat = new THREE.MeshBasicMaterial({ color: 0xfff8e2 });
  for (let t = -2; t <= 2; t++) {
    const isFang = Math.abs(t) >= 1;
    const tx = t * 0.070;
    const tz = 0.37 - Math.abs(t) * 0.014;
    const upperTooth = new THREE.Mesh(
      new THREE.ConeGeometry(Math.abs(t) === 2 ? 0.032 : 0.025, Math.abs(t) === 2 ? 0.105 : 0.068, 5),
      toothMat
    );
    upperTooth.position.set(tx, Math.abs(t) === 2 ? 0.012 : 0.022, tz);
    upperTooth.rotation.x = Math.PI;
    const lowerTooth = new THREE.Mesh(
      new THREE.ConeGeometry(Math.abs(t) === 2 ? 0.030 : 0.022, isFang ? 0.090 : 0.058, 5),
      toothMat
    );
    lowerTooth.position.set(tx, Math.abs(t) === 2 ? -0.038 : -0.040, tz - 0.004);
    jaw.add(upperTooth, lowerTooth);
  }
  jaw.add(jawChin, mouthDark);
  head.add(jaw);

  // COMPACT PLEATED BULBOUS CYAN HOLOGRAPHIC CHEF'S TOQUE (exact gordon_x9_rig_sheet.png & act4_galley_bridge_boss.jpg!)
  const holoToqueMat = createStylizedMaterial({
    color: 0xffffff,
    map: getHoloToqueTex(),
    emissive: 0x24c6e6,
    emissiveIntensity: 0.58,
    transparent: true,
    opacity: 0.86,
    rimColor: 0xb6fcff,
    rimStrength: 0.92,
  });
  const toqueGeo = makeCenteredLathe(
    [
      [0.36, 0.0],
      [0.38, 0.22],
      [0.54, 0.44],
      [0.62, 0.72],
      [0.52, 0.92],
      [0.26, 0.98],
      [0.001, 1.00],
    ],
    40
  );
  const tp = toqueGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i);
    const y = tp.getY(i);
    const z = tp.getZ(i);
    const ang = Math.atan2(z, x);
    const puffEnv = THREE.MathUtils.clamp((y + 0.30) / 0.76, 0, 1);
    const flute = 1 + Math.sin(ang * 8) * 0.115 * puffEnv;
    tp.setX(i, x * flute);
    tp.setZ(i, z * flute);
  }
  toqueGeo.computeVertexNormals();
  toqueGeo.computeBoundingBox();
  const toque = new THREE.Mesh(toqueGeo, holoToqueMat);
  toque.name = 'boss_holo_toque';
  toque.position.set(0, 1.12, -0.02);
  addBalancedOutline(toque, 0.011, 0x16789c);
  const toqueHalo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.026, 8, 24), cyanGlow);
  toqueHalo.rotation.x = Math.PI / 2;
  toqueHalo.position.set(0, 0.62, -0.02);
  head.add(toque, toqueHalo);

  // HEROIC TALL ARMORED JUGGERNAUT LEGS (1.92m hip height -> ~43% leg proportion!) + CYBER-GAUNTLET & PLASMA CLEAVER!
  const limbs: THREE.Object3D[] = [];
  let kneeL: THREE.Object3D | undefined;
  let kneeR: THREE.Object3D | undefined;
  let elbowL: THREE.Object3D | undefined;
  let elbowR: THREE.Object3D | undefined;
  let weaponPivot: THREE.Object3D | undefined;
  let weaponSpinner: THREE.Object3D | undefined;
  let telegraphGlow: THREE.Object3D | undefined;

  for (const side of [-1, 1]) {
    // Sculpted Contoured Heroic Armored Legs (+25% taller, ~45% body height — NO straight stove-pipes!)
    const leg = new THREE.Group();
    leg.position.set(side * 0.56, 2.04, 0);
    leg.rotation.z = side * 0.06;
    const thighGeo = makeCenteredLathe(
      [
        [0.24, 0.0],
        [0.34, 0.32],
        [0.36, 0.72],
        [0.30, 1.04],
      ],
      16
    );
    const thigh = new THREE.Mesh(thighGeo, darkAlloy);
    thigh.position.y = -0.52;
    addBalancedOutline(thigh, 0.014);
    const thighArmor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.28, 0.78, 12, 1, true, -Math.PI * 0.45, Math.PI * 0.90),
      coatMat
    );
    thighArmor.position.set(side * 0.02, -0.50, 0.04);
    addBalancedOutline(thighArmor, 0.010);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -1.04, 0);
    const kneeGreave = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.38, 0.26), darkAlloy);
    kneeGreave.position.set(0, 0.02, 0.22);
    addBalancedOutline(kneeGreave, 0.011);
    const kneeGoldCap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.28), goldMat);
    kneeGoldCap.position.set(0, 0.15, 0.23);
    const shinGeo = makeCenteredLathe(
      [
        [0.27, 0.0],
        [0.36, 0.24],
        [0.32, 0.66],
        [0.25, 0.88],
      ],
      16
    );
    const shin = new THREE.Mesh(shinGeo, darkAlloy);
    shin.position.y = -0.44;
    addBalancedOutline(shin, 0.014);
    const shinTrimPlate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.64, 0.12), goldMat);
    shinTrimPlate.position.set(0, -0.44, 0.30);
    addBalancedOutline(shinTrimPlate, 0.006);
    const boot = makeArmoredSabatonBoot(darkAlloy, goldMat, 1.92);
    boot.position.set(0, -0.86, 0.08);

    kneePivot.add(kneeGreave, kneeGoldCap, shin, shinTrimPlate, boot);
    leg.add(thigh, thighArmor, kneePivot);
    g.add(leg);
    limbs.push(leg);
    if (side === -1) kneeL = kneePivot;
    else kneeR = kneePivot;

    // Sculpted Tapered Armored Arms + Beveled Flared Gold-Trimmed Gauntlets (ZERO donut-ring sausages!)
    const arm = new THREE.Group();
    arm.position.set(side * 1.40, 1.56, 0.06);
    const upperGeo = makeCenteredLathe(
      [
        [0.20, 0.0],
        [0.27, 0.28],
        [0.29, 0.56],
        [0.22, 0.72],
      ],
      14
    );
    const upper = new THREE.Mesh(upperGeo, darkAlloy);
    upper.position.set(0, -0.34, 0.06);
    upper.rotation.x = -0.20;
    addBalancedOutline(upper, 0.014);
    const bicepGuard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.28), coatMat);
    bicepGuard.position.set(side * 0.18, -0.32, 0.06);
    addBalancedOutline(bicepGuard, 0.008);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.68, 0.14);
    elbow.rotation.x = -0.58;
    const elbowPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.28, 10), steelMat);
    elbowPiston.rotation.z = Math.PI / 2;
    const gauntletGeo = makeCenteredLathe(
      [
        [0.19, 0.0],
        [0.24, 0.20],
        [0.31, 0.54],
        [0.28, 0.64],
      ],
      14
    );
    const gauntlet = new THREE.Mesh(gauntletGeo, darkAlloy);
    gauntlet.position.set(0, -0.32, 0);
    addBalancedOutline(gauntlet, 0.014);
    const cuffBevel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.42), goldMat);
    cuffBevel.position.set(0, -0.10, 0.02);
    addBalancedOutline(cuffBevel, 0.008);
    const wristPlate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.36), goldMat);
    wristPlate.position.set(0, -0.56, 0.02);
    elbow.add(elbowPiston, gauntlet, cuffBevel, wristPlate);

    if (side === 1) {
      // HEAVY 5-FINGERED CYBER-GAUNTLET WITH INTEGRATED PLASMA EMITTER VENT (exact gordon_x9_rig_sheet.png — ZERO spirograph!)
      const cyberHand = new THREE.Group();
      cyberHand.position.set(0, -0.68, 0.08);
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.24), darkAlloy);
      addBalancedOutline(palm, 0.011);
      const knucklePlate = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.09, 0.14), goldMat);
      knucklePlate.position.set(0, -0.04, 0.12);
      const forearmDisplay = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.30, 0.08), cyanGlow);
      forearmDisplay.position.set(0.24, 0.36, 0.02);
      const plasmaBand = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.036, 8, 18), magentaGlow);
      plasmaBand.rotation.x = Math.PI / 2;
      plasmaBand.position.set(0, 0.26, 0);
      cyberHand.add(palm, knucklePlate, forearmDisplay, plasmaBand);

      for (let f = 0; f < 4; f++) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.17, 4, 6), darkAlloy);
        finger.rotation.x = Math.PI * 0.36;
        finger.position.set(-0.095 + f * 0.064, -0.14, 0.14);
        addBalancedOutline(finger, 0.005);
        cyberHand.add(finger);
      }
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.15, 4, 6), goldMat);
      thumb.rotation.set(0.26, 0, 0.72);
      thumb.position.set(-0.16, -0.02, 0.10);
      cyberHand.add(thumb);

      // Weapon Emitter Pivot right at the Cyber-Gauntlet Palm Plasma Core!
      weaponPivot = new THREE.Group();
      weaponPivot.position.set(0, -0.16, 0.18);
      weaponSpinner = new THREE.Group();
      const palmEmitterCore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 16), cyanGlow);
      palmEmitterCore.rotation.x = Math.PI / 2;
      const emitterRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.028, 8, 18), magentaGlow);
      weaponSpinner.add(palmEmitterCore, emitterRing);

      telegraphGlow = new THREE.Group();
      telegraphGlow.visible = false;
      const vortexRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.042, 8, 24), cyanGlow);
      vortexRing1.position.set(0, 0, 0.20);
      const vortexRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.038, 8, 20), magentaGlow);
      vortexRing2.position.set(0, 0, 0.34);
      telegraphGlow.add(vortexRing1, vortexRing2);

      weaponPivot.add(weaponSpinner, telegraphGlow);
      cyberHand.add(weaponPivot);
      elbow.add(cyberHand);
    } else {
      // ARTICULATED HEAVY CYBER-GAUNTLET HAND gripping Iconic Notched Iridescent Cyan-to-Magenta Plasma Butcher's Cleaver!
      const handGroup = new THREE.Group();
      handGroup.position.set(0, -0.68, 0.08);
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.22), darkAlloy);
      addBalancedOutline(palm, 0.010);
      const knuckleBar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.075, 0.11), goldMat);
      knuckleBar.position.set(0, -0.04, 0.11);
      handGroup.add(palm, knuckleBar);
      for (let f = 0; f < 4; f++) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.15, 4, 6), darkAlloy);
        finger.rotation.x = Math.PI * 0.44;
        finger.position.set(-0.085 + f * 0.056, -0.10, 0.13);
        handGroup.add(finger);
      }
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.040, 0.13, 4, 6), goldMat);
      thumb.rotation.set(0.3, 0, -0.75);
      thumb.position.set(0.13, -0.02, 0.09);
      handGroup.add(thumb);
      elbow.add(handGroup);

      const cleaverGroup = new THREE.Group();
      cleaverGroup.position.set(-0.04, -0.74, 0.20);
      cleaverGroup.rotation.set(Math.PI * 0.44, -0.30, -0.24);

      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.20, 0.58), darkAlloy);
      handle.position.set(0, 0.10, 0.06);
      addBalancedOutline(handle, 0.009);
      for (const rz of [-0.14, 0.06, 0.22]) {
        const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.15, 8), goldMat);
        rivet.rotation.z = Math.PI / 2;
        rivet.position.set(0, 0.10, rz);
        cleaverGroup.add(rivet);
      }
      const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.28, 0.13), goldMat);
      bolster.position.set(0, 0.06, 0.36);

      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(0, 0);
      bladeShape.lineTo(1.94, 0.05);
      bladeShape.lineTo(2.04, 0.96);
      bladeShape.lineTo(0, 0.84);
      bladeShape.closePath();
      const holePath = new THREE.Path();
      holePath.absarc(1.72, 0.72, 0.115, 0, Math.PI * 2, false);
      bladeShape.holes.push(holePath);

      const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
        depth: 0.072,
        bevelEnabled: true,
        bevelSize: 0.020,
        bevelThickness: 0.020,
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
        emissiveIntensity: 0.38,
        metalness: 0.48,
        roughness: 0.22,
        rimColor: 0xff52b8,
        rimStrength: 0.90,
      });
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.rotation.y = Math.PI / 2;
      blade.position.set(-0.036, -0.42, 2.14);
      addBalancedOutline(blade, 0.012);

      const edgeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.090, 0.085, 1.82), magentaGlow);
      edgeStrip.position.set(0, -0.44, 1.24);

      cleaverGroup.add(handle, bolster, blade, edgeStrip);
      elbow.add(cleaverGroup);
    }

    arm.add(upper, bicepGuard, elbow);
    torsoPivot.add(arm);
    limbs.push(arm);
    if (side === -1) elbowL = elbow;
    else elbowR = elbow;
  }

  const frostSplatters = buildFrostingSplatters(
    [
      [0.60, 1.44, 0.94, 0.30],
      [-0.56, 0.96, 0.92, 0.29],
      [0.06, 0.68, 0.98, 0.27],
      [1.38, 1.94, 0.26, 0.28],
      [-1.36, 1.90, 0.26, 0.27],
      [-0.24, 2.58, 0.68, 0.20],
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
    subLimbs: {
      kneeL,
      kneeR,
      elbowL,
      elbowR,
      weaponPivot,
      weaponSpinner,
      telegraphGlow,
      toqueHalo,
      frostSplatters,
      phase1Armor,
    },
    hitFlashMaterials: [coatMat, cyberChestMat, faceMat],
  };
}
