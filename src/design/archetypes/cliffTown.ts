import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { archHead } from '../../construction/elements/facadeSite';
import { archBandOutline } from '../../construction/elements/ruins';
import { hangCurtain, layVineRoof, type RoofRib } from '../../construction/elements/vines';
import {
    addBalcony,
    addDoorIrons,
    addOpening,
    addShutters,
    fillOutline,
    type Opening,
} from '../../construction/props/cliffHouse';
import { addClayPot, addDishLamp, addPottedOlive } from '../../construction/props/conventProps';
import { addWashingLine } from '../../construction/props/streetProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import { rectAround, rectContains, rectCorners, subtractRects } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { type Ground, layOver, type SeaFrame, seaFrame } from './arrivalGround';

/**
 * The town behind the convent's cliff. One lane runs through every room of it out to the sea and another across that, both at the
 * same place in each, so that the lanes go on from room to room; the rest is houses, wall to wall. Now and then a house goes
 * over the lane, and the way goes under it.
 */

/** The lanes, in metres: half their width, where the one to the sea lies across a room and the other along it, and how much less a front may leave. */
const lanes = { half: 1.35, side: 1.15, middle: 8, jut: 0.32 } as const;

const storey = 3;

const plasters = { conventWhite: 7, conventPlaster: 2.2, conventOchre: 1.6, houseRose: 0.7 } as const satisfies Partial<
    Record<MaterialKey, number>
>;

const rectOf = (one: Vec2, other: Vec2): Rect => ({
    x0: Math.min(one[0], other[0]),
    z0: Math.min(one[1], other[1]),
    x1: Math.max(one[0], other[0]),
    z1: Math.max(one[1], other[1]),
});

/** Which way a side of a rect faces, and where the middle of it is. */
const facings = {
    n: { yaw: Math.PI, at: ({ x0, x1, z0 }: Rect): Vec2 => [(x0 + x1) / 2, z0], wide: ({ x0, x1 }: Rect) => x1 - x0 },
    s: { yaw: 0, at: ({ x0, x1, z1 }: Rect): Vec2 => [(x0 + x1) / 2, z1], wide: ({ x0, x1 }: Rect) => x1 - x0 },
    w: {
        yaw: -Math.PI / 2,
        at: ({ x0, z0, z1 }: Rect): Vec2 => [x0, (z0 + z1) / 2],
        wide: ({ z0, z1 }: Rect) => z1 - z0,
    },
    e: {
        yaw: Math.PI / 2,
        at: ({ x1, z0, z1 }: Rect): Vec2 => [x1, (z0 + z1) / 2],
        wide: ({ z0, z1 }: Rect) => z1 - z0,
    },
} as const satisfies Record<Side, { yaw: number; at: (rect: Rect) => Vec2; wide: (rect: Rect) => number }>;

type House = { rect: Rect; storeys: number; plaster: MaterialKey };

/** What a front of a house has on a lane: its door and a lamp by it, and windows over that, some with shutters and one with a balcony. */
const dressFront = (context: ChunkContext, { rect, storeys }: House, side: Side, hasDoor: boolean): void => {
    const { yaw, at, wide } = facings[side];
    const { random } = context;
    const long = wide(rect);
    if (long < 1.7) return;

    const position = at(rect);
    context.withFrame({ position, turns: 0, decay: 'whole', pose: { yaw } }, () => {
        const { mesh } = context;
        const columns = Math.max(1, Math.floor(long / 2.1));
        const middleOf = (column: number) => (column - (columns - 1) / 2) * (long / columns);
        const door = hasDoor ? random.integer(0, columns - 1) : -1;
        for (let column = 0; column < columns; column++) {
            const middle = middleOf(column) + random.range(-0.12, 0.12);
            if (column === door) {
                const paint = random.pick(['doorTeal', 'doorTeal', 'walnut'] as const);
                const opening: Opening = { middle, wide: 1, bottom: 0, springing: 1.75, filling: paint };
                addOpening(context, 0, opening);
                addDoorIrons(context, paint, opening);
                mesh.box('conventStone', [middle - 0.68, -0.4, 0], [middle + 0.68, 0.07, 0.3]);
                if (random.chance(0.6)) addDishLamp(context, { position: [middle + 0.85, 0], turns: 0 }, 2.35);
                addClayPot(
                    context,
                    { position: [middle - 0.82, 0.2], turns: 0 },
                    { leaves: random.pick(['bougainvillea', 'leaf'] as const), size: 0.17 },
                );
            } else if (random.chance(0.45))
                addOpening(context, 0, { middle, wide: 0.6, bottom: 1.25, springing: 1.75, filling: 'inkBlack' });
            for (let floor = 1; floor < storeys; floor++) {
                if (random.chance(0.16)) continue;

                const up = floor * storey;
                const opening: Opening = {
                    middle,
                    wide: random.range(0.72, 0.86),
                    bottom: up + 0.75,
                    springing: up + 1.75,
                    filling: random.chance(0.08) ? 'litWindow' : 'inkBlack',
                };
                const hasBalcony = random.chance(0.22) && long > 2.2;
                addOpening(context, 0, hasBalcony ? { ...opening, bottom: up + 0.12 } : opening);
                if (hasBalcony)
                    mesh.withFrame({ position: [middle, 0], turns: 0 }, () => addBalcony(context, 0.95, up + 0.06), 0);
                else if (random.chance(0.6)) addShutters(context, 0, opening);
            }
        }
        if (random.chance(0.3))
            hangCurtain(context, random.pick(['bougainvillea', 'bougainvillea', 'flowering'] as const), {
                from: [random.range(-long * 0.4, long * 0.4), storeys * storey + random.range(0.1, 0.4), 0.05],
                facing: [0, 1],
                wide: random.range(1, 2),
                long: random.range(2, storeys * storey * 0.75),
            });
    });
};

/** A house: a block of thick plaster with its corners worn round, a parapet, and on its roof a vault, a pergola or nothing. */
const raiseHouse = (context: ChunkContext, { rect, storeys, plaster }: House): void => {
    const { mesh, random } = context;
    const ground = Math.min(...rectCorners(rect).map((corner) => context.groundHeight(corner)));
    const base = context.groundHeight([(rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2]);
    const top = base + storeys * storey + 0.3;
    mesh.roundedBox(plaster, [rect.x0, ground - 0.8, rect.z0], [rect.x1, top, rect.z1], 0.1);
    context.addBoxCollider(rect, { top: top + 2 });
    context.placement.reserve(rect);
    context.outOfReach(() => {
        const [wide, deep] = [rect.x1 - rect.x0, rect.z1 - rect.z0];
        for (const [low, high] of [
            [
                [rect.x0, rect.z0],
                [rect.x1, rect.z0 + 0.2],
            ],
            [
                [rect.x0, rect.z1 - 0.2],
                [rect.x1, rect.z1],
            ],
            [
                [rect.x0, rect.z0],
                [rect.x0 + 0.2, rect.z1],
            ],
            [
                [rect.x1 - 0.2, rect.z0],
                [rect.x1, rect.z1],
            ],
        ])
            mesh.roundedBox(plaster, [low[0], top - 0.05, low[1]], [high[0], top + 0.45, high[1]], 0.05);
        const crown = random.weighted({
            vault: wide > 2.4 && deep > 2.4 ? 2 : 0,
            pergola: wide > 2.6 && deep > 2.6 ? 1.4 : 0,
            chimney: 1.6,
        });
        const [x, z] = [(rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2];
        if (crown === 'vault')
            mesh.withFrame(
                { position: [x, z], turns: random.chance(0.5) ? 1 : 0 },
                () =>
                    fillOutline(
                        context,
                        plaster,
                        [[-1, 0], ...archHead('round', [-1, 1], 1.1, 14), [1, 0]],
                        [-1.05, 1.05],
                    ),
                top,
            );
        else if (crown === 'pergola') {
            const ribs = [-1, 0, 1].map(
                (step): RoofRib => [
                    [x + step, top + 2.1, z - 1.1],
                    [x + step, top + 2.05, z + 1.1],
                ],
            );
            for (const [near, far] of ribs) {
                mesh.taperedTube('chestnutPole', near, far, [0.045, 0.04], 6);
                for (const [px, py, pz] of [near, far])
                    mesh.taperedTube('chestnutPole', [px, top, pz], [px, py, pz], [0.05, 0.04], 6);
            }
            layVineRoof(context, 'flowering', ribs, { hangs: 0.6 });
        } else mesh.box(plaster, [x + wide * 0.2, top, z - 0.22], [x + wide * 0.2 + 0.42, top + 1.15, z + 0.22]);
    });
};

/** A house that goes over the lane from one side to the other, `deep` metres of it, and the round arch the way goes under it by. */
const bridgeLane = (
    context: ChunkContext,
    { point }: SeaFrame,
    { along, deep, storeys, plaster }: { along: number; deep: number; storeys: number; plaster: MaterialKey },
    yaw: number,
): void => {
    const reach = lanes.half + 0.5;
    const at = point(along, lanes.middle);
    const springing = 2.15;
    const top = storeys * storey + 0.6;
    context.withFrame(
        { position: at, turns: 0, decay: 'whole', pose: { yaw }, elevation: context.groundHeight(at) },
        () => {
            const inner = lanes.half - 0.12;
            const head = archHead('round', [-inner, inner], springing, 18);
            fillOutline(
                context,
                plaster,
                [[-reach, -0.5], [-inner, -0.5], ...head, [inner, -0.5], [reach, -0.5], [reach, top], [-reach, top]],
                [-deep / 2, deep / 2],
            );
            for (const side of [0, Math.PI])
                context.mesh.withFrame(
                    { position: [0, 0], turns: 0, pose: { yaw: side } },
                    () => {
                        const opening: Opening = {
                            middle: 0,
                            wide: 0.8,
                            bottom: storey + 1.05,
                            springing: storey + 1.95,
                            filling: 'inkBlack',
                        };
                        addOpening(context, deep / 2, opening);
                        addShutters(context, deep / 2, opening);
                    },
                    0,
                );
            for (const side of [-1, 1])
                context.addBoxCollider({
                    x0: Math.min(side * inner, side * reach),
                    z0: -deep / 2,
                    x1: Math.max(side * inner, side * reach),
                    z1: deep / 2,
                });
        },
    );
};

/** A thin arch thrown from one house to the one across the lane, to keep them apart. */
const propLane = (context: ChunkContext, { point }: SeaFrame, along: number, yaw: number, high: number): void => {
    const at = point(along, lanes.middle);
    context.withFrame(
        {
            position: at,
            turns: 0,
            decay: 'whole',
            pose: { yaw: yaw + Math.PI / 2 },
            elevation: context.groundHeight(at),
        },
        () =>
            context.mesh.extrudeSide('conventWhite', archBandOutline(lanes.half * 2 + 0.3, high, 0.34), [-0.19, 0.19]),
    );
};

/** The ways that must stay open to where another place comes in by a side of the room, from there to the nearer lane. */
const waysIn = (context: ChunkContext): Rect[] => {
    const { info, size } = context;
    return sides.flatMap((side): Rect[] => {
        const span = openSpanOf(info.edges[side].shape);
        if (!span || info.edges[side].shape.kind === 'open') return [];

        const middle = (span[0] + span[1]) / 2;
        const half = Math.min(1.5, Math.max(1.05, (span[1] - span[0]) / 2));
        if (Math.abs(middle - lanes.middle) < 0.4) return [];

        const [low, high] = side === 'n' || side === 'w' ? [0, lanes.middle] : [lanes.middle, size];
        return [
            side === 'n' || side === 's'
                ? { x0: middle - half, x1: middle + half, z0: low, z1: high }
                : { z0: middle - half, z1: middle + half, x0: low, x1: high },
        ];
    });
};

/** Lays the town over as much of a room as is free for it. */
export const layTown = (ground: Ground): void => {
    const { context, isFree } = ground;
    const { random, size } = context;
    const frame = seaFrame(context);
    const { point, yaw } = frame;
    const open = waysIn(context);
    // No grass comes up through the lanes.
    if (isFree([size / 2, size / 2], 0) && context.info.record.zone !== 'sea')
        context.keptClear.push({ x0: 0, z0: 0, x1: size, z1: size });

    /** Whether a point of the room is on a lane, or on a way in to one. */
    const isLane = (at: Vec2): boolean => {
        const { along, across } = frame.placeOf(at);
        return Math.abs(across - lanes.middle) < lanes.half || Math.abs(along - lanes.middle) < lanes.side;
    };
    const houses: House[] = [];
    const spans = (half: number): [Vec2, Vec2] => [
        [0, lanes.middle - half],
        [lanes.middle + half, size],
    ];
    for (const [alongFrom, alongTo] of spans(lanes.side))
        for (const [acrossFrom, acrossTo] of spans(lanes.half)) {
            const cut = lerp(alongFrom, alongTo, random.range(0.4, 0.6));
            for (const [from, to] of [
                [alongFrom, cut],
                [cut, alongTo],
            ]) {
                // A front stands a little back from the lane or right on it.
                const back = random.range(0, lanes.jut);
                const [near, far] = acrossFrom === 0 ? [0, acrossTo - back] : [acrossFrom + back, size];
                const whole = rectOf(point(from, near), point(to, far));
                for (const rect of subtractRects(whole, open)) {
                    if (rect.x1 - rect.x0 < 1.5 || rect.z1 - rect.z0 < 1.5) continue;

                    const fitted = fitTo(rect, isFree);
                    if (fitted)
                        houses.push({
                            rect: fitted,
                            storeys: random.pick([2, 2, 2, 3, 3, 3, 4]),
                            plaster: random.weighted(plasters),
                        });
                }
            }
        }
    layOver(ground, 'conventPaving', () => 1, {
        lift: 0.035,
        isHidden: (at) => houses.some(({ rect }) => rectContains(rect, at)),
    });
    for (const house of houses) {
        raiseHouse(context, house);
        for (const side of sides) {
            const { at, wide } = facings[side];
            const middle = at(house.rect);
            const out: Vec2 = { n: [0, -0.6], s: [0, 0.6], w: [-0.6, 0], e: [0.6, 0] }[side] as Vec2;
            const before: Vec2 = [middle[0] + out[0], middle[1] + out[1]];
            const isShut =
                before.some((each) => each < 0 || each > size) ||
                houses.some(
                    ({ rect }) =>
                        rect !== house.rect &&
                        before[0] > rect.x0 &&
                        before[0] < rect.x1 &&
                        before[1] > rect.z0 &&
                        before[1] < rect.z1,
                );
            if (isShut || wide(house.rect) < 1.7) continue;

            dressFront(context, house, side, isLane(before) || !isFree(before, 1));
        }
    }

    // Where the lane to the sea goes under a house, or between two arches that hold the houses apart.
    const hasHouseBy = (along: number) =>
        [-1, 1].every((side) => {
            const at = point(along, lanes.middle + side * (lanes.half + 0.7));
            return houses.some(({ rect }) => at[0] > rect.x0 && at[0] < rect.x1 && at[1] > rect.z0 && at[1] < rect.z1);
        });
    let bridged: number | undefined;
    for (const along of random.shuffle([2.4, 4.6, 11.4, 13.4])) {
        const deep = random.range(2, 2.9);
        const isHoused = [-deep / 2, 0, deep / 2].every((by) => hasHouseBy(along + by));
        if (bridged !== undefined || !isHoused || !random.chance(0.85)) continue;

        bridged = along;
        bridgeLane(context, frame, { along, deep, storeys: 2, plaster: 'conventWhite' }, yaw);
    }
    for (const along of [1.2, 5.6, 10.4, 14.8]) {
        if (!hasHouseBy(along) || (bridged !== undefined && Math.abs(along - bridged) < 2.2)) continue;

        const kind = random.weighted({ arch: 2, washing: 2, vine: 1.6, none: 1.4 });
        const [near, far] = [point(along, lanes.middle - lanes.half), point(along, lanes.middle + lanes.half)];
        const floor = context.groundHeight(point(along, lanes.middle));
        if (kind === 'arch') propLane(context, frame, along, yaw, random.range(2.7, 3.3));
        else if (kind === 'washing')
            context.outOfReach(() => addWashingLine(context, near, far, floor + random.range(3.9, 5)));
        else if (kind === 'vine') {
            const ribs = [-1.1, 0, 1.1].map((by): RoofRib => {
                const [a, b] = [
                    point(along + by, lanes.middle - lanes.half),
                    point(along + by, lanes.middle + lanes.half),
                ];
                return [
                    [a[0], floor + 2.9, a[1]],
                    [b[0], floor + 2.9, b[1]],
                ];
            });
            context.outOfReach(() => {
                for (const [one, other] of ribs) context.mesh.taperedTube('chestnutPole', one, other, [0.045, 0.04], 6);
            });
            layVineRoof(context, random.pick(['bougainvillea', 'vine', 'flowering'] as const), ribs, {
                hangs: 0.8,
                perMeter: 26,
            });
        }
    }
    // Where the two lanes cross there is room for a tree in a tub.
    const corner = point(lanes.middle + lanes.side - 0.1, lanes.middle + lanes.half - 0.1);
    if (
        isFree(corner, 0.5) &&
        random.chance(0.6) &&
        context.placement.claim(rectAround(corner, 0.4), { borderMargin: 0, ignoreWays: true })
    )
        addPottedOlive(context, { position: corner, turns: 0 }, 2.2);
};

/** As much of a rect as is free, cut back a little at a time from whichever side is not. Undefined where hardly any is. */
const fitTo = (rect: Rect, isFree: Ground['isFree']): Rect | undefined => {
    const fitted = { ...rect };
    for (let step = 0; step < 60; step++) {
        if (fitted.x1 - fitted.x0 < 2 || fitted.z1 - fitted.z0 < 2) return undefined;

        const shut = rectCorners(fitted).filter((corner) => !isFree(corner, 0.1));
        if (!shut.length) return fitted;

        const sideOf = (axis: 0 | 1, at: number) => shut.filter((corner) => Math.abs(corner[axis] - at) < 1e-6).length;
        const most = (
            [
                ['x0', sideOf(0, fitted.x0), 0.3],
                ['x1', sideOf(0, fitted.x1), -0.3],
                ['z0', sideOf(1, fitted.z0), 0.3],
                ['z1', sideOf(1, fitted.z1), -0.3],
            ] as const
        ).reduce((best, each) => (each[1] > best[1] ? each : best));
        fitted[most[0]] += most[2];
    }
    return undefined;
};
