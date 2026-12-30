import type { ArchetypeId } from '../../design/archetypes';
import { bankOverLock, lockRoof, seaLockConfig } from '../../design/seaLock';
import { worldConfig } from '../../design/worldConfig';
import type { Vec2 } from '../../types/geometry';
import { sides } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { chooseFloorRegion, regionContains, regionHeight } from '../../world/WorldPhysics';
import { emptySave } from '../../world/worldSave';
import { flood, openingCells } from '../walkGraph';
import { build, walkGraph } from './archetypeChecks';

const seeds = [3, 41, 977, 1204];

/** A lock at one of its ends, and a point of its own frame, `[x, z]`, in the world. */
const lockIn = (id: ArchetypeId, seed: number, ways = 4) => {
    const { zone } = id === 'seaHatch' ? { zone: 'sea' as const } : { zone: 'service' as const };
    const info = new WorldLayout(seed, emptySave(), { zone, archetype: id }).commitInfo({ x: 3, z: -5 });
    const shut = sides.slice(ways);
    const edges = { ...info.edges };
    for (const side of shut) edges[side] = { ...edges[side], shape: { kind: 'wall' } };
    for (const side of sides.slice(0, ways))
        if (edges[side].shape.kind === 'wall')
            edges[side] = { ...edges[side], shape: { kind: 'door', start: 7.2, end: 8.8 }, rise: 0, level: 0 };
    const context = build({ ...info, edges });
    const contents = context.contents();
    const { lock } = contents;
    if (!lock) throw new Error(`${id} holds no lock`);

    const turn = (lock.turns * Math.PI) / 2;
    const inWorld = ([x, z]: Vec2): Vec2 => [
        lock.middle[0] + x * Math.cos(turn) + z * Math.sin(turn),
        lock.middle[2] - x * Math.sin(turn) + z * Math.cos(turn),
    ];
    return { context, contents, lock, inWorld };
};

const { half, doorway, wall } = seaLockConfig;
const end = half[1] + wall;

describe('a lock on the bed of the sea', () => {
    const locks = seeds.map((seed) => lockIn('seaHatch', seed));

    it('has the door it lets out by under the ground, and its way in clear of it', () => {
        for (const { contents, lock, inWorld } of locks)
            for (const x of [-doorway.half, 0, doorway.half]) {
                const over = (z: number) => contents.ground(inWorld([x, z])) - lock.middle[1];
                expect(over(-end - 0.1)).toBeGreaterThan(doorway.high + 0.5);
                expect(over(-end - 1)).toBeGreaterThan(doorway.high);
                for (const z of [end, end + 0.6, end + 1.2]) expect(Math.abs(over(z))).toBeLessThan(0.3);
            }
    });

    it('holds up whoever walks over it', () => {
        const { maximumStep } = worldConfig;
        for (const { contents, lock, inWorld } of locks) {
            const [, floor] = lock.middle;
            for (let z = -end; z <= end; z += 0.2)
                for (let x = -half[0]; x <= half[0]; x += 0.25) {
                    const point = inWorld([x, z]);
                    const part = lockRoof.parts.find(({ from, to }) => z >= from && z <= to);
                    if (!part) continue;

                    const feet = floor + part.top - maximumStep + 0.01;
                    const under = contents.floorRegions.filter((region) => regionContains(region, point));
                    const chosen = chooseFloorRegion(under, point, feet, contents.ground(point));
                    expect(chosen && regionHeight(chosen, point)).toBeCloseTo(floor + part.top);
                }
        }
    });

    it('keeps the bed out of its chamber', () => {
        for (let z = -half[1]; z < 0; z += 0.1)
            for (let x = -1.2; x <= 1.2; x += 0.1) expect(bankOverLock([x, z])).toBeGreaterThan(seaLockConfig.height);
    });
});

describe('the room under a lock', () => {
    for (const ways of [1, 4])
        it(`has its door over a stair down to the floor, with ${ways} ways out`, () => {
            for (const seed of seeds) {
                const { context, contents, lock, inWorld } = lockIn('lockRoom', seed, ways);
                expect(lock.middle[1] - contents.elevation).toBeGreaterThan(3);

                const graph = walkGraph(context);
                const reached = flood(
                    graph,
                    openingCells(context, graph).flatMap(({ cells }) => cells),
                );
                const isReached = (point: Vec2, height: number) => {
                    const [x, z] = [point[0] - context.origin[0], point[1] - context.origin[1]].map((at) =>
                        Math.floor(at / 0.2),
                    );
                    return graph.surfaces[z * graph.count + x].some(
                        (surface) => Math.abs(surface.height - height) < 0.05 && reached.has(surface),
                    );
                };
                expect(isReached(inWorld([0, -end - 1.1]), lock.middle[1])).toBe(true);
                expect(isReached(inWorld([0, -0.5]), lock.middle[1])).toBe(true);
                expect(isReached(inWorld([0, -11]), contents.elevation)).toBe(true);
            }
        });
});
