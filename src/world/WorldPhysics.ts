import { drawnHeight } from '../construction/terrain';
import { carriedBy, drawnBy } from '../design/seaCurrents';
import { worldConfig } from '../design/worldConfig';
import { boundsOf, closestOnSegment, colliderBounds, distanceBetween, pointInPolygon } from '../shared/geometry';
import { clamp } from '../shared/math';
import { expandRect, rectContains, rectsOverlap } from '../shared/rect';
import { swellAt } from '../shared/swell';
import type { ChunkContents, SeaDraw } from '../types/chunk';
import type { Rect, Vec2, Vec3 } from '../types/geometry';
import type { Collider, FloorRegion } from '../types/world';

/** How the sea takes whoever walks into it: how shallow its edge is before it is water to a step, in metres. */
const seaConfig = { splash: 0.04 } as const;

/** The longest step a body takes at once, in metres. A longer one could carry it over a sliver it cannot step back across. */
export const longestStep = 0.05;

/**
 * How far a body may be squeezed between two things that stop it, what counts as no deeper than before, and how far round
 * it anything that may push at it is looked for, in metres. `aside` is how many times its own radius a step up or down may
 * shift it: further, and it stood inside what pushed it.
 */
const squeezeConfig = { most: 0.04, slack: 0.002, reach: 1, aside: 1.5 } as const;

/** Where physics finds the chunks around a position. */
export type ChunkSource = {
    around: (position: Vec2, radius?: number) => ChunkContents[];
    chunkAt: (position: Vec2) => ChunkContents | undefined;
    /** What moves near a position, such as door leaves, as it stands this moment. */
    moving?: (position: Vec2) => Collider[];
};

/**
 * A floor under a point: its height, whether it lies under water, and the height of that water's surface. On a
 * slide, `downhill` is how far it falls for each metre along `x` and `z`. The bed of a crack is `sunk`: its water lies too
 * far below the rim to climb out of.
 */
export type FloorSample = { height: number; water: boolean; surface: number; downhill?: Vec2; sunk?: true };

const awayFrom = ([x, z]: Vec2, [cx, cz]: Vec2, overlap: number): Vec2 | null => {
    if (overlap <= 0) return null;

    const dx = x - cx;
    const dz = z - cz;
    const distance = Math.hypot(dx, dz);
    return distance > 1e-6 ? [(dx / distance) * overlap, (dz / distance) * overlap] : [overlap, 0];
};

const pushOutOfBox = ([x, z]: Vec2, radius: number, box: Collider & { shape: 'box' }): Vec2 | null => {
    const nearestX = clamp(x, box.x0, box.x1);
    const nearestZ = clamp(z, box.z0, box.z1);
    const distance = Math.hypot(x - nearestX, z - nearestZ);
    if (distance >= radius) return null;
    if (distance > 1e-6) return awayFrom([x, z], [nearestX, nearestZ], radius - distance);

    const exits: Vec2[] = [
        [box.x0 - radius - x, 0],
        [box.x1 + radius - x, 0],
        [0, box.z0 - radius - z],
        [0, box.z1 + radius - z],
    ];
    return exits.reduce((best, exit) => (Math.hypot(...exit) < Math.hypot(...best) ? exit : best));
};

const pushOutOfPolygon = (point: Vec2, radius: number, points: readonly Vec2[]): Vec2 | null => {
    let nearest: Vec2 = points[0];
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (let i = 0; i < points.length; i++) {
        const candidate = closestOnSegment(point, points[i], points[(i + 1) % points.length]);
        const distance = distanceBetween(point, candidate);
        if (distance < nearestDistance) {
            nearest = candidate;
            nearestDistance = distance;
        }
    }
    if (!pointInPolygon(point, points)) return awayFrom(point, nearest, radius - nearestDistance);

    const outward = awayFrom(nearest, point, 1) ?? [1, 0];
    const reach = nearestDistance + radius;
    return [outward[0] * reach, outward[1] * reach];
};

/** How far a circle must move to leave a collider, or `null` when they do not overlap. */
export const pushOut = (point: Vec2, radius: number, collider: Collider): Vec2 | null => {
    switch (collider.shape) {
        case 'circle': {
            const distance = distanceBetween(point, collider.center);
            return awayFrom(point, collider.center, radius + collider.radius - distance);
        }
        case 'segment': {
            const nearest = closestOnSegment(point, collider.from, collider.to);
            const distance = distanceBetween(point, nearest);
            return awayFrom(point, nearest, radius + collider.radius - distance);
        }
        case 'polygon':
            return pushOutOfPolygon(point, radius, collider.points);
        default:
            return pushOutOfBox(point, radius, collider);
    }
};

/** Where a circle at `position` comes to, moved out of each of `colliders` in turn, a few times over. */
const movedOut = (position: Vec2, radius: number, colliders: readonly Collider[]): Vec2 => {
    const moved: Vec2 = [...position];
    for (let pass = 0; pass < 3; pass++) {
        for (const collider of colliders) {
            const push = pushOut(moved, radius, collider);
            if (!push) continue;

            moved[0] += push[0];
            moved[1] += push[1];
        }
    }
    return moved;
};

/** Those of `colliders` that a body somewhere in `rect` may touch, or be pushed against. */
const nearTo = (rect: Rect, colliders: readonly Collider[]): Collider[] => {
    const reach = expandRect(rect, squeezeConfig.reach);
    return colliders.filter((collider) => rectsOverlap(colliderBounds(collider), reach));
};

/** The turns tried to either hand to go along an edge, in radians, and how often the first that clears it is brought closer. */
const edgeConfig = { turns: [0.35, 0.7, 1.05, 1.4], halvings: 5 } as const;

/**
 * Where else a step from `from` to `to` may go along an edge it may not cross, the way that turns it least first: turned
 * aside to either hand until nothing is in its way `reach` metres on, as `isOpen` tells, and as much shorter as it leads away.
 */
export const alongEdge = (from: Vec2, to: Vec2, reach: number, isOpen: (point: Vec2) => boolean): Vec2[] => {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz);
    if (length < 1e-6) return [];

    const at = (turn: number, metres: number): Vec2 => {
        const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
        return [
            from[0] + ((dx * cos - dz * sin) * metres) / length,
            from[1] + ((dx * sin + dz * cos) * metres) / length,
        ];
    };
    const { turns, halvings } = edgeConfig;
    const clears = (turn: number) =>
        [length * Math.cos(turn), length, reach / 2, reach].every((metres) => isOpen(at(turn, metres)));
    return [1, -1]
        .flatMap((hand) => {
            const index = turns.findIndex((turn) => clears(hand * turn));
            if (index < 0) return [];

            let [shut, open]: [number, number] = [turns[index - 1] ?? 0, turns[index]];
            for (let halving = 0; halving < halvings; halving++) {
                const middle = (shut + open) / 2;
                if (clears(hand * middle)) open = middle;
                else shut = middle;
            }
            return [hand * open];
        })
        .sort((one, other) => Math.abs(one) - Math.abs(other))
        .map((turn) => at(turn, length * Math.cos(turn)));
};

/** How far a circle at `position` stands in the deepest of `colliders`. */
const depthIn = (position: Vec2, radius: number, colliders: readonly Collider[]): number =>
    colliders.reduce((deepest, collider) => {
        const push = pushOut(position, radius, collider);
        return push ? Math.max(deepest, Math.hypot(...push)) : deepest;
    }, 0);

/**
 * Whether a collider stops a body `height` tall whose feet are at `feet`: its span must overlap the body
 * above the height the body steps over. Without feet every collider counts. A crouching body is shorter,
 * and passes under what stops it standing.
 */
export const blocksBodyAt = (collider: Collider, feet?: number, height: number = worldConfig.bodyHeight): boolean =>
    feet === undefined ||
    ((collider.bottom ?? Number.NEGATIVE_INFINITY) < feet + height &&
        (collider.top ?? Number.POSITIVE_INFINITY) > feet + worldConfig.maximumStep);

export const regionContains = (region: FloorRegion, point: Vec2): boolean =>
    rectContains(region, point) && (!region.polygon || pointInPolygon(point, region.polygon));

export const regionHeight = ({ plane, height, swell }: FloorRegion, [x, z]: Vec2): number =>
    (plane ? plane[0] + plane[1] * x + plane[2] * z : height) + swellAt(swell, [x, z]);

/**
 * Which of the regions over a point a body with feet at `feet` stands on: the highest it can step onto,
 * so a bridge carries whoever walks onto it while the floor far below carries whoever walks under it.
 * When every region is out of reach the bare `ground` carries them if it is within a step, as under a
 * gallery or a floating stair; otherwise, or without a height, the last region wins, as a basin lists
 * its steps after it. `undefined` when no region covers the point, or the ground wins.
 */
export const chooseFloorRegion = (
    regions: readonly FloorRegion[],
    point: Vec2,
    feet?: number,
    ground?: number,
): FloorRegion | undefined => {
    let last: FloorRegion | undefined;
    let best: FloorRegion | undefined;
    let bestHeight = Number.NEGATIVE_INFINITY;
    for (const region of regions) {
        if (!regionContains(region, point)) continue;

        last = region;
        if (feet === undefined) continue;
        const height = regionHeight(region, point);
        if (height <= feet + worldConfig.maximumStep + 1e-6 && height >= bestHeight) {
            best = region;
            bestHeight = height;
        }
    }
    if (best) return best;
    if (feet !== undefined && ground !== undefined && ground <= feet + worldConfig.maximumStep + 1e-6) return undefined;
    return last;
};

/** Two currents running through each other. */
const together = ([ax, az]: Vec2, [bx, bz]: Vec2): Vec2 => [ax + bx, az + bz];

/**
 * Collision and floor queries over the loaded chunks: 2D on the floor plane, with heights for floors and
 * colliders, so levels can pass over one another.
 */
export class WorldPhysics {
    /** Metres the tide has sunk the sea under its level at rest (`rendering/sea/Tide.ts`). */
    tide = 0;
    /** How far the sea standing in rooms has sunk, in metres, and the door it is drawn to or from while it moves (`design/draining.ts`). */
    drained = 0;
    seaDraws?: SeaDraw;
    /** How the undertow of the great wave draws whoever climbs out of the sea after it, in metres a second (`design/washedUp.ts`). */
    undertow?: Vec2;
    /** How many metres under the sea the brink of its abyss lies. */
    brink = Number.POSITIVE_INFINITY;

    constructor(private readonly chunks: ChunkSource) {}

    /**
     * Moves a circle out of everything it overlaps at the height of `feet`, for a body `height` tall, in a
     * few relaxation passes.
     */
    resolveCircle(position: Vec2, radius: number, feet?: number, height?: number): Vec2 {
        return movedOut(position, radius, this.stopping(position, feet, height));
    }

    /**
     * Where a body `height` tall comes to that steps from where it stands to `to`, out of whatever stops it. It never
     * squeezes in where it does not fit, neither here nor on the floor it would step up or drop to: pushed at from both
     * sides there, it could never step back out. Nor does it step up onto a floor out of its reach. It goes along the edge
     * of such a floor instead, as along a wall, or stays where it is.
     */
    walkCircle(at: Vec3, to: Vec2, radius: number, height?: number): Vec2 {
        const from: Vec2 = [at[0], at[2]];
        const straight = this.stepTo(at, to, radius, height);
        if (straight) return straight;

        // Along an edge, never up to it, over it or to where the next step would go over it: the floor goes on as far as the body reaches.
        const goesOn = (point: Vec2) => Math.abs(this.floorAt(point, at[1]).height - at[1]) <= worldConfig.maximumStep;
        for (const way of alongEdge(from, to, radius, goesOn)) {
            const next = this.stepTo(at, way, radius, height);
            if (next && goesOn(next) && !this.goesOver(at, next, to, radius, height)) return next;
        }
        return from;
    }

    /**
     * Whether a body that stands at `next`, having set out from `from` for `to`, would drop at its next step that way: held at
     * the end of a crack too narrow to fall into, it must not be led along to where it is wide enough.
     */
    private goesOver([x, feet, z]: Vec3, next: Vec2, to: Vec2, radius: number, height?: number): boolean {
        const [dx, dz] = [to[0] - x, to[1] - z];
        const share = longestStep / Math.max(Math.hypot(dx, dz), 1e-6);
        const beyond = this.stepTo(
            [next[0], feet, next[1]],
            [next[0] + dx * share, next[1] + dz * share],
            radius,
            height,
        );
        return !!beyond && this.floorAt(beyond, feet).height < feet - worldConfig.maximumStep;
    }

    /** Where one step to `to` ends, as `walkCircle` has it, or undefined where the floor there is one it cannot go onto. */
    private stepTo([x, feet, z]: Vec3, to: Vec2, radius: number, height?: number): Vec2 | undefined {
        const from: Vec2 = [x, z];
        const near = nearTo(boundsOf([from, to]), this.stopping(from, feet, height));
        const head = feet + (height ?? worldConfig.bodyHeight);
        const isOverhead = ({ bottom = Number.NEGATIVE_INFINITY }: Collider) => bottom > head - worldConfig.maximumStep;
        // Stepping down, the head goes under a lintel with the feet.
        const dip = near.some(isOverhead) ? this.dropAhead(from, to, radius, feet) : 0;
        const colliders = dip ? near.filter(({ bottom = Number.NEGATIVE_INFINITY }) => bottom < head - dip) : near;
        const next = movedOut(to, radius, colliders);
        const squeeze = depthIn(next, radius, colliders);
        // Whoever stands in a tight place already may still go on through it, or out.
        if (squeeze > squeezeConfig.most && squeeze > depthIn(from, radius, colliders) + squeezeConfig.slack)
            return from;

        const reach = feet + worldConfig.maximumStep + 1e-6;
        const floor = this.floorAt(next, feet).height;
        if (floor > reach) return this.floorAt(from, feet).height > reach ? next : undefined;
        // A step down can be taken back.
        if (floor <= feet && floor >= feet - worldConfig.maximumStep) return next;

        // Another height has other walls and ceilings, such as the underside of a stair over the next step up.
        const there = nearTo(boundsOf([next]), this.stopping(next, floor, height));
        const eased = movedOut(next, radius, there);
        const tight = depthIn(eased, radius, there);
        // Eased out through the wall round a pit, it would stand where that pit has no floor.
        const isFloored = this.floorAt(eased, floor).height <= floor + worldConfig.maximumStep + 1e-6;
        const fits =
            isFloored && tight <= squeezeConfig.most && distanceBetween(next, eased) <= radius * squeezeConfig.aside;
        // Whoever is stuck low down may always climb out.
        const climbsOut = floor > feet && depthIn(from, radius, colliders) > squeezeConfig.most;
        return fits || climbsOut ? next : undefined;
    }

    /** How far the floor a body stepping from `from` to `to` comes to next lies under its `feet`, where that is one step down. */
    private dropAhead(from: Vec2, to: Vec2, radius: number, feet: number): number {
        const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
        const reach = radius / Math.max(Math.hypot(dx, dz), 1e-6);
        const drop = feet - this.floorAt([to[0] + dx * reach, to[1] + dz * reach], feet).height;
        return drop > 0 && drop <= worldConfig.maximumStep + 1e-6 ? drop : 0;
    }

    /**
     * The same world held as it is this moment, for a search that asks about one neighbourhood thousands of times: what
     * stands round each spot is looked up once.
     */
    heldStill(): WorldPhysics {
        const spots = new Map<string, ChunkContents[]>();
        const still = new WorldPhysics({
            around: (position) => {
                const [x, z] = position.map(Math.floor);
                const key = `${x},${z}`;
                const known = spots.get(key);
                if (known) return known;

                const spot = { x0: x, z0: z, x1: x + 1, z1: z + 1 };
                const chunks = this.chunks
                    .around(position)
                    .map((chunk) => ({ ...chunk, colliders: nearTo(spot, chunk.colliders) }));
                spots.set(key, chunks);
                return chunks;
            },
            chunkAt: this.chunks.chunkAt,
            moving: this.chunks.moving,
        });
        still.tide = this.tide;
        still.brink = this.brink;
        return still;
    }

    /** What stops a body `height` tall round `position`, its feet at `feet`. */
    private stopping(position: Vec2, feet?: number, height?: number): Collider[] {
        return [
            ...this.chunks.around(position).flatMap((chunk) => chunk.colliders),
            ...(this.chunks.moving?.(position) ?? []),
        ].filter((collider) => blocksBodyAt(collider, feet, height));
    }

    /**
     * Whether any of `points` lies within `radius` of something that stops a body `height` tall with feet at
     * `feet`, such as a wall or a shut door.
     */
    isAnyBlocked(points: readonly Vec2[], feet: number, height?: number, radius = 0.02): boolean {
        if (!points.length) return false;

        // Most of what stands around is nowhere near the points, which a look down a hall asks of dozens of.
        const near = expandRect(boundsOf(points), radius);
        const colliders = [
            ...this.chunks.around(points[0]).flatMap((chunk) => chunk.colliders),
            ...(this.chunks.moving?.(points[0]) ?? []),
        ].filter((collider) => blocksBodyAt(collider, feet, height) && rectsOverlap(colliderBounds(collider), near));
        return points.some((point) => colliders.some((collider) => pushOut(point, radius, collider) !== null));
    }

    /**
     * Whether a body of `radius` at `position`, feet at `feet`, has room to stand up: nothing overhead stops
     * a standing body there that does not stop it crouched.
     */
    hasHeadroom(position: Vec2, radius: number, feet: number): boolean {
        return !this.isAnyBlocked([position], feet, worldConfig.bodyHeight, radius - 0.02);
    }

    /** The world height of the sea in a chunk as the tide has it; none in a chunk that is not the sea's. */
    private seaOver(chunk?: ChunkContents): number | undefined {
        return chunk?.seaLevel === undefined ? undefined : chunk.seaLevel - this.tide;
    }

    /** World height of the water lying on the open ground of `chunk` at a point, as far as it is let out by now. */
    private lyingOn(chunk: ChunkContents | undefined, position: Vec2): number | undefined {
        const lying = chunk?.landWater?.(position);
        return lying === undefined || !chunk?.holdsSea ? lying : lying - this.drained;
    }

    /** How the water of a room carries whoever wades at a point, in metres a second; not at all where none drains out of it. */
    currentAt(position: Vec2): Vec2 {
        const chunk = this.chunks.chunkAt(position);
        // While somebody is letting it out, or it comes back in, it is drawn that way over whatever way it goes already.
        const drawn: Vec2 =
            chunk?.holdsSea && this.seaDraws ? drawnBy(this.seaDraws, position) : (this.undertow ?? [0, 0]);
        if (!chunk?.current) return drawn;

        // The less of it is left there, the less it pulls.
        const [stood, stands] = [chunk.landWater?.(position), this.lyingOn(chunk, position)];
        if (stood === undefined || stands === undefined) return together(carriedBy(chunk.current, position), drawn);

        const left = clamp((stands - chunk.elevation) / (stood - chunk.elevation), 0, 1);
        return together(carriedBy({ ...chunk.current, pace: chunk.current.pace * left }, position), drawn);
    }

    /** How high the floor under a point is drawn, for a paw to be set down on it, for a body with feet at `feet`. */
    drawnFloorAt(position: Vec2, feet?: number): number {
        const chunk = this.chunks.chunkAt(position);
        if (!chunk) return this.floorAt(position, feet).height;

        const region = chooseFloorRegion(chunk.floorRegions, position, feet, chunk.ground(position));
        // The corners of its cell are asked of its own chunk, which knows its ground a little past its border.
        return region ? regionHeight(region, position) : drawnHeight(chunk.ground, position);
    }

    /** The floor under a point for a body with feet at `feet` (see {@link chooseFloorRegion}), or the open ground. */
    floorAt(position: Vec2, feet?: number): FloorSample {
        const chunk = this.chunks.chunkAt(position);
        const ground = chunk?.ground(position) ?? 0;
        const surface = (chunk?.elevation ?? 0) + worldConfig.waterLevel;
        const region = chunk && chooseFloorRegion(chunk.floorRegions, position, feet, ground);
        if (region) {
            const height = regionHeight(region, position);
            if (region.surface !== undefined) return { height, water: true, surface: region.surface, sunk: true };

            const standing = region.water ? undefined : this.lyingOn(chunk, position);
            if (standing !== undefined && height < standing - seaConfig.splash)
                return { height, water: true, surface: standing };

            const sea = this.seaOver(chunk);
            const floor =
                sea !== undefined && !region.water
                    ? { height, water: height < sea - seaConfig.splash, surface: sea }
                    : { height, water: region.water, surface };
            if (!region.slide || !region.plane) return floor;
            return { ...floor, downhill: [-region.plane[1], -region.plane[2]] };
        }

        const sea = this.seaOver(chunk);
        if (sea !== undefined && ground < sea - seaConfig.splash) return { height: ground, water: true, surface: sea };

        const lying = this.lyingOn(chunk, position);
        if (lying !== undefined && ground < lying - seaConfig.splash)
            return { height: ground, water: true, surface: lying };

        return { height: ground, water: false, surface };
    }
}
