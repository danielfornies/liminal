import { paintingMaterials } from '../../materials/catalog/artMaterials';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { PaintingSubject } from '../../materials/textures/paintingTexture';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFacePoint } from '../edgeFrame';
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

/**
 * A bench to sit before a picture, `length` along x and facing +z: a slab of pale oak on two blocks of
 * black steel, a cube of black leather, or a long low block of white plaster. It seats two.
 */
export const addGalleryBench = (context: ChunkContext, placement: PropPlacement, length = 2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const make = random.weighted({ slab: 3, leather: 2, block: 1.5 });
        const seat = 0.45;
        if (make === 'slab') {
            for (const sign of [-1, 1])
                mesh.box(
                    'metalDark',
                    [sign * (half - 0.2) - 0.05, 0, -0.25],
                    [sign * (half - 0.2) + 0.05, seat - 0.06, 0.25],
                );
            mesh.roundedBox('galleryOak', [-half, seat - 0.06, -0.28], [half, seat, 0.28], 0.01, 1);
        } else if (make === 'leather') {
            mesh.roundedBox('metalDark', [-half, 0, -0.3], [half, 0.06, 0.3], 0.01, 1);
            mesh.roundedBox('galleryBlack', [-half + 0.02, 0.06, -0.3], [half - 0.02, seat, 0.3], 0.05, 2);
        } else mesh.roundedBox('galleryWhite', [-half, 0, -0.32], [half, seat, 0.32], 0.02, 1);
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
    });

/** A small spot on a track under the ceiling at `ceiling`, aimed down, and the pool of warm light under it. */
export const addGallerySpot = (context: ChunkContext, [x, z]: Vec2, ceiling: number, candela = 8): void => {
    const { mesh } = context;
    mesh.box('metalDark', [x - 0.04, ceiling - 0.28, z - 0.04], [x + 0.04, ceiling - 0.04, z + 0.04]);
    mesh.cylinder('metalDark', [x, z], 0.07, [ceiling - 0.28, ceiling - 0.14], { segments: 10 });
    mesh.cylinder('bulbWarm', [x, z], 0.05, [ceiling - 0.285, ceiling - 0.28], { segments: 8 });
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
