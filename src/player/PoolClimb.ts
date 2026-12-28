import { worldConfig } from '../design/worldConfig';
import { clamp } from '../shared/math';
import type { Vec2, Vec3 } from '../types/geometry';
import type { WorldPhysics } from '../world/WorldPhysics';
import { curveThrough } from './motion';

const climb = {
    /** Seconds to get out: some for any edge and more for each metre of it, up to `longest`. */
    seconds: { any: 0.45, perMeter: 1.6, longest: 3.2 },
    /** Onto a ledge still under water, the water carries the body: the share of those seconds it takes. */
    afloat: 0.5,
    /**
     * How near the wall the body comes before it takes hold of the edge: near enough where rock holds the body off it, as in a
     * crack in the ground, whose sides stand a hand's breadth nearer than their edge.
     */
    reach: 0.4,
    /** How finely the ground ahead is felt for an edge. */
    feels: 0.04,
    /** How far past the edge the body may come to stand, the best first. */
    landings: [0.35, 0.2, 0.02],
    /** The least it comes to stand above where it climbed from, as the ground may fall again behind the edge. */
    lowest: 0.3,
    /** How squarely the body must push at the wall to climb it, as the cosine of the angle. */
    squareness: 0.5,
    /** How far to either side of the way it pushes, in radians, an edge must run on to be faced squarely whatever lies round it. */
    facing: Math.PI / 6,
    /** Shares of the climb at which a knee, then a foot, comes down on the edge. */
    footfalls: [0.64, 0.92],
} as const;

/**
 * How the body gets out, by the share of the climb gone by. It sinks a little to spring, heaves up on its arms,
 * sags, gets a knee over the edge, leans in over it and stands up. `rise` and `forward` are shares of the way;
 * `lower` is metres the eyes are below standing, `nod` and `roll` radians.
 */
const poses = {
    rise: [
        [0, 0],
        [0.14, -0.05],
        [0.42, 0.62],
        [0.54, 0.56],
        [0.8, 0.96],
        [1, 1],
    ],
    forward: [
        [0, 0],
        [0.4, 0.08],
        [0.72, 0.6],
        [1, 1],
    ],
    lower: [
        [0, 0],
        [0.42, 0.12],
        [0.7, 0.36],
        [1, 0],
    ],
    nod: [
        [0, 0],
        [0.2, 0.1],
        [0.58, 0.26],
        [1, 0],
    ],
    roll: [
        [0, 0],
        [0.3, -0.02],
        [0.56, 0.06],
        [0.78, -0.035],
        [1, 0],
    ],
} satisfies Record<string, Vec2[]>;

export type ClimbPose = { position: Vec3; lower: number; nod: number; roll: number };

/** Whether the floor at `point` is too high to step onto from `feet`, as a pool's edge is from its floor. */
export const isLedge = (physics: WorldPhysics, point: Vec2, feet: number): boolean =>
    physics.floorAt(point, feet).height > feet + worldConfig.maximumStep;

/** Whether a body at `position` going `direction` comes to a ledge within reach, though the ground may fall again behind it. */
const facesLedge = (physics: WorldPhysics, [x, y, z]: Vec3, [dx, dz]: Vec2): boolean => {
    for (let ahead: number = climb.reach; ahead > 0; ahead -= climb.feels)
        if (isLedge(physics, [x + dx * ahead, z + dz * ahead], y)) return true;
    return false;
};

/** Where a body at `position` going `direction` would stand past the first ledge, if there is room for it. */
const landingAlong = (
    physics: WorldPhysics,
    [x, y, z]: Vec3,
    [dx, dz]: Vec2,
    { surface, radius }: { surface: number; radius: number },
): Vec3 | undefined => {
    const at = (distance: number): Vec2 => [x + dx * distance, z + dz * distance];
    let edge = 0;
    while (!isLedge(physics, at(edge), y)) {
        edge += climb.feels;
        if (edge > climb.reach * 2) return undefined;
    }
    for (const past of climb.landings) {
        const point = at(edge + past);
        // Reached for from the water's surface: the pool's edge, not a gallery over it.
        const { height } = physics.floorAt(point, surface);
        if (height <= y + climb.lowest) continue;

        if (!physics.isAnyBlocked([point], height, worldConfig.crouch.bodyHeight, radius - 0.02))
            return [point[0], height, point[1]];
    }
    return undefined;
};

/**
 * Where a body of `radius` standing in water at `position`, pushing towards `wish` (of length 1), climbs out:
 * straight over the edge it faces, or `undefined` where it faces none or something stands in the way.
 */
export const wayOut = (
    physics: WorldPhysics,
    position: Vec3,
    wish: Vec2,
    body: { surface: number; radius: number },
): Vec3 | undefined => {
    if (!facesLedge(physics, position, wish)) return undefined;

    // The edge's own direction: the middle of all the ways out around the body.
    let [sumX, sumZ] = [0, 0];
    for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2;
        const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
        if (!facesLedge(physics, position, [dx, dz])) continue;
        if (!landingAlong(physics, position, [dx, dz], body)) continue;

        sumX += dx;
        sumZ += dz;
    }
    const length = Math.hypot(sumX, sumZ);
    if (length > 1e-3) {
        const outward: Vec2 = [sumX / length, sumZ / length];
        if (outward[0] * wish[0] + outward[1] * wish[1] < climb.squareness) {
            // Where the edge comes round a narrow end, its middle is no guide to the side of it they push at.
            const facesEdge = [-climb.facing, climb.facing].every((angle) => {
                const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
                const aside: Vec2 = [wish[0] * cos - wish[1] * sin, wish[0] * sin + wish[1] * cos];
                return facesLedge(physics, position, aside) && landingAlong(physics, position, aside, body);
            });
            return facesEdge ? landingAlong(physics, position, wish, body) : undefined;
        }

        const landing = landingAlong(physics, position, outward, body);
        if (landing) return landing;
    }
    return landingAlong(physics, position, wish, body);
};

/** Climbing out of a pool over its edge, by the arms and a knee, from where the body stands to `landing`. */
export class PoolClimb {
    private elapsed = 0;
    private readonly seconds: number;

    /** `surface` is the height of the water's surface. */
    constructor(
        private readonly from: Vec3,
        readonly landing: Vec3,
        surface: number,
    ) {
        const { any, perMeter, longest } = climb.seconds;
        const dry = Math.min(any + perMeter * (landing[1] - from[1]), longest);
        this.seconds = landing[1] < surface ? dry * climb.afloat : dry;
    }

    get done(): boolean {
        return this.elapsed >= this.seconds;
    }

    get pose(): ClimbPose {
        const at = clamp(this.elapsed / this.seconds, 0, 1);
        const [x, y, z] = this.from;
        const forward = curveThrough(poses.forward, at);
        return {
            position: [
                x + (this.landing[0] - x) * forward,
                y + (this.landing[1] - y) * curveThrough(poses.rise, at),
                z + (this.landing[2] - z) * forward,
            ],
            lower: curveThrough(poses.lower, at),
            nod: curveThrough(poses.nod, at),
            roll: curveThrough(poses.roll, at),
        };
    }

    /** Climbs on for `deltaSeconds`; whether a knee or a foot came down on the edge meanwhile. */
    advance(deltaSeconds: number): boolean {
        const before = this.elapsed / this.seconds;
        this.elapsed += deltaSeconds;
        const after = this.elapsed / this.seconds;
        return climb.footfalls.some((share) => before < share && after >= share);
    }
}
