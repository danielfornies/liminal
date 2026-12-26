import { parseSteps } from '../../design/dreamSteps';
import { skyFeet } from '../../design/skyLines';
import { skySlideConfig, slideCrosses } from '../../design/skySlides';
import { worldConfig } from '../../design/worldConfig';
import type { SkySlide } from '../../types/chunk';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkCoordinates, FloorRegion } from '../../types/world';
import { chunkAt, chunkKey, offsetsWithin } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { blocksBodyAt, chooseFloorRegion, pushOut, regionHeight } from '../../world/WorldPhysics';
import { emptySave } from '../../world/worldSave';
import type { ChunkContext } from '../ChunkContext';
import { cellMeters, flood, openingCells } from '../walkGraph';
import { build, walkGraph } from './archetypeChecks';

/** The triangles and lights one chunk may cost, as `budget.test.ts` caps them. */
const most = { triangles: 150_000, lights: 32 };

/** Dreams that come down out of the sky: onto open ground, into hell and into the caves out of the red sky. */
const dreams = [
    { steps: 'skyway,forest', seed: 1, isDeep: false },
    { steps: 'meadow,skyway,skyway,hell', seed: 3, isDeep: true },
    { steps: 'meadow,fallenSky,cave', seed: 2, isDeep: true },
];

/** The first slide out of the sky of a dream, and every room it crosses, built. */
const slideOf = ({ steps, seed }: (typeof dreams)[number]) => {
    const layout = new WorldLayout(seed, { ...emptySave(), steps: parseSteps(steps).steps });
    const feet = [...(layout.journey?.places.keys() ?? [])]
        .map((key): ChunkCoordinates => {
            const [x, z] = key.split(',').map(Number);
            return { x, z };
        })
        .filter((chunk) => Object.values<string>(skyFeet).includes(layout.chunk(chunk).archetype));
    for (const foot of feet) {
        const slide = layout.commitInfo(foot).skySlides?.find(({ foot: [x, , z] }) => isSame(chunkOf([x, z]), foot));
        if (!slide) continue;

        const rooms = offsetsWithin(0, skySlideConfig.rooms + 1)
            .map(([dx, dz]) => ({ x: foot.x + dx, z: foot.z + dz }))
            .filter((chunk) => slideCrosses(slide, chunk));
        const built = new Map(rooms.map((chunk) => [chunkKey(chunk), build(layout.commitInfo(chunk))]));
        return { slide, foot, built, layout };
    }
    throw new Error(`no slide comes down in ${steps}`);
};

const chunkOf = ([x, z]: Vec2): ChunkCoordinates => chunkAt(x, z, worldConfig.chunkSize);
const isSame = (a: ChunkCoordinates, b: ChunkCoordinates): boolean => a.x === b.x && a.z === b.z;

/** Every point down a slide `aside` from its middle, `apart` metres one from the next, off both its ends. */
const downSlide = ({ top, foot }: SkySlide, aside: number, apart = 0.21): Vec3[] => {
    const run = Math.hypot(foot[0] - top[0], foot[2] - top[2]);
    const [ux, uz] = [(foot[0] - top[0]) / run, (foot[2] - top[2]) / run];
    return Array.from({ length: Math.floor((run - 0.2) / apart) }, (_, index): Vec3 => {
        const along = 0.1 + index * apart;
        return [
            top[0] + ux * along - uz * aside,
            top[1] + ((foot[1] - top[1]) * along) / run,
            top[2] + uz * along + ux * aside,
        ];
    });
};

describe.each(dreams)('the slide out of the sky in $steps', (dream) => {
    let found: ReturnType<typeof slideOf>;
    beforeAll(() => {
        found = slideOf(dream);
    }, 120_000);

    const roomAt = (point: Vec2): ChunkContext => {
        const room = found.built.get(chunkKey(chunkOf(point)));
        if (!room) throw new Error(`no room built at ${point}`);
        return room;
    };

    test('is the only one, and falls from the ways to the ground, or under it before a deep place', () => {
        const { slide, foot, layout } = found;
        expect(slide.top[1] - slide.foot[1]).toBeGreaterThan(30);
        expect(slide.foot[1]).toBeCloseTo(layout.elevation(foot), 5);
        expect(layout.commitInfo(foot).crater !== undefined).toBe(dream.isDeep);
        const slidesIn = (room: ChunkContext, isUnder: (region: FloorRegion) => boolean) =>
            room.contents().floorRegions.filter((region) => region.slide && isUnder(region));
        // Beside the ways, a stair from one to a higher one may have a short slide of its own.
        const beds = [
            ...slidesIn(roomAt([slide.foot[0], slide.foot[2]]), () => true),
            ...downSlide(slide, 0, 4).flatMap(([x, y, z]) =>
                slidesIn(roomAt([x, z]), (region) => Math.abs(regionHeight(region, [x, z]) - y) < 0.3),
            ),
        ];
        expect(beds.length).toBeGreaterThan(10);
        for (const { plane } of beds) {
            expect(plane?.[1]).toBeCloseTo(beds[0].plane?.[1] ?? 0, 4);
            expect(plane?.[2]).toBeCloseTo(beds[0].plane?.[2] ?? 0, 4);
        }
    });

    test('bears whoever rides it from its head to its foot, over every border, and nothing stands in the way', () => {
        const colliders = [...found.built.values()].flatMap((room) => room.contents().colliders);
        for (const aside of [-0.25, 0, 0.25])
            for (const [x, y, z] of downSlide(found.slide, aside)) {
                const region = chooseFloorRegion(roomAt([x, z]).contents().floorRegions, [x, z], y + 0.1, -1e4);
                expect(region?.slide, `off the slide at ${[x, y, z]}`).toBe(true);
                expect(region && regionHeight(region, [x, z])).toBeCloseTo(y, 1);
                const inTheWay = colliders.filter(
                    (collider) =>
                        blocksBodyAt(collider, y, worldConfig.bodyHeight) && pushOut([x, z], 0.3, collider) !== null,
                );
                expect(inTheWay, `in the way at ${[x, y, z]}`).toEqual([]);
            }
    });

    test('is reached on foot at its head, and left on foot at its end', () => {
        const { slide } = found;
        const run = Math.hypot(slide.foot[0] - slide.top[0], slide.foot[2] - slide.top[2]);
        for (const [end, beyond] of [
            [slide.top, -1],
            [slide.foot, 1],
        ] as const) {
            const on = (axis: 0 | 2) =>
                end[axis] + ((slide.foot[axis] - slide.top[axis]) / run) * beyond * skySlideConfig.pad;
            const point: Vec2 = [on(0), on(2)];
            const context = roomAt(point);
            const graph = walkGraph(context);
            const [i, j] = point.map((at, axis) => Math.floor((at - context.origin[axis]) / cellMeters));
            const reached = flood(graph, [[j * graph.count + i, end[1]]]);
            const openings = openingCells(context, graph);
            expect(openings.length).toBeGreaterThan(1);
            for (const { side, cells } of openings)
                expect(
                    cells.some(([cell, feet]) => reached.has(graph.landing(cell, feet))),
                    `${side} cut off from the landing at ${point}`,
                ).toBe(true);
        }
    });

    test('crosses rooms that stay in budget', () => {
        for (const context of found.built.values()) {
            const triangles = context.mesh.entries().reduce((sum, entry) => sum + entry.positions.length / 9, 0);
            expect(triangles).toBeLessThanOrEqual(most.triangles);
            expect(context.contents().fixtures.length).toBeLessThanOrEqual(most.lights);
        }
    });
});
