import type { PropDecay } from '../construction/sculpt/propDecay';
/** `[x, y]`. */
export type Vec2 = [number, number];

/** `[x, y, z]`, in metres. */
export type Vec3 = [number, number, number];

/** An axis-aligned rectangle on the floor plane, in metres, with `x0 <= x1` and `z0 <= z1`. */
export type Rect = { x0: number; z0: number; x1: number; z1: number };

/** Rotation around the vertical axis, in quarter turns. */
export type QuarterTurns = 0 | 1 | 2 | 3;

/**
 * A prop knocked out of true, for scenes that are not quite right. About the prop's origin, in order:
 * `scale` grows or shrinks it, `roll` tips it sideways about its front-to-back axis (π hangs it upside
 * down), `pitch` tips it forwards about its side-to-side axis, and `yaw` turns it freely on top of its
 * quarter turns. Angles in radians.
 */
export type PropPose = { yaw?: number; pitch?: number; roll?: number; scale?: number };

/**
 * Where a prop stands: its origin on the floor and which way its front (+z) faces. `elevation` lifts it,
 * onto a platform say; without it a prop stands on the ground beneath it. A `pose` sets it askew.
 */
export type PropPlacement = {
    position: Vec2;
    turns: QuarterTurns;
    elevation?: number;
    pose?: PropPose;
    /**
     * How the dream has got at the prop (see `construction/sculpt/propDecay.ts`), or `'whole'` to keep it
     * whole; left out, strange places decide for themselves (see `ChunkContext.withFrame`).
     */
    decay?: PropDecay | 'whole';
};

export type Axis = 'x' | 'z';
