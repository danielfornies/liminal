import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { valueNoise } from '../../shared/random';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { LandBorder } from '../../types/zones';
import { borderOf } from '../borderOf';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { type EdgeOwner, wallSegments } from '../walls';
import { addCornCards, addCornCore } from './corn';
import { addLimb } from './nature';

/** How thick a border is at its foot, from the chunk's edge, and how high its collider keeps a body in. */
const reach = { hedgebank: 0.9, corn: 1.1, mire: 1.1 } as const;

/** How far behind the face of a wall a border starts: at the edge itself. */
const behind = worldConfig.wallHalfThickness;

/** The stretches of the edge at `side` that stand, round its opening. */
const stretches = (context: Pick<ChunkContext, 'info' | 'size'>, side: Side): Vec2[] => {
    const span = openSpanOf(context.info.edges[side].shape);
    const openings = span ? [{ start: span[0], end: span[1], height: 10 }] : [];
    return wallSegments([0, context.size], openings, 10)
        .filter((segment) => !segment.isHeader)
        .map((segment) => [segment.start, segment.end]);
};

/**
 * A grassy bank from `from` to `to` along `side`, a drystone wall along its crest and a clipped hedge grown
 * up behind it, low enough to look over into the next field.
 */
const drawHedgeBank = (context: ChunkContext, side: Side, [from, to]: Vec2): void => {
    const { mesh } = context;
    const point = (along: number, inset: number, up: number) => {
        const [x, , z] = wallFacePoint(side, along, 0, inset - 0.15);
        return [x, context.groundHeight([x, z]) + up, z] as const;
    };
    const [nx, , nz] = wallFacePoint(side, 0, 0, 1);
    const [ox, , oz] = wallFacePoint(side, 0, 0, 0);
    const inward: [number, number] = [nx - ox, nz - oz];
    const step = 1;
    for (let along = from; along < to - 0.05; along += step) {
        const end = Math.min(to, along + step);
        const profile: [number, number][] = [
            [0.9, -0.05],
            [0.55, 0.45],
            [0.3, 0.6],
            [-0.15, 0.6],
        ];
        for (let part = 0; part + 1 < profile.length; part++) {
            const [[a, ah], [b, bh]] = [profile[part], profile[part + 1]];
            mesh.quad(
                context.info.zone.materials.floor,
                [point(along, a, ah), point(end, a, ah), point(end, b, bh), point(along, b, bh)].map((p) => [
                    ...p,
                ]) as never,
                [inward[0] * 0.6, 0.8, inward[1] * 0.6],
            );
        }
        const [wx0, wy0, wz0] = point(along + 0.02, 0.3, 0.55);
        const [wx1, , wz1] = point(end - 0.02, 0.02, 0.55);
        const rise = 0.34 + 0.1 * Math.sin(along * 2.3 + side.charCodeAt(0));
        mesh.box(
            'mossStone',
            [Math.min(wx0, wx1), wy0 - 0.1, Math.min(wz0, wz1)],
            [Math.max(wx0, wx1), wy0 + rise, Math.max(wz0, wz1)],
            ['bottom'],
        );
        const [hx0, hy0, hz0] = point(along, 0.05, 0.6);
        const [hx1, , hz1] = point(end, -0.14, 0.6);
        const height = 0.55 + 0.2 * Math.sin(along * 1.7 + 2);
        mesh.box(
            'clippedHedge',
            [Math.min(hx0, hx1), hy0, Math.min(hz0, hz1)],
            [Math.max(hx0, hx1), hy0 + height, Math.max(hz0, hz1)],
            ['bottom'],
        );
    }
};

/** How high the bank of mud stands at a point of the world, from its foot at 0 to its crest at 1 of the way in. */
const mireBankHeight = (context: Pick<ChunkContext, 'info' | 'size'>, [x, z]: Vec2): number => {
    const { coordinates } = context.info;
    const [worldX, worldZ] = [coordinates.x * context.size + x, coordinates.z * context.size + z];
    return 1.45 + 0.5 * valueNoise(worldX / 3.1, worldZ / 3.1, 6101) + 0.2 * valueNoise(worldX, worldZ, 6102);
};

/**
 * A bank of mud from `from` to `to` along `side`, slumped at its foot, and the roots of what stood on it hanging out
 * of its face.
 */
const drawMireBank = (context: ChunkContext, side: Side, [from, to]: Vec2): void => {
    const { mesh, random } = context;
    const [ox, , oz] = wallFacePoint(side, 0, 0, 0);
    const [ix, , iz] = wallFacePoint(side, 0, 0, 1);
    /** The face, as how far in from the edge it stands and how much of its height it has reached. */
    const profile: readonly Vec2[] = [
        [1.25, -0.12],
        [0.95, 0.16],
        [0.72, 0.5],
        [0.4, 0.86],
        [0, 1],
    ];
    const steps = Math.max(1, Math.round((to - from) / 0.8));
    const point = (step: number, [inset, share]: Vec2): Vec3 => {
        const along = from + ((to - from) * step) / steps;
        const [x, , z] = wallFacePoint(side, along, 0, inset);
        return [x, context.groundHeight([x, z]) + mireBankHeight(context, [x, z]) * share, z];
    };
    for (let step = 0; step < steps; step++)
        for (let part = 0; part + 1 < profile.length; part++)
            mesh.quad(
                'swampMud',
                [
                    point(step, profile[part]),
                    point(step + 1, profile[part]),
                    point(step + 1, profile[part + 1]),
                    point(step, profile[part + 1]),
                ],
                [(ix - ox) * 0.8, 0.6, (iz - oz) * 0.8],
            );
    for (let root = Math.round((to - from) / 1.6); root > 0; root--) {
        const step = random.range(0.2, steps - 0.2);
        const [sx, sy, sz] = point(step, [0.5, random.range(0.6, 0.95)]);
        const out = random.range(0.3, 0.75);
        const slide = random.range(-0.9, 0.9);
        const [ax, az] = [Math.abs(iz - oz), Math.abs(ix - ox)];
        const [ex, ez] = [sx + (ix - ox) * out + ax * slide, sz + (iz - oz) * out + az * slide];
        addLimb(
            context,
            'mireBark',
            [
                [sx - (ix - ox) * 0.3, sy + 0.05, sz - (iz - oz) * 0.3],
                [(sx + ex) / 2, sy + random.range(-0.05, 0.25), (sz + ez) / 2],
                [ex, Math.max(sy - random.range(0.3, 1), context.groundHeight([ex, ez]) - 0.1), ez],
            ],
            { radii: [random.range(0.04, 0.09), 0.012], sides: 4, rings: 5, gnarl: 0.15 },
        );
    }
};

/** Draws a stretch of the border of one kind, `rect` the floor it takes. */
const drawBorder = (context: ChunkContext, border: LandBorder, side: Side, [from, to]: Vec2, rect: Rect): void => {
    switch (border) {
        case 'hedgebank':
            drawHedgeBank(context, side, [from, to]);
            return;
        case 'mire':
            drawMireBank(context, side, [from, to]);
            return;
        case 'corn': {
            const depth = reach.corn;
            const [ax, , az] = wallFacePoint(side, from, 0, -behind);
            const [bx, , bz] = wallFacePoint(side, to, 0, depth - behind);
            const inner = wallFacePoint(side, (from + to) / 2, 0, 1);
            const outer = wallFacePoint(side, (from + to) / 2, 0, 0);
            addCornCore(context, rect);
            addCornCards(
                context,
                [ax, az],
                side === 'n' || side === 's' ? [bx, az] : [ax, bz],
                [inner[0] - outer[0], inner[2] - outer[2]],
                depth - 0.15,
            );
        }
    }
};

/**
 * What stands on `side` in place of its wall (`ZoneForm.border`), round its opening, stopping a body as the
 * wall would.
 */
export const buildLandBorder = (context: ChunkContext, side: Side): void => {
    const border = borderOf(context, side);
    if (!border) return;

    for (const [from, to] of stretches(context, side)) {
        const depth = reach[border];
        const [ax, , az] = wallFacePoint(side, from, 0, -behind);
        const [bx, , bz] = wallFacePoint(side, to, 0, depth - behind);
        const rect = { x0: Math.min(ax, bx), z0: Math.min(az, bz), x1: Math.max(ax, bx), z1: Math.max(az, bz) };
        context.addWallCollider(rect, true);
        context.mesh.withoutHolding(() => drawBorder(context, border, side, [from, to], rect));
    }
};

/** How high each border stands seen from afar, and in what. */
const outlines = {
    hedgebank: { height: 1.2, material: 'clippedHedge' },
    corn: { height: 2.4, material: 'cornShade' },
    mire: { height: 1.5, material: 'swampMud' },
} as const satisfies Record<LandBorder, { height: number; material: MaterialKey }>;

/** A border seen from afar: one low band along the closed stretches, in the colour of what grows there. */
export const drawBorderOutline = (owner: EdgeOwner, mesh: MeshBatcher, side: Side): void => {
    const border = borderOf(owner, side);
    if (!border) return;

    const corn = border === 'corn';
    // The rest of a corn field, seen over its edge: a level top of tassels.
    if (corn && side === 'n') mesh.level('cornFar', { x0: 0, z0: 0, x1: owner.size, z1: owner.size }, 2.2);
    const { height, material } = outlines[border];
    for (const [from, to] of stretches(owner, side)) {
        const corner = (along: number, up: number) => wallFacePoint(side, along, up, 0.4);
        const [nx, , nz] = wallFacePoint(side, 0, 0, 1);
        const [ox, , oz] = wallFacePoint(side, 0, 0, 0);
        const ground = (along: number) => {
            const [x, , z] = corner(along, 0);
            return owner.groundHeight([x, z]);
        };
        mesh.quad(
            material,
            [
                corner(from, ground(from) - 0.3),
                corner(to, ground(to) - 0.3),
                corner(to, ground(to) + height),
                corner(from, ground(from) + height),
            ],
            [nx - ox, 0, nz - oz],
        );
    }
};
