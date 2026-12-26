import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addGlow } from '../../construction/elements/lighting';
import { addSlab } from '../../construction/elements/organic';
import { addPuddle } from '../../construction/elements/puddles';
import { litPanes, slabReach } from '../../construction/elements/slabOrders';
import { addWheelieBin, neonColors } from '../../construction/props/cityProps';
import {
    addBanner,
    addChaser,
    addRoofSign,
    addRoundel,
    addStreetBoard,
    addWallMotif,
    drawAdvertArt,
} from '../../construction/props/neonSigns';
import { addShopRow, shopRowHeight } from '../../construction/props/shopFronts';
import {
    addAirConditioner,
    addBladeSign,
    addFoodStall,
    addOverheadCables,
    addPipeRiser,
    addSkyBridge,
    addSteamVent,
    addWindowRows,
    type Face,
    faceBox,
    facePoint,
    faceQuad,
} from '../../construction/props/sprawlProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { outsideOf } from '../../shared/geometry';
import { expandRect, rectAround, rectCorners, rectOf } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { oppositeSide, type Side, sides } from '../../types/world';
import { worldConfig } from '../worldConfig';
import { guardRim, railing } from './megastructureParts';
import { type AxisFrame, fixtureState, isSolidAt, mouthAcross, turnsToward, twinsIn } from './recipes';

/** The shared pieces of the neon rain's rooms: its blocks, their windows and signs, and the walkways between them. */

export const wall = worldConfig.wallHalfThickness;

/** A stretch of vertical surface to dress: where it is, how much of it there is, and how high it goes. */
export type Elevation = { face: Face; along: Vec2; height: number; base?: number };

/** The footprint of a block standing against the edge at `side`, `depth` metres deep over `along`. */
export const bandRect = (side: Side, along: Vec2, depth: number, size: number): Rect =>
    ({
        n: rectOf(along[0], 0, along[1], depth),
        s: rectOf(along[0], size - depth, along[1], size),
        w: rectOf(0, along[0], depth, along[1]),
        e: rectOf(size - depth, along[0], size, along[1]),
    })[side];

/** A free-standing mass of the megablocks, panelled below head height and cast concrete above, rising to `top`. */
export const addMass = (context: ChunkContext, rect: Rect, top: number, base = 0): void => {
    const { mesh } = context;
    const panelTop = base + 4.6;
    mesh.box('blockPanel', [rect.x0, base, rect.z0], [rect.x1, Math.min(panelTop, top), rect.z1], ['top', 'bottom']);
    if (top > panelTop)
        mesh.box('blockConcrete', [rect.x0, panelTop, rect.z0], [rect.x1, top, rect.z1], ['top', 'bottom']);
    mesh.box(
        'concrete',
        [rect.x0 - 0.06, panelTop - 0.1, rect.z0 - 0.06],
        [rect.x1 + 0.06, panelTop + 0.12, rect.z1 + 0.06],
    );
};

/**
 * Whether something can hang on `face` at `along`: anywhere on the front of a block built in the chunk, and on
 * the edge wall wherever it is solid.
 */
export const isBacked = (context: ChunkContext, face: Face, along: number, margin: number): boolean =>
    face.depth > 0.05 || isSolidAt(context, face.side, along, margin);

/** The solid stretches of the edge wall at `side`: all of it, or what the doorway leaves either side. */
export const wallElevations = (context: ChunkContext, side: Side): Elevation[] => {
    const { size, ceilingHeight } = context;
    const shape = context.info.edges[side].shape;
    const face: Face = { side, depth: 0 };
    if (shape.kind === 'wall') return [{ face, along: [0.4, size - 0.4], height: ceilingHeight }];
    if (shape.kind === 'open') return [];

    return (
        [
            [0.4, shape.start - 0.8],
            [shape.end + 0.8, size - 0.4],
        ] as Vec2[]
    )
        .filter(([from, to]) => to - from > 2)
        .map((along) => ({ face, along, height: ceilingHeight }));
};

/**
 * Blocks of the megacity standing along an edge that has no façade of its own, `depth` or so deep and
 * 20 to 38 m high, cut by a cross-street where the way over an open edge runs (see `mouthAcross`), and wherever a doorway is.
 * Returns the elevations they show to the street.
 */
const addBlockRow = (context: ChunkContext, side: Side, depth: number): Elevation[] => {
    const { size, random, ceilingHeight } = context;
    const shape = context.info.edges[side].shape;
    const gap: Vec2 =
        shape.kind === 'open'
            ? mouthAcross(context, side)
            : shape.kind === 'wall'
              ? [0, 0]
              : [Math.max(0, shape.start - 0.6), Math.min(size, shape.end + 0.6)];
    const spans = (
        [
            [0, gap[0]],
            [gap[1], size],
        ] as Vec2[]
    ).filter(([from, to]) => to - from > 1.5);
    const found: Elevation[] = [];
    for (const [from, to] of spans) {
        const pieces = Math.max(1, Math.round((to - from) / 5.5));
        for (let piece = 0; piece < pieces; piece++) {
            const along: Vec2 = [from + ((to - from) * piece) / pieces, from + ((to - from) * (piece + 1)) / pieces];
            const reach = depth + random.range(-0.6, 0.9);
            const rect = bandRect(side, along, reach, size);
            if (!context.placement.claim(rect, { borderMargin: 0, ignoreOpenEdges: true })) continue;

            const top = random.range(24, ceilingHeight);
            addMass(context, rect, top);
            context.addBoxCollider(rect);
            const face: Face = { side, depth: reach - wall };
            const lit = random.range(0.04, 0.16);
            const shops = random.chance(0.6);
            addWindowRows(context, face, [along[0] + 0.5, along[1] - 0.5], {
                ...(shops ? {} : { ground: 4.6 }),
                firstFloor: 4.6,
                top,
                lit,
            });
            if (shops) shopsAlong(context, { face, along: [along[0] + 0.3, along[1] - 0.3], height: top });
            plainWindows(
                context,
                faceOfRect(rect, oppositeSide[side], size),
                [along[0] + 0.4, along[1] - 0.4],
                [4.6, top],
            );
            if (random.chance(0.4) && along[1] - along[0] > 3.4)
                addRoofSign(
                    context,
                    face,
                    [(along[0] + along[1]) / 2, top],
                    [along[1] - along[0] - 0.4, random.range(2.4, 3.6)],
                );
            found.push({ face, along: [along[0] + 0.3, along[1] - 0.3], height: top });
        }
    }
    return found;
};

/** Blade signs up and down the elevations, at many heights, a few of them dying. */
export const bladeSigns = (context: ChunkContext, elevations: Elevation[], count: number): void => {
    const { random } = context;
    if (!elevations.length) return;

    let hung = 0;
    for (let attempt = 0; attempt < count * 3 && hung < count; attempt++) {
        const elevation = random.pick(elevations);
        const [from, to] = elevation.along;
        const along = random.range(from + 0.4, to - 0.4);
        const length = random.range(2.4, 6.5);
        const lowest = elevation.base ?? 3.3;
        const bottom = random.range(lowest, Math.max(lowest + 0.1, Math.min(elevation.height - length - 1, 24)));
        const heights: Vec2 = [bottom, bottom + length];
        if (!isBacked(context, elevation.face, along, 0.4) || elevation.height < heights[1] + 0.5) continue;
        if (!takeSpot(context, elevation.face, [along - 0.45, along + 0.45], heights)) continue;

        hung++;
        const state = fixtureState(random, { flickering: 0.2, dead: 0.1 });
        addBladeSign(context, elevation.face, along, heights, undefined, state, hung <= 6 ? 24 : 0);
    }
};

/** Enormous adverts high on the elevations: screens with a picture on them, and banners several storeys tall. */
export const adverts = (context: ChunkContext, elevations: Elevation[], count: number): void => {
    const { random } = context;
    if (!elevations.length) return;

    for (let index = 0; index < count; index++) {
        const elevation = random.pick(elevations);
        const [from, to] = elevation.along;
        if (to - from < 4.5 || elevation.height < 16) continue;

        const isBanner = random.chance(0.4);
        const width = isBanner ? random.range(1.5, 2.2) : Math.min(to - from - 1.6, random.range(3.2, 5.4));
        const left = random.range(from + 0.8, to - 0.8 - width);
        const lowest = Math.max(8, (elevation.base ?? 0) + 1);
        const tall = isBanner ? random.range(8, 13) : random.range(4.5, 8.5);
        if (lowest + tall > elevation.height - 1) continue;

        const bottom = random.range(lowest, Math.min(elevation.height - tall - 0.8, lowest + 12));
        const heights: Vec2 = [bottom, bottom + tall];
        if (!takeSpot(context, elevation.face, [left - 0.2, left + width + 0.2], heights)) continue;

        const face = clearOfFront(context, elevation.face, [left, left + width], heights);
        if (isBanner) addBanner(context, face, left + width / 2, heights, width);
        else bigScreen(context, face, [left, left + width], heights);
    }
};

/**
 * `face` brought out past whatever its front carries, with struts back to the front from the corners of the sign that is to
 * hang there.
 */
const clearOfFront = (context: ChunkContext, face: Face, along: Vec2, heights: Vec2): Face => {
    for (const x of [along[0] + 0.12, along[1] - 0.12])
        for (const y of [heights[0] + 0.12, heights[1] - 0.12])
            context.mesh.tube('metalDark', facePoint(face, x, y), facePoint(face, x, y, slabReach + 0.05), 0.03, 4);
    return { ...face, depth: face.depth + slabReach + 0.03 };
};

/** How far off a front the boards over a street start and how far out they go, and the lowest their feet hang. */
const boardReach = { from: 1.05, to: 4, lowest: 4.7 } as const;

/**
 * Boards hung out over the street, square to the fronts, at every height up to `highest`, so that a look down the street
 * meets one behind another.
 */
export const streetBoards = (
    context: ChunkContext,
    elevations: readonly Elevation[],
    count: number,
    highest = 19,
): void => {
    const { random } = context;
    if (!elevations.length) return;

    let hung = 0;
    for (let attempt = 0; attempt < count * 4 && hung < count; attempt++) {
        const { face, along, height, base = 0 } = random.pick(elevations);
        const isTall = random.chance(0.45);
        const wide = isTall ? random.range(1, 1.5) : random.range(1.5, boardReach.to - boardReach.from);
        const tall = isTall ? random.range(2.6, 5.2) : random.range(0.9, 1.5);
        const lowest = Math.max(boardReach.lowest, base + 0.4);
        const top = Math.min(highest, height - 1.4) - tall;
        if (top <= lowest || along[1] - along[0] < 1) continue;

        const at = random.range(along[0] + 0.4, along[1] - 0.4);
        const foot = random.range(lowest, top);
        if (!isBacked(context, face, at, 0.4)) continue;
        if (!takeSpot(context, face, [at - 0.5, at + 0.5], [foot - 0.3, foot + tall + 0.3])) continue;

        hung++;
        addStreetBoard(context, face, at, [boardReach.from, boardReach.from + wide], [foot, foot + tall]);
    }
};

/** Metres from one air conditioner of a stack to the next: a storey of the flats behind. */
const unitPitch = 3.1;

/**
 * Air conditioners in stacks up the elevations, one to a storey, straight over one another, and pipes and drains
 * beside them.
 */
export const services = (context: ChunkContext, elevations: Elevation[]): void => {
    const { random } = context;
    for (let stack = 0; stack < 2; stack++) {
        const elevation = random.pick(elevations);
        const along = random.range(elevation.along[0] + 0.8, elevation.along[1] - 0.8);
        if (!isBacked(context, elevation.face, along, 0.8)) continue;

        const units = Math.min(stack ? 2 : 4, Math.floor((Math.min(20, elevation.height - 2) - 4.4) / unitPitch) + 1);
        const alike = twinsIn(context);
        for (let unit = 0; unit < units; unit++)
            alike(() => addAirConditioner(context, elevation.face, along, 4.4 + unit * unitPitch));
    }
    for (let riser = 0; riser < 2; riser++) {
        const elevation = random.pick(elevations);
        const along = random.range(elevation.along[0] + 0.5, elevation.along[1] - 1);
        if (isBacked(context, elevation.face, along, 0.8))
            addPipeRiser(context, elevation.face, along, random.range(8, elevation.height - 2));
    }
};

/** How many bins stand in a row, and how far apart. */
const binRow = { count: 5, pitch: 0.74 };

/** A row of bins put out for collection, `reach` metres off one of the elevations, every one of them the same. */
export const binsPutOut = (context: ChunkContext, elevations: Elevation[], reach: number): void => {
    const { random, placement } = context;
    const half = (binRow.count * binRow.pitch) / 2;
    for (let attempt = 0; attempt < 8; attempt++) {
        const { face, along } = random.pick(elevations);
        if (along[1] - along[0] < half * 2 + 1.2) continue;

        const middle = random.range(along[0] + half + 0.6, along[1] - half - 0.6);
        const spotOf = (bin: number): Vec2 => {
            const at = middle + (bin - (binRow.count - 1) / 2) * binRow.pitch;
            const [x, , z] = wallFacePoint(face.side, at, 0, face.depth + reach);
            return [x, z];
        };
        const spots = Array.from({ length: binRow.count }, (_, bin) => spotOf(bin));
        const [first, last] = [spots[0], spots[spots.length - 1]];
        const ground = expandRect(rectOf(first[0], first[1], last[0], last[1]), 0.4);
        if (!isBacked(context, face, middle, half) || !placement.claim(ground)) continue;

        const [nx, , nz] = wallFaceNormal(face.side);
        const alike = twinsIn(context);
        for (const position of spots)
            alike(() => addWheelieBin(context, { position, turns: turnsToward([nx, nz]) }, { standing: true }));
        return;
    }
};

/** A food stall with its back to one of the elevations, if a free stretch of paving turns up. */
export const foodStall = (context: ChunkContext, elevations: Elevation[]): void => {
    const { random } = context;
    for (let attempt = 0; attempt < 8; attempt++) {
        const elevation = random.pick(elevations);
        const [from, to] = elevation.along;
        if (to - from < 4.4) continue;

        const along = random.range(from + 2.2, to - 2.2);
        const { side, depth } = elevation.face;
        const [x, , z] = wallFacePoint(side, along, 0, depth + 1.6);
        const alongX = side === 'n' || side === 's';
        const footprint = alongX ? rectAround([x, z], 2, 1.5) : rectAround([x, z], 1.5, 2);
        if (!isBacked(context, elevation.face, along, 2.2) || !context.placement.claim(footprint)) continue;

        const [nx, , nz] = wallFaceNormal(side);
        addFoodStall(context, { position: [x, z], turns: turnsToward([-nx, -nz]) }, random.integer(2, 4));
        return;
    }
};

/** Vents breathing steam and puddles mirroring the signs, scattered over the free paving. */
export const wetStreet = (context: ChunkContext, vents: number, puddles: number): void => {
    const { random, size } = context;
    for (let vent = 0; vent < vents; vent++) {
        const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
        if (context.placement.claim(rectAround(position, 0.9))) addSteamVent(context, position);
    }
    for (let puddle = 0; puddle < puddles; puddle++) {
        const at: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
        const radius = random.range(0.5, 1.4);
        addPuddle(context, at, [radius, radius * 0.7]);
    }
};

/** Everything that spans the street far overhead: a walkway, cables, now and then a second bridge. */
export const overhead = (context: ChunkContext, frame: AxisFrame, bridges: number): void => {
    const { random, size } = context;
    const across = frame.axis === 'x' ? 'z' : 'x';
    for (let bridge = 0; bridge < bridges; bridge++)
        addSkyBridge(context, across, random.range(3, size - 3), random.range(16, 30));
    addOverheadCables(context, across, random.integer(4, 7), [9, 30]);
};

/** The façades round a street along `frame`: the blocks on both sides, and the walls at its ends. */
export const canyonElevations = (context: ChunkContext, frame: AxisFrame): Elevation[] => {
    const { random, size } = context;
    const elevations: Elevation[] = [];
    for (const side of frame.acrossSides) {
        if (context.info.edges[side].shape.kind === 'wall') elevations.push(...wallElevations(context, side));
        else elevations.push(...addBlockRow(context, side, random.range(3.6, 4.6)));
    }
    for (const side of frame.startSide === 'w' ? (['w', 'e'] as const) : (['n', 's'] as const))
        elevations.push(...wallElevations(context, side));
    if (!elevations.length) {
        const side = random.pick(sides);
        elevations.push({ face: { side, depth: 0 }, along: [0.4, size - 0.4], height: context.ceilingHeight });
    }
    return elevations;
};

/** The face of a block `rect` that looks towards `towards`, in the frame of a wall behind it. */
export const faceOfRect = (rect: Rect, towards: Side, size: number): Face =>
    (
        ({
            s: { side: 'n', depth: rect.z1 - wall },
            n: { side: 's', depth: size - rect.z0 - wall },
            e: { side: 'w', depth: rect.x1 - wall },
            w: { side: 'e', depth: size - rect.x0 - wall },
        }) satisfies Record<Side, Face>
    )[towards];

/** The stretch of a block `rect` that its face towards `towards` runs along. */
export const alongOfRect = (rect: Rect, towards: Side): Vec2 =>
    towards === 'n' || towards === 's' ? [rect.x0, rect.x1] : [rect.z0, rect.z1];

type Spot = { face: Face; along: Vec2; heights: Vec2 };

/** The stretches of wall each chunk's signs have taken, so none hangs over another. */
const takenSpots = new WeakMap<ChunkContext, Spot[]>();

/** Takes a stretch of `face` for a sign, unless another hangs there already. */
export const takeSpot = (context: ChunkContext, face: Face, along: Vec2, heights: Vec2): boolean => {
    const taken = takenSpots.get(context) ?? [];
    const clash = taken.some(
        (spot) =>
            spot.face.side === face.side &&
            Math.abs(spot.face.depth - face.depth) < 0.05 &&
            spot.along[0] < along[1] &&
            along[0] < spot.along[1] &&
            spot.heights[0] < heights[1] &&
            heights[0] < spot.heights[1],
    );
    if (clash) return false;

    takenSpots.set(context, [...taken, { face, along, heights }]);
    return true;
};

/** A row of shops at the foot of `elevation`, or along a walkway at `floor`, its stretch of wall taken. */
export const shopsAlong = (context: ChunkContext, { face, along }: Elevation, floor = 0): void => {
    if (along[1] - along[0] < 1.5 || !takeSpot(context, face, along, [floor, floor + shopRowHeight])) return;

    addShopRow(context, face, along, floor);
};

/** A lit window: its pane, a glazing bar down it, and most often a blind part of the way down or a dark sill of things. */
const litPane = (context: ChunkContext, face: Face, [from, to]: Vec2, [low, high]: Vec2): void => {
    const { random } = context;
    faceQuad(context, random.weighted(litPanes), face, [from, to], [low, high], 0.02);
    const middle = (from + to) / 2;
    faceQuad(context, 'darkPaint', face, [middle - 0.03, middle + 0.03], [low, high], 0.03);
    const cover = random.weighted({ blind: 3, curtain: 2, sill: 2, none: 1 });
    const tall = high - low;
    if (cover === 'blind')
        faceQuad(context, 'metalDark', face, [from, to], [high - tall * random.range(0.25, 0.75), high], 0.026);
    else if (cover === 'curtain')
        faceQuad(context, 'darkPaint', face, [from, from + (to - from) * random.range(0.2, 0.5)], [low, high], 0.026);
    else if (cover === 'sill')
        faceQuad(context, 'darkPaint', face, [from + 0.05, middle], [low, low + tall * random.range(0.2, 0.4)], 0.026);
};

/**
 * Windows up a block's face over `along`, flat on it: ribbons a storey apart, single panes or tall slots,
 * mostly dark, `lit` of them still burning. Cheap enough for the backs of blocks and for towers far overhead.
 */
export const plainWindows = (
    context: ChunkContext,
    face: Face,
    [from, to]: Vec2,
    [bottom, top]: Vec2,
    lit = 0.2,
): void => {
    const { random } = context;
    if (to - from < 1) return;

    const kind = random.weighted({ ribbon: 2, panes: 2, slots: 1 });
    const storey = kind === 'ribbon' ? random.range(2.9, 3.6) : random.range(2.7, 3.2);
    const columns = Math.max(1, Math.round((to - from) / random.range(1.3, 1.9)));
    const pitch = (to - from) / columns;
    const tall = kind === 'ribbon' ? 1.25 : random.range(1.2, 1.8);
    if (kind === 'slots')
        for (let column = 0; column < columns; column++) {
            const middle = from + (column + 0.5) * pitch;
            faceQuad(context, 'darkWindow', face, [middle - 0.3, middle + 0.3], [bottom + 0.6, top - 0.8], 0.012);
        }
    const half = { ribbon: pitch * 0.46, slots: 0.3, panes: pitch * 0.32 }[kind];
    for (let y = bottom + 0.8; y + tall < top - 0.4; y += storey) {
        if (kind === 'ribbon') faceQuad(context, 'darkWindow', face, [from, to], [y, y + tall], 0.012);
        for (let column = 0; column < columns; column++) {
            const burning = random.chance(lit);
            if (!burning && (kind !== 'panes' || random.chance(0.15))) continue;

            const middle = from + (column + 0.5) * pitch;
            const span: Vec2 = [middle - half, middle + half];
            if (burning) litPane(context, face, span, [y, y + tall]);
            else faceQuad(context, 'darkWindow', face, span, [y, y + tall], 0.02);
        }
    }
};

/** A line of neon on `face` between two points of it, giving no light of its own beyond its glow. */
export const neonLine = (
    context: ChunkContext,
    face: Face,
    [alongA, heightA]: Vec2,
    [alongB, heightB]: Vec2,
    color: MaterialKey = context.random.pick(neonColors),
): void =>
    addGlow(context, color, { behavior: { kind: 'steady' } }, (slot) =>
        context.mesh.tube(
            slot,
            facePoint(face, alongA, heightA, 0.06),
            facePoint(face, alongB, heightB, 0.06),
            0.035,
            4,
        ),
    );

type SignKind = 'motif' | 'banner' | 'roundel' | 'chaser';

/** One abstract sign of `kind` on `front`, `wide` by `tall` metres about `middle`. */
const hangSign = (context: ChunkContext, kind: SignKind, front: Face, middle: Vec2, [wide, tall]: Vec2): void => {
    const [along, height] = middle;
    const [low, high] = [height - tall / 2, height + tall / 2];
    const isOverShops = low > shopRowHeight + 0.6;
    const face = isOverShops ? clearOfFront(context, front, [along - wide / 2, along + wide / 2], [low, high]) : front;
    if (kind === 'banner') addBanner(context, face, along, [low, high], wide);
    else if (kind === 'roundel') addRoundel(context, front, middle, tall * 0.3);
    else if (kind === 'chaser') addChaser(context, face, middle, tall * 0.7, context.random.pick([1, -1]));
    else addWallMotif(context, face, middle, tall);
};

/**
 * Abstract signs scattered over the elevations between two heights: motifs in bare tube, banners of invented
 * characters, round signs on arms and arrows that run.
 */
export const scatterSigns = (
    context: ChunkContext,
    elevations: readonly Elevation[],
    count: number,
    [lowest, highest]: Vec2,
): void => {
    const { random } = context;
    if (!elevations.length) return;

    let hung = 0;
    for (let attempt = 0; attempt < count * 4 && hung < count; attempt++) {
        const { face, along, height, base = 0 } = random.pick(elevations);
        const kind = random.weighted({ motif: 3, banner: 3, roundel: 2, chaser: 1 });
        const tall = kind === 'banner' ? random.range(2.4, 5) : random.range(0.9, 2);
        const wide = kind === 'banner' ? random.range(0.8, 1.2) : kind === 'chaser' ? tall * 2.4 : tall;
        const [low, high] = [Math.max(lowest, base + 0.3), Math.min(highest, height - 0.5) - tall];
        if (along[1] - along[0] < wide + 0.3 || high <= low) continue;

        const at = random.range(along[0] + wide / 2 + 0.1, along[1] - wide / 2 - 0.1);
        const bottom = random.range(low, high);
        if (!isBacked(context, face, at, wide / 2 + 0.1)) continue;
        if (!takeSpot(context, face, [at - wide / 2, at + wide / 2], [bottom, bottom + tall])) continue;

        hung++;
        hangSign(context, kind, face, [at, bottom + tall / 2], [wide, tall]);
    }
};

/** An enormous dark screen on `face`, a motif metres across burning on it. */
export const bigScreen = (context: ChunkContext, face: Face, along: Vec2, heights: Vec2): void => {
    faceBox(context, 'metalDark', face, along, heights, [0, 0.4], [face.side]);
    faceQuad(context, 'screen', face, [along[0] + 0.15, along[1] - 0.15], [heights[0] + 0.15, heights[1] - 0.15], 0.41);
    const color = context.random.pick(neonColors);
    for (const y of heights)
        neonLine(context, { ...face, depth: face.depth + 0.4 }, [along[0], y], [along[1], y], color);
    drawAdvertArt(context, face, along, heights, 0.42);
};

/** Whether `other` touches or overlaps `rect` across its edge at `side`. */
const meetsAcross = (rect: Rect, other: Rect, side: Side): boolean =>
    ({
        n: other.z0 < rect.z0 - 0.01 && other.z1 > rect.z0 - 0.05,
        s: other.z1 > rect.z1 + 0.01 && other.z0 < rect.z1 + 0.05,
        w: other.x0 < rect.x0 - 0.01 && other.x1 > rect.x0 - 0.05,
        e: other.x1 > rect.x1 + 0.01 && other.x0 < rect.x1 + 0.05,
    })[side];

/**
 * Walkways hung at `height`: the `decks`, joined to one another wherever they touch, railed along every edge
 * but where one meets another or one of `joins` (the head of a stair, the front of a block), with a line of
 * neon along the rails' feet.
 */
export const layDecks = (
    context: ChunkContext,
    height: number,
    decks: readonly Rect[],
    joins: readonly Rect[],
): void => {
    const color = context.random.pick(neonColors);
    for (const deck of decks) {
        addSlab(context, rectCorners(deck), height, {
            thickness: 0.32,
            material: 'blockPaving',
            sideMaterial: 'metalDark',
            underside: 'blockConcrete',
            guard: false,
        });
        const others = [...decks.filter((other) => other !== deck), ...joins];
        const gaps = Object.fromEntries(
            sides.map((side) => [
                side,
                others.filter((other) => meetsAcross(deck, other, side)).map((other) => alongOfRect(other, side)),
            ]),
        ) as Record<Side, Vec2[]>;
        guardRim(context, deck, height, gaps, railing);
        for (const side of sides)
            for (const [from, to] of outsideOf(alongOfRect(deck, side), gaps[side]))
                neonLine(
                    context,
                    faceOfRect(deck, side, context.size),
                    [from, height - 0.16],
                    [to, height - 0.16],
                    color,
                );
    }
};

/** A pale panel under a walkway or a block, lighting the way beneath it. */
export const soffitLamp = (context: ChunkContext, [x, z]: Vec2, height: number, candela = 6): void => {
    const color = context.random.weighted({ neonWhite: 3, shopAmber: 2, neonPink: 1, neonCyan: 1 });
    const behavior = { kind: context.random.chance(0.2) ? 'flicker' : 'steady' } as const;
    addGlow(context, color, { behavior, lightPosition: [x, height - 0.5, z], candela }, (slot) =>
        context.mesh.box(slot, [x - 0.5, height - 0.06, z - 0.08], [x + 0.5, height - 0.01, z + 0.08], ['top']),
    );
};

/** A closed bridge slung from block to block far overhead, at any angle, its windows in a strip and neon under it. */
export const airBridge = (context: ChunkContext, from: Vec2, to: Vec2, height: number, width = 2.4): void => {
    const { mesh, random } = context;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [dx, dz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    const at = (along: number, across: number): Vec2 => [
        from[0] + dx * along - dz * across,
        from[1] + dz * along + dx * across,
    ];
    const half = width / 2;
    mesh.prism('blockPanel', [at(0, -half), at(length, -half), at(length, half), at(0, half)], [height, height + 2.7]);
    const color = random.pick(neonColors);
    for (const sign of [-1, 1]) {
        const normal: Vec3 = [-dz * sign, 0, dx * sign];
        const pane = (material: MaterialKey, [a, b]: Vec2, off: number) => {
            const [p, q] = [at(a, sign * (half + off)), at(b, sign * (half + off))];
            const [low, high] = [height + 0.9, height + 2];
            mesh.quad(
                material,
                [
                    [p[0], low, p[1]],
                    [q[0], low, q[1]],
                    [q[0], high, q[1]],
                    [p[0], high, p[1]],
                ],
                normal,
            );
        };
        pane('darkWindow', [0, length], 0.012);
        for (let along = 0.4; along < length - 1.4; along += 1.5)
            if (random.chance(0.35)) pane(random.weighted(litPanes), [along, along + 1.3], 0.02);
        const [a, b] = [at(0, sign * (half + 0.04)), at(length, sign * (half + 0.04))];
        addGlow(context, color, { behavior: { kind: 'steady' } }, (slot) =>
            mesh.tube(slot, [a[0], height + 0.05, a[1]], [b[0], height + 0.05, b[1]], 0.04, 4),
        );
    }
};
