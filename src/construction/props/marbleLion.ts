import type { MaterialKey } from '../../materials/materialCatalog';
import { hashUnit } from '../../shared/random';
import { cross, dot, plus, unit } from '../../shared/vectors';
import type { PropPlacement, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { cutTo } from '../sculpt/cuts';
import { scanMesh } from '../sculpt/scans';
import { above, ellipsoid, type Field, roundCone, type Solid, smoothUnion, subtract, valueNoise } from '../sculpt/sdf';
import type { SculptedMesh } from '../sculpt/surfaceNets';

/**
 * A lion as large as life, lying with its forepaws stretched ahead of it and its head up, carved in one block with the slab
 * it lies on. Its face is a sculpture scanned as it was modelled (`maneLion` in `design/scans.ts`), and the body and
 * the mane that runs back from it are sculpted to carry it. It faces +z, its slab on y = 0.
 */

/** Where the scanned face sits, by the foot of its bust, and how much larger than it was modelled. */
const face = { at: [0, 0.42, 0.79], scale: 1.06 } as const satisfies { at: Vec3; scale: number };

/** Half the slab it lies on, across and along, how high that is, and where the middle of it lies. */
export const lionSlab = { half: [0.66, 1.42], height: 0.12, along: 0.02 } as const;

/** A rod through each point in turn, melted into one, its radius easing from one entry to the next. */
const chain = (points: readonly Vec3[], radii: readonly number[], blend = 0.01): Solid =>
    smoothUnion(
        blend,
        ...points.slice(1).map((point, index) => roundCone(points[index], point, radii[index], radii[index + 1])),
    );

const bothSides = (part: (side: -1 | 1) => Solid[]): Solid[] => [...part(-1), ...part(1)];

/** A paw set down at `at`, `long` from its heel to its claws: four toes with a furrow between each. */
const paw = ([x, z]: readonly [number, number], long: number): Solid[] => [
    ellipsoid([x, 0.078, z - long * 0.18], [0.094, 0.076, long * 0.46]),
    ...[-1.5, -0.5, 0.5, 1.5].map((toe) => {
        const ahead = z + long * (Math.abs(toe) > 1 ? 0.2 : 0.29);
        return roundCone([x + toe * 0.042, 0.078, ahead - long * 0.24], [x + toe * 0.048, 0.046, ahead], 0.036, 0.04);
    }),
];

/** The tail, which comes round the haunch and lies along the slab, a tuft at its end. */
const tailSolid = (): Solid => {
    const tail = chain(
        [
            [0, 0.44, -1.04],
            [0.02, 0.32, -1.15],
            [0.06, 0.18, -1.22],
            [0.14, 0.08, -1.26],
            [0.26, 0.045, -1.26],
            [0.38, 0.042, -1.21],
            [0.48, 0.042, -1.1],
            [0.545, 0.042, -0.95],
            [0.57, 0.042, -0.78],
            [0.57, 0.042, -0.62],
        ],
        [0.06, 0.05, 0.046, 0.043, 0.04, 0.038, 0.036, 0.034, 0.032, 0.03],
        0.02,
    );
    const tuft = ellipsoid([0.565, 0.05, -0.5], [0.05, 0.045, 0.14]);
    return smoothUnion(0.03, tail, tuft);
};

/** Everything but the mane: the trunk from the withers to the rump, the haunches and the four legs. */
const bodySolid = (): Solid => {
    const trunk = smoothUnion(
        0.16,
        ellipsoid([0, 0.46, 0.3], [0.265, 0.33, 0.42]),
        ellipsoid([0, 0.42, -0.2], [0.235, 0.3, 0.52]),
        ellipsoid([0, 0.41, -0.8], [0.225, 0.3, 0.32]),
        roundCone([0, 0.69, 0.28], [0, 0.63, -0.72], 0.07, 0.06),
        ellipsoid([0, 0.2, -0.3], [0.24, 0.19, 0.6]),
    );
    const muscles = bothSides((side) => [
        // The shoulder and the upper arm, laid back along the ribs to the elbow.
        ellipsoid([side * 0.235, 0.46, 0.4], [0.1, 0.27, 0.2], [0, 0.93, -0.36]),
        roundCone([side * 0.27, 0.42, 0.46], [side * 0.29, 0.16, 0.22], 0.115, 0.085),
        // The haunch, a great flat round with the knee ahead of it.
        ellipsoid([side * 0.27, 0.34, -0.74], [0.125, 0.29, 0.34], [0, 0.96, 0.27]),
        roundCone([side * 0.31, 0.33, -0.62], [side * 0.36, 0.2, -0.32], 0.15, 0.1),
    ]);
    const forelegs = bothSides((side) => [
        chain(
            [
                [side * 0.29, 0.14, 0.2],
                [side * 0.275, 0.12, 0.5],
                [side * 0.24, 0.092, 0.86],
                [side * 0.225, 0.085, 1.02],
            ],
            [0.092, 0.096, 0.07, 0.068],
        ),
    ]);
    const hindLegs = bothSides((side) => [
        // The shank back from the knee to the hock, and the long foot forward along the ground.
        roundCone([side * 0.38, 0.18, -0.3], [side * 0.37, 0.09, -0.84], 0.095, 0.07),
        roundCone([side * 0.4, 0.075, -0.84], [side * 0.44, 0.07, -0.34], 0.06, 0.062),
    ]);
    const massed = smoothUnion(0.055, smoothUnion(0.08, trunk, ...muscles), ...forelegs, ...hindLegs);
    const paws = bothSides((side) => [...paw([side * 0.22, 1.1], 0.3), ...paw([side * 0.45, -0.2], 0.27)]);
    const furrows = smoothUnion(
        0.008,
        ...bothSides((side) => [
            // Between the haunch and the flank.
            chain(
                [
                    [side * 0.27, 0.6, -0.5],
                    [side * 0.315, 0.44, -0.4],
                    [side * 0.345, 0.3, -0.26],
                ],
                [0.008, 0.018, 0.008],
            ),
        ]),
    );
    return subtract(smoothUnion(0.022, massed, ...paws, tailSolid()), furrows, 0.025);
};

/** What the locks of the mane lie on: the back of the head, the neck down to the withers, and the chest under the beard. */
const maneBed = (): Solid =>
    smoothUnion(
        0.14,
        ellipsoid([0, 0.87, 0.58], [0.25, 0.3, 0.24]),
        ellipsoid([0, 0.68, 0.42], [0.3, 0.34, 0.32]),
        ellipsoid([0, 0.63, 0.2], [0.2, 0.2, 0.26]),
        ellipsoid([0, 0.45, 0.64], [0.23, 0.27, 0.23]),
    );

/** The unit gradient of a field: the way out of the solid at a point on its surface. */
const outwardAt = (field: Field, [x, y, z]: Vec3): Vec3 => {
    const step = 0.004;
    return unit([
        field(x + step, y, z) - field(x - step, y, z),
        field(x, y + step, z) - field(x, y - step, z),
        field(x, y, z + step) - field(x, y, z - step),
    ]);
};

/** `point` drawn onto the surface of a solid. */
const ontoSurface = (field: Field, point: Vec3): Vec3 => {
    let at = point;
    for (let turn = 0; turn < 5; turn++) at = plus(at, outwardAt(field, at), -field(...at));
    return at;
};

/** How many locks the mane is combed into, how long each is, and its thickness from its root to its tip. */
const locks = { count: 230, long: 0.3, reach: 0.09, thick: [0.022, 0.034, 0.036, 0.033, 0.026, 0.017, 0.006] } as const;

/** Which way a lock lies at `at`, where the bed faces `out`: back over the crown, and the lower down, the more it hangs. */
const combed = ([x, y, z]: Vec3, out: Vec3): Vec3 => {
    const hang = 0.3 + 1.5 * Math.min(1, Math.max(0, (1.05 - y) / 0.6));
    const wish: Vec3 = [x * 0.9, -hang, z > 0.7 ? -0.15 : -0.9];
    const along = unit(plus(wish, out, -dot(wish, out)));
    // Neighbouring locks wave together, as hair does.
    const wave = Math.sin(y * 13 + valueNoise(x * 3, y * 3, z * 3) * 4) * 0.55;
    return unit(plus(along, cross(out, along), wave));
};

/** A tapering lock that begins at `root` on the bed and lies along it. */
const lockFrom = (field: Field, root: Vec3, index: number): Solid => {
    const long = locks.long * (0.7 + hashUnit(index, 'long') * 0.6);
    const thick = 0.8 + hashUnit(index, 'thick') * 0.5;
    const points: Vec3[] = [];
    let at = root;
    for (const [step] of locks.thick.entries()) {
        const out = outwardAt(field, at);
        const share = step / (locks.thick.length - 1);
        points.push(plus(at, out, 0.004 + 0.02 * Math.sin(share * Math.PI * 0.9)));
        at = ontoSurface(field, plus(at, combed(at, out), long / (locks.thick.length - 1)));
    }
    return chain(
        points,
        locks.thick.map((radius) => radius * thick),
        0.004,
    );
};

/** The mane: its bed combed all over into locks, but where the face covers it and where it runs into the trunk. */
const maneSolid = (): Solid => {
    const bed = maneBed();
    const roots = Array.from({ length: locks.count }, (_, index): Vec3 => {
        // Points spread evenly round a ball, drawn onto the bed.
        const up = 1 - (2 * (index + 0.5)) / locks.count;
        const round = index * Math.PI * (3 - Math.sqrt(5));
        const level = Math.sqrt(1 - up * up) * 0.45;
        return ontoSurface(bed.field, [level * Math.sin(round), 0.68 + up * 0.56, 0.44 + level * Math.cos(round)]);
    });
    const combedOver = roots.flatMap((root, index) => {
        const [, y, z] = root;
        return y < 0.27 || (z > 0.74 && y > 0.66) ? [] : [lockFrom(bed.field, root, index)];
    });
    const hair = smoothUnion(0.007, bed, ...combedOver);
    return {
        ...hair,
        // No lock stands further off its bed than this, nor is one worked out where none can be.
        field: (x, y, z) => {
            const off = bed.field(x, y, z);
            return off > locks.reach || off < -0.02 ? off - 0.02 : hair.field(x, y, z);
        },
    };
};

/** The scanned face, without the foot of its bust. */
const faceMesh = (): SculptedMesh => cutTo(scanMesh('maneLion', true), [{ along: [0, 1, 0], from: 0.075 }]);

/** The marble lion at `placement`, the foot of its slab on the ground there. */
export const addMarbleLion = (context: ChunkContext, placement: PropPlacement, material: MaterialKey): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const { half, height, along } = lionSlab;
        mesh.roundedBox(material, [-half[0], 0, along - half[1]], [half[0], height, along + half[1]], 0.012, 1);
        mesh.withoutRefinement(() => {
            mesh.withFrame(
                { position: [0, 0], turns: 0 },
                () => {
                    mesh.sculpture(material, 'marbleLion:body', 0.027, () => above(bodySolid(), -0.01));
                    mesh.sculpture(material, 'marbleLion:mane', 0.018, maneSolid);
                },
                height,
            );
            mesh.withFrame(
                { position: [face.at[0], face.at[2]], turns: 0, pose: { scale: face.scale } },
                () => mesh.faceted(material, 'marbleLion:face', faceMesh),
                height + face.at[1],
            );
        });
    });
