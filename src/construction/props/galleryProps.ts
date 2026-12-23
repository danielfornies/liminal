import { paintingMaterials } from '../../materials/catalog/artMaterials';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { PaintingSubject } from '../../materials/textures/paintingTexture';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFacePoint } from '../edgeFrame';
import { raisedFrame, stud } from '../elements/fixings';
import { addPlainChair } from '../elements/surreal';

/** What a gallery keeps in its rooms besides its art: rope barriers, benches, labels, screens and the rest. */

/**
 * A rope hung between brass stanchions from `from` to `to`, a post at each end and every two metres between,
 * the rope sagging a little between them. It stops the knees, not the eye: a body steps round it.
 */
export const addStanchionRope = (context: ChunkContext, from: Vec2, to: Vec2): void =>
    context.withFrame({ position: from, turns: 0 }, () => {
        const { mesh } = context;
        const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
        const length = Math.hypot(dx, dz);
        const posts = Math.max(2, Math.ceil(length / 2) + 1);
        const rope = (posts: number, index: number): Vec3 => {
            const fraction = index / (posts - 1);
            return [dx * fraction, 0, dz * fraction];
        };
        for (let post = 0; post < posts; post++) {
            const [x, , z] = rope(posts, post);
            mesh.cylinder('brass', [x, z], 0.18, [0, 0.025], { segments: 14 });
            mesh.cylinder('brass', [x, z], 0.022, [0.025, 0.94], { segments: 8 });
            mesh.sphere('brass', [x, 0.97, z], 0.04, 8);
        }
        const pieces = 4;
        for (let post = 0; post < posts - 1; post++) {
            const [ax, , az] = rope(posts, post);
            const [bx, , bz] = rope(posts, post + 1);
            for (let piece = 0; piece < pieces; piece++) {
                const sag = (fraction: number) => 0.93 - Math.sin(fraction * Math.PI) * 0.1;
                const [f0, f1] = [piece / pieces, (piece + 1) / pieces];
                mesh.tube(
                    'velvet',
                    [ax + (bx - ax) * f0, sag(f0), az + (bz - az) * f0],
                    [ax + (bx - ax) * f1, sag(f1), az + (bz - az) * f1],
                    0.018,
                    6,
                );
            }
        }
        context.addSegmentCollider([0, 0], [dx, dz], 0.06, { top: 1 });
    });

/** The ways a gallery bench is made (see {@link addGalleryBench}). */
type GalleryBenchMake = 'slab' | 'leather' | 'block';

/**
 * A gallery bench `half` either side of its middle with its seat at `seat`: an oak slab on frames of black
 * flat bar, a cube of buttoned leather piped along its edges, or a plaster block over a shadow gap.
 */
const drawGalleryBench = ({ mesh }: ChunkContext, make: GalleryBenchMake, half: number, seat: number): void => {
    if (make === 'slab') {
        for (const sign of [-1, 1]) {
            const x = sign * (half - 0.2);
            for (const z of [-0.22, 0.22])
                mesh.box('metalDark', [x - 0.02, 0.012, z - 0.015], [x + 0.02, seat - 0.08, z + 0.015]);
            mesh.box('metalDark', [x - 0.02, 0, -0.25], [x + 0.02, 0.012, 0.25]);
            mesh.box('metalDark', [x - 0.02, seat - 0.08, -0.25], [x + 0.02, seat - 0.06, 0.25]);
        }
        mesh.roundedBox('galleryOak', [-half, seat - 0.06, -0.28], [half, seat, 0.28], 0.01, 1);
        return;
    }
    if (make === 'leather') {
        mesh.roundedBox('metalDark', [-half, 0, -0.3], [half, 0.06, 0.3], 0.01, 1);
        mesh.roundedBox('galleryBlack', [-half + 0.02, 0.06, -0.3], [half - 0.02, seat, 0.3], 0.05, 2);
        for (const z of [-0.3, 0.3])
            mesh.tube('galleryBlack', [-half + 0.06, seat - 0.02, z], [half - 0.06, seat - 0.02, z], 0.008, 5);
        const columns = Math.max(2, Math.round((half * 2 - 0.2) / 0.22));
        for (let column = 0; column < columns; column++)
            for (const z of [-0.14, 0, 0.14]) {
                const x = -half + 0.1 + ((column + (z === 0 ? 0.5 : 0)) / columns) * (half * 2 - 0.2);
                if (x > half - 0.1) continue;

                mesh.box(
                    'inkBlack',
                    [x - 0.008, seat - 0.002, z - 0.008],
                    [x + 0.008, seat + 0.002, z + 0.008],
                    ['bottom'],
                );
            }
        return;
    }
    mesh.roundedBox('metalDark', [-half + 0.03, 0, -0.29], [half - 0.03, 0.04, 0.29], 0.005, 1);
    mesh.roundedBox('galleryWhite', [-half, 0.04, -0.32], [half, seat, 0.32], 0.02, 1);
};

/**
 * A bench to sit before a picture, `length` along x and facing +z: a slab of pale oak on two blocks of
 * black steel, a cube of black leather, or a long low block of white plaster. It seats two.
 */
export const addGalleryBench = (context: ChunkContext, placement: PropPlacement, length = 2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const make = random.weighted({ slab: 3, leather: 2, block: 1.5 } satisfies Record<GalleryBenchMake, number>);
        const seat = 0.45;
        context.withDetail('gallery bench', () => drawGalleryBench(context, make, half, seat));
        context.addBoxCollider({ x0: -half, z0: -0.3, x1: half, z1: 0.3 });
        context.addSeat([-half / 2, seat, 0], { span: half / 2 - 0.3, backless: true });
        context.addSeat([half / 2, seat, 0], { span: half / 2 - 0.3, backless: true });
    });

/** A wooden chair left in the corner for the room's guard: a folded jacket over its back, a flask on the floor beside it. */
export const addGuardChair = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        addPlainChair(context, { position: [0, 0], turns: 0 }, 'galleryOak');
        if (random.chance(0.6)) mesh.roundedBox('fabricDark', [-0.2, 0.62, -0.25], [0.2, 0.86, -0.17], 0.05, 1);
        if (random.chance(0.5)) mesh.cylinder('metalDark', [0.4, 0.05], 0.04, [0, 0.2], { segments: 8 });
    });

/** What a wall label says, as small print: a bold title and a few lines under it. */
const printWallLabel = ({ mesh }: ChunkContext, side: Side, along: number, height: number): void => {
    const lines: Vec3[] = [
        [-0.085, 0.01, 0.036],
        [-0.085, 0.07, 0.014],
        [-0.085, 0.05, 0.001],
        [-0.085, 0.06, -0.012],
        [-0.085, -0.01, -0.025],
    ];
    lines.forEach(([start, end, up], line) => {
        const thick = line ? 0.004 : 0.009;
        mesh.box(
            'metalDark',
            wallFacePoint(side, along + start, height + up, 0.012),
            wallFacePoint(side, along + end, height + up + thick, 0.0135),
            [side],
        );
    });
};

/** A small white label on the edge wall at `side`, `along` metres along it, where a picture's name would be. Returns whether it went up. */
export const addWallLabel = (context: ChunkContext, side: Side, along: number, height = 1.15): boolean => {
    const span: Vec2 = [along - 0.1, along + 0.1];
    if (!context.mountOnWall(side, span, [height - 0.07, height + 0.07])) return false;

    context.mesh.box(
        'plasticWhite',
        wallFacePoint(side, span[0], height - 0.06, 0),
        wallFacePoint(side, span[1], height + 0.06, 0.012),
        [side],
    );
    context.withDetail(`label ${side} ${along.toFixed(2)}`, () => printWallLabel(context, side, along, height), true);
    return true;
};

/**
 * A mobile hung from the ceiling at `top`: a wire down to a bar, and from each end of the bar another wire to
 * a smaller bar with a disc of painted metal at its ends, `reach` metres across at the widest.
 */
export const addMobile = (context: ChunkContext, placement: PropPlacement, top: number, reach = 1.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const bottom = Math.max(2.4, top - random.range(1.6, 2.6));
        const colours = ['plasticRed', 'plasticYellow', 'plasticWhite', 'metalDark'] as const satisfies MaterialKey[];
        mesh.tube('metalDark', [0, top, 0], [0, bottom, 0], 0.004, 4);
        const bar = (centre: Vec3, half: number, turn: number, depth: number) => {
            const [dx, dz] = [Math.cos(turn) * half, Math.sin(turn) * half];
            mesh.tube(
                'metalDark',
                [centre[0] - dx, centre[1], centre[2] - dz],
                [centre[0] + dx, centre[1], centre[2] + dz],
                0.005,
                4,
            );
            for (const sign of [-1, 1]) {
                const end: Vec3 = [centre[0] + dx * sign, centre[1], centre[2] + dz * sign];
                if (depth === 0) {
                    mesh.tube('metalDark', end, [end[0], end[1] - 0.25, end[2]], 0.003, 4);
                    mesh.cylinder(
                        random.pick(colours),
                        [end[0], end[2]],
                        random.range(0.08, 0.16),
                        [end[1] - 0.27, end[1] - 0.25],
                        { segments: 12 },
                    );
                } else {
                    mesh.tube('metalDark', end, [end[0], end[1] - 0.3, end[2]], 0.003, 4);
                    bar([end[0], end[1] - 0.3, end[2]], half * 0.5, turn + random.range(0.8, 2.2), depth - 1);
                }
            }
        };
        bar([0, bottom, 0], reach / 2, random.range(0, Math.PI), 1);
    });

/** The light a film gives off as it plays: pale blue, then a dusk orange, a green, a grey, over and over. */
const filmLight: LightBehavior = {
    kind: 'cycle',
    periodSeconds: 2.4,
    colors: [0x7a98d8, 0xe0b890, 0x88b8a0, 0xb8b8c0, 0xc88a78],
};

/**
 * A screen `width` wide standing on its own black plinth wall, facing +z, a film playing on it and lighting
 * the dark room in colours that shift. Nothing is heard.
 */
export const addVideoScreen = (context: ChunkContext, placement: PropPlacement, width: number): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = width / 2;
        const [bottom, top] = [0.7, 0.7 + width * 0.5625];
        mesh.box('galleryBlack', [-half - 0.12, 0, -0.3], [half + 0.12, top + 0.12, 0], ['bottom']);
        mesh.quad(
            { material: 'screenGlow', animation: filmLight },
            [
                [-half, bottom, 0.004],
                [half, bottom, 0.004],
                [half, top, 0.004],
                [-half, top, 0.004],
            ],
            [0, 0, 1],
        );
        context.addLight([0, bottom + (top - bottom) / 2, 1.2], { color: 0x9ab0e0, candela: 14, behavior: filmLight });
        context.addLight([0, 0.6, 2.4], { color: 0x9ab0e0, candela: 8, behavior: filmLight });
        context.addBoxCollider({ x0: -half - 0.12, z0: -0.3, x1: half + 0.12, z1: 0.05 });
        context.withDetail('video screen', () => {
            raisedFrame(mesh, 'metalDark', [-half - 0.03, bottom - 0.03], [half + 0.03, top + 0.03], 0, {
                width: 0.03,
                proud: 0.03,
            });
            for (const sign of [-1, 1])
                for (let slat = 0; slat < 7; slat++) {
                    const x = sign * (half - 0.25);
                    mesh.box(
                        'metalDark',
                        [x - 0.22, 0.2 + slat * 0.05, 0],
                        [x + 0.22, 0.225 + slat * 0.05, 0.008],
                        ['n'],
                    );
                }
            stud(mesh, 'signalRed', [half - 0.04, bottom - 0.08, 0.002], 0.012);
        });
    });

/**
 * A field of threads hung from the ceiling at `top` over `rect`, a few finger-widths apart, no two quite the
 * same length, their ends between knee and head height. A body parts them as it walks.
 */
export const addHangingThreads = (context: ChunkContext, rect: Rect, top: number, spacing = 0.4): void => {
    const { mesh, random } = context;
    const lengths = [1.4, 1.9, 2.4, 2.9].map((reach) => Math.min(top - 0.1, top - reach + 0.6));
    const colour = random.pick(['plasticWhite', 'plasticRed', 'metalDark', 'brass'] as const);
    for (let x = rect.x0; x <= rect.x1; x += spacing)
        for (let z = rect.z0; z <= rect.z1; z += spacing) {
            const position: Vec3 = [x + random.range(-0.08, 0.08), top, z + random.range(-0.08, 0.08)];
            const end = random.pick(lengths);
            mesh.tube(colour, position, [position[0], end, position[2]], 0.004, 3);
        }
};

/** What an installation repeats. */
export type InstallationObject = 'cube' | 'drum' | 'cone' | 'sphere';

/**
 * Rows of one identical object, `columns` by `rows` a `pitch` apart about `centre`, each the same `height`: the
 * kind of work whose subject is that there are so many of them.
 */
export const addObjectGrid = (
    context: ChunkContext,
    centre: Vec2,
    grid: { columns: number; rows: number; pitch: number },
    object: { kind: InstallationObject; height: number; material: MaterialKey },
): void => {
    const { mesh } = context;
    const { height, material } = object;
    const half = height / 2;
    for (let column = 0; column < grid.columns; column++)
        for (let row = 0; row < grid.rows; row++) {
            const x = centre[0] + (column - (grid.columns - 1) / 2) * grid.pitch;
            const z = centre[1] + (row - (grid.rows - 1) / 2) * grid.pitch;
            context.withFrame({ position: [x, z], turns: 0 }, () => {
                if (object.kind === 'cube') mesh.box(material, [-half, 0, -half], [half, height, half], ['bottom']);
                else if (object.kind === 'drum') mesh.cylinder(material, [0, 0], half, [0, height], { segments: 14 });
                else if (object.kind === 'cone')
                    mesh.cylinder(material, [0, 0], half, [0, height], { segments: 14, topRadius: 0 });
                else mesh.sphere(material, [0, half, 0], half, 12);
                context.addCircleCollider([0, 0], half + 0.03);
            });
        }
};

/** A heap of loose pigment or salt, `radius` across, piled in a cone with a slumped side, as it was poured. */
export const addHeap = (context: ChunkContext, placement: PropPlacement, radius: number, material: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const height = radius * random.range(0.55, 0.8);
        mesh.lathe(
            material,
            [0, 0, 0],
            [
                [radius, 0],
                [radius * 0.82, height * 0.28],
                [radius * 0.55, height * 0.62],
                [radius * 0.22, height * 0.9],
                [0, height],
            ],
            18,
        );
        mesh.ellipsoid(
            material,
            [radius * 0.5, height * 0.18, radius * 0.2],
            [radius * 0.38, height * 0.2, radius * 0.3],
        );
        context.addCircleCollider([0, 0], radius * 0.95);
    });

/** The joinery of a museum's case, `half` long and `deep` from its middle, its body up to `top`: panels, a plinth, a lock. */
const drawCaseJoinery = (context: ChunkContext, half: number, deep: number, top: number): void => {
    const { mesh } = context;
    mesh.box('galleryDarkOak', [-half - 0.02, 0, -deep - 0.02], [half + 0.02, 0.05, deep + 0.02], ['bottom']);
    const panels = Math.max(1, Math.round(half / 0.45));
    for (const turns of [0, 2] as const)
        context.withFrame({ position: [0, 0], turns }, () => {
            for (let panel = 0; panel < panels; panel++) {
                const [x0, x1] = [-half + (panel * half * 2) / panels, -half + ((panel + 1) * half * 2) / panels];
                raisedFrame(mesh, 'galleryDarkOak', [x0, 0.1], [x1, top], deep);
            }
        });
    for (const turns of [1, 3] as const)
        context.withFrame({ position: [0, 0], turns }, () =>
            raisedFrame(mesh, 'galleryDarkOak', [-deep, 0.1], [deep, top], half),
        );
    mesh.box('brass', [-0.018, top - 0.045, deep + 0.012], [0.018, top - 0.005, deep + 0.017], ['n']);
    mesh.box('metalDark', [-0.003, top - 0.034, deep + 0.017], [0.003, top - 0.016, deep + 0.0185], ['n']);
};

/** The brass that holds a case's glass at its four corners, from `bottom` to `top`. */
const drawGlassCorners = ({ mesh }: ChunkContext, half: number, deep: number, bottom: number, top: number): void => {
    for (const x of [-half, half])
        for (const z of [-deep, deep])
            mesh.box('brass', [x - 0.007, bottom, z - 0.007], [x + 0.007, top, z + 0.007], ['bottom', 'top']);
};

/** A glass-topped case for prints, `length` along x on a base of dark oak, a few sheets laid flat under the glass. */
export const addPrintCase = (
    context: ChunkContext,
    placement: PropPlacement,
    subjects: readonly PaintingSubject[],
    length = 1.8,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const top = 0.95;
        mesh.box('galleryDarkOak', [-half, 0, -0.45], [half, top - 0.12, 0.45]);
        mesh.box('galleryDarkOak', [-half - 0.03, top - 0.12, -0.48], [half + 0.03, top - 0.06, 0.48], ['bottom']);
        mesh.box('galleryBlack', [-half + 0.02, top - 0.06, -0.43], [half - 0.02, top - 0.04, 0.43], ['bottom']);
        const sheets = Math.max(1, Math.floor(length / 0.8));
        for (let sheet = 0; sheet < sheets; sheet++) {
            const x = -half + ((sheet + 0.5) * length) / sheets;
            const wide = length / sheets / 2 - 0.06;
            mesh.quad(
                paintingMaterials[random.pick(subjects)],
                [
                    [x - wide, top - 0.038, -0.3],
                    [x + wide, top - 0.038, -0.3],
                    [x + wide, top - 0.038, 0.3],
                    [x - wide, top - 0.038, 0.3],
                ],
                [0, 1, 0],
                [
                    [0, 0],
                    [1, 0],
                    [1, 1],
                    [0, 1],
                ],
            );
        }
        mesh.box('glass', [-half + 0.02, top - 0.03, -0.43], [half - 0.02, top, 0.43], ['bottom']);
        mesh.box('brass', [-half + 0.02, top, -0.44], [half - 0.02, top + 0.02, -0.43]);
        mesh.box('brass', [-half + 0.02, top, 0.43], [half - 0.02, top + 0.02, 0.44]);
        context.addBoxCollider({ x0: -half - 0.03, z0: -0.48, x1: half + 0.03, z1: 0.48 });
        context.withDetail('print case', () => {
            drawCaseJoinery(context, half, 0.45, top - 0.13);
            drawGlassCorners(context, half - 0.02, 0.43, top - 0.05, top + 0.02);
            for (let sheet = 0; sheet < sheets; sheet++) {
                const x = -half + ((sheet + 0.5) * length) / sheets;
                mesh.box('galleryWhite', [x - 0.06, top - 0.04, 0.34], [x + 0.06, top - 0.036, 0.4], ['bottom']);
                mesh.box('metalDark', [x - 0.045, top - 0.036, 0.355], [x + 0.03, top - 0.0355, 0.36], ['bottom']);
                mesh.box('metalDark', [x - 0.045, top - 0.036, 0.375], [x + 0.045, top - 0.0355, 0.379], ['bottom']);
            }
        });
    });

/** A plan chest, `width` along x and facing +z: a stack of shallow drawers in pale oak, each with a brass pull and a card in a holder. */
export const addPlanChest = (context: ChunkContext, placement: PropPlacement, width = 1.2): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = width / 2;
        mesh.box('galleryOak', [-half, 0, -0.45], [half, 0.9, 0.45], ['bottom']);
        const drawers = 6;
        for (let drawer = 0; drawer < drawers; drawer++) {
            const y = 0.06 + (drawer * 0.78) / drawers;
            mesh.box('galleryDarkOak', [-half + 0.04, y + 0.115, 0.45], [half - 0.04, y + 0.12, 0.455]);
            mesh.box('brass', [-0.1, y + 0.06, 0.45], [0.1, y + 0.075, 0.48]);
            mesh.box('plasticWhite', [half * 0.5, y + 0.03, 0.45], [half * 0.5 + 0.1, y + 0.09, 0.453]);
        }
        context.addBoxCollider({ x0: -half, z0: -0.45, x1: half, z1: 0.48 });
        context.withDetail('plan chest', () => {
            mesh.box('galleryOak', [-half - 0.02, 0.9, -0.47], [half + 0.02, 0.93, 0.48]);
            mesh.box('galleryDarkOak', [-half - 0.01, 0, -0.46], [half + 0.01, 0.045, 0.47], ['bottom']);
            for (let drawer = 0; drawer < drawers; drawer++) {
                const y = 0.06 + (drawer * 0.78) / drawers;
                raisedFrame(mesh, 'galleryOak', [-half + 0.03, y], [half - 0.03, y + 0.112], 0.45, {
                    width: 0.014,
                    proud: 0.01,
                });
                raisedFrame(mesh, 'brass', [half * 0.5 - 0.006, y + 0.024], [half * 0.5 + 0.106, y + 0.096], 0.45, {
                    width: 0.008,
                    proud: 0.006,
                });
                for (const x of [-0.09, 0.09])
                    mesh.box('brass', [x - 0.012, y + 0.05, 0.45], [x + 0.012, y + 0.085, 0.456], ['n']);
            }
            for (const turns of [1, 3] as const)
                context.withFrame({ position: [0, 0], turns }, () =>
                    raisedFrame(mesh, 'galleryOak', [-0.45, 0.045], [0.45, 0.9], half, { width: 0.07 }),
                );
        });
    });

/** A small spot on a track under the ceiling at `ceiling`, aimed down, and the pool of warm light under it. */
export const addGallerySpot = (context: ChunkContext, [x, z]: Vec2, ceiling: number, candela = 8): void => {
    const { mesh } = context;
    mesh.box('metalDark', [x - 0.04, ceiling - 0.28, z - 0.04], [x + 0.04, ceiling - 0.04, z + 0.04]);
    mesh.cylinder('metalDark', [x, z], 0.07, [ceiling - 0.28, ceiling - 0.14], { segments: 10 });
    mesh.cylinder('bulbWarm', [x, z], 0.05, [ceiling - 0.285, ceiling - 0.28], { segments: 8 });
    context.withDetail(
        `spot ${x.toFixed(2)} ${z.toFixed(2)}`,
        () => {
            mesh.box('metalDark', [x - 0.16, ceiling - 0.03, z - 0.018], [x + 0.16, ceiling, z + 0.018], ['top']);
            for (const sign of [-1, 1])
                mesh.box(
                    'metalDark',
                    [x + sign * 0.075, ceiling - 0.21, z - 0.01],
                    [x + sign * 0.082, ceiling - 0.03, z + 0.01],
                );
            for (const y of [0.17, 0.2, 0.23])
                mesh.cylinder('metalDark', [x, z], 0.076, [ceiling - y - 0.006, ceiling - y], { segments: 10 });
            mesh.cylinder('metalDark', [x, z], 0.074, [ceiling - 0.3, ceiling - 0.28], { segments: 10, capped: false });
        },
        true,
    );
    context.addLight([x, ceiling - 0.5, z], { color: 0xffe8c8, candela, behavior: { kind: 'steady' } });
};

/** A plaster cast of a column, `height` tall: a drum for a base, a shaft ringed with bands, a flared capital under a square slab. */
export const addCastColumn = (context: ChunkContext, placement: PropPlacement, height: number, radius = 0.5): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.cylinder('plasterCast', [0, 0], radius * 1.55, [0, 0.4], { segments: 20 });
        mesh.cylinder('plasterCast', [0, 0], radius, [0.4, height - 0.55], { segments: 20 });
        for (let y = 0.9; y < height - 0.8; y += 0.7)
            mesh.torus('plasterCast', [0, y, 0], radius + 0.015, 0.045, { axis: 'y' });
        mesh.cylinder('plasterCast', [0, 0], radius, [height - 0.55, height - 0.1], {
            segments: 20,
            topRadius: radius * 1.6,
        });
        mesh.box(
            'plasterCast',
            [-radius * 1.8, height - 0.1, -radius * 1.8],
            [radius * 1.8, height, radius * 1.8],
            ['top'],
        );
        context.addCircleCollider([0, 0], radius * 1.6);
    });

/**
 * A pilaster standing out from a wall, its front at `placement` and facing into the room: a base block, a
 * fluted shaft and a capital under the rib it carries.
 */
export const addPilaster = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { height: number; width?: number; depth?: number; material: MaterialKey; capital?: MaterialKey },
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const { height, material } = options;
        const half = (options.width ?? 0.56) / 2;
        const depth = options.depth ?? 0.2;
        const capital = options.capital ?? material;
        const block = (reach: number, spread: number, bottom: number, top: number, key: MaterialKey) =>
            mesh.box(key, [-half - spread, bottom, 0], [half + spread, top, reach], ['n']);
        block(depth * 1.35, 0.05, 0, 0.5, material);
        block(depth, 0, 0.5, height - 0.5, material);
        for (const flute of [-0.6, -0.2, 0.2, 0.6])
            mesh.box(
                'galleryBlack',
                [flute * half - 0.012, 0.7, depth - 0.002],
                [flute * half + 0.012, height - 0.7, depth + 0.004],
                ['n'],
            );
        block(depth * 1.3, 0.08, height - 0.5, height - 0.28, capital);
        block(depth * 1.6, 0.14, height - 0.28, height, capital);
        context.withDetail('pilaster', () => {
            block(depth * 1.45, 0.07, 0, 0.12, material);
            block(depth * 1.2, 0.03, 0.5, 0.55, material);
            block(depth * 1.12, 0.02, height - 0.6, height - 0.56, material);
            block(depth * 1.45, 0.11, height - 0.31, height - 0.25, capital);
            block(depth * 1.7, 0.17, height - 0.06, height, capital);
        });
    });

/**
 * A glass case on a low base, `length` along x and facing +z: a vase, a crown, a dagger or a bowl of coins
 * set on cloth under the glass, a brass strip along the foot.
 */
export const addVitrine = (context: ChunkContext, placement: PropPlacement, length = 1.2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const base = 0.85;
        mesh.box('galleryDarkOak', [-half, 0, -0.4], [half, base, 0.4]);
        mesh.box('brass', [-half - 0.01, 0.06, -0.41], [half + 0.01, 0.09, 0.41]);
        mesh.box('fabricDark', [-half + 0.04, base, -0.36], [half - 0.04, base + 0.03, 0.36], ['bottom']);
        const object = random.weighted({ vase: 3, crown: 2, blade: 1.5, coins: 1.5 });
        const y = base + 0.03;
        if (object === 'vase')
            mesh.lathe(
                random.pick(['porcelain', 'celadon', 'terracotta', 'bronze'] as const),
                [0, y, 0],
                [
                    [0.0, 0],
                    [0.1, 0],
                    [0.16, 0.12],
                    [0.2, 0.26],
                    [0.12, 0.42],
                    [0.07, 0.5],
                    [0.11, 0.56],
                    [0, 0.56],
                ],
                16,
            );
        else if (object === 'crown') {
            mesh.torus('gold', [0, y + 0.18, 0], 0.17, 0.02, { axis: 'y' });
            mesh.torus('gold', [0, y + 0.05, 0], 0.17, 0.025, { axis: 'y' });
            for (let point = 0; point < 8; point++) {
                const angle = (point / 8) * Math.PI * 2;
                mesh.box(
                    'gold',
                    [Math.cos(angle) * 0.17 - 0.012, y + 0.18, Math.sin(angle) * 0.17 - 0.012],
                    [Math.cos(angle) * 0.17 + 0.012, y + 0.3, Math.sin(angle) * 0.17 + 0.012],
                );
            }
        } else if (object === 'blade') {
            mesh.box('pewter', [-0.34, y + 0.04, -0.02], [0.2, y + 0.052, 0.02]);
            mesh.box('gold', [0.2, y + 0.02, -0.07], [0.24, y + 0.07, 0.07]);
            mesh.box('gold', [0.24, y + 0.035, -0.02], [0.38, y + 0.055, 0.02]);
        } else {
            for (let coin = 0; coin < 7; coin++)
                mesh.cylinder(
                    'brass',
                    [random.range(-half + 0.2, half - 0.2), random.range(-0.2, 0.2)],
                    0.04,
                    [y, y + 0.006],
                    { segments: 8 },
                );
        }
        mesh.box('glass', [-half + 0.03, base + 0.03, -0.37], [half - 0.03, base + 0.62, 0.37], ['bottom']);
        mesh.box('brass', [-half + 0.02, base + 0.62, -0.38], [half - 0.02, base + 0.65, 0.38]);
        context.addBoxCollider({ x0: -half - 0.02, z0: -0.42, x1: half + 0.02, z1: 0.42 });
        context.withDetail('vitrine', () => {
            drawCaseJoinery(context, half, 0.4, base - 0.01);
            drawGlassCorners(context, half - 0.03, 0.37, base, base + 0.62);
            mesh.orientedBox('galleryWhite', [-half + 0.2, y + 0.02, 0.28], [0.14, 0.004, 0.07], [0.5, 0, 0]);
            mesh.orientedBox('metalDark', [-half + 0.19, y + 0.025, 0.275], [0.09, 0.002, 0.006], [0.5, 0, 0]);
            if (object === 'blade') {
                for (const x of [-0.25, 0.12]) mesh.box('metalDark', [x - 0.01, y, -0.04], [x + 0.01, y + 0.04, 0.04]);
                mesh.box('pewter', [-0.33, y + 0.05, -0.003], [0.2, y + 0.056, 0.003]);
            } else if (object !== 'coins')
                mesh.cylinder('metalDark', [0, 0], object === 'crown' ? 0.2 : 0.13, [y, y + 0.012], {
                    segments: 16,
                });
        });
    });

/**
 * A low rail of brass on posts round an arc about `centre` from angle `from` to `to`, `radius` out, a body's
 * width above the floor: a curved barrier that keeps a crowd off a picture. It stops the knees, not the eye.
 */
export const addCurvedBarrier = (
    context: ChunkContext,
    centre: Vec2,
    radius: number,
    [from, to]: Vec2,
    height = 0.95,
): void => {
    const { mesh } = context;
    const steps = Math.max(2, Math.ceil(Math.abs(to - from) / 0.28));
    const at = (step: number): Vec2 => {
        const angle = from + ((to - from) * step) / steps;
        return [centre[0] + Math.cos(angle) * radius, centre[1] + Math.sin(angle) * radius];
    };
    for (let step = 0; step <= steps; step++) {
        const [x, z] = at(step);
        mesh.cylinder('brass', [x, z], 0.16, [0, 0.025], { segments: 14 });
        mesh.cylinder('brass', [x, z], 0.022, [0.025, height], { segments: 8 });
        mesh.sphere('brass', [x, height + 0.03, z], 0.04, 8);
        if (step === steps) break;

        const [nx, nz] = at(step + 1);
        mesh.tube('brass', [x, height - 0.02, z], [nx, height - 0.02, nz], 0.016, 6);
        mesh.tube('brass', [x, height * 0.55, z], [nx, height * 0.55, nz], 0.012, 6);
        context.addSegmentCollider([x, z], [nx, nz], 0.06, { top: 1.05 });
    }
};
