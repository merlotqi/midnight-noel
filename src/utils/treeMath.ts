export type ThemeId = 'classic-gold' | 'nordic-aurora' | 'crimson-hearth';
export type TreeMode = 'tree' | 'galaxy';
export type CameraMode = 'orbit' | 'free' | 'cinematic' | 'top-down';

export interface CameraPreset {
  id: CameraMode;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  hint: string;
}

export const CAMERA_PRESETS: Record<CameraMode, CameraPreset> = {
  orbit: {
    id: 'orbit',
    label: 'Orbit',
    position: [0, 3.9, 15.2],
    target: [0, 3.8, 0],
    hint: 'Drag to Rotate · Right-Drag to Pan · Scroll to Zoom',
  },
  free: {
    id: 'free',
    label: 'Free Cam',
    position: [3.2, 3.2, 13.8],
    target: [0, 3.8, 0],
    hint: 'WASD / Arrows to Fly · Q/E Up & Down · Drag to Look',
  },
  cinematic: {
    id: 'cinematic',
    label: 'Cinematic',
    position: [12.5, 4.4, 10.5],
    target: [0, 4.0, 0],
    hint: 'Auto-sweeping camera · Switch to Orbit or Free Cam anytime',
  },
  'top-down': {
    id: 'top-down',
    label: 'Top-Down',
    position: [0.1, 21.5, 5.2],
    target: [0, 2.2, 0],
    hint: 'Aerial view · Scroll to Zoom · Drag to Rotate',
  },
};

export interface ThemePalette {
  id: ThemeId;
  label: string;
  swatchHex: string;
  accentHex: string;
  primary: [number, number, number]; // Main glowing ribbon & warm gold
  secondary: [number, number, number]; // Champagne white core highlights
  highlight: [number, number, number]; // Subtle secondary shimmer
  accent: [number, number, number]; // Subtle ember/ruby/frost glint
  auroraA: [number, number, number]; // Upper sky primary aurora curtain
  auroraB: [number, number, number]; // Upper sky secondary aurora tint
  starColor: string;
  lanternGlow: string;
  giftColor: string;
}

export const THEME_PALETTES: Record<ThemeId, ThemePalette> = {
  'classic-gold': {
    id: 'classic-gold',
    label: 'Classic Gold',
    swatchHex: '#fbbf24',
    accentHex: '#f59e0b',
    primary: [1.0, 0.82, 0.42], // Pure warm champagne gold
    secondary: [1.0, 0.96, 0.86], // Incandescent warm ivory
    highlight: [0.98, 0.72, 0.28], // Deep honey gold
    accent: [1.0, 0.9, 0.65], // Soft starlight gold
    auroraA: [0.16, 0.72, 0.56], // Subtle natural boreal emerald
    auroraB: [0.22, 0.44, 0.78], // Soft midnight slate-blue
    starColor: '#fff5d6',
    lanternGlow: '#fbbf24',
    giftColor: '#fcd34d',
  },
  'nordic-aurora': {
    id: 'nordic-aurora',
    label: 'Nordic Aurora',
    swatchHex: '#34d399',
    accentHex: '#38bdf8',
    primary: [0.58, 0.9, 1.0], // Crisp arctic ice-cyan
    secondary: [0.94, 0.99, 1.0], // Pure frost white
    highlight: [0.26, 0.85, 0.74], // Polar aurora mint
    accent: [0.64, 0.62, 1.0], // Soft arctic twilight violet
    auroraA: [0.18, 0.84, 0.8], // Bright arctic turquoise
    auroraB: [0.42, 0.36, 0.88], // Deep northern indigo
    starColor: '#e0f2fe',
    lanternGlow: '#7dd3fc',
    giftColor: '#bae6fd',
  },
  'crimson-hearth': {
    id: 'crimson-hearth',
    label: 'Crimson Hearth',
    swatchHex: '#f43f5e',
    accentHex: '#e11d48',
    primary: [1.0, 0.42, 0.44], // Warm ruby candle glow
    secondary: [1.0, 0.86, 0.58], // Fireside champagne gold
    highlight: [0.94, 0.24, 0.36], // Rich garnet crimson
    accent: [1.0, 0.68, 0.32], // Amber hearth ember
    auroraA: [0.78, 0.26, 0.4], // Soft solstice crimson
    auroraB: [0.85, 0.52, 0.24], // Warm dusk amber
    starColor: '#ffedd5',
    lanternGlow: '#fb923c',
    giftColor: '#fda4af',
  },
};

export interface TreeParticleBuffers {
  treePositions: Float32Array;
  galaxyPositions: Float32Array;
  introPositions: Float32Array;
  colorMixIndices: Float32Array; // 0: primary, 1: secondary, 2: highlight, 3: accent
  roles: Float32Array; // 0: main luminous spiral ribbon, 1: crisp diamond sparkles, 2: soft stardust halo
  sizes: Float32Array;
  phases: Float32Array;
  heights: Float32Array; // 0..1 normalized tree height
}

/** Deterministic PRNG (Mulberry32) so initial scene layout is reproducible and flicker-free */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TREE_BASE_Y = 0.68;
export const TREE_HEIGHT = 8.15;
export const TREE_MAX_RADIUS = 3.25;
export const SPIRAL_TURNS = 7.25;

/**
 * Evaluates a point along the iconic sweeping golden Christmas tree spiral curve
 * for normalized height t in [0..1]. Used for both the glowing light ribbon and particles.
 */
export function evaluateTreeSpiralPoint(
  t: number,
  angleOffset = 0
): { x: number; y: number; z: number; radius: number } {
  const clamped = Math.max(0, Math.min(1, t));
  // Graceful conical taper with subtle fuller lower bough sweep matching the reference silhouette
  const radius = Math.pow(1 - clamped, 1.06) * TREE_MAX_RADIUS + 0.04 * (1 - clamped);
  const angle = clamped * Math.PI * 2 * SPIRAL_TURNS + angleOffset;
  const y = TREE_BASE_Y + clamped * TREE_HEIGHT;
  return {
    x: Math.cos(angle) * radius,
    y,
    z: Math.sin(angle) * radius,
    radius,
  };
}

/**
 * Auto-scales tree and snow particle budgets based on viewport size and DPR
 * so both high-DPI desktops and mobile screens maintain silky 60fps performance.
 */
export function getOptimalParticleBudget(
  viewportWidth: number,
  pixelRatio: number
): { treeCount: number; snowCount: number } {
  const isCompact = viewportWidth < 640;
  const isMid = viewportWidth < 1024;
  if (isCompact) {
    return { treeCount: 5400, snowCount: 1100 };
  }
  if (isMid || pixelRatio > 1.75) {
    return { treeCount: 7200, snowCount: 1500 };
  }
  return { treeCount: 8600, snowCount: 1800 };
}

/**
 * Generates pure, refined golden spiral ribbon particles + diamond stardust sparkles
 * matching the clean, sculptural aesthetic of the reference image (no muddy noise).
 */
export function generateTreeParticles(count: number, seed = 20261225): TreeParticleBuffers {
  const rand = createSeededRandom(seed);
  const treePositions = new Float32Array(count * 3);
  const galaxyPositions = new Float32Array(count * 3);
  const introPositions = new Float32Array(count * 3);
  const colorMixIndices = new Float32Array(count);
  const roles = new Float32Array(count);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const heights = new Float32Array(count);

  const galaxyArms = 4;

  for (let i = 0; i < count; i++) {
    const idx3 = i * 3;
    const u = rand();
    // Slight weighting toward lower wider coils so ribbon density stays uniform visually
    const hNorm = 1 - Math.pow(1 - u, 0.76);
    const roll = rand();

    let x: number;
    let y: number;
    let z: number;
    let colorSlot: number;
    let role: number;
    let size: number;

    if (roll < 0.62) {
      // Layer 1: Primary Iconic Sweeping Golden Spiral Ribbon (tight dense stardust ribbon)
      role = 0;
      const pt = evaluateTreeSpiralPoint(hNorm, 0);
      // Very tight cross-section around the helical ribbon tube so the spiral reads effortlessly
      const tubeAngle = rand() * Math.PI * 2;
      const tubeSpread = Math.pow(rand(), 1.65) * (0.14 + (1 - hNorm) * 0.14);
      x = pt.x + Math.cos(tubeAngle) * tubeSpread;
      y = pt.y + Math.sin(tubeAngle) * tubeSpread * 0.62;
      z = pt.z + Math.sin(tubeAngle * 1.3 + pt.y) * tubeSpread;

      colorSlot = rand() < 0.56 ? 1 : 0; // Warm champagne core + rich gold edge
      size = 0.62 + rand() * 0.78;
    } else if (roll < 0.86) {
      // Layer 2: Delicate Scattered Diamond Fairy Sparkles drifting gracefully around the coils
      role = 1;
      const pt = evaluateTreeSpiralPoint(hNorm, rand() < 0.65 ? 0 : Math.PI);
      const scatterR = 0.12 + Math.pow(rand(), 0.9) * (0.48 + (1 - hNorm) * 0.65);
      const scatterA = rand() * Math.PI * 2;
      x = pt.x + Math.cos(scatterA) * scatterR;
      y = pt.y + (rand() - 0.5) * 0.58;
      z = pt.z + Math.sin(scatterA) * scatterR;

      const cRoll = rand();
      colorSlot = cRoll < 0.52 ? 1 : cRoll < 0.85 ? 0 : 2;
      size = 0.85 + Math.pow(rand(), 1.6) * 1.25;
    } else if (roll < 0.94) {
      // Layer 3: Soft Luminous Center Trunk Spire (visible slender golden trunk above the gifts)
      role = 2;
      const trunkH = rand() * 0.42;
      const trunkY = 0.25 + trunkH * TREE_HEIGHT;
      const trunkR = Math.pow(rand(), 1.4) * (0.18 * (1 - trunkH * 1.4) + 0.04);
      const a = rand() * Math.PI * 2;
      x = Math.cos(a) * trunkR;
      y = trunkY;
      z = Math.sin(a) * trunkR;
      colorSlot = rand() < 0.5 ? 1 : 0;
      size = 0.65 + rand() * 0.65;
    } else {
      // Layer 4: Subtle Secondary Echo Ribbon Dust (delicate airy magic around outer tree silhouette)
      role = 2;
      const pt = evaluateTreeSpiralPoint(hNorm, Math.PI);
      const halo = (rand() - 0.5) * 0.36;
      x = pt.x + halo;
      y = pt.y + (rand() - 0.5) * 0.24;
      z = pt.z + (rand() - 0.5) * 0.36;
      colorSlot = rand() < 0.7 ? 2 : 3;
      size = 0.5 + rand() * 0.55;
    }

    treePositions[idx3] = x;
    treePositions[idx3 + 1] = Math.max(0.18, y);
    treePositions[idx3 + 2] = z;

    // Galaxy mode: swirling tilted 3D logarithmic spiral cosmic vortex
    const armIndex = i % galaxyArms;
    const radialT = Math.pow(rand(), 0.76);
    const galaxyRadius = 0.42 + radialT * 7.8;
    const armBaseAngle = (armIndex / galaxyArms) * Math.PI * 2;
    const swirlAngle = armBaseAngle + galaxyRadius * 0.74 + (rand() - 0.5) * (0.4 + radialT * 0.38);
    const diskSpreadY = (rand() - 0.5) * (1.4 * (1 - radialT * 0.7) + 0.25);

    const gx0 = Math.cos(swirlAngle) * galaxyRadius;
    const gy0 = diskSpreadY;
    const gz0 = Math.sin(swirlAngle) * galaxyRadius;
    const tilt = 0.4;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);

    galaxyPositions[idx3] = gx0;
    galaxyPositions[idx3 + 1] = 4.3 + gy0 * cosT - gz0 * sinT;
    galaxyPositions[idx3 + 2] = gy0 * sinT + gz0 * cosT;

    // Entrance swirl-in initial nebula positions
    const introAngle = Math.atan2(z, x) + 4.4 + rand() * 2.4;
    const introRadius = 7.5 + rand() * 8.5;
    introPositions[idx3] = Math.cos(introAngle) * introRadius;
    introPositions[idx3 + 1] = TREE_BASE_Y + rand() * (TREE_HEIGHT + 3.0);
    introPositions[idx3 + 2] = Math.sin(introAngle) * introRadius;

    colorMixIndices[i] = colorSlot;
    roles[i] = role;
    sizes[i] = size;
    phases[i] = rand() * Math.PI * 2;
    heights[i] = hNorm;
  }

  return {
    treePositions,
    galaxyPositions,
    introPositions,
    colorMixIndices,
    roles,
    sizes,
    phases,
    heights,
  };
}

export interface SnowRepulsionResult {
  vx: number;
  vy: number;
  vz: number;
  repelled: boolean;
}

/**
 * Computes 3D repulsion velocity delta when the cursor magic wand sweeps near a snowflake.
 */
export function computeSnowRepulsion(
  flakeX: number,
  flakeY: number,
  flakeZ: number,
  cursorX: number,
  cursorY: number,
  cursorZ: number,
  radius: number,
  strength: number
): SnowRepulsionResult {
  const dx = flakeX - cursorX;
  const dy = flakeY - cursorY;
  const dz = flakeZ - cursorZ;
  const distSq = dx * dx + dy * dy + dz * dz;
  const rSq = radius * radius;

  if (distSq >= rSq || distSq < 1e-6) {
    return { vx: 0, vy: 0, vz: 0, repelled: false };
  }

  const dist = Math.sqrt(distSq);
  const falloff = (1 - dist / radius) * (1 - dist / radius);
  const impulse = falloff * strength;

  return {
    vx: (dx / dist) * impulse,
    vy: (dy / dist) * impulse * 0.65,
    vz: (dz / dist) * impulse,
    repelled: true,
  };
}

/**
 * Maps snow density [0..1] and wind [0..1] into active snowflake count and drift speeds.
 */
export function getSnowParameters(
  density: number,
  maxCount: number,
  wind = 0.35
): {
  activeCount: number;
  windStrength: number;
  fallSpeedMultiplier: number;
  label: string;
} {
  const clamped = Math.max(0, Math.min(1, density));
  const clampedWind = Math.max(0, Math.min(1, wind));
  const activeCount = Math.round(maxCount * (0.12 + clamped * 0.88));
  const windStrength = 0.14 + clampedWind * 2.25;
  const fallSpeedMultiplier = 0.55 + clamped * 1.05;

  let label = 'Gentle';
  if (clamped < 0.25) label = 'Flurry';
  else if (clamped < 0.6) label = 'Gentle';
  else if (clamped < 0.85) label = 'Squall';
  else label = 'Blizzard';

  return { activeCount, windStrength, fallSpeedMultiplier, label };
}
