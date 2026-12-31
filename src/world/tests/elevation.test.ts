import { ChunkContext } from '../../construction/ChunkContext';
import { type ArchetypeId, archetypes, climbsIn } from '../../design/archetypes';
import { elevationConfig, isLand } from '../../design/elevation';
import { journeyPlan } from '../../design/journey';
import { worldConfig } from '../../design/worldConfig';
import type { ChunkEdge } from '../../types/chunk';
import type { ChunkCoordinates } from '../../types/world';
import { oppositeSide, sides } from '../../types/world';
import { neighborOf } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave } from '../worldSave';

const seeds = [3, 41, 977];
const radius = 10;
const area: ChunkCoordinates[] = Array.from({ length: (radius * 2 + 1) ** 2 }, (_, index) => ({
    x: (index % (radius * 2 + 1)) - radius,
    z: Math.floor(index / (radius * 2 + 1)) - radius,
}));

const elevationOf = (layout: WorldLayout, coordinates: ChunkCoordinates) => layout.chunk(coordinates).elevation ?? 0;

/**
 * A built room's opening: any above its floor is one it climbs to, and any below it, beside another
 * built room, the foot of a shaft it descends by, at a drop it takes.
 */
const checkOpening = (archetype: ArchetypeId, edge: ChunkEdge, where: string): void => {
    if (edge.shape.kind === 'wall') return;
    if (edge.level > 0.05) {
        expect(climbsIn(archetype, archetypes[archetype].zone), `${where}: ${archetype} cannot climb`).toBe(true);
        expect(edge.level, where).toBeLessThanOrEqual(elevationConfig.maximumRise + 0.5);
    }
    if (isLand(edge.neighbor.zone) || edge.level > -0.05) return;
    const drops = archetypes[archetype].descender?.drops;
    expect(drops, `${where}: ${archetype} cannot descend`).toBeDefined();
    if (drops) expect(-edge.level, where).toBeGreaterThan(drops[0] - 0.05);
    if (drops) expect(-edge.level, where).toBeLessThan(drops[1] + 0.05);
};

describe('levels', () => {
    test.each(seeds)(
        'both sides of an edge agree on its rise and on where its floor is, in world %i',
        (seed) => {
            const layout = new WorldLayout(seed, emptySave());
            for (const chunk of area) {
                const edges = layout.edgesOf(chunk);
                for (const side of sides) {
                    const edge = edges[side];
                    const other = layout.edgesOf(neighborOf(chunk, side))[oppositeSide[side]];
                    expect(other.shape).toEqual(edge.shape);
                    if (edge.shape.kind === 'wall') continue;
                    const rise = elevationOf(layout, neighborOf(chunk, side)) - elevationOf(layout, chunk);
                    expect(edge.rise).toBeCloseTo(rise, 5);
                    expect(other.rise).toBeCloseTo(-rise, 5);
                    expect(other.level).toBeCloseTo(edge.level - edge.rise, 5);
                }
            }
        },
        120_000,
    );

    test('some rooms descend through a shaft to a room storeys below', () => {
        // Along the whole journey: round the bedroom, every way leads through the baths, which have none.
        const descending = seeds.flatMap((seed) => {
            const layout = new WorldLayout(seed, emptySave());
            const band = [...journeyPlan(seed).places.keys()].map((key) => {
                const [x, z] = key.split(',').map(Number);
                return { x, z };
            });
            return band.filter((chunk) => {
                const side = layout.descentSide(chunk);
                return side !== undefined && layout.edgesOf(chunk)[side].shape.kind === 'door';
            });
        });
        expect(descending.length).toBeGreaterThan(seeds.length);
    }, 60_000);

    test('rooms meet on one level, or the lower one climbs to the higher', () => {
        for (const seed of seeds) {
            const layout = new WorldLayout(seed, emptySave());
            for (const chunk of area) {
                const record = layout.chunk(chunk);
                if (isLand(record.zone)) continue;
                const edges = layout.edgesOf(chunk);
                for (const side of sides)
                    checkOpening(record.archetype, edges[side], `seed ${seed} at ${chunk.x},${chunk.z} ${side}`);
            }
        }
    }, 60_000);

    test('the world starts level round its first room', () => {
        for (const seed of seeds) {
            const layout = new WorldLayout(seed, emptySave());
            for (let x = -elevationConfig.originRadius; x <= elevationConfig.originRadius; x++) {
                for (let z = -elevationConfig.originRadius; z <= elevationConfig.originRadius; z++)
                    expect(elevationOf(layout, { x, z })).toBe(0);
            }
        }
    });

    test('goes up and down by storeys, some districts far below the rest', () => {
        for (const seed of seeds) {
            // Of an edition whose first rooms are built places, not one street on the level.
            const layout = new WorldLayout(seed, { ...emptySave(), journey: 44 });
            const built = area.filter((chunk) => !isLand(layout.chunk(chunk).zone));
            const levels = new Set(built.map((chunk) => elevationOf(layout, chunk)));
            expect(levels.size, `seed ${seed}: ${[...levels].join(', ')}`).toBeGreaterThanOrEqual(4);
            const heights = [...levels];
            expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThanOrEqual(2 * elevationConfig.storey);
            const climbing = built.filter((chunk) => {
                const { archetype, zone } = layout.chunk(chunk);
                return climbsIn(archetype, zone);
            });
            expect(climbing.length).toBeGreaterThan(0);
        }
    });

    test('the open land rolls', () => {
        for (const seed of seeds) {
            const layout = new WorldLayout(seed, emptySave());
            const land = area.filter((chunk) => isLand(layout.chunk(chunk).zone));
            if (land.length < 8) continue;
            const heights = land.map((chunk) => elevationOf(layout, chunk));
            expect(Math.max(...heights) - Math.min(...heights), `seed ${seed}`).toBeGreaterThan(3);
        }
    });
});

describe('open ground', () => {
    test('meets itself across every border between chunks of land', () => {
        for (const seed of seeds) {
            const layout = new WorldLayout(seed, emptySave());
            const land = area.filter((chunk) => isLand(layout.chunk(chunk).zone)).slice(0, 24);
            const built = new Map(
                land.map((chunk) => {
                    const info = layout.commitInfo(chunk);
                    const context = new ChunkContext(info);
                    archetypes[info.record.archetype].build(context);
                    return [`${chunk.x},${chunk.z}`, context.contents()] as const;
                }),
            );
            const size = worldConfig.chunkSize;
            for (const chunk of land) {
                const east = built.get(`${chunk.x + 1},${chunk.z}`);
                const own = built.get(`${chunk.x},${chunk.z}`);
                if (!east || !own) continue;
                for (let along = 0.25; along < size; along += 0.5) {
                    const point: [number, number] = [(chunk.x + 1) * size, chunk.z * size + along];
                    expect(east.ground(point), `seed ${seed} at ${chunk.x},${chunk.z}`).toBeCloseTo(
                        own.ground(point),
                        2,
                    );
                }
            }
        }
    }, 60_000);
});
