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
import {
    drawPoolShape,
    isShaped,
    type PoolBridge,
    type PoolShape,
    poolOutlines,
    poolPoint,
    stepsHalfWidth,
    stepsReach,
} from '../elements/poolShapes';

const emptyRoom = () => {
    const layout = new WorldLayout(5, emptySave(), { zone: archetypes.pillarHall.zone, archetype: 'pillarHall' });
    return new ChunkContext(layout.commitInfo({ x: 2, z: 3 }));
};

const rects: Rect[] = [
    { x0: 3, z0: 4, x1: 12.5, z1: 11 },
    { x0: 4, z0: 1.5, x1: 10, z1: 14 },
    { x0: 5, z0: 5, x1: 8.2, z1: 7.6 },
];
const coping = 0.35;
const depth = 1.8;

/** Shapes drawn for the pools, each with the wall its steps descend from, leaving out plain boxes. */
const drawn: { rect: Rect; stepsFrom: Side; shape: PoolShape }[] = rects
    .flatMap((rect) =>
        Array.from({ length: 36 }, (_, index) => {
            const stepsFrom = sides[index % 4];
            const shape = drawPoolShape(new SeededRandom(index + 1), rect, { depth, coping, stepsFrom });
            return { rect, stepsFrom, shape };
        }),
    )
    .filter(({ shape }) => isShaped(shape));
const cases = drawn.map(({ rect, stepsFrom, shape }, index) => [index, stepsFrom, rect, shape] as const);

/** The deck of a bridge seen from above. */
const bridgeOutline = ({ from, to, width }: PoolBridge): Vec2[] => {
    const span = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [ax, az] = [(-(to[1] - from[1]) / span) * (width / 2), ((to[0] - from[0]) / span) * (width / 2)];
    return [
        [from[0] + ax, from[1] + az],
        [to[0] + ax, to[1] + az],
        [to[0] - ax, to[1] - az],
        [from[0] - ax, from[1] - az],
    ];
};

describe('shaped pools', () => {
    test('the draw comes up with every kind of shape', () => {
        const plans = drawn.map(({ shape }) => shape.plan);
        expect(plans.some((plan) => plan.kind === 'box' && plan.notch)).toBe(true);
        expect(plans.some((plan) => plan.kind === 'box' && plan.corner > 1)).toBe(true);
        expect(plans.filter((plan) => plan.kind === 'free').length).toBeGreaterThan(drawn.length / 3);
        expect(drawn.some(({ shape }) => shape.plan.kind === 'free' && shape.shallow)).toBe(true);
        expect(drawn.some(({ shape }) => shape.bridge)).toBe(true);
    });

    test.each(cases)('shape %i, its steps from %s, leaves no hole in the floor', (_, stepsFrom, rect, shape) => {
        const context = emptyRoom();
        addPool(context, rect, { depth, copingWidth: coping, stepsFrom, shape });
        const { floorRegions } = context.contents();
        const [ox, oz] = context.origin;
        const { water } = poolOutlines(rect, shape.plan, coping);
        const bridge = shape.bridge && bridgeOutline(shape.bridge);
        const hole = expandRect(rect, coping);
        for (let x = hole.x0 + 0.05; x < hole.x1; x += 0.2) {
            for (let z = hole.z0 + 0.05; z < hole.z1; z += 0.2) {
                const point: Vec2 = [x, z];
                const world: Vec2 = [x + ox, z + oz];
                const under = floorRegions.filter((region) => regionContains(region, world));
                expect(under.length, `nothing underfoot at ${x.toFixed(2)}, ${z.toFixed(2)}`).toBeGreaterThan(0);
                const highest = Math.max(...under.map((region) => regionHeight(region, world)));
                if (bridge && pointInPolygon(point, bridge)) expect(highest).toBeGreaterThan(0);
                else if (pointInPolygon(point, water)) expect(highest).toBeLessThan(worldConfig.waterLevel);
                else expect(highest).toBeGreaterThan(-0.01);
            }
        }
    });

    test.each(cases)('shape %i keeps its water inside its rect', (_, _stepsFrom, rect, shape) => {
        for (const [x, z] of poolOutlines(rect, shape.plan, coping).water) {
            expect(x).toBeGreaterThan(rect.x0 - 1e-6);
            expect(x).toBeLessThan(rect.x1 + 1e-6);
            expect(z).toBeGreaterThan(rect.z0 - 1e-6);
            expect(z).toBeLessThan(rect.z1 + 1e-6);
        }
    });

    test.each(cases)('shape %i, its steps from %s, keeps its steps in the water', (_, stepsFrom, rect, shape) => {
        const side = shape.shallow?.side ?? stepsFrom;
        const { water } = poolOutlines(rect, shape.plan, coping);
        const [start, end] = side === 'n' || side === 's' ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
        const half = stepsHalfWidth(end - start);
        const reach = stepsReach(shape.shallow?.depth ?? depth);
        for (const along of [(start + end) / 2 - half, (start + end) / 2 + half])
            for (const inward of [0.05, reach])
                expect(pointInPolygon(poolPoint(rect, side, along, inward), water)).toBe(true);
    });

    test('a bridge is walked onto from the deck and over the water', () => {
        const { rect, stepsFrom, shape } = drawn.find(({ shape }) => shape.bridge) ?? drawn[0];
        const bridge = shape.bridge as PoolBridge;
        const context = emptyRoom();
        addPool(context, rect, { depth, copingWidth: coping, stepsFrom, shape });
        const { floorRegions } = context.contents();
        const [ox, oz] = context.origin;
        const heightAt = (t: number) => {
            const world: Vec2 = [
                bridge.from[0] + (bridge.to[0] - bridge.from[0]) * t + ox,
                bridge.from[1] + (bridge.to[1] - bridge.from[1]) * t + oz,
            ];
            return Math.max(
                ...floorRegions
                    .filter((region) => regionContains(region, world))
                    .map((region) => regionHeight(region, world)),
            );
        };
        expect(heightAt(0.01)).toBeLessThan(worldConfig.maximumStep);
        expect(heightAt(0.5)).toBeGreaterThan(0.1);
        for (let t = 0.02; t < 1; t += 0.04) expect(Math.abs(heightAt(t + 0.02) - heightAt(t))).toBeLessThan(0.1);
    });
});
