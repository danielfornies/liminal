import type { Desktop } from '../types/desktop';

/** What the desktop version lends the game, or undefined in a browser. */
export const { desktop } = globalThis as { desktop?: Desktop };
