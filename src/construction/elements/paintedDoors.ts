import { Matrix4, Vector3 } from 'three';
import { swingToward } from '../../shared/doorMath';
import { groundDistance } from '../../shared/geometry';
import { inverseSmoothFraction } from '../../shared/math';
import { plus } from '../../shared/vectors';
import type { Door, DoorHandle, DoorMotion } from '../../types/doors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import type { DrawnPart, MeshBatcher } from '../MeshBatcher';

/** The leaf of a painted door, and the handle on it, as drawn on its front; `toLeaf` moves both into the leaf's own frame. */
export type PaintedLeaf = {
    parts: readonly DrawnPart[];
    toLeaf: Matrix4;
    handle?: DoorHandle & { parts: readonly DrawnPart[] };
};

/** Where a painted door is, in the current frame: its foot from hinge to free edge, how tall it is, and which way is out. */
export type PaintedDoorway = { from: Vec3; to: Vec3; height: number; out: Vec3 };

/** A doorway painted on a face that looks along +z, as a façade's does: `span` along x, `heights` up it, hinged at the start of the span or its end. */
export const doorwayOnFace = (
    [x0, x1]: Vec2,
    [bottom, top]: Vec2,
    face: number,
    hingeAtEnd = false,
): PaintedDoorway => ({
    from: [hingeAtEnd ? x1 : x0, bottom, face],
    to: [hingeAtEnd ? x0 : x1, bottom, face],
    height: top - bottom,
    out: [0, 0, 1],
});

/** A doorway painted on the edge wall at `side`, or on a front `depth` metres out from it. */
export const doorwayOnWall = (side: Side, [start, end]: Vec2, [bottom, top]: Vec2, depth = 0): PaintedDoorway => ({
    from: wallFacePoint(side, start, bottom, depth),
    to: wallFacePoint(side, end, bottom, depth),
    height: top - bottom,
    out: wallFaceNormal(side),
});

/** What a painted door is made of, how it gives when it is tried, and the handle on it, if a hand can work one. */
export type PaintedDoorLook = Pick<Door, 'style' | 'manner'> & {
    /** A leaf on hinges jolts at its free edge, one that slides shudders sideways and a shutter is heaved up. */
    motion?: DoorMotion;
    handle?: { at: Vec3; turn: number; draw: () => void };
};

/**
 * A door on a front with nothing behind it: whatever `draw` draws is its leaf, which shakes and rattles when it is
 * tried and never opens. It changes neither what is seen until then nor what the room holds. On a prop that comes
 * apart with age it is only drawn, since hanging a door keeps a prop whole (see `ChunkContext.withFrame`).
 */
export const addPaintedDoor = (
    context: ChunkContext,
    doorway: PaintedDoorway,
    { handle, motion = 'swing', ...look }: PaintedDoorLook,
    draw: () => void,
): void => {
    const { mesh } = context;
    if (context.comingApart) {
        draw();
        handle?.draw();
        return;
    }
    const parts = mesh.lift(draw);
    const { toLeaf, door: hung } = doorIn(context, doorway, 'painted');
    const door: Door = { ...hung, ...look, motion, sealed: true, painted: true };
    if (!handle) {
        context.addPaintedDoor(door, { parts, toLeaf });
        return;
    }
    const pivot = new Vector3(...handle.at).applyMatrix4(toLeaf);
    context.addPaintedDoor(door, {
        parts,
        toLeaf,
        handle: { pivot: [pivot.x, pivot.y], turn: handle.turn, press: 0, parts: mesh.lift(handle.draw) },
    });
};

/** How a prop's own door hangs: how far open it was left, in radians, and how far it goes, if further than that. */
export type PropDoorLook = Pick<Door, 'style' | 'manner' | 'sealed'> & { stands: number; widest?: number };

/**
 * A door that is part of a prop, as a stall's, a hut's or a gate's is, which opens and shuts like any other: `draw` draws
 * its leaf shut in `doorway`, whose `out` is the way it swings. On a prop that comes apart with age it stands as it was left.
 */
export const addPropDoor = (
    context: ChunkContext,
    doorway: PaintedDoorway,
    { stands, widest = Math.max(stands, 1.45), ...look }: PropDoorLook,
    draw: () => void,
): void => {
    const { mesh } = context;
    const { from, to, out } = doorway;
    if (context.comingApart) {
        const yaw = swingToward([to[0] - from[0], to[2] - from[2]], [out[0], out[2]]) * stands;
        mesh.withFrame({ position: [from[0], from[2]], turns: 0, pose: { yaw } }, () =>
            mesh.withFrame({ position: [-from[0], -from[2]], turns: 0 }, draw),
        );
        return;
    }
    const parts = mesh.lift(draw);
    const { toLeaf, door } = doorIn(context, doorway, 'prop');
    door.leaves[0].maxAngle = widest;
    context.addPaintedDoor(
        { ...door, ...look, motion: 'swing', initial: inverseSmoothFraction(stands / widest), ofProp: true },
        { parts, toLeaf },
    );
};

/** A door of one leaf in `doorway` of the current frame, in chunk coordinates, and what moves its drawing into the leaf's own frame. */
const doorIn = (
    context: ChunkContext,
    { from, to, height, out }: PaintedDoorway,
    kind: 'painted' | 'prop',
): { toLeaf: Matrix4; door: Omit<Door, 'style' | 'motion'> } => {
    const { mesh } = context;
    const along = new Vector3(to[0] - from[0], 0, to[2] - from[2]).normalize();
    const up = new Vector3(0, 1, 0);
    const toLeaf = new Matrix4()
        .makeBasis(along, up, new Vector3().crossVectors(along, up))
        .setPosition(...from)
        .invert();

    const [hinge, latch] = [mesh.toChunk(from), mesh.toChunk(to)];
    const ahead = mesh.toChunk(plus(from, out));
    const width = groundDistance(hinge, latch);
    const closed: Vec2 = [(latch[0] - hinge[0]) / width, (latch[2] - hinge[2]) / width];
    const normal: Vec2 = [ahead[0] - hinge[0], ahead[2] - hinge[2]];
    const center: Vec2 = [(hinge[0] + latch[0]) / 2, (hinge[2] + latch[2]) / 2];
    const { x, z } = context.info.coordinates;
    const door = {
        key: `${x},${z}:${kind}:${[center[0], hinge[1], center[1]].map((metres) => metres.toFixed(2)).join(':')}`,
        leaves: [
            {
                hinge: [hinge[0], hinge[2]] as Vec2,
                closed,
                width,
                swing: swingToward(closed, normal),
                maxAngle: 0,
                travel: 0,
            },
        ],
        height,
        thickness: 0.04,
        bottom: hinge[1],
        center,
        normal,
        halfWidth: width / 2,
        initial: 0,
    };
    return { toLeaf, door };
};

/** Draws a painted door's leaf into `mesh` in its own frame, and its handle about its spindle. */
export const putPaintedLeaf = (
    mesh: MeshBatcher,
    { parts, toLeaf, handle }: PaintedLeaf,
    moving: (handle: DoorHandle) => MeshBatcher,
): void => {
    mesh.put(parts, toLeaf);
    if (!handle) return;

    const { parts: drawn, ...gives } = handle;
    const [x, y] = gives.pivot;
    moving(gives).put(drawn, new Matrix4().makeTranslation(-x, -y, 0).multiply(toLeaf));
};
