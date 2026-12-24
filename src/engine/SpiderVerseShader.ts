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
 * Generates a stylized Spider-Verse HDR-feel Environment Map (PMREM)
 * so metallic surfaces (Damascus chef knife, copper torch, stainless sifter,
 * alien hull bulkheads, glass cases, cookie-sheet shields) catch crisp comic
 * cyan / magenta / warm-amber specular reflections instead of looking flat.
 */
export function createStylizedEnvMap(renderer: THREE.WebGLRenderer, warmMode = false): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(warmMode ? 0x2e1e2c : 0x12142b);

  const panels: { pos: [number, number, number]; scale: [number, number, number]; col: number }[] = warmMode
    ? [
        { pos: [0, 8, 0], scale: [14, 1, 14], col: 0xffe4b5 },
        { pos: [-8, 3, -4], scale: [1, 6, 10], col: 0xff9b54 },
        { pos: [8, 3, 4], scale: [1, 6, 10], col: 0x8be9ff },
        { pos: [0, -6, 0], scale: [14, 1, 14], col: 0x5c342e },
      ]
    : [
        { pos: [0, 9, 0], scale: [16, 1, 16], col: 0x3ef3ff },
        { pos: [-9, 3, -3], scale: [1, 7, 12], col: 0xff5da2 },
        { pos: [9, 3, 3], scale: [1, 7, 12], col: 0xffae2b },
        { pos: [0, 3, -9], scale: [12, 6, 1], col: 0x7b4dff },
        { pos: [0, -7, 0], scale: [16, 1, 16], col: 0x1b1738 },
      ];

  for (const p of panels) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(p.scale[0], p.scale[1], p.scale[2]),
      new THREE.MeshBasicMaterial({ color: p.col })
    );
    m.position.set(p.pos[0], p.pos[1], p.pos[2]);
    envScene.add(m);
  }

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

/**
 * Spider-Verse Stylized AAA Lighting Shader v2
 * - Full PBR multi-light + environment reflection support
 * - Smooth painterly cel bands with rich indigo/violet shadow bounce (never muddy crushed black!)
 * - Crisp screen-space rotated Ben-Day halftone dots in shadow midtone transitions
 * - Dual-tone Fresnel chromatic rim highlights for iconic Spider-Verse silhouettes
 */
export function createStylizedMaterial(opts: StylizedMaterialOptions = {}): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: opts.color ?? 0xffffff,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 1.0,
    roughness: opts.roughness ?? 0.58,
    metalness: opts.metalness ?? 0.12,
    map: opts.map ?? null,
    bumpMap: opts.bumpMap ?? null,
    bumpScale: opts.bumpScale ?? 0.045,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1.0,
    side: opts.side ?? THREE.FrontSide,
    flatShading: opts.flatShading ?? false,
    // Realistic PBR reflection balance: subtle on matte walls/wood, gleaming on true metals
    envMapIntensity: (opts.metalness ?? 0.12) > 0.45 ? 0.82 : 0.32,
  });

  const rimColor = new THREE.Color(opts.rimColor ?? 0x4ef6ff);
  const rimStrength = opts.rimStrength ?? 0.48;
  const halftoneStrength = opts.halftoneStrength ?? 0.24;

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
      // --- Spider-Verse AAA Painterly Cel-PBR + Ben-Day Halftone + Colored Shadow Bounce ---
      vec3 baseRgb = gl_FragColor.rgb;
      float luma = dot(baseRgb, vec3(0.299, 0.587, 0.114));

      // Gentle painterly quantization while preserving bright PBR speculars & bloom
      float clampedLuma = clamp(luma, 0.0, 1.0);
      float stepped = floor(clampedLuma * 5.0 + 0.35) / 5.0;
      float stylizedLuma = mix(clampedLuma, stepped, 0.36);
      float ratio = (luma > 0.004) ? (stylizedLuma / max(luma, 0.004)) : 1.0;
      vec3 celRgb = mix(baseRgb, baseRgb * clamp(ratio, 0.68, 1.32), 0.65);

      // Rich Spider-Verse colored shadow lift (subtle realistic bounce without washing out shadows)
      vec3 shadowBounce = vec3(0.045, 0.038, 0.095);
      float darkLift = smoothstep(0.18, 0.0, clampedLuma);
      celRgb = max(celRgb, mix(celRgb, celRgb + shadowBounce * 0.38, darkLift));

      // Screen-space angled Ben-Day Halftone Dots in shadow gradient band
      vec2 sc = gl_FragCoord.xy * 0.24;
      float ca = 0.8660254;
      float sa = 0.5;
      vec2 rotSc = vec2(sc.x * ca - sc.y * sa, sc.x * sa + sc.y * ca);
      vec2 cell = fract(rotSc) - 0.5;
      float dotDist = length(cell);
      float shadowBand = smoothstep(0.54, 0.18, clampedLuma) * smoothstep(0.02, 0.12, clampedLuma);
      float dotRadius = mix(0.10, 0.38, shadowBand);
      float halftone = smoothstep(dotRadius, dotRadius - 0.09, dotDist);

      vec3 inkTint = vec3(0.07, 0.05, 0.17);
      celRgb = mix(celRgb, mix(celRgb * 0.68, inkTint, 0.4), halftone * shadowBand * uHalftoneStrength);

      // Crisp Fresnel Chromatic Rim Light
      vec3 viewDir = normalize(vViewPosition);
      float fresnel = pow(1.0 - max(dot(normalize(normal), viewDir), 0.0), 2.5);
      float rimBand = smoothstep(0.28, 0.68, fresnel);
      float rimVis = mix(0.55, 1.0, smoothstep(0.02, 0.30, clampedLuma));
      celRgb += uRimColor * rimBand * uRimStrength * rimVis;

      gl_FragColor.rgb = celRgb;
      #include <dithering_fragment>
      `
    );
  };

  mat.customProgramCacheKey = () =>
    `spiderverse-v2-${opts.flatShading ? 'flat' : 'smooth'}-${opts.transparent ? 'tr' : 'op'}`;

  return mat;
}

/**
 * Adds a sleek inverted-hull comic ink outline mesh as a child of a stylized prop/character.
 */
export function addInkOutline(
  mesh: THREE.Mesh,
  thickness = 1.032,
  color: THREE.ColorRepresentation = 0x090714
): THREE.Mesh {
  const outlineMat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  });
  const outline = new THREE.Mesh(mesh.geometry, outlineMat);
  outline.scale.setScalar(thickness);
  outline.raycast = () => {};
  mesh.add(outline);
  return outline;
}

// --- High-Craft Procedural Canvas Textures + Matching Bump Maps ---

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
        // Subtle bevel sheen per tile
        const grad = ctx.createLinearGradient(0, 0, half, half);
        grad.addColorStop(0, 'rgba(255,255,255,0.22)');
        grad.addColorStop(1, 'rgba(0,0,0,0.12)');
        for (const [x, y] of [
          [0, 0],
          [half, 0],
          [0, half],
          [half, half],
        ]) {
          ctx.save();
          ctx.translate(x, y);
          ctx.fillStyle = grad;
          ctx.fillRect(6, 6, half - 12, half - 12);
          ctx.strokeStyle = '#33222b';
          ctx.lineWidth = 7;
          ctx.strokeRect(3, 3, half - 6, half - 6);
          ctx.restore();
        }
        // Flour dust speckles
        ctx.fillStyle = 'rgba(255, 250, 238, 0.24)';
        for (let i = 0; i < 110; i++) {
          ctx.beginPath();
          ctx.arc((i * 73) % s, (i * 137) % s, (i % 4) + 1.2, 0, Math.PI * 2);
          ctx.fill();
        }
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
          ctx.strokeStyle = '#4a2b17';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(s, y);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(72, 38, 16, 0.22)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 45; i++) {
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
      'brickWall2',
      512,
      (ctx, s) => {
        ctx.fillStyle = '#5c3b36';
        ctx.fillRect(0, 0, s, s);
        const rows = 8;
        const cols = 4;
        const bh = s / rows;
        const bw = s / cols;
        const shades = ['#b85342', '#cc624d', '#a24637', '#c25a46'];
        for (let r = 0; r < rows; r++) {
          const offset = (r % 2) * (bw / 2);
          for (let c = -1; c <= cols; c++) {
            const x = c * bw + offset + 4;
            const y = r * bh + 4;
            ctx.fillStyle = shades[(r * 3 + c + 4) % shades.length];
            ctx.fillRect(x, y, bw - 8, bh - 8);
            ctx.fillStyle = 'rgba(255,235,200,0.12)';
            ctx.fillRect(x, y, bw - 8, 8);
            ctx.strokeStyle = '#2a1518';
            ctx.lineWidth = 3;
            ctx.strokeRect(x, y, bw - 8, bh - 8);
          }
        }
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
        // Grounded warm vintage Parisian bakery wallpaper
        ctx.fillStyle = '#c0a278';
        for (let x = 0; x < s; x += 64) {
          ctx.fillRect(x, 0, 28, s);
        }
        ctx.strokeStyle = 'rgba(130, 56, 46, 0.28)';
        ctx.lineWidth = 2;
        for (let x = 32; x < s; x += 64) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, s);
          ctx.stroke();
        }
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
        // Beveled sci-fi bulkhead armor plates
        const drawPlate = (x: number, y: number, w: number, h: number) => {
          const g = ctx.createLinearGradient(x, y, x, y + h);
          g.addColorStop(0, '#3a4270');
          g.addColorStop(0.5, '#2b3057');
          g.addColorStop(1, '#202442');
          ctx.fillStyle = g;
          ctx.fillRect(x, y, w, h);
          ctx.strokeStyle = '#6270ab';
          ctx.lineWidth = 3;
          ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
          ctx.strokeStyle = '#0a0918';
          ctx.lineWidth = 7;
          ctx.strokeRect(x, y, w, h);
        };
        drawPlate(14, 14, s - 28, s * 0.45);
        drawPlate(14, s * 0.52, s * 0.46, s * 0.44);
        drawPlate(s * 0.52, s * 0.52, s * 0.44, s * 0.44);

        // Ribbed industrial vents
        ctx.fillStyle = '#14172e';
        for (let i = 0; i < 6; i++) {
          ctx.fillRect(42 + i * 26, 52, 14, 96);
        }
        // Glowing cyan telemetry conduit + amber warning badge
        ctx.fillStyle = '#2cf4e6';
        ctx.fillRect(28, s * 0.46 - 16, s - 56, 8);
        ctx.fillStyle = '#ffae2b';
        ctx.fillRect(s - 120, 48, 74, 24);
        ctx.fillStyle = '#0a0918';
        ctx.fillRect(s - 110, 54, 54, 12);

        // Bolts & comic halftone scratches
        ctx.fillStyle = '#7e8bc4';
        for (const [bx, by] of [
          [28, 28],
          [s - 28, 28],
          [28, s - 28],
          [s - 28, s - 28],
          [s * 0.5 - 22, s - 28],
          [s * 0.5 + 22, s - 28],
        ]) {
          ctx.beginPath();
          ctx.arc(bx, by, 6, 0, Math.PI * 2);
          ctx.fill();
        }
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
        ctx.fillStyle = '#d0d0d0';
        ctx.fillRect(8, 8, s - 16, s * 0.45);
        ctx.fillRect(8, s * 0.52, s * 0.46, s * 0.44);
        ctx.fillRect(s * 0.52, s * 0.52, s * 0.44, s * 0.44);
        ctx.strokeStyle = '#151515';
        ctx.lineWidth = 6;
        ctx.strokeRect(8, 8, s - 16, s * 0.45);
        ctx.strokeRect(8, s * 0.52, s * 0.46, s * 0.44);
        ctx.strokeRect(s * 0.52, s * 0.52, s * 0.44, s * 0.44);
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
        ctx.strokeStyle = '#090917';
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, s - 10, s - 10);
        // Deck steel grating diamond/tread ribs
        ctx.fillStyle = '#2f365e';
        for (let y = 30; y < s - 30; y += 44) {
          for (let x = 30; x < s - 30; x += 64) {
            ctx.fillRect(x, y, 44, 16);
            ctx.fillStyle = '#495285';
            ctx.fillRect(x, y, 44, 4);
            ctx.fillStyle = '#2f365e';
          }
        }
        // Bright cyan floor guide conduit
        ctx.strokeStyle = 'rgba(44, 244, 230, 0.52)';
        ctx.lineWidth = 5;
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
      // Swirling storm bands + Great Pink Swirl!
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
      'bakeryChalkboard',
      512,
      (ctx, s) => {
        ctx.fillStyle = '#1d2b26';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = '#996030';
        ctx.lineWidth = 22;
        ctx.strokeRect(11, 11, s - 22, s - 22);
        ctx.fillStyle = '#fff5d6';
        ctx.font = 'bold 48px Georgia, serif';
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
      `sign2:${title}:${subtitle}`,
      512,
      (ctx, s) => {
        ctx.fillStyle = '#12152b';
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
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(s / 2, 410, 34, 0, Math.PI * 2);
        ctx.stroke();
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
        // Waveform + culinary schematic bars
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
