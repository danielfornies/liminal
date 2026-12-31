import type { MaterialKey } from '../../materials/materialCatalog';
import { polarOffset } from '../../shared/geometry';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';

/** What a grand hotel's public rooms are built round: the long bar, the coats that travel by, the hill under the chute. */

/** Shelves of bottles with a glowing wall behind them, from `low` to `high` off the floor, along x at `z`. */
const drawBottleWall = (context: ChunkContext, half: number, z: number, [low, high]: Vec2): void => {
    const { mesh, random } = context;
    const [repeatAlong, shelfPitch, shelvesPerRepeat] = [1.89, 0.48, 4];
    const bays = Math.max(3, 2 * Math.round(half / 1.7) + 1);
    const wide = (half * 2) / bays;
    const shelves = Math.floor((high - low) / shelfPitch);
    const top = low + shelves * shelfPitch;
    for (let bay = 0; bay < bays; bay++) {
        const [x0, x1] = [-half + bay * wide + 0.06, -half + (bay + 1) * wide - 0.06];
        const start = Math.floor(random.range(0, 14)) / 14;
        const [u0, u1] = [start, start + (x1 - x0) / repeatAlong];
        const [v0, v1] = [0, -shelves / shelvesPerRepeat];
        mesh.quad(
            'backlitBottles',
            [
                [x0, low, z],
                [x1, low, z],
                [x1, top, z],
                [x0, top, z],
            ],
            [0, 0, 1],
            [
                [u0, v0],
                [u1, v0],
                [u1, v1],
                [u0, v1],
            ],
        );
        for (let shelf = 0; shelf <= shelves; shelf++) {
            const y = low + shelf * shelfPitch;
            mesh.box('grandEbony', [x0, y - 0.03, z], [x1, y + 0.01, z + 0.14], ['n']);
        }
        mesh.box('grandEbony', [x0 - 0.12, low - 0.05, z - 0.02], [x0, high + 0.05, z + 0.2]);
        if (bay === bays - 1) mesh.box('grandEbony', [x1, low - 0.05, z - 0.02], [x1 + 0.12, high + 0.05, z + 0.2]);
    }
};

/**
 * A bar `length` along x, its customers at +z: a black counter with a glow under its lip, behind it a wall of lit
 * bottles up to `height`, and before it a row of stools exactly alike.
 */
export const addLongBar = (context: ChunkContext, placement: PropPlacement, length: number, height: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const half = length / 2;
        mesh.box('grandEbony', [-half, 0, -0.35], [half, 1.02, 0.3]);
        mesh.roundedBox('marbleBlack', [-half - 0.06, 1.05, -0.4], [half + 0.06, 1.11, 0.45], 0.02, 1);
        mesh.box('backlitPanesWarm', [-half, 1.02, 0.28], [half, 1.05, 0.32], ['n']);
        mesh.tube('brass', [-half, 0.18, 0.4], [half, 0.18, 0.4], 0.025, 7);
        for (let x = -half + 0.6; x < half; x += 1.2)
            mesh.box('brass', [x - 0.01, 0.25, 0.3], [x + 0.01, 0.98, 0.31], ['n']);
        mesh.box('grandEbony', [-half - 0.1, 0, -1.75], [half + 0.1, height + 0.3, -1.6]);
        mesh.box('grandEbony', [-half, 0, -1.6], [half, 1.0, -1.2]);
        mesh.box('brass', [-half - 0.12, height + 0.3, -1.78], [half + 0.12, height + 0.36, -1.34]);
        drawBottleWall(context, half - 0.1, -1.58, [1.15, height]);
        for (const x of [-half + 0.05, half - 0.05])
            mesh.box('grandEbony', [x - 0.05, 0, -1.6], [x + 0.05, 1.02, -0.35]);
        const stools = Math.round(length / 0.8);
        for (let stool = 0; stool < stools; stool++) {
            const x = -half + (stool + 0.5) * (length / stools);
            mesh.cylinder('brass', [x, 0.85], 0.02, [0, 0.68], { segments: 6 });
            mesh.cylinder('brass', [x, 0.85], 0.17, [0, 0.025], { segments: 12 });
            mesh.cylinder('velvet', [x, 0.85], 0.18, [0.68, 0.77], { segments: 14 });
            mesh.cylinder('brass', [x, 0.85], 0.185, [0.68, 0.7], { segments: 14 });
            context.addCircleCollider([x, 0.85], 0.18);
            context.addSeat([x, 0.77, 0.85], { backless: true });
        }
        context.addBoxCollider({ x0: -half - 0.12, z0: -1.78, x1: half + 0.12, z1: 0.45 });
    });

/** A small round table under a white cloth to the floor, laid for one: a plate, a cup, a knife and a fork. */
export const addTableForOne = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const folds: Vec2[] = [
            [0.47, 0.04],
            [0.41, 0.4],
            [0.4, 0.73],
            [0.37, 0.76],
            [0, 0.76],
        ];
        mesh.lathe('linen', [0, 0, 0], folds, 18);
        mesh.cylinder('porcelain', [0, 0.17], 0.115, [0.76, 0.772], { segments: 16 });
        mesh.cylinder('porcelain', [0.2, -0.04], 0.035, [0.76, 0.83], { segments: 10, topRadius: 0.045 });
        for (const x of [-0.16, 0.16]) mesh.box('chrome', [x - 0.007, 0.76, 0.08], [x + 0.007, 0.765, 0.26]);
        context.addCircleCollider([0, 0], 0.44);
    });

/** A supper booth: how far out its padded back and its seat reach from the middle of its table, and how much of the ring is left open. */
export const supperBooth = { back: 1.28, seat: [0.68, 1.16], open: 1.9 } as const;

/** Points round a booth at `radius`, from one end of its bench to the other, the way in at +z. */
const roundBooth = (radius: number, steps: number): Vec2[] =>
    Array.from({ length: steps + 1 }, (_, step) => {
        const angle = Math.PI / 2 + supperBooth.open / 2 + ((Math.PI * 2 - supperBooth.open) * step) / steps;
        return polarOffset(angle, radius);
    });

/**
 * A booth of a supper club, open towards +z: a bench of velvet round a small black table, its back in upright rolls as high as a
 * head, and on the table a lamp with a red shade.
 */
export const addSupperBooth = (context: ChunkContext, placement: PropPlacement, velvet: MaterialKey): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [near, far] = supperBooth.seat;
        const steps = 12;
        mesh.prism(velvet, [...roundBooth(far, steps), ...roundBooth(near, steps).reverse()], [0.1, 0.46]);
        mesh.prism('grandEbony', [...roundBooth(far, steps), ...roundBooth(near + 0.06, steps).reverse()], [0, 0.1]);
        for (const [x, z] of roundBooth(1.06, 17))
            mesh.cylinder(velvet, [x, z], 0.125, [0.3, 1.34], { segments: 8, topRadius: 0.11 });
        const outer = roundBooth(supperBooth.back, steps);
        const inner = roundBooth(1, steps);
        mesh.prism('woodPanel', [...outer, ...roundBooth(1.16, steps).reverse()], [0, 1.4]);
        mesh.cylinder('grandEbony', [0, 0], 0.045, [0, 0.72], { segments: 8 });
        mesh.cylinder('brass', [0, 0], 0.24, [0, 0.03], { segments: 16 });
        mesh.cylinder('marbleBlack', [0, 0], 0.46, [0.72, 0.755], { segments: 24 });
        mesh.cylinder('brass', [0, 0], 0.02, [0.755, 1], { segments: 6 });
        mesh.cylinder('brass', [0, 0], 0.07, [0.755, 0.775], { segments: 12 });
        const lamp = { behavior: steadyLight, lightPosition: [0, 1.25, 0.1] as Vec3, candela: 5 };
        addGlow(context, 'supperShade', lamp, (slot) =>
            mesh.cylinder(slot, [0, 0], 0.13, [0.96, 1.13], { segments: 14, topRadius: 0.07 }),
        );
        for (let step = 0; step < steps; step++)
            context.addPolygonCollider([outer[step], outer[step + 1], inner[step + 1], inner[step]], { top: 1.4 });
        context.addCircleCollider([0, 0], 0.46);
        context.addSeat([0, 0.46, -0.9]);
    });

const coatCloths = ['fabricDark', 'woolRed', 'grandLeatherBlack', 'feltGreen', 'fabricDark', 'grandLeather'] as const;
const hangerPitch = 0.26;

/** One coat on a hanger at `x` along a rail at `rail`, its shoulders across the rail. */
export const drawHungCoat = (context: ChunkContext, x: number, rail: number, cloth: MaterialKey): void => {
    const { mesh } = context;
    const shoulders = rail - 0.16;
    mesh.lathe(
        cloth,
        [x, shoulders, 0],
        [
            [0.27, -1.18],
            [0.22, -0.5],
            [0.215, -0.12],
            [0.13, -0.02],
            [0.05, 0.03],
            [0, 0.03],
        ],
        8,
        [0.4, 1],
    );
    for (const side of [-1, 1])
        mesh.taperedTube(
            cloth,
            [x, shoulders - 0.09, side * 0.2],
            [x, shoulders - 0.72, side * 0.27],
            [0.065, 0.05],
            6,
        );
    mesh.tube('chrome', [x, shoulders + 0.02, 0], [x, rail, 0], 0.006, 4);
};

/**
 * A cloakroom's conveyor `length` along x: coats crowded on a rail between two cabinets, travelling by without end, in at
 * one hatch and out at the other. Every sixth hanger is empty.
 */
export const addCoatConveyor = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const rail = 2.35;
        const cabinet = 1.9;
        const group = coatCloths.length * hangerPitch;
        for (const side of [-1, 1]) {
            const [inner, outer] = [side * (half - cabinet), side * half];
            mesh.box('grandEbony', [Math.min(inner, outer), 0, -0.45], [Math.max(inner, outer), 2.75, 0.45]);
            // The hatch the coats go through, and the brass round it.
            const face = inner - side * 0.005;
            mesh.box(
                'inkBlack',
                [Math.min(face, inner), 0.85, -0.37],
                [Math.max(face, inner), 2.5, 0.37],
                [side === 1 ? 'e' : 'w'],
            );
            for (const z of [-0.39, 0.39])
                mesh.box('brass', [inner - 0.02, 0.83, z - 0.02], [inner + 0.02, 2.52, z + 0.02]);
        }
        mesh.tube('brass', [-half + cabinet, rail, 0], [half - cabinet, rail, 0], 0.02, 6);
        const cloths = random.shuffle([...coatCloths]);
        const from = -half + cabinet - group + 0.1;
        mesh.driven({ kind: 'convey', travel: [group, 0, 0], rate: 0.07, phase: random.next() }, () => {
            for (let hanger = 0; from + hanger * hangerPitch < half - cabinet - 0.1; hanger++)
                if (hanger % coatCloths.length)
                    drawHungCoat(context, from + hanger * hangerPitch, rail, cloths[hanger % coatCloths.length]);
        });
        context.addBoxCollider({ x0: -half, z0: -0.45, x1: -half + cabinet, z1: 0.45 });
        context.addBoxCollider({ x0: half - cabinet, z0: -0.45, x1: half, z1: 0.45 });
        context.addBoxCollider(
            { x0: -half + cabinet, z0: -0.25, x1: half - cabinet, z1: 0.25 },
            { bottom: 0.9, top: 2.4 },
        );
        context.addEmitter('washer', [0, 2, 0]);
    });

/** How many times over a bundle weighs in its room when drawn at the finest detail. */
const bundleHeavier = 1.084;

/** A bundle of washing: a sheet gathered up by its four corners and knotted, `size` across, sagging as it lies. */
const drawBundle = (context: ChunkContext, [x, y, z]: Vec3, size: number): void => {
    const { mesh, random } = context;
    const cloth = random.chance(0.8) ? 'wetSheet' : 'linen';
    const lean: Vec2 = [random.range(-0.5, 0.5), random.range(-0.5, 0.5)];
    const up: Vec3 = [lean[0], 1, lean[1]];
    const girth = random.range(0.44, 0.54) * size;
    mesh.ellipsoid(cloth, [x, y, z], [girth, size * random.range(0.3, 0.38), girth * random.range(0.8, 1)], up, 0, 9);
    const long = Math.hypot(...up);
    const knot: Vec3 = [x + (up[0] / long) * size * 0.4, y + (size * 0.4) / long, z + (up[2] / long) * size * 0.4];
    mesh.taperedTube(cloth, [x, y + size * 0.12, z], knot, [size * 0.3, size * 0.07], 7);
    for (let ear = 0; ear < 3; ear++) {
        const turn = (ear / 3) * Math.PI * 2 + random.range(-0.5, 0.5);
        const tip: Vec3 = [
            knot[0] + Math.cos(turn) * size * 0.24,
            knot[1] + size * 0.06,
            knot[2] + Math.sin(turn) * size * 0.24,
        ];
        mesh.taperedTube(cloth, knot, tip, [size * 0.035, size * 0.09], 5);
    }
};

/**
 * A hill of washing `radius` round and `height` high at `at`: bundles tied up in their own sheets, fallen one on another
 * from the mouth of the chute over them.
 */
export const addSheetHill = (context: ChunkContext, at: Vec2, radius: number, height: number): void => {
    const { mesh, random } = context;
    mesh.cylinder('linen', at, radius * 0.86, [0, height * 0.9], { topRadius: 0.1, segments: 20, capped: false });
    const rings = Math.round(radius / 0.42);
    for (let ring = 0; ring < rings; ring++) {
        const out = radius * (1 - ring / rings);
        const count = Math.max(1, Math.round((out * Math.PI * 2) / 0.74));
        for (let bundle = 0; bundle < count; bundle++) {
            const turn = ((bundle + (ring % 2) / 2 + random.range(-0.2, 0.2)) / count) * Math.PI * 2;
            const away = out + random.range(-0.14, 0.14);
            const lift = height * (1 - out / radius) + 0.22 + random.range(-0.05, 0.1);
            const lies: Vec3 = [at[0] + Math.cos(turn) * away, lift, at[1] + Math.sin(turn) * away];
            mesh.withoutRefinement(() => drawBundle(context, lies, random.range(0.74, 0.95)), 1, bundleHeavier);
        }
    }
    const mouth = height + 1.3;
    const [x, z] = at;
    mesh.box('metalPaint', [x - 0.5, mouth, z - 0.5], [x + 0.5, context.ceilingHeight, z + 0.5], ['bottom', 'top']);
    mesh.box('inkBlack', [x - 0.45, mouth + 0.01, z - 0.45], [x + 0.45, mouth + 0.02, z + 0.45]);
    for (const side of [-1, 1]) {
        mesh.box(
            'metalDark',
            [x - 0.54, mouth - 0.05, z + side * 0.5 - 0.04],
            [x + 0.54, mouth + 0.05, z + side * 0.5 + 0.04],
        );
        mesh.box(
            'metalDark',
            [x + side * 0.5 - 0.04, mouth - 0.05, z - 0.54],
            [x + side * 0.5 + 0.04, mouth + 0.05, z + 0.54],
        );
    }
    context.addCircleCollider(at, radius + 0.1);
};
