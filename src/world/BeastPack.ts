import { beasts } from '../design/huntingBeasts';
import type { Variation } from '../design/reactions';
import { distanceBetween } from '../shared/geometry';
import { lerp } from '../shared/math';
import type { Beast, BeastStone } from '../types/chunk';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Collider } from '../types/world';
import type { BeastHunt, Hunted } from './BeastHunt';
import type { NearbyBeast } from './StandingBeasts';

/** What one of a pack asks of the rest of it. */
export type PackPlace = {
    /** Whether it may stand at a place without treading on one that is nearer the player. */
    hasRoom: (at: Vec3) => boolean;
    /** Whether it is the one to be heard: the first of those that are after the player. */
    isHeard: () => boolean;
};

const between = ([from, to]: Vec2): number => lerp(from, to, Math.random());
const isHunting = ({ now }: BeastHunt): boolean => now?.hunt.state === 'hunting';

type HuntNow = NonNullable<BeastHunt['now']>;

/** The one of `out` that has the player, or else the nearest that is after them. */
const foremost = (out: readonly HuntNow[]): HuntNow | undefined => {
    const nearest = out
        .filter(({ hunt }) => hunt.state === 'hunting')
        .reduce<HuntNow | undefined>((best, each) => (best && best.distance <= each.distance ? best : each), undefined);
    return out.find(({ hunt }) => hunt.state === 'caught') ?? nearest ?? out[0];
};

/**
 * The beasts that hunt together: the one that woke, and those of its kind lying about that get up after it
 * (`BeastKind.joined`), in sight of the player or not. Once one of them has the player, the others break down.
 */
export class BeastPack {
    private readonly hunters: readonly BeastHunt[];
    private untilNext = 0;

    /**
     * @param hunterOf Makes one of them, given its place among the others.
     * @param inPlace The beasts of a kind that still lie in their places near the player, nearest first.
     */
    constructor(
        size: number,
        hunterOf: (index: number, place: PackPlace) => BeastHunt,
        private readonly inPlace: (kind: Beast, feet: Vec3) => readonly NearbyBeast[],
    ) {
        this.hunters = Array.from({ length: size }, (_, index) =>
            hunterOf(index, { hasRoom: (at) => this.hasRoom(index, at), isHeard: () => this.isHeard(index) }),
        );
    }

    /** The hunt as it goes: of the one that has the player, or else of the nearest that is after them. */
    get now(): HuntNow | undefined {
        return foremost(this.out);
    }

    /** The same among those of `kind` alone. */
    nowOf(kind: Beast): HuntNow | undefined {
        return foremost(this.out.filter((each) => each.kind === kind));
    }

    private get out(): HuntNow[] {
        return this.hunters.flatMap(({ now }) => now ?? []);
    }

    private get lead(): BeastHunt {
        return this.hunters[0];
    }

    prepare(): void {
        this.lead.prepare();
    }

    /** Wakes the beast that stands at `key` behind the player; false where it cannot come after them, or not yet. */
    begin(variation: Variation, key: string, feet: Vec3): boolean {
        if (this.hunters.some(isHunting) || !this.lead.begin(variation, key, feet)) return false;

        const { joined } = beasts[this.lead.now?.kind ?? 'wolf'];
        if (joined) this.untilNext = between(joined.every);
        return true;
    }

    comeAlong(stone: BeastStone, way: readonly Vec3[]): boolean {
        return this.lead.comeAlong(stone, way);
    }

    abandon(): void {
        for (const hunter of this.hunters) hunter.abandon();
    }

    colliders(): Collider[] {
        return this.hunters.flatMap((hunter) => hunter.colliders());
    }

    update(player: Hunted): void {
        for (const hunter of this.hunters) {
            hunter.update(player);
            // At once, so that no two of them have the player in one frame.
            if (hunter.now?.hunt.state === 'caught')
                for (const other of this.hunters.filter(isHunting)) other.abandon();
        }
        this.callUp(player);
    }

    /** Has another that lies about get up, once it is time for one. */
    private callUp({ deltaSeconds, feet }: Hunted): void {
        const { now } = this;
        const joined = now?.hunt.state === 'hunting' ? beasts[now.kind].joined : undefined;
        if (!now || !joined || deltaSeconds <= 0) return;

        const others = this.hunters.slice(1, joined.most + 1);
        const idle = others.find((hunter) => !hunter.now);
        const next = this.inPlace(now.kind, feet).find(({ distance }) => distance >= joined.from);
        this.untilNext -= deltaSeconds;
        if (!idle || !next || next.distance > joined.to || !idle.isReady(next.stone) || this.untilNext > 0) return;

        const slow = between([1.05, 1.3]);
        const wakes = idle.begin({ side: 1, far: 0.5, slow, extra: 0 }, next.key, feet);
        this.untilNext = wakes ? between(joined.every) : 1;
    }

    private hasRoom(index: number, at: Vec3): boolean {
        const own = this.hunters[index].now;
        if (!own) return true;

        const place: Vec2 = [at[0], at[2]];
        const { joined } = beasts[own.kind];
        return this.hunters.every((other, each) => {
            const { now } = other;
            if (!joined || !now || each === index || now.distance > own.distance) return true;

            const away = distanceBetween(place, now.at);
            return away >= joined.apart || away >= distanceBetween(own.at, now.at);
        });
    }

    private isHeard(index: number): boolean {
        const first = this.hunters.findIndex(isHunting);
        return first < 0 || first === index;
    }
}
