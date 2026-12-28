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

      // Razor-sharp delicate liquid Voronoi filaments matching Swatch #3 & concept art!
      float voronoiCaustic(vec2 x, float t) {
        vec2 n = floor(x);
        vec2 f = fract(x);
        float md1 = 8.0;
        float md2 = 8.0;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = hash22(n + g);
            o = 0.5 + 0.45 * sin(t + 6.2831 * o);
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
        float sharp = pow(max(1.0 - smoothstep(0.0, 0.052, edge), 1e-4), 3.4);
        float glow = smoothstep(0.11, 0.008, edge) * 0.18;
        return sharp + glow;
      }

      void main() {
        float t = uTime * uSpeed;
        // True isotropic fine world-space XZ tiling (2.8x finer cells — exact Swatch #3 scale!)
        vec2 worldCoord = abs(vNormal.y) > 0.5 ? vWorldPos.xz : vec2(vWorldPos.x + vWorldPos.z, vWorldPos.y);
        float wScale = uScale * 0.34;
        // Organic gentle liquid warp so cells never look like stiff geometry
        vec2 warp = vec2(
          vnoise(worldCoord * 0.45 + vec2(t * 0.08, 0.0)),
          vnoise(worldCoord * 0.45 + vec2(5.2, -t * 0.07))
        ) * 0.42;
        vec2 p1 = worldCoord * wScale + warp + vec2(t * 0.14, -t * 0.10);
        vec2 p2 = worldCoord * (wScale * 1.42) - warp * 0.7 + vec2(-t * 0.15, t * 0.11);

        float c1 = voronoiCaustic(p1, t * 0.95);
        float c2 = voronoiCaustic(p2, t * 0.74 + 2.1);
        float caustic = clamp(c1 * 0.72 + c2 * 0.34 + c1 * c2 * 0.32, 0.0, 1.25);

        // Optional low-frequency wet-puddle noise mask so corridors/cells show dark wet steel with localized puddles!
        float puddleMask = 1.0;
        if (uPuddleMin > 0.001) {
          float pn = vnoise(worldCoord * 0.34) * 0.65 + vnoise(worldCoord * 0.78 + 3.1) * 0.35;
          puddleMask = smoothstep(uPuddleMin, max(uPuddleMin + 0.02, uPuddleMax), pn);
        }

        vec2 centered = vUv * 2.0 - 1.0;
        float edgeFade = smoothstep(1.02, 0.78, max(abs(centered.x), abs(centered.y)));

        vec3 V = normalize(cameraPosition - vWorldPos + vec3(0.0, 1e-6, 0.0));
        vec3 Nw = normalize(vNormal + vec3(0.0, 1e-6, 0.0));
        float ndv = clamp(dot(Nw, V), 0.0, 1.0);
        float fresnel = pow(max(1.0 - ndv, 1e-4), 3.4);

        vec3 col = uBaseColor + uCausticColor * (caustic * 0.96 + fresnel * 0.16);
        float alpha = clamp(uOpacity * (0.04 + caustic * 1.25 + fresnel * 0.14) * edgeFade * puddleMask, 0.0, 0.88);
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
