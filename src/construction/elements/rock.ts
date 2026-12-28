import { worldConfig } from '../../design/worldConfig';
import { type MaterialKey, repeatMetersOf } from '../../materials/materialCatalog';
import { boundsOf } from '../../shared/geometry';
import { valueNoise } from '../../shared/random';
import { expandRect, rectCenter, rectCorners } from '../../shared/rect';
import { cross } from '../../shared/vectors';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { signedArea } from '../MeshBatcher';
import { glowColorOf } from './lighting';

/**
 * Rock as the ground leaves it: tall masses of jittered outline, stacked in tiers that step and lean, with
 * space kept clear for the ways through; and the pools and fissures cut into the floor between them.
 */

/**
 * A place the rock must stand back from. A disc or a rectangle (grown by `margin`); a `soft` one lets
 * the upper tiers overhang it, down to a fraction of its size.
 */
export type Keepout =
    | { kind: 'disc'; center: Vec2; radius: number; soft: boolean }
    | { kind: 'rect'; rect: Rect; margin: number; soft: boolean };

export const discKeepout = (center: Vec2, radius: number, soft = false): Keepout => ({
    kind: 'disc',
    center,
    radius,
    soft,
});

export const rectKeepout = (rect: Rect, margin: number, soft = false): Keepout => ({
    kind: 'rect',
    rect,
    margin,
    soft,
});

/** Discs `radius` round a trail, close enough to overlap, so the rock leaves a winding way that wide. */
export const trailKeepouts = (trails: readonly { points: readonly Vec2[] }[], radius: number): Keepout[] =>
    trails.flatMap(({ points }) =>
        points
            .filter((_, index) => index % 2 === 0 || index === points.length - 1)
            .map((point) => discKeepout(point, radius, true)),
    );

/** How far a point stands from a keepout's edge at full size; negative inside it. */
export const clearanceFrom = (keepout: Keepout, [x, z]: Vec2): number => {
    if (keepout.kind === 'disc') return Math.hypot(x - keepout.center[0], z - keepout.center[1]) - keepout.radius;

    const rect = expandRect(keepout.rect, keepout.margin);
    const [dx, dz] = [Math.max(rect.x0 - x, 0, x - rect.x1), Math.max(rect.z0 - z, 0, z - rect.z1)];
    if (dx === 0 && dz === 0) return -Math.min(x - rect.x0, rect.x1 - x, z - rect.z0, rect.z1 - z) - 0.01;

    return Math.hypot(dx, dz);
};

/** A keepout's reach for a mass centred on `center`, its size scaled by `give` where soft, never past that centre. */
const reachOf = (keepout: Keepout, center: Vec2, give: number): Keepout => {
    const scale = keepout.soft ? give : 1;
    if (keepout.kind === 'disc') {
        const room = Math.hypot(center[0] - keepout.center[0], center[1] - keepout.center[1]) - 0.15;
        return { ...keepout, radius: Math.min(keepout.radius * scale, room) };
    }
    const [dx, dz] = [
        Math.max(keepout.rect.x0 - center[0], 0, center[0] - keepout.rect.x1),
        Math.max(keepout.rect.z0 - center[1], 0, center[1] - keepout.rect.z1),
    ];
    return { ...keepout, margin: Math.min(keepout.margin * scale, Math.hypot(dx, dz) - 0.15) };
};

/** Whether `point` lies inside a keepout. */
const within = (keepout: Keepout, [x, z]: Vec2): boolean => clearanceFrom(keepout, [x, z]) < 0;

/**
 * The distance along the ray from `center` at `angle`, up to `radius`, before it meets a keepout or the
 * chunk's edge; and whether it met one. Marched the whole way: a ray can cross a narrow way and come out
 * free on its far side.
 */
const marchRay = (
    center: Vec2,
    angle: number,
    radius: number,
    blocked: (point: Vec2) => boolean,
): { distance: number; hit: boolean } => {
    const at = (distance: number): Vec2 => [
        center[0] + Math.cos(angle) * distance,
        center[1] + Math.sin(angle) * distance,
    ];
    for (let step = 0.15; step < radius; step += 0.15) {
        if (!blocked(at(step))) continue;

        let [near, far] = [step - 0.15, step];
        for (let refine = 0; refine < 5; refine++) {
            const middle = (near + far) / 2;
            if (blocked(at(middle))) far = middle;
            else near = middle;
        }
        return { distance: near, hit: true };
    }
    return { distance: radius, hit: false };
};

/**
 * An outline without the points that fell on top of one another, or that double back on the edge before
 * them, which give a surface no direction to face.
 */
const withoutRepeats = (outline: readonly Vec2[]): Vec2[] => {
    let points = [...outline];
    for (let pass = 0; pass < 3; pass++) {
        points = points.filter((point, index) => {
            const before = points[(index + points.length - 1) % points.length];
            const after = points[(index + 1) % points.length];
            if (Math.hypot(point[0] - before[0], point[1] - before[1]) < 0.03) return false;

            const [ax, az, bx, bz] = [
                point[0] - before[0],
                point[1] - before[1],
                after[0] - point[0],
                after[1] - point[1],
            ];
            const [lengthA, lengthB] = [Math.hypot(ax, az), Math.hypot(bx, bz)];
            const turned = (ax * bx + az * bz) / (lengthA * lengthB || 1);
            return !(lengthB > 0 && turned < -0.98);
        });
    }
    return points;
};

/** One stage of a mass: how high it goes, and how it sits on the one below. */
export type RockTier = {
    /** Height of its top above the floor plane. */
    top: number;
    /** Scales the soft keepouts: under 1 the tier overhangs them, over 1 it stands back from them. */
    give?: number;
    /** Scales the mass's size at this tier. */
    scale?: number;
    /** How far the tier's top leans off its foot. */
    shift?: Vec2;
    /** Metres the tier's face is cut back from where the keepouts leave it, wavering: eroded, never flat. */
    back?: number;
    /** Runs up from the tier below without a ledge. */
    sheer?: boolean;
    /** What the tier is cut from, if not the next of the mass's finishes. */
    material?: MaterialKey;
};

export type RockMassOptions = {
    center: Vec2;
    radius: number;
    /** The bottom of the mass: sunk below the floor so its foot never shows. */
    base: number;
    tiers: readonly RockTier[];
    keepouts: readonly Keepout[];
    /** Finishes of the tiers, one after the other round again. */
    materials: readonly MaterialKey[];
    /** Rays its outline is drawn on. */
    sides?: number;
    /** How far its radius varies, as a fraction. */
    roughness?: number;
    /** Hide the top of the highest tier, where it runs into a ceiling. */
    roofed?: boolean;
    /** Whether the lowest tier stops the player. */
    solid?: boolean;
    /** Whether the lowest tier's floor-facing side is drawn, as for a roof seen from beneath. */
    showBottom?: boolean;
    /** Whether it takes its footprint out of the room left for things placed later. */
    reserve?: boolean;
    /** How far the foot is cut back above the floor, so the wall is undercut there; none if omitted. */
    undercut?: number;
};

/** One outline a mass rises through, at height `y` above the floor plane. */
export type RockRing = { y: number; outline: Vec2[] };

/**
 * The foot of a mass: where it stands, for things stuck on its walls, how high it rises, and the outlines
 * it rises through, from the foot up, for what needs its shape higher up.
 */
export type RockFoot = { center: Vec2; outline: Vec2[]; top: number; rings: RockRing[] };

type Ring = { y: number; give: number; scale: number; shift: Vec2; back: number; tier: number };

const unit3 = (v: Vec3, fallback: Vec3): Vec3 => {
    const length = Math.hypot(...v);
    return length < 1e-9 ? fallback : [v[0] / length, v[1] / length, v[2] / length];
};

/**
 * How far round a mass each of its corners stands, in metres, taken over all its rings: one measure from foot to top, so that
 * stains and cracks run on up the rock from ring to ring. The last entry is the whole way round.
 */
const roundTheMass = (grid: readonly (readonly Vec3[])[]): number[] => {
    const count = grid[0].length;
    const spans = [0];
    for (let corner = 0; corner < count; corner++) {
        const lengths = grid.map((ring) => {
            const [a, b] = [ring[corner], ring[(corner + 1) % count]];
            return Math.hypot(b[0] - a[0], b[2] - a[2]);
        });
        spans.push(spans[corner] + Math.max(0.01, lengths.reduce((sum, length) => sum + length, 0) / grid.length));
    }
    return spans;
};

/**
 * A mass of rock lofted through rings of one wavering outline: each ring its own height, size and lean, so
 * the face slants, bulges, undercuts at the foot and steps out in ledges where the beds change, and
 * overhangs or stands back from the places kept clear. Only the foot stops the player; the overhangs start
 * high enough not to touch anyone on the way beneath. Returns the foot.
 */
export const addRockMass = (context: ChunkContext, options: RockMassOptions): RockFoot => {
    const { random, mesh, size } = context;
    const { center, keepouts } = options;
    const count = options.sides ?? 18;
    const rough = options.roughness ?? 0.18;
    const angles = Array.from(
        { length: count },
        (_, index) => ((index + random.range(-0.25, 0.25)) / count) * Math.PI * 2,
    );
    const radii = angles.map(() => options.radius * random.range(1 - rough, 1 + rough));
    const first = random.integer(0, options.materials.length - 1);
    const inset = worldConfig.wallHalfThickness;
    const [ox, oz] = context.origin;
    const rings: Ring[] = [{ y: options.base, give: 1, scale: 1, shift: [0, 0], back: 0, tier: 0 }];
    if (options.undercut)
        rings.push({ y: options.base + 3, give: 1, scale: 0.97, shift: [0, 0], back: options.undercut, tier: 0 });
    let top = options.base;
    options.tiers.forEach((tier, index) => {
        const params = { give: tier.give ?? 1, scale: tier.scale ?? 1, tier: index };
        const back = tier.back ?? random.range(0, 0.25);
        if (index > 0 && !tier.sheer && top < tier.top)
            rings.push({ y: top, ...params, shift: [0, 0], back: back + random.range(0.1, 0.45) });
        rings.push({ y: tier.top, ...params, shift: tier.shift ?? [0, 0], back });
        top = tier.top;
    });
    const wave = (x: number, y: number, z: number) =>
        valueNoise((x + ox) * 0.42 + y * 0.13, (z + oz) * 0.42 - y * 0.09, 17);
    const grid: Vec3[][] = rings.map((ring) => {
        const near = keepouts
            .map((keepout) => reachOf(keepout, center, ring.give))
            .filter((keepout) => clearanceFrom(keepout, center) < options.radius * 2 + 1);
        const blocked = (point: Vec2) =>
            !(point[0] > inset && point[0] < size - inset && point[1] > inset && point[1] < size - inset) ||
            near.some((keepout) => within(keepout, point));
        const origin: Vec2 = [center[0] + ring.shift[0], center[1] + ring.shift[1]];
        const start = blocked(origin) ? center : origin;
        return angles.map((angle, corner): Vec3 => {
            const nominal = radii[corner] * ring.scale;
            const [wx, wz] = [start[0] + Math.cos(angle) * nominal, start[1] + Math.sin(angle) * nominal];
            const swell = wave(wx, ring.y, wz);
            const { distance, hit } = marchRay(start, angle, Math.max(0.4, nominal * (1 + 0.22 * swell)), blocked);
            const pulled = Math.max(0.25, distance - ring.back - (hit ? 0.3 * (0.5 + 0.5 * swell) : 0));
            return [start[0] + Math.cos(angle) * pulled, ring.y, start[1] + Math.sin(angle) * pulled];
        });
    });
    const material = (tier: number) =>
        options.tiers[tier]?.material ?? options.materials[(first + tier) % options.materials.length];
    const [repeatU, repeatV] = repeatMetersOf(material(0));
    const faceNormals = new Map<string, Vec3>();
    const strips = rings.length - 1;
    // Normals per strip corner: smoothed round each ring, and from strip to strip where the face runs on unbroken.
    const normals: Vec3[][][] = Array.from({ length: strips }, () => [
        Array.from({ length: count }, (): Vec3 => [0, 0, 0]),
        Array.from({ length: count }, (): Vec3 => [0, 0, 0]),
    ]);
    const radial = (point: Vec3): Vec3 => unit3([point[0] - center[0], 0, point[2] - center[1]], [1, 0, 0]);
    for (let strip = 0; strip < strips; strip++) {
        for (let i = 0; i < count; i++) {
            const next = (i + 1) % count;
            const [a, b, c, d] = [grid[strip][i], grid[strip][next], grid[strip + 1][next], grid[strip + 1][i]];
            const mid: Vec3 = [(a[0] + c[0]) / 2, 0, (a[2] + c[2]) / 2];
            const out = radial(mid);
            const rise = d[1] - a[1];
            const [reachLow, reachHigh] = [
                Math.hypot(a[0] - center[0], a[2] - center[1]),
                Math.hypot(d[0] - center[0], d[2] - center[1]),
            ];
            const reference: Vec3 = [out[0] * rise, reachLow - reachHigh, out[2] * rise];
            let normal = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]);
            const second = cross([c[0] - b[0], c[1] - b[1], c[2] - b[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]]);
            normal = [normal[0] + second[0], normal[1] + second[1], normal[2] + second[2]];
            if (normal[0] * reference[0] + normal[1] * reference[1] + normal[2] * reference[2] < 0)
                normal = [-normal[0], -normal[1], -normal[2]];
            const face = unit3(normal, unit3(reference, [out[0], 0, out[2]]));
            faceNormals.set(`${strip}:${i}`, face);
            for (const [row, corner] of [
                [0, i],
                [0, next],
                [1, next],
                [1, i],
            ] as const) {
                const sum = normals[strip][row][corner];
                sum[0] += face[0];
                sum[1] += face[1];
                sum[2] += face[2];
            }
        }
    }
    const level = (strip: number) => Math.abs(grid[strip + 1][0][1] - grid[strip][0][1]) < 0.01;
    for (let strip = 0; strip + 1 < strips; strip++) {
        if (level(strip) || level(strip + 1) || rings[strip + 1].tier !== rings[strip + 2].tier) continue;

        for (let i = 0; i < count; i++) {
            const [low, high] = [normals[strip][1][i], normals[strip + 1][0][i]];
            const sum: Vec3 = [low[0] + high[0], low[1] + high[1], low[2] + high[2]];
            normals[strip][1][i] = sum;
            normals[strip + 1][0][i] = [sum[0], sum[1], sum[2]];
        }
    }
    const spans = roundTheMass(grid);
    for (let strip = 0; strip < strips; strip++) {
        const slot = material(rings[strip + 1].tier);
        const flat = level(strip);
        for (let i = 0; i < count; i++) {
            const next = (i + 1) % count;
            const [a, b, c, d] = [grid[strip][i], grid[strip][next], grid[strip + 1][next], grid[strip + 1][i]];
            const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
            const area = Math.hypot(
                ...cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]),
            );
            // Rounded to whole repeats, so the pattern meets itself where it comes full circle.
            const repeats = Math.max(1, Math.round(spans[count] / repeatU)) / spans[count];
            const [u0, u1] = [spans[i] * repeats, spans[i + 1] * repeats];
            if (area < 1e-5 && length < 1e-3) continue;

            const fallback = faceNormals.get(`${strip}:${i}`) ?? [0, 1, 0];
            const at = (row: 0 | 1, corner: number): Vec3 => unit3(normals[strip][row][corner], fallback);
            const uv = (point: Vec3, u: number): Vec2 =>
                flat ? [point[0] / repeatU, point[2] / repeatV] : [u, point[1] / repeatV];
            mesh.smoothQuad(
                slot,
                [a, b, c, d],
                [at(0, i), at(0, next), at(1, next), at(1, i)],
                [uv(a, u0), uv(b, u1), uv(c, u1), uv(d, u0)],
            );
        }
    }
    const foot = withoutRepeats(grid[0].map(([x, , z]): Vec2 => [x, z]));
    const roof = withoutRepeats(grid[grid.length - 1].map(([x, , z]): Vec2 => [x, z]));
    if (!options.roofed && roof.length >= 3 && Math.abs(signedArea(roof)) > 0.2)
        mesh.polygon(material(rings[rings.length - 1].tier), roof, rings[rings.length - 1].y, 'up');
    if (options.showBottom && foot.length >= 3 && Math.abs(signedArea(foot)) > 0.2)
        mesh.polygon(material(0), foot, options.base, 'down');
    const solid = foot.length >= 3 && Math.abs(signedArea(foot)) > 0.2;
    if (solid && options.solid !== false) context.addPolygonCollider(foot);
    if (solid && options.reserve !== false) context.placement.reserve(boundsOf(foot));
    return {
        center,
        outline: solid ? foot : [],
        top: rings[rings.length - 1].y,
        rings: grid.map((ring, index) => ({ y: rings[index].y, outline: ring.map(([x, , z]): Vec2 => [x, z]) })),
    };
};

export type RockFill = {
    keepouts: readonly Keepout[];
    /** About how far apart the masses' centres stand. */
    cell: number;
    /** Where rock stands at all, if not everywhere. */
    where?: (center: Vec2) => boolean;
    /** The tiers of the mass whose centre is at the point. */
    plan: (center: Vec2) => RockTier[];
    materials: readonly MaterialKey[];
    roofed?: boolean;
    sides?: number;
    /** The most the foot of each mass is cut back above the floor. */
    undercut?: number;
};

/**
 * Rock over the ground wherever `where` allows it and the keepouts do not forbid: masses on a loose grid,
 * each overlapping its neighbours so they read as one cliff, and clipped round whatever must stay clear.
 */
export const fillWithRock = (context: ChunkContext, fill: RockFill): RockFoot[] => {
    const { random, size } = context;
    const count = Math.ceil(size / fill.cell);
    const step = size / count;
    const feet: RockFoot[] = [];
    for (let i = 0; i < count; i++) {
        for (let j = 0; j < count; j++) {
            const center: Vec2 = [
                (i + 0.5) * step + random.range(-0.12, 0.12) * step,
                (j + 0.5) * step + random.range(-0.12, 0.12) * step,
            ];
            if (fill.where && !fill.where(center)) continue;
            if (fill.keepouts.some((keepout) => clearanceFrom(keepout, center) < 0.25)) continue;

            feet.push(
                addRockMass(context, {
                    center,
                    radius: step * 0.9,
                    base: context.groundHeight(center) - 1.5,
                    tiers: fill.plan(center),
                    keepouts: fill.keepouts,
                    materials: fill.materials,
                    roofed: fill.roofed,
                    sides: fill.sides,
                    undercut: fill.undercut ? random.range(fill.undercut * 0.4, fill.undercut) : undefined,
                }),
            );
        }
    }
    return feet;
};

/** A closed outline round `center`, `radii` across, turned `turn`, its edge wandering by `rough` of its size. */
export const ragged = (
    context: ChunkContext,
    center: Vec2,
    radii: Vec2,
    { turn = 0, rough = 0.14, corners = 16 }: { turn?: number; rough?: number; corners?: number } = {},
): Vec2[] =>
    Array.from({ length: corners }, (_, index): Vec2 => {
        const angle = (index / corners) * Math.PI * 2;
        const wobble = 1 + context.random.range(-rough, rough);
        const [x, z] = [Math.cos(angle) * radii[0] * wobble, Math.sin(angle) * radii[1] * wobble];
        return [
            center[0] + x * Math.cos(turn) - z * Math.sin(turn),
            center[1] + x * Math.sin(turn) + z * Math.cos(turn),
        ];
    });

/** The floor round a hole in it: the rect it is cut from, minus the outline. */
const mendFloor = (context: ChunkContext, hole: Rect, outline: readonly Vec2[]): void =>
    context.mesh.polygon(context.info.zone.materials.floor, rectCorners(hole), 0, 'up', [outline]);

export type RockPoolOptions = {
    depth: number;
    rim: MaterialKey;
    water: MaterialKey;
    bed?: MaterialKey;
    /** The tubes left burning under its water, if any: the material of their glass. */
    tubes?: MaterialKey;
    /** The floor it keeps to itself, where that is less than the whole rectangle round it: a stream's, say, slantwise. */
    keeps?: readonly Rect[];
};

/**
 * A pool of rainwater or seep sunk in the floor along a ragged outline, shallow enough to climb out of, its water
 * still and dark, or lit from beneath by `tubes` along its foot, the ripples of their light on the rock overhead.
 */
export const addRockPool = (context: ChunkContext, outline: readonly Vec2[], options: RockPoolOptions): void => {
    const hole = expandRect(boundsOf(outline), 0.05);
    context.floorHoles.push(hole);
    context.flatten(expandRect(hole, 0.9));
    for (const rect of options.keeps ?? [expandRect(hole, 0.35)]) context.placement.reserve(rect);
    mendFloor(context, hole, outline);
    const inward = signedArea(outline) > 0 ? 1 : -1;
    const { mesh } = context;
    mesh.wall(options.rim, outline, [-options.depth, 0.04], inward, { closed: true, smooth: true });
    mesh.polygon(options.bed ?? options.rim, outline, -options.depth, 'up');
    mesh.polygon(options.water, outline, worldConfig.waterLevel, 'up');
    context.addFloorPolygon(
        outline.map(([x, z]): Vec3 => [x, -options.depth, z]),
        true,
    );
    const { tubes } = options;
    if (tubes) layTubes(context, outline, options.depth, tubes);
    // Dark under water, it still throws the room's light up off its surface.
    context.addPoolLamps(hole, tubes ? -options.depth * 0.6 : -0.5, {
        color: tubes ? glowColorOf(tubes) : 0,
        candela: tubes ? tubeCandela : 0,
        behavior: steadyLight,
    });
};

/** How strongly the tubes under a pool light its bed, and its ripples the rock. */
const tubeCandela = 12;

/** Fluorescent tubes on the bed of a pool, end to end along the foot of its rim, with gaps where some are missing. */
const layTubes = (context: ChunkContext, outline: readonly Vec2[], depth: number, glass: MaterialKey): void => {
    const middle = rectCenter(boundsOf(outline));
    const inset = ([x, z]: Vec2): Vec3 => [
        middle[0] + (x - middle[0]) * 0.86,
        0.05 - depth,
        middle[1] + (z - middle[1]) * 0.86,
    ];
    outline.forEach((point, index) => {
        if (index % 4 === 3) return;

        const [a, b] = [inset(point), inset(outline[(index + 1) % outline.length])];
        const end = (share: number): Vec3 => [a[0] + (b[0] - a[0]) * share, a[1], a[2] + (b[2] - a[2]) * share];
        context.mesh.tube(glass, end(0.06), end(0.94), 0.022, 6);
    });
};

/** How deep the water at the foot of a crack stands, over anyone's head, and how far under its rim one is still climbed out of. */
const goesUnder = 2;
const climbsFrom = 1.5;

export type FissureOptions = {
    depth: number;
    wall: MaterialKey;
    bed: MaterialKey;
    water: MaterialKey;
    /** How high the water stands, below the floor; left out, deep enough over the bed to go right under. */
    surface?: number;
};

/**
 * A crack in the floor along `outline`, falling `depth` metres to black water no light reaches. Its rim
 * stops only bodies already down in it; guard or bridge it yourself. Whoever falls in is brought back (`world/FallenIn.ts`),
 * but for one whose water stands so near its rim that they climb out.
 */
export const addFissure = (context: ChunkContext, outline: readonly Vec2[], options: FissureOptions): void => {
    const { depth } = options;
    const hole = boundsOf(outline);
    context.floorHoles.push(hole);
    context.flatten(expandRect(hole, 1));
    context.placement.reserve(expandRect(hole, 0.4));
    mendFloor(context, hole, outline);
    const inward = signedArea(outline) > 0 ? 1 : -1;
    const { mesh } = context;
    mesh.wall(options.wall, outline, [-depth, 0], inward, { closed: true, smooth: true });
    mesh.polygon(options.bed, outline, -depth, 'up');
    const surface = options.surface ?? -depth + goesUnder;
    mesh.polygon(options.water, outline, surface, 'up');
    const bed = outline.map(([x, z]): Vec3 => [x, -depth, z]);
    if (surface < -climbsFrom) context.addSunkenBed(bed, surface);
    else context.addFloorPolygon(bed, true);
    outline.forEach((point, index) =>
        context.addSegmentCollider(point, outline[(index + 1) % outline.length], 0.06, {
            bottom: -depth - 1,
            top: -0.02,
        }),
    );
};

/** A spot on the face of a mass of rock: a point at its foot and the unit normal pointing out into the room. */
export type WallSpot = { point: Vec2; normal: Vec2 };

/**
 * Up to `count` spots on the walls of the masses at `feet`, each on one straight stretch of a foot's outline
 * at least `minimum` long and at least 0.6 m from the chunk's own edges, facing away from the mass.
 */
export const pickWallSpots = (
    context: ChunkContext,
    feet: readonly RockFoot[],
    count: number,
    minimum = 0.5,
): WallSpot[] => {
    const { random, size } = context;
    const spots: WallSpot[] = [];
    for (let attempt = 0; attempt < count * 4 && spots.length < count && feet.length; attempt++) {
        const foot = random.pick(feet);
        if (foot.outline.length < 3) continue;

        const index = random.integer(0, foot.outline.length - 1);
        const [a, b] = [foot.outline[index], foot.outline[(index + 1) % foot.outline.length]];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (length < minimum || Math.min(mid[0], mid[1], size - mid[0], size - mid[1]) < 0.6) continue;

        let normal: Vec2 = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
        if (normal[0] * (mid[0] - foot.center[0]) + normal[1] * (mid[1] - foot.center[1]) < 0)
            normal = [-normal[0], -normal[1]];
        spots.push({ point: mid, normal });
    }
    return spots;
};
