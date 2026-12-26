import { Euler, Vector3 } from 'three';
import { clamp } from '../../../shared/math';
import { cross, dot, minus, plus, times, unit } from '../../../shared/vectors';
import type { Vec3 } from '../../../types/geometry';
import type { DreamerBody } from './poses';
import { type Part, type Stone, stoneOf } from './stone';

/** Where the statue's stones are set: the points of its trunk, its head and its limbs, however it bends. */

/** A point of the trunk: `u` across it towards +x, `v` up the spine from the hips and `w` out in front. */
export type TrunkFrame = (u: number, v: number, w: number) => Vec3;

/** The length of the spine every garment is cut for: along a bent back it is stretched or drawn in to fit. */
export const spineLength = 0.5;

export const trunkFrame = ({ hips, neck, up, twist, hunch }: DreamerBody): TrunkFrame => {
    const length = Math.hypot(...minus(neck, hips));
    const ahead = unit(cross([1, 0, 0], up));
    return (u, v, w) => {
        const share = clamp(v / spineLength, 0, 1);
        const turn = twist * share;
        const across = u * Math.cos(turn) + w * Math.sin(turn);
        const out = w * Math.cos(turn) - u * Math.sin(turn) - hunch * 4 * share * (1 - share);
        return plus(hips, plus(plus([across, 0, 0], times(up, (v * length) / spineLength)), times(ahead, out)));
    };
};

/** A point of the head: from its middle, +z the way the face looks. */
export const headFrame = ({ head: { at, turn } }: DreamerBody): TrunkFrame => {
    const euler = new Euler(...turn, 'YXZ');
    return (x, y, z) => {
        const point = new Vector3(x, y, z).applyEuler(euler);
        return plus(at, [point.x, point.y, point.z]);
    };
};

/** One end of a bar: half its width, half its depth, and how far its corners are turned about it. */
export type BarEnd = { at: Vec3; wide: number; deep: number; turn?: number };

/** A bar of `sides` planes from one end to the other, its depth lying towards `front`. */
export const bar = (part: Part, from: BarEnd, to: BarEnd, sides: number, front: Vec3 = [0, 0, 1]): Stone => {
    const along = unit(minus(to.at, from.at));
    const level = Math.abs(dot(along, unit(front))) > 0.95 ? ([0, 1, 0] satisfies Vec3) : front;
    const ahead = unit(minus(level, times(along, dot(along, level))));
    const across = cross(along, ahead);
    const ring = ({ at, wide, deep, turn = 0 }: BarEnd): Vec3[] =>
        Array.from({ length: sides }, (_, index) => {
            const angle = (index / sides) * Math.PI * 2 + turn;
            return plus(at, plus(times(ahead, Math.cos(angle) * deep), times(across, Math.sin(angle) * wide)));
        });
    return stoneOf(part, [...ring(from), ...ring(to)]);
};

/** A small slab lying on a surface at `at`, `wide` along `right` and `high` along `up`, half as much to each side. */
export const slab = (part: Part, at: Vec3, right: Vec3, up: Vec3, [wide, high, thick]: Vec3, slant = 0): Stone => {
    const [x, y] = [unit(right), unit(minus(up, times(unit(right), dot(up, unit(right)))))];
    const out = cross(x, y);
    return stoneOf(
        part,
        [-1, 1].flatMap((i) =>
            [-1, 1].flatMap((j) =>
                [-1, 1].map((k) =>
                    plus(
                        at,
                        plus(
                            plus(times(x, (i * wide) / 2), times(y, (j * high) / 2 + i * slant)),
                            times(out, (k * thick) / 2),
                        ),
                    ),
                ),
            ),
        ),
    );
};
