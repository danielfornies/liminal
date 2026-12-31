import { Matrix4, SphereGeometry } from 'three';
import type { ChunkContext } from '../../construction/ChunkContext';
import { valueNoise } from '../../construction/sculpt/sdf';
import { polar } from '../../shared/geometry';
import { lerp, smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import { onCircle } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { furnishWays, layWays } from './skyway';

/** The moon: how far through its middle to its skin, how high that middle hangs, and how far off the terrace's own. */
const moon = { radius: 5.2, up: 9.3, off: 3.4 } as const;

/** Its craters, the same ones every night: which way each lies from its middle, and how wide it is, on a moon of 1. */
const craters = Array.from({ length: 150 }, (_, index) => {
    const height = hashUnit('crater height', index) * 2 - 1;
    const angle = hashUnit('crater angle', index) * Math.PI * 2;
    const level = Math.sqrt(1 - height * height);
    return {
        toward: onCircle(angle, level, height) satisfies Vec3,
        wide: 0.045 + 0.36 * hashUnit('crater', index) ** 4.5,
    };
});

/** How far its skin is from its middle towards `[x, y, z]`, a step of 1: bowls with raised rims over rough ground. */
const skinToward = (x: number, y: number, z: number): number => {
    // Where craters overlap, the highest rim and the deepest bowl win, so neither piles up.
    let [rim, bowl] = [0, 0];
    for (const { toward, wide } of craters) {
        const apart = Math.hypot(x - toward[0], y - toward[1], z - toward[2]) / wide;
        if (apart > 1.45) continue;

        rim = Math.max(rim, Math.min(0.022, wide * 0.14) * smoothstep(1.45, 1, apart));
        bowl = Math.max(bowl, Math.min(0.07, wide * 0.42) * smoothstep(1.03, 0.72, apart));
    }
    const rough = 0.014 * valueNoise(x * 3, y * 3, z * 3) + 0.007 * valueNoise(x * 13, y * 13, z * 13);
    return 1 + rough + rim - bowl;
};

const drawMoon = ({ mesh }: ChunkContext, middle: Vec3): void => {
    const skin = new SphereGeometry(1, 150, 90);
    const position = skin.attributes.position;
    for (let index = 0; index < position.count; index++) {
        const [x, y, z] = [position.getX(index), position.getY(index), position.getZ(index)];
        const reach = moon.radius * skinToward(x, y, z);
        position.setXYZ(index, x * reach, y * reach, z * reach);
    }
    skin.computeVertexNormals();
    mesh.geometry('moonDust', skin, new Matrix4().makeTranslation(...middle), 'planar');
};

/** A long wooden ladder from `foot` up to `head`, its rails drawing in towards the top. */
const drawLadder = ({ mesh }: ChunkContext, foot: Vec3, head: Vec3): void => {
    const [dx, dz] = [head[0] - foot[0], head[2] - foot[2]];
    const run = Math.hypot(dx, dz) || 1;
    const across: Vec2 = [-dz / run, dx / run];
    const at = (share: number, side: number): Vec3 => {
        const half = (0.27 - share * 0.09) * side;
        return [
            foot[0] + dx * share + across[0] * half,
            lerp(foot[1], head[1], share),
            foot[2] + dz * share + across[1] * half,
        ];
    };
    for (const side of [-1, 1]) mesh.tube('oakBeam', at(-0.01, side), at(1.02, side), 0.032, 6, true);
    const rungs = Math.round(Math.hypot(run, head[1] - foot[1]) / 0.31);
    for (let rung = 1; rung < rungs; rung++)
        mesh.tube('oakBeam', at(rung / rungs, -1.1), at(rung / rungs, 1.1), 0.018, 6);
};

/** A round window let into the moon where the ladder comes to it, with somebody's lamp on behind it. */
const drawWindow = ({ mesh }: ChunkContext, [x, y, z]: Vec3, yaw: number, pitch: number): void =>
    mesh.withFrame(
        { position: [x, z], turns: 0, pose: { yaw, pitch } },
        () => {
            mesh.tube('oakBeam', [0, 0, -0.5], [0, 0, 0.1], 0.5, 20, true);
            mesh.tube('lampWindow', [0, 0, 0.09], [0, 0, 0.112], 0.41, 20, true);
            for (const [bar, tall] of [
                [0.42, 0.018],
                [0.018, 0.42],
            ])
                mesh.box('oakBeam', [-bar, -tall, 0.1], [bar, tall, 0.135]);
        },
        y,
    );

/**
 * The moon, come down so near a terrace that somebody has leant a ladder on it. It is no bigger than a house. Where the
 * ladder ends there is a round window, and a light on.
 */
const nearMoon: Archetype = {
    zone: 'skyway',
    label: 'Ladder to the moon',
    weight: 0,
    isRetired: true,
    holdsOddities: false,
    build: (context) => {
        const { random } = context;
        const ways = layWays(context, { hub: 3.8 });
        const { hub } = ways;
        if (hub) {
            // Over a corner, where no way leaves the terrace.
            const facing = Math.PI / 4 + random.integer(0, 3) * (Math.PI / 2);
            const [mx, mz] = polar(hub.center, facing, moon.off);
            const middle: Vec3 = [mx, moon.up, mz];
            drawMoon(context, middle);
            // The ladder meets the skin low on the side that looks back over the terrace.
            const pitch = 0.42;
            const [back, down] = [Math.cos(pitch), -Math.sin(pitch)];
            const reach = moon.radius * 0.985;
            const [wx, wz] = polar([mx, mz], facing + Math.PI, back * reach);
            const face: Vec3 = [wx, moon.up + down * reach, wz];
            const [fx, fz] = polar(hub.center, facing + Math.PI, 2.9);
            const [lx, lz] = polar([wx, wz], facing + Math.PI, 0.22);
            drawLadder(context, [fx, 0, fz], [lx, face[1] - 0.62, lz]);
            drawWindow(context, face, -facing - Math.PI / 2, pitch);
            context.addCircleCollider([fx, fz], 0.32);
            context.addLight([lerp(wx, fx, 0.12), face[1] - 0.5, lerp(wz, fz, 0.12)], {
                color: 0xffc98a,
                candela: 3,
                behavior: steadyLight,
            });
            ways.spots.push(rectAround([fx, fz], 0.8), rectAround(hub.center, 0.9));
            context.addSight(hub.center, 2.6, 'wondrous');
        }
        furnishWays(context, ways);
    },
};

export const nearMoonArchetypes = { nearMoon } satisfies Record<string, Archetype>;
