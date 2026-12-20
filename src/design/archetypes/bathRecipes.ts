import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { type BacklitGlass, letDaylightIn } from '../../construction/elements/backlit';
import { addWallPanel, addWindowRow } from '../../construction/elements/wallDecor';
import {
    addBench,
    addLounger,
    addPlant,
    addPoolsideTable,
    addShowerColumn,
    addSlipperRack,
    addSpaStool,
    addTowelStand,
    addWallSpout,
} from '../../construction/props/spaProps';
import { muralMaterials } from '../../materials/materialCatalog';
import { rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { sides } from '../../types/world';
import { pieceOf } from '../artworks';
import {
    type AxisFrame,
    claimAgainstRoomWall,
    gridCenters,
    nudged,
    randomTurns,
    solidSides,
    turnsToward,
} from './recipes';

/** The glasses a bath hall lets the day through: block, reeds, milk and frosted panes. */
export const bathGlasses = [
    'backlitGlassBlock',
    'backlitReeded',
    'backlitMilk',
    'backlitPanes',
] as const satisfies readonly BacklitGlass[];

/**
 * Lets the day in through the room's walls with `chance`, in glass that suits a bath, before any lamp goes
 * up. Returns how many panes went in.
 */
export const maybeDaylight = (
    context: ChunkContext,
    chance: number,
    options: Parameters<typeof letDaylightIn>[2] = {},
): number =>
    context.random.chance(chance)
        ? letDaylightIn(context, context.random, { glass: context.random.pick(bathGlasses), ...options })
        : 0;

/** Windows along solid walls, and now and then a mosaic mural in their place. */
export const decorateWalls = (context: ChunkContext): void => {
    const { size, random, ceilingHeight } = context;
    let hasMural = false;
    for (const side of solidSides(context)) {
        if (!hasMural && random.chance(0.4)) {
            hasMural = true;
            const half = random.range(2.8, 4);
            const heights: Vec2 = [2.6, Math.min(ceilingHeight - 0.6, 2.6 + half)];
            addWallPanel(
                context,
                side,
                [size / 2 - half, size / 2 + half],
                heights,
                random.pick(muralMaterials),
                'coping',
            );
        } else {
            addWindowRow(context, side);
        }
    }
};

/**
 * Something at one wall face, facing in: a stool, a towel stand, a little table, a plant or a bench a step out
 * from it, or a spout on the wall itself where `mount` takes a stretch of it at the spout's height.
 */
const addWallLitter = (
    context: ChunkContext,
    placement: PropPlacement,
    mount: (heights: Vec2) => PropPlacement | null,
): void => {
    const { random } = context;
    const kind = random.weighted({
        stool: 2,
        stand: 2,
        table: 1.5,
        plant: 1.5,
        bench: 2,
        slippers: 0.8,
        spout: 0.8,
        shower: 0.6,
    });
    const spoutHeight = kind === 'spout' ? random.range(1.05, 1.25) : 0;
    // The spout's plate covers the wall from a little under its mouth to a little over it.
    const onWall = kind === 'spout' ? mount([spoutHeight - 0.3, spoutHeight + 0.35]) : null;
    if (kind === 'stool') addSpaStool(context, nudged(random, placement, 0.5));
    else if (kind === 'stand') addTowelStand(context, nudged(random, placement, 0.05));
    else if (kind === 'table') addPoolsideTable(context, nudged(random, placement, 0.4));
    else if (kind === 'slippers') addSlipperRack(context, nudged(random, placement, 0.04));
    else if (onWall) addWallSpout(context, onWall, spoutHeight);
    else if (kind === 'shower') addShowerColumn(context, placement);
    else if (kind === 'plant') addPlant(context, { ...placement, turns: randomTurns(random) }, random.range(0.8, 1.8));
    else addBench(context, nudged(random, placement, 0.05), random.range(1.3, 2));
};

/** Props against the walls: benches under the windows, stools and towel stands, plants in the corners. */
export const furnishWalls = (context: ChunkContext): void => {
    const { random, size } = context;
    for (const side of sides) {
        const [nx, , nz] = wallFaceNormal(side);
        const turns = turnsToward([nx, nz]);
        const span = openSpanOf(context.info.edges[side].shape);
        for (const along of gridCenters(size, 4)) {
            if (!random.chance(0.45)) continue;

            const at = along + random.range(-0.4, 0.4);
            const [x, , z] = wallFacePoint(side, at, 0, 0.45);
            const footprint = rectAround([x, z], nx ? 0.3 : 1, nz ? 0.3 : 1);
            const stretch: Vec2 = [at - 0.35, at + 0.35];
            const mount = (heights: Vec2): PropPlacement | null => {
                const solid = !span || stretch[1] < span[0] || stretch[0] > span[1];
                if (!solid || !context.mountOnWall(side, stretch, heights)) return null;

                const [wallX, , wallZ] = wallFacePoint(side, at, 0);
                return { position: [wallX, wallZ], turns };
            };
            if (context.placement.claim(footprint)) addWallLitter(context, { position: [x, z], turns }, mount);
        }
        const [x, , z] = wallFacePoint(side, 1.1, 0, 0.6);
        if (random.chance(0.3) && context.placement.claim(rectAround([x, z], 0.35)))
            addPlant(context, { position: [x, z], turns: randomTurns(random) }, random.range(0.9, 1.8));
    }
};

/**
 * Loungers set across the frame's axis at one across position, feet towards the water on the side
 * `towards` (1 or -1 across), in pairs with now and then a little table between the two, as pool staff lay
 * them out: side by side down the pool's length, a walk left along the edge at their feet.
 */
export const loungerRow = (
    context: ChunkContext,
    frame: AxisFrame,
    across: number,
    towards: 1 | -1,
    alongRange: Vec2,
): void => {
    const { random } = context;
    const turns = frame.facingAcross(towards);
    const footprint = (along: number) => frame.rect([along - 0.4, along + 0.4], [across - 1, across + 1]);
    for (let along = alongRange[0]; along <= alongRange[1] - 0.4; ) {
        const pair = random.chance(0.75);
        const table = pair && random.chance(0.45);
        const second = along + (table ? 1.45 : 0.95);
        const spots = pair && second <= alongRange[1] ? [along, second] : [along];
        for (const spot of spots) {
            if (random.chance(0.85) && context.placement.claim(footprint(spot)))
                addLounger(context, nudged(random, { position: frame.point(spot, across), turns }, 0.04, 0.05));
        }
        if (table && spots.length === 2) {
            const [tx, tz] = frame.point((along + second) / 2, across - towards * 0.45);
            if (context.placement.claim(rectAround([tx, tz], 0.25)))
                addPoolsideTable(context, { position: [tx, tz], turns: randomTurns(random) });
        }
        along = spots[spots.length - 1] + random.range(1.5, 2.4);
    }
};

/** The whole chunk as one room, for fitting things against its walls. */
export const wholeRoom = (context: ChunkContext): Rect => rectOf(0, 0, context.size, context.size);

/** Fits `place` against `side` of the whole chunk with a footprint of `size`, where the wall is free. */
export const againstWall = (
    context: ChunkContext,
    side: Side,
    size: Vec2,
    place: (placement: PropPlacement) => void,
    options: { stand?: number; offset?: number } = {},
): boolean => {
    const placement = claimAgainstRoomWall(
        context,
        wholeRoom(context),
        side,
        size,
        options.stand ?? size[1] / 2,
        options.offset ?? 0,
    );
    if (placement) place(placement);
    return Boolean(placement);
};

/**
 * A sculpted animal (or a pair) standing at `at` on dry floor, where its footprint is free. Returns whether
 * one went up.
 */
export const placeAnimal = (context: ChunkContext, at: Vec2, kind: 'animal' | 'animalPair' = 'animal'): boolean => {
    const piece = pieceOf(context, context.random, kind);
    if (!piece) return false;

    const [halfX, halfZ] = piece.half;
    const reach = Math.max(halfX, halfZ) + 0.25;
    if (!context.isClear(rectAround(at, reach)) || !context.placement.claim(rectAround(at, reach))) return false;

    piece.draw({ position: at, turns: randomTurns(context.random) });
    return true;
};
