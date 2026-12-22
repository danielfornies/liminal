import type { ChunkContext } from '../../construction/ChunkContext';
import {
    addDancer,
    addWatcher,
    dancingPoses,
    hystericalStyles,
    watchingPoses,
} from '../../construction/props/clubProps';
import {
    type FigureCrowd,
    type FigurePose,
    type FigureStyle,
    figureFootprint,
    figureHeightOf,
} from '../../construction/props/figures';
import { addFusedBodies, type FusedForm, fusedFootprint, fusedHeight } from '../../construction/props/fusedBodies';
import { rectAround, rectCenter } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { chunkStrangeness, frayingOf } from '../strangeness';
import { claimSpot, scatterIn } from './cityRecipes';
import type { Trail } from './recipes';

/**
 * The club's crowds: dancers scattered over a floor, bodies run together, and people pressed up against the
 * only way through, watching whoever comes down it.
 */

/**
 * How far the club's crowd has lost itself, from a quarter where the world is plausible to all the way where
 * it frays most: how many of its dancers are cast strange, and how many have run together.
 */
export const hysteriaOf = (context: ChunkContext): number =>
    0.25 + 0.75 * frayingOf(chunkStrangeness(context.info.worldSeed, context.info.coordinates));

/**
 * The style a dancer in `pose` is cast in: now and then, as often as `strange` says, one of the dream's,
 * so long as it stands under the ceiling.
 */
export const dancerStyle = (context: ChunkContext, pose: FigurePose, strange: number): FigureStyle | undefined => {
    if (!context.random.chance(strange)) return undefined;

    const style = context.random.pick(hystericalStyles);
    return figureHeightOf(pose, style) < context.headroom - 0.15 ? style : undefined;
};

/** The heading on the floor plane, in radians, from `from` towards `to` (0 along +z, π/2 along +x). */
export const headingTo = (from: Vec2, to: Vec2): number => Math.atan2(to[0] - from[0], to[1] - from[1]);

/**
 * A scatter of dancers in `area`, each caught in one of the floor's few moves and turned any way: towards
 * `focus` now and then, as a crowd faces the stage. As often as `strange` says (by default, as the place's
 * hysteria has it), one is cast in a style of the dream's. A share of them, `watching`, stand and watch the
 * room instead, their faces to its middle.
 */
export const dancersIn = (
    context: ChunkContext,
    area: Rect,
    count: number,
    {
        focus,
        elevation,
        crowd,
        strange = hysteriaOf(context) * 0.3,
        watching = 0,
    }: { focus?: Vec2; elevation?: number; crowd?: FigureCrowd; strange?: number; watching?: number } = {},
): number =>
    scatterIn(
        context,
        area,
        count,
        0.45,
        (position) => {
            const { random } = context;
            if (random.chance(watching)) {
                const yaw = headingTo(position, rectCenter(area)) + random.range(-0.5, 0.5);
                const placement = { position, turns: 0, pose: { yaw }, elevation } as const;
                addWatcher(context, placement, random.pick(watchingPoses), crowd);
                return;
            }
            const yaw =
                focus && random.chance(0.65)
                    ? headingTo(position, focus) + random.range(-0.5, 0.5)
                    : random.range(0, Math.PI * 2);
            const pose = random.pick(dancingPoses);
            addDancer(
                context,
                { position, turns: 0, pose: { yaw }, ...(elevation === undefined ? {} : { elevation }) },
                pose,
                { crowd, style: dancerStyle(context, pose, strange) },
            );
        },
        count * 9,
    );

/**
 * Dancers run together into one of `forms` in `area`, as many as `count`, each where it fits under the
 * ceiling, turned any way or towards `focus`. Most are cast in pale wax, so they stand out of the black crowd.
 */
export const fusedIn = (
    context: ChunkContext,
    area: Rect,
    count: number,
    forms: readonly FusedForm[],
    focus?: Vec2,
): number => {
    const { random } = context;
    let placed = 0;
    for (let attempt = 0; attempt < count * 8 && placed < count; attempt++) {
        const form = random.pick(forms);
        if (fusedHeight[form] > context.headroom - 0.2) continue;

        const half = Math.max(...fusedFootprint[form]);
        const position: Vec2 = [
            random.range(area.x0 + half, area.x1 - half),
            random.range(area.z0 + half, area.z1 - half),
        ];
        if (!context.clearOfStairs(rectAround(position, half)) || !claimSpot(context, position, half)) continue;

        const yaw = focus ? headingTo(position, focus) : random.range(0, Math.PI * 2);
        const material = random.chance(0.7) ? 'clubWax' : 'clubStatue';
        addFusedBodies(context, { position, turns: 0, pose: { yaw } }, form, material);
        placed++;
    }
    return placed;
};

/**
 * Three or so of the crowd in `area` run together into one, as often as the place's hysteria says, turned
 * towards `focus`: set down before the rest are pressed in round it.
 */
export const perhapsFused = (context: ChunkContext, area: Rect, focus?: Vec2): number =>
    fusedIn(context, area, context.random.chance(hysteriaOf(context)) ? 1 : 0, ['knot', 'chain', 'siamese'], focus);

/**
 * Banks of the crowd in `area`, each two rows deep and pressed together, turned to face `focus` give or
 * take: from behind they are a sea of raised arms, and only close to do they turn out to be one body.
 */
export const throngsIn = (context: ChunkContext, area: Rect, count: number, focus: Vec2): number =>
    scatterIn(
        context,
        area,
        count,
        fusedFootprint.throng[0],
        (position) =>
            addFusedBodies(
                context,
                {
                    position,
                    turns: 0,
                    pose: { yaw: headingTo(position, focus) + context.random.range(-0.25, 0.25) },
                },
                'throng',
                'clubStatue',
            ),
        count * 8,
    );

/** How far apart people stand in a crush, their shoulders all but touching. */
const shoulderToShoulder = 0.64;

/** The room a body needs beside the middle of a lane: its own half-width and hardly a hand more. */
const squeeze = 0.47;

/** How far from the middle of a lane someone in `pose` must stand to leave a body room to pass. */
const berthOf = (pose: FigurePose): number =>
    squeeze + Math.max(...figureFootprint(pose).map(([x, z, radius]) => Math.hypot(x, z) + radius));

/** The ways through a crowd, and a round clearing in it, if it has one. */
export type Lanes = { trails: readonly Trail[]; clearing?: { centre: Vec2; radius: number } };

/** How far `position` lies from the edge of the nearest way or clearing, and the point of it that is nearest. */
const nearestWay = ([x, z]: Vec2, { trails, clearing }: Lanes): { distance: number; point: Vec2 } => {
    let nearest = { distance: Number.POSITIVE_INFINITY, point: [x, z] as Vec2 };
    const offer = (distance: number, point: Vec2) => {
        if (distance < nearest.distance) nearest = { distance, point };
    };
    for (const { points } of trails) for (const point of points) offer(Math.hypot(point[0] - x, point[1] - z), point);
    if (clearing) {
        const out = Math.hypot(clearing.centre[0] - x, clearing.centre[1] - z);
        offer(Math.max(0, out - clearing.radius), clearing.centre);
    }
    return nearest;
};

export type Press = {
    /** The most people, and how many of them stand at the front, sculpted finer. */
    most: number;
    front: number;
    /** The share of the front row that has turned to watch whoever passes; the rest dance on, their backs to it. */
    watching: number;
    /** Where those not watching look; anywhere, left out. */
    focus?: Vec2;
    /** Metres more than a body's width left between the way and the crowd, as for a rope. */
    berth?: number;
    strange?: number;
};

type Spot = { position: Vec2; distance: number; point: Vec2 };

/** Places to stand all over `area`, a shoulder apart in staggered rows, those nearest `lanes` first. */
const spotsAlong = ({ random }: ChunkContext, area: Rect, lanes: Lanes): Spot[] => {
    const spots: Spot[] = [];
    const rowDepth = shoulderToShoulder * 0.87;
    for (let row = 0, z = area.z0; z <= area.z1; row++, z += rowDepth)
        for (let x = area.x0 + (row % 2) * (shoulderToShoulder / 2); x <= area.x1; x += shoulderToShoulder) {
            const position: Vec2 = [x + random.range(-0.07, 0.07), z + random.range(-0.07, 0.07)];
            spots.push({ position, ...nearestWay(position, lanes) });
        }
    return spots.sort((a, b) => a.distance - b.distance);
};

/** How far someone near a way steps up to it, so the front row stands in one line along its edge. */
const stepsUp = 0.4;

/** Where someone at `spot` stands who keeps `berth` from the way: right up to it from nearby; nowhere, in it. */
const standingAt = ({ position, distance, point }: Spot, berth: number, lanes: Lanes): Vec2 | undefined => {
    if (distance < berth) return undefined;
    if (distance > berth + stepsUp) return position;

    const away = Math.hypot(position[0] - point[0], position[1] - point[1]);
    const share = (distance - berth) / away;
    const closer: Vec2 = [
        position[0] + (point[0] - position[0]) * share,
        position[1] + (point[1] - position[1]) * share,
    ];
    // Where ways meet, a step towards one may be a step into another.
    return nearestWay(closer, lanes).distance < berth - 0.03 ? position : closer;
};

/** Takes the floor someone stands on at `position` in a press, true if it was free. */
const claimStanding = (context: ChunkContext, position: Vec2): boolean => {
    const footprint = rectAround(position, 0.2);
    return (
        context.clearOfStairs(footprint) &&
        context.placement.claim(footprint, { borderMargin: 0.2, ignoreOpenEdges: true })
    );
};

/**
 * Presses a crowd into `area`, shoulder to shoulder, right up against `lanes`, so whoever goes through brushes
 * past them all. It fills outwards from the ways, the nearest first and only as deep as can be seen, and those
 * behind the front row are sculpted coarsely: that is what lets three times as many people into a room.
 */
export const pressIn = (
    context: ChunkContext,
    area: Rect,
    lanes: Lanes,
    { most, front, watching, focus, berth = 0, strange = 0 }: Press,
): void => {
    const { random } = context;
    let placed = 0;
    for (const spot of spotsAlong(context, area, lanes)) {
        if (placed >= most) break;

        const atFront = placed < front;
        const watcher = random.chance(atFront ? watching : watching * 0.5) ? random.pick(watchingPoses) : undefined;
        const pose = watcher ?? random.pick(dancingPoses);
        const position = standingAt(spot, berthOf(pose) + berth, lanes);
        if (!position || !claimStanding(context, position)) continue;

        const toward = watcher ? spot.point : focus;
        const yaw = toward ? headingTo(position, toward) + random.range(-0.25, 0.25) : random.range(0, Math.PI * 2);
        const placement = { position, turns: 0, pose: { yaw } } as const;
        const crowd = atFront ? 'packed' : 'behind';
        if (watcher) addWatcher(context, placement, watcher, crowd);
        else addDancer(context, placement, pose, { crowd, style: dancerStyle(context, pose, strange) });
        placed++;
    }
    // Nothing strange may stop a way this narrow.
    for (const { points } of lanes.trails)
        for (const point of points) context.placement.reserve(rectAround(point, squeeze));
};
