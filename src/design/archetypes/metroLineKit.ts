import type { ChunkContext } from '../../construction/ChunkContext';
import type { WayField } from '../../construction/elements/sweep';
import { addLineCap, addLineFence, addTrack } from '../../construction/props/metroProps';
import { clamp, lerp } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { isRailRoom } from '../hillEstate';
import { type MetroPlace, metroPlaceAt, metroSwing } from '../metroLines';
import type { ArchetypeId } from '.';
import { type AxisFrame, alongIn, axisFrame } from './recipes';
import { add, type Mouth, mouthsOf, tubeField } from './sweeps';

/**
 * How a line of the metro lies in a room. Its track never stops: it runs on into the next room of the line, or, where there is none,
 * the tunnel bends away into the dark with the track in it, behind a fence, and whoever is walking goes another way. A lone room
 * with no line to either side and doors wherever it might bend has had its track taken up.
 */

/** What a line does at one end of a room: runs on, comes to a door or a room without a track, or is shut in. */
export type LineEnd = 'runs' | 'passage' | 'shut';

/** Which way a line bends off at an end it does not run on from, and how far in from that end it begins to. */
type Bend = { hand: 1 | -1; from: number };

/** The line that runs through a chunk: its frame along the tunnel, where its middle lies across it, and its bends, at either end. */
export type Line = {
    place: MetroPlace;
    frame: AxisFrame;
    middleAt: (along: number) => number;
    bends: { start?: Bend; end?: Bend } | 'takenUp';
};

/** Half how wide a running tunnel is. */
export const tunnelHalf = 2.55;

/**
 * How a line bends away: how tightly, half how wide the tunnel is there, how far round the bend its fence stands, in radians, and,
 * in metres in from the end of the room, the nearest to it that a bend begins.
 */
const bending = { radius: 3.6, half: 2.3, fenced: 0.66, nearest: 6.4 } as const;

/** How near the ends of the room a tunnel goes whose track was taken up, in metres. */
const takenUpEnds = 4.6;

/** What of a side of the room a bend that begins `from` metres in takes up, along the line, its fence and all. */
const takenBy = (from: number): Vec2 => [from - bending.radius - 2.7, from - bending.radius + 2.7];

/** The rooms a line runs on through. */
export const lineRooms: readonly ArchetypeId[] = ['metroTunnel', 'metroPlatform'];

export const lineEndAt = ({ info }: ChunkContext, side: Side): LineEnd => {
    const { shape, neighbor } = info.edges[side];
    if (shape.kind === 'wall') return 'shut';
    // Out at the mouth of the tunnel the same track goes on under the sky.
    if (shape.kind === 'wide' && isRailRoom(neighbor.archetype)) return 'runs';
    return shape.kind === 'open' && lineRooms.includes(neighbor.archetype) ? 'runs' : 'passage';
};

/** A way out of the side of a line, or out of its end: how far along the line it leaves it. */
export type WayOut = { mouth: Mouth; along: number; side: Side; isAcross: boolean };

/** Half how wide the passage to a way out is: as its door, and no wider than a wagon. */
export const passageHalf = ({ mouth }: Pick<WayOut, 'mouth'>): number => clamp(mouth.half, 1.2, 1.9);

/** Every opening of the room but the ones the line itself runs on through. */
export const waysOut = (context: ChunkContext, { frame }: Pick<Line, 'frame'>): WayOut[] =>
    mouthsOf(context).flatMap((mouth) => {
        const isAcross = frame.acrossSides.includes(mouth.side);
        if (!isAcross && lineEndAt(context, mouth.side) === 'runs') return [];

        const along = isAcross
            ? clamp(alongIn(frame, mouth.entry), 2, context.size - 2)
            : mouth.side === frame.startSide
              ? 0
              : context.size;
        return [{ mouth, along, side: mouth.side, isAcross }];
    });

const acrossOf = ({ axis }: AxisFrame, [x, z]: Vec2): number => (axis === 'x' ? z : x);

/** The first bend at an end of the room that no way out is in the way of, begun no further in than `most`. */
const bendAt = (
    context: ChunkContext,
    { frame, middleAt }: Omit<Line, 'bends'>,
    { isStart, most }: { isStart: boolean; most: number },
): Bend | undefined => {
    const { size, info } = context;
    const ways = waysOut(context, { frame });
    const endSide = isStart ? frame.startSide : frame.endSide;
    const fits = ({ hand, from }: Bend): boolean => {
        const middle = middleAt(isStart ? from : size - from);
        const side = frame.acrossSides[hand === 1 ? 1 : 0];
        if (info.edges[side].shape.kind === 'open') return false;
        if ((hand === 1 ? size - middle : middle) < bending.radius + 1) return false;

        const [low, high] = takenBy(from);
        return ways.every((way) => {
            if (way.side === endSide) return hand * (acrossOf(frame, way.mouth.entry) - middle) < 1.2;
            if (way.side !== side) return true;

            const deep = isStart ? way.along : size - way.along;
            return deep + passageHalf(way) < low || deep - passageHalf(way) > high;
        });
    };
    for (let from: number = bending.nearest; from <= most; from += 0.5) {
        // Away from where the line has swung to, for the tunnel to go on the further.
        const isAside = middleAt(isStart ? from : size - from) > size / 2;
        const found = (isAside ? ([-1, 1] as const) : ([1, -1] as const)).find((hand) => fits({ hand, from }));
        if (found) return { hand: found, from };
    }
    return undefined;
};

/** The line through a chunk, as it swings between stations, or `isStraight` down the middle as it lies at one. */
export const lineOf = (context: ChunkContext, isStraight = false): Line => {
    const { info, size } = context;
    const place = metroPlaceAt(info.worldSeed, info.coordinates);
    const frame = axisFrame(place.axis);
    const middleAt = (along: number) => size / 2 + (isStraight ? 0 : metroSwing(info.worldSeed, place, along));
    const [startRuns, endRuns] = [frame.startSide, frame.endSide].map((side) => lineEndAt(context, side) === 'runs');
    const line = { place, frame, middleAt };
    const roomAt = (runs: boolean) => size - (runs ? 1.5 : bending.nearest + 1);
    const start = startRuns ? undefined : bendAt(context, line, { isStart: true, most: roomAt(endRuns) });
    const taken = startRuns ? 1.5 : (start?.from ?? bending.nearest) + 1;
    const end = endRuns ? undefined : bendAt(context, line, { isStart: false, most: size - taken });
    const isMissing = (!startRuns && !start) || (!endRuns && !end);
    return { ...line, bends: isMissing ? 'takenUp' : { ...(start ? { start } : {}), ...(end ? { end } : {}) } };
};

/** From where to where a line runs through the room with its track in it, clear of its bends. */
export const straightOf = ({ size }: ChunkContext, { bends }: Line): Vec2 =>
    bends === 'takenUp' ? [takenUpEnds, size - takenUpEnds] : [bends.start?.from ?? 0, size - (bends.end?.from ?? 0)];

/** Where the middle of the way on foot lies across the room: down the line, and past a bend straight on to the door at its end. */
const walkedAt = (context: ChunkContext, line: Line, ways: readonly WayOut[]) => {
    const { frame, middleAt } = line;
    const [from, to] = straightOf(context, line);
    const doorAt = (side: Side) => ways.find((way) => way.side === side);
    return (along: number): number => {
        const isPast = along < from || along > to;
        if (!isPast) return middleAt(along);

        const [bent, end, side] = along < from ? [from, 0, frame.startSide] : [to, context.size, frame.endSide];
        const door = doorAt(side);
        const middle = middleAt(bent);
        return door ? lerp(middle, acrossOf(frame, door.mouth.entry), (along - bent) / (end - bent)) : middle;
    };
};

/** A passage from the line, or from the way on past its end, to one way out. */
const passageTo = (
    { frame }: Line,
    way: WayOut,
    walked: (along: number) => number,
): { field: WayField; spine: Vec2[] } => {
    const { mouth, along } = way;
    const half = passageHalf(way);
    const inside = add(mouth.entry, mouth.inward, 2);
    const joins = way.isAcross ? along : clamp(along, 2.6, 13.4);
    const spine = [add(mouth.entry, mouth.inward, -0.4), inside, frame.point(joins, walked(joins))];
    return {
        field: tubeField(
            spine,
            spine.map(() => half),
        ),
        spine,
    };
};

/** What becomes of a line at an end of the room it does not run on from. */
type Tail = {
    /** The middle of its tunnel from the end of the room's straight to where nobody can see it. */
    spine: Vec2[];
    /** Where its fence stands, and the way the track goes on past that. */
    fence: { at: Vec2; heading: Vec2 };
    /** Where the dark closes it, and the way the track goes there. */
    cap: { at: Vec2; heading: Vec2 };
};

/** The tail of a line that bends off by `bend` at the start or the end of a room, where it is walked on past or not. */
const tailAt = (
    { size }: ChunkContext,
    { frame, middleAt }: Line,
    { hand, from }: Bend,
    { isStart, isWalkedPast }: { isStart: boolean; isWalkedPast: boolean },
): Tail => {
    /** A point `deep` metres in from this end of the room, and the unit vector of a step in the same terms. */
    const point = (deep: number, across: number) => frame.point(isStart ? deep : size - deep, across);
    const step = (deep: number, across: number): Vec2 => {
        const [a, b] = [point(0, 0), point(deep, across)];
        return [b[0] - a[0], b[1] - a[1]];
    };
    const { radius, fenced } = bending;
    const middle = middleAt(isStart ? from : size - from);
    const round = (angle: number) =>
        point(from - radius * Math.sin(angle), middle + hand * radius * (1 - Math.cos(angle)));
    const steps = 9;
    const arc = Array.from({ length: steps + 1 }, (_, each) => round((each / steps) * (Math.PI / 2)));
    const far = hand === 1 ? size : 0;
    const deep = from - radius;
    return {
        spine: [...arc, point(deep, far + hand)],
        fence: isWalkedPast
            ? { at: point(deep, middle + hand * (radius + 0.15)), heading: step(0, hand) }
            : { at: round(fenced), heading: step(-Math.cos(fenced), hand * Math.sin(fenced)) },
        cap: { at: point(deep, far - hand * 0.3), heading: step(0, hand) },
    };
};

/** A line as it lies in a room: what is dug for it and for whoever walks it, the middle of its straight, its bends, and the ways on foot. */
export type LaidLine = { fields: WayField[]; spine: Vec2[]; tails: Tail[]; walks: Vec2[][]; hasTrack: boolean };

/** Lays out the tunnel of a line through a room, its bends, and the passages out of it. */
export const layLine = (context: ChunkContext, line: Line, ways: readonly WayOut[]): LaidLine => {
    const { size } = context;
    const { frame, middleAt, bends } = line;
    const [from, to] = straightOf(context, line);
    const ends: Vec2 = [from || -1, to === size ? size + 1 : to];
    const steps = Math.ceil((ends[1] - ends[0]) / 0.8);
    const spine = Array.from({ length: steps + 1 }, (_, step) => {
        const along = ends[0] + ((ends[1] - ends[0]) * step) / steps;
        return frame.point(along, middleAt(along));
    });
    const walked = walkedAt(context, line, ways);
    const passages = ways.map((way) => passageTo(line, way, walked));
    const tails: Tail[] = [];
    const onwards: Vec2[][] = [];
    const { start, end } = bends === 'takenUp' ? {} : bends;
    for (const [bend, isStart, bent] of [
        [start, true, from],
        [end, false, to],
    ] as const) {
        // Past the bend it is walked as far as the furthest way out there is.
        const past = ways.map(({ along }) => along).filter((along) => (isStart ? along < bent : along > bent));
        if (bend) tails.push(tailAt(context, line, bend, { isStart, isWalkedPast: past.length > 0 }));
        if (!past.length) continue;

        const furthest = clamp(isStart ? Math.min(...past) : Math.max(...past), 2.6, size - 2.6);
        onwards.push([frame.point(bent, walked(bent)), frame.point(furthest, walked(furthest))]);
    }
    const tube = (points: readonly Vec2[], half: number) =>
        tubeField(
            points,
            points.map(() => half),
        );
    return {
        fields: [
            tube(spine, tunnelHalf),
            ...tails.map((tail) => tube(tail.spine, bending.half)),
            ...onwards.map((onward) => tube(onward, 1.9)),
            ...passages.map((passage) => passage.field),
        ],
        spine,
        tails,
        walks: [spine, ...onwards, ...passages.map((passage) => passage.spine)],
        hasTrack: bends !== 'takenUp',
    };
};

/** The track down the middle of a line and on round its bends, the fences across those, and the dark they go on into. */
export const layTrack = (context: ChunkContext, { spine, tails, hasTrack }: LaidLine, crown: number): void => {
    if (!hasTrack) return;

    const { size, placement } = context;
    const within = (points: readonly Vec2[]) => points.map(([x, z]): Vec2 => [clamp(x, 0, size), clamp(z, 0, size)]);
    addTrack(context, within(spine));
    for (const { spine: away, fence, cap } of tails) {
        addTrack(context, within(away));
        addLineFence(context, fence, { half: bending.half + 0.35, crown });
        addLineCap(context, cap, { half: bending.half + 0.2, crown });
        for (const at of away) placement.reserve(rectAround(at, bending.half));
    }
};
