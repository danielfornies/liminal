import { turnsToward } from '../../design/archetypes/recipes';
import { type MaterialKey, repeatMetersOf } from '../../materials/materialCatalog';
import { clamp, lerp } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import { rectContains } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { planarUv } from '../MeshBatcher';
import { wallHeadOf } from '../softening';
import { soilAt } from '../terrain';

/**
 * Which way something went through a floor or a wall: `driven` into it from the room, so the surface dishes
 * round it, or `bursting` out of it, so the surface heaves up round it and is thrown wide.
 */
export type BreachSense = 'driven' | 'bursting';

export type BreachOptions = {
    /** Half the thing's width where it meets the surface, along the frame's x and z (along the wall and up it). */
    radii: Vec2;
    sense: BreachSense;
    /** How far from its middle the broken ring may reach along the same axes: the floor kept free round it. */
    reach: Vec2;
};

/** How a surface gives way: hard floors and walls break into slabs, turf tears into sods, sand heaps up. */
type Give = 'slabs' | 'sods' | 'sand';

/**
 * A surface about to break, in a frame whose y points out of it: what its face is at each point, what lies
 * under it, how it gives, which way it faced in the chunk, where it goes on whole, and how far a slab may sit.
 */
type Surface = {
    face: (point: Vec2) => MaterialKey;
    core: MaterialKey;
    give: Give;
    normal: Vec3;
    holds: (point: Vec2) => boolean;
    fit: (point: Vec2) => Vec2;
};

/** The ring of broken surface: its middle, the thing's half-widths, and how far out the breakage runs. */
type Ring = { center: Vec2; inner: Vec2; outer: Vec2; sense: BreachSense };

/** A slab of the broken ring, and how far out its near and far edges lie, from 0 at the thing to 1 at the ring's edge. */
type Slab = { outline: Vec2[]; near: number; far: number };

/** Grounds that only heap and slide, never break into slabs. */
const looseGrounds: readonly MaterialKey[] = [
    'sand',
    'canyonSand',
    'caveSand',
    'amberSand',
    'amberSandFloor',
    'gravel',
];

/** Grounds that break into crusted plates over sand. */
const crustedGrounds: readonly MaterialKey[] = ['saltCrust'];

/** How far slabs sit above the whole surface at their lowest, so the two never flicker through each other. */
const lift = 0.006;

/** The breakage seeded by where it is in the world, so no room's own stream is drawn from. */
const breachRandom = (context: ChunkContext, center: Vec2): SeededRandom => {
    const [x, y, z] = context.mesh.toChunk([center[0], 0, center[1]]);
    const { worldSeed, coordinates } = context.info;
    return new SeededRandom(
        hash(
            worldSeed,
            coordinates.x,
            coordinates.z,
            'breach',
            Math.round(x * 97),
            Math.round(y * 89),
            Math.round(z * 83),
        ),
    );
};

const pointOnRing = ({ center, inner, outer }: Ring, angle: number, t: number, scale = 1): Vec2 => [
    center[0] + Math.cos(angle) * lerp(inner[0], outer[0], t) * scale,
    center[1] + Math.sin(angle) * lerp(inner[1], outer[1], t) * scale,
];

const meanOf = ([a, b]: Vec2): number => (a + b) / 2;

const centroidOf = (outline: readonly Vec2[]): Vec2 => [
    outline.reduce((sum, [x]) => sum + x, 0) / outline.length,
    outline.reduce((sum, [, z]) => sum + z, 0) / outline.length,
];

/** Each point drawn `gap` towards the middle of its outline, opening the crack between neighbours. */
const shrunk = (outline: readonly Vec2[], gap: number): Vec2[] => {
    const [cx, cz] = centroidOf(outline);
    return outline.map(([x, z]): Vec2 => {
        const distance = Math.hypot(cx - x, cz - z);
        const t = distance > gap * 2 ? gap / distance : 0.5;
        return [x + (cx - x) * t, z + (cz - z) * t];
    });
};

/**
 * The ring broken into slabs: cracks run out from the thing, kinked halfway, and where the ring is wide a
 * second crack runs round it, so each wedge breaks in two. Now and then a slab is gone altogether.
 */
const slabsOf = (random: SeededRandom, ring: Ring): Slab[] => {
    const width = meanOf(ring.outer) - meanOf(ring.inner);
    const middle = meanOf(ring.inner) + width / 2;
    const count = clamp(Math.round((Math.PI * 2 * middle) / (width * 1.25)), 5, 12);
    const phase = random.range(0, Math.PI * 2);
    const angles = Array.from(
        { length: count },
        (_, index) => phase + ((index + random.range(-0.28, 0.28)) / count) * Math.PI * 2,
    );
    const split = width > 0.9 ? random.range(0.4, 0.6) : undefined;
    const at = (angle: number, t: number, wobble: number) =>
        pointOnRing(ring, angle, t, 1 + random.range(-wobble, wobble));
    const cracks = angles.map((angle) => {
        const kink = random.range(-0.45, 0.45) / count;
        return [at(angle, 0, 0.05), at(angle + kink, split ?? 0.5, 0.04), at(angle, 1, 0.1)];
    });
    const slabs: Slab[] = [];
    for (let index = 0; index < count; index++) {
        const [from, to] = [angles[index], index + 1 < count ? angles[index + 1] : angles[0] + Math.PI * 2];
        const arc = (t: number, points: number, wobble: number) =>
            Array.from({ length: points }, (_, k) => at(lerp(from, to, (k + 1) / (points + 1)), t, wobble));
        const [a, b] = [cracks[index], cracks[(index + 1) % count]];
        const near = arc(0, 1, 0.05);
        const far = arc(1, 2, 0.1);
        if (split === undefined) {
            slabs.push({ outline: [...a, ...far, ...[...b].reverse(), ...near.reverse()], near: 0, far: 1 });
            continue;
        }
        const across = arc(split, 1, 0.05);
        slabs.push({ outline: [a[0], a[1], ...across, b[1], b[0], ...near.reverse()], near: 0, far: split });
        slabs.push({ outline: [a[1], a[2], ...far, b[2], b[1], ...[...across].reverse()], near: split, far: 1 });
    }
    return slabs.filter(() => !random.chance(ring.sense === 'bursting' ? 0.08 : 0.04));
};

/**
 * A slab of the surface at the heights `heightAt` gives it: its face on top, textured where it lay before it
 * broke so its tiles still line up, and its broken edges in the stuff beneath, down into the surface.
 */
const drawSlab = (
    context: ChunkContext,
    surface: Surface,
    outline: readonly Vec2[],
    heightAt: (point: Vec2) => number,
    bottom: number,
): void => {
    const { mesh } = context;
    const centroid = centroidOf(outline);
    const material = surface.face(centroid);
    const repeat = repeatMetersOf(material);
    const uv = ([x, z]: Vec2): Vec2 => {
        const [cx, cy, cz] = mesh.toChunk([x, 0, z]);
        return planarUv([cx + context.origin[0], cy, cz + context.origin[1]], surface.normal, repeat);
    };
    const top = (point: Vec2): Vec3 => [point[0], heightAt(point), point[1]];
    const middle = top(centroid);
    outline.forEach((point, index) => {
        const next = outline[(index + 1) % outline.length];
        const [a, b] = [top(point), top(next)];
        const [ux, uy, uz] = [a[0] - middle[0], a[1] - middle[1], a[2] - middle[2]];
        const [vx, vy, vz] = [b[0] - middle[0], b[1] - middle[1], b[2] - middle[2]];
        const cross: Vec3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        const length = Math.hypot(...cross);
        if (length < 1e-9) return;

        const sign = cross[1] < 0 ? -1 : 1;
        const normal: Vec3 = [(cross[0] / length) * sign, (cross[1] / length) * sign, (cross[2] / length) * sign];
        mesh.triangle(material, [middle, a, b], normal, [uv(centroid), uv(point), uv(next)]);
        const [ex, ez] = [next[0] - point[0], next[1] - point[1]];
        const edge = Math.hypot(ex, ez);
        if (edge < 1e-6) return;

        const facing = (point[0] + next[0]) / 2 - centroid[0];
        const facingZ = (point[1] + next[1]) / 2 - centroid[1];
        const outward = ez * facing - ex * facingZ > 0 ? 1 : -1;
        mesh.quad(
            surface.core,
            [a, b, [next[0], bottom, next[1]], [point[0], bottom, point[1]]],
            [(ez / edge) * outward, 0, (-ex / edge) * outward],
        );
    });
};

/** One straight length of a crack from `from` to `to`, `widths` across at each end, just proud of the surface. */
const crackLength = (context: ChunkContext, from: Vec2, to: Vec2, [near, far]: Vec2): void => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (length < 1e-6) return;

    const [nx, nz] = [-(to[1] - from[1]) / length, (to[0] - from[0]) / length];
    context.mesh.quad(
        'darkPaint',
        [
            [from[0] + nx * near, 0.0045, from[1] + nz * near],
            [to[0] + nx * far, 0.0045, to[1] + nz * far],
            [to[0] - nx * far, 0.0045, to[1] - nz * far],
            [from[0] - nx * near, 0.0045, from[1] - nz * near],
        ],
        [0, 1, 0],
    );
};

/** A thin dark crack from `start` wandering out along `angle` for `length`, tapering from `width`, now and then forking. */
const drawCrack = (
    context: ChunkContext,
    random: SeededRandom,
    surface: Surface,
    start: Vec2,
    [angle, length]: Vec2,
    width: number,
): void => {
    const steps = 4;
    let [point, heading, breadth] = [start, angle, width];
    for (let step = 0; step < steps; step++) {
        heading += random.range(-0.45, 0.45);
        const reach = (length / steps) * random.range(0.7, 1.3);
        const next: Vec2 = [point[0] + Math.cos(heading) * reach, point[1] + Math.sin(heading) * reach];
        if (!surface.holds(next)) return;

        const narrower = breadth * random.range(0.55, 0.8);
        crackLength(context, point, next, [breadth, narrower]);
        if (step === 1 && random.chance(0.3)) {
            const fork = heading + random.range(0.5, 0.9) * (random.chance(0.5) ? 1 : -1);
            drawCrack(context, random, surface, next, [fork, length * 0.4], narrower);
        }
        [point, breadth] = [next, narrower];
    }
};

/**
 * Cracks running on from the ring into the whole surface; round something driven in, one more running part
 * of the way round it, where the surface bent before it gave.
 */
const crackBeyond = (context: ChunkContext, random: SeededRandom, surface: Surface, ring: Ring): void => {
    const width = meanOf(ring.outer) - meanOf(ring.inner);
    const crackWidth = clamp(width * 0.025, 0.006, 0.03);
    const count = Math.round(clamp((Math.PI * 2 * meanOf(ring.outer)) / (width * 1.25), 5, 12));
    for (let index = 0; index < count; index++) {
        if (!random.chance(ring.sense === 'driven' ? 0.75 : 0.6)) continue;

        const angle = random.range(0, Math.PI * 2);
        const start = pointOnRing(ring, angle, 1, 1.02);
        if (surface.holds(start))
            drawCrack(context, random, surface, start, [angle, width * random.range(0.5, 1.5)], crackWidth);
    }
    if (ring.sense !== 'driven') return;

    const [from, sweep, t] = [random.range(0, Math.PI * 2), random.range(0.8, 2), random.range(1.25, 1.5)];
    const steps = 8;
    for (let step = 0; step < steps; step++) {
        const wobble = () => 1 + random.range(-0.03, 0.03);
        const p = pointOnRing(ring, from + (sweep * step) / steps, t, wobble());
        const q = pointOnRing(ring, from + (sweep * (step + 1)) / steps, t, wobble());
        if (!surface.holds(p) || !surface.holds(q)) return;

        // Widest in the middle of its run, closing at both ends.
        const taper = (k: number) => crackWidth * 0.6 * Math.sin((Math.PI * k) / steps);
        crackLength(context, p, q, [taper(step), taper(step + 1)]);
    }
};

/** How high the ring stands at `t` across it: heaved up at the thing when bursting, raised at its lip when driven. */
const profileOf = (random: SeededRandom, ring: Ring): ((t: number) => number) => {
    const inner = meanOf(ring.inner);
    const width = meanOf(ring.outer) - inner;
    if (ring.sense === 'bursting') {
        const heave = Math.min(width * random.range(0.35, 0.6), 0.2 + inner * 0.25);
        return (t) => heave * (1 - t) ** 1.2;
    }
    const lip = Math.min(width * random.range(0.08, 0.16), 0.25);
    return (t) => lip * Math.max(0, t) ** 0.8;
};

/**
 * How high each point of a slab stands, tipped as one piece: from its near edge to its far edge as the
 * ring's `profile` has it there, give or take, and rocked a little to one side.
 */
const tipOf = (
    random: SeededRandom,
    ring: Ring,
    profile: (t: number) => number,
    slab: Slab,
    outline: readonly Vec2[],
): ((point: Vec2) => number) => {
    const centroid = centroidOf(outline);
    const outward = Math.hypot(centroid[0] - ring.center[0], centroid[1] - ring.center[1]) || 1;
    const [dx, dz] = [(centroid[0] - ring.center[0]) / outward, (centroid[1] - ring.center[1]) / outward];
    const along = ([x, z]: Vec2) => (x - ring.center[0]) * dx + (z - ring.center[1]) * dz;
    const across = ([x, z]: Vec2) => (x - centroid[0]) * -dz + (z - centroid[1]) * dx;
    const [nearest, farthest] = [Math.min(...outline.map(along)), Math.max(...outline.map(along))];
    const span = Math.max(farthest - nearest, 1e-3);
    const breadth = Math.max(...outline.map((point) => Math.abs(across(point))), 1e-3);
    const near = profile(slab.near) * random.range(0.7, 1.15);
    const far = profile(slab.far) * random.range(0.7, 1.15);
    const rock = random.range(-0.3, 0.3) * Math.max(near, far);
    return (point) =>
        lift + Math.max(0, lerp(near, far, (along(point) - nearest) / span) + (rock * across(point)) / breadth);
};

/** Here and there a bent rod of the reinforcing, standing out of a heaved slab's broken edge. */
const showRebar = (context: ChunkContext, random: SeededRandom, ring: Ring, profile: (t: number) => number): void => {
    for (let rod = random.integer(0, 3); rod > 0; rod--) {
        const angle = random.range(0, Math.PI * 2);
        const [x, z] = pointOnRing(ring, angle, 0.08);
        const rise = profile(0.08) * 0.5;
        const reach = random.range(0.08, 0.25);
        context.mesh.tube(
            'metalRust',
            [x, rise, z],
            [x - Math.cos(angle) * reach, rise + random.range(0.08, 0.3), z - Math.sin(angle) * reach],
            0.007,
            4,
        );
    }
};

/** The ring broken into slabs, or torn sods, each tipped as the force left it, cracks running on beyond. */
const breakIntoSlabs = (context: ChunkContext, random: SeededRandom, surface: Surface, ring: Ring): void => {
    const width = meanOf(ring.outer) - meanOf(ring.inner);
    const profile = profileOf(random, ring);
    const sods = surface.give === 'sods';
    const gap = clamp(width * (sods ? 0.035 : 0.02), 0.008, 0.05);
    // Under the slabs, the stuff beneath shows through every crack.
    const edge = Array.from({ length: 24 }, (_, index) =>
        surface.fit(pointOnRing(ring, (index / 24) * Math.PI * 2, 1, 1.04)),
    );
    context.mesh.polygon(surface.core, edge, 0.003, 'up');
    for (const slab of slabsOf(random, ring)) {
        const outline = shrunk(slab.outline, gap).map(surface.fit);
        drawSlab(context, surface, outline, tipOf(random, ring, profile, slab, outline), sods ? -0.08 : -0.03);
    }
    if (sods) return;

    crackBeyond(context, random, surface, ring);
    if (ring.sense === 'bursting' && surface.core === 'concrete') showRebar(context, random, ring, profile);
};

/** Sand only heaps: thrown up in mounds round something bursting out, or pushed up in a lip round something driven in. */
const heapSand = (context: ChunkContext, random: SeededRandom, surface: Surface, ring: Ring): void => {
    const width = meanOf(ring.outer) - meanOf(ring.inner);
    const profile = profileOf(random, ring);
    const heaps = random.integer(7, 10);
    const phase = random.range(0, Math.PI * 2);
    for (let heap = 0; heap < heaps; heap++) {
        const angle = phase + ((heap + random.range(-0.3, 0.3)) / heaps) * Math.PI * 2;
        const t = ring.sense === 'bursting' ? random.range(0, 0.45) : random.range(0.45, 0.8);
        const height = Math.max(
            0.05,
            (ring.sense === 'bursting' ? profile(t) : profile(1) * 1.6) * random.range(0.8, 1.2),
        );
        const [x, z] = pointOnRing(ring, angle, t);
        context.mesh.ellipsoid(
            surface.face([x, z]),
            [x, -height * 0.4, z],
            [width * random.range(0.35, 0.55), height * 1.4, width * random.range(0.25, 0.4)],
            [0, 1, 0],
            -angle,
            8,
        );
    }
};

/** The chips a breakage throws about: broken core and shards of the face, or clods of earth from turf. */
const scatterChips = (
    context: ChunkContext,
    random: SeededRandom,
    surface: Surface,
    count: number,
    grain: number,
    spot: () => Vec2 | undefined,
): void => {
    const { mesh } = context;
    for (let chip = 0; chip < count; chip++) {
        const point = spot();
        if (!point || !surface.holds(point)) continue;

        const size = grain * random.range(0.4, 1.1);
        if (surface.give === 'sods') {
            mesh.ellipsoid(
                surface.core,
                [point[0], size * 0.25, point[1]],
                [size * 0.8, size * 0.5, size * 0.7],
                [0, 1, 0],
                random.range(0, Math.PI),
                5,
            );
            continue;
        }
        const shard = random.chance(0.4);
        const dims: Vec3 = shard
            ? [size * random.range(1, 1.6), Math.min(0.03, size * 0.25), size * random.range(0.7, 1.3)]
            : [size * random.range(0.6, 1.3), size * random.range(0.35, 0.8), size * random.range(0.5, 1.1)];
        mesh.orientedBox(shard ? surface.face(point) : surface.core, [point[0], dims[1] * 0.42, point[1]], dims, [
            random.range(-0.35, 0.35),
            random.range(0, Math.PI),
            random.range(-0.35, 0.35),
        ]);
    }
};

/** The surface breaking round the thing, in a frame whose y points out of it, and crumbs packed round its foot. */
const breakSurface = (context: ChunkContext, random: SeededRandom, surface: Surface, ring: Ring): void => {
    if (surface.give === 'sand') heapSand(context, random, surface, ring);
    else breakIntoSlabs(context, random, surface, ring);
    if (surface.give === 'sand') return;

    const grain = clamp(meanOf(ring.inner) * 0.08, 0.03, 0.16);
    scatterChips(context, random, surface, random.integer(8, 14), grain * 0.7, () =>
        surface.fit(pointOnRing(ring, random.range(0, Math.PI * 2), random.range(-0.05, 0.12))),
    );
};

/** The ring round a thing `radii` across: as wide as its size asks, give or take, but no further than `reach`. */
const ringOf = (random: SeededRandom, options: BreachOptions, center: Vec2, widening: number, limits: Vec2): Ring => {
    const width = clamp(meanOf(options.radii) * widening, ...limits) * random.range(0.85, 1.2);
    const outer = (axis: 0 | 1) =>
        Math.max(options.radii[axis] + 0.15, Math.min(options.radii[axis] + width, options.reach[axis]));
    return { center, inner: options.radii, outer: [outer(0), outer(1)], sense: options.sense };
};

/** The floor or the open ground at `center` in the current frame, as it breaks, or nothing over a hole. */
const floorSurface = (context: ChunkContext, center: Vec2): Surface | undefined => {
    const { mesh } = context;
    const [cx, , cz] = mesh.toChunk([center[0], 0, center[1]]);
    if (context.floorHoles.some((hole) => rectContains(hole, [cx, cz]))) return undefined;

    const soil = context.terrain.ground && soilAt(context.terrain, [cx, cz]);
    const face = soil ?? context.info.zone.materials.floor;
    const give: Give = looseGrounds.includes(face) ? 'sand' : !soil || crustedGrounds.includes(soil) ? 'slabs' : 'sods';
    const margin = 0.15;
    return {
        face: () => face,
        core: give === 'sods' ? 'peat' : soil ? 'sand' : 'concrete',
        give,
        normal: [0, 1, 0],
        holds: ([x, z]) => {
            const [px, , pz] = mesh.toChunk([x, 0, z]);
            const inside = px > margin && pz > margin && px < context.size - margin && pz < context.size - margin;
            return (
                inside &&
                !context.floorHoles.some((hole) => rectContains(hole, [px, pz])) &&
                !context.stairwells.some((well) => rectContains(well, [px, pz]))
            );
        },
        fit: (point) => point,
    };
};

/**
 * The floor breaking round something gone through it at `placement`, drawn in a frame of its own on the
 * ground there, outside the thing's frame so the dream never takes the floor apart with it. `center` is
 * where the thing meets the floor in that frame, when not at its origin. Something bursting up through it
 * stops a body at the heave.
 */
export const addFloorBreach = (
    context: ChunkContext,
    placement: PropPlacement,
    options: BreachOptions & { center?: Vec2 },
): void => {
    const { position } = placement;
    const frame: PropPlacement = {
        position,
        turns: placement.turns,
        pose: { yaw: placement.pose?.yaw ?? 0 },
        elevation: context.groundHeight(position),
        decay: 'whole',
    };
    context.withFrame(frame, () => {
        const center = options.center ?? [0, 0];
        const surface = floorSurface(context, center);
        if (!surface) return;

        const random = breachRandom(context, center);
        const ring = ringOf(random, options, center, 0.6, [0.3, 2.2]);
        breakSurface(context, random, surface, ring);
        // Chips thrown wide by something bursting out; a few spat out round something driven in.
        const bursting = options.sense === 'bursting';
        const grain = clamp(meanOf(options.radii) * 0.1, 0.04, 0.2);
        const thrown = () => random.range(0, Math.PI * 2);
        const far = () => (bursting ? random.range(1.05, 1.9) : random.range(1, 1.3));
        if (surface.give !== 'sand')
            scatterChips(
                context,
                random,
                surface,
                bursting ? random.integer(10, 18) : random.integer(3, 7),
                grain,
                () => pointOnRing(ring, thrown(), 1, far()),
            );
        if (!bursting) return;

        const heave = meanOf(options.radii) + (meanOf(ring.outer) - meanOf(options.radii)) * 0.35;
        const radius = Math.min(heave, Math.min(...options.reach) - 0.2);
        context.addCircleCollider(center, Math.max(Math.min(...options.radii), radius));
    });
};

/**
 * The edge wall at `side`, `along` it, as it breaks round a point `height` up it, in a frame whose x runs
 * along the wall and whose z runs down it from that point.
 */
const wallSurface = (context: ChunkContext, side: Side, along: number, height: number): Surface => {
    const { wallLower, wallUpper } = context.info.zone.materials;
    const { wainscotHeight } = context.info.zone;
    const room = wallHeadOf(context).springing - 0.08;
    const sideways = Math.min(along, context.size - along) - 0.35;
    const [nx, , nz] = wallFaceNormal(side);
    return {
        face: ([, down]) => (height - down < wainscotHeight ? wallLower : wallUpper),
        core: 'concrete',
        give: 'slabs',
        normal: [nx, 0, nz],
        holds: ([across, down]) => Math.abs(across) < sideways && height - down > 0.03 && height - down < room,
        fit: ([across, down]) => [clamp(across, -sideways, sideways), clamp(down, height - room, height - 0.03)],
    };
};

/**
 * What broke off a wall, lying on the floor at its foot in a frame whose z runs out into the room: a heap
 * under the hole, and chips thrown out across the floor, far from something bursting out.
 */
const fallenAtFoot = (context: ChunkContext, random: SeededRandom, wall: Surface, ring: Ring): void => {
    const floor: Surface = {
        ...wall,
        face: () => wall.face([0, 0]),
        holds: ([across]) => wall.holds([across, 0]),
        normal: [0, 1, 0],
    };
    const bursting = ring.sense === 'bursting';
    const [spread, size] = [ring.outer[0], meanOf(ring.outer)];
    const grain = clamp(meanOf(ring.inner) * 0.1, 0.04, 0.18);
    scatterChips(context, random, floor, random.integer(4, 8), grain * 1.4, () => [
        random.range(-spread, spread) * 0.8,
        random.range(0.04, 0.35),
    ]);
    scatterChips(context, random, floor, bursting ? random.integer(10, 18) : random.integer(4, 8), grain, () => [
        random.range(-spread, spread) * 1.3,
        bursting ? random.range(0.05, 0.5 + size * 1.2) : random.range(0.04, 0.6),
    ]);
};

/**
 * The edge wall at `side` breaking round something gone through it, `along` the wall with its middle at
 * `height`: slabs of the wall standing out of it or pressed into it, and what broke off fallen to the floor
 * at its foot. `radii` run along the wall and up it.
 */
export const addWallBreach = (
    context: ChunkContext,
    side: Side,
    along: number,
    height: number,
    options: BreachOptions,
): void => {
    const [x, , z] = wallFacePoint(side, along, 0);
    const [nx, , nz] = wallFaceNormal(side);
    context.withFrame({ position: [x, z], turns: turnsToward([nx, nz]), elevation: 0, decay: 'whole' }, () => {
        const random = breachRandom(context, [0, 0.01]);
        const surface = wallSurface(context, side, along, height);
        const ring = ringOf(random, options, [0, 0], 0.55, [0.25, 1.6]);
        context.mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { pitch: Math.PI / 2 } },
            () => breakSurface(context, random, surface, ring),
            height,
        );
        fallenAtFoot(context, random, surface, ring);
    });
};
