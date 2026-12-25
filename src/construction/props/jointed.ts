import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp } from '../../shared/math';
import type { Vec3 } from '../../types/geometry';
import { dot } from './dreamer/stone';
import { cross, minus, plus, times, unit } from './figures';

/** Bodies in pieces, each told from its own joint: how a piece stands, and how its bones are bent to reach. */

/** Where a piece's joint is, from the ground the body stands on, and how the piece is turned about it. */
export type PieceStance = { at: Vec3; turn: Quaternion };

/** The turn of a bone that hangs down `along`, its front towards `ahead`. */
export const hanging = (along: Vec3, ahead: Vec3): Quaternion => {
    const up = times(unit(along), -1);
    const front = Math.abs(dot(up, unit(ahead))) > 0.97 ? ([0, 1, 0] satisfies Vec3) : ahead;
    const forward = unit(minus(front, times(up, dot(front, up))));
    const right = cross(up, forward);
    const basis = new Matrix4().makeBasis(new Vector3(...right), new Vector3(...up), new Vector3(...forward));
    return new Quaternion().setFromRotationMatrix(basis);
};

/** The joint between two bones `long` and `short` from `from` to `to`, bent towards `hint`, and where the second ends. */
export const bent = (from: Vec3, to: Vec3, long: number, short: number, hint: Vec3): { joint: Vec3; end: Vec3 } => {
    const way = minus(to, from);
    const straight = Math.max(Math.hypot(...way), 1e-6);
    const reach = clamp(straight, Math.abs(long - short) + 1e-3, long + short - 1e-3);
    const along = times(way, 1 / straight);
    const aside = unit(minus(hint, times(along, dot(hint, along))));
    const down = (long * long + reach * reach - short * short) / (2 * reach);
    const out = Math.sqrt(Math.max(0, long * long - down * down));
    return { joint: plus(from, plus(times(along, down), times(aside, out))), end: plus(from, times(along, reach)) };
};

export const xAxis = new Vector3(1, 0, 0);
export const yAxis = new Vector3(0, 1, 0);
export const zAxis = new Vector3(0, 0, 1);
/** Leant forwards by `lean` radians, and tipped to one side by `roll`. */
export const leaning = (lean: number, roll = 0): Quaternion =>
    new Quaternion().setFromAxisAngle(zAxis, roll).multiply(new Quaternion().setFromAxisAngle(xAxis, lean));

/** Where a point told from a piece's joint is, for that piece as it stands. */
export const fromPiece = ({ at, turn }: PieceStance, point: Vec3): Vec3 => {
    const { x, y, z } = new Vector3(...point).applyQuaternion(turn);
    return [at[0] + x, at[1] + y, at[2] + z];
};
