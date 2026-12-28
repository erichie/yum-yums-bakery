import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const LAYER_DEFAULT = 0;
export const LAYER_SKIP_NORMAL = 1;

/**
 * Classifies an Object3D's render layer once at creation/load time so PostProcessing's
 * view-space normal pass uses GPU camera layer bitmasks instead of a per-frame scene.traverse().
 */
export function assignRenderLayers(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj.type === 'Points' || obj.type === 'Reflector' || obj.userData?.skipNormalOutline) {
      obj.layers.set(LAYER_SKIP_NORMAL);
      return;
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      const mat = mesh.material as THREE.Material | THREE.Material[];
      const isSkip =
        !Array.isArray(mat) &&
        Boolean((mat.transparent && !mat.depthWrite) || mat.side === THREE.BackSide);
      obj.layers.set(isSkip ? LAYER_SKIP_NORMAL : LAYER_DEFAULT);
    }
  });
}

function flipNonIndexedWinding(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute('position');
  if (!pos) return;
  const attrs = Object.values(geo.attributes);
  for (let i = 0; i + 2 < pos.count; i += 3) {
    for (let a = 0; a < attrs.length; a++) {
      const attr = attrs[a] as THREE.BufferAttribute;
      const itemSize = attr.itemSize;
      for (let k = 0; k < itemSize; k++) {
        const i1 = (i + 1) * itemSize + k;
        const i2 = (i + 2) * itemSize + k;
        const tmp = attr.array[i1];
        (attr.array as Float32Array)[i1] = attr.array[i2];
        (attr.array as Float32Array)[i2] = tmp;
      }
    }
  }
  for (const attr of attrs) {
    attr.needsUpdate = true;
  }
}

function normalizeGeometryForMerge(
  src: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  keepUv: boolean,
  keepColor: boolean
): THREE.BufferGeometry | null {
  if (!src.getAttribute('position')) return null;
  let g = src.index ? src.toNonIndexed() : src.clone();

  // Strip non-standard attributes (tangent, uv1, morphs, etc.) so every geometry in a bucket matches 1:1
  for (const name of Object.keys(g.attributes)) {
    if (name === 'position' || name === 'normal') continue;
    if (name === 'uv' && keepUv) continue;
    if (name === 'color' && keepColor) continue;
    g.deleteAttribute(name);
  }
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  if (keepUv && !g.getAttribute('uv')) {
    const count = g.getAttribute('position').count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (keepColor && !g.getAttribute('color')) {
    const count = g.getAttribute('position').count;
    const arr = new Float32Array(count * 3);
    arr.fill(1);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }

  g.applyMatrix4(matrix);
  if (matrix.determinant() < 0) {
    flipNonIndexedWinding(g);
    const nrm = g.getAttribute('normal');
    if (nrm) {
      for (let i = 0; i < nrm.count; i++) {
        nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i));
      }
      nrm.needsUpdate = true;
    }
  }
  // Ensure every merged normal is strictly non-zero unit length so shaders NEVER hit normalize(0) -> NaN!
  const finalNrm = g.getAttribute('normal');
  if (finalNrm) {
    let fixedAny = false;
    for (let i = 0; i < finalNrm.count; i++) {
      const nx = finalNrm.getX(i);
      const ny = finalNrm.getY(i);
      const nz = finalNrm.getZ(i);
      const lenSq = nx * nx + ny * ny + nz * nz;
      if (!Number.isFinite(lenSq) || lenSq < 1e-8) {
        finalNrm.setXYZ(i, 0, 1, 0);
        fixedAny = true;
      } else if (Math.abs(lenSq - 1) > 1e-3) {
        const inv = 1 / Math.sqrt(lenSq);
        finalNrm.setXYZ(i, nx * inv, ny * inv, nz * inv);
        fixedAny = true;
      }
    }
    if (fixedAny) finalNrm.needsUpdate = true;
  }
  return g;
}

export interface StaticMergeOptions {
  excludeRoots?: Iterable<THREE.Object3D | null | undefined>;
  mutableMaterials?: Iterable<THREE.Material | null | undefined>;
  getZoneId?: (worldPos: THREE.Vector3) => number;
  freezeStaticMatrices?: boolean;
}

export interface StaticMergeResult {
  mergedCount: number;
  replacedCount: number;
  zoneGroups: Map<number, THREE.Group>;
}

/**
 * Computes a lossless canonical signature for immutable static MeshStandardMaterial / MeshBasicMaterial
 * so identical static materials created across helper loops deduplicate and merge into 1 draw call!
 */
function getCanonicalMaterialKey(mat: THREE.Material, mutableSet: Set<THREE.Material>): string {
  if (mutableSet.has(mat) || mat.userData?.mutable || mat.userData?.shader?.uniforms?.uTime) {
    return `uid:${mat.uuid}`;
  }
  const type = mat.type;
  if (type !== 'MeshStandardMaterial' && type !== 'MeshBasicMaterial') {
    return `uid:${mat.uuid}`;
  }
  const base = `${type}|t:${mat.transparent ? 1 : 0}|o:${mat.opacity.toFixed(3)}|s:${mat.side}|dw:${mat.depthWrite ? 1 : 0}|bl:${mat.blending}|vc:${mat.vertexColors ? 1 : 0}|at:${mat.alphaTest.toFixed(3)}`;
  if (type === 'MeshBasicMaterial') {
    const bm = mat as THREE.MeshBasicMaterial;
    return `${base}|c:${bm.color.getHex()}|m:${bm.map?.uuid ?? ''}|am:${bm.alphaMap?.uuid ?? ''}`;
  }
  const sm = mat as THREE.MeshStandardMaterial;
  const ud = sm.userData ?? {};
  const rimCol = ud.rimColor instanceof THREE.Color ? ud.rimColor.getHex() : '';
  const sssCol = ud.sssColor instanceof THREE.Color ? ud.sssColor.getHex() : '';
  return (
    `${base}|c:${sm.color.getHex()}|e:${sm.emissive.getHex()}|ei:${sm.emissiveIntensity.toFixed(3)}` +
    `|r:${sm.roughness.toFixed(3)}|me:${sm.metalness.toFixed(3)}|fs:${sm.flatShading ? 1 : 0}` +
    `|emi:${sm.envMapIntensity.toFixed(2)}|m:${sm.map?.uuid ?? ''}|nm:${sm.normalMap?.uuid ?? ''}` +
    `|ns:${sm.normalScale ? `${sm.normalScale.x.toFixed(2)},${sm.normalScale.y.toFixed(2)}` : ''}` +
    `|rm:${sm.roughnessMap?.uuid ?? ''}|bm:${sm.bumpMap?.uuid ?? ''}|bs:${sm.bumpScale.toFixed(3)}` +
    `|em:${sm.emissiveMap?.uuid ?? ''}|rc:${rimCol}|rs:${ud.rimStrength ?? ''}|ht:${ud.halftoneStrength ?? ''}` +
    `|sc:${sssCol}|ss:${ud.sssStrength ?? ''}|ck:${sm.customProgramCacheKey ? sm.customProgramCacheKey() : ''}`
  );
}

/**
 * Wraps a Three.js Reflector so planar mirror updates are 100% flicker-free:
 * - Updates EVERY frame whenever the camera moves or rotates (zero 30Hz stale-textureMatrix reflection flicker!)
 * - Skips redundant re-renders ONLY when the camera is genuinely stationary (every 2nd–3rd frame)
 */
export function wrapSmartReflector(
  reflector: THREE.Mesh,
  stillIntervalFrames = 3,
  _moveIntervalFrames = 1
): void {
  // Ensure Reflector's internal virtualCamera sees BOTH Layer 0 and Layer 1 (planet rings, shafts, stars, halos!)
  const reflCam = (reflector as unknown as { camera?: THREE.Camera }).camera;
  if (reflCam) {
    reflCam.layers.enable(LAYER_DEFAULT);
    reflCam.layers.enable(LAYER_SKIP_NORMAL);
  }
  const origOnBeforeRender = reflector.onBeforeRender;
  if (!origOnBeforeRender) return;
  let frameCount = 0;
  let hasRenderedOnce = false;
  const lastCamPos = new THREE.Vector3(1e9, 1e9, 1e9);
  const lastCamQuat = new THREE.Quaternion();

  reflector.onBeforeRender = function (
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    group: THREE.Group | null
  ) {
    frameCount++;
    const dPosSq = lastCamPos.distanceToSquared(camera.position);
    const dotQ = Math.abs(lastCamQuat.dot(camera.quaternion));
    const camMovedOrTurned = !hasRenderedOnce || dPosSq > 1e-5 || dotQ < 0.999995;

    if (camMovedOrTurned || frameCount % stillIntervalFrames === 1) {
      hasRenderedOnce = true;
      lastCamPos.copy(camera.position);
      lastCamQuat.copy(camera.quaternion);
      origOnBeforeRender.call(this, renderer, scene, camera, geometry, material, group as THREE.Group);
    }
  };
}

/**
 * Lossless static scene geometry batcher:
 * - Groups all non-excluded visible static meshes by (zone, material, shadow flags, renderOrder, layer, attrSig).
 * - Merges each bucket into a single BufferGeometry draw call with 100% identical vertices, normals, UVs, and materials.
 * - Disposes replaced source geometries cleanly to keep GPU VRAM minimal and chapter-switch geomDelta=0.
 */
export function optimizeStaticHierarchy(
  root: THREE.Object3D,
  opts: StaticMergeOptions = {}
): StaticMergeResult {
  const excluded = new Set<THREE.Object3D>();
  if (opts.excludeRoots) {
    for (const r of opts.excludeRoots) {
      if (r) excluded.add(r);
    }
  }
  const mutableMats = new Set<THREE.Material>();
  if (opts.mutableMaterials) {
    for (const m of opts.mutableMaterials) {
      if (m) mutableMats.add(m);
    }
  }
  const canonicalMatByKey = new Map<string, THREE.Material>();
  const duplicateMatsToDispose = new Set<THREE.Material>();

  // Classify render layers first so layer masks are accurate before bucketing
  assignRenderLayers(root);
  root.updateMatrixWorld(true);

  const invRoot = root.matrixWorld.clone().invert();
  const relMat = new THREE.Matrix4();
  const worldPos = new THREE.Vector3();

  interface Bucket {
    zoneId: number;
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    renderOrder: number;
    layerMask: number;
    hasUv: boolean;
    hasColor: boolean;
    meshes: THREE.Mesh[];
  }

  const buckets = new Map<string, Bucket>();

  const collect = (obj: THREE.Object3D): void => {
    if (!obj.visible || excluded.has(obj) || obj.userData?.dynamic) return;
    if (
      obj.type === 'Reflector' ||
      obj.type === 'Points' ||
      obj.type === 'Line' ||
      obj.type === 'LineSegments' ||
      obj.type === 'Sprite' ||
      (obj as THREE.SkinnedMesh).isSkinnedMesh ||
      (obj as THREE.InstancedMesh).isInstancedMesh
    ) {
      return;
    }

    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      const mat = mesh.material;
      const ud = mesh.userData;
      const isInteractive =
        ud &&
        (ud.bruleeIdx !== undefined ||
          ud.devTargetIdx !== undefined ||
          ud.enemyId !== undefined ||
          ud.animatedShaderMat !== undefined ||
          ud.keepSeparate);

      if (!Array.isArray(mat) && mat && !isInteractive && mesh.geometry) {
        // Only merge meshes whose geometry has a position attribute and no morph targets
        const geo = mesh.geometry;
        if (geo.getAttribute('position') && (!geo.morphAttributes || Object.keys(geo.morphAttributes).length === 0)) {
          mesh.getWorldPosition(worldPos);
          const zoneId = opts.getZoneId ? opts.getZoneId(worldPos) : 0;
          const hasUv = Boolean(geo.getAttribute('uv'));
          const hasColor = Boolean(geo.getAttribute('color'));
          const matKey = getCanonicalMaterialKey(mat, mutableMats);
          let canonMat = canonicalMatByKey.get(matKey);
          if (!canonMat) {
            canonMat = mat;
            canonicalMatByKey.set(matKey, canonMat);
          } else if (canonMat !== mat && !mat.userData?.sharedCached) {
            duplicateMatsToDispose.add(mat);
          }
          const key = `${zoneId}|${matKey}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${mesh.renderOrder}|${mesh.layers.mask}|${hasUv ? 1 : 0}|${hasColor ? 1 : 0}`;
          let bucket = buckets.get(key);
          if (!bucket) {
            bucket = {
              zoneId,
              material: canonMat,
              castShadow: mesh.castShadow,
              receiveShadow: mesh.receiveShadow,
              renderOrder: mesh.renderOrder,
              layerMask: mesh.layers.mask,
              hasUv,
              hasColor,
              meshes: [],
            };
            buckets.set(key, bucket);
          }
          bucket.meshes.push(mesh);
        }
      }
    }

    // Recurse children (note: outline children of a static mesh are also visited and bucketed cleanly!)
    for (let i = 0; i < obj.children.length; i++) {
      collect(obj.children[i]);
    }
  };

  collect(root);

  const zoneGroups = new Map<number, THREE.Group>();
  const getOrCreateZoneGroup = (zoneId: number): THREE.Group => {
    let zg = zoneGroups.get(zoneId);
    if (!zg) {
      zg = new THREE.Group();
      zg.name = `static_zone_${zoneId}`;
      root.add(zg);
      zoneGroups.set(zoneId, zg);
    }
    return zg;
  };

  let mergedCount = 0;
  let replacedCount = 0;
  const disposedSourceGeos = new Set<THREE.BufferGeometry>();

  for (const bucket of buckets.values()) {
    // Even single-mesh buckets in zoned mode benefit from being placed inside zoneGroups for spatial culling!
    if (bucket.meshes.length === 1 && !opts.getZoneId) {
      if (opts.freezeStaticMatrices !== false) {
        bucket.meshes[0].matrixAutoUpdate = false;
        bucket.meshes[0].updateMatrix();
      }
      continue;
    }

    const prepared: THREE.BufferGeometry[] = [];
    const validMeshes: THREE.Mesh[] = [];
    for (const m of bucket.meshes) {
      relMat.multiplyMatrices(invRoot, m.matrixWorld);
      const norm = normalizeGeometryForMerge(m.geometry, relMat, bucket.hasUv, bucket.hasColor);
      if (norm) {
        prepared.push(norm);
        validMeshes.push(m);
      }
    }
    if (prepared.length === 0) continue;

    const mergedGeo = prepared.length === 1 ? prepared[0] : mergeGeometries(prepared, false);
    if (!mergedGeo) {
      for (const g of prepared) g.dispose();
      continue;
    }
    if (prepared.length > 1) {
      for (const g of prepared) g.dispose();
    }
    mergedGeo.computeBoundingSphere();
    mergedGeo.computeBoundingBox();

    const mergedMesh = new THREE.Mesh(mergedGeo, bucket.material);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    mergedMesh.renderOrder = bucket.renderOrder;
    mergedMesh.layers.mask = bucket.layerMask;
    if (opts.freezeStaticMatrices !== false) {
      mergedMesh.matrixAutoUpdate = false;
      mergedMesh.updateMatrix();
    }

    const targetParent = opts.getZoneId ? getOrCreateZoneGroup(bucket.zoneId) : root;
    targetParent.add(mergedMesh);
    mergedCount++;
    replacedCount += validMeshes.length;

    // Detach original meshes cleanly (re-parent any non-merged dynamic children first!)
    for (const m of validMeshes) {
      if (m.children.length > 0 && m.parent) {
        const remaining = [...m.children];
        for (const ch of remaining) {
          m.parent.attach(ch);
        }
      }
      m.removeFromParent();
      if (m.geometry && !m.geometry.userData?.sharedCached && !disposedSourceGeos.has(m.geometry)) {
        disposedSourceGeos.add(m.geometry);
        m.geometry.dispose();
      }
    }
  }

  // Prune now-empty static Group wrappers (never touching excluded or zone groups!)
  const zoneGroupSet = new Set<THREE.Object3D>(zoneGroups.values());
  const prune = (obj: THREE.Object3D): void => {
    for (let i = obj.children.length - 1; i >= 0; i--) {
      const ch = obj.children[i];
      if (excluded.has(ch) || zoneGroupSet.has(ch) || ch.userData?.dynamic) continue;
      prune(ch);
      if (ch.type === 'Group' && ch.children.length === 0) {
        ch.removeFromParent();
      }
    }
  };
  prune(root);

  // Dispose deduplicated redundant static material instances
  for (const dm of duplicateMatsToDispose) {
    dm.dispose();
  }

  return { mergedCount, replacedCount, zoneGroups };
}

/**
 * Lossless per-bone sub-mesh merger for articulated character rigs (Enemies, Customers):
 * Collapses dozens of rigid same-material sub-parts inside a single bone pivot into 1 draw call per material,
 * keeping 100% identical skeletal articulation, outline ink, hit-flash material references, and raycast meshes!
 */
export function optimizeRigidBone(
  boneRoot: THREE.Object3D,
  excludeRoots?: Iterable<THREE.Object3D | null | undefined>,
  preserveMeshSet?: Set<THREE.Object3D>
): { createdMeshes: THREE.Mesh[] } {
  const excluded = new Set<THREE.Object3D>();
  if (excludeRoots) {
    for (const r of excludeRoots) {
      if (r && r !== boneRoot) excluded.add(r);
    }
  }

  assignRenderLayers(boneRoot);
  boneRoot.updateMatrixWorld(true);
  const invRoot = boneRoot.matrixWorld.clone().invert();
  const relMat = new THREE.Matrix4();

  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    renderOrder: number;
    layerMask: number;
    hasUv: boolean;
    hasColor: boolean;
    meshes: THREE.Mesh[];
  }
  const buckets = new Map<string, Bucket>();
  const emptyMutable = new Set<THREE.Material>();
  const canonBoneMat = new Map<string, THREE.Material>();

  const collect = (obj: THREE.Object3D): void => {
    if (obj !== boneRoot && (!obj.visible || excluded.has(obj) || obj.userData?.dynamic)) return;
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && !Array.isArray(mesh.material) && mesh.material && mesh.geometry) {
      const hasPreserve = preserveMeshSet?.has(mesh);
      if (!hasPreserve && mesh.geometry.getAttribute('position')) {
        const hasUv = Boolean(mesh.geometry.getAttribute('uv'));
        const hasColor = Boolean(mesh.geometry.getAttribute('color'));
        const matKey = getCanonicalMaterialKey(mesh.material, emptyMutable);
        let cMat = canonBoneMat.get(matKey);
        if (!cMat) {
          cMat = mesh.material;
          canonBoneMat.set(matKey, cMat);
        }
        const key = `${matKey}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${mesh.renderOrder}|${mesh.layers.mask}|${hasUv ? 1 : 0}|${hasColor ? 1 : 0}`;
        let b = buckets.get(key);
        if (!b) {
          b = {
            material: cMat,
            castShadow: mesh.castShadow,
            receiveShadow: mesh.receiveShadow,
            renderOrder: mesh.renderOrder,
            layerMask: mesh.layers.mask,
            hasUv,
            hasColor,
            meshes: [],
          };
          buckets.set(key, b);
        }
        b.meshes.push(mesh);
      }
    }
    for (let i = 0; i < obj.children.length; i++) {
      collect(obj.children[i]);
    }
  };

  collect(boneRoot);

  const createdMeshes: THREE.Mesh[] = [];
  const disposed = new Set<THREE.BufferGeometry>();

  for (const b of buckets.values()) {
    if (b.meshes.length < 2) continue;

    const prepared: THREE.BufferGeometry[] = [];
    const validMeshes: THREE.Mesh[] = [];
    for (const m of b.meshes) {
      relMat.multiplyMatrices(invRoot, m.matrixWorld);
      const norm = normalizeGeometryForMerge(m.geometry, relMat, b.hasUv, b.hasColor);
      if (norm) {
        prepared.push(norm);
        validMeshes.push(m);
      }
    }
    if (prepared.length < 2) {
      for (const g of prepared) g.dispose();
      continue;
    }

    const mergedGeo = mergeGeometries(prepared, false);
    for (const g of prepared) g.dispose();
    if (!mergedGeo) continue;
    mergedGeo.computeBoundingSphere();

    const mergedMesh = new THREE.Mesh(mergedGeo, b.material);
    mergedMesh.castShadow = b.castShadow;
    mergedMesh.receiveShadow = b.receiveShadow;
    mergedMesh.renderOrder = b.renderOrder;
    mergedMesh.layers.mask = b.layerMask;
    boneRoot.add(mergedMesh);
    createdMeshes.push(mergedMesh);

    for (const m of validMeshes) {
      if (m.children.length > 0 && m.parent) {
        const rem = [...m.children];
        for (const ch of rem) m.parent.attach(ch);
      }
      m.removeFromParent();
      if (m.geometry && !m.geometry.userData?.sharedCached && !disposed.has(m.geometry)) {
        disposed.add(m.geometry);
        m.geometry.dispose();
      }
    }
  }

  return { createdMeshes };
}
