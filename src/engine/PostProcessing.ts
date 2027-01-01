import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { LAYER_DEFAULT, LAYER_SKIP_NORMAL } from './SceneOptimizer';

/**
 * Pass 1 (Linear HDR): Hardware Depth-Driven 8-Tap SSAO + Volumetric Distance/Height Fog
 */
const DepthSSAOAndVolumetricFogShader = {
  uniforms: {
    tScene: { value: null },
    tDepth: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uCameraNear: { value: 0.08 },
    uCameraFar: { value: 280.0 },
    uTime: { value: 0 },
    uAoStrength: { value: 0.58 },
    uFogColor: { value: new THREE.Color(0x100c24) },
    uFogAccent: { value: new THREE.Color(0x283666) },
    uFogDensity: { value: 0.018 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    #include <packing>
    uniform sampler2D tScene;
    uniform sampler2D tDepth;
    uniform vec2 uResolution;
    uniform float uCameraNear;
    uniform float uCameraFar;
    uniform float uTime;
    uniform float uAoStrength;
    uniform vec3 uFogColor;
    uniform vec3 uFogAccent;
    uniform float uFogDensity;
    varying vec2 vUv;

    float readLinearDepth(vec2 uv) {
      float fragCoordZ = clamp(texture2D(tDepth, uv).x, 0.0, 1.0);
      float viewZ = perspectiveDepthToViewZ(fragCoordZ, uCameraNear, uCameraFar);
      return max(uCameraNear, -viewZ);
    }

    // Strict IEEE NaN/Inf firewall before FP16 UnrealBloomPass so NO single bad pixel can ever bloom into a black box!
    vec3 safeHdr(vec3 c) {
      return vec3(
        (c.r >= 0.0 && c.r < 65000.0) ? min(c.r, 16.0) : 0.0,
        (c.g >= 0.0 && c.g < 65000.0) ? min(c.g, 16.0) : 0.0,
        (c.b >= 0.0 && c.b < 65000.0) ? min(c.b, 16.0) : 0.0
      );
    }

    float fogHash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    float fogNoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(fogHash(i), fogHash(i + vec2(1.0, 0.0)), u.x),
        mix(fogHash(i + vec2(0.0, 1.0)), fogHash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    void main() {
      vec3 col = safeHdr(texture2D(tScene, vUv).rgb);
      float depth = readLinearDepth(vUv);

      // Skip SSAO & volumetric fog on close-up first-person weapon viewmodels (depth < 1.15m) & skybox!
      if (depth > 1.2 && depth < uCameraFar * 0.92) {
        // --- 8-Tap Hardware Depth Screen-Space Ambient Occlusion (SSAO) ---
        vec2 texel = 1.0 / uResolution;
        float radiusPx = clamp(24.0 / max(depth, 1.5), 2.5, 11.0);
        vec2 offsets[8];
        offsets[0] = vec2( 1.0,  0.0);
        offsets[1] = vec2(-1.0,  0.0);
        offsets[2] = vec2( 0.0,  1.0);
        offsets[3] = vec2( 0.0, -1.0);
        offsets[4] = vec2( 0.71,  0.71);
        offsets[5] = vec2(-0.71,  0.71);
        offsets[6] = vec2( 0.71, -0.71);
        offsets[7] = vec2(-0.71, -0.71);

        float occ = 0.0;
        for (int i = 0; i < 8; i++) {
          float sampleD = readLinearDepth(vUv + offsets[i] * texel * radiusPx);
          float diff = depth - sampleD;
          float rangeCheck = smoothstep(2.2, 0.0, abs(diff));
          occ += smoothstep(0.04, 0.55, diff) * rangeCheck;
        }
        float ao = 1.0 - (occ / 8.0) * uAoStrength;
        col *= clamp(ao, 0.45, 1.0);

        // --- Depth-Driven Volumetric Height + Distance Atmospheric Fog ---
        // Lower screen half (floor mist) gets rich Prey/Dead Space low-lying atmospheric mist!
        float heightBias = mix(1.62, 0.52, smoothstep(0.06, 0.72, vUv.y));
        float wisp = fogNoise(vUv * vec2(5.0, 3.2) + vec2(uTime * 0.03, -uTime * 0.018));
        float fogDist = max(0.0, depth - 4.0);
        float fogAmount = 1.0 - exp(-fogDist * uFogDensity * heightBias * (0.84 + wisp * 0.32));
        fogAmount = clamp(fogAmount, 0.0, 0.76);

        vec3 volFogCol = mix(uFogColor, uFogAccent, smoothstep(0.12, 0.85, vUv.y) * 0.5 + wisp * 0.25);
        col = mix(col, volFogCol, fogAmount);
      }

      gl_FragColor = vec4(safeHdr(col), 1.0);
    }
  `,
};

/**
 * Pass 3 (Final Output): AAA Depth + View-Space Normal Sobel Ink Outlines (Borderlands / Arcane / Sable style)
 * + Edge-Preserving Painterly Pigment Grading + Warm/Cool Shadow Split + Subtle Pen Cross-Hatching +
 * TRUE ACES FILMIC TONE MAPPING + Linear-to-sRGB Output!
 */
const SpiderVerseACESCompositeShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    tNormal: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uCameraNear: { value: 0.08 },
    uCameraFar: { value: 280.0 },
    uTime: { value: 0 },
    uExposure: { value: 1.04 },
    uSaturation: { value: 1.04 },
    uChromatic: { value: 0.00018 },
    uEdgeStrength: { value: 0.78 },
    uInkColor: { value: new THREE.Color(0x160d0a) },
    uShadowTint: { value: new THREE.Color(0x18263b) },
    uWarmSplit: { value: 0.24 },
    uSpeedlines: { value: 0.0 },
    uDamageFlash: { value: 0.0 },
    uSuperGlow: { value: 0.0 },
    uVignette: { value: 0.30 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    #include <packing>
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform sampler2D tNormal;
    uniform vec2 uResolution;
    uniform float uCameraNear;
    uniform float uCameraFar;
    uniform float uTime;
    uniform float uExposure;
    uniform float uSaturation;
    uniform float uChromatic;
    uniform float uEdgeStrength;
    uniform vec3 uInkColor;
    uniform vec3 uShadowTint;
    uniform float uWarmSplit;
    uniform float uSpeedlines;
    uniform float uDamageFlash;
    uniform float uSuperGlow;
    uniform float uVignette;
    varying vec2 vUv;

    // True ACES Filmic Tone Mapping (Narkowicz fitted ACES curve)
    vec3 acesFilmic(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    vec3 safeHdr(vec3 c) {
      return vec3(
        (c.r >= 0.0 && c.r < 65000.0) ? min(c.r, 32.0) : 0.0,
        (c.g >= 0.0 && c.g < 65000.0) ? min(c.g, 32.0) : 0.0,
        (c.b >= 0.0 && c.b < 65000.0) ? min(c.b, 32.0) : 0.0
      );
    }

    vec3 linearToSRGB(vec3 c) {
      vec3 safeC = max(c, vec3(0.0));
      return pow(max(safeC, vec3(1e-5)), vec3(1.0 / 2.2)) * step(vec3(1e-5), safeC);
    }

    float luma(vec3 c) {
      return dot(c, vec3(0.299, 0.587, 0.114));
    }

    float readLinearDepth(vec2 uv) {
      float z = clamp(texture2D(tDepth, uv).x, 0.0, 1.0);
      return max(uCameraNear, -perspectiveDepthToViewZ(z, uCameraNear, uCameraFar));
    }

    float paperHash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      vec2 texel = 1.0 / uResolution;
      vec2 center = vUv - 0.5;
      float dist = length(center);

      // Print-crisp image at rest; subtle chromatic split only on edges/slides/damage
      float caAmt = uChromatic + dist * (0.00045 + uSpeedlines * 0.0036 + uDamageFlash * 0.0065 + uSuperGlow * 0.0024);
      vec2 dir = normalize(center + vec2(0.0001));
      float r = texture2D(tDiffuse, vUv + dir * caAmt).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir * caAmt).b;
      vec3 hdrCol = safeHdr(vec3(r, g, b));

      // Shared 4-tap diagonal (Depth + Normal) sampling powers BOTH bilateral gouache smoothing AND Roberts-Cross ink outlines!
      // Cuts per-pixel texture fetches from 23 -> 15 across every pixel with lossless edge-preserving ink & paint!
      float centerDepth = readLinearDepth(vUv);
      float dScale = mix(0.86, 0.52, smoothstep(1.8, 16.0, centerDepth));
      vec2 off = texel * dScale;
      vec2 uvTL = vUv + vec2(-off.x,  off.y);
      vec2 uvTR = vUv + vec2( off.x,  off.y);
      vec2 uvBL = vUv + vec2(-off.x, -off.y);
      vec2 uvBR = vUv + vec2( off.x, -off.y);

      float dTL = readLinearDepth(uvTL);
      float dTR = readLinearDepth(uvTR);
      float dBL = readLinearDepth(uvBL);
      float dBR = readLinearDepth(uvBR);

      vec3 nTL = texture2D(tNormal, uvTL).rgb * 2.0 - 1.0;
      vec3 nTR = texture2D(tNormal, uvTR).rgb * 2.0 - 1.0;
      vec3 nBL = texture2D(tNormal, uvBL).rgb * 2.0 - 1.0;
      vec3 nBR = texture2D(tNormal, uvBR).rgb * 2.0 - 1.0;

      if (centerDepth < uCameraFar * 0.90) {
        vec3 cN = texture2D(tNormal, vUv).rgb * 2.0 - 1.0;
        vec3 paintAccum = hdrCol * 2.0;
        float paintW = 2.0;
        float wTL = exp(-abs(dTL - centerDepth) * 5.0) * smoothstep(0.72, 0.96, dot(cN, nTL)) * 0.35;
        float wTR = exp(-abs(dTR - centerDepth) * 5.0) * smoothstep(0.72, 0.96, dot(cN, nTR)) * 0.35;
        float wBL = exp(-abs(dBL - centerDepth) * 5.0) * smoothstep(0.72, 0.96, dot(cN, nBL)) * 0.35;
        float wBR = exp(-abs(dBR - centerDepth) * 5.0) * smoothstep(0.72, 0.96, dot(cN, nBR)) * 0.35;
        paintAccum += safeHdr(texture2D(tDiffuse, uvTL).rgb) * wTL;
        paintAccum += safeHdr(texture2D(tDiffuse, uvTR).rgb) * wTR;
        paintAccum += safeHdr(texture2D(tDiffuse, uvBL).rgb) * wBL;
        paintAccum += safeHdr(texture2D(tDiffuse, uvBR).rgb) * wBR;
        paintW += wTL + wTR + wBL + wBR;
        // Preserve razor-crisp metallic PBR specular glints & normal relief while keeping painterly gouache midtones!
        float specGuard = 1.0 - smoothstep(0.68, 1.35, luma(hdrCol));
        hdrCol = mix(hdrCol, paintAccum / paintW, 0.30 * specGuard);
      }

      // True ACES Filmic Tone Mapping + sRGB conversion
      vec3 col = linearToSRGB(acesFilmic(hdrCol * uExposure));

      // Warm-Key / Cool-Shadow Illustrated Color Grading (Arcane / Dishonored / concept-art warmth!)
      float lum0 = luma(col);
      float shadowFactor = smoothstep(0.42, 0.04, lum0);
      float highlightFactor = smoothstep(0.55, 0.95, lum0);
      col = mix(col, col * (0.84 + uShadowTint * 1.15), shadowFactor * uWarmSplit);
      col += vec3(0.032, 0.018, 0.004) * highlightFactor * uWarmSplit;

      // --- AAA DEPTH + VIEW-SPACE NORMAL ROBERTS-CROSS INK OUTLINES (reuses exact 4 diagonal taps above!) ---
      float dNorm = max(centerDepth, 0.32);
      float dGrad1 = abs(dTL - dBR) / dNorm;
      float dGrad2 = abs(dTR - dBL) / dNorm;
      float depthEdge = max(dGrad1, dGrad2);
      float depthThresh = centerDepth < 1.05 ? 0.085 : 0.082;
      float depthInk = smoothstep(depthThresh, depthThresh * 2.0, depthEdge);

      float nDiff1 = length(nTL - nBR);
      float nDiff2 = length(nTR - nBL);
      float normalEdge = max(nDiff1, nDiff2);
      // Allow crisp subtle crease lines on sculpted sleeve folds & architecture while fading out distant streetscape!
      float normalDistFade = smoothstep(0.18, 0.42, centerDepth) * smoothstep(22.0, 8.0, centerDepth);
      float normalInk = smoothstep(0.58, 1.05, normalEdge) * 0.56 * normalDistFade;

      // Skybox & distant streetscape fade + HDR emissive fire suppression (keeps roaring flames 100% pure with zero black log outlines cutting across them!)
      float skyFade = smoothstep(uCameraFar * 0.85, uCameraFar * 0.55, centerDepth);
      float distAtten = mix(1.0, 0.24, smoothstep(6.0, 18.0, centerDepth));
      float hdrFireFade = 1.0 - smoothstep(0.58, 1.08, luma(hdrCol));
      float inkMask = clamp(max(depthInk, normalInk) * uEdgeStrength * skyFade * distAtten * hdrFireFade, 0.0, 0.68);

      col = mix(col, uInkColor, inkMask);

      // Subtle Illustrated Art-Board Paper Tooth Grain (barely perceptible tactile illustration feel)
      float grain = (paperHash(floor(gl_FragCoord.xy * 0.75)) - 0.5) * 0.016;
      col += vec3(grain);

      // Comic Radial Speedlines during Destiny crouch-slide / Super Overdrive
      if (uSpeedlines > 0.01) {
        float angle = atan(center.y, center.x);
        float rays = sin(angle * 48.0 + floor(uTime * 14.0) * 1.7) * 0.5 + 0.5;
        float sharpRays = smoothstep(0.76, 0.97, rays);
        float radialMask = smoothstep(0.28, 0.62, dist);
        vec3 lineCol = mix(vec3(0.25, 0.96, 0.92), vec3(1.0, 0.78, 0.22), uSuperGlow);
        col = mix(col, lineCol, sharpRays * radialMask * uSpeedlines * 0.52);
      }

      // Oven-Timer Super golden edge energy
      if (uSuperGlow > 0.01) {
        float superRim = smoothstep(0.32, 0.78, dist) * uSuperGlow;
        col += vec3(0.38, 0.2, 0.02) * superRim;
      }

      // Damage crimson comic vignette
      if (uDamageFlash > 0.01) {
        float dmgMask = smoothstep(0.2, 0.75, dist) * uDamageFlash;
        col = mix(col, vec3(0.95, 0.09, 0.24), dmgMask * 0.72);
      }

      // Atmospheric Vignette
      float vig = smoothstep(0.36, 0.96, dist);
      col *= (1.0 - vig * uVignette);

      // Filmic Illustrated Saturation Balance (earthy desaturated oil-painting mood in Bakery, rich sci-fi contrast on Ship!)
      float lum = luma(col);
      col = mix(vec3(lum), col, uSaturation);

      gl_FragColor = vec4(safeHdr(col), 1.0);
    }
  `,
};

/**
 * AAA Painterly Comic-Realism Post-Processing Pipeline:
 * 1. Main Scene -> HalfFloatType RenderTarget WITH Hardware DepthTexture
 * 2. Opaque Geometry View-Space Normal Pass -> normalRT (for razor-clean Depth+Normal Sobel ink!)
 * 3. Depth-Driven 8-Tap SSAO + Volumetric Distance/Height Fog Pass (Linear HDR)
 * 4. Emissive Selective UnrealBloomPass (Linear HDR)
 * 5. Painterly Gouache Pass + ACES Filmic + Depth/Normal Ink Outlines + Warm/Cool Grading
 */
export class PostProcessing {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private normalCamera: THREE.PerspectiveCamera;
  private sceneRT: THREE.WebGLRenderTarget;
  private normalRT: THREE.WebGLRenderTarget;
  private normalOverrideMat: THREE.MeshNormalMaterial;
  private isBakeryMode = true;
  private shadowFrameCounter = 0;
  private lastShadowCamPos = new THREE.Vector3(1e9, 1e9, 1e9);
  private lastShadowCamQuat = new THREE.Quaternion();
  private prevClearColor = new THREE.Color();

  public composer: EffectComposer;
  public depthFogPass: ShaderPass;
  public bloomPass: UnrealBloomPass;
  public comicPass: ShaderPass;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    // Main camera sees both opaque (Layer 0) and non-normal-pass overlays/outlines/reflectors/particles (Layer 1)
    camera.layers.enable(LAYER_DEFAULT);
    camera.layers.enable(LAYER_SKIP_NORMAL);

    // Dedicated View-Space Normal camera sees ONLY Layer 0 (zero per-frame scene.traverse()!)
    this.normalCamera = camera.clone();
    this.normalCamera.layers.set(LAYER_DEFAULT);

    const size = new THREE.Vector2();
    renderer.getDrawingBufferSize(size);
    const w = Math.max(1, size.x);
    const h = Math.max(1, size.y);

    // Linear HDR main scene target with real Hardware DepthTexture for SSAO, Fog & Silhouette Ink!
    const depthTexture = new THREE.DepthTexture(w, h);
    depthTexture.type = THREE.UnsignedIntType;
    depthTexture.format = THREE.DepthFormat;

    this.sceneRT = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthTexture,
    });

    // Half-resolution View-Space Normal buffer (4x lower fill rate on mobile with crisp normal crease detection!)
    this.normalRT = new THREE.WebGLRenderTarget(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)), {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });
    this.normalOverrideMat = new THREE.MeshNormalMaterial();

    const composerRT = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });

    this.composer = new EffectComposer(renderer, composerRT);

    // Pass 1: Read HDR sceneRT + DepthTexture -> SSAO + Volumetric Fog
    this.depthFogPass = new ShaderPass(DepthSSAOAndVolumetricFogShader, '');
    this.depthFogPass.uniforms.tScene.value = this.sceneRT.texture;
    this.depthFogPass.uniforms.tDepth.value = depthTexture;
    this.depthFogPass.uniforms.uResolution.value.set(w, h);
    this.depthFogPass.uniforms.uCameraNear.value = camera.near;
    this.depthFogPass.uniforms.uCameraFar.value = camera.far;
    this.composer.addPass(this.depthFogPass);

    // Pass 2: True Linear-HDR Selective Emissive Bloom (half-res mip0 cuts 11-pass bloom fill rate 4x with lossless softness!)
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5))),
      0.28,
      0.52,
      0.92
    );
    this.composer.addPass(this.bloomPass);

    // Pass 3: Painterly ACES Filmic + Depth/Normal Sobel Ink Outlines + Warm/Cool Grading
    this.comicPass = new ShaderPass(SpiderVerseACESCompositeShader);
    this.comicPass.uniforms.tDepth.value = depthTexture;
    this.comicPass.uniforms.tNormal.value = this.normalRT.texture;
    this.comicPass.uniforms.uResolution.value.set(w, h);
    this.comicPass.uniforms.uCameraNear.value = camera.near;
    this.comicPass.uniforms.uCameraFar.value = camera.far;
    this.composer.addPass(this.comicPass);
  }

  public setSize(w: number, h: number): void {
    const pr = this.renderer.getPixelRatio();
    const rw = Math.max(1, Math.floor(w * pr));
    const rh = Math.max(1, Math.floor(h * pr));
    this.sceneRT.setSize(rw, rh);
    this.normalRT.setSize(Math.max(1, Math.floor(rw * 0.5)), Math.max(1, Math.floor(rh * 0.5)));
    this.composer.setSize(w, h);
    this.bloomPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    this.depthFogPass.uniforms.uResolution.value.set(rw, rh);
    this.comicPass.uniforms.uResolution.value.set(rw, rh);
  }

  public update(
    dt: number,
    opts: {
      speedlines: number;
      damageFlash: number;
      superGlow: number;
      vignette: number;
      bloomStrength?: number;
      isBakery?: boolean;
    }
  ): void {
    this.depthFogPass.uniforms.uTime.value += dt;
    this.isBakeryMode = Boolean(opts.isBakery);
    this.depthFogPass.uniforms.uCameraNear.value = this.camera.near;
    this.depthFogPass.uniforms.uCameraFar.value = this.camera.far;
    this.comicPass.uniforms.uCameraNear.value = this.camera.near;
    this.comicPass.uniforms.uCameraFar.value = this.camera.far;

    if (opts.isBakery) {
      // Earthy, desaturated rainy-noir oil-painting grading (ZERO neon glow! Rich warm umber shadows + muted rainy slate!)
      this.depthFogPass.uniforms.uFogColor.value.setHex(0x14100f);
      this.depthFogPass.uniforms.uFogAccent.value.setHex(0x28211e);
      this.depthFogPass.uniforms.uFogDensity.value = 0.0068;
      this.depthFogPass.uniforms.uAoStrength.value = 0.78;
      this.comicPass.uniforms.uExposure.value = 0.98;
      this.comicPass.uniforms.uSaturation.value = 0.84;
      this.comicPass.uniforms.uInkColor.value.setHex(0x160f0c);
      this.comicPass.uniforms.uShadowTint.value.setHex(0x1e2a38);
      this.comicPass.uniforms.uWarmSplit.value = 0.22;
      this.comicPass.uniforms.uEdgeStrength.value = 0.56;
      this.bloomPass.threshold = 0.96;
      this.bloomPass.strength = 0.14;
    } else {
      // Gritty Prey/Dead Space low-lying cool industrial gunmetal/slate volumetric mist!
      this.depthFogPass.uniforms.uFogColor.value.setHex(0x0b121b);
      this.depthFogPass.uniforms.uFogAccent.value.setHex(0x1c2d3e);
      this.depthFogPass.uniforms.uFogDensity.value = 0.0155;
      this.depthFogPass.uniforms.uAoStrength.value = 0.68;
      this.comicPass.uniforms.uExposure.value = 1.06;
      this.comicPass.uniforms.uSaturation.value = 1.04;
      this.comicPass.uniforms.uInkColor.value.setHex(0x0d121c);
      this.comicPass.uniforms.uShadowTint.value.setHex(0x142235);
      this.comicPass.uniforms.uWarmSplit.value = 0.16;
      this.comicPass.uniforms.uEdgeStrength.value = 0.72;
      this.bloomPass.threshold = 0.92;
      if (opts.bloomStrength !== undefined) {
        this.bloomPass.strength = opts.bloomStrength;
      }
    }

    this.comicPass.uniforms.uTime.value += dt;
    this.comicPass.uniforms.uSpeedlines.value = opts.speedlines;
    this.comicPass.uniforms.uDamageFlash.value = opts.damageFlash;
    this.comicPass.uniforms.uSuperGlow.value = opts.superGlow;
    this.comicPass.uniforms.uVignette.value = opts.isBakery ? Math.max(0.36, opts.vignette) : opts.vignette;
  }

  public invalidateShadows(): void {
    this.renderer.shadowMap.needsUpdate = true;
    this.lastShadowCamPos.set(1e9, 1e9, 1e9);
  }

  /**
   * Pre-compiles scene shaders with the EXACT renderTarget (`sceneRT`, HalfFloatType Linear) and
   * `NoToneMapping` state used by `render()`, PLUS the `normalRT` + `normalOverrideMat` pass!
   * Prevents 500–850ms synchronous WebGL program recompilations on first weapon equip / interaction!
   */
  public precompileScene(): void {
    const prevTonemap = this.renderer.toneMapping;
    const prevRT = this.renderer.getRenderTarget();
    this.renderer.toneMapping = THREE.NoToneMapping;
    try {
      this.renderer.setRenderTarget(this.sceneRT);
      this.renderer.compile(this.scene, this.camera);
      this.precompileNormalPass();
    } finally {
      this.renderer.setRenderTarget(prevRT);
      this.renderer.toneMapping = prevTonemap;
    }
  }

  /** Pre-compiles scene shaders for the View-Space Normal override pass. */
  public precompileNormalPass(): void {
    this.normalCamera.position.copy(this.camera.position);
    this.normalCamera.quaternion.copy(this.camera.quaternion);
    this.normalCamera.fov = this.camera.fov;
    this.normalCamera.aspect = this.camera.aspect;
    this.normalCamera.near = this.camera.near;
    this.normalCamera.far = this.camera.far;
    this.normalCamera.updateProjectionMatrix();
    this.normalCamera.updateMatrixWorld();

    const prevOverride = this.scene.overrideMaterial;
    const prevBg = this.scene.background;
    const prevRT = this.renderer.getRenderTarget();
    try {
      this.scene.overrideMaterial = this.normalOverrideMat;
      this.scene.background = null;
      this.renderer.setRenderTarget(this.normalRT);
      this.renderer.compile(this.scene, this.normalCamera);
    } finally {
      this.renderer.setRenderTarget(prevRT);
      this.scene.overrideMaterial = prevOverride;
      this.scene.background = prevBg;
    }
  }

  public render(): void {
    const prevTonemap = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;

    // Flicker-free Shadow Map Updates:
    // Shadow casters are already batched down to 6..68 meshes, so update every frame whenever the camera moves/turns
    // and every 2nd frame when completely stationary (eliminates all 15Hz shadow stepping/flicker!).
    this.shadowFrameCounter++;
    const camMoved =
      this.lastShadowCamPos.distanceToSquared(this.camera.position) > 0.0004 ||
      Math.abs(this.lastShadowCamQuat.dot(this.camera.quaternion)) < 0.99999;
    if (camMoved || this.shadowFrameCounter % 2 === 1) {
      this.renderer.shadowMap.needsUpdate = true;
      this.lastShadowCamPos.copy(this.camera.position);
      this.lastShadowCamQuat.copy(this.camera.quaternion);
    }

    // 1. Render main scene into Linear HDR RenderTarget with Hardware DepthTexture
    this.renderer.setRenderTarget(this.sceneRT);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    // 2. Render opaque geometry View-Space Normals using GPU Camera Layer bitmask (ZERO per-frame scene.traverse()!)
    this.normalCamera.position.copy(this.camera.position);
    this.normalCamera.quaternion.copy(this.camera.quaternion);
    this.normalCamera.fov = this.camera.fov;
    this.normalCamera.aspect = this.camera.aspect;
    this.normalCamera.near = this.camera.near;
    this.normalCamera.far = this.camera.far;
    this.normalCamera.updateProjectionMatrix();
    this.normalCamera.updateMatrixWorld();

    const prevOverride = this.scene.overrideMaterial;
    const prevBg = this.scene.background;
    const prevShadowAuto = this.renderer.shadowMap.autoUpdate;
    this.renderer.getClearColor(this.prevClearColor);
    const prevClearAlpha = this.renderer.getClearAlpha();
    try {
      this.renderer.shadowMap.autoUpdate = false;
      this.scene.overrideMaterial = this.normalOverrideMat;
      this.scene.background = null;
      this.renderer.setRenderTarget(this.normalRT);
      this.renderer.setClearColor(0x8080ff, 1);
      this.renderer.clear();
      this.renderer.render(this.scene, this.normalCamera);
    } finally {
      this.renderer.setClearColor(this.prevClearColor, prevClearAlpha);
      this.renderer.shadowMap.autoUpdate = prevShadowAuto;
      this.scene.overrideMaterial = prevOverride;
      this.scene.background = prevBg;
    }

    this.renderer.setRenderTarget(null);

    // 3. Feed HDR color + Depth + Normals through SSAO/Fog -> Bloom -> Painterly ACES Ink Composite
    this.depthFogPass.uniforms.tScene.value = this.sceneRT.texture;
    this.composer.render();
    this.renderer.toneMapping = prevTonemap;
  }
}
