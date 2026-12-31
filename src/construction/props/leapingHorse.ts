import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import { type Cut, cutTo, joined, laidOver, largestPiece, parted } from '../sculpt/cuts';
import { scanMesh } from '../sculpt/scans';
import type { SculptedMesh } from '../sculpt/surfaceNets';

/** How far the rearing horse is tipped forward, so that it leaps. */
const leap = 0.7;
/** The top of the plinth it was cast on, in its own metres. */
const plinth = 0.2;
/** Where on the leaping horse the pole goes through, forward of its feet, and the height of its back there. */
const seat = [0.52, 0.95] as const;

const cosine = Math.cos(leap);
const sine = Math.sin(leap);

/** Turned from standing up facing +z to leaping towards +x. */
const leaping = (values: Float32Array, [forward, up]: Readonly<Vec2>): Float32Array => {
    const turned = new Float32Array(values.length);
    for (let index = 0; index < values.length; index += 3) {
        const [x, y, z] = [values[index], values[index + 1], values[index + 2]];
        turned[index] = y * sine + z * cosine - forward;
        turned[index + 1] = y * cosine - z * sine - up;
        turned[index + 2] = -x;
    }
    return turned;
};

/** `mesh` seen in a mirror that stands along it, its left side its right. */
const mirrored = ({ positions, normals }: SculptedMesh): SculptedMesh => {
    const across = (values: Float32Array): Float32Array =>
        values.map((_, index) => {
            const corner = Math.floor(index / 3);
            // The last two corners of each triangle change places, so it still faces outwards.
            const from = corner % 3 === 0 ? corner : corner % 3 === 1 ? corner + 1 : corner - 1;
            return values[from * 3 + (index % 3)] * (index % 3 === 2 ? -1 : 1);
        });
    return { positions: across(positions), normals: across(normals) };
};

/** The crest of its neck from the withers to the brow, forward and up: hair stands above it. */
const crest: readonly Vec2[] = [
    [0.18, 0.02],
    [0.26, 0.11],
    [0.38, 0.21],
    [0.52, 0.28],
    [0.66, 0.29],
    [0.78, 0.24],
    [0.85, 0.12],
];

const crestAt = (forward: number): number => {
    const next = crest.findIndex(([x]) => x >= forward);
    if (next < 1) return next < 0 ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;

    const [[x0, y0], [x1, y1]] = [crest[next - 1], crest[next]];
    return lerp(y0, y1, (forward - x0) / (x1 - x0));
};

const isMane = ([x, y, z]: Vec3): boolean =>
    x > 0.18 && y > -0.02 && (y > crestAt(x) || (y > 0.1 && Math.abs(z) > 0.12));

/** Its tail stands out behind the rump, then falls beside its hind legs. */
const isTail = ([x, y, z]: Vec3): boolean =>
    x < -0.55 || (x < -0.51 && y > -0.03 && Math.abs(z) < 0.05) || (x < -0.15 && y < -0.22 && z < -0.26);

const forward = (from: number): Cut => ({ along: [1, 0, 0], from });
const behind = (to: number): Cut => ({ along: [-1, 0, 0], from: -to });
const above = (from: number): Cut => ({ along: [0, 1, 0], from });
const below = (to: number): Cut => ({ along: [0, -1, 0], from: -to });
/** Between two slanted planes, down from the withers to the front of the chest. */
const chestStrap: Cut[] = [
    { along: [0.72, 0.69, 0], from: 0.155 },
    { along: [-0.72, -0.69, 0], from: -0.19 },
    forward(0.15),
    behind(0.5),
    above(-0.24),
    below(0.06),
];

export type HorsePart = 'coat' | 'mane' | 'tail' | 'hooves' | 'cloth' | 'edging' | 'seat' | 'girth' | 'bridle';

/** The leaping horse in the parts it is painted in, its tack cut out of its own surface so that it fits. */
const horseParts = (fine: boolean): Record<HorsePart, SculptedMesh> => {
    const cast = largestPiece(cutTo(scanMesh('rearingHorse', fine), [above(plinth)]));
    const horse = { positions: leaping(cast.positions, seat), normals: leaping(cast.normals, [0, 0]) };
    const [mane, maneless] = parted(horse, isMane);
    const [tail, skin] = parted(maneless, isTail);
    const strap = (thickness: number, ...bands: Cut[][]): SculptedMesh =>
        joined(bands.map((band) => laidOver(cutTo(skin, band), thickness)));
    // The hind hooves stood on the plinth, so they are cut level with it, and the lifted ones level with the ground.
    const hindHoof = plinth + 0.07 - seat[0] * sine - seat[1] * cosine;
    return {
        coat: joined([
            cutTo(skin, [forward(0), above(-0.53)]),
            cutTo(skin, [behind(0), { along: [sine, cosine, 0], from: hindHoof }]),
        ]),
        mane,
        tail,
        hooves: joined([
            cutTo(skin, [forward(0), below(-0.53)]),
            cutTo(skin, [behind(0), { along: [-sine, -cosine, 0], from: -hindHoof }]),
        ]),
        cloth: strap(0.012, [forward(-0.2), behind(0.17), above(-0.22)]),
        edging: strap(
            0.016,
            [forward(-0.22), behind(-0.195), above(-0.24)],
            [forward(0.165), behind(0.19), above(-0.24)],
            [forward(-0.2), behind(0.17), above(-0.24), below(-0.215)],
        ),
        seat: strap(0.03, [forward(-0.13), behind(0.1), above(-0.1)]),
        girth: strap(0.007, [forward(-0.03), behind(0.01), below(-0.2)], chestStrap),
        bridle: strap(
            0.008,
            [forward(0.68), above(-0.02), below(0.005)],
            [forward(0.65), above(0.12), below(0.145)],
            [forward(0.74), behind(0.765), above(0), below(0.125)],
        ),
    };
};

const made = new Map<boolean, Record<HorsePart, SculptedMesh>>();

const partsOf = (fine: boolean): Record<HorsePart, SculptedMesh> => {
    const parts = made.get(fine) ?? horseParts(fine);
    made.set(fine, parts);
    return parts;
};

/** What each part of the horse is made of, leaving out what it has lost. */
export type HorseColours = { coat: MaterialKey } & Partial<Record<HorsePart, MaterialKey>>;

/**
 * The leaping horse at its full size, nearly two metres long, its back at the origin and its nose towards +x. `flipped`
 * blows its mane and turns its head to its other side, and `fine` is for one that is seen alone.
 */
export const drawLeapingHorse = (
    mesh: MeshBatcher,
    colours: HorseColours,
    { fine = false, flipped = false }: { fine?: boolean; flipped?: boolean } = {},
): void => {
    for (const [part, material] of Object.entries(colours) as [HorsePart, MaterialKey][])
        mesh.faceted(material, `leapingHorse:${part}:${fine}:${flipped}`, () => {
            const shape = partsOf(fine)[part];
            return flipped ? mirrored(shape) : shape;
        });
};
