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
    type CropKind,
    type FruitKind,
} from '../../construction/props/farmProps';
import { addLotChair, addPicnicTable, addSwingSet } from '../../construction/props/outdoorProps';
import { addDivingBoard, addLounger } from '../../construction/props/spaProps';
import { expandRect, rectAround, subtractRects } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { freeSpot } from './openLand';
import {
    type AxisFrame,
    anyWay,
    askew,
    axisFrame,
    layTrails,
    preferredAxis,
    randomTurns,
    standsBare,
    turnsToward,
    twinsIn,
} from './recipes';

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

const gardenKinds = ['swings', 'vegetables', 'table', 'trampoline', 'fruit', 'lawn'] as const;
type GardenKind = (typeof gardenKinds)[number];

/** A garden: the ground it lies on, down its frame from the house to the far end, and what the household had in it. */
type Garden = { along: Vec2; across: Vec2; kind: GardenKind; crop: CropKind; fruit: FruitKind };

/** What one garden of a row holds and the next one holds too: one thing, whatever grows there being the same in all. */
const drawGardenKind = (context: ChunkContext): Pick<Garden, 'kind' | 'crop' | 'fruit'> => {
    const { random } = context;
    return {
        kind: random.pick(gardenKinds),
        crop: random.pick(['cabbage', 'beans', 'pumpkin', 'sunflower'] as const),
        fruit: random.pick(['apple', 'pear', 'bare'] as const),
    };
};

/** The one thing of a garden, set square in the lawn beside its path. */
const layLawn = (context: ChunkContext, frame: AxisFrame, { along, across, kind, crop, fruit }: Garden): void => {
    const middle = (along[0] + along[1]) / 2 - 0.8;
    const lawn = (across[0] + 1.6 + across[1]) / 2;
    const put = (at: number, radius: number, draw: (placement: PropPlacement) => void): void => {
        const position = frame.point(at, lawn);
        if (context.placement.claim(rectAround(position, radius), { borderMargin: 0.3 }))
            draw({ position, turns: frame.facingAlong(-1) });
    };
    const row = (spacing: number) => [middle - spacing, middle, middle + spacing];
    if (kind === 'swings') put(middle, 1.7, (placement) => addSwingSet(context, placement));
    else if (kind === 'trampoline') put(middle, 1.6, (placement) => addTrampoline(context, placement));
    else if (kind === 'table') {
        put(middle, 1.1, (placement) => addPicnicTable(context, placement));
        put(middle - 1.6, 0.4, (placement) => addLotChair(context, { ...placement, turns: frame.facingAlong(1) }));
    } else if (kind === 'vegetables')
        for (const at of row(1.9)) put(at, 0.9, (placement) => addCropBed(context, placement, 2.2, 1, crop));
    else if (kind === 'fruit')
        for (const at of row(2.6)) put(at, 0.8, (placement) => addFruitTree(context, placement, fruit));
};

/** A narrow garden: a path of slabs from the house down one side to the shed at the far end, and its lawn beside it. */
const layGarden = (context: ChunkContext, frame: AxisFrame, garden: Garden): void => {
    const { along, across } = garden;
    const path = across[0] + 1.05;
    // The one line anybody still walks, which the grass leaves open.
    context.keptClear.push(frame.rect([along[0], along[1] - 2.4], [path - 0.35, path + 0.35]));
    for (let slab = along[0] + 0.5; slab < along[1] - 0.6; slab += 0.85) {
        const rect = frame.rect([slab - 0.34, slab + 0.34], [path - 0.3, path + 0.3]);
        if (context.clearOfStairs(rect)) context.mesh.level('stonePath', rect, 0.012);
    }
    const shed = frame.point(along[1] - 1.3, (across[0] + 1.6 + across[1]) / 2);
    if (context.placement.claim(rectAround(shed, 1.2), { borderMargin: 0.2 }))
        addGardenShed(context, { position: shed, turns: frame.facingAlong(-1) });
    layLawn(context, frame, garden);
};

/** A gap in a fence run `length` long, somewhere within `[from, to]` of it. */
const gapIn = (context: ChunkContext, from: number, to: number, width = 1.3): Vec2 => {
    const start = context.random.range(from, to - width);
    return [start, start + width];
};

/** A fence down `frame` at `across`, with gaps in it. */
const fenceAlong = (context: ChunkContext, frame: AxisFrame, across: number, gaps: Vec2[]): void =>
    addPaling(context, frame.point(0.6, across), frame.point(context.size - 0.6, across), gaps);

/**
 * Three narrow gardens side by side, a path down each to its shed and a gap rotted through each fence, and every one of
 * them the same: the same swings, the same three trees, the same chair at the head of the same table.
 */
const gardens: Archetype = {
    zone: 'backyards',
    label: 'Back gardens',
    weight: 3,
    build: (context) => {
        const { size } = context;
        const frame = axisFrame(preferredAxis(context));
        const kind = drawGardenKind(context);
        const wide = size / 3;
        for (const fence of [wide, wide * 2])
            fenceAlong(context, frame, fence, [gapIn(context, 1.2, 6), gapIn(context, 8, size - 1.6)]);
        const alike = twinsIn(context);
        for (let garden = 0; garden < 3; garden++)
            alike(() =>
                layGarden(context, frame, {
                    ...kind,
                    along: [0.6, size - 0.6],
                    across: [garden * wide, (garden + 1) * wide],
                }),
            );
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
        context.keptClear.push(deck);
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
        addDivingBoard(context, { position: board, turns: frame.facingAlong(-1) });
        for (let along = ends[0] + 1.2; along < ends[1] - 1; along += 1.9) {
            const at = frame.point(along, across[0] - 1.8);
            if (context.placement.claim(rectAround(at, 0.7)))
                addLounger(context, { position: at, turns: frame.facingAcross(1) });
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
        fenceAlong(context, frame, across[1] + 3, [gapIn(context, 1, 6), gapIn(context, 8, 13)]);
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
    },
};

/** Every swing of the street stood in one garden, set after set in rows, all facing one way over the cut grass. */
const playGarden: Archetype = {
    zone: 'backyards',
    label: 'Garden of swings',
    weight: 1.2,
    build: (context) => {
        const { size } = context;
        const frame = axisFrame(preferredAxis(context));
        const alike = twinsIn(context);
        for (const along of [size * 0.2, size * 0.5, size * 0.8])
            for (const across of [size * 0.18, size * 0.5, size * 0.82]) {
                const position = frame.point(along, across);
                if (context.placement.claim(rectAround(position, 1.6), { borderMargin: 0.3 }))
                    alike(() => addSwingSet(context, { position, turns: frame.facingAlong(1) }));
            }
        context.addSight([size / 2, size / 2], 3, 'sombre');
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
    },
};

/** The lane along the backs of the gardens: two fences with their gates gone, a garden like the next either side, and the bins left out. */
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
        context.keptClear.push(lane);
        mesh.level('gravel', frame.rect([0.1, size - 0.1], [across - 1.2, across + 1.2]), 0.012);
        const kind = drawGardenKind(context);
        const alike = twinsIn(context);
        for (const side of [-1, 1]) {
            const at = across + side * 1.5;
            fenceAlong(context, frame, at, [gapIn(context, 1, 6), gapIn(context, 8.5, 14)]);
            const ground: Vec2 = side < 0 ? [Math.max(0, at - size / 3), at] : [at, Math.min(size, at + size / 3)];
            alike(() => layGarden(context, frame, { ...kind, along: [0.6, size - 0.6], across: ground }));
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
