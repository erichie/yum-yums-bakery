import * as THREE from 'three';
import { LAYER_SKIP_NORMAL } from './SceneOptimizer';

export interface StylizedMaterialOptions {
  color?: THREE.ColorRepresentation;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  roughness?: number;
  metalness?: number;
  map?: THREE.Texture | null;
  normalMap?: THREE.Texture | null;
  normalScale?: number;
  roughnessMap?: THREE.Texture | null;
  bumpMap?: THREE.Texture | null;
  bumpScale?: number;
  envMapIntensity?: number;
  rimColor?: THREE.ColorRepresentation;
  rimStrength?: number;
  rimPower?: number;
  sssColor?: THREE.ColorRepresentation;
  sssStrength?: number;
  halftoneStrength?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  flatShading?: boolean;
  opticalCamo?: boolean;
}

/**
 * Generates a stylized Spider-Verse HDR-feel Environment Map (PMREM)
 * with bright specular softboxes & fixture strips so brushed metals, copper,
 * enameled steel, wet decks & normal-mapped weapons catch crisp reflections (0ms/frame runtime cost!).
 */
export function createStylizedEnvMap(
  renderer: THREE.WebGLRenderer,
  warmMode: boolean | 'studio' = false
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const isStudio = warmMode === 'studio';
  const isWarm = warmMode === true;
  envScene.background = new THREE.Color(isStudio ? 0x101826 : isWarm ? 0x18100c : 0x0f1926);

  const panels: {
    pos: [number, number, number];
    scale: [number, number, number];
    col: number;
    intensity?: number;
  }[] = isStudio
    ? [
        // Crisp Destiny Armory 3-point HDR studio softboxes (bright top key strip, warm brass fill, cool cyan rim bar!)
        { pos: [0, 8.5, 2.0], scale: [14, 0.5, 6], col: 0xfff8ec, intensity: 2.35 },
        { pos: [6.5, 4.5, 5.5], scale: [4, 5, 0.6], col: 0xffe4be, intensity: 1.95 },
        { pos: [-7.5, 3.8, 3.5], scale: [0.6, 5.5, 8], col: 0x74d8ff, intensity: 1.75 },
        { pos: [-2.5, 5.0, -7.5], scale: [10, 2.4, 0.6], col: 0x9cf0ff, intensity: 2.15 },
        { pos: [7.5, 2.2, -5.0], scale: [0.6, 3.5, 6], col: 0xffd08a, intensity: 1.35 },
        { pos: [0, -6.5, 0], scale: [16, 0.8, 16], col: 0x263246, intensity: 0.9 },
      ]
    : isWarm
    ? [
        // Rainy-day artisan bakery HDR bounce + warm Edison pendant hotspots + brick hearth orange firelight + cool overcast window bars!
        { pos: [-2, 8.5, -1], scale: [14, 1, 14], col: 0xcbb696, intensity: 0.92 },
        // Twin Edison tungsten pendant specular bulbs overhead (makes hanging copper pots & stainless bowls gleam!)
        { pos: [-2.5, 7.2, -2.5], scale: [2.2, 0.4, 2.2], col: 0xffe5b0, intensity: 2.5 },
        { pos: [1.8, 7.2, 1.5], scale: [2.2, 0.4, 2.2], col: 0xffdfb0, intensity: 2.3 },
        // Brick hearth fireglow specular strip on oven wall
        { pos: [-5.5, 2.6, -8.2], scale: [7.5, 4.2, 0.8], col: 0xff9d4a, intensity: 1.85 },
        // Overcast rainy slate-blue Brooklyn windowpane reflection bars on right
        { pos: [9, 4.2, 0], scale: [0.8, 7.5, 15], col: 0x8cb0cc, intensity: 1.32 },
        { pos: [8.4, 5.2, -1.8], scale: [0.5, 2.8, 4.5], col: 0xb6d0e6, intensity: 1.85 },
        { pos: [-9, 3, 2], scale: [1, 7, 12], col: 0x6b4f3e, intensity: 0.95 },
        { pos: [0, 3, 9], scale: [14, 6, 1], col: 0x6e6055, intensity: 0.9 },
        { pos: [0, -6, 0], scale: [14, 1, 14], col: 0x45352b, intensity: 0.85 },
      ]
    : [
        // Concept-matched M.V. Epicurean battleship-steel HDR reflections: overhead industrial light strips + cyan/magenta rim accents + warm galley bounce!
        { pos: [0, 9.2, 0], scale: [18, 1, 18], col: 0x8fb4ce, intensity: 0.88 },
        // Overhead industrial fluorescent light bars (razor-crisp linear specular streaks across curved metal & guns!)
        { pos: [-4.2, 8.2, 0], scale: [1.3, 0.35, 14], col: 0xe6f8ff, intensity: 2.45 },
        { pos: [4.2, 8.2, 0], scale: [1.3, 0.35, 14], col: 0xdff4ff, intensity: 2.25 },
        { pos: [0, 8.2, -4.5], scale: [12, 0.35, 1.2], col: 0xffe8c8, intensity: 1.85 },
        // Port cyan strip + starboard magenta/crimson bounce + forward bulkhead specular
        { pos: [-9, 3.2, -1], scale: [0.8, 6.5, 14], col: 0x4ec6e0, intensity: 1.48 },
        { pos: [9, 3.2, 1], scale: [0.8, 6.5, 14], col: 0xc24c8c, intensity: 1.38 },
        { pos: [0, 4, -9], scale: [14, 7, 1], col: 0x6888ab, intensity: 1.15 },
        { pos: [0, 3, 9], scale: [14, 7, 1], col: 0x4c627a, intensity: 0.95 },
        { pos: [0, -7, 0], scale: [18, 1, 18], col: 0x1a2636, intensity: 0.8 },
      ];

  for (const p of panels) {
    const col = new THREE.Color(p.col);
    if (p.intensity && p.intensity !== 1) {
      col.multiplyScalar(p.intensity);
    }
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(p.scale[0], p.scale[1], p.scale[2]),
      new THREE.MeshBasicMaterial({ color: col })
    );
    m.position.set(p.pos[0], p.pos[1], p.pos[2]);
    envScene.add(m);
  }

  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  return rt.texture;
}

/**
 * Spider-Verse AAA PBR Stylized Shader v3
 * Integrates:
 * - Tangent-space Normal Mapping & Paired Roughness Maps
 * - View-dependent Subsurface Scattering (SSS) wrap & back-lit translucency
 * - Schlick Fresnel Chromatic Rim Lighting
 * - Procedural GLSL micro-grain + angled Ben-Day Halftone shadow dots
 * - Painterly cel-PBR luminance bands with colored shadow bounce
 */
export function createStylizedMaterial(opts: StylizedMaterialOptions = {}): THREE.MeshStandardMaterial {
  const autoPbr = opts.map?.userData?.derivedPBR as
    | { normalMap: THREE.Texture; roughnessMap: THREE.Texture; normalScale?: number }
    | undefined;
  const resolvedNormalMap = opts.normalMap !== undefined ? opts.normalMap : (autoPbr?.normalMap ?? null);
  const resolvedRoughnessMap = opts.roughnessMap !== undefined ? opts.roughnessMap : (autoPbr?.roughnessMap ?? null);
  const nScale = opts.normalScale ?? autoPbr?.normalScale ?? 1.0;
  const mat = new THREE.MeshStandardMaterial({
    color: opts.color ?? 0xffffff,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 1.0,
    roughness: resolvedRoughnessMap ? 1.0 : (opts.roughness ?? 0.58),
    metalness: opts.metalness ?? 0.12,
    map: opts.map ?? null,
    normalMap: resolvedNormalMap,
    normalScale: new THREE.Vector2(nScale, nScale),
    roughnessMap: resolvedRoughnessMap,
    bumpMap: resolvedNormalMap ? null : (opts.bumpMap ?? null),
    bumpScale: opts.bumpScale ?? 0.045,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1.0,
    side: opts.side ?? THREE.FrontSide,
    flatShading: opts.flatShading ?? false,
    envMapIntensity:
      opts.envMapIntensity !== undefined
        ? opts.envMapIntensity
        : (opts.metalness ?? 0.12) > 0.45
        ? 1.04
        : (opts.roughness ?? 0.58) < 0.34
        ? 0.54
        : 0.36,
  });

  const rimColor = new THREE.Color(opts.rimColor ?? 0x4ef6ff);
  const rimStrength = opts.rimStrength ?? 0.44;
  const rimPower = opts.rimPower ?? 2.8;
  const sssColor = new THREE.Color(opts.sssColor ?? 0xff9e7d);
  const sssStrength = opts.sssStrength ?? 0.0;
  const halftoneStrength = opts.halftoneStrength ?? 0.22;
  const opticalCamo = opts.opticalCamo ? 1.0 : 0.0;

  mat.userData.rimColor = rimColor;
  mat.userData.rimStrength = rimStrength;
  mat.userData.halftoneStrength = halftoneStrength;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimColor };
    shader.uniforms.uRimStrength = { value: rimStrength };
    shader.uniforms.uRimPower = { value: rimPower };
    shader.uniforms.uSssColor = { value: sssColor };
    shader.uniforms.uSssStrength = { value: sssStrength };
    shader.uniforms.uHalftoneStrength = { value: halftoneStrength };
    shader.uniforms.uOpticalCamo = { value: opticalCamo };
    mat.userData.shader = shader;

    shader.fragmentShader =
      `
      uniform vec3 uRimColor;
      uniform float uRimStrength;
      uniform float uRimPower;
      uniform vec3 uSssColor;
      uniform float uSssStrength;
      uniform float uHalftoneStrength;
      uniform float uOpticalCamo;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      // --- AAA Painterly Comic-Realism PBR v4 (Arcane / Borderlands / Dishonored style) ---
      // Preserves full PBR specular highlights & material realism while adding soft comic pen-ink hatching in deep shadow creases!
      vec3 baseRgb = gl_FragColor.rgb;
      float luma = dot(baseRgb, vec3(0.299, 0.587, 0.114));
      float clampedLuma = clamp(luma, 0.0, 1.0);

      // Gentle painterly tonal contrast (rich shadows + crisp un-dulled PBR specular highlights!)
      float softBand = smoothstep(0.0, 1.0, clampedLuma);
      float shaped = mix(clampedLuma, softBand, 0.18);
      float ratio = (luma > 0.004) ? (shaped / max(luma, 0.004)) : 1.0;
      float specPreserve = 1.0 - smoothstep(0.72, 1.35, luma);
      vec3 celRgb = mix(baseRgb, baseRgb * clamp(ratio, 0.86, 1.16), 0.35 * specPreserve);

      // Delicate Directional Pen-Ink Cross-Hatching tucked ONLY in deep shadow terminators (skip 2x sin() on ~75% lit pixels — bit-exact!)
      if (uHalftoneStrength > 0.001 && clampedLuma < 0.26 && clampedLuma > 0.008) {
        vec2 frag = gl_FragCoord.xy;
        float hatchA = sin((frag.x * 0.78 + frag.y * 0.62) * 1.25);
        float hatchB = sin((frag.x * 0.62 - frag.y * 0.78) * 1.15);
        float lineA = smoothstep(0.76, 0.94, hatchA);
        float lineB = smoothstep(0.82, 0.96, hatchB);
        float midShadow = smoothstep(0.26, 0.07, clampedLuma) * smoothstep(0.015, 0.06, clampedLuma);
        float deepShadow = smoothstep(0.14, 0.03, clampedLuma) * smoothstep(0.008, 0.035, clampedLuma);
        float hatchMask = clamp(lineA * midShadow * 0.55 + lineB * deepShadow * 0.48, 0.0, 1.0);

        vec3 inkTint = vec3(0.038, 0.028, 0.032);
        celRgb = mix(celRgb, mix(celRgb * 0.68, inkTint, 0.38), hatchMask * uHalftoneStrength * 0.82);
      }

      // View-dependent Subsurface Scattering (SSS) & Schlick Fresnel Rim Light (skip dot/pow when both disabled!)
      // Strictly guard normalize() and pow(>0.0) so hardware GPUs (Metal/D3D11/Adreno) NEVER emit NaN into FP16 bloom!
      if (uSssStrength > 0.001 || uRimStrength > 0.001) {
        vec3 N = normalize(normal + vec3(0.0, 0.0, 1e-6));
        vec3 V = normalize(vViewPosition + vec3(0.0, 0.0, 1e-6));
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float oneMinusNdotV = max(1.0 - ndotv, 1e-4);
        if (uSssStrength > 0.001) {
          float wrapLight = smoothstep(0.04, 0.64, clampedLuma);
          float sssEdge = pow(oneMinusNdotV, 1.75);
          float sssThickness = (0.35 + 0.65 * sssEdge) * (0.28 + 0.72 * wrapLight);
          celRgb += uSssColor * sssThickness * uSssStrength;
        }
        if (uRimStrength > 0.001) {
          float fresnel = pow(oneMinusNdotV, uRimPower);
          float rimBand = mix(fresnel, smoothstep(0.28, 0.76, fresnel), 0.32);
          float rimVis = mix(0.36, 1.0, smoothstep(0.02, 0.26, clampedLuma));
          celRgb += uRimColor * rimBand * uRimStrength * rimVis;
        }
        // True Halo/Prey Frosted Fresnel-Rim Optical Camo (suppresses internal joint-sphere show-through!)
        if (uOpticalCamo > 0.5 && gl_FragColor.a < 0.85) {
          float cloakEdge = pow(oneMinusNdotV, 3.0);
          float cloakFactor = smoothstep(0.85, 0.26, gl_FragColor.a);
          gl_FragColor.a = mix(gl_FragColor.a, clamp(gl_FragColor.a * 0.52 + cloakEdge * 0.64, 0.14, 0.90), cloakFactor);
          celRgb = mix(celRgb, celRgb * 0.48 + uRimColor * (0.14 + cloakEdge * 0.55), cloakFactor);
        }
      }

      gl_FragColor.rgb = clamp(celRgb, vec3(0.0), vec3(16.0));
      #include <dithering_fragment>
      `
    );
  };

  mat.customProgramCacheKey = () =>
    `spiderverse-v3-${opts.flatShading ? 'flat' : 'smooth'}-${opts.transparent ? 'tr' : 'op'}-${opts.opticalCamo ? 'oc' : 'no'}-${resolvedNormalMap ? 'nm' : 'nn'}-${resolvedRoughnessMap ? 'rm' : 'nr'}`;

  return mat;
}

const inkOutlineMatCache = new Map<number, THREE.MeshBasicMaterial>();

export function getSharedInkOutlineMaterial(color: THREE.ColorRepresentation = 0x160e0b): THREE.MeshBasicMaterial {
  const hex = new THREE.Color(color).getHex();
  let mat = inkOutlineMatCache.get(hex);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      color: hex,
      side: THREE.BackSide,
    });
    mat.userData.sharedCached = true;
    inkOutlineMatCache.set(hex, mat);
  }
  return mat;
}

export function addInkOutline(
  mesh: THREE.Mesh,
  thickness = 1.014,
  color: THREE.ColorRepresentation = 0x160e0b
): THREE.Mesh {
  // Subtle silhouette helper — primary crisp comic linework now comes from the AAA Depth+Normal Sobel pass!
  const refined = 1 + (thickness - 1) * 0.36;
  const outlineMat = getSharedInkOutlineMaterial(color);
  const outline = new THREE.Mesh(mesh.geometry, outlineMat);
  outline.scale.setScalar(refined);
  outline.layers.set(LAYER_SKIP_NORMAL);
  outline.raycast = () => {};
  mesh.add(outline);
  return outline;
}

// --- Legacy + Specialized Canvas Textures (Signs, Chalkboard, Planet, Steel, Hazard) ---

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeCanvasTexture(
  key: string,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeatX = 1,
  repeatY = 1,
  isData = false
): THREE.CanvasTexture {
  const fullKey = `${key}:${repeatX}x${repeatY}:${isData ? 'd' : 'c'}`;
  const cached = textureCache.get(fullKey);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (!isData) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(fullKey, tex);
  return tex;
}

export const ProceduralTextures = {
  bakeryTile(rx = 6, ry = 6): THREE.CanvasTexture {
    return makeCanvasTexture(
      'bakeryTile3',
      512,
      (ctx, s) => {
        const half = s / 2;
        ctx.fillStyle = '#d9c59e';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#9e4438';
        ctx.fillRect(0, 0, half, half);
        ctx.fillRect(half, half, half, half);
      },
      rx,
      ry
    );
  },

  woodCounter(rx = 2, ry = 2): THREE.CanvasTexture {
    return makeCanvasTexture(
      'woodCounter2',
      512,
      (ctx, s) => {
        ctx.fillStyle = '#c4844b';
        ctx.fillRect(0, 0, s, s);
        const tones = ['#b5753f', '#ce8e52', '#be7d44', '#d4965a'];
        for (let y = 0; y < s; y += 32) {
          ctx.fillStyle = tones[(y / 32) % tones.length];
          ctx.fillRect(0, y, s, 30);
        }
      },
      rx,
      ry
    );
  },

  brickWall(rx = 3, ry = 2): THREE.CanvasTexture {
    return makeCanvasTexture(
      'brickWall2',
      512,
      (ctx, s) => {
        ctx.fillStyle = '#5c3b36';
        ctx.fillRect(0, 0, s, s);
      },
      rx,
      ry
    );
  },

  bakeryWallpaper(rx = 5, ry = 2): THREE.CanvasTexture {
    return makeCanvasTexture(
      'bakeryWallpaper2',
      512,
      (ctx, s) => {
        ctx.fillStyle = '#cfb48c';
        ctx.fillRect(0, 0, s, s);
      },
      rx,
      ry
    );
  },

  alienHull(rx = 4, ry = 2): THREE.CanvasTexture {
    return makeCanvasTexture(
      'alienHull2',
      512,
      (ctx, s) => {
        ctx.fillStyle = '#25294a';
        ctx.fillRect(0, 0, s, s);
      },
      rx,
      ry
    );
  },

  alienHullBump(rx = 4, ry = 2): THREE.CanvasTexture {
    return makeCanvasTexture(
      'alienHullBump',
      256,
      (ctx, s) => {
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, s, s);
      },
      rx,
      ry,
      true
    );
  },

  alienFloor(rx = 6, ry = 6): THREE.CanvasTexture {
    return makeCanvasTexture(
      'alienFloor2',
      512,
      (ctx, s) => {
        ctx.fillStyle = '#1c203b';
        ctx.fillRect(0, 0, s, s);
      },
      rx,
      ry
    );
  },

  hazardStripe(rx = 4, ry = 1): THREE.CanvasTexture {
    return makeCanvasTexture(
      'hazardStripe2',
      256,
      (ctx, s) => {
        ctx.fillStyle = '#ffb52e';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#171529';
        for (let i = -s; i < s * 2; i += 64) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i + 32, 0);
          ctx.lineTo(i - 32, s);
          ctx.lineTo(i - 64, s);
          ctx.closePath();
          ctx.fill();
        }
      },
      rx,
      ry
    );
  },

  damascusSteel(): THREE.CanvasTexture {
    return makeCanvasTexture('damascusSteel', 256, (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, s, s);
      g.addColorStop(0, '#eef5fc');
      g.addColorStop(0.5, '#b8cadb');
      g.addColorStop(1, '#e1edf8');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(45, 65, 92, 0.32)';
      ctx.lineWidth = 3;
      for (let i = -20; i < s + 20; i += 14) {
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.bezierCurveTo(s * 0.3, i + 12, s * 0.7, i - 12, s, i);
        ctx.stroke();
      }
    });
  },

  planetSurface(): THREE.CanvasTexture {
    return makeCanvasTexture('planetSurface', 512, (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, '#431e7a');
      g.addColorStop(0.22, '#8b3fe8');
      g.addColorStop(0.42, '#ff5da2');
      g.addColorStop(0.55, '#ffae2b');
      g.addColorStop(0.75, '#6a2bc2');
      g.addColorStop(1, '#26104a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(255, 246, 229, 0.25)';
      ctx.lineWidth = 8;
      for (let y = 40; y < s; y += 52) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(s * 0.33, y + 18, s * 0.66, y - 18, s, y);
        ctx.stroke();
      }
      ctx.fillStyle = '#ff85ba';
      ctx.beginPath();
      ctx.ellipse(s * 0.62, s * 0.44, 52, 24, -0.15, 0, Math.PI * 2);
      ctx.fill();
    });
  },

  bakeryChalkboard(): THREE.CanvasTexture {
    return makeCanvasTexture(
      'bakeryChalkboard_v3',
      512,
      (ctx, s) => {
        // Rich textured dark green-charcoal slate with fine mineral grain, chalk-dust eraser smudges & grained walnut frame!
        const bg = ctx.createLinearGradient(0, 0, s, s);
        bg.addColorStop(0.0, '#16221e');
        bg.addColorStop(0.5, '#1d2b26');
        bg.addColorStop(1.0, '#141f1c');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, s, s);
        // Subtle hand-wiped chalk-dust clouds across slate
        for (let i = 0; i < 65; i++) {
          const cx = (i * 83) % s;
          const cy = (i * 61) % s;
          const rad = 32 + (i % 4) * 18;
          const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
          g.addColorStop(0, 'rgba(235, 234, 222, 0.055)');
          g.addColorStop(1, 'rgba(235, 234, 222, 0.0)');
          ctx.fillStyle = g;
          ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
        }
        // Fine slate stone micro-speckles & faint horizontal wipe marks
        for (let i = 0; i < 420; i++) {
          const sx = (i * 97) % s;
          const sy = (i * 53) % s;
          ctx.fillStyle = i % 2 === 0 ? 'rgba(245, 240, 226, 0.04)' : 'rgba(8, 14, 12, 0.14)';
          ctx.fillRect(sx, sy, 2 + (i % 4), 1);
        }
        // Wood-grained dark walnut frame border with inner bevel shadow
        ctx.strokeStyle = '#5c361a';
        ctx.lineWidth = 24;
        ctx.strokeRect(12, 12, s - 24, s - 24);
        ctx.strokeStyle = '#7e4e28';
        ctx.lineWidth = 6;
        ctx.strokeRect(14, 14, s - 28, s - 28);
        ctx.strokeStyle = '#2a160a';
        ctx.lineWidth = 3;
        ctx.strokeRect(24, 24, s - 48, s - 48);
        ctx.strokeStyle = 'rgba(220, 194, 148, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(32, 32, s - 64, s - 64);

        ctx.fillStyle = '#fff3d2';
        ctx.font = 'bold 46px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText("YUM YUM'S", s / 2, 92);
        ctx.fillStyle = '#e890a8';
        ctx.font = 'bold 26px Georgia, serif';
        ctx.fillText('★ ARTISAN BAKERY ★', s / 2, 134);
        ctx.strokeStyle = 'rgba(255, 240, 205, 0.72)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(64, 158);
        ctx.lineTo(s - 64, 158);
        ctx.stroke();

        const items: [string, string][] = [
          ['• Galaxy Choc Cookies', '$4'],
          ['• Velvet Star Cake', '$28'],
          ['• Crème Brûlée', '$9'],
          ['• Secret Sourdough', 'PRICELESS'],
        ];
        ctx.font = '21px Georgia, serif';
        items.forEach(([label, price], idx) => {
          const y = 216 + idx * 52;
          ctx.fillStyle = '#f4e7c6';
          ctx.textAlign = 'left';
          ctx.fillText(label, 52, y);
          ctx.fillStyle = '#ffd584';
          ctx.textAlign = 'right';
          ctx.fillText(price, s - 52, y);
          ctx.strokeStyle = 'rgba(244, 231, 198, 0.22)';
          ctx.setLineDash([3, 6]);
          ctx.beginPath();
          ctx.moveTo(272, y - 4);
          ctx.lineTo(idx === 3 ? 338 : 408, y - 4);
          ctx.stroke();
          ctx.setLineDash([]);
        });

        ctx.fillStyle = '#e8c488';
        ctx.textAlign = 'center';
        ctx.font = 'italic 21px Georgia, serif';
        ctx.fillText('"Best in the Known Universe!"', s / 2, 444);
      },
      1,
      1
    );
  },

  alienSign(title: string, subtitle: string, accent = '#2cf4e6'): THREE.CanvasTexture {
    return makeCanvasTexture(
      `sign3:${title}:${subtitle}`,
      512,
      (ctx, s) => {
        // Sleek beveled industrial sci-fi bulkhead signage — auto-fitted text NEVER clips outside frame!
        const bg = ctx.createLinearGradient(0, 0, 0, s);
        bg.addColorStop(0, '#131b28');
        bg.addColorStop(0.5, '#0d1420');
        bg.addColorStop(1, '#101824');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, s, s);
        // Subtle CRT scanlines
        ctx.fillStyle = 'rgba(255,255,255,0.035)';
        for (let y = 0; y < s; y += 8) ctx.fillRect(20, y, s - 40, 2);
        // Riveted dark-steel bezel + crisp accent trim
        ctx.strokeStyle = '#38485c';
        ctx.lineWidth = 24;
        ctx.strokeRect(12, 12, s - 24, s - 24);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 6;
        ctx.strokeRect(28, 28, s - 56, s - 56);
        ctx.fillStyle = accent;
        ctx.fillRect(46, 52, s - 92, 10);
        ctx.fillRect(46, s - 62, s - 92, 8);
        // Corner bolts
        for (const [bx, by] of [[38, 38], [s - 38, 38], [38, s - 38], [s - 38, s - 38]]) {
          ctx.fillStyle = '#7c92ac';
          ctx.beginPath();
          ctx.arc(bx, by, 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f2f7ff';
        ctx.font = 'bold 42px sans-serif';
        ctx.fillText(title, s / 2, 232, s - 104);
        ctx.fillStyle = accent;
        ctx.font = 'bold 24px monospace';
        ctx.fillText(subtitle, s / 2, 314, s - 104);
        // Subtle telemetry waveform bar
        ctx.strokeStyle = accent;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(86, 392);
        ctx.lineTo(190, 392);
        ctx.lineTo(212, 366);
        ctx.lineTo(234, 418);
        ctx.lineTo(256, 380);
        ctx.lineTo(278, 392);
        ctx.lineTo(426, 392);
        ctx.stroke();
        ctx.globalAlpha = 1;
      },
      1,
      1
    );
  },

  alienConsoleScreen(label: string, accent = '#2cf4e6'): THREE.CanvasTexture {
    return makeCanvasTexture(
      `console:${label}`,
      256,
      (ctx, s) => {
        ctx.fillStyle = '#090c1c';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 6;
        ctx.strokeRect(8, 8, s - 16, s - 16);
        ctx.fillStyle = accent;
        ctx.font = 'bold 22px monospace';
        ctx.fillText(label, 22, 46);
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = i % 2 === 0 ? accent : '#ff5da2';
          ctx.fillRect(24, 74 + i * 24, 60 + ((i * 47) % 130), 12);
        }
      },
      1,
      1
    );
  },
};
