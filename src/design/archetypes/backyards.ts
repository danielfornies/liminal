import type { ChunkContext } from '../../construction/ChunkContext';
import { addPool } from '../../construction/elements/pool';
import { drawPoolShape } from '../../construction/elements/poolShapes';
import {
    addGardenShed,
    addLinePosts,
    addPaling,
    addSheet,
    addTrampoline,
    addTreeHouse,
} from '../../construction/props/backGardenProps';
import {
    addCropBed,
    addFruitTree,
    addHaystack,
    addWheelbarrow,
    type FruitKind,
} from '../../construction/props/farmProps';
import { addDrum, addLotChair, addPicnicTable, addSwingSet, addTyres } from '../../construction/props/outdoorProps';
import { addDivingBoard, addLounger } from '../../construction/props/spaProps';
import { addBicycle } from '../../construction/props/streetProps';
import { expandRect, rectAround, subtractRects } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { freeSpot } from './openLand';
import { anyWay, askew, axisFrame, layTrails, preferredAxis, randomTurns, standsBare, turnsToward } from './recipes';

/**
 * Back gardens behind houses nobody answers: boarded fences with a board or two gone, sheds, washing still out,
 * swings, and pools gone green or dry. The backs of the houses shut in whatever side has no garden beyond it.
 */

/** A spot in `ground` for a thing `radius` round, claimed, or nothing. */
const spotIn = (context: ChunkContext, ground: Rect, radius: number): Vec2 | undefined => {
    const { random } = context;
    for (let attempt = 0; attempt < 12; attempt++) {
        const at: Vec2 = [
            random.range(ground.x0 + radius, Math.max(ground.x0 + radius, ground.x1 - radius)),
            random.range(ground.z0 + radius, Math.max(ground.z0 + radius, ground.z1 - radius)),
        ];
        if (context.placement.claim(rectAround(at, radius), { borderMargin: 0.3 })) return at;
    }
    return undefined;
};

type Plot = 'shed' | 'swings' | 'vegetables' | 'sitting' | 'trampoline' | 'fruit' | 'junk';

/** What one household left in its garden. */
const layPlot = (context: ChunkContext, ground: Rect, plot: Plot): void => {
    const { random } = context;
    const put = (radius: number, draw: (at: Vec2) => void) => {
        const at = spotIn(context, ground, radius);
        if (at) draw(at);
    };
    const facing = (at: Vec2): PropPlacement => ({
        position: at,
        turns: turnsToward([context.size / 2 - at[0], context.size / 2 - at[1]]),
        pose: askew(random, 0.15),
    });
    if (plot === 'shed') {
        put(1.3, (at) => addGardenShed(context, facing(at)));
        put(0.7, (at) => addWheelbarrow(context, anyWay(random, at)));
    } else if (plot === 'swings') {
        put(1.8, (at) => addSwingSet(context, facing(at)));
        put(0.5, (at) => addBicycle(context, anyWay(random, at)));
    } else if (plot === 'vegetables') {
        for (let bed = 0; bed < 3; bed++)
            put(1.3, (at) =>
                addCropBed(
                    context,
                    facing(at),
                    2.2,
                    1,
                    random.pick(['cabbage', 'beans', 'pumpkin', 'sunflower'] as const),
                ),
            );
    } else if (plot === 'sitting') {
        put(1.2, (at) => addPicnicTable(context, facing(at)));
        put(0.5, (at) => addLotChair(context, anyWay(random, at)));
        put(0.4, (at) => addDrum(context, anyWay(random, at)));
    } else if (plot === 'trampoline') put(1.7, (at) => addTrampoline(context, anyWay(random, at)));
    else if (plot === 'fruit') {
        for (let tree = 0; tree < 2; tree++)
            put(0.9, (at) =>
                addFruitTree(context, anyWay(random, at), random.pick(['apple', 'pear', 'bare'] as const)),
            );
    } else {
        for (let thing = 0; thing < 3; thing++) put(0.6, (at) => addTyres(context, anyWay(random, at)));
    }
};

const plots: readonly Plot[] = ['shed', 'swings', 'vegetables', 'sitting', 'trampoline', 'fruit', 'junk'];

/** A gap in a fence run `length` long, somewhere within `[from, to]` of it. */
const gapIn = (context: ChunkContext, from: number, to: number, width = 1.3): Vec2 => {
    const start = context.random.range(from, to - width);
    return [start, start + width];
};

/** Four gardens meeting at their fences, a gap rotted through between each and the next. */
const gardens: Archetype = {
    zone: 'backyards',
    label: 'Back gardens',
    weight: 3,
    build: (context) => {
        const { size, random } = context;
        const [x, z] = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
        addPaling(
            context,
            [x, 0.6],
            [x, size - 0.6],
            [gapIn(context, 0.8, z - 0.9), gapIn(context, z + 0.3, size - 2)],
        );
        addPaling(
            context,
            [0.6, z],
            [size - 0.6, z],
            [gapIn(context, 0.8, x - 0.9), gapIn(context, x + 0.3, size - 2)],
        );
        const chosen = random.shuffle([...plots]);
        const quarters: Rect[] = [
            { x0: 1, z0: 1, x1: x - 0.4, z1: z - 0.4 },
            { x0: x + 0.4, z0: 1, x1: size - 1, z1: z - 0.4 },
            { x0: 1, z0: z + 0.4, x1: x - 0.4, z1: size - 1 },
            { x0: x + 0.4, z0: z + 0.4, x1: size - 1, z1: size - 1 },
        ];
        quarters.forEach((ground, index) => layPlot(context, ground, chosen[index]));
    },
};

/** A swimming pool filling a whole garden, gone green or drained to its tiles, the patio round it. */
const poolGarden =
    (dry: boolean): Archetype['build'] =>
    (context) => {
        const { size, random, mesh } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const [length, width] = [random.range(8, 9.5), random.range(4.6, 5.6)];
        const [ends, across]: [Vec2, Vec2] = [
            [middle - length / 2, middle + length / 2],
            [middle - width / 2, middle + width / 2],
        ];
        const pool = frame.rect(ends, across);
        const deck = expandRect(pool, 1.6);
        context.flatten(expandRect(deck, 0.6));
        const depth = dry ? random.range(1.4, 1.9) : random.range(1.5, 2);
        const finish = dry
            ? ({ tile: 'poolTile', coping: 'coping' } as const)
            : ({ water: 'bogWater', tile: 'poolLane', coping: 'coping' } as const);
        addPool(context, pool, {
            depth,
            copingWidth: 0.45,
            stepsFrom: frame.startSide,
            underwaterLights: false,
            finish,
            surround: 'coping',
            dry,
            ...(dry ? {} : { shape: drawPoolShape(random, pool, { depth, coping: 0.45, stepsFrom: frame.startSide }) }),
        });
        for (const strip of subtractRects(deck, [expandRect(pool, 0.45)])) mesh.level('stonePath', strip, 0.012);
        const board = frame.point(ends[1] + 1.15, middle);
        if (context.placement.claim(rectAround(board, 0.5)))
            addDivingBoard(context, { position: board, turns: frame.facingAlong(-1) });
        for (let along = ends[0] + 1.2; along < ends[1] - 1; along += random.range(1.7, 2.6)) {
            const at = frame.point(along, across[0] - 1.8);
            if (context.placement.claim(rectAround(at, 0.7)))
                addLounger(context, { position: at, turns: frame.facingAcross(1), pose: askew(random, 0.3) });
        }
        if (dry) {
            // The party that never ended, moved down to the floor of the pool.
            const table = frame.point(middle + 1.5, middle);
            addPicnicTable(context, { position: table, turns: randomTurns(random), elevation: -depth });
            for (const [a, c] of [
                [-0.5, 1.4],
                [2.9, -1.2],
                [-2, -0.6],
            ])
                addLotChair(context, { ...anyWay(random, frame.point(middle + a, middle + c)), elevation: -depth });
        }
        const shed = spotIn(context, { x0: 1, z0: 1, x1: size - 1, z1: size - 1 }, 1.3);
        if (shed) addGardenShed(context, { position: shed, turns: turnsToward([middle - shed[0], middle - shed[1]]) });
        const fenceAt = frame.point(0, across[1] + 3);
        if (frame.axis === 'x')
            addPaling(context, [1, fenceAt[1]], [size - 1, fenceAt[1]], [gapIn(context, 1, 6), gapIn(context, 8, 13)]);
        else addPaling(context, [fenceAt[0], 1], [fenceAt[0], size - 1], [gapIn(context, 1, 6), gapIn(context, 8, 13)]);
    };

const greenPool: Archetype = { zone: 'backyards', label: 'Green pool', weight: 1.6, build: poolGarden(false) };

const dryGardenPool: Archetype = { zone: 'backyards', label: 'Drained pool', weight: 1.4, build: poolGarden(true) };

/** Washing hung out on every line at once, sheet behind sheet, so the way through is found one gap at a time. */
const washingLines: Archetype = {
    zone: 'backyards',
    label: 'Washing lines',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const cloth = ['linen', 'linen', 'plasticWhite', 'chintzBlue', 'tickingRed'] as const;
        for (let line = 3.2; line < size - 2.5; line += 2.5) {
            addLinePosts(context, frame.point(1.3, line), frame.point(size - 1.3, line));
            // One gap wide enough to walk through, somewhere new on every line, and the sheets either side.
            const gap = random.range(2, size - 4);
            for (let at = 1.6; at < size - 3; ) {
                const width = random.range(1.3, 2.1);
                if (at + width > gap && at < gap + 1.6) {
                    at = gap + 1.6;
                    continue;
                }
                addSheet(
                    context,
                    frame.point(at, line),
                    frame.point(Math.min(at + width, size - 1.6), line),
                    random.pick(cloth),
                );
                context.placement.reserve(frame.rect([at, at + width], [line - 0.4, line + 0.4]));
                at += width + 0.2;
            }
        }
        const basket = freeSpot(context, 0.6, 1.5);
        if (basket) addLotChair(context, anyWay(random, basket));
    },
};

/** A garden given to the children: swings, a trampoline, a sandpit with a bucket still in it, bikes dropped. */
const playGarden: Archetype = {
    zone: 'backyards',
    label: 'Play garden',
    weight: 1.6,
    build: (context) => {
        const { size, random, mesh } = context;
        const whole = { x0: 1, z0: 1, x1: size - 1, z1: size - 1 };
        for (const plot of ['swings', 'trampoline', 'trampoline', 'swings', 'shed', 'sitting'] as const)
            layPlot(context, whole, plot);
        const pit = spotIn(context, whole, 1.3);
        if (!pit) return;

        context.flatten(rectAround(pit, 1.3));
        mesh.box('sand', [pit[0] - 1, 0, pit[1] - 1], [pit[0] + 1, 0.06, pit[1] + 1], ['bottom']);
        for (const side of [-1, 1]) {
            mesh.box('plankOld', [pit[0] - 1.1, 0, pit[1] + side - 0.1], [pit[0] + 1.1, 0.22, pit[1] + side + 0.1]);
            mesh.box('plankOld', [pit[0] + side - 0.1, 0, pit[1] - 1], [pit[0] + side + 0.1, 0.22, pit[1] + 1]);
        }
        mesh.cylinder('paintRed', [pit[0] + random.range(-0.5, 0.5), pit[1]], 0.13, [0.06, 0.3], {
            topRadius: 0.17,
            segments: 8,
        });
    },
};

/** A house up in the fork of an old tree at the end of the gardens, its window still lit. */
const treeHouse: Archetype = {
    zone: 'backyards',
    label: 'Tree house',
    weight: 1,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)];
        context.placement.reserve(rectAround(centre, 2.4));
        addTreeHouse(context, { position: centre, turns: randomTurns(random) });
        context.addSight(centre, 3, 'tender');
        const whole = { x0: 1, z0: 1, x1: size - 1, z1: size - 1 };
        for (const plot of random.shuffle([...plots]).slice(0, 4)) layPlot(context, whole, plot);
    },
};

/** The lane along the backs of the gardens: two fences, their gates hanging, a shed and the bins left out. */
const backLane: Archetype = {
    zone: 'backyards',
    label: 'Back lane',
    weight: 1.8,
    build: (context) => {
        const { size, random, mesh } = context;
        const frame = axisFrame(preferredAxis(context));
        const across = size / 2 + random.range(-1.5, 1.5);
        const lane = frame.rect([0, size], [across - 1.3, across + 1.3]);
        context.flatten(lane);
        context.placement.reserve(lane);
        mesh.level('gravel', frame.rect([0.1, size - 0.1], [across - 1.2, across + 1.2]), 0.012);
        for (const side of [-1, 1]) {
            const at = across + side * 1.5;
            const gaps = [gapIn(context, 1, 6), gapIn(context, 8.5, 14)];
            if (frame.axis === 'x') addPaling(context, [0.6, at], [size - 0.6, at], gaps);
            else addPaling(context, [at, 0.6], [at, size - 0.6], gaps);
            const ground = frame.rect([1, size - 1], side < 0 ? [1, at - 0.4] : [at + 0.4, size - 1]);
            for (const plot of random.shuffle([...plots]).slice(0, 2)) layPlot(context, ground, plot);
        }
        for (let bin = random.integer(2, 5); bin > 0; bin--) {
            const [x, z] = frame.point(random.range(1.5, size - 1.5), across + random.pick([-1.05, 1.05]));
            mesh.cylinder(random.pick(['paintGreen', 'metalDark'] as const), [x, z], 0.27, [0, 0.95], {
                topRadius: 0.32,
                segments: 9,
            });
            context.addCircleCollider([x, z], 0.32);
        }
    },
};

/**
 * The orchard at the bottom of the gardens: fruit trees in rows pruned low, grass trodden between them, crates and fallen fruit under
 * the branches, a haystack at one end. Some rows are bare.
 */
const orchard: Archetype = {
    zone: 'backyards',
    label: 'Orchard',
    weight: 1.1,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        layTrails(context, [size / 2 + random.range(-2.5, 2.5), size / 2 + random.range(-2.5, 2.5)], 0.9);
        const spacing = random.range(3.2, 4.2);
        const kind: FruitKind = random.pick(['apple', 'apple', 'pear', 'plum']);
        for (let across = 1.8 + random.range(0, 0.6); across < size - 1.2; across += spacing) {
            const bareRow = random.chance(0.12);
            for (let along = 1.6 + random.range(0, 0.6); along < size - 1.2; along += spacing) {
                const position = frame.point(along + random.range(-0.25, 0.25), across + random.range(-0.25, 0.25));
                if (random.chance(0.1) || !context.placement.claim(rectAround(position, 0.7), { borderMargin: 0.3 }))
                    continue;

                addFruitTree(
                    context,
                    { position, turns: randomTurns(random), pose: askew(random, Math.PI, 0.04) },
                    bareRow || random.chance(0.08) || standsBare(context, position) ? 'bare' : kind,
                );
            }
        }
        for (let each = random.integer(1, 3); each > 0; each--) {
            const at = freeSpot(context, 0.8, 2);
            if (at) addWheelbarrow(context, anyWay(random, at));
        }
        const stack = freeSpot(context, 1.6, 2.5);
        if (stack && random.chance(0.6)) addHaystack(context, anyWay(random, stack), random.range(0.9, 1.3));
    },
};

export const backyardArchetypes = {
    orchard,
    gardens,
    greenPool,
    dryGardenPool,
    washingLines,
    playGarden,
    treeHouse,
    backLane,
} satisfies Record<string, Archetype>;
