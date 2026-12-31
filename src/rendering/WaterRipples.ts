import type { SharedUniforms } from '../materials/sharedUniforms';
import { clamp, dampFactor } from '../shared/math';
import { anyBetween } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import type { WaterBody, WaterImpulse } from './WaterSurface';

/** What the water needs to know of someone wading, each frame. */
export type Wader = { position: Vec2; velocity: Vec2; depth: number };

/** How hard each thing strikes the water, as the dip it punches: metres deep for a strength of 1, and across. */
const strikes = {
    foot: { height: 0.006, radius: 0.08 },
    /** The hollow a leg shoving through waist-deep water leaves behind the foot's own. */
    leg: { height: 0.014, radius: 0.17 },
    /** The hollow a body heaved out of waist-deep water leaves, which the water closes over. */
    leaving: { height: 0.03, radius: 0.28 },
    /** The hole a body falling in punches, wider and deeper the harder it falls. */
    fall: { height: 0.1, radius: 0.25, widening: 0.25 },
    /** The jet that rises out of that hole as it closes, falling back into its middle. */
    jet: { height: 0.018, radius: 0.12, afterSeconds: 0.55 },
    drop: { height: 0.004, radius: 0.05 },
    /** A body standing still sways, stirring the water now and then: seconds between stirs. */
    stir: { height: 0.0025, radius: 0.12, intervalSeconds: 2.4 },
};

type Pending = WaterImpulse & { at: number };

/**
 * What disturbs the pools' water: feet coming down, something splashing in and the crown of drops it throws falling
 * back around it, water dripping off legs climbing out, and a body wading. Each becomes a dip in the simulated water
 * (`WaterSurface`), which carries it off as rings; a dip may be set to strike a moment from now. The body itself
 * pushes the water as it moves, which the simulation turns into its bow wave and wake.
 */
export class WaterRipples {
    private pending: Pending[] = [];
    private lastStir = Number.NEGATIVE_INFINITY;
    private agitation = 0;
    private body = 0;
    private wading: WaterBody = { position: [0, 0], velocity: [0, 0], amount: 0 };

    constructor(private readonly shared: SharedUniforms) {}

    /**
     * A foot coming down at `position` at `seconds`, of `strength` from about 0.1 (a stir) to 1.5 (a stamp), its leg
     * shoving through water `depth` metres deep.
     */
    add(position: Vec2, seconds: number, strength: number, depth = 0): void {
        const { foot, leg } = strikes;
        const deep = clamp(depth / 0.9, 0, 1);
        const radius = foot.radius + (leg.radius - foot.radius) * deep;
        this.strike(position, seconds, radius, -(foot.height + (leg.height - foot.height) * deep) * strength);
    }

    /**
     * Something breaking into the water at `position` with `strength`: the hole it punches, the jet rising out of
     * that hole falling back into it, then the crown of drops it threw up falling back around it.
     */
    splash([x, z]: Vec2, seconds: number, strength: number): void {
        const { fall, jet, drop } = strikes;
        const hole = fall.radius + fall.widening * clamp(strength, 0, 1.5);
        this.strike([x, z], seconds, hole, -fall.height * strength);
        this.strike([x, z], seconds + jet.afterSeconds * Math.sqrt(strength), jet.radius, -jet.height * strength);
        const drops = Math.round(4 + 6 * clamp(strength, 0, 1.5));
        for (let i = 0; i < drops; i++) {
            const angle = (i / drops + anyBetween(-0.15, 0.15)) * Math.PI * 2;
            const distance = hole + anyBetween(0.15, 0.4 + 0.5 * strength);
            this.strike(
                [x + Math.cos(angle) * distance, z + Math.sin(angle) * distance],
                seconds + anyBetween(0.3, 0.5 + 0.3 * strength),
                drop.radius,
                -drop.height * anyBetween(0.6, 1.4) * strength,
            );
        }
    }

    /**
     * Legs climbing out at `position` from water `depth` deep: the water closes over where they were, and what runs
     * off them drips back behind.
     */
    drip([x, z]: Vec2, seconds: number, depth: number): void {
        const { leaving } = strikes;
        this.strike([x, z], seconds, leaving.radius, -leaving.height * clamp(depth / 0.9, 0, 1));
        const [vx, vz] = this.wading.velocity;
        const speed = Math.hypot(vx, vz);
        const back = speed > 0.05 ? 0.3 / speed : 0;
        const drops = Math.round(2 + 4 * clamp(depth / 0.8, 0, 1));
        for (let i = 0; i < drops; i++) {
            this.strike(
                [x - vx * back + anyBetween(-0.2, 0.2), z - vz * back + anyBetween(-0.2, 0.2)],
                seconds + anyBetween(0.05, 1.6),
                strikes.drop.radius,
                -strikes.drop.height * anyBetween(0.5, 1.2),
            );
        }
    }

    /** Water falling or running into the water at `position`: a dip `depth` metres deep and `radius` across. */
    pour(position: Vec2, seconds: number, radius: number, depth: number): void {
        this.strike(position, seconds, radius, -depth);
    }

    /** Follows the wader through the water, and gives the body the simulation pushes the water with. */
    update(wader: Wader, seconds: number, deltaSeconds: number): WaterBody {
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
        this.shared.u_wader.value.set(x, z, this.agitation, 0);
        this.wading = { position: [x, z], velocity: wading ? [vx, vz] : [0, 0], amount: wading ? this.body : 0 };
        if (wading && speed < 0.25 && seconds - this.lastStir > strikes.stir.intervalSeconds) {
            this.lastStir = seconds;
            this.strike([x, z], seconds, strikes.stir.radius, -strikes.stir.height * this.body);
        }
        return this.wading;
    }

    /** The dips due by `seconds`, at most `limit` of them, oldest first; the rest wait. */
    due(seconds: number, limit: number): WaterImpulse[] {
        const ready = this.pending.filter((impulse) => impulse.at <= seconds).slice(0, limit);
        this.pending = this.pending.filter((impulse) => !ready.includes(impulse));
        return ready;
    }

    private strike(position: Vec2, at: number, radius: number, height: number): void {
        this.pending.push({ position, radius, height, at });
        this.pending.sort((a, b) => a.at - b.at);
    }
}
