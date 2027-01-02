import { Vector3 } from 'three';
import {
    firstSecond,
    type HourLight,
    heldGold,
    heldGoldSecond,
    hourAt,
    hourKept,
    mixedHours,
    moonWay,
    noonElevation,
    overheadLight,
    skyBodyAt,
} from '../design/hours';
import { worldConfig } from '../design/worldConfig';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { nightFalls } from '../shared/lightBehavior';
import { clamp, dampFactor } from '../shared/math';
import type { Vec2 } from '../types/geometry';

/**
 * How the sun and the moon go about their way:
 *
 * - `settles` is how fast, a second, places take on the hour or let go of it;
 * - where the light has to come from elsewhere altogether, more than `near` radians off, it dims over `veils` seconds as
 *   behind a passing cloud, and moves once it is under `unseen` of a place's own light, so no shadow is seen to swing;
 * - `settled` is how little of the light may still keep the hours for a place that stays in its evening to set the clock;
 * - it never shines from under `lowest`, the height of a unit vector, though the sun is seen to sink further.
 */
const pace = { settles: 0.35, near: 0.08, veils: 1.6, unseen: 0.02, settled: 0.02, lowest: 0.012 } as const;

/**
 * How far the light turns, in radians, before its shadows are drawn again: less the lower it stands, as a shadow's end
 * runs the faster then. `perHeight` is by the square of the height of its unit vector.
 */
const shadowStep = { perHeight: 0.012, least: 0.0008, most: 0.003 } as const;

const noon = new Vector3(...worldConfig.sunDirection).normalize();
/** Where the light of the lamps in the lid of the megastructure comes from: all but straight overhead, so the halls beside a drop never shade it. */
const lidLamps = new Vector3(noon.x * 0.18, 1, noon.z * 0.18).normalize();
const radians = Math.PI / 180;
const brightest = (light: HourLight): number => Math.max(...light.sun);
const moonlight = brightest(hourAt((moonWay.rises + moonWay.sets) / 2).light);

/**
 * How far the places in view keep the hours, how far they stay in their gold evening, and how far the light falls straight
 * into them at whatever hour, each from 0 to 1.
 */
export type HoursKept = { keeps: number; gold: number; overhead: number };

/** Whether something so far on, from 0 to 1, counts as on: at two marks, so a look along a border does not switch it to and fro. */
const holds = (amount: number, was: boolean): boolean => amount > (was ? 0.4 : 0.6);

/**
 * The one clock of the dream's open places (`design/hours.ts`): moves the sun and the moon across the sky and hands the
 * light of the hour to every shader. Under a roof the hour stands as it was outside, so a window looks out on the
 * evening one came in from. A place that stays in its evening sets the clock to it, so whoever walks out of one, down to
 * the sea, walks out into that same evening, and it goes on from there.
 */
export class DayClock {
    /** Unit vector the light comes from: towards the sun or the moon, but never from under the ground. */
    readonly shining = noon.clone();
    /** The light of the hour, as far as the places in view keep it. */
    light: HourLight = hourAt(0).light;
    /** Unit vector towards the sun, or the moon, as it is seen in the sky. */
    private readonly direction = noon.clone();
    private readonly wanted = noon.clone();
    private readonly setting: Vector3;
    private readonly horizon = new Vector3();
    private readonly axis = new Vector3();
    /** Where the light came from when its shadows were last drawn. */
    private readonly drawn = noon.clone();
    /** Whether the hour stands still, as on the streets of home on the way out: it is always one afternoon there (`homeSecond`). */
    stands = false;
    /** Whether what falls straight in comes from lamps in a lid high overhead (`structureBeyond.ts`), and so from higher still. */
    fromLamps = false;
    private second: number;
    private readonly kept: HoursKept = { keeps: 0, gold: 0, overhead: 0 };
    /** Whether the light comes from where the hour has it, rather than from the noon of places that keep none. */
    private byTheHour = false;
    /** Whether it comes from the evening that stays. */
    private inGold = false;
    /** Whether it falls straight in, from as high as at noon, whether from the sun or the moon. */
    private fallsStraight = false;
    private body: 'sun' | 'moon' = 'sun';
    /** How much of the light comes through while the sun or the moon goes elsewhere: 1 but for that moment. */
    private unveiled = 1;

    /** `setsTowards` is the way the sun goes down, a unit vector along `x` and `z`; `heldAt` holds the clock at a second of the day, and `beginsAt` is when the walk begins. */
    constructor(
        private readonly shared: SharedUniforms,
        seed: number,
        setsTowards: Vec2,
        private readonly heldAt?: number,
        beginsAt: number = firstSecond(seed),
    ) {
        this.second = heldAt ?? beginsAt;
        this.setting = new Vector3(setsTowards[0], 0, setsTowards[1]).normalize();
        shared.u_sunsetWay.value.set(this.setting.x, this.setting.z);
        shared.u_sunDirection.value.copy(this.direction);
    }

    /**
     * Moves the clock on. `places` is how the places in view keep it, or undefined where none lets the sky in.
     * Returns whether the light has turned far enough for its shadows to be drawn again.
     */
    update(deltaSeconds: number, places: HoursKept | undefined, whole = false): boolean {
        if (this.heldAt === undefined && !this.stands) this.second += deltaSeconds;
        const { light, rising } = hourAt(this.second);
        if (places) {
            const t = whole ? 1 : dampFactor(pace.settles, deltaSeconds);
            this.kept.keeps += (places.keeps - this.kept.keeps) * t;
            this.kept.gold += (places.gold - this.kept.gold) * t;
            this.kept.overhead += (places.overhead - this.kept.overhead) * t;
        }
        const { keeps, gold, overhead } = this.kept;
        this.byTheHour = holds(keeps, this.byTheHour);
        this.inGold = holds(gold, this.inGold);
        this.fallsStraight = holds(overhead, this.fallsStraight);
        // Once no other hour is left in the light, the clock can be set without a jump.
        if (this.inGold && keeps < pace.settled && this.heldAt === undefined) this.second = heldGoldSecond;
        const reaching = mixedHours(light, overheadLight(light, this.second), overhead);
        this.light = mixedHours(hourKept(reaching, keeps), heldGold.light, gold);
        // An evening that stays is always on the side the sun sets.
        const fromDawn = rising && !this.inGold;
        this.follow(deltaSeconds, this.aim(fromDawn), whole);
        this.show(fromDawn);
        return this.outgrewShadows();
    }

    private show(rising: boolean): void {
        const { sun, fill, haze, zenith, glow, blush, rays, wisps, stars, clears } = this.light;
        nightFalls(1 - Math.max(...fill));
        const { u_hourSun, u_hourFill, u_hourHaze, u_hourZenith, u_hourGlow, u_hourBlush, u_hourRays, u_sunsetWay } =
            this.shared;
        u_hourSun.value.set(...sun).multiplyScalar(this.unveiled);
        u_hourFill.value.set(...fill);
        u_hourHaze.value.set(...haze, 1 - clears);
        u_hourZenith.value.set(...zenith, stars);
        u_hourGlow.value.set(...glow);
        u_hourBlush.value.set(...blush, wisps);
        u_hourRays.value.set(...rays).multiplyScalar(this.unveiled);
        const side = rising ? -1 : 1;
        u_sunsetWay.value.set(this.setting.x * side, this.setting.z * side);
        this.shared.u_sunDirection.value.copy(this.direction);
        this.shared.u_moon.value =
            this.body === 'moon' ? clamp(brightest(this.light) / moonlight, 0, 1) * this.unveiled : 0;
    }

    /** Works out where the light should come from now, into `wanted`, and says from what. */
    private aim(rising: boolean): 'sun' | 'moon' {
        const up = this.inGold ? ({ body: 'sun', elevation: heldGold.elevation } as const) : skyBodyAt(this.second);
        if (!this.byTheHour && !this.inGold) {
            this.wanted.copy(noon);
            return 'sun';
        }
        if (this.fallsStraight && !this.inGold) {
            this.wanted.copy(this.fromLamps ? lidLamps : noon);
            return up.body;
        }
        if (up.body === 'sun') {
            // Along the arc from noon down to where it sets or rises, and a little on under the horizon.
            this.horizon.copy(this.setting).multiplyScalar(rising ? -1 : 1);
            this.axis.crossVectors(noon, this.horizon).normalize();
            const down = noon.angleTo(this.horizon) * (1 - up.elevation / noonElevation);
            this.wanted.copy(noon).applyAxisAngle(this.axis, down);
            return 'sun';
        }
        // From one flank of where the sun went down round to it, so the moon hangs over the sea where there is one.
        const [along, height] = [up.along * radians, moonWay.height * radians];
        this.wanted
            .set(this.setting.z, 0, -this.setting.x)
            .multiplyScalar(Math.cos(along))
            .addScaledVector(this.setting, Math.sin(along) * Math.cos(height));
        this.wanted.y = Math.sin(along) * Math.sin(height);
        return 'moon';
    }

    /** Keeps the light with where it should come from, veiling it first where that is elsewhere altogether. */
    private follow(deltaSeconds: number, body: 'sun' | 'moon', whole: boolean): void {
        const isThere = whole || (body === this.body && this.direction.angleTo(this.wanted) < pace.near);
        this.unveiled = clamp(this.unveiled + ((isThere ? 1 : -1) * deltaSeconds) / pace.veils, 0, 1);
        if (!isThere && this.isSeen) return;

        this.body = body;
        this.direction.copy(this.wanted);
        this.shining.copy(this.direction);
        this.shining.y = Math.max(this.shining.y, pace.lowest);
        this.shining.normalize();
    }

    private get isSeen(): boolean {
        return brightest(this.light) * this.unveiled >= pace.unseen;
    }

    private outgrewShadows(): boolean {
        const { perHeight, least, most } = shadowStep;
        const step = clamp(perHeight * this.shining.y ** 2, least, most);
        if (!this.isSeen || this.drawn.angleTo(this.shining) < step) return false;

        this.drawn.copy(this.shining);
        return true;
    }
}
