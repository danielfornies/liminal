import type { BeastDraw } from './beastPieces';
import { drawPiece } from './beastPieces';
import { goatCuts, goatStuffs } from './cubistGoat';

/**
 * The goat of hell that comes after the player: the pieces of the one that stands (`cubistGoat.ts`), each told from its
 * own joint. `rendering/goatGait.ts` says how each piece moves.
 */
export const drawHuntingGoat = (): BeastDraw[] =>
    goatCuts().map(({ piece, stuff, stones }) => ({
        ...drawPiece(piece, stones, goatStuffs[stuff]),
        ...(stuff === 'eyes' ? { burns: true as const } : {}),
    }));
