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

/** A spell of weather: what it is, and the turn of the wind's heading it brings. */
type Spell = { state: WeatherState; veer: number };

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
        dust: mix('dust'),
        rain: mix('rain'),
        snow: mix('snow'),
        aurora: mix('aurora'),
        strikesPerMinute: mix('strikesPerMinute'),
        strikeMeters: [lerp(strikeFrom[0], strikeTo[0], t), lerp(strikeFrom[1], strikeTo[1], t)],
    };
};

/**
 * The weather over the player as they walk. A spell of one weather holds for a few minutes, then turns
 * slowly into another the place can have, more quickly in a restless mood. Under a roof the weather of the
 * last open place goes on. Walking into a place that cannot have the weather (out of the desert in a dust
 * storm) ends the spell soon after, but for the sea, which takes whatever weather the player brings out to it and turns
 * in its own time. Nothing of it is saved.
 */
export class WeatherSpells {
    private from: Spell = { state: 'clear', veer: 0 };
    private to: Spell = { state: 'clear', veer: 0 };
    /** How far the sky has turned from `from` to `to`, from 0 to 1. */
    private turned = 1;
    /** Seconds left of the spell, at the usual pace. */
    private left = 0;
    /** The odds and pace of the last open place, which hold under a roof. */
    private odds?: WeatherOdds;
    private pace = 1;
    private outOfPlace = false;
    /** Whether the player stands where the weather follows them (`weatherConfig.follows`). */
    private isFollowed = false;

    /** With `forced`, the weather is that one always, as `?weather=` asks. */
    constructor(
        private readonly random: SeededRandom,
        private readonly forced?: WeatherState,
    ) {
        if (forced) this.from = this.to = { state: forced, veer: 0 };
    }

    /** Whether no open place has been come to yet, so the sky has no weather. */
    get isUndecided(): boolean {
        return !this.odds && !this.forced;
    }

    /**
     * Gives the sky the weather of an open place the player is coming to for the first time, before they can see it: a
     * sky that changed as they stepped out under it would be seen to jump.
     */
    foresee(place: WeatherPlace): void {
        if (this.isUndecided) this.begin(place);
    }

    /** Follows the weather on by `deltaSeconds` over the player standing in `place`. */
    update(deltaSeconds: number, place: WeatherPlace): WeatherNow {
        if (!this.forced) this.follow(deltaSeconds, place);

        const t = smoothFraction(this.turned);
        const { states } = weatherConfig;
        return {
            state: t < 0.5 ? this.from.state : this.to.state,
            traits: blendTraits(states[this.from.state], states[this.to.state], t),
            veer: lerp(this.from.veer, this.to.veer, t),
        };
    }

    private follow(deltaSeconds: number, place: WeatherPlace): void {
        // The first open place the player comes to already has its weather: they were not there to see it turn.
        this.foresee(place);
        const odds = weatherOdds(place);
        if (odds) {
            const { zone, seconds } = weatherConfig.follows;
            const isFollowed = place.zone === zone;
            if (isFollowed && !this.isFollowed) this.left = Math.max(this.left, seconds);
            this.isFollowed = isFollowed;
            this.odds = odds;
            this.pace = weatherPace(place);
        }
        if (!this.odds) return;

        if (this.turned < 1) {
            this.turned = Math.min(1, this.turned + (deltaSeconds * this.pace) / weatherConfig.turnSeconds);
            return;
        }
        const fits = this.isFollowed || (this.odds[this.to.state] ?? 0) > 0;
        if (!fits && !this.outOfPlace) this.left = Math.min(this.left, weatherConfig.outOfPlaceSeconds);

        this.outOfPlace = !fits;
        this.left -= deltaSeconds * this.pace;
        if (this.left <= 0) this.turn(this.odds);
    }

    private begin(place: WeatherPlace): void {
        this.odds = weatherOdds(place);
        if (!this.odds) return;

        this.pace = weatherPace(place);
        this.from = this.to = this.draw(this.odds);
        this.left = this.spellSeconds();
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
        return { state, veer: this.random.range(-weatherConfig.veer, weatherConfig.veer) };
    }

    private spellSeconds(): number {
        const [least, most] = weatherConfig.spellSeconds;
        return this.random.range(least, most);
    }
}
