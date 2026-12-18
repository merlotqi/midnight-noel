import * as THREE from 'three';

/**
 * Generates a soft radial glow texture for particles, bokeh snowflakes, and halos.
 */
export function createRadialGlowTexture(size = 128, power = 3.2): THREE.CanvasTexture {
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
      const halo = Math.pow(1 - d, power) * 0.58;
      const crispCore = Math.pow(Math.max(0, 1 - d * 2.8), 2.6) * 0.85;
      const alpha = Math.min(1, halo + crispCore);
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
 * Generates a delicate 4-point starburst flare texture for the tree topper star & sparkles.
 */
export function createStarFlareTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  // Soft outer radial halo
  const halo = ctx.createRadialGradient(c, c, 0, c, c, c);
  halo.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  halo.addColorStop(0.14, 'rgba(255, 248, 220, 0.85)');
  halo.addColorStop(0.38, 'rgba(251, 191, 36, 0.24)');
  halo.addColorStop(1, 'rgba(251, 191, 36, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Subtle crossed optical diffraction spikes
  const drawSpike = (angle: number, length: number, width: number, alpha: number) => {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(angle);
    const grad = ctx.createLinearGradient(-length, 0, length, 0);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(0.45, `rgba(255, 250, 232, ${alpha * 0.55})`);
    grad.addColorStop(0.5, `rgba(255, 255, 255, ${alpha})`);
    grad.addColorStop(0.55, `rgba(255, 250, 232, ${alpha * 0.55})`);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-length, -width / 2, length * 2, width);
    ctx.restore();
  };

  drawSpike(0, c * 0.96, 3.2, 0.92);
  drawSpike(Math.PI / 2, c * 0.96, 3.2, 0.92);
  drawSpike(Math.PI / 4, c * 0.62, 2.0, 0.45);
  drawSpike(-Math.PI / 4, c * 0.62, 2.0, 0.45);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates tileable procedural crystalline ice roughness & bump textures for the frozen lake.
 */
export function createFrozenIceTextures(maxAnisotropy: number): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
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

  // Base smooth dark ice
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#2d2d2d'; // Very glossy dark ice baseline (~0.18 roughness)
  rCtx.fillRect(0, 0, size, size);

  // Deterministic pseudo-random patches of wind-swept frost and fine ice skate / freeze veins
  let s = 918273;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // Soft wind-blown snow drifts / frost clouds on ice
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 24 + rand() * 88;
    const gR = rCtx.createRadialGradient(x, y, 2, x, y, rad);
    const frostIntensity = 95 + Math.floor(rand() * 75);
    gR.addColorStop(0, `rgba(${frostIntensity}, ${frostIntensity}, ${frostIntensity}, 0.28)`);
    gR.addColorStop(1, 'rgba(40, 40, 40, 0)');
    rCtx.fillStyle = gR;
    rCtx.beginPath();
    rCtx.arc(x, y, rad, 0, Math.PI * 2);
    rCtx.fill();

    const gB = bCtx.createRadialGradient(x, y, 2, x, y, rad);
    gB.addColorStop(0, 'rgba(170, 170, 170, 0.22)');
    gB.addColorStop(1, 'rgba(120, 120, 120, 0)');
    bCtx.fillStyle = gB;
    bCtx.beginPath();
    bCtx.arc(x, y, rad, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Subtle natural ice fracture veins
  bCtx.strokeStyle = 'rgba(215, 215, 215, 0.26)';
  rCtx.strokeStyle = 'rgba(195, 195, 195, 0.24)';
  for (let i = 0; i < 34; i++) {
    let x = rand() * size;
    let y = rand() * size;
    let angle = rand() * Math.PI * 2;
    const segments = 4 + Math.floor(rand() * 6);
    bCtx.lineWidth = 0.6 + rand() * 1.1;
    rCtx.lineWidth = 0.8 + rand() * 1.4;
    bCtx.beginPath();
    rCtx.beginPath();
    bCtx.moveTo(x, y);
    rCtx.moveTo(x, y);
    for (let seg = 0; seg < segments; seg++) {
      angle += (rand() - 0.5) * 0.7;
      const len = 18 + rand() * 44;
      x += Math.cos(angle) * len;
      y += Math.sin(angle) * len;
      bCtx.lineTo(x, y);
      rCtx.lineTo(x, y);
    }
    bCtx.stroke();
    rCtx.stroke();
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(7, 7);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(7, 7);
  roughnessMap.anisotropy = maxAnisotropy;

  return { bumpMap, roughnessMap };
}
