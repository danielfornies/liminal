import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';

/** What the great rooms of the amber halls are each made of: one scroll, one loom's threads, a hill of grain, the sun. */

/** The way a hung scroll takes, seen from its side: how far along, and how high, at every bend of it. */
const scrollPath = (sheets: number, pitch: number, [low, high]: Vec2): Vec2[] => {
    const path: Vec2[] = [];
    const [turns, radius] = [6, pitch / 2];
    for (let sheet = 0; sheet < sheets; sheet++) {
        const along = sheet * pitch;
        // Round the foot of one pair of sheets, then over the roller at the head of the next.
        const isDown = sheet % 2 === 0;
        if (sheet === 0) path.push([along, high]);
        if (sheet === sheets - 1) {
            path.push([along, isDown ? low : high]);
            break;
        }
        for (let turn = 0; turn <= turns; turn++) {
            const angle = Math.PI * (1 - turn / turns);
            const lift = Math.sin(angle) * radius;
            path.push([along + radius + Math.cos(angle) * radius, isDown ? low + radius - lift : high - radius + lift]);
        }
    }
    return path;
};

/**
 * One scroll hung through a hall in deep loops, `wide` along x and travelling along +z: down nearly to the floor, up over a
 * roller near the roof and down again, `sheets` times, written on from edge to edge. Between every other pair of sheets the
 * floor is free to cross.
 */
export const addHungScroll = (
    context: ChunkContext,
    placement: PropPlacement,
    { wide, sheets, pitch, heights }: { wide: number; sheets: number; pitch: number; heights: Vec2 },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const half = wide / 2;
        const path = scrollPath(sheets, pitch, heights);
        const repeat = 2.4;
        let run = 0;
        for (let index = 1; index < path.length; index++) {
            const [[z0, y0], [z1, y1]] = [path[index - 1], path[index]];
            const length = Math.hypot(z1 - z0, y1 - y0);
            const [v0, v1] = [run / repeat, (run + length) / repeat];
            run += length;
            const normal: Vec3 = [0, (z1 - z0) / length, (y0 - y1) / length];
            for (const face of [1, -1]) {
                const out = (y: number, z: number, x: number): Vec3 => [
                    x,
                    y + normal[1] * face * 0.006,
                    z + normal[2] * face * 0.006,
                ];
                mesh.quad(
                    'writtenScroll',
                    [out(y0, z0, -half), out(y0, z0, half), out(y1, z1, half), out(y1, z1, -half)],
                    [0, normal[1] * face, normal[2] * face],
                    [
                        [0, -v0],
                        [wide / repeat, -v0],
                        [wide / repeat, -v1],
                        [0, -v1],
                    ],
                );
            }
        }
        for (let sheet = 0; sheet < sheets; sheet++) {
            const z = sheet * pitch;
            context.addBoxCollider({ x0: -half, z0: z - 0.06, x1: half, z1: z + 0.06 });
            if (sheet % 2 === 0) context.addBoxCollider({ x0: -half, z0: z, x1: half, z1: z + pitch }, { top: 1.2 });
            else if (sheet < sheets - 1)
                mesh.tube(
                    'amberWood',
                    [-half - 0.2, heights[1] - 0.12, z + pitch / 2],
                    [half + 0.2, heights[1] - 0.12, z + pitch / 2],
                    0.09,
                    8,
                    true,
                );
        }
    });

/**
 * The threads of a loom let out over a whole hall: from the beam of the loom at the frame's origin, `beam` across and `from`
 * high, they fan up along +z to a rail `reach` metres off, `rail` across and `to` high.
 */
export const addThreadFan = (
    context: ChunkContext,
    placement: PropPlacement,
    { beam, from, reach, rail, to }: { beam: number; from: number; reach: number; rail: number; to: number },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const threads = 32;
        for (let thread = 0; thread < threads; thread++) {
            const across = (thread + 0.5) / threads - 0.5;
            mesh.tube(
                thread % 8 === 3 ? 'amberThreadRed' : 'amberThread',
                [across * beam, from, 0],
                [across * rail, to, reach],
                0.012,
                3,
            );
        }
        mesh.tube('amberWood', [-rail / 2 - 0.3, to, reach], [rail / 2 + 0.3, to, reach], 0.1, 8, true);
        for (const side of [-1, 1])
            mesh.tube(
                'amberWood',
                [side * (rail / 2 + 0.1), to, reach],
                [side * (rail / 2 + 0.1), context.ceilingHeight, reach],
                0.03,
                5,
            );
    });

/** A hill of grain `radius` across half its foot, and the thin stream it is still growing from, falling out of the roof. */
export const addGrainHill = (context: ChunkContext, [x, z]: Vec2, radius: number): void => {
    const { mesh, ceilingHeight } = context;
    const top = radius * 0.72;
    mesh.lathe(
        'amberGrain',
        [x, 0, z],
        [
            [radius * 1.06, 0],
            [radius * 0.97, top * 0.04],
            [radius * 0.74, top * 0.25],
            [radius * 0.48, top * 0.53],
            [radius * 0.22, top * 0.82],
            [radius * 0.09, top * 0.95],
            [0, top],
        ],
        44,
    );
    mesh.cylinder('amberGrain', [x, z], 0.09, [top - 0.06, ceilingHeight], {
        topRadius: 0.05,
        segments: 8,
        capped: false,
    });
    context.addCircleCollider([x, z], radius * 0.96, { top });
};

/** The sun, come to rest on the floor in a ring of stone, `radius` metres to its edge: the only light in the hall. */
export const addRestingSun = (context: ChunkContext, [x, z]: Vec2, radius: number): void => {
    const { mesh } = context;
    mesh.sphere('restingSun', [x, radius * 0.9, z], radius, 40);
    const rim = radius * 1.02;
    mesh.lathe(
        'amberDarkStone',
        [x, 0, z],
        [
            [rim + 0.75, 0],
            [rim + 0.75, 0.42],
            [rim + 0.68, 0.48],
            [rim - 0.28, 0.48],
            [rim - 0.34, 0],
        ],
        48,
    );
    context.addLight([x, radius * 0.9, z], { color: 0xff9a3c, candela: 95, behavior: steadyLight });
    context.addCircleCollider([x, z], rim + 0.75);
};
