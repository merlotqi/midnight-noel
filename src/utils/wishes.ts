export interface WishLanternData {
  id: string;
  text: string;
  author?: string;
  createdAt: number;
  /** Starting orbital angle around the tree (radians) */
  angle: number;
  /** Orbit radius from tree center */
  radius: number;
  /** Current altitude (world Y) */
  initialY: number;
  /** Vertical ascent speed (units/sec) */
  riseSpeed: number;
  /** Unique phase for gentle lantern sway */
  swayPhase: number;
  /** Whether this was just launched by the user so it starts from the tree base */
  isFreshLaunch?: boolean;
}

export const MAX_WISH_LENGTH = 140;
export const WISH_STORAGE_KEY = 'midnight-noel-wishes-v1';

export const SEED_WISHES: WishLanternData[] = [
  {
    id: 'seed-1',
    text: 'May warm candlelight find every quiet window this winter.',
    author: 'Clara',
    createdAt: 1766000000000,
    angle: 0.45,
    radius: 4.3,
    initialY: 3.4,
    riseSpeed: 0.16,
    swayPhase: 0.2,
  },
  {
    id: 'seed-2',
    text: 'Health, laughter, and unhurried mornings with the people we love.',
    author: 'Julian',
    createdAt: 1766000100000,
    angle: 1.92,
    radius: 5.1,
    initialY: 5.2,
    riseSpeed: 0.14,
    swayPhase: 1.7,
  },
  {
    id: 'seed-3',
    text: 'Courage to begin the chapter I have been dreaming about all year.',
    author: 'Elena',
    createdAt: 1766000200000,
    angle: 3.35,
    radius: 4.6,
    initialY: 6.5,
    riseSpeed: 0.15,
    swayPhase: 3.1,
  },
  {
    id: 'seed-4',
    text: 'Safe travels home across snowy skies and a peaceful new year.',
    author: 'Soren',
    createdAt: 1766000300000,
    angle: 4.78,
    radius: 5.4,
    initialY: 4.1,
    riseSpeed: 0.13,
    swayPhase: 4.5,
  },
  {
    id: 'seed-5',
    text: 'Wonder in small moments, kindness without hesitation.',
    author: 'Maya',
    createdAt: 1766000400000,
    angle: 5.65,
    radius: 4.1,
    initialY: 7.4,
    riseSpeed: 0.15,
    swayPhase: 5.4,
  },
];

export interface WishValidationResult {
  valid: boolean;
  sanitized: string;
  error?: string;
}

export function validateWishText(raw: string): WishValidationResult {
  const sanitized = raw.replace(/\s+/g, ' ').trim();
  if (!sanitized) {
    return {
      valid: false,
      sanitized: '',
      error: 'Write a short Christmas wish before releasing your lantern.',
    };
  }
  if (sanitized.length > MAX_WISH_LENGTH) {
    return {
      valid: false,
      sanitized: sanitized.slice(0, MAX_WISH_LENGTH),
      error: `Keep your wish under ${MAX_WISH_LENGTH} characters.`,
    };
  }
  return { valid: true, sanitized };
}

export function createUserWish(text: string, existingCount: number, now = Date.now()): WishLanternData {
  // Spread newly launched lanterns around the foreground hemisphere so they rise visibly in view
  const angleOffset = ((existingCount * 1.15) % 2.2) - 1.1; // centered near +Z foreground
  const angle = Math.PI * 0.5 + angleOffset;
  return {
    id: `wish-${now}-${existingCount}`,
    text,
    author: 'Your Wish',
    createdAt: now,
    angle,
    radius: 2.9 + (existingCount % 3) * 0.48,
    initialY: 0.9,
    riseSpeed: 0.32,
    swayPhase: (now % 628) / 100,
    isFreshLaunch: true,
  };
}

export function loadStoredWishes(): WishLanternData[] {
  if (typeof window === 'undefined') return SEED_WISHES;
  try {
    const raw = window.localStorage.getItem(WISH_STORAGE_KEY);
    if (!raw) return SEED_WISHES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return SEED_WISHES;
    const validUserWishes: WishLanternData[] = parsed
      .filter((item): item is WishLanternData => (
        item &&
        typeof item.id === 'string' &&
        typeof item.text === 'string' &&
        item.text.trim().length > 0 &&
        typeof item.angle === 'number' &&
        typeof item.radius === 'number'
      ))
      .map((item) => ({
        ...item,
        isFreshLaunch: false,
        initialY: Math.max(2.2, Math.min(8.5, item.initialY < 1.5 ? 3.2 : item.initialY)),
      }));
    return validUserWishes.length > 0 ? validUserWishes : SEED_WISHES;
  } catch {
    return SEED_WISHES;
  }
}

export function saveWishes(wishes: WishLanternData[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = wishes.slice(-24);
    window.localStorage.setItem(WISH_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore quota/storage errors gracefully
  }
}
