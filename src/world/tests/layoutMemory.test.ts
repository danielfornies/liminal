import { parseSteps } from '../../design/dreamSteps';
import type { ChunkCoordinates } from '../../types/world';
import { neighborOf } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave } from '../worldSave';

/** What a layout has worked out and kept, and how it answers from it: its own business, but for this. */
type Inside = {
    kept?: { chunks: Map<string, unknown> };
    memo?: unknown;
};

const chunkOf = (key: string): ChunkCoordinates => {
    const [x, z] = key.split(',').map(Number);
    return { x, z };
};

/** Builds the rooms round a walk of `steps` rooms towards the exit, calling `each` after every one. */
const walk = (layout: WorldLayout, steps: number, each: (built: number) => void): void => {
    const seen = new Set<string>();
    let at: ChunkCoordinates = { x: 0, z: 0 };
    for (let step = 0; step < steps; step++) {
        for (let dx = -2; dx <= 2; dx++)
            for (let dz = -2; dz <= 2; dz++) {
                const chunk = { x: at.x + dx, z: at.z + dz };
                const key = `${chunk.x},${chunk.z}`;
                if (seen.has(key) || layout.isGone(chunk)) continue;

                seen.add(key);
                layout.commitInfo(chunk);
                each(seen.size);
            }
        const side = layout.wayOn(at);
        if (!side) return;

        at = neighborOf(at, side);
    }
};

test.each([
    ['a drift', 11, ''],
    ['a dream of service rooms and streets', 44, 'works,street'],
])('what a layout keeps of %s from one room to the next is what it would work out again', (_, seed, dream) => {
    const layout = new WorldLayout(seed, { ...emptySave(), ...(dream ? { steps: parseSteps(dream).steps } : {}) });
    const inside = layout as unknown as Inside;
    let checked = 0;
    walk(layout, 8, (built) => {
        if (built % 9 !== 0 || !inside.kept) return;

        for (const key of [...inside.kept.chunks.keys()].filter((_, index) => index % 7 === built % 7)) {
            const afresh = layout.chunk(chunkOf(key));
            inside.memo = inside.kept;
            const kept = layout.chunk(chunkOf(key));
            inside.memo = undefined;
            expect(kept).toEqual(afresh);
            checked++;
        }
    });
    expect(checked).toBeGreaterThan(100);
});
