import { deepLiftConfig } from '../../design/deepLift';
import type { PropPlacement, QuarterTurns, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { addPropDoor, doorwayOnFace } from '../elements/paintedDoors';

/** The lift out of the metro (`design/deepLift.ts`), and the brick hut its shaft comes up in. Its door faces +z. */

const { half, height, wall, doorway } = deepLiftConfig;
const [wide, deep] = half;
const front = deep + wall;

/** How far in front of the middle its door hangs, whatever it stands in, and how wide the iron lining of the way to it is. */
export const liftFace = front + 0.12;
const reveal = 0.1;

/** Half how wide the hut stands, how far it reaches behind the car, its height, and the step up into it. */
const hut = { half: 1.62, back: 1.78, face: liftFace, high: 3.05, step: 0.09 } as const;

/** How much room a hut takes up, along x and z, its door shut. */
export const liftHutSize: Vec2 = [hut.half * 2, hut.face * 2];

/** The car: teak to the hand rail and cream enamel over it, a ribbed iron floor, and one round lamp in its ceiling. */
const addCar = (context: ChunkContext): void => {
    const { mesh } = context;
    const { half: jamb, high } = doorway;
    const rail = 0.96;
    const panel = (from: Vec2, to: Vec2, [bottom, top]: Vec2) =>
        mesh.box(top <= rail ? 'teak' : 'paintCream', [from[0], bottom, from[1]], [to[0], top, to[1]], ['bottom']);
    for (const span of [
        [0, rail],
        [rail, height],
    ] satisfies Vec2[]) {
        for (const side of [-1, 1]) {
            const [x0, x1] = [Math.min(side * wide, side * (wide + wall)), Math.max(side * wide, side * (wide + wall))];
            panel([x0, -deep - wall], [x1, front], span);
            const [inner, outer] = [Math.min(side * jamb, side * wide), Math.max(side * jamb, side * wide)];
            panel([inner, deep], [outer, front], span);
        }
        panel([-wide, -deep - wall], [wide, -deep], span);
    }
    mesh.box('paintCream', [-jamb, high, deep], [jamb, height, front]);
    mesh.box('paintCream', [-wide, height, -deep], [wide, height + 0.08, deep], ['top']);
    mesh.box('metalDark', [-wide, -0.05, -deep], [wide, 0.004, deep], ['bottom']);
    mesh.box('chrome', [-jamb, -0.05, deep], [jamb, 0.012, liftFace], ['bottom']);
    for (const side of [-1, 1]) {
        const [x0, x1] = [side * jamb, side * (jamb + reveal)].sort((a, b) => a - b);
        mesh.box('metalDark', [x0, 0, front], [x1, high + reveal, liftFace], ['bottom']);
    }
    mesh.box('metalDark', [-jamb, high, front], [jamb, high + reveal, liftFace]);
    for (let rib = 0; rib < 12; rib++) {
        const z = -deep + 0.1 + rib * 0.2;
        mesh.box('metalPaint', [-wide + 0.04, 0.004, z - 0.03], [wide - 0.04, 0.01, z + 0.03], ['bottom']);
    }
    const handrail = (from: Vec3, to: Vec3) => mesh.tube('brass', from, to, 0.017, 6, true);
    for (const side of [-1, 1])
        handrail([side * (wide - 0.06), rail, -deep + 0.1], [side * (wide - 0.06), rail, deep - 0.25]);
    handrail([-wide + 0.1, rail, -deep + 0.06], [wide - 0.1, rail, -deep + 0.06]);
    addButtons(context);
    addGlow(context, 'bulbWarm', { behavior: steadyLight, lightPosition: [0, height - 0.35, 0], candela: 9 }, (slot) =>
        mesh.cylinder(slot, [0, 0], 0.16, [height - 0.05, height - 0.01], { segments: 16 }),
    );
    mesh.torus('brass', [0, height - 0.03, 0], 0.18, 0.018, { axis: 'y' });
};

/** Two buttons beside the door, one over the other, the upper of them lit, and a dial over them that has stopped between floors. */
const addButtons = (context: ChunkContext): void => {
    const { mesh } = context;
    const x = (doorway.half + wide) / 2;
    const face = deep - 0.012;
    mesh.box('brass', [x - 0.075, 1.02, face], [x + 0.075, 1.34, deep], ['s']);
    mesh.tube('bulbWarm', [x, 1.25, face], [x, 1.25, face - 0.014], 0.024, 10, true);
    mesh.tube('darkPaint', [x, 1.12, face], [x, 1.12, face - 0.014], 0.024, 10, true);
    mesh.tube('paintCream', [x, 1.6, deep], [x, 1.6, face], 0.09, 16, true);
    mesh.torus('brass', [x, 1.6, face], 0.09, 0.01, { axis: 'z' });
    mesh.orientedBox('darkPaint', [x + 0.022, 1.622, face - 0.006], [0.075, 0.009, 0.004], [0, 0, 0.78]);
};

/** The iron door, painted once in the green of a way out, with a bar to push it by on the inside. It stands open. */
const hangLiftDoor = (context: ChunkContext, face: number): string => {
    const { mesh } = context;
    const reach = doorway.half + 0.05;
    addPropDoor(
        context,
        doorwayOnFace([-reach, reach], [0.012, doorway.high + 0.05], face),
        { style: 'metal', stands: 1.75, widest: 1.75 },
        () => {
            mesh.roundedBox('paintGreen', [-reach, 0.012, face], [reach, doorway.high + 0.05, face + 0.05], 0.01, 1);
            for (const [y0, y1] of [
                [0.12, 0.9],
                [1.18, 1.94],
            ])
                mesh.box(
                    'metalDark',
                    [-reach + 0.1, y0, face - 0.003],
                    [reach - 0.1, y1, face + 0.053],
                    ['top', 'bottom'],
                );
            for (const out of [-1, 1]) {
                const z = out > 0 ? face + 0.11 : face - 0.06;
                mesh.tube('wornSteel', [-reach + 0.16, 1.04, z], [reach - 0.12, 1.04, z], 0.016, 6, true);
                for (const x of [-reach + 0.2, reach - 0.16])
                    mesh.tube('wornSteel', [x, 1.04, face + 0.025], [x, 1.04, z], 0.011, 5);
            }
        },
    );
    return context.lastDoorKey ?? '';
};

const addCarColliders = (context: ChunkContext, face: number): void => {
    for (const side of [-1, 1]) {
        const between = (one: number, other: number) => ({ x0: Math.min(one, other), x1: Math.max(one, other) });
        context.addWallCollider({ ...between(side * wide, side * (wide + wall)), z0: -front, z1: face });
        context.addWallCollider({ ...between(side * doorway.half, side * wide), z0: deep, z1: face });
    }
    context.addWallCollider({ x0: -wide, x1: wide, z0: -front, z1: -deep });
    context.addFloorRegion({ x0: -wide, x1: wide, z0: -deep, z1: deep }, 0);
    context.addFloorRegion({ x0: -doorway.half, x1: doorway.half, z0: deep, z1: face + 0.2 }, 0);
};

/**
 * Sets a lift down with the middle of its car at `position`, its door standing open. Whatever it stands in goes round it. Inside,
 * both of its ends are alike to the last screw. Its door looks `turns` quarter
 * turns from +z in the room, whatever frame the lift stands in.
 */
export const addDeepLift = (context: ChunkContext, position: Vec2, turns: QuarterTurns): void =>
    context.withFrame({ position, turns: 0, elevation: 0, decay: 'whole' }, () => {
        addCar(context);
        addCarColliders(context, liftFace);
        const lift = hangLiftDoor(context, liftFace);
        context.addRefuge({ x0: -wide, x1: wide, z0: -front, z1: liftFace }, height, lift);
        context.setLock({ end: 'lift', middle: [0, 0, 0], turns, doors: { lift } });
    });

/** What lies on the roof of a hut, and how thick. */
const onRoof = (context: ChunkContext): void => {
    const { mesh, random, info } = context;
    if (info.record.zone !== 'winter') return;

    const reach = hut.half + 0.16;
    mesh.roundedBox(
        'winterSnow',
        [-reach, hut.high + 0.15, -hut.back - 0.14],
        [reach, hut.high + random.range(0.34, 0.46), hut.face + 0.14],
        0.1,
        3,
    );
};

/**
 * The hut a lift comes up in: a box of brick with a slab for a roof, slats high in its sides for the air of the shaft, and a lamp
 * over its door that has never been turned off. There is nothing else to say what it is for.
 */
export const addLiftHut = (context: ChunkContext, placement: PropPlacement): void => {
    const ground = context.groundHeight(placement.position);
    context.withFrame({ ...placement, elevation: ground + hut.step, decay: 'whole' }, () => {
        const { mesh } = context;
        const { half: across, back, face, high } = hut;
        const foot = -0.7;
        const brick = (from: Vec3, to: Vec3) => mesh.box('brickRed', from, to, ['top', 'bottom']);
        for (const side of [-1, 1]) {
            const [x0, x1] = [
                Math.min(side * across, side * (wide + wall)),
                Math.max(side * across, side * (wide + wall)),
            ];
            brick([x0, foot, -back], [x1, high, face]);
            context.addWallCollider({ x0, x1, z0: -back, z1: face });
            const jamb = [side * (doorway.half + reveal), side * (wide + wall)].sort((a, b) => a - b);
            brick([jamb[0], foot, front], [jamb[1], high, face]);
            for (let slat = 0; slat < 6; slat++)
                mesh.orientedBox(
                    'metalDark',
                    [side * (across + 0.01), 2.56 + slat * 0.06, -0.7],
                    [0.05, 0.012, 0.9],
                    [0, 0, side * 0.6],
                );
            mesh.box(
                'darkPaint',
                [side > 0 ? across : -across - 0.004, 2.52, -1.16],
                [side > 0 ? across + 0.004 : -across, 2.9, -0.24],
            );
        }
        brick([-across, foot, -back], [across, high, -front]);
        context.addWallCollider({ x0: -across, x1: across, z0: -back, z1: -front });
        mesh.box(
            'brickRed',
            [-doorway.half - reveal, doorway.high + reveal, front],
            [doorway.half + reveal, high, face],
            ['top'],
        );
        mesh.box(
            'concrete',
            [-doorway.half - 0.16, doorway.high, face],
            [doorway.half + 0.16, doorway.high + 0.16, face + 0.03],
        );
        mesh.box('concrete', [-across - 0.2, high, -back - 0.2], [across + 0.2, high + 0.16, face + 0.3]);
        mesh.box('concrete', [-0.8, foot, face], [0.8, 0, face + 0.75], ['bottom']);
        context.addFloorRegion({ x0: -0.8, x1: 0.8, z0: face, z1: face + 0.75 }, 0);
        mesh.box('metalDark', [-0.07, 2.42, face], [0.07, 2.56, face + 0.1]);
        addGlow(
            context,
            'ledGreen',
            { behavior: steadyLight, lightPosition: [0, 2.4, face + 0.5], candela: 3 },
            (slot) => mesh.ellipsoid(slot, [0, 2.47, face + 0.13], [0.1, 0.07, 0.07], [0, 1, 0]),
        );
        onRoof(context);
        addDeepLift(context, [0, 0], placement.turns);
        context.addSight([0, face], 1.8, 'wondrous');
    });
};
