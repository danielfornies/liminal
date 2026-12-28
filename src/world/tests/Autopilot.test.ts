import type { ChunkContents } from '../../types/chunk';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Collider } from '../../types/world';
import { Autopilot, type AutopilotHost, type WalkTrouble } from '../Autopilot';
import { Obstacles } from '../Obstacles';
import { WayFinder, wayPitch } from '../WayFinder';
import { WorldPhysics } from '../WorldPhysics';

const wall = (x0: number, x1: number, z0: number, z1: number): Collider => ({
    shape: 'box',
    x0,
    x1,
    z0,
    z1,
    bottom: 0,
    top: 4,
});

const stepSeconds = 0.05;

/** The room, as all that stands in it stops a body. */
const physicsOf = (colliders: readonly Collider[]): WorldPhysics => {
    const chunk = { colliders, floorRegions: [], elevation: 0, ground: () => 0 } as unknown as ChunkContents;
    return new WorldPhysics({ around: () => [chunk], chunkAt: () => chunk });
};

/**
 * Someone walking for `seconds` from (2, 8) to (`goal`, 8) of one room with `colliders` in it. The door they come to
 * opens once they stand still or step back near it, stops them before it, and once open leaves its `leaf` standing there.
 */
const walk = (
    seconds: number,
    {
        colliders = [] as Collider[],
        held = false,
        door,
        pool,
        goal: goalX = 14,
        sweptAt = Number.POSITIVE_INFINITY,
    }: {
        colliders?: Collider[];
        held?: boolean;
        door?: { x: number; leaf?: Collider };
        pool?: { x: number };
        goal?: number;
        /** How far along something sweeps them aside, to where nothing says any more where to go. */
        sweptAt?: number;
    } = {},
) => {
    /** The floor beyond the pool's edge, too high to step up onto. */
    const rimAt = (x: number) => (pool && x > pool.x ? 3 : 0);
    const feet: Vec3 = [2, 0, 8];
    let yaw = 0;
    let openness = door ? 0 : 1;
    let forward = 0;
    let swept = false;
    const troubles: WalkTrouble[] = [];
    const standing = () => (door?.leaf && openness === 1 ? [...colliders, door.leaf] : colliders);
    const host: AutopilotHost = {
        feet: () => [...feet],
        yaw: () => yaw,
        chunk: () => ({ x: 0, z: 0 }),
        isInWater: () => pool !== undefined && feet[0] < pool.x,
        goalFrom: () => (swept ? undefined : { aim: [goalX, 0, 8], isThere: ([x]) => x > goalX - 0.5 }),
        findWay: (from, goal, crouched, closely) =>
            new WayFinder(
                {
                    floorAt: (point) => ({ height: rimAt(point[0]), surface: 0, water: false }),
                    obstacles: new Obstacles(({ x, z }) => (x || z ? [] : standing())),
                    mayGo: ([x, , z]) => x > 0 && x < goalX + 2 && z > 0 && z < 16,
                },
                { radius: 0.3, height: crouched ? 1.1 : 1.75, climbs: 0.45 },
                { from, ...goal },
                undefined,
                closely ? wayPitch.close : wayPitch.usual,
            ),
        openDoors: () => {
            const isNear = door !== undefined && Math.abs(door.x - feet[0]) < 2.4;
            // The leaf sweeps the last metre before the door.
            const isInTheWay = door !== undefined && door.x - feet[0] < 1 && forward >= 0;
            if (isNear && !isInTheWay) openness = Math.min(1, openness + stepSeconds);
            if (!isNear) return undefined;

            return openness < 1 ? 'opening' : 'open';
        },
        carryTo: ({ aim }) => feet.splice(0, 3, ...aim),
        onTrouble: (trouble) => troubles.push(trouble),
    };
    const pilot = new Autopilot(host);
    let crouched = false;
    for (let passed = 0; passed < seconds; passed += stepSeconds) {
        const step = pilot.update(stepSeconds);
        forward = step.forward;
        crouched ||= step.crouching;
        yaw = step.yaw;
        const metres = held ? 0 : forward * 1.45 * stepSeconds;
        const to: Vec2 = [feet[0] - Math.sin(yaw) * metres, feet[2] - Math.cos(yaw) * metres];
        if (door && openness < 1 && to[0] > door.x - 0.4) continue;

        const [x, z] = door?.leaf ? physicsOf(standing()).walkCircle(feet, to, 0.3) : to;
        feet[0] = x;
        feet[1] = rimAt(x);
        feet[2] = z;
        if (!swept && x > sweptAt) {
            swept = true;
            feet[2] += 6;
        }
    }
    return { feet, troubles, crouched };
};

describe('Autopilot', () => {
    test('walks to where the way on leads, round what stands there', () => {
        const { feet, troubles } = walk(20, { colliders: [wall(7, 9, 4, 12)] });
        expect(feet[0]).toBeGreaterThan(13);
        expect(troubles).toEqual([]);
    });

    test('lets a door that swings towards it open', () => {
        const { feet, troubles } = walk(20, { door: { x: 8 } });
        expect(feet[0]).toBeGreaterThan(13);
        expect(troubles).toEqual([]);
    });

    test('walks round the leaf of a door that has opened across its way', () => {
        // The door's leaf, hung on the near side of the doorway, comes to stand straight out from the wall.
        const leaf = wall(7, 8, 5.55, 5.6);
        const { feet, troubles } = walk(20, {
            colliders: [wall(8, 8.2, 0, 4.6), wall(8, 8.2, 5.6, 16)],
            door: { x: 8, leaf },
        });
        expect(feet[0]).toBeGreaterThan(13);
        expect(troubles).toEqual([]);
    });

    test('takes as long as a long way needs', () => {
        const { feet, troubles } = walk(140, { goal: 170 });
        expect(feet[0]).toBeGreaterThan(169);
        expect(troubles).toEqual([]);
    });

    test('makes for where it was headed when swept off its way to where nothing says where to go', () => {
        const { feet, troubles } = walk(25, { sweptAt: 6 });
        expect(feet[0]).toBeGreaterThan(13);
        expect(troubles).toEqual([]);
    });

    test('looks for its way again where it is held, and at last is carried on and says so', () => {
        const { feet, troubles } = walk(16, { held: true });
        expect(troubles).toEqual(['stuck', 'stuck', 'carried']);
        expect(feet[0]).toBe(14);
    });

    test('goes crouched under what is too low to walk under, and only there', () => {
        const low: Collider = { shape: 'box', x0: 7, x1: 9, z0: 0, z1: 16, bottom: 1.4, top: 4 };
        const { feet, troubles, crouched } = walk(20, { colliders: [low] });
        expect(feet[0]).toBeGreaterThan(13);
        expect(troubles).toEqual([]);
        expect(crouched).toBe(true);
        expect(walk(20).crouched).toBe(false);
    });

    test('finds a gap hardly wider than it is, upright', () => {
        const { feet, troubles, crouched } = walk(20, { colliders: [wall(8, 8.2, 0, 5.35), wall(8, 8.2, 6.15, 16)] });
        expect(feet[0]).toBeGreaterThan(13);
        expect(troubles).toEqual([]);
        expect(crouched).toBe(false);
    });

    test('says when all it waits for is the rooms ahead', () => {
        const pilot = new Autopilot({
            feet: () => [2, 0, 8],
            yaw: () => 0,
            chunk: () => ({ x: 0, z: 0 }),
            isInWater: () => false,
            goalFrom: () => ({ aim: [14, 0, 8], isThere: () => false }),
            findWay: () => undefined,
            openDoors: () => undefined,
            carryTo: () => undefined,
            onTrouble: () => undefined,
        });
        expect(pilot.awaitsRooms).toBe(false);
        expect(pilot.update(stepSeconds).forward).toBe(0);
        expect(pilot.awaitsRooms).toBe(true);
    });

    test('pushes straight on out of water no way leads out of, and walks on from its edge', () => {
        const { feet, troubles } = walk(20, { pool: { x: 7 } });
        expect(feet[0]).toBeGreaterThan(13);
        expect(troubles).toEqual([]);
    });

    test('tries crouched where it could not get on upright', () => {
        const { troubles, crouched } = walk(8, { held: true });
        expect(troubles[0]).toBe('stuck');
        expect(crouched).toBe(true);
    });
});
