import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import {
    capsule,
    displace,
    ellipsoid,
    intersect,
    placed,
    roundBox,
    type Solid,
    smoothUnion,
    valueNoise,
} from '../sculpt/sdf';
import { type FigurePose, figureSolid } from './figures';

/**
 * Dancers who have run together: bodies cast as one, melted where they touch, in shapes a crowd could
 * never make. Each is one sculpture, so a knot of five costs less than five figures standing apart.
 */

export const fusedForms = ['knot', 'tower', 'mound', 'siamese', 'chain', 'throng'] as const;

/**
 * - `knot`: four or five dancers grown together at the waist, leaning out from it like petals, heads and
 *   arms thrown every way.
 * - `tower`: dancers sunk into the shoulders of those below, and on top one plunged in head first, its
 *   legs kicking at the ceiling.
 * - `mound`: a heaving lump of flesh with bodies surfacing in it, one lying on its back, arms up out of it.
 * - `siamese`: one pair of legs carrying three bodies from the hips up, each turned a different way.
 * - `chain`: a line of dancers each sunk to the chest in the back of the one before.
 * - `throng`: two rows of a crowd facing +z, arms up, joined only where they press together: a bank of
 *   people seen from behind, until you come close.
 */
export type FusedForm = (typeof fusedForms)[number];

/** Half the floor each form covers, across and along its frame, about its origin. */
export const fusedFootprint: Record<FusedForm, Vec2> = {
    knot: [0.85, 0.85],
    tower: [0.9, 0.9],
    mound: [1.45, 1.15],
    siamese: [0.6, 0.6],
    chain: [0.5, 0.85],
    throng: [1.9, 0.95],
};

/** How tall each form stands, for fitting under a ceiling. */
export const fusedHeight: Record<FusedForm, number> = {
    knot: 2.1,
    tower: 4.5,
    mound: 1.9,
    siamese: 2.1,
    chain: 2.1,
    throng: 2.2,
};

/** The poses a fused dancer is caught in. */
const fusedPoses = [
    'dancingUp',
    'dancingSway',
    'dancingTwist',
    'dancingHands',
    'reaching',
    'armsOpen',
] as const satisfies readonly FigurePose[];

/** How many shapes each form comes in. */
const variants = 3;

const body = (random: SeededRandom): Solid => figureSolid(random.pick(fusedPoses), 'classical', 'slight');

/** Skin gone lumpy where the bodies ran together. */
const lumpy = (solid: Solid, amount: number): Solid =>
    displace(solid, (x, y, z) => valueNoise(x * 6, y * 6, z * 6) * amount, amount);

/** Only what stands above the floor. */
const aboveFloor = (solid: Solid): Solid => intersect(solid, roundBox([0, 3, 0], [4, 3, 4]));

const knot = (random: SeededRandom): Solid => {
    const count = random.integer(4, 5);
    const bodies = Array.from({ length: count }, (_, index) => {
        const yaw = (index / count) * Math.PI * 2 + random.range(-0.3, 0.3);
        const out = random.range(0.1, 0.2);
        return placed(body(random), {
            at: [Math.sin(yaw) * out, random.range(-0.15, 0.05), Math.cos(yaw) * out],
            turn: [random.range(0.15, 0.4), yaw, random.range(-0.15, 0.15)],
        });
    });
    return lumpy(smoothUnion(0.12, capsule([0, 0.35, 0], [0, 1.25, 0], 0.3), ...bodies), 0.012);
};

const tower = (random: SeededRandom): Solid => {
    const tier = (count: number, height: number, scale: number): Solid[] =>
        Array.from({ length: count }, (_, index) => {
            const yaw = (index / count) * Math.PI * 2 + random.range(-0.4, 0.4);
            return placed(body(random), {
                at: [Math.sin(yaw) * 0.16, height, Math.cos(yaw) * 0.16],
                turn: [random.range(0.08, 0.2), yaw, random.range(-0.1, 0.1)],
                scale,
            });
        });
    // Upside down, its head lost in the shoulders of the tier below.
    const plunged = placed(figureSolid(random.pick(['dancingTwist', 'dancingSway'] as const), 'classical', 'slight'), {
        at: [random.range(-0.08, 0.08), 4.35, 0],
        turn: [Math.PI + random.range(-0.15, 0.15), random.range(0, Math.PI * 2), random.range(-0.2, 0.2)],
        scale: 0.95,
    });
    return lumpy(smoothUnion(0.1, ...tier(3, 0, 1), ...tier(2, 1.25, 0.94), plunged), 0.01);
};

const mound = (random: SeededRandom): Solid => {
    const flesh = displace(
        ellipsoid([0, 0.1, 0], [1.3, 0.6, 1]),
        (x, y, z) => valueNoise(x * 2.5, y * 2.5, z * 2.5) * 0.12,
        0.12,
    );
    const surfacing = Array.from({ length: 4 }, () =>
        placed(body(random), {
            at: [random.range(-0.8, 0.8), random.range(-0.9, -0.4), random.range(-0.5, 0.5)],
            turn: [random.range(-0.5, 0.5), random.range(0, Math.PI * 2), random.range(-0.5, 0.5)],
        }),
    );
    const lying = placed(body(random), {
        at: [random.range(-0.4, 0.4), 0.42, random.range(0.2, 0.5)],
        turn: [-Math.PI / 2 + random.range(-0.2, 0.2), random.range(-0.5, 0.5), 0],
    });
    return aboveFloor(lumpy(smoothUnion(0.16, flesh, ...surfacing, lying), 0.012));
};

const siamese = (random: SeededRandom): Solid => {
    const hips = roundBox([0, 2.1, 0], [1.2, 1.15, 1.2]);
    const upper = [-1, 1].map((side) =>
        intersect(
            placed(body(random), {
                at: [0, 0.02, 0],
                turn: [random.range(-0.1, 0.25), side * random.range(1.9, 2.4), 0],
            }),
            hips,
        ),
    );
    return smoothUnion(0.08, body(random), ...upper);
};

const chain = (random: SeededRandom): Solid => {
    const links = 5;
    const bodies = Array.from({ length: links }, (_, index) =>
        placed(body(random), {
            at: [random.range(-0.05, 0.05), 0, 0.5 - index * 0.25],
            turn: [random.range(-0.05, 0.12), random.range(-0.25, 0.25), random.range(-0.1, 0.1)],
            scale: 1 - index * 0.02,
        }),
    );
    return lumpy(smoothUnion(0.09, ...bodies), 0.01);
};

const throng = (random: SeededRandom): Solid => {
    const bodies = [-0.45, 0.45].flatMap((row, rowIndex) =>
        [-1.35, -0.45, 0.45, 1.35].map((across) =>
            placed(
                figureSolid(
                    random.pick(['dancingUp', 'dancingHands', 'dancingUp', 'dancingSway'] as const),
                    'classical',
                ),
                {
                    at: [across + rowIndex * 0.3 + random.range(-0.12, 0.12), 0, row + random.range(-0.1, 0.1)],
                    turn: [random.range(-0.12, 0.05), random.range(-0.4, 0.4), random.range(-0.1, 0.1)],
                    scale: random.range(0.94, 1.04),
                },
            ),
        ),
    );
    return smoothUnion(0.05, ...bodies);
};

const forms: Record<FusedForm, { solid: (random: SeededRandom) => Solid; cell: number; feet: Vec3[] }> = {
    knot: { solid: knot, cell: 0.052, feet: [[0, 0, 0.7]] },
    tower: { solid: tower, cell: 0.058, feet: [[0, 0, 0.75]] },
    mound: {
        solid: mound,
        cell: 0.06,
        feet: [
            [-0.55, 0, 0.85],
            [0.55, 0, 0.85],
        ],
    },
    siamese: { solid: siamese, cell: 0.05, feet: [[0, 0, 0.45]] },
    chain: {
        solid: chain,
        cell: 0.05,
        feet: [
            [0, 0.4, 0.38],
            [0, -0.4, 0.38],
        ],
    },
    throng: {
        solid: throng,
        cell: 0.068,
        feet: [
            [-1.1, -0.45, 0.6],
            [0.1, -0.45, 0.6],
            [1.2, -0.45, 0.45],
            [-1, 0.45, 0.6],
            [0.2, 0.45, 0.6],
            [1.4, 0.45, 0.45],
        ],
    },
};

/** Dancers fused into `form`, in one of its few shapes, with colliders round what stands on the floor. */
export const addFusedBodies = (
    context: ChunkContext,
    placement: PropPlacement,
    form: FusedForm,
    material: MaterialKey = 'clubWax',
): void =>
    context.withFrame(placement, () => {
        const variant = context.random.integer(0, variants - 1);
        const { solid, cell, feet } = forms[form];
        context.mesh.sculpture(material, `fused:${form}:${variant}`, cell, () =>
            solid(new SeededRandom(hash('fused', form, variant))),
        );
        for (const [x, z, radius] of feet) context.addCircleCollider([x, z], radius);
        context.addEmitter('statue', [0, 1.2, 0]);
    });
