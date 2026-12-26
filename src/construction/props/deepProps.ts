import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { glowColorOf } from '../elements/lighting';
import { addSmoke } from '../elements/plumes';

/**
 * What stands on the floor of the deep, where no daylight comes: chimneys that pour black water, things that grow with
 * a light of their own, and what was let down there on a chain.
 */

/** A chimney `height` metres tall of the crust hot water leaves, crooked and knuckled, soot pouring from its mouth. */
export const addSmoker = (context: ChunkContext, [x, z]: Vec2, height: number): void => {
    const { mesh, random } = context;
    const ground = context.groundHeight([x, z]);
    const joints = Math.max(4, Math.round(height / 0.55));
    const [turn, lean] = [random.range(0, Math.PI * 2), random.range(0.05, 0.16) * height];
    const girth = 0.1 + height * 0.036;
    const at = (t: number): Vec3 => [
        x + Math.cos(turn) * lean * t * t + Math.sin(t * 9 + turn) * 0.09,
        ground - 0.4 + (height + 0.4) * t,
        z + Math.sin(turn) * lean * t * t + Math.cos(t * 7 + turn) * 0.09,
    ];
    let wide = girth * 2.6;
    for (let joint = 0; joint < joints; joint++) {
        const [from, to] = [at(joint / joints), at((joint + 1) / joints)];
        const next = girth * (0.55 + 1.5 * (1 - (joint + 1) / joints) ** 1.6) * random.range(0.72, 1.3);
        mesh.taperedTube('smokerCrust', from, to, [wide, next], 9);
        // Crust builds out where the water has broken through the side.
        if (random.chance(0.6)) {
            const [away, reach] = [random.range(0, Math.PI * 2), next * random.range(0.9, 1.5)];
            const out: Vec3 = [Math.cos(away) * reach, random.range(0.1, 0.5), Math.sin(away) * reach];
            mesh.taperedTube(
                'smokerCrust',
                to,
                [to[0] + out[0], to[1] + out[1], to[2] + out[2]],
                [next * 0.75, next * 0.25],
                6,
            );
        }
        wide = next;
    }
    const mouth = at(1);
    mesh.ellipsoid('ember', [mouth[0], mouth[1] - 0.03, mouth[2]], [wide * 0.7, 0.05, wide * 0.7], [0, 1, 0], 0, 8);
    addSmoke(context, mouth, {
        mouth: wide * 0.8,
        opens: random.range(5, 8),
        height: height * random.range(0.9, 1.5) + 2,
        lean: [Math.cos(turn) * 1.5, Math.sin(turn) * 1.5],
    });
    context.addCircleCollider([x, z], girth * 1.8);
};

export type AbyssGlow = 'abyssGlow' | 'abyssGlowGreen' | 'abyssGlowViolet' | 'abyssGlowRed';

/** A colony `radius` metres across of pale stalks, each with a light at its tip, leaning all one way in the current. */
export const addGlowColony = (
    context: ChunkContext,
    [x, z]: Vec2,
    { radius, glow, tall, lit }: { radius: number; glow: AbyssGlow; tall: number; lit: boolean },
): void => {
    const { mesh, random, size } = context;
    const stream = random.range(0, Math.PI * 2);
    for (let stalk = Math.round(9 + radius * 13); stalk > 0; stalk--) {
        const [turn, away] = [random.range(0, Math.PI * 2), radius * random.range(0, 1) ** 0.7];
        const foot: Vec2 = [x + Math.cos(turn) * away, z + Math.sin(turn) * away];
        if (Math.min(...foot) < 0.1 || Math.max(...foot) > size - 0.1) continue;

        // The oldest stand in the middle.
        const height = tall * random.range(0.35, 1) * (1.15 - (away / radius) * 0.7);
        const ground = context.groundHeight(foot);
        const bend = height * random.range(0.15, 0.4);
        const middle: Vec3 = [
            foot[0] + Math.cos(stream) * bend * 0.25,
            ground + height * 0.55,
            foot[1] + Math.sin(stream) * bend * 0.25,
        ];
        const tip: Vec3 = [foot[0] + Math.cos(stream) * bend, ground + height, foot[1] + Math.sin(stream) * bend];
        const thick = 0.008 + height * 0.011;
        mesh.taperedTube('paleFlesh', [foot[0], ground - 0.03, foot[1]], middle, [thick * 1.5, thick], 5);
        mesh.taperedTube('paleFlesh', middle, tip, [thick, thick * 0.7], 5);
        mesh.ellipsoid(glow, tip, [thick * 1.9, thick * 3.4, thick * 1.9], [0, 1, 0], 0, 6);
    }
    if (lit)
        context.addLight([x, context.groundHeight([x, z]) + tall * 0.9, z], {
            color: glowColorOf(glow),
            candela: 4 + radius * 4,
            behavior: steadyLight,
        });
};

/** A chain with links as wide as a door, lying where it fell from one point of the bed to another. */
export const addGreatChain = (context: ChunkContext, from: Vec2, to: Vec2): void => {
    const { mesh, random } = context;
    const [radius, iron] = [0.62, 0.15];
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const heading = Math.atan2(to[0] - from[0], to[1] - from[1]);
    const links = Math.max(1, Math.floor(long / (radius * 1.62)));
    const sway = random.range(0, Math.PI * 2);
    const at = (t: number): Vec2 => {
        const aside = Math.sin(t * 5 + sway) * 0.7 * Math.sin(Math.PI * t);
        return [
            from[0] + (to[0] - from[0]) * t + Math.cos(heading) * aside,
            from[1] + (to[1] - from[1]) * t - Math.sin(heading) * aside,
        ];
    };
    for (let link = 0; link < links; link++) {
        const position = at((link + 0.5) / links);
        const [before, after] = [at(link / links), at((link + 1) / links)].map((end) => context.groundHeight(end));
        const isFlat = link % 2 === 0;
        mesh.withFrame(
            {
                position,
                turns: 0,
                pose: { yaw: heading, pitch: Math.atan2(before - after, long / links) },
            },
            () =>
                isFlat
                    ? mesh.torus('seaRust', [0, 0, 0], radius, iron, { axis: 'y' })
                    : mesh.torus('seaRust', [0, 0, 0], radius, iron, { axis: 'x' }),
            context.groundHeight(position) + (isFlat ? iron * 0.6 : iron * 1.4),
        );
        if (!isFlat) context.addCircleCollider(position, 0.3);
    }
};

/**
 * A diving bell for two, let down on a cable from somewhere far above and hanging a little off the bed. Its lamp is
 * lit, its hatch is open, and nobody is in it.
 */
export const addDivingBell = (context: ChunkContext, placement: PropPlacement, cable: number): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [middle, radius] = [2.15, 1.15];
        mesh.sphere('wreckIron', [0, middle, 0], radius, 22);
        for (const turn of [0, 1, 2])
            mesh.torus('seaRust', [0, middle, 0], radius + 0.015, 0.045, { axis: (['x', 'y', 'z'] as const)[turn] });
        // The hatch in its floor hangs open under it, and light falls out.
        mesh.disc('lanternGlow', [0, 0], [0, 0.4], middle - radius - 0.012, 'down');
        mesh.withFrame(
            { position: [0.42, 0], turns: 0, pose: { roll: -1.15 } },
            () => mesh.cylinder('wreckIron', [0, 0], 0.44, [-0.04, 0.04], { segments: 16, capped: true }),
            middle - radius - 0.36,
        );
        for (const turn of [0.35, 2.45, 4.5]) {
            const out: Vec3 = [Math.sin(turn), 0.06, Math.cos(turn)];
            const rim: Vec3 = [out[0] * radius * 0.96, middle + 0.1, out[2] * radius * 0.96];
            mesh.tube('seaRust', rim, [rim[0] + out[0] * 0.16, rim[1], rim[2] + out[2] * 0.16], 0.27, 14, true);
            mesh.tube(
                'lanternGlow',
                [rim[0] + out[0] * 0.15, rim[1], rim[2] + out[2] * 0.15],
                [rim[0] + out[0] * 0.175, rim[1], rim[2] + out[2] * 0.175],
                0.2,
                14,
                true,
            );
        }
        // Weights on a frame round it, and the cable up into the dark.
        for (let leg = 0; leg < 6; leg++) {
            const angle = (leg / 6) * Math.PI * 2 + 0.2;
            const [x, z] = [Math.cos(angle) * 1.32, Math.sin(angle) * 1.32];
            mesh.tube('seaRust', [x, middle - 0.75, z], [x * 0.8, middle + 0.75, z * 0.8], 0.035, 6);
            mesh.box('wreckIron', [x - 0.14, middle - 1.05, z - 0.14], [x + 0.14, middle - 0.72, z + 0.14]);
        }
        mesh.torus('seaRust', [0, middle + radius + 0.17, 0], 0.17, 0.045, { axis: 'x' });
        mesh.tube('seaRust', [0, middle + radius + 0.3, 0], [0.5, middle + radius + cable, 0.3], 0.035, 6);
        for (const height of [middle + 0.1, 0.55])
            context.addLight([0, height, 0], {
                color: glowColorOf('lanternGlow'),
                candela: height > 1 ? 9 : 5,
                behavior: steadyLight,
            });
        context.addCircleCollider([0, 0], 1.35);
    });

/**
 * The jaws of something that has no name, standing open on the bed as high as `height`: two great arcs of bone that
 * meet overhead, toothed all the way, wide enough to walk in by, and the first bones of a back behind them, each half in the mud.
 * From where they meet hangs a lure, and it is still lit.
 */
export const addGreatJaws = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wide = height * 0.42;
        const bone: MaterialKey = 'seaBone';
        const steps = 12;
        for (const side of [-1, 1]) {
            const foot = context.groundInFrame([side * wide, 0]) - 0.5;
            /** A point of the jaw, from its foot in the mud at 0 to where it meets the other overhead at 1. */
            const at = (t: number): Vec3 => [
                side * wide * Math.cos((t ** 1.15 * Math.PI) / 2) ** 0.75,
                foot + (height - foot) * Math.sin((t * Math.PI) / 2),
                -height * 0.2 * Math.sin(t * Math.PI * 0.9),
            ];
            const thick = (t: number) => height * (0.075 - 0.045 * t);
            for (let step = 0; step < steps; step++) {
                const [from, to] = [step / steps, (step + 1) / steps];
                mesh.taperedTube(bone, at(from), at(to), [thick(from), thick(to)], 9);
            }
            for (let tooth = 2; tooth < 15; tooth++) {
                if (random.chance(0.16)) continue;

                const t = tooth / 16;
                const root = at(t);
                const long = height * random.range(0.07, 0.13) * (1.15 - t * 0.5);
                // They point in, and a little back, so what came in did not leave.
                const inward: Vec3 = [-side * long * 0.8, -long * (0.2 + t * 0.7), -long * 0.45];
                mesh.taperedTube(
                    bone,
                    root,
                    [root[0] + inward[0], root[1] + inward[1], root[2] + inward[2]],
                    [thick(t) * 0.62, 0.012],
                    6,
                );
            }
            context.addCircleCollider([side * wide, 0], height * 0.09);
        }
        const lure: Vec3 = [height * 0.02, height * 0.5, height * 0.16];
        const crown: Vec3 = [0, height * 0.99, 0];
        const bow: Vec3 = [0, height * 0.86, height * 0.2];
        mesh.taperedTube('paleFlesh', crown, bow, [0.05, 0.03], 6);
        mesh.taperedTube('paleFlesh', bow, lure, [0.03, 0.016], 6);
        mesh.ellipsoid('abyssGlow', lure, [0.13, 0.19, 0.13], [0, 1, 0], 0, 12);
        context.addLight([lure[0], lure[1] - 0.1, lure[2] + 0.3], {
            color: glowColorOf('abyssGlow'),
            candela: 26,
            behavior: steadyLight,
        });
        for (let joint = 0; joint < 5; joint++) {
            const along = -height * 0.42 - joint * height * 0.17;
            const large = height * (0.1 - joint * 0.008);
            const x = Math.sin(joint * 0.6) * height * 0.05;
            const [before, after] = [-1, 1].map((end) => context.groundInFrame([x, along + end * large]));
            mesh.withFrame(
                {
                    position: [x, along],
                    turns: 0,
                    pose: {
                        yaw: random.range(-0.2, 0.2),
                        roll: random.range(-0.4, 0.4),
                        pitch: Math.atan2(before - after, large * 2),
                    },
                },
                () => {
                    mesh.tube(bone, [0, 0, -large * 0.55], [0, 0, large * 0.55], large * 0.72, 10, true);
                    mesh.taperedTube(bone, [0, 0, 0], [0, large * 2.6, -large * 0.8], [large * 0.34, large * 0.1], 6);
                    for (const side of [-1, 1])
                        mesh.taperedTube(
                            bone,
                            [0, 0, 0],
                            [side * large * 2.1, large * 0.5, 0],
                            [large * 0.3, large * 0.08],
                            6,
                        );
                },
                (before + after) / 2 + large * 0.4,
            );
            context.addCircleCollider([x, along], large);
        }
    });
