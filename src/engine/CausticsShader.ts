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
      uOpacity: { value: opts.opacity ?? 0.52 },
      uScale: { value: opts.scale ?? 4.2 },
      uSpeed: { value: opts.speed ?? 0.85 },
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
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormal;

      vec2 hash22(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453);
      }

      // Smooth animated Voronoi ridge distance for crisp refractive water caustics
      float voronoiCaustic(vec2 x, float t) {
        vec2 n = floor(x);
        vec2 f = fract(x);
        float md1 = 8.0;
        float md2 = 8.0;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = hash22(n + g);
            o = 0.5 + 0.44 * sin(t + 6.2831 * o);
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
        return smoothstep(0.15, 0.0, edge);
      }

      void main() {
        float t = uTime * uSpeed;
        vec2 p1 = vUv * uScale + vec2(t * 0.18, -t * 0.14);
        vec2 p2 = vUv * (uScale * 1.45) + vec2(-t * 0.22, t * 0.16);

        float c1 = voronoiCaustic(p1, t * 1.15);
        float c2 = voronoiCaustic(p2, t * 0.9 + 2.1);
        float caustic = clamp(c1 * 0.58 + c2 * 0.48 + c1 * c2 * 0.65, 0.0, 1.35);

        // Edge radial fade so puddles/projections blend smoothly without hard borders
        vec2 centered = vUv * 2.0 - 1.0;
        float edgeFade = smoothstep(1.05, 0.72, max(abs(centered.x), abs(centered.y)));

        // Subtle Fresnel angle sheen on water/cryo-glass surface (NaN-safe pow base)
        vec3 V = normalize(cameraPosition - vWorldPos + vec3(0.0, 1e-6, 0.0));
        vec3 Nw = normalize(vNormal + vec3(0.0, 1e-6, 0.0));
        float ndv = clamp(dot(Nw, V), 0.0, 1.0);
        float fresnel = pow(max(1.0 - ndv, 1e-4), 3.2);

        vec3 col = uBaseColor + uCausticColor * (caustic * 0.95 + fresnel * 0.28);
        // Scale total alpha cleanly by uOpacity so dark mirror runways stay reflective with delicate hairline caustics!
        float alpha = clamp(uOpacity * (0.38 + caustic * 1.35 + fresnel * 0.45) * edgeFade, 0.0, 0.88);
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
  opacity = 0.18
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
        float edgeSoft = pow(clamp(ndv, 1e-4, 1.0), 1.65);
        // Smooth top & bottom fade
        float vertFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        // Drifting procedural FBM smoke/dust wisps inside the shaft
        float wisp = fbm(vec2(vUv.x * 5.0 + uTime * 0.08, vUv.y * 3.0 - uTime * 0.14));
        float density = (0.58 + wisp * 0.72) * edgeSoft * vertFade;
        gl_FragColor = vec4(uColor * (0.9 + wisp * 0.4), density * uOpacity);
      }
    `,
  });
}
