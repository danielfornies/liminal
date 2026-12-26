import type { BuiltBeast } from '../construction/buildChunk';
import { beastOf, beasts } from '../design/huntingBeasts';
import { distanceBetween } from '../shared/geometry';
import type { Beast, BeastStone } from '../types/chunk';
import type { Vec2, Vec3 } from '../types/geometry';
import type { LoadedChunk } from './ChunkStreamer';
import { chunkKey } from './chunkKeys';

export type StandingWolvesHooks = {
    /** The chunks built around a position. */
    around: (position: Vec2) => readonly Pick<LoadedChunk, 'coordinates' | 'colliders' | 'beastStatues'>[];
    /** Whether any of a beast standing there might be seen now. */
    couldBeSeen: (standing: Pick<BuiltBeast, 'feet' | 'turn'>) => boolean;
    /** Whether the player sees a beast standing there, from no further than `within` metres. */
    sees: (standing: Pick<BuiltBeast, 'feet' | 'turn'>, within: number) => boolean;
};

/** A beast the player has walked past and left behind their back: what it is cut from, and how far off it is. */
export type PassedBeast = { key: string; beast: Beast; stone: BeastStone; distance: number };

/** Metres from the player within which the stone a beast is cut from is worth having ready. */
const readyWithin = 24;

type Chunk = ReturnType<StandingWolvesHooks['around']>[number];
type FoundBeast = { key: string; beast: BuiltBeast; chunk: Chunk };

/**
 * The stone beasts of the built chunks that may wake (`design/huntingBeasts.ts`): which of them the player has looked at
 * and left behind, and which are away from their places. One that hunts leaves its place empty. It is back there once
 * the hunt is over and nobody sees the place, or never, if it caught them.
 */
export class StandingBeasts {
    private readonly seen = new Set<string>();
    private readonly met = new Set<string>();
    private readonly away = new Map<string, 'hunting' | 'returning'>();
    /** The beasts taken out of the picture, of the chunks as they are built now. */
    private readonly hidden = new WeakSet<BuiltBeast>();
    private taken?: FoundBeast;
    private passed: readonly PassedBeast[] = [];
    private nearest?: BeastStone;

    /** @param gone The keys of those that caught the player, added to as they do. */
    constructor(
        private readonly hooks: StandingWolvesHooks,
        private readonly gone: string[],
    ) {}

    /** The beasts the player has walked past and left behind their back, near enough to come after them, nearest first. */
    get behind(): readonly PassedBeast[] {
        return this.passed;
    }

    /** What the nearest beast is cut from. */
    get stoneNearby(): BeastStone | undefined {
        return this.nearest;
    }

    update(feet: Vec3): void {
        const { couldBeSeen } = this.hooks;
        const at: Vec2 = [feet[0], feet[2]];
        const passed: PassedBeast[] = [];
        const present = new Set<string>();
        let nearest: { stone: BeastStone; distance: number } | undefined;
        for (const { key, beast, chunk } of this.beastsAround(at)) {
            present.add(key);
            if (this.away.get(key) === 'returning' && !couldBeSeen(beast)) this.away.delete(key);
            const isThere = this.isInPlace(key);
            this.stand(chunk, beast, isThere);
            if (!isThere) continue;

            const distance = distanceBetween([beast.feet[0], beast.feet[2]], at);
            if (distance < readyWithin && distance < (nearest?.distance ?? Number.POSITIVE_INFINITY))
                nearest = { stone: beast.stone, distance };
            if (this.isLeftBehind(key, beast, feet, distance))
                passed.push({ key, beast: beastOf(beast.stone), stone: beast.stone, distance });
        }
        // The place of one that comes back to a chunk no longer built is as it was once it is built again.
        for (const [key, state] of this.away) if (state === 'returning' && !present.has(key)) this.away.delete(key);
        this.nearest = nearest?.stone;
        this.passed = passed.sort((a, b) => a.distance - b.distance);
    }

    /** Takes the beast `key` from its place near `feet`, to walk; none if it is not there. */
    take(key: string, feet: Vec3): Omit<BuiltBeast, 'show' | 'collider'> | undefined {
        const found = this.beastsAround([feet[0], feet[2]]).find((each) => each.key === key);
        if (!found || !this.isInPlace(key)) return undefined;

        this.away.set(key, 'hunting');
        this.taken = found;
        this.stand(found.chunk, found.beast, false);
        const { feet: at, turn, stone } = found.beast;
        return { feet: at, turn, stone };
    }

    /** Puts the beast last taken back at once, as though it had never been: it never walked. */
    restore(): void {
        const { taken } = this;
        if (!taken) return;

        this.away.delete(taken.key);
        this.stand(taken.chunk, taken.beast, true);
    }

    /** Whether the player at `feet`, `distance` metres off, has walked past the beast and left it out of view behind them. */
    private isLeftBehind(key: string, beast: BuiltBeast, feet: Vec3, distance: number): boolean {
        const { couldBeSeen, sees } = this.hooks;
        const { wakes } = beasts[beastOf(beast.stone)];
        if (!wakes) return false;

        const { seen, passed, from, to, level = Number.POSITIVE_INFINITY } = wakes;
        if (!this.seen.has(key) && distance < seen && sees(beast, seen)) this.seen.add(key);
        if (Math.abs(beast.feet[1] - feet[1]) > level) return false;
        if (this.seen.has(key) && distance < passed) this.met.add(key);
        return this.met.has(key) && distance >= from && distance <= to && !couldBeSeen(beast);
    }

    private isInPlace(key: string): boolean {
        return !this.away.has(key) && !this.gone.includes(key);
    }

    /** Lets the beast `key` back to its place, once nobody sees it come. */
    giveBack(key: string): void {
        if (this.away.has(key)) this.away.set(key, 'returning');
    }

    /** Leaves the place of the beast `key` empty for good. */
    lose(key: string): void {
        this.away.delete(key);
        if (!this.gone.includes(key)) this.gone.push(key);
    }

    private beastsAround(position: Vec2): FoundBeast[] {
        return this.hooks.around(position).flatMap((chunk) =>
            chunk.beastStatues.map((beast, index) => ({
                key: `${chunkKey(chunk.coordinates)}:${index}`,
                beast,
                chunk,
            })),
        );
    }

    /** Has a beast stand in its place, and stop whoever walks into it, or not. */
    private stand({ colliders }: Chunk, beast: BuiltBeast, isThere: boolean): void {
        if (isThere !== this.hidden.has(beast)) return;

        beast.show(isThere);
        if (isThere) {
            this.hidden.delete(beast);
            colliders.push(beast.collider);
            return;
        }
        this.hidden.add(beast);
        const index = colliders.indexOf(beast.collider);
        if (index >= 0) colliders.splice(index, 1);
    }
}
