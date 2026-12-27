import { parseSteps } from '../../design/dreamSteps';
import { standingHeight } from '../../design/standingHeights';
import { worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import { swellAt } from '../../shared/swell';
import type { Vec2 } from '../../types/geometry';
import { sides, type ZoneId, zoneIds } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { plantLamps } from '../elements/plantFacades';
import { MeshBatcher } from '../MeshBatcher';
import { drawStandIn, farWaysOf, type StandInGrain } from '../standIn';

/**
 * Some 310 stand-ins fill the ring at full quality, so each must stay a few hundred triangles. A yard is heaped with plant
 * along as many as four sides, and few are. A wood of spruces may have crags on all of its sides too, and
 * a canyon is full of rock but for its ways.
 */
const mostTriangles = (zone: ZoneId): number =>
    (({ gasworks: 1200, forest: 660, canyon: 660 }) as Partial<Record<ZoneId, number>>)[zone] ?? 600;
/** Some fifty rooms of the ways over the clouds are in sight from any of them, and each may cost a little more. */
const mostWayTriangles = 2200;
/** Well over the head of anyone in the canyon, and under the top of its lowest rock, in metres. */
const lowestStack = 12;
const chunks = Array.from({ length: 12 }, (_, index) => ({ x: index * 3 - 18, z: (index * 7) % 11 }));

const drawn = (layout: WorldLayout, coordinates: { x: number; z: number }, grain?: StandInGrain): MeshBatcher => {
    const mesh = new MeshBatcher([coordinates.x * 16, coordinates.z * 16]);
    drawStandIn(layout.plannedInfo(coordinates), mesh, grain);
    return mesh;
};

const trianglesOf = (mesh: MeshBatcher): number =>
    mesh.entries().reduce((sum, entry) => sum + entry.positions.length / 9, 0);

describe('stand-ins', () => {
    test.each([...zoneIds])('a stand-in in %s stays a few hundred triangles', (zone) => {
        const layout = new WorldLayout(5, emptySave(), { zone });
        for (const coordinates of chunks) {
            const triangles = trianglesOf(drawn(layout, coordinates));
            // A chunk in the air may have nothing under it in reach: its land has fallen far out of sight.
            if (!zones[zone].aloft) expect(triangles).toBeGreaterThan(0);
            expect(triangles).toBeLessThanOrEqual(mostTriangles(zone));
        }
    });

    test('rolling ground is drawn lighter for a stand-in further off', () => {
        const layout = new WorldLayout(5, emptySave(), { zone: 'downs' });
        const weigh = (grain: StandInGrain): number =>
            chunks.reduce((sum, coordinates) => sum + trianglesOf(drawn(layout, coordinates, grain)), 0);
        expect(weigh('far')).toBeLessThan(weigh('near') * 0.7);
    });

    test('the walls of a court stand as high from afar as when they are built', () => {
        const layout = new WorldLayout(5, emptySave(), { zone: 'courtyard' });
        const heights = chunks.map((coordinates) => {
            const info = layout.plannedInfo(coordinates);
            for (const side of sides) info.edges[side].shape = { kind: 'wall' };
            const mesh = new MeshBatcher([coordinates.x * 16, coordinates.z * 16]);
            drawStandIn(info, mesh);
            const ups = mesh
                .entries()
                .flatMap(({ positions }) => Array.from(positions).filter((_, axis) => axis % 3 === 1));
            const high = standingHeight(info);
            expect(ups.some((up) => Math.abs(up - high) < 0.05)).toBe(true);
            return high;
        });
        expect(new Set(heights).size).toBeGreaterThan(1);
    });

    test('a canyon is full of rock from afar, but where its ways meet', () => {
        const layout = new WorldLayout(5, emptySave(), { zone: 'canyon' });
        for (const coordinates of chunks) {
            const points = drawn(layout, coordinates)
                .entries()
                .flatMap(({ positions }) =>
                    Array.from({ length: positions.length / 3 }, (_, at) => positions.slice(at * 3, at * 3 + 3)),
                );
            const high = points.filter(([, up]) => up > lowestStack);
            const fromMiddle = high.map(([x, , z]) => Math.hypot(x - 8, z - 8));
            expect(fromMiddle.some((away) => away < 5)).toBe(true);
            expect(Math.min(...fromMiddle)).toBeGreaterThan(1);
        }
    });

    test('the lamps of a heap of plant burn in the same places from afar as in the bays it is built of', () => {
        const [west, east]: Vec2[] = [
            [160, 32],
            [256, 32],
        ];
        const placesOf = (from: Vec2, to: Vec2): string[] =>
            plantLamps(5, from, to, 40).map(({ share, y }) =>
                [from[0] + (to[0] - from[0]) * share, y].map((meters) => meters.toFixed(3)).join(),
            );
        const whole = placesOf(west, east);
        expect(whole.length).toBeGreaterThan(0);
        expect([...placesOf(west, [197, 32]), ...placesOf([197, 32], east)].sort()).toEqual([...whole].sort());
        expect(placesOf(east, west).sort()).toEqual([...whole].sort());
    });

    test('a glasshouse carries its iron against the sky from afar', () => {
        const layout = new WorldLayout(5, emptySave(), { zone: 'winterGarden' });
        const materials = drawn(layout, chunks[0])
            .entries()
            .map(({ slot }) => slot.material);
        expect(materials).toContain('gardenIron');
    });

    test('no land climbs through the clouds to the hallway a dream over them is walked into from', () => {
        const layout = new WorldLayout(8, { ...emptySave(), steps: parseSteps('skyway').steps });
        void layout.exit;
        const hallway = { x: -2, z: -2 };
        expect(layout.chunk(hallway).archetype).toBe('homeHallway');
        for (const beside of [
            { x: -2, z: -3 },
            { x: -3, z: -2 },
        ]) {
            const info = layout.plannedInfo(beside);
            expect(info.zone.aloft).toBeDefined();
            const land = drawn(layout, beside)
                .entries()
                .filter(({ slot }) => slot.material === info.zone.aloft?.land);
            for (const { positions } of land)
                for (let at = 1; at < positions.length; at += 3) expect(positions[at]).toBeLessThan(-20);
        }
    });

    test('a place seen from afar is not decided by being seen', () => {
        const layout = new WorldLayout(9, emptySave());
        // Planning the journey, the first time the world is played, saves what it opens and levels.
        void layout.exit;
        const planned = JSON.stringify(layout.save);
        for (const coordinates of chunks) drawn(layout, coordinates);
        expect(JSON.stringify(layout.save)).toBe(planned);
    });

    describe.each(['skyway', 'fallenSky'] as const)('the ways of %s from far off', (zone) => {
        const layout = new WorldLayout(7, { ...emptySave(), steps: parseSteps(`${zone},${zone},${zone}`).steps });
        void layout.exit;
        const { chunkSize } = worldConfig;
        const reach = Array.from({ length: 41 }, (_, index) => index - 20);
        const rooms = reach
            .flatMap((x) => reach.map((z) => ({ x, z })))
            .filter((coordinates) => layout.carriesWay(coordinates))
            .map((coordinates) => layout.plannedInfo(coordinates));

        test('cost little in every room', () => {
            expect(rooms.length).toBeGreaterThan(20);
            for (const info of rooms) {
                const triangles = farWaysOf(info).reduce((sum, { positions }) => sum + positions.length / 9, 0);
                expect(triangles).toBeGreaterThan(0);
                expect(triangles).toBeLessThanOrEqual(mostWayTriangles);
            }
        });

        test('reach every border a lane crosses, so no way ends in the air', () => {
            for (const info of rooms) {
                const surfaces = farWaysOf(info);
                for (const side of sides) {
                    const { crossing, level, shape } = info.edges[side];
                    if (!crossing || shape.kind !== 'open' || Math.abs(level) > 0.05) continue;

                    const { along } = crossing;
                    const [x, z] = { n: [along, 0], s: [along, chunkSize], w: [0, along], e: [chunkSize, along] }[side];
                    const floor = info.swell ? swellAt(info.swell, [x, z]) : 0;
                    const nearest = surfaces.reduce((least, { positions }) => {
                        let best = least;
                        for (let at = 0; at < positions.length; at += 3)
                            if (Math.abs(positions[at + 1] - floor) < 0.3)
                                best = Math.min(best, Math.hypot(positions[at] - x, positions[at + 2] - z));
                        return best;
                    }, Number.POSITIVE_INFINITY);
                    expect(nearest).toBeLessThan(1.4);
                }
            }
        });
    });
});
