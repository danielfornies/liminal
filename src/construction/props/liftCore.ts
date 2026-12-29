import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { raisedFrame } from '../elements/fixings';
import { addGlow } from '../elements/lighting';
import { addPaintedDoor, doorwayOnFace } from '../elements/paintedDoors';
import type { MeshBatcher } from '../MeshBatcher';

/** The block of stone a hotel's lifts go up and down in, its doors on both long faces and a dial over each. */

/** From the middle of one lift to the middle of the next, half the depth of the block, and the size of a doorway. */
const pitch = 1.9;
const depth = 1.9;
const doorHalf = 0.55;
const doorTop = 2.25;

/** How long a block of `lifts` side by side is. */
export const liftCoreLength = (lifts: number): number => lifts * pitch + 0.4;

/** A half-round dial over the door at `x` on the face at `z`, its hand at `floor`, from 0 at the left to 1 at the right. */
const drawDial = (context: ChunkContext, x: number, z: number, floor: number): void => {
    const { mesh } = context;
    const y = 2.62;
    const around = (radius: number, angle: number, out: number): Vec3 => [
        x - Math.cos(angle) * radius,
        y + Math.sin(angle) * radius,
        z + out,
    ];
    const angles = Array.from({ length: 13 }, (_, step) => (step / 12) * Math.PI);
    const arc = (radius: number, out: number) => angles.map((angle) => around(radius, angle, out));
    mesh.strip('brass', arc(0.46, 0.012), arc(0.4, 0.012), [0, 0, 1]);
    mesh.strip('marbleWhite', arc(0.4, 0.01), arc(0.001, 0.01), [0, 0, 1]);
    for (let mark = 0; mark <= 8; mark++) {
        const angle = (mark / 8) * Math.PI;
        mesh.orientedBox('grandEbony', around(0.34, angle, 0.014), [0.07, 0.014, 0.006], [0, 0, -angle]);
    }
    const angle = floor * Math.PI;
    mesh.orientedBox('brass', around(0.14, angle, 0.022), [0.32, 0.022, 0.008], [0, 0, -angle]);
    mesh.box('brass', [x - 0.48, y - 0.05, z], [x + 0.48, y, z + 0.03], ['n']);
};

/** The two leaves of a lift that is somewhere else, on the face at `z`, which rattle when they are tried. */
const addShutLift = (context: ChunkContext, x: number, z: number): void =>
    addPaintedDoor(
        context,
        doorwayOnFace([x - doorHalf, x + doorHalf], [0, doorTop], z),
        { style: 'metal', motion: 'slide' },
        () => {
            const { mesh } = context;
            mesh.box('chrome', [x - doorHalf, 0, z], [x + doorHalf, doorTop, z + 0.015], ['n', 'bottom']);
            mesh.box('grandEbony', [x - 0.008, 0, z + 0.015], [x + 0.008, doorTop, z + 0.018], ['n']);
            // Rays of brass opening upwards from the foot of the seam.
            for (const lean of [-0.42, -0.21, 0.21, 0.42])
                mesh.orientedBox(
                    'brass',
                    [x + lean * 0.55, 1.12, z + 0.018],
                    [0.018, 2.1, 0.008],
                    [0, 0, -Math.atan(lean * 0.5)],
                );
        },
    );

/** What the waiting car at `x` is fitted out with, from its `back` to its `front`: panels in brass beading, a skirting, a frame round its lit ceiling, and a column of buttons. */
const panelLift = (mesh: MeshBatcher, x: number, [back, front]: Vec2, half: number): void => {
    const deep = front - 0.16 - back;
    for (const side of [-1, 1]) {
        // The frame's x runs along the wall, and its z out of it into the car.
        const face = {
            position: [x + side * (half - 0.03), back + deep / 2] satisfies Vec2,
            turns: side > 0 ? 3 : 1,
        } as const;
        mesh.withFrame(face, () => {
            const along = deep / 2;
            for (const [from, to] of [
                [-along + 0.06, -0.03],
                [0.03, along - 0.06],
            ]) {
                raisedFrame(mesh, 'brass', [from, 0.2], [to, 0.84], 0, { width: 0.014, proud: 0.006 });
                raisedFrame(mesh, 'brass', [from, 1.08], [to, 2.24], 0, { width: 0.014, proud: 0.006 });
            }
            mesh.box('grandEbony', [-along, 0, 0], [along, 0.13, 0.016], ['n', 'bottom']);
            for (const reach of [-along + 0.22, along - 0.3])
                mesh.tube('brass', [reach, 0.95, 0], [reach, 0.95, 0.06], 0.01, 5);
            if (side < 0) return;

            mesh.box('brass', [-along + 0.03, 1.0, 0.004], [-along + 0.2, 1.6, 0.016], ['n']);
            for (let button = 0; button < 10; button++) {
                const [across, up] = [-along + 0.08 + (button % 2) * 0.07, 1.08 + Math.floor(button / 2) * 0.09];
                mesh.tube(
                    button === 7 ? 'bulbWarm' : 'grandEbony',
                    [across, up, 0.016],
                    [across, up, 0.023],
                    0.019,
                    8,
                    true,
                );
            }
        });
    }
    mesh.box('grandEbony', [x - half, 0, back + 0.03], [x + half, 0.13, back + 0.046], ['n', 'bottom']);
    mesh.withFrame({ position: [x, back + 0.03], turns: 0 }, () => {
        raisedFrame(mesh, 'brass', [-half + 0.08, 1.06], [half - 0.08, 2.24], 0, { width: 0.05, proud: 0.022 });
        raisedFrame(mesh, 'brass', [-half + 0.08, 0.2], [half - 0.08, 0.84], 0, { width: 0.014, proud: 0.006 });
        mesh.tube('brass', [-half + 0.09, 0.95, 0.09], [half - 0.09, 0.95, 0.09], 0.018, 6);
    });
    for (const bar of [0.02, deep / 3, (deep / 3) * 2, deep - 0.02])
        mesh.box('brass', [x - half, 2.345, back + bar - 0.02], [x + half, 2.38, back + bar + 0.02], ['top', 'e', 'w']);
    for (const bar of [-half + 0.02, 0, half - 0.02])
        mesh.box('brass', [x + bar - 0.02, 2.345, back], [x + bar + 0.02, 2.38, back + deep], ['top', 'n', 's']);
    mesh.box('brass', [x - doorHalf, 0, front - 0.17], [x + doorHalf, 0.018, front], ['bottom']);
};

/** The car that is waiting: its doors gone back into the wall, and a panelled box lit from its whole ceiling. */
const addWaitingLift = (context: ChunkContext, x: number, front: number): void => {
    const { mesh } = context;
    const back = front - 1.55;
    const half = 0.75;
    mesh.box('grandOak', [x - half, 0, back], [x + half, 2.4, back + 0.03], ['n']);
    for (const side of [-1, 1]) {
        mesh.box('grandOak', [x + side * half, 0, back], [x + side * (half - 0.03), 2.4, front - 0.16]);
        mesh.tube(
            'brass',
            [x + side * (half - 0.09), 0.95, back + 0.12],
            [x + side * (half - 0.09), 0.95, front - 0.3],
            0.018,
            6,
        );
    }
    mesh.box('chrome', [x - half + 0.12, 1.1, back + 0.03], [x + half - 0.12, 2.2, back + 0.04], ['n']);
    mesh.withoutHolding(() => panelLift(mesh, x, [back, front], half));
    mesh.level('velvet', { x0: x - half, x1: x + half, z0: back, z1: front }, 0.012);
    addGlow(
        context,
        'backlitPanesWarm',
        { behavior: steadyLight, lightPosition: [x, 1.9, front - 0.75], candela: 8 },
        (slot) => mesh.level(slot, { x0: x - half, x1: x + half, z0: back, z1: front }, 2.38, 'down'),
    );
};

/** One long face of the block at z = `depth`, looking along +z: a doorway to each lift, one of them perhaps `waiting`. */
const addLiftFront = (context: ChunkContext, lifts: number, waiting: number | undefined, stone: MaterialKey): void => {
    const { mesh, random } = context;
    for (let lift = 0; lift < lifts; lift++) {
        const x = (lift - (lifts - 1) / 2) * pitch;
        for (const side of [-1, 1])
            mesh.box('brass', [x + side * doorHalf, 0, depth], [x + side * (doorHalf + 0.07), doorTop, depth + 0.035]);
        mesh.box('brass', [x - doorHalf - 0.07, doorTop, depth], [x + doorHalf + 0.07, doorTop + 0.07, depth + 0.035]);
        drawDial(context, x, depth, lift === waiting ? 0 : random.range(0.12, 1));
        if (lift === waiting) addWaitingLift(context, x, depth);
        else addShutLift(context, x, depth);
        if (lift < lifts - 1)
            mesh.box(stone, [x + pitch / 2 - 0.12, 0, depth], [x + pitch / 2 + 0.12, 3.3, depth + 0.06], ['n']);
    }
};

/**
 * A block of `lifts` a side standing free in the middle of a landing, long along x and `height` tall, faced in `stone`
 * over a dark foot. Every dial stands at another floor. One car on the +z side is here, open and lit.
 */
export const addLiftCore = (
    context: ChunkContext,
    placement: PropPlacement,
    { lifts, height, stone }: { lifts: number; height: number; stone: MaterialKey },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const half = liftCoreLength(lifts) / 2;
        const waiting = random.integer(0, lifts - 1);
        const at = (waiting - (lifts - 1) / 2) * pitch;
        const mouth: Vec2 = [at - doorHalf, at + doorHalf];
        const inside: Vec2 = [at - 0.75, at + 0.75];
        const back = depth - 1.55;
        const solid = (x: Vec2, y: Vec2, z: Vec2, hidden: ('top' | 'bottom' | 'n' | 's')[] = []) =>
            mesh.box(stone, [x[0], y[0], z[0]], [x[1], y[1], z[1]], ['bottom', ...hidden]);
        solid([-half, half], [0, height], [-depth, back]);
        solid([-half, inside[0]], [0, height], [back, depth]);
        solid([inside[1], half], [0, height], [back, depth]);
        solid(inside, [2.4, height], [back, depth]);
        for (const side of [0, 1] as const) solid([inside[side], mouth[side]], [0, 2.4], [depth - 0.16, depth]);
        mesh.box(stone, [mouth[0], doorTop, depth - 0.16], [mouth[1], 2.4, depth]);
        for (const y of [height - 0.5, height - 0.22])
            mesh.box('brass', [-half - 0.03, y, -depth - 0.03], [half + 0.03, y + 0.05, depth + 0.03]);
        addLiftFront(context, lifts, waiting, stone);
        context.withFrame({ position: [0, 0], turns: 2 }, () => addLiftFront(context, lifts, undefined, stone));
        const collide = (x: Vec2, z: Vec2) => context.addBoxCollider({ x0: x[0], z0: z[0], x1: x[1], z1: z[1] });
        collide([-half, half], [-depth - 0.05, back]);
        collide([-half, inside[0]], [back, depth + 0.05]);
        collide([inside[1], half], [back, depth + 0.05]);
        for (const side of [0, 1] as const)
            collide(
                [Math.min(inside[side], mouth[side]), Math.max(inside[side], mouth[side])],
                [depth - 0.16, depth + 0.05],
            );
    });
