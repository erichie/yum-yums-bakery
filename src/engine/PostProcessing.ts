import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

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
      float fragCoordZ = texture2D(tDepth, uv).x;
      float viewZ = perspectiveDepthToViewZ(fragCoordZ, uCameraNear, uCameraFar);
      return -viewZ;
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
      vec3 col = texture2D(tScene, vUv).rgb;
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

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/**
 * Pass 3 (Final Output): Spider-Verse Comic Ink Edges + Chromatic Split + Speedlines +
 * TRUE ACES FILMIC TONE MAPPING + Linear-to-sRGB Gamma Output!
 */
const SpiderVerseACESCompositeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uTime: { value: 0 },
    uExposure: { value: 1.08 },
    uChromatic: { value: 0.00095 },
    uEdgeStrength: { value: 0.48 },
    uSpeedlines: { value: 0.0 },
    uDamageFlash: { value: 0.0 },
    uSuperGlow: { value: 0.0 },
    uVignette: { value: 0.34 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uExposure;
    uniform float uChromatic;
    uniform float uEdgeStrength;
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

    vec3 linearToSRGB(vec3 c) {
      return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
    }

    float luma(vec3 c) {
      return dot(c, vec3(0.299, 0.587, 0.114));
    }

    void main() {
      vec2 texel = 1.0 / uResolution;
      vec2 center = vUv - 0.5;
      float dist = length(center);

      // Subtle Spider-Verse chromatic split stronger toward screen edges & during action
      float caAmt = uChromatic + dist * (0.0018 + uSpeedlines * 0.0038 + uDamageFlash * 0.0065 + uSuperGlow * 0.0028);
      vec2 dir = normalize(center + vec2(0.0001));
      float r = texture2D(tDiffuse, vUv + dir * caAmt).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir * caAmt).b;
      vec3 hdrCol = vec3(r, g, b);

      // Apply True ACES Filmic Tone Mapping + sRGB output first so Sobel ink edges work in perceptual range
      vec3 col = linearToSRGB(acesFilmic(hdrCol * uExposure));

      // Sobel Comic Ink Edge Detection on tone-mapped contrast
      vec3 tl = linearToSRGB(acesFilmic(texture2D(tDiffuse, vUv + vec2(-texel.x, texel.y)).rgb * uExposure));
      vec3 tc = linearToSRGB(acesFilmic(texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb * uExposure));
      vec3 tr = linearToSRGB(acesFilmic(texture2D(tDiffuse, vUv + vec2(texel.x, texel.y)).rgb * uExposure));
      vec3 ml = linearToSRGB(acesFilmic(texture2D(tDiffuse, vUv + vec2(-texel.x, 0.0)).rgb * uExposure));
      vec3 mr = linearToSRGB(acesFilmic(texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb * uExposure));
      vec3 bl = linearToSRGB(acesFilmic(texture2D(tDiffuse, vUv + vec2(-texel.x, -texel.y)).rgb * uExposure));
      vec3 bc = linearToSRGB(acesFilmic(texture2D(tDiffuse, vUv + vec2(0.0, -texel.y)).rgb * uExposure));
      vec3 br = linearToSRGB(acesFilmic(texture2D(tDiffuse, vUv + vec2(texel.x, -texel.y)).rgb * uExposure));

      vec3 gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
      vec3 gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
      float edge = length(gx) + length(gy);
      float inkMask = smoothstep(0.42, 0.96, edge) * uEdgeStrength;
      col = mix(col, vec3(0.022, 0.025, 0.038), clamp(inkMask, 0.0, 0.76));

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

      // Atmospheric Horror Vignette
      float vig = smoothstep(0.38, 0.92, dist);
      col *= (1.0 - vig * uVignette);

      // Subtle Spider-Verse color richness
      float lum = luma(col);
      col = mix(vec3(lum), col, 1.1);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/**
 * Linear-HDR Post-Processing Pipeline:
 * 1. Main Scene -> HalfFloatType RenderTarget WITH Hardware DepthTexture
 * 2. Depth-Driven 8-Tap SSAO + Volumetric Distance/Height Fog Pass (Linear HDR)
 * 3. Emissive Selective UnrealBloomPass (Linear HDR)
 * 4. ACES Filmic Tone Mapping + Linear-to-sRGB + Spider-Verse Ink Edge / Vignette Pass
 */
export class PostProcessing {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sceneRT: THREE.WebGLRenderTarget;

  public composer: EffectComposer;
  public depthFogPass: ShaderPass;
  public bloomPass: UnrealBloomPass;
  public comicPass: ShaderPass;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    const size = new THREE.Vector2();
    renderer.getDrawingBufferSize(size);
    const w = Math.max(1, size.x);
    const h = Math.max(1, size.y);

    // Linear HDR main scene target with real Hardware DepthTexture for SSAO & Volumetric Fog!
    const depthTexture = new THREE.DepthTexture(w, h);
    depthTexture.type = THREE.UnsignedIntType;
    depthTexture.format = THREE.DepthFormat;

    this.sceneRT = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthTexture,
    });

    const composerRT = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });

    this.composer = new EffectComposer(renderer, composerRT);

    // Pass 1: Read HDR sceneRT (via tScene so EffectComposer never overwrites it) + DepthTexture -> SSAO + Volumetric Fog
    this.depthFogPass = new ShaderPass(DepthSSAOAndVolumetricFogShader, '');
    this.depthFogPass.uniforms.tScene.value = this.sceneRT.texture;
    this.depthFogPass.uniforms.tDepth.value = depthTexture;
    this.depthFogPass.uniforms.uResolution.value.set(w, h);
    this.depthFogPass.uniforms.uCameraNear.value = camera.near;
    this.depthFogPass.uniforms.uCameraFar.value = camera.far;
    this.composer.addPass(this.depthFogPass);

    // Pass 2: True Linear-HDR Selective Emissive Bloom
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.28, 0.52, 0.92);
    this.composer.addPass(this.bloomPass);

    // Pass 3: True ACES Filmic Tone Mapping + sRGB + Spider-Verse Ink Outline & Speedlines
    this.comicPass = new ShaderPass(SpiderVerseACESCompositeShader);
    this.comicPass.uniforms.uResolution.value.set(w, h);
    this.composer.addPass(this.comicPass);
  }

  public setSize(w: number, h: number): void {
    const pr = this.renderer.getPixelRatio();
    const rw = Math.max(1, Math.floor(w * pr));
    const rh = Math.max(1, Math.floor(h * pr));
    this.sceneRT.setSize(rw, rh);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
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
    this.depthFogPass.uniforms.uCameraNear.value = this.camera.near;
    this.depthFogPass.uniforms.uCameraFar.value = this.camera.far;

    if (opts.isBakery) {
      // Cozy moody pre-dawn golden hearth haze (concept art matched: warm shadows, never overbright!)
      this.depthFogPass.uniforms.uFogColor.value.setHex(0x1b120e);
      this.depthFogPass.uniforms.uFogAccent.value.setHex(0x3a261a);
      this.depthFogPass.uniforms.uFogDensity.value = 0.011;
      this.depthFogPass.uniforms.uAoStrength.value = 0.58;
      this.comicPass.uniforms.uExposure.value = 1.04;
    } else {
      // Gritty Prey/Dead Space low-lying cool industrial gunmetal/slate volumetric mist!
      this.depthFogPass.uniforms.uFogColor.value.setHex(0x0b121b);
      this.depthFogPass.uniforms.uFogAccent.value.setHex(0x1c2d3e);
      this.depthFogPass.uniforms.uFogDensity.value = 0.0165;
      this.depthFogPass.uniforms.uAoStrength.value = 0.68;
      this.comicPass.uniforms.uExposure.value = 1.06;
    }

    this.comicPass.uniforms.uTime.value += dt;
    this.comicPass.uniforms.uSpeedlines.value = opts.speedlines;
    this.comicPass.uniforms.uDamageFlash.value = opts.damageFlash;
    this.comicPass.uniforms.uSuperGlow.value = opts.superGlow;
    this.comicPass.uniforms.uVignette.value = opts.vignette;
    if (opts.bloomStrength !== undefined) {
      this.bloomPass.strength = opts.bloomStrength;
    }
  }

  public render(): void {
    // 1. Render scene into Linear HDR RenderTarget with DepthTexture (disable renderer tonemap so ACES runs once at output!)
    const prevTonemap = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setRenderTarget(this.sceneRT);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);

    // Feed HDR scene color texture into pass 1 of composer
    this.depthFogPass.uniforms.tScene.value = this.sceneRT.texture;
    this.composer.render();
    this.renderer.toneMapping = prevTonemap;
  }
}
