import type { MaterialKey } from '../../materials/materialCatalog';
import { rectOf } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';
import { above, ellipsoid, roundCone, type Solid, smoothUnion, sphere, subtract } from '../sculpt/sdf';

/**
 * More furniture for rooms that have been lived in: sideboards and desks, a tea trolley, a screen, a harp,
 * an aquarium, a four-poster, a stack of chairs and the rest. Each faces +z in its frame, stands on its
 * origin and comes in a few makes and woods, like those in `homeProps.ts`.
 */

/** The four corners of a thing `x` and `z` to each side of its middle: its legs, its castors. */
export const corners = (x: number, z: number): Vec2[] => [
    [-x, -z],
    [x, -z],
    [-x, z],
    [x, z],
];

const woods: readonly MaterialKey[] = [
    'woodPanel',
    'teak',
    'birch',
    'mahogany',
    'walnut',
    'pineWood',
    'oakBleached',
    'ebony',
];
const cloths: readonly MaterialKey[] = [
    'fabric',
    'velvet',
    'damask',
    'fabricDark',
    'sofaOat',
    'tartan',
    'chintz',
    'plumVelvet',
    'tealVelvet',
    'tickingRed',
];
const metals: readonly MaterialKey[] = ['brass', 'chrome', 'metalDark', 'bronzeBright', 'pewter'];

/** The finer parts of a sideboard, drawn only where detail allows. */
const drawSideboardDetails = (
    context: ChunkContext,
    grain: MaterialKey,
    half: number,
    high: number,
    knob: MaterialKey,
    doors: number,
    width: number,
    ajar: number,
): void => {
    const { mesh } = context;
    mesh.roundedBox(grain, [-half + 0.03, 0.1, -0.2], [half - 0.03, 0.15, 0.2], 0.006, 1);
    mesh.tube(grain, [-half - 0.02, high + 0.012, 0.242], [half + 0.02, high + 0.012, 0.242], 0.009, 5);
    mesh.tube(grain, [-half, 0.16, 0.224], [half, 0.16, 0.224], 0.007, 5);
    for (let door = 0; door < doors; door++) {
        if (door === ajar) continue;

        const x = -half + 0.03 + door * width;
        mesh.roundedBox(grain, [x + 0.04, 0.21, 0.228], [x + width - 0.04, high - 0.08, 0.234], 0.003, 1);
        mesh.torus(knob, [x + width * (door % 2 ? 0.25 : 0.75), (high + 0.14) / 2, 0.232], 0.022, 0.003, {
            axis: 'z',
        });
    }
    for (const x of [-half + 0.03, half - 0.03])
        mesh.box(grain, [x - 0.012, 0.17, 0.22], [x + 0.012, high - 0.04, 0.23]);
};

/** A long low cabinet on short legs, its doors shut, one ajar or one drawer pulled out. */
export const addSideboard = (context: ChunkContext, placement: PropPlacement, wood?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const grain = wood ?? random.pick(woods);
        const half = random.range(0.6, 0.78);
        const high = random.range(0.75, 0.9);
        const knob = random.pick(metals);
        for (const [x, z] of corners(half - 0.05, 0.19))
            mesh.cylinder(grain, [x, z], 0.025, [0, 0.14], { segments: 6, topRadius: 0.04 });
        mesh.roundedBox(grain, [-half, 0.14, -0.22], [half, high, 0.22], 0.01, 1);
        mesh.roundedBox(grain, [-half - 0.02, high, -0.24], [half + 0.02, high + 0.03, 0.24], 0.008, 1);
        const doors = random.pick([2, 3, 4]);
        const width = (half * 2 - 0.06) / doors;
        const ajar = random.integer(0, doors * 2);
        for (let door = 0; door < doors; door++) {
            const x = -half + 0.03 + door * width;
            const open = door === ajar;
            mesh.box(open ? 'darkPaint' : grain, [x + 0.01, 0.17, 0.22], [x + width - 0.01, high - 0.04, 0.228]);
            if (open)
                mesh.orientedBox(grain, [x + width, (high + 0.13) / 2, 0.32], [0.02, high - 0.2, 0.22], [0, -1.2, 0]);
            else mesh.sphere(knob, [x + width * (door % 2 ? 0.25 : 0.75), (high + 0.14) / 2, 0.24], 0.014, 5);
        }
        if (random.chance(0.4))
            mesh.cylinder(knob, [random.range(-0.3, 0.3), 0], 0.05, [high + 0.03, high + 0.07], { segments: 8 });
        context.withDetail('sideboardFittings', () =>
            drawSideboardDetails(context, grain, half, high, knob, doors, width, ajar),
        );
        context.addBoxCollider({ x0: -half - 0.02, z0: -0.24, x1: half + 0.02, z1: 0.26 });
        context.addSurface(rectOf(-half, -0.22, half, 0.22), high + 0.03, 'table');
    });

/** The two stacks of drawers either side of a desk's kneehole, each with a pull on every drawer. */
const drawDeskDrawers = (
    context: ChunkContext,
    grain: MaterialKey,
    knob: MaterialKey,
    half: number,
    high: number,
): void => {
    const { mesh, random } = context;
    for (const side of [-1, 1]) {
        const x0 = side > 0 ? half - 0.28 : -half;
        mesh.roundedBox(grain, [x0, 0, -0.3], [x0 + 0.28, high - 0.03, 0.3], 0.008, 1);
        const rows = random.integer(2, 4);
        for (let row = 0; row < rows; row++) {
            const y = 0.06 + (row * (high - 0.14)) / rows;
            mesh.box('darkPaint', [x0 + 0.02, y, 0.3], [x0 + 0.26, y + (high - 0.14) / rows - 0.015, 0.308]);
            mesh.sphere(knob, [x0 + 0.14, y + (high - 0.14) / rows / 2, 0.318], 0.012, 5);
            context.withDetail(
                'deskPull',
                () => {
                    mesh.box(
                        knob,
                        [x0 + 0.14 - 0.02, y + (high - 0.14) / rows / 2 - 0.003, 0.31],
                        [x0 + 0.14 + 0.02, y + (high - 0.14) / rows / 2 + 0.003, 0.31 + 0.006],
                    );
                    mesh.box(
                        grain,
                        [x0 + 0.02, y + (high - 0.14) / rows - 0.015, 0.3],
                        [x0 + 0.26, y + (high - 0.14) / rows - 0.005, 0.31],
                    );
                },
                true,
            );
        }
        mesh.roundedBox(grain, [x0 - 0.01, 0, -0.31], [x0 + 0.29, 0.05, 0.31], 0.005, 1);
    }
};

/** A writing desk: kneehole between two stacks of drawers, or a roll-top with its lid rolled up, with a blotter. */
export const addDesk = (context: ChunkContext, placement: PropPlacement, wood?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const grain = wood ?? random.pick(woods);
        const half = random.range(0.55, 0.7);
        const high = 0.76;
        const rollTop = random.chance(0.3);
        const knob = random.pick(metals);
        drawDeskDrawers(context, grain, knob, half, high);
        context.withDetail('deskFittings', () => {
            mesh.roundedBox('darkPaint', [-half + 0.3, high - 0.13, 0.22], [half - 0.3, high - 0.04, 0.27], 0.004, 1);
            mesh.sphere(knob, [0, high - 0.085, 0.28], 0.013, 5);
            mesh.box(grain, [-half + 0.28, 0.05, -0.28], [half - 0.28, high - 0.14, -0.26]);
            mesh.tube(grain, [-half - 0.03, high - 0.015, 0.335], [half + 0.03, high - 0.015, 0.335], 0.008, 5);
        });
        mesh.box(grain, [-half + 0.28, high - 0.14, -0.3], [half - 0.28, high - 0.03, -0.27]);
        mesh.roundedBox(grain, [-half - 0.03, high - 0.03, -0.33], [half + 0.03, high, 0.33], 0.006, 1);
        mesh.box(
            random.pick(['feltGreen', 'feltRed', 'carBrown', 'darkPaint'] as const),
            [-0.25, high + 0.001, -0.15],
            [0.25, high + 0.004, 0.2],
        );
        if (rollTop) {
            mesh.roundedBox(grain, [-half, high, -0.32], [half, high + 0.5, -0.12], 0.02, 1);
            mesh.shapedLathe(
                grain,
                [0, high + 0.5, 0],
                [
                    [1, 0],
                    [0.9, 0.4],
                    [0.6, 0.8],
                    [0, 1],
                ],
                { scale: [half, 0.2, 0.32], rotation: [0, 0, 0], segments: 8 },
            );
        } else if (random.chance(0.5)) mesh.box(grain, [-half, high, -0.32], [half, high + 0.2, -0.3]);
        context.addBoxCollider({ x0: -half - 0.03, z0: -0.33, x1: half + 0.03, z1: 0.33 });
        context.addSurface(rectOf(-half, -0.3, half, 0.3), high, 'desk');
    });

/** A round stool at a piano, its seat wound up or down. */
export const addPianoStool = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const seat = random.pick(cloths);
        const wood = random.pick(woods);
        const high = random.range(0.42, 0.56);
        mesh.cylinder(seat, [0, 0], 0.2, [high - 0.07, high], { segments: 12 });
        mesh.tube(wood, [0, 0.05, 0], [0, high - 0.07, 0], 0.02, 6);
        for (let leg = 0; leg < 3; leg++) {
            const angle = (leg / 3) * Math.PI * 2 + 0.4;
            mesh.tube(wood, [0, 0.07, 0], [Math.cos(angle) * 0.22, 0, Math.sin(angle) * 0.22], 0.014, 5);
        }
        context.withDetail('pianoStoolFittings', () => {
            mesh.torus(seat, [0, high, 0], 0.2, 0.008, { axis: 'y' });
            mesh.cylinder(wood, [0, 0], 0.19, [high - 0.085, high - 0.07], { segments: 12 });
            mesh.cylinder(wood, [0, 0], 0.045, [0.05, 0.09], { segments: 8 });
            mesh.torus(wood, [0, 0.3, 0], 0.024, 0.007, { axis: 'y' });
            for (let leg = 0; leg < 3; leg++) {
                const angle = (leg / 3) * Math.PI * 2 + 0.4;
                mesh.sphere('rubber', [Math.cos(angle) * 0.22, 0.01, Math.sin(angle) * 0.22], 0.015, 5);
            }
        });
        context.addCircleCollider([0, 0], 0.21);
        context.addSurface(rectOf(-0.14, -0.14, 0.14, 0.14), high, 'seat');
    });

/** A hat stand with a few hats and, now and then, a coat. */
export const addHatStand = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(woods);
        mesh.cylinder(wood, [0, 0], 0.2, [0, 0.04], { segments: 10, topRadius: 0.12 });
        mesh.tube(wood, [0, 0.04, 0], [0, 1.75, 0], 0.025, 7);
        mesh.sphere(wood, [0, 1.78, 0], 0.04, 7);
        const pegs = random.integer(4, 6);
        for (let peg = 0; peg < pegs; peg++) {
            const angle = (peg / pegs) * Math.PI * 2;
            const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
            const y = 1.5 + (peg % 2) * 0.12;
            mesh.tube(wood, [dx * 0.02, y, dz * 0.02], [dx * 0.18, y + 0.1, dz * 0.18], 0.01, 4);
            if (random.chance(0.45)) {
                const felt = random.pick(['fabricDark', 'carBrown', 'carBlack', 'tartan', 'feltRed'] as const);
                mesh.cylinder(felt, [dx * 0.19, dz * 0.19], 0.12, [y - 0.04, y + 0.09], {
                    segments: 8,
                    topRadius: 0.07,
                });
                mesh.cylinder(felt, [dx * 0.19, dz * 0.19], 0.17, [y - 0.04, y - 0.025], { segments: 8 });
            } else if (random.chance(0.25))
                mesh.orientedBox(
                    random.pick(cloths),
                    [dx * 0.2, y - 0.3, dz * 0.2],
                    [0.22, 0.6, 0.06],
                    [0, -angle, 0],
                    0.03,
                );
        }
        context.withDetail('hatStandFittings', () => {
            mesh.torus(wood, [0, 0.045, 0], 0.12, 0.012, { axis: 'y' });
            for (const y of [0.5, 1.1]) mesh.torus(wood, [0, y, 0], 0.03, 0.008, { axis: 'y' });
            mesh.cylinder(wood, [0, 0], 0.036, [1.46, 1.5], { segments: 8 });
            for (let peg = 0; peg < pegs; peg++) {
                const angle = (peg / pegs) * Math.PI * 2;
                const y = 1.5 + (peg % 2) * 0.12;
                mesh.sphere(wood, [Math.cos(angle) * 0.18, y + 0.1, Math.sin(angle) * 0.18], 0.015, 5);
            }
        });
        context.addCircleCollider([0, 0], 0.22);
    });

/** The finer parts of an aquarium, drawn only where detail allows. */
const drawAquariumDetails = (
    context: ChunkContext,
    stand: MaterialKey,
    half: number,
    low: number,
    high: number,
): void => {
    const { mesh } = context;
    for (const [x, z] of corners(half, 0.17))
        mesh.box('metalDark', [x - 0.012, low, z - 0.012], [x + 0.012, high, z + 0.012]);
    for (const y of [low - 0.01, high - 0.015]) {
        mesh.box('metalDark', [-half - 0.015, y, 0.165], [half + 0.015, y + 0.025, 0.185]);
        mesh.box('metalDark', [-half - 0.015, y, -0.185], [half + 0.015, y + 0.025, -0.165]);
    }
    mesh.roundedBox(stand, [-half + 0.06, 0.08, 0.185], [-0.01, 0.62, 0.19], 0.003, 1);
    mesh.roundedBox(stand, [0.01, 0.08, 0.185], [half - 0.06, 0.62, 0.19], 0.003, 1);
    for (const x of [-half + 0.1, half - 0.1]) mesh.sphere('brass', [x, 0.35, 0.196], 0.012, 5);
    mesh.tube('plasticWhite', [half - 0.05, high - 0.02, -0.14], [half - 0.05, low + 0.08, -0.14], 0.012, 5);
    mesh.tube('plasticWhite', [half - 0.05, high - 0.02, -0.14], [half - 0.05, high + 0.01, -0.14], 0.014, 5);
    const rock = context.random.pick(['slateFloor', 'sandstone', 'plasterCast'] as const);
    mesh.ellipsoid(rock, [-half * 0.45, low + 0.07, 0.05], [0.09, 0.05, 0.07], [0, 1, 0], 0.4, 6);
    mesh.ellipsoid(rock, [-half * 0.3, low + 0.1, 0.03], [0.05, 0.05, 0.05], [0, 1, 0], 0.2, 6);
    for (let bubble = 0; bubble < 5; bubble++)
        mesh.sphere(
            'glass',
            [half - 0.05, low + 0.12 + bubble * 0.07, -0.14 + context.random.range(-0.01, 0.01)],
            0.007,
            4,
        );
};

/** The four panes of an aquarium, a pane to a side, from the water line to the rim. */
const drawTankGlass = (mesh: MeshBatcher, half: number, low: number, high: number): void => {
    for (const [a, b] of [
        [
            [-half, -0.17],
            [half, -0.17],
        ],
        [
            [-half, 0.17],
            [half, 0.17],
        ],
        [
            [-half, -0.17],
            [-half, 0.17],
        ],
        [
            [half, -0.17],
            [half, 0.17],
        ],
    ] as [Vec2, Vec2][])
        mesh.box(
            'glass',
            [Math.min(a[0], b[0]) - 0.003, low, Math.min(a[1], b[1]) - 0.003],
            [Math.max(a[0], b[0]) + 0.003, high, Math.max(a[1], b[1]) + 0.003],
        );
};

/** A tank on a stand: gravel, weed, a few fish, the glass a little green. */
export const addAquarium = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('aquarium', [0, 1, 0]);
        const stand = random.pick(woods);
        const half = random.range(0.38, 0.5);
        mesh.box(stand, [-half, 0, -0.18], [half, 0.7, 0.18]);
        mesh.box('darkPaint', [-half + 0.04, 0.05, 0.18], [half - 0.04, 0.65, 0.185]);
        mesh.box('metalDark', [-half - 0.02, 0.7, -0.2], [half + 0.02, 0.72, 0.2]);
        const [low, high] = [0.72, 1.12];
        drawTankGlass(mesh, half, low, high);
        mesh.box(
            random.pick(['sandstone', 'plasticBeige', 'carBrown', 'celadon'] as const),
            [-half + 0.01, low, -0.16],
            [half - 0.01, low + 0.04, 0.16],
        );
        for (let weed = 0; weed < 4; weed++) {
            const [x, z] = [random.range(-half + 0.06, half - 0.06), random.range(-0.1, 0.1)];
            mesh.taperedTube(
                random.pick(['leaf', 'foliageOlive', 'paintGreen'] as const),
                [x, low + 0.04, z],
                [x + random.range(-0.04, 0.04), low + random.range(0.15, 0.3), z],
                [0.012, 0.003],
                4,
            );
        }
        const fish = random.integer(1, 5);
        for (let one = 0; one < fish; one++) {
            const at: [number, number, number] = [
                random.range(-half + 0.08, half - 0.08),
                random.range(low + 0.1, high - 0.08),
                random.range(-0.1, 0.1),
            ];
            mesh.ellipsoid(
                random.pick(['signOrange', 'plasticRed', 'plasticYellow', 'fairBlue', 'plasticWhite'] as const),
                at,
                [0.035, 0.018, 0.008],
                [0, 1, 0],
                0,
                5,
            );
        }
        if (random.chance(0.15)) mesh.box('plasticWhite', [-half - 0.01, high, -0.2], [half + 0.01, high + 0.012, 0.2]);
        context.withDetail('aquariumFittings', () => drawAquariumDetails(context, stand, half, low, high));
        context.addBoxCollider({ x0: -half - 0.02, z0: -0.2, x1: half + 0.02, z1: 0.2 });
        if (random.chance(0.5)) context.addSurface(rectOf(-half, -0.18, half, 0.18), 0.72, 'table');
    });

/** A cast-iron radiator of fins, painted, a pipe running off it at the foot. */
export const addRadiator = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint = random.pick(['plasticWhite', 'enamelCream', 'enamelGreen', 'metalDark', 'metalPaint'] as const);
        const fins = random.integer(7, 14);
        const wide = fins * 0.055;
        const high = random.range(0.55, 0.75);
        for (let fin = 0; fin < fins; fin++) {
            const x = -wide / 2 + fin * 0.055;
            mesh.roundedBox(paint, [x + 0.004, 0.1, 0.0], [x + 0.05, 0.1 + high, 0.12], 0.012, 1);
        }
        for (const y of [0.14, 0.1 + high - 0.04])
            mesh.tube(paint, [-wide / 2, y, 0.06], [wide / 2, y, 0.06], 0.02, 6, true);
        for (const x of [-wide / 2 + 0.06, wide / 2 - 0.06])
            mesh.box(paint, [x - 0.02, 0, 0.03], [x + 0.02, 0.1, 0.09]);
        mesh.tube('copper', [wide / 2, 0.14, 0.06], [wide / 2 + 0.12, 0.14, 0.06], 0.012, 5);
        context.withDetail('radiatorFittings', () => {
            mesh.tube('copper', [wide / 2 + 0.12, 0.14, 0.06], [wide / 2 + 0.12, 0, 0.06], 0.012, 5);
            mesh.torus('chrome', [wide / 2 + 0.12, 0.03, 0.06], 0.02, 0.004, { axis: 'y' });
            mesh.roundedBox('brass', [wide / 2 - 0.01, 0.1, 0.03], [wide / 2 + 0.05, 0.18, 0.09], 0.008, 1);
            mesh.cylinder('plasticWhite', [wide / 2 + 0.02, 0.06], 0.026, [0.18, 0.21], { segments: 8 });
            mesh.sphere('brass', [-wide / 2 - 0.01, 0.1 + high - 0.04, 0.06], 0.014, 6);
            for (const x of [-wide / 2 + 0.2, wide / 2 - 0.2])
                mesh.box('metalDark', [x - 0.015, 0.1, -0.02], [x + 0.015, 0.1 + high * 0.8, 0.0]);
            mesh.box(paint, [-wide / 2, 0.1 + high, 0.0], [wide / 2, 0.1 + high + 0.015, 0.12]);
        });
        context.addBoxCollider({ x0: -wide / 2, z0: 0, x1: wide / 2, z1: 0.14 });
        context.addSurface(rectOf(-wide / 2, 0.01, wide / 2, 0.11), 0.1 + high, 'shelf');
    });

/** A tea trolley on castors, its two shelves laid with cups, a pot and a plate of something. */
export const addTrolley = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const frame = random.pick(['brass', 'chrome', 'metalDark', 'teak', 'walnut'] as const);
        const shelf = random.pick(['glass', 'woodPanel', 'plasticWhite', 'mahogany'] as const);
        for (const [x, z] of corners(0.38, 0.2)) {
            mesh.tube(frame, [x, 0.06, z], [x, 0.88, z], 0.012, 5);
            mesh.sphere('rubber', [x, 0.03, z], 0.03, 5);
        }
        for (const y of [0.15, 0.78]) mesh.roundedBox(shelf, [-0.4, y, -0.22], [0.4, y + 0.025, 0.22], 0.006, 1);
        mesh.tube(frame, [-0.38, 0.88, 0.2], [-0.5, 0.88, 0.2], 0.012, 5);
        mesh.tube(frame, [-0.38, 0.88, -0.2], [-0.5, 0.88, -0.2], 0.012, 5);
        mesh.tube(frame, [-0.5, 0.88, -0.2], [-0.5, 0.88, 0.2], 0.012, 5);
        context.withDetail('trolleyFittings', () => {
            for (const y of [0.175, 0.805]) {
                mesh.tube(frame, [-0.4, y, -0.22], [0.4, y, -0.22], 0.006, 4);
                mesh.tube(frame, [-0.4, y, 0.22], [0.4, y, 0.22], 0.006, 4);
                mesh.tube(frame, [0.4, y, -0.22], [0.4, y, 0.22], 0.006, 4);
            }
            mesh.tube('rubber', [-0.5, 0.88, -0.17], [-0.5, 0.88, 0.17], 0.017, 6, true);
            for (const [x, z] of corners(0.38, 0.2)) {
                mesh.cylinder('metalDark', [x, z], 0.014, [0.05, 0.075], { segments: 6 });
                mesh.torus(frame, [x, 0.13, z], 0.017, 0.005, { axis: 'y' });
            }
        });
        context.addBoxCollider({ x0: -0.5, z0: -0.24, x1: 0.42, z1: 0.24 });
        context.addSurface(rectOf(-0.36, -0.18, 0.36, 0.18), 0.805, 'table');
        context.addSurface(rectOf(-0.36, -0.18, 0.36, 0.18), 0.175, 'table');
    });

/** The slim frame round one panel of a folding screen: stiles, rails, finials and feet. */
const drawScreenPanelFrame = (mesh: MeshBatcher, frame: MaterialKey, wide: number, high: number): void => {
    const half = wide / 2;
    mesh.box(frame, [-half + 0.02, 0.05, 0.015], [-half + 0.06, high - 0.05, 0.022]);
    mesh.box(frame, [half - 0.06, 0.05, 0.015], [half - 0.02, high - 0.05, 0.022]);
    mesh.box(frame, [-half + 0.02, high - 0.09, 0.015], [half - 0.02, high - 0.05, 0.022]);
    mesh.box(frame, [-half + 0.02, 0.05, 0.015], [half - 0.02, 0.09, 0.022]);
    for (const side of [-1, 1]) mesh.sphere(frame, [side * (half - 0.04), high + 0.02, 0], 0.022, 6);
    mesh.roundedBox(frame, [-half, high, -0.015], [half, high + 0.02, 0.015], 0.005, 1);
    mesh.box(frame, [-half + 0.03, 0, -0.02], [-half + 0.07, 0.04, 0.02]);
    mesh.box(frame, [half - 0.07, 0, -0.02], [half - 0.03, 0.04, 0.02]);
};

/** A folding screen of three or four panels, zigzagged: fabric, paper, lattice or mirrored glass. */
export const addScreen = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const frame = random.pick(woods);
        const panel = random.pick<MaterialKey>([
            'chintz',
            'chintzBlue',
            'tartan',
            'parchment',
            'plumVelvet',
            'linen',
            'glass',
        ]);
        const count = random.integer(3, 4);
        const wide = random.range(0.42, 0.5);
        const high = random.range(1.5, 1.8);
        const sway = random.range(0.1, 0.18);
        let x = -(count * wide * 0.9) / 2;
        for (let index = 0; index < count; index++) {
            const z = index % 2 ? sway : 0;
            const dz = index % 2 ? -sway : sway;
            mesh.orientedBox(
                frame,
                [x + wide * 0.45, high / 2, z + dz * 0.5],
                [wide, high, 0.03],
                [0, Math.atan2(dz, wide * 0.9) * -1, 0],
            );
            mesh.orientedBox(
                panel,
                [x + wide * 0.45, high / 2, z + dz * 0.5 + 0.017],
                [wide - 0.08, high - 0.1, 0.006],
                [0, Math.atan2(dz, wide * 0.9) * -1, 0],
            );
            context.withDetail(`screenPanel${index}`, () =>
                mesh.withFrame(
                    {
                        position: [x + wide * 0.45, z + dz * 0.5],
                        turns: 0,
                        pose: { yaw: Math.atan2(dz, wide * 0.9) * -1 },
                    },
                    () => {
                        drawScreenPanelFrame(mesh, frame, wide, high);
                    },
                ),
            );
            x += wide * 0.9;
        }
        context.addBoxCollider({
            x0: -(count * wide * 0.9) / 2,
            z0: -0.02,
            x1: (count * wide * 0.9) / 2,
            z1: sway + 0.05,
        });
    });

/** The finer parts of a cot, drawn only where detail allows. */
const drawCotDetails = (
    context: ChunkContext,
    wood: 'birch' | 'enamelCream' | 'mahogany' | 'pineWood' | 'plasticWhite',
    cradle: boolean,
    wide: number,
    long: number,
    floor: number,
    rail: number,
): void => {
    const { mesh } = context;
    for (const z of [-long, long]) {
        mesh.tube(wood, [-wide, rail, z], [wide, rail, z], 0.015, 5);
        mesh.tube(wood, [-wide, floor + 0.03, z], [wide, floor + 0.03, z], 0.012, 5);
    }
    if (!cradle) for (const [x, z] of corners(wide, long)) mesh.sphere(wood, [x, 1.03, z], 0.03, 6);
    else for (const [x, z] of corners(wide, long)) mesh.sphere(wood, [x, rail + 0.02, z], 0.022, 6);
    mesh.tube('quilt', [-wide + 0.03, floor + 0.09, -long + 0.03], [-wide + 0.03, floor + 0.09, long - 0.03], 0.008, 4);
    mesh.tube('quilt', [wide - 0.03, floor + 0.09, -long + 0.03], [wide - 0.03, floor + 0.09, long - 0.03], 0.008, 4);
};

/** A cot with turned bars, or a cradle on rockers, a blanket in it. */
export const addCot = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(['plasticWhite', 'pineWood', 'birch', 'enamelCream', 'mahogany'] as const);
        const cradle = random.chance(0.4);
        const [wide, long] = cradle ? [0.3, 0.45] : [0.35, 0.65];
        if (cradle) {
            for (const x of [-wide - 0.04, wide + 0.04])
                mesh.torus(wood, [x, 0.3, 0], 0.3, 0.015, { axis: 'x', arc: Math.PI * 0.45, turn: Math.PI * 0.8 });
        } else for (const [x, z] of corners(wide, long)) mesh.tube(wood, [x, 0, z], [x, 1, z], 0.025, 6);
        const floor = cradle ? 0.12 : 0.35;
        mesh.box(wood, [-wide, floor, -long], [wide, floor + 0.03, long]);
        mesh.box(
            random.pick(['ticking', 'quilt', 'chintz', 'plasticWhite'] as const),
            [-wide + 0.03, floor + 0.03, -long + 0.03],
            [wide - 0.03, floor + 0.09, long - 0.03],
        );
        const rail = cradle ? 0.35 : 0.9;
        for (const side of [-1, 1])
            for (let bar = 0; bar <= 9; bar++) {
                const z = -long + 0.04 + (bar / 9) * (long * 2 - 0.08);
                mesh.tube(wood, [side * wide, floor + 0.03, z], [side * wide, rail, z], 0.007, 3);
            }
        mesh.tube(wood, [-wide, rail, -long], [-wide, rail, long], 0.015, 5);
        mesh.tube(wood, [wide, rail, -long], [wide, rail, long], 0.015, 5);
        context.withDetail('cotFittings', () => drawCotDetails(context, wood, cradle, wide, long, floor, rail));
        context.addBoxCollider({ x0: -wide - 0.05, z0: -long - 0.03, x1: wide + 0.05, z1: long + 0.03 });
    });

/** A day bed: a mattress on a frame with one raised end and a bolster, neatly made or slept in. */
export const addDaybed = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(woods);
        const cover = random.pick(cloths);
        mesh.roundedBox(wood, [-0.45, 0.15, -1], [0.45, 0.35, 1], 0.015, 1);
        for (const [x, z] of corners(0.42, 0.97))
            mesh.cylinder(wood, [x, z], 0.03, [0, 0.15], { segments: 6, topRadius: 0.04 });
        mesh.roundedBox(wood, [-0.47, 0.15, -1.04], [0.47, 0.8, -0.98], 0.02, 1);
        mesh.roundedBox(cover, [-0.43, 0.35, -0.95], [0.43, 0.5, 0.95], 0.05, 1);
        mesh.cylinder(random.pick(cloths), [0, -0.78], 0.09, [0.5, 0.52], { segments: 8 });
        mesh.tube(random.pick(cloths), [-0.35, 0.58, -0.8], [0.35, 0.58, -0.8], 0.085, 8, true);
        if (random.chance(0.4))
            mesh.orientedBox(random.pick(cloths), [0.05, 0.52, 0.2], [0.8, 0.05, 0.9], [0, 0.1, 0.05], 0.03);
        context.withDetail('daybedFittings', () => {
            mesh.roundedBox(wood, [-0.4, 0.3, -1.045], [0.4, 0.7, -1.0], 0.01, 1);
            mesh.roundedBox(wood, [-0.2, 0.8, -1.05], [0.2, 0.86, -0.97], 0.01, 1);
            for (const x of [-0.47, 0.47]) mesh.sphere(wood, [x, 0.82, -1.01], 0.03, 6);
            mesh.tube(cover, [-0.43, 0.5, -0.95], [-0.43, 0.5, 0.95], 0.008, 5);
            mesh.tube(cover, [0.43, 0.5, -0.95], [0.43, 0.5, 0.95], 0.008, 5);
            mesh.tube(cover, [-0.43, 0.5, 0.95], [0.43, 0.5, 0.95], 0.008, 5);
            mesh.roundedBox(wood, [-0.47, 0.15, 0.96], [0.47, 0.3, 1.0], 0.01, 1);
            for (const x of [-0.3, 0, 0.3]) mesh.sphere('fabricDark', [x, 0.5, -0.5], 0.012, 4);
        });
        context.addBoxCollider({ x0: -0.48, z0: -1.05, x1: 0.48, z1: 1.02 });
        context.addSurface(rectOf(-0.38, -0.6, 0.38, 0.9), 0.5, 'bed');
        context.addSeat([0, 0.5, 0], { posture: 'lying', span: 0.43 });
    });

/** The finer parts of a four poster, drawn only where detail allows. */
const drawFourPosterDetails = (
    context: ChunkContext,
    wood: 'ebony' | 'mahogany' | 'teak' | 'walnut' | 'woodPanel',
    drapes: 'chintz' | 'damask' | 'linen' | 'plumVelvet' | 'tealVelvet' | 'velvet',
    wide: number,
    long: number,
): void => {
    const { mesh } = context;
    for (const [x, z] of corners(wide, long)) {
        for (const y of [0.5, 0.9, 1.6]) mesh.torus(wood, [x, y, z], 0.045, 0.012, { axis: 'y' });
        mesh.cylinder(wood, [x, z], 0.06, [0, 0.1], { segments: 8, topRadius: 0.045 });
        mesh.tube(wood, [x, 2.16, z], [x, 2.26, z], 0.008, 4);
    }
    mesh.roundedBox(wood, [-wide + 0.1, 0.6, -long - 0.06], [wide - 0.1, 1.1, -long - 0.035], 0.01, 1);
    mesh.roundedBox(wood, [-wide + 0.18, 0.7, -long - 0.035], [wide - 0.18, 1.0, -long - 0.025], 0.006, 1);
    mesh.roundedBox(wood, [-wide, 0.2, long], [wide, 0.5, long + 0.04], 0.01, 1);
    mesh.tube('quilt', [-wide + 0.03, 0.55, long - 0.03], [wide - 0.03, 0.55, long - 0.03], 0.012, 5);
    for (const z of [-long, long]) mesh.box(drapes, [-wide, 1.94, z - 0.005], [wide, 2.06, z + 0.005]);
    for (const x of [-wide, wide]) mesh.box(drapes, [x - 0.005, 1.94, -long], [x + 0.005, 2.06, long]);
    for (const [x, z] of corners(wide - 0.01, long - 0.01)) mesh.tube('brass', [x, 1.94, z], [x, 1.88, z], 0.008, 4);
};

/** A four-poster: turned posts, a canopy of cloth and curtains drawn back or drawn shut. */
export const addFourPoster = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(['mahogany', 'walnut', 'woodPanel', 'teak', 'ebony'] as const);
        const drapes = random.pick(['velvet', 'damask', 'plumVelvet', 'tealVelvet', 'chintz', 'linen'] as const);
        const [wide, long] = [0.78, 1.05];
        for (const [x, z] of corners(wide, long)) {
            mesh.cylinder(wood, [x, z], 0.04, [0, 2.1], { segments: 8, topRadius: 0.03 });
            mesh.sphere(wood, [x, 2.13, z], 0.05, 6);
        }
        mesh.roundedBox(wood, [-wide, 0.2, -long], [wide, 0.4, long], 0.02, 1);
        mesh.roundedBox('quilt', [-wide + 0.03, 0.4, -long + 0.03], [wide - 0.03, 0.55, long - 0.03], 0.06, 1);
        mesh.box(wood, [-wide, 0.2, -long - 0.04], [wide, 1.3, -long]);
        for (const [a, b] of [
            [
                [-wide, -long],
                [wide, -long],
            ],
            [
                [-wide, long],
                [wide, long],
            ],
            [
                [-wide, -long],
                [-wide, long],
            ],
            [
                [wide, -long],
                [wide, long],
            ],
        ] as [Vec2, Vec2][])
            mesh.tube(wood, [a[0], 2.08, a[1]], [b[0], 2.08, b[1]], 0.02, 5);
        mesh.box(drapes, [-wide, 2.06, -long], [wide, 2.09, long]);
        const shut = random.chance(0.25);
        for (const side of [-1, 1])
            for (const z of [-long, long]) {
                const hang = shut ? 0.4 : 0.1;
                mesh.orientedBox(
                    drapes,
                    [side * (wide - 0.02), 1.05, z * 0.8],
                    [0.03, 2.0, hang * 2 + 0.12],
                    [0, 0, 0],
                    0.01,
                );
            }
        context.withDetail('fourPosterFittings', () => drawFourPosterDetails(context, wood, drapes, wide, long));
        context.addBoxCollider({ x0: -wide - 0.06, z0: -long - 0.06, x1: wide + 0.06, z1: long + 0.06 });
        context.addSurface(rectOf(-wide + 0.1, -long + 0.2, wide - 0.1, long - 0.1), 0.55, 'bed');
        context.addSeat([0, 0.55, 0], { posture: 'lying', span: wide });
    });

/** The finer parts of a vitrine, drawn only where detail allows. */
const drawVitrineDetails = (context: ChunkContext, wood: MaterialKey, half: number, high: number): void => {
    const { mesh } = context;
    mesh.box(wood, [-half + 0.03, high - 0.04, 0.17], [half - 0.03, high, 0.205]);
    mesh.box(wood, [-half + 0.03, 0.4, 0.17], [half - 0.03, 0.44, 0.205]);
    for (const x of [-half + 0.03, half - 0.07]) mesh.box(wood, [x, 0.4, 0.17], [x + 0.04, high, 0.205]);
    mesh.box(wood, [-0.015, 0.44, 0.17], [0.015, high - 0.04, 0.2]);
    for (const y of [0.9, 1.35]) mesh.box(wood, [-half + 0.03, y, 0.17], [half - 0.03, y + 0.02, 0.19]);
    mesh.sphere('brass', [0.04, 1.0, 0.21], 0.012, 5);
    mesh.sphere('brass', [-0.04, 1.0, 0.21], 0.012, 5);
    mesh.roundedBox(wood, [-half + 0.06, 0.06, 0.2], [-0.01, 0.34, 0.208], 0.004, 1);
    mesh.roundedBox(wood, [0.01, 0.06, 0.2], [half - 0.06, 0.34, 0.208], 0.004, 1);
    mesh.sphere('brass', [-0.05, 0.2, 0.216], 0.014, 5);
    mesh.sphere('brass', [0.05, 0.2, 0.216], 0.014, 5);
    mesh.tube(wood, [-half - 0.01, high - 0.02, 0.225], [half + 0.01, high - 0.02, 0.225], 0.01, 5);
    mesh.box(wood, [-half - 0.01, 0, 0.17], [half + 0.01, 0.05, 0.215]);
};

/** A glazed display cabinet: shelves behind glass holding china, and sometimes a stuffed bird. */
export const addVitrine = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(woods);
        const half = random.range(0.4, 0.55);
        const high = random.range(1.6, 1.9);
        mesh.box(wood, [-half, 0, -0.2], [half, 0.4, 0.2]);
        mesh.box(wood, [-half, 0.4, -0.2], [half, high, -0.18]);
        for (const x of [-half, half - 0.03]) mesh.box(wood, [x, 0.4, -0.2], [x + 0.03, high, 0.2]);
        mesh.box(wood, [-half, high, -0.22], [half, high + 0.04, 0.22]);
        mesh.box('glass', [-half + 0.03, 0.4, 0.17], [half - 0.03, high, 0.19]);
        for (const y of [0.9, 1.35]) mesh.box('glass', [-half + 0.03, y, -0.18], [half - 0.03, y + 0.012, 0.17]);
        for (const y of [0.4, 0.912, 1.362]) {
            const things = random.integer(1, 4);
            for (let thing = 0; thing < things; thing++) {
                const x = random.range(-half + 0.1, half - 0.1);
                const radius = random.range(0.03, 0.06);
                mesh.cylinder(
                    random.pick(['porcelain', 'celadon', 'roomSetNavy', 'terracotta', 'gold', 'glass'] as const),
                    [x, 0],
                    radius,
                    [y + 0.005, y + 0.005 + random.range(0.06, 0.2)],
                    { segments: 8, topRadius: radius * 0.6 },
                );
            }
        }
        context.withDetail('vitrineFittings', () => drawVitrineDetails(context, wood, half, high));
        context.addBoxCollider({ x0: -half, z0: -0.22, x1: half, z1: 0.22 });
        context.addSurface(rectOf(-half + 0.03, -0.2, half - 0.03, 0.2), high + 0.04, 'shelf');
    });

/** A tall chest of drawers. */
export const addTallboy = (context: ChunkContext, placement: PropPlacement, wood?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const grain = wood ?? random.pick(woods);
        const half = random.range(0.38, 0.48);
        const high = random.range(1.3, 1.55);
        const knob = random.pick(metals);
        mesh.roundedBox(grain, [-half, 0.08, -0.22], [half, high, 0.22], 0.01, 1);
        mesh.box(grain, [-half - 0.02, high, -0.24], [half + 0.02, high + 0.03, 0.24]);
        for (const [x, z] of corners(half - 0.05, 0.17))
            mesh.box(grain, [x - 0.025, 0, z - 0.025], [x + 0.025, 0.1, z + 0.025]);
        const rows = random.integer(5, 7);
        const gap = (high - 0.12) / rows;
        const ajar = random.integer(0, rows * 2);
        for (let row = 0; row < rows; row++) {
            const y = 0.1 + row * gap;
            const pull = row === ajar ? random.range(0.04, 0.12) : 0;
            mesh.box('darkPaint', [-half + 0.02, y + 0.01, 0.22 + pull], [half - 0.02, y + gap - 0.015, 0.232 + pull]);
            mesh.sphere(knob, [0, y + gap / 2, 0.245 + pull], 0.016, 5);
            context.withDetail(
                'tallboyPull',
                () => {
                    mesh.box(
                        knob,
                        [0 - 0.02, y + gap / 2 - 0.003, 0.236 + pull],
                        [0 + 0.02, y + gap / 2 + 0.003, 0.236 + pull + 0.006],
                    );
                    mesh.box(
                        grain,
                        [-half + 0.02, y + gap - 0.015, 0.232 + pull],
                        [half - 0.02, y + gap - 0.005, 0.238 + pull],
                    );
                },
                true,
            );
        }
        context.withDetail('tallboyFittings', () => {
            mesh.roundedBox(grain, [-half + 0.04, 0.05, 0.2], [half - 0.04, 0.1, 0.235], 0.005, 1);
            mesh.tube(grain, [-half - 0.02, high + 0.012, 0.242], [half + 0.02, high + 0.012, 0.242], 0.009, 5);
            for (const side of [-1, 1])
                mesh.roundedBox(
                    grain,
                    [side * half, 0.25, -0.17],
                    [side * half + side * 0.008, high - 0.15, 0.17],
                    0.003,
                    1,
                );
        });
        context.addBoxCollider({ x0: -half - 0.02, z0: -0.24, x1: half + 0.02, z1: 0.3 });
    });

/** A square card table with a baize top and folding legs. */
export const addCardTable = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(woods);
        const felt = random.pick(['feltGreen', 'feltRed', 'tealVelvet', 'plumVelvet'] as const);
        mesh.roundedBox(wood, [-0.4, 0.71, -0.4], [0.4, 0.75, 0.4], 0.01, 1);
        mesh.box(felt, [-0.36, 0.75, -0.36], [0.36, 0.752, 0.36]);
        for (const [x, z] of corners(0.35, 0.35)) mesh.tube(wood, [x, 0.71, z], [x * 1.12, 0, z * 1.12], 0.018, 5);
        for (let card = 0; card < random.integer(0, 5); card++)
            mesh.orientedBox(
                'plasticWhite',
                [random.range(-0.25, 0.25), 0.756, random.range(-0.25, 0.25)],
                [0.063, 0.002, 0.088],
                [0, random.range(0, 3), 0],
            );
        context.withDetail('cardTableFittings', () => {
            for (const [x, z] of corners(0.31, 0.31))
                mesh.torus('darkPaint', [x, 0.752, z], 0.032, 0.004, { axis: 'y' });
            mesh.tube(wood, [-0.34, 0.2, -0.34], [0.34, 0.2, -0.34], 0.008, 4);
            mesh.tube(wood, [-0.34, 0.2, 0.34], [0.34, 0.2, 0.34], 0.008, 4);
            for (const [x, z] of corners(0.35, 0.35)) mesh.sphere('brass', [x * 1.04, 0.35, z * 1.04], 0.012, 5);
            mesh.tube(wood, [-0.38, 0.69, -0.38], [0.38, 0.69, -0.38], 0.01, 4);
            mesh.tube(wood, [-0.38, 0.69, 0.38], [0.38, 0.69, 0.38], 0.01, 4);
        });
        context.addBoxCollider({ x0: -0.42, z0: -0.42, x1: 0.42, z1: 0.42 });
        context.addSurface(rectOf(-0.34, -0.34, 0.34, 0.34), 0.753, 'table');
    });

/** A harp: a pillar, a curved neck, a soundboard and a fan of strings, a stool beside it, or none. */
export const addHarp = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(['gold', 'mahogany', 'walnut', 'ebony', 'woodPanel'] as const);
        const high = random.range(1.5, 1.8);
        mesh.box(wood, [-0.1, 0, -0.1], [0.5, 0.06, 0.1]);
        mesh.tube(wood, [0.45, 0.06, 0], [0.45, high, 0], 0.03, 6);
        mesh.taperedTube(wood, [0, 0.06, 0], [0.0, high - 0.1, 0], [0.09, 0.05], 7);
        mesh.torus(wood, [0.225, high - 0.1, 0], 0.225, 0.03, { axis: 'z', arc: Math.PI / 2, turn: Math.PI / 2 });
        const strings = random.integer(10, 16);
        for (let string = 0; string < strings; string++) {
            const t = string / (strings - 1);
            mesh.tube(
                random.pick(['plasticWhite', 'plasticWhite', 'plasticRed', 'carBlack'] as const),
                [0.03 + t * 0.4, 0.1 + t * 0.25, 0],
                [0.03 + t * 0.4, high - 0.1 + Math.sin((t * Math.PI) / 2 + 1.1) * 0.02 - t * 0.2, 0],
                0.002,
                3,
            );
        }
        context.withDetail('harpFittings', () => {
            mesh.cylinder(wood, [0.45, 0], 0.05, [0.06, 0.12], { segments: 8 });
            mesh.cylinder(wood, [0.45, 0], 0.04, [high - 0.04, high + 0.02], { segments: 8 });
            for (const y of [0.4, 0.9]) mesh.torus('brass', [0.45, y, 0], 0.034, 0.007, { axis: 'y' });
            for (const x of [-0.08, 0.08])
                mesh.box('brass', [x - 0.02 + 0.2, 0.06, -0.04], [x + 0.02 + 0.2, 0.09, 0.04]);
            mesh.torus('brass', [0, 0.45, 0.0], 0.075, 0.006, { axis: 'z' });
            mesh.roundedBox(wood, [-0.12, 0, -0.12], [0.52, 0.04, 0.12], 0.01, 1);
        });
        context.withDetail(
            'harpPegs',
            () => {
                for (let string = 0; string < strings; string++) {
                    const t = string / (strings - 1);
                    mesh.sphere('brass', [0.03 + t * 0.4, high - 0.1 - t * 0.2, 0.012], 0.009, 4);
                    mesh.sphere('brass', [0.03 + t * 0.4, 0.1 + t * 0.25, 0.012], 0.007, 4);
                }
            },
            true,
        );
        context.addBoxCollider({ x0: -0.12, z0: -0.12, x1: 0.52, z1: 0.12 });
    });

/** A music stand with sheets on it, and a few fallen on the floor. */
export const addMusicStand = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const metal = random.pick(['metalDark', 'brass', 'chrome'] as const);
        mesh.tube(metal, [0, 0, 0], [0, 1.2, 0], 0.012, 5);
        for (let leg = 0; leg < 3; leg++) {
            const angle = (leg / 3) * Math.PI * 2 + 0.5;
            mesh.tube(metal, [0, 0.4, 0], [Math.cos(angle) * 0.28, 0, Math.sin(angle) * 0.28], 0.01, 4);
        }
        mesh.orientedBox(metal, [0, 1.3, 0.04], [0.5, 0.32, 0.01], [-0.5, 0, 0]);
        mesh.box(metal, [-0.25, 1.17, 0.02], [0.25, 1.19, 0.1]);
        for (let sheet = 0; sheet < random.integer(1, 3); sheet++)
            mesh.orientedBox(
                'plasticWhite',
                [random.range(-0.04, 0.04), 1.31, 0.05 + sheet * 0.003],
                [0.28, 0.3, 0.002],
                [-0.5, random.range(-0.03, 0.03), 0],
            );
        for (let fallen = 0; fallen < random.integer(0, 3); fallen++)
            mesh.orientedBox(
                'plasticWhite',
                [random.range(-0.3, 0.3), 0.002, random.range(0.1, 0.4)],
                [0.21, 0.002, 0.3],
                [0, random.range(0, 3), 0],
            );
        context.withDetail('musicStandFittings', () => {
            mesh.cylinder(metal, [0, 0], 0.025, [0.38, 0.44], { segments: 8 });
            for (const y of [0.7, 1.1]) mesh.torus(metal, [0, y, 0], 0.016, 0.005, { axis: 'y' });
            mesh.sphere(metal, [0, 1.2, 0.0], 0.02, 6);
            mesh.box(metal, [-0.25, 1.17, 0.095], [0.25, 1.2, 0.1]);
            for (let leg = 0; leg < 3; leg++) {
                const angle = (leg / 3) * Math.PI * 2 + 0.5;
                mesh.sphere('rubber', [Math.cos(angle) * 0.28, 0.01, Math.sin(angle) * 0.28], 0.014, 5);
            }
            for (const x of [-0.25, 0.25]) mesh.tube(metal, [x, 1.14, 0.06], [x, 1.46, -0.08], 0.004, 3);
        });
        context.addCircleCollider([0, 0], 0.25);
    });

/** An easel holding a canvas, painted or bare, a box of paints at its foot. */
export const addEasel = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(['pineWood', 'birch', 'teak', 'woodPanel'] as const);
        for (const x of [-0.3, 0.3]) mesh.tube(wood, [x, 0, 0.3], [x * 0.3, 1.8, 0.0], 0.02, 5);
        mesh.tube(wood, [0, 1.0, -0.4], [0, 1.7, 0.0], 0.02, 5);
        mesh.box(wood, [-0.4, 0.7, 0.1], [0.4, 0.73, 0.16]);
        const [w, h] = [random.range(0.5, 0.8), random.range(0.6, 0.9)];
        mesh.orientedBox(wood, [0, 0.73 + h / 2, 0.12], [w, h, 0.03], [0.12, 0, 0]);
        mesh.orientedBox(
            random.pick(['plasticWhite', 'parchment', 'fairBlue', 'leaf', 'plasticYellow', 'carTeal'] as const),
            [0, 0.73 + h / 2, 0.14],
            [w - 0.04, h - 0.04, 0.005],
            [0.12, 0, 0],
        );
        mesh.box('pineWood', [0.35, 0, 0.35], [0.6, 0.12, 0.5]);
        for (let blot = 0; blot < 4; blot++)
            mesh.sphere(
                random.pick(['plasticRed', 'plasticYellow', 'fairBlue', 'leaf', 'plasticWhite'] as const),
                [0.4 + blot * 0.04, 0.125, 0.43],
                0.015,
                4,
            );
        context.withDetail('easelFittings', () => {
            mesh.box(wood, [-0.4, 0.73, 0.1], [0.4, 0.755, 0.2]);
            mesh.box(wood, [-0.3, 1.8, 0.0], [0.3, 1.84, 0.04]);
            mesh.tube(wood, [-0.12, 1.2, 0.0], [0.12, 1.2, 0.0], 0.012, 4);
            mesh.box('metalDark', [-0.03, 0.73 + h + 0.01, 0.1], [0.03, 0.73 + h + 0.04, 0.16]);
            for (const x of [-0.3, 0.3]) mesh.sphere('rubber', [x, 0.012, 0.3], 0.018, 5);
            mesh.sphere('rubber', [0, 0.012, -0.4], 0.018, 5);
            mesh.box('pineWood', [0.35, 0.12, 0.35], [0.6, 0.135, 0.5]);
            mesh.box('pineWood', [0.35, 0.12, 0.35], [0.6, 0.16, 0.36]);
            mesh.ellipsoid('pineWood', [-0.45, 0.55, 0.35], [0.12, 0.01, 0.09], [0, 1, 0], 0.3, 6);
        });
        context.addCircleCollider([0, 0.15], 0.45);
    });

/** The finer parts of a claw bath, drawn only where detail allows. */
const drawClawBathDetails = (
    context: ChunkContext,
    enamel: 'enamelCream' | 'enamelGreen' | 'plasticWhite' | 'porcelain',
    metal: 'brass' | 'chrome' | 'copper',
): void => {
    const { mesh } = context;
    for (const side of [-1, 1]) mesh.tube(enamel, [side * 0.34, 0.6, -0.75], [side * 0.34, 0.6, 0.75], 0.025, 7);
    for (const z of [-0.84, 0.84]) mesh.tube(enamel, [-0.34, 0.6, z], [0.34, 0.6, z], 0.025, 7);
    for (const [x, z] of corners(0.25, 0.7)) {
        mesh.sphere(metal, [x, 0.04, z], 0.05, 6);
        mesh.tube(metal, [x, 0.03, z], [x * 1.25, 0.0, z * 1.1], 0.012, 4);
    }
    for (const x of [-0.08, 0.08]) {
        mesh.tube(metal, [x, 0.7, -0.88], [x, 0.78, -0.88], 0.007, 4);
        mesh.orientedBox(metal, [x, 0.78, -0.88], [0.07, 0.012, 0.012], [0, x > 0 ? 0.4 : -0.4, 0]);
    }
    mesh.cylinder(metal, [0, -0.86], 0.04, [0.6, 0.62], { segments: 8 });
    mesh.torus(metal, [0, 0.52, 0.79], 0.025, 0.004, { axis: 'z' });
    mesh.tube('chrome', [0, 0.52, 0.79], [0.0, 0.5, 0.77], 0.002, 3);
};

/** A clawfoot bath, its taps over one end, the water run or not. */
export const addClawBath = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const enamel = random.pick(['plasticWhite', 'enamelCream', 'enamelGreen', 'porcelain'] as const);
        const metal = random.pick(['chrome', 'brass', 'copper'] as const);
        for (const [x, z] of corners(0.25, 0.7))
            mesh.cylinder(metal, [x, z], 0.03, [0, 0.14], { segments: 6, topRadius: 0.05 });
        mesh.roundedBox(enamel, [-0.35, 0.14, -0.85], [0.35, 0.6, 0.85], 0.15, 2);
        mesh.box('darkPaint', [-0.27, 0.56, -0.77], [0.27, 0.6, 0.77]);
        if (random.chance(0.5)) mesh.box('glass', [-0.27, 0.5, -0.77], [0.27, 0.505, 0.77]);
        mesh.tube(metal, [0, 0.6, -0.85], [0, 0.95, -0.85], 0.015, 5);
        mesh.tube(metal, [0, 0.95, -0.85], [0, 0.95, -0.7], 0.015, 5);
        for (const x of [-0.08, 0.08]) mesh.sphere(metal, [x, 0.7, -0.88], 0.025, 5);
        context.withDetail('clawBathFittings', () => drawClawBathDetails(context, enamel, metal));
        context.addBoxCollider({ x0: -0.37, z0: -0.87, x1: 0.37, z1: 0.87 });
    });

/** A stack of chairs, five or six high, leaning a little. */
export const addChairStack = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const frame = random.pick(['metalDark', 'chrome', 'birch', 'teak', 'plasticRed', 'fairBlue'] as const);
        const seat = random.pick(['plasticWhite', 'fairBlue', 'plasticRed', 'birch', 'fabric', 'velvet'] as const);
        const count = random.integer(3, 7);
        const lean = random.range(-0.03, 0.03);
        for (let chair = 0; chair < count; chair++) {
            const y = chair * 0.14;
            const dx = lean * chair;
            mesh.roundedBox(seat, [-0.22 + dx, y + 0.44, -0.22], [0.22 + dx, y + 0.47, 0.22], 0.006, 1);
            mesh.box(seat, [-0.22 + dx, y + 0.47, -0.23], [0.22 + dx, y + 0.9, -0.21]);
            context.withDetail(
                'chairStackSlats',
                () => {
                    mesh.box(frame, [-0.2 + dx, y + 0.82, -0.235], [0.2 + dx, y + 0.86, -0.205]);
                    for (const x of [-0.2, 0.2])
                        mesh.box(frame, [x + dx - 0.015, y + 0.47, -0.235], [x + dx + 0.015, y + 0.86, -0.205]);
                    mesh.tube(frame, [-0.2 + dx, y + 0.4, 0.2], [0.2 + dx, y + 0.4, 0.2], 0.008, 4);
                },
                true,
            );
        }
        context.withDetail('chairStackFittings', () => {
            for (const z of [-0.2, 0.2]) mesh.tube(frame, [-0.2, 0.18, z], [0.2, 0.18, z], 0.008, 4);
            for (const [x, z] of corners(0.2, 0.2)) mesh.sphere('rubber', [x, 0.012, z], 0.016, 5);
        });
        for (const [x, z] of corners(0.2, 0.2))
            mesh.tube(frame, [x + lean * (count - 1), 0.44 + (count - 1) * 0.14, z], [x, 0, z], 0.014, 5);
        context.addBoxCollider({ x0: -0.25, z0: -0.25, x1: 0.25 + Math.abs(lean) * count, z1: 0.25 });
    });

/** A step ladder, folded out and standing, or leant. */
export const addStepLadder = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(['pineWood', 'metalDark', 'carSilver', 'plasticYellow', 'fairBlue'] as const);
        const steps = random.integer(3, 5);
        for (const x of [-0.22, 0.22]) {
            mesh.tube(wood, [x, 0, 0.4], [x, steps * 0.26, 0.0], 0.018, 5);
            mesh.tube(wood, [x, 0, -0.4], [x, steps * 0.26, -0.02], 0.014, 5);
        }
        for (let step = 1; step <= steps; step++) {
            const y = step * 0.24;
            const z = 0.4 * (1 - y / (steps * 0.26));
            mesh.box(wood, [-0.23, y - 0.015, z - 0.05], [0.23, y, z + 0.05]);
        }
        mesh.box(wood, [-0.25, steps * 0.26, -0.1], [0.25, steps * 0.26 + 0.03, 0.06]);
        context.withDetail('stepLadderFittings', () => {
            const reach = steps * 0.26;
            for (const x of [-0.22, 0.22]) {
                mesh.tube('metalDark', [x, reach * 0.4, 0.4 * 0.6], [x, reach * 0.4, -0.4 + 0.38 * 0.4], 0.006, 4);
                mesh.box('rubber', [x - 0.025, 0, 0.38], [x + 0.025, 0.02, 0.43]);
                mesh.box('rubber', [x - 0.025, 0, -0.43], [x + 0.025, 0.02, -0.37]);
                mesh.sphere('metalDark', [x, reach + 0.01, -0.05], 0.015, 5);
            }
            for (let step = 1; step <= steps; step++) {
                const y = step * 0.24;
                const z = 0.4 * (1 - y / reach);
                mesh.box('rubber', [-0.2, y, z - 0.035], [0.2, y + 0.004, z + 0.035]);
            }
        });
        if (random.chance(0.35))
            mesh.cylinder(
                random.pick(['fairRed', 'plasticYellow', 'carSilver'] as const),
                [0, 0.02],
                0.1,
                [steps * 0.26 + 0.03, steps * 0.26 + 0.2],
                { segments: 8 },
            );
        context.addBoxCollider({ x0: -0.26, z0: -0.4, x1: 0.26, z1: 0.42 });
    });

/** A treadle sewing machine: iron stand, a wheel, and the machine on its table, thread on the spindle. */
export const addSewingMachine = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const iron = random.pick(['metalDark', 'carBlack', 'enamelGreen'] as const);
        for (const x of [-0.4, 0.4]) {
            mesh.box(iron, [x - 0.03, 0, -0.15], [x + 0.03, 0.04, 0.15]);
            mesh.tube(iron, [x, 0.04, 0], [x, 0.72, 0], 0.02, 6);
        }
        mesh.torus(iron, [0.36, 0.3, 0.1], 0.2, 0.012, { axis: 'x' });
        mesh.box(iron, [-0.3, 0.1, -0.1], [0.3, 0.13, 0.1]);
        const tableWood = random.pick(woods);
        mesh.roundedBox(tableWood, [-0.5, 0.72, -0.26], [0.5, 0.76, 0.26], 0.008, 1);
        mesh.roundedBox(iron, [-0.2, 0.76, -0.1], [0.2, 0.84, 0.08], 0.02, 1);
        mesh.roundedBox(iron, [0.0, 0.84, -0.1], [0.2, 1.0, 0.0], 0.02, 1);
        mesh.tube(iron, [0.0, 0.92, -0.05], [-0.18, 0.92, -0.05], 0.022, 6);
        mesh.cylinder(
            random.pick(['plasticRed', 'fairBlue', 'plasticWhite', 'plasticYellow'] as const),
            [0.12, -0.05],
            0.015,
            [1.0, 1.05],
            { segments: 6 },
        );
        context.withDetail('sewingMachineFittings', () => {
            mesh.tube(iron, [0.0, 0.115, 0.05], [0.36, 0.3, 0.1], 0.008, 4);
            mesh.torus(iron, [0.22, 0.93, 0.0], 0.05, 0.007, { axis: 'x' });
            mesh.tube(iron, [-0.18, 0.9, -0.05], [-0.18, 0.775, -0.05], 0.004, 3);
            mesh.box('chrome', [-0.2, 0.765, -0.09], [-0.15, 0.776, -0.01]);
            mesh.tube('fabric', [0.12, 1.05, -0.05], [-0.17, 0.93, -0.05], 0.0015, 3);
            mesh.roundedBox(tableWood, [-0.3, 0.62, -0.2], [0.3, 0.72, 0.2], 0.005, 1);
            mesh.sphere('brass', [-0.1, 0.67, 0.205], 0.012, 5);
            mesh.sphere('brass', [0.1, 0.67, 0.205], 0.012, 5);
            mesh.cylinder('brass', [0.36, 0.1], 0.025, [0.29, 0.31], { segments: 8 });
            mesh.box(iron, [-0.3, 0.1, -0.1], [0.3, 0.13, 0.1]);
            mesh.tube(iron, [-0.4, 0.2, 0], [0.4, 0.2, 0], 0.01, 5);
        });
        context.addBoxCollider({ x0: -0.52, z0: -0.27, x1: 0.52, z1: 0.27 });
        context.addSurface(rectOf(-0.5, -0.26, -0.2, 0.26), 0.76, 'table');
    });

/** A deckchair, its striped canvas sagging, set up or folded flat against a wall. */
export const addDeckchair = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(['pineWood', 'teak', 'birch'] as const);
        const canvas = random.pick(['ticking', 'tickingRed', 'fairBlue', 'plasticYellow', 'tartan'] as const);
        for (const x of [-0.27, 0.27]) {
            mesh.tube(wood, [x, 0.0, 0.5], [x, 0.7, -0.05], 0.015, 5);
            mesh.tube(wood, [x, 0.0, -0.35], [x, 0.35, 0.2], 0.015, 5);
            mesh.tube(wood, [x, 0.7, -0.05], [x, 0.2, 0.45], 0.012, 5);
        }
        mesh.tube(wood, [-0.27, 0.55, 0.05], [0.27, 0.55, 0.05], 0.015, 5);
        mesh.orientedBox(canvas, [0, 0.4, 0.15], [0.5, 0.01, 0.8], [0.8, 0, 0]);
        context.withDetail('deckchairFittings', () => {
            mesh.tube(wood, [-0.27, 0.15, 0.1], [0.27, 0.15, 0.1], 0.012, 4);
            mesh.tube(wood, [-0.27, 0.7, -0.05], [0.27, 0.7, -0.05], 0.014, 5);
            mesh.tube(canvas, [-0.25, 0.7, -0.05], [-0.25, 0.1, 0.5], 0.006, 3);
            mesh.tube(canvas, [0.25, 0.7, -0.05], [0.25, 0.1, 0.5], 0.006, 3);
            for (const x of [-0.27, 0.27]) {
                mesh.box(wood, [x - 0.022, 0.5, -0.1], [x + 0.022, 0.52, 0.2]);
                mesh.sphere('rubber', [x, 0.01, 0.5], 0.018, 5);
                mesh.sphere('rubber', [x, 0.01, -0.35], 0.018, 5);
                mesh.sphere('brass', [x * 1.04, 0.55, 0.05], 0.012, 5);
            }
        });
        context.addBoxCollider({ x0: -0.3, z0: -0.38, x1: 0.3, z1: 0.52 });
        context.addSurface(rectOf(-0.2, 0.0, 0.2, 0.4), 0.3, 'seat');
    });

/** A bean bag as one sewn sack: broad where the beans have run, drawn up to a peak behind, dented where someone sat. */
const beanBagSolid = (): Solid => {
    const sack = smoothUnion(
        0.16,
        ellipsoid([0, 0.2, 0.05], [0.5, 0.23, 0.47]),
        roundCone([0, 0.32, -0.18], [0.03, 0.74, -0.3], 0.28, 0.05),
    );
    return above(subtract(sack, sphere([0, 0.78, 0.2], 0.36), 0.14), 0);
};

/** A bean bag facing +z, its peak behind whoever sits in it. */
export const addBeanBag = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const skin = random.pick(['feltRed', 'fairBlue', 'plumVelvet', 'tealVelvet', 'carMustard'] as const);
        mesh.withoutRefinement(() => mesh.sculpture(skin, 'beanBag', 0.08, beanBagSolid));
        context.addCircleCollider([0, 0], 0.5);
        context.addSurface(rectOf(-0.2, 0.0, 0.2, 0.35), 0.4, 'seat');
    });

/** The finer parts of a fireplace, drawn only where detail allows. */
const drawFireplaceDetails = (
    context: ChunkContext,
    stone: 'mahogany' | 'marbleWhite' | 'plasticWhite' | 'sandstone' | 'terracotta' | 'woodPanel',
): void => {
    const { mesh } = context;
    mesh.tube(stone, [-0.8, 1.14, 0.3], [0.8, 1.14, 0.3], 0.012, 5);
    mesh.roundedBox(stone, [-0.4, 0.95, 0.28], [0.4, 1.1, 0.288], 0.004, 1);
    for (const x of [-0.62, 0.62]) mesh.roundedBox(stone, [x - 0.08, 0.15, 0.28], [x + 0.08, 1.0, 0.288], 0.004, 1);
    mesh.roundedBox(stone, [-0.06, 0.88, 0.28], [0.06, 1.0, 0.296], 0.006, 1);
    for (let bar = 0; bar < 7; bar++)
        mesh.tube('metalDark', [-0.3 + bar * 0.1, 0.05, 0.2], [-0.3 + bar * 0.1, 0.3, 0.2], 0.005, 4);
    for (const x of [-0.32, 0.32]) {
        mesh.tube('metalDark', [x, 0.04, 0.0], [x, 0.22, 0.0], 0.012, 5);
        mesh.sphere('brass', [x, 0.24, 0.0], 0.02, 6);
    }
    mesh.tube('metalDark', [-0.42, 0.06, 0.3], [0.42, 0.06, 0.3], 0.007, 4);
    mesh.tube('metalDark', [-0.42, 0.12, 0.3], [0.42, 0.12, 0.3], 0.007, 4);
};

/** A fireplace set in a surround, its mantel holding what mantels hold, its grate cold. */
export const addFireplace = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const stone = random.pick([
            'marbleWhite',
            'sandstone',
            'woodPanel',
            'mahogany',
            'plasticWhite',
            'terracotta',
        ] as const);
        mesh.box(stone, [-0.75, 0, -0.1], [-0.5, 1.15, 0.28]);
        mesh.box(stone, [0.5, 0, -0.1], [0.75, 1.15, 0.28]);
        mesh.box(stone, [-0.5, 0.9, -0.1], [0.5, 1.15, 0.28]);
        mesh.box(stone, [-0.85, 1.15, -0.1], [0.85, 1.22, 0.34]);
        mesh.box('darkPaint', [-0.5, 0, -0.1], [0.5, 0.9, -0.06]);
        mesh.box('metalDark', [-0.4, 0, -0.06], [0.4, 0.04, 0.2]);
        for (let log = 0; log < random.integer(0, 3); log++)
            mesh.tube(
                'carBrown',
                [-0.25, 0.08 + log * 0.05, 0.1 + log * 0.02],
                [0.25, 0.08 + log * 0.05, 0.1],
                0.04,
                6,
                true,
            );
        mesh.tube('metalDark', [-0.4, 0.3, 0.2], [0.4, 0.3, 0.2], 0.01, 4);
        context.withDetail('fireplaceFittings', () => drawFireplaceDetails(context, stone));
        context.addBoxCollider({ x0: -0.85, z0: -0.1, x1: 0.85, z1: 0.34 });
        context.addSurface(rectOf(-0.85, -0.08, 0.85, 0.32), 1.22, 'shelf');
    });

/** A rug laid on the floor: a few millimetres thick, fringed, its corner turned up or not. Nothing to trip on. */
export const addRug = (context: ChunkContext, placement: PropPlacement, size: Vec2 = [2, 1.4]): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const weave = random.pick<MaterialKey>([
            'persianRug',
            'greenRug',
            'kilim',
            'kilimTeal',
            'bedroomRug',
            'tartan',
            'feltRed',
            'tealVelvet',
            'plumVelvet',
        ]);
        const [wide, deep] = [size[0] / 2, size[1] / 2];
        mesh.box(weave, [-wide, 0.001, -deep], [wide, 0.012, deep]);
        if (random.chance(0.5)) mesh.box(weave, [-wide - 0.04, 0.001, -deep], [-wide, 0.006, deep]);
        if (random.chance(0.4))
            mesh.orientedBox(weave, [wide - 0.1, 0.05, deep - 0.1], [0.3, 0.012, 0.3], [0.5, 0.78, 0.2]);
        context.withDetail('rugBorder', () => {
            const inset = 0.07;
            mesh.box('fabricDark', [-wide + inset, 0.012, -deep + inset], [wide - inset, 0.0125, -deep + inset + 0.05]);
            mesh.box('fabricDark', [-wide + inset, 0.012, deep - inset - 0.05], [wide - inset, 0.0125, deep - inset]);
            mesh.box('fabricDark', [-wide + inset, 0.012, -deep + inset], [-wide + inset + 0.05, 0.0125, deep - inset]);
            mesh.box('fabricDark', [wide - inset - 0.05, 0.012, -deep + inset], [wide - inset, 0.0125, deep - inset]);
        });
        context.withDetail(
            'rugFringe',
            () => {
                for (let tuft = 0; tuft < wide * 5 - 1; tuft++)
                    for (const side of [-1, 1])
                        mesh.box(
                            'linen',
                            [-wide + 0.05 + tuft * 0.4, 0.001, side > 0 ? deep : -deep - 0.05],
                            [-wide + 0.06 + tuft * 0.4, 0.004, side > 0 ? deep + 0.05 : -deep],
                        );
            },
            true,
        );
    });

/** A standing safe of black iron, its door shut or swung open on an empty box. */
export const addSafe = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const iron = random.pick(['metalDark', 'carBlack', 'enamelGreen', 'carSilver'] as const);
        mesh.roundedBox(iron, [-0.3, 0.03, -0.3], [0.3, 0.8, 0.3], 0.02, 1);
        for (const [x, z] of corners(0.26, 0.26)) mesh.cylinder('metalDark', [x, z], 0.03, [0, 0.04], { segments: 6 });
        if (random.chance(0.35)) {
            mesh.box('darkPaint', [-0.22, 0.1, 0.2], [0.22, 0.72, 0.3]);
            mesh.orientedBox(iron, [0.4, 0.4, 0.34], [0.04, 0.7, 0.44], [0, -1.1, 0]);
        } else {
            mesh.torus('brass', [0, 0.4, 0.31], 0.06, 0.01, { axis: 'z' });
            mesh.tube('brass', [0.0, 0.4, 0.31], [0.1, 0.46, 0.31], 0.008, 4);
        }
        context.withDetail('safeFittings', () => {
            mesh.torus('brass', [0, 0.55, 0.3], 0.04, 0.006, { axis: 'z' });
            for (let tick = 0; tick < 8; tick++) {
                const angle = (tick / 8) * Math.PI * 2;
                mesh.sphere('brass', [Math.cos(angle) * 0.04, 0.55 + Math.sin(angle) * 0.04, 0.304], 0.004, 4);
            }
            mesh.roundedBox('brass', [-0.12, 0.65, 0.3], [0.12, 0.7, 0.304], 0.003, 1);
            for (const y of [0.2, 0.62])
                mesh.cylinder('metalDark', [-0.3, 0.26], 0.014, [y, y + 0.08], { segments: 6 });
            mesh.roundedBox('metalDark', [-0.3, 0.76, -0.3], [0.3, 0.8, 0.3], 0.01, 1);
            mesh.box('brass', [-0.1, 0.05, 0.3], [0.1, 0.08, 0.304]);
        });
        context.addBoxCollider({ x0: -0.32, z0: -0.32, x1: 0.32, z1: 0.34 });
        context.addSurface(rectOf(-0.28, -0.28, 0.28, 0.28), 0.8, 'table');
    });
