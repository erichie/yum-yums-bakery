import * as THREE from 'three';

/**
 * Animated Real-Time Dual-Layer Voronoi Water Caustics Material
 * Renders crisp dancing refractive caustic web patterns on translucent water basins,
 * wet cryo puddles, and projected light overlays on surrounding hydroponics walls/vats.
 */
export function createWaterCausticsMaterial(opts: {
  baseColor?: THREE.ColorRepresentation;
  causticColor?: THREE.ColorRepresentation;
  opacity?: number;
  scale?: number;
  speed?: number;
  additive?: boolean;
  puddleMin?: number;
  puddleMax?: number;
} = {}): THREE.ShaderMaterial {
  const baseColor = new THREE.Color(opts.baseColor ?? 0x0c4a52);
  const causticColor = new THREE.Color(opts.causticColor ?? 0x6bffea);

  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: baseColor },
      uCausticColor: { value: causticColor },
      uOpacity: { value: opts.opacity ?? 0.42 },
      uScale: { value: opts.scale ?? 4.8 },
      uSpeed: { value: opts.speed ?? 0.75 },
      uPuddleMin: { value: opts.puddleMin ?? 0.0 },
      uPuddleMax: { value: opts.puddleMax ?? 0.01 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uBaseColor;
      uniform vec3 uCausticColor;
      uniform float uOpacity;
      uniform float uScale;
      uniform float uSpeed;
      uniform float uPuddleMin;
      uniform float uPuddleMax;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormal;

      vec2 hash22(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453);
      }

      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      // Crisp organic Swatch #3 / Concept 1 & 4 liquid Voronoi filaments: razor-fine white-cyan cores + tight teal falloff!
      float voronoiCaustic(vec2 x, float t) {
        vec2 n = floor(x);
        vec2 f = fract(x);
        float md1 = 8.0;
        float md2 = 8.0;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = hash22(n + g);
            o = 0.5 + 0.43 * sin(t + 6.2831 * o);
            vec2 r = g + o - f;
            float d = dot(r, r);
            if (d < md1) {
              md2 = md1;
              md1 = d;
            } else if (d < md2) {
              md2 = d;
            }
          }
        }
        float edge = sqrt(md2) - sqrt(md1);
        // Razor-crisp liquid vein core + tight refractive teal halo (exact Swatch #3 — ZERO blurry oversized rings!)
        float core = pow(max(1.0 - smoothstep(0.0, 0.046, edge), 1e-4), 2.9);
        float halo = smoothstep(0.11, 0.008, edge) * 0.22;
        return core + halo;
      }

      void main() {
        float t = uTime * uSpeed;
        // Swatch #3 & Concept 1/4 fine organic cell scale (~0.55-0.75m cells)
        vec2 worldCoord = abs(vNormal.y) > 0.5 ? vWorldPos.xz : vec2(vWorldPos.x + vWorldPos.z, vWorldPos.y);
        float wScale = uScale * 0.40;
        // Fluid organic domain warp so cells curve naturally without geometric stiffness
        vec2 warp = vec2(
          vnoise(worldCoord * 0.65 + vec2(t * 0.07, 0.0)) - 0.5,
          vnoise(worldCoord * 0.65 + vec2(5.2, -t * 0.06)) - 0.5
        ) * 0.58;
        vec2 p1 = worldCoord * wScale + warp + vec2(t * 0.11, -t * 0.08);
        vec2 p2 = worldCoord * (wScale * 1.55) - warp * 0.55 + vec2(-t * 0.10, t * 0.09);

        float c1 = voronoiCaustic(p1, t * 0.85);
        float c2 = voronoiCaustic(p2, t * 0.68 + 2.3);
        float caustic = clamp(c1 * 0.88 + c2 * 0.20 + c1 * c2 * 0.24, 0.0, 1.25);

        // Localized wet-puddle noise mask so glossy dark obsidian steel dominates between glowing caustic webs!
        float puddleMask = 1.0;
        if (uPuddleMin > 0.001) {
          float pn = vnoise(worldCoord * 0.28) * 0.62 + vnoise(worldCoord * 0.68 + 3.1) * 0.38;
          puddleMask = smoothstep(uPuddleMin, max(uPuddleMin + 0.02, uPuddleMax), pn);
        }

        vec2 centered = vUv * 2.0 - 1.0;
        float edgeFade = smoothstep(1.02, 0.80, max(abs(centered.x), abs(centered.y)));

        vec3 V = normalize(cameraPosition - vWorldPos + vec3(0.0, 1e-6, 0.0));
        vec3 Nw = normalize(vNormal + vec3(0.0, 1e-6, 0.0));
        float ndv = clamp(dot(Nw, V), 0.0, 1.0);
        float fresnel = pow(max(1.0 - ndv, 1e-4), 3.6);

        // White-hot refractive center filaments transitioning into electric cyan-teal (Swatch #3!)
        vec3 filamentCol = mix(uCausticColor, vec3(0.86, 1.0, 1.0), smoothstep(0.55, 1.15, caustic) * 0.65);
        vec3 col = uBaseColor + filamentCol * (caustic * 0.96 + fresnel * 0.10);
        float alpha = clamp(uOpacity * (0.02 + caustic * 1.12 + fresnel * 0.08) * edgeFade * puddleMask, 0.0, 0.86);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Animated Procedural FBM Volumetric Light-Shaft Shader
 * Soft Fresnel-faded edges + vertical attenuation + drifting FBM dust/fog wisps inside the beam
 * (eliminates hard geometric cylinder edges!).
 */
export function createVolumetricBeamMaterial(
  color: THREE.ColorRepresentation,
  opacity = 0.18,
  opts: { topFade?: number; bottomFade?: number; edgePower?: number } = {}
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uTopFade: { value: opts.topFade ?? 0.18 },
      uBottomFade: { value: opts.bottomFade ?? 0.34 },
      uEdgePower: { value: opts.edgePower ?? 2.35 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTopFade;
      uniform float uBottomFade;
      uniform float uEdgePower;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;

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
        for (int i = 0; i < 3; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        // Soft grazing-angle fade so cylinder edges vanish completely (NaN-safe pow base)!
        float ndv = abs(dot(normalize(vNormalW + vec3(0.0, 1e-6, 0.0)), normalize(vViewDir + vec3(0.0, 1e-6, 0.0))));
        float edgeSoft = pow(clamp(ndv, 1e-4, 1.0), uEdgePower);
        // Smooth top & bottom fade (hero spotlights stay luminous right out of ceiling oculus!)
        float vertFade = smoothstep(0.0, uBottomFade, vUv.y) * smoothstep(1.0, uTopFade, vUv.y);
        // Drifting procedural FBM smoke/dust wisps inside the shaft
        float wisp = fbm(vec2(vUv.x * 5.0 + uTime * 0.08, vUv.y * 3.0 - uTime * 0.14));
        float density = (0.58 + wisp * 0.72) * edgeSoft * vertFade;
        gl_FragColor = vec4(uColor * (0.9 + wisp * 0.4), density * uOpacity);
      }
    `,
  });
}
