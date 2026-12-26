import { Color } from 'three';
import { lightColor } from '../shared/lightBehavior';
import { clamp, smoothstep } from '../shared/math';
import type { Vec2, Vec3 } from '../types/geometry';
import { type Spot, steadyLight } from '../types/lights';
import type { SeededFixture } from './FixtureLights';
import { luminanceWeights } from './lightField/bake';
import { lampLight, lampsOn } from './StatueEyes';

/**
 * How the light of a place falls through the door from it into a dark hallway: from a point `beyond` the doorway and
 * `height` over its sill, aimed `down` metres for every metre in, `spread` wide a metre on, for `reach` metres.
 * `strength` is its candela for each unit of light in the place, read at `readAt` and counted up to `brightest`.
 * It comes and goes within `crossing` of the sill, either side.
 *
 * The beam fits inside the doorway: what lies close behind a wall is never found to be in its shadow (`spotFlood`), so a
 * wider one would light the wall beside the door.
 */
export const doorwayLightConfig = {
    beyond: 1.1,
    height: 1.9,
    down: 0.3,
    spread: 0.37,
    reach: 12,
    strength: 24,
    brightest: 2.5,
    crossing: 0.5,
    readAt: { beyond: 3, height: 1.6 },
} as const;

/** A doorway: the middle of its sill in the world, and the unit way `[x, z]` through it into the hallway. */
export type Doorway = { sill: Vec3; inwards: Vec2 };

/** Where the light of the place beyond `doorway` is read: a few metres out, at the height of the eyes. */
export const pointBeyond = ({ sill: [x, y, z], inwards }: Doorway): Vec3 => {
    const { readAt } = doorwayLightConfig;
    return [x - inwards[0] * readAt.beyond, y + readAt.height, z - inwards[1] * readAt.beyond];
};

/** The light `fixtures` shed at `point` now, as a linear colour, `power` being how much of its light one at a point gives. */
export const lampFill = (
    point: Vec3,
    fixtures: readonly SeededFixture[],
    seconds: number,
    power: (lamp: Vec3) => number,
): Vec3 => {
    const sum = new Color(0, 0, 0);
    const color = new Color();
    for (const lamp of lampsOn(point, fixtures, () => true)) {
        color.setHex(lightColor(lamp.fixture.behavior, lamp.fixture.color, seconds, lamp.seed));
        sum.add(color.multiplyScalar(lampLight([lamp], seconds, power)));
    }
    return [sum.r, sum.g, sum.b];
};

/**
 * The light that `light`, the linear colour of what fills the place beyond, throws through `doorway` with its door
 * `openness` of the way open, from 0 to 1. None while the door is shut, and little while it is only ajar, its leaf
 * still in the way. The walls of the hallway stop it where the way bends (`spotReach` in `materials/nodes/spots.ts`).
 *
 * It comes from outside the door, so it would light the front of the wall too. It is there only for an `eye` in the
 * hallway, which cannot see that wall, and goes as the eye crosses the sill.
 */
export const doorwayLight = (doorway: Doorway, light: Vec3, openness: number, eye: Vec2): Spot | undefined => {
    const { sill, inwards } = doorway;
    const { crossing, beyond, height, down, spread, reach, strength, brightest } = doorwayLightConfig;
    const strongest = Math.max(...light);
    const inside = (eye[0] - sill[0]) * inwards[0] + (eye[1] - sill[2]) * inwards[1];
    const seen = smoothstep(-crossing, crossing, inside);
    if (openness <= 0 || strongest <= 0 || seen <= 0) return undefined;

    const brightness = luminanceWeights.reduce((sum, weight, index) => sum + weight * light[index], 0);
    const held = Math.min(1, brightest / brightness);
    const length = Math.hypot(1, down);
    const [x, y, z] = sill;
    return {
        kind: 'flood',
        apex: [x - inwards[0] * beyond, y + height, z - inwards[1] * beyond],
        axis: [inwards[0] / length, -down / length, inwards[1] / length],
        spread,
        hooded: true,
        reach,
        color: new Color(...light.map((value) => value / strongest)).getHex(),
        candela: strongest * held * strength * clamp(openness, 0, 1) ** 2 * seen,
        behavior: steadyLight,
    };
};
