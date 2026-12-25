import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { drawPaths, flowerBeds, layPaths } from './heavenFields';

/**
 * One petal of a flower whose heart is at `heart`, `long` and `wide`, reaching out at `angle` and lifted `lift` radians
 * off the level: flat in a daisy, near upright in a poppy's cup.
 */
const petal = (
    { mesh }: ChunkContext,
    material: MaterialKey,
    heart: Vec3,
    {
        angle,
        lift,
        long,
        wide,
        segments,
    }: { angle: number; lift: number; long: number; wide: number; segments: number },
): void => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const [out, up] = [Math.cos(lift), Math.sin(lift)];
    const middle = long * 0.52;
    mesh.ellipsoid(
        material,
        [heart[0] + c * out * middle, heart[1] + up * middle, heart[2] + s * out * middle],
        [long / 2, 0.028, wide / 2],
        [-c * up, out, -s * up],
        -angle,
        segments,
    );
};

/** A stem as thick as a post from the ground at `foot`, bowing over towards `lean`; returns where it ends and which way. */
const stem = ({ mesh, random }: ChunkContext, foot: Vec3, height: number, lean: number): Vec3 => {
    const bow = random.range(0.4, 1.3);
    const at = (share: number): Vec3 => {
        const [x, z] = polar([foot[0], foot[2]], lean, bow * share ** 2.2);
        return [x, foot[1] - 0.2 + (height + 0.2) * share, z];
    };
    for (let length = 0; length < 6; length++)
        mesh.taperedTube(
            'leaf',
            at(length / 6),
            at((length + 1.04) / 6),
            [0.15 - length * 0.012, 0.138 - length * 0.012],
            8,
        );
    return at(1);
};

/** A blade of grass taller than a house's door, folded down its middle and arching over at the tip. */
const blade = ({ mesh, random }: ChunkContext, foot: Vec3, height: number, angle: number): void => {
    const [half, arch] = [random.range(0.1, 0.2), random.range(0.8, 2.4)];
    const rib = (share: number): Vec3 => {
        const [x, z] = polar([foot[0], foot[2]], angle, arch * share ** 2);
        return [x, foot[1] - 0.1 + height * (share - 0.22 * share ** 3), z];
    };
    const edge = (share: number, side: number): Vec3 => {
        const [x, y, z] = rib(share);
        const wide = half * (1 - share ** 3) * Math.min(1, 0.55 + share * 2);
        const [ex, ez] = polar([x, z], angle + Math.PI / 2, side * wide);
        return [ex, y + wide * 0.35, ez];
    };
    const steps = 7;
    for (let step = 0; step < steps; step++) {
        const [a, b] = [step / steps, (step + 1) / steps];
        for (const side of [-1, 1]) {
            const corners: [Vec3, Vec3, Vec3, Vec3] = [rib(a), edge(a, side), edge(b, side), rib(b)];
            const [x, z] = polar([0, 0], angle, -0.7);
            mesh.quad(step % 2 ? 'leaf' : 'leafPale', corners, [x, 0.7, z]);
            mesh.quad('leaf', corners, [-x, -0.7, -z]);
        }
    }
};

const poppy = (context: ChunkContext, foot: Vec3): void => {
    const { mesh, random } = context;
    const heart = stem(context, foot, random.range(5.2, 9), random.range(0, Math.PI * 2));
    const red = random.pick(['fairRed', 'fairRed', 'lichenCoral'] as const);
    const [spun, long] = [random.range(0, Math.PI), random.range(1.5, 2.2)];
    for (const [ring, lift] of [
        [0, 0.55],
        [1, 0.85],
    ] as const)
        for (let each = 0; each < 3; each++)
            petal(context, red, heart, {
                angle: spun + ((each + ring / 2) / 3) * Math.PI * 2,
                lift: lift + random.range(-0.1, 0.1),
                long: long * (ring ? 0.88 : 1),
                wide: long * 1.05,
                segments: 12,
            });
    mesh.ellipsoid('fairPlum', [heart[0], heart[1] + 0.32, heart[2]], [0.24, 0.34, 0.24], [0, 1, 0], 0, 10);
    for (let hair = 0; hair < 10; hair++) {
        const [x, z] = polar([heart[0], heart[2]], (hair / 10) * Math.PI * 2, 0.42);
        mesh.tube('fairSoot', [heart[0], heart[1] + 0.1, heart[2]], [x, heart[1] + 0.62, z], 0.014, 3);
        mesh.sphere('fairSoot', [x, heart[1] + 0.64, z], 0.05, 4);
    }
};

const daisy = (context: ChunkContext, foot: Vec3): void => {
    const { mesh, random } = context;
    const heart = stem(context, foot, random.range(4.2, 7.4), random.range(0, Math.PI * 2));
    const [count, long] = [random.integer(15, 19), random.range(1.3, 1.8)];
    for (let each = 0; each < count; each++)
        petal(context, 'heavenWhite', heart, {
            angle: (each / count) * Math.PI * 2,
            lift: random.range(-0.12, 0.2) + (each % 2) * 0.1,
            long,
            wide: 0.42,
            segments: 7,
        });
    mesh.ellipsoid('fairYellow', [heart[0], heart[1] + 0.05, heart[2]], [0.44, 0.24, 0.44], [0, 1, 0], 0, 16);
};

/** A ladybird as big as a dog, on its way up a stem or over the ground. */
const ladybird = ({ mesh }: ChunkContext, [x, y, z]: Vec3, yaw: number): void =>
    mesh.withFrame({ position: [x, z], turns: 0, pose: { yaw } }, () => {
        mesh.ellipsoid('fairRed', [0, y + 0.2, 0], [0.32, 0.27, 0.4], [0, 1, 0], 0, 16);
        mesh.ellipsoid('fairSoot', [0, y + 0.16, 0.36], [0.17, 0.14, 0.13], [0, 1, 0], 0, 10);
        mesh.box('fairSoot', [-0.008, y + 0.3, -0.36], [0.008, y + 0.474, 0.3]);
        for (const side of [-1, 1]) {
            for (const [along, out, up] of [
                [0.16, 0.17, 0.41],
                [-0.08, 0.2, 0.41],
                [-0.25, 0.12, 0.38],
            ])
                mesh.ellipsoid('fairSoot', [side * out, y + up, along], [0.065, 0.03, 0.065], [side * 0.5, 1, 0], 0, 8);
            for (const along of [-0.2, 0.02, 0.24])
                mesh.tube('fairSoot', [side * 0.2, y + 0.12, along], [side * 0.45, y, along * 1.4], 0.018, 4);
        }
    });

/**
 * A meadow you have shrunk in: poppies and daisies with stems as thick as posts, open like parasols far over your head,
 * grass that arches above the path, and a ladybird the size of a dog going about its business.
 */
const giantFlowers: Archetype = {
    zone: 'meadow',
    label: 'Smaller than the flowers',
    weight: 1.2,
    build: (context) => {
        const { random, size, placement, mesh } = context;
        const hub: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)];
        const paths = layPaths(context, hub);
        drawPaths(context, paths, hub);
        mesh.withoutRefinement(() => {
            const flowers = random.integer(11, 14);
            for (let flower = 0, attempt = 0; flower < flowers && attempt < 90; attempt++) {
                const foot: Vec2 = [random.range(0.8, size - 0.8), random.range(0.8, size - 0.8)];
                if (!placement.claim(rectAround(foot, 0.55), { borderMargin: 0.3 })) continue;

                const ground: Vec3 = [foot[0], context.groundHeight(foot), foot[1]];
                if (random.chance(0.52)) poppy(context, ground);
                else daisy(context, ground);
                context.addCircleCollider(foot, 0.17);
                for (let grass = random.integer(1, 3); grass > 0; grass--)
                    blade(context, ground, random.range(2.6, 5.4), random.range(0, Math.PI * 2));
                flower++;
            }
            for (let attempt = 0; attempt < 20; attempt++) {
                const spot = polar(hub, random.range(0, Math.PI * 2), random.range(1.8, 4));
                if (!placement.claim(rectAround(spot, 0.6), { borderMargin: 0.5 })) continue;

                ladybird(context, [spot[0], context.groundHeight(spot), spot[1]], random.range(0, Math.PI * 2));
                context.addCircleCollider(spot, 0.42);
                break;
            }
        });
        context.addSight(hub, 2, 'wondrous');
        flowerBeds(context, random.integer(2, 3));
    },
};

export const giantFlowersArchetypes = { giantFlowers } satisfies Record<string, Archetype>;
