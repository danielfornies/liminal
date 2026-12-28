import type { Vec3 } from '../../types/geometry';
import type { Collider } from '../../types/world';
import { Autopilot, type AutopilotHost, type WalkTrouble } from '../Autopilot';
import { Obstacles } from '../Obstacles';
import { WayFinder } from '../WayFinder';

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

/**
 * Someone walking for `seconds` from (2, 8) to (14, 8) of one room with `colliders` in it. The door they come to opens
 * once they are `doorOpensAt` metres off and stand still or step back, and stops them before it.
 */
const walk = (
    seconds: number,
    {
        colliders = [] as Collider[],
        held = false,
        door,
        pool,
    }: { colliders?: Collider[]; held?: boolean; door?: { x: number }; pool?: { x: number } } = {},
) => {
    /** The floor beyond the pool's edge, too high to step up onto. */
    const rimAt = (x: number) => (pool && x > pool.x ? 3 : 0);
    const feet: Vec3 = [2, 0, 8];
    let yaw = 0;
    let openness = door ? 0 : 1;
    let forward = 0;
    const troubles: WalkTrouble[] = [];
    const host: AutopilotHost = {
        feet: () => [...feet],
        yaw: () => yaw,
        chunk: () => ({ x: 0, z: 0 }),
        isInWater: () => pool !== undefined && feet[0] < pool.x,
        goalFrom: () => ({ aim: [14, 0, 8], isThere: ([x]) => x > 13.5 }),
        findWay: (from, goal, crouched) =>
            new WayFinder(
                {
                    floorAt: (point) => ({ height: rimAt(point[0]), surface: 0, water: false }),
                    obstacles: new Obstacles(() => colliders),
                    mayGo: ([x, , z]) => x > 0 && x < 16 && z > 0 && z < 16,
                },
                { radius: 0.3, height: crouched ? 1.1 : 1.75, climbs: 0.45 },
                { from, ...goal },
            ),
        openDoors: () => {
            const isNear = door !== undefined && Math.abs(door.x - feet[0]) < 2.4;
            // The leaf sweeps the last metre before the door.
            const isInTheWay = door !== undefined && door.x - feet[0] < 1 && forward >= 0;
            if (isNear && !isInTheWay) openness = Math.min(1, openness + stepSeconds);
            return isNear && openness < 1;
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
        const x = feet[0] - Math.sin(yaw) * metres;
        if (door && openness < 1 && x > door.x - 0.4) continue;

        feet[0] = x;
        feet[1] = rimAt(x);
        feet[2] -= Math.cos(yaw) * metres;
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

    test('says when all it waits for is the rooms ahead', () => {
        const pilot = new Autopilot({
            feet: () => [2, 0, 8],
            yaw: () => 0,
            chunk: () => ({ x: 0, z: 0 }),
            isInWater: () => false,
            goalFrom: () => ({ aim: [14, 0, 8], isThere: () => false }),
            findWay: () => undefined,
            openDoors: () => false,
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
