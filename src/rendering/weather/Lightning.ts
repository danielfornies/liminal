import { clamp, lerp, smoothstep } from '../../shared/math';
import type { WeatherTraits } from '../../types/weather';
import type { WeatherAirState } from './weatherAir';

/** A strike of lightning: how far off it fell, in metres, and the unit vector `[x, z]` towards it. */
export type Strike = { meters: number; toward: [number, number] };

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
} as const;

type Flicker = { at: number; level: number };

/**
 * Lightning in a storm: strikes at the weather's rate, each a few flickers, near or far. A passing moment,
 * so it draws on `Math.random`.
 */
export class Lightning {
    private flickers: Flicker[] = [];
    private toward: [number, number] = [1, 0];
    private near = 0;
    /** Strikes due, counted up at the weather's rate until a strike falls at `due`. */
    private count = 0;
    private due = -Math.log(1 - Math.random());

    /** Follows the storm on to `seconds`; returns the strike that fell, if one did. */
    update(seconds: number, deltaSeconds: number, traits: WeatherTraits): Strike | undefined {
        this.count += (traits.strikesPerMinute / 60) * deltaSeconds;
        if (this.count < this.due) return undefined;

        this.count = 0;
        this.due = -Math.log(1 - Math.random());
        const [least, most] = traits.strikeMeters;
        const meters = lerp(least, most, Math.random());
        const heading = Math.random() * Math.PI * 2;
        this.toward = [Math.cos(heading), Math.sin(heading)];
        this.near = 1 - smoothstep(lightningConfig.nearMeters[0], lightningConfig.nearMeters[1], meters);
        const [fewest, mostFlickers] = lightningConfig.flickers;
        const count = fewest + Math.floor(Math.random() * (mostFlickers - fewest + 1));
        const span = lerp(lightningConfig.seconds[0], lightningConfig.seconds[1], Math.random());
        this.flickers = Array.from({ length: count }, (_, index) => ({
            at: seconds + (index === 0 ? 0 : Math.random() * span),
            level: index === 0 ? 1 : lerp(0.4, 1, Math.random()),
        }));
        return { meters, toward: this.toward };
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
            brightness: clamp(brightness, 0, 1) * lightningConfig.brightness,
        };
    }
}
