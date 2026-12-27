import type { ChunkContext } from '../../construction/ChunkContext';
import {
    addGlasshouseWalls,
    addGlazedDome,
    addGlazedRoof,
    addSlattedRoof,
    addTriangleRoof,
    barrelRise,
    type Skylight,
} from '../../construction/elements/glasshouse';
import { offsetPath } from '../../construction/elements/organic';
import { addPalm } from '../../construction/props/desertProps';
import { addBanana, addFernClump, addStalkedClump, addTreeFern } from '../../construction/props/gardenProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { anyWay, layTrails, type Trail } from './recipes';

/**
 * What the botanical gardens' houses share: the glass and iron over them, each with a climate of its own, the paved paths
 * through them, and the planting that fills all the floor the paths leave.
 */

/** What the air in a house is kept at, as its glass and the light of the sky through it show it. */
const climates = {
    humid: { glass: 'hothouseGlass', light: { color: 0xdfe0cf, candela: 7 } },
    dripping: { glass: 'overgrownGlass', light: { color: 0xc4d8a8, candela: 6 } },
    arid: { glass: 'aridGlass', light: { color: 0xf2dcc0, candela: 10 } },
} as const satisfies Record<string, { glass: MaterialKey; light: Skylight }>;

/** The roofs of the gardens' houses. */
const roofs = {
    barrel: addGlazedRoof,
    dome: addGlazedDome,
    triangles: addTriangleRoof,
    slats: addSlattedRoof,
} as const;

type HouseOptions = { climate?: keyof typeof climates; roof?: keyof typeof roofs };

/** A house of the gardens: brick piers and arched windows all round, dark iron overhead, and the low sun through both. */
export const underGlass = (
    archetype: Archetype,
    { climate = 'humid', roof = 'barrel' }: HouseOptions = {},
): Archetype => ({
    ...archetype,
    worksWalls: true,
    build: (context) => {
        const { glass, light } = climates[climate];
        context.finishIn({ wallUpper: glass });
        archetype.build(context);
        roofs[roof](context, { paint: 'gardenIron', light, rise: barrelRise });
        addGlasshouseWalls(context, { iron: 'gardenIron', brick: context.info.zone.materials.wallLower });
    },
});

type PavingOptions = {
    /** Half the width of the paving. */
    half?: number;
    paving?: MaterialKey;
    /** How high the ground stands at a point, for paths up a hill. */
    ground?: (at: Vec2) => number;
};

type PathOptions = PavingOptions & {
    /** How far round the hub is paved where the paths meet. */
    clearing: number;
    /** How far out the paving round the hub begins, round whatever stands or lies in the middle of it. */
    inner?: number;
};

/** How high paving lies over ground that is level, and over a slope, whose facets the paving does not quite follow. */
const pavingLift = { level: 0.012, slope: 0.035 } as const;

/** Paves `trails` and edges them in low stones, but where they cross one another or `isCleared` says a clearing is paved. */
export const paveTrails = (
    context: ChunkContext,
    trails: readonly Trail[],
    { half = 0.7, paving = 'gardenFlags', ground, isCleared }: PavingOptions & { isCleared: (at: Vec2) => boolean },
): void => {
    const lift = ground ? pavingLift.slope : pavingLift.level;
    const raised = ([x, z]: Vec2): Vec3 => [x, (ground?.([x, z]) ?? 0) + lift, z];
    const isPaved = ([x, z]: Vec2, own: Trail): boolean =>
        isCleared([x, z]) ||
        trails.some(
            (trail) => trail !== own && trail.points.some(([px, pz]) => Math.hypot(px - x, pz - z) < half + 0.05),
        );
    for (const trail of trails) {
        // Its paving ends just inside the clearing, which has its own: it may run round a pond.
        const arrival = trail.points.findIndex(isCleared);
        const points = arrival < 0 ? trail.points : trail.points.slice(0, arrival + 2);
        const edges = [half, -half].map((offset) => offsetPath(points, offset));
        context.mesh.strip(paving, edges[0].map(raised), edges[1].map(raised), [0, 1, 0]);
        for (const edge of edges)
            for (let stone = 0; stone + 1 < edge.length; stone++)
                if (!isPaved(edge[stone], trail) && !isPaved(edge[stone + 1], trail))
                    edging(context, raised(edge[stone]), raised(edge[stone + 1]));
    }
};

/**
 * Paved paths winding from every opening to `hub`, edged in low stones and kept clear of planting. Across an open side
 * they meet the next house's.
 */
export const layGardenPaths = (
    context: ChunkContext,
    hub: Vec2,
    { half = 0.7, clearing, inner = 0, paving = 'gardenFlags', ground }: PathOptions,
): Trail[] => {
    const { mesh } = context;
    const trails = layTrails(context, hub, half + 0.2, 0.4, true);
    // The rim of the clearing in small pieces; whatever stands in its middle takes that floor itself.
    const piece = Math.min(0.6, clearing * 0.42);
    const pieces = Math.ceil((clearing * Math.PI * 2) / piece);
    for (let turn = 0; turn < pieces; turn++) {
        const angle = (turn / pieces) * Math.PI * 2;
        const reach = clearing - piece;
        context.placement.reserveWay(
            rectAround([hub[0] + Math.cos(angle) * reach, hub[1] + Math.sin(angle) * reach], piece),
        );
    }
    const isCleared = ([x, z]: Vec2): boolean => Math.hypot(x - hub[0], z - hub[1]) < clearing;
    paveTrails(context, trails, { half, paving, ground, isCleared });
    const height = (ground?.(hub) ?? 0) + (ground ? pavingLift.slope : pavingLift.level) + 0.001;
    mesh.disc(paving, hub, [inner, clearing], height);
    const around = Math.round(clearing * 11);
    const rim = (step: number): Vec3 => {
        const angle = (step / around) * Math.PI * 2;
        return [hub[0] + Math.cos(angle) * clearing, height, hub[1] + Math.sin(angle) * clearing];
    };
    for (let step = 0; step < around; step++) {
        const joins = [rim(step), rim(step + 1)].some(([rx, , rz]) =>
            trails.some(({ points }) => points.some(([x, z]) => Math.hypot(x - rx, z - rz) < half)),
        );
        if (!joins) edging(context, rim(step), rim(step + 1));
    }
    return trails;
};

/** One low stone set on edge beside a path, along the ground from `a` to `b`. */
const edging = ({ mesh }: ChunkContext, a: Vec3, b: Vec3): void => {
    const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const flat = Math.hypot(dx, dz);
    if (flat < 0.05) return;

    mesh.orientedBox(
        'edgeStone',
        [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.028, (a[2] + b[2]) / 2],
        [Math.hypot(flat, dy) - 0.015, 0.11, 0.09],
        [0, -Math.atan2(dz, dx), Math.atan2(dy, flat)],
    );
};

/**
 * A tier of planting: how many are tried, how much floor each takes to itself, and what grows there. What is `soft` lets
 * anyone through, so it grows right up to the doors. What is `raised` stands on ground the room has
 * raised itself, whose slopes are floors and so would count as taken.
 */
type Tier = {
    attempts: number;
    radius: number;
    within?: Rect;
    soft?: true;
    raised?: true;
    grow: (placement: PropPlacement) => void;
};

/** Plants `tiers` over whatever floor is left, the tallest first and the rest in between them. */
export const plantThickly = (context: ChunkContext, tiers: readonly Tier[]): void => {
    const { random, size, placement } = context;
    const whole = rectOf(0.3, 0.3, size - 0.3, size - 0.3);
    for (const { attempts, radius, within = whole, soft, raised, grow } of tiers)
        for (let attempt = 0; attempt < attempts; attempt++) {
            const position: Vec2 = [random.range(within.x0, within.x1), random.range(within.z0, within.z1)];
            const taken = rectAround(position, radius);
            if (!raised && !context.isUnoccupied(taken)) continue;
            if (placement.claim(taken, { borderMargin: 0.05, ignoreOpenEdges: true, ignoreDoorways: soft }))
                grow(anyWay(random, position));
        }
};

/** The jungle of a palm house: palms up to the glass where `canopy` lets them, bananas under them, broad leaves and ferns under those. */
export const plantJungle = (
    context: ChunkContext,
    { canopy, crowns, palms = 40 }: { canopy?: Rect; crowns: Vec2; palms?: number },
): void => {
    const { random } = context;
    plantThickly(context, [
        {
            attempts: palms,
            radius: 0.6,
            within: canopy,
            grow: (at) => addPalm(context, at, random.range(...crowns), 'lush'),
        },
        { attempts: 90, radius: 0.5, within: canopy, grow: (at) => addBanana(context, at, random.range(1.7, 3.4)) },
        {
            attempts: 260,
            radius: 0.36,
            soft: true,
            grow: (at) =>
                addStalkedClump(context, at, random.pick(['fanLeaf', 'splitLeaf'] as const), random.range(0.9, 2)),
        },
        { attempts: 700, radius: 0.17, soft: true, grow: (at) => addFernClump(context, at, random.range(0.6, 1.2)) },
    ]);
};

/** The planting of a fern house: tree ferns arching over the path and ferns on every foot of soil. */
export const plantFerns = (context: ChunkContext): void => {
    const { random } = context;
    plantThickly(context, [
        { attempts: 130, radius: 0.5, grow: (at) => addTreeFern(context, at, random.range(1.7, 3.6)) },
        { attempts: 1100, radius: 0.17, soft: true, grow: (at) => addFernClump(context, at, random.range(0.5, 1.3)) },
    ]);
};
