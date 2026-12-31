import { Vector3 } from 'three';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import type { Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addLimb, addSpray, type Foliage } from './nature';

/**
 * What grows over the ways of the convent and hangs down its rock: leaf on leaf, with nothing solid in it, so that the edge of
 * it is leaves and the sun finds its way through. The leaves throw shadows, which is what cuts the light into beams under
 * them (`rendering/SunShafts.ts`), so there are never more of them than a roof or a curtain needs.
 */

/** What a plant is of: its sprays in the light, those in its own shade, and what flowers among them, if anything does. */
export type Creeper = { lit: MaterialKey; shade: MaterialKey; flower?: MaterialKey; share?: number };

export const creepers = {
    vine: { lit: 'vineLeaf', shade: 'vineShade' },
    bougainvillea: { lit: 'bracts', shade: 'vineShade', flower: 'vineLeaf', share: 0.22 },
    flowering: { lit: 'vineLeaf', shade: 'vineShade', flower: 'bracts', share: 0.3 },
    olive: { lit: 'leafOlive', shade: 'leafDark' },
    pine: { lit: 'leafPine', shade: 'leafDark' },
    lemon: { lit: 'vineLeaf', shade: 'leafDark' },
    cypress: { lit: 'leafDark', shade: 'leafDark' },
} as const satisfies Record<string, Creeper>;

export type CreeperId = keyof typeof creepers;

/** What grows where a plant is asked for by the foliage it has elsewhere. */
export const creeperOf = (leaves: Foliage): CreeperId => {
    if (isCreeper(leaves)) return leaves;

    return creeperFor[leaves] ?? 'vine';
};

export const isCreeper = (id: string): id is CreeperId => Object.hasOwn(creepers, id);

const creeperFor: Partial<Record<Foliage, CreeperId>> = {
    foliageOlive: 'olive',
    foliageDark: 'cypress',
    blossom: 'flowering',
    leafPine: 'pine',
};

const up = new Vector3(0, 1, 0);

const materialOf = (context: ChunkContext, creeper: Creeper, isInShade: boolean): MaterialKey => {
    if (isInShade) return creeper.shade;

    return creeper.flower && context.random.chance(creeper.share ?? 0) ? creeper.flower : creeper.lit;
};

/** How many sprays of `wanted` are laid at the detail the chunk is drawn in. */
const sprayCount = ({ mesh }: ChunkContext, wanted: number): number =>
    Math.max(3, Math.round(wanted * (mesh.detail < 0.75 ? 0.6 : 1)));

/**
 * A crown or a bush of leaves, `radii` across: sprays over the whole of its outline, lit as one body from its `heart`, and
 * darker ones in it, so that what shows between them is shade. No spray of a bush seen from close by is drawn larger than `leaf`.
 */
export const addLeafMass = (
    context: ChunkContext,
    id: CreeperId,
    at: Vec3,
    {
        radii,
        sprays = 46,
        heart = at,
        leaf = Number.POSITIVE_INFINITY,
    }: { radii: Vec3; sprays?: number; heart?: Vec3; leaf?: number },
): void =>
    context.mesh.withoutRefinement(() => {
        const { random } = context;
        const creeper = creepers[id];
        const count = sprayCount(context, sprays);
        const wide = Math.max(radii[0], radii[2]);
        for (let spray = 0; spray < count; spray++) {
            const isInShade = spray % 4 === 3;
            // Turned by the golden angle from one to the next, so no side is ever left bare.
            const rise = lerp(1, -0.8, (spray + random.range(0.2, 0.8)) / count);
            const angle = spray * 2.39996 + random.range(-0.3, 0.3);
            const ring = Math.sqrt(Math.max(0, 1 - rise * rise));
            const reach = isInShade ? random.range(0.25, 0.5) : random.range(0.72, 1);
            const centre = new Vector3(
                at[0] + Math.cos(angle) * ring * radii[0] * reach,
                at[1] + rise * radii[1] * reach,
                at[2] + Math.sin(angle) * ring * radii[2] * reach,
            );
            const lit = new Vector3(
                centre.x - heart[0],
                centre.y - heart[1] + radii[1] * 0.5,
                centre.z - heart[2],
            ).normalize();
            const facing = new Vector3(random.range(-1, 1), random.range(-1, 1), random.range(-1, 1))
                .multiplyScalar(0.7)
                .add(lit)
                .normalize();
            addSpray(context, materialOf(context, creeper, isInShade), centre, {
                facing,
                lit,
                half: Math.min(wide * random.range(0.26, 0.42), leaf * random.range(0.8, 1.2)),
                turn: random.range(-0.8, 0.8),
            });
        }
    });

/** A strand let down from `from`, `length` metres, its leaves smaller and further apart towards its tip. */
export const addStrand = (context: ChunkContext, id: CreeperId, from: Vec3, length: number): void =>
    context.mesh.withoutRefinement(() => {
        const { random } = context;
        const drift: readonly [number, number] = [random.range(-0.12, 0.12), random.range(-0.12, 0.12)];
        const count = sprayCount(context, length * 11);
        for (let spray = 0; spray < count; spray++) {
            const share = (spray + 0.4) / count;
            const heading = random.range(0, Math.PI * 2);
            const facing = new Vector3(Math.cos(heading), random.range(0, 0.4), Math.sin(heading)).normalize();
            const centre = new Vector3(
                from[0] + drift[0] * share * length + facing.x * 0.05,
                from[1] - share * length,
                from[2] + drift[1] * share * length + facing.z * 0.05,
            );
            addSpray(context, materialOf(context, creepers[id], false), centre, {
                facing,
                lit: facing.clone().lerp(up, 0.35).normalize(),
                half: lerp(0.17, 0.07, share) * random.range(0.85, 1.2),
                turn: random.range(-0.6, 0.6),
            });
        }
    });

/** The two edges of a roof of leaves at one place along it. */
export type RoofRib = readonly [near: Vec3, far: Vec3];

const between = (a: Vec3, b: Vec3, share: number): Vec3 => [
    lerp(a[0], b[0], share),
    lerp(a[1], b[1], share),
    lerp(a[2], b[2], share),
];

/**
 * A roof of leaves laid over the `ribs` of a pergola, thick here and thin there, with holes in it that the sun stands in, and
 * strands let down from its edges and now and then from its middle, never below the height of a head.
 */
export const layVineRoof = (
    context: ChunkContext,
    id: CreeperId,
    ribs: readonly RoofRib[],
    { hangs = 0.5, perMeter = 17 }: { hangs?: number; perMeter?: number } = {},
): void =>
    context.outOfReach(() => {
        const { random, mesh } = context;
        const creeper = creepers[id];
        for (let bay = 0; bay + 1 < ribs.length; bay++) {
            const [[near, far], [nextNear, nextFar]] = [ribs[bay], ribs[bay + 1]];
            const long = Math.hypot(nextNear[0] - near[0], nextNear[2] - near[2]);
            const wide = Math.hypot(far[0] - near[0], far[2] - near[2]);
            const count = sprayCount(context, long * wide * perMeter);
            // A bay is thin on one side or the other, where the light comes through.
            const thin = random.range(0.15, 0.85);
            for (let spray = 0; spray < count; spray++) {
                const [along, across] = [random.next(), random.range(-0.12, 1.12)];
                const isInShade = spray % 5 === 4;
                if (Math.abs(across - thin) < 0.1 && random.chance(0.85)) continue;

                const [x, y, z] = between(between(near, far, across), between(nextNear, nextFar, across), along);
                const sag = across < 0 || across > 1 ? -random.range(0.02, 0.2) : random.range(-0.06, 0.24);
                // Every way a leaf may hang, so that none of them is ever seen for the card it is.
                const facing = new Vector3(random.range(-1.3, 1.3), 1, random.range(-1.3, 1.3)).normalize();
                addSpray(
                    context,
                    materialOf(context, creeper, isInShade),
                    new Vector3(x, y + sag - (isInShade ? 0.08 : 0), z),
                    { facing, lit: up, half: random.range(0.17, 0.29), turn: random.range(0, Math.PI) },
                );
            }
            for (const share of [-0.06, 1.06, random.range(0.3, 0.7)]) {
                if (!random.chance(share < 0 || share > 1 ? hangs : hangs * 0.35)) continue;

                const from = between(between(near, far, share), between(nextNear, nextFar, share), random.next());
                addStrand(context, id, from, share < 0 || share > 1 ? random.range(0.45, 1.3) : random.range(0.3, 0.6));
            }
            if (mesh.detail < 0.75) continue;

            // The old wood it all grows from, lying over the poles.
            addLimb(
                context,
                'deadwood',
                [
                    between(near, far, random.next()),
                    between(between(near, far, 0.5), between(nextNear, nextFar, 0.5), 0.5),
                    between(nextNear, nextFar, random.next()),
                ].map(([x, y, z]): Vec3 => [x, y + 0.06, z]),
                { radii: [0.035, 0.022], sides: 4, rings: 5, gnarl: 0.25 },
            );
        }
    });

/**
 * A curtain of leaves down a face of rock or a wall: from `from`, which way the face looks as `facing`, `wide` across at its
 * top and `long` metres down, coming to a few ragged ends. `rockAt` moves a point out on to the face it hangs down.
 */
export const hangCurtain = (
    context: ChunkContext,
    id: CreeperId,
    {
        from,
        facing: [fx, fz],
        wide,
        long,
    }: { from: Vec3; facing: readonly [number, number]; wide: number; long: number },
    rockAt: (point: Vec3) => Vec3 = (point) => point,
): void =>
    context.mesh.withoutRefinement(() => {
        const { random } = context;
        const creeper = creepers[id];
        const count = sprayCount(context, wide * long * 11 + 10);
        const ends = Array.from({ length: 5 }, () => random.range(0.45, 1));
        for (let spray = 0; spray < count; spray++) {
            const across = random.range(-0.5, 0.5);
            const end = ends[Math.floor((across + 0.5) * ends.length)] ?? 1;
            // Thickest where it comes over the edge.
            const share = random.next() ** 1.35 * end;
            const spread = across * wide * (1 - 0.35 * share);
            const [x, y, z] = rockAt([from[0] + fz * spread, from[1] - share * long, from[2] - fx * spread]);
            const isInShade = spray % 4 === 3;
            const out = isInShade ? 0.04 : random.range(0.1, 0.3) * (1.2 - share * 0.6);
            const lit = new Vector3(fx, 0.55, fz).normalize();
            const facing = new Vector3(random.range(-0.6, 0.6), random.range(-0.2, 0.8), random.range(-0.6, 0.6))
                .add(lit)
                .normalize();
            addSpray(context, materialOf(context, creeper, isInShade), new Vector3(x + fx * out, y, z + fz * out), {
                facing,
                lit,
                half: lerp(0.28, 0.13, share) * random.range(0.85, 1.15),
                turn: random.range(-0.7, 0.7),
            });
        }
    });
