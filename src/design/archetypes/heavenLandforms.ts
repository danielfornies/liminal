import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { offsetPath } from '../../construction/elements/organic';
import { type Landform, shapeGround } from '../../construction/elements/relief';
import { addGrassTuft } from '../../construction/props/groundCover';
import { addWhiteBench } from '../../construction/props/heavenProps';
import { clamp, lerp, smoothstep } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { type FlowerTuft, flowerAt, flowerTufts } from '../flowerFields';
import type { Archetype } from './archetype';
import { isOpenGround } from './heavenFields';
import { crossingOf, turnsToward } from './recipes';

/** The Flower Hills where somebody has drawn on them: flowers sown in ruled stripes, and a hill cut into a spiral. */

/**
 * How wide a stripe of the bulb fields is with the furrow after it, how much of that is furrow, how far apart its rows
 * stand and the plants along them, and how high they grow, in metres.
 */
const stripes = { pitch: 3.2, furrow: 0.8, row: 0.4, plant: 0.3, height: [0.4, 0.5] } as const;

/** What the stripe `index` of the world's bulb fields is sown with: every flower in turn, never two alike side by side. */
const stripeFlower = (seed: number, index: number): FlowerTuft => {
    const order = new SeededRandom(hash(seed, 'bulb fields')).shuffle([...flowerTufts]);
    return order[((index % order.length) + order.length) % order.length];
};

/** A path of pale earth along `points`, `half` metres either side of them, lying on the ground. */
const layEarth = (context: ChunkContext, points: readonly Vec2[], half: number): void => {
    const lifted = ([x, z]: Vec2): Vec3 => [x, context.groundHeight([x, z]) + 0.06, z];
    // In four strips, so that the ground never comes up through the middle of one.
    const lines = [1, 0.5, 0, -0.5, -1].map((share) => offsetPath([...points], half * share).map(lifted));
    for (const [strip, line] of lines.slice(1).entries())
        context.mesh.strip('heavenPath', lines[strip], line, [0, 1, 0]);
};

/** Where a way crosses `side` into the room: where the next chunk's does along an open side, or the middle of a doorway. */
const wayInAt = (context: ChunkContext, side: Side): Vec2 => {
    const { size, info } = context;
    const { shape } = info.edges[side];
    const span = openSpanOf(shape) ?? [0, size];
    const along = shape.kind === 'open' ? crossingOf(context, side) : (span[0] + span[1]) / 2;
    const across: Record<Side, Vec2> = { n: [along, 0], s: [along, size], w: [0, along], e: [size, along] };
    return across[side];
};

/** Points about `step` metres apart along the straight legs through `corners`. */
const alongLine = (corners: readonly Vec2[], step: number): Vec2[] =>
    corners.slice(1).reduce<Vec2[]>(
        (points, to, leg) => {
            const from = corners[leg];
            const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / step));
            for (let index = 1; index <= steps; index++)
                points.push([lerp(from[0], to[0], index / steps), lerp(from[1], to[1], index / steps)]);
            return points;
        },
        [corners[0]],
    );

/** A point of the bulb fields by how far along their rows it lies and how far across them. */
type RowPoint = (along: number, across: number) => Vec2;

/**
 * The lanes of the bulb fields: one dead straight along the rows, from field to field, and where the fields end, a way
 * off it to where the next hill's path comes in.
 */
const layLanes = (context: ChunkContext, runsSouth: boolean, at: RowPoint): Vec2[][] => {
    const middle = context.size / 2;
    const ends = runsSouth ? (['n', 's'] as const) : (['w', 'e'] as const);
    const flanks = runsSouth ? (['w', 'e'] as const) : (['n', 's'] as const);
    const isPlain = (side: Side) =>
        openSpanOf(context.info.edges[side].shape) && context.info.edges[side].neighbor.archetype !== 'bulbFields';
    const enters = (side: Side) => context.stairFeet[side] ?? wayInAt(context, side);
    const lane = [
        at(0, middle),
        at(3, middle),
        at(middle, middle),
        at(context.size - 3, middle),
        at(context.size, middle),
    ];
    ends.forEach((side, end) => {
        if (isPlain(side)) lane[end ? lane.length - 1 : 0] = enters(side);
    });
    const joins = flanks.filter(isPlain).map((side) => {
        const entry = enters(side);
        return [entry, at(clamp(runsSouth ? entry[1] : entry[0], 3, context.size - 3), middle)];
    });
    return [lane, ...joins].map((points) => alongLine(points, 0.4));
};

/**
 * Bulb fields: the hills sown in stripes as straight as a ruler, a colour to each, which run up over every rise and down
 * the other side whatever the ground does, and one lane as straight between them.
 */
const bulbFields: Archetype = {
    zone: 'meadow',
    label: 'Bulb fields',
    weight: 1.7,
    build: (context) => {
        const { random, size, origin, info } = context;
        context.standAlone();
        const runsSouth = hash(info.worldSeed, 'bulb rows') % 2 === 0;
        const at: RowPoint = (along, across) => (runsSouth ? [across, along] : [along, across]);
        const lanes = layLanes(context, runsSouth, at);
        for (const lane of lanes)
            for (const point of lane) context.keptClear.push(rectAround(point, spiral.path + 0.2));

        const { pitch, furrow, row, plant, height } = stripes;
        for (let across = row / 2; across < size; across += row) {
            // The lane runs down a furrow, so a stripe begins half a pitch to the side of it.
            const strip = (origin[runsSouth ? 0 : 1] + across) / pitch + 0.5;
            const inStripe = (strip - Math.floor(strip)) * pitch;
            if (inStripe < furrow / 2 || inStripe > pitch - furrow / 2) continue;

            const flower = stripeFlower(info.worldSeed, Math.floor(strip));
            for (let along = plant / 2; along < size; along += plant) {
                const point = at(along + random.range(-0.06, 0.06), across + random.range(-0.04, 0.04));
                if (!isOpenGround(context, point)) continue;
                addGrassTuft(context, random, point, random.range(...height), flower, { cards: 2, width: 0.42 });
            }
        }
        for (const lane of lanes) layEarth(context, lane, spiral.path + 0.1);
        // Weeded: the wild grass keeps to the furrows.
        for (let stripe = 0; stripe <= size / pitch; stripe++) {
            const middle = stripe * pitch;
            const half = (pitch - furrow) / 2;
            context.keptClear.push(
                rectAround(at(size / 2, middle), runsSouth ? half : size / 2, runsSouth ? size / 2 : half),
            );
        }
    },
};

/** The spiral hill, in metres: its foot, the level top, and how far in and how far up one turn of the path takes it. */
const spiral = { foot: 6.1, top: 1.2, pitch: 2.35, rise: 1.35, path: 0.5, ring: 6.9 } as const;

/** Where the path up the hill lies between one turn and the next: the share of the pitch that is level, before the bank. */
const shelf = 0.52;

/** The turns of the path the hill has, from its foot to its top. */
const spiralTurns = (spiral.foot - spiral.top) / spiral.pitch;

/** The ground of the spiral hill round `center`: a path climbing round it from `start`, and a bank up to the turn above. */
const spiralForm =
    (center: Vec2, start: number): Landform =>
    ([x, z]) => {
        const distance = Math.hypot(x - center[0], z - center[1]);
        if (distance > spiral.foot) return 0;

        const turned = Math.atan2(z - center[1], x - center[0]) - start;
        const round = (((turned / (Math.PI * 2)) % 1) + 1) % 1;
        const wound = (spiral.foot - distance) / spiral.pitch - round;
        const turn = Math.floor(wound);
        return spiral.rise * clamp(turn + round + smoothstep(shelf, 1, wound - turn), 0, spiralTurns);
    };

/** The middle of the path up the hill, from its foot to the top. */
const spiralPath = (center: Vec2, start: number): Vec2[] => {
    const steps = 96;
    return Array.from({ length: steps + 1 }, (_, step) => {
        const round = (step / steps) * spiralTurns;
        const distance = spiral.foot - (round + shelf / 2) * spiral.pitch;
        const angle = start + round * Math.PI * 2;
        const reach = Math.max(0.2, distance);
        return [center[0] + Math.cos(angle) * reach, center[1] + Math.sin(angle) * reach] as Vec2;
    });
};

/** The ways in: straight from where every opening is crossed to the path round the foot of the hill. */
const waysIn = (context: ChunkContext, center: Vec2): Vec2[][] =>
    sides
        .filter((side) => openSpanOf(context.info.edges[side].shape))
        .map((side) => {
            const entry = context.stairFeet[side] ?? wayInAt(context, side);
            const [dx, dz] = [entry[0] - center[0], entry[1] - center[1]];
            const scale = spiral.ring / Math.hypot(dx, dz);
            return alongLine([entry, [center[0] + dx * scale, center[1] + dz * scale]], 0.4);
        });

/**
 * The spiral hill: a round hill standing alone, cut into one long path that winds up it to a level top the width of a
 * bench. The banks between its turns are thick with one flower, and nothing grows anywhere else.
 */
const spiralHill: Archetype = {
    zone: 'meadow',
    label: 'The spiral hill',
    weight: 1,
    build: (context) => {
        const { random, size } = context;
        context.standAlone();
        const center: Vec2 = [size / 2, size / 2];
        const start = random.range(0, Math.PI * 2);
        shapeGround(context, [spiralForm(center, start)], [0.2, 1.4]);

        const climb = spiralPath(center, start);
        const ring = Array.from({ length: 65 }, (_, step): Vec2 => {
            const angle = start + (step / 64) * Math.PI * 2;
            return [center[0] + Math.cos(angle) * spiral.ring, center[1] + Math.sin(angle) * spiral.ring];
        });
        const ways = waysIn(context, center);
        for (const points of [climb, ring, ...ways])
            for (const point of points) context.keptClear.push(rectAround(point, spiral.path + 0.12));

        const flower = flowerAt(context, center);
        const spacing = 0.3;
        for (let x = size / 2 - spiral.foot; x < size / 2 + spiral.foot; x += spacing)
            for (let z = size / 2 - spiral.foot; z < size / 2 + spiral.foot; z += spacing) {
                const point: Vec2 = [x + random.range(-0.12, 0.12), z + random.range(-0.12, 0.12)];
                const distance = Math.hypot(point[0] - center[0], point[1] - center[1]);
                if (distance > spiral.foot - 0.1 || distance < spiral.top + 0.2 || !isOpenGround(context, point))
                    continue;
                addGrassTuft(context, random, point, random.range(0.34, 0.46), flower, { cards: 2 });
            }
        // Mown to the foot, so that the shape of it shows.
        context.keptClear.push(rectAround(center, spiral.foot * 0.86));
        layEarth(context, climb, spiral.path);
        layEarth(context, ring, spiral.path);
        for (const way of ways) layEarth(context, way, spiral.path);
        addWhiteBench(context, {
            position: center,
            turns: turnsToward([Math.cos(start), Math.sin(start)]),
            elevation: context.groundHeight(center),
        });
    },
};

export const heavenLandformArchetypes = { bulbFields, spiralHill } satisfies Record<string, Archetype>;
