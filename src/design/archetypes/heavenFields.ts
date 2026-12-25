import type { ChunkContext } from '../../construction/ChunkContext';
import { addGardenTemple, templeReach } from '../../construction/elements/gardenPieces';
import { offsetPath } from '../../construction/elements/organic';
import { addGrassTuft } from '../../construction/props/groundCover';
import {
    addArchway,
    addArrowSign,
    addRainbow,
    addSunflower,
    addWhiteBench,
    addWhiteSlab,
} from '../../construction/props/heavenProps';
import { addBlossomTree } from '../../construction/props/sacredProps';
import { rectAround } from '../../shared/rect';
import type { QuarterTurns, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { flowerAt } from '../flowerFields';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import { axisFrame, claimAcrossWays, layTrails, preferredAxis, type Trail, turnsToward } from './recipes';

/**
 * The Flower Hills: rolling grass thick with flowers, pale paths winding over the hills from one chunk to the
 * next, and walls and arches of glossy white standing in the flowers.
 */

/** Half the width of a path over the hills, and the ground kept clear either side of it. */
const pathHalf = 0.7;
const pathMargin = 0.3;

/**
 * Winds a path from every opening to `hub`, crossing open sides where the next chunk's paths do, and keeps
 * it clear. Nothing is drawn until {@link drawPaths}.
 */
export const layPaths = (context: ChunkContext, hub: Vec2): Trail[] => {
    context.flatten(rectAround(hub, 1.8));
    context.placement.reserve(rectAround(hub, 1.4));
    return layTrails(context, hub, pathHalf + pathMargin, 0.4, true);
};

/** Draws the paths laid by {@link layPaths}: worn pale earth lying on the grass, and a round where they meet. */
export const drawPaths = (context: ChunkContext, trails: readonly Trail[], hub: Vec2): void => {
    const lifted = ([x, z]: Vec2): Vec3 => [x, context.groundHeight([x, z]) + 0.04, z];
    for (const { points } of trails) {
        if (points.length < 2) continue;
        // Along its middle too, so that the crown of a rise never comes up through it.
        const [left, middle, right] = [offsetPath(points, pathHalf), points, offsetPath(points, -pathHalf)];
        context.mesh.strip('heavenPath', left.map(lifted), middle.map(lifted), [0, 1, 0]);
        context.mesh.strip('heavenPath', middle.map(lifted), right.map(lifted), [0, 1, 0]);
    }
    context.mesh.disc('heavenPath', hub, [0, 1.3], context.groundHeight(hub) + 0.045);
};

/** Whether a tuft may grow at `point`: on the ground, off the paths and clear of anything standing there. */
export const isOpenGround = (context: ChunkContext, point: Vec2): boolean => {
    const rect = rectAround(point, 0.12);
    return (
        point[0] > 0.2 &&
        point[1] > 0.2 &&
        point[0] < context.size - 0.2 &&
        point[1] < context.size - 0.2 &&
        context.placement.isFree(rect, { borderMargin: 0, ignoreOpenEdges: true }) &&
        context.isClear(rect) &&
        !context.isKeptClear(point, 0.12)
    );
};

/** A bed of its field's flower round `center`, `radius` across, `density` tufts to the square metre, thinning at its edge. */
export const bloom = (context: ChunkContext, center: Vec2, radius: number, density: number): void => {
    const { random } = context;
    const count = Math.round(Math.PI * radius * radius * density);
    for (let tuft = 0; tuft < count; tuft++) {
        const reach = radius * Math.sqrt(random.next());
        const angle = random.range(0, Math.PI * 2);
        const point: Vec2 = [center[0] + Math.cos(angle) * reach, center[1] + Math.sin(angle) * reach];
        if (isOpenGround(context, point))
            addGrassTuft(context, random, point, random.range(0.3, 0.62), flowerAt(context, point));
    }
};

/** Beds of flowers in drifts over the free ground, `count` of them. */
export const flowerBeds = (context: ChunkContext, count: number): void => {
    const { random, size } = context;
    for (let bed = 0; bed < count; bed++)
        bloom(
            context,
            [random.range(1, size - 1), random.range(1, size - 1)],
            random.range(1.2, 2.6),
            random.range(2.5, 4.5),
        );
};

/** Trees in blossom, all pink or all white over a stretch of the hills, `count` of them at most where there is room. */
export const blossomTrees = (context: ChunkContext, count: number): void => {
    const { random, size } = context;
    const foliage = wingRandom(context.info, 'blossom').chance(0.65) ? 'blossomPink' : 'blossom';
    for (let tree = 0; tree < count; tree++) {
        const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
        if (!context.placement.claim(rectAround(position, 1.3), { borderMargin: 0.4 })) continue;
        const height = random.range(3.2, 4.6);
        context.withFrame({ position, turns: 0 }, () => addBlossomTree(context, [0, 0], height, foliage));
    }
};

/** A white bench beside the hub, facing it, where there is room. */
const benchBy = (context: ChunkContext, hub: Vec2): void => {
    const { random } = context;
    for (let attempt = 0; attempt < 6; attempt++) {
        const angle = random.range(0, Math.PI * 2);
        const position: Vec2 = [hub[0] + Math.cos(angle) * 3.4, hub[1] + Math.sin(angle) * 3.4];
        if (!claimAcrossWays(context, rectAround(position, 0.9), { borderMargin: 0.6, round: 0.7 })) continue;
        addWhiteBench(context, { position, turns: turnsToward([hub[0] - position[0], hub[1] - position[1]]) });
        return;
    }
};

const hubNear = (context: ChunkContext, spread: number): Vec2 => {
    const { random, size } = context;
    return [size / 2 + random.range(-spread, spread), size / 2 + random.range(-spread, spread)];
};

/**
 * A hillside in flower: a pale path winding over the rise and on into the next hill, trees in pink and white
 * blossom, drifts of its field's one flower, and a white bench to sit and look out from.
 */
const flowerHill: Archetype = {
    zone: 'meadow',
    label: 'Flowering hillside',
    weight: 1.8,
    build: (context) => {
        const { random } = context;
        const hub = hubNear(context, 2.5);
        const trails = layPaths(context, hub);
        blossomTrees(context, random.integer(1, 4));
        if (random.chance(0.6)) benchBy(context, hub);
        flowerBeds(context, random.integer(5, 9));
        drawPaths(context, trails, hub);
    },
};

/**
 * A temple in the garden, as the English set theirs on a rise to be walked to: a ring of white columns on
 * steps under a dome, open all round to the flowers, the paths meeting beneath it.
 */
const gardenTemple: Archetype = {
    zone: 'meadow',
    label: 'Temple in the flowers',
    weight: 1.3,
    build: (context) => {
        const { random, size } = context;
        const hub: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        context.flatten(rectAround(hub, templeReach + 0.5));
        const trails = layPaths(context, hub);
        context.placement.reserve(rectAround(hub, templeReach + 0.2));
        drawPaths(context, trails, hub);
        addGardenTemple(context, hub);
        blossomTrees(context, random.integer(2, 4));
        flowerBeds(context, random.integer(6, 9));
    },
};

/** The rooms of the house in the poppies, one inside another: how far each wall stands from the middle, and its height. */
const poppyRooms = [
    { reach: 6.1, height: 2.7 },
    { reach: 4.1, height: 3.5 },
    { reach: 2.1, height: 4.3 },
] as const;

const poppyWallDepth = 0.28;
const poppyDoor = { half: 0.8, head: 2.15 } as const;

/**
 * One wall of a room in the poppies, `reach` from `middle` on the side at `turns` and as long as the room is wide, with
 * a doorway in the middle of it, or whole and with a green arrow on it where the way on runs along it.
 */
const addPoppyWall = (
    context: ChunkContext,
    middle: Vec2,
    { reach, height }: (typeof poppyRooms)[number],
    { turns, hasDoor }: { turns: QuarterTurns; hasDoor: boolean },
): void => {
    const [sin, cos] = [Math.round(Math.sin((turns * Math.PI) / 2)), Math.round(Math.cos((turns * Math.PI) / 2))];
    const at = (along: number): Vec2 => [middle[0] + sin * reach + cos * along, middle[1] + cos * reach - sin * along];
    const end = reach + poppyWallDepth / 2;
    if (!hasDoor) {
        addWhiteSlab(context, at(-end), at(end), height, poppyWallDepth);
        addArrowSign(context, [at(-end), at(end)], { along: end, height: 2.1, facing: 1, thickness: poppyWallDepth });
        return;
    }

    const { half, head } = poppyDoor;
    addWhiteSlab(context, at(-end), at(-half), height, poppyWallDepth);
    addWhiteSlab(context, at(half), at(end), height, poppyWallDepth);
    const [[x0, z0], [x1, z1]] = [at(-half - 0.05), at(half + 0.05)];
    const deep = poppyWallDepth / 2 - 0.004;
    context.mesh.box(
        'heavenWhite',
        [Math.min(x0, x1) - Math.abs(sin) * deep, head, Math.min(z0, z1) - Math.abs(cos) * deep],
        [Math.max(x0, x1) + Math.abs(sin) * deep, height, Math.max(z0, z1) + Math.abs(cos) * deep],
    );
};

/**
 * A house of glossy white walls with no roof, in a field of poppies: three rooms one inside another, each taller
 * than the last, and poppies for a floor in all of them. Either every doorway stands in line, so that the hills show
 * through frame after frame, or each room is entered from another side and has to be walked round.
 */
const poppyWalls: Archetype = {
    zone: 'meadow',
    label: 'House in the poppies',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        const middle: Vec2 = [size / 2, size / 2];
        context.flatten(rectAround(middle, poppyRooms[0].reach));
        const inLine = random.chance(0.5);
        const turned = random.integer(0, 1);
        poppyRooms.forEach((room, index) => {
            const across = inLine ? turned : (turned + index) % 2;
            // The outer room is open on all four sides, so that whoever comes upon it can walk in.
            for (const turns of [0, 1, 2, 3] as const)
                addPoppyWall(context, middle, room, { turns, hasDoor: index === 0 || turns % 2 === across });
        });
        // Poppies everywhere the walls leave, thick as a crop, but for the way through the doorways.
        for (let x = 0.3; x < size; x += 0.46)
            for (let z = 0.3; z < size; z += 0.46) {
                const point: Vec2 = [x + random.range(-0.15, 0.15), z + random.range(-0.15, 0.15)];
                const offset = Math.max(Math.abs(point[0] - middle[0]), Math.abs(point[1] - middle[1]));
                const inWall = poppyRooms.some(({ reach }) => Math.abs(offset - reach) < 0.3);
                if (!inWall && random.chance(0.8) && isOpenGround(context, point))
                    addGrassTuft(context, random, point, random.range(0.35, 0.6), 'poppyTuft');
            }
        context.placement.reserve(rectAround(middle, poppyRooms[0].reach + 0.3));
    },
};

/**
 * A line of glossy white arches across the hill, the path passing under one of them, flowers flooding
 * through the others and up against their piers, as if a house had been built and then let the meadow in.
 */
const whiteArches: Archetype = {
    zone: 'meadow',
    label: 'Arches in the flowers',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        const hub = hubNear(context, 1.5);
        const trails = layPaths(context, hub);
        const frame = axisFrame(preferredAxis(context));
        // The arcade crosses the frame's axis between the hub and the start or the end of the chunk.
        const line = random.chance(0.5) ? random.range(3.2, 5) : size - random.range(3.2, 5);
        const crossings = trails
            .flatMap(({ points }) => {
                const index = points.findIndex(
                    (point, i) =>
                        i > 0 &&
                        Math.sign(alongOf(frame.axis, point) - line) !==
                            Math.sign(alongOf(frame.axis, points[i - 1]) - line),
                );
                return index > 0 ? [acrossOf(frame.axis, points[index])] : [];
            })
            .sort((a, b) => a - b);
        const module = 3.2;
        const centres: number[] = [];
        for (const crossing of crossings)
            if (!centres.some((centre) => Math.abs(centre - crossing) < module))
                centres.push(Math.min(size - module / 2 - 0.3, Math.max(module / 2 + 0.3, crossing)));
        // More arches fill the gaps between, now and then left out.
        for (let across = module / 2 + 0.3; across < size - module / 2; across += module) {
            if (centres.some((centre) => Math.abs(centre - across) < module) || random.chance(0.25)) continue;
            centres.push(across);
        }
        const turns: QuarterTurns = frame.axis === 'x' ? 0 : 1;
        const spring = random.range(1.9, 2.4);
        for (const centre of centres) {
            const position = frame.point(line, centre);
            addArchway(
                context,
                { position, turns, elevation: context.groundHeight(position) },
                {
                    width: module + 0.02,
                    height: spring + 1.6,
                    opening: 2.2,
                    spring,
                    thickness: 0.36,
                },
            );
            context.placement.reserve(
                rectAround(position, frame.axis === 'x' ? 0.3 : module / 2, frame.axis === 'x' ? module / 2 : 0.3),
            );
            bloom(context, frame.point(line + random.pick([-1.2, 1.2]), centre), random.range(1, 1.8), 5);
        }
        blossomTrees(context, random.integer(0, 2));
        flowerBeds(context, random.integer(4, 7));
        drawPaths(context, trails, hub);
    },
};

/** Where `point` lies along the frame's axis, and across it. */
const alongOf = (axis: 'x' | 'z', [x, z]: Vec2): number => (axis === 'x' ? x : z);
const acrossOf = (axis: 'x' | 'z', [x, z]: Vec2): number => (axis === 'x' ? z : x);

/**
 * Sunflowers in rows taller than a child, all their faces turned the same way to the sun, a path wandering
 * through them over the hill.
 */
const sunflowers: Archetype = {
    zone: 'meadow',
    label: 'Sunflowers',
    weight: 1.2,
    build: (context) => {
        const { random, size } = context;
        const hub = hubNear(context, 2.5);
        const trails = layPaths(context, hub);
        const frame = axisFrame(preferredAxis(context));
        const facing = turnsToward([0.3, 1]);
        for (let row = 1; row < size; row += 1.15)
            for (let along = 0.6; along < size; along += 0.9) {
                if (random.chance(0.25)) continue;
                const position = frame.point(along + random.range(-0.2, 0.2), row + random.range(-0.15, 0.15));
                if (!context.placement.claim(rectAround(position, 0.18), { borderMargin: 0.3 })) continue;
                addSunflower(context, { position, turns: facing, decay: 'whole' }, random.range(1.4, 2.1));
            }
        flowerBeds(context, random.integer(1, 3));
        drawPaths(context, trails, hub);
    },
};

/**
 * The foot of the rainbow: it comes down into the flowers here, both its ends sunk in the hill, and the
 * path runs under its arch past a white bench and a tree in blossom.
 */
const rainbowFoot: Archetype = {
    zone: 'meadow',
    label: 'Where the rainbow ends',
    weight: 0.7,
    build: (context) => {
        const { random } = context;
        const hub = hubNear(context, 1);
        const trails = layPaths(context, hub);
        const ground = context.groundHeight(hub);
        addRainbow(context, [hub[0], ground - 0.6, hub[1]], random.range(6.2, 7.4), random.range(0, Math.PI));
        benchBy(context, hub);
        blossomTrees(context, random.integer(1, 2));
        flowerBeds(context, random.integer(6, 10));
        drawPaths(context, trails, hub);
        // The air under the arch glimmers.
        context.addLight([hub[0], ground + 4, hub[1]], {
            color: 0xfff2e0,
            candela: 4,
            fill: true,
            behavior: steadyLight,
        });
    },
};

export const heavenFieldArchetypes = {
    flowerHill,
    gardenTemple,
    poppyWalls,
    whiteArches,
    sunflowers,
    rainbowFoot,
} satisfies Record<string, Archetype>;
