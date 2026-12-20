import { type SharedUniforms, vectorsOf } from '../materials/sharedUniforms';
import { clamp, dampFactor } from '../shared/math';
import type { Vec2 } from '../types/geometry';

/** What the water needs to know of someone wading, each frame. */
export type Wader = { position: Vec2; velocity: Vec2; depth: number };

const wake = {
    /** Metres travelled between rings left behind a body moving through water, and seconds between them standing still. */
    spacing: 0.2,
    restingInterval: 2.4,
    /** How far ahead of the body's centre, in metres, the bow pushes water up. */
    bowReach: 0.25,
    /**
     * How quickly, each second, the water pushed along takes up the body's velocity: more slowly than the body
     * changes its own, so the water runs on when it stops and the wake swings round late when it turns.
     */
    momentumRate: 2.2,
    /** How much faster than the body, in metres a second along its own way, the water must run for it to surge on. */
    surgeAt: 0.35,
    /** Seconds between surges at the least. */
    surgeInterval: 1.2,
};

const between = (min: number, max: number) => min + Math.random() * (max - min);

/**
 * Disturbs pool water: rings where feet come down or something splashes in, a steady train of them behind
 * a body moving through the water, which overlap into a wake, and the water the body drives before it (see
 * `waderDisturbance` in the water shader), which surges on ahead when the body stops or turns. Rings share the
 * water shader's fixed slots, the oldest overwritten first; a ring may be set to start a moment from now.
 */
export class WaterRipples {
    private next = 0;
    private lastWake = Number.NEGATIVE_INFINITY;
    private lastSurge = Number.NEGATIVE_INFINITY;
    private agitation = 0;
    private body = 0;
    private readonly momentum: [number, number] = [0, 0];

    constructor(private readonly shared: SharedUniforms) {}

    /** A ring starting at `position` at `seconds`, of `strength` from about 0.1 (a stir) to 1.5 (a jump in). */
    add([x, z]: Vec2, seconds: number, strength: number): void {
        const slots = vectorsOf(this.shared.u_ripples);
        slots[this.next].set(x, z, seconds, strength);
        this.next = (this.next + 1) % slots.length;
    }

    /**
     * Something breaking into the water at `position` with `strength`: a ring where it went in, then the crown
     * of drops it threw up falling back around it.
     */
    splash([x, z]: Vec2, seconds: number, strength: number): void {
        this.add([x, z], seconds, strength);
        const drops = Math.round(3 + 2 * clamp(strength, 0, 1.5));
        for (let i = 0; i < drops; i++) {
            const angle = (i / drops + between(-0.15, 0.15)) * Math.PI * 2;
            const distance = between(0.25, 0.45 + 0.35 * strength);
            this.add(
                [x + Math.cos(angle) * distance, z + Math.sin(angle) * distance],
                seconds + between(0.25, 0.4 + 0.3 * strength),
                between(0.08, 0.18) * strength,
            );
        }
    }

    /** Legs climbing out at `position` from water `depth` deep: water running off them drips back behind. */
    drip([x, z]: Vec2, seconds: number, depth: number): void {
        const [mx, mz] = this.momentum;
        const flowing = Math.hypot(mx, mz);
        const back = flowing > 0.05 ? 0.3 / flowing : 0;
        const drops = Math.round(2 + 4 * clamp(depth / 0.8, 0, 1));
        for (let i = 0; i < drops; i++) {
            this.add(
                [x - mx * back + between(-0.2, 0.2), z - mz * back + between(-0.2, 0.2)],
                seconds + between(0.05, 1.6),
                between(0.05, 0.12),
            );
        }
    }

    update(wader: Wader, seconds: number, deltaSeconds: number): void {
        const [x, z] = wader.position;
        const [vx, vz] = wader.velocity;
        const speed = Math.hypot(vx, vz);
        const wading = wader.depth > 0;
        // Deeper water means more leg in it and more water moved, up to about the waist.
        if (wading) this.body = clamp(wader.depth / 0.8, 0.3, 1.2);
        const target = wading ? (0.15 + clamp(speed / 1.2, 0, 1)) * this.body : 0;
        this.agitation += (target - this.agitation) * dampFactor(wading ? 4 : 2, deltaSeconds);
        // Settled out of the water: let the shader skip the wader altogether.
        if (!wading && this.agitation < 0.004) this.agitation = 0;
        const follow = dampFactor(wading ? wake.momentumRate : 3, deltaSeconds);
        this.momentum[0] += ((wading ? vx : 0) - this.momentum[0]) * follow;
        this.momentum[1] += ((wading ? vz : 0) - this.momentum[1]) * follow;
        const [mx, mz] = this.momentum;
        this.shared.u_wader.value.set(x, z, this.agitation, 0);
        this.shared.u_waderFlow.value.set(mx, mz, this.body, 0);
        if (!wading) return;

        this.surge(wader, seconds);
        const moving = speed > 0.25;
        const interval = moving ? clamp(wake.spacing / speed, 0.15, 0.3) : wake.restingInterval;
        if (seconds - this.lastWake < interval) return;

        this.lastWake = seconds;
        const ahead = moving ? wake.bowReach / speed : 0;
        this.add([x + vx * ahead, z + vz * ahead], seconds, moving ? (0.25 + 0.3 * speed) * this.body : 0.12);
    }

    /** The water the body drove before it running on when the body stops or turns: a swell rolling off ahead. */
    private surge({ position: [x, z], velocity: [vx, vz] }: Wader, seconds: number): void {
        const [mx, mz] = this.momentum;
        const flowing = Math.hypot(mx, mz);
        // Only water outrunning the body surges: not when it lags behind a body setting off.
        const slip = flowing - (vx * mx + vz * mz) / Math.max(flowing, 1e-6);
        if (slip < wake.surgeAt || flowing < 0.3 || seconds - this.lastSurge < wake.surgeInterval) return;

        this.lastSurge = seconds;
        const reach = 0.45 / flowing;
        this.add([x + mx * reach, z + mz * reach], seconds, (0.45 + 0.8 * slip) * this.body);
    }
}
