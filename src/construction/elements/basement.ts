import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { onAxis } from '../../shared/geometry';
import { expandRect, rectOf, subtractRects } from '../../shared/rect';
import type { Axis, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { planCell, planCells } from '../floorPlan';
import type { Quad } from '../quads';
import { addPathGuard, type GuardOptions } from './organic';
import { addFlight, type StairFinish } from './stairs';

export type BasementOptions = {
    /** How far down its floor is: as tall as the rooms above plus the floor between, so fittings line up. */
    depth: number;
    slab?: number;
    wall: MaterialKey;
    floor: MaterialKey;
    /** The underside of the floor above. */
    ceiling: MaterialKey;
    stair: {
        width: number;
        material: MaterialKey;
        guard: GuardOptions;
        sideMaterial?: MaterialKey;
        finish?: StairFinish;
    };
};

export type Basement = {
    depth: number;
    /** The hole in the floor above that the stair goes down through, and the way it descends. */
    well: Rect;
    heading: number;
    /** Where the stair lands below, kept clear. */
    foot: Rect;
    /** Builds inside the basement, with heights measured from its floor. */
    below: (draw: () => void) => void;
};

const treadMeters = 0.3;
const maximumRise = 0.18;

type WellChoice = { well: Rect; axis: Axis; descendsUp: boolean; foot: Rect };

/** A stairwell on the plan grid, clear of doorways and with room at its foot, or nothing if none fits. */
const chooseWell = (context: ChunkContext, flightLength: number, width: number): WellChoice | undefined => {
    const { random, size } = context;
    const long = Math.ceil((flightLength + 0.2) / planCell);
    const across = Math.ceil((width + 0.2) / planCell);
    const footCells = 3;
    for (let attempt = 0; attempt < 60; attempt++) {
        const axis: Axis = random.chance(0.5) ? 'x' : 'z';
        const descendsUp = random.chance(0.5);
        const start = random.integer(footCells + 2, planCells - long - footCells - 2);
        const side = random.integer(3, planCells - across - 3);
        const [a0, a1, c0, c1] = [start, start + long, side, side + across].map((cells) => cells * planCell);
        const well = axis === 'x' ? rectOf(a0, c0, a1, c1) : rectOf(c0, a0, c1, a1);
        const [f0, f1] = descendsUp ? [a0 - footCells * planCell, a0] : [a1, a1 + footCells * planCell];
        const foot = axis === 'x' ? rectOf(f0, c0, f1, c1) : rectOf(c0, f0, c1, f1);
        if (Math.min(foot.x0, foot.z0) < 0.6 || Math.max(foot.x1, foot.z1) > size - 0.6) continue;
        if (!context.placement.isFree(expandRect(well, 1), { borderMargin: 0.3 })) continue;

        return { well, axis, descendsUp, foot };
    }
    return undefined;
};

/** The walls, floor and rim of the dug-out space under `area`, which only stop those down in it. */
const digOut = (context: ChunkContext, area: Rect, depth: number, options: BasementOptions): void => {
    const { x0, z0, x1, z1 } = area;
    const outline: Vec2[] = [
        [x0, z0],
        [x1, z0],
        [x1, z1],
        [x0, z1],
    ];
    context.floorHoles.push(area);
    // A hair in front of the edge walls' faces, which reach down past the floor into the top of the pit.
    const faces: Vec2[] = [
        [x0 + 0.002, z0 + 0.002],
        [x1 - 0.002, z0 + 0.002],
        [x1 - 0.002, z1 - 0.002],
        [x0 + 0.002, z1 - 0.002],
    ];
    context.mesh.wall(options.wall, faces, [-depth, 0], 1, { closed: true });
    context.mesh.level(options.floor, area, -depth);
    context.addFloorRegion(area, -depth);
    for (let i = 0; i < 4; i++) {
        context.addSegmentCollider(outline[i], outline[(i + 1) % 4], 0.06, { bottom: -depth - 1, top: -0.02 });
    }
};

/** The floor above, around the well: walkable on top, a ceiling beneath, solid to bodies at its height. */
const floorAbove = (context: ChunkContext, area: Rect, well: Rect, options: BasementOptions): void => {
    const slab = options.slab ?? 0.3;
    for (const rect of subtractRects(area, [well])) {
        context.mesh.level(context.info.zone.materials.floor, rect, 0);
        context.mesh.level(options.ceiling, rect, -slab, 'down');
        context.addFloorRegion(rect, 0);
        context.addBoxCollider(rect, { bottom: -slab, top: -0.02 });
    }
    const { x0, z0, x1, z1 } = well;
    const sides: [Quad, Vec3][] = [
        [
            [
                [x0, -slab, z0],
                [x1, -slab, z0],
                [x1, 0, z0],
                [x0, 0, z0],
            ],
            [0, 0, 1],
        ],
        [
            [
                [x0, -slab, z1],
                [x1, -slab, z1],
                [x1, 0, z1],
                [x0, 0, z1],
            ],
            [0, 0, -1],
        ],
        [
            [
                [x0, -slab, z0],
                [x0, -slab, z1],
                [x0, 0, z1],
                [x0, 0, z0],
            ],
            [1, 0, 0],
        ],
        [
            [
                [x1, -slab, z0],
                [x1, -slab, z1],
                [x1, 0, z1],
                [x1, 0, z0],
            ],
            [-1, 0, 0],
        ],
    ];
    for (const [quad, normal] of sides) context.mesh.quad(options.wall, quad, normal);
};

/** The well's rim, walked round from the corner where the stair starts, so the gap for it comes first. */
const rimFromEntry = (well: Rect, axis: Axis, descendsUp: boolean): { path: Vec2[]; entry: number } => {
    const { x0, z0, x1, z1 } = well;
    if (axis === 'x') {
        const path: Vec2[] = descendsUp
            ? [
                  [x1, z0],
                  [x1, z1],
                  [x0, z1],
                  [x0, z0],
              ]
            : [
                  [x0, z1],
                  [x0, z0],
                  [x1, z0],
                  [x1, z1],
              ];
        return { path, entry: z1 - z0 };
    }
    const path: Vec2[] = descendsUp
        ? [
              [x1, z1],
              [x0, z1],
              [x0, z0],
              [x1, z0],
          ]
        : [
              [x0, z0],
              [x1, z0],
              [x1, z1],
              [x0, z1],
          ];
    return { path, entry: x1 - x0 };
};

/**
 * Digs a storey out under the whole room: the floor becomes a slab over it, with a railed stairwell
 * whose straight flight goes down to a floor `depth` below. What fills the basement is up to the
 * caller, through `below`. Returns nothing when no stairwell fits clear of the doorways.
 */
export const addBasement = (context: ChunkContext, options: BasementOptions): Basement | undefined => {
    const { depth } = options;
    const steps = Math.ceil(depth / maximumRise);
    const flightLength = steps * treadMeters;
    const choice = chooseWell(context, flightLength, options.stair.width);
    if (!choice) return undefined;

    const { well, axis, descendsUp, foot } = choice;
    const edge = worldConfig.wallHalfThickness;
    const area: Rect = { x0: edge, z0: edge, x1: context.size - edge, z1: context.size - edge };
    digOut(context, area, depth, options);
    floorAbove(context, area, well, options);
    const { path, entry } = rimFromEntry(well, axis, descendsUp);
    addPathGuard(context, path, 0, { ...options.stair.guard, closed: true, gaps: [[0, entry]] });

    const heading = axis === 'x' ? (descendsUp ? Math.PI : 0) : descendsUp ? -Math.PI / 2 : Math.PI / 2;
    const middle = axis === 'x' ? (well.z0 + well.z1) / 2 : (well.x0 + well.x1) / 2;
    const top = axis === 'x' ? (descendsUp ? well.x1 : well.x0) : descendsUp ? well.z1 : well.z0;
    addFlight(context, {
        start: onAxis(axis, top, middle),
        heading,
        width: options.stair.width,
        from: 0,
        to: -depth,
        material: options.stair.material,
        sideMaterial: options.stair.sideMaterial ?? options.wall,
        finish: options.stair.finish,
        support: { kind: 'solid', base: -depth },
        left: options.stair.guard,
        right: options.stair.guard,
    });
    context.placement.reserve(expandRect(well, 0.6));
    return {
        depth,
        well,
        heading,
        foot,
        below: (draw) => context.withFrame({ position: [0, 0], turns: 0, elevation: -depth }, draw),
    };
};
