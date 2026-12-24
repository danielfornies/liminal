import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addBacklitPanel, type BacklitGlass } from '../elements/backlit';
import { addLeafClump, addLimb, addLump, type Foliage, trunkFoot, wanderingPath } from '../elements/nature';
import { addPaintedDoor, addPropDoor, doorwayOnFace, type PaintedDoorway } from '../elements/paintedDoors';
import type { MeshBatcher } from '../MeshBatcher';
import type { WireAnchors } from './outdoorProps';

/**
 * What a farm leaves on open ground: hay in ricks and bales, scarecrows, a bus stop where no bus comes, a
 * pylon marching off, a well, a glasshouse full of light, orchard trees, rows of crops and the sheds between.
 */

/** A cone of hay, roped in three bands and set on a skirt of peat. */
const drawHaystackCone = (context: ChunkContext, radius: number): void => {
    const { mesh } = context;
    mesh.lathe(
        'hay',
        [0, 0, 0],
        [
            [0, 0],
            [radius, 0],
            [radius * 1.02, radius * 0.5],
            [radius * 0.78, radius * 1.05],
            [radius * 0.35, radius * 1.6],
            [0.04, radius * 2],
            [0, radius * 2.02],
        ],
        14,
    );
    mesh.tube('deadwood', [0, radius * 1.9, 0], [0.02, radius * 2.5, 0], 0.025, 4);
    for (const [bandHeight, bandRadius] of [
        [0.5, 1.02],
        [1.05, 0.78],
        [1.6, 0.35],
    ])
        mesh.lathe(
            'rope',
            [0, radius * bandHeight, 0],
            [
                [radius * bandRadius, -0.025],
                [radius * bandRadius + 0.025, 0],
                [radius * bandRadius, 0.025],
            ],
            14,
        );
    mesh.lathe(
        'peat',
        [0, 0, 0],
        [
            [radius * 1.18, 0],
            [radius * 1.1, 0.07],
            [radius * 0.95, 0.12],
            [0, 0.12],
        ],
        14,
    );
};

/** A ring of stooks of hay, each tied with rope and its head fanned out. */
const drawHaystackStooks = (context: ChunkContext, radius: number): void => {
    const { mesh, random } = context;
    const count = random.integer(5, 8);
    for (let stook = 0; stook < count; stook++) {
        const angle = (stook / count) * Math.PI * 2;
        const [x, z] = [Math.cos(angle) * radius * 0.8, Math.sin(angle) * radius * 0.8];
        mesh.cylinder('hay', [x, z], 0.28, [0, 0.9], { topRadius: 0.06, segments: 7 });
        mesh.tube('rope', [x, 0.5, z], [x + 0.01, 0.52, z + 0.01], 0.29, 7);
        context.withDetail(
            'stookHead',
            () => {
                for (let straw = 0; straw < 5; straw++) {
                    const angle = (straw / 5) * Math.PI * 2;
                    mesh.tube(
                        'hay',
                        [x, 0.88, z],
                        [x + Math.cos(angle) * 0.12, 1.04, z + Math.sin(angle) * 0.12],
                        0.012,
                        3,
                    );
                }
            },
            true,
        );
    }
};

/** A rick, a cone or a ring of stooks of hay, `radius` across. */
export const addHaystack = (context: ChunkContext, placement: PropPlacement, radius = 1.3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const style = random.weighted({ cone: 3, loaf: 2, stooks: 2 });
        if (style === 'cone') {
            drawHaystackCone(context, radius);
        } else if (style === 'loaf') {
            addLump(context, 'hay', [0, radius * 0.7, 0], {
                radii: [radius * 1.6, radius * 0.9, radius * 0.9],
                roughness: 0.1,
                sag: 0.1,
                detail: 2,
            });
            mesh.orientedBox('hay', [0, radius * 1.42, 0], [radius * 3, 0.1, 0.25], [0, 0, 0], 0.04);
        } else {
            drawHaystackStooks(context, radius);
        }
        context.addCircleCollider([0, 0], radius * (style === 'loaf' ? 1.5 : 1));
    });

/** One square bale of the stack: wire and twine round it, loose stalks at its end. */
const drawSquareBale = (context: ChunkContext, x: number, y: number): void => {
    const { mesh } = context;
    mesh.roundedBox('hay', [x - 0.45, y, -0.25], [x + 0.45, y + 0.44, 0.25], 0.05, 1);
    for (const z of [-0.08, 0.08])
        mesh.box('metalRust', [x - 0.46, y + 0.1, z - 0.005], [x + 0.46, y + 0.12, z + 0.005]);
    for (const dx of [-0.22, 0.22]) {
        mesh.box('rope', [x + dx - 0.006, y + 0.435, -0.252], [x + dx + 0.006, y + 0.446, 0.252]);
        mesh.box('rope', [x + dx - 0.006, y + 0.02, -0.254], [x + dx + 0.006, y + 0.42, -0.248]);
        mesh.box('rope', [x + dx - 0.006, y + 0.02, 0.248], [x + dx + 0.006, y + 0.42, 0.254]);
    }
    context.withDetail(
        'baleStalks',
        () => {
            for (let straw = 0; straw < 5; straw++) {
                const [z, dy] = [context.random.range(-0.2, 0.2), context.random.range(0.06, 0.38)];
                mesh.tube(
                    'hay',
                    [x + 0.44, y + dy, z],
                    [x + 0.44 + context.random.range(0.04, 0.1), y + dy - 0.03, z + context.random.range(-0.03, 0.03)],
                    0.008,
                    3,
                );
            }
        },
        true,
    );
};

/** The finer parts of a round bale: a patch and seams of its plastic, or stalks sticking out of its end. */
const drawRoundBaleDetails = (context: ChunkContext, x: number, wrapped: boolean): void => {
    const { mesh } = context;
    context.withDetail('roundBale', () => {
        if (wrapped) {
            mesh.ellipsoid(
                'hay',
                [x + context.random.range(-0.2, 0.2), 1.19, context.random.range(-0.3, 0.3)],
                [0.15, 0.025, 0.18],
                [0, 1, 0],
                0,
                6,
            );
            for (const z of [-0.3, 0, 0.3])
                mesh.box('plasticWhite', [x - 0.08, 1.195, z - 0.012], [x + 0.08, 1.21, z + 0.012]);
        } else
            for (let straw = 0; straw < 6; straw++) {
                const angle = context.random.range(0, Math.PI * 2);
                mesh.tube(
                    'hay',
                    [x + Math.cos(angle) * 0.55, 0.6 + Math.sin(angle) * 0.55, 0.58],
                    [x + Math.cos(angle) * 0.62, 0.6 + Math.sin(angle) * 0.62, 0.66],
                    0.01,
                    3,
                );
            }
    });
};

/** A short row of round bales on their sides, plain or wrapped in white plastic. */
/** A round bale end to end, `[radius, length]`, its shoulders rolled where the baler wound it. */
const roundBaleProfile: Vec2[] = [
    [0, 0],
    [0.48, 0],
    [0.56, 0.025],
    [0.6, 0.1],
    [0.6, 1.1],
    [0.56, 1.175],
    [0.48, 1.2],
    [0, 1.2],
];

const drawRoundBales = (context: ChunkContext, wrapped: boolean): void => {
    const { mesh, random } = context;
    const bales = random.integer(1, 3);
    for (let bale = 0; bale < bales; bale++) {
        const x = bale * 1.35;
        context.withDetail('round bale', () =>
            // Turned on its side, so the lathe's upright runs along z from one flat end to the other.
            mesh.withFrame(
                { position: [x, -0.6], turns: 0, pose: { pitch: Math.PI / 2 } },
                () => mesh.lathe(wrapped ? 'plasticWhite' : 'hay', [0, 0, 0], roundBaleProfile, 14),
                0.6,
            ),
        );
        if (!wrapped) mesh.torus('rope', [x, 0.6, 0.6], 0.42, 0.012, { axis: 'z' });
        drawRoundBaleDetails(context, x, wrapped);
        context.addCircleCollider([x, 0], 0.7);
    }
};

/** Bales of hay: a stepped stack of square ones, a round one on its side, or one wrapped in white plastic. */
export const addHayBales = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { random } = context;
        const style = random.weighted({ stack: 3, round: 2, wrapped: 1.5 });
        if (style === 'stack') {
            for (let row = 0, wide = random.integer(2, 4); wide > 0; row++, wide--) {
                for (let bale = 0; bale < wide; bale++) {
                    const x = (bale - (wide - 1) / 2) * 0.95;
                    const y = row * 0.46;
                    if (random.chance(0.06)) continue;

                    drawSquareBale(context, x, y);
                }
            }
            context.addBoxCollider({ x0: -1.4, z0: -0.3, x1: 1.4, z1: 0.3 });
        } else {
            const wrapped = style === 'wrapped';
            drawRoundBales(context, wrapped);
        }
    });

/** The head of a scarecrow: a stuffed sack, a pumpkin, a turnip, or a bucket. */
const scarecrowHead = (context: ChunkContext, y: number): 'sack' | 'pumpkin' | 'bucket' | 'bare' => {
    const { mesh, random } = context;
    const head = random.weighted({ sack: 3, pumpkin: 1.5, bucket: 1, bare: 0.6 });
    if (head === 'sack') mesh.ellipsoid('linen', [0, y + 0.14, 0], [0.13, 0.16, 0.13], [0, 1, 0], 0, 8);
    else if (head === 'pumpkin') mesh.ellipsoid('pumpkin', [0, y + 0.14, 0], [0.19, 0.15, 0.19], [0, 1, 0], 0, 8);
    else if (head === 'bucket')
        mesh.cylinder('metalRust', [0, 0], 0.14, [y, y + 0.28], { topRadius: 0.17, segments: 10 });
    else mesh.tube('deadwood', [0, y, 0], [0, y + 0.1, 0], 0.03, 5);
    if (head !== 'bucket' && random.chance(0.75)) {
        mesh.cylinder('deadwood', [0, 0], 0.3, [y + 0.27, y + 0.29], { segments: 12 });
        mesh.cylinder('deadwood', [0, 0], 0.15, [y + 0.28, y + 0.46], { topRadius: 0.13, segments: 10 });
    }
    return head;
};

/** A scarecrow's face stitched on, its coat buttoned and patched, a rope belt, straw spilling from its collar. */
const addScarecrowFittings = (
    context: ChunkContext,
    { head, shoulders, coat }: { head: ReturnType<typeof scarecrowHead>; shoulders: number; coat: MaterialKey },
): void => {
    const { mesh } = context;
    if (head === 'sack' || head === 'pumpkin') {
        const front = head === 'sack' ? 0.12 : 0.17;
        for (const x of [-0.045, 0.045])
            mesh.ellipsoid('darkPaint', [x, shoulders + 0.19, front], [0.022, 0.012, 0.022], [0, 0, 1], 0, 5);
        for (let stitch = -2; stitch <= 2; stitch++)
            mesh.box(
                'darkPaint',
                [stitch * 0.025 - 0.004, shoulders + 0.08 + Math.abs(stitch) * 0.006, front - 0.01],
                [stitch * 0.025 + 0.004, shoulders + 0.11 + Math.abs(stitch) * 0.006, front + 0.005],
            );
    }
    for (const y of [-0.12, -0.22, -0.32])
        mesh.tube('brass', [0, shoulders + y, 0.123], [0, shoulders + y, 0.133], 0.013, 5, true);
    mesh.box('rope', [-0.205, shoulders - 0.46, -0.125], [0.205, shoulders - 0.42, 0.125]);
    mesh.box(
        coat === 'fabricDark' ? 'tartan' : 'fabricDark',
        [0.03, shoulders - 0.42, 0.121],
        [0.17, shoulders - 0.28, 0.126],
    );
    context.withDetail(
        'strawCollar',
        () => {
            for (let straw = 0; straw < 7; straw++) {
                const angle = context.random.range(0, Math.PI * 2);
                mesh.tube(
                    'hay',
                    [Math.cos(angle) * 0.08, shoulders, Math.sin(angle) * 0.08],
                    [Math.cos(angle) * 0.14, shoulders + context.random.range(0.04, 0.12), Math.sin(angle) * 0.14],
                    0.007,
                    3,
                );
                mesh.tube(
                    'hay',
                    [Math.cos(angle) * 0.17, shoulders - 0.62, Math.sin(angle) * 0.1],
                    [Math.cos(angle) * 0.2, shoulders - 0.62 - context.random.range(0.08, 0.2), Math.sin(angle) * 0.12],
                    0.007,
                    3,
                );
            }
        },
        true,
    );
};

/** A scarecrow on its post: a coat on a crossbar, straw at the cuffs, a head of some kind, one arm sometimes gone. */
export const addScarecrow = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const coat: MaterialKey = random.pick(['tartan', 'fabricDark', 'tartanBlue', 'ticking', 'chintz'] as const);
        const shoulders = random.range(1.35, 1.6);
        mesh.tube('deadwood', [0, -0.4, 0], [0, shoulders + 0.12, 0], 0.035, 6);
        const droop = random.range(0, 0.35);
        const arms = random.chance(0.15) ? [1] : [-1, 1];
        for (const side of arms) {
            const tip: Vec3 = [side * 0.8, shoulders - droop * (side > 0 ? 1 : 0.4), 0];
            mesh.tube('deadwood', [0, shoulders - 0.02, 0], tip, 0.03, 5);
            mesh.roundedBox(
                coat,
                [Math.min(0, side * 0.7) - 0.02, shoulders - 0.2, -0.08],
                [Math.max(0, side * 0.7) + 0.02, shoulders - 0.02, 0.08],
                0.03,
                1,
            );
            for (let wisp = 0; wisp < 4; wisp++)
                mesh.tube(
                    'hay',
                    tip,
                    [
                        tip[0] + side * 0.12 + random.range(-0.05, 0.05),
                        tip[1] - random.range(0.1, 0.25),
                        random.range(-0.06, 0.06),
                    ],
                    0.008,
                    3,
                );
        }
        mesh.roundedBox(coat, [-0.2, shoulders - 0.62, -0.12], [0.2, shoulders, 0.12], 0.05, 1);
        const head = scarecrowHead(context, shoulders);
        addScarecrowFittings(context, { head, shoulders, coat });
        if (random.chance(0.25))
            mesh.ellipsoid('rubber', [0.74, shoulders + 0.08, 0], [0.07, 0.06, 0.1], [0, 1, 0], 0, 6);
        context.addCircleCollider([0, 0], 0.15);
    });

/** A bus shelter with a bench and a timetable, beside a pole whose sign no longer says where it goes. */
export const addBusStop = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = random.range(1.1, 1.5);
        const frame: MaterialKey = random.pick(['metalPaint', 'metalPaint', 'metalDark', 'plasticYellow'] as const);
        for (const x of [-half, half]) mesh.box(frame, [x - 0.04, 0, -0.58], [x + 0.04, 2.35, -0.5]);
        mesh.roundedBox(frame, [-half - 0.15, 2.35, -0.7], [half + 0.15, 2.43, 0.35], 0.02, 1);
        const glass = random.pick([1, 1, 0.5, 0] as const);
        if (glass) mesh.box('glass', [-half + 0.04, 0.3, -0.56], [half - 0.04, 2.3 * glass + 0.3 * (1 - glass), -0.54]);
        const posted = random.chance(0.4);
        if (posted) mesh.box('plasticWhite', [-0.4, 1.3, -0.53], [0.4, 1.9, -0.52]);
        if (posted) {
            mesh.box(frame, [-0.43, 1.27, -0.535], [0.43, 1.3, -0.515]);
            mesh.box(frame, [-0.43, 1.9, -0.535], [0.43, 1.93, -0.515]);
            for (const line of [0, 1, 2, 3, 4, 5])
                mesh.box(
                    'darkPaint',
                    [-0.32, 1.37 + line * 0.09, -0.521],
                    [-0.32 + 0.35 - (line % 3) * 0.08, 1.39 + line * 0.09, -0.518],
                );
        }
        if (glass) {
            const top = 2.3 * glass + 0.3 * (1 - glass);
            for (const x of [-half * 0.5, 0, half * 0.5])
                mesh.box(frame, [x - 0.015, 0.3, -0.565], [x + 0.015, top, -0.535]);
            mesh.box(frame, [-half + 0.04, 0.3, -0.565], [half - 0.04, 0.33, -0.535]);
        }
        const seat = 0.46;
        mesh.box('metalPaint', [-half + 0.1, seat - 0.04, -0.5], [half - 0.1, seat, -0.1]);
        mesh.box(frame, [-half + 0.1, 0, -0.45], [-half + 0.14, seat, -0.15]);
        mesh.box(frame, [half - 0.14, 0, -0.45], [half - 0.1, seat, -0.15]);
        const poleAt = half + random.range(0.6, 1);
        mesh.cylinder('metalDark', [poleAt, 0.3], 0.03, [0, 2.7], { segments: 8 });
        mesh.cylinder('signEnamel', [poleAt, 0.3], 0.22, [2.6, 2.63], { segments: 16 });
        mesh.cylinder('metalDark', [poleAt, 0.3], 0.232, [2.595, 2.635], { segments: 16 });
        mesh.cylinder('metalDark', [poleAt, 0.3], 0.045, [2.7, 2.72], { segments: 8, topRadius: 0.02 });
        mesh.cylinder('concrete', [poleAt, 0.3], 0.1, [-0.05, 0.08], { segments: 8, topRadius: 0.05 });
        for (const x of [-half + 0.12, half - 0.12]) mesh.box('rubber', [x - 0.04, 0, -0.46], [x + 0.04, 0.02, -0.18]);
        for (const z of [-0.4, -0.3, -0.2])
            mesh.box('darkPaint', [-half + 0.1, seat + 0.001, z - 0.004], [half - 0.1, seat + 0.004, z + 0.004]);
        mesh.box(frame, [-half - 0.15, 2.35, 0.33], [half + 0.15, 2.45, 0.37]);
        context.addSurface({ x0: -half + 0.15, z0: -0.45, x1: half - 0.15, z1: -0.12 }, seat, 'seat');
        context.addBoxCollider({ x0: -half - 0.1, z0: -0.7, x1: half + 0.1, z1: -0.05 });
        context.addCircleCollider([poleAt, 0.3], 0.06);
        context.addSeat([0, seat, -0.3], { span: Math.max(0, half - 0.5), backless: false });
    });

/** What a pylon has beside its lattice: skirts on its insulators, braces under its arms, footing bolts and step bolts up one leg. */
const addPylonFittings = (
    context: ChunkContext,
    {
        steel,
        base,
        height,
        halfAt,
    }: { steel: MaterialKey; base: number; height: number; halfAt: (y: number) => number },
): void => {
    const { mesh } = context;
    for (const [t, reach] of [
        [0.93, 2.4],
        [0.8, 2.9],
        [0.67, 3.4],
    ]) {
        const arm = height * t;
        for (const side of [-1, 1]) {
            mesh.tube(steel, [side * halfAt(arm - 0.8), arm - 0.8, 0], [side * (reach * 0.7), arm - 0.05, 0], 0.014, 4);
            const x = side * (reach - 0.1);
            for (const drop of [0.2, 0.4, 0.6])
                mesh.cylinder('plasticWhite', [x, 0], 0.075, [arm - 0.05 - drop, arm - 0.04 - drop], {
                    segments: 7,
                    topRadius: 0.05,
                });
            mesh.cylinder('metalDark', [x, 0], 0.045, [arm - 0.06, arm - 0.02], { segments: 6 });
        }
    }
    for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
    ])
        mesh.box('metalDark', [sx * base - 0.12, 0.25, sz * base - 0.12], [sx * base + 0.12, 0.28, sz * base + 0.12]);
    context.withDetail(
        'stepBolts',
        () => {
            for (let step = 0; step * 0.45 + 2.2 < height * 0.62; step++) {
                const y = 2.2 + step * 0.45;
                const half = halfAt(y);
                mesh.tube(steel, [-half - 0.02, y, -half - 0.12], [-half - 0.02, y, -half + 0.12], 0.009, 4);
            }
        },
        true,
    );
};

/** A pylon's four legs on their concrete feet, narrowing to the waist and on to the top. */
const drawPylonLegs = (
    context: ChunkContext,
    steel: MaterialKey,
    base: number,
    waist: number,
    height: number,
    halfAt: (y: number) => number,
): void => {
    const { mesh } = context;
    for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
    ]) {
        mesh.tube(steel, [sx * base, 0, sz * base], [sx * halfAt(waist), waist, sz * halfAt(waist)], 0.05, 5);
        mesh.tube(
            steel,
            [sx * halfAt(waist), waist, sz * halfAt(waist)],
            [sx * halfAt(height), height, sz * halfAt(height)],
            0.04,
            5,
        );
        mesh.cylinder('concrete', [sx * base, sz * base], 0.18, [-0.1, 0.25], { segments: 8 });
        context.addCircleCollider([sx * base, sz * base], 0.12);
    }
};

/** The X-bracing between a pylon's rings. */
const drawPylonBracing = (
    context: ChunkContext,
    steel: MaterialKey,
    height: number,
    levels: number,
    halfAt: (y: number) => number,
): void => {
    const { mesh } = context;
    for (let level = 0; level < levels; level++) {
        const [y0, y1] = [(level / levels) * height, ((level + 1) / levels) * height];
        const [a, b] = [halfAt(y0), halfAt(y1)];
        for (const [dx, dz, ex, ez] of [
            [1, 0, 0, 1],
            [-1, 0, 0, 1],
            [0, 1, 1, 0],
            [0, -1, 1, 0],
        ]) {
            mesh.tube(steel, [dx * a - ex * a, y0, dz * a - ez * a], [dx * b + ex * b, y1, dz * b + ez * b], 0.014, 4);
            mesh.tube(steel, [dx * a + ex * a, y0, dz * a + ez * a], [dx * b - ex * b, y1, dz * b - ez * b], 0.014, 4);
        }
    }
};

/**
 * A lattice pylon: four legs drawn in as they rise, X-braced between rings, with three crossarms of
 * insulators. Returns the tips of the insulators on its first arm, for wires.
 */
export const addPylon = (context: ChunkContext, placement: PropPlacement, height = 15): WireAnchors => {
    const anchors: WireAnchors = [];
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const base = random.range(1.3, 1.9);
        const steel: MaterialKey = random.pick(['metalPaint', 'metalPaint', 'metalRust'] as const);
        const waist = height * 0.62;
        const halfAt = (y: number) =>
            y < waist ? base - ((base - 0.4) * y) / waist : 0.4 - ((y - waist) / (height - waist)) * 0.15;
        const levels = Math.round(height / 2.4);
        drawPylonLegs(context, steel, base, waist, height, halfAt);
        drawPylonBracing(context, steel, height, levels, halfAt);
        for (const [arm, reach] of [
            [0.93, 2.4],
            [0.8, 2.9],
            [0.67, 3.4],
        ].map(([t, r]) => [height * t, r])) {
            const half = halfAt(arm);
            mesh.box(steel, [-reach, arm - 0.05, -0.04], [reach, arm + 0.05, 0.04]);
            for (const side of [-1, 1]) {
                mesh.tube(steel, [side * half, arm - 0.05, 0], [side * reach, arm - 0.05, 0], 0.03, 4);
                mesh.tube(
                    'plasticWhite',
                    [side * (reach - 0.1), arm - 0.05, 0],
                    [side * (reach - 0.1), arm - 0.9, 0],
                    0.035,
                    6,
                );
                if (arm === height * 0.93) anchors.push(mesh.toChunk([side * (reach - 0.1), arm - 0.9, 0]));
            }
        }
        mesh.tube(steel, [0, height, 0], [0, height + 1.2, 0], 0.02, 4);
        addPylonFittings(context, { steel, base, height, halfAt });
        mesh.box('plasticYellow', [-base - 0.1, 2.6, -0.02], [-base + 0.4, 3, 0.02]);
    });
    return anchors;
};

/** A cast-iron pump on a concrete slab, its handle up, a rusty bucket at its foot. */
const drawPump = (context: ChunkContext): void => {
    const { mesh } = context;
    mesh.box('concrete', [-0.4, 0, -0.4], [0.4, 0.12, 0.4]);
    mesh.cylinder('metalDark', [0, 0], 0.09, [0.12, 1], { topRadius: 0.06, segments: 8 });
    mesh.tube('metalDark', [0, 0.95, 0], [0.45, 0.88, 0], 0.03, 5);
    mesh.tube('metalDark', [0, 1, 0], [-0.5, 1.28, 0], 0.016, 4);
    mesh.sphere('metalDark', [0, 1.02, 0], 0.09, 8);
    mesh.tube('metalDark', [0.4, 0.88, 0], [0.5, 0.8, 0], 0.035, 5, true);
    mesh.tube('metalDark', [-0.5, 1.28, 0], [-0.56, 1.2, 0], 0.025, 5, true);
    mesh.cylinder('metalDark', [0, 0], 0.12, [0.12, 0.2], { topRadius: 0.1, segments: 8 });
    for (const [x, z] of [
        [-0.33, -0.33],
        [0.33, -0.33],
        [0.33, 0.33],
        [-0.33, 0.33],
    ])
        mesh.cylinder('metalDark', [x, z], 0.025, [0.12, 0.15], { segments: 5 });
    mesh.cylinder('metalRust', [0.28, 0], 0.1, [0.12, 0.3], { topRadius: 0.12, segments: 8 });
    context.addCircleCollider([0, 0], 0.4);
};

/** A well's roofed windlass: two posts, a rope and bucket on a beam, a crank and a little roof. */
const drawWellWindlass = (context: ChunkContext): void => {
    const { mesh, random } = context;
    for (const x of [-0.75, 0.75]) mesh.box('deadwood', [x - 0.05, 0, -0.05], [x + 0.05, 2.2, 0.05]);
    mesh.tube('deadwood', [-0.75, 1.9, 0], [0.75, 1.9, 0], 0.045, 6);
    const ropeEnd = 0.9 + random.range(0.1, 0.9);
    mesh.tube('rope', [0.2, 1.9, 0], [0.2, ropeEnd, 0], 0.012, 4);
    mesh.cylinder('woodPanel', [0.2, 0], 0.11, [ropeEnd - 0.24, ropeEnd - 0.02], {
        topRadius: 0.13,
        segments: 8,
    });
    mesh.cylinder('metalDark', [0.2, 0], 0.132, [ropeEnd - 0.05, ropeEnd - 0.035], { segments: 8 });
    mesh.tube('metalDark', [0.2, ropeEnd - 0.02, 0], [0.2, ropeEnd + 0.1, 0], 0.006, 3);
    mesh.tube('deadwood', [-0.9, 1.01, 0], [0.9, 1.01, 0], 0.012, 4);
    mesh.tube('metalDark', [0.75, 1.1, 0], [0.75, 1.1, 0.3], 0.012, 4, true);
    mesh.tube('deadwood', [0.75, 1.1, 0.3], [0.75, 1.3, 0.3], 0.02, 5, true);
    for (const x of [-0.75, 0.75]) mesh.tube('deadwood', [x, 0.2, 0], [x * 0.5, 1.9, 0], 0.01, 3);
    mesh.cylinder('deadwood', [0, 0], 0.1, [1.01, 1.2], { segments: 6 });
    for (const side of [-1, 1])
        mesh.orientedBox('deadwood', [0, 2.45, side * 0.4], [1.8, 0.04, 0.9], [side * 0.55, 0, 0]);
};

/** A well: a stone ring with a roofed windlass, a bare ring with a flat lid, or a cast-iron pump on a slab. */
export const addWell = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const style = random.weighted({ roofed: 3, ring: 2, pump: 1.5 });
        const stone: MaterialKey = random.pick(['sandstone', 'concrete', 'mossStone'] as const);
        if (style === 'pump') {
            drawPump(context);
            return;
        }
        mesh.ring(stone, [0, 0], 0.7, [0, 0.9], 'outward');
        for (const y of [0.3, 0.6])
            mesh.lathe(
                stone,
                [0, y, 0],
                [
                    [0.7, -0.012],
                    [0.725, 0],
                    [0.7, 0.012],
                ],
                16,
            );
        mesh.lathe(
            stone,
            [0, 0.9, 0],
            [
                [0.78, -0.07],
                [0.78, 0.02],
                [0.5, 0.02],
            ],
            16,
        );
        mesh.ring(stone, [0, 0], 0.5, [-1.2, 0.9], 'inward');
        mesh.disc(stone, [0, 0], [0.5, 0.7], 0.9);
        if (style === 'roofed') {
            drawWellWindlass(context);
        } else mesh.cylinder('deadwood', [0, 0], 0.55, [0.9, 0.95], { segments: 12 });
        context.addCircleCollider([0, 0], 0.72);
    });

/** What a glasshouse has besides panes: a gutter and downpipe, a door frame, an open vent, legs under its staging, saucers and soil. */
const addGreenhouseFittings = (
    context: ChunkContext,
    {
        half,
        deep,
        eave,
        ridge,
        frame,
        bays,
    }: { half: number; deep: number; eave: number; ridge: number; frame: MaterialKey; bays: number },
): void => {
    const { mesh } = context;
    for (const z of [-deep - 0.05, deep + 0.05])
        mesh.tube('metalDark', [-half, eave - 0.03, z], [half, eave - 0.05, z], 0.03, 5);
    mesh.tube('metalDark', [half + 0.05, eave - 0.05, deep + 0.05], [half + 0.05, 0.1, deep + 0.05], 0.02, 5);
    for (const x of [-0.5, 0.5]) mesh.box(frame, [x - 0.03, 0.2, deep - 0.04], [x + 0.03, eave, deep + 0.04]);
    mesh.box(frame, [-0.53, eave - 0.06, deep - 0.04], [0.53, eave, deep + 0.04]);
    mesh.box('brass', [0.4, 0.95, deep - 0.05], [0.44, 1.05, deep - 0.03]);
    mesh.tube(frame, [-half, ridge + 0.03, 0], [half, ridge + 0.03, 0], 0.015, 4);
    mesh.orientedBox(
        'glass',
        [half * 0.4, (eave + ridge) / 2 + 0.12, deep * 0.5 - 0.2],
        [1, 0.012, 0.75],
        [Math.atan2(0.8, deep) + 0.35, 0, 0],
    );
    for (const x of [-half + 0.7, 0, half - 0.7])
        for (const dx of [-0.5, 0.5])
            for (const dz of [0.12, 0.5])
                mesh.box('woodPanel', [x + dx - 0.025, 0, -deep + dz - 0.02], [x + dx + 0.025, 0.7, -deep + dz + 0.02]);
    for (let bay = 1; bay < bays; bay++)
        mesh.box(
            frame,
            [-half + (bay / bays) * (half * 2) - 0.012, 0.2, -deep - 0.02],
            [-half + (bay / bays) * (half * 2) + 0.012, eave, -deep + 0.02],
        );
    for (const x of [-half + 0.7, 0, half - 0.7])
        for (let pot = 0; pot < 3; pot++) {
            const px = x - 0.3 + pot * 0.3;
            mesh.cylinder('terracotta', [px, -deep + 0.32], 0.12, [0.76, 0.775], { segments: 8 });
            mesh.cylinder('peat', [px, -deep + 0.32], 0.1, [0.89, 0.9], { segments: 8 });
        }
};

/** The staging along a glasshouse's back wall, pots of crops on it. */
const drawGreenhouseStaging = (context: ChunkContext, half: number, deep: number): void => {
    const { mesh, random } = context;
    for (const x of [-half + 0.7, 0, half - 0.7]) {
        mesh.roundedBox('woodPanel', [x - 0.55, 0.7, -deep + 0.1], [x + 0.55, 0.76, -deep + 0.55], 0.01, 1);
        for (let pot = 0; pot < 3; pot++) {
            const px = x - 0.3 + pot * 0.3;
            mesh.cylinder('terracotta', [px, -deep + 0.32], 0.09, [0.76, 0.9], { topRadius: 0.11, segments: 8 });
            mesh.ellipsoid(
                random.chance(0.8) ? 'cropGreen' : 'fruitRed',
                [px, 1.02, -deep + 0.32],
                [0.11, 0.14, 0.11],
                [0, 1, 0],
                0,
                6,
            );
        }
    }
};

/**
 * A glasshouse `length` along x: an iron frame glazed with milky panes that glow with the sun behind them
 * from the outside, a gabled roof, a door at one end, staging and pots inside. The day it lets in is real.
 */
export const addGreenhouse = (
    context: ChunkContext,
    placement: PropPlacement,
    length: number,
    glass: BacklitGlass = 'backlitMilk',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, deep] = [length / 2, 1.3];
        const frame: MaterialKey = random.pick(['greenhouseFrame', 'metalPaint', 'plasticWhite'] as const);
        const eave = 1.9;
        mesh.box('concrete', [-half - 0.08, 0, -deep - 0.08], [half + 0.08, 0.2, deep + 0.08]);
        for (const x of [-half, half])
            for (const z of [-deep, deep]) mesh.box(frame, [x - 0.04, 0.2, z - 0.04], [x + 0.04, eave, z + 0.04]);
        const bays = Math.max(2, Math.round(length / 1.2));
        for (let bay = 0; bay <= bays; bay++) {
            const x = -half + (bay / bays) * length;
            for (const z of [-deep, deep]) mesh.box(frame, [x - 0.025, 0.2, z - 0.025], [x + 0.025, eave, z + 0.025]);
        }
        const options = { glass, strength: 0.8 };
        addBacklitPanel(context, [-half, -deep - 0.01], [half, -deep - 0.01], [0.25, eave], options);
        addBacklitPanel(context, [half, deep + 0.01], [0.5, deep + 0.01], [0.25, eave], options);
        addBacklitPanel(context, [-0.5, deep + 0.01], [-half, deep + 0.01], [0.25, eave], options);
        addBacklitPanel(context, [-half - 0.01, deep], [-half - 0.01, -deep], [0.25, eave], options);
        for (const z of [-deep, deep]) mesh.box(frame, [-half, eave, z - 0.03], [half, eave + 0.04, z + 0.03]);
        // The roof: two slopes of old glass, one or two panes slipped out of their bars.
        const ridge = eave + 0.8;
        for (const side of [-1, 1]) {
            mesh.orientedBox(
                'glass',
                [0, (eave + ridge) / 2, side * deep * 0.5],
                [length, 0.015, Math.hypot(deep, 0.8)],
                [side * Math.atan2(0.8, deep), 0, 0],
            );
            for (let bay = 0; bay <= bays; bay++) {
                const x = -half + (bay / bays) * length;
                mesh.tube(frame, [x, eave, side * deep], [x, ridge, 0], 0.02, 4);
            }
        }
        mesh.tube(frame, [-half, ridge, 0], [half, ridge, 0], 0.03, 5);
        drawGreenhouseStaging(context, half, deep);
        addGreenhouseFittings(context, { half, deep, eave, ridge, frame, bays });
        context.addBoxCollider({ x0: -half, z0: -deep - 0.05, x1: half, z1: -deep + 0.05 });
        context.addBoxCollider({ x0: -half, z0: deep - 0.05, x1: -0.5, z1: deep + 0.05 });
        context.addBoxCollider({ x0: 0.5, z0: deep - 0.05, x1: half, z1: deep + 0.05 });
        context.addBoxCollider({ x0: -half - 0.05, z0: -deep, x1: -half + 0.05, z1: deep });
        context.addBoxCollider({ x0: half - 0.05, z0: -deep, x1: half + 0.05, z1: deep });
    });

export type FruitKind = 'apple' | 'pear' | 'plum' | 'bare';

/** Fruit hanging below a limb's tip, each on its stalk. */
const drawFruitOnLimb = (context: ChunkContext, tip: Vec3, fruit: MaterialKey): void => {
    const { mesh, random } = context;
    for (let each = random.integer(0, 4); each > 0; each--) {
        const at: Vec3 = [
            tip[0] + random.range(-0.45, 0.45),
            tip[1] - random.range(0.2, 0.5),
            tip[2] + random.range(-0.45, 0.45),
        ];
        mesh.sphere(fruit, at, 0.055, 5);
        context.withDetail(
            'stalk',
            () => mesh.tube('deadwood', [at[0], at[1] + 0.04, at[2]], [at[0] + 0.01, at[1] + 0.1, at[2]], 0.004, 3),
            true,
        );
    }
};

/** The pruning cuts on a fruit tree's trunk, a stake tied to it and bare soil round its foot. */
const drawFruitTreePruning = (context: ChunkContext): void => {
    const { mesh } = context;
    context.withDetail('pruning', () => {
        for (let cut = 0; cut < 3; cut++) {
            const [angle, y] = [context.random.range(0, Math.PI * 2), context.random.range(0.5, 1.1)];
            const [x, z] = [Math.cos(angle) * 0.16, Math.sin(angle) * 0.16];
            mesh.taperedTube('deadwood', [x * 0.7, y, z * 0.7], [x * 1.9, y + 0.07, z * 1.9], [0.03, 0.022], 5);
            mesh.taperedTube(
                'fairCream',
                [x * 1.9, y + 0.07, z * 1.9],
                [x * 1.95, y + 0.075, z * 1.95],
                [0.022, 0.021],
                5,
            );
        }
        const stake = context.random.range(0, Math.PI * 2);
        mesh.tube(
            'deadwood',
            [Math.cos(stake) * 0.3, 0, Math.sin(stake) * 0.3],
            [Math.cos(stake) * 0.24, 1.5, Math.sin(stake) * 0.24],
            0.02,
            5,
            true,
        );
        mesh.tube(
            'rope',
            [Math.cos(stake) * 0.15, 0.95, Math.sin(stake) * 0.15],
            [Math.cos(stake) * 0.25, 0.95, Math.sin(stake) * 0.25],
            0.008,
            3,
        );
        mesh.disc('peat', [0, 0], [0.18, 0.5], 0.01);
    });
};

/** A fruit tree of an orchard, pruned low and wide: a short gnarled trunk, a few limbs, leaves and fruit, or none. */
export const addFruitTree = (context: ChunkContext, placement: PropPlacement, kind: FruitKind = 'apple'): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const height = random.range(2.2, 3.2);
        const fork: Vec3 = [random.range(-0.15, 0.15), height * 0.5, random.range(-0.15, 0.15)];
        addLimb(
            context,
            'bark',
            wanderingPath(context, trunkFoot(context, 0.24, 0.2), fork, { steps: 2, wander: 0.08 }),
            {
                radii: [0.17, 0.11],
                flare: 0.4,
                gnarl: 0.18,
                sides: 7,
                rings: 4,
            },
        );
        const [leaf, fruit]: [Foliage, MaterialKey] =
            kind === 'pear'
                ? ['foliageOlive', 'fruitYellow']
                : kind === 'plum'
                  ? ['foliageDark', 'plumVelvet']
                  : ['cropGreen', 'fruitRed'];
        const limbs = random.integer(4, 5);
        for (let limb = 0; limb < limbs; limb++) {
            const angle = (limb / limbs) * Math.PI * 2 + random.range(-0.3, 0.3);
            const reach = random.range(0.9, 1.5);
            const tip: Vec3 = [
                fork[0] + Math.cos(angle) * reach,
                height * random.range(0.85, 1.05),
                fork[2] + Math.sin(angle) * reach,
            ];
            addLimb(context, 'bark', [fork, [(fork[0] + tip[0]) / 2, fork[1] + 0.1, (fork[2] + tip[2]) / 2], tip], {
                radii: [0.07, 0.02],
                sides: 5,
                rings: 4,
                gnarl: 0.12,
            });
            if (kind === 'bare') continue;

            addLeafClump(context, leaf, tip, {
                radii: [0.6, 0.35, 0.6],
                roughness: 0.3,
                sag: 0.3,
                spin: random.range(0, 3),
            });
            drawFruitOnLimb(context, tip, fruit);
        }
        if (random.chance(0.35)) mesh.sphere(fruit, [random.range(-0.6, 0.6), 0.03, random.range(-0.6, 0.6)], 0.055, 5);
        drawFruitTreePruning(context);
        context.addCircleCollider([0, 0], 0.2);
    });

export type CropKind = 'cabbage' | 'corn' | 'wheat' | 'sunflower' | 'beans' | 'pumpkin';

/** The loose outer leaves of a cabbage at `at`, opened round its head and curling out at their tips. */
const drawCabbageLeaves = ({ mesh, random }: ChunkContext, head: MaterialKey, at: Vec3): void => {
    const start = random.range(0, 1);
    for (let leaf = 0; leaf < 5; leaf++) {
        const angle = start + (leaf / 5) * Math.PI * 2;
        const [out, rise] = [random.range(0.19, 0.23), random.range(0.13, 0.18)];
        mesh.ellipsoid(
            head,
            [at[0] + Math.cos(angle) * out, rise, at[2] + Math.sin(angle) * out],
            [0.13, 0.014, 0.12],
            [-Math.cos(angle) * 0.9, 1, -Math.sin(angle) * 0.9],
            angle,
            4,
        );
    }
};

/** The ribs swelling round a pumpkin at `at`, and the stalk it was cut from. */
const drawPumpkinRibs = ({ mesh, random }: ChunkContext, at: Vec3): void => {
    for (let rib = 0; rib < 7; rib++) {
        const angle = (rib / 7) * Math.PI * 2;
        mesh.ellipsoid(
            'pumpkin',
            [at[0] + Math.cos(angle) * 0.115, 0.2, at[2] + Math.sin(angle) * 0.115],
            [0.1, 0.158, 0.1],
            [0, 1, 0],
            angle,
            4,
        );
    }
    const lean = random.range(-0.05, 0.05);
    mesh.taperedTube('cropGreen', [at[0], 0.33, at[2]], [at[0] + lean, 0.43, at[2] + 0.03], [0.026, 0.014], 5);
};

/** One plant of a crop bed. */
const drawCrop = (context: ChunkContext, crop: CropKind, at: Vec3, x: number): void => {
    const { mesh, random } = context;
    if (crop === 'cabbage') {
        const head = random.chance(0.15) ? 'fruitRed' : 'cropGreen';
        mesh.ellipsoid(head, [at[0], 0.2, at[2]], [0.2, 0.15, 0.2], [0, 1, 0], x, 6);
        context.withDetail(
            `leaves ${at[0].toFixed(3)} ${at[2].toFixed(3)}`,
            () => drawCabbageLeaves(context, head, at),
            true,
        );
    } else if (crop === 'pumpkin') {
        mesh.ellipsoid('pumpkin', [at[0], 0.2, at[2]], [0.2, 0.16, 0.2], [0, 1, 0], 0, 6);
        context.withDetail(`stalk ${at[0].toFixed(3)} ${at[2].toFixed(3)}`, () => drawPumpkinRibs(context, at), true);
    } else if (crop === 'wheat')
        mesh.tube('cropGold', at, [at[0] + random.range(-0.05, 0.05), 0.95 + random.range(-0.1, 0.1), at[2]], 0.012, 3);
    else if (crop === 'corn') {
        const top = random.range(1.6, 2.2);
        mesh.tube('cropGreen', at, [at[0], top, at[2]], 0.02, 4);
        mesh.ellipsoid('cropGreen', [at[0] + 0.15, top * 0.6, at[2]], [0.25, 0.015, 0.05], [0, 1, 0], 0.4, 4);
        mesh.ellipsoid('cropGold', [at[0], top * 0.7, at[2] + 0.04], [0.025, 0.1, 0.025], [0, 1, 0], 0, 4);
        context.withDetail(
            'tassel',
            () => {
                for (const lean of [-0.06, 0, 0.06])
                    mesh.tube('cropGold', [at[0], top, at[2]], [at[0] + lean, top + 0.2, at[2] + lean * 0.5], 0.006, 3);
            },
            true,
        );
    } else if (crop === 'sunflower') {
        const top = random.range(1.5, 2.3);
        mesh.tube('cropGreen', at, [at[0], top, at[2]], 0.025, 4);
        mesh.disc('fruitYellow', [at[0], at[2]], [0.07, 0.17], top);
        mesh.disc('deadwood', [at[0], at[2]], [0, 0.07], top + 0.01);
    } else {
        mesh.tube('cropGreen', at, [at[0], 0.8, at[2]], 0.01, 3);
        mesh.tube('deadwood', [at[0] + 0.1, 0.07, at[2]], [at[0], 1.4, at[2]], 0.012, 3);
    }
};

/** A bed of ploughed soil `length` along x and `width` across, with rows of one crop, some of it gone to seed. */
export const addCropBed = (
    context: ChunkContext,
    placement: PropPlacement,
    length: number,
    width: number,
    crop: CropKind,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('plotSoil', [-length / 2, 0, -width / 2], [length / 2, 0.07, width / 2], ['bottom']);
        const rows = Math.max(1, Math.round(width / 0.55));
        for (let row = 0; row < rows; row++) {
            const z = -width / 2 + ((row + 0.5) / rows) * width;
            mesh.roundedBox(
                'plotSoil',
                [-length / 2 + 0.05, 0.05, z - 0.14],
                [length / 2 - 0.05, 0.11, z + 0.14],
                0.025,
                1,
            );
        }
        for (const z of [-width / 2 - 0.03, width / 2 + 0.03])
            mesh.box('deadwood', [-length / 2, 0, z - 0.015], [length / 2, 0.14, z + 0.015]);
        for (const x of [-length / 2 - 0.03, length / 2 + 0.03])
            mesh.box('deadwood', [x - 0.015, 0, -width / 2], [x + 0.015, 0.14, width / 2]);
        mesh.tube(
            'deadwood',
            [-length / 2 + 0.2, 0, -width / 2 - 0.15],
            [-length / 2 + 0.2, 0.45, -width / 2 - 0.15],
            0.012,
            4,
            true,
        );
        mesh.box(
            'plasticWhite',
            [-length / 2 + 0.14, 0.38, -width / 2 - 0.165],
            [-length / 2 + 0.26, 0.48, -width / 2 - 0.15],
        );
        for (let row = 0; row < rows; row++) {
            const z = -width / 2 + ((row + 0.5) / rows) * width;
            for (
                let x = -length / 2 + 0.25;
                x < length / 2 - 0.1;
                x += crop === 'wheat' ? 0.12 : crop === 'corn' ? 0.35 : 0.45
            ) {
                if (random.chance(0.1)) continue;

                const at: Vec3 = [x + random.range(-0.05, 0.05), 0.07, z + random.range(-0.05, 0.05)];
                drawCrop(context, crop, at, x);
            }
        }
    });

/** The planks, brace, hinges and latch on a shed's door, its face at `front`. */
const drawShedDoorFittings = (mesh: MeshBatcher, front: number): void => {
    for (const x of [-0.17, 0.05, 0.27])
        mesh.box('darkPaint', [x - 0.004, 0.02, front], [x + 0.004, 1.68, front + 0.006]);
    mesh.tube('deadwood', [-0.34, 0.1, front + 0.015], [0.34, 1.62, front + 0.015], 0.012, 4);
    for (const y of [0.3, 1.4]) mesh.box('metalDark', [-0.34, y, front], [-0.1, y + 0.03, front + 0.012]);
    mesh.tube('metalDark', [0.28, 0.9, front + 0.02], [0.28, 1.0, front + 0.02], 0.012, 4, true);
};

/** A shed's door framed, its window framed, its roof edged and its corners posted. */
const addShedFittings = (context: ChunkContext, { half, deep }: { half: number; deep: number }): void => {
    const { mesh } = context;
    const front = deep + 0.03;
    for (const x of [-0.4, 0.37]) mesh.box('deadwood', [x, 0, front - 0.01], [x + 0.03, 1.74, front + 0.02]);
    mesh.box('deadwood', [-0.4, 1.7, front - 0.01], [0.4, 1.74, front + 0.02]);
    for (const z of [-0.3, 0.3]) mesh.box('deadwood', [half - 0.03, 0.88, z - 0.015], [half + 0.03, 1.42, z + 0.015]);
    mesh.box('deadwood', [half - 0.03, 1.13, -0.3], [half + 0.03, 1.16, 0.3]);
    for (const [x, z] of [
        [-half, -deep],
        [half, -deep],
        [-half, deep],
        [half, deep],
    ])
        mesh.box('deadwood', [x - 0.03, 0, z - 0.03], [x + 0.03, 1.92, z + 0.03]);
};

/** A little allotment shed with a water butt beside it: boards, tin, or old doors nailed together. */
export const addPlotShed = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, deep] = [random.range(0.8, 1.2), random.range(0.7, 1)];
        const wall: MaterialKey = random.pick([
            'woodPanel',
            'corrugatedGreen',
            'corrugatedRust',
            'deadwood',
            'fairBoards',
        ] as const);
        mesh.box(wall, [-half, 0, -deep], [half, 1.9, deep], ['bottom', 'top']);
        for (const side of [-1, 1])
            mesh.orientedBox(
                random.pick(['corrugatedRust', 'metalRust', 'rubber'] as const),
                [0, 2.12, side * deep * 0.5],
                [half * 2 + 0.3, 0.04, deep + 0.5],
                [side * 0.25, 0, 0],
            );
        addPaintedDoor(context, doorwayOnFace([-0.35, 0.35], [0, 1.7], deep), { style: 'plank' }, () => {
            mesh.box('darkPaint', [-0.35, 0, deep], [0.35, 1.7, deep + 0.03]);
            drawShedDoorFittings(mesh, deep + 0.03);
        });
        mesh.box('glass', [half - 0.02, 0.9, -0.3], [half + 0.02, 1.4, 0.3]);
        addShedFittings(context, { half, deep });
        if (random.chance(0.6)) {
            const x = half + 0.5;
            mesh.cylinder('plasticRed', [x, 0], 0.28, [0, 0.8], { segments: 10 });
            mesh.cylinder('metalDark', [x, 0], 0.29, [0.8, 0.84], { segments: 10 });
            for (const y of [0.2, 0.55]) mesh.cylinder('metalDark', [x, 0], 0.292, [y, y + 0.025], { segments: 10 });
            mesh.tube('metalDark', [x - 0.28, 0.25, 0], [x - 0.36, 0.25, 0], 0.014, 5, true);
            mesh.tube('plasticRed', [half + 0.12, 2.05, 0.1], [x - 0.05, 0.84, 0], 0.025, 5);
            context.addCircleCollider([x, 0], 0.3);
        }
        context.addBoxCollider({ x0: -half, z0: -deep, x1: half, z1: deep });
    });

/** A field gate standing on its own between two posts, left open on the grass, that still swings. */
export const addFieldGate = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const width = random.range(2.2, 3.2);
        for (const x of [0, width]) {
            mesh.box('deadwood', [x - 0.09, -0.4, -0.09], [x + 0.09, 1.5, 0.09]);
            mesh.cylinder('deadwood', [x, 0], 0.095, [1.5, 1.6], { segments: 4, topRadius: 0.0 });
            mesh.box('metalRust', [x - 0.095, 0.4, -0.095], [x + 0.095, 0.43, 0.095]);
            context.addCircleCollider([x, 0], 0.1);
        }
        const open = random.range(-0.5, 0.9);
        const reach = width - 0.11;
        const doorway: PaintedDoorway = {
            from: [0.09, 0.3, 0],
            to: [reach, 0.3, 0],
            height: 1.05,
            out: [0, 0, open > 0 ? -1 : 1],
        };
        const drawGate = () => {
            for (const y of [0.3, 0.55, 0.8, 1.05, 1.3])
                mesh.box('metalRust', [0, y, -0.02], [width - 0.2, y + 0.05, 0.02]);
            mesh.tube('metalRust', [0, 0.3, 0], [width - 0.2, 1.3, 0], 0.015, 4);
            mesh.box('metalRust', [0, 0.3, -0.02], [0.04, 1.35, 0.02]);
            mesh.box('metalRust', [width - 0.24, 0.3, -0.02], [width - 0.2, 1.35, 0.02]);
            mesh.box('metalRust', [0, 1.06, -0.03], [0.5, 1.09, 0.03]);
            mesh.tube('metalDark', [width - 0.3, 0.9, 0.03], [width - 0.1, 0.95, 0.03], 0.012, 4, true);
            mesh.tube('metalDark', [width - 0.28, 0.76, 0.04], [width - 0.28, 0.86, 0.04], 0.006, 4, true);
            for (let slat = 1; slat < 4; slat++)
                mesh.box(
                    'metalRust',
                    [(slat / 4) * (width - 0.2) - 0.02, 0.3, -0.02],
                    [(slat / 4) * (width - 0.2) + 0.02, 1.3, 0.02],
                );
        };
        addPropDoor(context, doorway, { style: 'gate', stands: Math.abs(open) }, () =>
            mesh.withFrame({ position: [0.09, 0], turns: 0 }, drawGate),
        );
    });

/** A row of white hives on legs, lids askew, a few with a frame pulled out and left leaning. */
export const addBeehives = (context: ChunkContext, placement: PropPlacement, count = 4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('beehives', [((count - 1) * 0.9) / 2, 0.6, 0]);
        const body: MaterialKey = random.pick(['plasticWhite', 'fairBlue', 'fairYellow', 'fairCream'] as const);
        for (let hive = 0; hive < count; hive++) {
            const x = hive * 0.9;
            const stories = random.integer(1, 3);
            for (const dx of [-0.2, 0.2]) mesh.box('deadwood', [x + dx - 0.03, 0, -0.2], [x + dx + 0.03, 0.35, 0.2]);
            mesh.box('deadwood', [x - 0.24, 0.35, -0.2], [x + 0.24, 0.37, 0.2]);
            mesh.box('deadwood', [x - 0.1, 0.35, 0.22], [x + 0.1, 0.375, 0.34]);
            mesh.box('darkPaint', [x - 0.09, 0.376, 0.215], [x + 0.09, 0.4, 0.222]);
            for (let story = 0; story < stories; story++)
                mesh.roundedBox(
                    body,
                    [x - 0.26, 0.35 + story * 0.24, -0.22],
                    [x + 0.26, 0.35 + (story + 1) * 0.24 - 0.01, 0.22],
                    0.01,
                    1,
                );
            for (let story = 0; story < stories; story++) {
                const y = 0.35 + story * 0.24;
                for (const z of [-0.222, 0.222])
                    mesh.box('darkPaint', [x - 0.08, y + 0.14, z - 0.003], [x + 0.08, y + 0.17, z + 0.003]);
                for (const dx of [-0.262, 0.262])
                    mesh.box('darkPaint', [x + dx - 0.003, y + 0.14, -0.06], [x + dx + 0.003, y + 0.17, 0.06]);
            }
            const top = 0.35 + stories * 0.24;
            mesh.orientedBox(
                'metalPaint',
                [x + random.range(-0.04, 0.04), top + 0.03, 0],
                [0.62, 0.04, 0.5],
                [0, random.range(-0.1, 0.1), random.range(-0.05, 0.05)],
            );
            context.addBoxCollider({ x0: x - 0.28, z0: -0.24, x1: x + 0.28, z1: 0.24 });
        }
    });

/** The rivets of a trough's flanks, patches of dark paint and a scum of weed on its water. */
const drawTroughDetails = (context: ChunkContext, half: number, full: boolean): void => {
    const { mesh } = context;
    context.withDetail(
        'rivets',
        () => {
            for (let rivet = 0; rivet < Math.floor((half * 2) / 0.14); rivet++) {
                const x = -half + 0.07 + rivet * 0.14;
                for (const z of [-0.309, 0.309])
                    mesh.box('metalDark', [x - 0.007, 0.62, z - 0.004], [x + 0.007, 0.634, z + 0.004]);
            }
            for (let patch = 0; patch < 3; patch++)
                mesh.ellipsoid(
                    'darkPaint',
                    [
                        context.random.range(-half, half) * 0.8,
                        context.random.range(0.25, 0.5),
                        0.305 * context.random.pick([-1, 1]),
                    ],
                    [0.12, 0.012, 0.08],
                    [0, 0, 1],
                    0,
                    5,
                );
            if (full)
                mesh.ellipsoid(
                    'cropGreen',
                    [context.random.range(-half, half) * 0.5, 0.558, context.random.range(-0.15, 0.15)],
                    [0.18, 0.004, 0.1],
                    [0, 1, 0],
                    0,
                    6,
                );
        },
        true,
    );
};

/** A cattle trough: a long steel tub on blocks, a skin of green water in it, or dry and rusted through. */
export const addTrough = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = random.range(0.8, 1.3);
        mesh.box('metalRust', [-half, 0.15, -0.3], [half, 0.7, -0.27]);
        mesh.box('metalRust', [-half, 0.15, 0.27], [half, 0.7, 0.3]);
        mesh.box('metalRust', [-half, 0.15, -0.3], [-half + 0.03, 0.7, 0.3]);
        mesh.box('metalRust', [half - 0.03, 0.15, -0.3], [half, 0.7, 0.3]);
        mesh.box('metalRust', [-half, 0.12, -0.3], [half, 0.15, 0.3]);
        const full = random.chance(0.6);
        if (full) mesh.box('streamWater', [-half + 0.03, 0.55, -0.27], [half - 0.03, 0.56, 0.27]);
        for (const z of [-0.285, 0.285]) mesh.tube('metalRust', [-half, 0.7, z], [half, 0.7, z], 0.02, 5);
        for (const x of [-half, half]) mesh.tube('metalRust', [x, 0.7, -0.285], [x, 0.7, 0.285], 0.02, 5);
        for (const z of [-0.305, 0.305])
            for (let rib = 0; rib < 5; rib++) {
                const x = -half + 0.15 + (rib / 4) * (half * 2 - 0.3);
                mesh.box('metalRust', [x - 0.015, 0.15, z - 0.008], [x + 0.015, 0.7, z + 0.008]);
            }
        drawTroughDetails(context, half, full);
        mesh.cylinder('metalDark', [half - 0.25, -0.2], 0.03, [0.7, 1.05], { segments: 6 });
        mesh.tube('metalDark', [half - 0.25, 1.02, -0.2], [half - 0.25, 1.02, -0.05], 0.025, 5, true);
        for (const x of [-half + 0.2, half - 0.2]) mesh.box('concrete', [x - 0.12, 0, -0.25], [x + 0.12, 0.12, 0.25]);
        context.addBoxCollider({ x0: -half, z0: -0.3, x1: half, z1: 0.3 });
    });

/** A wheelbarrow tipped on its nose against a post, or lying with its wheel in the air. */
export const addWheelbarrow = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const colour: MaterialKey = random.pick(['metalRust', 'plasticYellow', 'fairGreen', 'metalDark'] as const);
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { pitch: random.range(0.5, 1.1) } }, () => {
            mesh.roundedBox(colour, [-0.32, 0.3, -0.5], [0.32, 0.55, 0.2], 0.05, 1);
            for (const x of [-0.25, 0.25]) mesh.tube('deadwood', [x, 0.35, -0.2], [x, 0.4, -1.1], 0.022, 5);
            mesh.torus('rubber', [0, 0.2, 0.35], 0.2, 0.05, { axis: 'x' });
            mesh.tube('metalPaint', [-0.025, 0.2, 0.35], [0.025, 0.2, 0.35], 0.16, 12, true);
            mesh.tube('metalDark', [-0.1, 0.2, 0.35], [0.1, 0.2, 0.35], 0.03, 6, true);
            for (const x of [-0.07, 0.07]) mesh.tube('metalDark', [x, 0.2, 0.35], [x * 0.9, 0.3, 0.1], 0.012, 4);
            for (const x of [-0.25, 0.25]) {
                mesh.tube('rubber', [x, 0.4, -0.95], [x, 0.4, -1.1], 0.03, 6, true);
                mesh.tube('metalDark', [x, 0.3, -0.12], [x, 0.0, -0.18], 0.016, 4);
            }
            for (const z of [-0.3, 0, 0.1]) mesh.box(colour, [-0.33, 0.52, z - 0.01], [0.33, 0.56, z + 0.01]);
            mesh.box('metalDark', [-0.34, 0.54, -0.5], [0.34, 0.56, -0.48]);
        });
        context.addCircleCollider([0, -0.3], 0.5);
    });

/** A few pumpkins and squashes lying in the weeds where the vines gave out. */
export const addPumpkins = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (let gourd = random.integer(2, 6); gourd > 0; gourd--) {
            const size = random.range(0.14, 0.32);
            const at: Vec2 = [random.range(-0.7, 0.7), random.range(-0.7, 0.7)];
            const gourd: MaterialKey = random.weighted<MaterialKey>({ pumpkin: 4, fruitYellow: 1, cropGreen: 1 });
            const turn = random.range(0, 3);
            mesh.ellipsoid(gourd, [at[0], size * 0.7, at[1]], [size, size * 0.8, size], [0, 1, 0], turn, 7);
            mesh.tube('deadwood', [at[0], size * 1.4, at[1]], [at[0] + 0.02, size * 1.6, at[1]], 0.015, 4);
            context.withDetail(
                'gourd',
                () => {
                    mesh.tube(
                        'deadwood',
                        [at[0] + 0.02, size * 1.6, at[1]],
                        [at[0] + 0.05, size * 1.7, at[1] + 0.02],
                        0.012,
                        4,
                        true,
                    );
                    mesh.ellipsoid(
                        'cropGreen',
                        [at[0] + size * 1.2, 0.02, at[1] + size * 0.5],
                        [0.12, 0.008, 0.09],
                        [0, 1, 0],
                        turn,
                        5,
                    );
                    for (const rib of [-0.5, 0.5])
                        mesh.ellipsoid(
                            gourd,
                            [at[0] + rib * size * 0.55, size * 0.7, at[1] + size * 0.6],
                            [size * 0.18, size * 0.62, size * 0.18],
                            [0, 1, 0],
                            0,
                            5,
                        );
                },
                true,
            );
        }
        mesh.tube('cropGreen', [-0.8, 0.03, 0], [0.8, 0.03, random.range(-0.4, 0.4)], 0.012, 4);
    });
