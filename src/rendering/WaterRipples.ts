import type { SharedUniforms } from '../materials/sharedUniforms';
import { clamp, dampFactor } from '../shared/math';
import type { Vec2 } from '../types/geometry';

/** What the water needs to know of someone wading, each frame. */
export type Wader = { position: Vec2; velocity: Vec2; depth: number };

const wake = {
    /** Seconds between rings left behind a body moving through water, and while it stands still. */
    movingInterval: 0.25,
    restingInterval: 2.4,
    /** How far ahead of the body's centre, in metres, the bow pushes water up. */
    bowReach: 0.25,
};

/**
 * Disturbs pool water: rings where feet come down or something splashes in, a steady train of them behind
 * a body moving through the water, which overlap into a wake, and chop churned up around the legs. Rings
 * share the water shader's fixed slots, the oldest overwritten first.
 */
export class WaterRipples {
    private next = 0;
    private lastWake = Number.NEGATIVE_INFINITY;
    private agitation = 0;

    constructor(private readonly shared: SharedUniforms) {}

    /** A ring starting at `position` now, of `strength` from about 0.1 (a stir) to 1.5 (a jump in). */
    add([x, z]: Vec2, seconds: number, strength: number): void {
        const slots = this.shared.u_ripples.value;
        slots[this.next].set(x, z, seconds, strength);
        this.next = (this.next + 1) % slots.length;
    }

    update(wader: Wader, seconds: number, deltaSeconds: number): void {
        const [vx, vz] = wader.velocity;
        const speed = Math.hypot(vx, vz);
        const wading = wader.depth > 0;
        // Deeper water means more leg in it and more water moved, up to about the waist.
        const body = clamp(wader.depth / 0.8, 0.3, 1.2);
        const target = wading ? (0.15 + clamp(speed / 1.2, 0, 1)) * body : 0;
        this.agitation += (target - this.agitation) * dampFactor(wading ? 4 : 2, deltaSeconds);
        this.shared.u_wader.value.set(wader.position[0], wader.position[1], this.agitation, 0);
        if (!wading) return;

        const moving = speed > 0.25;
        if (seconds - this.lastWake < (moving ? wake.movingInterval : wake.restingInterval)) return;

        this.lastWake = seconds;
        const ahead = moving ? wake.bowReach / speed : 0;
        this.add(
            [wader.position[0] + vx * ahead, wader.position[1] + vz * ahead],
            seconds,
            moving ? (0.25 + 0.3 * speed) * body : 0.12,
        );
    }
}
