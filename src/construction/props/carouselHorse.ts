import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { stud, thinRing } from '../elements/fixings';
import { type Cut, cutTo, joined, laidOver, largestPiece, parted } from '../sculpt/cuts';
import { scanMesh } from '../sculpt/scans';
import type { SculptedMesh } from '../sculpt/surfaceNets';

/** How far the rearing horse is tipped forward, so that it leaps. */
const leap = 0.7;
/** The top of the plinth it was cast on, in its own metres. */
const plinth = 0.2;
/** Where on the leaping horse the pole goes through, forward of its feet, and the height of its back there. */
const seat = [0.52, 0.95] as const;
/** The size of a horse on a ride beside the one it was cast from. */
const size = 0.78;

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
    return y0 + ((forward - x0) / (x1 - x0)) * (y1 - y0);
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

type HorsePart = 'coat' | 'hair' | 'hooves' | 'cloth' | 'edging' | 'seat' | 'girth' | 'bridle';

/** The leaping horse in the parts it is painted in, its tack cut out of its own surface so that it fits. */
const horseParts = (fine: boolean): Record<HorsePart, SculptedMesh> => {
    const cast = largestPiece(cutTo(scanMesh('rearingHorse', fine), [above(plinth)]));
    const horse = { positions: leaping(cast.positions, seat), normals: leaping(cast.normals, [0, 0]) };
    const [hair, skin] = parted(horse, (middle) => isMane(middle) || isTail(middle));
    const strap = (thickness: number, ...bands: Cut[][]): SculptedMesh =>
        joined(bands.map((band) => laidOver(cutTo(skin, band), thickness)));
    // The hind hooves stood on the plinth, so they are cut level with it, and the lifted ones level with the ground.
    const hindHoof = plinth + 0.07 - seat[0] * sine - seat[1] * cosine;
    return {
        coat: joined([
            cutTo(skin, [forward(0), above(-0.53)]),
            cutTo(skin, [behind(0), { along: [sine, cosine, 0], from: hindHoof }]),
        ]),
        hair,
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

export type HorsePaint = {
    coat: MaterialKey;
    saddle: MaterialKey;
    /** Whether its saddle and gilding are gone. */
    bare?: boolean;
    /** Which way it throws its head, from -1 to 1: its mane blows to one side or the other. */
    toss?: number;
    /** Whether it is seen alone and close, and so drawn finely. */
    fine?: boolean;
};

const darkCoats: readonly MaterialKey[] = ['darkPaint', 'fairPlum', 'fairSoot'];

/**
 * What a horse, its saddle and the gilding of a tossed head count for in how crowded their room is, however
 * finely they are drawn.
 */
const weights = { horse: 473.388, tack: 44, crown: 12 };

/**
 * A carousel horse with its pole through its saddle at height `y`, leaping towards +x: a carved and painted
 * coat, a blown mane, gilt hooves, and a saddle, cloth and bridle that follow its body.
 */
export const drawCarouselHorse = (
    context: ChunkContext,
    y: number,
    { coat, saddle, bare = false, toss = 0, fine = false }: HorsePaint,
): void => {
    const { mesh } = context;
    const flipped = toss > 0;
    const hair: MaterialKey = darkCoats.includes(coat) ? 'fairCream' : Math.abs(toss) > 0.6 ? 'gold' : 'darkPaint';
    const draw = (part: HorsePart, material: MaterialKey, weight = 0): void =>
        mesh.faceted(
            material,
            `carouselHorse:${part}:${fine}:${flipped}`,
            () => (flipped ? mirrored(partsOf(fine)[part]) : partsOf(fine)[part]),
            weight,
        );
    mesh.withFrame(
        { position: [0, 0], turns: 0, pose: { scale: size } },
        () => {
            draw('coat', coat, weights.horse);
            draw('hair', hair);
            draw('hooves', bare ? 'metalDark' : 'gold');
            if (bare) return;

            draw('cloth', saddle, weights.tack);
            draw('edging', 'gold');
            draw('seat', 'grandLeather');
            draw('girth', 'gold');
            draw('bridle', 'gold', flipped ? weights.crown : 0);
        },
        y,
    );
    if (!bare) context.withDetail('horse', () => drawTack(context, y, flipped ? 1 : -1), true);
};

/** The raised ends of a horse's saddle, its stirrups, and its reins to a head turned to the side `turned`. */
const drawTack = (context: ChunkContext, y: number, turned: -1 | 1): void => {
    const { mesh } = context;
    mesh.ellipsoid('grandLeather', [-0.11, y + 0.06, 0], [0.02, 0.05, 0.085], [0, 1, 0], 0, 5);
    mesh.ellipsoid('grandLeather', [0.09, y + 0.05, 0], [0.018, 0.045, 0.045], [0, 1, 0], 0, 5);
    for (const side of [-1, 1]) {
        const bit: Vec3 = [0.59, y - 0.005, turned * 0.07 + side * 0.045];
        const neck: Vec3 = [0.34, y + 0.06, side * 0.1];
        mesh.tube('gold', bit, neck, 0.004, 3);
        mesh.tube('gold', neck, [0.1, y + 0.07, side * 0.02], 0.004, 3);
        stud(mesh, 'gold', bit, 0.022);
        mesh.tube('gold', [0, y - 0.05, side * 0.16], [0.01, y - 0.3, side * 0.18], 0.004, 3);
        thinRing(mesh, 'gold', [0.01, y - 0.33, side * 0.18], 0.03, 'z');
    }
};
