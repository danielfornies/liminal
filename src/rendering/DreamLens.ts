import { clamp, dampFactor, lerp } from '../shared/math';
import type { Mood } from '../types/moods';

/**
 * How the eye of the dreamer bends what it sees: the middle of the view comes nearer and its sides curve away, as through a lens
 * a little too wide. How much nearer the middle is where nothing is wrong, and where everything is.
 */
export const dreamLensConfig = {
    nearer: { plausible: 1.14, strangest: 1.2 },
    /** How soon it follows the mood, as a share of the way a second: so slowly that nobody sees it bend. */
    follows: 0.08,
} as const;

/** How far each mood that is not at ease takes it from the one to the other. */
const uneaseOf: Partial<Record<Mood, number>> = { eerie: 0.5, creepy: 0.8, menacing: 1 };

/** The bend that brings the middle of the view `nearer`, as `bentUv` takes it (`filmGrade.ts`): 0 for none. */
const bendFor = (nearer: number): number => 1 - 1 / nearer;

/** The bend of the dreamer's eye, which deepens as the place turns against them and eases again after. */
export class DreamLens {
    /** How uneasy the eye is by now, from 0 to 1. */
    private unease?: number;

    /** The bend over the next `deltaSeconds`, in a place of this `mood` under so much `dread`, from 0 to 1. It begins as the place has it. */
    update(deltaSeconds: number, mood: Mood, dread: number): number {
        const { nearer, follows } = dreamLensConfig;
        const felt = clamp(Math.max(uneaseOf[mood] ?? 0, dread), 0, 1);
        this.unease = lerp(this.unease ?? felt, felt, dampFactor(follows, deltaSeconds));
        return bendFor(lerp(nearer.plausible, nearer.strangest, this.unease));
    }
}
