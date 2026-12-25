import type { MaterialKey } from '../../materials/materialCatalog';
import { cornStandSize, cornStandSolid } from '../../materials/textures/cornTextures';
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { borderOf } from '../borderOf';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { type EdgeOwner, wallSegments } from '../walls';
import { addCornBack, addCornFace, cornStream } from './corn';
import { cornLine } from './cornOutline';

/** How thick a border is at its foot, from the chunk's edge, and how high its collider keeps a body in. */
const reach = { hedgebank: 0.9, corn: 1.1 } as const;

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

/**
 * What stands on `side` in place of its wall (`ZoneForm.border`), round its opening, stopping a body as the
 * wall would.
 */
export const buildLandBorder = (context: ChunkContext, side: Side): void => {
    const border = borderOf(context, side);
    if (!border) return;

    for (const [from, to] of stretches(context, side)) {
        const depth = reach[border];
        const [ax, , az] = wallFacePoint(side, from, 0, -0.15);
        const [bx, , bz] = wallFacePoint(side, to, 0, depth - 0.15);
        const rect = { x0: Math.min(ax, bx), z0: Math.min(az, bz), x1: Math.max(ax, bx), z1: Math.max(az, bz) };
        context.addWallCollider(rect, true);
        context.mesh.withoutHolding(() => {
            if (border === 'hedgebank') drawHedgeBank(context, side, [from, to]);
            else {
                const isLengthwise = side === 'n' || side === 's';
                addCornBack(context, [ax, az], isLengthwise ? [bx, az] : [ax, bz]);
                // A field draws the stand along its edges with the rest of its corn.
                if (context.builtOver.has(side)) return;

                const [inX, , inZ] = wallFacePoint(side, from, 0, depth - 0.15);
                const face: [Vec2, Vec2] = [[inX, inZ], isLengthwise ? [bx, inZ] : [inX, bz]];
                // Walked with the stand on the right hand, so that its plants face the room.
                if (side === 'n' || side === 'e') face.reverse();
                addCornFace(context, cornStream(context, `border ${side} ${from}`), cornLine(face));
            }
        });
    }
};

/** A border seen from afar: one low band along the closed stretches, in the colour of what grows there. */
export const drawBorderOutline = (owner: EdgeOwner, mesh: MeshBatcher, side: Side): void => {
    const corn = borderOf(owner, side) === 'corn';
    // The rest of a corn field, seen over its edge: a level top of tassels.
    if (corn && side === 'n') mesh.level('cornFar', { x0: 0, z0: 0, x1: owner.size, z1: owner.size }, 2.2);
    for (const [from, to] of stretches(owner, side)) {
        const corner = (along: number, up: number) => wallFacePoint(side, along, up, 0.4);
        const [nx, , nz] = wallFacePoint(side, 0, 0, 1);
        const [ox, , oz] = wallFacePoint(side, 0, 0, 0);
        const ground = (along: number) => {
            const [x, , z] = corner(along, 0);
            return owner.groundHeight([x, z]);
        };
        const band = (material: MaterialKey, low: number, high: number) =>
            mesh.quad(
                material,
                [
                    corner(from, ground(from) + low),
                    corner(to, ground(to) + low),
                    corner(to, ground(to) + high),
                    corner(from, ground(from) + high),
                ],
                [nx - ox, 0, nz - oz],
                corn
                    ? [
                          [from / cornStandSize[0], low / cornStandSize[1]],
                          [to / cornStandSize[0], low / cornStandSize[1]],
                          [to / cornStandSize[0], high / cornStandSize[1]],
                          [from / cornStandSize[0], high / cornStandSize[1]],
                      ]
                    : undefined,
            );
        if (corn) {
            band('cornThicket', 0, cornStandSolid);
            band('cornStand', cornStandSolid, cornStandSize[1] - 0.01);
        } else band('clippedHedge', -0.3, 1.2);
    }
};
