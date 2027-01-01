import * as THREE from 'three';
import { addInkOutline, createStylizedMaterial, ProceduralTextures } from '../engine/SpiderVerseShader';
import { ProceduralPBR } from '../engine/ProceduralPBR';
import { getBrushedSteelTex, getCrimsonAnodizedTex } from './WeaponTextures';

let texParchmentPage: THREE.CanvasTexture | null = null;
let texStoneMasonry: THREE.CanvasTexture | null = null;

function getParchmentPageTex(): THREE.CanvasTexture {
  if (texParchmentPage) return texParchmentPage;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, '#f8e6b4');
  g.addColorStop(0.5, '#ebd08c');
  g.addColorStop(1, '#dcba72');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle weathered border
  ctx.strokeStyle = '#9c6e3b';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 228, 228);

  // Cinnamon roll / sourdough swirl illustration in center
  ctx.strokeStyle = '#6b4222';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let t = 0; t < 3.8 * Math.PI; t += 0.12) {
    const r = 4 + t * 3.8;
    const x = 128 + Math.cos(t) * r;
    const y = 112 + Math.sin(t) * r * 0.72;
    if (t === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Handwritten recipe lines
  ctx.strokeStyle = 'rgba(92, 54, 28, 0.55)';
  ctx.lineWidth = 2;
  for (let y = 178; y <= 214; y += 12) {
    ctx.beginPath();
    ctx.moveTo(44, y);
    ctx.lineTo(212, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  texParchmentPage = tex;
  return tex;
}

function getStoneMasonryTex(): THREE.CanvasTexture {
  if (texStoneMasonry) return texStoneMasonry;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5c554c';
  ctx.fillRect(0, 0, 256, 256);
  const tones = ['#7d7468', '#6e665b', '#8b8173', '#635c52'];
  const rows = 5;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 32;
    for (let x = -64; x < 256; x += 64) {
      ctx.fillStyle = tones[(r + Math.abs(Math.floor(x / 64))) % tones.length];
      ctx.fillRect(x + offset + 3, r * rowH + 3, 58, rowH - 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  texStoneMasonry = tex;
  return tex;
}

// ============================================================================
// 1. CHERRY-RED STAND MIXER (prop_stand_mixer_turnaround.png)
// ============================================================================

export function createStandMixer(chaotic = false): {
  group: THREE.Group;
  headPivot: THREE.Group;
  whiskPivot: THREE.Group;
  speedLever: THREE.Object3D;
} {
  const g = new THREE.Group();
  const redEnamel = createStylizedMaterial({
    color: chaotic ? 0xe0282e : 0xc94248,
    map: getCrimsonAnodizedTex(),
    emissive: chaotic ? 0x2a0204 : 0x000000,
    emissiveIntensity: chaotic ? 0.32 : 0.0,
    metalness: chaotic ? 0.32 : 0.36,
    envMapIntensity: 0.88,
    rimColor: chaotic ? 0xff9a8a : 0xd9b8ae,
    rimStrength: chaotic ? 0.24 : 0.18,
  });
  const steelMat = createStylizedMaterial({
    color: 0xeaf2fa,
    map: getBrushedSteelTex(),
    metalness: 0.88,
    envMapIntensity: 1.15,
    rimColor: 0xffffff,
  });
  const darkKnurl = createStylizedMaterial({ color: 0x22202a, roughness: 0.5, metalness: 0.2 });

  // Heavy teardrop cast-iron base
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 0.38), redEnamel);
  basePlate.position.set(0, 0.035, 0);
  addInkOutline(basePlate, 1.03);
  const frontFootPad = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.04, 18), redEnamel);
  frontFootPad.position.set(0.12, 0.055, 0);
  g.add(basePlate, frontFootPad);

  // Curved rear pedestal column
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, 0.06, 0),
    new THREE.Vector3(-0.22, 0.24, 0),
    new THREE.Vector3(-0.17, 0.42, 0),
  ]);
  const pedestal = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 12, 0.088, 12, false), redEnamel);
  addInkOutline(pedestal, 1.035);
  g.add(pedestal);

  // LatheGeometry Stainless Mixing Bowl
  const bowlPts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.135, 0),
    new THREE.Vector2(0.175, 0.08),
    new THREE.Vector2(0.215, 0.22),
    new THREE.Vector2(0.232, 0.28),
    new THREE.Vector2(0.218, 0.28),
  ];
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 20), steelMat);
  bowl.position.set(0.12, 0.075, 0);
  addInkOutline(bowl, 1.035);
  g.add(bowl);

  // Tilt-head hinge at (-0.16, 0.42, 0)
  const headPivot = new THREE.Group();
  headPivot.position.set(-0.16, 0.42, 0);
  g.add(headPivot);

  // Rounded motor head body
  const headMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.108, 0.34, 8, 14), redEnamel);
  headMain.rotation.z = Math.PI / 2;
  headMain.position.set(0.18, 0.08, 0);
  addInkOutline(headMain, 1.03);

  // Brushed chrome trim band wrapping motor head
  const chromeBand = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.036, 0.222), steelMat);
  chromeBand.position.set(0.18, 0.032, 0);

  // Front attachment hub cap
  const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.06, 14), steelMat);
  hubCap.rotation.z = Math.PI / 2;
  hubCap.position.set(0.45, 0.08, 0);

  // Speed selector lever on left/front-facing side of motor head
  const speedLever = new THREE.Group();
  speedLever.position.set(0.18, 0.035, 0.115);
  const leverStem = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.014, 0.024), darkKnurl);
  const leverKnob = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), darkKnurl);
  leverKnob.position.set(0.012, 0, 0.015);
  speedLever.add(leverStem, leverKnob);
  if (chaotic) {
    speedLever.rotation.z = 0.35;
  }

  // Planetary gearbox collar underneath front head
  const planetaryCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.064, 0.05, 14), steelMat);
  planetaryCollar.position.set(0.28, -0.02, 0);

  headPivot.add(headMain, chromeBand, hubCap, speedLever, planetaryCollar);

  // Planetary Wire Whisk pivoting inside bowl
  const whiskPivot = new THREE.Group();
  whiskPivot.position.set(0.28, -0.05, 0);
  const whiskChuck = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.04, 12), steelMat);
  whiskPivot.add(whiskChuck);
  for (let i = 0; i < 4; i++) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.008, 6, 16), steelMat);
    hoop.scale.set(0.88, 1.35, 1.0);
    hoop.position.y = -0.11;
    hoop.rotation.y = (i / 4) * Math.PI;
    whiskPivot.add(hoop);
  }
  headPivot.add(whiskPivot);

  if (chaotic) {
    // Rich golden-cream whipped batter swirling inside the stainless bowl + translucent depthWrite:false splash ribbons (ZERO Depth-Sobel black spider-leg outlines!)
    const batterBowlMat = createStylizedMaterial({
      color: 0xf4dfb0,
      roughness: 0.18,
      metalness: 0.04,
      rimColor: 0xfff8e2,
      rimStrength: 0.24,
    });
    const batterSplashMat = new THREE.MeshStandardMaterial({
      color: 0xf8e6bd,
      emissive: 0x3a2c16,
      emissiveIntensity: 0.25,
      roughness: 0.16,
      metalness: 0.02,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    const bowlFill = new THREE.Mesh(new THREE.CylinderGeometry(0.198, 0.165, 0.17, 16), batterBowlMat);
    bowlFill.position.set(0.12, 0.22, 0);
    // Creamy batter overflowing organically down the front lip of the stainless bowl (exact Act 3 concept!)
    const rimGlop = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), batterBowlMat);
    rimGlop.scale.set(1.15, 0.65, 1.35);
    rimGlop.position.set(0.16, 0.31, 0.17);
    const bowlDrip = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.14, 6, 8), batterBowlMat);
    bowlDrip.position.set(0.17, 0.21, 0.225);
    bowlDrip.rotation.x = 0.08;
    g.add(bowlFill, rimGlop, bowlDrip);
    // Sculpted organic creamy splash plumes & flying teardrop globs (NOT uniform thin pipe arches!)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.25;
      const r0 = 0.14 + (i % 2) * 0.04;
      const r1 = 0.26 + (i % 3) * 0.06;
      const h1 = 0.34 + (i % 3) * 0.075;
      // Tapered teardrop splash streak launching upward & outward
      const streak = new THREE.Mesh(new THREE.ConeGeometry(0.022 + (i % 2) * 0.008, 0.15 + (i % 3) * 0.05, 7), batterSplashMat);
      streak.position.set(0.12 + Math.cos(a) * r0, 0.32 + (i % 3) * 0.03, Math.sin(a) * r0);
      streak.rotation.set(Math.sin(a) * 0.65, 0, -Math.cos(a) * 0.65);
      streak.userData.skipNormalOutline = true;
      const droplet = new THREE.Mesh(new THREE.SphereGeometry(0.026 + (i % 3) * 0.008, 7, 6), batterSplashMat);
      droplet.scale.set(1.25, 0.82, 0.88);
      droplet.position.set(0.12 + Math.cos(a) * r1, h1, Math.sin(a) * r1);
      droplet.userData.skipNormalOutline = true;
      const microDrop = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 5), batterSplashMat);
      microDrop.position.set(0.12 + Math.cos(a + 0.18) * (r1 + 0.08), h1 + 0.05, Math.sin(a + 0.18) * (r1 + 0.08));
      microDrop.userData.skipNormalOutline = true;
      g.add(streak, droplet, microDrop);
    }
  }

  return { group: g, headPivot, whiskPivot, speedLever };
}

// ============================================================================
// 2. BRICK HEARTH OVEN (prop_brick_oven_turnaround.png)
// ============================================================================

let cachedFireGlowTex: THREE.CanvasTexture | null = null;
let cachedFlamePlumeTex: THREE.CanvasTexture | null = null;
let cachedEmberSparkTex: THREE.CanvasTexture | null = null;
let cachedEmberLogTex: THREE.CanvasTexture | null = null;
let cachedSmokeWispTex: THREE.CanvasTexture | null = null;
let cachedWoodEndCapTex: THREE.CanvasTexture | null = null;
let cachedCarvedStoneTex: THREE.CanvasTexture | null = null;
let cachedFireboxBrickTex: THREE.CanvasTexture | null = null;

function getFireboxBrickTex(): THREE.CanvasTexture {
  if (cachedFireboxBrickTex) return cachedFireboxBrickTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Warm fire-lit lower terracotta brick grading smoothly into charred soot-darkened upper vault!
  ctx.fillStyle = '#140b08';
  ctx.fillRect(0, 0, 512, 512);
  const rows = 14;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1); // 0 = top charred crown, 1 = lower fire-lit hearth!
    const off = (r % 2) * 36;
    for (let x = -36; x < 512; x += 72) {
      const jitter = ((r * 17 + Math.abs(x) * 7) % 15) - 7;
      const red = Math.round(32 + t * t * 145 + jitter);
      const grn = Math.round(20 + t * t * 62 + jitter * 0.5);
      const blu = Math.round(16 + t * t * 24);
      ctx.fillStyle = `rgb(${Math.max(18, red)},${Math.max(12, grn)},${Math.max(10, blu)})`;
      ctx.fillRect(x + off + 3, r * rowH + 3, 66, rowH - 6);
    }
  }
  // Soft fiery amber radiant bounce glow along bottom third of firebox masonry
  const glow = ctx.createLinearGradient(0, 220, 0, 512);
  glow.addColorStop(0.0, 'rgba(255, 110, 20, 0.0)');
  glow.addColorStop(0.65, 'rgba(255, 118, 24, 0.28)');
  glow.addColorStop(1.0, 'rgba(255, 162, 52, 0.52)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 220, 512, 292);
  cachedFireboxBrickTex = new THREE.CanvasTexture(c);
  cachedFireboxBrickTex.wrapS = THREE.RepeatWrapping;
  cachedFireboxBrickTex.wrapT = THREE.ClampToEdgeWrapping;
  cachedFireboxBrickTex.colorSpace = THREE.SRGBColorSpace;
  return cachedFireboxBrickTex;
}

function getWoodEndCapTex(): THREE.CanvasTexture {
  if (cachedWoodEndCapTex) return cachedWoodEndCapTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const bg = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  bg.addColorStop(0.0, '#8d653e');
  bg.addColorStop(0.55, '#a87d4f');
  bg.addColorStop(0.86, '#92673d');
  bg.addColorStop(1.0, '#442814');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);
  // Concentric annual growth rings
  for (let r = 8; r <= 56; r += 7) {
    ctx.strokeStyle = r % 14 === 0 ? 'rgba(64, 38, 18, 0.55)' : 'rgba(116, 76, 40, 0.38)';
    ctx.lineWidth = r % 14 === 0 ? 1.8 : 1.1;
    ctx.beginPath();
    ctx.arc(64, 64, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Radial seasoned-wood split cracks
  ctx.strokeStyle = 'rgba(42, 22, 10, 0.68)';
  ctx.lineWidth = 2.0;
  for (const ang of [0.3, 2.4, 4.7]) {
    ctx.beginPath();
    ctx.moveTo(64, 64);
    ctx.lineTo(64 + Math.cos(ang) * 52, 64 + Math.sin(ang) * 52);
    ctx.stroke();
  }
  cachedWoodEndCapTex = new THREE.CanvasTexture(c);
  cachedWoodEndCapTex.colorSpace = THREE.SRGBColorSpace;
  return cachedWoodEndCapTex;
}

function getCarvedStoneTex(): THREE.CanvasTexture {
  if (cachedCarvedStoneTex) return cachedCarvedStoneTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // Matte chiseled pale limestone grain & mineral pitting (ZERO vertical wood streaks!)
  ctx.fillStyle = '#aba090';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const px = (i * 59 + (i % 7) * 19) % 256;
    const py = (i * 97 + (i % 11) * 13) % 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(62, 54, 46, 0.16)' : i % 3 === 1 ? 'rgba(226, 218, 204, 0.16)' : 'rgba(92, 82, 70, 0.12)';
    ctx.fillRect(px, py, 3 + (i % 4), 3 + (i % 3));
  }
  // Subtle chiseled border bevel
  ctx.strokeStyle = 'rgba(54, 46, 38, 0.36)';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 246, 246);
  cachedCarvedStoneTex = new THREE.CanvasTexture(c);
  cachedCarvedStoneTex.colorSpace = THREE.SRGBColorSpace;
  return cachedCarvedStoneTex;
}

function getEmberSparkTex(): THREE.CanvasTexture {
  if (cachedEmberSparkTex) return cachedEmberSparkTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255, 255, 232, 1.0)');
  g.addColorStop(0.28, 'rgba(255, 198, 72, 0.92)');
  g.addColorStop(0.62, 'rgba(242, 88, 18, 0.45)');
  g.addColorStop(1.0, 'rgba(180, 32, 4, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  cachedEmberSparkTex = new THREE.CanvasTexture(c);
  cachedEmberSparkTex.colorSpace = THREE.SRGBColorSpace;
  return cachedEmberSparkTex;
}

function getEmberLogTex(): THREE.CanvasTexture {
  if (cachedEmberLogTex) return cachedEmberLogTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#180d09';
  ctx.fillRect(0, 0, 256, 128);
  // Charred alligator-bark cracks glowing molten orange-amber from within!
  for (let i = 0; i < 42; i++) {
    const x = (i * 47) % 256;
    const y = (i * 29) % 128;
    const w = 18 + (i % 4) * 14;
    ctx.fillStyle = i % 3 === 0 ? '#2b160e' : '#110806';
    ctx.fillRect(x, y, w, 10 + (i % 3) * 5);
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 28; i++) {
    const sx = (i * 37) % 240;
    const sy = 14 + ((i * 53) % 100);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 134, 24, 0.92)' : 'rgba(255, 214, 92, 0.85)';
    ctx.lineWidth = i % 3 === 0 ? 3.2 : 1.8;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 16 + (i % 5) * 6, sy + ((i % 2) * 8 - 4));
    ctx.stroke();
  }
  cachedEmberLogTex = new THREE.CanvasTexture(c);
  cachedEmberLogTex.wrapS = THREE.RepeatWrapping;
  cachedEmberLogTex.wrapT = THREE.RepeatWrapping;
  cachedEmberLogTex.colorSpace = THREE.SRGBColorSpace;
  return cachedEmberLogTex;
}

function getSmokeWispTex(): THREE.CanvasTexture {
  if (cachedSmokeWispTex) return cachedSmokeWispTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
  g.addColorStop(0.0, 'rgba(72, 54, 46, 0.36)');
  g.addColorStop(0.55, 'rgba(54, 40, 36, 0.16)');
  g.addColorStop(1.0, 'rgba(32, 24, 22, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  cachedSmokeWispTex = new THREE.CanvasTexture(c);
  cachedSmokeWispTex.colorSpace = THREE.SRGBColorSpace;
  return cachedSmokeWispTex;
}

/** Custom Real-Time Animated Volumetric GLSL FBM Hearth Fire Shader (rich crimson/orange/gold swirling tongues — zero washed-out white clipping!) */
function createVolumetricFireShaderMat(seed: number, intensity = 1.0, additive = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: seed },
      uIntensity: { value: intensity },
      uAdditive: { value: additive ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float sway = sin(uTime * 6.8 + uv.y * 5.6 + uSeed) * 0.062 * uv.y * uv.y;
        float swayZ = cos(uTime * 5.2 + uv.y * 4.4 + uSeed * 1.7) * 0.04 * uv.y;
        p.x += sway;
        p.z += swayZ;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      uniform float uIntensity;
      uniform float uAdditive;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.04 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = vUv;
        float t = uTime * 3.15;
        // High-definition roaring wood-fire tongues with dark swirling negative-space eddies!
        float n1 = fbm(vec2(uv.x * 5.6 + uSeed, uv.y * 3.8 - t));
        float n2 = fbm(vec2(uv.x * 12.2 - uSeed * 0.7, uv.y * 7.2 - t * 1.65));
        float n3 = fbm(vec2(uv.x * 20.0 + uSeed * 1.3, uv.y * 11.5 - t * 2.2));
        float turb = (n1 * 0.52 + n2 * 0.32 + n3 * 0.16);

        float xDist = abs(uv.x - 0.5) * 2.0;
        // Distinct carved multi-tongue peaks + swirling curling flame tips
        float tongueBias = sin(uv.x * 13.5 + uSeed) * 0.18 * (1.0 - uv.y * 0.3)
                         + cos(uv.x * 24.0 - t * 1.6 + uSeed) * 0.075 * uv.y;
        float maxH = (0.95 - xDist * xDist * 0.8 + tongueBias) * (0.50 + turb * 0.84);
        float verticalMask = smoothstep(maxH, maxH - 0.34, uv.y) * smoothstep(0.0, 0.10, uv.y);
        float edgeMask = smoothstep(1.0, 0.48, xDist + (turb - 0.5) * 0.52);
        // Carve rich swirling dark pockets inside the flames so you see licking tongues, NOT a solid triangle!
        float swirlPocket = smoothstep(0.24, 0.74, n2 + (1.0 - uv.y) * 0.38);
        float heat = clamp(verticalMask * edgeMask * swirlPocket * (0.64 + turb * 0.74), 0.0, 1.0);

        if (heat < 0.05) discard;

        // Deep dramatic blackbody ramp: dark smoky crimson tips -> vivid tangerine -> molten gold -> tight bright core!
        vec3 cSmoke = vec3(0.45, 0.03, 0.005);
        vec3 cDeep  = vec3(0.92, 0.18, 0.01);
        vec3 cMid   = vec3(1.0, 0.44, 0.03);
        vec3 cGold  = vec3(1.0, 0.78, 0.16);
        vec3 cCore  = vec3(1.0, 0.94, 0.64);

        vec3 col = mix(cSmoke, cDeep, smoothstep(0.06, 0.28, heat));
        col = mix(col, cMid, smoothstep(0.26, 0.56, heat));
        col = mix(col, cGold, smoothstep(0.54, 0.82, heat));
        col = mix(col, cCore, smoothstep(0.82, 0.98, heat) * (1.0 - uv.y * 0.82));

        float baseAlpha = uAdditive > 0.5 ? 0.42 : 0.88;
        float alpha = smoothstep(0.06, 0.42, heat) * baseAlpha * uIntensity;
        float boost = uAdditive > 0.5 ? 1.15 : 1.04;
        gl_FragColor = vec4(col * boost, alpha);
      }
    `,
  });
}

function getFireGlowTex(): THREE.CanvasTexture {
  if (cachedFireGlowTex) return cachedFireGlowTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // Rich deep burnt-orange & amber firebox bounce glow (ZERO blown-out white center!)
  const g = ctx.createRadialGradient(128, 178, 12, 128, 158, 128);
  g.addColorStop(0.0, 'rgba(255, 162, 42, 0.86)');
  g.addColorStop(0.35, 'rgba(224, 86, 16, 0.74)');
  g.addColorStop(0.68, 'rgba(138, 36, 8, 0.44)');
  g.addColorStop(1.0, 'rgba(24, 10, 5, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  cachedFireGlowTex = new THREE.CanvasTexture(c);
  cachedFireGlowTex.colorSpace = THREE.SRGBColorSpace;
  return cachedFireGlowTex;
}

function getFlamePlumeTex(): THREE.CanvasTexture {
  if (cachedFlamePlumeTex) return cachedFlamePlumeTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  // Layered painterly organic licking flame tongues (tall warm golden-orange campfire tongues over dark charred logs!)
  const tongues: [number, number, number, number, string, string][] = [
    [54, 240, 48, 134, 'rgba(218, 88, 18, 0.86)', 'rgba(170, 46, 8, 0)'],
    [200, 240, 46, 128, 'rgba(212, 84, 18, 0.84)', 'rgba(165, 42, 8, 0)'],
    [128, 242, 70, 204, 'rgba(236, 126, 28, 0.92)', 'rgba(190, 62, 12, 0)'],
    [94, 242, 48, 162, 'rgba(246, 166, 46, 0.9)', 'rgba(205, 88, 18, 0)'],
    [160, 242, 46, 156, 'rgba(244, 162, 44, 0.9)', 'rgba(200, 84, 18, 0)'],
    [128, 244, 34, 114, 'rgba(255, 224, 136, 0.94)', 'rgba(235, 160, 48, 0)'],
    [106, 244, 22, 88, 'rgba(255, 232, 154, 0.9)', 'rgba(235, 168, 56, 0)'],
    [148, 244, 20, 82, 'rgba(255, 232, 154, 0.9)', 'rgba(235, 168, 56, 0)'],
  ];
  for (const [cx, baseY, rx, h, c0, c1] of tongues) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - rx, baseY);
    ctx.bezierCurveTo(cx - rx * 0.9, baseY - h * 0.52, cx - rx * 0.25, baseY - h * 0.82, cx + (cx > 128 ? 8 : -8), baseY - h);
    ctx.bezierCurveTo(cx + rx * 0.35, baseY - h * 0.72, cx + rx * 0.9, baseY - h * 0.44, cx + rx, baseY);
    ctx.closePath();
    const g = ctx.createRadialGradient(cx, baseY - h * 0.22, 6, cx, baseY - h * 0.45, h * 0.88);
    g.addColorStop(0, c0);
    g.addColorStop(0.65, c0);
    g.addColorStop(1, c1);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }
  // Floating glowing ember sparks above fire
  for (let i = 0; i < 18; i++) {
    const sx = 54 + (i * 41) % 148;
    const sy = 34 + (i * 29) % 110;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 232, 130, 0.88)' : 'rgba(255, 148, 42, 0.82)';
    ctx.beginPath();
    ctx.arc(sx, sy, 1.8 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  cachedFlamePlumeTex = new THREE.CanvasTexture(c);
  cachedFlamePlumeTex.colorSpace = THREE.SRGBColorSpace;
  return cachedFlamePlumeTex;
}

export function createBrickHearthOven(): {
  group: THREE.Group;
  doorPivot: THREE.Group;
  emberLightMat: THREE.MeshBasicMaterial;
  updateFire: (dt: number, animTime: number) => void;
} {
  // Concept-exact monolithic vaulted artisan brick hearth oven (media_1798305036612_ec0dda44.jpg):
  // - TRUE arched cutouts via ExtrudeGeometry with warm soot-gradient vertex coloring (darker smoked chimney, glowing hearth!)
  // - Deep soot-blackened lower arched firewood cubby framed by 15 radial brick voussoirs + 22 split oak logs
  // - Thick weathered overhanging stone hearth slab ledge with warm underside shadow
  // - Painterly layered glowing hearth fire plumes (ZERO sharp geometric cones!)
  const g = new THREE.Group();

  const brickPbr = ProceduralPBR.brickWall(2.4, 1.8);
  // Warmer golden-terracotta kiln brick tint so the vaulted hearth oven pops boldly forward against the darker shadowed back wall!
  const brickMat = createStylizedMaterial({
    map: brickPbr.map,
    normalMap: brickPbr.normalMap,
    normalScale: 1.35,
    roughnessMap: brickPbr.roughnessMap,
    color: 0xf4bc90,
    emissive: 0x321406,
    emissiveIntensity: 0.22,
    rimColor: 0xffa652,
    rimStrength: 0.2,
  });
  brickMat.vertexColors = true;

  const paintVerticalSoot = (geo: THREE.BufferGeometry, minY: number, maxY: number, baseWarm = 1.0, topDark = 0.56) => {
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const t = THREE.MathUtils.clamp((y - minY) / Math.max(0.01, maxY - minY), 0, 1);
      // Darker smoked soot on recessed side returns (z < 0.72) & outer flanks, warm glowing brick on front face for bold 3D chimney relief!
      const sideReturnShade = z < 0.72 ? 0.62 : 1.0;
      const sideShade = (1.0 - Math.min(0.24, (Math.abs(x) / 1.72) * 0.24)) * sideReturnShade;
      const hearthGlow = Math.exp(-((x * x) * 0.85 + (y - 1.85) * (y - 1.85) * 1.05)) * 0.38;
      const v = THREE.MathUtils.lerp(baseWarm, topDark, t * t) * sideShade;
      cols[i * 3] = Math.min(1.24, v + hearthGlow * 1.15);
      cols[i * 3 + 1] = Math.min(1.14, v * 0.95 + hearthGlow * 0.72);
      cols[i * 3 + 2] = Math.min(1.0, v * 0.88 + hearthGlow * 0.28);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  };

  const brickArchMat = createStylizedMaterial({
    color: 0x7a483a,
    roughness: 0.92,
    rimColor: 0xd99e68,
    rimStrength: 0.14,
  });
  const brickArchDarkMat = createStylizedMaterial({
    color: 0x543228,
    roughness: 0.94,
    rimColor: 0xc28654,
    rimStrength: 0.1,
  });
  const stoneMat = createStylizedMaterial({
    map: getCarvedStoneTex(),
    color: 0xa69987,
    roughness: 0.96,
    metalness: 0.0,
    rimColor: 0xffd296,
    rimStrength: 0.08,
  });
  const keystoneMat = createStylizedMaterial({
    map: getCarvedStoneTex(),
    color: 0xc4b8a4,
    roughness: 0.94,
    metalness: 0.0,
    rimColor: 0xffe0b4,
    rimStrength: 0.1,
  });
  const stoneTrimMat = createStylizedMaterial({
    map: getCarvedStoneTex(),
    color: 0x766b5d,
    roughness: 0.96,
    metalness: 0.0,
    rimColor: 0xe6bc84,
    rimStrength: 0.06,
  });
  const mortarMat = createStylizedMaterial({ color: 0x3b2c24, roughness: 0.96, rimStrength: 0.0 });
  const fireboxBrickTex = getFireboxBrickTex();
  const sootBrickMat = new THREE.MeshBasicMaterial({
    map: fireboxBrickTex,
    side: THREE.DoubleSide,
  });
  const sootMat = createStylizedMaterial({ color: 0x110906, roughness: 0.98, metalness: 0.04, rimStrength: 0.0 });
  const ironMat = createStylizedMaterial({ color: 0x1b1614, metalness: 0.42, roughness: 0.68, rimColor: 0xffa64d, rimStrength: 0.08 });
  const peelWoodMat = createStylizedMaterial({ color: 0x946334, roughness: 0.72, rimColor: 0xffe0a8 });
  const emberLightMat = new THREE.MeshBasicMaterial({ color: 0xff9426 });
  const fireGlowTex = getFireGlowTex();

  // 1. Lower Brick Plinth with TRUE Arched Firewood Cubby Cutout (ExtrudeGeometry, width 3.44m, height 1.12m, depth 1.68m)
  const plinthShape = new THREE.Shape();
  plinthShape.moveTo(-1.72, 0);
  plinthShape.lineTo(1.72, 0);
  plinthShape.lineTo(1.72, 1.12);
  plinthShape.lineTo(-1.72, 1.12);
  plinthShape.closePath();

  const cubbyHole = new THREE.Path();
  cubbyHole.moveTo(-0.78, 0.0);
  cubbyHole.lineTo(-0.78, 0.34);
  cubbyHole.absellipse(0, 0.34, 0.78, 0.48, Math.PI, 0, true, 0);
  cubbyHole.lineTo(0.78, 0.0);
  cubbyHole.closePath();
  plinthShape.holes.push(cubbyHole);

  const plinthGeo = new THREE.ExtrudeGeometry(plinthShape, { depth: 1.56, bevelEnabled: false, curveSegments: 16 });
  plinthGeo.translate(0, 0, -0.78);
  const plinthUV = plinthGeo.attributes.uv;
  for (let i = 0; i < plinthUV.count; i++) {
    plinthUV.setXY(i, plinthUV.getX(i) * 0.27, plinthUV.getY(i) * 0.27);
  }
  paintVerticalSoot(plinthGeo, 0.0, 1.2, 0.82, 0.62);
  const plinthMesh = new THREE.Mesh(plinthGeo, brickMat);
  const cubbyBack = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.02, 0.16), sootMat);
  cubbyBack.position.set(0, 0.51, -0.58);
  const cubbyFloor = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.06, 1.4), sootMat);
  cubbyFloor.position.set(0, 0.03, 0.08);
  g.add(plinthMesh, cubbyBack, cubbyFloor);

  // Helper: Clean Symmetric Carved-Limestone Trapezoidal Keystone (flat front face parallel to XY — ZERO crooked diagonal shard!)
  const createTrapezoidKeystoneGeo = (topW: number, botW: number, h: number, depth: number): THREE.ExtrudeGeometry => {
    const s = new THREE.Shape();
    s.moveTo(-botW * 0.5, -h * 0.5);
    s.lineTo(botW * 0.5, -h * 0.5);
    s.lineTo(topW * 0.5, h * 0.5);
    s.lineTo(-topW * 0.5, h * 0.5);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
    geo.translate(0, 0, -depth * 0.5);
    return geo;
  };

  // Seamless Overlapping Mortar-Backed Arch Voussoirs + Tapered Carved Limestone Keystone framing lower firewood cubby (cleanly proud of plinth z = +0.78!)
  const lowMortarArc = new THREE.Mesh(new THREE.RingGeometry(0.74, 0.92, 24, 1, 0, Math.PI), mortarMat);
  lowMortarArc.position.set(0, 0.34, 0.786);
  lowMortarArc.scale.set(1.0, 0.68, 1.0);
  lowMortarArc.userData.skipNormalOutline = true;
  g.add(lowMortarArc);
  for (let i = 0; i < 15; i++) {
    const a = (i / 14) * Math.PI;
    const isKeystone = i === 7;
    const vBrick = new THREE.Mesh(
      isKeystone
        ? createTrapezoidKeystoneGeo(0.2, 0.145, 0.21, 0.08)
        : new THREE.BoxGeometry(0.145, 0.175, 0.065),
      isKeystone ? keystoneMat : i % 2 === 0 ? brickArchMat : brickArchDarkMat
    );
    vBrick.position.set(Math.cos(a) * 0.82, 0.34 + Math.sin(a) * 0.525, isKeystone ? 0.805 : 0.794);
    if (!isKeystone) {
      vBrick.rotation.z = a - Math.PI / 2;
    }
    vBrick.userData.skipNormalOutline = true;
    g.add(vBrick);
  }

  // 22 Split Firewood Logs stacked neatly inside dark arched lower cubby with procedural concentric wood-ring & split-crack end-caps!
  const woodEndTex = getWoodEndCapTex();
  const barkMat = createStylizedMaterial({ color: 0x2f1a0e, roughness: 0.95, rimStrength: 0.0 });
  const cutWoodMatA = createStylizedMaterial({ map: woodEndTex, color: 0xd4b692, roughness: 0.92, rimStrength: 0.04 });
  const cutWoodMatB = createStylizedMaterial({ map: woodEndTex, color: 0xb89670, roughness: 0.94, rimStrength: 0.04 });
  const woodRows: [number, number, number][] = [
    [-0.54, 0.1, 0.02], [-0.36, 0.1, -0.02], [-0.18, 0.1, 0.03], [0.02, 0.1, -0.02], [0.2, 0.1, 0.02], [0.38, 0.1, -0.03], [0.54, 0.1, 0.01],
    [-0.44, 0.23, -0.02], [-0.26, 0.23, 0.02], [-0.08, 0.23, -0.02], [0.11, 0.23, 0.02], [0.28, 0.23, -0.01], [0.44, 0.23, 0.01],
    [-0.34, 0.36, 0.02], [-0.16, 0.36, -0.02], [0.03, 0.36, 0.01], [0.19, 0.36, -0.02], [0.34, 0.36, 0.01],
    [-0.22, 0.48, -0.01], [-0.06, 0.48, 0.02], [0.1, 0.48, -0.02], [0.23, 0.48, 0.01],
  ];
  woodRows.forEach(([lx, ly, lz], idx) => {
    const endMat = idx % 2 === 0 ? cutWoodMatA : cutWoodMatB;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.074, 0.76, 8), [barkMat, endMat, endMat]);
    log.rotation.x = Math.PI / 2;
    log.rotation.z = (lx * 2.1 + idx * 0.4) % 1.2;
    log.position.set(lx, ly, 0.14 + lz);
    log.userData.skipNormalOutline = true;
    g.add(log);
  });

  // 2. Chiseled Multi-Block Matte Limestone Hearth Slab Mantle (ZERO smooth plastic cylinder lip or specular banding!)
  const hearthDeck = new THREE.Mesh(new THREE.BoxGeometry(3.74, 0.16, 2.08), stoneMat);
  hearthDeck.position.set(0, 1.22, 0.1);
  const hearthChamfer = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.06, 1.94), stoneTrimMat);
  hearthChamfer.position.set(0, 1.12, 0.08);
  // Subtle recessed vertical masonry joint seams dividing the chiseled hearth ledge into 3 massive stone slabs!
  for (const jx of [-0.62, 0.62]) {
    const joint = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.165, 2.09), mortarMat);
    joint.position.set(jx, 1.22, 0.1);
    joint.userData.skipNormalOutline = true;
    g.add(joint);
  }
  const hearthUnderShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.54, 0.22),
    new THREE.MeshBasicMaterial({ color: 0x0b0503, transparent: true, opacity: 0.72, depthWrite: false })
  );
  hearthUnderShadow.position.set(0, 1.03, 0.8);
  hearthUnderShadow.userData.skipNormalOutline = true;
  g.add(hearthDeck, hearthChamfer, hearthUnderShadow);

  // 3. Commanding Bell-Curved Vaulted Brick Breast with TRUE Open Arched Firebox Mouth (bevelEnabled: false eliminates floating 1px black wireframe arc!)
  const domeShape = new THREE.Shape();
  domeShape.moveTo(-1.66, 0.0);
  domeShape.lineTo(-1.66, 0.56);
  domeShape.bezierCurveTo(-1.66, 1.28, -1.24, 1.76, -0.78, 2.02);
  domeShape.lineTo(-0.78, 3.45);
  domeShape.lineTo(0.78, 3.45);
  domeShape.lineTo(0.78, 2.02);
  domeShape.bezierCurveTo(1.24, 1.76, 1.66, 1.28, 1.66, 0.56);
  domeShape.lineTo(1.66, 0.0);
  domeShape.closePath();

  const mouthHole = new THREE.Path();
  mouthHole.moveTo(-0.84, 0.0);
  mouthHole.lineTo(-0.84, 0.16);
  mouthHole.absellipse(0, 0.16, 0.84, 0.72, Math.PI, 0, true, 0);
  mouthHole.lineTo(0.84, 0.0);
  mouthHole.closePath();
  domeShape.holes.push(mouthHole);

  const domeFrontGeo = new THREE.ExtrudeGeometry(domeShape, { depth: 1.66, bevelEnabled: false, curveSegments: 28 });
  domeFrontGeo.translate(0, 1.3, -0.78);
  const domeUV = domeFrontGeo.attributes.uv;
  for (let i = 0; i < domeUV.count; i++) {
    domeUV.setXY(i, domeUV.getX(i) * 0.27, domeUV.getY(i) * 0.27);
  }
  paintVerticalSoot(domeFrontGeo, 1.3, 4.75, 1.04, 0.56);
  const domeFront = new THREE.Mesh(domeFrontGeo, brickMat);
  g.add(domeFront);

  // Crisp dark AO shadow planes flanking the vaulted chimney breast against the back brick wall for strong 3D depth separation!
  const chimneyAO = new THREE.MeshBasicMaterial({ color: 0x0b0503, transparent: true, opacity: 0.68, depthWrite: false });
  for (const sx of [-1, 1]) {
    const sideShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 3.2), chimneyAO);
    sideShadow.position.set(sx * 0.94, 3.2, -0.74);
    sideShadow.userData.skipNormalOutline = true;
    g.add(sideShadow);
  }

  // Clean recessed soot-brick back closure sealing behind the open firebox cavern (z = -0.82)
  const fireRearSeal = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.18, 0.16), sootMat);
  fireRearSeal.position.set(0, 1.82, -0.78);
  g.add(fireRearSeal);

  // Prominent stepped upper brick chimney stack projecting cleanly proud with corbeled brick crown molding (matches concept art masonry stack!)
  const chimneyStack = new THREE.Mesh(new THREE.BoxGeometry(1.64, 1.5, 1.84), brickArchMat);
  chimneyStack.position.set(0, 4.02, 0.08);
  const chimneyCorbel = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.16, 1.96), brickArchDarkMat);
  chimneyCorbel.position.set(0, 3.34, 0.1);
  const chimneyCrown = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.16, 1.96), brickArchDarkMat);
  chimneyCrown.position.set(0, 4.56, 0.1);
  g.add(chimneyStack, chimneyCorbel, chimneyCrown);

  // 4. Vaulted Soot-Brick Firebox Interior (arches cleanly UPWARD over flames — ZERO downward poke into lower firewood cubby!) + Seamless Mortar-Backed Arch Voussoirs!
  const fireVaultBack = new THREE.Mesh(new THREE.PlaneGeometry(1.76, 1.06), sootBrickMat);
  fireVaultBack.position.set(0, 1.78, 0.02);
  fireVaultBack.userData.skipNormalOutline = true;
  const fireVaultArch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.79, 0.79, 0.74, 20, 1, true, -Math.PI / 2, Math.PI),
    sootBrickMat
  );
  fireVaultArch.rotation.set(-Math.PI / 2, 0, 0);
  fireVaultArch.scale.set(1.0, 1.0, 0.86);
  fireVaultArch.position.set(0, 1.46, 0.35);
  fireVaultArch.userData.skipNormalOutline = true;
  const fireVaultFloor = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.06, 0.92), sootMat);
  fireVaultFloor.position.set(0, 1.32, 0.36);
  g.add(fireVaultBack, fireVaultArch, fireVaultFloor);

  // Solid mortar ring & tapered brick arch voussoirs + carved limestone keystone seated cleanly proud of domeFrontGeo's z = +0.88 face!
  const topMortarArc = new THREE.Mesh(new THREE.RingGeometry(0.82, 1.02, 28, 1, 0, Math.PI), mortarMat);
  topMortarArc.position.set(0, 1.46, 0.886);
  topMortarArc.scale.set(1.0, 0.85, 1.0);
  topMortarArc.userData.skipNormalOutline = true;
  g.add(topMortarArc);

  for (let i = 0; i < 17; i++) {
    const a = (i / 16) * Math.PI;
    const isKeystone = i === 8;
    const vStone = new THREE.Mesh(
      isKeystone
        ? createTrapezoidKeystoneGeo(0.24, 0.17, 0.255, 0.095)
        : new THREE.BoxGeometry(0.155, 0.21, 0.072),
      isKeystone ? keystoneMat : i % 2 === 0 ? brickArchMat : brickArchDarkMat
    );
    vStone.position.set(Math.cos(a) * 0.91, 1.46 + Math.sin(a) * 0.775, isKeystone ? 0.908 : 0.896);
    if (!isKeystone) {
      vStone.rotation.z = a - Math.PI / 2;
    }
    vStone.userData.skipNormalOutline = true;
    vStone.castShadow = false;
    g.add(vStone);
  }

  // Deep burnt-orange firebox bounce backdrop glow (ZERO white-out blob!) + glowing charcoal coal mound!
  const fireChamberGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.64, 0.98),
    new THREE.MeshBasicMaterial({ map: fireGlowTex, transparent: true, opacity: 0.44, depthWrite: false })
  );
  fireChamberGlow.position.set(0, 1.72, 0.04);
  fireChamberGlow.userData.skipNormalOutline = true;

  const fireHaloFront = new THREE.Mesh(
    new THREE.PlaneGeometry(1.85, 1.1),
    new THREE.MeshBasicMaterial({
      map: fireGlowTex,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  fireHaloFront.position.set(0, 1.72, 0.56);
  fireHaloFront.userData.skipNormalOutline = true;

  const emberFloorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.42, 0.78),
    new THREE.MeshBasicMaterial({
      map: fireGlowTex,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  emberFloorGlow.rotation.x = -Math.PI / 2;
  emberFloorGlow.position.set(0, 1.355, 0.36);
  emberFloorGlow.userData.skipNormalOutline = true;

  const darkCoalMat = createStylizedMaterial({ color: 0x22100a, roughness: 0.96, emissive: 0x9c2808, emissiveIntensity: 0.75 });
  for (let c = 0; c < 15; c++) {
    const cx = -0.52 + (c / 14) * 1.04 + Math.sin(c * 2.7) * 0.05;
    const cz = 0.28 + Math.cos(c * 3.1) * 0.16;
    const coal = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.068 + (c % 3) * 0.02, 0),
      c % 3 === 0 ? emberLightMat : darkCoalMat
    );
    coal.scale.set(1.3, 0.56, 1.15);
    coal.position.set(cx, 1.365, cz);
    coal.rotation.set(c * 0.4, c * 0.9, 0.2);
    coal.userData.skipNormalOutline = true;
    g.add(coal);
  }
  fireHaloFront.userData.dynamic = true;
  fireHaloFront.material.userData.mutable = true;
  g.add(fireChamberGlow, fireHaloFront, emberFloorGlow);

  // Charred crossed oak firewood logs nestled LOW into the glowing coal mound (ZERO mid-flame depth-outline cliff!)
  const emberLogTex = getEmberLogTex();
  const burningLogMat = createStylizedMaterial({
    color: 0x3b2016,
    map: emberLogTex,
    emissive: 0xff6812,
    emissiveIntensity: 1.35,
    roughness: 0.88,
    rimColor: 0xffb84d,
    rimStrength: 0.35,
  });
  burningLogMat.emissiveMap = emberLogTex;
  burningLogMat.userData.mutable = true;
  for (const [lx, ly, lz, ry, rz] of [
    [-0.28, 1.36, 0.44, 0.34, Math.PI / 2 - 0.08],
    [0.24, 1.365, 0.42, -0.44, Math.PI / 2 + 0.09],
    [0.0, 1.375, 0.34, 0.12, Math.PI / 2 - 0.03],
    [-0.08, 1.355, 0.5, -0.22, Math.PI / 2 + 0.04],
    [0.14, 1.35, 0.48, 0.52, Math.PI / 2 - 0.05],
  ]) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.064, 0.72, 12), burningLogMat);
    log.rotation.set(0, ry, rz);
    log.position.set(lx, ly, lz);
    log.userData.skipNormalOutline = true;
    g.add(log);
  }

  // HIGH-DEFINITION 4-LAYER VOLUMETRIC GLSL FBM HEARTH FIRE:
  // Back/Mid layers use NormalBlending for deep crimson/orange contrast & dark negative-space swirls; front core uses gentle AdditiveBlending!
  const fireShaderMats: THREE.ShaderMaterial[] = [];
  const fireSpecs: [number, number, number, number, number, number, number, number, boolean][] = [
    [0.0, 1.75, 0.32, 1.36, 0.94, 0.0, 1.1, 0.95, false],
    [-0.16, 1.72, 0.44, 1.06, 0.86, 0.32, 2.7, 0.88, false],
    [0.16, 1.72, 0.42, 1.06, 0.86, -0.34, 4.3, 0.88, false],
    [0.0, 1.66, 0.54, 1.12, 0.78, 0.06, 7.5, 0.85, true], // Crisp additive golden licking tongues wrapping over logs!
  ];
  const plumeSpecs = fireSpecs;
  for (const [fx, fy, fz, fw, fh, ry, seed, inten, isAdd] of plumeSpecs) {
    const fMat = createVolumetricFireShaderMat(seed, inten, isAdd);
    fireShaderMats.push(fMat);
    const plume = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh, 6, 10), fMat);
    plume.position.set(fx, fy, fz);
    plume.rotation.y = ry;
    plume.renderOrder = isAdd ? 7 : 6;
    plume.userData.skipNormalOutline = true;
    plume.userData.dynamic = true;
    g.add(plume);
  }

  // Subtle soft hearth-slab warm bounce kiss on matte stone mantle (ZERO harsh plastic double-bar specular!)
  const hearthLipGlowMat = new THREE.MeshBasicMaterial({
    map: fireGlowTex,
    color: 0xff8c2a,
    transparent: true,
    opacity: 0.13,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  hearthLipGlowMat.userData.mutable = true;
  const hearthLipGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), hearthLipGlowMat);
  hearthLipGlow.rotation.x = -Math.PI / 2;
  hearthLipGlow.position.set(0, 1.305, 0.84);
  hearthLipGlow.userData.skipNormalOutline = true;
  hearthLipGlow.userData.dynamic = true;
  g.add(hearthLipGlow);

  // 64 REAL-TIME RISING GLOWING EMBER SPARKS swirling upward from the burning logs into the chimney flue!
  const sparkCount = 64;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkCol = new Float32Array(sparkCount * 3);
  const sparkMeta: { bx: number; bz: number; speed: number; phase: number; life: number }[] = [];
  for (let i = 0; i < sparkCount; i++) {
    const bx = ((i * 73) % 100 / 100 - 0.5) * 1.18;
    const bz = 0.32 + ((i * 41) % 100 / 100) * 0.36;
    const life = (i / sparkCount);
    sparkMeta.push({ bx, bz, speed: 0.52 + (i % 5) * 0.14, phase: i * 1.37, life });
    sparkPos[i * 3] = bx;
    sparkPos[i * 3 + 1] = 1.42 + life * 0.82;
    sparkPos[i * 3 + 2] = bz;
    sparkCol[i * 3] = 1.0;
    sparkCol[i * 3 + 1] = 0.72;
    sparkCol[i * 3 + 2] = 0.2;
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
  const sparkMat = new THREE.PointsMaterial({
    size: 0.068,
    map: getEmberSparkTex(),
    vertexColors: true,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.renderOrder = 7;
  sparkPoints.userData.skipNormalOutline = true;
  g.add(sparkPoints);

  // Delicate rising warm chimney smoke wisps curling inside the upper hearth arch
  const smokeMat = new THREE.MeshBasicMaterial({
    map: getSmokeWispTex(),
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const smokeWisps: { mesh: THREE.Mesh; baseX: number; phase: number }[] = [];
  for (let i = 0; i < 4; i++) {
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), smokeMat);
    const bx = -0.32 + i * 0.22;
    sm.position.set(bx, 1.98 + (i % 2) * 0.1, 0.34);
    sm.renderOrder = 4;
    sm.userData.skipNormalOutline = true;
    sm.userData.dynamic = true;
    g.add(sm);
    smokeWisps.push({ mesh: sm, baseX: bx, phase: i * 1.65 });
  }

  const updateFire = (dt: number, animTime: number) => {
    for (const fm of fireShaderMats) {
      fm.uniforms.uTime.value = animTime;
    }
    const pulse = 0.88 + Math.sin(animTime * 8.4) * 0.14 + Math.sin(animTime * 15.7) * 0.08;
    burningLogMat.emissiveIntensity = 1.25 * pulse;
    fireHaloFront.material.opacity = 0.13 + Math.sin(animTime * 11.2) * 0.03;
    hearthLipGlowMat.opacity = 0.12 + Math.sin(animTime * 10.4) * 0.04;

    const posAttr = sparkGeo.attributes.position as THREE.BufferAttribute;
    const colAttr = sparkGeo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < sparkCount; i++) {
      const m = sparkMeta[i];
      m.life = (m.life + dt * m.speed) % 1.0;
      const y = 1.4 + m.life * 0.78;
      const swirl = Math.sin(animTime * 4.5 + m.phase + m.life * 5.0) * 0.09 * m.life;
      posAttr.setXYZ(i, m.bx * (1.0 - m.life * 0.35) + swirl, y, m.bz + Math.cos(animTime * 3.8 + m.phase) * 0.04);
      const cool = 1.0 - m.life;
      const fade = Math.sin(m.life * Math.PI);
      colAttr.setXYZ(i, 1.0 * fade, (0.3 + 0.62 * cool) * fade, 0.14 * cool * fade);
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;

    for (const sw of smokeWisps) {
      const cyc = (animTime * 0.34 + sw.phase) % 1.0;
      sw.mesh.position.y = 1.88 + cyc * 0.32;
      sw.mesh.position.x = sw.baseX + Math.sin(animTime * 1.8 + sw.phase) * 0.08;
      const s = 0.72 + cyc * 0.65;
      sw.mesh.scale.set(s, s, 1);
    }
  };

  const doorPivot = new THREE.Group();
  doorPivot.position.set(0.84, 1.56, 0.68);
  doorPivot.rotation.y = 2.48;
  g.add(doorPivot);

  // Wooden baker's pizza peel leaning cleanly against the OUTER right side of the stone mantle (x = 1.94 > 1.84 overhang — ZERO mantle clipping!)
  const peelGroup = new THREE.Group();
  peelGroup.position.set(1.94, 0.0, 0.38);
  peelGroup.rotation.y = Math.PI / 2;
  peelGroup.rotation.x = -0.05;
  peelGroup.rotation.z = 0.05;
  const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.46, 0.028), peelWoodMat);
  paddle.position.y = 0.24;
  const peelShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 1.38, 8), peelWoodMat);
  peelShaft.position.y = 1.12;
  peelGroup.add(paddle, peelShaft);
  g.add(peelGroup);

  return { group: g, doorPivot, emberLightMat, updateFire };
}

// ============================================================================
// 3. RECIPE BOOK PAGE & BAKING PEDESTAL (prop_recipe_pedestal_turnaround.png)
// ============================================================================

export function createRecipePedestal(
  _pageId = 1,
  accentHex = 0x2cf4e6
): {
  group: THREE.Group;
  pageMesh: THREE.Object3D;
  ringMesh: THREE.Object3D;
} {
  const g = new THREE.Group();

  const slateMetal = createStylizedMaterial({
    color: 0x252b3b,
    metalness: 0.62,
    roughness: 0.34,
    rimColor: accentHex,
    rimStrength: 0.45,
  });
  const brassMat = createStylizedMaterial({
    color: 0xc29346,
    metalness: 0.78,
    roughness: 0.28,
    rimColor: 0xffe4a8,
  });
  const parchmentMat = createStylizedMaterial({
    map: getParchmentPageTex(),
    emissive: 0xffae2b,
    emissiveIntensity: 0.32,
    roughness: 0.55,
    side: THREE.DoubleSide,
    rimColor: 0xfff0b8,
  });

  // Stepped brass base with rivets
  const baseFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.12, 24), brassMat);
  baseFoot.position.y = 0.06;
  addInkOutline(baseFoot, 1.03);
  g.add(baseFoot);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), brassMat);
    rivet.position.set(Math.cos(a) * 0.42, 0.07, Math.sin(a) * 0.42);
    g.add(rivet);
  }

  // Dark-alloy cylindrical pedestal drum
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.37, 0.56, 24), slateMetal);
  drum.position.y = 0.4;
  addInkOutline(drum, 1.03);
  const topLip = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.032, 10, 24), slateMetal);
  topLip.rotation.x = Math.PI / 2;
  topLip.position.y = 0.68;
  g.add(drum, topLip);

  // 4 glowing cyan containment pins around collar
  const pinMat = new THREE.MeshBasicMaterial({ color: accentHex });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), pinMat);
    pin.position.set(Math.cos(a) * 0.36, 0.24, Math.sin(a) * 0.36);
    g.add(pin);
  }

  // Hovering Containment Halo Ring (ringMesh)
  const ringMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.38, 0.018, 8, 28),
    new THREE.MeshBasicMaterial({ color: accentHex })
  );
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.position.y = 0.72;
  g.add(ringMesh);

  // Hovering Golden Parchment Recipe Page (pageMesh)
  const pageMesh = new THREE.Group();
  pageMesh.position.y = 1.05;
  const pageLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.016, 0.58), parchmentMat);
  pageLeaf.rotation.x = -0.52;
  addInkOutline(pageLeaf, 1.04);
  pageMesh.add(pageLeaf);
  g.add(pageMesh);

  return { group: g, pageMesh, ringMesh };
}

// ============================================================================
// 4. HOLDING CELL LASER LOCK & OVERRIDE PANEL (prop_laser_lock_turnaround.png)
// ============================================================================

export function createHoldingCellLaserLock(): {
  group: THREE.Group;
  coverPivot: THREE.Group;
  buttonMesh: THREE.Object3D;
  conduitMat: THREE.MeshBasicMaterial;
  setUnlocked: (unlocked: boolean) => void;
} {
  const g = new THREE.Group();

  const housingMat = createStylizedMaterial({
    color: 0x1b222e,
    metalness: 0.62,
    roughness: 0.38,
    rimColor: 0x42d8e8,
    rimStrength: 0.30,
  });
  const hazardPbr = ProceduralPBR.hazardStripePbr(2, 1);
  const hazardMat = createStylizedMaterial({
    map: hazardPbr.map,
    normalMap: hazardPbr.normalMap,
    roughnessMap: hazardPbr.roughnessMap,
    roughness: 0.56,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xbfefff,
    transparent: true,
    opacity: 0.34,
    roughness: 0.1,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
  const buttonMat = createStylizedMaterial({
    color: 0xd92e3a,
    emissive: 0x99121e,
    emissiveIntensity: 0.45,
    roughness: 0.32,
  });
  const conduitMat = new THREE.MeshBasicMaterial({ color: 0x44f4ff });
  const barTopMat = new THREE.MeshBasicMaterial({ color: 0xffa438 });
  const barBotMat = new THREE.MeshBasicMaterial({ color: 0x2cf4e6 });

  // Charred dark radial blast-scorch backing plate hugging the steel bulkhead behind the short-circuiting keypad (exact concept_holding_cell_cryo_wing!)
  const scorchBacking = new THREE.Mesh(
    new THREE.CircleGeometry(0.95, 16),
    new THREE.MeshBasicMaterial({ color: 0x090b10, transparent: true, opacity: 0.46, depthWrite: false })
  );
  scorchBacking.position.set(0, 0, -0.09);
  scorchBacking.userData.skipNormalOutline = true;
  g.add(scorchBacking);

  // Chamfered industrial control housing
  const mainBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.22), housingMat);
  addInkOutline(mainBox, 1.03);
  g.add(mainBox);

  // Subtle dark-framed recessed cracked glowing cyan-amber display border (replaces bright yellow cartoon wrapper!)
  const hazL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.70, 0.225), hazardMat);
  hazL.position.x = -0.285;
  const hazR = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.70, 0.225), hazardMat);
  hazR.position.x = 0.285;
  const hazBot = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 0.225), hazardMat);
  hazBot.position.y = -0.36;
  g.add(hazL, hazR, hazBot);

  // Recessed upper plasma conduit bay + dual-end caps + glowing tube (conduitMat)
  const bayBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.22, 0.06),
    createStylizedMaterial({ color: 0x101321, roughness: 0.7 })
  );
  bayBack.position.set(0, 0.14, 0.09);
  const conduitTube = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.34, 14), conduitMat);
  conduitTube.rotation.z = Math.PI / 2;
  conduitTube.position.set(0, 0.14, 0.11);
  for (const cx of [-0.18, 0.18]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 12), housingMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(cx, 0.14, 0.11);
    g.add(cap);
  }
  g.add(bayBack, conduitTube);

  // Hinged Fractured Glass Safety Cover (coverPivot at top of conduit bay)
  const coverPivot = new THREE.Group();
  coverPivot.position.set(0, 0.27, 0.12);
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.03), housingMat);
  frameTop.position.set(0, -0.01, 0);
  const glassPane = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.22, 0.015), glassMat);
  glassPane.position.set(0, -0.12, 0);
  coverPivot.add(frameTop, glassPane);
  // Initially resting closed (0 rad); swings up (+1.05 rad) when unlocked!
  g.add(coverPivot);

  // Depressible Red Emergency Override Button (buttonMesh)
  const collarRing = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.088, 0.04, 16), housingMat);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.set(-0.14, -0.16, 0.11);
  const buttonMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.055, 16), buttonMat);
  buttonMesh.rotation.x = Math.PI / 2;
  buttonMesh.position.set(-0.14, -0.16, 0.135);
  addInkOutline(buttonMesh, 1.04);
  g.add(collarRing, buttonMesh);

  // Geometric Status Bars (top bar = lock state, bottom bar = power)
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.025), barTopMat);
  topBar.position.set(0.11, -0.12, 0.115);
  const botBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.025), barBotMat);
  botBar.position.set(0.11, -0.2, 0.115);
  g.add(topBar, botBar);

  // Razor-Sharp Jagged Branched Electrical Arcs + Dark Scorched Ink Cracks hugging the steel bulkhead (exact concept_holding_cell_cryo_wing.png!)
  const sparkGroup = new THREE.Group();
  const scorchMat = new THREE.MeshBasicMaterial({
    color: 0x090b10,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const boltMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.2, 1.75, 0.42),
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const boltGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.5, 0.72, 0.08),
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const boltPaths: [number, number, number][][] = [
    [[0.20, 0.34, 0.06], [0.32, 0.56, 0.04], [0.22, 0.72, 0.03], [0.40, 0.98, 0.02], [0.32, 1.18, 0.01]],
    [[0.28, 0.54, 0.04], [0.48, 0.64, 0.03], [0.62, 0.58, 0.02]],
    [[0.26, 0.06, 0.06], [0.44, 0.16, 0.04], [0.56, -0.02, 0.03], [0.76, 0.08, 0.02]],
    [[0.18, -0.32, 0.06], [0.34, -0.54, 0.04], [0.22, -0.74, 0.03], [0.42, -0.96, 0.02]],
    [[-0.22, 0.28, 0.06], [-0.42, 0.46, 0.04], [-0.30, 0.68, 0.03], [-0.52, 0.92, 0.02]],
    [[-0.26, -0.18, 0.06], [-0.46, -0.34, 0.04], [-0.62, -0.18, 0.03], [-0.78, -0.32, 0.02]],
  ];
  const upVec = new THREE.Vector3(0, 1, 0);
  for (const pts of boltPaths) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = new THREE.Vector3(...pts[i]);
      const b = new THREE.Vector3(...pts[i + 1]);
      const seg = new THREE.Vector3().subVectors(b, a);
      const len = seg.length();
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      const q = new THREE.Quaternion().setFromUnitVectors(upVec, seg.clone().normalize());
      const taper = 1.0 - (i / pts.length) * 0.45;
      // Dark charred crack outline directly behind each angular lightning segment!
      const darkCrack = new THREE.Mesh(new THREE.CylinderGeometry(0.016 * taper, 0.020 * taper, len + 0.02, 5), scorchMat);
      darkCrack.position.set(mid.x, mid.y, mid.z - 0.012);
      darkCrack.quaternion.copy(q);
      darkCrack.userData.skipNormalOutline = true;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.008 * taper, 0.011 * taper, len + 0.01, 5), boltMat);
      core.position.copy(mid);
      core.quaternion.copy(q);
      core.userData.skipNormalOutline = true;
      const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.020 * taper, 0.025 * taper, len + 0.01, 5), boltGlowMat);
      halo.position.copy(mid);
      halo.quaternion.copy(q);
      halo.userData.skipNormalOutline = true;
      sparkGroup.add(darkCrack, core, halo);
    }
  }
  g.add(sparkGroup);

  const setUnlocked = (unlocked: boolean) => {
    coverPivot.rotation.x = unlocked ? -1.05 : 0;
    buttonMesh.position.z = unlocked ? 0.115 : 0.135;
    conduitMat.color.setHex(unlocked ? 0x2cf4e6 : 0xff2e55);
    barTopMat.color.setHex(unlocked ? 0x2cf4e6 : 0xff2e55);
    barBotMat.color.setHex(unlocked ? 0x7dff5b : 0x2cf4e6);
    buttonMat.emissive.setHex(unlocked ? 0x168a7a : 0x99121e);
    sparkGroup.visible = !unlocked;
  };

  return { group: g, coverPivot, buttonMesh, conduitMat, setUnlocked };
}

export const HeroProps = {
  createStandMixer,
  createBrickHearthOven,
  createRecipePedestal,
  createHoldingCellLaserLock,
};
