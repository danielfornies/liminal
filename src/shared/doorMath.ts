import type { DoorLeaf } from '../types/doors';
import type { Vec2 } from '../types/geometry';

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

/** A smooth start and stop: how far through its swing a leaf is, `openness` of the way from shut to open. */
export const easeSwing = (openness: number): number => openness * openness * (3 - 2 * openness);
