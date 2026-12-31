import { worldConfig } from '../../design/worldConfig';
import { headingTo } from '../../shared/geometry';
import { middleOfSpan } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import { rectCenter, rectsOverlap } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import {
    addBalcony,
    addStairTower,
    cornerSide,
    guardPastFloor,
    type LevelStyle,
    type RaisedOpening,
    raisedOpenings,
    towerFootprint,
    towerHeights,
    wallFrame,
} from './levels';
import { addSlab } from './organic';
import { addFlight } from './stairs';

/**
 * One gallery round the walls to every raised opening of a room, for a room with no space for a stair to each:
 * a stretch of floor before each opening, short flights along the walls and round the corners between the
 * neighbours, and a single stair down from it. Heights are from the floor plane, and `along` runs along a wall.
 */

/** How a flight climbs: the steepest rise of one step and its tread, the easiest first. */
const pitches = [
    { rise: 0.18, tread: 0.3 },
    { rise: 0.2, tread: 0.26 },
] as const;
/** The least width of the gallery, and the floor before each opening past either side of it. */
const leastWidth = 1.4;
const pastOpening = 0.5;
/** The highest stretch reached by one flight straight out into the room, and the floor kept before its foot. */
const straightRise = 4.6;
const apron = 1.3;
/** The least height of a stretch whose stair tower is stepped onto from under it. */
const leastOverTower = 2.7;
/** How high a stretch must stand to pass over a doorway. */
const overDoorways = 3;

/** The sides of the room in the order the gallery meets them, and the way along each towards the next. */
const round: readonly Side[] = ['n', 'e', 's', 'w'];
const onward = { n: 1, e: 1, s: -1, w: -1 } as const;

/** The stair down from a stretch of the gallery, square to its wall. */
type WayDown = { ground: Rect; lane: Vec2 } & (
    | { kind: 'straight'; middle: number }
    | { kind: 'tower'; along: number; hand: 1 | -1 }
);

/** The floor before an opening, `along` its wall, with the stair down from it if it has one. */
type Stretch = { opening: RaisedOpening; along: Vec2; down?: WayDown };

/** The steps between two neighbouring stretches: `before` of them along the first's wall, the rest past the corner. */
type Link = { from: Stretch; to: Stretch; steps: number; before: number; tread: number };

type Gallery = { stretches: Stretch[]; links: Link[] };

export type WallGalleryOptions = {
    style: LevelStyle;
    random: SeededRandom;
    /** Leaves out openings something else reaches. */
    skip: (opening: RaisedOpening) => boolean;
    /** Ground the room keeps for something of its own. */
    avoid: readonly Rect[];
};

/** The part of a side open from end to end that the gallery stands before. */
const middleOfOpen: Vec2 = [5.5, 10.5];

const inner = worldConfig.wallHalfThickness;

/** Every stair that could lead down from a floor `level` metres up along `side`, the gallery `width` deep. */
const waysDown = (
    context: ChunkContext,
    { side, level, span }: RaisedOpening,
    { stair }: LevelStyle,
    width: number,
): WayDown[] => {
    const { size } = context;
    const middle = middleOfSpan(span);
    const offsets = Array.from({ length: 25 }, (_, index) => (index - 12) * 0.6);
    const frame = wallFrame(side);
    const straight = offsets.map((offset): WayDown => {
        const at = middle + offset;
        const { rise, tread } = pitches[0];
        const lane: Vec2 = [at - stair.width / 2, at + stair.width / 2];
        const reach = width + Math.ceil(level / rise) * tread + apron;
        const ground = frame.rect([lane[0] - 0.15, lane[1] + 0.15], [width + 0.01, reach]);
        return { kind: 'straight', middle: at, lane, ground };
    });
    const heights = towerHeights(0, level);
    const towers = offsets.flatMap((offset) =>
        ([1, -1] as const).map((hand): WayDown => {
            const along = middle + offset;
            const footprint = towerFootprint({ side, along, hand, depth: width, heights }, stair.width);
            const other = along + hand * (stair.width + 0.3);
            const lane: Vec2 = [Math.min(along, other) - stair.width / 2, Math.max(along, other) + stair.width / 2];
            const deepest = { n: footprint.z1, s: size - footprint.z0, w: footprint.x1, e: size - footprint.x0 }[side];
            const ground = frame.rect([lane[0] - 0.15, lane[1] + 0.15], [width + 0.01, deepest - inner]);
            return { kind: 'tower', along, hand, lane, ground };
        }),
    );
    return [...(level <= straightRise ? straight : []), ...(level >= leastOverTower ? towers : [])];
};

/** The stretch of floor before `opening`, as long as it and the stair `down` from it ask. */
const stretchFor = (
    { size }: ChunkContext,
    opening: RaisedOpening,
    width: number,
    down?: WayDown,
): Stretch | undefined => {
    const [start, end] = opening.span;
    // Kept out of a corner the opening itself keeps out of, so the next wall's stretch can stand up to it.
    const corners: Vec2 = [inner + width, size - inner - width];
    const ends = [
        Math.max(start - pastOpening, Math.min(start, corners[0])),
        Math.min(end + pastOpening, Math.max(end, corners[1])),
    ];
    if (down) ends.push(down.lane[0] - 0.3, down.lane[1] + 0.3);
    if (down && (down.lane[0] < inner + 0.1 || down.lane[1] > size - inner - 0.1)) return undefined;

    return { opening, along: [Math.max(inner, Math.min(...ends)), Math.min(size - inner, Math.max(...ends))], down };
};

/** The way from one stretch on to the next round the corner between them, where the walls leave room for it. */
const linkOf = ({ size }: ChunkContext, from: Stretch, to: Stretch, width: number): Link | undefined => {
    /** The wall left between a stretch and the corner's square: less than nothing where it runs into it. */
    const left = ({ along }: Stretch, way: 1 | -1) =>
        way === 1 ? size - inner - width - along[1] : along[0] - inner - width;
    const before = left(from, onward[from.opening.side]);
    const after = left(to, onward[to.opening.side] === 1 ? -1 : 1);
    const climb = Math.abs(to.opening.level - from.opening.level);
    for (const { rise, tread } of pitches) {
        const steps = Math.ceil(climb / rise - 1e-6);
        const most = [before, after].map((room) => Math.max(0, Math.floor(room / tread + 1e-6)));
        if (steps > most[0] + most[1]) continue;

        return { from, to, steps, before: Math.min(steps, most[0]), tread };
    }
    return undefined;
};

/** The floor plan of a gallery: its stretches, and the walls and corners its links take. */
const groundOf = ({ size }: ChunkContext, { stretches, links }: Gallery, width: number) => {
    const along = (side: Side, a: number, b: number) =>
        wallFrame(side).rect([Math.min(a, b), Math.max(a, b)], [0, width]);
    const ends = (side: Side): Vec2 => (onward[side] === 1 ? [inner, size - inner] : [size - inner, inner]);
    return [
        ...stretches.map(({ opening, along: [a, b] }) => ({ rect: along(opening.side, a, b), level: opening.level })),
        ...links.flatMap(({ from, to }) => {
            const level = Math.min(from.opening.level, to.opening.level);
            const leaves = onward[from.opening.side] === 1 ? from.along[1] : from.along[0];
            const enters = onward[to.opening.side] === 1 ? to.along[0] : to.along[1];
            return [
                { rect: along(from.opening.side, leaves, ends(from.opening.side)[1]), level },
                { rect: along(to.opening.side, ends(to.opening.side)[0], enters), level },
            ];
        }),
    ];
};

/**
 * Every way to share the raised openings out between galleries, those with the fewest first: openings on neighbouring
 * walls may share one, in order round the room.
 */
const sharedOut = (openings: readonly RaisedOpening[]): RaisedOpening[][][] => {
    const on = (side: Side) => openings.find((opening) => opening.side === side);
    const first = round.findIndex((side) => on(side) && !on(round[(round.indexOf(side) + 3) % 4]));
    const order = round.map((_, index) => round[(Math.max(0, first) + index) % 4]);
    const ways = order.reduce<RaisedOpening[][][]>(
        (shares, side, index) => {
            const opening = on(side);
            if (!opening) return shares;

            const apart = shares.map((runs) => [...runs, [opening]]);
            if (index === 0 || !on(order[index - 1])) return apart;

            return [...shares.map((runs) => [...runs.slice(0, -1), [...runs[runs.length - 1], opening]]), ...apart];
        },
        [[]],
    );
    return ways.sort((a, b) => a.length - b.length);
};

/**
 * Plans a gallery to each run of openings with one stair down from each, clear of one another, of what stands in the room
 * and of the ways in on the floor, or finds none.
 */
const plan = (context: ChunkContext, options: WallGalleryOptions, width: number): Gallery[] | undefined => {
    const { style, random, avoid } = options;
    const openings = raisedOpenings(context).flatMap((opening): RaisedOpening[] => {
        if (options.skip(opening)) return [];

        const isOpen = context.edgeKind(opening.side) === 'open';
        return [isOpen ? { ...opening, span: middleOfOpen } : opening];
    });
    const passableDoorways = openings.map(({ side }) => side);
    const isFree = (rect: Rect, level: number) =>
        !avoid.some((other) => rectsOverlap(other, rect)) &&
        context.isClear(rect) &&
        context.placement.isFree(rect, {
            borderMargin: 0,
            ignoreCorners: true,
            ignoreDoorways: level - style.thickness > overDoorways,
            passableDoorways,
        });
    const galleriesTo = (run: readonly RaisedOpening[]) =>
        random
            .shuffle(
                run.flatMap((opening) => waysDown(context, opening, style, width).map((down) => ({ opening, down }))),
            )
            .flatMap(({ opening, down }): Gallery[] => {
                if (!isFree(down.ground, 0)) return [];

                const stretches = run.flatMap(
                    (each) => stretchFor(context, each, width, each === opening ? down : undefined) ?? [],
                );
                const links = stretches
                    .slice(1)
                    .flatMap((to, index) => linkOf(context, stretches[index], to, width) ?? []);
                if (stretches.length < run.length || links.length < run.length - 1) return [];

                const gallery = { stretches, links };
                const isWhole = groundOf(context, gallery, width).every(
                    ({ rect, level }) => isFree(rect, level) && !rectsOverlap(rect, down.ground),
                );
                return isWhole ? [gallery] : [];
            });
    const groundsOf = (gallery: Gallery): Rect[] => [
        ...groundOf(context, gallery, width).map(({ rect }) => rect),
        ...gallery.stretches.flatMap(({ down }) => down?.ground ?? []),
    ];
    const settle = (runs: readonly RaisedOpening[][], taken: readonly Rect[]): Gallery[] | undefined => {
        const [run, ...rest] = runs;
        if (!run) return [];

        for (const gallery of galleriesTo(run)) {
            const grounds = groundsOf(gallery);
            if (grounds.some((rect) => taken.some((other) => rectsOverlap(rect, other)))) continue;

            const others = settle(rest, [...taken, ...grounds]);
            if (others) return [gallery, ...others];
        }
        return undefined;
    };
    for (const runs of sharedOut(openings)) {
        const galleries = settle(runs, []);
        if (galleries) return galleries;
    }
    return undefined;
};

/** The flights and the corner of a link, guarded along the room. */
const buildLink = (
    context: ChunkContext,
    { from, to, steps, before, tread }: Link,
    style: LevelStyle,
    width: number,
) => {
    const { size } = context;
    const [first, second] = [from.opening, to.opening];
    const rise = steps ? (second.level - first.level) / steps : 0;
    const corner = first.level + rise * before;
    const piece = (side: Side, [start, end]: Vec2, heights: Vec2, count: number) => {
        const frame = wallFrame(side);
        const way = end > start ? 1 : -1;
        const run = count * tread;
        const [a, b] = [frame.point(start, width / 2), frame.point(end, width / 2)];
        const heading = headingTo(a, b);
        const roomOnRight = Math.cos(heading + Math.PI / 2 - frame.heading) > 0;
        if (count)
            addFlight(context, {
                start: a,
                heading,
                width,
                from: heights[0],
                to: heights[1],
                tread,
                steps: count,
                material: style.stair.material,
                sideMaterial: style.stair.sideMaterial ?? style.fascia,
                support: { kind: 'floating', thickness: 0.4 },
                finish: style.stair.finish,
                left: roomOnRight ? false : style.guard,
                right: roomOnRight ? style.guard : false,
            });
        const rest: Vec2 = way === 1 ? [start + run, end] : [end, start - run];
        if (rest[1] - rest[0] > 1e-3)
            addBalcony(context, side, rest, heights[1], { ...style, depth: width }, { openEnds: [true, true] });
    };
    const cornerAt = (side: Side, atStart: boolean): Vec2 =>
        atStart ? [inner, inner + width] : [size - inner - width, size - inner];
    const atStart = cornerSide(first.side, true) === second.side;
    const square = cornerAt(first.side, atStart);
    const leaves = onward[first.side] === 1 ? from.along[1] : from.along[0];
    const enters = onward[second.side] === 1 ? to.along[0] : to.along[1];
    const near = atStart ? square[1] : square[0];
    if ((near - leaves) * onward[first.side] > 0) piece(first.side, [leaves, near], [first.level, corner], before);
    addSlab(context, wallFrame(first.side).outline(square, [0, width]), corner, {
        thickness: style.thickness,
        material: style.floor,
        sideMaterial: style.fascia,
        underside: style.underside,
        guard: false,
    });
    const far = onward[second.side] === 1 ? inner + width : size - inner - width;
    // Level first and then the steps, so the flight ends at the opening's own floor.
    if ((enters - far) * onward[second.side] > 0) {
        const count = steps - before;
        const foot = enters - onward[second.side] * count * tread;
        if (Math.abs(foot - far) > 1e-3) piece(second.side, [far, foot], [corner, corner], 0);
        piece(second.side, [foot, enters], [corner, second.level], count);
    }
};

/** One stretch of the gallery and the stair down from it, its ends guarded where no link goes on. */
const buildStretch = (
    context: ChunkContext,
    { stretches, links }: Gallery,
    stretch: Stretch,
    style: LevelStyle,
    width: number,
) => {
    const { opening, along, down } = stretch;
    const { side, level } = opening;
    const frame = wallFrame(side);
    const goesOn = links.some(({ from }) => from === stretch);
    const comesFrom = links.some(({ to }) => to === stretch);
    const { size } = context;
    // Run into a corner's square, a stretch leaves it to the link that turns there.
    const cut: Vec2 = [
        (onward[side] === 1 ? comesFrom : goesOn) ? Math.max(along[0], inner + width) : along[0],
        (onward[side] === 1 ? goesOn : comesFrom) ? Math.min(along[1], size - inner - width) : along[1],
    ];
    const gaps: Vec2[] = [];
    if (down?.kind === 'straight') {
        const { rise, tread } = pitches[0];
        const steps = Math.ceil(level / rise);
        addFlight(context, {
            start: frame.point(down.middle, width + steps * tread),
            heading: frame.heading + Math.PI,
            width: style.stair.width,
            from: 0,
            to: level,
            tread,
            steps,
            material: style.stair.material,
            sideMaterial: style.stair.sideMaterial ?? style.fascia,
            support: { kind: 'solid', base: 0 },
            finish: style.stair.finish,
            left: style.guard,
            right: style.guard,
        });
        gaps.push(down.lane);
        const foot = frame.rect(down.lane, [width + steps * tread, width + steps * tread + apron]);
        context.keptClear.push(foot);
        for (const each of stretches) context.stairFeet[each.opening.side] = rectCenter(foot);
    } else if (down) {
        const heights = towerHeights(0, level);
        const tower = addStairTower(context, {
            side,
            along: down.along,
            hand: down.hand,
            depth: width,
            heights,
            landings: heights.map(() => true),
            style,
        });
        context.stairwells.push(tower.footprint);
        gaps.push(tower.arriving);
    }
    const openEnds: [boolean, boolean] = onward[side] === 1 ? [comesFrom, goesOn] : [goesOn, comesFrom];
    addBalcony(context, side, cut, level, { ...style, depth: width }, { gaps, openEnds });
};

/**
 * Reaches every raised opening of the room by galleries along its walls, each with a single stair down, drawn
 * from `random` among all that fit. Returns the openings reached: none, having built nothing, where no plan fits.
 */
export const addWallGallery = (context: ChunkContext, options: WallGalleryOptions): RaisedOpening[] => {
    const width = Math.max(options.style.stair.width, leastWidth);
    // Set against the rock of a cave rather than left standing in it.
    const style: LevelStyle = { ...options.style, hewn: false };
    const galleries = plan(context, { ...options, style }, width);
    if (!galleries) return [];

    for (const { opening, along } of galleries.flatMap(({ stretches }) => stretches))
        guardPastFloor(context, { ...opening, along }, { wall: style.fascia, guard: style.guard }, style.thickness);
    for (const gallery of galleries) {
        const grounds = groundOf(context, gallery, width).map(({ rect }) => rect);
        for (const stretch of gallery.stretches) buildStretch(context, gallery, stretch, style, width);
        for (const link of gallery.links) buildLink(context, link, style, width);
        for (const { down } of gallery.stretches) if (down) grounds.push(down.ground);
        for (const rect of grounds) {
            context.flatten(rect);
            context.placement.reserve(rect);
            context.stairwells.push(rect);
        }
    }
    return galleries.flatMap(({ stretches }) => stretches.map(({ opening }) => opening));
};
