import { describe, expect, test } from 'vitest';
import { type ArchetypeId, archetypes } from '../../design/archetypes';
import { parseSteps } from '../../design/dreamSteps';
import type { Vec2 } from '../../types/geometry';
import type { FloorRegion } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { blocksBodyAt, pushOut } from '../../world/WorldPhysics';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { raisedOpenings, wallFrame } from '../elements/levels';

/** The area two floors share on the floor plane, by their bounds. */
const sharedArea = (a: FloorRegion, b: FloorRegion): number =>
    Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0));

/** The rooms built as terraces: their own, and the steep alleys wherever no lane is long enough for the climb. */
const terraced: ReadonlySet<ArchetypeId> = new Set(['terraces', 'steepAlley', 'underTheBacks', 'washingWell']);

/** Every room near the start of a dream of `zone` alone that climbs and may be terraces, built as them, in a few worlds. */
const terraceRooms = (zone: string): ChunkContext[] =>
    // The first is the world where two flights were seen running into each other.
    [250119714, 3, 977].flatMap((seed) => {
        const layout = new WorldLayout(seed, { ...emptySave(), steps: parseSteps(zone).steps });
        return Array.from({ length: 13 * 13 }, (_, index) =>
            layout.commitInfo({ x: (index % 13) - 6, z: Math.floor(index / 13) - 6 }),
        )
            .filter((info) => terraced.has(info.record.archetype))
            .map((info) => {
                const context = new ChunkContext(info);
                archetypes.terraces.build(context);
                return context;
            })
            .filter((context) => raisedOpenings(context).length);
    });

describe.each(['alley', 'street'])('terraces in a dream of the %s', (zone) => {
    const rooms = terraceRooms(zone);

    test('are found often enough to judge', () => {
        expect(rooms.length).toBeGreaterThan(20);
    });

    test('have stairs that never share ground', () => {
        for (const context of rooms) {
            const levels = raisedOpenings(context).map(({ level }) => level);
            // Terraces and tower landings lie at the openings' levels; a tower's switchbacks, stacked on
            // purpose, lay polygons, and flights rectangles.
            const steps = context.raisedFloors.filter(
                ({ height }) => !levels.some((level) => Math.abs(height - level) < 0.01),
            );
            const crossings = steps.flatMap((a, i) =>
                steps
                    .slice(i + 1)
                    .filter((b) => !(a.polygon && b.polygon))
                    .filter((b) => Math.abs(a.height - b.height) > 0.01 && sharedArea(a, b) > 0.01)
                    .map((b) => `${a.height.toFixed(2)} over ${b.height.toFixed(2)}`),
            );
            const { coordinates } = context.info;
            expect(crossings, `${context.info.worldSeed} ${coordinates.x},${coordinates.z}`).toEqual([]);
        }
    });

    test('stop anyone walking into them from the ground', () => {
        for (const context of rooms) {
            const { coordinates, elevation } = context.info;
            const { colliders } = context.contents();
            for (const { side, span } of raisedOpenings(context)) {
                const [x, z] = wallFrame(side).point((span[0] + span[1]) / 2, 0.5);
                const point: Vec2 = [coordinates.x * context.size + x, coordinates.z * context.size + z];
                const stopped = colliders.some(
                    (collider) => blocksBodyAt(collider, elevation) && pushOut(point, 0.3, collider) !== null,
                );
                expect(stopped, `${context.info.worldSeed} ${coordinates.x},${coordinates.z} ${side}`).toBe(true);
            }
        }
    });
});
