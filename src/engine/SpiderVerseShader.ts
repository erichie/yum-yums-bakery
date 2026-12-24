import * as THREE from 'three';

export interface StylizedMaterialOptions {
  color?: THREE.ColorRepresentation;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  roughness?: number;
  metalness?: number;
  map?: THREE.Texture | null;
  bumpMap?: THREE.Texture | null;
  bumpScale?: number;
  rimColor?: THREE.ColorRepresentation;
  rimStrength?: number;
  halftoneStrength?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  flatShading?: boolean;
}

/**
 * Spider-Verse Stylized AAA Lighting Shader
 * Extends MeshStandardMaterial via onBeforeCompile so full Three.js
 * shadows, multi-point/spot lights, roughness, and emissive bloom work natively,
 * while stylizing luminance with painterly bands, Ben-Day screen-space halftone
 * dots in shadow gradients, comic hatching in deep shadows, and chromatic rim light.
 */
export function createStylizedMaterial(opts: StylizedMaterialOptions = {}): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: opts.color ?? 0xffffff,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 1.0,
    roughness: opts.roughness ?? 0.55,
    metalness: opts.metalness ?? 0.12,
    map: opts.map ?? null,
    bumpMap: opts.bumpMap ?? null,
    bumpScale: opts.bumpScale ?? 0.03,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1.0,
    side: opts.side ?? THREE.FrontSide,
    flatShading: opts.flatShading ?? false,
  });

  const rimColor = new THREE.Color(opts.rimColor ?? 0x4ef6ff);
  const rimStrength = opts.rimStrength ?? 0.42;
  const halftoneStrength = opts.halftoneStrength ?? 0.28;

  mat.userData.rimColor = rimColor;
  mat.userData.rimStrength = rimStrength;
  mat.userData.halftoneStrength = halftoneStrength;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimColor };
    shader.uniforms.uRimStrength = { value: rimStrength };
    shader.uniforms.uHalftoneStrength = { value: halftoneStrength };
    mat.userData.shader = shader;

    shader.fragmentShader =
      `
      uniform vec3 uRimColor;
      uniform float uRimStrength;
      uniform float uHalftoneStrength;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      // --- Spider-Verse Painterly Cel Banding + Ben-Day Halftone + Chromatic Rim ---
      vec3 baseRgb = gl_FragColor.rgb;
      float luma = dot(baseRgb, vec3(0.299, 0.587, 0.114));

      // Subtle painterly quantization preserving AAA speculars and bloom range
      float clampedLuma = clamp(luma, 0.0, 1.0);
      float stepped = floor(clampedLuma * 4.5 + 0.32) / 4.5;
      float stylizedLuma = mix(clampedLuma, stepped, 0.42);
      float ratio = (luma > 0.002) ? (stylizedLuma / max(luma, 0.002)) : 1.0;
      vec3 celRgb = mix(baseRgb, baseRgb * clamp(ratio, 0.55, 1.38), 0.72);

      // Angled Ben-Day Halftone Dots in mid-shadow transitions
      vec2 sc = gl_FragCoord.xy * 0.26;
      float ca = 0.8660254;
      float sa = 0.5;
      vec2 rotSc = vec2(sc.x * ca - sc.y * sa, sc.x * sa + sc.y * ca);
      vec2 cell = fract(rotSc) - 0.5;
      float dotDist = length(cell);
      float shadowMask = smoothstep(0.58, 0.14, clampedLuma);
      float dotRadius = mix(0.12, 0.42, shadowMask);
      float halftone = smoothstep(dotRadius, dotRadius - 0.09, dotDist);

      // Crosshatch ink lines in deep shadow pockets
      float hatch = smoothstep(0.84, 0.96, sin((gl_FragCoord.x + gl_FragCoord.y) * 0.72));
      float deepShadow = smoothstep(0.22, 0.04, clampedLuma);

      // Cool indigo/violet Spider-Verse shadow ink tint
      vec3 inkTint = vec3(0.06, 0.04, 0.13);
      celRgb = mix(celRgb, mix(celRgb * 0.58, inkTint, 0.48), halftone * shadowMask * uHalftoneStrength);
      celRgb = mix(celRgb, inkTint, hatch * deepShadow * uHalftoneStrength * 0.65);

      // Crisp Fresnel Chromatic Rim Light
      vec3 viewDir = normalize(vViewPosition);
      float fresnel = pow(1.0 - max(dot(normalize(normal), viewDir), 0.0), 2.7);
      float rimBand = smoothstep(0.28, 0.68, fresnel);
      // Keep dramatic Spider-Verse rim silhouette readable even in moody horror corridors
      float rimVis = mix(0.45, 1.0, smoothstep(0.02, 0.32, clampedLuma));
      celRgb += uRimColor * rimBand * uRimStrength * rimVis;

      gl_FragColor.rgb = celRgb;
      #include <dithering_fragment>
      `
    );
  };

  mat.customProgramCacheKey = () =>
    `spiderverse-v1-${opts.flatShading ? 'flat' : 'smooth'}-${opts.transparent ? 'tr' : 'op'}`;

  return mat;
}

/**
 * Adds a sleek inverted-hull comic ink outline mesh as a child of a stylized prop/character.
 */
export function addInkOutline(
  mesh: THREE.Mesh,
  thickness = 1.035,
  color: THREE.ColorRepresentation = 0x090714
): THREE.Mesh {
  const outlineMat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  });
  const outline = new THREE.Mesh(mesh.geometry, outlineMat);
  outline.scale.setScalar(thickness);
  outline.raycast = () => {}; // never intercept weapon raycasts
  mesh.add(outline);
  return outline;
}

// --- Procedural Canvas Textures for AAA Stylized Detail ---

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeCanvasTexture(
  key: string,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const fullKey = `${key}:${repeatX}x${repeatY}`;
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
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(fullKey, tex);
  return tex;
}

export const ProceduralTextures = {
  bakeryTile(rx = 6, ry = 6): THREE.CanvasTexture {
    return makeCanvasTexture(
      'bakeryTile',
      512,
      (ctx, s) => {
        const half = s / 2;
        ctx.fillStyle = '#f6e7cc';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#c45b4d';
        ctx.fillRect(0, 0, half, half);
        ctx.fillRect(half, half, half, half);
        // Subtle painterly tile sheen + flour dust
        ctx.strokeStyle = '#33222b';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, half - 6, half - 6);
        ctx.strokeRect(half + 3, 3, half - 6, half - 6);
        ctx.strokeRect(3, half + 3, half - 6, half - 6);
        ctx.strokeRect(half + 3, half + 3, half - 6, half - 6);
        // Comic halftone speckles
        ctx.fillStyle = 'rgba(255, 250, 238, 0.18)';
        for (let i = 0; i < 90; i++) {
          ctx.beginPath();
          ctx.arc((i * 73) % s, (i * 137) % s, (i % 4) + 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      rx,
      ry
    );
  },

  woodCounter(rx = 2, ry = 2): THREE.CanvasTexture {
    return makeCanvasTexture(
      'woodCounter',
      512,
      (ctx, s) => {
        ctx.fillStyle = '#b97b44';
        ctx.fillRect(0, 0, s, s);
        for (let y = 0; y < s; y += 32) {
          ctx.fillStyle = y % 64 === 0 ? '#a86b38' : '#c6884e';
          ctx.fillRect(0, y, s, 30);
          ctx.strokeStyle = '#4a2b17';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(s, y);
          ctx.stroke();
        }
        // Grain lines
        ctx.strokeStyle = 'rgba(72, 38, 16, 0.25)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 40; i++) {
          ctx.beginPath();
          const gy = (i * 19) % s;
          ctx.moveTo(0, gy);
          ctx.bezierCurveTo(s * 0.3, gy + 5, s * 0.7, gy - 5, s, gy);
          ctx.stroke();
        }
      },
      rx,
      ry
    );
  },

  brickWall(rx = 3, ry = 2): THREE.CanvasTexture {
    return makeCanvasTexture(
      'brickWall',
      512,
      (ctx, s) => {
        ctx.fillStyle = '#4a2c2a';
        ctx.fillRect(0, 0, s, s);
        const rows = 8;
        const cols = 4;
        const bh = s / rows;
        const bw = s / cols;
        const shades = ['#9e4638', '#b05342', '#8c3b30', '#a94b3b'];
        for (let r = 0; r < rows; r++) {
          const offset = (r % 2) * (bw / 2);
          for (let c = -1; c <= cols; c++) {
            ctx.fillStyle = shades[(r * 3 + c + 4) % shades.length];
            ctx.fillRect(c * bw + offset + 4, r * bh + 4, bw - 8, bh - 8);
            ctx.strokeStyle = '#241317';
            ctx.lineWidth = 3;
            ctx.strokeRect(c * bw + offset + 4, r * bh + 4, bw - 8, bh - 8);
          }
        }
      },
      rx,
      ry
    );
  },

  alienHull(rx = 4, ry = 2): THREE.CanvasTexture {
    return makeCanvasTexture(
      'alienHull',
      512,
      (ctx, s) => {
        ctx.fillStyle = '#1b1d33';
        ctx.fillRect(0, 0, s, s);
        // Armor plates
        ctx.fillStyle = '#242744';
        ctx.fillRect(14, 14, s - 28, s / 2 - 24);
        ctx.fillRect(14, s / 2 + 10, s / 2 - 22, s / 2 - 24);
        ctx.fillRect(s / 2 + 8, s / 2 + 10, s / 2 - 22, s / 2 - 24);
        // Bold comic ink panel seams
        ctx.strokeStyle = '#090814';
        ctx.lineWidth = 8;
        ctx.strokeRect(14, 14, s - 28, s / 2 - 24);
        ctx.strokeRect(14, s / 2 + 10, s / 2 - 22, s / 2 - 24);
        ctx.strokeRect(s / 2 + 8, s / 2 + 10, s / 2 - 22, s / 2 - 24);
        // Diagonal rib vents
        ctx.fillStyle = '#121325';
        for (let i = 0; i < 6; i++) {
          ctx.fillRect(42 + i * 24, 52, 12, 84);
        }
        // Subtle cyan accent stripe & bolts
        ctx.fillStyle = '#28d8d0';
        ctx.fillRect(26, s / 2 - 24, s - 52, 5);
        ctx.fillStyle = '#4f5685';
        const bolts = [
          [28, 28],
          [s - 28, 28],
          [28, s - 28],
          [s - 28, s - 28],
          [s / 2 - 22, s - 28],
          [s / 2 + 22, s - 28],
        ];
        for (const [bx, by] of bolts) {
          ctx.beginPath();
          ctx.arc(bx, by, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      rx,
      ry
    );
  },

  alienFloor(rx = 6, ry = 6): THREE.CanvasTexture {
    return makeCanvasTexture(
      'alienFloor',
      512,
      (ctx, s) => {
        ctx.fillStyle = '#141628';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = '#070711';
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, s - 10, s - 10);
        // Industrial deck tread pattern
        ctx.fillStyle = '#252946';
        for (let y = 32; y < s - 32; y += 44) {
          for (let x = 32; x < s - 32; x += 64) {
            ctx.fillRect(x, y, 42, 14);
          }
        }
        // Subtle teal conduit seam
        ctx.strokeStyle = 'rgba(44, 244, 230, 0.25)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, s / 2);
        ctx.lineTo(s, s / 2);
        ctx.stroke();
      },
      rx,
      ry
    );
  },

  hazardStripe(rx = 4, ry = 1): THREE.CanvasTexture {
    return makeCanvasTexture(
      'hazardStripe',
      256,
      (ctx, s) => {
        ctx.fillStyle = '#f5a623';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#151324';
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

  bakeryChalkboard(): THREE.CanvasTexture {
    return makeCanvasTexture(
      'bakeryChalkboard',
      512,
      (ctx, s) => {
        ctx.fillStyle = '#1d2724';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = '#8b572a';
        ctx.lineWidth = 22;
        ctx.strokeRect(11, 11, s - 22, s - 22);
        ctx.fillStyle = '#fff5d6';
        ctx.font = 'bold 46px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText("YUM YUM'S", s / 2, 92);
        ctx.fillStyle = '#ff7db4';
        ctx.font = 'bold 30px sans-serif';
        ctx.fillText('★ ARTISAN BAKERY ★', s / 2, 138);
        ctx.strokeStyle = '#fff5d6';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(64, 162);
        ctx.lineTo(s - 64, 162);
        ctx.stroke();
        ctx.fillStyle = '#f5e8c8';
        ctx.font = '24px monospace';
        ctx.textAlign = 'left';
        ctx.fillText('• Galaxy Choc Cookies .. $4', 56, 224);
        ctx.fillText('• Velvet Star Cake ..... $28', 56, 276);
        ctx.fillText('• Crème Brûlée ......... $9', 56, 328);
        ctx.fillText('• Secret Sourdough ..... PRICELESS', 56, 380);
        ctx.fillStyle = '#6cf7e8';
        ctx.textAlign = 'center';
        ctx.font = 'italic 22px Georgia, serif';
        ctx.fillText('"Best in the Known Universe!"', s / 2, 448);
      },
      1,
      1
    );
  },

  alienSign(title: string, subtitle: string, accent = '#2cf4e6'): THREE.CanvasTexture {
    return makeCanvasTexture(
      `sign:${title}:${subtitle}`,
      512,
      (ctx, s) => {
        ctx.fillStyle = '#101223';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 14;
        ctx.strokeRect(16, 16, s - 32, s - 32);
        ctx.fillStyle = accent;
        ctx.fillRect(36, 48, s - 72, 14);
        ctx.fillStyle = '#fff6e5';
        ctx.font = 'bold 54px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(title, s / 2, 230);
        ctx.fillStyle = accent;
        ctx.font = 'bold 28px monospace';
        ctx.fillText(subtitle, s / 2, 315);
        // Alien glyph decoration
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(s / 2, 410, 34, 0, Math.PI * 2);
        ctx.stroke();
      },
      1,
      1
    );
  },
};
