import type { MaterialKey } from '../../materials/materialCatalog';
import { boundsOf } from '../../shared/geometry';
import { clamp, lerp, smoothstep } from '../../shared/math';
import { expandRect, rectCorners } from '../../shared/rect';
import { distance3 } from '../../shared/vectors';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { signedArea } from '../MeshBatcher';
import { distanceToPath } from './caveHollow';
import type { Crags } from './crags';
import { addSheet } from './snowpack';

/** Water that stopped where it was: rivers and lakes to walk on, falls hung down a cliff, icicles, and what they hold. */

/** How far the ice stands over the ground it lies on, so no snow under it shows through. */
const iceLift = 0.045;
/** The cells ice is laid in, in metres. */
const iceCell = 0.4;

/** Ice over the ground wherever `cover` is above 0, its edge ragged and run out under the snow. */
const layIce = (context: ChunkContext, material: MaterialKey, bounds: Rect, cover: (point: Vec2) => number): void => {
    const { mesh, size } = context;
    const count = Math.round(size / iceCell);
    const step = size / count;
    const [i0, i1] = [Math.max(0, Math.floor(bounds.x0 / step)), Math.min(count, Math.ceil(bounds.x1 / step))];
    const [j0, j1] = [Math.max(0, Math.floor(bounds.z0 / step)), Math.min(count, Math.ceil(bounds.z1 / step))];
    const heightAt = (x: number, z: number) => context.groundHeight([clamp(x, 0, size), clamp(z, 0, size)]);
    const corner = (i: number, j: number): { at: Vec3; normal: Vec3; ice: number } => {
        const [x, z] = [i * step, j * step];
        const ice = cover([x, z]);
        const [east, south] = [
            heightAt(x + 0.2, z) - heightAt(x - 0.2, z),
            heightAt(x, z + 0.2) - heightAt(x, z - 0.2),
        ];
        const length = Math.hypot(east, 0.4, south);
        return {
            at: [x, heightAt(x, z) + clamp(ice * 0.35, -0.12, iceLift), z],
            normal: [-east / length, 0.4 / length, -south / length],
            ice,
        };
    };
    for (let i = i0; i < i1; i++) {
        let [first, last] = [j1, j0];
        for (let j = j0; j < j1; j++) {
            const corners = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)] as const;
            if (corners.every(({ ice }) => ice <= 0)) continue;

            [first, last] = [Math.min(first, j), Math.max(last, j + 1)];
            const [a, b, c, d] = corners;
            mesh.smoothTriangle(material, [a.at, b.at, c.at], [a.normal, b.normal, c.normal]);
            mesh.smoothTriangle(material, [a.at, c.at, d.at], [a.normal, c.normal, d.normal]);
        }
        // Nothing takes root in it.
        if (last > first)
            context.keptClear.push({ x0: i * step, z0: first * step, x1: (i + 1) * step, z1: last * step });
    }
};

/** A slow wander along a bank, from about −1 to 1. */
const bankWander = ([x, z]: Vec2): number =>
    Math.sin(x * 1.3 + z * 0.7) * 0.5 + Math.sin(z * 2.1 - x * 0.9) * 0.3 + Math.sin((x + z) * 3.7) * 0.2;

/** A frozen river along `paths`, about `half` metres either side of its middle, following the lie of the land. */
export const addFrozenRiver = (
    context: ChunkContext,
    paths: readonly (readonly Vec2[])[],
    half: number,
    material: MaterialKey = 'riverIce',
): void =>
    layIce(
        context,
        material,
        { x0: 0, z0: 0, x1: context.size, z1: context.size },
        (point) =>
            half + bankWander(point) * half * 0.22 - Math.min(...paths.map((path) => distanceToPath(path, ...point))),
    );

/** A frozen pool or lake round `center`, `radii` across, on ground that is level already. */
export const addFrozenLake = (
    context: ChunkContext,
    center: Vec2,
    radii: Vec2,
    material: MaterialKey = 'blackIce',
): void =>
    layIce(
        context,
        material,
        { x0: center[0] - radii[0], z0: center[1] - radii[1], x1: center[0] + radii[0], z1: center[1] + radii[1] },
        (point) =>
            (1 - Math.hypot((point[0] - center[0]) / radii[0], (point[1] - center[1]) / radii[1])) *
                Math.min(...radii) +
            bankWander(point) * 0.35 -
            0.4,
    );

/** Icicles hanging from an edge, `from` to `to`, up to `length` long, thickest where the most water ran. */
export const addIcicles = (context: ChunkContext, from: Vec3, to: Vec3, length: number, perMeter = 5): void => {
    const { mesh, random } = context;
    const count = Math.round(distance3(from, to) * perMeter);
    const wave = random.range(0, 6);
    for (let icicle = 0; icicle < count; icicle++) {
        const t = (icicle + random.range(0.1, 0.9)) / count;
        const run = 0.35 + 0.65 * Math.abs(Math.sin(t * 7 + wave));
        const drop = length * run * random.range(0.35, 1);
        const top: Vec3 = [lerp(from[0], to[0], t), lerp(from[1], to[1], t) + 0.02, lerp(from[2], to[2], t)];
        const thick = 0.012 + drop * 0.045;
        mesh.taperedTube(
            'fallIce',
            top,
            [top[0] + random.range(-0.02, 0.02), top[1] - drop, top[2] + random.range(-0.02, 0.02)],
            [thick, 0.003],
            5,
        );
    }
};

/**
 * An icefall down the face of the crag that stands behind `foot`, away from `out`, `width` metres across and as high
 * as the rock behind each part of it, up to `most`: columns run together, a skirt spread at the bottom, and a fringe of icicles in front.
 * Returns how high it came out, or nothing where no rock stands there to carry it.
 */
export const addIcefall = (
    context: ChunkContext,
    crags: Pick<Crags, 'topAt'>,
    { foot, out, width, most }: { foot: Vec2; out: Vec2; width: number; most: number },
): number | undefined => {
    const { random } = context;
    const across: Vec2 = [-out[1], out[0]];
    const [columns, depths, rows] = [18, 10, 22];
    const stepIn = 0.45;
    const ground = context.groundHeight(foot);
    const at = (u: number, back: number): Vec2 => [
        foot[0] + across[0] * u * width * 0.5 - out[0] * back,
        foot[1] + across[1] * u * width * 0.5 - out[1] * back,
    ];
    const inside = ([x, z]: Vec2) => Math.min(x, z, context.size - x, context.size - z) > 0;
    /** The crest of the rock over each step back from the foot, at five places across the fall. */
    const crests = Array.from({ length: 5 }, (_, probe) =>
        Array.from({ length: depths }, (_, depth) => {
            const point = at(probe / 2 - 1, depth * stepIn);
            return inside(point) ? (crags.topAt(point) ?? ground) - ground : 0;
        }),
    );
    const height = Math.min(most, Math.max(...crests[2]) - 0.1);
    if (height < 2.5) return undefined;

    const tops = crests.map((crest) => Math.max(...crest));
    /** What `valueOf` says at `u` across the fall, between the two probes either side of it. */
    const between = (u: number, valueOf: (probe: number) => number): number => {
        const place = clamp((u + 1) * 2, 0, 3.999);
        const probe = Math.floor(place);
        return lerp(valueOf(probe), valueOf(probe + 1), place - probe);
    };
    /** How far back the rock's face stands `up` metres up. Over the rock it is its crest, so no ice comes out behind. */
    const face = (u: number, up: number): number =>
        between(u, (probe) => stepIn * crests[probe].findIndex((crest) => crest >= Math.min(up, tops[probe])));
    const [ribs, wave] = [random.range(2.2, 3.4) * width, random.range(0, 6)];
    /** The top of the ice, which sinks to the ground where the rock behind it does. */
    const topOf = (u: number) =>
        Math.min(
            height * (1 - 0.22 * Math.abs(Math.sin(u * 3 + wave)) ** 2),
            Math.max(
                0.2,
                between(u, (probe) => tops[probe]),
            ),
        );
    const curtain = (material: MaterialKey, forward: number, phase: number): void => {
        const points: Vec3[] = [];
        for (let row = 0; row <= rows; row++) {
            const v = row / rows;
            for (let column = 0; column <= columns; column++) {
                const u = (column / columns) * 2 - 1;
                const up = topOf(u) * (1 - v);
                const rib = Math.abs(Math.cos(u * ribs + phase + Math.sin(v * 5 + u * 3) * 0.35)) ** 0.6;
                const bulge = 0.12 + rib * 0.42 + Math.sin(v * 9 + u * 7 + phase) * 0.07;
                const skirt = 0.95 * smoothstep(0.72, 1, v) ** 2;
                const edge = Math.sqrt(Math.max(0, 1 - u * u));
                const back = face(u, up) - forward - (bulge + skirt) * edge + (1 - edge) * 0.5;
                const point = at(u * (1 + skirt * 0.12), back);
                points.push([
                    point[0],
                    v === 1
                        ? context.groundHeight([clamp(point[0], 0, context.size), clamp(point[1], 0, context.size)]) -
                          0.15
                        : ground + up,
                    point[1],
                ]);
            }
        }
        addSheet(context, material, points, columns, [out[0], 0, out[1]]);
    };
    curtain('fallIceDeep', 0, wave + 1.3);
    curtain('fallIce', 0.05, wave);
    context.outOfReach(() => {
        for (let hung = Math.round(width * 5); hung > 0; hung--) {
            const u = random.range(-0.9, 0.9);
            const up = topOf(u) * random.range(0.35, 0.92);
            const [x, z] = at(u, face(u, up) - 0.5);
            const drop = random.range(0.5, Math.min(2.6, up * 0.8));
            context.mesh.taperedTube(
                random.chance(0.7) ? 'fallIce' : 'fallIceDeep',
                [x, ground + up, z],
                [x, ground + up - drop, z],
                [random.range(0.04, 0.13), 0.006],
                6,
            );
        }
    });
    const [low, high] = [at(-0.95, 0.4), at(0.95, 0.4)];
    context.addSegmentCollider(low, high, 1.05);
    return height;
};

/**
 * A window of ice in the floor along `outline`, walked on like the floor, over a dark hollow `depth` deep: `hold` sets
 * down what lies in it, its floor at −`depth`.
 */
export const addIceWindow = (
    context: ChunkContext,
    outline: readonly Vec2[],
    depth: number,
    hold: () => void,
): void => {
    const { mesh } = context;
    const hole = boundsOf(outline);
    context.floorHoles.push(hole);
    context.flatten(expandRect(hole, 1));
    const corners: Vec2[] = rectCorners(hole);
    mesh.polygon(context.info.zone.materials.floor, corners, 0, 'up', [outline]);
    const inward = signedArea(outline) > 0 ? 1 : -1;
    mesh.wall('fallIceDeep', outline, [-0.7, 0.01], inward, { closed: true, smooth: true });
    mesh.wall('blackIce', outline, [-depth, -0.7], inward, { closed: true, smooth: true });
    mesh.polygon('winterSnow', outline, -depth, 'up');
    hold();
    mesh.polygon('clearIce', outline, 0, 'up');
    context.addFloorPolygon(outline.map(([x, z]): Vec3 => [x, 0, z]));
};
