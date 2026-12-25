import { type WeatherPlace, weatherConfig, weatherOdds, weatherPace } from '../design/weather';
import { lerp, smoothFraction } from '../shared/math';
import type { SeededRandom } from '../shared/random';
import type { Vec3 } from '../types/geometry';
import type { WeatherState, WeatherTraits } from '../types/weather';

type WeatherOdds = Partial<Record<WeatherState, number>>;

/**
 * The weather over the player now: the one most of the sky shows (`state`), what the sky does, blended
 * between the weather it is turning from and the one it turns into, and how far the wind's heading is
 * turned off its usual line, in radians.
 */
export type WeatherNow = { state: WeatherState; traits: WeatherTraits; veer: number };

/** A spell of weather: what it is, the turn of the wind's heading it brings, and how `thick` its haze lies, 1 as usual. */
type Spell = { state: WeatherState; veer: number; thick: number };

/** What the weather of a spell does, its fog as thick as this one's. */
const traitsOf = ({ state, thick }: Spell): WeatherTraits => {
    const traits = weatherConfig.states[state];
    return {
        ...traits,
        hazeFloor: traits.hazeFloor * thick,
        groundMist: Math.min(1, traits.groundMist * thick),
    };
};

const blendTraits = (from: WeatherTraits, to: WeatherTraits, t: number): WeatherTraits => {
    const mix = (key: Exclude<keyof WeatherTraits, 'hazeTint' | 'strikeMeters'>) => lerp(from[key], to[key], t);
    // A weather with no lightning keeps the reach of the other's, so a storm draws in from far off as it comes.
    const strikeFrom = from.strikesPerMinute > 0 ? from.strikeMeters : to.strikeMeters;
    const strikeTo = to.strikesPerMinute > 0 ? to.strikeMeters : from.strikeMeters;
    return {
        fill: mix('fill'),
        sun: mix('sun'),
        haze: mix('haze'),
        hazeFloor: mix('hazeFloor'),
        hazeGlow: mix('hazeGlow'),
        groundMist: mix('groundMist'),
        hazeTint: from.hazeTint.map((value, index) => lerp(value, to.hazeTint[index], t)) as Vec3,
        clouds: mix('clouds'),
        wind: mix('wind'),
        gustiness: mix('gustiness'),
        banks: mix('banks'),
        walls: mix('walls'),
        dust: mix('dust'),
        rain: mix('rain'),
        snow: mix('snow'),
        aurora: mix('aurora'),
        thunderheads: mix('thunderheads'),
        strikesPerMinute: mix('strikesPerMinute'),
        strikeMeters: [lerp(strikeFrom[0], strikeTo[0], t), lerp(strikeFrom[1], strikeTo[1], t)],
    };
};

/**
 * The weather over the player as they walk. A spell of one weather holds for a few minutes, then turns
 * slowly into another the place can have, more quickly in a restless mood. Under a roof the weather of the
 * last open place goes on. Walking into a place that cannot have the weather (out of the desert in a dust
 * storm) ends the spell soon after. Nothing of it is saved.
 */
export class WeatherSpells {
    private from: Spell = { state: 'clear', veer: 0, thick: 1 };
    private to: Spell = { state: 'clear', veer: 0, thick: 1 };
    /** How far the sky has turned from `from` to `to`, from 0 to 1. */
    private turned = 1;
    /** Seconds left of the spell, at the usual pace. */
    private left = 0;
    /** The odds and pace of the last open place, which hold under a roof. */
    private odds?: WeatherOdds;
    private pace = 1;
    private outOfPlace = false;

    /** With `forced`, the weather is that one always, as `?weather=` asks. */
    constructor(
        private readonly random: SeededRandom,
        private readonly forced?: WeatherState,
    ) {
        if (forced) this.from = this.to = { state: forced, veer: 0, thick: 1 };
    }

    /** Follows the weather on by `deltaSeconds` over the player standing in `place`. */
    update(deltaSeconds: number, place: WeatherPlace): WeatherNow {
        if (!this.forced) this.follow(deltaSeconds, place);

        const t = smoothFraction(this.turned);
        return {
            state: t < 0.5 ? this.from.state : this.to.state,
            traits: blendTraits(traitsOf(this.from), traitsOf(this.to), t),
            veer: lerp(this.from.veer, this.to.veer, t),
        };
    }

    private follow(deltaSeconds: number, place: WeatherPlace): void {
        const odds = weatherOdds(place);
        if (odds) {
            const first = !this.odds;
            this.odds = odds;
            this.pace = weatherPace(place);
            // The first open place the player comes to already has its weather: they were not there to see it turn.
            if (first) {
                this.from = this.to = this.draw(odds);
                this.left = this.spellSeconds();
            }
        }
        if (!this.odds) return;

        if (this.turned < 1) {
            this.turned = Math.min(1, this.turned + (deltaSeconds * this.pace) / weatherConfig.turnSeconds);
            return;
        }
        const fits = (this.odds[this.to.state] ?? 0) > 0;
        if (!fits && !this.outOfPlace) this.left = Math.min(this.left, weatherConfig.outOfPlaceSeconds);

        this.outOfPlace = !fits;
        this.left -= deltaSeconds * this.pace;
        if (this.left <= 0) this.turn(this.odds);
    }

    /** Ends the spell: the weather stays, or turns into one it can become, or failing those any the place can have. */
    private turn(odds: WeatherOdds): void {
        const current = this.to.state;
        const near: WeatherOdds = Object.fromEntries(
            [current, ...weatherConfig.turns[current]].map((state) => [state, odds[state] ?? 0]),
        );
        const next = this.draw(Object.values(near).some((weight) => (weight ?? 0) > 0) ? near : odds);
        this.left = this.spellSeconds();
        this.outOfPlace = false;
        if (next.state === current) return;

        this.from = this.to;
        this.to = next;
        this.turned = 0;
    }

    private draw(odds: WeatherOdds): Spell {
        const state = Object.values(odds).some((weight) => (weight ?? 0) > 0) ? this.random.weighted(odds) : 'clear';
        const { veer, thickness } = weatherConfig;
        return { state, veer: this.random.range(-veer, veer), thick: this.random.range(...thickness) };
    }

    private spellSeconds(): number {
        const [least, most] = weatherConfig.spellSeconds;
        return this.random.range(least, most);
    }
}
