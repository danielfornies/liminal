import type { ChunkCoordinates } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { districtOf } from '../../world/zoneMap';
import { archetypes } from '../archetypes';
import { blockEdgeOdds, blockPlaceAt, plazaAt } from '../blockPlan';
import { proceduralElevation } from '../elevation';

const seeds = [3, 7, 41, 977];
const chunks = Array.from({ length: 900 }, (_, index) => ({ x: (index % 30) - 15, z: Math.floor(index / 30) - 15 }));

test('gives every plaza four quarters, one to a chunk', () => {
    for (const seed of seeds) {
        const quarters = new Map<string, Set<string>>();
        for (const chunk of chunks) {
            const plaza = plazaAt(seed, chunk);
            if (!plaza) continue;

            quarters.set(plaza.name, (quarters.get(plaza.name) ?? new Set()).add(plaza.quarter.join()));
        }
        expect(quarters.size).toBeGreaterThan(20);
        expect([...quarters.values()].every((found) => found.size === 4)).toBe(true);
    }
});

test('mixes plazas, lanes and stacked streets, none of them crowding out the rest', () => {
    for (const seed of seeds) {
        const places = chunks.map((chunk) => blockPlaceAt(seed, chunk));
        for (const place of ['plaza', 'lanes', 'stacked'] as const) {
            const share = places.filter((found) => found === place).length / places.length;
            expect(share, `${place} in ${seed}`).toBeGreaterThan(0.15);
            expect(share, `${place} in ${seed}`).toBeLessThan(0.6);
        }
    }
});

test('opens a plaza from end to end, and leaves other zones their own edges', () => {
    const corner = chunks.find((chunk) => plazaAt(3, chunk)?.quarter.join() === '0,0') ?? chunks[0];
    const pair: Parameters<typeof blockEdgeOdds>[2] = [corner, { x: corner.x + 1, z: corner.z }];
    expect(blockEdgeOdds(3, 'megablock', pair)).toEqual({ open: 1 });
    expect(blockEdgeOdds(3, 'street', pair)).toBeUndefined();
});

test('builds a plaza on one floor, all four quarters of it, in the middle of the neon rain', () => {
    const seed = 7;
    const around = ({ x, z }: ChunkCoordinates) =>
        Array.from({ length: 49 }, (_, index) => ({ x: x + (index % 7) - 3, z: z + Math.floor(index / 7) - 3 }));
    const layout = new WorldLayout(seed, emptySave());
    const middle = Array.from({ length: 1600 }, (_, index) => ({
        x: ((index % 40) - 20) * 6,
        z: (Math.floor(index / 40) - 20) * 6,
    })).find((chunk) =>
        around(chunk).every((each) => districtOf(seed, each).zone === 'megablock' && !layout.isSea(each)),
    );
    if (!middle) throw new Error('no neon rain');

    const near = around(middle);
    const quarters = near.flatMap((chunk) => {
        const plaza = plazaAt(seed, chunk);
        const { record } = layout.commitInfo(chunk);
        if (!plaza || record.zone !== 'megablock') return [];

        return [
            { name: plaza.name, archetype: record.archetype, level: proceduralElevation(seed, chunk, record.zone) },
        ];
    });
    const names = [...new Set(quarters.map(({ name }) => name))];
    const whole = names.filter((name) => {
        const own = quarters.filter((quarter) => quarter.name === name);
        return own.length === 4 && own.every(({ level }) => level === own[0].level);
    });
    expect(whole.length).toBeGreaterThan(1);
    const built = quarters.filter(({ name }) => whole.includes(name));
    expect(built.filter(({ archetype }) => archetypes[archetype].blockPlace === 'plaza').length).toBeGreaterThan(
        built.length * 0.7,
    );
});
