import { insistenceOf, knockConfig, knocksAt } from '../design/knocking';
import type { Door } from '../types/doors';
import type { Dreamer, KnockAnswer } from '../types/dreamer';
import type { Vec2 } from '../types/geometry';

/** What the knocking acts through and asks of the world. */
export type KnockingHooks = {
    /** A knock on the door at `at`, `level` times as loud as the bedroom's before its distance. */
    knock: (at: Vec2, level: number) => void;
    /**
     * What lies behind the door on this edge: a dead end, whose door may knock, or a fear returned, whose
     * doors always knock; or neither.
     */
    behind: (key: string) => 'deadEnd' | 'fear' | undefined;
    /** How open a door stands, from 0 (shut) to 1. */
    openness: (door: Door) => number;
};

/** A dead end's door that knocks: where it stands, how insistently, when it knocks next, and whether it has been heard. */
type Knocking = { center: Vec2; insistence: number; untilNext: number; heard: boolean };

const between = ([low, high]: readonly [number, number]) => low + Math.random() * (high - low);

/**
 * The doors that knock as the dreamer walks by (see `design/knocking.ts`): each knocks while the dreamer is
 * in earshot, until it is opened or walked away from, and the answer goes into `dreamer`.
 */
export class KnockingDoors {
    /** Every dead end's door met so far, by key: knocking, or quiet for good. */
    private readonly met = new Map<string, Knocking | 'quiet'>();

    constructor(
        private readonly seed: number,
        private readonly dreamer: Dreamer,
        private readonly hooks: KnockingHooks,
    ) {
        for (const { door } of dreamer.knocks) this.met.set(door, 'quiet');
    }

    /**
     * Meets the doors in reach and knocks on those that knock. `active` is whether the dreamer is out in the
     * dream and free to move: otherwise no door knocks, and none is walked past.
     */
    update(deltaSeconds: number, position: Vec2, doors: Iterable<Door>, active: boolean): void {
        if (!active) return;

        const insistence = insistenceOf(this.dreamer);
        for (const door of doors) {
            const near = Math.hypot(door.center[0] - position[0], door.center[1] - position[1]);
            if (near > knockConfig.reach[insistence] || this.met.has(door.key)) continue;

            const behind = this.hooks.behind(door.key);
            if (behind) this.meet(door, insistence, behind === 'fear');
        }
        for (const [key, knocking] of this.met) {
            if (knocking === 'quiet') continue;

            const distance = Math.hypot(knocking.center[0] - position[0], knocking.center[1] - position[1]);
            const reach = knockConfig.reach[knocking.insistence];
            if (knocking.heard && distance > reach + knockConfig.passedBeyond) {
                this.answer(key, 'passed');
                continue;
            }
            if (distance > reach) continue;

            knocking.untilNext -= deltaSeconds;
            if (knocking.untilNext > 0) continue;

            this.hooks.knock(knocking.center, knockConfig.level[knocking.insistence]);
            knocking.heard = true;
            knocking.untilNext = between(knockConfig.between[knocking.insistence]);
        }
    }

    /** Hears a door being opened. Returns whether that answered a door heard knocking, whose knocking then stops. */
    opened(door: Door): boolean {
        const knocking = this.met.get(door.key);
        if (knocking === undefined || knocking === 'quiet') return false;

        if (!knocking.heard) {
            this.met.set(door.key, 'quiet');
            return false;
        }
        this.answer(door.key, 'opened');
        return true;
    }

    /**
     * Decides, once, as the dreamer first comes in earshot, whether a door knocks: a dead end's now and then,
     * a fear's returned always, but never one already standing open.
     */
    private meet(door: Door, insistence: number, fear: boolean): void {
        const knocks = this.hooks.openness(door) === 0 && (fear || knocksAt(this.seed, door.key, insistence));
        this.met.set(
            door.key,
            knocks ? { center: door.center, insistence, untilNext: between([0.5, 2]), heard: false } : 'quiet',
        );
    }

    private answer(key: string, answer: KnockAnswer): void {
        this.dreamer.knocks.push({ door: key, answer });
        this.met.set(key, 'quiet');
    }
}
