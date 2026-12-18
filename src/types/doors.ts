import type { Vec2 } from './geometry';

export const doorStyles = ['panel', 'grand', 'flush', 'glass', 'metal', 'sauna', 'gate', 'dream'] as const;
/** What a door is made of and how it is hung: it sets its leaf, its handles and its sounds. */
export type DoorStyle = (typeof doorStyles)[number];

/**
 * One hinged leaf. Shut, it runs `width` metres from `hinge` (on the floor plane, at its room-side face)
 * along the unit vector `closed`. Opening turns it about the hinge by `swing` (1 or -1) times its angle,
 * up to `maxAngle` radians. Its body lies on the far side of the hinge from the room it swings into.
 */
export type DoorLeaf = { hinge: Vec2; closed: Vec2; width: number; swing: 1 | -1; maxAngle: number };

/**
 * A door: one leaf or a pair, `height` tall and `thickness` thick, standing on the floor at `bottom`.
 * `center` is the middle of the doorway, `normal` points into the room its leaves swing into, and
 * `halfWidth` is half the doorway's width. `initial` is how open it stands until someone moves it, from
 * 0 (shut) to 1 (fully open). `key` names it in the save.
 */
export type Door = {
    key: string;
    style: DoorStyle;
    leaves: DoorLeaf[];
    height: number;
    thickness: number;
    bottom: number;
    center: Vec2;
    normal: Vec2;
    halfWidth: number;
    initial: number;
};
