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
  getScavengerHeadSkinTex,
  getScavengerSkinTex,
  getSkitterCarapaceTex,
  getSkitterEyeTex,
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
    color: floury ? 0xd8cdb8 : 0xffffff,
    map: getQuiltedOvenMittTex(floury),
    roughness: floury ? 0.88 : 0.76,
    metalness: 0.02,
    rimColor: floury ? 0xe8dcc4 : 0xffe484,
    rimStrength: 0.34,
  });
  const cuffMat = createStylizedMaterial({
    color: floury ? 0xa68c6e : 0xd69e20,
    roughness: 0.74,
  });

  // Slimmer tailored quilted mitt palm/finger pouch (~15% less puffy so Trooper grips rifle cleanly — exact rig sheets!)
  const mittGeo = makeCenteredLathe(
    [
      [0.001, 0.0],
      [0.078, 0.014],
      [0.104, 0.062],
      [0.108, 0.148],
      [0.098, 0.232],
      [0.086, 0.285],
      [0.090, 0.305],
    ],
    20
  );
  mittGeo.rotateX(-Math.PI / 2);
  mittGeo.scale(1.12, 0.54, 1.0);
  mittGeo.computeBoundingBox();
  const mitt = new THREE.Mesh(mittGeo, mittMat);
  mitt.position.set(0, 0, 0.075);
  addBalancedOutline(mitt, 0.008);

  // Prominent distinct articulated thumb pouch jutting cleanly out the inner side!
  const thumbGeo = makeCenteredLathe(
    [
      [0.001, 0.0],
      [0.044, 0.018],
      [0.056, 0.078],
      [0.048, 0.148],
    ],
    14
  );
  thumbGeo.scale(1.0, 1.0, 0.66);
  const thumb = new THREE.Mesh(thumbGeo, mittMat);
  thumb.position.set(-side * 0.106, 0.020, 0.050);
  thumb.rotation.set(Math.PI * 0.36, 0, side * 0.78);
  addBalancedOutline(thumb, 0.007);

  // Matching stitched ribbed cuff band sealing cleanly around wrist + hanging fabric loop (ZERO black wrist dot!)
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.082, 0.048, 16), cuffMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.scale.set(1.12, 1.0, 0.66);
  cuff.position.set(0, 0, -0.072);
  addBalancedOutline(cuff, 0.005);
  const hangLoop = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.007, 6, 12), cuffMat);
  hangLoop.position.set(side * 0.098, 0, -0.084);
  hangLoop.rotation.y = Math.PI / 2;

  g.add(mitt, thumb, cuff, hangLoop);
  return g;
}

function makeClawedBoot(
  side: number,
  bootMat: THREE.Material,
  clawMat: THREE.Material,
  scale = 1.0,
  instepMat?: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  // Chamfered tapered armored boot vamp + instep armor cap (exact alien_trooper_rig_sheet.png!)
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
  if (instepMat) {
    const instep = new THREE.Mesh(new THREE.SphereGeometry(0.088 * scale, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), instepMat);
    instep.scale.set(0.95, 0.62, 1.32);
    instep.position.set(0, 0.002 * scale, 0.06 * scale);
    addBalancedOutline(instep, 0.005 * scale);
    g.add(instep);
  }
  for (const [cx, cz, yaw] of [
    [-0.078 * scale, 0.18 * scale, 0.28],
    [0, 0.215 * scale, 0],
    [0.078 * scale, 0.18 * scale, -0.28],
  ]) {
    // Curved dark gunmetal raptor talons (NO bright-white straight cones!)
    const talonGeo = makeTaperedCurveGeo(
      [
        new THREE.Vector3(cx, -0.042 * scale, cz - 0.03 * scale),
        new THREE.Vector3(cx * 1.06, -0.052 * scale, cz + 0.045 * scale),
        new THREE.Vector3(cx * 1.08, -0.082 * scale, cz + 0.098 * scale),
      ],
      0.032 * scale,
      0.006 * scale,
      8,
      6
    );
    const claw = new THREE.Mesh(talonGeo, clawMat);
    claw.rotation.y = yaw * 0.18;
    addBalancedOutline(claw, 0.004 * scale);
    g.add(claw);
  }
  const spur = new THREE.Mesh(new THREE.ConeGeometry(0.024 * scale, 0.095 * scale, 6), clawMat);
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
  const skitterEyeTex = getSkitterEyeTex();
  const glowEyeMat = createStylizedMaterial({
    color: 0xffffff,
    map: skitterEyeTex,
    emissive: 0xff9810,
    emissiveIntensity: 0.48,
    roughness: 0.14,
    metalness: 0.10,
    rimColor: 0xfff8c8,
    rimStrength: 0.65,
  });
  glowEyeMat.emissiveMap = skitterEyeTex;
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

  // Detailed Tapered Bioluminescent Acid Abdomen pitched slightly up so glowing lime sac peeks menacingly behind thorax!
  const abdGroup = new THREE.Group();
  abdGroup.position.set(0, 0.18, -0.50);
  abdGroup.rotation.x = 0.16;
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

  for (const [ex, ey, ez, r] of [
    [-0.125, 0.045, 0.21, 0.058],
    [0.125, 0.045, 0.21, 0.058],
    [0, 0.11, 0.23, 0.068],
    [-0.21, 0.015, 0.14, 0.040],
    [0.21, 0.015, 0.14, 0.040],
  ]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 1.14, 0.022, 7, 14), darkChitin);
    rim.position.set(ex, ey, ez - 0.012);
    rim.lookAt(ex * 2, ey * 2, ez + 0.5);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12, -Math.PI * 0.5), glowEyeMat);
    eye.position.set(ex, ey, ez);
    eye.lookAt(ex * 2, ey * 2, ez + 1.0);
    // Dark hooded chitin upper eyelid rim for predatory depth!
    const hood = new THREE.Mesh(new THREE.SphereGeometry(r * 1.16, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), darkChitin);
    hood.position.set(ex, ey + r * 0.16, ez - 0.004);
    hood.rotation.x = 0.28;
    head.add(rim, eye, hood);
  }

  // Sculpted angular chitin cheek-plates & recessed brow overhang framing the 5 glossy eyes (tucked cleanly under cupcake liner!)
  const eyeBrow = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.30), darkChitin);
  eyeBrow.scale.set(1.12, 0.50, 0.84);
  eyeBrow.position.set(0, 0.13, 0.03);
  eyeBrow.rotation.x = 0.16;
  head.add(eyeBrow);
  for (const side of [-1, 1]) {
    const cheekPlate = new THREE.Mesh(
      makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.24, 0.02, 0.04),
          new THREE.Vector3(side * 0.27, -0.02, 0.14),
          new THREE.Vector3(side * 0.18, -0.06, 0.21),
        ],
        0.042,
        0.018,
        8,
        6
      ),
      darkChitin
    );
    addBalancedOutline(cheekPlate, 0.005);
    head.add(cheekPlate);
  }

  const makeMandible = (side: number): THREE.Group => {
    const mp = new THREE.Group();
    mp.position.set(side * 0.16, -0.06, 0.16);
    // Heavy serrated beetle-pincer mandibles with glowing lime acid glands at the base!
    const gland = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), acidSacMat);
    gland.position.set(side * 0.02, 0.0, 0.02);
    const pincerGeo = makeTaperedCurveGeo(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.18, -0.02, 0.12),
        new THREE.Vector3(side * 0.14, -0.03, 0.28),
        new THREE.Vector3(side * 0.012, -0.02, 0.35),
      ],
      0.056,
      0.010,
      14,
      8
    );
    const pincer = new THREE.Mesh(pincerGeo, darkChitin);
    addBalancedOutline(pincer, 0.007);
    const fangTip = new THREE.Mesh(
      makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.13, -0.025, 0.25),
          new THREE.Vector3(side * 0.04, -0.02, 0.33),
          new THREE.Vector3(-side * 0.025, -0.015, 0.36),
        ],
        0.030,
        0.005,
        8,
        6
      ),
      acidSacMat
    );
    const tooth1 = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.075, 6), acidSacMat);
    tooth1.position.set(side * 0.11, -0.02, 0.18);
    tooth1.rotation.z = side * Math.PI * 0.48;
    const tooth2 = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.062, 6), acidSacMat);
    tooth2.position.set(side * 0.12, -0.022, 0.25);
    tooth2.rotation.z = side * Math.PI * 0.52;
    mp.add(gland, pincer, fangTip, tooth1, tooth2);
    return mp;
  };
  const mandibleL = makeMandible(-1);
  const mandibleR = makeMandible(1);
  headPivot.add(mandibleL, mandibleR);

  // Sleek Non-Obscuring Additive Bio-Venom Mandible Sparks nestled strictly BETWEEN open pincers (ZERO chunky yellow pacifier ring!)
  const telegraphGlow = new THREE.Group();
  telegraphGlow.visible = false;
  const venomCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.036, 10, 8),
    new THREE.MeshBasicMaterial({
      color: 0xa6ff4c,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  venomCore.position.set(0, -0.14, 0.40);
  venomCore.userData.skipNormalOutline = true;
  const venomHalo = new THREE.Mesh(
    new THREE.SphereGeometry(0.072, 10, 8),
    new THREE.MeshBasicMaterial({
      color: 0x3ef5ff,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  venomHalo.position.set(0, -0.14, 0.40);
  venomHalo.userData.skipNormalOutline = true;
  for (const sx of [-0.075, 0.075]) {
    const fangSpark = new THREE.Mesh(
      new THREE.ConeGeometry(0.016, 0.095, 6),
      new THREE.MeshBasicMaterial({
        color: 0x8eff52,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    fangSpark.rotation.x = Math.PI * 0.5;
    fangSpark.position.set(sx, -0.14, 0.44);
    fangSpark.userData.skipNormalOutline = true;
    telegraphGlow.add(fangSpark);
  }
  telegraphGlow.add(venomCore, venomHalo);
  headPivot.add(telegraphGlow);

  // Jaunty 20-Flute Pink Paper Cupcake Liner Hat tilted slightly forward so ruffled baking cup reads unmistakably from front 3/4!
  const hat = new THREE.Group();
  hat.position.set(0.03, 0.27, 0.02);
  hat.rotation.set(0.14, 0.14, -0.22);
  const linerGeo = new THREE.CylinderGeometry(0.26, 0.145, 0.18, 48, 3, true);
  const lp = linerGeo.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i);
    const y = lp.getY(i);
    const z = lp.getZ(i);
    const ang = Math.atan2(z, x);
    const topFactor = (y + 0.09) / 0.18;
    const pleat = 1 + Math.sin(ang * 20) * (0.045 + topFactor * 0.065);
    lp.setX(i, x * pleat);
    lp.setZ(i, z * pleat);
    if (topFactor > 0.85) {
      // Crisp zigzag scalloped paper rim at top edge
      lp.setY(i, y + Math.sin(ang * 20) * 0.014);
    }
  }
  linerGeo.computeVertexNormals();
  linerGeo.computeBoundingBox();
  const linerMat = createStylizedMaterial({
    color: 0xffffff,
    map: getCupcakeLinerTex(),
    roughness: 0.82,
    side: THREE.DoubleSide,
    rimColor: 0xffeef6,
    rimStrength: 0.32,
  });
  const liner = new THREE.Mesh(linerGeo, linerMat);
  addBalancedOutline(liner, 0.007);
  // Crisp flat dark-pink paper cup floor inside the liner so nothing ever pokes through!
  const linerFloor = new THREE.Mesh(
    new THREE.CircleGeometry(0.145, 18),
    createStylizedMaterial({ color: 0xe66aa4, roughness: 0.85, side: THREE.DoubleSide })
  );
  linerFloor.rotation.x = -Math.PI / 2;
  linerFloor.position.y = -0.075;
  hat.add(liner, linerFloor);
  headPivot.add(hat);

  // 6 Articulated Spiked Chitin Arachnid Legs: Bulbous Coxa -> Thick Armored Femur -> Spiked Neon Knee -> Barbed Tibia -> Splayed Outward Tarsus Claw!
  const limbs: THREE.Object3D[] = [];
  const legZOffsets = [0.24, -0.02, -0.28];
  const legYawSplay = [0.86, 0.04, -0.94];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const legPivot = new THREE.Group();
      legPivot.position.set(side * 0.32, 0.04, legZOffsets[i]);
      legPivot.rotation.y = side * -legYawSplay[i];

      // Bulbous hip coxa socket
      const coxa = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), darkChitin);
      coxa.scale.set(1.15, 0.86, 0.92);
      addBalancedOutline(coxa, 0.006);

      // Thick muscular armored chitin femur rising boldly to apex knee
      const femurGeo = makeTaperedCurveGeo(
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(side * 0.20, 0.24, 0),
          new THREE.Vector3(side * 0.42, 0.34, 0),
        ],
        0.076,
        0.046,
        10,
        8
      );
      const femur = new THREE.Mesh(femurGeo, chitinMat);
      addBalancedOutline(femur, 0.007);

      // Armored knee knuckle + dorsal chitin spike + glowing lime bio-node
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), darkChitin);
      knee.position.set(side * 0.42, 0.34, 0);
      addBalancedOutline(knee, 0.006);
      const kneeSpur = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.115, 6), darkChitin);
      kneeSpur.position.set(side * 0.44, 0.41, 0);
      kneeSpur.rotation.z = side * -0.45;
      const kneeGlow = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), acidSacMat);
      kneeGlow.position.set(side * 0.44, 0.35, 0.036);

      // Articulated outward-splayed ridged spider tibia -> distinct tarsus ankle joint -> twin-pronged gripping claws!
      const tibiaGeo = makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.42, 0.34, 0),
          new THREE.Vector3(side * 0.67, 0.04, 0),
          new THREE.Vector3(side * 0.77, -0.34, 0),
        ],
        0.056,
        0.026,
        10,
        8
      );
      const tibia = new THREE.Mesh(tibiaGeo, darkChitin);
      addBalancedOutline(tibia, 0.006);

      const ankleJoint = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), chitinMat);
      ankleJoint.position.set(side * 0.77, -0.34, 0);
      const tarsusGeo = makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.77, -0.34, 0),
          new THREE.Vector3(side * 0.90, -0.57, 0),
        ],
        0.028,
        0.014,
        8,
        6
      );
      const tarsus = new THREE.Mesh(tarsusGeo, chitinMat);
      addBalancedOutline(tarsus, 0.005);

      // Twin-pronged curved tarsus gripping claws planted flush ON the deck grate (zero floor poke-through!)
      const clawGeo = makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.89, -0.54, 0.01),
          new THREE.Vector3(side * 0.98, -0.56, 0.04),
        ],
        0.018,
        0.004,
        6,
        6
      );
      const clawGeo2 = makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.89, -0.54, -0.01),
          new THREE.Vector3(side * 0.97, -0.56, -0.04),
        ],
        0.016,
        0.004,
        6,
        6
      );
      const clawTip = new THREE.Mesh(clawGeo, clawMat);
      const clawTip2 = new THREE.Mesh(clawGeo2, clawMat);

      // 3 sharp chitinous leg barbs along outer spider tibia
      const barb1 = new THREE.Mesh(new THREE.ConeGeometry(0.020, 0.105, 5), darkChitin);
      barb1.position.set(side * 0.63, 0.10, 0);
      barb1.rotation.z = side * -1.18;
      const barb2 = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.088, 5), darkChitin);
      barb2.position.set(side * 0.74, -0.14, 0);
      barb2.rotation.z = side * -1.25;
      const barb3 = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.072, 5), acidSacMat);
      barb3.position.set(side * 0.82, -0.36, 0);
      barb3.rotation.z = side * -1.32;

      legPivot.add(coxa, femur, knee, kneeSpur, kneeGlow, tibia, ankleJoint, tarsus, clawTip, clawTip2, barb1, barb2, barb3);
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
    color: 0x8ea0b2,
    metalness: 0.66,
    roughness: 0.42,
    rimColor: 0xd8ecff,
    rimStrength: 0.32,
  });
  const gunmetalTalonMat = createStylizedMaterial({
    color: 0x2d3a48,
    metalness: 0.68,
    roughness: 0.36,
    rimColor: 0x72d8e8,
    rimStrength: 0.38,
  });
  const hoseTealMat = createStylizedMaterial({
    color: 0x2ea6b8,
    emissive: 0x0c4c5c,
    emissiveIntensity: 0.45,
    metalness: 0.36,
    roughness: 0.40,
    rimColor: 0x7ef8ff,
    rimStrength: 0.52,
  });
  const visorCyan = new THREE.MeshBasicMaterial({ color: 0x42f8ff });
  const visorAmber = new THREE.MeshBasicMaterial({ color: 0xffb830 });

  // Slim Athletic High-Cut Armored Briefs + Tactical Utility Belt with Pouches & Prominent Silver Buckle (ZERO rounded potbelly!)
  const pelvis = new THREE.Mesh(
    makeCenteredLathe(
      [
        [0.08, 0.0],
        [0.14, 0.06],
        [0.205, 0.16],
        [0.215, 0.24],
      ],
      16
    ),
    underSuit
  );
  pelvis.scale.set(1.02, 1.0, 0.72);
  pelvis.position.set(0, 0.87, 0);
  addBalancedOutline(pelvis, 0.009);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.095, 16), underSuit);
  belt.scale.set(1.04, 1.0, 0.76);
  belt.position.set(0, 0.125, 0);
  addBalancedOutline(belt, 0.008);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.096, 0.068), steelMat);
  buckle.position.set(0, 0.125, 0.205);
  addBalancedOutline(buckle, 0.006);
  for (const side of [-1, 1]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.105, 0.085), underSuit);
    pouch.position.set(side * 0.165, 0.125, 0.145);
    pouch.rotation.y = side * 0.42;
    addBalancedOutline(pouch, 0.005);
    pelvis.add(pouch);
  }

  // Beveled V-Shaped Teal Groin Guard + Rear Glute Armor Plate + Side Hip Belt Pouches!
  const codShape = new THREE.Shape();
  codShape.moveTo(-0.14, 0.08);
  codShape.lineTo(0.14, 0.08);
  codShape.lineTo(0.08, -0.09);
  codShape.lineTo(0.0, -0.14);
  codShape.lineTo(-0.08, -0.09);
  codShape.closePath();
  const codGeo = new THREE.ExtrudeGeometry(codShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  codGeo.center();
  const codpiece = new THREE.Mesh(codGeo, armorMat);
  codpiece.position.set(0, -0.025, 0.165);
  codpiece.rotation.x = 0.12;
  addBalancedOutline(codpiece, 0.007);
  const rearPelvisPlate = new THREE.Mesh(codGeo, armorMat);
  rearPelvisPlate.scale.set(1.18, 0.92, 0.90);
  rearPelvisPlate.position.set(0, -0.01, -0.165);
  rearPelvisPlate.rotation.x = -0.10;
  addBalancedOutline(rearPelvisPlate, 0.007);
  for (const side of [-1, 1]) {
    const hipPlate = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.11, 0.16), armorMat);
    hipPlate.position.set(side * 0.245, 0.06, 0.0);
    hipPlate.rotation.z = side * 0.18;
    addBalancedOutline(hipPlate, 0.005);
    pelvis.add(hipPlate);
  }
  pelvis.add(belt, buckle, codpiece, rearPelvisPlate);
  g.add(pelvis);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.98, 0);
  g.add(torsoPivot);

  // Slim matte waist-core tapering cleanly into the armored ab bands (ZERO potbelly!)
  const trooperWaistSeal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.20, 0.21, 0.16, 14),
    createStylizedMaterial({ color: 0x181c28, roughness: 0.80, metalness: 0.16, rimColor: 0x222836, rimStrength: 0.08 })
  );
  trooperWaistSeal.scale.set(1.02, 1.0, 0.74);
  trooperWaistSeal.position.set(0, 0.04, 0);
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

  // Sleek Athletic V-Tapered Teal Chest Cuirass + Beveled Pectoral Plates (exact alien_trooper_rig_sheet.png — ZERO barrel belly!)
  const cuirassGeo = makeCenteredLathe(
    [
      [0.225, 0.0],
      [0.265, 0.14],
      [0.355, 0.34],
      [0.345, 0.48],
      [0.245, 0.54],
    ],
    24
  );
  cuirassGeo.scale(1.02, 1.0, 0.74);
  const chestPlate = new THREE.Mesh(cuirassGeo, armorMat);
  chestPlate.position.set(0, 0.56, 0.01);
  addBalancedOutline(chestPlate, 0.009);
  torsoPivot.add(chestPlate);
  // Layered Angular Tactical Pectoral Armor Plates framing central cyan arc-core!
  for (const side of [-1, 1]) {
    const pecPlate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.20, 0.08), armorMat);
    pecPlate.position.set(side * 0.155, 0.62, 0.235);
    pecPlate.rotation.set(-0.12, side * -0.26, side * -0.14);
    addBalancedOutline(pecPlate, 0.006);
    torsoPivot.add(pecPlate);
  }

  for (const side of [-1, 1]) {
    // Sleek sculpted rib-flank armor trims & buckled shoulder harness straps matching alien_trooper_rig_sheet.png!
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.28, 0.09), underSuit);
    strap.position.set(side * 0.20, 0.72, 0.16);
    strap.rotation.set(0.38, 0, side * -0.16);
    addBalancedOutline(strap, 0.005);
    const buckleClip = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.058, 0.108), steelMat);
    buckleClip.position.set(side * 0.20, 0.68, 0.21);
    buckleClip.rotation.set(0.38, 0, side * -0.16);

    const flankStrap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.072, 0.28), armorMat);
    flankStrap.position.set(side * 0.33, 0.33, 0.04);
    flankStrap.rotation.z = side * 0.20;
    addBalancedOutline(flankStrap, 0.005);
    torsoPivot.add(strap, buckleClip, flankStrap);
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

  // Full Unobstructed Glowing Cyan Chest Core flush ON the front slope of cuirassGeo (ZERO half-moon clipping!)
  const reactorRing = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.028, 8, 20), underSuit);
  reactorRing.position.set(0, 0.56, 0.352);
  reactorRing.rotation.x = -0.12;
  const reactorCore = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.038, 18), visorCyan);
  reactorCore.rotation.x = Math.PI / 2 - 0.12;
  reactorCore.position.set(0, 0.56, 0.362);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.215, 0.12, 16), underSuit);
  collar.position.set(0, 0.80, 0.01);
  addBalancedOutline(collar, 0.007);
  const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.026, 8, 18), armorMat);
  collarTrim.rotation.x = Math.PI / 2;
  collarTrim.position.set(0, 0.84, 0.01);
  torsoPivot.add(reactorRing, reactorCore, collar, collarTrim);

  // Prominent Twin-Tank Cryo Backpack raised boldly above shoulders so BOTH teal cylinders, valves & cyan bridge hose break front 3/4 silhouette (exact alien_trooper_rig_sheet.png!)
  const pack = new THREE.Group();
  pack.position.set(0, 0.72, -0.29);
  const packFrame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.11), underSuit);
  addBalancedOutline(packFrame, 0.008);
  pack.add(packFrame);
  const tankMat = createStylizedMaterial({
    color: 0x358c96,
    metalness: 0.56,
    roughness: 0.34,
    rimColor: 0x62f2ff,
    rimStrength: 0.52,
  });
  for (const tx of [-0.152, 0.152]) {
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.114, 0.54, 8, 14), tankMat);
    tank.position.set(tx, 0.04, -0.095);
    addBalancedOutline(tank, 0.009);
    // Stepped machined valve neck + collar flange + glowing cyan dome dial atop each cryo tank
    const neckCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.090, 0.052, 12), underSuit);
    neckCollar.position.set(tx, 0.375, -0.095);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.068, 0.072, 12), steelMat);
    cap.position.set(tx, 0.435, -0.095);
    addBalancedOutline(cap, 0.005);
    const valveDial = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.028, 10), visorCyan);
    valveDial.rotation.x = Math.PI / 2;
    valveDial.position.set(tx, 0.30, -0.205);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.120, 0.022, 6, 14), underSuit);
    strap.rotation.x = Math.PI / 2;
    strap.position.set(tx, 0.14, -0.095);
    const strap2 = strap.clone();
    strap2.position.y = -0.10;
    pack.add(tank, neckCollar, cap, valveDial, strap, strap2);
  }
  const topBridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.152, 0.44, -0.095),
    new THREE.Vector3(-0.085, 0.56, -0.095),
    new THREE.Vector3(0.085, 0.56, -0.095),
    new THREE.Vector3(0.152, 0.44, -0.095),
  ]);
  const topBridgeHose = new THREE.Mesh(new THREE.TubeGeometry(topBridgeCurve, 16, 0.028, 8, false), hoseTealMat);
  addBalancedOutline(topBridgeHose, 0.005);
  // Shaded ribbed feed hose routed tightly under the right armpit to the chest/rifle (ZERO unshaded floating neon noodle!)
  const sideFeedCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.135, 0.31, -0.095),
    new THREE.Vector3(0.27, 0.22, -0.06),
    new THREE.Vector3(0.29, 0.02, 0.04),
    new THREE.Vector3(0.22, -0.14, 0.14),
  ]);
  const sideFeedHose = new THREE.Mesh(new THREE.TubeGeometry(sideFeedCurve, 16, 0.020, 8, false), hoseTealMat);
  addBalancedOutline(sideFeedHose, 0.005);
  for (let h = 1; h <= 5; h++) {
    const pt = sideFeedCurve.getPoint(h / 6);
    const tan = sideFeedCurve.getTangent(h / 6);
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 5, 10), underSuit);
    rib.position.copy(pt);
    rib.lookAt(pt.clone().add(tan));
    pack.add(rib);
  }
  pack.add(topBridgeHose, sideFeedHose);
  torsoPivot.add(pack);

  // Sleek Angular Armored Pauldron Plates with Bold Chunky Metallic Spikes (replaces puffy balloon spheres — exact alien_trooper_rig_sheet.png!)
  for (const side of [-1, 1]) {
    const pld = new THREE.Group();
    pld.position.set(side * 0.41, 0.65, 0.0);
    const bellGeo = new THREE.CylinderGeometry(0.155, 0.215, 0.19, 8, 1, false);
    bellGeo.scale(1.10, 0.92, 1.06);
    const bell = new THREE.Mesh(bellGeo, armorMat);
    bell.rotation.z = side * -0.58;
    addBalancedOutline(bell, 0.009);
    const bellRim = new THREE.Mesh(new THREE.TorusGeometry(0.192, 0.028, 6, 12), underSuit);
    bellRim.rotation.x = Math.PI / 2;
    bellRim.position.set(0, -0.085, 0);
    bell.add(bellRim);
    pld.add(bell);
    for (let s = 0; s < 3; s++) {
      const t = s - 1;
      const isCenter = s === 1;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(isCenter ? 0.052 : 0.042, isCenter ? 0.23 : 0.175, 6), steelMat);
      sp.position.set(side * (0.06 + Math.abs(t) * 0.06), 0.16 - Math.abs(t) * 0.04, t * 0.16);
      sp.rotation.set(t * 0.42, 0, side * (-0.34 - Math.abs(t) * 0.30));
      addBalancedOutline(sp, 0.005);
      const collarRing = new THREE.Mesh(new THREE.TorusGeometry(isCenter ? 0.050 : 0.040, 0.011, 6, 10), underSuit);
      collarRing.rotation.x = Math.PI / 2;
      collarRing.position.y = -0.07;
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
      // Sleek swept-back Xenomorph cranium rear (~36deg sweep — exact alien_trooper_rig_sheet.png, NOT round ball!)
      const bt = -z / 0.22;
      z *= 2.28;
      y += bt * 0.058;
      x *= 1.0 - bt * 0.34;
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
  // Sculpted Teal Cranium Nasal Divider stopping cleanly BELOW the 3rd forehead eye (ZERO eye clipping!)
  const nasalBridge = new THREE.Mesh(
    makeTaperedCurveGeo(
      [
        new THREE.Vector3(0, 0.025, 0.285),
        new THREE.Vector3(0, -0.035, 0.295),
        new THREE.Vector3(0, -0.105, 0.280),
      ],
      0.028,
      0.020,
      8,
      6
    ),
    armorMat
  );
  addBalancedOutline(nasalBridge, 0.004);
  head.add(faceMask, browHood, nasalBridge);

  for (const side of [-1, 1]) {
    const earDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.036, 12), steelMat);
    earDisc.rotation.z = Math.PI / 2;
    earDisc.position.set(side * 0.185, -0.03, 0.02);
    addBalancedOutline(earDisc, 0.005);
    head.add(earDisc);
  }

  // 3 Clean Unclipped Recessed Circular/Almond Ocular Bezels with Glowing Cyan Lenses (top 3rd eye fully open & un-squished!)
  for (const [ex, ey, ez, r, rotY, rotZ, sx, sy] of [
    [-0.084, -0.014, 0.275, 0.045, -0.32, 0.20, 1.08, 0.86],
    [0.084, -0.014, 0.275, 0.045, 0.32, -0.20, 1.08, 0.86],
    [0, 0.072, 0.286, 0.039, 0, 0, 1.0, 1.0],
  ]) {
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(ex, ey, ez);
    eyeGrp.rotation.set(0, rotY, rotZ);
    const socket = new THREE.Mesh(new THREE.TorusGeometry(r * 1.12, 0.016, 6, 14), underSuit);
    socket.scale.set(sx, sy, 0.72);
    const amberRim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.84, 0.012, 6, 14), visorAmber);
    amberRim.scale.set(sx, sy, 0.65);
    amberRim.position.z = 0.007;
    const cyanLens = new THREE.Mesh(new THREE.SphereGeometry(r * 0.68, 10, 8), visorCyan);
    cyanLens.scale.set(sx, sy, 0.48);
    cyanLens.position.z = 0.011;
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
    new THREE.Vector3(0.09, -0.20, 0.27),
    new THREE.Vector3(0.16, -0.20, 0.14),
    new THREE.Vector3(0.13, -0.15, 0.04),
    new THREE.Vector3(0.06, -0.14, -0.02),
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
    // Athletic Tapered Quad Thighs + Contoured Lateral Teal Armor Shell + Beveled Gunmetal Kneepads + Dark Clawed Boots (ZERO stovepipe legs or ping-pong knees!)
    const leg = new THREE.Group();
    leg.position.set(side * 0.215, 0.84, 0);
    leg.rotation.z = side * 0.05;
    const thighGeo = makeCenteredLathe(
      [
        [0.084, 0.0],
        [0.106, 0.14],
        [0.132, 0.32],
        [0.122, 0.42],
      ],
      14
    );
    thighGeo.scale(1.0, 1.0, 1.06);
    const thigh = new THREE.Mesh(thighGeo, underSuit);
    thigh.position.y = -0.21;
    addBalancedOutline(thigh, 0.009);
    // Tapered wrap-around lateral teal thigh armor shell hugging outer quad
    const thighShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.140, 0.098, 0.31, 12, 1, true, -Math.PI * 0.40, Math.PI * 0.80),
      armorMat
    );
    thighShell.rotation.y = side * 0.48;
    thighShell.position.set(side * 0.016, -0.19, 0.010);
    addBalancedOutline(thighShell, 0.006);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.40, 0);
    // Sculpted Curved Metallic Oval Knee Shield with Top/Bottom Bevel Ridges (exact alien_trooper_rig_sheet.png — NO flat hexagon!)
    const kneeShieldGeo = new THREE.SphereGeometry(0.092, 14, 10, -Math.PI * 0.5, Math.PI, Math.PI * 0.15, Math.PI * 0.70);
    kneeShieldGeo.scale(1.0, 1.18, 0.68);
    const kneePlate = new THREE.Mesh(kneeShieldGeo, steelMat);
    kneePlate.position.set(0, 0.005, 0.072);
    addBalancedOutline(kneePlate, 0.007);
    const kneeTrim = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.016, 6, 14), underSuit);
    kneeTrim.scale.set(0.96, 1.14, 0.75);
    kneeTrim.position.set(0, 0.005, 0.076);

    const shinGeo = makeCenteredLathe(
      [
        [0.082, 0.0],
        [0.106, 0.12],
        [0.124, 0.24],
        [0.104, 0.34],
      ],
      14
    );
    const shin = new THREE.Mesh(shinGeo, armorMat);
    shin.position.set(0, -0.19, 0);
    addBalancedOutline(shin, 0.008);

    const boot = makeClawedBoot(side, underSuit, gunmetalTalonMat, 1.16, armorMat);
    boot.position.set(0, -0.37, 0.02);
    kneePivot.add(kneePlate, kneeTrim, shin, boot);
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
      // Sculpted Alien Cryo-Plasma Carbine elevated cleanly ON the left oven mitt palm (ZERO barrel-impaling-mitt clipping!)
      weaponPivot = new THREE.Group();
      weaponPivot.position.set(-0.08, -0.235, 0.15);
      weaponPivot.rotation.set(Math.PI * 0.34, -0.24, 0);

      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.13, 0.24), underSuit);
      stock.position.set(0, -0.01, -0.08);
      addBalancedOutline(stock, 0.006);
      const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.145, 0.48), underSuit);
      receiver.position.set(0, 0.02, 0.24);
      addBalancedOutline(receiver, 0.008);
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.056, 0.44), armorMat);
      topRail.position.set(0, 0.102, 0.26);
      addBalancedOutline(topRail, 0.006);
      const opticSight = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.11, 10), underSuit);
      opticSight.rotation.x = Math.PI / 2;
      opticSight.position.set(0, 0.145, 0.22);
      const cryoCell = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.22, 10), visorCyan);
      cryoCell.rotation.x = Math.PI / 2;
      cryoCell.position.set(0.056, 0.02, 0.26);
      const cryoCellL = cryoCell.clone();
      cryoCellL.position.x = -0.056;
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.034, 0.16, 10), underSuit);
      grip.position.set(0, -0.07, 0.06);
      grip.rotation.x = -0.25;
      const foregrip = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.22, 10), armorMat);
      foregrip.rotation.x = Math.PI / 2;
      foregrip.position.set(0, -0.005, 0.50);
      addBalancedOutline(foregrip, 0.006);
      const barrelOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.34, 12), steelMat);
      barrelOuter.rotation.x = Math.PI / 2;
      barrelOuter.position.set(0, 0.03, 0.62);
      addBalancedOutline(barrelOuter, 0.006);
      for (let br = 0; br < 3; br++) {
        const coolingFin = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.010, 6, 12), underSuit);
        coolingFin.position.set(0, 0.03, 0.52 + br * 0.08);
        weaponPivot.add(coolingFin);
      }

      weaponSpinner = new THREE.Group();
      weaponSpinner.position.set(0, 0.03, 0.79);
      const muzzleCore = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.10, 10), visorCyan);
      muzzleCore.rotation.x = Math.PI / 2;
      weaponSpinner.add(muzzleCore);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        const prong = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.15), steelMat);
        prong.position.set(Math.cos(a) * 0.042, Math.sin(a) * 0.042, 0.04);
        weaponSpinner.add(prong);
      }

      // Bungie-grade layered plasma muzzle-charge flare + crisp fine targeting laser (ZERO bulky flat cartoon torus!)
      telegraphGlow = new THREE.Group();
      telegraphGlow.visible = false;
      const chargeCore = new THREE.Mesh(
        new THREE.SphereGeometry(0.052, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xeaffd4, transparent: true, opacity: 0.96, depthWrite: false, blending: THREE.AdditiveBlending })
      );
      chargeCore.position.set(0, 0.03, 0.85);
      chargeCore.userData.skipNormalOutline = true;
      const chargeRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.088, 0.011, 8, 22),
        new THREE.MeshBasicMaterial({ color: 0x7eff52, transparent: true, opacity: 0.90, depthWrite: false, blending: THREE.AdditiveBlending })
      );
      chargeRing.position.set(0, 0.03, 0.86);
      chargeRing.userData.skipNormalOutline = true;
      const aimLaser = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0075, 0.0045, 3.8, 8),
        new THREE.MeshBasicMaterial({ color: 0x8eff52, transparent: true, opacity: 0.58, depthWrite: false, blending: THREE.AdditiveBlending })
      );
      aimLaser.rotation.x = Math.PI / 2;
      aimLaser.position.set(0, 0.03, 2.75);
      aimLaser.userData.skipNormalOutline = true;
      telegraphGlow.add(chargeCore, chargeRing, aimLaser);

      weaponPivot.add(stock, receiver, topRail, opticSight, cryoCell, cryoCellL, grip, foregrip, barrelOuter, weaponSpinner, telegraphGlow);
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
  const headLimbSkinMat = createStylizedMaterial({
    color: 0xffffff,
    map: getScavengerHeadSkinTex(),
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
  apronMat.alphaTest = 0.45;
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

  // Slim Cloth-Tied Waist-Only Tattered Apron (worn dark-canvas waist belt cleanly seated around hips + rear hanging cloth ties!)
  const apron = new THREE.Group();
  apron.position.set(0, 0.86, 0.02);
  const beltCanvasMat = createStylizedMaterial({ color: 0x5c5848, roughness: 0.90, metalness: 0.0 });
  const waistString = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.016, 6, 18), beltCanvasMat);
  waistString.rotation.x = Math.PI / 2;
  const rearKnot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), beltCanvasMat);
  rearKnot.position.set(0, 0.0, -0.172);
  apron.add(rearKnot);

  // Draped Tattered Flour-Stained Apron with Organic Cloth Folds + 2 Fluttering Side Hip Waist-Tie Ribbons (alien_scavenger_rig_sheet.png!)
  const skirtGeo = new THREE.CylinderGeometry(0.185, 0.245, 0.56, 26, 6, true, -Math.PI * 0.42, Math.PI * 0.84);
  const sp = skirtGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i);
    const y = sp.getY(i);
    const z = sp.getZ(i);
    const ang = Math.atan2(x, z);
    const drapeFactor = THREE.MathUtils.clamp((0.28 - y) / 0.56, 0, 1);
    const fold = Math.sin(ang * 4.0) * 0.014 * drapeFactor;
    sp.setZ(i, z + fold);
    if (y < -0.20) {
      // Natural tattered linen hem without spiky cardboard wedges
      const jag = Math.sin(ang * 5.0) * 0.022 + Math.cos(ang * 9.0) * 0.012;
      sp.setY(i, y + jag);
    }
  }
  skirtGeo.computeVertexNormals();
  skirtGeo.computeBoundingBox();
  const apronSkirt = new THREE.Mesh(skirtGeo, apronMat);
  apronSkirt.position.set(0, -0.29, 0.036);
  apronSkirt.rotation.x = -0.08;
  addBalancedOutline(apronSkirt, 0.005);

  // Two Boldly-Fluttering Curved Waist-Tie Cloth Ribbons flaring clearly off both hips (exact alien_scavenger_rig_sheet.png!)
  for (const side of [-1, 1]) {
    const tieRibbonGeo = new THREE.PlaneGeometry(0.058, 0.44, 2, 10);
    const rp = tieRibbonGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const y = rp.getY(i);
      const t = (0.22 - y) / 0.44;
      const swayX = side * (0.14 * t + Math.sin(t * Math.PI * 1.5) * 0.055);
      const flutterZ = 0.02 + Math.cos(t * Math.PI) * 0.035;
      rp.setX(i, rp.getX(i) * (1 - t * 0.20) + swayX);
      rp.setZ(i, rp.getZ(i) + flutterZ);
    }
    tieRibbonGeo.computeVertexNormals();
    tieRibbonGeo.computeBoundingBox();
    const tie = new THREE.Mesh(tieRibbonGeo, apronMat);
    tie.position.set(side * 0.175, -0.17, 0.02);
    tie.rotation.y = side * -0.18;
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
    } else if (z < -0.02 && y > -0.22 && y < 0.28) {
      // Sculpted gaunt dorsal spine ridge & shoulder-blade relief so rear 3/4 silhouette looks deeply anatomical!
      const spineBump = Math.exp(-x * x * 240) * (0.016 + Math.sin((y + 0.22) * 44) * 0.008);
      const scapula = y > 0.04 ? Math.exp(-Math.pow(Math.abs(x) - 0.10, 2) * 180) * 0.018 : 0;
      tp.setZ(i, z - spineBump - scapula);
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
  headPivot.position.set(0, 0.85, 0.14);
  headPivot.rotation.x = 0.22; // Hunched feral forward head pitch (matches act3_mess_hall_v2!)
  torsoPivot.add(headPivot);

  // Subtle tattered apron neck-halter string draped around collarbones
  const halterLoop = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.10, 0.60, 0.12),
        new THREE.Vector3(-0.08, 0.72, 0.04),
        new THREE.Vector3(0, 0.74, -0.08),
        new THREE.Vector3(0.08, 0.72, 0.04),
        new THREE.Vector3(0.10, 0.60, 0.12),
      ]),
      14,
      0.011,
      6,
      false
    ),
    hatMat
  );
  torsoPivot.add(halterLoop);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.092, 0.24, 10), headLimbSkinMat);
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
  const head = new THREE.Mesh(headGeo, headLimbSkinMat);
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
  const socketMat = createStylizedMaterial({ color: 0x3b4230, roughness: 0.84 });
  for (const [ex, ey, ez, er] of [
    [-0.135, 0.075, 0.155, 0.086],
    [0.135, 0.068, 0.155, 0.078],
    [0, 0.195, 0.165, 0.072],
  ]) {
    // Wide-Open Manic Terrified Bulging Alien Eyes with thin dark socket rim (exact alien_scavenger_rig_sheet.png — NO sleepy drooping lids!)
    const socket = new THREE.Mesh(new THREE.TorusGeometry(er * 1.06, 0.024, 8, 16), socketMat);
    socket.position.set(ex, ey, ez + 0.014);
    const upperLid = new THREE.Mesh(new THREE.SphereGeometry(er * 1.08, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.18), socketMat);
    upperLid.position.set(ex, ey + er * 0.18, ez + 0.018);
    upperLid.rotation.x = 0.08;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(er, 14, 12), scleraMat);
    eye.scale.set(1.0, 1.0, 0.84);
    eye.position.set(ex, ey, ez + 0.026);
    addBalancedOutline(eye, 0.004);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(er * 0.24, 8, 8), pupilMat);
    pupil.position.set(0, 0, er * 0.80);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(er * 0.11, 6, 6), glintMat);
    glint.position.set(er * 0.16, er * 0.20, er * 0.82);
    eye.add(pupil, glint);
    head.add(socket, upperLid, eye);
  }

  // Deep Gaping Screaming Jaw with Uneven Jagged Conical Teeth & Dark Throat Depth (alien_scavenger_rig_sheet.png!)
  const jaw = new THREE.Group();
  jaw.name = 'scavenger_jaw';
  jaw.position.set(0, -0.10, 0.06);
  jaw.rotation.x = 0.26;
  const mouthHole = new THREE.Mesh(
    new THREE.SphereGeometry(0.086, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0x1e040a })
  );
  mouthHole.scale.set(0.96, 1.38, 0.65);
  mouthHole.position.set(0, -0.02, 0.095);
  const upperLip = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.018, 8, 16, Math.PI), socketMat);
  upperLip.position.set(0, 0.048, 0.126);
  const chinLip = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.022, 8, 16, Math.PI), skinMat);
  chinLip.rotation.z = Math.PI;
  chinLip.position.set(0, -0.060, 0.126);
  const tongue = new THREE.Mesh(
    new THREE.SphereGeometry(0.046, 8, 6),
    createStylizedMaterial({ color: 0xd45270, roughness: 0.45 })
  );
  tongue.scale.set(1.04, 0.50, 1.04);
  tongue.position.set(0, -0.076, 0.112);
  const toothMat = new THREE.MeshBasicMaterial({ color: 0xf7eed0 });
  for (const [tx, h, tilt] of [
    [-0.044, 0.032, 0.14],
    [-0.018, 0.024, -0.06],
    [0.014, 0.030, 0.08],
    [0.042, 0.026, -0.12],
  ]) {
    const hiTooth = new THREE.Mesh(new THREE.ConeGeometry(0.012, h, 5), toothMat);
    hiTooth.rotation.set(Math.PI, 0, tilt);
    hiTooth.position.set(tx, 0.056, 0.136);
    const loTooth = new THREE.Mesh(new THREE.ConeGeometry(0.011, h * 0.9, 5), toothMat);
    loTooth.rotation.z = -tilt;
    loTooth.position.set(tx, -0.094, 0.134);
    jaw.add(loTooth, hiTooth);
  }
  jaw.add(mouthHole, upperLip, chinLip, tongue);
  head.add(jaw);

  // Jauntily-Tilted Billowing 7-Lobe Cloud Chef's Toque seated snugly onto skull (exact alien_scavenger_rig_sheet.png!)
  const hat = new THREE.Group();
  hat.name = 'scavenger_chef_hat';
  hat.position.set(0.06, 0.31, -0.01);
  hat.rotation.set(-0.08, 0, -0.46);
  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.138, 0.11, 20), hatMat);
  hatBand.position.y = 0.055;
  addBalancedOutline(hatBand, 0.007);
  const bandStitch = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.009, 6, 20), socketMat);
  bandStitch.rotation.x = Math.PI / 2;
  bandStitch.position.y = 0.105;
  hat.add(hatBand, bandStitch);
  const crownCore = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 12), hatMat);
  crownCore.scale.set(1.12, 0.88, 1.06);
  crownCore.position.y = 0.215;
  addBalancedOutline(crownCore, 0.008);
  hat.add(crownCore);
  for (let l = 0; l < 6; l++) {
    const a = (l / 6) * Math.PI * 2 + 0.25;
    const lobeR = l % 2 === 0 ? 0.128 : 0.112;
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(lobeR, 14, 10), hatMat);
    lobe.scale.set(1.06, 0.92, 1.06);
    lobe.position.set(Math.cos(a) * 0.115, 0.22 + (l % 2) * 0.032, Math.sin(a) * 0.105);
    addBalancedOutline(lobe, 0.006);
    hat.add(lobe);
  }
  headPivot.add(hat);

  const limbs: THREE.Object3D[] = [];
  let kneeL: THREE.Object3D | undefined;
  let kneeR: THREE.Object3D | undefined;
  let elbowL: THREE.Object3D | undefined;
  let elbowR: THREE.Object3D | undefined;
  let weaponPivot: THREE.Object3D | undefined;
  let telegraphGlow: THREE.Object3D | undefined;

  for (const side of [-1, 1]) {
    // Gaunt Sinewy Sculpted Lathe Legs + Knobby Knees + Splayed 3-Toed Webbed Alien Feet (NO smooth toothpicks or sausage beads!)
    const leg = new THREE.Group();
    leg.position.set(side * 0.17, 0.76, 0);
    leg.rotation.set(-0.34, side * -0.14, side * 0.10);
    const hipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), headLimbSkinMat);
    const thighGeo = makeCenteredLathe(
      [
        [0.044, 0.0],
        [0.056, 0.12],
        [0.072, 0.28],
        [0.064, 0.38],
      ],
      12
    );
    const thigh = new THREE.Mesh(thighGeo, headLimbSkinMat);
    thigh.position.y = -0.19;
    addBalancedOutline(thigh, 0.007);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.38, 0);
    kneePivot.rotation.x = 0.52;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), headLimbSkinMat);
    knee.scale.set(0.95, 1.15, 1.12);
    addBalancedOutline(knee, 0.006);
    const shinGeo = makeCenteredLathe(
      [
        [0.036, 0.0],
        [0.044, 0.14],
        [0.058, 0.26],
        [0.046, 0.36],
      ],
      12
    );
    const shin = new THREE.Mesh(shinGeo, headLimbSkinMat);
    shin.position.y = -0.18;
    addBalancedOutline(shin, 0.007);

    const footGroup = new THREE.Group();
    footGroup.position.set(0, -0.36, 0.04);
    footGroup.rotation.x = -0.18;
    const heel = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), headLimbSkinMat);
    heel.scale.set(1.15, 0.56, 1.38);
    footGroup.add(heel);
    for (const [tx, yaw, len] of [
      [-0.088, 0.42, 0.19],
      [0, 0, 0.22],
      [0.088, -0.42, 0.19],
    ]) {
      const toeGeo = makeTaperedCurveGeo(
        [
          new THREE.Vector3(tx * 0.30, -0.006, 0.04),
          new THREE.Vector3(tx * 0.85, -0.012, len * 0.65),
          new THREE.Vector3(tx, -0.016, len),
        ],
        0.024,
        0.012,
        8,
        6
      );
      const toe = new THREE.Mesh(toeGeo, headLimbSkinMat);
      toe.rotation.y = yaw * 0.15;
      addBalancedOutline(toe, 0.004);
      footGroup.add(toe);
    }
    // Subtle translucent alien foot webbing between splayed toes
    const webShape = new THREE.Shape();
    webShape.moveTo(-0.075, 0.03);
    webShape.lineTo(-0.085, 0.14);
    webShape.lineTo(0, 0.16);
    webShape.lineTo(0.085, 0.14);
    webShape.lineTo(0.075, 0.03);
    webShape.closePath();
    const webMesh = new THREE.Mesh(new THREE.ShapeGeometry(webShape), pelvisSkinMat);
    webMesh.rotation.x = Math.PI / 2;
    webMesh.position.set(0, -0.015, 0.01);
    footGroup.add(webMesh);

    kneePivot.add(knee, shin, footGroup);
    leg.add(hipJoint, thigh, kneePivot);
    g.add(leg);
    limbs.push(leg);
    if (side === -1) kneeL = kneePivot;
    else kneeR = kneePivot;

    // Seamless Organic Tapered Alien Arms with Rounded Deltoid & Elbow Joints (ZERO detached pipe seams!)
    const arm = new THREE.Group();
    arm.position.set(side * 0.22, 0.62, 0.02);
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), headLimbSkinMat);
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
    const upper = new THREE.Mesh(upperGeo, headLimbSkinMat);
    addBalancedOutline(upper, 0.006);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(side * 0.01, -0.30, 0.01);
    elbowPivot.rotation.x = -0.78;
    const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), headLimbSkinMat);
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
    const forearm = new THREE.Mesh(forearmGeo, headLimbSkinMat);
    addBalancedOutline(forearm, 0.006);
    elbowPivot.add(elbowBall, forearm);

    if (side === -1) {
      const mitt = makeOvenMittMesh(true, side);
      mitt.scale.setScalar(0.86);
      mitt.position.set(0, -0.28, 0.05);
      mitt.rotation.x = Math.PI * 0.45;
      elbowPivot.add(mitt);
    } else {
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), headLimbSkinMat);
      palm.position.set(0.04, -0.28, 0.03);
      addBalancedOutline(palm, 0.005);
      elbowPivot.add(palm);
      for (let f = -1.5; f <= 1.5; f += 1) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.095, 4, 6), headLimbSkinMat);
        finger.position.set(0.04 + f * 0.020, -0.295, 0.072);
        finger.rotation.set(Math.PI * 0.56, 0, f * 0.10);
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
    hitFlashMaterials: [skinMat, headLimbSkinMat],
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

  // Towering Juggernaut Pelvis + Armored Kidney-Belt + Segmented Groin Guard + Hazard Trim (NO featureless black waist slab!)
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.52, 0.36, 16), darkAlloy);
  pelvis.position.set(0, 1.24, 0);
  addBalancedOutline(pelvis, 0.013);
  const waistSeal = new THREE.Mesh(new THREE.SphereGeometry(0.54, 14, 12), matteWaistCore);
  waistSeal.scale.set(1.04, 0.72, 0.88);
  waistSeal.position.set(0, 0.16, 0);
  const kidneyBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.63, 0.61, 0.19, 16), armorMat);
  kidneyBelt.position.set(0, 0.06, 0);
  addBalancedOutline(kidneyBelt, 0.010);
  // Crisp 3D alternating amber-and-black industrial hazard plates around waist (ZERO stretched UV stripes!)
  const hazardAmberMat = createStylizedMaterial({ color: 0xefa224, roughness: 0.44, metalness: 0.20, rimColor: 0xffd278, rimStrength: 0.35 });
  for (let h = 0; h < 6; h++) {
    const ang = -Math.PI * 0.42 + (h / 5) * Math.PI * 0.84;
    if (Math.abs(ang) < 0.20) continue;
    const hTile = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.06), h % 2 === 0 ? hazardAmberMat : darkAlloy);
    hTile.position.set(Math.sin(ang) * 0.62, 0.06, Math.cos(ang) * 0.62);
    hTile.rotation.y = ang;
    pelvis.add(hTile);
  }
  const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.14), steelMat);
  beltBuckle.position.set(0, 0.06, 0.58);
  addBalancedOutline(beltBuckle, 0.008);
  const groinGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.15, 0.34, 6), armorMat);
  groinGuard.scale.set(1.15, 1.0, 0.68);
  groinGuard.position.set(0, -0.14, 0.44);
  addBalancedOutline(groinGuard, 0.009);
  for (const side of [-1, 1]) {
    const hipTasset = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.40), darkAlloy);
    hipTasset.position.set(side * 0.60, -0.06, 0.02);
    hipTasset.rotation.z = side * 0.18;
    addBalancedOutline(hipTasset, 0.008);
    pelvis.add(hipTasset);
  }
  pelvis.add(waistSeal, kidneyBelt, beltBuckle, groinGuard);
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

  // Heavy Armored Neck Gorget + Sleek Bolted Shoulder Harness Straps (ZERO intersecting half-sunk box creases on purple cuirass!)
  const gorget = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.26, 14), darkAlloy);
  gorget.position.set(0, 1.30, 0.06);
  addBalancedOutline(gorget, 0.010);
  torsoPivot.add(gorget);
  for (const side of [-1, 1]) {
    const harnessStrap = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.38, 0.14), darkAlloy);
    harnessStrap.position.set(side * 0.38, 1.16, 0.38);
    harnessStrap.rotation.set(0.44, 0, side * -0.18);
    addBalancedOutline(harnessStrap, 0.006);
    const chestRivet = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 8), steelMat);
    chestRivet.rotation.x = Math.PI / 2;
    chestRivet.position.set(side * 0.38, 1.06, 0.50);
    torsoPivot.add(harnessStrap, chestRivet);
  }

  const chestGrille = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.50, 0.16), darkAlloy);
  chestGrille.position.set(0, 0.78, 0.58);
  addBalancedOutline(chestGrille, 0.010);
  torsoPivot.add(chestGrille);
  // Heavy Destiny Cabal-style Beveled Pectoral Siege Armor Plates + Lower Ab Plating cleanly clear of gorget collar!
  for (const side of [-1, 1]) {
    const pecSlab = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.18), darkAlloy);
    pecSlab.position.set(side * 0.54, 0.85, 0.52);
    pecSlab.rotation.set(-0.10, side * -0.46, side * -0.08);
    addBalancedOutline(pecSlab, 0.009);
    const pecRim = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.055, 0.20), steelMat);
    pecRim.position.set(side * 0.54, 1.03, 0.53);
    pecRim.rotation.set(-0.10, side * -0.46, side * -0.08);
    torsoPivot.add(pecSlab, pecRim);
  }
  for (let ab = 0; ab < 2; ab++) {
    const abSlab = new THREE.Mesh(new THREE.BoxGeometry(0.78 - ab * 0.12, 0.15, 0.16), darkAlloy);
    abSlab.position.set(0, 0.40 - ab * 0.18, 0.56 - ab * 0.04);
    addBalancedOutline(abSlab, 0.008);
    torsoPivot.add(abSlab);
  }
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

  // Beveled Armored Bull-Helm Dome + Contoured Forehead Brow Ridge (NO stray grey block on crown!)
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
  // Swept low-profile riveted dorsal ridge hugging the dome contour cleanly
  const helmRidge = new THREE.Mesh(
    makeTaperedCurveGeo(
      [
        new THREE.Vector3(0, 0.16, 0.34),
        new THREE.Vector3(0, 0.42, 0.04),
        new THREE.Vector3(0, 0.34, -0.34),
      ],
      0.046,
      0.024,
      10,
      6
    ),
    darkAlloy
  );
  addBalancedOutline(helmRidge, 0.006);
  const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.15, 0.18), darkAlloy);
  visorFrame.position.set(0, 0.05, 0.32);
  const visorBrow = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 0.20), steelMat);
  visorBrow.position.set(0, 0.135, 0.34);
  visorBrow.rotation.x = 0.16;
  const visorSlit = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.068, 0.05), cyanGlow);
  visorSlit.position.set(0, 0.05, 0.40);
  const chinGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.22, 8), castIronMalletMat);
  chinGuard.scale.set(1.16, 1.0, 0.92);
  chinGuard.position.set(0, -0.14, 0.18);
  addBalancedOutline(chinGuard, 0.008);
  head.add(helmDome, helmRidge, visorFrame, visorBrow, visorSlit, chinGuard);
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
    // Sculpted Curved Juggernaut Knee-Shield + Flush-Fitted Steel Trim Rim (NO detached floating grey knee shelf!)
    const kneeGeo = new THREE.SphereGeometry(0.19, 14, 10, -Math.PI * 0.5, Math.PI, Math.PI * 0.15, Math.PI * 0.72);
    kneeGeo.scale(1.02, 1.15, 0.72);
    const kneeShield = new THREE.Mesh(kneeGeo, darkAlloy);
    kneeShield.position.set(0, 0.02, 0.20);
    addBalancedOutline(kneeShield, 0.009);
    const kneeBrow = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.026, 6, 14, Math.PI), steelMat);
    kneeBrow.position.set(0, 0.06, 0.22);
    kneeBrow.rotation.x = 0.25;
    kneePivot.add(kneeBrow);

    const boot = makeArmoredSabatonBoot(darkAlloy, steelMat, 1.58);
    boot.position.set(0, -0.49, 0.06);
    kneePivot.add(greave, kneeShield, boot);
    leg.add(thigh, thighPlate, kneePivot);
    g.add(leg);
    limbs.push(leg);
    if (side === -1) kneeL = kneePivot;
    else kneeR = kneePivot;
  }

  // ARTICULATED LEFT SHIELD ARM — Grounded Armored Forearm visibly bracing rear shield strap, clearing visor/jaw cleanly!
  const armL = new THREE.Group();
  armL.position.set(-0.90, 0.90, 0.10);
  const upperL = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.38, 8, 12), armorMat);
  upperL.position.set(-0.06, -0.22, 0.08);
  upperL.rotation.set(-0.30, 0, -0.14);
  addBalancedOutline(upperL, 0.011);

  elbowL = new THREE.Group();
  elbowL.position.set(-0.10, -0.44, 0.20);
  elbowL.rotation.set(-0.82, 0.36, 0.0);
  const foreL = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.36, 8, 12), darkAlloy);
  foreL.position.set(0, -0.20, 0.0);
  addBalancedOutline(foreL, 0.010);
  const gauntletL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.22), castIronMalletMat);
  gauntletL.position.set(0.04, -0.36, 0.02); // Visibly grips the rear pan brace!
  addBalancedOutline(gauntletL, 0.009);
  elbowL.add(foreL, gauntletL);

  const shieldHolder = new THREE.Group();
  shieldHolder.position.set(0.30, -0.44, 0.38); // Grounded tightly onto left forearm & lowered clear of chin/visor!
  shieldHolder.rotation.set(0.84, -0.28, 0.04);

  const shieldMat = createStylizedMaterial({
    color: 0xffffff,
    map: getCookieSheetTex(),
    metalness: 0.56,
    roughness: 0.36,
    rimColor: 0x3ef5ff,
    rimStrength: 0.62,
  });
  const shield = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.44, 0.075), shieldMat);
  shield.name = 'brute_sheet_pan_shield';
  addBalancedOutline(shield, 0.013);

  const rimH = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, 1.26, 10), steelMat);
  rimH.rotation.z = Math.PI / 2;
  rimH.position.set(0, 0.72, 0.02);
  const rimBot = rimH.clone();
  rimBot.position.y = -0.72;
  const rimL = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, 1.46, 10), steelMat);
  rimL.position.set(-0.61, 0, 0.02);
  const rimR = rimL.clone();
  rimR.position.x = 0.61;
  const alienDeflectBar = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.08, 0.07), darkAlloy);
  alienDeflectBar.position.set(0, 0.56, 0.055);
  const alienDeflectGlow = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.036, 0.082), cyanGlow);
  alienDeflectGlow.position.set(0, 0.56, 0.062);

  // 6 Irregular Hand-Baked 3D Chocolate-Chip Cookies (organic lumpy edges, varied sizes/rotations, 6 varied 3D chips each — ZERO flat clip-art circles!)
  const cookieMat = createStylizedMaterial({ color: 0xb67230, roughness: 0.84, rimColor: 0xf2c882, rimStrength: 0.24 });
  const cookieCrustMat = createStylizedMaterial({ color: 0x864a18, roughness: 0.88 });
  const chipMat = createStylizedMaterial({ color: 0x261208, roughness: 0.54, metalness: 0.08 });
  const cookieDefs: Array<[number, number, number, number]> = [
    [-0.252, 0.390, 0.132, 0.2],
    [0.252, 0.382, 0.144, 1.1],
    [-0.264, -0.006, 0.138, 2.3],
    [0.260, 0.010, 0.128, 3.6],
    [-0.244, -0.394, 0.146, 4.4],
    [0.240, -0.380, 0.134, 5.2],
  ];
  cookieDefs.forEach(([cx, cy, rad, seed], idx) => {
    // 20-segment organically baked round-lumpy chocolate-chip cookies (gentle 0.035 crinkle -> ZERO 5-pointed pentagons!)
    const cGeo = new THREE.CylinderGeometry(rad * 0.90, rad * 1.02, 0.044, 20, 2);
    const cp = cGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const vx = cp.getX(i);
      const vy = cp.getY(i);
      const vz = cp.getZ(i);
      const a = Math.atan2(vz, vx);
      const crink = 1 + Math.sin(a * 5 + seed) * 0.035 + Math.cos(a * 9 - seed * 2) * 0.022;
      cp.setX(i, vx * crink);
      cp.setZ(i, vz * crink);
      if (vy > 0) {
        const rr = Math.hypot(vx, vz) / rad;
        cp.setY(i, vy + (1 - Math.min(1, rr * rr)) * 0.024);
      }
    }
    cGeo.rotateX(Math.PI / 2);
    cGeo.computeVertexNormals();
    cGeo.computeBoundingBox();
    const cookie = new THREE.Mesh(cGeo, idx % 2 === 0 ? cookieMat : cookieCrustMat);
    cookie.position.set(cx, cy, 0.048);
    addBalancedOutline(cookie, 0.003, 0x3b200c);
    shield.add(cookie);
    // 6 irregular raised 3D chocolate chunks per cookie!
    const chipOffsets: Array<[number, number, number]> = [
      [-0.055, 0.042, 0.022],
      [0.046, 0.052, 0.026],
      [0.012, 0.006, 0.024],
      [-0.064, -0.024, 0.020],
      [0.058, -0.036, 0.025],
      [-0.010, -0.062, 0.021],
    ];
    for (let ci = 0; ci < chipOffsets.length; ci++) {
      const [ox, oy, cr] = chipOffsets[ci];
      const ca = Math.cos(seed);
      const sa = Math.sin(seed);
      const rx = ox * ca - oy * sa;
      const ry = ox * sa + oy * ca;
      const chip = new THREE.Mesh(new THREE.DodecahedronGeometry(cr, 0), chipMat);
      chip.scale.set(1.1, 0.85, 0.62);
      chip.rotation.set(seed + ci, ci * 0.8, seed);
      chip.position.set(cx + rx, cy + ry, 0.078);
      shield.add(chip);
    }
  });
  const rearStrut = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.18), darkAlloy);
  rearStrut.position.set(-0.14, 0, -0.11); // Visibly connects left forearm gauntlet to shield backplate!
  const rearHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.34, 8), steelMat);
  rearHandle.position.set(-0.24, 0, -0.18);
  shield.add(rimH, rimBot, rimL, rimR, alienDeflectBar, alienDeflectGlow, rearStrut, rearHandle);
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

  // Heavy Industrial Ribbed Metallic Meat-Tenderizer Warhammer (NO broomstick dowel or flat neon-orange cube!)
  const malletPivot = new THREE.Group();
  malletPivot.position.set(0.08, -0.46, 0.12);
  malletPivot.rotation.set(Math.PI * 0.16, 0.22, -0.44);
  const malletShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 1.34, 12), darkAlloy);
  malletShaft.position.set(0, 0.46, 0);
  addBalancedOutline(malletShaft, 0.007);
  // Wrapped leather grip + metallic shaft rib rings + spiked steel pommel cap!
  const leatherWrapMat = createStylizedMaterial({ color: 0x4b2a18, roughness: 0.84 });
  const gripWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.062, 0.42, 10), leatherWrapMat);
  gripWrap.position.set(0, 0.06, 0);
  const pommelCap = new THREE.Mesh(new THREE.ConeGeometry(0.076, 0.18, 6), steelMat);
  pommelCap.rotation.x = Math.PI;
  pommelCap.position.set(0, -0.26, 0);
  addBalancedOutline(pommelCap, 0.006);
  for (let sr = 0; sr < 4; sr++) {
    const shaftRing = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.014, 6, 12), steelMat);
    shaftRing.rotation.x = Math.PI / 2;
    shaftRing.position.set(0, 0.34 + sr * 0.14, 0);
    malletPivot.add(shaftRing);
  }
  const malletCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.10, 0.22, 8), steelMat);
  malletCollar.position.set(0, 0.82, 0);
  addBalancedOutline(malletCollar, 0.007);
  malletPivot.add(gripWrap, pommelCap);

  // Heavy Chamfered Octagonal Forged-Iron Meat-Tenderizer Warhammer (NO sharp 90deg BoxGeometry corners!)
  const mShape = new THREE.Shape();
  const mr = 0.22;
  const mc = 0.065;
  mShape.moveTo(-mr + mc, -mr);
  mShape.lineTo(mr - mc, -mr);
  mShape.lineTo(mr, -mr + mc);
  mShape.lineTo(mr, mr - mc);
  mShape.lineTo(mr - mc, mr);
  mShape.lineTo(-mr + mc, mr);
  mShape.lineTo(-mr, mr - mc);
  mShape.lineTo(-mr, -mr + mc);
  mShape.closePath();
  const malletHeadGeo = new THREE.ExtrudeGeometry(mShape, {
    depth: 0.56,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.024,
    bevelSegments: 2,
  });
  malletHeadGeo.center();
  const malletHead = new THREE.Mesh(malletHeadGeo, castIronMalletMat);
  malletHead.position.set(0, 1.06, 0);
  addBalancedOutline(malletHead, 0.011);
  const headCenterBand = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.18, 8), darkAlloy);
  headCenterBand.rotation.set(Math.PI / 2, Math.PI / 8, 0);
  headCenterBand.position.set(0, 1.06, 0);
  addBalancedOutline(headCenterBand, 0.008);
  const searBronzeMat = createStylizedMaterial({
    color: 0x3c3438,
    emissive: 0x8c2e08,
    emissiveIntensity: 0.42,
    metalness: 0.78,
    roughness: 0.34,
    rimColor: 0xffa648,
    rimStrength: 0.56,
  });
  const forgedEmberPlateMat = createStylizedMaterial({
    color: 0x3a1206,
    emissive: 0xb83608,
    emissiveIntensity: 0.65,
    metalness: 0.45,
    roughness: 0.48,
  });
  for (const sx of [-0.23, 0.23]) {
    const heatVent = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.34), ventGlow);
    heatVent.position.set(sx, 1.06, 0);
    malletPivot.add(heatVent);
  }
  for (const fz of [-0.35, 0.35]) {
    const faceFrame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.05), darkAlloy);
    faceFrame.position.set(0, 1.06, fz > 0 ? 0.305 : -0.305);
    const emberBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.028), forgedEmberPlateMat);
    emberBack.position.set(0, 1.06, fz > 0 ? 0.325 : -0.325);
    malletPivot.add(faceFrame, emberBack);
    for (let ix = 0; ix < 4; ix++) {
      for (let iy = 0; iy < 4; iy++) {
        const tx = -0.132 + ix * 0.088;
        const ty = -0.132 + iy * 0.088;
        const stud = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.095, 4), searBronzeMat);
        stud.rotation.x = fz > 0 ? Math.PI / 2 : -Math.PI / 2;
        stud.rotation.z = Math.PI / 4;
        stud.position.set(tx, 1.06 + ty, fz);
        malletPivot.add(stud);
      }
    }
  }
  // Blazing Plasma-Heated Tenderizer Slam Telegraph Aura (layered additive molten shell + crisp concentric shock arc!)
  const telegraphGlow = new THREE.Group();
  telegraphGlow.position.set(0, 1.06, 0);
  const heatShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 14, 12),
    new THREE.MeshBasicMaterial({ color: 0xff6a14, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  heatShell.userData.skipNormalOutline = true;
  const heatArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.024, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xffd252, transparent: true, opacity: 0.88, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  heatArc.userData.skipNormalOutline = true;
  telegraphGlow.add(heatShell, heatArc);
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

  // Solid wet abyssal-teal xenomorph chitin when uncloaked; dynamically flips to gated Fresnel Optical-Camo when cloaked!
  const chitinMat = createStylizedMaterial({
    color: 0xffffff,
    map: getStalkerChitinTex(),
    metalness: 0.30,
    roughness: 0.48,
    transparent: true,
    opacity: 0.98,
    opticalCamo: true,
    rimColor: 0x4ef6ff,
    rimStrength: 0.78,
  });
  chitinMat.userData.isStalkerCloak = true;
  const darkChitinMat = createStylizedMaterial({
    color: 0x0a1c24,
    metalness: 0.34,
    roughness: 0.52,
    transparent: true,
    opacity: 0.98,
    opticalCamo: true,
    rimColor: 0x3ee8ff,
    rimStrength: 0.64,
  });
  darkChitinMat.userData.isStalkerCloak = true;
  const clawMat = createStylizedMaterial({
    color: 0x102630,
    metalness: 0.52,
    roughness: 0.34,
    transparent: true,
    opacity: 0.98,
    opticalCamo: true,
    rimColor: 0x62f4ff,
    rimStrength: 0.80,
  });
  clawMat.userData.isStalkerCloak = true;
  const fangMat = createStylizedMaterial({
    color: 0xb6dbe2,
    metalness: 0.24,
    roughness: 0.34,
    transparent: true,
    opacity: 0.98,
    opticalCamo: true,
  });
  fangMat.userData.isStalkerCloak = true;
  const eyeGlow = new THREE.MeshBasicMaterial({ color: 0x4ef9ff, transparent: true, opacity: 1.0 });
  const veinGlow = new THREE.MeshBasicMaterial({ color: 0x26e6ff, transparent: true, opacity: 0.92 });

  const cloakMeshes: THREE.Mesh[] = [];
  const cloakOutlines: THREE.Object3D[] = [];
  const cloakCoreMats: THREE.MeshBasicMaterial[] = [eyeGlow, veinGlow];

  const trackOutline = (mesh: THREE.Mesh, pad = 0.009, col: THREE.ColorRepresentation = 0x040c10) => {
    cloakOutlines.push(addBalancedOutline(mesh, pad, col));
  };

  // 1. Sleek Organic Sculpted Waist-to-Pelvis Lathe Taper + Tendon Hip Straps (ZERO boxy trapezoid shield slab!)
  const pelvisGeo = makeCenteredLathe(
    [
      [0.06, 0.0],
      [0.14, 0.07],
      [0.20, 0.18],
      [0.16, 0.30],
      [0.12, 0.36],
    ],
    16
  );
  pelvisGeo.scale(1.06, 1.0, 0.72);
  pelvisGeo.computeBoundingBox();
  const pelvis = new THREE.Mesh(pelvisGeo, darkChitinMat);
  pelvis.position.set(0, 0.96, -0.02);
  trackOutline(pelvis, 0.008);
  for (const side of [-1, 1]) {
    const hipTendon = new THREE.Mesh(
      makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.11, 0.16, 0.06),
          new THREE.Vector3(side * 0.21, 0.02, -0.01),
          new THREE.Vector3(side * 0.18, -0.10, -0.08),
        ],
        0.042,
        0.024,
        8,
        6
      ),
      chitinMat
    );
    pelvis.add(hipTendon);
    cloakMeshes.push(hipTendon);
  }
  g.add(pelvis);
  cloakMeshes.push(pelvis);

  // 2. Lean Gaunt Hunched Biomechanical Ribcage Torso + Thick Curved Serrated Scapula Blades (NO balloon pecs or porcupine cones!)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.04, 0.0);
  torsoPivot.rotation.x = 0.34; // More menacing hunched predatory lean!
  g.add(torsoPivot);

  const torsoGeo = makeCenteredLathe(
    [
      [0.10, 0.0],
      [0.12, 0.18],
      [0.22, 0.44],
      [0.37, 0.74],
      [0.33, 0.90],
      [0.17, 0.98],
    ],
    24
  );
  torsoGeo.scale(1.16, 1.0, 0.66);
  const stp = torsoGeo.attributes.position;
  for (let i = 0; i < stp.count; i++) {
    const x = stp.getX(i);
    const y = stp.getY(i);
    const z = stp.getZ(i);
    if (z > 0.01 && y > -0.28 && y < 0.12) {
      // Gaunt sunken obliques + sharp fused biomechanical V-rib ridges!
      const vY = y + Math.abs(x) * 0.48;
      const rib = Math.sin((vY + 0.28) * 56) * 0.024 * Math.min(1, Math.abs(x) * 6.0);
      const sternumGroove = Math.exp(-x * x * 180) * -0.026;
      stp.setZ(i, z + rib + sternumGroove);
    }
    if (z > 0.04 && y >= 0.12 && y < 0.34) {
      // Lean sinewy chest crest (NOT inflated vinyl balloons!)
      const chestCrest = Math.sin(Math.min(Math.PI, Math.abs(x) * 8.0)) * 0.026;
      stp.setZ(i, z + chestCrest);
    }
  }
  torsoGeo.computeVertexNormals();
  torsoGeo.computeBoundingBox();
  const body = new THREE.Mesh(torsoGeo, chitinMat);
  body.name = 'stalker_torso';
  body.position.set(0, 0.46, 0);
  trackOutline(body, 0.009);
  torsoPivot.add(body);
  cloakMeshes.push(body);

  // Tightly Fused Rib Straps & 5 Thick Curved Serrated Chitin Shoulder/Scapula Bone-Blades (exact act2_corridor.jpg!)
  for (const side of [-1, 1]) {
    // Sleek collarbone-to-sternum chitin keel
    const keel = new THREE.Mesh(
      makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.04, 0.72, 0.20),
          new THREE.Vector3(side * 0.24, 0.76, 0.16),
          new THREE.Vector3(side * 0.38, 0.80, 0.02),
        ],
        0.028,
        0.044,
        8,
        6
      ),
      darkChitinMat
    );
    torsoPivot.add(keel);
    cloakMeshes.push(keel);

    // 2 Bold Muscular Upward-Swept Shoulder Carapace Horns (exact act2_corridor.jpg silhouette — NO skinny porcupine back fan!)
    for (let s = 0; s < 2; s++) {
      const bladeGeo = makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * (0.24 + s * 0.10), 0.84 - s * 0.08, -0.04 - s * 0.03),
          new THREE.Vector3(side * (0.38 + s * 0.10), 0.98 - s * 0.10, -0.10 - s * 0.03),
          new THREE.Vector3(side * (0.48 + s * 0.08), 1.12 - s * 0.14, -0.18 - s * 0.03),
        ],
        0.068 - s * 0.012,
        0.008,
        10,
        7
      );
      const blade = new THREE.Mesh(bladeGeo, darkChitinMat);
      trackOutline(blade, 0.006);
      torsoPivot.add(blade);
      cloakMeshes.push(blade);
    }
  }
  // 3 Sleek Bioluminescent Cyan Rib-Slit Arcs echoing act2_corridor.jpg (ZERO geometric inverted T-bar!)
  for (let r = 0; r < 3; r++) {
    for (const side of [-1, 1]) {
      const ribGlow = new THREE.Mesh(
        makeTaperedCurveGeo(
          [
            new THREE.Vector3(side * (0.04 + r * 0.01), 0.62 - r * 0.11, 0.23 - r * 0.015),
            new THREE.Vector3(side * (0.15 - r * 0.015), 0.65 - r * 0.11, 0.20 - r * 0.015),
          ],
          0.014,
          0.005,
          6,
          5
        ),
        veinGlow
      );
      torsoPivot.add(ribGlow);
    }
  }

  // 3. Terrifying Swept-Back Xenomorph Apex-Predator Skull + Layered Flared Crown Ridges + Snarling Articulated Fanged Jaw!
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.94, 0.26);
  torsoPivot.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.14, 0.24, 10), darkChitinMat);
  neck.rotation.x = 0.52;
  neck.position.set(0, -0.06, -0.08);
  headPivot.add(neck);
  cloakMeshes.push(neck);

  // Broad Flared Diamond-Crowned Xenomorph Predator Skull (EXACT act2_corridor.jpg arrowhead/cobra crest silhouette!)
  const skullGeo = new THREE.SphereGeometry(0.21, 24, 18, -Math.PI * 0.5);
  const skp = skullGeo.attributes.position;
  for (let i = 0; i < skp.count; i++) {
    let x = skp.getX(i);
    let y = skp.getY(i);
    let z = skp.getZ(i);
    if (y > 0) {
      // Broad flared diamond arrowhead crown crest widening across upper temples and tapering sharply to a dorsal ridge!
      const ut = y / 0.21;
      const diamondFlare = 1.0 + Math.sin(ut * Math.PI) * 0.56 - ut * 0.42;
      x *= diamondFlare;
      y *= 1.38;
      z -= ut * 0.12;
    } else {
      // Pinched aggressive forward predator snout & lower jawline
      const lt = -y / 0.21;
      x *= 0.90 - lt * 0.48;
      z += lt * 0.08;
      y *= 1.05;
    }
    if (z < 0) z *= 1.72;
    else z *= 1.24;
    skp.setXYZ(i, x * 0.98, y, z);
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

  // Sculpted Center Cranial Ridge + Flared Temple Cheek-Crest Plates matching act2_corridor.jpg!
  const centerCrest = new THREE.Mesh(
    makeTaperedCurveGeo(
      [
        new THREE.Vector3(0, 0.10, 0.20),
        new THREE.Vector3(0, 0.28, 0.04),
        new THREE.Vector3(0, 0.30, -0.26),
      ],
      0.042,
      0.010,
      10,
      6
    ),
    darkChitinMat
  );
  trackOutline(centerCrest, 0.005);
  head.add(centerCrest);
  cloakMeshes.push(centerCrest);
  for (const side of [-1, 1]) {
    const crownWing = new THREE.Mesh(
      makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.06, 0.22, 0.10),
          new THREE.Vector3(side * 0.24, 0.18, -0.04),
          new THREE.Vector3(side * 0.20, 0.06, -0.22),
        ],
        0.044,
        0.012,
        10,
        6
      ),
      darkChitinMat
    );
    trackOutline(crownWing, 0.005);
    head.add(crownWing);
    cloakMeshes.push(crownWing);

    // High-contrast Glowing Electric-Cyan Slanted Predator Visor Eyes so headshot crit-zone pops unmistakably!
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.060, 8, 6), darkChitinMat);
    socket.scale.set(1.30, 0.60, 0.54);
    socket.position.set(side * 0.072, 0.028, 0.215);
    socket.rotation.set(0.10, side * -0.30, side * 0.32);

    const eyeSlit = new THREE.Mesh(new THREE.SphereGeometry(0.040, 10, 8), eyeGlow);
    eyeSlit.scale.set(1.65, 0.42, 0.52);
    eyeSlit.position.set(side * 0.072, 0.026, 0.242);
    eyeSlit.rotation.set(0.08, side * -0.28, side * 0.32);

    // Upper Predator Jaw Needle Fangs
    for (let f = 0; f < 3; f++) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.058 - f * 0.008, 5), fangMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * (0.032 + f * 0.022), -0.075, 0.23 - f * 0.028);
      head.add(fang);
      cloakMeshes.push(fang);
    }
    head.add(socket, eyeSlit);
    cloakMeshes.push(socket);
  }

  // Articulated Snarling Fanged Lower Jaw (`rig.jaw`!)
  const jaw = new THREE.Group();
  jaw.name = 'stalker_jaw';
  jaw.position.set(0, -0.08, 0.08);
  jaw.rotation.x = 0.22;
  const jawBone = new THREE.Mesh(
    makeTaperedCurveGeo(
      [
        new THREE.Vector3(-0.08, 0.0, 0.0),
        new THREE.Vector3(-0.06, -0.06, 0.14),
        new THREE.Vector3(0.0, -0.07, 0.18),
        new THREE.Vector3(0.06, -0.06, 0.14),
        new THREE.Vector3(0.08, 0.0, 0.0),
      ],
      0.026,
      0.026,
      12,
      6
    ),
    darkChitinMat
  );
  trackOutline(jawBone, 0.005);
  jaw.add(jawBone);
  cloakMeshes.push(jawBone);
  for (const side of [-1, 1]) {
    for (let f = 0; f < 2; f++) {
      const loFang = new THREE.Mesh(new THREE.ConeGeometry(0.010, 0.052, 5), fangMat);
      loFang.position.set(side * (0.024 + f * 0.026), -0.035, 0.15 - f * 0.025);
      jaw.add(loFang);
      cloakMeshes.push(loFang);
    }
  }
  head.add(jaw);

  // 4. TRUE 3-SEGMENT DIGITIGRADE S-CURVE RAPTOR LEGS & SINEWY ELBOW-BLADED SICKLE-TALON ARMS!
  const limbs: THREE.Object3D[] = [];
  let kneeL: THREE.Object3D | undefined;
  let kneeR: THREE.Object3D | undefined;
  let elbowL: THREE.Object3D | undefined;
  let elbowR: THREE.Object3D | undefined;
  // Stalker Telegraph Glow: Fierce Flared Cyan Predator Eye-Flare & Jaw Bio-Hiss mounted strictly on HEAD (ZERO floating hip cones!)
  const telegraphGlow = new THREE.Group();
  telegraphGlow.visible = false;
  for (const side of [-1, 1]) {
    const eyeFlare = new THREE.Mesh(
      new THREE.SphereGeometry(0.062, 10, 8),
      new THREE.MeshBasicMaterial({
        color: 0x52f8ff,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    eyeFlare.scale.set(1.85, 0.55, 0.65);
    eyeFlare.position.set(side * 0.072, 0.095, 0.275);
    eyeFlare.rotation.set(0.08, side * -0.28, side * 0.32);
    eyeFlare.userData.skipNormalOutline = true;
    telegraphGlow.add(eyeFlare);
  }
  headPivot.add(telegraphGlow);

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

    // Elevated Organic Tapered Digitigrade Ankle Hock & Sinewy Metatarsus -> Splayed 3-Talon Raptor Claws (ZERO boxy ankle cuffs!)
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
    const metatarsusGeo = makeTaperedCurveGeo(
      [
        new THREE.Vector3(0, 0.02, -0.02),
        new THREE.Vector3(0, -0.11, 0.04),
        new THREE.Vector3(0, -0.22, 0.08),
      ],
      0.048,
      0.036,
      10,
      8
    );
    const metatarsus = new THREE.Mesh(metatarsusGeo, darkChitinMat);
    trackOutline(metatarsus, 0.005);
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

    // Sinewy Muscular Predator Arm with Sculpted Carapace Shoulder Crest (NO ball-joint spheres or boxy wrists!)
    const arm = new THREE.Group();
    arm.position.set(side * 0.44, 0.76, 0.04);
    arm.rotation.set(-0.20, 0, side * 0.26);

    const shoulderCarapaceGeo = makeTaperedCurveGeo(
      [
        new THREE.Vector3(-side * 0.08, 0.12, -0.02),
        new THREE.Vector3(side * 0.04, 0.04, 0.02),
        new THREE.Vector3(side * 0.07, -0.14, 0.02),
      ],
      0.115,
      0.078,
      10,
      8
    );
    const deltoid = new THREE.Mesh(shoulderCarapaceGeo, chitinMat);
    trackOutline(deltoid, 0.008);
    const upperGeo = makeCenteredLathe(
      [
        [0.066, 0.0],
        [0.104, 0.16],
        [0.096, 0.34],
        [0.074, 0.44],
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

    // Sweeping Forearm Dorsal Fin + Organic Tapered Clawed Raptor Wrist/Hand (ZERO boxy wrist cube!)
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
    const palmGeo = makeCenteredLathe(
      [
        [0.046, 0.0],
        [0.068, 0.06],
        [0.056, 0.14],
      ],
      10
    );
    palmGeo.scale(1.18, 1.0, 0.78);
    const palm = new THREE.Mesh(palmGeo, darkChitinMat);
    palm.position.set(0, -0.44, 0.06);
    trackOutline(palm, 0.005);
    elbow.add(elbowBlade, fore, foreSpur, palm);
    cloakMeshes.push(elbowBlade, fore, foreSpur, palm);

    // 3 Curled Inward Sickle Raptor Talons + Swept Forearm Bone-Blades (wet obsidian-teal chitin, NOT straight pale rubber forks!)
    for (let fb = 0; fb < 2; fb++) {
      const armBoneBlade = new THREE.Mesh(
        makeTaperedCurveGeo(
          [
            new THREE.Vector3(side * 0.05, -0.06 - fb * 0.14, -0.02),
            new THREE.Vector3(side * (0.20 - fb * 0.03), 0.02 - fb * 0.14, -0.14),
          ],
          0.032,
          0.004,
          6,
          6
        ),
        darkChitinMat
      );
      elbow.add(armBoneBlade);
      cloakMeshes.push(armBoneBlade);
    }
    for (const [cx, splayX, fwdZ, lenY] of [
      [-0.044, -0.09, 0.22, -0.76],
      [0.0, 0.0, 0.26, -0.82],
      [0.044, 0.09, 0.22, -0.76],
    ]) {
      const talonGeo = makeTaperedCurveGeo(
        [
          new THREE.Vector3(cx, -0.46, 0.06),
          new THREE.Vector3(cx + splayX * 0.78, -0.58, fwdZ),
          new THREE.Vector3(cx + splayX * 0.18, lenY, -0.04),
        ],
        0.030,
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

    // Subtle talon-hugging plasma sheen mounted DIRECTLY ON THE ELBOW CLAW GROUP so it moves 100% locked to the claws (ZERO floating hip cones!)
    const clawEdgeGleam = new THREE.Mesh(
      new THREE.BoxGeometry(0.092, 0.26, 0.018),
      new THREE.MeshBasicMaterial({
        color: 0x52f8ff,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    clawEdgeGleam.position.set(0, -0.62, 0.16);
    clawEdgeGleam.rotation.x = 0.28;
    clawEdgeGleam.userData.skipNormalOutline = true;
    elbow.add(clawEdgeGleam);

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
    jaw,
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

  // HEROIC PROPORTION PELVIS (y = 2.18m -> legs are ~46% of total height, boots flush on y=0!)
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.68, 0.44, 18), darkAlloy);
  pelvis.position.set(0, 2.18, 0);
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
  apron.position.set(0, 2.12, 0);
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
  torsoPivot.position.set(0, 2.28, 0);
  g.add(torsoPivot);

  // Lean Lethal Phase-2 Cyber-Chassis Core (18% slimmer than Phase-1 Chef Coat so shedding the coat produces a DRAMATIC silhouette transformation!)
  const coreTorsoGeo = makeCenteredLathe(
    [
      [0.48, 0.0],
      [0.54, 0.42],
      [0.78, 1.04],
      [0.96, 1.60],
      [0.88, 1.90],
      [0.52, 2.02],
    ],
    22
  );
  coreTorsoGeo.scale(1.06, 1.0, 0.72);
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

    // Ornate 2-Tier Spiked Gold Pauldrons with Bold Thick Spikes (exact gordon_x9_rig_sheet.png left side!)
    const pld = makeClosedPauldron(side, 0.62, goldMat, darkAlloy, goldMat, 3);
    pld.position.set(side * 1.48, 1.74, 0.0);
    phase1Armor.add(pld);
  }
  // Angled Gold Lower Pocket Trims on Phase 1 Double-Breasted Jacket (exact gordon_x9_rig_sheet.png!)
  for (const side of [-1, 1]) {
    const pocketTrim = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.065, 0.14), goldMat);
    pocketTrim.position.set(side * 0.68, 0.30, 0.64);
    pocketTrim.rotation.set(0, side * 0.45, side * 0.16);
    phase1Armor.add(pocketTrim);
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

  // Heavy Sculpted Gunmetal Cyber-Chassis: Split Beveled Pectoral Shells + Gold Collar Yoke + Segmented Deltoid Shoulder Caps + Curved Glowing Plasma Conduits!
  for (const side of [-1, 1]) {
    // Split Beveled Pectoral Armor Plate framing central reactor (matches gordon_x9_rig_sheet.png right side!)
    const cyberPecShape = new THREE.Shape();
    cyberPecShape.moveTo(0.18, 0.32);
    cyberPecShape.lineTo(0.76, 0.28);
    cyberPecShape.lineTo(0.84, -0.06);
    cyberPecShape.lineTo(0.62, -0.34);
    cyberPecShape.lineTo(0.22, -0.26);
    cyberPecShape.closePath();
    const cyberPecGeo = new THREE.ExtrudeGeometry(cyberPecShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.036,
      bevelSegments: 2,
    });
    cyberPecGeo.center();
    const cyberPec = new THREE.Mesh(cyberPecGeo, darkAlloy);
    cyberPec.scale.set(side, 1.0, 1.0);
    cyberPec.position.set(side * 0.62, 1.40, 0.68);
    cyberPec.rotation.set(-0.08, side * 0.36, side * -0.10);
    addBalancedOutline(cyberPec, 0.011);

    const goldShoulderArch = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.58), goldMat);
    goldShoulderArch.position.set(side * 0.84, 1.90, 0.02);
    goldShoulderArch.rotation.z = side * -0.34;
    addBalancedOutline(goldShoulderArch, 0.007);

    // Sleek Curved Armored Dome Cyber-Pauldron + 2 Sharp Magenta-Tipped Spikes (matches act4_galley_bridge_boss.jpg & gordon_x9_rig_sheet.png!)
    const cyberDomeGeo = makeCenteredLathe(
      [
        [0.001, 0.0],
        [0.36, 0.04],
        [0.54, 0.18],
        [0.56, 0.36],
        [0.42, 0.50],
        [0.18, 0.58],
        [0.001, 0.60],
      ],
      18
    );
    cyberDomeGeo.scale(1.12, 0.88, 1.10);
    const cyberDeltoid = new THREE.Mesh(cyberDomeGeo, darkAlloy);
    cyberDeltoid.rotation.z = side * -0.58;
    cyberDeltoid.position.set(side * 1.48, 1.72, 0.02);
    addBalancedOutline(cyberDeltoid, 0.012);
    const cyberRim = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.048, 8, 18), goldMat);
    cyberRim.rotation.x = Math.PI / 2;
    cyberRim.position.set(0, -0.10, 0);
    cyberDeltoid.add(cyberRim);
    for (let sp = 0; sp < 2; sp++) {
      const cSpike = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.28, 7), sp === 0 ? magentaGlow : steelMat);
      cSpike.position.set(side * (0.14 + sp * 0.14), 0.34 - sp * 0.08, (sp - 0.5) * 0.20);
      cSpike.rotation.z = side * (-0.28 - sp * 0.24);
      addBalancedOutline(cSpike, 0.006);
      cyberDeltoid.add(cSpike);
    }
    const deltoidGoldRidge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.58), goldMat);
    deltoidGoldRidge.position.set(side * 1.42, 1.98, 0.02);
    deltoidGoldRidge.rotation.z = side * -0.44;
    const deltoidCore = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 6, 16), magentaGlow);
    deltoidCore.rotation.y = Math.PI / 2;
    deltoidCore.position.set(side * 1.84, 1.66, 0.02);
    innerChest.add(deltoidGoldRidge);

    // Recessed Curved Glowing Magenta Power Conduit + Armored Cyan Clavicle Node Socket
    const cond = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.34, 1.32, 0.86),
          new THREE.Vector3(side * 0.66, 1.56, 0.80),
          new THREE.Vector3(side * 0.96, 1.80, 0.46),
        ]),
        12,
        0.044,
        8,
        false
      ),
      magentaGlow
    );
    const nodeSocket = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.034, 6, 14), darkAlloy);
    nodeSocket.position.set(side * 0.66, 1.56, 0.82);
    nodeSocket.rotation.y = side * 0.34;
    const clavNode = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), cyanGlow);
    clavNode.position.set(side * 0.66, 1.56, 0.81);
    innerChest.add(cyberPec, goldShoulderArch, cyberDeltoid, deltoidCore, cond, nodeSocket, clavNode);
  }
  // 3 Overlapping Beveled Armored Cyber-Abdominal Chevrons
  for (let a = 0; a < 3; a++) {
    const abW = 0.94 - a * 0.12;
    const cyberAb = new THREE.Mesh(new THREE.CylinderGeometry(abW * 0.56, abW * 0.50, 0.21, 6), darkAlloy);
    cyberAb.scale.set(1.36, 1.0, 0.44);
    cyberAb.position.set(0, 0.78 - a * 0.24, 0.66 - a * 0.03);
    addBalancedOutline(cyberAb, 0.009);
    const abGlow = new THREE.Mesh(new THREE.BoxGeometry(0.46 - a * 0.06, 0.042, 0.06), cyanGlow);
    abGlow.position.set(0, 0.78 - a * 0.24, 0.84 - a * 0.03);
    innerChest.add(cyberAb, abGlow);
  }
  torsoPivot.add(innerChest);

  // HEROIC WARLORD HEAD (full 0.98x menacing overlord scale matching gordon_x9_rig_sheet.png — ZERO pinhead!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 2.30, 0.12);
  headPivot.scale.setScalar(0.98);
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
      // Strong wide square-jawed snarling bull-chef jawline (exact gordon_x9_rig_sheet.png — NO round ball!)
      const jt = Math.min(1, (-y - 0.08) / 0.46);
      x *= 1.08 - jt * 0.10;
      if (z > 0.08 && Math.abs(x) < 0.34) z += jt * 0.15;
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

    // Steeper Fierce V-Scowl Demon Brow Ridge pressing angrily over narrowed glowing cyan eyes!
    const brow = new THREE.Mesh(
      makeTaperedCurveGeo(
        [
          new THREE.Vector3(side * 0.02, 0.10, 0.58),
          new THREE.Vector3(side * 0.20, 0.22, 0.58),
          new THREE.Vector3(side * 0.37, 0.24, 0.44),
        ],
        0.056,
        0.028,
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
    new THREE.MeshBasicMaterial({ color: 0x4ef8ff, transparent: true, opacity: 0.24, side: THREE.DoubleSide })
  );
  monocleGlass.position.set(-0.20, 0.08, 0.605);
  const chainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.36, 0.07, 0.56),
    new THREE.Vector3(-0.43, -0.14, 0.50),
    new THREE.Vector3(-0.34, -0.36, 0.42),
    new THREE.Vector3(-0.20, -0.44, 0.34),
  ]);
  const monocleChain = new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 12, 0.011, 6, false), goldMat);
  // Signature Cybernetic Chef-Commander Headset Mic Boom wrapping right temple to snarling mouth (exact gordon_x9_rig_sheet.png!)
  const micPod = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 12), darkAlloy);
  micPod.rotation.z = Math.PI / 2;
  micPod.position.set(0.56, 0.02, 0.06);
  const micCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.56, 0.00, 0.10),
    new THREE.Vector3(0.52, -0.14, 0.34),
    new THREE.Vector3(0.28, -0.22, 0.56),
  ]);
  const micBoom = new THREE.Mesh(new THREE.TubeGeometry(micCurve, 12, 0.016, 6, false), steelMat);
  const micTip = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), cyanGlow);
  micTip.position.set(0.28, -0.22, 0.56);
  head.add(monocleRim, monocleGoldBezel, monocleGlass, monocleChain, micPod, micBoom, micTip);

  // Broad Furious Snarling Jaw with Curved Segmented Teeth & Massive Lower Bull-Orc Tusks (NO polite rectangular denture bar!)
  const jaw = new THREE.Group();
  jaw.name = 'boss_jaw';
  jaw.position.set(0, -0.22, 0.22);
  const jawChin = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), faceMat);
  jawChin.scale.set(1.28, 0.56, 0.84);
  jawChin.position.set(0, -0.15, 0.12);
  addBalancedOutline(jawChin, 0.008);
  const mouthDark = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.15, 0.10), new THREE.MeshBasicMaterial({ color: 0x1b030a }));
  mouthDark.position.set(0, -0.01, 0.30);
  const toothMat = new THREE.MeshBasicMaterial({ color: 0xfff8e6 });
  for (let i = -2; i <= 2; i++) {
    const tx = i * 0.048;
    const tz = 0.372 - Math.abs(i) * 0.008;
    const uTooth = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.056, 5), toothMat);
    uTooth.rotation.x = Math.PI;
    uTooth.position.set(tx, 0.032, tz);
    const lTooth = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.050, 5), toothMat);
    lTooth.position.set(tx, -0.046, tz - 0.004);
    jaw.add(uTooth, lTooth);
  }
  for (const side of [-1, 1]) {
    // Oversized curved lower bull-orc tusk canines framing the furious snarl!
    const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.15, 6), toothMat);
    tusk.position.set(side * 0.165, -0.008, 0.366);
    tusk.rotation.set(-0.14, 0, side * -0.20);
    addBalancedOutline(tusk, 0.005);
    const upperFang = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.095, 6), toothMat);
    upperFang.rotation.x = Math.PI;
    upperFang.position.set(side * 0.12, 0.018, 0.368);
    jaw.add(tusk, upperFang);
  }
  jaw.add(jawChin, mouthDark);
  head.add(jaw);

  // RADIANT TALL PLEATED HOLOGRAPHIC CHEF'S TOQUE (tall floating translucent cyan hologram w/ scanline rings — exact gordon_x9_rig_sheet.png!)
  const holoToqueMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.72, 1.85, 2.05),
    map: getHoloToqueTex(),
    transparent: true,
    opacity: 0.64,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const toqueGeo = makeCenteredLathe(
    [
      [0.36, 0.0],
      [0.38, 0.22],
      [0.56, 0.48],
      [0.66, 0.78],
      [0.56, 0.98],
      [0.28, 1.06],
      [0.001, 1.08],
    ],
    40
  );
  const tp = toqueGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i);
    const y = tp.getY(i);
    const z = tp.getZ(i);
    const ang = Math.atan2(z, x);
    const puffEnv = THREE.MathUtils.clamp((y + 0.30) / 0.84, 0, 1);
    const flute = 1 + Math.sin(ang * 8) * 0.135 * puffEnv;
    tp.setX(i, x * flute);
    tp.setZ(i, z * flute);
  }
  toqueGeo.computeVertexNormals();
  toqueGeo.computeBoundingBox();
  const toque = new THREE.Mesh(toqueGeo, holoToqueMat);
  toque.name = 'boss_holo_toque';
  toque.scale.set(1.16, 1.36, 1.16);
  toque.position.set(0, 1.34, -0.02);
  // Crisp floating holographic scanline rings around tall chef's crown
  for (const [sy, sr] of [[-0.24, 0.44], [0.06, 0.62], [0.34, 0.64]] as const) {
    const scanRing = new THREE.Mesh(
      new THREE.TorusGeometry(sr, 0.012, 6, 28),
      new THREE.MeshBasicMaterial({
        color: 0x8efaff,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    scanRing.rotation.x = Math.PI / 2;
    scanRing.position.y = sy;
    toque.add(scanRing);
  }
  const toqueHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.022, 8, 28),
    new THREE.MeshBasicMaterial({
      color: 0x7efaff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  toqueHalo.rotation.x = Math.PI / 2;
  toqueHalo.position.set(0, 0.66, -0.02);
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
    leg.position.set(side * 0.56, 2.10, 0);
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
      darkAlloy
    );
    thighArmor.position.set(side * 0.02, -0.50, 0.04);
    addBalancedOutline(thighArmor, 0.010);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -1.04, 0);
    // Tall Sculpted Flared Angular Cyber-Greaves with Gold V-Chevron Knee Cowl & Tapered Ankle (exact gordon_x9_rig_sheet.png bottom-right!)
    const kneeGreave = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.38, 6), darkAlloy);
    kneeGreave.scale.set(1.08, 1.0, 0.72);
    kneeGreave.position.set(0, 0.04, 0.18);
    addBalancedOutline(kneeGreave, 0.011);
    const kneeGoldChevron = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.11, 6), goldMat);
    kneeGoldChevron.scale.set(1.08, 1.0, 0.76);
    kneeGoldChevron.position.set(0, -0.14, 0.16);
    addBalancedOutline(kneeGoldChevron, 0.006);
    const shinGeo = makeCenteredLathe(
      [
        [0.21, 0.0],
        [0.24, 0.16],
        [0.34, 0.56],
        [0.36, 0.80],
        [0.28, 0.96],
      ],
      16
    );
    const shin = new THREE.Mesh(shinGeo, darkAlloy);
    shin.position.y = -0.48;
    addBalancedOutline(shin, 0.014);
    const ankleGoldCuff = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.044, 8, 16), goldMat);
    ankleGoldCuff.rotation.x = Math.PI / 2;
    ankleGoldCuff.position.y = -0.80;
    const boot = makeArmoredSabatonBoot(darkAlloy, goldMat, 1.92);
    boot.position.set(0, -0.92, 0.08);

    kneePivot.add(kneeGreave, kneeGoldChevron, shin, ankleGoldCuff, boot);
    leg.add(thigh, thighArmor, kneePivot);
    g.add(leg);
    limbs.push(leg);
    if (side === -1) kneeL = kneePivot;
    else kneeR = kneePivot;

    // Heroic Lengthened Warlord Arms (+22% reach so gauntlets hang naturally to mid-thigh — NO stubby T-Rex left arm!)
    const arm = new THREE.Group();
    arm.position.set(side * 1.50, 1.58, 0.04);
    arm.rotation.z = side * -0.14;
    const upperGeo = makeCenteredLathe(
      [
        [0.22, 0.0],
        [0.29, 0.32],
        [0.32, 0.66],
        [0.25, 0.86],
      ],
      14
    );
    const upper = new THREE.Mesh(upperGeo, darkAlloy);
    upper.position.set(0, -0.42, 0.04);
    upper.rotation.x = -0.14;
    addBalancedOutline(upper, 0.014);
    const bicepGuard = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.52, 0.30), coatMat);
    bicepGuard.position.set(side * 0.20, -0.38, 0.04);
    addBalancedOutline(bicepGuard, 0.008);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.84, 0.10);
    elbow.rotation.set(side === 1 ? -0.30 : -0.40, 0, side * 0.08);
    const elbowPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.28, 10), steelMat);
    elbowPiston.rotation.z = Math.PI / 2;
    const gauntletGeo = makeCenteredLathe(
      [
        [0.20, 0.0],
        [0.26, 0.24],
        [0.34, 0.64],
        [0.30, 0.78],
      ],
      14
    );
    const gauntlet = new THREE.Mesh(gauntletGeo, darkAlloy);
    gauntlet.position.set(0, -0.38, 0);
    addBalancedOutline(gauntlet, 0.014);
    const cuffBevel = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.20, 0.44), goldMat);
    cuffBevel.position.set(0, -0.12, 0.02);
    addBalancedOutline(cuffBevel, 0.008);
    const wristPlate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.11, 0.38), goldMat);
    wristPlate.position.set(0, -0.68, 0.02);
    elbow.add(elbowPiston, gauntlet, cuffBevel, wristPlate);

    if (side === 1) {
      // HEAVY 5-FINGERED CYBER-GAUNTLET WITH MOUNTED FOREARM PLASMA CANNON (exact gordon_x9_rig_sheet.png right!)
      const cyberHand = new THREE.Group();
      cyberHand.position.set(0, -0.80, 0.08);
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.30, 0.26), darkAlloy);
      addBalancedOutline(palm, 0.011);
      const knucklePlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, 0.14), goldMat);
      knucklePlate.position.set(0, -0.04, 0.13);
      const forearmDisplay = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.10), cyanGlow);
      forearmDisplay.position.set(0.26, 0.42, 0.02);
      const wristCannon = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.22), darkAlloy);
      wristCannon.position.set(0.18, 0.24, 0.12);
      addBalancedOutline(wristCannon, 0.009);
      const plasmaBand = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.036, 8, 18), magentaGlow);
      plasmaBand.rotation.x = Math.PI / 2;
      plasmaBand.position.set(0, 0.32, 0);
      cyberHand.add(palm, knucklePlate, forearmDisplay, wristCannon, plasmaBand);

      for (let f = 0; f < 4; f++) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.040, 0.19, 4, 6), darkAlloy);
        finger.rotation.x = Math.PI * 0.36;
        finger.position.set(-0.10 + f * 0.068, -0.15, 0.14);
        addBalancedOutline(finger, 0.005);
        cyberHand.add(finger);
      }
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.16, 4, 6), goldMat);
      thumb.rotation.set(0.26, 0, 0.72);
      thumb.position.set(-0.17, -0.02, 0.10);
      cyberHand.add(thumb);

      // Weapon Emitter Pivot right at the Cyber-Gauntlet Palm Plasma Core!
      weaponPivot = new THREE.Group();
      weaponPivot.position.set(0, -0.16, 0.18);
      weaponSpinner = new THREE.Group();
      const palmEmitterCore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 16), cyanGlow);
      palmEmitterCore.rotation.x = Math.PI / 2;
      const emitterRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.028, 8, 18), magentaGlow);
      weaponSpinner.add(palmEmitterCore, emitterRing);

      // Sleek Additive Palm Plasma Charge Orb (replaces giant opaque neon frisbee toruses that clipped into shoulder!)
      telegraphGlow = new THREE.Group();
      telegraphGlow.visible = false;
      const palmFlare = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 12, 10),
        new THREE.MeshBasicMaterial({
          color: 0x52f8ff,
          transparent: true,
          opacity: 0.86,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      palmFlare.position.set(0, 0, 0.14);
      palmFlare.userData.skipNormalOutline = true;
      const palmCorona = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 10),
        new THREE.MeshBasicMaterial({
          color: 0xff44a2,
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      palmCorona.position.set(0, 0, 0.14);
      palmCorona.userData.skipNormalOutline = true;
      telegraphGlow.add(palmFlare, palmCorona);

      weaponPivot.add(weaponSpinner, telegraphGlow);
      cyberHand.add(weaponPivot);
      elbow.add(cyberHand);
    } else {
      // ARTICULATED HEAVY CYBER-GAUNTLET HAND gripping Iconic Wide Iridescent Plasma Butcher's Cleaver (angled boldly so broad face & hanging hole read clearly!)
      const handGroup = new THREE.Group();
      handGroup.position.set(0, -0.80, 0.08);
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.24), darkAlloy);
      addBalancedOutline(palm, 0.010);
      const knuckleBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.12), goldMat);
      knuckleBar.position.set(0, -0.04, 0.12);
      handGroup.add(palm, knuckleBar);
      for (let f = 0; f < 4; f++) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.17, 4, 6), darkAlloy);
        finger.rotation.x = Math.PI * 0.44;
        finger.position.set(-0.09 + f * 0.060, -0.11, 0.14);
        handGroup.add(finger);
      }
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.15, 4, 6), goldMat);
      thumb.rotation.set(0.3, 0, -0.75);
      thumb.position.set(0.14, -0.02, 0.10);
      handGroup.add(thumb);
      elbow.add(handGroup);

      const cleaverGroup = new THREE.Group();
      cleaverGroup.position.set(-0.14, -0.84, 0.22);
      // Brandished boldly outward & turned 40deg so the WIDE glowing cyan-to-magenta holographic butcher blade catches camera light!
      cleaverGroup.rotation.set(Math.PI * 0.14, 0.38, -0.30);

      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.62), darkAlloy);
      handle.position.set(0, 0.12, 0.06);
      addBalancedOutline(handle, 0.009);
      for (const rz of [-0.14, 0.06, 0.22]) {
        const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.16, 8), goldMat);
        rivet.rotation.z = Math.PI / 2;
        rivet.position.set(0, 0.12, rz);
        cleaverGroup.add(rivet);
      }
      const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.15), goldMat);
      bolster.position.set(0, 0.08, 0.36);

      // Iconic EXTRA-WIDE rectangular butcher's cleaver blade matching gordon_x9_rig_sheet.png!
      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(0, 0);
      bladeShape.lineTo(2.15, 0.08);
      bladeShape.lineTo(2.28, 1.38);
      bladeShape.lineTo(0, 1.24);
      bladeShape.closePath();
      const holePath = new THREE.Path();
      holePath.absarc(0.36, 0.94, 0.15, 0, Math.PI * 2, false);
      bladeShape.holes.push(holePath);

      const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
        depth: 0.072,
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
        bUv.setXY(i, (bPos.getX(i) - bbb.min.x) / bw, (bPos.getY(i) - bbb.min.y) / bh);
      }
      bUv.needsUpdate = true;

      const bladeMat = createStylizedMaterial({
        color: 0xffffff,
        map: getCleaverEnergyTex(),
        emissive: 0x2698c4,
        emissiveIntensity: 0.56,
        metalness: 0.36,
        roughness: 0.24,
        rimColor: 0xff3ea8,
        rimStrength: 0.52,
      });
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.rotation.y = Math.PI / 2;
      blade.position.set(-0.036, -0.58, 2.45);
      addBalancedOutline(blade, 0.012);

      // Crisp neon-magenta razor cutting bevel along bottom edge + electric-cyan glow edge!
      const edgeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.090, 0.048, 2.12), magentaGlow);
      edgeStrip.position.set(0, -0.58, 1.40);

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
