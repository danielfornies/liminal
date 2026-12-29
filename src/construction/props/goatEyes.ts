import { lerp } from '../../shared/math';
import { recordOf } from '../../shared/objects';
import type { Vec2, Vec3 } from '../../types/geometry';

/**
 * The eyes of the goat of hell: round and black, bulging out from under the brow in burning rims, and in each a bone pale
 * iris, the one cold thing down there. The pupil is a goat's, a black bar from one side to the other, with a thread of fire in it.
 */

/** How far an eye is from its middle to its lids, in metres. */
export const goatEyeLong = 0.0317;

/** What an eye is drawn in, from its middle outwards. */
export const goatEyeParts = ['thread', 'pupil', 'edge', 'iris', 'ball', 'rim'] as const;
export type GoatEyePart = (typeof goatEyeParts)[number];

/** How flat it bulges: the radius of the ball it is cut from, in lengths of `goatEyeLong`. */
const roundness = 1.18;
const outBy = (off: number): number => Math.sqrt(roundness ** 2 - off ** 2) - Math.sqrt(roundness ** 2 - 1);

/** How far from the middle the end of a part lies at an angle round it, in lengths of `goatEyeLong`. */
type Outline = (angle: number) => number;

/** A lying bar with its corners rounded, half as wide and high as `half`. */
const barOf =
    ([wide, high]: Vec2): Outline =>
    (angle) =>
        ((Math.abs(Math.cos(angle)) / wide) ** 5 + (Math.abs(Math.sin(angle)) / high) ** 5) ** (-1 / 5);
const pupil = barOf([0.82, 0.21]);
/** From the pupil out to the lids, `share` of the way. */
const outFrom =
    (share: number): Outline =>
    (angle) =>
        lerp(pupil(angle), 1, share);

const outlines: Record<GoatEyePart, Outline> = {
    thread: barOf([0.6, 0.032]),
    pupil,
    edge: outFrom(0.1),
    iris: outFrom(0.46),
    ball: outFrom(0.87),
    rim: outFrom(1),
};

const turns = 36;

/** The triangles of each part of an eye, in metres: x across, level with the ground, y up and z the way it looks. */
export const goatEyeTriangles = (): Record<GoatEyePart, [Vec3, Vec3, Vec3][]> => {
    const point = (outline: Outline | undefined, turn: number): Vec3 => {
        const angle = (turn / turns) * Math.PI * 2;
        const off = outline?.(angle) ?? 0;
        return [Math.cos(angle) * off * goatEyeLong, Math.sin(angle) * off * goatEyeLong, outBy(off) * goatEyeLong];
    };
    return recordOf(goatEyeParts, (part) => {
        const inner = outlines[goatEyeParts[goatEyeParts.indexOf(part) - 1]];
        const outer = outlines[part];
        return Array.from({ length: turns }, (_, turn): [Vec3, Vec3, Vec3][] => {
            const [from, to, next] = [point(inner, turn), point(outer, turn), point(outer, turn + 1)];
            const across: [Vec3, Vec3, Vec3] = [from, to, next];
            return inner ? [across, [from, next, point(inner, turn + 1)]] : [across];
        }).flat();
    });
};
