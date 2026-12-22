import { clamp } from './math';

/** What a slot of {@link HeldSlots} holds, and how far that has faded in, from 0 to 1. */
export type HeldSlot<Key> = { key: Key; presence: number };

/** Longest step a fade takes at once, so a stall does not finish it at a stroke. */
const longestStepSeconds = 0.1;

/**
 * A fixed number of slots handed to whatever ranks highest, so that nothing switches at a stroke. What holds a
 * slot keeps it until something else outranks it by `keepBias`. It fades in over `fadeSeconds` once given a
 * slot, and out again before the slot passes on. The first to hold them are there in full at once.
 */
export class HeldSlots<Key> {
    private readonly slots: (HeldSlot<Key> | undefined)[];
    private lastSeconds: number | undefined;

    constructor(
        count: number,
        private readonly config: { fadeSeconds: number; keepBias: number },
    ) {
        this.slots = Array.from({ length: count }, () => undefined);
    }

    /** Hands the slots on by `scores`, higher first, at the time `seconds`, and returns them. */
    update(scores: ReadonlyMap<Key, number>, seconds: number): readonly (HeldSlot<Key> | undefined)[] {
        const { slots, config } = this;
        const first = this.lastSeconds === undefined;
        const step = clamp(seconds - (this.lastSeconds ?? seconds), 0, longestStepSeconds) / config.fadeSeconds;
        this.lastSeconds = seconds;

        const held = new Set(slots.flatMap((slot) => (slot ? [slot.key] : [])));
        const rank = ([key, score]: [Key, number]) => (held.has(key) ? score * config.keepBias : score);
        const wanted = new Set(
            [...scores]
                .sort((a, b) => rank(b) - rank(a))
                .slice(0, slots.length)
                .map(([key]) => key),
        );
        slots.forEach((slot, index) => {
            if (!slot) return;

            const stays = wanted.has(slot.key);
            slot.presence = clamp(slot.presence + (stays ? step : -step), 0, 1);
            if (!stays && slot.presence === 0) slots[index] = undefined;
        });
        for (const key of wanted) {
            if (held.has(key)) continue;

            const free = slots.indexOf(undefined);
            if (free < 0) break;

            slots[free] = { key, presence: first ? 1 : 0 };
        }
        return slots;
    }
}
