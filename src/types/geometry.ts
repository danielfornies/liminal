/** `[x, y]`. */
export type Vec2 = [number, number];

/** `[x, y, z]`, in metres. */
export type Vec3 = [number, number, number];

/** An axis-aligned rectangle on the floor plane, in metres, with `x0 <= x1` and `z0 <= z1`. */
export type Rect = { x0: number; z0: number; x1: number; z1: number };

/** Rotation around the vertical axis, in quarter turns. */
export type QuarterTurns = 0 | 1 | 2 | 3;

/** Where a prop stands: its origin on the floor and which way its front (+z) faces. */
export type PropPlacement = { position: Vec2; turns: QuarterTurns };

export type Axis = 'x' | 'z';
