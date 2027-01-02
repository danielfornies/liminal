import type { ArchetypeId } from '../../design/archetypes';
import { parseSteps } from '../../design/dreamSteps';
import { quarterConfig } from '../../design/quarters';
import { WorldLayout } from '../WorldLayout';
import { emptySave } from '../worldSave';

const { lone } = quarterConfig;
const reach = 8;
const span = Array.from({ length: 2 * reach + 1 }, (_, index) => index - reach);

/** The rooms of a dream of nothing but winter round its bedroom, built from the middle out as a walk builds them. */
const winterRooms = (seed: number): { x: number; z: number; room: ArchetypeId }[] => {
    const layout = new WorldLayout(seed, { ...emptySave(), steps: parseSteps('winter,winter,winter').steps });
    return span
        .flatMap((x) => span.map((z) => ({ x, z })))
        .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))
        .map((chunk) => ({ ...chunk, room: layout.commitInfo(chunk).record.archetype }));
};

test('a cabin in the snow is come upon often enough, and never in sight of the next', () => {
    let found = 0;
    for (const seed of [2, 5, 7]) {
        const cabins = winterRooms(seed).filter(({ room }) => room === lone.room);
        found += cabins.length;
        for (const [index, cabin] of cabins.entries())
            for (const other of cabins.slice(index + 1)) {
                const chunks = Math.max(Math.abs(cabin.x - other.x), Math.abs(cabin.z - other.z));
                expect(chunks, `seed ${seed} at ${cabin.x},${cabin.z}`).toBeGreaterThanOrEqual(lone.apart);
            }
    }
    expect(found).toBeGreaterThan(9);
});
