import { type WeatherOdds, type WeatherPlace, weatherConfig, weatherOdds, weatherPace } from '../design/weather';
import { clamp, lerp, smoothFraction, smoothstep } from '../shared/math';
import type { SeededRandom } from '../shared/random';
import type { Vec3 } from '../types/geometry';
import type { WeatherState, WeatherTraits } from '../types/weather';
import type { ZoneId } from '../types/world';

/**
 * The weather over the player now: the one most of the sky shows (`state`), what the sky does, blended
 * between the weather it is turning from and the one it turns into, and how far the wind's heading is
 * turned off its usual line, in radians.
 */
export type WeatherNow = {
    state: WeatherState;
    traits: WeatherTraits;
    veer: number;
    /** How much of their song the weather leaves the birds and insects, from 0 to 1. */
    birdsong: number;
    front?: WeatherFront;
};

/**
 * The front a weather comes on behind: whether it is a shelf of cloud rather than a wall, how far it has come, from 0 on
 * the horizon to 1 here, how plainly it still shows, and the colour of the haze it brings, as a factor.
 */
export type WeatherFront = { isShelf: boolean; comes: number; shows: number; tint: Vec3 };

/** What runs ahead of a front, while the air before it is still clear: the wind, and the dust it lifts. */
const aheadOfFront = ['wind', 'gustiness', 'dust'] as const satisfies readonly (keyof WeatherTraits)[];

/** A spell of weather: what it is, the turn of the wind's heading it brings, and how `thick` its haze lies, 1 as usual. */
type Spell = { state: WeatherState; veer: number; thick: number };

/** How much of the haze a weather brings lies over `zone`, all of it in most. */
const hazeKeptIn = (zone: ZoneId): number => {
    const keeps: Partial<Record<ZoneId, number>> = weatherConfig.ownHaze.keeps;
    return keeps[zone] ?? 1;
};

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
 * How hard the wind blows `turned` of the way into a storm that comes under a shelf of cloud, out of a wind of `from` into
 * one of `to`, and how far everything has hushed: the wind drops to almost nothing, then strikes all at once.
 */
const underShelf = (from: number, to: number, turned: number): { wind: number; hush: number } => {
    const { falls, leaves, strikes, hardest } = weatherConfig.fronts.hush;
    const hush = smoothstep(falls[0], falls[1], turned);
    const struck = smoothstep(strikes[0], strikes[1], turned);
    const spent = smoothstep(strikes[1], 1, turned);
    return { wind: lerp(from * lerp(1, leaves, hush), to * lerp(hardest, 1, spent), struck), hush };
};

/** The lightning of the storm `to` as it draws near, `turned` of the way into it: far off and seldom, then overhead. */
const lightningAhead = (
    to: WeatherTraits,
    turned: number,
): Pick<WeatherTraits, 'strikesPerMinute' | 'strikeMeters'> => {
    const { nears, from } = weatherConfig.fronts.lightning;
    const near = smoothstep(nears[0], nears[1], turned);
    return {
        strikesPerMinute: to.strikesPerMinute * Math.sqrt(near),
        strikeMeters: [lerp(from[0], to.strikeMeters[0], near), lerp(from[1], to.strikeMeters[1], near)],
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
    /** Whether the player stands where the weather follows them (`weatherConfig.follows`). */
    private isFollowed = false;
    /** How much of the haze the weather brings lies where the player is (`weatherConfig.ownHaze`). */
    private hazeKept = 1;

    /** With `forced`, the weather is that one always, as `?weather=` asks. */
    constructor(
        private readonly random: SeededRandom,
        private readonly forced?: WeatherState,
    ) {
        if (forced) this.from = this.to = { state: forced, veer: 0, thick: 1 };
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

        const { fronts } = weatherConfig;
        const { here } = fronts;
        const isFront = this.behindFront();
        const turned = smoothFraction(this.turned);
        const t = isFront ? smoothstep(here * 0.9, 1, this.turned) : turned;
        const [from, to] = [traitsOf(this.from), traitsOf(this.to)];
        const traits = blendTraits(from, to, t);
        if (isFront) for (const key of aheadOfFront) traits[key] = lerp(from[key], to[key], turned);
        const isShelf = isFront && fronts.kinds[this.to.state] === 'shelf';
        const { wind, hush } = isShelf ? underShelf(from.wind, to.wind, this.turned) : { wind: traits.wind, hush: 0 };
        traits.wind = wind;
        traits.hazeFloor *= this.keepHaze(deltaSeconds, place);
        if (isShelf) Object.assign(traits, lightningAhead(to, this.turned));
        return {
            state: t < 0.5 ? this.from.state : this.to.state,
            traits,
            veer: lerp(this.from.veer, this.to.veer, turned),
            birdsong: 1 - Math.max(hush, Math.min(1, traits.rain)),
            ...(isFront && {
                front: {
                    isShelf,
                    comes: Math.min(1, this.turned / here),
                    shows: smoothstep(0, 0.12, this.turned) * (1 - smoothstep(0.86, 1, this.turned)),
                    tint: to.hazeTint,
                },
            }),
        };
    }

    /**
     * Follows the player into the places with haze of their own and out again, for the weather's to thin and thicken as they go. Under a
     * roof it stays as it was outside.
     */
    private keepHaze(deltaSeconds: number, place: WeatherPlace): number {
        if (!weatherOdds(place)) return this.hazeKept;

        const step = deltaSeconds / weatherConfig.ownHaze.seconds;
        this.hazeKept = clamp(hazeKeptIn(place.zone), this.hazeKept - step, this.hazeKept + step);
        return this.hazeKept;
    }

    /** Whether the weather now turning comes on behind a front. */
    private behindFront(): boolean {
        return this.turned < 1 && weatherConfig.fronts.kinds[this.to.state] !== undefined;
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
            const seconds = this.behindFront() ? weatherConfig.fronts.turnSeconds : weatherConfig.turnSeconds;
            this.turned = Math.min(1, this.turned + (deltaSeconds * this.pace) / seconds);
            return;
        }
        const fits = this.isFollowed || (this.odds[this.to.state] ?? 0) > 0;
        if (this.isFollowed && this.shareOf(this.to.state, this.odds) < weatherConfig.follows.rare)
            this.left = Math.min(this.left, weatherConfig.follows.seconds);
        if (!fits && !this.outOfPlace) this.left = Math.min(this.left, weatherConfig.outOfPlaceSeconds);

        this.outOfPlace = !fits;
        this.left -= deltaSeconds * this.pace;
        if (this.left <= 0) this.turn(this.odds);
    }

    /** How much of `odds` is the one weather's, from 0 to 1. */
    private shareOf(state: WeatherState, odds: WeatherOdds): number {
        const total = Object.values(odds).reduce((sum, weight) => sum + (weight ?? 0), 0);
        return total > 0 ? (odds[state] ?? 0) / total : 0;
    }

    private begin(place: WeatherPlace): void {
        this.odds = weatherOdds(place);
        if (!this.odds) return;

        this.pace = weatherPace(place);
        this.hazeKept = hazeKeptIn(place.zone);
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
        const { veer, thickness } = weatherConfig;
        return { state, veer: this.random.range(-veer, veer), thick: this.random.range(...thickness) };
    }

    private spellSeconds(): number {
        const [least, most] = weatherConfig.spellSeconds;
        return this.random.range(least, most);
    }
}
