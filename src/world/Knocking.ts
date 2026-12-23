import { statueConfig } from '../design/dreamerStatue';
import { insistenceOf, knockConfig, knocksAt } from '../design/knocking';
import { distanceBetween } from '../shared/geometry';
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

/** A dead end's door that knocks: how insistently, when it knocks next, whether it has been heard, and how near they came. */
type Knocking = {
    door: Door;
    insistence: number;
    untilNext: number;
    heard: boolean;
    distance: number;
    nearest: number;
};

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

            const distance = distanceBetween(knocking.door.center, position);
            knocking.distance = distance;
            knocking.nearest = Math.min(knocking.nearest, distance);
            const reach = knockConfig.reach[knocking.insistence];
            if (knocking.heard && distance > reach + knockConfig.passedBeyond) {
                this.answer(key, 'passed');
                continue;
            }
            if (distance > reach) continue;

            knocking.untilNext -= deltaSeconds;
            if (knocking.untilNext > 0) continue;

            this.hooks.knock(knocking.door.center, knockConfig.level[knocking.insistence]);
            knocking.heard = true;
            knocking.untilNext = between(knockConfig.between[knocking.insistence]);
        }
    }

    /**
     * The doors still knocking that the dreamer heard and is walking past, or, for someone who has left one knocking
     * before, any they hear.
     */
    get left(): Door[] {
        const { near, past } = statueConfig.door;
        return [...this.met.values()].flatMap((knocking) => {
            if (knocking === 'quiet' || !knocking.heard) return [];

            const { door, insistence, distance, nearest } = knocking;
            return insistence > 0 || (nearest <= near && distance >= nearest + past) ? [door] : [];
        });
    }

    /** Has a door knock no more, with no answer from the dreamer. Returns whether it was knocking until then. */
    quieten({ key }: Door): boolean {
        const knocking = this.met.get(key);
        this.met.set(key, 'quiet');
        return knocking !== undefined && knocking !== 'quiet';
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
            knocks
                ? {
                      door,
                      insistence,
                      untilNext: between([0.5, 2]),
                      heard: false,
                      distance: Number.POSITIVE_INFINITY,
                      nearest: Number.POSITIVE_INFINITY,
                  }
                : 'quiet',
        );
    }

    private answer(key: string, answer: KnockAnswer): void {
        this.dreamer.knocks.push({ door: key, answer });
        this.met.set(key, 'quiet');
    }
}
