import { clamp, lerp, smoothstep } from '../../shared/math';
import { anyWithin } from '../../shared/random';
import { lerp3 } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { WeatherTraits } from '../../types/weather';
import type { StrikableCloud } from './Thunderheads';
import type { WeatherAirState } from './weatherAir';

/** A strike of lightning: how far off it fell, in metres, and the unit vector `[x, z]` towards it. */
export type Strike = { meters: number; toward: Vec2 };

/**
 * The bolt a strike shows as, if it shows as one: from where to where, in radians beside the way to the strike and above
 * the horizon, how bright against the flash, how wide, and what tells its shape from every other.
 */
export type Bolt = { from: Vec2; to: Vec2; level: number; width: number; seed: number };

/** A way for a bolt among the endless structure, from one point of the world to another (`rendering/structureStrikes.ts`). */
export type BoltWay = { from: Vec3; to: Vec3 };

/** A strike that fell there: the middle of its bolt, and how far off over the ground it is, in metres. */
export type Struck = { middle: Vec3; meters: number };

/** What lightning finds round the eye: where that is, and the next way for a bolt through the structure, if one offers itself. */
export type StrikeGround = { eye: Vec3; way: () => BoltWay | undefined };

export const lightningConfig = {
    /** Closer than the first, a strike lights everything open round the player; past the second, only the far sky. */
    nearMeters: [400, 3500],
    /** How bright a flicker is at its height, against the sky's fill. */
    brightness: 1.4,
    /** How many times one strike flickers, at the least and the most, and over how many seconds. */
    flickers: [2, 4],
    seconds: [0.2, 0.7],
    /** Seconds each flicker takes to fade. */
    fadeSeconds: 0.07,
    /** The share of strikes seen as a bolt rather than as light in the cloud alone. */
    bolts: 0.6,
    /** The height of the cloud a strike falls from where no storm cloud stands, in metres. */
    cloudMeters: 620,
    /** How many of the strikes in a storm cloud reach the ground, the rest going about inside it. */
    grounded: 0.45,
    /** Strikes inside a storm cloud flicker more often, for longer. */
    inside: { flickers: [4, 9], seconds: [0.6, 1.7] },
    /** How far to either side of the way to a storm that only comes its strikes fall, in radians. */
    aside: 0.7,
    /** How much of the light of a strike in a storm cloud reaches the land under the eye, like a near one's. */
    fromCloud: 0.1,
    /** The share of a storm's strikes that fall among the endless structure, where the eye looks out on it. */
    amongTowers: 0.75,
    /** The width of a bolt a kilometre off, in radians, and the least and most there is. */
    width: { kilometreOff: 0.0021, least: 0.0011, most: 0.005 },
    /** How wide one among the towers is, in metres. */
    widthAmongTowers: 0.34,
} as const;

type Flicker = { at: number; level: number };

const either = () => (Math.random() < 0.5 ? -1 : 1);

/** The bolt of a strike `meters` off, out of the low cloud to the ground. */
const boltToGround = (meters: number): Pick<Bolt, 'from' | 'to'> => {
    const top = Math.atan2(lightningConfig.cloudMeters, meters);
    return { from: [either() * anyWithin([0.02, 0.35]) * top, top], to: [0, -0.01] };
};

/** The bolt of a strike in a storm cloud: down through it to the ground, or about inside it. */
const boltInCloud = ({ base, top, halfWidth }: StrikableCloud, grounded: boolean): Pick<Bolt, 'from' | 'to'> => {
    const start = lerp(base, top, anyWithin([0.35, 0.85]));
    const from: Vec2 = [either() * anyWithin([0, 0.5]) * halfWidth, start];
    if (grounded) return { from, to: [anyWithin([-0.4, 0.4]) * halfWidth, -0.01] };

    return {
        from,
        to: [-from[0] + either() * anyWithin([0.6, 1.3]) * halfWidth, lerp(base, top, anyWithin([0.15, 1]))],
    };
};

/**
 * Lightning in a storm: strikes at the weather's rate, each a few flickers, near or far, some of them bolts. Where storm
 * clouds stand over the land it goes through them. A passing moment, so it draws on `Math.random`.
 */
export class Lightning {
    private flickers: Flicker[] = [];
    private toward: Vec2 = [1, 0];
    private near = 0;
    private bolt: Bolt | undefined;
    private struck: Struck | undefined;
    /** How high over the horizon the last strike lit the sky, in radians. */
    private height = 0.1;
    /** Strikes due, counted up at the weather's rate until a strike falls at `due`. */
    private count = 0;
    private due = -Math.log(1 - Math.random());

    /** Follows the storm on to `seconds`, among the storm `clouds` there are and towards `storm` while it only comes; returns the strike that fell, if one did. */
    update(
        seconds: number,
        deltaSeconds: number,
        traits: WeatherTraits,
        clouds: readonly StrikableCloud[] = [],
        storm?: Vec2,
        ground?: StrikeGround,
    ): Strike | undefined {
        this.count += (traits.strikesPerMinute / 60) * deltaSeconds;
        if (this.count < this.due) return undefined;

        this.count = 0;
        this.due = -Math.log(1 - Math.random());
        // A storm that only comes is still far off.
        const way = !storm && ground && Math.random() < lightningConfig.amongTowers ? ground.way() : undefined;
        return ground && way ? this.strikeAmong(seconds, ground.eye, way) : this.strike(seconds, traits, clouds, storm);
    }

    /** Lets lightning strike at `seconds`, somewhere round the unit vector `storm` where that is the way to it. */
    strike(seconds: number, traits: WeatherTraits, clouds: readonly StrikableCloud[] = [], storm?: Vec2): Strike {
        const { nearMeters, width, bolts, grounded, inside, fromCloud } = lightningConfig;
        this.struck = undefined;
        // The greatest of the clouds comes first, and takes most of the strikes.
        const cloud = clouds.length ? clouds[Math.floor(Math.random() ** 2.2 * clouds.length)] : undefined;
        const meters = cloud?.meters ?? anyWithin(traits.strikeMeters);
        const reachesGround = Math.random() < (cloud ? grounded : 1);
        const isBolt = Math.random() < bolts;
        if (cloud) this.toward = cloud.toward;
        else {
            const heading = storm
                ? Math.atan2(storm[1], storm[0]) + either() * Math.random() * lightningConfig.aside
                : Math.random() * Math.PI * 2;
            this.toward = [Math.cos(heading), Math.sin(heading)];
        }
        const way = cloud ? boltInCloud(cloud, reachesGround) : boltToGround(meters);
        this.height = cloud ? (way.from[1] + Math.max(way.to[1], cloud.base)) / 2 : way.from[1] * 0.8;
        this.bolt = {
            ...way,
            level: isBolt ? 1 : 0,
            width: clamp(width.kilometreOff * (1000 / meters), width.least, width.most),
            seed: Math.random(),
        };
        this.near = cloud ? fromCloud : 1 - smoothstep(nearMeters[0], nearMeters[1], meters);
        this.flicker(seconds, cloud && !reachesGround ? inside : lightningConfig);
        return { meters, toward: this.toward };
    }

    /** Lets lightning strike at `seconds` along a `way` among the towers, seen from `eye`. */
    strikeAmong(seconds: number, eye: Vec3, { from, to }: BoltWay): Strike {
        const middle = lerp3(from, to, 0.5);
        const [x, z] = [middle[0] - eye[0], middle[2] - eye[2]];
        const meters = Math.max(1, Math.hypot(x, z));
        this.toward = [x / meters, z / meters];
        const seen = [from, to].map((end) => this.anglesTo(eye, end));
        this.height = Math.atan2(middle[1] - eye[1], meters);
        this.near = 1;
        this.struck = { middle, meters };
        const width = lightningConfig.widthAmongTowers / meters;
        this.bolt = { from: seen[0], to: seen[1], level: 1, width, seed: Math.random() };
        this.flicker(seconds, lightningConfig);
        return { meters, toward: this.toward };
    }

    /** Where `point` is seen from `eye`, in radians beside the way to the strike and over the horizon, as `boltIn` reads it. */
    private anglesTo(eye: Vec3, point: Vec3): Vec2 {
        const [x, y, z] = point.map((value, axis) => value - eye[axis]);
        const away = Math.max(1, Math.hypot(x, y, z));
        return [Math.asin((z * this.toward[0] - x * this.toward[1]) / away), Math.asin(y / away)];
    }

    private flicker(
        seconds: number,
        { flickers, seconds: spans }: { flickers: readonly [number, number]; seconds: readonly [number, number] },
    ): void {
        const count = Math.round(anyWithin(flickers));
        const span = anyWithin(spans);
        this.flickers = Array.from({ length: count }, (_, index) => ({
            at: seconds + (index === 0 ? 0 : Math.random() * span),
            level: index === 0 ? 1 : lerp(0.4, 1, Math.random()),
        }));
    }

    /** The lightning as the shaders see it at `seconds`. */
    flashAt(seconds: number): WeatherAirState['flash'] {
        let brightness = 0;
        for (const { at, level } of this.flickers) {
            if (seconds < at) continue;

            brightness = Math.max(brightness, level * Math.exp(-(seconds - at) / lightningConfig.fadeSeconds));
        }
        return {
            toward: this.toward,
            near: this.near,
            height: this.height,
            brightness: clamp(brightness, 0, 1) * lightningConfig.brightness,
            ...(this.bolt && { bolt: this.bolt }),
            ...(this.struck && { struck: this.struck }),
        };
    }
}
