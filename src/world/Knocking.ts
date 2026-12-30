import { statueConfig } from '../design/dreamerStatue';
import { insistenceOf, knockConfig, knocksAt, mayKnockOnTheWay } from '../design/knocking';
import { distanceBetween } from '../shared/geometry';
import { anyWithin } from '../shared/random';
import type { Door } from '../types/doors';
import type { Dreamer, KnockAnswer } from '../types/dreamer';
import type { Vec2 } from '../types/geometry';

/** What may lie behind a door that knocks. */
export type Behind = 'deadEnd' | 'fear' | 'way' | 'home';

/** Whether the dream remembers how a door with this behind it was answered. */
const isRemembered = (behind: Behind): boolean => behind === 'deadEnd' || behind === 'fear';

/** What the knocking acts through and asks of the world. */
export type KnockingHooks = {
    /** A knock on `door`, `level` times as loud as the bedroom's before its distance. */
    knock: (door: Door, level: number) => void;
    /**
     * What lies behind a door: a dead end, whose door may knock, a fear returned, whose doors always knock, only
     * more of the way, or the dream, behind the front door of the player's home (`home`), which knocks until it is
     * opened; undefined where nobody ever knocks.
     */
    behind: (door: Door) => Behind | undefined;
    /** How open a door stands, from 0 (shut) to 1. */
    openness: (door: Door) => number;
    /** A door heard knocking has been opened, whatever is behind it. */
    answered?: (door: Door) => void;
};

/** A door that knocks: how insistently, when it knocks next, whether it has been heard, and how near they came. */
type Knocking = {
    door: Door;
    behind: Behind;
    insistence: number;
    untilNext: number;
    heard: boolean;
    distance: number;
    nearest: number;
};

/**
 * The doors that knock as the dreamer walks by (see `design/knocking.ts`): each knocks while the dreamer is
 * in earshot, until it is opened or walked away from, and the answer goes into `dreamer`.
 */
export class KnockingDoors {
    /** Every door met so far, by key: knocking, or quiet for good. */
    private readonly met = new Map<string, Knocking | 'quiet'>();
    /** Seconds of walking until a door on the way may knock. */
    private untilOnTheWay = anyWithin(knockConfig.onTheWay.first);

    constructor(
        private readonly seed: number,
        private readonly dreamer: Dreamer,
        private readonly hooks: KnockingHooks,
    ) {
        for (const { door } of dreamer.knocks) this.met.set(door, 'quiet');
    }

    /**
     * Meets the doors in reach and knocks on those that knock. `active` is whether the dreamer is out in the
     * dream and free to move: otherwise no door knocks, and none is walked past. `haste` is how many times sooner than
     * usual a door on the way knocks.
     */
    update(deltaSeconds: number, position: Vec2, doors: Iterable<Door>, active: boolean, haste = 1): void {
        if (!active) return;

        const insistence = insistenceOf(this.dreamer);
        if (!this.isAnyKnocking) this.untilOnTheWay -= deltaSeconds * haste;
        for (const door of doors) {
            const near = Math.hypot(door.center[0] - position[0], door.center[1] - position[1]);
            if (near > knockConfig.reach[insistence] || this.met.has(door.key)) continue;

            const behind = this.hooks.behind(door);
            if (behind === 'way') this.meetOnTheWay(door, near, insistence);
            else if (behind) this.meet(door, insistence, behind);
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

            const isHome = knocking.behind === 'home';
            this.hooks.knock(knocking.door, isHome ? knockConfig.home.level : knockConfig.level[knocking.insistence]);
            knocking.heard = true;
            knocking.untilNext = anyWithin(
                isHome ? knockConfig.home.between : knockConfig.between[knocking.insistence],
            );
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

    /** Whether a door knocks within earshot. */
    private get isAnyKnocking(): boolean {
        return [...this.met.values()].some(
            (knocking) => knocking !== 'quiet' && knocking.distance <= knockConfig.reach[knocking.insistence],
        );
    }

    /** Has a door knock no more, with no answer from the dreamer. Returns whether it was knocking until then. */
    quieten({ key }: Door): boolean {
        const knocking = this.met.get(key);
        this.met.set(key, 'quiet');
        return knocking !== undefined && knocking !== 'quiet';
    }

    /**
     * Hears a door being opened, whose knocking then stops. Returns whether that answered a door heard knocking that
     * the dream remembers, or let go of someone it had a hold of.
     */
    opened(door: Door): boolean {
        const knocking = this.met.get(door.key);
        if (knocking === undefined || knocking === 'quiet') return false;

        if (!knocking.heard) {
            this.met.set(door.key, 'quiet');
            return false;
        }
        this.answer(door.key, 'opened');
        this.hooks.answered?.(door);
        // Whoever slept through every knock is let go of by any they answer (`design/sleeping.ts`).
        const wasDreaded = this.dreamer.dreads === true;
        delete this.dreamer.dreads;
        return wasDreaded || isRemembered(knocking.behind);
    }

    /**
     * Decides, once, as the dreamer first comes in earshot, whether a door knocks: a dead end's now and then,
     * a fear's returned and the home's always, but never one already standing open.
     */
    private meet(door: Door, insistence: number, behind: Exclude<Behind, 'way'>): void {
        const knocks =
            this.hooks.openness(door) === 0 && (behind !== 'deadEnd' || knocksAt(this.seed, door.key, insistence));
        if (knocks) this.begin(door, insistence, behind);
        else this.met.set(door.key, 'quiet');
    }

    /** Has a shut door on the way knock, if it is one that may, once it is time for one and none other knocks. */
    private meetOnTheWay(door: Door, distance: number, insistence: number): void {
        const { near, rest } = knockConfig.onTheWay;
        if (this.untilOnTheWay > 0 || distance > near || this.hooks.openness(door) > 0) return;
        if (!mayKnockOnTheWay(this.seed, door.key)) {
            this.met.set(door.key, 'quiet');
            return;
        }
        this.untilOnTheWay = anyWithin(rest);
        this.begin(door, insistence, 'way');
    }

    private begin(door: Door, insistence: number, behind: Behind): void {
        this.met.set(door.key, {
            door,
            behind,
            insistence,
            untilNext: anyWithin([0.5, 2]),
            heard: false,
            distance: Number.POSITIVE_INFINITY,
            nearest: Number.POSITIVE_INFINITY,
        });
    }

    private answer(key: string, answer: KnockAnswer): void {
        const knocking = this.met.get(key);
        if (knocking !== undefined && knocking !== 'quiet' && isRemembered(knocking.behind))
            this.dreamer.knocks.push({ door: key, answer });
        this.met.set(key, 'quiet');
    }
}
