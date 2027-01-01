import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { addPropDoor, doorwayOnFace } from '../elements/paintedDoors';

/**
 * What the ways up out of the metro share, whether a lift (`liftProps.ts`) or a stair (`escapeStairProps.ts`): the iron door at either
 * end, and the brick hut it comes up in.
 */

/** A doorway in a front that looks along +z: how far to the side its middle is, half as wide, and how high. */
export type WayOutDoorway = { aside: number; half: number; high: number };

/** How wide the iron lining round such a doorway is, and how far its door hangs in front of the wall it is in. */
export const wayOutReveal = 0.1;
export const wayOutProud = 0.12;

/**
 * The iron door, painted once in the green of a way out, with a bar to push it by on the inside. It stands open, or is `sealed`
 * and never will be, and looks the same either way. Its foot is at `foot` and its leaf in the plane `face`.
 */
export const hangWayOutDoor = (
    context: ChunkContext,
    { aside, half, high }: WayOutDoorway,
    { foot, face, isSealed }: { foot: number; face: number; isSealed?: boolean },
): string => {
    const { mesh } = context;
    const reach = half + 0.05;
    const box = ([x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3): [Vec3, Vec3] => [
        [aside + x0, foot + y0, z0],
        [aside + x1, foot + y1, z1],
    ];
    addPropDoor(
        context,
        doorwayOnFace([aside - reach, aside + reach], [foot + 0.012, foot + high + 0.05], face),
        { style: 'metal', stands: isSealed ? 0 : 1.75, widest: 1.75, ...(isSealed ? { sealed: true } : {}) },
        () => {
            mesh.roundedBox('paintGreen', ...box([-reach, 0.012, face], [reach, high + 0.05, face + 0.05]), 0.01, 1);
            for (const [y0, y1] of [
                [0.12, 0.9],
                [1.18, 1.94],
            ])
                mesh.box('metalDark', ...box([-reach + 0.1, y0, face - 0.003], [reach - 0.1, y1, face + 0.053]), [
                    'top',
                    'bottom',
                ]);
            for (const out of [-1, 1]) {
                const z = out > 0 ? face + 0.11 : face - 0.06;
                const bar = box([-reach + 0.16, 1.04, z], [reach - 0.12, 1.04, z]);
                mesh.tube('wornSteel', ...bar, 0.016, 6, true);
                for (const x of [-reach + 0.2, reach - 0.16])
                    mesh.tube('wornSteel', ...box([x, 1.04, face + 0.025], [x, 1.04, z]), 0.011, 5);
            }
        },
    );
    return context.lastDoorKey ?? '';
};

/** A hut of brick round a way up: how far its walls reach from the middle of it, and the lined hollow they stand round. */
export type BrickHut = {
    /** Half as wide, how far back and how far forward it reaches, and how high it is. */
    half: number;
    back: number;
    face: number;
    high: number;
    /** Half as wide and as long what stands in it is, its own walls included. */
    within: Vec2;
    doorway: WayOutDoorway;
    /** Along z, where the slats in its sides are. */
    slats: number;
};

/** What lies on the roof of a hut, and how thick. */
const addRoofSnow = (context: ChunkContext, { half, back, face, high }: BrickHut): void => {
    const { mesh, random, info } = context;
    if (info.record.zone !== 'winter') return;

    const reach = half + 0.16;
    mesh.roundedBox(
        'winterSnow',
        [-reach, high + 0.15, -back - 0.14],
        [reach, high + random.range(0.34, 0.46), face + 0.14],
        0.1,
        3,
    );
};

/** The slats high in both sides of a hut, for the air of the shaft. */
const addSlats = ({ mesh }: ChunkContext, { half, slats }: BrickHut): void => {
    for (const side of [-1, 1]) {
        for (let slat = 0; slat < 6; slat++)
            mesh.orientedBox(
                'metalDark',
                [side * (half + 0.01), 2.56 + slat * 0.06, slats],
                [0.05, 0.012, 0.9],
                [0, 0, side * 0.6],
            );
        mesh.box(
            'darkPaint',
            [side > 0 ? half : -half - 0.004, 2.52, slats - 0.46],
            [side > 0 ? half + 0.004 : -half, 2.9, slats + 0.46],
        );
    }
};

/**
 * The hut a way up out of the metro comes out in, its floor at 0 in the current frame: a box of brick with a slab for a roof,
 * slats high in its sides, and a lamp over its door that has never been turned off. There is nothing else to say what it is for.
 */
export const addBrickHut = (context: ChunkContext, hut: BrickHut): void => {
    const { mesh } = context;
    const { half: across, back, face, high, within, doorway } = hut;
    const [wide, front] = within;
    const foot = -0.7;
    const brick = (from: Vec3, to: Vec3) => mesh.box('brickRed', from, to, ['top', 'bottom']);
    const jambs = [doorway.aside - doorway.half - wayOutReveal, doorway.aside + doorway.half + wayOutReveal];
    for (const side of [-1, 1]) {
        const [x0, x1] = [Math.min(side * across, side * wide), Math.max(side * across, side * wide)];
        brick([x0, foot, -back], [x1, high, face]);
        context.addWallCollider({ x0, x1, z0: -back, z1: face });
        const jamb = [side > 0 ? jambs[1] : jambs[0], side * wide].sort((a, b) => a - b);
        brick([jamb[0], foot, front], [jamb[1], high, face]);
    }
    addSlats(context, hut);
    brick([-across, foot, -back], [across, high, -front]);
    context.addWallCollider({ x0: -across, x1: across, z0: -back, z1: -front });
    mesh.box('brickRed', [jambs[0], doorway.high + wayOutReveal, front], [jambs[1], high, face], ['top']);
    const { aside } = doorway;
    mesh.box(
        'concrete',
        [aside - doorway.half - 0.16, doorway.high, face],
        [aside + doorway.half + 0.16, doorway.high + 0.16, face + 0.03],
    );
    mesh.box('concrete', [-across - 0.2, high, -back - 0.2], [across + 0.2, high + 0.16, face + 0.3]);
    mesh.box('concrete', [aside - 0.8, foot, face], [aside + 0.8, 0, face + 0.75], ['bottom']);
    context.addFloorRegion({ x0: aside - 0.8, x1: aside + 0.8, z0: face, z1: face + 0.75 }, 0);
    mesh.box('metalDark', [aside - 0.07, 2.42, face], [aside + 0.07, 2.56, face + 0.1]);
    addGlow(
        context,
        'ledGreen',
        { behavior: steadyLight, lightPosition: [aside, 2.4, face + 0.5], candela: 3 },
        (slot) => mesh.ellipsoid(slot, [aside, 2.47, face + 0.13], [0.1, 0.07, 0.07], [0, 1, 0]),
    );
    addRoofSnow(context, hut);
};
