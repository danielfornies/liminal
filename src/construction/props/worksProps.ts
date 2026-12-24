import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { addSmoke } from '../elements/plumes';
import type { MeshBatcher } from '../MeshBatcher';
import type { Tempo } from './machineProps';
import { addArc } from './yardProps';

const turnRound = Math.PI * 2;

/** Someone asleep in a pod, seen as a shadow through its lit skin: curled up, knees drawn in, a line in the neck. */
const drawSleeper = (mesh: MeshBatcher): void => {
    mesh.ellipsoid('greasyIron', [0, 0.36, 0.1], [0.12, 0.15, 0.13], [0, 1, 0], 0, 6);
    mesh.ellipsoid('greasyIron', [0, 0.02, 0.02], [0.17, 0.3, 0.13], [0, 1, 0.25], 0, 6);
    for (const x of [-0.09, 0.09]) {
        mesh.tube('greasyIron', [x, -0.2, 0], [x * 1.2, 0, 0.24], 0.06, 4);
        mesh.tube('greasyIron', [x * 1.2, 0, 0.24], [x, -0.36, 0.16], 0.05, 4);
    }
};

/**
 * A tower of pods: a black spine as tall as the hall with a ring of pods on arms at every storey, each a red skin
 * of a thing with someone asleep in it, fed by a cable as thick as an arm. Returns points on its spine for cables.
 */
export const addPodTower = (
    context: ChunkContext,
    placement: PropPlacement,
    { height, around, out }: { height: number; around: number; out: number },
): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        mesh.cylinder('sootyIron', [0, 0], 0.85, [0, 0.5], { segments: 12 });
        mesh.cylinder('greasyIron', [0, 0], 0.5, [0.5, height], { segments: 12, capped: false });
        for (let rib = 0; rib < 6; rib++) {
            const angle = (rib / 6) * turnRound;
            const at: Vec2 = [Math.cos(angle) * 0.55, Math.sin(angle) * 0.55];
            mesh.tube('cable', [at[0], 0.4, at[1]], [at[0], height, at[1]], 0.07 + (rib % 2) * 0.05, 6);
        }
        const storey = 1.85;
        const storeys = Math.floor((height - 1.4) / storey);
        // Only the lowest rings are ever seen close.
        const near = 5;
        for (let level = 0; level < storeys; level++) {
            const y = 1.5 + level * storey;
            const round = level < near ? 9 : 6;
            mesh.cylinder('sootyIron', [0, 0], 0.68, [y - 0.75, y - 0.6], { segments: 10, capped: level < near });
            for (let pod = 0; pod < around; pod++) {
                const angle = ((pod + (level % 2) * 0.5) / around) * turnRound;
                const [x, z] = [Math.sin(angle) * out, Math.cos(angle) * out];
                mesh.tube('sootyIron', [x * 0.4, y - 0.68, z * 0.4], [x, y - 0.62, z], 0.05, 4);
                const empty = random.chance(0.12);
                mesh.withFrame(
                    { position: [x, z], turns: 0, pose: { yaw: angle } },
                    () => {
                        // A cradle behind, and the skin before it: only the front half is lit.
                        mesh.ellipsoid('podShell', [0, 0, -0.1], [0.42, 0.68, 0.34], [0, 1, 0], 0, round);
                        if (!empty) mesh.ellipsoid('podGlow', [0, 0, 0], [0.34, 0.6, 0.27], [0, 1, 0], 0, round);
                        if (!empty && level < near)
                            mesh.withFrame({ position: [0, 0.14], turns: 0 }, () => drawSleeper(mesh));
                        mesh.tube('cable', [0, 0.6, -0.1], [0, 0.95, -out * 0.55], 0.05, 4);
                    },
                    y,
                );
            }
            if (level % 3 === 1)
                context.addLight([0, y, out + 0.7], {
                    color: 0xff5a4a,
                    candela: 9,
                    behavior: { kind: 'pulse', periodSeconds: 5.5, minimum: 0.6 },
                });
            anchors.push(mesh.toChunk([0.55, y + 0.4, 0]));
        }
        context.addCircleCollider([0, 0], 0.9);
        context.addCircleCollider([0, 0], out + 0.42, { bottom: 0.7 });
    });
    return anchors;
};

/** A dial facing +z, its needle trembling round a number it should not be at. */
const drawDial = (mesh: MeshBatcher, [x, y, z]: Vec3, radius: number, tempo: Tempo): void => {
    mesh.tube('sootyIron', [x, y, z], [x, y, z + 0.03], radius * 1.12, 14, true);
    mesh.tube('plasticWhite', [x, y, z + 0.03], [x, y, z + 0.034], radius, 14, true);
    mesh.driven({ kind: 'rock', pivot: [x, y, z], axis: [0, 0, 1], angle: 0.5, ...tempo }, () =>
        mesh.orientedBox(
            'warningPaint',
            [x, y + radius * 0.35, z + 0.042],
            [radius * 0.09, radius * 0.9, 0.006],
            [0, 0, 0],
        ),
    );
};

/**
 * The wall of a reactor's control room, `width` along x, its back to a wall at -z: a round map of the core in
 * coloured lamps, far too many of them red, between rows of dials whose needles will not settle.
 */
export const addReactorWall = (context: ChunkContext, placement: PropPlacement, width: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const [half, top] = [width / 2, 4.1];
        mesh.box('machineGreen', [-half, 0, 0], [half, top, 0.3], ['bottom', 'n']);
        mesh.box('sootyIron', [-half, top, -0], [half, top + 0.1, 0.38], ['n']);
        mesh.box('sootyIron', [-half, 0.02, 0.3], [half, 0.16, 0.34], ['n']);
        const [middle, core, cell] = [2.35, 1.42, 0.13];
        mesh.tube('sootyIron', [0, middle, 0.3], [0, middle, 0.325], core + 0.12, 28, true);
        const reach = Math.floor(core / cell);
        const hot: Vec2 = [random.range(-0.6, 0.6), random.range(-0.5, 0.5)];
        for (let column = -reach; column <= reach; column++)
            for (let row = -reach; row <= reach; row++) {
                const [x, y] = [column * cell, row * cell];
                if (Math.hypot(x, y) > core) continue;

                const heat = 1 - Math.hypot(x - hot[0], y - hot[1]) / 1.1 + random.range(-0.35, 0.35);
                const lamp =
                    heat > 0.45
                        ? 'warningRed'
                        : heat > 0.15
                          ? 'warningAmber'
                          : random.chance(0.5)
                            ? 'screenGreen'
                            : 'insulatorGlaze';
                const [a, b] = [cell * 0.4, 0.328];
                mesh.quad(
                    lamp,
                    [
                        [x - a, middle + y - a, b],
                        [x + a, middle + y - a, b],
                        [x + a, middle + y + a, b],
                        [x - a, middle + y + a, b],
                    ],
                    [0, 0, 1],
                );
            }
        for (const side of [-1, 1]) {
            const [from, to] = [core + 0.55, half - 0.35];
            const columns = Math.max(0, Math.floor((to - from) / 0.5) + 1);
            for (let column = 0; column < columns; column++)
                for (let row = 0; row < 5; row++)
                    drawDial(mesh, [side * (from + column * 0.5), 1.25 + row * 0.55, 0.3], 0.18, {
                        rate: random.range(0.15, 1.4),
                        phase: random.next(),
                    });
        }
        context.addLight([0, middle, 1.5], {
            color: 0xffa04a,
            candela: 12,
            behavior: { kind: 'pulse', periodSeconds: 1.6, minimum: 0.45 },
        });
        context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: 0.38 });
    });

/**
 * A control desk `length` along x, someone's place on its +z side: a sloped panel of buttons, keys and small dials
 * in hospital green, and a row of screens or lamps along its brow.
 */
export const addControlDesk = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const half = length / 2;
        mesh.box('machineGreen', [-half, 0, -0.4], [half, 0.72, 0.15], ['bottom']);
        mesh.box('machineGreen', [-half, 0.72, -0.4], [half, 1.18, -0.16]);
        const slope = -0.42;
        mesh.withFrame(
            { position: [0, 0.12], turns: 0, pose: { pitch: -slope * 0.5 } },
            () => {
                mesh.box('sootyIron', [-half, -0.03, -0.32], [half, 0.02, 0.36]);
                for (let x = -half + 0.12; x < half - 0.08; x += 0.1)
                    for (let row = 0; row < 5; row++) {
                        if (random.chance(0.22)) continue;

                        const z = -0.24 + row * 0.12;
                        const key = random.weighted({
                            plasticWhite: 5,
                            greasyIron: 4,
                            warningRed: 0.7,
                            warningAmber: 0.6,
                            screenGreen: 0.8,
                        });
                        mesh.box(key, [x - 0.028, 0.02, z - 0.028], [x + 0.028, 0.045, z + 0.028], ['bottom']);
                    }
            },
            0.8,
        );
        for (let x = -half + 0.35; x < half - 0.2; x += 0.62) {
            if (random.chance(0.6))
                drawDial(mesh, [x, 0.97, -0.16], 0.14, { rate: random.range(0.2, 1), phase: random.next() });
            else mesh.box('screenGreen', [x - 0.2, 0.84, -0.16], [x + 0.2, 1.1, -0.15], ['n']);
        }
        context.addBoxCollider({ x0: -half, z0: -0.4, x1: half, z1: 0.48 }, { top: 1.2 });
    });

/**
 * Switchgear along x, `count` cabinets of it with its back at -z: louvred doors, a lamp and a dial on each, one
 * hanging open on its burnt insides, and busbars along the top that arc. Returns points on the busbars for cables.
 */
export const addSwitchgear = (
    context: ChunkContext,
    placement: PropPlacement,
    count: number,
    arcs: boolean,
): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const [wide, deep, tall] = [0.9, 0.8, 2.3];
        const half = (count * wide) / 2;
        const broken = random.integer(0, count - 1);
        for (let index = 0; index < count; index++) {
            const [a, b] = [-half + index * wide + 0.01, -half + (index + 1) * wide - 0.01];
            const middle = (a + b) / 2;
            mesh.box(index % 3 === 2 ? 'sootyIron' : 'machineGreen', [a, 0, 0], [b, tall, deep], ['bottom']);
            if (index === broken) {
                mesh.box('greasyIron', [a + 0.06, 0.12, deep], [b - 0.06, tall - 0.12, deep + 0.012], ['n']);
                mesh.orientedBox(
                    'machineGreen',
                    [a - 0.02, tall / 2, deep + 0.36],
                    [0.04, tall - 0.3, 0.76],
                    [0, -0.35, 0],
                );
                for (let wire = 0; wire < 6; wire++)
                    mesh.tube(
                        random.pick(['cable', 'rustBright', 'warningPaint'] as const),
                        [middle + random.range(-0.3, 0.3), random.range(1.2, 2), deep],
                        [middle + random.range(-0.4, 0.4), random.range(0.05, 0.9), deep + random.range(0.1, 0.35)],
                        0.014,
                        4,
                    );
                continue;
            }
            for (let louvre = 0; louvre < 6; louvre++)
                mesh.box(
                    'greasyIron',
                    [a + 0.16, 0.3 + louvre * 0.08, deep],
                    [b - 0.16, 0.33 + louvre * 0.08, deep + 0.015],
                    ['n'],
                );
            mesh.box('greasyIron', [b - 0.14, 1.05, deep], [b - 0.1, 1.3, deep + 0.05], ['n']);
            drawDial(mesh, [middle, 1.72, deep], 0.15, { rate: random.range(0.2, 1.3), phase: random.next() });
            const lamp = random.pick(['warningRed', 'warningAmber', 'screenGreen'] as const);
            mesh.sphere(lamp, [a + 0.15, 2.1, deep + 0.02], 0.035, 6);
        }
        const bars = [-0.22, 0, 0.22].map((z) => deep / 2 + z);
        for (const z of bars) mesh.box('rustBright', [-half, tall + 0.42, z - 0.02], [half, tall + 0.5, z + 0.02]);
        for (let index = 0; index <= count; index += 2)
            for (const z of bars)
                mesh.cylinder('insulatorGlaze', [-half + index * wide * 0.999, z], 0.055, [tall, tall + 0.42], {
                    segments: 7,
                });
        if (arcs) {
            const x = random.range(-half + 0.5, half - 0.5);
            addArc(context, [x, tall + 0.5, bars[0]], [x + 0.35, tall + 0.5, bars[2]], 34);
        }
        for (const end of [-1, 0, 1]) anchors.push(mesh.toChunk([end * half * 0.95, tall + 0.5, bars[1]]));
        context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: deep });
    });
    return anchors;
};

/**
 * A ladle as big as a room hanging in its trunnions from two chains at `top`, tilted and rocking, its steel pouring
 * down into the mould under it. The mould stops anyone walking under the stream.
 */
export const addLadle = (
    context: ChunkContext,
    placement: PropPlacement,
    { top, tempo }: { top: number; tempo: Tempo },
): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const axle = 5.4;
        mesh.box('sootyIron', [-1.7, 0, -1.1], [1.7, 0.9, 2.5], ['bottom', 'top']);
        for (const [x0, x1, z0, z1] of [
            [-1.7, -1.35, -1.1, 2.5],
            [1.35, 1.7, -1.1, 2.5],
            [-1.35, 1.35, -1.1, -0.75],
            [-1.35, 1.35, 2.15, 2.5],
        ])
            mesh.box('greasyIron', [x0, 0.9, z0], [x1, 1.25, z1]);
        addGlow(context, 'moltenSteel', { lightPosition: [0, 2.2, 1.3], candela: 60 }, (slot) => {
            mesh.level(slot, { x0: -1.35, z0: -0.75, x1: 1.35, z1: 2.15 }, 1.02);
            // The stream: thick where it leaves the lip, drawn thin as it falls.
            mesh.taperedTube(slot, [0, axle + 0.5, 1.28], [0, axle - 0.6, 1.62], [0.2, 0.15], 8);
            mesh.taperedTube(slot, [0, axle - 0.6, 1.62], [0, 1.0, 1.72], [0.15, 0.09], 8);
        });
        mesh.driven({ kind: 'rock', pivot: [0, axle, 0], axis: [1, 0, 0], angle: 0.05, ...tempo }, () =>
            mesh.withFrame(
                { position: [0, 0], turns: 0, pose: { pitch: 0.62 } },
                () => {
                    mesh.lathe(
                        'sootyIron',
                        [0, 0, 0],
                        [
                            [0, -1.5],
                            [0.95, -1.45],
                            [1.12, -1.2],
                            [1.38, 1.15],
                            [1.5, 1.15],
                            [1.5, 1.35],
                            [1.24, 1.35],
                            [1.18, 0.7],
                        ],
                        18,
                    );
                    for (const y of [-0.7, 0.35])
                        mesh.cylinder('rustDeep', [0, 0], 1.36, [y, y + 0.18], { segments: 18 });
                    mesh.disc('moltenSteel', [0, 0], [0, 1.2], 0.85, 'up');
                },
                axle,
            ),
        );
        for (const x of [-1.62, 1.62]) {
            mesh.tube('wornSteel', [x * 0.8, axle, 0], [x * 1.08, axle, 0], 0.2, 10, true);
            mesh.box('hazardYellow', [x - 0.11, axle - 0.3, -0.2], [x + 0.11, axle + 2.6, 0.2]);
            mesh.tube('greasyIron', [x, axle + 2.5, 0], [x, top, 0], 0.05, 6);
        }
        mesh.box('hazardYellow', [-1.9, axle + 2.5, -0.3], [1.9, axle + 3.1, 0.3]);
        anchors.push(mesh.toChunk([-1.8, axle + 3, 0]), mesh.toChunk([1.8, axle + 3, 0]));
        addSmoke(
            context,
            [0, axle + 0.9, 0.4],
            { mouth: 0.7, opens: 2.6, height: Math.max(2.5, top - axle - 1.2), lean: [0.2, 0.3] },
            'ashSmoke',
        );
        context.addBoxCollider({ x0: -1.75, z0: -1.15, x1: 1.75, z1: 2.55 });
    });
    return anchors;
};

/** The boards round the edges of a crate and a strap across it, on both of its long faces, `deep` from its middle. */
const drawBands = (mesh: MeshBatcher, [x0, x1]: Vec2, [y0, y1]: Vec2, deep: number): void => {
    const board = 0.09;
    for (const side of [-1, 1]) {
        const [a, b] = [side * deep, side * (deep + 0.02)];
        for (const x of [x0, x1 - board]) mesh.box('deadwood', [x, y0, a], [x + board, y1, b], ['bottom']);
        for (const y of [y0, y1 - board]) mesh.box('deadwood', [x0 + board, y, a], [x1 - board, y + board, b]);
        mesh.orientedBox(
            'greasyIron',
            [(x0 + x1) / 2, (y0 + y1) / 2, side * (deep + 0.008)],
            [Math.hypot(x1 - x0, y1 - y0) * 0.86, 0.07, 0.016],
            [0, 0, Math.atan2(y1 - y0, x1 - x0) * side],
        );
    }
};

/**
 * Racking to the roof along x, two bays deep, `bays` of 2.7 m and `levels` of 1.9 m: crates, drums and wrapped
 * loads no one will ever come for, on beams of rust. Returns points along its top for cables.
 */
export const addTallRacking = (
    context: ChunkContext,
    placement: PropPlacement,
    bays: number,
    levels: number,
): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const [bay, deep, storey] = [2.7, 0.75, 1.9];
        const [half, top] = [(bays * bay) / 2, levels * storey + 0.5];
        for (let post = 0; post <= bays; post++) {
            const x = -half + post * bay;
            for (const z of [-deep, deep])
                mesh.box('sootyIron', [x - 0.06, 0, z - 0.06], [x + 0.06, top, z + 0.06], ['bottom']);
            for (let level = 0; level < levels; level++)
                mesh.tube(
                    'rustDeep',
                    [x, level * storey + 0.2, level % 2 ? deep : -deep],
                    [x, (level + 1) * storey, level % 2 ? -deep : deep],
                    0.02,
                    4,
                );
        }
        for (let level = 0; level < levels; level++) {
            const y = level ? level * storey : 0.02;
            if (level)
                for (const z of [-deep, deep])
                    mesh.box('rustBright', [-half, y - 0.16, z - 0.035], [half, y, z + 0.035]);
            for (let index = 0; index < bays; index++) {
                const middle = -half + (index + 0.5) * bay;
                if (level && random.chance(0.12)) continue;

                mesh.box('deadwood', [middle - 1.15, y, -0.68], [middle + 1.15, y + 0.1, 0.68], ['bottom']);
                const load = random.next();
                if (load < 0.5) {
                    const crate = random.pick(['rustDeep', 'machineGreen', 'deadwood', 'sootyIron'] as const);
                    const split = random.range(-0.4, 0.4);
                    const [first, second] = [random.range(0.7, 1.4), random.range(0.5, 1.35)];
                    mesh.box(
                        crate,
                        [middle - 1.1, y + 0.1, -0.62],
                        [middle + split, y + 0.1 + first, 0.62],
                        ['bottom'],
                    );
                    mesh.box(
                        'cardboard',
                        [middle + split + 0.05, y + 0.1, -0.58],
                        [middle + 1.1, y + 0.1 + second, 0.6],
                        ['bottom'],
                    );
                    drawBands(mesh, [middle - 1.1, middle + split], [y + 0.1, y + 0.1 + first], 0.62);
                } else if (load < 0.72)
                    for (const x of [-0.75, 0, 0.75])
                        for (const z of [-0.32, 0.32])
                            mesh.cylinder(
                                random.pick(['rustBright', 'sootyIron', 'hazardYellow'] as const),
                                [middle + x, z],
                                0.3,
                                [y + 0.1, y + 1],
                                { segments: 9 },
                            );
                else {
                    const height = random.range(0.8, 1.35);
                    mesh.roundedBox(
                        'greasyIron',
                        [middle - 1.05, y + 0.1, -0.64],
                        [middle + 1.05, y + 0.1 + height, 0.64],
                        0.14,
                    );
                }
            }
        }
        for (const x of [-half, 0, half]) anchors.push(mesh.toChunk([x, top, 0]));
        context.addBoxCollider({ x0: -half - 0.07, z0: -deep - 0.07, x1: half + 0.07, z1: deep + 0.07 });
    });
    return anchors;
};

/** A pressure vessel on legs in a tangle of its own pipes, a gauge on it that has stopped meaning anything. */
export const addVessel = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const [radius, height] = [random.range(0.45, 0.62), random.range(2.2, 3.6)];
        const paint = random.pick(['machineGreen', 'rustBright', 'sootyIron', 'hazardYellow'] as const);
        mesh.lathe(
            paint,
            [0, 0.45, 0],
            [
                [0, 0],
                [radius * 0.8, 0.12],
                [radius, 0.35],
                [radius, height - 0.35],
                [radius * 0.8, height - 0.12],
                [0, height],
            ],
            14,
        );
        for (const y of [0.9, height])
            mesh.cylinder('greasyIron', [0, 0], radius + 0.03, [y, y + 0.08], { segments: 14 });
        for (const [x, z] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ])
            mesh.tube(
                'sootyIron',
                [x * radius * 0.7, 0, z * radius * 0.7],
                [x * radius * 0.6, 0.8, z * radius * 0.6],
                0.05,
                5,
            );
        for (const side of [-1, 1]) {
            const [x, top] = [side * (radius + 0.16), random.range(1.4, height)];
            mesh.tube('rustDeep', [x, 0, 0.1], [x, top, 0.1], 0.06, 7);
            mesh.tube('rustDeep', [x, top, 0.1], [0, top, 0.1], 0.06, 7);
            mesh.torus('warningPaint', [x, 1.1, 0.2], 0.12, 0.018, { axis: 'z' });
        }
        drawDial(mesh, [0, 1.6, radius], 0.13, { rate: random.range(0.3, 1.2), phase: random.next() });
        context.addCircleCollider([0, 0], radius + 0.12);
    });
