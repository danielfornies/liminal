import { distanceToSegment, simplifyPath } from '../../shared/geometry';
import { clamp } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import { rectSize } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';

/**
 * Pools drawn freehand inside their rect: ends rounded off, round bays swelling out of a side, two basins
 * joined at a waist like an hourglass, a kidney with a bite out of one side. Each is a distance field over
 * the pool's length and width, negative in the water, traced column by column along its length, so a
 * shape is always one run of water across any column.
 */

/** A pool's rect seen along its length: `u` from 0 to `length` along it, `v` across from its middle line. */
export type PoolFrame = {
    length: number;
    width: number;
    point: (u: number, v: number) => Vec2;
    /** The sides of the rect at `u` = 0 and at `u` = `length`. */
    ends: readonly [Side, Side];
    /** The sides of the rect at `v` = −`width` / 2 and at `v` = `width` / 2. */
    banks: readonly [Side, Side];
};

export const poolFrame = (rect: Rect): PoolFrame => {
    const [sizeX, sizeZ] = rectSize(rect);
    if (sizeX >= sizeZ) {
        const middle = (rect.z0 + rect.z1) / 2;
        return {
            length: sizeX,
            width: sizeZ,
            point: (u, v) => [rect.x0 + u, middle + v],
            ends: ['w', 'e'],
            banks: ['n', 's'],
        };
    }
    const middle = (rect.x0 + rect.x1) / 2;
    return {
        length: sizeZ,
        width: sizeX,
        point: (u, v) => [middle + v, rect.z0 + u],
        ends: ['n', 's'],
        banks: ['w', 'e'],
    };
};

/** Signed distance from the water's edge at `[u, v]`, negative in the water. */
type Field = (u: number, v: number) => number;

const circle =
    (centre: Vec2, radius: number): Field =>
    (u, v) =>
        Math.hypot(u - centre[0], v - centre[1]) - radius;

/** A box over `us` along and `vs` across, its corners rounded `radius`. */
const roundedBox =
    (us: Vec2, vs: Vec2, radius: number): Field =>
    (u, v) => {
        const r = Math.min(radius, (us[1] - us[0]) / 2, (vs[1] - vs[0]) / 2);
        const du = Math.abs(u - (us[0] + us[1]) / 2) - (us[1] - us[0]) / 2 + r;
        const dv = Math.abs(v - (vs[0] + vs[1]) / 2) - (vs[1] - vs[0]) / 2 + r;
        return Math.hypot(Math.max(du, 0), Math.max(dv, 0)) + Math.min(Math.max(du, dv), 0) - r;
    };

const capsule =
    (from: Vec2, to: Vec2, radius: number): Field =>
    (u, v) =>
        distanceToSegment([u, v], from, to) - radius;

/** The lesser of two distances, filleted where they come within `k` of each other. */
const smoothMin = (a: number, b: number, k: number): number => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - (h * h * k) / 4;
};

/** The water of all `fields`, the hollows where they meet filleted over about `k` metres. */
const blend =
    (k: number, ...fields: Field[]): Field =>
    (u, v) =>
        fields.map((field) => field(u, v)).reduce((a, b) => smoothMin(a, b, k));

/** `field` with the water of `cut` taken out of it, the edge filleted over about `k` metres. */
const carve =
    (field: Field, cut: Field, k: number): Field =>
    (u, v) =>
        -smoothMin(-field(u, v), cut(u, v), k);

/** The run of water across one column: from `low` to `high` across, at `u` along. */
type Column = { u: number; low: number; high: number };

const columnAt = (field: Field, width: number, u: number): Column | undefined => {
    const half = width / 2;
    let [deepest, least] = [0, Number.POSITIVE_INFINITY];
    for (let v = -half; v <= half; v += 0.1) {
        const value = field(u, v);
        if (value < least) [deepest, least] = [v, value];
    }
    if (least >= -1e-3) return undefined;

    const edge = (outside: number) => {
        let [inside, out] = [deepest, outside];
        for (let step = 0; step < 18; step++) {
            const middle = (inside + out) / 2;
            if (field(u, middle) < 0) inside = middle;
            else out = middle;
        }
        return (inside + out) / 2;
    };
    return { u, low: edge(-half), high: edge(half) };
};

const columnStep = 0.3;
/** How far the edge may move between two columns before another is traced between them, in metres. */
const columnTolerance = 0.08;

/** The columns of water along the pool, closer together where its edge turns quickly. */
const traceColumns = (field: Field, { length, width }: PoolFrame): Column[] => {
    const inside = (u: number, v: number) => Math.max(field(u, v), Math.abs(v) - width / 2, -u, u - length);
    const margin = 0.005;
    const count = Math.ceil((length - 2 * margin) / columnStep);
    const coarse = Array.from({ length: count + 1 }, (_, index) =>
        columnAt(inside, width, margin + ((length - 2 * margin) * index) / count),
    );
    const found = coarse.filter((column): column is Column => !!column);
    if (found.length < 2) return found;

    // Where the water stops short of the rect's end, find the tip it rounds to.
    const tip = (from: Column, towards: number): Column => {
        let [wet, dry] = [from.u, towards];
        for (let step = 0; step < 12; step++) {
            const middle = (wet + dry) / 2;
            if (columnAt(inside, width, middle)) wet = middle;
            else dry = middle;
        }
        return columnAt(inside, width, wet) ?? from;
    };
    const first = coarse[0] ? found[0] : tip(found[0], found[0].u - columnStep);
    const last = coarse[count]
        ? found[found.length - 1]
        : tip(found[found.length - 1], found[found.length - 1].u + columnStep);
    const columns = [first, ...found.filter((column) => column !== first && column !== last), last];
    const refined: Column[] = [columns[0]];
    const between = (a: Column, b: Column, depth: number) => {
        const apart = Math.max(Math.abs(a.low - b.low), Math.abs(a.high - b.high));
        if (depth > 0 && apart > columnTolerance && b.u - a.u > 0.01) {
            const middle = columnAt(inside, width, (a.u + b.u) / 2);
            if (middle) {
                between(a, middle, depth - 1);
                between(middle, b, depth - 1);
                return;
            }
        }
        refined.push(b);
    };
    for (let index = 1; index < columns.length; index++) between(columns[index - 1], columns[index], 7);
    return refined;
};

/** The outline round some columns, in the frame's `[u, v]`: along one bank and back along the other. */
const outlineOf = (columns: readonly Column[]): Vec2[] => {
    const high = simplifyPath(
        columns.map(({ u, high }): Vec2 => [u, high]),
        0.01,
    );
    const low = simplifyPath(
        [...columns].reverse().map(({ u, low }): Vec2 => [u, low]),
        0.01,
    );
    const points = [...high, ...low];
    return points.filter((point, index) => {
        const next = points[(index + 1) % points.length];
        return Math.hypot(next[0] - point[0], next[1] - point[1]) > 0.02;
    });
};

/** Where the water must keep a straight edge along the rect: where its steps and ladders are. */
type Kept = { ends: readonly [boolean, boolean]; banks: readonly [boolean, boolean] };

/** The corner a kept end may round off and still hold steps `stepsHalf` either side of its middle. */
const keptCorner = (width: number, stepsHalf: number) => Math.max(0.2, width / 2 - stepsHalf - 0.15);

type FreeDraw = { field: Field; waist?: Vec2 };

/** A long box whose ends round off into half circles, one or both. */
const roundEnds = (random: SeededRandom, { length, width }: PoolFrame, kept: Kept, stepsHalf: number) => {
    if (length < width * 0.9) return undefined;

    const choices = (
        [
            [true, true],
            [true, false],
            [false, true],
        ] as const
    ).filter(([first, second]) => !(first && kept.ends[0]) && !(second && kept.ends[1]));
    if (!choices.length || kept.banks.some(Boolean)) return undefined;

    const [roundFirst, roundSecond] = random.pick(choices);
    if (roundFirst && roundSecond && length < width * 1.4) return undefined;

    // Built a corner's radius in from every side and swollen out again, so every corner rounds alike.
    const corner = Math.min(random.range(0.3, 1), keptCorner(width, stepsHalf));
    const half = width / 2 - corner;
    const parts: Field[] = [
        roundedBox(
            [roundFirst ? width / 2 : corner, roundSecond ? length - width / 2 : length - corner],
            [-half, half],
            0,
        ),
    ];
    if (roundFirst) parts.push(circle([width / 2, 0], half));
    if (roundSecond) parts.push(circle([length - width / 2, 0], half));
    return { field: (u: number, v: number) => Math.min(...parts.map((part) => part(u, v))) - corner };
};

/** A long box with round bays swelling out of its sides or ends, as a hotel's pool has. */
const bays = (random: SeededRandom, { length, width }: PoolFrame, kept: Kept, stepsHalf: number) => {
    if (length < 4 || width < 2.8) return undefined;

    const places = [
        ...([0, 1] as const).filter((bank) => !kept.banks[bank]).map((bank) => ({ kind: 'bank' as const, at: bank })),
        ...([0, 1] as const).filter((end) => !kept.ends[end]).map((end) => ({ kind: 'end' as const, at: end })),
    ];
    if (!places.length) return undefined;

    const chosen = random.shuffle(places).slice(0, random.chance(0.35) ? 2 : 1);
    const box = { us: [0, length] as Vec2, vs: [-width / 2, width / 2] as Vec2 };
    const lobes: Field[] = [];
    for (const place of chosen) {
        const sign = place.at === 0 ? -1 : 1;
        if (place.kind === 'bank') {
            const radius = Math.min(width * random.range(0.32, 0.45), length / 3);
            const shrink = Math.min(radius * random.range(0.6, 1), box.vs[1] - box.vs[0] - 1.8);
            const along = random.pick([radius + 0.3, length / 2, length - radius - 0.3]);
            lobes.push(circle([along, sign * (width / 2 - radius)], radius));
            box.vs[place.at] -= sign * shrink;
        } else {
            const radius = Math.min(width / 2, length * random.range(0.25, 0.35));
            const shrink = Math.min(radius * random.range(0.5, 0.9), length * 0.3, box.us[1] - box.us[0] - 3);
            const across = random.range(-1, 1) * (width / 2 - radius);
            lobes.push(circle([place.at === 0 ? radius : length - radius, across], radius));
            box.us[place.at] -= sign * shrink;
        }
    }
    const corner = Math.min(random.range(0.3, 0.9), keptCorner(box.vs[1] - box.vs[0], stepsHalf));
    return { field: blend(1.4, roundedBox(box.us, box.vs, corner), ...lobes) };
};

/** One end of an hourglass: a round basin, or a squarer one whose far end stays straight where it must. */
type Basin = { field: Field; centre: Vec2; reach: number; across: number };

const basin = (
    random: SeededRandom,
    frame: PoolFrame,
    end: 0 | 1,
    reach: number,
    square: boolean,
    stepsHalf: number,
): Basin => {
    const { length, width } = frame;
    const across = (width / 2) * random.range(0.78, 1);
    const offset = random.range(-1, 1) * (width / 2 - across);
    if (!square) {
        const radius = Math.min(across, reach);
        const centre: Vec2 = [end === 0 ? radius : length - radius, offset];
        return { field: circle(centre, radius), centre, reach: radius, across: radius };
    }
    const us: Vec2 = end === 0 ? [0, reach * 2] : [length - reach * 2, length];
    const corner = Math.min(random.range(0.5, 1.2), keptCorner(across * 2, stepsHalf));
    const centre: Vec2 = [(us[0] + us[1]) / 2, offset];
    return { field: roundedBox(us, [offset - across, offset + across], corner), centre, reach, across };
};

/** Two basins joined at a narrow waist, an hourglass or a dumbbell. */
const waisted = (random: SeededRandom, frame: PoolFrame, kept: Kept, stepsHalf: number): FreeDraw | undefined => {
    const { length, width } = frame;
    if (length < 5.5 || length < width * 1.15 || kept.banks.some(Boolean)) return undefined;

    const gap = clamp(length * random.range(0.1, 0.3), 0.6, length - 4);
    const share = random.range(0.42, 0.58);
    const reaches: Vec2 = [((length - gap) * share) / 2, ((length - gap) * (1 - share)) / 2];
    const ends = ([0, 1] as const).map((end) =>
        basin(random, frame, end, reaches[end], kept.ends[end] || random.chance(0.4), stepsHalf),
    );
    const waist = clamp(width * random.range(0.14, 0.26), 0.6, Math.min(ends[0].across, ends[1].across) - 0.5);
    const channel = capsule(ends[0].centre, ends[1].centre, waist);
    return {
        field: blend(1.2, ends[0].field, ends[1].field, channel),
        waist: [ends[0].centre[0] + ends[0].reach * 0.5, ends[1].centre[0] - ends[1].reach * 0.5],
    };
};

/** A kidney: a rounded box with a round bite out of one side. */
const kidney = (random: SeededRandom, { length, width }: PoolFrame, kept: Kept, stepsHalf: number) => {
    if (length < 3.6 || width < 2.6) return undefined;

    const banks = ([0, 1] as const).filter((bank) => !kept.banks[bank]);
    if (!banks.length) return undefined;

    const bank = random.pick(banks);
    const sign = bank === 0 ? -1 : 1;
    const radius = length * random.range(0.26, 0.4);
    const bite = Math.min(radius * random.range(0.3, 0.55), width - 1.8);
    const corner = Math.min(width * random.range(0.3, 0.48), keptCorner(width, stepsHalf));
    const cut = circle([length * random.range(0.4, 0.6), sign * (width / 2 + radius - bite)], radius);
    return { field: carve(roundedBox([0, length], [-width / 2, width / 2], corner), cut, 1.2) };
};

export const freeFamilies = { roundEnds, bays, waisted, kidney } as const;

/** A free outline drawn and traced: the water's edge in the rect, and its columns in the pool's frame. */
export type FreeOutline = { water: Vec2[]; columns: Column[]; waist?: Vec2 };

/**
 * A pool of the family `kind` drawn over `frame`, keeping a straight edge where `kept` asks, its steps
 * `stepsHalf` either side of the middle of a kept end; `undefined` where the family does not fit.
 */
export const drawFreeOutline = (
    random: SeededRandom,
    frame: PoolFrame,
    kind: keyof typeof freeFamilies,
    kept: Kept,
    stepsHalf: number,
): FreeOutline | undefined => {
    const drawn: FreeDraw | undefined = freeFamilies[kind](random, frame, kept, stepsHalf);
    if (!drawn) return undefined;

    const columns = traceColumns(drawn.field, frame);
    if (columns.length < 3) return undefined;

    const water = outlineOf(columns).map(([u, v]) => frame.point(u, v));
    return { water, columns, ...(drawn.waist ? { waist: drawn.waist } : {}) };
};

/**
 * The way across the narrowest part of a waist, `width` wide, from deck to deck with `coping` round the
 * water: its two ends in the frame's `[u, v]`, or `undefined` where the deck either side is too narrow.
 */
export const bridgeAcross = (
    { columns, waist }: FreeOutline,
    frame: PoolFrame,
    { width, coping }: { width: number; coping: number },
): [Vec2, Vec2] | undefined => {
    if (!waist) return undefined;

    const inWaist = columns.filter(({ u }) => u >= waist[0] && u <= waist[1]);
    if (!inWaist.length) return undefined;

    const narrowest = inWaist.reduce((best, column) =>
        column.high - column.low < best.high - best.low ? column : best,
    );
    const under = columns.filter(({ u }) => Math.abs(u - narrowest.u) <= width / 2 + 0.15);
    const low = Math.min(...under.map((column) => column.low));
    const high = Math.max(...under.map((column) => column.high));
    const deck = frame.width / 2 + coping - 0.02;
    const landing = 0.45;
    if (low - coping - landing < -deck || high + coping + landing > deck) return undefined;

    const reach = landing + 0.25;
    return [
        [narrowest.u, Math.max(-deck, low - coping - reach)],
        [narrowest.u, Math.min(deck, high + coping + reach)],
    ];
};
