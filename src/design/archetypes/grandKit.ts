import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import {
    addBacklitPanel,
    type BacklitGlass,
    type DaylightLayout,
    letDaylightIn,
} from '../../construction/elements/backlit';
import { addArcade, addBarrelVault, addDropCeiling, addVaultRib } from '../../construction/elements/vaults';
import { buildInteriorWall, type WallFinish } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { middleOfSpan } from '../../shared/math';
import type { PropPlacement, QuarterTurns, Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { worldConfig } from '../worldConfig';
import { type AxisFrame, alongWall, claimFreeSpot, twinsIn } from './recipes';

/** The whole chunk as one room. */
export const fullRect = (context: ChunkContext): Rect => ({ x0: 0, z0: 0, x1: context.size, z1: context.size });

/**
 * With odds `chance`, lets the day in through the room's solid walls (see `letDaylightIn`), and says whether
 * it did, so the room can leave out most of its lamps. Call it before any lamp goes up.
 */
export const maybeDaylight = (
    context: ChunkContext,
    chance: number,
    options: {
        walls?: number;
        glass?: BacklitGlass | readonly BacklitGlass[];
        layout?: DaylightLayout;
        layouts?: Partial<Record<DaylightLayout, number>>;
        frame?: MaterialKey;
        strength?: number;
        /** How high the glass reaches, when the ceiling is higher. */
        top?: number;
        /** The only walls to glaze. */
        sides?: readonly Side[];
    } = {},
): boolean => {
    const { random } = context;
    if (!random.chance(chance)) return false;

    const glass = Array.isArray(options.glass)
        ? random.pick(options.glass as BacklitGlass[])
        : (options.glass as BacklitGlass | undefined);
    return letDaylightIn(context, random, { ...options, glass }) > 0;
};

/**
 * A rank of up to `count` of one thing, `half` wide and deep, on free floor: one behind another a walk apart, or side by
 * side where they are deeper than wide, all alike and all turned one way. The rank is shorter where the room will not
 * take the whole of it. `place` gets each spot as a placement. Returns how many went in.
 */
export const rankOf = (
    context: ChunkContext,
    count: number,
    [halfWidth, halfDepth]: Vec2,
    place: (placement: PropPlacement) => void,
    clearance = 0.5,
): number => {
    const { random } = context;
    const alike = twinsIn(context);
    const first = random.integer(0, 1);
    const step = Math.min(halfWidth, halfDepth) * 2 + Math.max(clearance, 0.9);
    const sideBySide = halfDepth > halfWidth;
    for (let length = count; length > 0; length--)
        for (const turned of [first, 1 - first]) {
            const run = ((length - 1) * step) / 2;
            const half: Vec2 = sideBySide ? [halfWidth + run, halfDepth] : [halfWidth, halfDepth + run];
            const [across, deep] = half;
            const center = claimFreeSpot(context, random, turned ? [deep, across] : half, { clearance, margin: 1.2 });
            if (!center) continue;

            const turns = turned === 0 ? random.pick([0, 2] as const) : random.pick([1, 3] as const);
            for (let index = 0; index < length; index++) {
                const offset = index * step - run;
                const alongX = sideBySide !== (turned === 1);
                const position: Vec2 = alongX ? [center[0] + offset, center[1]] : [center[0], center[1] + offset];
                alike(() => place({ position, turns }));
            }
            return length;
        }
    return 0;
};

/** `place` along every solid wall of the room, `spacing` apart, wherever `footprint` (along the wall, out from it) is free. */
export const alongSolidWalls = (
    context: ChunkContext,
    spacing: number,
    footprint: Vec2,
    place: (position: Vec2, turns: QuarterTurns, side: Side) => void,
    only: readonly Side[] = sides,
    originDepth?: number,
): void => {
    for (const side of only) {
        if (context.edgeKind(side) !== 'wall') continue;

        alongWall(context, side, spacing, footprint, (position, turns) => place(position, turns, side), originDepth);
    }
};

/** Raised floor `height` over `rect`, a step or two up from its neighbours: walked on, never guarded. */
export const addTier = (
    context: ChunkContext,
    rect: Rect,
    height: number,
    material: MaterialKey,
    borderMargin?: number,
): boolean => {
    if (!context.clearOfStairs(rect) || !context.placement.claim(rect, { borderMargin })) return false;

    context.mesh.box(material, [rect.x0, 0, rect.z0], [rect.x1, height, rect.z1], ['bottom']);
    context.addFloorRegion(rect, height);
    return true;
};

/** Where a vaulted hall's two long walls stand, and how high they rise before the vault springs. */
export type InsetHall = {
    /** From the edge of the chunk to the wall's axis: the hall is the chunk's width less twice this. */
    inset: number;
    springing: number;
};

/** Half the thickness of an inset wall: its faces stand this far from its axis. */
export const insetFaceOffset = 0.2;

/** The doorway through an inset wall: `width` wide where the edge's opening lies on that side, else in the middle. */
export const doorwayOf = (context: ChunkContext, frame: AxisFrame, index: 0 | 1, width = 2.4): Vec2 => {
    const span = openSpanOf(context.info.edges[frame.acrossSides[index]].shape);
    const reach = width / 2 + 0.4;
    const middle = span ? Math.min(context.size - reach, Math.max(reach, middleOfSpan(span))) : context.size / 2;
    return [middle - width / 2, middle + width / 2];
};

/**
 * One of the long walls of a vaulted hall, `index` 0 on the frame's near side, with a doorway in it and a
 * lowered ceiling over the strip behind it. The wall's line is reserved from props.
 */
export const buildInsetWall = (
    context: ChunkContext,
    frame: AxisFrame,
    hall: InsetHall,
    index: 0 | 1,
    options: { doorway: Vec2; doorHeight: number; finish: WallFinish },
): void => {
    const { size } = context;
    const across = index === 0 ? hall.inset : size - hall.inset;
    context.placement.reserve(frame.rect([0, size], [across - 0.25, across + 0.25]));
    buildInteriorWall(context, frame.point(0, across), frame.point(size, across), {
        thickness: insetFaceOffset * 2,
        height: hall.springing,
        openings: [{ start: options.doorway[0], end: options.doorway[1], height: options.doorHeight }],
        finish: options.finish,
    });
    addDropCeiling(
        context,
        index === 0 ? frame.rect([0, size], [0, hall.inset]) : frame.rect([0, size], [size - hall.inset, size]),
        hall.springing + 0.2,
    );
};

/** How a nave is cut from the chunk: the aisles' width, how high they are, and what the arcade between is made of. */
export type NaveOptions = {
    /** Each aisle's width, from the edge wall to the line of the arcade. */
    aisle: number;
    /** The top of the arcade and the aisle ceilings; the nave rises above to the room's ceiling. */
    aisleHeight: number;
    /** The stretch along the hall the arcades run. The whole length by default. */
    along?: Vec2;
    bays: number;
    material: MaterialKey;
    /** Glass in the clerestory wall above each arcade, facing the nave. */
    clerestory?: BacklitGlass;
};

/**
 * Aisles down both sides of a nave: an arcade on each line, a lowered ceiling over each aisle and a
 * clerestory wall rising from the arcade to the nave's ceiling, glazed where `clerestory` asks.
 */
export const buildNave = (context: ChunkContext, frame: AxisFrame, options: NaveOptions): Rect => {
    const { size } = context;
    const [start, end] = options.along ?? [0, size];
    const [origin, across] = [frame.point(0, 0), frame.point(0, 1)];
    for (const index of [0, 1] as const) {
        const line = index === 0 ? options.aisle : size - options.aisle;
        const sign = index === 0 ? 1 : -1;
        context.placement.reserve(frame.rect([start, end], [line - 0.3, line + 0.3]));
        addArcade(context, frame.point(start, line), frame.point(end, line), {
            bays: options.bays,
            springHeight: options.aisleHeight - 1.5,
            top: options.aisleHeight,
            thickness: 0.5,
            pierWidth: 0.7,
            material: options.material,
        });
        addDropCeiling(
            context,
            index === 0 ? frame.rect([start, end], [0, line]) : frame.rect([start, end], [line, size]),
            options.aisleHeight + 0.2,
        );
        const wall = frame.rect([start, end], [line - 0.25, line + 0.25]);
        context.mesh.box(
            options.material,
            [wall.x0, options.aisleHeight, wall.z0],
            [wall.x1, context.ceilingHeight, wall.z1],
        );
        if (!options.clerestory) continue;

        const bay = (end - start) / options.bays;
        const face = line + sign * 0.26;
        for (let window = 0; window < options.bays; window++) {
            let [from, to] = [
                frame.point(start + window * bay + 0.6, face),
                frame.point(start + (window + 1) * bay - 0.6, face),
            ];
            // The pane faces the left of the way from `from` to `to`: turn it towards the nave.
            const normal: Vec2 = [to[1] - from[1], from[0] - to[0]];
            if ((normal[0] * (across[0] - origin[0]) + normal[1] * (across[1] - origin[1])) * sign < 0)
                [from, to] = [to, from];
            addBacklitPanel(context, from, to, [options.aisleHeight + 0.6, context.ceilingHeight - 0.7], {
                glass: options.clerestory,
                frame: 'gold',
                strength: 1.4,
            });
        }
    }
    return frame.rect([start, end], [options.aisle, size - options.aisle]);
};

/**
 * A long wall of a vaulted hall faced with a blind arcade: the inset wall itself finished in `finish`, a row
 * of round arches in `material` standing off its face with the wall showing in each, and a doorway of
 * `doorWidth` cut through the bay nearest the edge's opening. Returns the middles of its bays, the doorway's last.
 */
export const buildArcadedWall = (
    context: ChunkContext,
    frame: AxisFrame,
    hall: InsetHall,
    index: 0 | 1,
    options: {
        bays: number;
        springHeight: number;
        material: MaterialKey;
        finish: WallFinish;
        doorWidth: number;
        doorHeight: number;
    },
): number[] => {
    const { size } = context;
    const bay = size / options.bays;
    const [from, to] = doorwayOf(context, frame, index, 0);
    const nearest = Math.min(options.bays - 1, Math.max(0, Math.floor((from + to) / 2 / bay)));
    const centres = Array.from({ length: options.bays }, (_, each) => (each + 0.5) * bay);
    buildInsetWall(context, frame, hall, index, {
        doorway: [centres[nearest] - options.doorWidth / 2, centres[nearest] + options.doorWidth / 2],
        doorHeight: options.doorHeight,
        finish: options.finish,
    });
    const face = index === 0 ? hall.inset + insetFaceOffset + 0.16 : context.size - hall.inset - insetFaceOffset - 0.16;
    addArcade(context, frame.point(0, face), frame.point(size, face), {
        bays: options.bays,
        springHeight: options.springHeight,
        top: hall.springing,
        thickness: 0.3,
        pierWidth: 0.55,
        material: options.material,
    });
    return [...centres.filter((_, each) => each !== nearest), centres[nearest]];
};

/** A great barrel's measures: how high it springs, how far it rises over that, and how far apart its ribs are. */
export type Barrel = { spring: number; rise: number; ribEvery: number; rib?: MaterialKey; ribWidth?: number };

/** A barrel that springs over the heads of the doorways and rises in a low oval. */
const lowBarrel: Barrel = { spring: 3.6, rise: 3.3, ribEvery: 3.2 };

/** Roofs the room with one barrel from wall to wall along `frame`, a rib standing out under it at every bay: a tunnel rather than a room. */
export const roofWithBarrel = (context: ChunkContext, frame: AxisFrame, measures: Barrel = lowBarrel): void => {
    const { size } = context;
    const { spring, rise, ribEvery, ribWidth = 0.5 } = measures;
    context.raiseCeiling(spring + rise + 0.1);
    const { ceiling } = context.info.zone.materials;
    const wall = worldConfig.wallHalfThickness;
    addBarrelVault(context, frame.rect([0, size], [wall, size - wall]), frame.axis, {
        springHeight: spring,
        rise,
        material: ceiling,
        capEnds: true,
    });
    for (let along = ribEvery / 2; along < size; along += ribEvery)
        addVaultRib(context, frame.axis, {
            springHeight: spring,
            rise,
            radius: size / 2 - wall,
            centre: size / 2,
            along,
            width: ribWidth,
            drop: 0.22,
            material: measures.rib ?? ceiling,
        });
};
