import type { ChunkContext } from '../../construction/ChunkContext';
import { addRockPool, ragged } from '../../construction/elements/rock';
import { addTicketBooth, addToppledWheel, rustStripes } from '../../construction/props/fairProps';
import { boundsOf } from '../../shared/geometry';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { plantAt } from './openLand';
import { axisFrame, forwardOf, preferredAxis, randomTurns, turnsToward } from './recipes';

/** The line of a swan's neck, forward and up from the boat, and how thick it is at each point. */
const neckLine: readonly (readonly [number, number, number])[] = [
    [0.72, 0.42, 0.26],
    [1.06, 0.72, 0.2],
    [1.2, 1.12, 0.155],
    [1.08, 1.52, 0.13],
    [0.94, 1.86, 0.115],
    [0.98, 2.16, 0.11],
    [1.16, 2.32, 0.12],
];

/** A wing folded along the side of the boat at `side`: long pinions, one over the next, ending in points behind. */
const wing = ({ mesh }: ChunkContext, side: number): void => {
    for (let feather = 0; feather < 4; feather++) {
        const [low, long] = [0.62 - feather * 0.13, 1.32 - feather * 0.2];
        const x = side * (0.66 + feather * 0.035);
        const outline: Vec2[] = [
            [low - 0.12, 0.5],
            [low + 0.16, 0.42],
            [low + 0.24, -0.35],
            [low + 0.34 - feather * 0.05, -long],
            [low + 0.02, -0.45],
        ];
        for (const facing of [-1, 1])
            for (let corner = 1; corner + 1 < outline.length; corner++)
                mesh.triangle(
                    'clownWhite',
                    [outline[0], outline[corner], outline[corner + 1]].map(
                        ([y, z]): Vec3 => [x + facing * 0.012 + side * (0.5 - z) * 0.05, y, z],
                    ) as [Vec3, Vec3, Vec3],
                    [facing, 0, 0],
                );
    }
};

/** A pedal boat got up as a swan, swimming toward +z of the frame, its paint gone green at the waterline; `headless` has lost its neck. */
const swanBoat = (context: ChunkContext, headless: boolean): void => {
    const { mesh } = context;
    mesh.ellipsoid('clownWhite', [0, 0.14, 0], [0.68, 0.44, 1.3], [0, 1, 0], 0, 16);
    mesh.ellipsoid('sewerSlime', [0, 0.02, 0], [0.7, 0.3, 1.32], [0, 1, 0], 0, 14);
    mesh.box('metalDark', [-0.45, 0.3, -0.55], [0.45, 0.59, 0.4], ['bottom']);
    mesh.box('fairRed', [-0.42, 0.59, -0.5], [0.42, 0.66, -0.1]);
    mesh.orientedBox('fairRed', [0, 0.86, -0.58], [0.86, 0.46, 0.06], [-0.22, 0, 0]);
    // The tail, a fan of quills cocked up behind.
    for (const quill of [-2, -1, 0, 1, 2]) {
        const [x, up] = [quill * 0.13, 0.86 - Math.abs(quill) * 0.11];
        for (const facing of [-1, 1])
            mesh.triangle(
                'clownWhite',
                [
                    [x - 0.13, 0.36, -0.86],
                    [x + 0.13, 0.36, -0.86],
                    [x * 1.7, up, -1.66 + Math.abs(quill) * 0.1],
                ],
                [0, facing * 0.8, facing * 0.6],
            );
    }
    for (const side of [-1, 1]) wing(context, side);
    if (headless) {
        mesh.tube('metalRust', [0, 0.4, 0.75], [0.04, 0.98, 1.02], 0.03, 5);
        return;
    }
    for (let joint = 0; joint + 1 < neckLine.length; joint++) {
        const [a, b] = [neckLine[joint], neckLine[joint + 1]];
        mesh.taperedTube('clownWhite', [0, a[1], a[0]], [0, b[1], b[0]], [a[2], b[2]], 9);
        mesh.sphere('clownWhite', [0, b[1], b[0]], b[2], 9);
    }
    mesh.ellipsoid('clownWhite', [0, 2.32, 1.24], [0.12, 0.13, 0.21], [0, 1, 0], 0, 10);
    mesh.taperedTube('fairYellow', [0, 2.3, 1.38], [0, 2.17, 1.74], [0.075, 0.012], 5);
    mesh.ellipsoid('darkPaint', [0, 2.38, 1.41], [0.05, 0.05, 0.07], [0, 1, 0], 0, 6);
    for (const side of [-1, 1]) mesh.sphere('darkPaint', [side * 0.1, 2.38, 1.31], 0.026, 6);
};

/** A swan boat at `at`, turned to look at `toward`; those afloat dip on the water, each in its own time. */
const float = (context: ChunkContext, at: Vec2, toward: Vec2, sunk: number, headless: boolean): void => {
    const { mesh, random } = context;
    const yaw = Math.atan2(toward[0] - at[0], toward[1] - at[1]);
    const pose = { yaw, roll: sunk ? random.pick([-1, 1]) * 0.35 : 0, pitch: sunk ? 0.18 : 0 };
    mesh.withFrame(
        { position: at, turns: 0, pose },
        () =>
            mesh.driven(
                {
                    kind: 'rock',
                    pivot: [0, 0, 0],
                    axis: [0, 0, 1],
                    angle: sunk ? 0 : 0.03,
                    rate: random.range(0.12, 0.2),
                    phase: random.next(),
                },
                () => swanBoat(context, headless),
            ),
        -0.08 - sunk,
    );
    context.addCircleCollider(at, 0.95, { bottom: -1, top: 1.2 });
};

/** The landing: planks out over the water from the bank to `end`, on posts. */
const jetty = (context: ChunkContext, from: Vec2, end: Vec2): void => {
    const { mesh, random } = context;
    const length = Math.hypot(end[0] - from[0], end[1] - from[1]);
    const [ux, uz] = [(end[0] - from[0]) / length, (end[1] - from[1]) / length];
    const at = (along: number, across: number): Vec2 => [
        from[0] + ux * along - uz * across,
        from[1] + uz * along + ux * across,
    ];
    for (let along = 0; along < length - 0.1; along += 0.24) {
        if (random.chance(0.05)) continue;

        const [x, z] = at(along + 0.11, 0);
        const turn = -Math.atan2(uz, ux) + random.range(-0.03, 0.03);
        mesh.orientedBox('plankOld', [x, 0.06, z], [0.2, 0.05, 1.7], [0, turn, 0]);
    }
    for (let along = 0.5; along < length; along += 1.5)
        for (const across of [-0.78, 0.78])
            mesh.cylinder('plankOld', at(along, across), 0.07, [-0.6, 0.55], { segments: 6 });
    const corners = [at(0, -0.85), at(length, -0.85), at(length, 0.85), at(0, 0.85)];
    context.addFloorPolygon(corners.map(([x, z]): Vec3 => [x, 0.085, z]));
};

/**
 * The boating lake of the park, its water gone the green of old bottles, and the swans nobody hired still out on it. All of
 * them have come round to face the end of the landing, the sunk one too, and the one with no head.
 */
export const swanLake: Archetype = {
    zone: 'ghostPark',
    label: 'Boating lake',
    weight: 1.7,
    takesStairs: false,
    build: (context) => {
        const { size, random, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const towards = random.pick([-1, 1]);
        const centre = frame.point(size / 2 - towards * 0.4, size / 2 + random.range(-0.6, 0.6));
        const radii: Vec2 = frame.axis === 'x' ? [5.9, 5.1] : [5.1, 5.9];
        // Before the lake, whose rim takes the floor of all four corners round it.
        const booth = frame.point(size / 2 + towards * 5.9, size / 2 - 5.7);
        if (placement.claim(rectAround(booth, 0.95), { ignoreCorners: true }))
            addTicketBooth(
                context,
                { position: booth, turns: turnsToward([centre[0] - booth[0], centre[1] - booth[1]]) },
                random.pick(rustStripes),
                'dark',
            );
        const shore = ragged(context, centre, radii, { rough: 0.06, corners: 22 });
        addRockPool(context, shore, { depth: 0.4, rim: 'concrete', water: 'bogWater', bed: 'caveSand' });
        const bank = frame.point(size / 2 + towards * 6.4, size / 2);
        const end = frame.point(size / 2 + towards * 2.3, size / 2);
        jetty(context, bank, end);
        let afloat = 0;
        const taken: Vec2[] = [];
        for (let attempt = 0; attempt < 80 && afloat < 6; attempt++) {
            const [angle, out] = [random.range(0, Math.PI * 2), Math.sqrt(random.next()) * 0.74];
            const at: Vec2 = [
                centre[0] + Math.cos(angle) * radii[0] * out,
                centre[1] + Math.sin(angle) * radii[1] * out,
            ];
            const offLanding = Math.hypot(at[0] - end[0], at[1] - end[1]);
            const alongside = frame.axis === 'x' ? Math.abs(at[1] - end[1]) : Math.abs(at[0] - end[0]);
            const behind = towards * (frame.axis === 'x' ? at[0] - end[0] : at[1] - end[1]) > -0.5;
            if (offLanding < 2.6 || (behind && alongside < 2.4)) continue;
            if (taken.some((other) => Math.hypot(at[0] - other[0], at[1] - other[1]) < 2.7)) continue;

            taken.push(at);
            float(context, at, end, afloat === 2 ? 0.5 : 0, afloat === 4);
            afloat++;
        }
        context.addSight(end, 2.4, 'nostalgic');
    },
};

/**
 * The park's great wheel gone over: its rim still at the foot of the frame it hung in and the far side of it high over your
 * head, held where it is by the birches that have come up through the spokes.
 */
export const toppledWheel: Archetype = {
    zone: 'ghostPark',
    label: 'The wheel that went over',
    weight: 1.7,
    takesStairs: false,
    build: (context) => {
        const { size, random, placement } = context;
        const turns = randomTurns(random);
        const forward = forwardOf(turns).map((part) => -part);
        const radius = 6.3;
        const foot: Vec2 = [size / 2 - forward[0] * 4.2, size / 2 - forward[1] * 4.2];
        const at = (ahead: number, aside: number): Vec2 => [
            foot[0] + forward[0] * ahead - forward[1] * aside,
            foot[1] + forward[1] * ahead + forward[0] * aside,
        ];
        context.flatten(rectAround([size / 2, size / 2], size / 2 - 1.2));
        const tangle = boundsOf([at(-2.4, -radius), at(3.4, radius)]);
        placement.reserve(tangle);
        addToppledWheel(context, { position: foot, turns, decay: 'whole' }, radius, random.pick(rustStripes));
        // The birches that hold it up, tallest where it is highest.
        for (const [ahead, aside] of [
            [6.2, -3.4],
            [7.6, 1.2],
            [5.6, 3.9],
            [8.9, -1.6],
            [4.6, -0.6],
        ])
            plantAt(context, at(ahead + random.range(-0.3, 0.3), aside), 'birch', random.range(10, 13), 0.3);
        context.addSight([size / 2, size / 2], 3, 'sombre');
    },
};
