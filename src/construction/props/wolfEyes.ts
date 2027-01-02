import { minus, times } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { BeastEye } from './beastPieces';
import type { WolfEyeShape } from './wolfBuilds';

/**
 * The lit eyes of a wolf that is alive; one of stone has none. They are not lamps but eyes, long and narrow under a
 * scowl, their inner corners drawn down to the nose and their outer ones up to the temples, or sunk small into the skull, as each
 * breed has them (`wolfBuilds.ts`). They have no pupil and no
 * iris, only the burning, hottest down the middle.
 */

/** How much of its length and height its hot heart fills, and the embers round that. */
const fills = { heart: [0.7, 0.3], embers: [0.86, 0.64] } as const satisfies Record<string, Vec2>;
/** How far the ball of it stands out in its middle. */
const bulge = 0.2;

/** What an eye is drawn in: the hot heart of it, the embers round that, and the rim that has all but gone out. */
export const wolfEyeParts = ['heart', 'embers', 'rim'] as const;
export type WolfEyePart = (typeof wolfEyeParts)[number];

/** The triangles of each part of an eye, in metres: x to its temple, y up and z the way it looks. */
export const wolfEyeTriangles = ({
    long: metres,
    lids,
    middle,
    slant,
}: WolfEyeShape): Record<WolfEyePart, [Vec3, Vec3, Vec3][]> => {
    const point = ([x, y]: Vec2, out: number): Vec3 => times([x, y, out * bulge], metres);
    const lying = ([long, high]: Vec2, out: number): Vec3[] =>
        lids.map(([x, y]) => {
            const along = x - middle[0];
            const over = y - middle[1] - along * slant;
            return point([middle[0] + along * long, middle[1] + along * long * slant + over * high], out);
        });
    const [heart, embers, rim] = [lying(fills.heart, 0.85), lying(fills.embers, 0.5), lying([1, 1], 0)];
    const pairs = lids.map((_, index): Vec2 => [index, (index + 1) % lids.length]);
    const band = (inner: readonly Vec3[], outer: readonly Vec3[]) =>
        pairs.flatMap(([index, next]): [Vec3, Vec3, Vec3][] => [
            [inner[index], outer[next], inner[next]],
            [inner[index], outer[index], outer[next]],
        ]);
    return {
        heart: pairs.map(([index, next]) => [point(middle, 1), heart[index], heart[next]]),
        embers: band(heart, embers),
        rim: band(embers, rim),
    };
};

/** `eye` seen from `from`, as the piece that carries it is. */
export const eyeFrom = (eye: BeastEye, from: Vec3): BeastEye => ({ ...eye, at: minus(eye.at, from) });
