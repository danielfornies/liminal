import type { MaterialKey } from '../../materials/materialCatalog';
import { paperCells, type SheetCell } from '../../materials/wallSheets';
import { middleOfSpan } from '../../shared/math';
import { typedKeys } from '../../shared/objects';
import type { SeededRandom } from '../../shared/random';
import type { QuarterTurns, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { addSmallThing, smallThingReach } from '../props/smallThings';
import { band, rivet, stud, thinRing } from './fixings';
import {
    arc,
    blot,
    type DecorSpec,
    disc,
    field,
    framed,
    hands,
    metals,
    paperWhites,
    picture,
    pictures,
    plate,
    sheetCorners,
    sheetPiece,
    woods,
    writing,
} from './hangingParts';
import { fixtureLights } from './lighting';
import { addPaintedDoor, doorwayOnWall, type PaintedDoorLook } from './paintedDoors';
import { moreHangings } from './wallHangings';

const wholeSheet: SheetCell = { u: [0, 1], v: [0, 1] };

/**
 * A framed panel on the inner face of the edge wall at `side`, its texture stretched across it once;
 * none where something already hangs on that stretch of wall. Returns whether it went up.
 * @param span Metres along the wall.
 * @param heights Bottom and top, in metres above the floor.
 * @param door Makes it a door that shakes in its frame when tried, as a lift's does.
 * @param cell The part of a sheet it shows, in place of the whole texture.
 */
export const addWallPanel = (
    context: ChunkContext,
    side: Side,
    span: Vec2,
    heights: Vec2,
    material: MaterialKey,
    frameMaterial: MaterialKey,
    door?: PaintedDoorLook,
    cell: SheetCell = wholeSheet,
): boolean => {
    const [start, end] = span;
    const [bottom, top] = heights;
    const frame = 0.09;
    if (!context.mountOnWall(side, [start - frame * 2, end + frame * 2], [bottom - frame, top + frame])) return false;
    const point = (along: number, height: number) => wallFacePoint(side, along, height, 0.006);
    const drawFace = () =>
        context.mesh.quad(
            material,
            [point(start, bottom), point(end, bottom), point(end, top), point(start, top)],
            wallFaceNormal(side),
            sheetCorners(cell),
        );
    if (door) addPaintedDoor(context, doorwayOnWall(side, span, heights), door, drawFace);
    else drawFace();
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
const addWindow = (context: ChunkContext, side: Side, span: Vec2, heights: Vec2): void => {
    if (!addWallPanel(context, side, span, heights, 'window', 'plaster')) return;
    const lightPosition = wallFacePoint(side, middleOfSpan(span), middleOfSpan(heights), 1.4);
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

/** A digit drawn as a seven-segment figure, `size` tall with its foot at `[x, y]`: a date, a floor number. */
const digit = (
    context: ChunkContext,
    material: MaterialKey,
    [x, y]: Vec2,
    size: number,
    value: number,
    depth: number,
) => {
    // Segments a to g, clockwise from the top, then the middle bar.
    const lit = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'][value % 10];
    const [w, h, t] = [size * 0.5, size / 2, size * 0.1];
    const bars: Record<string, [Vec2, Vec2]> = {
        a: [
            [x, y + size - t],
            [x + w, y + size],
        ],
        b: [
            [x + w - t, y + h],
            [x + w, y + size],
        ],
        c: [
            [x + w - t, y],
            [x + w, y + h],
        ],
        d: [
            [x, y],
            [x + w, y + t],
        ],
        e: [
            [x, y],
            [x + t, y + h],
        ],
        f: [
            [x, y + h],
            [x + t, y + size],
        ],
        g: [
            [x, y + h - t / 2],
            [x + w, y + h + t / 2],
        ],
    };
    for (const segment of lit) {
        const [from, to] = bars[segment];
        context.mesh.box(material, [from[0], from[1], depth], [to[0], to[1], depth + 0.002]);
    }
};

/** Two clock faces back to back on an arm out from the wall, as over a platform. */
const stationClock = (context: ChunkContext, random: SeededRandom, width: number, rim: MaterialKey): void => {
    const { mesh } = context;
    const radius = width / 2;
    const out = radius + 0.12;
    mesh.tube('metalDark', [0, width + 0.04, 0], [0, width + 0.04, out], 0.015, 5);
    mesh.tube('metalDark', [0, width + 0.04, out], [0, width, out], 0.015, 5);
    mesh.tube(rim, [-0.05, radius, out], [0.05, radius, out], radius, 16, true);
    for (const side of [-1, 1]) {
        mesh.tube('plasticWhite', [side * 0.05, radius, out], [side * 0.052, radius, out], radius * 0.88, 16, true);
        const [hour, minute] = [random.range(0, 6.28), random.range(0, 6.28)];
        for (const [angle, reach] of [
            [hour, 0.5],
            [minute, 0.75],
        ])
            mesh.tube(
                'inkBlack',
                [side * 0.054, radius, out],
                [side * 0.054, radius + Math.cos(angle) * radius * reach, out + Math.sin(angle) * radius * reach],
                0.005,
                3,
            );
    }
};

/** A carved wooden house with a dial, a door the bird comes out of, and weights hung on chains below. */
const cuckooClock = (context: ChunkContext, random: SeededRandom, width: number): void => {
    const { mesh } = context;
    const wood = random.pick(['walnut', 'mahogany', 'teak', 'woodPanel'] as const);
    const [half, eaves] = [width * 0.36, width * 0.72];
    plate(
        context,
        wood,
        [
            [-half, width * 0.35],
            [half, width * 0.35],
            [half, eaves],
            [0, width * 0.98],
            [-half, eaves],
        ],
        [0, 0.1],
    );
    for (const side of [-1, 1])
        mesh.orientedBox(
            'ebony',
            [side * half * 0.55, (eaves + width * 0.98) / 2, 0.06],
            [Math.hypot(half, width * 0.98 - eaves) + 0.06, 0.02, 0.13],
            [0, 0, -side * Math.atan2(width * 0.98 - eaves, half)],
        );
    disc(context, 'enamelCream', [0, width * 0.55], width * 0.15, [0.1, 0.103], 12);
    hands(context, random, [0, width * 0.55], width * 0.15, 0.105);
    mesh.box('darkPaint', [-0.025, eaves - 0.01, 0.1], [0.025, eaves + 0.06, 0.102]);
    for (const side of [-1, 1]) {
        const drop = random.range(0.05, 0.25) * width;
        mesh.tube('brass', [side * 0.05, width * 0.35, 0.05], [side * 0.05, drop + 0.06, 0.05], 0.002, 3);
        mesh.ellipsoid('bronze', [side * 0.05, drop, 0.05], [0.02, 0.05, 0.02], [0, 1, 0], 0, 6);
    }
    mesh.tube('brass', [0, width * 0.35, 0.03], [0, width * 0.1, 0.03], 0.003, 3);
    disc(context, 'brass', [0, width * 0.1], 0.03, [0.025, 0.035], 10);
};

/** A plan of a town: streets every which way, a river through it and a park. */
const cityPlan = (context: ChunkContext, random: SeededRandom, width: number, height: number): void => {
    const { mesh } = context;
    const [inner, tall] = [width / 2 - 0.06, height - 0.06];
    for (let street = 0; street < random.integer(4, 8); street++) {
        const x = random.range(-inner, inner);
        mesh.box('inkBlack', [x - 0.003, 0.06, 0.011], [x + 0.003, tall, 0.012]);
        const y = random.range(0.06, tall);
        mesh.box('inkBlack', [-inner, y - 0.003, 0.011], [inner, y + 0.003, 0.012]);
    }
    mesh.orientedBox(
        'fairBlue',
        [0, height / 2, 0.0125],
        [Math.min(width, height) * 0.8, 0.04, 0.001],
        [0, 0, random.range(-0.6, 0.6)],
    );
    const [px, py] = [random.range(-inner * 0.6, inner * 0.6), random.range(height * 0.25, height * 0.7)];
    mesh.box('leaf', [px - 0.08, py - 0.06, 0.0125], [px + 0.08, py + 0.06, 0.0135]);
};

/** A chart of the sea: a strip of coast, soundings in rings, and a compass rose. */
const seaChart = (context: ChunkContext, random: SeededRandom, width: number, height: number): void => {
    const { mesh } = context;
    const [inner, tall] = [width / 2 - 0.06, height - 0.06];
    mesh.ellipsoid('sandstone', [-inner, height / 2, 0.013], [0.12, height * 0.4, 0.004], [0, 1, 0], 0, 8);
    for (let ring = 0; ring < random.integer(2, 5); ring++)
        mesh.torus(
            'inkBlack',
            [random.range(-inner * 0.5, inner * 0.6), random.range(height * 0.3, height * 0.7), 0.0125],
            random.range(0.04, 0.12),
            0.0015,
            { axis: 'z' },
        );
    const rose: Vec3 = [inner - 0.12, tall - 0.12, 0.013];
    for (const [angle, size] of [
        [0, 0.2],
        [Math.PI / 2, 0.2],
        [Math.PI / 4, 0.12],
        [-Math.PI / 4, 0.12],
    ])
        mesh.orientedBox(angle ? 'inkBlack' : 'plasticRed', rose, [0.012, size, 0.002], [0, 0, angle]);
};

/** What a poster shows, in one ink and black: a sun, stripes, a figure, mountains, waves, a target, blocks. */
const posterMotifs = {
    sun: (context, ink, width, height) => {
        context.mesh.tube(ink, [0, height * 0.55, 0.004], [0, height * 0.55, 0.0062], width * 0.28, 14, true);
        context.mesh.box('inkBlack', [-width * 0.4, height * 0.15, 0.004], [width * 0.4, height * 0.2, 0.005]);
    },
    stripes: (context, ink, width, height) => {
        for (let stripe = 0; stripe < 5; stripe++)
            context.mesh.box(
                stripe % 2 ? ink : 'inkBlack',
                [-width / 2 + 0.04, height * (0.15 + stripe * 0.15), 0.004],
                [width / 2 - 0.04, height * (0.15 + stripe * 0.15) + 0.06, 0.005],
            );
    },
    figure: (context, ink, _width, height) => {
        blot(context, 'inkBlack', [0, height * 0.7, 0.005], [0.06, 0.06], 0.002, 0, 10);
        context.mesh.box(ink, [-0.05, height * 0.3, 0.004], [0.05, height * 0.63, 0.0055]);
    },
    mountains: (context, ink, width, height) => {
        disc(context, ink, [width * 0.22, height * 0.72], width * 0.1, [0.004, 0.005], 12);
        for (const [x, peak, spread] of [
            [-0.2, 0.62, 0.3],
            [0.12, 0.52, 0.34],
        ])
            context.mesh.triangle(
                'inkBlack',
                [
                    [(x - spread) * width, height * 0.2, 0.0055],
                    [(x + spread) * width, height * 0.2, 0.0055],
                    [x * width, height * peak, 0.0055],
                ],
                [0, 0, 1],
            );
    },
    waves: (context, ink, width, height) => {
        for (let row = 0; row < 4; row++)
            for (let crest = 0; crest < 6; crest++)
                context.mesh.orientedBox(
                    row % 2 ? ink : 'inkBlack',
                    [-width * 0.375 + crest * width * 0.15, height * (0.2 + row * 0.12), 0.005],
                    [width * 0.16, 0.025, 0.001],
                    [0, 0, crest % 2 ? 0.5 : -0.5],
                );
    },
    target: (context, ink, width, height) => {
        for (const [ring, radius] of [0.36, 0.24, 0.12].entries())
            disc(context, ring % 2 ? 'inkBlack' : ink, [0, height * 0.55], width * radius, [
                0.004,
                0.005 + ring * 0.0005,
            ]);
    },
    blocks: (context, ink, width) => {
        for (let block = 0; block < 4; block++)
            context.mesh.box(
                block % 2 ? ink : 'inkBlack',
                [-width / 2 + 0.05 + block * 0.1, 0.1 + block * 0.1, 0.004],
                [-width / 2 + 0.17 + block * 0.1, 0.3 + block * 0.1, 0.0052],
            );
    },
} satisfies Record<string, (context: ChunkContext, ink: MaterialKey, width: number, height: number) => void>;

const posterOdds = {
    sun: 2,
    stripes: 1.5,
    figure: 1,
    blocks: 1.5,
    mountains: 1.5,
    waves: 1.2,
    target: 0.8,
} satisfies Record<keyof typeof posterMotifs, number>;

/** Beetles pinned in rows in a case, each over its label, most of one gleaming kind. */
const beetleRows = (context: ChunkContext, random: SeededRandom, width: number, height: number): void => {
    const { mesh } = context;
    const [columns, rows] = [
        Math.max(2, Math.floor((width - 0.07) / 0.07)),
        Math.max(2, Math.floor((height - 0.07) / 0.08)),
    ];
    const shell = random.pick(['carTeal', 'bronzeBright', 'inkBlack', 'jade', 'grandCopper'] as const);
    for (let row = 0; row < rows; row++)
        for (let column = 0; column < columns; column++) {
            const x = -width / 2 + 0.035 + ((column + 0.5) * (width - 0.07)) / columns;
            const y = 0.035 + ((row + 0.55) * (height - 0.07)) / rows;
            mesh.ellipsoid(
                random.chance(0.7) ? shell : 'inkBlack',
                [x, y, 0.024],
                [0.012, 0.019, 0.008],
                [0, 1, 0],
                0,
                5,
            );
            mesh.box('parchment', [x - 0.015, y - 0.034, 0.02], [x + 0.015, y - 0.026, 0.021]);
        }
};

/** A thin bezel and the quarter marks on each of the `dials`, given as `[x, y, radius]`. */
const clockWallFittings = (context: ChunkContext, dials: readonly Vec3[]): void =>
    context.withDetail(
        'clockWallFittings',
        () => {
            const { mesh } = context;
            for (const [x, y, radius] of dials) {
                thinRing(mesh, 'metalDark', [x, y, 0.051], radius * 0.92, 'z');
                for (const quarter of [0, 3, 6, 9]) {
                    const angle = (quarter / 12) * Math.PI * 2;
                    stud(
                        mesh,
                        'inkBlack',
                        [x + Math.sin(angle) * radius * 0.7, y + Math.cos(angle) * radius * 0.7, 0.0535],
                        0.008,
                    );
                }
                mesh.tube('inkBlack', [x, y, 0.054], [x, y, 0.058], 0.008, 6, true);
            }
        },
        true,
    );

/** A washer behind each of a rail's `hooks` and a tip on its end. */
const coatHookFittings = (context: ChunkContext, width: number, rail: number, hooks: number): void =>
    context.withDetail(
        'coatHookFittings',
        () => {
            const { mesh } = context;
            for (let hook = 0; hook < hooks; hook++) {
                const x = -width / 2 + 0.16 + (hook / (hooks - 1)) * (width - 0.32);
                const metal = context.random.pick(metals);
                mesh.tube(metal, [x, rail + 0.06, 0.025], [x, rail + 0.06, 0.03], 0.02, 6, true);
                mesh.tube(metal, [x, rail + 0.08, 0.1], [x, rail + 0.1, 0.106], 0.007, 4);
            }
        },
        true,
    );

/** A lip along the front of a board's ledge, and an eraser on it. */
const blackboardLedge = (context: ChunkContext, white: boolean, width: number): void =>
    context.withDetail(
        'blackboardLedge',
        () => {
            const { mesh } = context;
            mesh.box(white ? 'chrome' : 'woodPanel', [-width / 2, 0.02, 0.06], [width / 2, 0.035, 0.07]);
            mesh.box('feltRed', [-width / 2 + 0.1, 0.02, 0.035], [-width / 2 + 0.2, 0.05, 0.06]);
            mesh.box('woodPanel', [-width / 2 + 0.1, 0.05, 0.035], [-width / 2 + 0.2, 0.06, 0.06]);
        },
        true,
    );

const ownKinds = {
    noticeBoard: {
        width: [0.8, 1.6],
        height: [0.6, 1.0],
        foot: [1.0, 1.4],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            // Plain, glazed and locked, or with red string run from pin to pin by someone working something out.
            const form = random.weighted({ plain: 3, glazed: 1, strung: 0.6 });
            framed(context, random.pick(form === 'glazed' ? metals : woods), width, height, 0.035, 0.035);
            field(context, 'cork', width, height, 0.035, 0.02);
            context.withDetail('olderPapers', () => {
                // Older papers under the rest, half covered.
                for (let left = Math.round(width * 6); left > 0; left--) {
                    const side = context.random.range(0.12, 0.2);
                    sheetPiece(context, 'housePapers', context.random.pick(paperCells), [side, side], {
                        askew: context.random.range(-0.08, 0.08),
                        at: [
                            context.random.range(side / 2 + 0.05 - width / 2, width / 2 - side / 2 - 0.05),
                            context.random.range(0.05, height - side - 0.05),
                        ],
                        out: 0.0205 + left * 0.0001,
                    });
                }
            });
            const pins: Vec3[] = [];
            const notes = random.integer(3, 9);
            for (let note = 0; note < notes; note++) {
                const [x, y] = [random.range(-width / 2 + 0.15, width / 2 - 0.15), random.range(0.12, height - 0.12)];
                const [w, h] = [random.range(0.08, 0.2), random.range(0.1, 0.26)];
                const side = (w + h) / 2;
                sheetPiece(context, 'housePapers', random.pick(paperCells), [side, side], {
                    askew: random.range(-0.2, 0.2),
                    at: [x, y - side / 2],
                    out: 0.022 + note * 0.0002,
                });
                pins.push([x, y + side / 2 - 0.02, 0.028]);
                mesh.sphere('plasticRed', pins[note], 0.007, 4);
            }
            if (form === 'glazed') {
                mesh.box('glass', [-width / 2 + 0.035, 0.035, 0.04], [width / 2 - 0.035, height - 0.035, 0.042]);
                mesh.sphere('chrome', [width / 2 - 0.018, height / 2, 0.04], 0.01, 5);
            }
            if (form === 'strung')
                for (let pin = 1; pin < pins.length; pin++)
                    mesh.tube('plasticRed', pins[pin - 1], pins[random.integer(0, pin - 1)], 0.0015, 3);
        },
    },
    wallClock: {
        width: [0.3, 0.6],
        height: 'width',
        foot: [2.0, 3.0],
        draw: (context, random, width) => {
            const { mesh } = context;
            const rim = random.pick([...metals, 'plasticRed', 'ebony', 'plasticWhite'] as const);
            const radius = width / 2;
            const center: Vec2 = [0, radius];
            const form = random.weighted({ round: 3, octagonal: 1.2, station: 0.8, cuckoo: 0.8 });
            if (form === 'station') return stationClock(context, random, width, rim);
            if (form === 'cuckoo') return cuckooClock(context, random, width);
            const segments = form === 'octagonal' ? 8 : 16;
            mesh.tube(rim, [0, radius, 0], [0, radius, 0.05], radius, segments, true);
            mesh.tube('plasticWhite', [0, radius, 0.05], [0, radius, 0.052], radius * 0.88, segments, true);
            for (let hour = 0; hour < 12; hour++) {
                const angle = (hour / 12) * Math.PI * 2;
                const [x, y] = [Math.sin(angle) * radius * 0.78, radius + Math.cos(angle) * radius * 0.78];
                mesh.box('inkBlack', [x - 0.006, y - 0.006, 0.052], [x + 0.006, y + 0.006, 0.056]);
            }
            hands(context, random, center, radius, 0.056);
            context.withDetail(
                'wallClockFittings',
                () => {
                    thinRing(mesh, rim, [0, radius, 0.05], radius * 0.93, 'z');
                    for (const quarter of [0, 3, 6, 9]) {
                        const angle = (quarter / 12) * Math.PI * 2;
                        stud(
                            mesh,
                            'inkBlack',
                            [Math.sin(angle) * radius * 0.66, radius + Math.cos(angle) * radius * 0.66, 0.055],
                            0.012,
                        );
                    }
                    mesh.tube('inkBlack', [0, radius, 0.056], [0, radius, 0.062], 0.012, 8, true);
                    const second = context.random.range(0, Math.PI * 2);
                    mesh.tube(
                        'plasticRed',
                        [-Math.sin(second) * radius * 0.12, radius - Math.cos(second) * radius * 0.12, 0.06],
                        [Math.sin(second) * radius * 0.8, radius + Math.cos(second) * radius * 0.8, 0.06],
                        0.0025,
                        3,
                    );
                },
                true,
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
            const dials: [number, number, number][] = [];
            const fit = () => clockWallFittings(context, dials);
            const clock = (x: number, y: number, radius: number) => {
                dials.push([x, y, radius]);
                const rim = random.pick([...metals, 'plasticWhite', 'plasticRed'] as const);
                mesh.tube(rim, [x, y, 0.02], [x, y, 0.05], radius, 12, true);
                mesh.tube('plasticWhite', [x, y, 0.05], [x, y, 0.052], radius * 0.85, 12, true);
                hands(context, random, [x, y], radius, 0.054);
            };
            // Clocks of every size anyhow, or the same clock in rows over the names of cities, each at its own hour.
            if (random.chance(0.35)) {
                const columns = Math.max(2, Math.round(width / 0.42));
                const rows = height > 1.1 ? 2 : 1;
                const radius = Math.min(0.15, (width / columns) * 0.36);
                for (let row = 0; row < rows; row++)
                    for (let column = 0; column < columns; column++) {
                        const x = -width / 2 + ((column + 0.5) / columns) * width;
                        const y = ((row + 0.6) / rows) * height;
                        clock(x, y, radius);
                        mesh.box(
                            'plasticWhite',
                            [x - radius * 0.8, y - radius - 0.06, 0.02],
                            [x + radius * 0.8, y - radius - 0.035, 0.024],
                        );
                    }
                fit();
                return;
            }
            const count = random.integer(5, 9);
            for (let index = 0; index < count; index++) {
                const radius = random.range(0.08, 0.2);
                clock(
                    random.range(-width / 2 + radius + 0.04, width / 2 - radius - 0.04),
                    random.range(radius + 0.04, height - radius - 0.04),
                    radius,
                );
            }
            fit();
        },
    },
    mirror: {
        width: [0.5, 1.1],
        height: [0.7, 1.7],
        foot: [0.6, 1.2],
        leans: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const frame = random.pick([...woods, 'gold', 'brass', 'pewter'] as const);
            const border = random.range(0.03, 0.08);
            const form = random.weighted({ upright: 3, round: 1.2, oval: 1, arched: 1, sunburst: 0.6 });
            if (form === 'round' || form === 'sunburst') {
                const radius = Math.min(width, height) / 2;
                const mirror = form === 'round' ? radius - border : radius * 0.45;
                const center: Vec2 = [0, height / 2];
                disc(context, 'mirrorSilver', center, mirror, [0, 0.02], 20);
                mesh.torus(form === 'round' ? frame : 'gold', [0, height / 2, 0.02], mirror + border / 2, border / 2, {
                    axis: 'z',
                });
                if (form === 'sunburst') {
                    const rays = random.integer(16, 24);
                    for (let ray = 0; ray < rays; ray++) {
                        const angle = (ray / rays) * Math.PI * 2;
                        const length = (radius - mirror - border) * (ray % 2 ? 0.6 : 1);
                        const reach = mirror + border + length / 2;
                        mesh.orientedBox(
                            'gold',
                            [Math.cos(angle) * reach, height / 2 + Math.sin(angle) * reach, 0.015],
                            [0.018, length, 0.012],
                            [0, 0, angle - Math.PI / 2],
                        );
                    }
                }
                return;
            }
            if (form === 'oval' || form === 'arched') {
                const outline = (inset: number): Vec2[] =>
                    form === 'oval'
                        ? arc([0, height / 2], [width / 2 - inset, height / 2 - inset], 0, Math.PI * 2, 24).slice(0, -1)
                        : [
                              [-width / 2 + inset, inset],
                              [width / 2 - inset, inset],
                              ...arc([0, height - width / 2], [width / 2 - inset, width / 2 - inset], 0, Math.PI, 12),
                          ];
                plate(context, frame, outline(0), [0, 0.025]);
                plate(context, 'mirrorSilver', outline(border), [0.025, 0.03]);
                return;
            }
            framed(context, frame, width, height, 0.04, border);
            field(context, 'mirrorSilver', width, height, 0.03, 0.015);
            if (random.chance(0.3))
                mesh.orientedBox(
                    'parchment',
                    [random.range(-0.1, 0.1), height * 0.8, 0.02],
                    [0.08, 0.06, 0.003],
                    [0, 0, 0.3],
                );
        },
    },
    coatHooks: {
        width: [0.8, 1.8],
        height: [1.1, 1.2],
        foot: [0.6, 0.75],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const wood = random.pick(woods);
            // The rail hangs near the top; what hangs from its hooks falls most of the way to the foot.
            const rail = height - 0.36;
            mesh.box(wood, [-width / 2, rail, 0], [width / 2, rail + 0.12, 0.025]);
            const hooks = Math.max(2, Math.round(width / 0.2));
            for (let hook = 0; hook < hooks; hook++) {
                const x = -width / 2 + 0.16 + (hook / (hooks - 1)) * (width - 0.32);
                mesh.tube(random.pick(metals), [x, rail + 0.06, 0.02], [x, rail + 0.08, 0.1], 0.008, 4);
                mesh.sphere(random.pick(metals), [x, rail + 0.09, 0.105], 0.012, 4);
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
                        [x, rail - 0.38, 0.1],
                        [0.3, 0.9, 0.08],
                        [random.range(-0.05, 0.05), 0, random.range(-0.04, 0.04)],
                        0.03,
                    );
                } else if (random.chance(0.25))
                    mesh.cylinder(
                        random.pick(['fabricDark', 'carBrown', 'feltRed'] as const),
                        [x, 0.1],
                        0.1,
                        [rail + 0.1, rail + 0.18],
                        { segments: 8, topRadius: 0.06 },
                    );
            }
            coatHookFittings(context, width, rail, hooks);
            // A hat shelf over the hooks now and then, with a hat or two left on it.
            if (!random.chance(0.3)) return;
            const shelf = height - 0.13;
            mesh.box(wood, [-width / 2, shelf, 0], [width / 2, shelf + 0.025, 0.26]);
            for (const x of [-width / 2 + 0.1, width / 2 - 0.1])
                mesh.box(wood, [x - 0.012, shelf - 0.09, 0], [x + 0.012, shelf, 0.2]);
            for (let hat = 0; hat < random.integer(0, 2); hat++) {
                const x = random.range(-width / 2 + 0.2, width / 2 - 0.2);
                const felt = random.pick(['fabricDark', 'carBrown', 'feltRed', 'feltGreen'] as const);
                mesh.cylinder(felt, [x, 0.14], 0.15, [shelf + 0.025, shelf + 0.037], { segments: 10 });
                mesh.cylinder(felt, [x, 0.14], 0.08, [shelf + 0.037, height], { segments: 10, topRadius: 0.07 });
            }
        },
    },
    shelf: {
        width: [0.6, 1.4],
        // Room for what stands on it, as well as the board.
        height: [0.5, 0.6],
        foot: [1.1, 1.9],
        draw: (context, random, width) => {
            const { mesh } = context;
            const wood = random.pick(woods);
            // On brackets, or a thick board fixed from behind that seems to float.
            const board = random.chance(0.3) ? 0.05 : 0.03;
            mesh.box(wood, [-width / 2, 0, 0], [width / 2, board, 0.22]);
            if (board < 0.05)
                for (const x of [-width / 2 + 0.08, width / 2 - 0.08])
                    mesh.box(random.pick(metals), [x - 0.01, -0.08, 0], [x + 0.01, 0, 0.015]);
            const count = random.integer(1, 4);
            let x = -width / 2 + 0.12;
            for (let thing = 0; thing < count && x < width / 2 - 0.12; thing++) {
                const kind = random.weighted<Parameters<typeof addSmallThing>[2]>({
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
                // Set forward far enough that its back clears the wall.
                const reach = smallThingReach[kind];
                addSmallThing(
                    context,
                    { position: [x, Math.max(0.11, reach + 0.01)], turns: 0, elevation: board },
                    kind,
                    random,
                );
                x += smallThingReach[kind] * 2 + random.range(0.02, 0.14);
            }
        },
    },
    certificate: {
        width: [0.28, 0.5],
        height: [0.2, 0.4],
        foot: [1.3, 1.9],
        leans: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            // A framed certificate, or a wooden award with a brass plate on it.
            if (random.chance(0.25)) {
                mesh.roundedBox(random.pick(woods), [-width / 2, 0, 0], [width / 2, height, 0.025], 0.01, 1);
                mesh.box('brass', [-width / 2 + 0.04, height * 0.2, 0.025], [width / 2 - 0.04, height * 0.8, 0.028]);
                writing(
                    context,
                    random,
                    'inkBlack',
                    [-width / 2 + 0.07, width / 2 - 0.07],
                    [height * 0.28, height * 0.7],
                    0.028,
                    0.03,
                );
                return;
            }
            framed(context, random.pick([...woods, 'gold', 'plasticBeige'] as const), width, height, 0.025, 0.03);
            field(context, random.pick(paperWhites), width, height, 0.03, 0.01);
            for (const y of [0.35, 0.5, 0.65])
                mesh.box(
                    'inkBlack',
                    [-width / 2 + 0.07, height * y, 0.011],
                    [width / 2 - 0.07 - (y > 0.6 ? 0.06 : 0), height * y + 0.006, 0.013],
                );
            mesh.cylinder(
                random.pick(['plasticRed', 'gold', 'fairBlue'] as const),
                [width * 0.22, height * 0.2],
                0.025,
                [0.011, 0.014],
                {
                    segments: 8,
                },
            );
        },
    },
    map: {
        width: [0.9, 1.8],
        height: [0.6, 1.2],
        foot: [0.8, 1.4],
        leans: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            framed(context, random.pick(['teak', 'ebony', 'walnut', 'metalDark'] as const), width, height, 0.03, 0.03);
            field(context, 'parchment', width, height, 0.03, 0.01);
            const [inner, tall] = [width / 2 - 0.06, height - 0.06];
            const form = random.weighted({ world: 3, city: 1.2, chart: 1 });
            if (form === 'city') return cityPlan(context, random, width, height);
            const seas = random.pick(['fairBlue', 'celadon', 'carTeal', 'plasticBeige'] as const);
            mesh.box(seas, [-inner, 0.06, 0.011], [inner, tall, 0.0115]);
            if (form === 'chart') return seaChart(context, random, width, height);
            for (let land = 0; land < random.integer(3, 6); land++)
                blot(
                    context,
                    random.pick(['leaf', 'foliageOlive', 'sandstone', 'carMustard', 'terracotta'] as const),
                    [random.range(-width * 0.3, width * 0.3), random.range(height * 0.3, height * 0.7), 0.013],
                    [random.range(0.06, Math.min(0.2, inner * 0.4)), random.range(0.04, Math.min(0.13, height * 0.2))],
                    0.004,
                    random.range(0, 3),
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
        width: [0.2, 0.32],
        height: [0.5, 0.5],
        foot: [0.8, 1.1],
        fixed: true,
        draw: (context, random, width) => {
            const { mesh } = context;
            const form = random.weighted({ bracket: 3, cabinet: 1, carbonDioxide: 1 });
            const body = random.pick(['plasticRed', 'plasticRed', 'plasticRed', 'carSilver', 'plasticYellow'] as const);
            const depth = form === 'cabinet' ? 0.09 : 0.08;
            if (form === 'cabinet') {
                // A red box with a glass front, the extinguisher standing inside it.
                const shell = random.pick(['lacquerRed', 'plasticRed', 'metalPaint'] as const);
                const [half, top, front] = [width / 2, 0.5, 0.18];
                mesh.box(shell, [-half, 0, 0], [half, top, 0.01]);
                mesh.box(shell, [-half, 0, 0], [-half + 0.012, top, front]);
                mesh.box(shell, [half - 0.012, 0, 0], [half, top, front]);
                mesh.box(shell, [-half, 0, 0], [half, 0.012, front]);
                mesh.box(shell, [-half, top - 0.012, 0], [half, top, front]);
                mesh.quad(
                    'glass',
                    [
                        [-half, 0, front],
                        [half, 0, front],
                        [half, top, front],
                        [-half, top, front],
                    ],
                    [0, 0, 1],
                );
            } else mesh.box('metalDark', [-0.06, 0.04, 0], [0.06, 0.5, 0.02]);
            mesh.cylinder(form === 'carbonDioxide' ? 'inkBlack' : body, [0, depth], 0.06, [0.02, 0.38], {
                segments: 10,
            });
            mesh.cylinder('chrome', [0, depth], 0.028, [0.38, 0.44], { segments: 8 });
            if (form === 'carbonDioxide')
                mesh.taperedTube('inkBlack', [0.04, 0.42, depth + 0.02], [0.09, 0.12, depth + 0.05], [0.01, 0.035], 8);
            else mesh.tube('rubber', [0.04, 0.42, depth], [0.09, 0.1, depth + 0.04], 0.008, 4);
            mesh.box('plasticWhite', [-0.04, 0.2, depth + 0.059], [0.04, 0.26, depth + 0.061]);
            context.withDetail(
                'extinguisherFittings',
                () => {
                    mesh.cylinder('rubber', [0, depth], 0.062, [0.012, 0.03], { segments: 10 });
                    for (const y of [0.12, 0.28]) band(mesh, 'metalDark', [0, y, depth], 0.063, 0.025);
                    mesh.box('metalDark', [-0.04, 0.455, depth - 0.03], [0.04, 0.47, depth + 0.03]);
                    mesh.box('metalDark', [-0.03, 0.43, depth + 0.015], [0.03, 0.445, depth + 0.06]);
                    mesh.tube('chrome', [0, 0.41, depth + 0.028], [0, 0.41, depth + 0.04], 0.018, 8, true);
                    mesh.tube('inkBlack', [0, 0.41, depth + 0.04], [0, 0.41, depth + 0.041], 0.013, 8, true);
                    if (form !== 'carbonDioxide')
                        mesh.tube('rubber', [0.09, 0.1, depth + 0.04], [0.09, 0.06, depth + 0.045], 0.012, 5, true);
                    mesh.box('signalRed', [-0.04, 0.3, depth + 0.059], [0.04, 0.34, depth + 0.0605]);
                },
                true,
            );
        },
    },
    antlers: {
        width: [0.9, 1.1],
        height: [0.95, 1.05],
        foot: [1.7, 2.2],
        draw: (context, random) => {
            const { mesh } = context;
            const bone = random.pick(['plasticBeige', 'plasticWhite', 'cardboard', 'sandstone'] as const);
            mesh.box(random.pick(woods), [-0.1, 0, 0], [0.1, 0.22, 0.02]);
            if (random.chance(0.3)) {
                // A ram's skull, its horns curling round beside it.
                hump(mesh, bone, [0, 0.2, 0.08], [0.065, 0.11, 0.07]);
                hump(mesh, bone, [0, 0.1, 0.11], [0.04, 0.06, 0.045]);
                for (const side of [-1, 1]) {
                    mesh.sphere('inkBlack', [side * 0.03, 0.23, 0.14], 0.014, 4);
                    mesh.torus(bone, [side * 0.12, 0.25, 0.08], 0.075, 0.024, {
                        axis: 'x',
                        arc: Math.PI * 1.6,
                        turn: side * 0.8,
                    });
                }
                return;
            }
            hump(mesh, bone, [0, 0.2, 0.1], [0.07, 0.1, 0.1]);
            const tines = random.integer(2, 5);
            for (const side of [-1, 1]) {
                let at: Vec3 = [side * 0.04, 0.3, 0.12];
                const base = at;
                for (let tine = 0; tine < tines; tine++) {
                    const next: Vec3 = [
                        base[0] + side * (0.1 + tine * 0.06),
                        base[1] + 0.1 + tine * 0.1,
                        0.1 + tine * 0.03,
                    ];
                    mesh.tube(bone, at, next, 0.014 - tine * 0.002, 4);
                    mesh.tube(bone, next, [next[0] + side * 0.05, next[1] + 0.12, next[2]], 0.008, 3);
                    at = next;
                }
            }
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
            // A fish, or a swordfish with its bill run out along the board and its fin raised.
            const sword = random.chance(0.3);
            const [middle, length] = sword ? [-width * 0.1, width * 0.26] : [0, width * 0.36];
            mesh.ellipsoid(skin, [middle, height / 2, 0.07], [length, height * 0.28, 0.04], [0, 1, 0], 0, 8);
            mesh.orientedBox(skin, [middle - length * 1.05, height / 2, 0.07], [0.02, height * 0.4, 0.1], [0, 0, 0]);
            mesh.sphere('inkBlack', [middle + length * 0.78, height / 2 + 0.02, 0.1], 0.01, 4);
            if (sword)
                mesh.tube(skin, [middle + length, height / 2, 0.07], [width * 0.48, height / 2 + 0.01, 0.07], 0.006, 4);
            mesh.orientedBox(
                skin,
                [middle, height * 0.72, 0.07],
                [0.15, height * (sword ? 0.4 : 0.18), 0.01],
                [0, 0, 0.3],
            );
            context.withDetail(
                'mountedFishFittings',
                () => {
                    const tail = middle - length * 1.05 - 0.03;
                    for (const side of [-1, 1])
                        mesh.orientedBox(
                            skin,
                            [tail, height / 2 + side * height * 0.14, 0.07],
                            [0.04, height * 0.28, 0.008],
                            [0, 0, side * 0.5],
                        );
                    mesh.orientedBox(skin, [middle, height * 0.28, 0.07], [0.12, height * 0.12, 0.008], [0, 0, -0.4]);
                    mesh.box('brass', [width * 0.3, 0.015, 0.03], [width * 0.46, 0.05, 0.034]);
                },
                true,
            );
        },
    },
    pegboard: {
        width: [0.8, 1.6],
        height: [0.7, 1.1],
        foot: [1.0, 1.4],
        fixed: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            mesh.box(
                random.pick(['pineWood', 'cardboard', 'enamelGreen', 'plasticBeige'] as const),
                [-width / 2, 0, 0],
                [width / 2, height, 0.015],
            );
            // A shadow board has every tool's shape painted behind it, so a missing one shows.
            const shadows = random.chance(0.35);
            const tools = random.integer(3, 7);
            for (let tool = 0; tool < tools; tool++) {
                const x = -width / 2 + 0.1 + (tool / Math.max(1, tools - 1)) * (width - 0.2);
                const kind = random.pick(['hammer', 'saw', 'spanner', 'pliers'] as const);
                const y = height - 0.15;
                if (shadows) mesh.box('inkBlack', [x - 0.04, y - 0.32, 0.015], [x + 0.04, y + 0.06, 0.0165]);
                if (shadows && random.chance(0.3)) continue;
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
            const colours = ['plasticRed', 'fairBlue', 'plasticYellow', 'leaf', 'plasticWhite', 'signOrange'] as const;
            const sagAt = (t: number) => 0.35 - Math.sin(t * Math.PI) * 0.1;
            if (random.chance(0.3)) {
                // Paper lanterns on a wire, left up after a party.
                const lanterns = Math.max(3, Math.round(width / 0.32));
                const shades = ['paperLantern', 'fairRed', 'fairYellow', 'lampShadeRed', 'lampShadeLinen'] as const;
                for (let lantern = 0; lantern < lanterns; lantern++) {
                    const t = (lantern + 0.5) / lanterns;
                    const x = -width / 2 + t * width;
                    mesh.tube(
                        'rubber',
                        [x - width / lanterns / 2, sagAt(t - 0.5 / lanterns), 0.06],
                        [x + width / lanterns / 2, sagAt(t + 0.5 / lanterns), 0.06],
                        0.002,
                        3,
                    );
                    mesh.ellipsoid(
                        random.pick(shades),
                        [x, sagAt(t) - 0.11, 0.06],
                        [0.07, 0.09, 0.07],
                        [0, 1, 0],
                        0,
                        8,
                    );
                }
                return;
            }
            const flags = Math.round(width / 0.18);
            for (let flag = 0; flag < flags; flag++) {
                const t = flag / (flags - 1);
                const x = -width / 2 + 0.07 + t * (width - 0.14);
                const top = sagAt(t);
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
                        [x - (width - 0.14) / (flags - 1), sagAt((flag - 1) / (flags - 1)), 0.03],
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
            const colour = random.pick(['fairRed', 'fairBlue', 'leaf', 'carTeal', 'plasticYellow'] as const);
            if (random.chance(0.3)) {
                // A block of days, one torn off each morning, stopped at some date.
                const [w, h] = [width * 0.75, height * 0.6];
                mesh.box('plasticWhite', [-w / 2, 0, 0], [w / 2, h, 0.03]);
                mesh.box(colour, [-w / 2, h * 0.78, 0.03], [w / 2, h, 0.032]);
                const day = random.integer(1, 31);
                const size = h * 0.5;
                if (day > 9) digit(context, 'inkBlack', [-size * 0.6, h * 0.12], size, Math.floor(day / 10), 0.03);
                digit(context, 'inkBlack', [day > 9 ? size * 0.1 : -size * 0.25, h * 0.12], size, day % 10, 0.03);
                return;
            }
            mesh.box(
                random.pick(['plasticWhite', 'parchment'] as const),
                [-width / 2, 0, 0],
                [width / 2, height, 0.006],
            );
            mesh.box(colour, [-width / 2, height * 0.5, 0.006], [width / 2, height, 0.008]);
            for (let row = 0; row < 5; row++)
                for (let column = 0; column < 7; column++)
                    if (random.chance(0.8))
                        mesh.box(
                            'inkBlack',
                            [-width / 2 + 0.02 + column * ((width - 0.04) / 7), 0.03 + row * 0.04, 0.007],
                            [-width / 2 + 0.04 + column * ((width - 0.04) / 7), 0.045 + row * 0.04, 0.0075],
                        );
            mesh.torus('metalDark', [0, height, 0.01], 0.01, 0.003, { axis: 'z' });
            context.withDetail(
                'calendarBinding',
                () => {
                    mesh.box(
                        'inkBlack',
                        [-width / 2 + 0.02, height * 0.5 + 0.02, 0.008],
                        [width / 2 - 0.02, height * 0.5 + 0.03, 0.0085],
                    );
                    for (let ring = 0; ring < 5; ring++) {
                        const x = -width / 2 + 0.04 + ring * ((width - 0.08) / 4);
                        mesh.tube('metalDark', [x, height - 0.01, 0.002], [x, height - 0.01, 0.012], 0.003, 3);
                    }
                },
                true,
            );
        },
    },
    blackboard: {
        width: [0.9, 1.8],
        height: [0.6, 0.9],
        foot: [0.9, 1.3],
        leans: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const white = random.chance(0.35);
            const [board, ink] = white
                ? (['whiteboard', 'fairBlue'] as const)
                : (['chalkboard', 'plasticWhite'] as const);
            framed(context, white ? 'chrome' : random.pick(woods), width, height, 0.03, white ? 0.02 : 0.04);
            field(context, board, width, height, white ? 0.02 : 0.04, 0.012);
            for (let line = 0; line < random.integer(2, 6); line++)
                mesh.box(
                    white && line % 2 ? 'plasticRed' : ink,
                    [-width / 2 + 0.1, height - 0.14 - line * 0.1, 0.013],
                    [-width / 2 + 0.1 + random.range(0.2, width * 0.6), height - 0.132 - line * 0.1, 0.0135],
                );
            if (white) {
                // A box drawn and a line out of it, from a meeting nobody wiped away.
                const [x, y, w, h] = [width * 0.2, height * 0.45, width * 0.18, height * 0.25];
                for (const [from, to] of [
                    [
                        [x - w / 2, y],
                        [x + w / 2, y + 0.006],
                    ],
                    [
                        [x - w / 2, y + h],
                        [x + w / 2, y + h + 0.006],
                    ],
                    [
                        [x - w / 2, y],
                        [x - w / 2 + 0.006, y + h],
                    ],
                    [
                        [x + w / 2, y],
                        [x + w / 2 + 0.006, y + h],
                    ],
                ] as [Vec2, Vec2][])
                    mesh.box('inkBlack', [from[0], from[1], 0.013], [to[0], to[1], 0.0135]);
                mesh.orientedBox('inkBlack', [x - w, y + h / 2 - 0.05, 0.0132], [w, 0.006, 0.001], [0, 0, 0.4]);
            }
            mesh.box(white ? 'chrome' : 'woodPanel', [-width / 2, 0, 0], [width / 2, 0.02, 0.07]);
            blackboardLedge(context, white, width);
            const stub = random.range(-0.2, 0.2);
            if (white)
                for (let marker = 0; marker < random.integer(1, 3); marker++)
                    mesh.tube(
                        random.pick(['inkBlack', 'plasticRed', 'fairBlue', 'leaf'] as const),
                        [stub + marker * 0.05, 0.03, 0.04],
                        [stub + marker * 0.05 + 0.12, 0.03, 0.04],
                        0.009,
                        5,
                        true,
                    );
            else mesh.box('plasticWhite', [stub, 0.02, 0.03], [stub + 0.08, 0.03, 0.045]);
        },
    },
    poster: {
        width: [0.5, 0.9],
        height: [0.7, 1.2],
        foot: [0.9, 1.4],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const sheet = random.pick(['plasticWhite', 'parchment', 'plasticYellow', 'carTeal', 'fairBlue'] as const);
            mesh.box(sheet, [-width / 2, 0, 0], [width / 2, height, 0.004]);
            const ink = random.pick(['fairRed', 'inkBlack', 'plasticRed', 'leaf', 'fairBlue'] as const);
            posterMotifs[random.weighted(posterOdds)](context, ink, width, height);
            if (random.chance(0.4))
                mesh.orientedBox(
                    'plasticBeige',
                    [width / 2 - 0.02, height - 0.02, 0.006],
                    [0.1, 0.03, 0.002],
                    [0, 0, 0.6],
                );
            context.withDetail(
                'posterPins',
                () => {
                    for (const x of [-width / 2 + 0.02, width / 2 - 0.02])
                        stud(mesh, 'metalDark', [x, height - 0.02, 0.008], 0.014);
                },
                true,
            );
            // A corner come unstuck, curling off the wall.
            if (random.chance(0.25))
                mesh.orientedBox(sheet, [width / 2 - 0.06, 0.06, 0.08], [0.12, 0.12, 0.003], [-0.4, 0.45, Math.PI / 4]);
        },
    },
    sconce: {
        width: [0.14, 0.26],
        height: [0.25, 0.35],
        foot: [1.7, 2.1],
        fixed: true,
        draw: (context, random, width) => {
            const { mesh } = context;
            const metal = random.pick(['brass', 'gold', 'pewter', 'bronzeBright', 'metalDark'] as const);
            mesh.box(metal, [-0.05, 0.05, 0], [0.05, 0.25, 0.015]);
            const candle = (x: number, z: number) => {
                mesh.cylinder(metal, [x, z], 0.04, [0.12, 0.125], { segments: 8 });
                if (random.chance(0.8))
                    mesh.cylinder(
                        random.pick(['plasticWhite', 'plasticBeige', 'plasticRed'] as const),
                        [x, z],
                        0.012,
                        [0.125, 0.125 + random.range(0.05, 0.16)],
                        {
                            segments: 5,
                        },
                    );
            };
            const form = random.weighted({ candle: 3, shaded: 1.5, twin: 1 });
            if (form === 'shaded') {
                mesh.tube(metal, [0, 0.1, 0.015], [0, 0.1, 0.14], 0.01, 5);
                mesh.sphere('bulbWarm', [0, 0.16, 0.14], 0.025, 6);
                mesh.cylinder(
                    random.pick(['lampShadeLinen', 'lampShadeRed', 'lampShadeBlack', 'linen'] as const),
                    [0, 0.14],
                    0.09,
                    [0.11, 0.27],
                    {
                        segments: 12,
                        topRadius: 0.06,
                        capped: false,
                    },
                );
            } else if (form === 'twin')
                for (const side of [-1, 1]) {
                    const x = side * width * 0.4;
                    mesh.tube(metal, [0, 0.14, 0.015], [x * 0.6, 0.09, 0.1], 0.009, 5);
                    mesh.tube(metal, [x * 0.6, 0.09, 0.1], [x, 0.12, 0.12], 0.009, 5);
                    candle(x, 0.12);
                }
            else {
                mesh.tube(metal, [0, 0.12, 0.015], [0, 0.12, 0.12], 0.01, 5);
                candle(0, 0.12);
            }
            context.withDetail(
                'sconceFittings',
                () => {
                    const base = form === 'shaded' ? 0.1 : form === 'twin' ? 0.14 : 0.12;
                    mesh.tube(metal, [0, base, 0.015], [0, base, 0.03], 0.028, 8, true);
                    if (form === 'shaded') return;

                    const cups = form === 'twin' ? [-width * 0.4, width * 0.4] : [0];
                    for (const x of cups)
                        mesh.cylinder(metal, [x, 0.12], 0.012, [0.095, 0.12], { segments: 6, topRadius: 0.035 });
                    if (form === 'candle') {
                        mesh.tube(metal, [0, 0.07, 0.015], [0, 0.07, 0.06], 0.006, 4);
                        mesh.tube(metal, [0, 0.07, 0.06], [0, 0.105, 0.115], 0.005, 4);
                    }
                },
                true,
            );
        },
    },
    fuseBox: {
        width: [0.3, 0.45],
        height: [0.4, 0.55],
        foot: [1.2, 1.7],
        fixed: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const grey = random.pick(['metalPaint', 'enamelGreen', 'metalDark', 'carSilver'] as const);
            mesh.box(grey, [-width / 2, 0, 0], [width / 2, height, 0.1]);
            const open = random.chance(0.4);
            if (open) {
                mesh.box('darkPaint', [-width / 2 + 0.03, 0.03, 0.09], [width / 2 - 0.03, height - 0.03, 0.1]);
                mesh.box(grey, [width / 2 - 0.01, 0, 0.1], [width / 2, height, 0.1 + width]);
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
            }
            context.withDetail(
                'fuseBoxFittings',
                () => {
                    mesh.tube('metalDark', [0, height, 0.05], [0, height + 0.07, 0.05], 0.014, 6, true);
                    const front = open ? 0.1 : 0.112;
                    for (const y of [0.02, height - 0.02])
                        for (const x of [-width / 2 + 0.02, width / 2 - 0.02])
                            rivet(mesh, 'chrome', [x, y, front + 0.004], 0.005);
                    if (open) return;

                    mesh.tube(
                        'metalDark',
                        [width / 2 - 0.03, height * 0.5, 0.112],
                        [width / 2 - 0.03, height * 0.5, 0.125],
                        0.012,
                        6,
                        true,
                    );
                    for (const y of [0.1, height - 0.16])
                        mesh.box('chrome', [-width / 2 - 0.006, y, 0.03], [-width / 2, y + 0.06, 0.05]);
                },
                true,
            );
        },
    },
    salonHang: {
        width: [1.2, 2.2],
        height: [0.9, 1.5],
        foot: [0.9, 1.4],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const fields = [
                'plasticBeige',
                'parchment',
                'carBrown',
                'fairBlue',
                'foliageOlive',
                'carTeal',
                'plumVelvet',
                'plasticWhite',
            ] as const;
            const hang = (x: number, y: number, w: number, h: number) => {
                mesh.box(
                    random.pick([...woods, 'gold', 'brass'] as const),
                    [x - w / 2, y, 0],
                    [x + w / 2, y + h, 0.03],
                );
                if (random.chance(0.5))
                    picture(
                        context,
                        random.pick(pictures),
                        [x - w / 2 + 0.03, y + 0.03, 0.031],
                        [x + w / 2 - 0.03, y + h - 0.03],
                    );
                else
                    mesh.box(
                        random.pick(fields),
                        [x - w / 2 + 0.03, y + 0.03, 0.03],
                        [x + w / 2 - 0.03, y + h - 0.03, 0.034],
                    );
            };
            // Crowded up anyhow as a collector hangs, or in a tidy grid of equal frames.
            if (random.chance(0.3)) {
                const [rows, columns] = [random.integer(2, 3), random.integer(2, 4)];
                const [w, h] = [width / columns - 0.08, height / rows - 0.08];
                for (let row = 0; row < rows; row++)
                    for (let column = 0; column < columns; column++)
                        hang(-width / 2 + (column + 0.5) * (width / columns), row * (height / rows) + 0.04, w, h);
                return;
            }
            const count = random.integer(4, 8);
            for (let frame = 0; frame < count; frame++) {
                const [w, h] = [random.range(0.2, 0.5), random.range(0.25, 0.55)];
                hang(
                    random.range(-width / 2 + w / 2, width / 2 - w / 2),
                    random.range(0, Math.max(0, height - h)),
                    w,
                    h,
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
            const glazes = [
                'porcelain',
                'celadon',
                'roomSetNavy',
                'terracotta',
                'plasticWhite',
                'fairTeal',
                'roomSetMustard',
            ] as const;
            const dish = (x: number, y: number, radius: number, z: number, lean: number) => {
                const [dy, dz] = [Math.sin(lean) * 0.015, Math.cos(lean) * 0.015];
                mesh.tube(random.pick(glazes), [x, y, z], [x, y + dy, z + dz], radius, 12, true);
                mesh.tube(
                    'plasticWhite',
                    [x, y + dy, z + dz],
                    [x, y + dy * 1.15, z + dz * 1.15],
                    radius * 0.7,
                    12,
                    true,
                );
            };
            // Plates hung one by one across the wall, or stood in a row on a rail, leaning back.
            if (random.chance(0.4)) {
                const wood = random.pick(woods);
                const shelves = height > 0.7 ? [0, height / 2] : [0];
                for (const base of shelves) {
                    mesh.box(wood, [-width / 2, base, 0], [width / 2, base + 0.025, 0.1]);
                    mesh.box(wood, [-width / 2, base + 0.06, 0.08], [width / 2, base + 0.08, 0.095]);
                    let x = -width / 2 + 0.04;
                    while (x < width / 2 - 0.2) {
                        const radius = random.range(0.09, Math.min(0.15, (height / shelves.length - 0.06) / 2));
                        dish(x + radius, base + 0.025 + radius, radius, 0.03, 0.25);
                        x += radius * 2 + random.range(0.01, 0.04);
                    }
                }
                return;
            }
            const plates = random.integer(3, 7);
            for (let plate = 0; plate < plates; plate++) {
                const radius = random.range(0.09, 0.15);
                dish(
                    random.range(-width / 2 + radius, width / 2 - radius),
                    random.range(radius, height - radius),
                    radius,
                    0.01,
                    0,
                );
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
            // Butterflies pinned anyhow, or beetles in rows, each over a label.
            if (random.chance(0.35)) return beetleRows(context, random, width, height);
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
                for (const side of [-1, 1])
                    blot(
                        context,
                        colour,
                        [x + side * wing, y, 0.03],
                        [wing, wing * 0.8],
                        0.002,
                        side * random.range(0, 0.6),
                        5,
                    );
                mesh.tube('inkBlack', [x, y - wing, 0.03], [x, y + wing, 0.03], 0.003, 3);
            }
        },
    },
    wallPhone: {
        width: [0.2, 0.3],
        height: [0.3, 0.5],
        foot: [1.3, 1.5],
        fixed: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            if (random.chance(0.3)) {
                // A payphone under a hood, its handset on the hook.
                const hood = random.pick(['fairBlue', 'plasticRed', 'carSilver', 'enamelGreen'] as const);
                const reach = 0.28;
                mesh.box(hood, [-width / 2, height - 0.02, 0], [width / 2, height, reach]);
                for (const side of [-1, 1])
                    mesh.box(
                        hood,
                        [(side * width) / 2 - 0.0075, 0.05, 0],
                        [(side * width) / 2 + 0.0075, height, reach],
                    );
                mesh.box('carSilver', [-0.08, 0.08, 0], [0.08, height - 0.08, 0.1]);
                for (let row = 0; row < 4; row++)
                    for (let column = 0; column < 3; column++)
                        mesh.box(
                            'chrome',
                            [-0.045 + column * 0.03, 0.14 + row * 0.03, 0.1],
                            [-0.025 + column * 0.03, 0.16 + row * 0.03, 0.106],
                        );
                mesh.box('inkBlack', [0.02, height - 0.14, 0.1], [0.05, height - 0.13, 0.102]);
                mesh.tube('inkBlack', [-0.06, 0.12, 0.12], [-0.06, 0.3, 0.12], 0.018, 6, true);
                mesh.tube('chrome', [-0.06, 0.12, 0.12], [-0.07, 0.08, 0.05], 0.005, 4);
                return;
            }
            const shell = random.pick(['bakelite', 'enamelCream', 'lacquerRed', 'enamelGreen', 'metalDark'] as const);
            mesh.roundedBox(shell, [-0.08, 0, 0], [0.08, 0.28, 0.07], 0.015, 1);
            mesh.tube('chrome', [0, 0.14, 0.07], [0, 0.14, 0.072], 0.05, 12, true);
            mesh.tube(shell, [-0.1, 0.1, 0.07], [-0.1, 0.24, 0.09], 0.016, 6, true);
            mesh.tube('rubber', [-0.1, 0.1, 0.07], [-0.12, 0.0, 0.08], 0.003, 3);
            context.withDetail(
                'wallPhoneFittings',
                () => {
                    // The ear and mouth cups on the handset's ends, its cradle prongs and a longer cord.
                    mesh.tube(shell, [-0.1, 0.1, 0.07], [-0.1, 0.122, 0.0734], 0.026, 6, true);
                    mesh.tube(shell, [-0.1, 0.218, 0.0866], [-0.1, 0.24, 0.09], 0.026, 6, true);
                    mesh.tube('metalDark', [-0.05, 0.22, 0.07], [-0.065, 0.22, 0.095], 0.004, 4);
                    mesh.tube('metalDark', [0, 0.14, 0.072], [0, 0.14, 0.076], 0.012, 8, true);
                    mesh.tube('rubber', [-0.12, 0.0, 0.08], [-0.1, -0.06, 0.09], 0.003, 3);
                },
                true,
            );
        },
    },
} satisfies Record<string, DecorSpec>;

const decor = { ...ownKinds, ...moreHangings } satisfies Record<string, DecorSpec>;

/** Every kind of hanging. */
export const wallDecorKinds = typedKeys(decor);

/** What can hang on a wall besides panels and windows: boards, clocks, mirrors, hooks, signs, trophies. */
export type WallDecor = keyof typeof decor;

const specOf = (kind: WallDecor): DecorSpec => decor[kind];

const hump = (mesh: ChunkContext['mesh'], material: MaterialKey, at: Vec3, radii: Vec3): void =>
    mesh.ellipsoid(material, at, radii, [0, 1, 0], 0, 8);

/** Quarter turns that bring a prop's front (+z) round to face `normal`. */
const turnsFacing = ([nx, , nz]: Vec3): QuarterTurns =>
    Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? 1 : 3) : nz >= 0 ? 0 : 2;

/**
 * A hanging planned for a wall: its kind and size, its middle `along` the wall, its foot's height above the floor,
 * and `tilt`, how far it hangs askew in radians.
 */
export type Hanging = { kind: WallDecor; width: number; height: number; foot: number; along: number; tilt: number };

/**
 * A hanging of `kind` at a size and height of its kind, its middle `along` the wall, hung straight; lower than
 * its kind likes where the `ceiling` is low.
 */
export const hangingOf = (random: SeededRandom, kind: WallDecor, along: number, ceiling: number): Hanging => {
    const spec = specOf(kind);
    const width = random.range(...spec.width);
    const height = spec.height === 'width' ? width : random.range(...spec.height);
    const foot = Math.min(random.range(...spec.foot), ceiling - height - 0.3);
    return { kind, width, height, foot, along, tilt: 0 };
};

/** Whether `kind` is small enough to hang among others in a cluster or either side of something. */
export const isSmallDecor = (kind: WallDecor): boolean => {
    const spec = specOf(kind);
    return spec.width[1] <= 0.6 && (spec.height === 'width' || spec.height[1] <= 0.6);
};

/** Whether `kind` hangs from a nail, so it may hang askew; a thing screwed to the wall never does. */
export const swingsOnNail = (kind: WallDecor): boolean => !specOf(kind).fixed;

/** Whether `kind` may stand on the floor leaning against the wall instead (see {@link leanWallDecor}). */
export const leansAgainstWall = (kind: WallDecor): boolean => specOf(kind).leans === true;

/** How wide `kind` comes, narrowest to widest. */
export const widthsOf = (kind: WallDecor): Vec2 => specOf(kind).width;

/** The stretch of wall a hanging takes, with a hand's breadth round it: along the wall, and up it. */
export const coverOf = (hanging: Hanging): { along: Vec2; heights: Vec2 } => {
    const swing = Math.abs(Math.sin(hanging.tilt)) * Math.max(hanging.width, hanging.height) * 0.5;
    const [half, rise] = [hanging.width / 2 + swing + 0.05, swing + 0.1];
    return {
        along: [hanging.along - half, hanging.along + half],
        heights: [hanging.foot - rise, hanging.foot + hanging.height + rise],
    };
};

/** Whether `hanging` fits on the edge wall at `side`: off the floor, under the ceiling, clear of all hung there. */
export const fitsOnWall = (context: ChunkContext, side: Side, hanging: Hanging): boolean => {
    if (hanging.foot < 0.25 || hanging.foot + hanging.height > context.ceilingHeight - 0.25) return false;

    const { along, heights } = coverOf(hanging);
    return along[0] > 0.3 && along[1] < context.size - 0.3 && context.isWallFree(side, along, heights);
};

/**
 * Hangs `hanging` on the inner face of the edge wall at `side`, turned `tilt` about its middle; none where
 * something already hangs there. Returns whether it went up. Draws its own colours and details from `random`.
 */
export const hangWallDecor = (context: ChunkContext, random: SeededRandom, side: Side, hanging: Hanging): boolean => {
    if (!fitsOnWall(context, side, hanging)) return false;
    const { along, heights } = coverOf(hanging);
    context.mountOnWall(side, along, heights);

    const spec = specOf(hanging.kind);
    const [x, , z] = wallFacePoint(side, hanging.along, 0, 0.004);
    const middle = hanging.foot + hanging.height / 2;
    const roll = spec.fixed ? 0 : hanging.tilt;
    context.withFrame(
        { position: [x, z], turns: turnsFacing(wallFaceNormal(side)), elevation: middle, pose: { roll } },
        () =>
            context.mesh.withFrame(
                { position: [0, 0], turns: 0 },
                () => spec.draw(context, random, hanging.width, hanging.height),
                -hanging.height / 2,
            ),
    );
    return true;
};

/**
 * Stands `hanging` on the floor at the foot of the edge wall at `side`, leaning back against it, as a mirror
 * or a picture put down and never hung. Its foot is ignored. Returns whether there was floor for it.
 */
export const leanWallDecor = (context: ChunkContext, random: SeededRandom, side: Side, hanging: Hanging): boolean => {
    const lean = random.range(0.1, 0.22);
    const out = Math.sin(lean) * hanging.height + 0.01;
    const [ax, , az] = wallFacePoint(side, hanging.along - hanging.width / 2, 0, 0);
    const [bx, , bz] = wallFacePoint(side, hanging.along + hanging.width / 2, 0, out + 0.08);
    const floor = { x0: Math.min(ax, bx), z0: Math.min(az, bz), x1: Math.max(ax, bx), z1: Math.max(az, bz) };
    const upright = Math.cos(lean) * hanging.height;
    if (upright > context.ceilingHeight - 0.2 || !context.isClear(floor) || !context.clearOfStairs(floor)) return false;
    const along: Vec2 = [hanging.along - hanging.width / 2 - 0.05, hanging.along + hanging.width / 2 + 0.05];
    if (!context.isWallFree(side, along, [0, upright + 0.1]) || !context.placement.claim(floor, { borderMargin: 0 }))
        return false;
    context.mountOnWall(side, along, [0, upright + 0.1]);

    const [x, , z] = wallFacePoint(side, hanging.along, 0, out);
    context.withFrame(
        { position: [x, z], turns: turnsFacing(wallFaceNormal(side)), elevation: 0, pose: { pitch: -lean } },
        () => specOf(hanging.kind).draw(context, random, hanging.width, hanging.height),
    );
    return true;
};
