import { tunnelMouthHalf } from '../../design/homeRailway';
import type { MaterialKey } from '../../materials/materialCatalog';
import { reedStandSize } from '../../materials/textures/reedTextures';
import { directionTo, distanceBetween, headingTo } from '../../shared/geometry';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { extrudeOutline } from '../elements/facadeSite';
import { addGlow } from '../elements/lighting';
import type { MeshBatcher } from '../MeshBatcher';
import { plateOutline } from './estateStreetProps';
import { addGrassTuft } from './groundCover';

/** What stands along the railway through the estate on the hill, and nothing that ever runs on it. */

const fence = { high: 1.6, post: 2.6 } as const;

/** A fence of wire on iron posts from `from` to `to`, slack between them and rusted, no two of the posts quite upright. */
export const addWireFence = (context: ChunkContext, from: Vec2, to: Vec2): void => {
    const { mesh, random } = context;
    const length = distanceBetween(from, to);
    const [ux, uz] = directionTo(from, to);
    const bays = Math.max(1, Math.round(length / fence.post));
    // The first post and the last stand upright, so that the wire runs on into the next room's.
    const leans = Array.from({ length: bays + 1 }, (_, post) =>
        post === 0 || post === bays ? 0 : random.range(-0.13, 0.13),
    );
    const at = (post: number, y: number): Vec3 => {
        const along = (post / bays) * length;
        const lean = (leans[post] * y) / fence.high;
        return [from[0] + ux * along - uz * lean, y, from[1] + uz * along + ux * lean];
    };
    for (let bay = 0; bay < bays; bay++) {
        const corners = [at(bay, 0.03), at(bay + 1, 0.03), at(bay + 1, fence.high), at(bay, fence.high)] as const;
        mesh.quad('chainLink', [...corners], [-uz, 0, ux]);
        mesh.tube('metalRust', at(bay, fence.high), at(bay + 1, fence.high), 0.006, 3);
    }
    for (let post = 0; post < bays; post++)
        mesh.tube(random.chance(0.35) ? 'metalRust' : 'metalPaint', at(post, 0), at(post, fence.high + 0.06), 0.028, 6);
    context.addSegmentCollider(from, to, 0.06);
};

/** A clump of giant reeds `height` tall, too thick to push through. */
export const addGiantReeds = (context: ChunkContext, position: Vec2, height: number): void => {
    const { mesh, random } = context;
    const [breadth, tall] = reedStandSize;
    const scale = height / 4.6;
    const wide = breadth * scale;
    const start = random.range(0, Math.PI);
    for (let card = 0; card < 3; card++) {
        const angle = start + (card * Math.PI) / 3 + random.range(-0.2, 0.2);
        const [dx, dz] = [(Math.cos(angle) * wide) / 2, (Math.sin(angle) * wide) / 2];
        const lean = random.range(-0.3, 0.3);
        const [x, z] = [position[0] + random.range(-0.25, 0.25), position[1] + random.range(-0.25, 0.25)];
        const [lx, lz] = [Math.sin(angle) * lean, -Math.cos(angle) * lean];
        const [u0, u1] = random.chance(0.5) ? [0, 1] : [1, 0];
        mesh.quad(
            'giantReeds',
            [
                [x - dx, -0.05, z - dz],
                [x + dx, -0.05, z + dz],
                [x + dx + lx, tall * scale, z + dz + lz],
                [x - dx + lx, tall * scale, z - dz + lz],
            ],
            [Math.sin(angle) * 0.4, 0.9, -Math.cos(angle) * 0.4],
            [
                [u0, 0],
                [u1, 0],
                [u1, 1],
                [u0, 1],
            ],
        );
    }
    context.addCircleCollider(position, 0.6 * scale);
};

/** A broken stone of the bed under a track, `wide` across, lying at `at`. */
export const addBallastStone = ({ mesh, random }: ChunkContext, at: Vec3, wide: number): void =>
    mesh.orientedBox(
        random.pick(['ballast', 'ballast', 'limestone'] as const),
        at,
        [wide, wide * random.range(0.5, 0.8), wide * random.range(0.6, 1)],
        [random.range(-0.6, 0.6), random.range(0, Math.PI), random.range(-0.6, 0.6)],
    );

/** What a mast holds its wires with: how far from it the track is, and the heights of the wires over the ground. */
type Reach = { reach: number; contact: number; messenger: number; feeder: number };

/** A mast of the railway, two iron channels laced together, and the crooked arm that holds the wires out over the track, towards +z. */
export const addRailwayMast = (
    context: ChunkContext,
    placement: PropPlacement,
    { reach, contact, messenger, feeder }: Reach,
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const top = feeder + 0.35;
        const iron: MaterialKey = 'metalPaint';
        mesh.box('concrete', [-0.34, 0, -0.34], [0.34, 0.16, 0.34], ['bottom']);
        for (const x of [-0.19, 0.19]) mesh.box(iron, [x - 0.025, 0, -0.06], [x + 0.025, top, 0.06], ['bottom']);
        for (let y = 0.5; y < top; y += 0.62) mesh.box(iron, [-0.165, y, -0.05], [0.165, y + 0.09, 0.05]);
        const bar = (from: Vec3, to: Vec3, radius = 0.032) => mesh.tube(iron, from, to, radius, 6);
        const insulator = ([x, y, z]: Vec3) =>
            mesh.tube('terracotta', [x, y - 0.14, z], [x, y + 0.02, z], 0.05, 7, true);
        // The arm goes up from the mast to over the wire that carries the other, on past the track, and down again.
        const [shoulder, elbow] = [messenger + 0.18, reach + 0.75];
        bar([0, messenger - 0.75, 0.06], [0, shoulder, reach - 0.35], 0.04);
        bar([0, shoulder, reach - 0.35], [0, shoulder - 0.06, elbow], 0.04);
        bar([0, shoulder - 0.06, elbow], [0, contact + 0.5, elbow + 0.32], 0.036);
        bar([0, contact + 0.5, elbow + 0.32], [0, contact + 0.12, elbow + 0.32], 0.036);
        bar([0, contact + 0.3, elbow + 0.32], [0, contact + 0.3, reach + 0.3], 0.02);
        bar([0, contact + 0.3, reach + 0.3], [0, contact + 0.02, reach], 0.014);
        insulator([0, shoulder, reach]);
        mesh.tube('metalDark', [0, messenger - 0.02, reach], [0, shoulder - 0.13, reach], 0.02, 5);
        bar([0, feeder, 0], [0, feeder, -0.4]);
        insulator([0, feeder, -0.4]);
        context.addCircleCollider([0, 0], 0.24);
    });

/** A rail of bent pipe `from` one point `to` another, once painted, to keep whoever is walking off the line. */
export const addHoopRail = (context: ChunkContext, from: Vec2, to: Vec2): void => {
    const { mesh } = context;
    const [high, mid, bend, radius] = [0.98, 0.52, 0.14, 0.024];
    const length = distanceBetween(from, to);
    const at = (along: number, y: number): Vec3 => [
        from[0] + ((to[0] - from[0]) * along) / length,
        y,
        from[1] + ((to[1] - from[1]) * along) / length,
    ];
    const pipe = (a: Vec3, b: Vec3) => mesh.tube('metalPaint', a, b, radius, 7);
    pipe(at(0, 0), at(0, high - bend));
    pipe(at(0, high - bend), at(bend, high));
    pipe(at(bend, high), at(length - bend, high));
    pipe(at(length - bend, high), at(length, high - bend));
    pipe(at(length, high - bend), at(length, 0));
    pipe(at(0, mid), at(length, mid));
    const posts = Math.floor(length / 1.9);
    for (let post = 1; post < posts; post++) pipe(at((length * post) / posts, 0), at((length * post) / posts, high));
    context.addSegmentCollider(from, to, 0.05);
};

/** The post of a sign of the crossing. */
const drawPost = (mesh: MeshBatcher, high: number): void =>
    mesh.box('metalPaint', [-0.04, 0, -0.03], [0.04, high, 0.03], ['bottom']);

/** The red and white cross that says a railway is here, and a plate under it with nothing on it but where the words were. */
export const addCrossingCross = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        drawPost(mesh, 2.75);
        for (const turn of [-1, 1]) {
            const pitch = turn * 0.46;
            const z = turn > 0 ? 0.062 : 0.05;
            mesh.orientedBox('metalPaint', [0, 2.52, z - 0.018], [1.34, 0.21, 0.004], [0, 0, pitch]);
            mesh.orientedBox('plasticRed', [0, 2.52, z - 0.008], [1.34, 0.21, 0.016], [0, 0, pitch]);
            mesh.orientedBox('plasticWhite', [0, 2.52, z], [1.24, 0.115, 0.018], [0, 0, pitch]);
        }
        mesh.box('metalPaint', [-0.36, 1.62, 0.028], [0.36, 2.08, 0.034]);
        mesh.box('metalDark', [-0.36, 1.62, 0.034], [0.36, 2.08, 0.042], ['n']);
        mesh.box('plasticWhite', [-0.345, 1.635, 0.042], [0.345, 2.065, 0.046], ['n']);
        mesh.box('metalDark', [-0.29, 1.848, 0.046], [0.29, 1.854, 0.048], ['n']);
        context.addCircleCollider([0, 0], 0.08);
    });

/** An engine with its smoke, all in black, for a sign: `[x, y]` boxes, and its wheels and smoke as discs. */
const drawEngine = (mesh: MeshBatcher, [cx, cy]: Vec2, z: number): void => {
    const block = (x0: number, y0: number, x1: number, y1: number) =>
        mesh.box('darkPaint', [cx + x0, cy + y0, z], [cx + x1, cy + y1, z + 0.003], ['n']);
    const disc = (x: number, y: number, radius: number) =>
        extrudeOutline(mesh, 'darkPaint', plateOutline([cx + x, cy + y], radius, 10), [z, z + 0.003]);
    block(-0.17, -0.02, 0.1, 0.07);
    block(-0.2, -0.05, 0.17, -0.02);
    block(0.06, -0.02, 0.16, 0.15);
    block(-0.14, 0.07, -0.105, 0.14);
    block(-0.05, 0.07, -0.01, 0.1);
    for (const x of [-0.14, -0.045, 0.05, 0.13]) disc(x, -0.065, 0.032);
    disc(-0.1, 0.185, 0.038);
    disc(-0.05, 0.22, 0.05);
    disc(0.02, 0.235, 0.04);
};

/** The two signs of a crossing with no gate, on one post: a red ring with nothing in it, and under it a triangle with an engine. */
export const addEngineSign = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        drawPost(mesh, 2.95);
        extrudeOutline(mesh, 'metalPaint', plateOutline([0, 2.72], 0.31, 26), [0.028, 0.034]);
        extrudeOutline(mesh, 'plasticRed', plateOutline([0, 2.72], 0.31, 26), [0.034, 0.046]);
        extrudeOutline(mesh, 'plasticWhite', plateOutline([0, 2.72], 0.225, 26), [0.046, 0.05]);
        const triangle = (reach: number): Vec2[] => plateOutline([0, 1.86], reach, 3, Math.PI / 2);
        extrudeOutline(mesh, 'metalPaint', triangle(0.5), [0.028, 0.034]);
        extrudeOutline(mesh, 'plasticRed', triangle(0.5), [0.034, 0.046]);
        extrudeOutline(mesh, 'plasticWhite', triangle(0.36), [0.046, 0.05]);
        drawEngine(mesh, [0, 1.8], 0.05);
        context.addCircleCollider([0, 0], 0.08);
    });

/** The mouth of a tunnel in its bank, in the frame of its face: half how wide it is, where its arch springs, and its wall. */
const mouth = { half: tunnelMouthHalf, springing: 2.95, thick: 0.4, crest: 4.4, high: 6.6, low: 3 } as const;

/**
 * How a tunnel mouth stands: how far its wall reaches either way across the track, how far its bank goes back behind it, and how far
 * in the dark closes, short of the backs of any houses there. One that is `open` leads on, with no dark in it and no gate.
 */
type TunnelMouth = { across: Vec2; deep: number; dark: number | 'open' };

/**
 * Where the railway goes into the hill: a wall of stone with an arch in it, facing +z, a bank of rough grass behind and over it,
 * and the dark. A gate of wire stands across a stride inside, chained, and a red lamp burns beside the way in.
 */
export const addTunnelMouth = (
    context: ChunkContext,
    placement: PropPlacement,
    { across, deep, dark }: TunnelMouth,
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const { half, springing, thick, crest, high, low } = mouth;
        const [left, right] = across;
        const steps = 12;
        const arch = Array.from({ length: steps + 1 }, (_, step): Vec2 => {
            const angle = Math.PI - (step / steps) * Math.PI;
            return [Math.cos(angle) * half, springing + Math.sin(angle) * half];
        });
        const lip: Vec2[] = [
            [left, low],
            [-crest, high],
            [crest, high],
            [right, low],
        ];
        extrudeOutline(
            mesh,
            'railwayStone',
            [[left, 0], [-half, 0], ...arch, [half, 0], [right, 0], ...[...lip].reverse()],
            [-thick, 0],
        );
        for (let stone = 0; stone < 13; stone++) {
            const angle = (Math.PI * (stone + 0.5)) / 13;
            const out = half + 0.24;
            mesh.orientedBox(
                'limestone',
                [Math.cos(angle) * out, springing + Math.sin(angle) * out, 0],
                [0.5, stone === 6 ? 0.66 : 0.56, 0.12],
                [0, 0, angle],
                0.02,
            );
        }
        for (let step = 0; step < 3; step++) {
            const [a, b] = [lip[step], lip[step + 1]];
            const long = distanceBetween(a, b);
            const turn = headingTo(a, b);
            mesh.orientedBox(
                'limestone',
                [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.08, -thick / 2],
                [long + 0.1, 0.18, thick + 0.16],
                [0, 0, turn],
            );
            // The bank over it, down to the ground behind.
            const normal: Vec3 = [-Math.sin(turn), Math.cos(turn), 0];
            mesh.quad(
                'grass',
                [
                    [a[0], a[1], -thick],
                    [b[0], b[1], -thick],
                    [b[0], b[1], -deep],
                    [a[0], a[1], -deep],
                ],
                normal,
            );
            mesh.quad(
                'grass',
                [
                    [b[0], 0, -deep],
                    [a[0], 0, -deep],
                    [a[0], a[1], -deep],
                    [b[0], b[1], -deep],
                ],
                [0, 0, -1],
            );
        }
        for (const [x, facing] of [
            [left, -1],
            [right, 1],
        ])
            mesh.quad(
                'grass',
                [
                    [x, 0, -deep],
                    [x, 0, -thick],
                    [x, low, -thick],
                    [x, low, -deep],
                ],
                [facing, 0, 0],
            );
        for (const x of [left + 0.8, -crest + 0.4, -1.2, 1.6, crest - 0.3, right - 0.9]) {
            const lies = Math.min(
                high,
                low +
                    ((high - low) * Math.max(0, Math.abs((x < 0 ? left : right) - x))) /
                        (Math.abs(x < 0 ? left : right) - crest),
            );
            // Whatever has seeded itself along the top of the wall.
            for (let tuft = 0; tuft < 5; tuft++)
                addGrassTuft(
                    context,
                    random,
                    [x + random.range(-0.7, 0.7), -thick - random.range(0.1, 0.5)],
                    random.range(0.6, 1.15),
                    random.chance(0.65) ? 'dryTuft' : 'grassTuft',
                    { raised: lies - 0.15 },
                );
        }
        drawBore(mesh, [[-half, 0], ...arch, [half, 0]], dark === 'open' ? deep : dark, dark === 'open');
        for (const [x0, x1] of [
            [left, -half],
            [half, right],
        ])
            context.addBoxCollider({ x0, x1, z0: -deep, z1: 0 });
        if (dark !== 'open') hangGate(context, half);
    });

/** The inside of a tunnel under `arch`, stone for its first stride and past that so dark that nothing of it shows, as far as `dark`. */
const drawBore = (mesh: MeshBatcher, arch: readonly Vec2[], dark: number, isOpen: boolean): void => {
    const lit = isOpen ? dark : mouth.thick + 0.9;
    for (let step = 0; step + 1 < arch.length; step++) {
        const [a, b] = [arch[step], arch[step + 1]];
        const length = distanceBetween(a, b);
        const inward: Vec3 = [(b[1] - a[1]) / length, -(b[0] - a[0]) / length, 0];
        for (const [material, near, far] of [
            ['railwayStone', mouth.thick, lit],
            ['tunnelDark', lit, dark],
        ] as const)
            mesh.quad(
                material,
                [
                    [a[0], a[1], -near],
                    [b[0], b[1], -near],
                    [b[0], b[1], -far],
                    [a[0], a[1], -far],
                ],
                inward,
            );
    }
    if (isOpen) return;

    const top = mouth.springing + mouth.half;
    mesh.box('tunnelDark', [-mouth.half, 0, -dark - 0.01], [mouth.half, top, -dark], ['n', 'e', 'w', 'top']);
};

/** Two leaves of wire across the way in, chained together, and the lamp beside it that says stop. */
const hangGate = (context: ChunkContext, half: number): void => {
    const { mesh } = context;
    const [z, high] = [-0.75, 2.6];
    for (const [from, to] of [
        [-half, -0.03],
        [0.03, half],
    ]) {
        const at = (x: number, y: number): Vec3 => [x, y, z];
        mesh.quad('chainLink', [at(from, 0.24), at(to, 0.24), at(to, high), at(from, high)], [0, 0, 1]);
        for (const y of [0.26, 1.4, high]) mesh.tube('metalRust', at(from, y), at(to, y), 0.022, 6);
        for (const x of [from + 0.02, to - 0.02]) mesh.tube('metalRust', at(x, 0.2), at(x, high), 0.026, 6);
    }
    for (const face of [-1, 1]) mesh.torus('metalDark', [0, 1.4, z + face * 0.03], 0.075, 0.011, { axis: 'z' });
    mesh.box('brass', [-0.035, 1.22, z + 0.03], [0.035, 1.32, z + 0.065]);
    context.addBoxCollider({ x0: -half, x1: half, z0: z - 0.05, z1: z + 0.05 });

    const x = -half - 0.75;
    mesh.tube('metalPaint', [x, 0, 0.4], [x, 2.7, 0.4], 0.045, 8);
    mesh.box('metalDark', [x - 0.16, 2.3, 0.34], [x + 0.16, 2.95, 0.46]);
    mesh.tube('darkPaint', [x, 2.77, 0.46], [x, 2.77, 0.467], 0.07, 12, true);
    addGlow(context, 'signalRed', { lightPosition: [x, 2.45, 0.85], candela: 2.2 }, (slot) =>
        mesh.tube(slot, [x, 2.47, 0.46], [x, 2.47, 0.468], 0.07, 12, true),
    );
    context.addCircleCollider([x, 0.4], 0.1);
};
