import { Vector3 } from 'three';
import { firstSecond, type HourLight, hourAt, hourKept } from '../design/hours';
import { worldConfig } from '../design/worldConfig';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { clamp, dampFactor } from '../shared/math';
import type { Vec2 } from '../types/geometry';

/**
 * How the sun goes about its way: at most `fastest` radians a second while it can be seen, so that no shadow is ever
 * seen to swing, in steps of `step` radians, each of which draws its shadows again. Below `unseen` of its own light it
 * goes straight to where it should be. `settles` is how fast, a second, places take on the hour or let go of it.
 */
const pace = { fastest: 0.012, step: 0.005, unseen: 0.06, settles: 0.35 } as const;

const noon = new Vector3(...worldConfig.sunDirection).normalize();
const radians = Math.PI / 180;

/**
 * The one clock of the dream's open places (`design/hours.ts`): moves the sun across the sky and hands the light of the
 * hour to every shader. Under a roof the hour stands as it was outside, so a window looks out on the evening one came
 * in from.
 */
export class DayClock {
    /** Unit vector towards the sun, or the moon. */
    readonly direction = noon.clone();
    /** The light of the hour, as far as the places in view keep it. */
    light: HourLight = hourAt(0).light;
    private readonly wanted = new Vector3();
    private readonly setting: Vector3;
    private readonly axis = new Vector3();
    private readonly drawn = noon.clone();
    private second: number;
    private kept = 0;

    /** `setsTowards` is the way the sun goes down, a unit vector along `x` and `z`; `heldAt` holds the clock at a second of the day. */
    constructor(
        private readonly shared: SharedUniforms,
        seed: number,
        setsTowards: Vec2,
        private readonly heldAt?: number,
    ) {
        this.second = heldAt ?? firstSecond(seed);
        this.setting = new Vector3(setsTowards[0], 0, setsTowards[1]).normalize();
        shared.u_sunsetWay.value.set(this.setting.x, this.setting.z);
        shared.u_sunDirection.value.copy(this.direction);
    }

    /**
     * Moves the clock on. `keeps` is how far the open places in view keep hours, from 0 to 1, or undefined where none is
     * open. Returns whether the sun moved, and its shadows with it.
     */
    update(deltaSeconds: number, keeps: number | undefined, whole = false): boolean {
        if (this.heldAt === undefined) this.second += deltaSeconds;
        const { light, rising } = hourAt(this.second);
        if (keeps !== undefined)
            this.kept += (keeps - this.kept) * (whole ? 1 : dampFactor(pace.settles, deltaSeconds));
        this.light = hourKept(light, this.kept);
        this.show(rising);
        return this.follow(deltaSeconds, rising, whole);
    }

    private show(rising: boolean): void {
        const { sun, fill, haze, zenith, glow, stars, clears } = this.light;
        const { u_hourSun, u_hourFill, u_hourHaze, u_hourZenith, u_hourGlow, u_sunsetWay } = this.shared;
        u_hourSun.value.set(...sun);
        u_hourFill.value.set(...fill);
        u_hourHaze.value.set(...haze, 1 - clears);
        u_hourZenith.value.set(...zenith, stars);
        u_hourGlow.value.set(...glow);
        const side = rising ? -1 : 1;
        u_sunsetWay.value.set(this.setting.x * side, this.setting.z * side);
    }

    /** Takes the sun towards where the hour has it, along the arc from noon down to where it sets or rises. */
    private follow(deltaSeconds: number, rising: boolean, whole: boolean): boolean {
        const down = clamp(1 - this.light.elevation / (Math.asin(noon.y) / radians), 0, 1);
        const horizon = this.wanted.copy(this.setting).multiplyScalar(rising ? -1 : 1);
        const arc = noon.angleTo(horizon);
        this.axis.crossVectors(noon, horizon).normalize();
        this.wanted.copy(noon).applyAxisAngle(this.axis, arc * down);
        const left = this.direction.angleTo(this.wanted);
        const jumps = whole || Math.max(...this.light.sun) < pace.unseen;
        const turn = jumps ? left : Math.min(left, pace.fastest * deltaSeconds);
        if (turn > 1e-6) {
            this.axis.crossVectors(this.direction, this.wanted).normalize();
            this.direction.applyAxisAngle(this.axis, turn).normalize();
        }
        if (this.drawn.angleTo(this.direction) < pace.step) return false;

        this.drawn.copy(this.direction);
        this.shared.u_sunDirection.value.copy(this.direction);
        return true;
    }
}
