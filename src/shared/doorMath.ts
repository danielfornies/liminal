import type { Door, DoorLeaf, DoorManner } from '../types/doors';
import type { Vec2, Vec3 } from '../types/geometry';
import { smoothFraction } from './math';

/**
 * The way a leaf runs from its hinge when turned `angle` radians open. It turns as three.js turns an
 * object about +y, so the mesh and the collider agree.
 */
export const leafDirection = ({ closed, swing }: DoorLeaf, angle: number): Vec2 => {
    const turn = swing * angle;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    return [closed[0] * cos + closed[1] * sin, -closed[0] * sin + closed[1] * cos];
};

/** The turn about +y that lays an object's +x along the leaf at `angle`. */
export const leafYaw = (leaf: DoorLeaf, angle: number): number =>
    Math.atan2(-leaf.closed[1], leaf.closed[0]) + leaf.swing * angle;

/** Which way a leaf shut along `closed` must turn so its free edge swings towards `normal`. */
export const swingToward = (closed: Vec2, normal: Vec2): 1 | -1 =>
    closed[1] * normal[0] - closed[0] * normal[1] >= 0 ? 1 : -1;

/**
 * The middle of the leaf's thickness, from its hinge to its free edge, at `angle`: the line its collider
 * follows. The body lies on the far side of the hinge from the room it swings into.
 */
export const leafSegment = (leaf: DoorLeaf, thickness: number, angle: number): [Vec2, Vec2] => {
    const [dx, dz] = leafDirection(leaf, angle);
    const offset = (leaf.swing * thickness) / 2;
    const base: Vec2 = [leaf.hinge[0] - dz * offset, leaf.hinge[1] + dx * offset];
    return [base, [base[0] + dx * leaf.width, base[1] + dz * leaf.width]];
};

/** How a door moves and sounds. */
export const mannerOf = ({ manner, style }: Door): DoorManner => manner ?? style;

/** A smooth start and stop: how far through its swing a leaf is, `openness` of the way from shut to open. */
export const easeSwing = (openness: number): number => smoothFraction(openness);

/**
 * Where a leaf of `door` stands `openness` of the way open. `angle` is its turn about the hinge,
 * `shift` how far it has moved in its own frame (+x from the hinge along the shut leaf, +y up), `segment`
 * the line its collider follows and `bottom` the height of its lower edge.
 */
export type LeafPose = { angle: number; shift: Vec3; segment: [Vec2, Vec2]; bottom: number };

export const leafPose = (door: Door, leaf: DoorLeaf, openness: number): LeafPose => {
    const eased = easeSwing(openness);
    if (door.motion === 'swing') {
        const angle = leaf.maxAngle * eased;
        return { angle, shift: [0, 0, 0], segment: leafSegment(leaf, door.thickness, angle), bottom: door.bottom };
    }
    const distance = leaf.travel * eased;
    const [from, to] = leafSegment(leaf, door.thickness, 0);
    if (door.motion === 'sink')
        return { angle: 0, shift: [0, -distance, 0], segment: [from, to], bottom: door.bottom - distance };

    const [dx, dz] = [-leaf.closed[0] * distance, -leaf.closed[1] * distance];
    return {
        angle: 0,
        shift: [-distance, 0, 0],
        segment: [
            [from[0] + dx, from[1] + dz],
            [to[0] + dx, to[1] + dz],
        ],
        bottom: door.bottom,
    };
};
