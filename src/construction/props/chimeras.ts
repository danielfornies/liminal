import { Euler, Quaternion, Vector3 } from 'three';
import type { ScanId } from '../../design/scans';
import type { MaterialKey } from '../../materials/materialCatalog';
import { onCircle } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { type Cut, cutTo, joined, trianglesWithin } from '../sculpt/cuts';
import { scanMesh } from '../sculpt/scans';
import { simplified } from '../sculpt/simplify';
import type { SculptedMesh } from '../sculpt/surfaceNets';
import { drawPlinth } from './sculptureProps';

/**
 * Sculptures put together out of the scanned ones (`design/scans.ts`), every one of them as it was carved: cut clean, turned,
 * and set where nobody meant it, with gilt at the seams. Each is thinned to about as many triangles as one scan has, so it
 * costs a room no more than a statue does.
 */

/**
 * A piece of a scan: what is left once `cuts` are made, both in the scan's own metres, moved so that `from` comes to `at`,
 * turned about it by `turn` (radians about x, y and z) and made `scale` times as large.
 */
type Piece = { scan: ScanId; cuts?: readonly Cut[]; from?: Vec3; at?: Vec3; turn?: Vec3; scale?: number };

/** Gilding round a seam: a hoop `radii` across from its middle, or, `filled`, a plate. */
type Seam = { at: Vec3; radii: Vec2; tilt?: Vec3; filled?: true };

/** How tall it stands, how far it reaches from its middle, what it is made of, where it is gilded, and any looking-glass in it. */
type Recipe = {
    height: number;
    reach: number;
    pieces: readonly Piece[];
    seams?: readonly Seam[];
    /** A sheet of looking-glass through the middle of it, `[wide, high]`, its two faces to either side. */
    glass?: Vec2;
};

const above = (from: number): Cut => ({ along: [0, 1, 0], from });
const below = (to: number): Cut => ({ along: [0, -1, 0], from: -to });
const right = (from: number): Cut => ({ along: [1, 0, 0], from });
const left = (to: number): Cut => ({ along: [-1, 0, 0], from: -to });
const forward = (from: number): Cut => ({ along: [0, 0, 1], from });

/** Where the god's arms leave his shoulders. */
const shoulder = 1.72;
const spread = [-0.95, -0.5, 0.42, 0.85] as const;

/** Bands of two sculptures turn about: the first, the second, the first again, each where it would have been. */
const bands = (first: Omit<Piece, 'cuts'>, second: Omit<Piece, 'cuts'>, [bottom, top]: Vec2, count: number) =>
    Array.from({ length: count }, (_, band): Piece => {
        const piece = band % 2 ? second : first;
        const [scale, lift, foot] = [piece.scale ?? 1, piece.at?.[1] ?? 0, piece.from?.[1] ?? 0];
        const heightOf = (share: number) => (bottom + (top - bottom) * share - lift) / scale + foot;
        const gap = 0.006 / scale;
        return { ...piece, cuts: [above(heightOf(band / count) + gap), below(heightOf((band + 1) / count) - gap)] };
    });

/** Directions spread evenly over a sphere, as seeds are over a sunflower. */
const allRound = (count: number): Vec3[] =>
    Array.from({ length: count }, (_, index) => {
        const y = 1 - ((index + 0.5) / count) * 2;
        return onCircle(index * Math.PI * (3 - Math.sqrt(5)), Math.sqrt(1 - y * y), y);
    });

const chimeras = {
    /** The god from the sea, with ten arms, all of them throwing. */
    manyArms: {
        height: 2.63,
        reach: 0.75,
        pieces: [
            { scan: 'artemisionBronze' },
            ...spread.flatMap((angle): Piece[] => [
                {
                    scan: 'artemisionBronze',
                    cuts: [right(0.17), above(1.45)],
                    from: [0.17, shoulder, 0],
                    at: [0.17, shoulder, -0.05],
                    turn: [0, 0.1, angle],
                },
                {
                    scan: 'artemisionBronze',
                    cuts: [left(-0.17), above(1.45)],
                    from: [-0.17, shoulder, 0],
                    at: [-0.17, shoulder, -0.05],
                    turn: [0, -0.1, -angle],
                },
            ]),
        ],
    },
    /** A young man as far as the neck. From there on he is a shark, coming up for air. */
    sharkYouth: {
        height: 2.36,
        reach: 0.5,
        pieces: [
            { scan: 'youth', cuts: [below(1.6)] },
            {
                scan: 'bronzeShark',
                cuts: [forward(-0.02), above(0.425)],
                from: [0, 0.55, -0.02],
                at: [0.115, 1.47, 0.02],
                turn: [-Math.PI / 2 + 0.12, 0, 0],
            },
        ],
        seams: [{ at: [0.115, 1.475, 0.015], radii: [0.155, 0.14] }],
    },
    /** An emperor with his head open at the brow, a philosopher rising out of it, open too, and so on up to a cat. */
    openHeads: {
        height: 1.16,
        reach: 0.3,
        pieces: [
            { scan: 'napoleonBosio', cuts: [below(0.49)] },
            {
                scan: 'plato',
                cuts: [above(0.17), below(0.385)],
                from: [0, 0.17, 0],
                at: [0, 0.455, -0.01],
                scale: 0.98,
            },
            {
                scan: 'aphrodite',
                cuts: [above(0.25), below(0.45)],
                from: [0, 0.25, 0],
                at: [0, 0.645, 0.01],
                scale: 0.86,
            },
            {
                scan: 'napoleon',
                cuts: [above(0.24), below(0.5)],
                from: [0, 0.24, 0],
                at: [0, 0.795, -0.01],
                scale: 0.54,
            },
            { scan: 'concreteCat', from: [0, 0, 0], at: [0, 0.925, -0.005], scale: 0.42 },
        ],
        seams: [
            { at: [0, 0.487, 0], radii: [0.088, 0.105] },
            { at: [0, 0.664, 0], radii: [0.082, 0.1] },
            { at: [0, 0.815, 0.005], radii: [0.075, 0.088] },
            { at: [0, 0.934, -0.01], radii: [0.052, 0.06], filled: true },
        ],
    },
    /** An emperor and a lion in slices, turn about, neither of whom has given way. */
    turnAbout: {
        height: 0.62,
        reach: 0.3,
        pieces: bands(
            { scan: 'napoleonBosio' },
            { scan: 'maneLion', from: [0, 0.07, 0], at: [0, 0, -0.02], scale: 0.96 },
            [0, 0.6],
            10,
        ),
        seams: Array.from(
            { length: 9 },
            (_, band): Seam => ({
                at: [0, ((band + 1) * 0.6) / 10, -0.02],
                radii: [0.07, 0.075],
                filled: true,
            }),
        ),
    },
    /** An elephant, and on its back everything smaller than itself, in order. */
    stack: {
        height: 4.05,
        reach: 1.15,
        pieces: [
            { scan: 'carvedElephant' },
            {
                scan: 'rhinoceros',
                cuts: [above(0.74)],
                from: [0, 0.74, 0],
                at: [0, 1.83, -0.1],
                turn: [0, 0.35, 0],
                scale: 0.82,
            },
            {
                scan: 'stridingEagle',
                cuts: [above(0.07)],
                from: [0, 0.07, 0],
                at: [0, 2.58, -0.12],
                turn: [0, -0.4, 0],
                scale: 0.85,
            },
            {
                scan: 'crouchingVenus',
                cuts: [above(0.1)],
                from: [0, 0.1, 0],
                at: [0.02, 3.13, 0.0],
                turn: [0, 0.8, 0],
                scale: 0.42,
            },
            { scan: 'concreteCat', at: [0.0, 3.48, -0.02], turn: [0, -0.3, 0], scale: 0.62 },
            { scan: 'ghostCrab', at: [0.0, 3.76, 0.05], turn: [0, 0.5, 0], scale: 0.42 },
        ],
    },
    /** One old face, looking every way there is. */
    faceBall: {
        height: 1.5,
        reach: 0.75,
        pieces: allRound(30).map(
            ([x, y, z]): Piece => ({
                scan: 'goethe',
                from: [0, 0.12, -0.03],
                at: [x * 0.6, 0.75 + y * 0.6, z * 0.6],
                turn: [-Math.asin(y), Math.atan2(x, z), 0],
                scale: 1.12,
            }),
        ),
    },
    /** Half of a goddess and half of a skeleton, on either side of a looking-glass that makes each of them whole. */
    halves: {
        height: 2.06,
        reach: 0.55,
        pieces: [
            { scan: 'venusDeMilo', cuts: [right(0)], from: [0, 0, 0], at: [0.012, 0, 0] },
            { scan: 'transi', cuts: [left(0)], from: [0, 0, 0], at: [-0.012, 0, 0], scale: 1.36 },
        ],
        glass: [0.95, 2.06],
    },
    /** Eight human legs, all of them going somewhere, and a horse to say where. */
    horseLegs: {
        height: 2.1,
        reach: 0.7,
        pieces: [
            ...[0, 1, 2, 3].map(
                (leg): Piece => ({
                    scan: 'artemisionBronze',
                    cuts: [below(1)],
                    turn: [0, (leg * Math.PI) / 4, 0],
                }),
            ),
            { scan: 'maneHorse', cuts: [above(0.1)], from: [0, 0.1, 0.02], at: [0, 0.84, -0.03], scale: 2 },
        ],
        seams: [{ at: [0, 0.985, 0], radii: [0.285, 0.285], filled: true }],
    },
} as const satisfies Record<string, Recipe>;
export type Chimera = keyof typeof chimeras;

/** Triangles of a chimera near by and far off. */
const fineness = { fine: 12_000, coarse: 4_000 } as const;

/** `mesh` moved, turned and scaled as its piece says. */
const set = ({ positions, normals }: SculptedMesh, { from, at, turn, scale }: Piece): SculptedMesh => {
    const [origin, place] = [new Vector3(...(from ?? [0, 0, 0])), new Vector3(...(at ?? from ?? [0, 0, 0]))];
    const turned = new Quaternion().setFromEuler(new Euler(...(turn ?? [0, 0, 0]), 'YXZ'));
    const point = new Vector3();
    const [moved, faced] = [new Float32Array(positions.length), new Float32Array(normals.length)];
    for (let index = 0; index < positions.length; index += 3) {
        point.fromArray(positions, index).sub(origin).applyQuaternion(turned);
        point
            .multiplyScalar(scale ?? 1)
            .add(place)
            .toArray(moved, index);
        point.fromArray(normals, index).applyQuaternion(turned).toArray(faced, index);
    }
    return { positions: moved, normals: faced };
};

/** A chimera's stone in one piece, near by or far off. */
export const chimeraMesh = (kind: Chimera, fine: boolean): SculptedMesh => {
    const { pieces }: Recipe = chimeras[kind];
    // Most are made of one scan or two, many times over.
    const loose = new Map<string, SculptedMesh>();
    const looseOf = (scan: ScanId, isFine: boolean): SculptedMesh => {
        const name = `${scan}:${isFine}`;
        const known = loose.get(name) ?? scanMesh(scan, isFine);
        loose.set(name, known);
        return known;
    };
    const whole = pieces.map(({ scan }) => looseOf(scan, fine));
    const kept = pieces.map(({ cuts = [] }, index) => trianglesWithin(whole[index], cuts));
    // A large piece keeps more of its triangles than a small one, and all of them together as many as they may.
    const weighed = pieces.reduce((sum, { scale = 1 }, index) => sum + kept[index] * scale, 0);
    const share = fineness[fine ? 'fine' : 'coarse'] / weighed;
    const thinned = new Map<string, SculptedMesh>();
    const thinnedOf = ({ scan, scale = 1 }: Piece, index: number): SculptedMesh => {
        const name = `${scan}:${scale}`;
        const known = thinned.get(name);
        if (known) return known;

        // What is to be thinned a good deal is thinned from its coarse surface, which is far quicker.
        const wanted = share * scale * whole[index].positions.length;
        const coarse = looseOf(scan, false);
        const base = coarse.positions.length > wanted * 0.95 ? coarse : whole[index];
        const left = wanted / base.positions.length;
        const mesh = left < 0.95 ? simplified(base, left) : base;
        thinned.set(name, mesh);
        return mesh;
    };
    // Cut after it is thinned, so that every edge is as straight as the cut.
    return joined(pieces.map((piece, index) => set(cutTo(thinnedOf(piece, index), piece.cuts ?? []), piece)));
};

/** The gilding of a seam: a hoop laid flat round it, and a plate across it where it is `filled`. */
const drawSeam = ({ mesh }: ChunkContext, { at, radii: [wide, deep], filled }: Seam): void => {
    const steps = 28;
    const rim = Array.from({ length: steps }, (_, step): Vec3 => {
        const angle = (step / steps) * Math.PI * 2;
        return [at[0] + Math.cos(angle) * wide, at[1], at[2] + Math.sin(angle) * deep];
    });
    if (!filled) {
        rim.forEach((point, step) => mesh.tube('gold', point, rim[(step + 1) % steps], 0.007, 6));
        return;
    }
    const outline = rim.map(([x, , z]): Vec2 => [x, z]);
    mesh.prism('gold', outline, [at[1] - 0.004, at[1] + 0.004]);
};

/** A chimera on its feet at the current frame's origin, facing +z. */
export const drawChimera = (context: ChunkContext, kind: Chimera, stone: MaterialKey): void => {
    const { mesh } = context;
    const { height, seams = [], glass }: Recipe = chimeras[kind];
    const make = (fine: boolean) => chimeraMesh(kind, fine);
    mesh.carved(stone, { name: `chimera:${kind}`, tall: height, triangles: fineness.fine, make });
    for (const seam of seams) drawSeam(context, seam);
    if (!glass) return;

    const [half, high] = [glass[0] / 2, glass[1]];
    mesh.box('mirrorSilver', [-0.008, 0, -half], [0.008, high, half]);
    for (const z of [-half, half]) mesh.box('gold', [-0.016, 0, z - 0.012], [0.016, high + 0.012, z + 0.012]);
    mesh.box('gold', [-0.016, high, -half], [0.016, high + 0.012, half]);
};

/** How high a plinth brings each to be looked in the eye: none under what is taller than anybody. */
const plinthUnder = (height: number): number => (height < 1.4 ? 1.05 : height < 2.6 ? 0.45 : 0.16);

/** How far a chimera's plinth reaches from its middle, for finding it floor. */
export const chimeraFootprint = (kind: Chimera): number => Math.max(0.34, chimeras[kind].reach * 0.72);

/** A chimera on a black plinth, `scale` times its size, in `stone`. */
export const addChimera = (
    context: ChunkContext,
    placement: PropPlacement,
    kind: Chimera,
    stone: MaterialKey,
    scale = 1,
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const { height }: Recipe = chimeras[kind];
        const half = chimeraFootprint(kind) * scale;
        const top = drawPlinth(mesh, 'marbleBlack', half, plinthUnder(height * scale), 'plain');
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale } }, () => drawChimera(context, kind, stone), top);
        context.addBoxCollider({ x0: -half, z0: -half, x1: half, z1: half });
        context.addSight([0, 0], half + 0.4, 'wondrous');
    });
