import { clamp, lerp } from '../../shared/math';
import { onCircle, times } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addCrownShade, addLeafClump, addLimb, type Foliage } from '../elements/nature';
import { addLeafMass } from '../elements/vines';

/** What has outgrown the gardens of the estate on the hill: pines as wide as a house, yuccas, and whatever hangs over a wall. */

/** An Aleppo pine left to itself: a leaning trunk, and from head height up one ragged yellow-green mass of needles. */
export const addAleppoPine = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { random } = context;
        const lean: Vec2 = [random.range(-0.7, 0.7), random.range(-0.7, 0.7)];
        const top: Vec3 = [lean[0], height * 0.86, lean[1]];
        addLimb(context, 'bark', [[0, -0.2, 0], [lean[0] * 0.5, height * 0.4, lean[1] * 0.3], top], {
            radii: [0.32, 0.07],
            flare: 0.4,
            gnarl: 0.14,
            sides: 9,
        });
        const heart: Vec3 = [lean[0] * 0.6, height * 0.55, lean[1] * 0.6];
        const tiers = 5;
        for (let tier = 0; tier < tiers; tier++) {
            const t = tier / (tiers - 1);
            // Widest a third of the way up the crown, and never the same on two sides.
            const reach = height * 0.3 * Math.sin(Math.PI * (0.28 + t * 0.62));
            const boughs = tier === tiers - 1 ? 2 : 6;
            for (let bough = 0; bough < boughs; bough++) {
                const angle = tier * 1.3 + ((bough + random.range(-0.3, 0.3)) / boughs) * Math.PI * 2;
                const out = reach * random.range(0.75, 1.15);
                const y = height * (0.32 + t * 0.6) + random.range(-0.4, 0.4);
                const stem = lean[0] * t;
                const tip: Vec3 = [stem + Math.cos(angle) * out, y, lean[1] * t + Math.sin(angle) * out];
                if (tier < 3)
                    addLimb(context, 'bark', [[stem * 0.8, y - 0.7, lean[1] * t * 0.8], tip], {
                        radii: [0.08, 0.02],
                        sides: 5,
                    });
                const wide = height * random.range(0.11, 0.14);
                addLeafMass(context, 'pine', tip, { radii: [wide, wide * 0.72, wide], sprays: 26, heart });
            }
        }
        addCrownShade(context, heart, [height * 0.34, height * 0.34, height * 0.34]);
        context.addCircleCollider([0, 0], 0.36);
    });

/** A yucca: two or three stout stems, each under a burst of stiff blades. */
export const addYucca = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const stems = random.integer(2, 3);
        for (let stem = 0; stem < stems; stem++) {
            const angle = (stem / stems) * Math.PI * 2 + random.range(-0.4, 0.4);
            const tall = height * (stem ? random.range(0.4, 0.65) : 0.72);
            const head = onCircle(angle, 0.3, tall);
            mesh.taperedTube('bark', onCircle(angle, 0.1, -0.05), head, [0.1, 0.08], 7);
            const blades = 30;
            for (let blade = 0; blade < blades; blade++) {
                const heading = blade * 2.4;
                const rise = 1.35 - (blade / blades) * 1.75;
                const long = height * random.range(0.26, 0.32);
                const along = onCircle(heading, Math.cos(rise), Math.sin(rise));
                const [sx, sz] = [-Math.sin(heading) * 0.032, Math.cos(heading) * 0.032];
                const tip: Vec3 = [
                    head[0] + along[0] * long,
                    head[1] + along[1] * long - 0.06,
                    head[2] + along[2] * long,
                ];
                const up: Vec3 = [
                    -Math.cos(heading) * Math.sin(rise),
                    Math.cos(rise),
                    -Math.sin(heading) * Math.sin(rise),
                ];
                for (const face of [1, -1])
                    mesh.triangle(
                        'leafPale',
                        [[head[0] + sx, head[1], head[2] + sz], [head[0] - sx, head[1], head[2] - sz], tip],
                        times(up, face),
                    );
            }
        }
        context.addCircleCollider([0, 0], 0.4, { top: height });
    });

/**
 * A plane tree of the avenue, cut to a fork long ago and let go since: a mottled trunk, great bare boughs thrown up and out
 * from head height, and over them one wide roof of leaves, `height` to its top.
 */
export const addAvenuePlane = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { random } = context;
        const fork = random.range(2.5, 3);
        const heart: Vec3 = [0, height * 0.55, 0];
        addLimb(
            context,
            'planeBark',
            [
                [0, -0.1, 0],
                [random.range(-0.08, 0.08), fork * 0.5, 0],
                [0, fork, 0],
            ],
            {
                radii: [0.3, 0.27],
                flare: 0.3,
                gnarl: 0.08,
                sides: 11,
            },
        );
        const boughs = 5;
        const start = random.range(0, Math.PI * 2);
        for (let bough = 0; bough < boughs; bough++) {
            const angle = start + ((bough + random.range(-0.2, 0.2)) / boughs) * Math.PI * 2;
            const [c, s] = [Math.cos(angle), Math.sin(angle)];
            const out = random.range(2, 2.7);
            const top = height * random.range(0.68, 0.82);
            const knee: Vec3 = [c * out * 0.5, lerp(fork, top, 0.42), s * out * 0.5];
            const tip: Vec3 = [c * out, top, s * out];
            addLimb(context, 'planeBark', [[0, fork - 0.25, 0], knee, tip], {
                radii: [0.17, 0.05],
                gnarl: 0.12,
                sides: 7,
            });
            for (const [reach, up, wide] of [
                [1.1, 0.02, 1.2],
                [1.38, -0.12, 1],
                [0.62, 0.12, 1.2],
                [0.95, -0.19, 0.95],
                [0.45, -0.04, 1],
            ]) {
                const swing = angle + random.range(-0.3, 0.3);
                addLeafMass(
                    context,
                    'plane',
                    [Math.cos(swing) * out * reach, top + up * height, Math.sin(swing) * out * reach],
                    { radii: [wide, wide * 0.66, wide], sprays: 24, heart },
                );
            }
        }
        addLeafMass(context, 'plane', [0, height * 0.92, 0], { radii: [1.3, 0.8, 1.3], sprays: 26, heart });
        addCrownShade(context, [0, height * 0.79, 0], [3.5, height * 0.17, 3.5]);
        context.addCircleCollider([0, 0], 0.36);
    });

/** A bush clipped into a block, `size` along each side and very nearly square. */
export const addHedgeBlock = (context: ChunkContext, placement: PropPlacement, [wide, deep, tall]: Vec3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [x, z] = [wide / 2, deep / 2];
        mesh.roundedBox('clippedHedge', [-x, 0, -z], [x, tall, z], 0.09);
        for (let sprig = 0; sprig < 9; sprig++) {
            const [sx, sz] = [random.range(-x, x) * 0.85, random.pick([-1, 1]) * z * 0.86];
            addLeafClump(
                context,
                'clippedHedge',
                [sx, tall * random.range(0.4, 0.94), sz],
                { radii: [0.26, 0.18, 0.14], cover: 0.6 },
                [0, tall / 2, 0],
            );
        }
        context.addBoxCollider({ x0: -x, z0: -z, x1: x, z1: z }, { top: tall });
    });

/** What spills over a garden wall along x from `from` to `to`, heaped on its top at `top` and hanging down its street side. */
export const drapeOver = (
    context: ChunkContext,
    [from, to]: Vec2,
    { top, leaves }: { top: number; leaves: Extract<Foliage, 'leaf' | 'bougainvillea' | 'foliageDark'> },
): void => {
    const { random } = context;
    const heart: Vec3 = [(from + to) / 2, top - 0.6, -0.7];
    const creeper = { leaf: 'shrub', foliageDark: 'ivy', bougainvillea: 'bougainvillea' } as const;
    addCrownShade(context, [(from + to) / 2, top, 0], [(to - from) / 2, 0.3, 0.4], 0.8);
    for (let x = from; x < to; x += 0.5) {
        // Thickest in the middle, trailing off to either end.
        const share = Math.sin(Math.PI * clamp((x - from) / (to - from), 0, 1));
        const wide = 0.32 + 0.26 * share;
        const heap: Vec3 = [x, top + 0.12 * share, random.range(-0.15, 0.05)];
        addLeafMass(context, creeper[leaves], heap, { radii: [wide, wide * 0.7, wide], sprays: 22, heart, leaf: 0.24 });
        if (!random.chance(0.35 + 0.45 * share)) continue;

        const hangs: Vec3 = [x + random.range(-0.2, 0.2), top - random.range(0.25, 0.3 + 0.4 * share), 0.16];
        const radii: Vec3 = [wide * 0.75, wide * 0.85, 0.16];
        addLeafMass(context, creeper[leaves], hangs, { radii, sprays: 14, heart, leaf: 0.2 });
    }
};
