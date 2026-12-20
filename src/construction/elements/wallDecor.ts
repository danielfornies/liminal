import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import type { QuarterTurns, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { addSmallThing, smallThingReach } from '../props/smallThings';
import { fixtureLights } from './lighting';

/**
 * A framed panel on the inner face of the edge wall at `side`, its texture stretched across it once;
 * none where something already hangs on that stretch of wall. Returns whether it went up.
 * @param span Metres along the wall.
 * @param heights Bottom and top, in metres above the floor.
 */
export const addWallPanel = (
    context: ChunkContext,
    side: Side,
    span: Vec2,
    heights: Vec2,
    material: MaterialKey,
    frameMaterial: MaterialKey,
): boolean => {
    const [start, end] = span;
    const [bottom, top] = heights;
    const frame = 0.09;
    if (!context.mountOnWall(side, [start - frame * 2, end + frame * 2], [bottom - frame, top + frame])) return false;
    const point = (along: number, height: number) => wallFacePoint(side, along, height, 0.006);
    context.mesh.quad(
        material,
        [point(start, bottom), point(end, bottom), point(end, top), point(start, top)],
        wallFaceNormal(side),
        [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
        ],
    );
    // Each piece's back lies on the wall, where nothing sees it.
    const piece = (along: Vec2, vertical: Vec2, depth: number) =>
        context.mesh.box(
            frameMaterial,
            wallFacePoint(side, along[0], vertical[0], 0),
            wallFacePoint(side, along[1], vertical[1], depth),
            [side],
        );
    piece([start - frame, start], [bottom - frame, top + frame], 0.08);
    piece([end, end + frame], [bottom - frame, top + frame], 0.08);
    piece([start, end], [top, top + frame], 0.08);
    // A hair above the foot, so a panel standing on a floor never lays its sill's top in the floor.
    piece([start - frame * 2, end + frame * 2], [bottom - frame, bottom + 0.002], 0.18);
    return true;
};

/** A glowing window with a light inside the room, so it seems to let daylight in. */
export const addWindow = (context: ChunkContext, side: Side, span: Vec2, heights: Vec2): void => {
    if (!addWallPanel(context, side, span, heights, 'window', 'plaster')) return;
    const lightPosition = wallFacePoint(side, (span[0] + span[1]) / 2, (heights[0] + heights[1]) / 2, 1.4);
    context.addLight(lightPosition, { ...fixtureLights.window, behavior: steadyLight });
};

/** Evenly spaced tall windows along a solid edge wall. */
export const addWindowRow = (
    context: ChunkContext,
    side: Side,
    options: { spacing?: number; width?: number; sillHeight?: number } = {},
): void => {
    const spacing = options.spacing ?? 3.2;
    const width = options.width ?? 1.8;
    const sill = options.sillHeight ?? 1.6;
    const count = Math.floor((context.size - 1.2) / spacing);
    const first = (context.size - (count - 1) * spacing) / 2;
    for (let window = 0; window < count; window++) {
        const middle = first + window * spacing;
        addWindow(context, side, [middle - width / 2, middle + width / 2], [sill, context.ceilingHeight - 0.9]);
    }
};

/** What can hang on a wall besides panels and windows: boards, clocks, mirrors, hooks, maps, trophies. */
export const wallDecorKinds = [
    'noticeBoard',
    'wallClock',
    'clockWall',
    'mirror',
    'coatHooks',
    'shelf',
    'certificate',
    'map',
    'extinguisher',
    'antlers',
    'mountedFish',
    'pegboard',
    'bunting',
    'calendar',
    'blackboard',
    'poster',
    'sconce',
    'fuseBox',
    'salonHang',
    'plateRack',
    'shadowBox',
    'wallPhone',
] as const;
export type WallDecor = (typeof wallDecorKinds)[number];

type DecorSpec = {
    width: Vec2;
    height: Vec2;
    /** Lowest the piece's foot may hang above the floor. */
    foot: Vec2;
    draw: (context: ChunkContext, random: SeededRandom, width: number, height: number) => void;
};

const woods: readonly MaterialKey[] = [
    'woodPanel',
    'teak',
    'birch',
    'mahogany',
    'walnut',
    'pineWood',
    'ebony',
    'oakBleached',
];
const metals: readonly MaterialKey[] = ['brass', 'chrome', 'metalDark', 'bronzeBright', 'pewter'];
const paperWhites: readonly MaterialKey[] = ['plasticWhite', 'parchment', 'plasticBeige'];

/** A flat frame of `border` round a field, lying on z = 0 and standing `depth` off the wall. */
const framed = (
    context: ChunkContext,
    frame: MaterialKey,
    width: number,
    height: number,
    depth = 0.03,
    border = 0.04,
): void => {
    const [w, h] = [width / 2, height / 2];
    context.mesh.box(frame, [-w, 0, 0], [-w + border, height, depth]);
    context.mesh.box(frame, [w - border, 0, 0], [w, height, depth]);
    context.mesh.box(frame, [-w + border, 0, 0], [w - border, border, depth]);
    context.mesh.box(frame, [-w + border, height - border, 0], [w - border, height, depth]);
    const bead = Math.min(0.012, border * 0.35);
    const lip = depth * 0.8 + 0.004;
    context.mesh.box(frame, [-w + border - bead, border - bead, 0], [w - border + bead, border, lip]);
    context.mesh.box(frame, [-w + border - bead, height - border, 0], [w - border + bead, height - border + bead, lip]);
    context.mesh.box(frame, [-w + border - bead, border, 0], [-w + border, height - border, lip]);
    context.mesh.box(frame, [w - border, border, 0], [w - border + bead, height - border, lip]);
    void h;
};

/** A field laid inside a frame, a hair proud of the wall. */
const field = (
    context: ChunkContext,
    material: MaterialKey,
    width: number,
    height: number,
    border = 0.04,
    depth = 0.012,
): void => context.mesh.box(material, [-width / 2 + border, border, 0], [width / 2 - border, height - border, depth]);

const decor: Record<WallDecor, DecorSpec> = {
    noticeBoard: {
        width: [0.8, 1.6],
        height: [0.6, 1.0],
        foot: [1.0, 1.4],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            framed(context, random.pick(woods), width, height, 0.035, 0.035);
            field(context, 'cork', width, height, 0.035, 0.02);
            const notes = random.integer(3, 9);
            for (let note = 0; note < notes; note++) {
                const [x, y] = [random.range(-width / 2 + 0.15, width / 2 - 0.15), random.range(0.12, height - 0.12)];
                const [w, h] = [random.range(0.08, 0.2), random.range(0.1, 0.26)];
                mesh.orientedBox(
                    random.pick([...paperWhites, 'plasticYellow', 'fairRed', 'fairBlue', 'leaf'] as const),
                    [x, y, 0.024],
                    [w, h, 0.002],
                    [0, 0, random.range(-0.2, 0.2)],
                );
                mesh.sphere('plasticRed', [x, y + h / 2 - 0.02, 0.028], 0.007, 4);
            }
        },
    },
    wallClock: {
        width: [0.3, 0.6],
        height: [0.3, 0.6],
        foot: [2.0, 3.0],
        draw: (context, random, width) => {
            const { mesh } = context;
            const rim = random.pick([...metals, 'plasticRed', 'ebony', 'plasticWhite'] as const);
            const radius = width / 2;
            mesh.tube(rim, [0, radius, 0], [0, radius, 0.05], radius, 16, true);
            mesh.torus(rim, [0, radius, 0.05], radius * 0.93, radius * 0.07, { axis: 'z' });
            mesh.tube('plasticWhite', [0, radius, 0.05], [0, radius, 0.052], radius * 0.88, 16, true);
            for (let hour = 0; hour < 12; hour++) {
                const angle = (hour / 12) * Math.PI * 2;
                mesh.box(
                    'inkBlack',
                    [Math.sin(angle) * radius * 0.78 - 0.006, radius + Math.cos(angle) * radius * 0.78 - 0.006, 0.052],
                    [Math.sin(angle) * radius * 0.78 + 0.006, radius + Math.cos(angle) * radius * 0.78 + 0.006, 0.056],
                );
            }
            const [a, b] = [random.range(0, 6.28), random.range(0, 6.28)];
            for (const quarter of [0, 3, 6, 9]) {
                const angle = (quarter / 12) * Math.PI * 2;
                mesh.box(
                    'inkBlack',
                    [Math.sin(angle) * radius * 0.7 - 0.005, radius + Math.cos(angle) * radius * 0.7 - 0.005, 0.052],
                    [Math.sin(angle) * radius * 0.7 + 0.005, radius + Math.cos(angle) * radius * 0.7 + 0.005, 0.057],
                );
            }
            mesh.tube('inkBlack', [0, radius, 0.056], [0, radius, 0.062], 0.012, 8, true);
            const second = a * 7.3;
            mesh.tube(
                'plasticRed',
                [-Math.sin(second) * radius * 0.12, radius - Math.cos(second) * radius * 0.12, 0.06],
                [Math.sin(second) * radius * 0.8, radius + Math.cos(second) * radius * 0.8, 0.06],
                0.0025,
                3,
            );
            mesh.tube(
                'inkBlack',
                [0, radius, 0.056],
                [Math.sin(a) * radius * 0.5, radius + Math.cos(a) * radius * 0.5, 0.056],
                0.006,
                4,
            );
            mesh.tube(
                'inkBlack',
                [0, radius, 0.058],
                [Math.sin(b) * radius * 0.72, radius + Math.cos(b) * radius * 0.72, 0.058],
                0.004,
                4,
            );
        },
    },
    clockWall: {
        width: [1.4, 2.4],
        height: [0.9, 1.4],
        foot: [1.0, 1.8],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            mesh.box('darkPaint', [-width / 2, 0, 0], [width / 2, height, 0.02]);
            const count = random.integer(5, 9);
            for (let clock = 0; clock < count; clock++) {
                const radius = random.range(0.08, 0.2);
                const [x, y] = [
                    random.range(-width / 2 + radius + 0.04, width / 2 - radius - 0.04),
                    random.range(radius + 0.04, height - radius - 0.04),
                ];
                mesh.tube(
                    random.pick([...metals, 'plasticWhite', 'plasticRed'] as const),
                    [x, y, 0.02],
                    [x, y, 0.05],
                    radius,
                    12,
                    true,
                );
                mesh.tube('plasticWhite', [x, y, 0.05], [x, y, 0.052], radius * 0.85, 12, true);
                mesh.tube('metalDark', [x, y, 0.05], [x, y, 0.056], radius, 12);
                for (const quarter of [0, 3, 6, 9]) {
                    const angle = (quarter / 12) * Math.PI * 2;
                    mesh.box(
                        'inkBlack',
                        [x + Math.sin(angle) * radius * 0.7 - 0.004, y + Math.cos(angle) * radius * 0.7 - 0.004, 0.052],
                        [x + Math.sin(angle) * radius * 0.7 + 0.004, y + Math.cos(angle) * radius * 0.7 + 0.004, 0.055],
                    );
                }
                mesh.tube('inkBlack', [x, y, 0.054], [x, y, 0.058], 0.008, 6, true);
                const [a, b] = [random.range(0, 6.28), random.range(0, 6.28)];
                mesh.tube(
                    'inkBlack',
                    [x, y, 0.054],
                    [x + Math.sin(a) * radius * 0.5, y + Math.cos(a) * radius * 0.5, 0.054],
                    0.004,
                    3,
                );
                mesh.tube(
                    'inkBlack',
                    [x, y, 0.056],
                    [x + Math.sin(b) * radius * 0.7, y + Math.cos(b) * radius * 0.7, 0.056],
                    0.003,
                    3,
                );
            }
        },
    },
    mirror: {
        width: [0.5, 1.1],
        height: [0.7, 1.7],
        foot: [0.6, 1.2],
        draw: (context, random, width, height) => {
            const frame = random.pick([...woods, 'gold', 'brass', 'pewter'] as const);
            framed(context, frame, width, height, 0.04, random.range(0.03, 0.08));
            field(context, 'mirrorSilver', width, height, 0.03, 0.015);
            if (random.chance(0.3))
                context.mesh.orientedBox(
                    'parchment',
                    [random.range(-0.1, 0.1), height * 0.8, 0.02],
                    [0.08, 0.06, 0.003],
                    [0, 0, 0.3],
                );
        },
    },
    coatHooks: {
        width: [0.8, 1.8],
        height: [0.2, 0.3],
        foot: [1.5, 1.7],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const wood = random.pick(woods);
            mesh.box(wood, [-width / 2, 0, 0], [width / 2, 0.12, 0.025]);
            const hooks = Math.max(2, Math.round(width / 0.2));
            for (let hook = 0; hook < hooks; hook++) {
                const x = -width / 2 + 0.1 + (hook / (hooks - 1)) * (width - 0.2);
                const hookMetal = random.pick(metals);
                mesh.tube(hookMetal, [x, 0.06, 0.02], [x, 0.08, 0.1], 0.008, 4);
                mesh.tube(hookMetal, [x, 0.06, 0.025], [x, 0.06, 0.03], 0.02, 6, true);
                mesh.tube(hookMetal, [x, 0.08, 0.1], [x, 0.1, 0.106], 0.007, 4);
                mesh.sphere(random.pick(metals), [x, 0.09, 0.105], 0.012, 4);
                if (random.chance(0.4)) {
                    const coat = random.pick([
                        'fabricDark',
                        'tartan',
                        'carBrown',
                        'fabric',
                        'plumVelvet',
                        'feltRed',
                        'sofaOat',
                    ] as const);
                    mesh.orientedBox(
                        coat,
                        [x, -0.38, 0.1],
                        [0.3, 0.9, 0.08],
                        [random.range(-0.05, 0.05), 0, random.range(-0.04, 0.04)],
                        0.03,
                    );
                } else if (random.chance(0.25))
                    mesh.cylinder(
                        random.pick(['fabricDark', 'carBrown', 'feltRed'] as const),
                        [x, 0.1],
                        0.1,
                        [0.1, 0.18],
                        { segments: 8, topRadius: 0.06 },
                    );
            }
            void height;
        },
    },
    shelf: {
        width: [0.6, 1.4],
        height: [0.3, 0.4],
        foot: [1.1, 1.9],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const wood = random.pick(woods);
            mesh.box(wood, [-width / 2, 0, 0], [width / 2, 0.03, 0.22]);
            for (const x of [-width / 2 + 0.08, width / 2 - 0.08])
                mesh.box(random.pick(metals), [x - 0.01, -0.12, 0.0], [x + 0.01, 0.0, 0.015]);
            const count = random.integer(1, 4);
            let x = -width / 2 + 0.12;
            for (let thing = 0; thing < count && x < width / 2 - 0.12; thing++) {
                const kind = random.weighted<Parameters<typeof addSmallThing>[2]>({
                    vase: 2,
                    book: 2,
                    bookStack: 1.5,
                    clock: 1,
                    candle: 1,
                    animalFigurine: 1.2,
                    figurine: 0.8,
                    pottedPlant: 1,
                    photoFrame: 1,
                    jamJar: 0.5,
                    trophy: 0.4,
                    radio: 0.5,
                    globe: 0.3,
                    flowers: 0.8,
                });
                addSmallThing(context, { position: [x, 0.11], turns: 0, elevation: 0.03 }, kind, random);
                x += smallThingReach[kind] * 2 + random.range(0.02, 0.14);
            }
            void height;
        },
    },
    certificate: {
        width: [0.28, 0.5],
        height: [0.2, 0.4],
        foot: [1.3, 1.9],
        draw: (context, random, width, height) => {
            framed(context, random.pick([...woods, 'gold', 'plasticBeige'] as const), width, height, 0.025, 0.03);
            field(context, random.pick(paperWhites), width, height, 0.03, 0.01);
            for (const y of [0.35, 0.5, 0.65])
                context.mesh.box(
                    'inkBlack',
                    [-width / 2 + 0.07, height * y, 0.011],
                    [width / 2 - 0.07 - (y > 0.6 ? 0.06 : 0), height * y + 0.006, 0.013],
                );
            context.mesh.cylinder(
                random.pick(['plasticRed', 'gold', 'fairBlue'] as const),
                [width * 0.22, height * 0.2],
                0.025,
                [0.011, 0.014],
                { segments: 8 },
            );
        },
    },
    map: {
        width: [0.9, 1.8],
        height: [0.6, 1.2],
        foot: [0.8, 1.4],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            framed(context, random.pick(['teak', 'ebony', 'walnut', 'metalDark'] as const), width, height, 0.03, 0.03);
            field(context, 'parchment', width, height, 0.03, 0.01);
            const seas = random.pick(['fairBlue', 'celadon', 'carTeal', 'plasticBeige'] as const);
            mesh.box(seas, [-width / 2 + 0.06, 0.06, 0.011], [width / 2 - 0.06, height - 0.06, 0.0115]);
            for (let land = 0; land < random.integer(3, 6); land++)
                mesh.ellipsoid(
                    random.pick(['leaf', 'foliageOlive', 'sandstone', 'carMustard', 'terracotta'] as const),
                    [random.range(-width * 0.35, width * 0.35), random.range(height * 0.25, height * 0.75), 0.013],
                    [random.range(0.08, 0.22), random.range(0.05, 0.15), 0.004],
                    [0, 0, 1],
                    random.range(0, 3),
                    6,
                );
            const stops = random.integer(3, 6);
            for (let stop = 0; stop < stops; stop++)
                mesh.sphere(
                    'plasticRed',
                    [
                        -width * 0.3 + stop * ((width * 0.6) / stops),
                        height * 0.5 + Math.sin(stop * 1.7) * height * 0.2,
                        0.016,
                    ],
                    0.01,
                    4,
                );
        },
    },
    extinguisher: {
        width: [0.2, 0.2],
        height: [0.5, 0.5],
        foot: [0.8, 1.1],
        draw: (context, random) => {
            const { mesh } = context;
            const body = random.pick(['signalRed', 'plasticRed', 'plasticRed', 'carSilver', 'plasticYellow'] as const);
            mesh.box('metalDark', [-0.06, 0.04, 0], [0.06, 0.5, 0.02]);
            mesh.cylinder(body === 'signalRed' ? 'plasticRed' : body, [0, 0.08], 0.065, [0.0, 0.38], {
                segments: 10,
                topRadius: 0.065,
            });
            mesh.cylinder('chrome', [0, 0.08], 0.03, [0.38, 0.44], { segments: 8 });
            mesh.tube('rubber', [0.04, 0.42, 0.08], [0.1, 0.1, 0.12], 0.008, 4);
            mesh.box('plasticWhite', [-0.04, 0.2, 0.145], [0.04, 0.26, 0.146]);
            mesh.cylinder('rubber', [0, 0.08], 0.067, [0, 0.03], { segments: 10 });
            for (const y of [0.12, 0.28])
                mesh.cylinder('metalDark', [0, 0.08], 0.068, [y, y + 0.025], { segments: 10 });
            mesh.box('metalDark', [-0.04, 0.455, 0.05], [0.04, 0.47, 0.11]);
            mesh.box('metalDark', [-0.03, 0.43, 0.095], [0.03, 0.445, 0.14]);
            mesh.tube('chrome', [0.03, 0.41, 0.08], [0.052, 0.41, 0.08], 0.02, 8, true);
            mesh.tube('inkBlack', [0.052, 0.41, 0.08], [0.053, 0.41, 0.08], 0.015, 8, true);
            mesh.tube('rubber', [0.1, 0.1, 0.12], [0.1, 0.05, 0.13], 0.012, 5, true);
            mesh.box('signalRed', [-0.04, 0.3, 0.146], [0.04, 0.34, 0.1465]);
        },
    },
    antlers: {
        width: [0.7, 1.1],
        height: [0.5, 0.8],
        foot: [1.9, 2.4],
        draw: (context, random, width) => {
            const { mesh } = context;
            const bone = random.pick(['plasticBeige', 'plasticWhite', 'cardboard', 'sandstone'] as const);
            mesh.box(random.pick(woods), [-0.1, 0, 0], [0.1, 0.22, 0.02]);
            hump(mesh, bone, [0, 0.2, 0.1], [0.07, 0.1, 0.1]);
            const tines = random.integer(2, 5);
            for (const side of [-1, 1]) {
                let at: [number, number, number] = [side * 0.04, 0.3, 0.12];
                const base = at;
                for (let tine = 0; tine < tines; tine++) {
                    const next: [number, number, number] = [
                        base[0] + side * (0.1 + tine * 0.06),
                        base[1] + 0.1 + tine * 0.1,
                        0.1 + tine * 0.03,
                    ];
                    mesh.tube(bone, at, next, 0.014 - tine * 0.002, 4);
                    mesh.tube(bone, next, [next[0] + side * 0.05, next[1] + 0.12, next[2]], 0.008, 3);
                    at = next;
                }
            }
            void width;
        },
    },
    mountedFish: {
        width: [0.6, 1.0],
        height: [0.25, 0.4],
        foot: [1.5, 2.2],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            mesh.roundedBox(random.pick(woods), [-width / 2, 0, 0], [width / 2, height, 0.03], 0.01, 1);
            const skin = random.pick(['carTeal', 'carSilver', 'celadon', 'fairBlue', 'leaf', 'plasticYellow'] as const);
            mesh.ellipsoid(skin, [0, height / 2, 0.07], [width * 0.36, height * 0.28, 0.04], [0, 1, 0], 1.5707, 8);
            mesh.orientedBox(skin, [-width * 0.38, height / 2, 0.07], [0.02, height * 0.4, 0.1], [0, 0, 0.0]);
            mesh.sphere('inkBlack', [width * 0.28, height / 2 + 0.02, 0.1], 0.01, 4);
            mesh.orientedBox(skin, [0, height * 0.72, 0.07], [0.15, height * 0.18, 0.01], [0, 0, 0.3]);
            mesh.orientedBox(
                skin,
                [-width * 0.46, height / 2 + height * 0.14, 0.07],
                [0.04, height * 0.28, 0.008],
                [0, 0, 0.5],
            );
            mesh.orientedBox(
                skin,
                [-width * 0.46, height / 2 - height * 0.14, 0.07],
                [0.04, height * 0.28, 0.008],
                [0, 0, -0.5],
            );
            mesh.orientedBox(skin, [0, height * 0.28, 0.07], [0.12, height * 0.12, 0.008], [0, 0, -0.4]);
            mesh.box('brass', [width * 0.3, 0.015, 0.03], [width * 0.46, 0.05, 0.034]);
        },
    },
    pegboard: {
        width: [0.8, 1.6],
        height: [0.7, 1.1],
        foot: [1.0, 1.4],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            mesh.box(
                random.pick(['pineWood', 'cardboard', 'enamelGreen', 'plasticBeige'] as const),
                [-width / 2, 0, 0],
                [width / 2, height, 0.015],
            );
            const tools = random.integer(3, 7);
            for (let tool = 0; tool < tools; tool++) {
                const x = -width / 2 + 0.1 + (tool / Math.max(1, tools - 1)) * (width - 0.2);
                const kind = random.pick(['hammer', 'saw', 'spanner', 'pliers'] as const);
                const y = height - 0.15;
                if (kind === 'hammer') {
                    mesh.tube('teak', [x, y - 0.3, 0.03], [x, y, 0.03], 0.012, 5);
                    mesh.box('metalDark', [x - 0.05, y, 0.015], [x + 0.05, y + 0.04, 0.045]);
                } else if (kind === 'saw') {
                    mesh.orientedBox('carSilver', [x, y - 0.15, 0.025], [0.04, 0.4, 0.004], [0, 0, 0]);
                    mesh.box('teak', [x - 0.03, y - 0.02, 0.02], [x + 0.03, y + 0.1, 0.035]);
                } else if (kind === 'spanner') {
                    mesh.box('chrome', [x - 0.012, y - 0.3, 0.02], [x + 0.012, y + 0.02, 0.028]);
                    mesh.torus('chrome', [x, y + 0.04, 0.024], 0.025, 0.006, { axis: 'z' });
                } else {
                    mesh.tube('plasticRed', [x - 0.01, y - 0.15, 0.03], [x, y, 0.03], 0.01, 4);
                    mesh.tube('plasticRed', [x + 0.01, y - 0.15, 0.03], [x, y, 0.03], 0.01, 4);
                }
            }
        },
    },
    bunting: {
        width: [1.2, 2.4],
        height: [0.3, 0.4],
        foot: [2.2, 3],
        draw: (context, random, width) => {
            const { mesh } = context;
            const flags = Math.round(width / 0.18);
            const colours = ['plasticRed', 'fairBlue', 'plasticYellow', 'leaf', 'plasticWhite', 'signOrange'] as const;
            for (let flag = 0; flag < flags; flag++) {
                const t = flag / (flags - 1);
                const x = -width / 2 + t * width;
                const sag = Math.sin(t * Math.PI) * 0.1;
                const top = 0.35 - sag;
                mesh.quad(
                    random.pick(colours),
                    [
                        [x - 0.07, top, 0.03],
                        [x + 0.07, top, 0.03],
                        [x, top - 0.18, 0.035],
                        [x, top - 0.18, 0.035],
                    ],
                    [0, 0, 1],
                );
                if (flag)
                    mesh.tube(
                        'rubber',
                        [x - width / (flags - 1), 0.35 - Math.sin(((flag - 1) / (flags - 1)) * Math.PI) * 0.1, 0.03],
                        [x, top, 0.03],
                        0.002,
                        3,
                    );
            }
        },
    },
    calendar: {
        width: [0.25, 0.35],
        height: [0.35, 0.5],
        foot: [1.2, 1.7],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            mesh.box(
                random.pick(['plasticWhite', 'parchment'] as const),
                [-width / 2, 0, 0],
                [width / 2, height, 0.006],
            );
            mesh.box(
                random.pick(['fairRed', 'fairBlue', 'leaf', 'carTeal', 'plasticYellow'] as const),
                [-width / 2, height * 0.5, 0.006],
                [width / 2, height, 0.008],
            );
            for (let row = 0; row < 5; row++)
                for (let column = 0; column < 7; column++)
                    if (random.chance(0.8))
                        mesh.box(
                            'inkBlack',
                            [-width / 2 + 0.02 + column * ((width - 0.04) / 7), 0.03 + row * 0.04, 0.007],
                            [-width / 2 + 0.04 + column * ((width - 0.04) / 7), 0.045 + row * 0.04, 0.0075],
                        );
            mesh.torus('metalDark', [0, height, 0.01], 0.01, 0.003, { axis: 'z' });
            mesh.box(
                'inkBlack',
                [-width / 2 + 0.02, height * 0.5 + 0.02, 0.008],
                [width / 2 - 0.02, height * 0.5 + 0.03, 0.0085],
            );
            for (let ring = 0; ring < 5; ring++)
                mesh.tube(
                    'metalDark',
                    [-width / 2 + 0.04 + ring * ((width - 0.08) / 4), height - 0.01, 0.002],
                    [-width / 2 + 0.04 + ring * ((width - 0.08) / 4), height - 0.01, 0.012],
                    0.003,
                    3,
                );
        },
    },
    blackboard: {
        width: [0.9, 1.8],
        height: [0.6, 0.9],
        foot: [0.9, 1.3],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            framed(context, random.pick(woods), width, height, 0.03, 0.04);
            field(context, 'chalkboard', width, height, 0.04, 0.012);
            for (let line = 0; line < random.integer(2, 6); line++)
                mesh.box(
                    'plasticWhite',
                    [-width / 2 + 0.1, height - 0.14 - line * 0.1, 0.013],
                    [-width / 2 + 0.1 + random.range(0.2, width * 0.7), height - 0.132 - line * 0.1, 0.0135],
                );
            mesh.box('woodPanel', [-width / 2, 0, 0], [width / 2, 0.02, 0.07]);
            mesh.box('woodPanel', [-width / 2, 0.02, 0.06], [width / 2, 0.035, 0.07]);
            mesh.box('feltRed', [width / 2 - 0.2, 0.02, 0.035], [width / 2 - 0.1, 0.05, 0.06]);
            mesh.box('woodPanel', [width / 2 - 0.2, 0.05, 0.035], [width / 2 - 0.1, 0.06, 0.06]);
            mesh.box(
                'plasticWhite',
                [random.range(-0.2, 0.2), 0.02, 0.03],
                [random.range(-0.2, 0.2) + 0.08, 0.03, 0.045],
            );
        },
    },
    poster: {
        width: [0.5, 0.9],
        height: [0.7, 1.2],
        foot: [0.9, 1.4],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            mesh.box(
                random.pick(['plasticWhite', 'parchment', 'plasticYellow', 'carTeal', 'fairBlue'] as const),
                [-width / 2, 0, 0],
                [width / 2, height, 0.004],
            );
            const ink = random.pick(['fairRed', 'inkBlack', 'plasticRed', 'leaf', 'fairBlue'] as const);
            const motif = random.weighted({ sun: 2, stripes: 1.5, figure: 1, blocks: 1.5 });
            if (motif === 'sun') {
                mesh.tube(ink, [0, height * 0.55, 0.004], [0, height * 0.55, 0.0062], width * 0.28, 14, true);
                mesh.box('inkBlack', [-width * 0.4, height * 0.15, 0.004], [width * 0.4, height * 0.2, 0.005]);
            } else if (motif === 'stripes')
                for (let stripe = 0; stripe < 5; stripe++)
                    mesh.box(
                        stripe % 2 ? ink : 'inkBlack',
                        [-width / 2 + 0.04, height * (0.15 + stripe * 0.15), 0.004],
                        [width / 2 - 0.04, height * (0.15 + stripe * 0.15) + 0.06, 0.005],
                    );
            else if (motif === 'figure') {
                mesh.sphere('inkBlack', [0, height * 0.7, 0.012], 0.06, 6);
                mesh.tube(ink, [0, height * 0.65, 0.01], [0, height * 0.3, 0.01], 0.05, 6, true);
            } else
                for (let block = 0; block < 4; block++)
                    mesh.box(
                        block % 2 ? ink : 'inkBlack',
                        [-width / 2 + 0.05 + block * 0.1, 0.1 + block * 0.1, 0.004],
                        [-width / 2 + 0.17 + block * 0.1, 0.3 + block * 0.1, 0.0052],
                    );
            for (const x of [-width / 2 + 0.02, width / 2 - 0.02])
                mesh.sphere('metalDark', [x, height - 0.02, 0.006], 0.007, 4);
            if (random.chance(0.4))
                mesh.orientedBox(
                    'plasticBeige',
                    [width / 2 - 0.02, height - 0.02, 0.006],
                    [0.1, 0.03, 0.002],
                    [0, 0, 0.6],
                );
        },
    },
    sconce: {
        width: [0.14, 0.2],
        height: [0.25, 0.35],
        foot: [1.7, 2.1],
        draw: (context, random) => {
            const { mesh } = context;
            const metal = random.pick(['brass', 'gold', 'pewter', 'bronzeBright', 'metalDark'] as const);
            mesh.box(metal, [-0.05, 0.05, 0], [0.05, 0.25, 0.015]);
            mesh.tube(metal, [0, 0.12, 0.015], [0, 0.12, 0.12], 0.01, 5);
            mesh.cylinder(metal, [0, 0.12], 0.04, [0.12, 0.125], { segments: 8 });
            mesh.cylinder(metal, [0, 0.12], 0.012, [0.095, 0.12], { segments: 6, topRadius: 0.035 });
            mesh.tube(metal, [0, 0.12, 0.015], [0, 0.12, 0.03], 0.028, 8, true);
            mesh.tube(metal, [0, 0.07, 0.015], [0, 0.07, 0.06], 0.006, 4);
            mesh.tube(metal, [0, 0.07, 0.06], [0, 0.105, 0.115], 0.005, 4);
            if (random.chance(0.8))
                mesh.cylinder(
                    random.pick(['plasticWhite', 'plasticBeige', 'plasticRed'] as const),
                    [0, 0.12],
                    0.012,
                    [0.125, 0.125 + random.range(0.05, 0.16)],
                    { segments: 5 },
                );
        },
    },
    fuseBox: {
        width: [0.3, 0.45],
        height: [0.4, 0.55],
        foot: [1.2, 1.7],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const grey = random.pick(['metalPaint', 'enamelGreen', 'metalDark', 'carSilver'] as const);
            mesh.box(grey, [-width / 2, 0, 0], [width / 2, height, 0.1]);
            mesh.tube('metalDark', [0, height, 0.05], [0, height + 0.12, 0.05], 0.014, 6, true);
            for (const y of [0.02, height - 0.02])
                for (const x of [-width / 2 + 0.02, width / 2 - 0.02])
                    mesh.tube('chrome', [x, y, 0.1], [x, y, 0.104], 0.006, 5, true);
            const open = random.chance(0.4);
            if (open) {
                mesh.box('darkPaint', [-width / 2 + 0.03, 0.03, 0.09], [width / 2 - 0.03, height - 0.03, 0.1]);
                mesh.orientedBox(grey, [width / 2 + 0.05, height / 2, 0.14], [0.01, height, 0.2], [0, 1.0, 0]);
                for (let row = 0; row < 3; row++)
                    for (let column = 0; column < 4; column++)
                        mesh.box(
                            random.chance(0.3) ? 'plasticRed' : 'plasticBeige',
                            [-width / 2 + 0.05 + column * 0.06, 0.08 + row * 0.1, 0.1],
                            [-width / 2 + 0.09 + column * 0.06, 0.12 + row * 0.1, 0.12],
                        );
            } else {
                mesh.box(grey, [-width / 2 + 0.01, 0.01, 0.1], [width / 2 - 0.01, height - 0.01, 0.112]);
                mesh.box('signalAmber', [-0.02, height - 0.1, 0.112], [0.02, height - 0.06, 0.114]);
                mesh.box('inkBlack', [-0.012, height - 0.095, 0.114], [0.012, height - 0.065, 0.1145]);
                mesh.tube(
                    'metalDark',
                    [width / 2 - 0.03, height * 0.5, 0.112],
                    [width / 2 - 0.03, height * 0.5, 0.125],
                    0.012,
                    6,
                    true,
                );
                for (const y of [0.1, height - 0.1])
                    mesh.tube(
                        'chrome',
                        [-width / 2 - 0.004, y, 0.03],
                        [-width / 2 - 0.004, y + 0.06, 0.03],
                        0.006,
                        5,
                        true,
                    );
            }
        },
    },
    salonHang: {
        width: [1.2, 2.2],
        height: [0.9, 1.5],
        foot: [0.9, 1.4],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const count = random.integer(4, 8);
            for (let frame = 0; frame < count; frame++) {
                const [w, h] = [random.range(0.2, 0.5), random.range(0.25, 0.55)];
                const [x, y] = [
                    random.range(-width / 2 + w / 2, width / 2 - w / 2),
                    random.range(0, Math.max(0, height - h)),
                ];
                const wood = random.pick([...woods, 'gold', 'brass'] as const);
                mesh.box(wood, [x - w / 2, y, 0], [x + w / 2, y + h, 0.03]);
                mesh.box(
                    random.pick([
                        'plasticBeige',
                        'parchment',
                        'carBrown',
                        'fairBlue',
                        'foliageOlive',
                        'carTeal',
                        'plumVelvet',
                        'plasticWhite',
                    ] as const),
                    [x - w / 2 + 0.03, y + 0.03, 0.03],
                    [x + w / 2 - 0.03, y + h - 0.03, 0.034],
                );
            }
        },
    },
    plateRack: {
        width: [0.8, 1.4],
        height: [0.5, 0.9],
        foot: [1.2, 1.8],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const plates = random.integer(3, 7);
            for (let plate = 0; plate < plates; plate++) {
                const radius = random.range(0.09, 0.15);
                const [x, y] = [
                    random.range(-width / 2 + radius, width / 2 - radius),
                    random.range(radius, height - radius),
                ];
                mesh.tube(
                    random.pick([
                        'porcelain',
                        'celadon',
                        'roomSetNavy',
                        'terracotta',
                        'plasticWhite',
                        'fairTeal',
                        'roomSetMustard',
                    ] as const),
                    [x, y, 0.01],
                    [x, y, 0.025],
                    radius,
                    12,
                    true,
                );
                mesh.tube('plasticWhite', [x, y, 0.025], [x, y, 0.027], radius * 0.7, 12, true);
                mesh.tube('plasticWhite', [x, y, 0.027], [x, y, 0.029], radius * 0.3, 8, true);
                mesh.tube('metalDark', [x, y + radius, 0.01], [x, y + radius + 0.012, 0.01], 0.003, 3);
            }
        },
    },
    shadowBox: {
        width: [0.3, 0.55],
        height: [0.25, 0.45],
        foot: [1.3, 1.9],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            framed(context, random.pick(woods), width, height, 0.07, 0.035);
            field(
                context,
                random.pick(['plumVelvet', 'tealVelvet', 'feltGreen', 'parchment'] as const),
                width,
                height,
                0.035,
                0.02,
            );
            for (let thing = 0; thing < random.integer(3, 9); thing++) {
                const [x, y] = [random.range(-width / 2 + 0.07, width / 2 - 0.07), random.range(0.07, height - 0.07)];
                const wing = random.range(0.015, 0.04);
                const colour = random.pick([
                    'signOrange',
                    'fairBlue',
                    'plasticYellow',
                    'plasticRed',
                    'carTeal',
                    'leaf',
                ] as const);
                mesh.ellipsoid(
                    colour,
                    [x - wing, y, 0.03],
                    [wing, wing * 0.8, 0.002],
                    [0, 0, 1],
                    random.range(0, 1),
                    5,
                );
                mesh.ellipsoid(
                    colour,
                    [x + wing, y, 0.03],
                    [wing, wing * 0.8, 0.002],
                    [0, 0, 1],
                    random.range(0, 1),
                    5,
                );
                mesh.tube('inkBlack', [x, y - wing, 0.03], [x, y + wing, 0.03], 0.003, 3);
            }
        },
    },
    wallPhone: {
        width: [0.2, 0.2],
        height: [0.3, 0.3],
        foot: [1.3, 1.5],
        draw: (context, random) => {
            const { mesh } = context;
            const shell = random.pick(['bakelite', 'enamelCream', 'lacquerRed', 'enamelGreen', 'metalDark'] as const);
            mesh.roundedBox(shell, [-0.08, 0, 0], [0.08, 0.28, 0.07], 0.015, 1);
            mesh.tube('chrome', [0, 0.14, 0.07], [0, 0.14, 0.072], 0.05, 12, true);
            mesh.tube(shell, [-0.1, 0.1, 0.07], [-0.1, 0.24, 0.09], 0.016, 6, true);
            mesh.tube('rubber', [-0.1, 0.1, 0.07], [-0.12, 0.0, 0.08], 0.003, 3);
            mesh.sphere(shell, [-0.1, 0.1, 0.07], 0.024, 6);
            mesh.sphere(shell, [-0.1, 0.24, 0.09], 0.024, 6);
            mesh.tube('metalDark', [-0.05, 0.22, 0.07], [-0.065, 0.22, 0.095], 0.004, 4);
            mesh.tube('metalDark', [-0.0, 0.14, 0.072], [0, 0.14, 0.074], 0.012, 8, true);
            mesh.tube('rubber', [-0.12, 0.0, 0.08], [-0.1, -0.06, 0.09], 0.003, 3);
            mesh.tube('chrome', [0, 0.25, 0.07], [0, 0.25, 0.074], 0.012, 6, true);
        },
    },
};

const hump = (
    mesh: ChunkContext['mesh'],
    material: MaterialKey,
    at: [number, number, number],
    radii: [number, number, number],
): void => mesh.ellipsoid(material, at, radii, [0, 1, 0], 0, 8);

/** Quarter turns that bring a prop's front (+z) round to face `normal`. */
const turnsFacing = ([nx, , nz]: Vec3): QuarterTurns =>
    Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? 1 : 3) : nz >= 0 ? 0 : 2;

/**
 * Hangs `kind` on the inner face of the edge wall at `side`, its middle `along` it, its foot at a height of its
 * kind. None where something already hangs there. Returns whether it went up. Draws its own sizes from `random`.
 */
export const addWallDecor = (
    context: ChunkContext,
    random: SeededRandom,
    side: Side,
    along: number,
    kind: WallDecor,
): boolean => {
    const spec = decor[kind];
    const width = random.range(...spec.width);
    const height = random.range(...spec.height);
    const foot = Math.min(random.range(...spec.foot), context.ceilingHeight - height - 0.3);
    if (foot < 0.3) return false;
    if (
        !context.mountOnWall(
            side,
            [along - width / 2 - 0.05, along + width / 2 + 0.05],
            [foot - 0.15, foot + height + 0.15],
        )
    )
        return false;

    const [x, , z] = wallFacePoint(side, along, 0, 0.004);
    context.withFrame({ position: [x, z], turns: turnsFacing(wallFaceNormal(side)), elevation: foot }, () =>
        spec.draw(context, random, width, height),
    );
    return true;
};
