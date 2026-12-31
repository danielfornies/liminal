import { Vector3 } from 'three';
import { lerp } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { addIvy } from '../props/sacredProps';
import { addLimb, addSpray } from './nature';

/**
 * What comes in where a roof has gone: creepers let down through the gap, roots feeling about for the ground, and ivy over
 * the walls. None of it stops anyone, and the lowest of it brushes past at the height of a face.
 */

/** How near the floor anything hanging comes. */
const lowest = 1.45;

/** The line something hanging takes from `from`, `length` metres down, drifting as it goes, a point a metre or so. */
const hangingPath = (random: SeededRandom, [x, y, z]: Vec3, length: number, drift: number): Vec3[] => {
    const steps = Math.max(3, Math.round(length / 1.1));
    const [towardX, towardZ] = [random.range(-drift, drift), random.range(-drift, drift)];
    return Array.from({ length: steps + 1 }, (_, step): Vec3 => {
        const share = step / steps;
        const sway = step === 0 ? 0 : 0.09;
        return [
            x + towardX * share + random.range(-sway, sway),
            y - length * share,
            z + towardZ * share + random.range(-sway, sway),
        ];
    });
};

/** A creeper let down `length` metres from `from`, thick with dark leaves where it comes in and thinner towards its tip. */
export const addHangingCreeper = (context: ChunkContext, from: Vec3, length: number): void => {
    const { random, mesh } = context;
    const path = hangingPath(random, from, length, 0.5);
    addLimb(context, 'deadwood', path, { radii: [0.022, 0.006], sides: 4, rings: path.length });
    const leaves = random.chance(0.7) ? 'leafDark' : 'leafOlive';
    const sprays = Math.round(length * (mesh.detail < 0.75 ? 2 : 3.2));
    for (let spray = 0; spray < sprays; spray++) {
        const share = (spray + random.range(0, 0.8)) / sprays;
        const at = share * (path.length - 1);
        const [above, below] = [path[Math.floor(at)], path[Math.min(path.length - 1, Math.floor(at) + 1)]];
        const between = at - Math.floor(at);
        const heading = random.range(0, Math.PI * 2);
        const facing = new Vector3(Math.cos(heading), random.range(-0.1, 0.5), Math.sin(heading)).normalize();
        const centre = new Vector3(...above).lerp(new Vector3(...below), between).addScaledVector(facing, 0.05);
        addSpray(context, leaves, centre, {
            facing,
            lit: facing,
            half: (0.3 - 0.17 * share) * random.range(0.8, 1.2),
            turn: Math.PI + random.range(-0.5, 0.5),
        });
    }
};

/** A bare root let down `length` metres from `from`, thinner ones parting from it and going their own way. */
export const addHangingRoot = (context: ChunkContext, from: Vec3, length: number): void => {
    const { random } = context;
    const path = hangingPath(random, from, length, 0.9);
    const girth = random.range(0.025, 0.055);
    addLimb(context, 'bark', path, { radii: [girth, 0.006], sides: 5, rings: path.length * 2, gnarl: 0.3 });
    for (let fork = random.integer(1, 3); fork > 0; fork--) {
        const start = path[random.integer(1, path.length - 2)];
        const reach = Math.min(start[1] - lowest, length * random.range(0.2, 0.45));
        if (reach < 0.4) continue;

        const twig = hangingPath(random, start, reach, 0.8);
        addLimb(context, 'bark', twig, { radii: [girth * 0.45, 0.004], sides: 4, rings: twig.length });
    }
};

/**
 * Creepers and roots coming in over the lip of a gap in a roof, `count` of them, from the points `rim` gives round it, each of
 * `lengths` metres or as much as leaves it clear of the floor, and a mass of leaves over the lip where they come thickest.
 */
export const growThroughGap = (
    context: ChunkContext,
    rim: (share: number) => Vec3,
    { count, lengths }: { count: number; lengths: Vec2 },
): void => {
    const { random } = context;
    for (let strand = 0; strand < count; strand++) {
        const from = rim((strand + random.range(0, 0.9)) / count);
        // Most fall short, and one in a while reaches all the way down.
        const wanted = random.chance(0.18) ? lengths[1] * 1.5 : random.range(...lengths);
        const length = Math.min(wanted, from[1] - lowest);
        if (length < 0.6) continue;

        if (random.chance(0.64)) {
            addHangingCreeper(context, from, length);
            if (random.chance(0.5))
                addHangingCreeper(context, [from[0] + 0.16, from[1], from[2] + 0.12], length * random.range(0.4, 0.8));
        } else addHangingRoot(context, from, length);
        if (random.chance(0.3)) addIvy(context, from, random.range(0.3, 0.6));
    }
};

/** The points round the edge of `rect` at `height`, for {@link growThroughGap}. */
export const rimOf =
    ({ x0, z0, x1, z1 }: Rect, height: number) =>
    (share: number): Vec3 => {
        const [wide, deep] = [x1 - x0, z1 - z0];
        const along = (share % 1) * 2 * (wide + deep);
        if (along < wide) return [x0 + along, height, z0];
        if (along < wide + deep) return [x1, height, z0 + along - wide];
        if (along < 2 * wide + deep) return [x1 - (along - wide - deep), height, z1];
        return [x0, height, z1 - (along - 2 * wide - deep)];
    };

/** Ivy over the wall at `side`, spreading as it climbs from the floor at `along` to `top`, stems showing through it. */
export const addWallIvy = (context: ChunkContext, side: Side, along: number, top: number): void => {
    const { random, mesh } = context;
    const [x, , z] = wallFacePoint(side, along, 0, 0);
    const [nx, , nz] = wallFaceNormal(side);
    mesh.withFrame({ position: [x, z], turns: 0, pose: { yaw: Math.atan2(nx, nz) } }, () => {
        const spread = random.range(1, 1.9);
        const stems = Array.from({ length: random.integer(3, 5) }, () => {
            const [lean, height] = [random.range(-spread, spread), top * random.range(0.55, 1)];
            const steps = 5;
            return Array.from({ length: steps + 1 }, (_, step): Vec3 => {
                const share = step / steps;
                return [lean * share ** 0.8 + random.range(-0.14, 0.14), height * share, 0.05];
            });
        });
        for (const stem of stems)
            addLimb(context, 'deadwood', stem, { radii: [0.035, 0.008], sides: 4, rings: 8, gnarl: 0.2 });
        const sprays = Math.round(top * (mesh.detail < 0.75 ? 5 : 8));
        for (let spray = 0; spray < sprays; spray++) {
            const stem = random.pick(stems);
            const at = random.range(0.1, stem.length - 1.001);
            const [[ax, ay], [bx, by]] = [stem[Math.floor(at)], stem[Math.floor(at) + 1]];
            const between = at - Math.floor(at);
            const facing = new Vector3(random.range(-0.45, 0.45), random.range(-0.1, 0.5), 1).normalize();
            addSpray(
                context,
                spray % 4 ? 'leafDark' : 'leafOlive',
                new Vector3(
                    lerp(ax, bx, between) + random.range(-0.22, 0.22),
                    lerp(ay, by, between),
                    random.range(0.07, 0.2),
                ),
                { facing, lit: facing, half: random.range(0.2, 0.36), turn: random.range(-0.8, 0.8) },
            );
        }
    });
};
