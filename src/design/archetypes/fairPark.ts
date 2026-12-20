import type { ChunkContext } from '../../construction/ChunkContext';
import { addRailing } from '../../construction/elements/fittings';
import { addLump } from '../../construction/elements/nature';
import { addPathWall, addSlab, arcPath, offsetPath, orientedRect } from '../../construction/elements/organic';
import { addRockPool, ragged } from '../../construction/elements/rock';
import { addTree, type TreeKind } from '../../construction/props/forestProps';
import { addParkBench } from '../../construction/props/outdoorProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { boundsOf } from '../../shared/geometry';
import { expandRect, rectAround } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { type AxisFrame, layTrails, standsBare, type Trail, turnsToward } from './recipes';

/**
 * The layout of a fairground as a park: paved promenades that curve and branch between kerbs, beds gone
 * to seed, hedges and a few trees on the ground between, a hub where the paths meet, a pond with a
 * footbridge, a terrace a step or two up, and rides set back behind low railings. Every fair room calls
 * {@link layPark} first, so the paths are clear before it places anything, and {@link plantPark} last, which
 * draws the paths and fills what ground is left.
 */

const paving: MaterialKey = 'herringboneGrey';
const kerbStone: MaterialKey = 'concrete';
const pavingLift = 0.03;
const kerbLift = 0.13;
const kerbWidth = 0.18;
/** The paths reserve this much ground beyond their paving, for the kerb and a margin that keeps beds off it. */
const pathMargin = 0.35;

export type Park = {
    hub: Vec2;
    trails: Trail[];
    halfWidth: number;
    /** Radius of the round paved square at the hub, or 0 where the hub is only a meeting of paths. */
    plaza: number;
};

export type ParkOptions = {
    halfWidth?: number;
    plaza?: number;
};

/**
 * Winds a trail from every opening to `hub`, kept clear of anything placed later, and flattens the ground of
 * the plaza, if any. Nothing is drawn until {@link plantPark}.
 */
export const layPark = (context: ChunkContext, hub: Vec2, { halfWidth = 1.1, plaza = 0 }: ParkOptions = {}): Park => {
    if (plaza > 0) context.flatten(rectAround(hub, plaza + 0.6));
    return { hub, trails: layTrails(context, hub, halfWidth + pathMargin), halfWidth, plaza };
};

/** Reserves a round of ground `radius` out from `centre`, which a square reserve would over-claim at its corners. */
export const reserveDisc = (context: ChunkContext, centre: Vec2, radius: number): void => {
    const step = 0.8;
    for (let x = -radius; x <= radius; x += step) {
        for (let z = -radius; z <= radius; z += step) {
            if (Math.hypot(x, z) <= radius + step * 0.5)
                context.placement.reserve(rectAround([centre[0] + x, centre[1] + z], step * 0.6));
        }
    }
};

const lifted = (context: ChunkContext, [x, z]: Vec2, lift: number): Vec3 => [x, context.groundHeight([x, z]) + lift, z];

const thinned = (points: readonly Vec2[], every: number): Vec2[] =>
    points.filter((_, index) => index % every === 0 || index === points.length - 1);

const distanceBetween = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

const middleOf = (a: Vec2, b: Vec2): Vec2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** A kerb along `inner`, its top out to `outer`, drawn wherever `keep` says its middle may stand. */
const addKerb = (
    context: ChunkContext,
    inner: readonly Vec2[],
    outer: readonly Vec2[],
    keep: (point: Vec2) => boolean,
): void => {
    const { mesh } = context;
    for (let index = 0; index + 1 < inner.length; index++) {
        const [a, b, c, d] = [inner[index], inner[index + 1], outer[index + 1], outer[index]];
        if (!keep(middleOf(a, b))) continue;

        const reach = Math.hypot(c[0] + d[0] - a[0] - b[0], c[1] + d[1] - a[1] - b[1]) || 1;
        const out: Vec3 = [(c[0] + d[0] - a[0] - b[0]) / reach, 0, (c[1] + d[1] - a[1] - b[1]) / reach];
        const top = (point: Vec2) => lifted(context, point, kerbLift);
        mesh.quad(kerbStone, [top(a), top(b), top(c), top(d)], [0, 1, 0]);
        mesh.quad(
            kerbStone,
            [top(a), top(b), lifted(context, b, pavingLift), lifted(context, a, pavingLift)],
            [-out[0], 0, -out[2]],
        );
        mesh.quad(kerbStone, [top(d), top(c), lifted(context, c, -0.03), lifted(context, d, -0.03)], out);
    }
};

/** A paved way along `centreline`, `halfWidth` either side, its edges kerbed except where `keep` says no. */
const paveWay = (
    context: ChunkContext,
    centreline: readonly Vec2[],
    halfWidth: number,
    keep: (point: Vec2) => boolean = () => true,
): void => {
    if (centreline.length < 2) return;

    const edge = (distance: number) => offsetPath(centreline, distance);
    const [left, right] = [edge(halfWidth), edge(-halfWidth)];
    context.mesh.strip(
        paving,
        left.map((point) => lifted(context, point, pavingLift)),
        right.map((point) => lifted(context, point, pavingLift)),
        [0, 1, 0],
    );
    addKerb(context, left, edge(halfWidth + kerbWidth), keep);
    addKerb(context, right, edge(-halfWidth - kerbWidth), keep);
};

/** A straight paved lane, such as a midway, kerbed along both sides. */
export type ParkLane = { from: Vec2; to: Vec2; halfWidth: number };

export type PlantOptions = {
    /** Straight lanes to pave besides the trails. */
    lanes?: readonly ParkLane[];
    /** How many dead-end spurs may branch off the trails, ending in a bench. */
    spurs?: number;
    /** Beds, from the least to the most. */
    beds?: [number, number];
    /** Odds of a pond with a footbridge, and of a raised terrace. */
    pond?: number;
    terrace?: number;
    trees?: [number, number];
};

type Spur = { points: Vec2[]; start: Vec2 };

/** A path leaving a trail at its side, curving off as far as the ground is free, and ending where it stopped. */
const planSpur = (context: ChunkContext, park: Park): Spur | undefined => {
    const { random, placement } = context;
    if (!park.trails.length) return undefined;

    const { points } = random.pick(park.trails);
    if (points.length < 12) return undefined;

    const index = random.integer(Math.floor(points.length * 0.3), Math.floor(points.length * 0.7));
    const [before, at, after] = [points[index - 2], points[index], points[index + 2]];
    const tangent: Vec2 = [after[0] - before[0], after[1] - before[1]];
    const length = Math.hypot(...tangent) || 1;
    const side = random.pick([-1, 1]);
    const [tx, tz] = [tangent[0] / length, tangent[1] / length];
    const normal: Vec2 = [-tz * side, tx * side];
    const reach = random.range(4, 7);
    const bend = random.range(-1.8, 1.8);
    const spur: Vec2[] = [at];
    for (let along = 0.6; along <= reach; along += 0.6) {
        const sway = bend * Math.sin((along / reach) * Math.PI);
        const point: Vec2 = [at[0] + normal[0] * along + tx * sway, at[1] + normal[1] * along + tz * sway];
        if (
            along > park.halfWidth + pathMargin + 0.3 &&
            !placement.claim(rectAround(point, 0.9), { borderMargin: 0.5 })
        )
            break;

        spur.push(point);
    }
    return spur.length > 7 ? { points: spur, start: at } : undefined;
};

const addSpur = (context: ChunkContext, { points, start }: Spur): void => {
    paveWay(context, thinned(points, 1), 0.75, (point) => distanceBetween(point, start) > 1.9);
    const end = points[points.length - 1];
    const tail = points[Math.max(0, points.length - 4)];
    if (!context.placement.claim(rectAround(end, 1.2), { borderMargin: 0.5 })) return;

    context.mesh.disc(paving, end, [0, 1.3], context.groundHeight(end) + pavingLift - 0.005);
    addKerb(
        context,
        arcPath(end, 1.3, 0, Math.PI * 2, 18),
        arcPath(end, 1.3 + kerbWidth, 0, Math.PI * 2, 18),
        (point) => distanceBetween(point, tail) > 1.5,
    );
    const away: Vec2 = [end[0] - tail[0], end[1] - tail[1]];
    const bench: Vec2 = [end[0] + away[0] * 0.2, end[1] + away[1] * 0.2];
    addParkBench(context, { position: bench, turns: turnsToward([-away[0], -away[1]]) }, 1.7);
};

/** The trails' paving and kerbs, with a gap in each kerb where a spur leaves and where the plaza begins. */
const paveTrails = (context: ChunkContext, park: Park, spurs: readonly Spur[]): void => {
    const junction = Math.max(park.plaza + 0.25, park.halfWidth * 1.7);
    const keep = (point: Vec2) =>
        distanceBetween(point, park.hub) > junction &&
        spurs.every((spur) => distanceBetween(point, spur.start) > park.halfWidth + 0.9);
    for (const trail of park.trails) paveWay(context, thinned(trail.points, 3), park.halfWidth, keep);
};

/** The plaza: a round of paving at the hub, kerbed all round except where a trail comes in. */
const paveRound = (context: ChunkContext, park: Park): void => {
    const { hub, plaza, halfWidth } = park;
    const segments = Math.max(16, Math.ceil(plaza * 6));
    context.mesh.disc(paving, hub, [0, plaza], context.groundHeight(hub) + pavingLift - 0.005);
    const inner = arcPath(hub, plaza, 0, Math.PI * 2, segments);
    const outer = arcPath(hub, plaza + kerbWidth, 0, Math.PI * 2, segments);
    const nearTrail = (point: Vec2) =>
        park.trails.some((trail) => trail.points.some((other) => distanceBetween(point, other) < halfWidth + 0.35));
    addKerb(context, inner, outer, (point) => !nearTrail(point));
};

const paveLanes = (context: ChunkContext, lanes: readonly ParkLane[]): void => {
    for (const { from, to, halfWidth } of lanes) paveWay(context, [from, middleOf(from, to), to], halfWidth);
};

const plantings: readonly MaterialKey[] = ['hay', 'dryTuft', 'petalPale', 'fairRed', 'fairYellow', 'hay'];

/** Stalks gone to seed standing in `bed`, a few faded blooms among them, and tufts of dry grass. */
const sowBed = (context: ChunkContext, centre: Vec2, radii: Vec2): void => {
    const { random, mesh } = context;
    const base = context.groundHeight(centre) + 0.17;
    const stalks = Math.ceil(radii[0] * radii[1] * 7);
    for (let stalk = 0; stalk < stalks; stalk++) {
        const angle = random.range(0, Math.PI * 2);
        const reach = Math.sqrt(random.range(0, 0.7));
        const [x, z] = [centre[0] + Math.cos(angle) * radii[0] * reach, centre[1] + Math.sin(angle) * radii[1] * reach];
        const top = base + random.range(0.35, 1.05);
        mesh.tube('hay', [x, base, z], [x + random.range(-0.08, 0.08), top, z], 0.006, 3);
        mesh.sphere(random.pick(plantings), [x, top + 0.03, z], random.range(0.05, 0.09), 4);
    }
    for (let shrub = random.integer(1, 3); shrub > 0; shrub--) {
        const angle = random.range(0, Math.PI * 2);
        const point: Vec3 = [
            centre[0] + Math.cos(angle) * radii[0] * 0.5,
            base + 0.2,
            centre[1] + Math.sin(angle) * radii[1] * 0.5,
        ];
        addLump(context, 'foliageOlive', point, { radii: [0.42, 0.3, 0.42], detail: 1, roughness: 0.3 });
    }
    for (let tuft = Math.ceil(stalks / 4); tuft > 0; tuft--) {
        const point: Vec3 = [
            centre[0] + random.range(-radii[0], radii[0]) * 0.7,
            base + 0.05,
            centre[1] + random.range(-radii[1], radii[1]) * 0.7,
        ];
        addLump(context, 'dryTuft', point, { radii: [0.22, 0.14, 0.22], detail: 0, roughness: 0.3 });
    }
};

/** `outline` drawn in towards `centre` by `inset` metres, as near as a scaling does it. */
const drawnIn = (outline: readonly Vec2[], centre: Vec2, inset: number): Vec2[] =>
    outline.map((point) => {
        const reach = distanceBetween(point, centre) || 1;
        const scale = Math.max(0.2, 1 - inset / reach);
        return [centre[0] + (point[0] - centre[0]) * scale, centre[1] + (point[1] - centre[1]) * scale];
    });

/** A round or oval bed of soil on a low kerb, with a free spot for it, or nothing. */
const addBed = (context: ChunkContext, centre: Vec2, radii: Vec2): void => {
    const { random, mesh } = context;
    const outline = ragged(context, centre, radii, { turn: random.range(0, Math.PI), rough: 0.05, corners: 20 });
    const ground = context.groundHeight(centre);
    context.flatten(rectAround(centre, Math.max(...radii) + 0.7));
    mesh.prism(kerbStone, outline, [ground - 0.1, ground + 0.16]);
    mesh.polygon('plotSoil', drawnIn(outline, centre, 0.16), ground + 0.17, 'up');
    const kind = random.weighted({ seeded: 3, hedge: 1.6, tree: 1.2 });
    if (kind === 'hedge' && Math.min(...radii) > 1.1) {
        addPathWall(context, drawnIn(outline, centre, 0.35), {
            height: 0.95,
            bottom: ground,
            thickness: 0.5,
            material: 'foliageOlive',
            closed: true,
            smooth: true,
        });
    } else if (kind === 'tree') plantTree(context, centre, false);
    sowBed(context, centre, radii);
};

const treeKinds = { broadleaf: 3, autumn: 1.2, dead: 1.6 } satisfies Partial<Record<TreeKind, number>>;

/** A tree from the fairground's own few kinds, if the ground round its trunk is free: or where it is already claimed, with `claimed`. */
const plantTree = (context: ChunkContext, position: Vec2, claim: boolean): void => {
    const { random, placement } = context;
    const girth = random.range(0.14, 0.26);
    if (claim && !placement.claim(rectAround(position, 1.2), { borderMargin: 0.4 })) return;

    addTree(
        context,
        { position, turns: 0, pose: { yaw: random.range(0, Math.PI * 2) } },
        {
            kind: random.weighted(treeKinds),
            girth,
            height: random.range(3.4, 5.4),
            bare: standsBare(context, position),
        },
    );
};

/** A footbridge of old planks over the pool at `centre`, across its short way, railed along both sides. */
export const addFootbridge = (context: ChunkContext, centre: Vec2, across: Vec2, length: number): void => {
    const start: Vec2 = [centre[0] - (across[0] * length) / 2, centre[1] - (across[1] * length) / 2];
    addSlab(context, orientedRect(start, Math.atan2(across[1], across[0]), length, 1.2), 0.2, {
        material: 'plankOld',
        sideMaterial: 'deadwood',
        thickness: 0.3,
        openEdges: [1, 3],
        guard: { style: 'railing', material: 'deadwood' },
    });
};

/** A pond sunk in free ground, with a footbridge across it now and then and a bench on its bank. */
const addPond = (context: ChunkContext): void => {
    const { random, placement, size } = context;
    for (let attempt = 0; attempt < 8; attempt++) {
        const radii: Vec2 = [random.range(2.2, 3.2), random.range(1.4, 2)];
        const centre: Vec2 = [random.range(5, size - 5), random.range(5, size - 5)];
        if (!placement.claim(rectAround(centre, radii[0] + 1.6, radii[0] + 1.6), { borderMargin: 0.6 })) continue;

        const turn = random.pick([0, Math.PI / 2]);
        addRockPool(context, ragged(context, centre, radii, { turn, rough: 0.06, corners: 22 }), {
            depth: 0.35,
            rim: 'coping',
            water: 'darkWater',
            bed: 'gravel',
        });
        if (random.chance(0.7)) addFootbridge(context, centre, turn ? [1, 0] : [0, 1], radii[1] * 2 + 1.8);
        return;
    }
};

/** A terrace of two tiers a step apart, round, with a bench on the upper one. */
const addTerrace = (context: ChunkContext): void => {
    const { random, placement, size } = context;
    for (let attempt = 0; attempt < 8; attempt++) {
        const radius = random.range(2.2, 3);
        const centre: Vec2 = [random.range(4.5, size - 4.5), random.range(4.5, size - 4.5)];
        if (!placement.claim(rectAround(centre, radius + 0.5), { borderMargin: 0.6 })) continue;

        context.flatten(rectAround(centre, radius + 1));
        const outline = arcPath(centre, radius, 0, Math.PI * 2, 20).slice(0, 20);
        addSlab(context, outline, 0.2, { material: paving, sideMaterial: kerbStone, guard: false });
        const upper = arcPath(centre, radius * 0.62, 0, Math.PI * 2, 16).slice(0, 16);
        addSlab(context, upper, 0.4, { material: paving, sideMaterial: kerbStone, guard: false });
        const bench: PropPlacement = {
            position: [centre[0], centre[1] + 0.2],
            turns: random.pick([0, 2]),
            elevation: 0.4,
        };
        addParkBench(context, bench, 1.6);
        return;
    }
};

/** Beds on free ground, half of them beside a trail, where a path passes between them. */
const plantBeds = (context: ChunkContext, park: Park, [least, most]: [number, number]): void => {
    const { random, placement, size } = context;
    for (let bed = random.integer(least, most); bed > 0; bed--) {
        const radii: Vec2 = [random.range(0.9, 2), random.range(0.8, 1.5)];
        const reach = Math.max(...radii);
        for (let attempt = 0; attempt < 8; attempt++) {
            const trail = park.trails.length && random.chance(0.5) ? random.pick(park.trails) : undefined;
            const centre: Vec2 = trail
                ? beside(trail, random, park.halfWidth + pathMargin + reach + 0.3)
                : [random.range(2, size - 2), random.range(2, size - 2)];
            if (!placement.claim(rectAround(centre, reach + 0.25), { borderMargin: 0.4 })) continue;

            addBed(context, centre, radii);
            break;
        }
    }
};

/** A clipped hedge a few metres long beside a trail, following its curve, where the ground is free. */
const plantHedgeRow = (context: ChunkContext, park: Park): void => {
    const { random, placement } = context;
    if (!park.trails.length) return;

    const { points } = random.pick(park.trails);
    if (points.length < 24) return;

    const from = random.integer(6, points.length - 18);
    const side = random.pick([-1, 1]);
    const line = offsetPath(thinned(points.slice(from, from + 12), 2), side * (park.halfWidth + pathMargin + 0.5));
    const bounds = expandRect(boundsOf(line), 0.35);
    if (!placement.claim(bounds, { borderMargin: 0.4 })) return;

    addPathWall(context, line, {
        height: random.range(0.8, 1),
        bottom: context.groundHeight(line[0]) - 0.1,
        thickness: 0.5,
        material: 'foliageOlive',
        smooth: true,
    });
};

/** A point `distance` out to one side of a random stretch of `trail`. */
const beside = (trail: Trail, random: ChunkContext['random'], distance: number): Vec2 => {
    const index = random.integer(2, trail.points.length - 3);
    const [before, at, after] = [trail.points[index - 2], trail.points[index], trail.points[index + 2]];
    const length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
    const side = random.pick([-1, 1]);
    return [
        at[0] - ((after[1] - before[1]) / length) * distance * side,
        at[1] + ((after[0] - before[0]) / length) * distance * side,
    ];
};

/**
 * Draws the park: the paths and the plaza, the spurs, a pond or a terrace now and then, beds with hedges and a few
 * trees. It takes only what ground the room has left, so call it after the rides and stalls are placed.
 */
export const plantPark = (context: ChunkContext, park: Park, options: PlantOptions = {}): void => {
    const { random } = context;
    const spurs: Spur[] = [];
    for (let each = random.integer(0, options.spurs ?? 1); each > 0; each--) {
        const spur = planSpur(context, park);
        if (spur) spurs.push(spur);
    }
    paveTrails(context, park, spurs);
    if (park.plaza > 0) paveRound(context, park);
    paveLanes(context, options.lanes ?? []);
    for (const spur of spurs) addSpur(context, spur);
    if (random.chance(options.pond ?? 0.15)) addPond(context);
    if (random.chance(options.terrace ?? 0.2)) addTerrace(context);
    plantBeds(context, park, options.beds ?? [2, 4]);
    for (let row = random.integer(0, 2); row > 0; row--) plantHedgeRow(context, park);
    const [fewest, most] = options.trees ?? [0, 2];
    for (let tree = random.integer(fewest, most); tree > 0; tree--)
        plantTree(context, [random.range(2, context.size - 2), random.range(2, context.size - 2)], true);
};

const railingMaterial: MaterialKey = 'metalPaint';

/**
 * A low railing along `outline`, in pieces about a metre and a half long. A piece is left out where the ground is
 * taken, or within `gateHalf` of a `gates` point, so a trail or an entrance goes through.
 */
export const fencePath = (
    context: ChunkContext,
    outline: readonly Vec2[],
    {
        closed = false,
        gates = [],
        gateHalf = 0.95,
    }: { closed?: boolean; gates?: readonly Vec2[]; gateHalf?: number } = {},
): void => {
    const { placement } = context;
    const line = closed ? [...outline, outline[0]] : outline;
    const pieces: [Vec2, Vec2][] = [];
    for (let index = 0; index + 1 < line.length; index++) {
        const [from, to] = [line[index], line[index + 1]];
        const count = Math.max(1, Math.round(distanceBetween(from, to) / 1.5));
        for (let step = 0; step < count; step++) {
            const piece: [Vec2, Vec2] = [lerpPoint(from, to, step / count), lerpPoint(from, to, (step + 1) / count)];
            const middle = middleOf(...piece);
            const bounds = pieceBounds(piece);
            if (gates.some((gate) => distanceBetween(gate, middle) < gateHalf + 0.75)) continue;
            if (placement.isFree(bounds, { borderMargin: 0.3 })) pieces.push(piece);
        }
    }
    for (const [from, to] of pieces) {
        placement.reserve(pieceBounds([from, to]));
        const ground = context.groundHeight(middleOf(from, to));
        addRailing(context, from, to, ground - 0.02, { height: 0.9, material: railingMaterial, postSpacing: 1.5 });
    }
};

const lerpPoint = (a: Vec2, b: Vec2, t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

const pieceBounds = ([from, to]: [Vec2, Vec2]): Rect =>
    expandRect(
        {
            x0: Math.min(from[0], to[0]),
            z0: Math.min(from[1], to[1]),
            x1: Math.max(from[0], to[0]),
            z1: Math.max(from[1], to[1]),
        },
        0.1,
    );

/** A railing round `rect` drawn out by `gap`, with a gate in the middle of the side holding `entrance`, if any. */
export const fenceRect = (context: ChunkContext, rect: Rect, gap: number, entrance?: Vec2): void => {
    const outer = expandRect(rect, gap);
    fencePath(
        context,
        [
            [outer.x0, outer.z0],
            [outer.x1, outer.z0],
            [outer.x1, outer.z1],
            [outer.x0, outer.z1],
        ],
        { closed: true, gates: entrance ? [entrance] : [] },
    );
};

/** A railing in a ring `radius` out from `centre`, with a gate towards each of `entrances`. */
const fenceRing = (context: ChunkContext, centre: Vec2, radius: number, entrances: readonly Vec2[]): void => {
    const gates = entrances.map((entrance): Vec2 => {
        const reach = distanceBetween(entrance, centre) || 1;
        return [
            centre[0] + ((entrance[0] - centre[0]) / reach) * radius,
            centre[1] + ((entrance[1] - centre[1]) / reach) * radius,
        ];
    });
    fencePath(context, arcPath(centre, radius, 0, Math.PI * 2, Math.max(16, Math.ceil(radius * 5))).slice(0, -1), {
        closed: true,
        gates,
    });
};

/** The points where the first `count` trails cross the ring `radius` out from the hub: the places for gates. */
const gatesOf = (park: Park, radius: number, count = 2): Vec2[] =>
    park.trails
        .slice(0, count)
        .map((trail) =>
            trail.points.reduce((best, point) =>
                Math.abs(distanceBetween(point, park.hub) - radius) < Math.abs(distanceBetween(best, park.hub) - radius)
                    ? point
                    : best,
            ),
        );

/**
 * A railing round a round ride `radius` out from the hub, with a gate where each of the first trails comes in, and
 * the ground round it kept clear to walk about.
 */
export const railOffRide = (context: ChunkContext, park: Park, radius: number): void => {
    fenceRing(context, park.hub, radius, gatesOf(park, radius));
    reserveDisc(context, park.hub, radius + 0.9);
};

/**
 * A queue of rails doubling back across the ground `along` by `across` of `frame`: `lanes` rails, each
 * stopping short of one end so the line zigzags. Returns whether the ground was free.
 */
export const zigzagQueue = (
    context: ChunkContext,
    frame: AxisFrame,
    [from, to]: Vec2,
    [first, last]: Vec2,
    lanes: number,
    gap = 0.9,
): boolean => {
    if (!context.placement.claim(frame.rect([from, to], [first, last]), { borderMargin: 0.4 })) return false;

    const spacing = (last - first) / Math.max(1, lanes - 1);
    for (let lane = 0; lane < lanes; lane++) {
        const across = first + lane * spacing;
        const [start, end] = lane % 2 ? [from + gap, to] : [from, to - gap];
        const [a, b] = [frame.point(start, across), frame.point(end, across)];
        addRailing(context, a, b, context.groundHeight(a), {
            height: 0.95,
            material: railingMaterial,
            postSpacing: 1.3,
        });
    }
    return true;
};

/**
 * Paving round a pool along `outline`, `from` to `to` metres out from its edge, kerbed on the outside except where a
 * trail comes in, with a railing along the water's edge that leaves a gate at each of `gates`.
 */
export const paveShore = (
    context: ChunkContext,
    park: Park,
    outline: readonly Vec2[],
    centre: Vec2,
    [from, to]: Vec2,
    gates: readonly Vec2[],
): void => {
    const lift = context.groundHeight(centre) + pavingLift - 0.005;
    context.mesh.polygon(paving, drawnIn(outline, centre, -to), lift, 'up', [drawnIn(outline, centre, -from)]);
    const edge = [...drawnIn(outline, centre, -to), drawnIn(outline, centre, -to)[0]];
    const beyond = [...drawnIn(outline, centre, -to - kerbWidth), drawnIn(outline, centre, -to - kerbWidth)[0]];
    const nearTrail = (point: Vec2) =>
        park.trails.some((trail) =>
            trail.points.some((other) => distanceBetween(point, other) < park.halfWidth + 0.35),
        );
    addKerb(context, edge, beyond, (point) => !nearTrail(point));
    fencePath(context, drawnIn(outline, centre, -from - 0.25), { closed: true, gates });
};
