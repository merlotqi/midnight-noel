export type ThemeId = 'classic-gold' | 'nordic-aurora' | 'crimson-hearth';
export type TreeMode = 'tree' | 'galaxy';

export interface ThemePalette {
  id: ThemeId;
  label: string;
  swatchHex: string;
  accentHex: string;
  primary: [number, number, number]; // Normalized RGB 0-1
  secondary: [number, number, number];
  highlight: [number, number, number];
  accent: [number, number, number];
  auroraA: [number, number, number];
  auroraB: [number, number, number];
  starColor: string;
  lanternGlow: string;
}

export const THEME_PALETTES: Record<ThemeId, ThemePalette> = {
  'classic-gold': {
    id: 'classic-gold',
    label: 'Classic Gold',
    swatchHex: '#fbbf24',
    accentHex: '#f59e0b',
    primary: [0.99, 0.78, 0.25], // Warm gold
    secondary: [1.0, 0.96, 0.85], // Candlelight warm white
    highlight: [0.18, 0.72, 0.48], // Deep pine emerald
    accent: [0.89, 0.16, 0.31], // Subtle ruby
    auroraA: [0.12, 0.78, 0.62], // Soft emerald-teal aurora
    auroraB: [0.22, 0.56, 0.88], // Midnight glacial blue
    starColor: '#fde68a',
    lanternGlow: '#fbbf24',
  },
  'nordic-aurora': {
    id: 'nordic-aurora',
    label: 'Nordic Aurora',
    swatchHex: '#7dd3fc',
    accentHex: '#38bdf8',
    primary: [0.58, 0.88, 1.0], // Frosty cyan
    secondary: [0.94, 0.98, 1.0], // Ice crystal white
    highlight: [0.26, 0.78, 0.82], // Glacial turquoise
    accent: [0.58, 0.55, 0.98], // Soft arctic twilight indigo
    auroraA: [0.24, 0.86, 0.95], // Bright northern cyan
    auroraB: [0.46, 0.42, 0.95], // Polar violet-blue
    starColor: '#e0f2fe',
    lanternGlow: '#7dd3fc',
  },
  'crimson-hearth': {
    id: 'crimson-hearth',
    label: 'Crimson Hearth',
    swatchHex: '#f43f5e',
    accentHex: '#e11d48',
    primary: [0.94, 0.24, 0.34], // Warm ruby crimson
    secondary: [1.0, 0.76, 0.34], // Hearth amber
    highlight: [1.0, 0.93, 0.82], // Soft ivory flame
    accent: [0.88, 0.44, 0.16], // Copper ember
    auroraA: [0.88, 0.24, 0.38], // Solstice crimson glow
    auroraB: [0.96, 0.62, 0.22], // Amber twilight
    starColor: '#fed7aa',
    lanternGlow: '#fb923c',
  },
};

export interface TreeParticleBuffers {
  treePositions: Float32Array;
  galaxyPositions: Float32Array;
  introPositions: Float32Array;
  colorMixIndices: Float32Array; // 0: primary, 1: secondary, 2: highlight, 3: accent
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

export const TREE_BASE_Y = 0.45;
export const TREE_HEIGHT = 8.1;
export const TREE_MAX_RADIUS = 3.15;

/**
 * Generates coordinates for the spiraling Christmas tree, cosmic galaxy vortex,
 * and dark swirling entrance state.
 */
export function generateTreeParticles(count: number, seed = 20261225): TreeParticleBuffers {
  const rand = createSeededRandom(seed);
  const treePositions = new Float32Array(count * 3);
  const galaxyPositions = new Float32Array(count * 3);
  const introPositions = new Float32Array(count * 3);
  const colorMixIndices = new Float32Array(count);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const heights = new Float32Array(count);

  const spiralTurns = 8.5;
  const galaxyArms = 4;

  for (let i = 0; i < count; i++) {
    const idx3 = i * 3;
    const u = rand();

    // Bias slightly toward lower broader boughs so density looks visually uniform
    const hNorm = 1 - Math.pow(1 - u, 0.72);
    const y = TREE_BASE_Y + hNorm * TREE_HEIGHT;

    // Tiered evergreen branch scallop profile
    const tierWave = Math.sin(hNorm * Math.PI * 10) * 0.14 * (1 - hNorm * 0.7);
    const coneRadius = Math.max(0.06, (1 - hNorm) * TREE_MAX_RADIUS * (1 + tierWave));

    // Classify particle role: 46% glowing garland spirals, 38% pine bough silhouette, 16% inner warm core
    const role = rand();
    let r: number;
    let theta: number;
    let colorSlot: number;
    let size: number;

    if (role < 0.46) {
      // Main dual-ribbon spiral garlands
      const ribbon = i % 2 === 0 ? 0 : Math.PI;
      theta = hNorm * Math.PI * 2 * spiralTurns + ribbon + (rand() - 0.5) * 0.34;
      r = coneRadius * (0.94 + (rand() - 0.5) * 0.14);
      colorSlot = rand() < 0.65 ? 0 : 1; // Primary gold / warm white
      size = 1.0 + rand() * 1.15;
    } else if (role < 0.84) {
      // Evergreen foliage & jewel accents across boughs
      theta = rand() * Math.PI * 2;
      r = coneRadius * (0.55 + Math.pow(rand(), 0.55) * 0.48);
      const jewelRoll = rand();
      if (jewelRoll < 0.55) {
        colorSlot = 2; // Emerald/highlight foliage shimmer
        size = 0.72 + rand() * 0.85;
      } else if (jewelRoll < 0.82) {
        colorSlot = 0; // Warm twinkle
        size = 0.85 + rand() * 0.9;
      } else {
        colorSlot = 3; // Subtle ruby / accent bauble glow
        size = 1.35 + rand() * 1.05;
      }
    } else {
      // Radiant warm interior trunk/core aura
      theta = rand() * Math.PI * 2;
      r = coneRadius * (0.1 + rand() * 0.42);
      colorSlot = rand() < 0.5 ? 1 : 0;
      size = 0.7 + rand() * 0.75;
    }

    // Gentle bough droop at outer tips
    const droop = (r / TREE_MAX_RADIUS) * 0.22;
    treePositions[idx3] = Math.cos(theta) * r;
    treePositions[idx3 + 1] = Math.max(TREE_BASE_Y * 0.6, y - droop);
    treePositions[idx3 + 2] = Math.sin(theta) * r;

    // Galaxy mode: swirling tilted 3D cosmic Christmas vortex
    const armIndex = i % galaxyArms;
    const radialT = Math.pow(rand(), 0.75);
    const galaxyRadius = 0.45 + radialT * 7.6;
    const armBaseAngle = (armIndex / galaxyArms) * Math.PI * 2;
    const swirlAngle = armBaseAngle + galaxyRadius * 0.68 + (rand() - 0.5) * (0.52 + radialT * 0.45);
    const diskSpreadY = (rand() - 0.5) * (1.75 * (1 - radialT * 0.65) + 0.35);

    // Tilt galaxy plane dramatically (~24 degrees) for cinematic depth
    const gx0 = Math.cos(swirlAngle) * galaxyRadius;
    const gy0 = diskSpreadY;
    const gz0 = Math.sin(swirlAngle) * galaxyRadius;
    const tilt = 0.42;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);

    galaxyPositions[idx3] = gx0;
    galaxyPositions[idx3 + 1] = 4.5 + gy0 * cosT - gz0 * sinT;
    galaxyPositions[idx3 + 2] = gy0 * sinT + gz0 * cosT;

    // Entrance swirl-in initial dark nebula positions
    const introAngle = theta + 4.2 + rand() * 2.5;
    const introRadius = 7.5 + rand() * 8.5;
    introPositions[idx3] = Math.cos(introAngle) * introRadius;
    introPositions[idx3 + 1] = TREE_BASE_Y + rand() * (TREE_HEIGHT + 3.5);
    introPositions[idx3 + 2] = Math.sin(introAngle) * introRadius;

    colorMixIndices[i] = colorSlot;
    sizes[i] = size;
    phases[i] = rand() * Math.PI * 2;
    heights[i] = hNorm;
  }

  return {
    treePositions,
    galaxyPositions,
    introPositions,
    colorMixIndices,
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
 * Maps snow density slider value [0..1] into active snowflake count and wind speed.
 */
export function getSnowParameters(density: number, maxCount: number): {
  activeCount: number;
  windStrength: number;
  fallSpeedMultiplier: number;
  label: string;
} {
  const clamped = Math.max(0, Math.min(1, density));
  const activeCount = Math.round(maxCount * (0.14 + clamped * 0.86));
  const windStrength = 0.25 + clamped * 1.9;
  const fallSpeedMultiplier = 0.65 + clamped * 1.15;

  let label = 'Gentle Snow';
  if (clamped < 0.25) label = 'Light Flurry';
  else if (clamped < 0.6) label = 'Gentle Snow';
  else if (clamped < 0.85) label = 'Winter Squall';
  else label = 'Blizzard';

  return { activeCount, windStrength, fallSpeedMultiplier, label };
}
