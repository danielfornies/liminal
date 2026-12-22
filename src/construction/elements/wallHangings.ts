import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import {
    arc,
    type DecorSpec,
    disc,
    field,
    framed,
    hands,
    paperWhites,
    picture,
    pictures,
    plate,
    woods,
    writing,
} from './hangingParts';
import { wayAlong } from './wayOn';

/** A head in profile, facing +x, across −0.5 to 0.5 and up from 0 to 1: the sitter of a silhouette. */
const profile: readonly Vec2[] = [
    [-0.3, 0],
    [0.32, 0],
    [0.22, 0.12],
    [0.14, 0.22],
    [0.12, 0.3],
    [0.16, 0.36],
    [0.2, 0.42],
    [0.26, 0.46],
    [0.24, 0.5],
    [0.3, 0.56],
    [0.26, 0.6],
    [0.34, 0.66],
    [0.26, 0.7],
    [0.24, 0.8],
    [0.14, 0.92],
    [0, 0.98],
    [-0.16, 0.96],
    [-0.28, 0.86],
    [-0.32, 0.72],
    [-0.26, 0.56],
    [-0.18, 0.44],
    [-0.16, 0.3],
    [-0.24, 0.2],
    [-0.34, 0.1],
];

/** A point `distance` from `[x, y]` along the direction `angle` (radians, from +y towards −x). */
const along = ([x, y]: Vec2, angle: number, distance: number, depth: number): Vec3 => [
    x - Math.sin(angle) * distance,
    y + Math.cos(angle) * distance,
    depth,
];

/** Hangings of the baths, the works, the halls and the grand rooms, besides those in `wallDecor.ts`. */
export const moreHangings = {
    tapestry: {
        width: [1.0, 2.2],
        height: [1.2, 2.2],
        foot: [0.3, 0.9],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const cloth = random.pick([
                'grandTapestry',
                'grandTapestryBlue',
                'amberCloth',
                'amberClothIndigo',
                'kilim',
                'kilimTeal',
                'persianRug',
            ] as const);
            const rod = random.pick(['brass', 'gold', 'metalDark', 'ebony', 'bronzeBright'] as const);
            const [top, columns, folds] = [height - 0.07, 12, random.integer(3, 6)];
            const phase = random.range(0, Math.PI * 2);
            const depthAt = (t: number) => 0.035 + Math.sin(t * folds * Math.PI * 2 + phase) * 0.012;
            const normalAt = (t: number): Vec3 => {
                const slope = (Math.cos(t * folds * Math.PI * 2 + phase) * 0.012 * folds * Math.PI * 2) / width;
                const length = Math.hypot(slope, 1);
                return [-slope / length, 0, 1 / length];
            };
            for (let column = 0; column < columns; column++) {
                const [t0, t1] = [column / columns, (column + 1) / columns];
                const [x0, x1] = [-width / 2 + t0 * width, -width / 2 + t1 * width];
                mesh.smoothQuad(
                    cloth,
                    [
                        [x0, 0.05, depthAt(t0)],
                        [x1, 0.05, depthAt(t1)],
                        [x1, top, depthAt(t1)],
                        [x0, top, depthAt(t0)],
                    ],
                    [normalAt(t0), normalAt(t1), normalAt(t1), normalAt(t0)],
                    [
                        [t0, 0],
                        [t1, 0],
                        [t1, 1],
                        [t0, 1],
                    ],
                );
            }
            mesh.box('linen', [-width / 2, 0, 0.022], [width / 2, 0.05, 0.03]);
            mesh.tube(
                rod,
                [-width / 2 - 0.02, height - 0.035, 0.05],
                [width / 2 + 0.02, height - 0.035, 0.05],
                0.015,
                6,
                true,
            );
            for (const x of [-width / 2 - 0.02, width / 2 + 0.02])
                mesh.sphere(rod, [x, height - 0.035, 0.05], 0.025, 6);
            for (const x of [-width / 2 + 0.06, width / 2 - 0.06])
                mesh.box(rod, [x - 0.012, height - 0.05, 0], [x + 0.012, height - 0.02, 0.05]);
        },
    },
    barometer: {
        width: [0.22, 0.3],
        height: [0.8, 1.0],
        foot: [1.1, 1.4],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const radius = width / 2;
            const neck = radius * 0.45;
            const crown = height - neck * 1.2;
            const outline: Vec2[] = [
                ...arc([0, radius], [radius, radius], Math.PI / 2 + 0.45, Math.PI * 2.5 - 0.45, 14),
                ...arc([0, crown], [neck, neck * 1.2], 0, Math.PI, 6),
            ];
            plate(context, random.pick(woods), outline, [0, 0.03]);
            disc(context, 'enamelCream', [0, radius], radius * 0.72, [0.03, 0.034]);
            mesh.torus(random.pick(['brass', 'gold', 'pewter'] as const), [0, radius, 0.034], radius * 0.74, 0.007, {
                axis: 'z',
            });
            const needle = random.range(-1.2, 1.2);
            mesh.tube('inkBlack', [0, radius, 0.036], along([0, radius], needle, radius * 0.62, 0.036), 0.003, 3);
            mesh.box('glass', [-0.012, radius * 2 + 0.05, 0.03], [0.012, crown - neck * 1.6, 0.04]);
            mesh.box(
                'plasticRed',
                [-0.003, radius * 2 + 0.06, 0.04],
                [0.003, radius * 2 + 0.06 + random.range(0.3, 0.9) * (crown - neck * 1.6 - radius * 2 - 0.08), 0.042],
            );
            disc(context, 'enamelCream', [0, crown], neck * 0.75, [0.03, 0.033], 10);
        },
    },
    wreath: {
        width: [0.4, 0.6],
        height: 'width',
        foot: [1.3, 1.7],
        draw: (context, random, width) => {
            const { mesh } = context;
            const radius = width / 2;
            const ring = radius * 0.68;
            const greens = ['foliageDark', 'fern', 'leaf', 'foliageOlive'] as const;
            mesh.torus(random.pick(greens), [0, radius, 0.06], ring, radius * 0.2, { axis: 'z' });
            const leaves = random.integer(9, 14);
            for (let leaf = 0; leaf < leaves; leaf++) {
                const angle = (leaf / leaves) * Math.PI * 2 + random.range(-0.15, 0.15);
                const reach = ring + random.range(-radius * 0.12, radius * 0.12);
                mesh.ellipsoid(
                    random.pick(greens),
                    [Math.cos(angle) * reach, radius + Math.sin(angle) * reach, 0.085],
                    [radius * 0.16, radius * 0.07, radius * 0.06],
                    [-Math.sin(angle), Math.cos(angle), 0],
                    random.range(0, 3),
                    5,
                );
            }
            for (let berry = 0; berry < random.integer(3, 8); berry++) {
                const angle = random.range(0, Math.PI * 2);
                mesh.sphere('fruitRed', [Math.cos(angle) * ring, radius + Math.sin(angle) * ring, 0.11], 0.012, 4);
            }
            const ribbon = random.pick(['feltRed', 'lacquerRed', 'gold', 'plumVelvet', 'tartan'] as const);
            for (const side of [-1, 1]) {
                mesh.ellipsoid(
                    ribbon,
                    [side * 0.045, radius + ring, 0.11],
                    [0.045, 0.028, 0.014],
                    [side, 0.4, 0],
                    0,
                    6,
                );
                mesh.orientedBox(
                    ribbon,
                    [side * 0.03, radius + ring - 0.09, 0.105],
                    [0.025, 0.16, 0.004],
                    [0, 0, side * 0.25],
                );
            }
        },
    },
    plaque: {
        width: [0.3, 0.6],
        height: [0.2, 0.4],
        foot: [1.3, 1.7],
        fixed: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const metal = random.pick([
                'bronze',
                'brass',
                'verdigris',
                'pewter',
                'marbleBlack',
                'grandCopper',
            ] as const);
            const ink: MaterialKey = metal === 'marbleBlack' ? 'gold' : metal;
            mesh.box(metal, [-width / 2, 0, 0], [width / 2, height, 0.012]);
            framed(context, metal, width, height, 0.02, 0.018);
            const emblem = random.chance(0.5);
            if (emblem) disc(context, ink, [0, height * 0.76], height * 0.1, [0.012, 0.02], 12);
            writing(
                context,
                random,
                ink,
                [-width / 2 + 0.05, width / 2 - 0.05],
                [0.05, height * (emblem ? 0.6 : 0.8)],
                0.012,
            );
            for (const x of [-width / 2 + 0.03, width / 2 - 0.03])
                for (const y of [0.03, height - 0.03]) mesh.sphere('chrome', [x, y, 0.014], 0.007, 4);
        },
    },
    keyBoard: {
        width: [0.5, 0.9],
        height: [0.5, 0.8],
        foot: [1.2, 1.5],
        fixed: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            mesh.box(random.pick(woods), [-width / 2, 0, 0], [width / 2, height, 0.02]);
            mesh.box('brass', [-0.12, height - 0.05, 0.02], [0.12, height - 0.02, 0.023]);
            const columns = clamp(Math.floor((width - 0.1) / 0.11), 3, 6);
            const rows = clamp(Math.floor((height - 0.12) / 0.16), 2, 4);
            const tags = ['plasticRed', 'plasticWhite', 'fairBlue', 'plasticYellow', 'bronze'] as const;
            for (let row = 0; row < rows; row++)
                for (let column = 0; column < columns; column++) {
                    const x = -width / 2 + 0.05 + (column + 0.5) * ((width - 0.1) / columns);
                    const y = height - 0.1 - row * ((height - 0.12) / rows);
                    mesh.box('brass', [x - 0.015, y + 0.02, 0.02], [x + 0.015, y + 0.035, 0.023]);
                    mesh.tube('brass', [x, y, 0.02], [x, y + 0.005, 0.05], 0.004, 3);
                    // A room whose key is gone is taken, or someone never gave it back.
                    if (!random.chance(0.65)) continue;
                    const swing = random.range(-0.08, 0.08);
                    mesh.orientedBox('brass', [x, y - 0.035, 0.045], [0.012, 0.06, 0.003], [0, 0, swing]);
                    mesh.orientedBox(
                        random.pick(tags),
                        [x + swing * 0.1, y - 0.095, 0.045],
                        [0.03, 0.055, 0.006],
                        [0, 0, swing],
                    );
                }
        },
    },
    photo: {
        width: [0.15, 0.35],
        height: [0.18, 0.4],
        foot: [1.2, 1.8],
        leans: true,
        draw: (context, random, width, height) => {
            const border = random.range(0.015, 0.03);
            framed(
                context,
                random.pick([...woods, 'gold', 'chrome', 'plasticWhite', 'inkBlack'] as const),
                width,
                height,
                0.02,
                border,
            );
            const mount = random.chance(0.35) ? Math.min(width, height) * 0.12 : 0;
            if (mount) field(context, 'parchment', width, height, border, 0.01);
            const inset = border + mount;
            picture(
                context,
                random.pick(pictures),
                [-width / 2 + inset, inset, 0.012],
                [width / 2 - inset, height - inset],
            );
        },
    },
    silhouette: {
        width: [0.16, 0.26],
        height: [0.2, 0.32],
        foot: [1.3, 1.8],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            mesh.ellipsoid(
                random.pick(['gold', 'ebony', 'pewter', 'walnut'] as const),
                [0, height / 2, 0],
                [width / 2, height / 2, 0.015],
                [0, 1, 0],
                0,
                12,
            );
            mesh.ellipsoid(
                random.pick(['enamelCream', 'parchment'] as const),
                [0, height / 2, 0.006],
                [width * 0.4, height * 0.41, 0.012],
                [0, 1, 0],
                0,
                12,
            );
            const facing = random.chance(0.5) ? 1 : -1;
            const [across, tall] = [width * 0.55, height * 0.62];
            plate(
                context,
                'inkBlack',
                profile.map(([x, y]): Vec2 => [x * across * facing, height * 0.14 + y * tall]),
                [0.018, 0.021],
            );
        },
    },
    crossedSwords: {
        width: [0.8, 1.1],
        height: 'width',
        foot: [1.6, 2.0],
        fixed: true,
        draw: (context, random, width) => {
            const { mesh } = context;
            const middle: Vec2 = [0, width / 2];
            const length = width * 0.95;
            const hilt = random.pick(['brass', 'gold', 'metalDark', 'bronzeBright'] as const);
            for (const angle of [Math.PI / 4, -Math.PI / 4]) {
                mesh.orientedBox(
                    'chrome',
                    along(middle, angle, length * 0.12, 0.02),
                    [0.03, length * 0.72, 0.006],
                    [0, 0, angle],
                );
                mesh.orientedBox(hilt, along(middle, angle, -length * 0.25, 0.02), [0.15, 0.02, 0.02], [0, 0, angle]);
                mesh.orientedBox(
                    random.pick(['grandLeather', 'teak', 'ebony'] as const),
                    along(middle, angle, -length * 0.33, 0.02),
                    [0.025, 0.12, 0.025],
                    [0, 0, angle],
                );
                mesh.sphere(hilt, along(middle, angle, -length * 0.4, 0.02), 0.022, 6);
            }
            const [across, tall] = [width * 0.42, width * 0.52];
            const top = middle[1] + tall / 2;
            const shield: Vec2[] = [
                [-across / 2, top],
                [across / 2, top],
                [across / 2, top - tall * 0.4],
                [across * 0.4, top - tall * 0.65],
                [across * 0.22, top - tall * 0.86],
                [0, top - tall],
                [-across * 0.22, top - tall * 0.86],
                [-across * 0.4, top - tall * 0.65],
                [-across / 2, top - tall * 0.4],
            ];
            const heraldry = random.pick(['lacquerRed', 'fairBlue', 'enamelGreen', 'ebony', 'plumVelvet'] as const);
            plate(context, heraldry, shield, [0.03, 0.06]);
            mesh.box(hilt, [-across / 2, top - tall * 0.28, 0.06], [across / 2, top - tall * 0.18, 0.066]);
            mesh.sphere(hilt, [0, top - tall * 0.5, 0.06], 0.035, 8);
        },
    },
    lifebuoy: {
        width: [0.55, 0.75],
        height: 'width',
        foot: [1.2, 1.6],
        draw: (context, random, width) => {
            const { mesh } = context;
            const radius = width / 2;
            const [ring, tube] = [radius * 0.72, radius * 0.25];
            const center: Vec3 = [0, radius, tube + 0.01];
            mesh.torus(random.pick(['toyWhite', 'plasticWhite'] as const), center, ring, tube, { axis: 'z' });
            const band = random.pick(['toyRed', 'plasticRed', 'plasticYellow'] as const);
            for (let quarter = 0; quarter < 4; quarter++)
                mesh.torus(band, center, ring, tube * 1.04, {
                    axis: 'z',
                    arc: Math.PI / 5,
                    turn: quarter * (Math.PI / 2) + Math.PI / 4 - Math.PI / 10,
                });
            mesh.torus('rope', center, ring + tube * 0.92, 0.008, { axis: 'z' });
            mesh.tube(
                'metalDark',
                [0, radius + ring + tube - 0.03, 0],
                [0, radius + ring + tube - 0.03, 0.07],
                0.01,
                5,
                true,
            );
        },
    },
    rulesBoard: {
        width: [0.6, 1.0],
        height: [0.8, 1.3],
        foot: [0.9, 1.3],
        fixed: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const [ground, ink] = random.pick([
                ['plasticWhite', 'inkBlack'],
                ['enamelCream', 'inkBlack'],
                ['fairBlue', 'plasticWhite'],
                ['enamelGreen', 'plasticWhite'],
            ] as const);
            mesh.box(ground, [-width / 2, 0, 0], [width / 2, height, 0.015]);
            const band = random.pick(['fairRed', 'fairBlue', 'inkBlack', 'enamelGreen'] as const);
            mesh.box(band, [-width / 2, height - 0.13, 0.015], [width / 2, height - 0.02, 0.017]);
            writing(
                context,
                random,
                'plasticWhite',
                [-width * 0.3, width * 0.3],
                [height - 0.11, height - 0.06],
                0.017,
                0.045,
            );
            const rows = Math.min(8, Math.floor((height - 0.22) / 0.11));
            for (let row = 0; row < rows; row++) {
                const y = height - 0.22 - row * 0.11;
                const icon: Vec3 = [-width / 2 + 0.07, y, 0.02];
                if (random.chance(0.6)) {
                    mesh.torus('plasticRed', icon, 0.035, 0.005, { axis: 'z' });
                    mesh.orientedBox('plasticRed', icon, [0.006, 0.07, 0.003], [0, 0, Math.PI / 4]);
                }
                mesh.box(ink, [icon[0] - 0.008, y - 0.022, 0.016], [icon[0] + 0.008, y + 0.012, 0.018]);
                mesh.sphere(ink, [icon[0], y + 0.02, 0.017], 0.009, 4);
                writing(context, random, ink, [-width / 2 + 0.13, width / 2 - 0.05], [y - 0.03, y + 0.02], 0.015, 0.03);
            }
            for (const x of [-width / 2 + 0.025, width / 2 - 0.025])
                for (const y of [0.025, height - 0.025]) mesh.sphere('chrome', [x, y, 0.017], 0.007, 4);
        },
    },
    exitSign: {
        width: [0.32, 0.42],
        height: [0.14, 0.18],
        foot: [2.05, 2.4],
        fixed: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            mesh.box('plasticWhite', [-width / 2, 0, 0], [width / 2, height, 0.05]);
            mesh.box('signalGreen', [-width / 2 + 0.012, 0.012, 0.05], [width / 2 - 0.012, height - 0.012, 0.052]);
            const either = random.chance(0.5) ? 1 : -1;
            const way = wayAlong(context, [0, 0, 0], [1, 0, 0]);
            const facing = way ?? either;
            const [x, size, base] = [-facing * width * 0.22, height * 0.6, height * 0.18];
            const at = (dx: number, dy: number): Vec3 => [x + dx * facing * size, base + dy * size, 0.054];
            mesh.sphere('plasticWhite', at(0.12, 0.92), size * 0.1, 5);
            const [shoulder, hip] = [at(0.04, 0.72), at(-0.06, 0.4)];
            mesh.tube('plasticWhite', shoulder, hip, size * 0.06, 4);
            for (const foot of [at(0.25, 0), at(-0.3, 0.1)]) mesh.tube('plasticWhite', hip, foot, size * 0.045, 3);
            for (const hand of [at(0.3, 0.55), at(-0.28, 0.75)])
                mesh.tube('plasticWhite', shoulder, hand, size * 0.04, 3);
            if (!way) return;

            const arrow = facing * width * 0.12;
            mesh.box(
                'plasticWhite',
                [Math.min(arrow, arrow + facing * 0.08), height / 2 - 0.008, 0.053],
                [Math.max(arrow, arrow + facing * 0.08), height / 2 + 0.008, 0.054],
            );
            mesh.triangle(
                'plasticWhite',
                [
                    [arrow + facing * 0.08, height / 2 - 0.025, 0.054],
                    [arrow + facing * 0.08, height / 2 + 0.025, 0.054],
                    [arrow + facing * 0.12, height / 2, 0.054],
                ],
                [0, 0, 1],
            );
        },
    },
    gauges: {
        width: [0.5, 1.0],
        height: [0.35, 0.6],
        foot: [1.2, 1.7],
        fixed: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const pipe = random.pick(['copper', 'metalPaint', 'enamelGreen', 'metalDark', 'grandCopper'] as const);
            mesh.tube(pipe, [-width / 2, 0.06, 0.06], [width / 2, 0.06, 0.06], 0.025, 8);
            for (const x of [-width / 2 + 0.08, width / 2 - 0.08])
                mesh.box('metalDark', [x - 0.02, 0.02, 0], [x + 0.02, 0.1, 0.035]);
            const risers = random.integer(1, 3);
            for (let riser = 0; riser < risers; riser++) {
                const x = -width / 2 + ((riser + 0.5) / (risers + 0.6)) * width;
                const radius = random.range(0.05, 0.08);
                const top = random.range(height * 0.5, height - radius * 2);
                mesh.tube(pipe, [x, 0.06, 0.06], [x, top, 0.06], 0.02, 6);
                disc(context, 'chrome', [x, top + radius], radius, [0.04, 0.085], 12);
                disc(context, 'plasticWhite', [x, top + radius], radius * 0.85, [0.085, 0.087], 12);
                const reading = random.range(-2.2, 2.2);
                mesh.tube(
                    'plasticRed',
                    [x, top + radius, 0.089],
                    along([x, top + radius], reading, radius * 0.7, 0.089),
                    0.003,
                    3,
                );
            }
            const valve = width / 2 - 0.12;
            mesh.tube('metalDark', [valve, 0.06, 0.06], [valve, 0.06, 0.13], 0.012, 5);
            mesh.torus('lacquerRed', [valve, 0.06, 0.13], 0.05, 0.008, { axis: 'z' });
            for (const angle of [0, Math.PI / 2])
                mesh.orientedBox('lacquerRed', [valve, 0.06, 0.13], [0.1, 0.008, 0.008], [0, 0, angle]);
        },
    },
    firstAid: {
        width: [0.28, 0.4],
        height: [0.28, 0.4],
        foot: [1.3, 1.6],
        fixed: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const [body, cross] = random.pick([
                ['plasticWhite', 'enamelGreen'],
                ['enamelGreen', 'plasticWhite'],
                ['plasticWhite', 'plasticRed'],
                ['kitchenGreen', 'plasticWhite'],
            ] as const);
            mesh.box(body, [-width / 2, 0, 0], [width / 2, height, 0.12]);
            mesh.box(
                'chrome',
                [width / 2 - 0.04, height / 2 - 0.03, 0.12],
                [width / 2 - 0.025, height / 2 + 0.03, 0.135],
            );
            const [size, bar] = [Math.min(width, height) * 0.5, Math.min(width, height) * 0.15];
            mesh.box(cross, [-bar / 2, height / 2 - size / 2, 0.12], [bar / 2, height / 2 + size / 2, 0.122]);
            mesh.box(cross, [-size / 2, height / 2 - bar / 2, 0.12], [size / 2, height / 2 + bar / 2, 0.122]);
        },
    },
    hoseReel: {
        width: [0.55, 0.7],
        height: 'width',
        foot: [0.9, 1.2],
        fixed: true,
        draw: (context, random, width) => {
            const { mesh } = context;
            const radius = width / 2;
            const red = random.pick(['lacquerRed', 'plasticRed', 'fairRed'] as const);
            const hose = random.pick(['plasticRed', 'rubber', 'fairRed'] as const);
            disc(context, red, [0, radius], radius * 0.95, [0, 0.02]);
            mesh.tube('metalDark', [0, radius, 0.02], [0, radius, 0.2], 0.05, 8, true);
            for (let coil = 0; coil < 3; coil++)
                mesh.torus(hose, [0, radius, 0.05 + coil * 0.04], radius * (0.6 + (coil % 2) * 0.03), 0.02, {
                    axis: 'z',
                });
            mesh.torus(red, [0, radius, 0.17], radius * 0.8, 0.012, { axis: 'z' });
            mesh.tube(hose, [radius * 0.6, radius * 0.7, 0.17], [radius * 0.55, 0.08, 0.2], 0.02, 5);
            mesh.tube('brass', [radius * 0.55, 0.08, 0.2], [radius * 0.55, 0, 0.2], 0.016, 6, true);
            mesh.torus('lacquerRed', [-radius * 0.72, radius * 1.72, 0.06], 0.04, 0.007, { axis: 'z' });
        },
    },
    towelRail: {
        width: [0.5, 0.9],
        height: [0.45, 0.7],
        foot: [0.9, 1.2],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const metal = random.pick(['chrome', 'brass', 'pewter', 'metalDark'] as const);
            const rails = random.chance(0.5) ? [height * 0.88, height * 0.42] : [height * 0.88];
            for (const x of [-width / 2 + 0.03, width / 2 - 0.03]) {
                mesh.tube(metal, [x, rails[0], 0], [x, rails[0], 0.08], 0.012, 5);
                if (rails.length > 1) mesh.tube(metal, [x, rails[1], 0.08], [x, rails[0], 0.08], 0.012, 5);
            }
            rails.forEach((y, index) => {
                mesh.tube(metal, [-width / 2 + 0.03, y, 0.08], [width / 2 - 0.03, y, 0.08], 0.012, 6);
                if (!random.chance(0.75)) return;
                const towel = random.pick(['linen', 'ticking', 'tickingRed', 'plasticWhite', 'chintzBlue'] as const);
                const across = random.range(0.25, width * 0.8);
                const x = random.range(-width / 2 + across / 2 + 0.04, width / 2 - across / 2 - 0.04);
                const room = index === 0 && rails.length > 1 ? rails[0] - rails[1] - 0.06 : y;
                const drop = random.range(0.2, Math.max(0.21, Math.min(0.5, room)));
                mesh.box(towel, [x - across / 2, y - drop, 0.093], [x + across / 2, y + 0.01, 0.108]);
                mesh.box(towel, [x - across / 2, y - drop * 0.8, 0.052], [x + across / 2, y + 0.01, 0.067]);
                mesh.tube(towel, [x - across / 2, y + 0.004, 0.08], [x + across / 2, y + 0.004, 0.08], 0.026, 6, true);
            });
        },
    },
    thermometer: {
        width: [0.12, 0.18],
        height: [0.35, 0.5],
        foot: [1.5, 1.9],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            mesh.roundedBox(
                random.pick(['saunaWood', 'pineWood', 'birch', 'teak'] as const),
                [-width / 2, 0, 0],
                [width / 2, height, 0.02],
                0.02,
                1,
            );
            const dial: Vec2 = [0, height - width / 2];
            disc(context, 'brass', dial, width * 0.42, [0.02, 0.04], 12);
            disc(context, 'enamelCream', dial, width * 0.36, [0.04, 0.042], 12);
            mesh.tube(
                'inkBlack',
                [dial[0], dial[1], 0.044],
                along(dial, random.range(-2, 0.5), width * 0.3, 0.044),
                0.002,
                3,
            );
            const tubeTop = height - width - 0.02;
            mesh.box('glass', [-0.008, 0.05, 0.02], [0.008, tubeTop, 0.032]);
            mesh.box(
                'plasticRed',
                [-0.003, 0.05, 0.032],
                [0.003, 0.05 + random.range(0.5, 0.95) * (tubeTop - 0.07), 0.034],
            );
            mesh.sphere('plasticRed', [0, 0.05, 0.026], 0.012, 6);
            for (let tick = 0.1; tick < tubeTop - 0.02; tick += 0.04)
                mesh.box('inkBlack', [0.012, tick, 0.02], [0.03, tick + 0.004, 0.022]);
        },
    },
    wallPlanter: {
        width: [0.3, 0.55],
        height: [0.45, 0.85],
        foot: [1.2, 1.7],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const pot = random.pick([
                'terracotta',
                'plantPotWhite',
                'enamelCream',
                'metalDark',
                'copper',
                'celadon',
            ] as const);
            const greens = ['fern', 'leaf', 'foliageDark', 'foliageOlive'] as const;
            const radius = width * 0.32;
            const [potTop, potHeight] = [height - 0.14, Math.min(0.22, height * 0.35)];
            const potBottom = potTop - potHeight;
            // Its back pressed flat to the wall.
            const middle = radius * 0.9;
            mesh.cylinder(pot, [0, middle], radius * 0.78, [potBottom, potTop], {
                segments: 10,
                topRadius: radius,
            });
            mesh.disc('peat', [0, middle], [radius * 0.94, radius * 0.94], potTop - 0.015);
            mesh.box('metalDark', [-0.02, potBottom - 0.04, 0], [0.02, potBottom + 0.02, radius * 0.9]);
            for (let tuft = 0; tuft < random.integer(3, 4); tuft++)
                mesh.ellipsoid(
                    random.pick(greens),
                    [random.range(-radius, radius), potTop + random.range(0.02, 0.07), middle],
                    [random.range(0.07, 0.11), random.range(0.05, 0.08), 0.07],
                    [0, 1, 0],
                    random.range(0, 3),
                    6,
                );
            const strands = random.integer(2, 4);
            for (let strand = 0; strand < strands; strand++) {
                const start: Vec3 = [random.range(-radius, radius), potTop, middle + radius * random.range(0.3, 0.9)];
                const length = random.range(0.1, Math.max(0.12, potTop - 0.02));
                const sway = random.range(0, Math.PI * 2);
                const green = random.pick(greens);
                for (let drop = 0.04; drop < length; drop += 0.08)
                    mesh.ellipsoid(
                        green,
                        [start[0] + Math.sin(drop * 9 + sway) * 0.03, start[1] - drop, start[2] - drop * 0.15],
                        [0.03, 0.022, 0.012],
                        [Math.sin(drop * 9 + sway), 1, 0.4],
                        0,
                        5,
                    );
            }
        },
    },
    ventGrille: {
        width: [0.3, 0.7],
        height: [0.2, 0.45],
        foot: [0.25, 2.3],
        fixed: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const frame = random.pick(['plasticWhite', 'metalPaint', 'metalDark', 'brass', 'plasticBeige'] as const);
            framed(context, frame, width, height, 0.02, 0.025);
            mesh.box('darkPaint', [-width / 2 + 0.025, 0.025, 0], [width / 2 - 0.025, height - 0.025, 0.004]);
            const step = 0.035;
            const louvres = Math.floor((height - 0.05) / step);
            for (let louvre = 0; louvre < louvres; louvre++)
                mesh.orientedBox(
                    frame,
                    [0, 0.025 + (louvre + 0.5) * step, 0.012],
                    [width - 0.05, step * 0.9, 0.003],
                    [-0.7, 0, 0],
                );
        },
    },
    timeClock: {
        width: [0.75, 1.0],
        height: [0.55, 0.75],
        foot: [1.0, 1.3],
        fixed: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const body = random.pick(['enamelCream', 'metalPaint', 'enamelGreen', 'carSilver'] as const);
            const half = 0.14;
            mesh.roundedBox(body, [-half, height * 0.2, 0], [half, height, 0.18], 0.02, 1);
            const face: Vec2 = [0, height - 0.13];
            disc(context, 'plasticWhite', face, 0.09, [0.18, 0.183], 14);
            mesh.torus('chrome', [face[0], face[1], 0.183], 0.094, 0.006, { axis: 'z' });
            hands(context, random, face, 0.09, 0.185);
            mesh.box('inkBlack', [-0.05, height * 0.2 + 0.1, 0.18], [0.05, height * 0.2 + 0.115, 0.182]);
            for (const side of [-1, 1]) {
                const [near, far] = [side * (half + 0.04), side * (width / 2)];
                const [x0, x1] = [Math.min(near, far), Math.max(near, far)];
                mesh.box('metalDark', [x0, height * 0.1, 0], [x1, height * 0.85, 0.03]);
                const columns = Math.max(1, Math.floor((x1 - x0) / 0.09));
                for (let row = 0; row < 5; row++) {
                    const y = height * 0.12 + row * ((height * 0.7) / 5);
                    mesh.box('metalDark', [x0, y, 0.03], [x1, y + 0.01, 0.06]);
                    for (let column = 0; column < columns; column++) {
                        if (!random.chance(0.7)) continue;
                        const x = x0 + ((column + 0.5) * (x1 - x0)) / columns;
                        mesh.box(random.pick(paperWhites), [x - 0.035, y + 0.01, 0.04], [x + 0.035, y + 0.1, 0.043]);
                    }
                }
            }
        },
    },
    directory: {
        width: [0.8, 1.3],
        height: [0.9, 1.4],
        foot: [0.8, 1.1],
        fixed: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const frame = random.pick(['chrome', 'brass', 'teak', 'ebony', 'metalDark'] as const);
            framed(context, frame, width, height, 0.03, 0.04);
            field(
                context,
                random.pick(['fabricDark', 'feltGreen', 'inkBlack', 'grandVelvetBlue'] as const),
                width,
                height,
                0.04,
                0.01,
            );
            mesh.box(frame, [-width / 2 + 0.04, height - 0.13, 0.01], [width / 2 - 0.04, height - 0.04, 0.014]);
            writing(
                context,
                random,
                'inkBlack',
                [-width * 0.3, width * 0.3],
                [height - 0.11, height - 0.06],
                0.014,
                0.05,
            );
            for (let y = height - 0.19; y > 0.07; y -= 0.045) {
                // Now and then a line is gone, its letters taken down and never put back.
                if (random.chance(0.15)) continue;
                const name = random.range(0.15, width * 0.5);
                mesh.box('plasticWhite', [-width / 2 + 0.07, y, 0.01], [-width / 2 + 0.07 + name, y + 0.016, 0.012]);
                mesh.box('plasticWhite', [width / 2 - 0.12, y, 0.01], [width / 2 - 0.07, y + 0.016, 0.012]);
            }
        },
    },
    alarmBell: {
        width: [0.18, 0.26],
        height: 'width',
        foot: [2.0, 2.4],
        fixed: true,
        draw: (context, random, width) => {
            const { mesh } = context;
            const radius = width / 2;
            disc(context, 'metalDark', [0, radius], radius, [0, 0.015], 14);
            // A dome on its plate, its back sunk into it: the ellipsoid's own y points out of the wall.
            const dome = radius * 0.27;
            mesh.ellipsoid(
                random.pick(['lacquerRed', 'plasticRed'] as const),
                [0, radius, dome],
                [radius * 0.85, radius * 0.45, radius * 0.85],
                [0, 0, 1],
                0,
                12,
            );
            mesh.sphere('chrome', [0, radius, dome + radius * 0.45], 0.012, 5);
        },
    },
    callPoint: {
        width: [0.12, 0.14],
        height: 'width',
        foot: [1.3, 1.5],
        fixed: true,
        draw: (context, _random, width) => {
            const { mesh } = context;
            mesh.box('plasticRed', [-width / 2, 0, 0], [width / 2, width, 0.05]);
            mesh.box('plasticWhite', [-width * 0.32, width * 0.18, 0.05], [width * 0.32, width * 0.82, 0.052]);
            mesh.box('inkBlack', [-width * 0.08, width * 0.4, 0.052], [width * 0.08, width * 0.56, 0.053]);
        },
    },
    dartboard: {
        width: [0.42, 0.5],
        height: 'width',
        foot: [1.45, 1.55],
        draw: (context, random, width) => {
            const { mesh } = context;
            const radius = width / 2;
            const center: Vec2 = [0, radius];
            disc(context, 'inkBlack', center, radius, [0, 0.03], 20);
            const sector = (inner: number, outer: number, index: number, material: MaterialKey, depth: number) => {
                const [a0, a1] = [((index - 0.5) / 20) * Math.PI * 2, ((index + 0.5) / 20) * Math.PI * 2];
                const point = (reach: number, angle: number): Vec3 => [
                    center[0] + Math.cos(angle) * reach,
                    center[1] + Math.sin(angle) * reach,
                    depth,
                ];
                mesh.quad(
                    material,
                    [point(inner, a0), point(outer, a0), point(outer, a1), point(inner, a1)],
                    [0, 0, 1],
                );
            };
            for (let index = 0; index < 20; index++) {
                if (index % 2) sector(radius * 0.1, radius * 0.72, index, 'enamelCream', 0.031);
                const ring = index % 2 ? 'enamelGreen' : 'lacquerRed';
                sector(radius * 0.42, radius * 0.47, index, ring, 0.032);
                sector(radius * 0.68, radius * 0.73, index, ring, 0.032);
            }
            disc(context, 'enamelGreen', center, radius * 0.08, [0.03, 0.033], 10);
            disc(context, 'lacquerRed', center, radius * 0.035, [0.033, 0.034], 8);
            for (let dart = 0; dart < random.integer(0, 3); dart++) {
                const angle = random.range(0, Math.PI * 2);
                const reach = random.range(0, radius * 0.7);
                const [x, y] = [Math.cos(angle) * reach, radius + Math.sin(angle) * reach];
                mesh.tube('chrome', [x, y, 0.033], [x + 0.01, y + 0.01, 0.09], 0.003, 3);
                mesh.tube('brass', [x + 0.01, y + 0.01, 0.09], [x + 0.016, y + 0.016, 0.13], 0.005, 4);
                const flight = random.pick(['plasticRed', 'fairBlue', 'plasticYellow', 'leaf'] as const);
                mesh.orientedBox(flight, [x + 0.02, y + 0.02, 0.15], [0.03, 0.002, 0.04], [0, 0, 0]);
                mesh.orientedBox(flight, [x + 0.02, y + 0.02, 0.15], [0.002, 0.03, 0.04], [0, 0, 0]);
            }
        },
    },
    emptyFrame: {
        width: [0.4, 1.1],
        height: [0.5, 1.3],
        foot: [0.9, 1.4],
        leans: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const frame = random.pick(['gold', 'gold', 'ebony', 'walnut', 'mahogany', 'bronzeBright'] as const);
            const border = random.range(0.06, Math.min(0.12, width * 0.15));
            framed(context, frame, width, height, 0.05, border);
            mesh.withFrame(
                { position: [0, 0], turns: 0 },
                () => framed(context, frame, width - border * 2 + 0.04, height - border * 2 + 0.04, 0.035, 0.03),
                border - 0.02,
            );
            for (const x of [-width / 2 + border / 2, width / 2 - border / 2])
                for (const y of [border / 2, height - border / 2]) mesh.sphere(frame, [x, y, 0.055], border * 0.4, 6);
        },
    },
    childsDrawing: {
        width: [0.3, 0.42],
        height: [0.22, 0.3],
        foot: [0.85, 1.25],
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const x = (across: number) => across * width - width / 2;
            const y = (up: number) => up * height;
            mesh.box('plasticWhite', [-width / 2, 0, 0], [width / 2, height, 0.002]);
            // Tape at the top corners holds it to the wall.
            for (const corner of [-1, 1])
                mesh.orientedBox(
                    'plasticBeige',
                    [corner * (width / 2 - 0.012), height - 0.012, 0.003],
                    [0.05, 0.016, 0.001],
                    [0, 0, corner * 0.7],
                );
            // Grass along the bottom, a house under its roof, the sun in a corner, and the family beside them.
            mesh.box('leaf', [x(0.04), y(0.1), 0.0025], [x(0.96), y(0.13), 0.003]);
            const left = random.range(0.06, 0.14);
            const walls = random.pick(['plasticRed', 'plasticYellow', 'roomSetNavy'] as const);
            mesh.box(walls, [x(left), y(0.13), 0.0025], [x(left + 0.3), y(0.45), 0.003]);
            const roof: Vec2[] = [
                [x(left - 0.04), y(0.45)],
                [x(left + 0.34), y(0.45)],
                [x(left + 0.15), y(0.68)],
            ];
            plate(context, 'plasticRed', roof, [0.0025, 0.003]);
            mesh.box('inkBlack', [x(left + 0.11), y(0.13), 0.003], [x(left + 0.19), y(0.3), 0.0035]);
            disc(context, 'plasticYellow', [x(0.85), y(0.8)], height * 0.09, [0.0025, 0.003], 10);
            const people = random.integer(2, 4);
            for (let person = 0; person < people; person++) {
                const at = x(0.52 + person * 0.12);
                const tall = y(person < 2 ? 0.36 : 0.24);
                const ink = random.pick(['inkBlack', 'roomSetNavy', 'plasticRed'] as const);
                const [hip, shoulder] = [y(0.13) + tall * 0.35, y(0.13) + tall * 0.75];
                disc(context, ink, [at, y(0.13) + tall * 0.88], tall * 0.13, [0.003, 0.0035], 8);
                mesh.box(ink, [at - 0.0015, hip, 0.003], [at + 0.0015, shoulder, 0.0035]);
                mesh.box(
                    ink,
                    [at - tall * 0.25, shoulder - 0.004, 0.003],
                    [at + tall * 0.25, shoulder - 0.001, 0.0035],
                );
                for (const leg of [-1, 1])
                    mesh.orientedBox(
                        ink,
                        [at + leg * tall * 0.08, (y(0.13) + hip) / 2, 0.00325],
                        [0.003, hip - y(0.13), 0.0005],
                        [0, 0, leg * 0.35],
                    );
            }
        },
    },
    childHeights: {
        width: [0.24, 0.32],
        height: [0.9, 1.2],
        foot: [0.4, 0.55],
        fixed: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            // A line in pencil each year, a little higher than the last, and a scrawl of a name and an age beside it.
            let up = random.range(0, 0.08);
            while (up < height) {
                const length = random.range(0.1, 0.16);
                const start = -width / 2 + random.range(0, 0.03);
                mesh.box('inkBlack', [start, up, 0], [start + length, up + 0.0025, 0.0008]);
                mesh.box(
                    'inkBlack',
                    [start + length + 0.015, up + 0.004, 0],
                    [start + length + 0.015 + random.range(0.03, 0.07), up + 0.014, 0.0006],
                );
                up += random.range(0.06, 0.14);
            }
        },
    },
    coveredMirror: {
        width: [0.5, 0.75],
        height: [0.7, 1.05],
        foot: [0.95, 1.25],
        leans: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            const frame = random.pick(['gold', 'ebony', 'walnut', 'mahogany'] as const);
            const border = 0.05;
            framed(context, frame, width, height, 0.04, border);
            field(context, 'mirrorSilver', width, height, border, 0.01);
            // A black cloth thrown over it, as a house in mourning covers its mirrors, hanging uneven below.
            const cloth = random.pick(['fabricDark', 'inkBlack'] as const);
            mesh.box(cloth, [-width / 2 - 0.03, height - 0.02, 0], [width / 2 + 0.03, height + 0.02, 0.07]);
            const folds = 5;
            for (let fold = 0; fold < folds; fold++) {
                const [from, to] = [
                    -width / 2 - 0.03 + ((width + 0.06) * fold) / folds,
                    -width / 2 - 0.03 + ((width + 0.06) * (fold + 1)) / folds,
                ];
                const hem = height * random.range(0.08, 0.3);
                mesh.box(cloth, [from, hem, 0.045 + (fold % 2) * 0.012], [to, height, 0.058 + (fold % 2) * 0.012]);
            }
        },
    },
    tally: {
        width: [0.3, 0.6],
        height: [0.14, 0.3],
        foot: [0.5, 1.4],
        fixed: true,
        draw: (context, random, width, height) => {
            const { mesh } = context;
            // Days counted off, five at a time, scratched into the wall.
            const rows = Math.max(1, Math.floor(height / 0.12));
            for (let row = 0; row < rows; row++) {
                const top = height - row * 0.12;
                const groups =
                    row === rows - 1 ? random.integer(1, Math.floor(width / 0.08)) : Math.floor(width / 0.08);
                for (let group = 0; group < groups; group++) {
                    const left = -width / 2 + group * 0.08;
                    for (let mark = 0; mark < 4; mark++)
                        mesh.orientedBox(
                            'inkBlack',
                            [left + mark * 0.012, top - 0.045, 0.0004],
                            [0.0025, 0.09, 0.0008],
                            [0, 0, random.range(-0.08, 0.08)],
                        );
                    mesh.orientedBox(
                        'inkBlack',
                        [left + 0.018, top - 0.045, 0.0008],
                        [0.0025, 0.1, 0.0008],
                        [0, 0, -0.9],
                    );
                }
            }
        },
    },
} satisfies Record<string, DecorSpec>;
