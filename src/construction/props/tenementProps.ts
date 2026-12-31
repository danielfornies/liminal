import type { MaterialKey } from '../../materials/materialCatalog';
import { polarOffset } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { drawPlate, drawRim } from '../elements/turnedParts';
import type { MeshBatcher } from '../MeshBatcher';

/** Half the width of the lattice shaft a tenement's lift runs in, and how tall its car is. */
export const liftCage = { half: 0.95, car: 2.2 } as const;

/** The car: a varnished box with a lamp left on in it, seen through its gate. */
const drawCar = (context: ChunkContext, floor: number): void => {
    const { mesh } = context;
    const [half, top] = [liftCage.half - 0.16, floor + liftCage.car];
    const wood = 'mahogany';
    mesh.box('metalDark', [-half, floor - 0.12, -half], [half, floor, half]);
    mesh.box('metalDark', [-half, top, -half], [half, top + 0.1, half]);
    for (const x of [-half, half - 0.04]) mesh.box(wood, [x, floor, -half], [x + 0.04, top, half]);
    mesh.box(wood, [-half, floor, -half], [half, top, -half + 0.04]);
    mesh.box('mirrorSilver', [-0.36, floor + 1, -half + 0.04], [0.36, floor + 1.9, -half + 0.05]);
    for (let bar = 0; bar <= 7; bar++) {
        const x = -half + 0.05 + (bar / 7) * (half * 2 - 0.1);
        mesh.box('brass', [x - 0.008, floor, half - 0.03], [x + 0.008, top, half - 0.014]);
    }
    addGlow(
        context,
        'bulbWarm',
        { behavior: steadyLight, lightPosition: [0, top - 0.3, half + 0.35], candela: 9 },
        (lit) => mesh.sphere(lit, [0, top - 0.12, 0], 0.09, 10),
    );
};

/**
 * The lattice shaft of a tenement's lift, from `from` to `to`, standing open in the well of its stair, with the car stopped
 * between two floors at `car` and its lamp still on. Nobody can call it.
 */
export const addLiftCage = (
    context: ChunkContext,
    position: Vec2,
    { from = 0, to = context.ceilingHeight, car }: { from?: number; to?: number; car: number },
): void =>
    context.withFrame({ position, turns: context.random.integer(0, 3) as 0 | 1 | 2 | 3, decay: 'whole' }, () => {
        const { mesh } = context;
        const { half } = liftCage;
        const corners: Vec2[] = [
            [-half, -half],
            [half, -half],
            [half, half],
            [-half, half],
        ];
        for (const [x, z] of corners) mesh.box('metalDark', [x - 0.035, from, z - 0.035], [x + 0.035, to, z + 0.035]);
        const bands = Math.max(2, Math.round((to - from) / 1.15));
        for (const [index, [ax, az]] of corners.entries()) {
            const [bx, bz] = corners[(index + 1) % 4];
            const normal: Vec3 = [Math.sign(ax + bx), 0, Math.sign(az + bz)];
            const at = (share: number, y: number): Vec3 => [lerp(ax, bx, share), y, lerp(az, bz, share)];
            mesh.quad('chainLink', [at(0, from), at(1, from), at(1, to), at(0, to)], normal);
            for (let band = 0; band <= bands; band++) {
                const y = from + ((to - from) * band) / bands;
                const [low, high] = [at(0, y - 0.02), at(1, y + 0.02)];
                mesh.box(
                    'metalDark',
                    [low[0] - 0.012, low[1], low[2] - 0.012],
                    [high[0] + 0.012, high[1], high[2] + 0.012],
                );
            }
        }
        for (const x of [-0.12, 0, 0.12])
            mesh.tube('metalDark', [x, car + liftCage.car + 0.1, 0], [x, to, 0], 0.012, 5);
        drawCar(context, car);
        context.addBoxCollider({ x0: -half, z0: -half, x1: half, z1: half }, { bottom: from, top: to });
    });

/** The measures of one letter box of a bank. */
export const letterBox = { wide: 0.3, high: 0.24, deep: 0.3 } as const;

/** The front of one box: its slot, its lock, now and then its door hanging open or a letter left in it. */
const drawBox = (context: ChunkContext, [x, y]: Vec2, paint: MaterialKey): void => {
    const { mesh, random } = context;
    const [half, high] = [letterBox.wide / 2 - 0.012, letterBox.high - 0.024];
    const face = letterBox.deep / 2;
    const state = random.weighted({ shut: 40, stuffed: 1.6, open: 1 });
    if (state === 'open') {
        mesh.box('darkPaint', [x - half, y, face], [x + half, y + high, face + 0.002], ['s']);
        mesh.box(paint, [x - half, y, face], [x - half + 0.008, y + high, face + half * 1.7]);
        return;
    }
    mesh.box(paint, [x - half, y, face], [x + half, y + high, face + 0.014], ['n']);
    mesh.box('darkPaint', [x - 0.09, y + high - 0.06, face + 0.014], [x + 0.09, y + high - 0.038, face + 0.016], ['n']);
    mesh.box('brass', [x - 0.03, y + 0.05, face + 0.014], [x + 0.03, y + 0.08, face + 0.018], ['n']);
    if (state !== 'stuffed') return;

    for (let letter = 0; letter < 2; letter++)
        mesh.orientedBox(
            'parchment',
            [x + random.range(-0.03, 0.03), y + high - 0.05 + letter * 0.006, face + 0.05],
            [0.15, 0.004, 0.1],
            [random.range(0.1, 0.4), random.range(-0.2, 0.2), 0],
        );
};

/**
 * A wall of letter boxes along x, `columns` of them and `rows` high, facing +z: every home there is up the stairs, and
 * more of them than the house could hold.
 */
export const addLetterBoxes = (
    context: ChunkContext,
    placement: PropPlacement,
    [columns, rows]: Vec2,
    paint: MaterialKey,
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const half = (columns * letterBox.wide) / 2;
        const [foot, top] = [0.16, 0.16 + rows * letterBox.high];
        const depth = letterBox.deep / 2;
        mesh.box('metalDark', [-half + 0.05, 0, -depth + 0.05], [half - 0.05, foot, depth - 0.05], ['top', 'bottom']);
        mesh.box('metalDark', [-half - 0.02, foot, -depth], [half + 0.02, top, depth]);
        mesh.box('mahogany', [-half - 0.06, top, -depth - 0.05], [half + 0.06, top + 0.05, depth + 0.05]);
        for (let column = 0; column < columns; column++)
            for (let row = 0; row < rows; row++)
                drawBox(context, [-half + (column + 0.5) * letterBox.wide, foot + row * letterBox.high + 0.012], paint);
        context.addBoxCollider({ x0: -half - 0.06, z0: -depth - 0.05, x1: half + 0.06, z1: depth + 0.05 }, { top });
    });

/** A coach-built pram standing along x, its hood up over the end by the handle, on four tall wheels. */
export const addPram = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const cloth = context.random.pick(['tartanBlue', 'fabricDark', 'enamelGreen'] as const);
        for (const [x, radius] of [
            [-0.3, 0.27],
            [0.32, 0.2],
        ])
            for (const z of [-0.24, 0.24]) {
                mesh.torus('rubber', [x, radius + 0.015, z], radius, 0.014, { axis: 'z' });
                for (let spoke = 0; spoke < 4; spoke++) {
                    const angle = (spoke / 4) * Math.PI;
                    const [dx, dy] = polarOffset(angle, radius);
                    const y = radius + 0.015;
                    mesh.tube('chrome', [x - dx, y - dy, z], [x + dx, y + dy, z], 0.004, 3);
                }
            }
        for (const z of [-0.2, 0.2]) mesh.tube('chrome', [-0.34, 0.42, z], [0.36, 0.42, z], 0.012, 5);
        // The body is an outline seen from its side, dished towards both ends.
        mesh.withFrame({ position: [0, 0], turns: 1 }, () => {
            mesh.extrudeSide(
                cloth,
                [
                    [-0.52, 0.86],
                    [-0.42, 0.56],
                    [-0.26, 0.47],
                    [0.26, 0.47],
                    [0.42, 0.56],
                    [0.52, 0.8],
                ],
                [-0.21, 0.21],
                0.02,
            );
        });
        mesh.box('linen', [-0.44, 0.8, -0.18], [0.44, 0.845, 0.18]);
        // Ribs of the hood, fanned open from one pivot, and the cloth over them.
        const ribs = 6;
        const rib = (index: number, z: number): Vec3 => {
            const angle = Math.PI * (0.5 + (index / ribs) * 0.5);
            return [-0.12 + Math.cos(angle) * 0.42, 0.82 + Math.sin(angle) * 0.42, z];
        };
        for (let index = 0; index < ribs; index++) {
            const corners: [Vec3, Vec3, Vec3, Vec3] = [
                rib(index, -0.22),
                rib(index + 1, -0.22),
                rib(index + 1, 0.22),
                rib(index, 0.22),
            ];
            const angle = Math.PI * (0.5 + ((index + 0.5) / ribs) * 0.5);
            const out: Vec3 = [Math.cos(angle), Math.sin(angle), 0];
            mesh.quad(cloth, corners, out);
            mesh.quad(cloth, corners, [-out[0], -out[1], 0]);
            for (const z of [-0.22, 0.22])
                for (const side of [-1, 1] as const)
                    mesh.quad(
                        cloth,
                        [[-0.12, 0.82, z], rib(index, z), rib(index + 1, z), [-0.121, 0.82, z]],
                        [0, 0, side],
                    );
        }
        for (const z of [-0.2, 0.2]) mesh.tube('chrome', [-0.5, 0.8, z], [-0.82, 1.02, z], 0.01, 5);
        mesh.tube('bakelite', [-0.82, 1.02, -0.22], [-0.82, 1.02, 0.22], 0.016, 6);
        context.addBoxCollider({ x0: -0.85, z0: -0.27, x1: 0.56, z1: 0.27 }, { top: 1.2 });
    });

/** How far a shop's shelves stand out from their back. */
export const shelfDepth = 0.4;

/** What a corner shop's shelves hold: tins, packets, bottles and boxes, each a run of the same thing. */
const goods = [
    { material: 'paintRed', wide: 0.075, high: 0.11, round: true },
    { material: 'paintYellow', wide: 0.11, high: 0.19 },
    { material: 'plasticWhite', wide: 0.075, high: 0.25 },
    { material: 'linen', wide: 0.15, high: 0.2 },
    { material: 'paintTeal', wide: 0.13, high: 0.16 },
    { material: 'bakelite', wide: 0.066, high: 0.24, round: true },
    { material: 'cardboard', wide: 0.16, high: 0.13 },
    { material: 'chrome', wide: 0.075, high: 0.11, round: true },
    { material: 'parchment', wide: 0.12, high: 0.23 },
] as const satisfies readonly { material: MaterialKey; wide: number; high: number; round?: true }[];

/** One shelf's goods along x, facing `out`, their fronts a hand's breadth in from its lip at `lip`: runs of things all alike, sold out here and there. */
const stockShelf = (context: ChunkContext, [from, to]: Vec2, y: number, lip: number, out: 1 | -1): void => {
    const { mesh, random } = context;
    const gap = 0.008;
    let x = from + 0.02;
    while (x < to - 0.18) {
        const { material, wide, high, ...shape } = random.pick(goods);
        const run = Math.min(random.integer(3, 8), Math.floor((to - 0.02 - x) / (wide + gap)));
        // The front ones are taken first, so a run stands further back the more of it has gone.
        const taken = random.chance(0.12) ? 0.16 : random.range(0.01, 0.05);
        if (random.chance(0.9))
            for (let index = 0; index < run; index++) {
                const middle = x + (index + 0.5) * (wide + gap);
                const front = lip - out * (taken + random.range(0, 0.012));
                if ('round' in shape)
                    mesh.cylinder(material, [middle, front - (out * wide) / 2], wide / 2, [y, y + high], {
                        segments: 7,
                    });
                else
                    mesh.box(
                        material,
                        [middle - wide / 2, y, front - out * 0.12],
                        [middle + wide / 2, y + high, front],
                        ['bottom', out > 0 ? 'n' : 's'],
                    );
            }
        x += run * (wide + gap) + 0.02;
    }
};

/**
 * A shop's shelves `length` long along x and `top` high, stocked on each of the faces `out` names: an island with both, or
 * shelves against a wall behind -z with the one.
 */
export const addShopShelves = (
    context: ChunkContext,
    placement: PropPlacement,
    length: number,
    { top, out: faces }: { top: number; out: readonly (1 | -1)[] },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const half = length / 2;
        const deep = shelfDepth;
        const back = faces.includes(-1) ? -deep : -0.02;
        mesh.box('metalDark', [-half, 0, back], [half, 0.14, deep], ['bottom']);
        mesh.box('paintCream', [-half, 0.14, -0.02], [half, top, 0.02], ['bottom']);
        const uprights = Math.max(1, Math.round(length / 1.2));
        for (let upright = 0; upright <= uprights; upright++) {
            const x = -half + (upright / uprights) * (length - 0.03);
            mesh.box('paintCream', [x, 0.14, back], [x + 0.03, top, deep]);
        }
        mesh.box('paintCream', [-half, top, back * 0.8], [half, top + 0.03, deep * 0.8]);
        for (let y = 0.14; y < top - 0.24; y += 0.32)
            for (const out of faces) {
                const lip = deep * (1 - y * 0.12) * out;
                mesh.box('paintCream', [-half + 0.03, y - 0.02, 0.02 * out], [half - 0.03, y, lip]);
                mesh.box('paintYellow', [-half + 0.03, y - 0.035, lip], [half - 0.03, y + 0.005, lip + 0.006 * out]);
                stockShelf(context, [-half + 0.03, half - 0.03], y, lip, out);
            }
        context.addBoxCollider({ x0: -half, z0: back, x1: half, z1: deep }, { top });
    });

/** The colours a strip curtain hangs in. */
const stripColours = ['paintRed', 'paintCream', 'enamelGreen', 'paintYellow'] as const satisfies readonly MaterialKey[];

/** A curtain of plastic strips along x in a doorway `[wide, high]`, to walk through into the back of a shop. */
export const addStripCurtain = (context: ChunkContext, placement: PropPlacement, [wide, high]: Vec2): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const strips = Math.round(wide / 0.075);
        mesh.box('chrome', [-wide / 2, high - 0.05, -0.012], [wide / 2, high - 0.03, 0.012]);
        for (let strip = 0; strip < strips; strip++) {
            const x = -wide / 2 + ((strip + 0.5) / strips) * wide;
            const drop = high - 0.05 - random.range(0.08, 0.2);
            mesh.orientedBox(
                stripColours[strip % stripColours.length],
                [x, high - 0.04 - drop / 2, 0],
                [0.05, drop, 0.004],
                [random.range(-0.03, 0.03), random.range(-0.7, 0.7), random.range(-0.015, 0.015)],
            );
        }
    });

/** A run of chillers `length` long along x with their backs to -z, lit blue white behind rows of bottles, their doors shut. */
export const addChillers = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const count = Math.max(1, Math.round(length / 0.8));
        const width = length / count;
        const half = length / 2;
        const [depth, top] = [0.32, 2.05];
        mesh.box('metalDark', [-half, 0, -depth], [half, 0.18, depth], ['bottom']);
        mesh.box('metalDark', [-half, top, -depth], [half, top + 0.28, depth]);
        for (let door = 0; door <= count; door++) {
            const x = Math.min(half - 0.03, Math.max(-half + 0.03, -half + door * width));
            mesh.box('metalDark', [x - 0.03, 0.18, -depth], [x + 0.03, top, depth], ['top', 'bottom']);
        }
        addGlow(
            context,
            'shopIce',
            { behavior: steadyLight, lightPosition: [0, 1.5, depth + 0.7], candela: 10 },
            (lit) => mesh.box(lit, [-half + 0.03, 0.18, 0], [half - 0.03, top, 0.01], ['n', 'top', 'bottom']),
        );
        for (let door = 0; door < count; door++) {
            const [from, to] = [-half + door * width + 0.04, -half + (door + 1) * width - 0.04];
            for (const y of [0.2, 0.66, 1.12, 1.58]) {
                mesh.box('metalDark', [from, y - 0.02, 0.01], [to, y, 0.24]);
                const drink = random.pick(['enamelGreen', 'paintRed', 'bakelite', 'linen'] as const);
                const [wide, high] = [random.pick([0.075, 0.09]), random.range(0.2, 0.34)];
                if (random.chance(0.85))
                    for (let x = from + wide; x < to - wide / 2; x += wide * 1.25)
                        mesh.cylinder(drink, [x, 0.17], wide / 2, [y, y + high], { segments: 6, topRadius: wide / 4 });
            }
            mesh.box('chrome', [to - 0.05, 0.9, depth], [to - 0.03, 1.4, depth + 0.03]);
        }
        context.addEmitter('vendingMachine', [0, 1, 0]);
        context.addBoxCollider({ x0: -half, z0: -depth, x1: half, z1: depth + 0.03 });
    });

/** The counter of a corner shop, `length` along x, the keeper's side at -z: a till, a lamp, jars of sweets and an evening paper. */
export const addShopCounter = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = length / 2;
        mesh.box('mahogany', [-half, 0, -0.3], [half, 0.92, 0.26], ['bottom']);
        for (let panel = 0; panel < 3; panel++) {
            const x = -half + ((panel + 0.5) * length) / 3;
            mesh.box('walnut', [x - length / 7, 0.14, 0.26], [x + length / 7, 0.8, 0.28], ['n']);
        }
        mesh.box('laminate', [-half - 0.03, 0.92, -0.33], [half + 0.03, 0.96, 0.32]);
        mesh.box('bakelite', [-0.2, 0.96, -0.2], [0.2, 1.1, 0.16]);
        mesh.orientedBox('bakelite', [0, 1.18, -0.06], [0.34, 0.2, 0.1], [-0.35, 0, 0]);
        mesh.box('screen', [-0.12, 1.29, -0.12], [0.12, 1.37, -0.02]);
        for (const [index, sweet] of (['paintRed', 'paintYellow', 'enamelGreen'] as const).entries()) {
            const x = half - 0.2 - index * 0.19;
            mesh.cylinder(sweet, [x, 0.05], 0.062, [0.965, 1.12], { segments: 10 });
            mesh.cylinder('glass', [x, 0.05], 0.07, [0.96, 1.2], { segments: 10, capped: false });
            mesh.cylinder('brass', [x, 0.05], 0.055, [1.2, 1.235], { segments: 10 });
        }
        for (let paper = 0; paper < 4; paper++)
            mesh.box(
                'parchment',
                [-half + 0.12, 0.96 + paper * 0.008, -0.12],
                [-half + 0.5, 0.967 + paper * 0.008, 0.2],
            );
        context.addSurface({ x0: -half + 0.55, z0: -0.2, x1: -0.25, z1: 0.24 }, 0.96, 'counter');
        context.addBoxCollider({ x0: -half - 0.03, z0: -0.33, x1: half + 0.03, z1: 0.32 }, { top: 0.96 });
    });

/** A garment wrung into a heap by its drum, facing +z about the origin and `reach` across from its middle; `which` tells one from the next. */
const drawWetBundle = (mesh: MeshBatcher, cloth: MaterialKey, reach: number, which: number): void => {
    const steps = 4;
    drawPlate(
        mesh,
        cloth,
        Array.from({ length: steps + 1 }, (_, row) =>
            Array.from({ length: steps + 1 }, (_, column): Vec3 => {
                const [u, v] = [column / steps, row / steps].map((share) => share * 2 - 1);
                const stray = (part: number) => hashUnit(which, row, column, part) - 0.5;
                const inwards = Math.min(1 - Math.abs(u), 1 - Math.abs(v));
                // Corners are drawn in, so that it is a heap and not a square of cloth.
                const drawnIn = 1 - 0.28 * Math.abs(u * v);
                return [
                    (u * drawnIn + stray(0) * 0.28) * reach,
                    (v * drawnIn * 0.8 + stray(1) * 0.28) * reach,
                    Math.min(1, inwards * 2) * (0.013 + stray(2) * 0.014),
                ];
            }),
        ),
        { isOneSided: true },
    );
};

/** A port of a machine still running, drawn on its front at `centre`: the wash going round behind steamed glass, lit from inside. */
export const addTurningWash = (context: ChunkContext, [x, y, z]: Vec3, radius: number): void => {
    const { mesh, random } = context;
    addGlow(context, 'shopAmber', { behavior: steadyLight, lightPosition: [x, y, z + 0.6], candela: 5 }, (lit) => {
        mesh.weighing(10, () =>
            drawRim(
                mesh,
                lit,
                { center: [x, y, z], axis: 'z' },
                [
                    [radius * 0.94, 0.012],
                    [0, 0.012],
                ],
                18,
            ),
        );
    });
    mesh.driven({ kind: 'turn', pivot: [x, y, z], axis: [0, 0, 1], rate: 0.55, phase: random.next() }, () => {
        for (let cloth = 0; cloth < 5; cloth++) {
            const angle = (cloth / 5) * Math.PI * 1.4;
            const reach = radius * 0.52;
            const stuff = random.pick(['linen', 'tickingRed', 'chintzBlue'] as const);
            const pose = { roll: angle + random.range(0.9, 2) };
            const at: Vec2 = [x + Math.cos(angle) * reach, z + 0.014 + cloth * 0.001];
            mesh.withFrame(
                { position: at, turns: 0, pose },
                () => mesh.weighing(12, () => drawWetBundle(mesh, stuff, radius * 0.42, cloth)),
                y + Math.sin(angle) * reach,
            );
        }
        // The three fins of the drum that carry it up and let it fall.
        mesh.withoutHolding(() => {
            for (let fin = 0; fin < 3; fin++) {
                const angle = (fin / 3) * Math.PI * 2 + 0.5;
                const at: Vec3 = [x + Math.cos(angle) * radius * 0.82, y + Math.sin(angle) * radius * 0.82, z + 0.02];
                mesh.orientedBox('linen', at, [radius * 0.24, radius * 0.09, 0.022], [0, 0, angle]);
            }
        });
    });
    // The steam has cleared from the top of the glass and runs down the rest.
    mesh.box(
        'frostedGlass',
        [x - radius * 0.72, y - radius * 0.72, z + 0.04],
        [x + radius * 0.72, y + radius * 0.3, z + 0.042],
        ['n', 'top', 'bottom', 'e', 'w'],
    );
};

/** A window of somebody else's flat, on a face that looks along +z: two sashes in a painted frame on a stone sill. */
export const addSashWindow = (context: ChunkContext, [x, sill]: Vec2, [wide, high]: Vec2, pane: MaterialKey): void => {
    const { mesh } = context;
    const half = wide / 2;
    const bar = (a: Vec2, b: Vec2, proud: number) =>
        mesh.box('paintCream', [a[0], a[1], 0], [b[0], b[1], proud], ['n']);
    mesh.box(pane, [x - half, sill, 0], [x + half, sill + high, 0.012], ['n']);
    bar([x - half - 0.06, sill], [x - half, sill + high], 0.05);
    bar([x + half, sill], [x + half + 0.06, sill + high], 0.05);
    bar([x - half - 0.06, sill + high], [x + half + 0.06, sill + high + 0.07], 0.05);
    bar([x - half, sill + high * 0.48], [x + half, sill + high * 0.48 + 0.05], 0.04);
    bar([x - 0.015, sill], [x + 0.015, sill + high], 0.025);
    mesh.box('concrete', [x - half - 0.12, sill - 0.09, 0], [x + half + 0.12, sill, 0.14], ['n']);
};

/** The mat at a front door, its long side along x. */
export const addDoormat = (context: ChunkContext, { position, turns }: PropPlacement): void => {
    const mat = context.random.pick(['kilim', 'tartan', 'fabricDark', 'greenRug'] as const);
    context.withFrame({ position, turns, decay: 'whole' }, () => {
        const { x0, z0, x1, z1 } = rectAround([0, 0], 0.38, 0.22);
        context.mesh.box(mat, [x0, 0, z0], [x1, 0.016, z1], ['bottom']);
    });
};
