import { highWaterConfig } from '../../design/highWater';
import { SeededRandom } from '../../shared/random';
import { highWaters } from '../../types/highWater';
import type { ZoneId } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { assembleChunk } from '../buildChunk';
import { ChunkContext } from '../ChunkContext';
import { wallFacesOf } from '../elements/wallFace';
import { checkRooms } from './archetypeChecks';

/** Rooms of a zone with the line of the sea on their walls, each with the same room as it is without. */
const roomsOf = (zone: ZoneId) =>
    highWaters.flatMap((highWater, index) => {
        const layout = new WorldLayout(7, emptySave(), { zone, highWater });
        return [0, 2].map((x) => {
            const info = layout.commitInfo({ x: x + 2, z: 3 + index * 2 });
            const { highWater: _, ...record } = info.record;
            return { info, wet: assembleChunk(info), dry: assembleChunk({ ...info, record }), highWater };
        });
    });

const stains: readonly string[] = ['seaStain', 'seaStainWet', 'seaSalt'];

describe.each(['office', 'hotel', 'flats'] as const)('the line of the sea in the %s', (zone) => {
    const rooms = roomsOf(zone);

    test('runs along the walls at its height, and hardly costs a thing', () => {
        const marked = rooms.filter(({ wet }) => wet.mesh.entries().some(({ slot }) => stains.includes(slot.material)));
        expect(marked.length).toBeGreaterThan(rooms.length / 2);
        for (const { wet, dry, highWater } of marked) {
            expect(wet.mesh.triangleCount - dry.mesh.triangleCount).toBeLessThan(6500);
            const tops = wet.mesh
                .entries()
                .filter(({ slot }) => stains.includes(slot.material))
                .map(({ positions }) => Math.max(...positions.filter((_, at) => at % 3 === 1)));
            expect(Math.max(...tops)).toBeCloseTo(highWaterConfig.heights[highWater], 1);
        }
    });

    test('moves nothing else that stands in the room', () => {
        for (const { wet, dry } of rooms) {
            const standing = wet.contents().colliders.map((collider) => JSON.stringify(collider));
            const missing = dry.contents().colliders.filter((collider) => !standing.includes(JSON.stringify(collider)));
            expect(missing).toEqual([]);
        }
    });

    checkRooms(zone, () => rooms.map(({ info, wet }) => ({ info, context: wet })));
});

describe('bare wall', () => {
    test('goes on behind what stands clear of it, though nothing may hang there', () => {
        const info = new WorldLayout(5, emptySave(), { zone: 'office', archetype: 'openOffice' }).commitInfo({
            x: 2,
            z: 3,
        });
        const wall = { kind: 'wall' } as const;
        const { n, e, s, w } = info.edges;
        const edges = {
            n: { ...n, shape: wall },
            e: { ...e, shape: wall },
            s: { ...s, shape: wall },
            w: { ...w, shape: wall },
        };
        const context = new ChunkContext({ ...info, edges });
        context.mesh.box('metalPaint', [6, 0, 0.35], [7, 2, 0.6]);
        context.mesh.box('metalPaint', [9, 0, 0.14], [10, 2, 0.6]);
        const { faces, isFree, isBare } = wallFacesOf(context, new SeededRandom(1));
        const north = faces.find(({ side }) => side === 'n');
        if (!north) throw new Error('No north wall');

        expect(isFree(north, [6.2, 6.8], [1, 1.5])).toBe(false);
        expect(isBare(north, [6.2, 6.8], [1, 1.5])).toBe(true);
        expect(isBare(north, [9.2, 9.8], [1, 1.5])).toBe(false);
    });
});
