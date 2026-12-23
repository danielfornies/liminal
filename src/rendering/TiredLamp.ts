import { fixtureLights } from '../construction/elements/lighting';
import { statueConfig } from '../design/dreamerStatue';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { smoothFraction } from '../shared/math';
import type { Vec2, Vec3 } from '../types/geometry';
import type { LightBehavior } from '../types/lights';
import type { LightFixture, Seat } from '../types/world';

/** How far apart lights are that belong to two lamps, and how far over a seat one hangs, in metres. */
const lampApart = 1.4;
const overSeat = 1.2;
/** The lamps that may tire: a fire, a sign that blinks or a lit window would not. */
const mayTire: ReadonlySet<LightBehavior['kind']> = new Set(['steady', 'flicker']);

/**
 * The lamp that is dim over someone sitting on `seat`, looking along `yaw`: the nearest `inSight`, before them if it
 * can be, that shines by itself.
 */
export const lampOver = (
    fixtures: readonly LightFixture[],
    { hips, yaw }: Pick<Seat, 'hips' | 'yaw'>,
    inSight: (lamp: Vec2) => boolean,
): LightFixture | undefined => {
    const { lampWithin } = statueConfig.beside;
    const lamps = fixtures.filter(({ fill }) => !fill);
    return lamps
        .map((lamp) => {
            const [dx, dz] = [lamp.position[0] - hips[0], lamp.position[2] - hips[2]];
            const isBehind = -dx * Math.sin(yaw) - dz * Math.cos(yaw) < 0;
            const distance = Math.hypot(dx, dz);
            return { lamp, distance, cost: distance + (isBehind ? lampWithin : 0) };
        })
        .filter(
            ({ lamp, distance }) =>
                mayTire.has(lamp.behavior.kind) &&
                lamp.color !== fixtureLights.window.color &&
                distance <= lampWithin &&
                lamp.position[1] - hips[1] >= overSeat &&
                lamps.every((other) => other === lamp || distanceOf(other.position, lamp.position) > lampApart) &&
                inSight([lamp.position[0], lamp.position[2]]),
        )
        .sort((a, b) => a.cost - b.cost)[0]?.lamp;
};

const distanceOf = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * One lamp near the statue's bench, dim for as long as the place beside it is empty. It goes dim out of sight and
 * comes back slowly, and is nothing but a light turned down: the lamp stays as it was built.
 */
export class TiredLamp {
    private lamp?: LightFixture;
    private dimness = 0;

    constructor(private readonly shared: SharedUniforms) {}

    /** Chooses which lamp is dim from now on; one still coming back jumps to it, so choose out of sight. */
    choose(lamp: LightFixture | undefined): void {
        this.lamp = lamp;
        this.dimness = 0;
    }

    /** Lets the lamp dim while it is `tired`, once `unseen`, and come on as far as the room has warmed. */
    update({
        deltaSeconds,
        tired,
        unseen,
        warmth,
    }: {
        deltaSeconds: number;
        tired: boolean;
        unseen: (lamp: Vec3) => boolean;
        warmth: number;
    }): void {
        const { lamp } = this;
        const { dimming, fading } = statueConfig.beside;
        if (!tired) this.dimness = Math.max(0, this.dimness - deltaSeconds / fading);
        else if (lamp && (this.dimness > 0 || unseen(lamp.position)))
            this.dimness = Math.min(1, this.dimness + deltaSeconds / dimming);
        const { value } = this.shared.u_tiredLamp;
        if (lamp) value.set(...lamp.position, 1);
        value.w = 1 - (1 - statueConfig.beside.dim) * smoothFraction(this.dimness) * (1 - warmth);
    }

    /** How much light a lamp at `position` gives, from 0 to 1: less only for the one gone dim. */
    levelAt([x, y, z]: Vec3): number {
        const { lamp } = this;
        const isIt = lamp && distanceOf(lamp.position, [x, y, z]) < lampApart / 2;
        return isIt ? this.shared.u_tiredLamp.value.w : 1;
    }

    /** Calls `draw` with every lamp as it was built, for a picture that is kept. */
    without(draw: () => void): void {
        const { value } = this.shared.u_tiredLamp;
        const level = value.w;
        value.w = 1;
        draw();
        value.w = level;
    }
}
