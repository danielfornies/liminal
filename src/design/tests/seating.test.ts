import { ChunkContext } from '../../construction/ChunkContext';
import { addPool } from '../../construction/elements/pool';
import { SeededRandom } from '../../shared/random';
import { rectOf } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { placeSeat } from '../seating';

/** An empty spa room to set seats down in. */
const emptyRoom = (seed: number): ChunkContext =>
    new ChunkContext(
        new WorldLayout(seed, emptySave(), { zone: 'spa', archetype: 'grandPool' }).commitInfo({ x: 3, z: 1 }),
    );

/** The way a placed prop's front (+z) faces, as a unit vector along the floor. */
const frontOf = ({ turns, pose }: PropPlacement): Vec2 => {
    const angle = (turns * Math.PI) / 2 + (pose?.yaw ?? 0);
    return [Math.sin(angle), Math.cos(angle)];
};

const seatSize: Vec2 = [0.6, 0.6];

describe('placeSeat', () => {
    test('sets seats down outside a pool, looking at the water', () => {
        for (const seed of [1, 2, 3, 4]) {
            const context = emptyRoom(seed);
            const pool = rectOf(5, 6, 11, 10);
            addPool(context, pool, { depth: 1.2 });
            const random = new SeededRandom(seed);
            for (let seat = 0; seat < 3; seat++) {
                const placement = placeSeat(context, random, seatSize);
                if (!placement) continue;
                const [x, z] = placement.position;
                const [fx, fz] = frontOf(placement);
                const inside = x > pool.x0 && x < pool.x1 && z > pool.z0 && z < pool.z1;
                expect(inside).toBe(false);
                // Looking from the seat, the gaze crosses the pool.
                const crosses = [0.5, 1, 1.5, 2, 2.5, 3].some((reach) => {
                    const [px, pz] = [x + fx * reach, z + fz * reach];
                    return px > pool.x0 && px < pool.x1 && pz > pool.z0 && pz < pool.z1;
                });
                const facesWall = Math.min(x, z, context.size - x, context.size - z) < 0.8;
                expect(crosses || facesWall, `seed ${seed} seat at ${x.toFixed(1)},${z.toFixed(1)}`).toBe(true);
            }
        }
    });

    test('turns seats towards a sight, from the side of the room', () => {
        const context = emptyRoom(7);
        context.addSight([8, 4], 0.6);
        const random = new SeededRandom(7);
        let towardSight = 0;
        for (let seat = 0; seat < 4; seat++) {
            const placement = placeSeat(context, random, seatSize);
            if (!placement) continue;
            const [x, z] = placement.position;
            const [fx, fz] = frontOf(placement);
            const [dx, dz] = [8 - x, 4 - z];
            if ((fx * dx + fz * dz) / Math.hypot(dx, dz) > 0.95) towardSight++;
        }
        expect(towardSight).toBeGreaterThan(0);
    });

    test('otherwise sets a seat with its back to a wall, looking into the room', () => {
        const seed = [11, 12, 13, 14, 15, 16, 17, 18].find((candidate) =>
            Object.values(emptyRoom(candidate).info.edges).some((edge) => edge.shape.kind === 'wall'),
        );
        if (seed === undefined) throw new Error('no walled room');
        const context = emptyRoom(seed);
        const placement = placeSeat(context, new SeededRandom(seed), seatSize);
        if (!placement) throw new Error('no seat');
        const [x, z] = placement.position;
        const [fx, fz] = frontOf(placement);
        expect(Math.min(x, z, context.size - x, context.size - z)).toBeLessThan(0.6);
        const middle = context.size / 2;
        expect(fx * (middle - x) + fz * (middle - z)).toBeGreaterThan(0);
    });
});
