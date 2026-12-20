import { archetypes } from '../../design/archetypes';
import { worldConfig } from '../../design/worldConfig';
import { pointInPolygon } from '../../shared/geometry';
import { SeededRandom } from '../../shared/random';
import { expandRect } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { regionContains, regionHeight } from '../../world/WorldPhysics';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { addPool } from '../elements/pool';
import { drawPoolShape, isShaped, type PoolShape, poolCorners, roundedOutline } from '../elements/poolShapes';

const emptyRoom = () => {
    const layout = new WorldLayout(5, emptySave(), { zone: archetypes.pillarHall.zone, archetype: 'pillarHall' });
    return new ChunkContext(layout.commitInfo({ x: 2, z: 3 }));
};

const rect: Rect = { x0: 3, z0: 4, x1: 12.5, z1: 11 };
const coping = 0.35;
const depth = 1.8;

/** Shapes drawn for the pool, each with the wall its steps descend from, leaving out plain boxes. */
const drawn: { stepsFrom: Side; shape: PoolShape }[] = Array.from({ length: 40 }, (_, index) => {
    const stepsFrom = sides[index % 4];
    return { stepsFrom, shape: drawPoolShape(new SeededRandom(index + 1), rect, { depth, stepsFrom }) };
}).filter(({ shape }) => isShaped(shape));
const shapes = drawn.map(({ shape }) => shape);

describe('shaped pools', () => {
    test('the draw comes up with every kind of shape', () => {
        expect(shapes.some((shape) => shape.notch)).toBe(true);
        expect(shapes.some((shape) => shape.shallow)).toBe(true);
        expect(shapes.some((shape) => shape.corner > 1)).toBe(true);
    });

    test.each(drawn.map(({ stepsFrom, shape }, index) => [index, stepsFrom, shape] as const))(
        'shape %i, its steps from %s, leaves no hole in the floor',
        (_, stepsFrom, shape) => {
            const context = emptyRoom();
            addPool(context, rect, { depth, copingWidth: coping, stepsFrom, shape });
            const { floorRegions } = context.contents();
            const [ox, oz] = context.origin;
            const water = roundedOutline(poolCorners(rect, shape.notch), [shape.corner, coping], 0).points;
            const hole = expandRect(rect, coping);
            for (let x = hole.x0 + 0.05; x < hole.x1; x += 0.2) {
                for (let z = hole.z0 + 0.05; z < hole.z1; z += 0.2) {
                    const point: Vec2 = [x, z];
                    const world: Vec2 = [x + ox, z + oz];
                    const under = floorRegions.filter((region) => regionContains(region, world));
                    expect(under.length, `nothing underfoot at ${x.toFixed(2)}, ${z.toFixed(2)}`).toBeGreaterThan(0);
                    const highest = Math.max(...under.map((region) => regionHeight(region, world)));
                    if (pointInPolygon(point, water)) expect(highest).toBeLessThan(worldConfig.waterLevel);
                    else expect(highest).toBeGreaterThan(-0.01);
                }
            }
        },
    );

    test.each(shapes.map((shape, index) => [index, shape]))('shape %i keeps its water inside its rect', (_, shape) => {
        const water = roundedOutline(poolCorners(rect, shape.notch), [shape.corner, coping], 0).points;
        for (const [x, z] of water) {
            expect(x).toBeGreaterThan(rect.x0 - 1e-6);
            expect(x).toBeLessThan(rect.x1 + 1e-6);
            expect(z).toBeGreaterThan(rect.z0 - 1e-6);
            expect(z).toBeLessThan(rect.z1 + 1e-6);
        }
    });
});
