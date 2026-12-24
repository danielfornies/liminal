import type { BuiltWolf } from '../construction/buildChunk';
import { wolfConfig } from '../design/huntingWolf';
import { distanceBetween } from '../shared/geometry';
import type { WolfStone } from '../types/chunk';
import type { Vec2, Vec3 } from '../types/geometry';
import type { LoadedChunk } from './ChunkStreamer';
import { chunkKey } from './chunkKeys';

export type StandingWolvesHooks = {
    /** The chunks built around a position. */
    around: (position: Vec2) => readonly Pick<LoadedChunk, 'coordinates' | 'colliders' | 'wolfStatues'>[];
    /** Whether any of a wolf standing there might be seen now. */
    couldBeSeen: (standing: Pick<BuiltWolf, 'feet' | 'turn'>) => boolean;
    /** Whether the player sees a wolf standing there. */
    sees: (standing: Pick<BuiltWolf, 'feet' | 'turn'>) => boolean;
};

/** Metres from the player within which the stone a wolf is cut from is worth having ready. */
const readyWithin = 24;

type Chunk = ReturnType<StandingWolvesHooks['around']>[number];

/**
 * The stone wolves of the built chunks that may wake (`design/huntingWolf.ts`): which of them the player has looked at
 * and left behind, and which are away from their places. One that hunts leaves its place empty. It is back there once
 * the hunt is over and nobody sees the place, or never, if it caught them.
 */
export class StandingWolves {
    private readonly met = new Set<string>();
    private readonly away = new Map<string, 'hunting' | 'returning'>();
    /** The wolves taken out of the picture, of the chunks as they are built now. */
    private readonly hidden = new WeakSet<BuiltWolf>();
    private passed: readonly string[] = [];
    private nearest?: WolfStone;

    /** @param gone The keys of those that caught the player, added to as they do. */
    constructor(
        private readonly hooks: StandingWolvesHooks,
        private readonly gone: string[],
    ) {}

    /** The wolves the player has met and left behind their back, near enough to come after them, nearest first. */
    get behind(): readonly string[] {
        return this.passed;
    }

    /** What the nearest wolf is cut from. */
    get stoneNearby(): WolfStone | undefined {
        return this.nearest;
    }

    update(feet: Vec3): void {
        const { met: within, from, to } = wolfConfig.wakes;
        const { couldBeSeen, sees } = this.hooks;
        const at: Vec2 = [feet[0], feet[2]];
        const passed: { key: string; distance: number }[] = [];
        const present = new Set<string>();
        let nearest: { stone: WolfStone; distance: number } | undefined;
        for (const { key, wolf, chunk } of this.wolvesAround(at)) {
            present.add(key);
            if (this.away.get(key) === 'returning' && !couldBeSeen(wolf)) this.away.delete(key);
            const isThere = !this.away.has(key) && !this.gone.includes(key);
            this.stand(chunk, wolf, isThere);
            if (!isThere) continue;

            const distance = distanceBetween([wolf.feet[0], wolf.feet[2]], at);
            if (distance < readyWithin && distance < (nearest?.distance ?? Number.POSITIVE_INFINITY))
                nearest = { stone: wolf.stone, distance };
            if (distance < within && !this.met.has(key) && sees(wolf)) this.met.add(key);
            if (this.met.has(key) && distance >= from && distance <= to && !couldBeSeen(wolf))
                passed.push({ key, distance });
        }
        // The place of one that comes back to a chunk no longer built is as it was once it is built again.
        for (const [key, state] of this.away) if (state === 'returning' && !present.has(key)) this.away.delete(key);
        this.nearest = nearest?.stone;
        this.passed = passed.sort((a, b) => a.distance - b.distance).map(({ key }) => key);
    }

    /** Takes the wolf `key` from its place near `feet`, to walk; none if it is not there. */
    take(key: string, feet: Vec3): Omit<BuiltWolf, 'show' | 'collider'> | undefined {
        const found = this.wolvesAround([feet[0], feet[2]]).find((each) => each.key === key);
        if (!found || this.away.has(key) || this.gone.includes(key)) return undefined;

        this.away.set(key, 'hunting');
        this.stand(found.chunk, found.wolf, false);
        const { feet: at, turn, stone } = found.wolf;
        return { feet: at, turn, stone };
    }

    /** Lets the wolf `key` back to its place, once nobody sees it come. */
    giveBack(key: string): void {
        if (this.away.has(key)) this.away.set(key, 'returning');
    }

    /** Leaves the place of the wolf `key` empty for good. */
    lose(key: string): void {
        this.away.delete(key);
        if (!this.gone.includes(key)) this.gone.push(key);
    }

    private wolvesAround(position: Vec2): { key: string; wolf: BuiltWolf; chunk: Chunk }[] {
        return this.hooks.around(position).flatMap((chunk) =>
            chunk.wolfStatues.map((wolf, index) => ({
                key: `${chunkKey(chunk.coordinates)}:${index}`,
                wolf,
                chunk,
            })),
        );
    }

    /** Has a wolf stand in its place, and stop whoever walks into it, or not. */
    private stand({ colliders }: Chunk, wolf: BuiltWolf, isThere: boolean): void {
        if (isThere !== this.hidden.has(wolf)) return;

        wolf.show(isThere);
        if (isThere) {
            this.hidden.delete(wolf);
            colliders.push(wolf.collider);
            return;
        }
        this.hidden.add(wolf);
        const index = colliders.indexOf(wolf.collider);
        if (index >= 0) colliders.splice(index, 1);
    }
}
