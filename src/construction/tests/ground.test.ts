import { type ArchetypeId, archetypes } from '../../design/archetypes';
import { rectsOverlap } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { assembleChunk } from '../buildChunk';
import { ChunkContext } from '../ChunkContext';
import { MeshBatcher } from '../MeshBatcher';
import { addBoardwalk } from '../props/woodlandProps';
import { buildGround } from '../shell';
import { groundHeight } from '../terrain';

/** Rooms that cut holes in ground that does not always lie level with their floor plane. */
const cutting: ArchetypeId[] = ['stepwell', 'streamCrossing', 'ropeGorge', 'drainedPool', 'bog'];
const cellMeters = 0.5;

/** Rooms that level ground after things are set down beside it. */
const levelling: ArchetypeId[] = ['scorchedHillside', 'ancientGrove', 'fairyRing', 'boulderField', 'familyVault'];

const onLine = (value: number) => Math.abs(value / cellMeters - Math.round(value / cellMeters)) < 1e-6;

const cellAt = (i: number, j: number): Rect => ({
    x0: i * cellMeters,
    z0: j * cellMeters,
    x1: (i + 1) * cellMeters,
    z1: (j + 1) * cellMeters,
});

/** Where a point on a line of the grid lies between the two corners of the grid either side of it. */
const between = ([x, z]: Vec2): [Vec2, Vec2, number] => {
    const [low, high] = [
        (value: number) => Math.floor(value / cellMeters) * cellMeters,
        (value: number) => Math.ceil(value / cellMeters) * cellMeters,
    ];
    return onLine(x)
        ? [[x, low(z)], [x, high(z)], (z - low(z)) / cellMeters]
        : [[low(x), z], [high(x), z], (x - low(x)) / cellMeters];
};

describe('open ground', () => {
    test.each(cutting)('round the holes in %s, the ground meets the cells beside it', (id) => {
        const layout = new WorldLayout(41, emptySave(), { zone: archetypes[id].zone, archetype: id });
        for (let index = 0; index < 4; index++) {
            const context = new ChunkContext(layout.commitInfo({ x: 3 + index * 2, z: -5 }));
            archetypes[id].build(context);
            const { floorHoles: holes, terrain } = context;
            const mesh = new MeshBatcher([0, 0]);
            buildGround(mesh, terrain, context.info.zone.materials.floor, cellMeters, { holes });
            const nearHole = ([x, z]: Vec2): boolean => {
                const [i, j] = [Math.floor(x / cellMeters - 1e-6), Math.floor(z / cellMeters - 1e-6)];
                const cells = [cellAt(i, j), cellAt(i + 1, j), cellAt(i, j + 1), cellAt(i + 1, j + 1)];
                return cells.some((cell) => holes.some((hole) => rectsOverlap(hole, cell)));
            };
            for (const { positions, normals } of mesh.entries()) {
                for (let k = 0; k < positions.length; k += 3) {
                    const point: Vec2 = [positions[k], positions[k + 2]];
                    const onGrid = onLine(point[0]) !== onLine(point[1]);
                    if (normals[k + 1] < 0.3 || !onGrid || !nearHole(point)) continue;

                    const [from, to, t] = between(point);
                    const [a, b] = [groundHeight(terrain, from), groundHeight(terrain, to)];
                    expect(positions[k + 1]).toBeCloseTo(a + (b - a) * t, 3);
                }
            }
        }
    });

    test.each(levelling)('in %s, nothing is left hanging when the ground beside it is levelled', (id) => {
        const stood: { at: Vec2; height: number }[] = [];
        const { withFrame } = ChunkContext.prototype;
        const spy = vi.spyOn(ChunkContext.prototype, 'withFrame').mockImplementation(function (
            this: ChunkContext,
            placement,
            draw,
        ) {
            if (!this.mesh.isInFrame && placement.elevation === undefined)
                stood.push({ at: placement.position, height: this.groundHeight(placement.position) });
            withFrame.call(this, placement, draw);
        });
        try {
            const layout = new WorldLayout(41, emptySave(), { zone: archetypes[id].zone, archetype: id });
            let checked = 0;
            for (let index = 0; index < 4; index++) {
                stood.length = 0;
                const context = assembleChunk(layout.commitInfo({ x: 3 + index * 3, z: -5 + index }));
                checked += stood.length;
                for (const { at, height } of stood)
                    expect(Math.abs(context.groundHeight(at) - height)).toBeLessThan(0.15);
            }
            expect(checked).toBeGreaterThan(0);
        } finally {
            spy.mockRestore();
        }
    });

    test('a boardwalk stands in the ground and lies along it, uphill and down', () => {
        const layout = new WorldLayout(41, emptySave(), { zone: 'forest', archetype: 'bog' });
        for (let index = 0; index < 6; index++) {
            const context = new ChunkContext(layout.commitInfo({ x: 3 + index * 2, z: -5 }));
            addBoardwalk(context, [2, 3], [13, 12]);
            for (const { slot, positions } of context.mesh.entries()) {
                const above = Array.from({ length: positions.length / 3 }, (_, k) => {
                    const [x, y, z] = positions.slice(k * 3, k * 3 + 3);
                    return y - context.groundHeight([x, z]);
                });
                if (slot.material === 'plankOld') {
                    expect(Math.min(...above)).toBeGreaterThan(-0.1);
                    expect(Math.max(...above)).toBeLessThan(0.3);
                } else expect(Math.min(...above)).toBeLessThan(-0.3);
            }
        }
    });
});
