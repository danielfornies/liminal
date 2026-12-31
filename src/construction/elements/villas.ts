import type { MaterialKey } from '../../materials/materialCatalog';
import { distanceBetween } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import { minus } from '../../shared/vectors';
import type { PropPlacement, QuarterTurns, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher, SlotInput } from '../MeshBatcher';

/** The villas of the estate on the hill: houses of two floors under red tiles, shut up for the summer. */

/** Floor to ceiling of the ground floor and of the one over it. */
export const [groundFloor, upperFloor] = [2.8, 2.7];
const eaves = groundFloor + upperFloor;

/** How far a roof reaches out past its walls. */
const overhang = 0.45;

export type VillaLook = {
    /** What the ground floor is faced with, and the floor over it. */
    base: MaterialKey;
    walls: MaterialKey;
    /** A band painted round the house between its floors. */
    band?: MaterialKey;
    /** How steeply its roof climbs, as rise over run. */
    pitch: number;
    /** Whether a balcony runs along its front, over a garage. */
    balcony: boolean;
    /** What the shutters beside its windows are painted, on the houses that have them as well as blinds. */
    shutters?: MaterialKey;
};

/** What a roof is laid with: the red tiles of most of the estate, or slate. */
export type RoofTiles = Extract<MaterialKey, 'pantile' | 'slate'>;

/**
 * One slope of a roof, from its eaves `a` to `b` up to its ridge `d` to `c`, the tiles laid up it. Where it is only the upper
 * part of a slope, `below` is how many metres of tiles lie under it.
 */
export const drawSlope = (
    { mesh }: ChunkContext,
    [a, b, c, d]: readonly [Vec3, Vec3, Vec3, Vec3],
    { below = 0, tiles = 'pantile' }: { below?: number; tiles?: RoofTiles } = {},
): void => {
    const [ux, uz] = [b[0] - a[0], b[2] - a[2]];
    const along = Math.hypot(ux, uz);
    const [ex, ez] = [ux / along, uz / along];
    const uvOf = ([x, y, z]: Vec3): Vec2 => {
        const run = (x - a[0]) * ex + (z - a[2]) * ez;
        const up = Math.hypot(x - a[0] - ex * run, y - a[1], z - a[2] - ez * run);
        return [run / 1.8, (below + up) / 1.7];
    };
    const [px, py, pz] = minus(d, a);
    const cross: Vec3 = [-ez * py, ez * px - ex * pz, ex * py];
    const sign = cross[1] < 0 ? -1 : 1;
    const length = Math.hypot(...cross) * sign;
    const normal: Vec3 = [cross[0] / length, cross[1] / length, cross[2] / length];
    mesh.quad(tiles, [a, b, c, d], normal, [uvOf(a), uvOf(b), uvOf(c), uvOf(d)]);
};

/** A hipped roof over a house `width` by `depth`: four slopes to a ridge, the soffit under them and a lip of tiles round it. */
const drawHippedRoof = (context: ChunkContext, [width, depth]: Vec2, pitch: number): number => {
    const { mesh } = context;
    const [x, z] = [width / 2 + overhang, depth / 2 + overhang];
    const run = Math.min(x, z);
    const [rise, lip] = [run * pitch, eaves + 0.14];
    const [ridgeX, ridgeZ] = [x - run, z - run];
    const at = (sx: number, sz: number): Vec3 => [sx * x, lip, sz * z];
    const top = (sx: number, sz: number): Vec3 => [
        sx * Math.max(ridgeX, 0.02),
        lip + rise,
        sz * Math.max(ridgeZ, 0.02),
    ];
    mesh.box('pantile', [-x, eaves, -z], [x, lip, z], ['top', 'bottom']);
    mesh.level('plasterWall', { x0: -x, z0: -z, x1: x, z1: z }, eaves, 'down');
    drawSlope(context, [at(-1, 1), at(1, 1), top(1, 1), top(-1, 1)]);
    drawSlope(context, [at(1, -1), at(-1, -1), top(-1, -1), top(1, -1)]);
    drawSlope(context, [at(1, 1), at(1, -1), top(1, -1), top(1, 1)]);
    drawSlope(context, [at(-1, -1), at(-1, 1), top(-1, 1), top(-1, -1)]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh.tube('terracotta', at(sx, sz), top(sx, sz), 0.09, 6);
    mesh.tube('terracotta', top(-1, -1), top(1, 1), 0.1, 6);
    return lip + rise;
};

/** Two louvred shutters folded back against the wall either side of a window. */
const drawShutters = (mesh: MeshBatcher, paint: MaterialKey, z: number, [x0, x1]: Vec2, [sill, head]: Vec2): void => {
    const wide = (x1 - x0) / 2;
    for (const [from, to] of [
        [x0 - 0.06 - wide, x0 - 0.06],
        [x1 + 0.06, x1 + 0.06 + wide],
    ]) {
        mesh.box(paint, [from, sill, z], [to, head, z + 0.025], ['n']);
        for (const x of [from, to - 0.06]) mesh.box(paint, [x, sill, z + 0.025], [x + 0.06, head, z + 0.05], ['n']);
        for (let y = sill + 0.05; y < head - 0.08; y += 0.1)
            mesh.box(paint, [from + 0.06, y, z + 0.025], [to - 0.06, y + 0.055, z + 0.04], ['n', 'e', 'w']);
    }
};

/** The share of the windows of the estate with a lamp behind them that comes on by itself late in the dusk. Nobody is in. */
const lateWindow = {
    share: 0.16,
    pane: { material: 'litWindow', animation: { kind: 'dusk', after: 0.7 } },
} as const satisfies { share: number; pane: SlotInput };

/** A window on the face a frame's +z looks out of, `z` out: glass and its frame, and a roller blind let down over part of it, or all where it `isShut`, with `shutters` beside it on some houses. */
export const drawWindow = (
    { mesh, random }: ChunkContext,
    z: number,
    [x0, x1]: Vec2,
    [sill, head]: Vec2,
    shutters?: MaterialKey,
    isShut = false,
): void => {
    const drop = random.pick([0.25, 0.6, 1, 1]);
    const blind = isShut ? sill : head - (head - sill) * drop;
    const pane = random.chance(lateWindow.share) ? lateWindow.pane : 'darkWindow';
    mesh.box(pane, [x0, sill, z - 0.02], [x1, head, z + 0.01], ['n']);
    for (const x of [x0, (x0 + x1) / 2 - 0.025, x1 - 0.05])
        mesh.box('plasticWhite', [x, sill, z], [x + 0.05, head, z + 0.03], ['n']);
    mesh.box('plasticWhite', [x0, head - 0.05, z], [x1, head, z + 0.03], ['n']);
    mesh.box('estateBlind', [x0 + 0.02, blind, z], [x1 - 0.02, head, z + 0.045], ['n', 'top']);
    if (shutters) drawShutters(mesh, shutters, z, [x0, x1], [sill, head]);
    mesh.box('terracotta', [x0 - 0.1, sill - 0.07, z - 0.02], [x1 + 0.1, sill, z + 0.12], ['n']);
};

/** A row of turned balusters between two rails along x, `from` one end `to` the other. */
export const drawBalustrade = ({ mesh }: ChunkContext, from: Vec2, to: Vec2, floor: number): void => {
    const length = distanceBetween(from, to);
    const count = Math.max(2, Math.round(length / 0.24));
    for (const [y, half] of [
        [floor, 0.08],
        [floor + 0.82, 0.1],
    ])
        mesh.box(
            'plasticWhite',
            [Math.min(from[0], to[0]) - half, y, Math.min(from[1], to[1]) - half],
            [Math.max(from[0], to[0]) + half, y + 0.09, Math.max(from[1], to[1]) + half],
        );
    for (let each = 0; each < count; each++) {
        const t = (each + 0.5) / count;
        mesh.lathe(
            'plasticWhite',
            [lerp(from[0], to[0], t), floor + 0.09, lerp(from[1], to[1], t)],
            [
                [0.045, 0],
                [0.022, 0.08],
                [0.052, 0.27],
                [0.02, 0.52],
                [0.045, 0.73],
            ],
            7,
        );
    }
};

/** A television aerial on a mast from `foot` up to `top`, its ribs along z. */
export const drawAerial = (mesh: MeshBatcher, [x, y, z]: Vec3, top: number): void => {
    mesh.tube('metalPaint', [x, y, z], [x, top, z], 0.016, 5);
    mesh.tube('metalPaint', [x - 0.64, top - 0.1, z], [x + 0.64, top - 0.1, z], 0.01, 4);
    for (let rib = 0; rib < 6; rib++) {
        const at = x - 0.59 + rib * 0.23;
        mesh.tube('metalPaint', [at, top - 0.1, z - 0.24], [at, top - 0.1, z + 0.24], 0.007, 4);
    }
};

/** A stack of stone with its cap standing on four feet, and an aerial strapped to it. */
const drawChimney = ({ mesh, random }: ChunkContext, [x, z]: Vec2, [from, to]: Vec2): void => {
    mesh.box('estateStone', [x - 0.3, from, z - 0.3], [x + 0.3, to, z + 0.3], ['bottom']);
    for (const dx of [-0.24, 0.16])
        for (const dz of [-0.24, 0.16])
            mesh.box('brickRed', [x + dx, to, z + dz], [x + dx + 0.08, to + 0.2, z + dz + 0.08]);
    mesh.box('pantile', [x - 0.38, to + 0.2, z - 0.38], [x + 0.38, to + 0.28, z + 0.38]);
    const mast = to + random.range(1.4, 2.2);
    drawAerial(mesh, [x + 0.34, to - 0.5, z], mast);
};

/** The front door under its little roof of tiles, or, on a front with a balcony, in its shadow. */
export const drawFrontDoor = ({ mesh }: ChunkContext, x: number, z: number, hasRoof: boolean): void => {
    mesh.box('walnut', [x - 0.5, 0.16, z - 0.02], [x + 0.5, 2.28, z + 0.03], ['n']);
    for (const y of [0.35, 1.05, 1.62])
        mesh.box('walnut', [x - 0.36, y, z + 0.03], [x + 0.36, y + 0.48, z + 0.05], ['n']);
    mesh.sphere('brass', [x + 0.4, 1.15, z + 0.07], 0.035, 7);
    mesh.box('terracotta', [x - 0.75, 0, z], [x + 0.75, 0.16, z + 0.6], ['n', 'bottom']);
    if (hasRoof) mesh.orientedBox('pantile', [x, 2.56, z + 0.36], [1.9, 0.08, 0.95], [0.42, 0, 0]);
};

/** The front of a villa: its door, a garage shut up beside it, and windows, or a balcony along the floor above. */
const drawFront = (context: ChunkContext, [width, depth]: Vec2, look: VillaLook): void => {
    const { mesh } = context;
    const z = depth / 2;
    const left = -width / 2;
    const upstairs: Vec2 = [groundFloor + 0.95, groundFloor + 2.2];
    drawFrontDoor(context, width / 2 - 1.6, z, !look.balcony);
    if (!look.balcony) {
        for (const x of [left + width * 0.22, left + width * 0.5]) {
            drawWindow(context, z, [x - 0.45, x + 0.45], [0.95, 2.2], look.shutters);
            drawWindow(context, z, [x - 0.45, x + 0.45], upstairs, look.shutters);
        }
        drawWindow(context, z, [width / 2 - 2.1, width / 2 - 1.1], upstairs);
        return;
    }
    const garage: Vec2 = [left + 0.7, left + 3.5];
    for (let y = 0.05; y < 2.3; y += 0.24)
        mesh.box('walnut', [garage[0], y, z - 0.02], [garage[1], y + 0.22, z + 0.03], ['n']);
    const out = z + 1.25;
    mesh.box('plasterWall', [left, groundFloor - 0.12, z], [width / 2, groundFloor + 0.06, out]);
    drawBalustrade(context, [left + 0.1, out - 0.12], [width / 2 - 0.1, out - 0.12], groundFloor + 0.06);
    for (const x of [left + 0.1, width / 2 - 0.1])
        drawBalustrade(context, [x, z + 0.1], [x, out - 0.24], groundFloor + 0.06);
    for (const x of [left + 0.14, width / 2 - 0.14]) {
        mesh.box(look.base, [x - 0.14, 0, out - 0.3], [x + 0.14, groundFloor - 0.12, out - 0.02], ['bottom', 'top']);
        context.addBoxCollider({ x0: x - 0.14, z0: out - 0.3, x1: x + 0.14, z1: out - 0.02 });
    }
    drawWindow(context, z, [left + width * 0.18, left + width * 0.18 + 1.6], [groundFloor + 0.1, groundFloor + 2.2]);
    drawWindow(context, z, [left + width * 0.62, left + width * 0.62 + 1.2], upstairs);
};

/** The other three faces, by the quarter turns from the front: windows over windows. */
const drawOtherFaces = (context: ChunkContext, [width, depth]: Vec2, shutters?: MaterialKey): void => {
    for (const turns of [1, 2, 3] as const satisfies readonly QuarterTurns[])
        context.mesh.withFrame({ position: [0, 0], turns }, () => {
            const [wide, out] = turns === 2 ? [width, depth / 2] : [depth, width / 2];
            for (const share of wide > 7 ? [-0.3, 0.05, 0.32] : [-0.24, 0.24]) {
                const x = share * wide;
                drawWindow(context, out, [x - 0.45, x + 0.45], [1, 2.15], shutters);
                drawWindow(context, out, [x - 0.45, x + 0.45], [groundFloor + 0.95, groundFloor + 2.15], shutters);
            }
        });
};

/** A villa `width` by `depth` with its front to +z. Nobody can get in. */
export const addVilla = (
    context: ChunkContext,
    placement: PropPlacement,
    [width, depth]: Vec2,
    look: VillaLook,
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [x, z] = [width / 2, depth / 2];
        mesh.box(look.base, [-x, -0.2, -z], [x, groundFloor, z], ['top', 'bottom']);
        mesh.box(look.walls, [-x, groundFloor, -z], [x, eaves, z], ['top', 'bottom']);
        mesh.box(
            look.band ?? 'plasterWall',
            [-x - 0.03, groundFloor - (look.band ? 0.2 : 0.02), -z - 0.03],
            [x + 0.03, groundFloor + 0.12, z + 0.03],
        );
        drawFront(context, [width, depth], look);
        drawOtherFaces(context, [width, depth], look.shutters);
        const top = drawHippedRoof(context, [width, depth], look.pitch);
        drawChimney(context, [x - 1.3, -0.6], [eaves, top + 0.45]);
        context.addBoxCollider({ x0: -x, z0: -z, x1: x, z1: z });
    });

/** A ball on a spike in fired clay, on the point of a roof. */
const drawFinial = ({ mesh }: ChunkContext, [x, y, z]: Vec3): void =>
    mesh.lathe(
        'terracotta',
        [x, y - 0.1, z],
        [
            [0.13, 0],
            [0.07, 0.22],
            [0.12, 0.3],
            [0.19, 0.46],
            [0.12, 0.62],
            [0.04, 0.7],
            [0.055, 0.82],
            [0.012, 1.1],
            [0, 1.12],
        ],
        12,
    );

/**
 * The oldest house on the hill, from before the estate: ochre, a band of oxblood round it, a steep red roof on timber
 * brackets, a gable across it, and a ball of fired clay on every point. Its front looks to +z.
 */
export const addOchreVilla = (context: ChunkContext, placement: PropPlacement): void => {
    const [width, depth] = [8.4, 6.8];
    addVilla(context, placement, [width, depth], {
        base: 'renderOchre',
        walls: 'renderOchre',
        band: 'galleryOxblood',
        pitch: 1.05,
        balcony: false,
    });
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [x, z] = [width / 2, depth / 2];
        const lip = eaves + 0.14;
        const ridge = lip + (z + overhang) * 1.05;
        for (const side of [-1, 1]) drawFinial(context, [side * (x - z), ridge, 0]);
        // The gable, standing a little proud of the front, its own ridge running back into the roof.
        const [half, front, peak] = [1.75, z + 0.5, lip + 2.7];
        mesh.triangle(
            'renderOchre',
            [
                [-half, eaves, front - 0.25],
                [half, eaves, front - 0.25],
                [0, peak - 0.15, front - 0.25],
            ],
            [0, 0, 1],
        );
        for (const side of [-1, 1])
            drawSlope(context, [
                [side * (half + 0.35), eaves - 0.35, front],
                [side * (half + 0.35), eaves - 0.35, 0.4],
                [0, peak, 0.4],
                [0, peak, front],
            ]);
        mesh.box('darkWindow', [-0.35, eaves + 0.55, front - 0.26], [0.35, eaves + 1.35, front - 0.23], ['n']);
        drawFinial(context, [0, peak, front - 0.1]);
        for (const [turns, wide, out] of [
            [0, width, z],
            [1, depth, x],
            [2, width, z],
            [3, depth, x],
        ] as const)
            mesh.withFrame({ position: [0, 0], turns }, () => {
                const count = Math.round(wide / 1.5);
                for (let bracket = 0; bracket <= count; bracket++) {
                    const at = -wide / 2 + 0.12 + ((wide - 0.24) * bracket) / count;
                    mesh.box('charWood', [at - 0.05, eaves - 0.62, out], [at + 0.05, eaves, out + 0.07], ['n']);
                    mesh.box(
                        'charWood',
                        [at - 0.05, eaves - 0.09, out],
                        [at + 0.05, eaves, out + overhang - 0.04],
                        ['n'],
                    );
                    mesh.orientedBox('charWood', [at, eaves - 0.3, out + 0.2], [0.07, 0.62, 0.07], [0.62, 0, 0]);
                }
            });
    });
};

/** A round corner to a house: a drum of two floors, windows round it, under a cone of tiles with a ball on its point. */
export const addRoundCorner = (
    context: ChunkContext,
    placement: PropPlacement,
    radius: number,
    walls: MaterialKey,
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const top = eaves + 0.35;
        mesh.cylinder(walls, [0, 0], radius, [-0.1, top], { segments: 28, capped: false });
        mesh.cylinder('pantile', [0, 0], radius + 0.4, [top, top + 1.5], { segments: 28, topRadius: 0.02 });
        mesh.disc('plasterWall', [0, 0], [radius - 0.1, radius + 0.4], top, 'down');
        drawFinial(context, [0, top + 1.45, 0]);
        const levels: readonly Vec2[] = [
            [1, 2.1],
            [groundFloor + 1, groundFloor + 2.1],
        ];
        for (const angle of [-0.75, 0, 0.75])
            mesh.withFrame({ position: [0, 0], turns: 0, pose: { yaw: angle } }, () => {
                for (const heights of levels) drawWindow(context, radius + 0.01, [-0.42, 0.42], heights);
            });
        context.addCircleCollider([0, 0], radius);
    });
