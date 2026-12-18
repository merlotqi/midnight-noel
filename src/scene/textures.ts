import * as THREE from 'three';

/**
 * Generates a soft organic bokeh glow texture for particles, halos, and inner lights.
 */
export function createRadialGlowTexture(size = 128, power = 2.8): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - half) / half;
      const dy = (y + 0.5 - half) / half;
      const d = Math.min(1, Math.sqrt(dx * dx + dy * dy));
      const outerBloom = Math.pow(1 - d, power) * 0.52;
      const core = Math.pow(Math.max(0, 1 - d * 2.5), 2.4) * 0.92;
      const alpha = Math.min(1, outerBloom + core);
      const idx = (y * size + x) * 4;
      img.data[idx] = 255;
      img.data[idx + 1] = 255;
      img.data[idx + 2] = 255;
      img.data[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a 2-tile horizontal snowflake atlas:
 * - Left tile (u: 0..0.5): Delicate 6-point crystalline snowflake with fern-like dendrites
 * - Right tile (u: 0.5..1.0): Soft circular depth-of-field bokeh glow
 */
export function createSnowflakeAtlasTexture(tileSize = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = tileSize * 2;
  canvas.height = tileSize;
  const ctx = canvas.getContext('2d')!;

  // --- Tile 0: Delicate 6-point crystalline snowflake ---
  const cx = tileSize * 0.5;
  const cy = tileSize * 0.5;
  const maxR = tileSize * 0.42;

  // Soft icy aura behind crystal
  const crystalAura = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxR * 1.05);
  crystalAura.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  crystalAura.addColorStop(0.45, 'rgba(215, 238, 255, 0.16)');
  crystalAura.addColorStop(1, 'rgba(215, 238, 255, 0.0)');
  ctx.fillStyle = crystalAura;
  ctx.fillRect(0, 0, tileSize, tileSize);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(205, 235, 255, 0.85)';
  ctx.shadowBlur = 4;

  for (let arm = 0; arm < 6; arm++) {
    ctx.save();
    ctx.rotate((arm * Math.PI) / 3);

    // Main crystalline spine
    ctx.lineWidth = Math.max(1.4, tileSize * 0.02);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -maxR);
    ctx.stroke();

    // Two tiers of delicate fern dendrites
    const branches = [
      { dist: 0.42, len: 0.24, width: 0.014 },
      { dist: 0.68, len: 0.2, width: 0.012 },
      { dist: 0.84, len: 0.11, width: 0.01 },
    ];
    for (const b of branches) {
      const y = -maxR * b.dist;
      const len = maxR * b.len;
      ctx.lineWidth = Math.max(1.0, tileSize * b.width);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(-len * 0.72, y - len * 0.68);
      ctx.moveTo(0, y);
      ctx.lineTo(len * 0.72, y - len * 0.68);
      ctx.stroke();
    }

    ctx.restore();
  }

  // Tiny hexagonal crystal center
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.beginPath();
  ctx.arc(0, 0, tileSize * 0.045, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // --- Tile 1: Soft circular Depth-of-Field Bokeh Disc ---
  const bx = tileSize * 1.5;
  const by = tileSize * 0.5;
  const bRad = tileSize * 0.46;

  const bokeh = ctx.createRadialGradient(bx, by, 0, bx, by, bRad);
  bokeh.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  bokeh.addColorStop(0.32, 'rgba(240, 248, 255, 0.62)');
  bokeh.addColorStop(0.68, 'rgba(205, 232, 255, 0.22)');
  bokeh.addColorStop(0.88, 'rgba(186, 230, 253, 0.06)');
  bokeh.addColorStop(1, 'rgba(186, 230, 253, 0.0)');
  ctx.fillStyle = bokeh;
  ctx.beginPath();
  ctx.arc(bx, by, bRad, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an Apple-keynote-grade optical starburst & anamorphic lens flare texture
 * for the crystalline tree-topper star.
 */
export function createStarFlareTexture(size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  // Tight, clean incandescent golden core corona (zero wide light-pollution wash, zero circle ring)
  const corona = ctx.createRadialGradient(c, c, 0, c, c, c * 0.72);
  corona.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  corona.addColorStop(0.08, 'rgba(255, 250, 228, 0.92)');
  corona.addColorStop(0.22, 'rgba(253, 218, 120, 0.36)');
  corona.addColorStop(0.45, 'rgba(245, 178, 52, 0.08)');
  corona.addColorStop(1.0, 'rgba(245, 158, 11, 0.0)');
  ctx.fillStyle = corona;
  ctx.fillRect(0, 0, size, size);

  // Crisp tapered diamond optical diffraction spikes
  const drawRay = (angle: number, length: number, thickness: number, alpha: number) => {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(angle);
    const grad = ctx.createLinearGradient(-length, 0, length, 0);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(0.35, `rgba(255, 238, 185, ${alpha * 0.2})`);
    grad.addColorStop(0.47, `rgba(255, 252, 236, ${alpha * 0.82})`);
    grad.addColorStop(0.5, `rgba(255, 255, 255, ${alpha})`);
    grad.addColorStop(0.53, `rgba(255, 252, 236, ${alpha * 0.82})`);
    grad.addColorStop(0.65, `rgba(255, 238, 185, ${alpha * 0.2})`);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-length, 0);
    ctx.quadraticCurveTo(0, -thickness, length, 0);
    ctx.quadraticCurveTo(0, thickness, -length, 0);
    ctx.fill();
    ctx.restore();
  };

  // Razor-crisp 8-point star diffraction spikes matching the reference Bethlehem star
  drawRay(0, c * 0.95, size * 0.015, 0.98);
  drawRay(Math.PI / 2, c * 0.98, size * 0.015, 0.98);
  drawRay(Math.PI / 4, c * 0.62, size * 0.011, 0.72);
  drawRay(-Math.PI / 4, c * 0.62, size * 0.011, 0.72);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates tileable procedural crystalline ice ripple normal, bump, and roughness textures
 * for the glossy dark frozen lake.
 */
export function createFrozenIceTextures(maxAnisotropy: number): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const size = 512;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Dark mirror-like frozen lake baseline (~0.14 roughness)
  rCtx.fillStyle = '#222222';
  rCtx.fillRect(0, 0, size, size);

  let s = 918273;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // Subtle frozen wind ripples & frost clouds
  for (let i = 0; i < 85; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 26 + rand() * 88;
    const ry = 10 + rand() * 34;
    const frost = 68 + Math.floor(rand() * 72);

    rCtx.save();
    rCtx.translate(x, y);
    rCtx.rotate(rand() * Math.PI);
    const gR = rCtx.createRadialGradient(0, 0, 2, 0, 0, rx);
    gR.addColorStop(0, `rgba(${frost}, ${frost}, ${frost}, 0.24)`);
    gR.addColorStop(1, 'rgba(34, 34, 34, 0)');
    rCtx.fillStyle = gR;
    rCtx.scale(1, ry / rx);
    rCtx.beginPath();
    rCtx.arc(0, 0, rx, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();

    bCtx.save();
    bCtx.translate(x, y);
    bCtx.rotate(rand() * Math.PI);
    const gB = bCtx.createRadialGradient(0, 0, 2, 0, 0, rx);
    gB.addColorStop(0, 'rgba(162, 162, 162, 0.22)');
    gB.addColorStop(1, 'rgba(128, 128, 128, 0)');
    bCtx.fillStyle = gB;
    bCtx.scale(1, ry / rx);
    bCtx.beginPath();
    bCtx.arc(0, 0, rx, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.restore();
  }

  // Hairline natural crystalline ice stress fractures
  bCtx.strokeStyle = 'rgba(220, 220, 220, 0.22)';
  rCtx.strokeStyle = 'rgba(180, 180, 180, 0.2)';
  for (let i = 0; i < 38; i++) {
    let x = rand() * size;
    let y = rand() * size;
    let angle = rand() * Math.PI * 2;
    const segments = 4 + Math.floor(rand() * 6);
    bCtx.lineWidth = 0.55 + rand() * 0.9;
    rCtx.lineWidth = 0.75 + rand() * 1.1;
    bCtx.beginPath();
    rCtx.beginPath();
    bCtx.moveTo(x, y);
    rCtx.moveTo(x, y);
    for (let seg = 0; seg < segments; seg++) {
      angle += (rand() - 0.5) * 0.65;
      const len = 18 + rand() * 42;
      x += Math.cos(angle) * len;
      y += Math.sin(angle) * len;
      bCtx.lineTo(x, y);
      rCtx.lineTo(x, y);
    }
    bCtx.stroke();
    rCtx.stroke();
  }

  // Derive a clean tangent-space normal map from the bump heightfield
  const bumpImg = bCtx.getImageData(0, 0, size, size);
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d')!;
  const normImg = nCtx.createImageData(size, size);
  const strength = 2.4;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const hL = bumpImg.data[(y * size + xm) * 4] / 255;
      const hR = bumpImg.data[(y * size + xp) * 4] / 255;
      const hU = bumpImg.data[(ym * size + x) * 4] / 255;
      const hD = bumpImg.data[(yp * size + x) * 4] / 255;

      const nx = (hL - hR) * strength;
      const ny = (hU - hD) * strength;
      const nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);

      const idx = (y * size + x) * 4;
      normImg.data[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      normImg.data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      normImg.data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      normImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(normImg, 0, 0);

  const configure = (canvasEl: HTMLCanvasElement) => {
    const tex = new THREE.CanvasTexture(canvasEl);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    tex.anisotropy = maxAnisotropy;
    return tex;
  };

  return {
    bumpMap: configure(bumpCanvas),
    roughnessMap: configure(roughCanvas),
    normalMap: configure(normalCanvas),
  };
}
