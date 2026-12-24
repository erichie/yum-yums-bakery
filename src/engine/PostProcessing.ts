import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/**
 * Spider-Verse Post-Processing Pipeline:
 * 1. Main Scene RenderPass (HDR stylized cel-PBR)
 * 2. Selective UnrealBloomPass (neon ship gauges, torches, glowing plasma, oven fire)
 * 3. Custom Spider-Verse Comic Ink Edge + Chromatic Aberration + Speedlines + Vignette Pass
 */
const SpiderVerseCompositeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uTime: { value: 0 },
    uChromatic: { value: 0.0011 },
    uEdgeStrength: { value: 0.44 },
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
    uniform float uChromatic;
    uniform float uEdgeStrength;
    uniform float uSpeedlines;
    uniform float uDamageFlash;
    uniform float uSuperGlow;
    uniform float uVignette;
    varying vec2 vUv;

    float luma(vec3 c) {
      return dot(c, vec3(0.299, 0.587, 0.114));
    }

    void main() {
      vec2 texel = 1.0 / uResolution;
      vec2 center = vUv - 0.5;
      float dist = length(center);

      // Subtle Spider-Verse chromatic split stronger toward screen edges & during action
      float caAmt = uChromatic + dist * (0.0022 + uSpeedlines * 0.004 + uDamageFlash * 0.007 + uSuperGlow * 0.003);
      vec2 dir = normalize(center + vec2(0.0001));
      float r = texture2D(tDiffuse, vUv + dir * caAmt).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir * caAmt).b;
      vec3 col = vec3(r, g, b);

      // Sobel Comic Ink Edge Detection on luminance + chroma contrast
      vec3 tl = texture2D(tDiffuse, vUv + vec2(-texel.x, texel.y)).rgb;
      vec3 tc = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
      vec3 tr = texture2D(tDiffuse, vUv + vec2(texel.x, texel.y)).rgb;
      vec3 ml = texture2D(tDiffuse, vUv + vec2(-texel.x, 0.0)).rgb;
      vec3 mr = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
      vec3 bl = texture2D(tDiffuse, vUv + vec2(-texel.x, -texel.y)).rgb;
      vec3 bc = texture2D(tDiffuse, vUv + vec2(0.0, -texel.y)).rgb;
      vec3 br = texture2D(tDiffuse, vUv + vec2(texel.x, -texel.y)).rgb;

      vec3 gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
      vec3 gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
      float edge = length(gx) + length(gy);
      float inkMask = smoothstep(0.42, 0.98, edge) * uEdgeStrength;

      // Crisp realistic-comic ink linework without muddying fine textures/text
      col = mix(col, vec3(0.04, 0.03, 0.09), clamp(inkMask, 0.0, 0.72));

      // Comic Radial Speedlines during Destiny crouch-slide / Super Overdrive
      if (uSpeedlines > 0.01) {
        float angle = atan(center.y, center.x);
        float rays = sin(angle * 48.0 + floor(uTime * 14.0) * 1.7) * 0.5 + 0.5;
        float sharpRays = smoothstep(0.76, 0.97, rays);
        float radialMask = smoothstep(0.28, 0.62, dist);
        vec3 lineCol = mix(vec3(0.25, 0.96, 0.92), vec3(1.0, 0.78, 0.22), uSuperGlow);
        col = mix(col, lineCol, sharpRays * radialMask * uSpeedlines * 0.55);
      }

      // Oven-Timer Super golden edge energy
      if (uSuperGlow > 0.01) {
        float superRim = smoothstep(0.32, 0.78, dist) * uSuperGlow;
        col += vec3(0.45, 0.24, 0.02) * superRim;
      }

      // Damage crimson comic vignette
      if (uDamageFlash > 0.01) {
        float dmgMask = smoothstep(0.2, 0.75, dist) * uDamageFlash;
        col = mix(col, vec3(0.95, 0.09, 0.24), dmgMask * 0.72);
      }

      // Atmospheric Horror Vignette
      float vig = smoothstep(0.38, 0.92, dist);
      col *= (1.0 - vig * uVignette);

      // Crisp Spider-Verse color pop (slight contrast & saturation boost)
      float lum = luma(col);
      col = mix(vec3(lum), col, 1.14);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class PostProcessing {
  public composer: EffectComposer;
  public bloomPass: UnrealBloomPass;
  public comicPass: ShaderPass;
  private renderPass: RenderPass;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const size = new THREE.Vector2();
    renderer.getSize(size);

    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.24, 0.48, 0.94);
    this.composer.addPass(this.bloomPass);

    this.comicPass = new ShaderPass(SpiderVerseCompositeShader);
    this.comicPass.uniforms.uResolution.value.set(size.x, size.y);
    this.composer.addPass(this.comicPass);
  }

  public setSize(w: number, h: number): void {
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
    this.comicPass.uniforms.uResolution.value.set(w, h);
  }

  public update(
    dt: number,
    opts: {
      speedlines: number;
      damageFlash: number;
      superGlow: number;
      vignette: number;
      bloomStrength?: number;
    }
  ): void {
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
    this.composer.render();
  }
}
