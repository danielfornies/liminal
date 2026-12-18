import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addFlushLight } from '../../construction/props/grandProps';
import { addBucket, addSaunaLamp, addSaunaStove, addTieredBenches } from '../../construction/props/saunaProps';
import { rectAround, rectCenter } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import {
    alongWall,
    cellularPlan,
    claimAgainstRoomWall,
    footprintOf,
    gridCenters,
    isSolidAt,
    nudged,
    randomTurns,
    turnsToward,
} from './recipes';

/** Against one side wall of `room`, a little nearer its door than its back: where the stove goes. */
const stoveSpot = (room: Rect, back: Side, random: ChunkContext['random']): PropPlacement => {
    const [x, z] = rectCenter(room);
    const [ux, , uz] = wallFaceNormal(back);
    const side = random.pick(sides.filter((candidate) => candidate !== back && candidate !== oppositeSide[back]));
    const [nx, , nz] = wallFaceNormal(side);
    const half = nx ? (room.x1 - room.x0) / 2 : (room.z1 - room.z0) / 2;
    const inset = half - 0.75;
    return { position: [x + ux * 0.6 - nx * inset, z + uz * 0.6 - nz * inset], turns: turnsToward([nx, nz]) };
};

const saunaCabins: Archetype = {
    zone: 'sauna',
    label: 'Sauna cabins',
    takesStairs: false,
    weight: 3,
    build: (context) => {
        const { random, size } = context;
        const { rooms, frame } = cellularPlan(context, { corridorWidth: 2, roomLength: [3.2, 4.6] });
        for (const room of rooms) {
            const back = oppositeSide[room.doorSide];
            const benchLength =
                (back === 'n' || back === 's' ? room.rect.x1 - room.rect.x0 : room.rect.z1 - room.rect.z0) - 0.3;
            const benches = claimAgainstRoomWall(context, room.rect, back, [benchLength, 1.22], 0.62);
            if (benches) addTieredBenches(context, benches, benchLength);
            const stove = stoveSpot(room.rect, back, random);
            if (context.placement.claim(footprintOf(stove, [1.3, 1.3])))
                addSaunaStove(context, nudged(random, stove, 0.08));
            if (random.chance(0.45)) {
                const [cx, cz] = rectCenter(room.rect);
                const bucket: Vec2 = [cx + random.range(-0.4, 0.4), cz + random.range(-0.4, 0.4)];
                if (context.placement.claim(rectAround(bucket, 0.25)))
                    addBucket(context, {
                        position: bucket,
                        turns: randomTurns(random),
                        pose: { yaw: random.range(-3, 3) },
                    });
            }
            if (random.chance(0.85)) addFlushLight(context, rectCenter(room.rect), 4);
        }
        for (const along of gridCenters(size, 4)) {
            if (random.chance(0.7)) addFlushLight(context, frame.point(along, size / 2), 4);
        }
    },
};

const steamHall: Archetype = {
    zone: 'sauna',
    label: 'Tiered steam room',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const middle = size / 2;
        const stoves: Vec2[] = random.chance(0.5)
            ? [[middle, middle]]
            : [
                  [middle - 3, middle],
                  [middle + 3, middle],
              ];
        for (const position of stoves) {
            context.placement.reserve(rectAround(position, 0.9));
            addSaunaStove(context, { position, turns: randomTurns(random), pose: { yaw: random.range(-0.2, 0.2) } });
            const angle = random.range(0, Math.PI * 2);
            const bucket: Vec2 = [position[0] + Math.cos(angle) * 1.2, position[1] + Math.sin(angle) * 1.2];
            if (context.placement.claim(rectAround(bucket, 0.25)))
                addBucket(context, { position: bucket, turns: 0, pose: { yaw: random.range(-3, 3) } });
        }
        for (const side of sides) {
            if (context.info.edges[side].shape.kind === 'open') continue;
            alongWall(context, side, 2.4, [2.3, 1.22], (position, turns) =>
                addTieredBenches(context, { position, turns }, 2.3),
            );
        }
        for (const side of sides) {
            for (const along of [size / 4, (size * 3) / 4]) {
                if (!isSolidAt(context, side, along) || !random.chance(0.6)) continue;

                const [x, , z] = wallFacePoint(side, along, 0, 0);
                const [nx, , nz] = wallFaceNormal(side);
                addSaunaLamp(context, { position: [x, z], turns: turnsToward([nx, nz]), elevation: 0 }, 2.15);
            }
        }
    },
};

export const saunaArchetypes = { saunaCabins, steamHall } satisfies Record<string, Archetype>;
