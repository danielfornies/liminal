import type { ChunkContext } from '../../construction/ChunkContext';
import { addFallenLog, addTree, type TreeKind } from '../../construction/props/forestProps';
import type { PropDecay } from '../../construction/sculpt/propDecay';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { wingRandom } from '../moods';
import { type AxisFrame, askew, blightOf, standsBare } from './recipes';

/**
 * A free spot with `radius` clear round it, away from the chunk's border, or nothing: it is claimed.
 * `margin` keeps it that far from the edges.
 */
export const freeSpot = (context: ChunkContext, radius: number, margin = 3): Vec2 | null => {
    const { random, size } = context;
    for (let attempt = 0; attempt < 10; attempt++) {
        const position: Vec2 = [random.range(margin, size - margin), random.range(margin, size - margin)];
        if (context.placement.claim(rectAround(position, radius))) return position;
    }
    return null;
};

/**
 * A worn lane of gravel straight across the chunk at `across` along `frame`, kept clear of anything placed
 * later, with its ground levelled.
 */
export const gravelLane = (context: ChunkContext, frame: AxisFrame, across: number, halfWidth = 0.7): void => {
    const { size } = context;
    const lane = frame.rect([0, size], [across - halfWidth, across + halfWidth]);
    context.flatten(lane);
    context.mesh.level('gravel', frame.rect([1.6, size - 1.6], [across - halfWidth, across + halfWidth]), 0.012);
    context.placement.reserve({ x0: lane.x0 - 0.3, z0: lane.z0 - 0.3, x1: lane.x1 + 0.3, z1: lane.z1 + 0.3 });
};

/** What a room plants: how many tries, the odds of each kind of tree, how tall they grow and the room round each. */
type Planting = { attempts: number; kinds: Partial<Record<TreeKind, number>>; height: Vec2; spacing: number };

/** How thick a trunk of `kind` grows, in metres. */
const girthOf = (kind: TreeKind, context: ChunkContext): number => {
    const { random } = context;
    switch (kind) {
        case 'broadleaf':
        case 'autumn':
            return random.range(0.2, 0.42);
        case 'conifer':
            return random.range(0.14, 0.26);
        case 'birch':
        case 'aspen':
            return random.range(0.09, 0.17);
        case 'willow':
            return random.range(0.22, 0.36);
        case 'ancient':
            return random.range(0.55, 0.8);
        default:
            return random.range(0.16, 0.3);
    }
};

/** Whether the winter has had the leaves off a tree of `kind`: every one but the conifers. */
const hasShed = ({ info }: ChunkContext, kind: TreeKind): boolean =>
    info.record.zone === 'winter' && kind !== 'conifer';

/** Plants a tree at `position` if there is room for its trunk and `spacing` round it. */
export const plantAt = (
    context: ChunkContext,
    position: Vec2,
    kind: TreeKind,
    height: number,
    spacing: number,
    { decay, brashed }: { decay?: PropDecay; brashed?: number } = {},
): boolean => {
    const girth = girthOf(kind, context);
    if (!context.placement.claim(rectAround(position, girth + spacing), { borderMargin: 0.3 })) return false;

    // Trunks lean, the dead ones most, and none stands quite as straight as its neighbour.
    const tilt =
        kind === 'dead'
            ? 0.1
            : kind === 'conifer'
              ? 0.03
              : kind === 'birch' || kind === 'aspen'
                ? 0.08
                : kind === 'ancient'
                  ? 0.02
                  : 0.06;
    addTree(
        context,
        { position, turns: 0, pose: askew(context.random, Math.PI, tilt), ...(decay ? { decay } : {}) },
        { kind, girth, height, brashed, bare: hasShed(context, kind) || standsBare(context, position) },
    );
    return true;
};

/** The odds of each kind of tree, with more dead trunks among them as the room's mood blights its wood. */
const blighted = (context: ChunkContext, kinds: Planting['kinds']): Planting['kinds'] => {
    const total = Object.values(kinds).reduce((sum, weight) => sum + weight, 0);
    return { ...kinds, dead: (kinds.dead ?? 0) + total * blightOf(context) * 0.25 };
};

/** Trees scattered wherever there is room, as a wood grows on its own. */
export const scatterTrees = (context: ChunkContext, { attempts, kinds, height, spacing }: Planting): void => {
    const { random, size } = context;
    const odds = blighted(context, kinds);
    for (let attempt = 0; attempt < attempts; attempt++) {
        const position: Vec2 = [random.range(0.6, size - 0.6), random.range(0.6, size - 0.6)];
        plantAt(context, position, random.weighted(odds), random.range(height[0], height[1]), spacing);
    }
};

/** A place anywhere on the ground of a chunk, a metre in from its edges. It is not claimed. */
export const anySpot = ({ random, size }: ChunkContext): Vec2 => [random.range(1, size - 1), random.range(1, size - 1)];

/** Up to `count` trunks a storm laid, each pointing the way it blew over the whole stretch, and none on a trail. */
export const layWindthrow = (context: ChunkContext, count: number): void => {
    const { random, placement } = context;
    const blown = wingRandom(context.info, 'windthrow').range(0, Math.PI);
    for (let log = count; log > 0; log--) {
        const [position, length] = [anySpot(context), random.range(2.4, 5)];
        const yaw = blown + random.range(-0.08, 0.08);
        const [reach, thick] = [length / 2 + 0.3, 0.45];
        const [along, aside] = [Math.abs(Math.cos(yaw)), Math.abs(Math.sin(yaw))];
        if (placement.claim(rectAround(position, reach * along + thick * aside, reach * aside + thick * along)))
            addFallenLog(context, { position, turns: 0, pose: { yaw } }, length, random.range(0.18, 0.4));
    }
};
