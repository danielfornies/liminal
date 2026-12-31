import type { ChunkContext } from '../../construction/ChunkContext';
import { endSides } from '../../construction/edgeFrame';
import { type RaisedOpening, raisedOpenings } from '../../construction/elements/levels';
import { addBulb } from '../../construction/elements/lighting';
import { addEdgeGuard } from '../../construction/elements/organic';
import { addWires } from '../../construction/props/outdoorProps';
import { clamp, lerp } from '../../shared/math';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { oppositeSide, type Side } from '../../types/world';
import { solidForms, stairLookFor } from '../stairLooks';
import { worldConfig } from '../worldConfig';
import { backOfBlock, bladeSign } from './alley';
import type { Archetype } from './archetype';
import { buildTerraces, raisedOpeningWithin } from './levels';
import { twinsIn } from './recipes';
import { buildFlight, type FlightGround, flightReach, headDepth, layFlight, structure } from './straightFlight';

/** How wide the lane may be, the widest first. */
const laneWidths = [3.8, 3.2] as const;

/** How deep a house beside the steps may be where the room will not have a whole block there, the deepest first. */
const houseDepths = [4.6, 3.6, 2.6] as const;

/** One side of the lane: the wall it has behind it, its house beside the steps and beside their head, and how far off the wall it faces them. */
type Flank = { side: Side; beside: Rect; behind: Rect; depth: number; isDetached: boolean };

/** The house on either side of the lane, up to the edge of the steps, as deep as the room leaves the ground free for it. */
const flanksOf = (context: ChunkContext, { side }: RaisedOpening, ground: FlightGround): Flank[] => {
    const { size } = context;
    const { frame, middle, width, along, run } = ground;
    const sides = endSides[side];
    return ([0, 1] as const).flatMap((end) => {
        const towards = end ? 1 : -1;
        const cheek = middle + towards * (width / 2 + 0.04);
        const inset = end ? size - cheek : cheek;
        const candidates = [inset, ...houseDepths.filter((deep) => deep < inset - 1.5)].map((deep): Flank => {
            const back = cheek + towards * deep;
            const between = (from: number): Vec2 => (end ? [from, back] : [back, from]);
            return {
                side: sides[end],
                beside: frame.rect(between(cheek), [headDepth, headDepth + run]),
                behind: frame.rect(between(along[end]), [-0.1, headDepth]),
                depth: inset - worldConfig.wallHalfThickness,
                isDetached: deep < inset,
            };
        });
        const free = candidates.find(({ beside }) => context.placement.isFree(beside, structure));
        return free ? [free] : [];
    });
};

/** Where a flank runs along the wall behind it. */
const spanOf = (side: Side, { x0, z0, x1, z1 }: Rect): Vec2 => (side === 'n' || side === 's' ? [x0, x1] : [z0, z1]);

/** Builds a house of the lane up to its roof, the windows of its back looking out over the steps, and the other way where it stands free. */
const buildFlank = (context: ChunkContext, { side, beside, behind, depth, isDetached }: Flank): void => {
    const { mesh, ceilingHeight, size } = context;
    const { wallUpper } = context.info.zone.materials;
    const reachesBack = behind.x1 - behind.x0 > 1 && behind.z1 - behind.z0 > 1;
    for (const rect of reachesBack && context.placement.isFree(behind, structure) ? [beside, behind] : [beside]) {
        mesh.box(wallUpper, [rect.x0, 0, rect.z0], [rect.x1, ceilingHeight, rect.z1], ['bottom']);
        context.addBoxCollider(rect);
        context.placement.reserve(rect);
    }
    const span = spanOf(side, beside);
    backOfBlock(context, { side, depth }, span);
    if (!isDetached) return;

    const [near, far] = side === 'w' || side === 'e' ? [beside.x0, beside.x1] : [beside.z0, beside.z1];
    const off = side === 'w' || side === 'n' ? size - near : far;
    backOfBlock(context, { side: oppositeSide[side], depth: off - worldConfig.wallHalfThickness }, span);
};

/** A lamp on a wire across the lane, `height` up, over the middle of the steps `depth` from their head's wall. */
const lampOver = (
    context: ChunkContext,
    { frame, middle, width }: FlightGround,
    depth: number,
    height: number,
): void => {
    const over = (along: number, y: number): Vec3 => {
        const [x, z] = frame.point(along, depth);
        return [x, y, z];
    };
    addWires(context, [over(middle - width / 2, height)], [over(middle + width / 2, height)], 0.3);
    addBulb(context, over(middle, height - 0.35), {
        material: 'workLamp',
        candela: 20,
        state: 'lit',
        cableTop: height - 0.1,
    });
};

/** Signs one over another up the lane, all alike, as over a stair of bars in a city that never shuts. */
const signsUpTheLane = (
    context: ChunkContext,
    { side, beside, depth }: Flank,
    climbs: (along: number) => number,
): void => {
    const [from, to] = spanOf(side, beside);
    const alike = twinsIn(context);
    for (const share of [0.2, 0.5, 0.8]) {
        const along = lerp(from, to, share);
        alike(() => bladeSign(context, side, along, depth, climbs(along)));
    }
};

/**
 * A steep lane of steps between the backs of two houses, straight up from the floor to a street a storey higher, an iron rail
 * down the middle of it and a lamp on a wire at its foot and at its head. In the blocks of the city it is hung with signs.
 */
const stepLane: Archetype = {
    zone: 'alley',
    label: 'Lane of steps',
    weight: 0,
    connector: 2.2,
    takesStairs: false,
    build: (context) => {
        const opening = raisedOpeningWithin(context, flightReach);
        const isOnly = raisedOpenings(context).length === 1;
        const ground = opening && isOnly ? layFlight(context, opening, laneWidths) : undefined;
        const flanks = opening && ground ? flanksOf(context, opening, ground) : [];
        if (!opening || !ground || !flanks.length) {
            buildTerraces(context);
            return;
        }
        const { level } = opening;
        const { frame, middle, run } = ground;
        context.raiseCeiling(level + 5.6);
        const look = stairLookFor(context, { allowed: solidForms });
        buildFlight(context, opening, ground, { stone: 'concrete', look });
        for (const flank of flanks) buildFlank(context, flank);
        const [head, foot] = [headDepth + 0.2, headDepth + run - 0.3].map((depth) => frame.point(middle, depth));
        addEdgeGuard(context, head, foot, [level, level * (0.3 / run)], { style: 'railing', material: 'metalDark' });
        lampOver(context, ground, headDepth * 0.6, level + 3.4);
        lampOver(context, ground, headDepth + run * 0.8, level * 0.2 + 3.8);
        if (context.info.record.zone !== 'megablock') return;

        const isFromFar = opening.side === 's' || opening.side === 'e';
        const climbs = (along: number): number => {
            const depth = isFromFar ? context.size - along : along;
            return level * clamp(1 - (depth - headDepth) / run, 0, 1);
        };
        signsUpTheLane(context, flanks[0], climbs);
    },
};

export const stepLaneArchetypes = { stepLane } satisfies Record<string, Archetype>;
