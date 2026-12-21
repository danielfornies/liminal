import type { StepEcho, UneasySound } from '../audio/AudioEngine';
import { dreamerConfig } from '../design/dreamer';
import { type UneaseKind, uneaseConfig, uneaseKinds } from '../design/unease';
import { clamp, smoothstep } from '../shared/math';
import type { Mood } from '../types/moods';
import type { FootstepSurface } from '../types/world';

/** What the director needs to know each frame. */
export type UneaseState = {
    deltaSeconds: number;
    /** The chunk the player stands in, by key: walking into another is entering a place. */
    place: string;
    mood: Mood;
    /** How strongly the place presses towards a moment (see `pressureOf`); 0 keeps it calm. */
    pressure: number;
    /** Whether the place sets a moment off as the player walks in (see `isHaunted`). */
    haunted: boolean;
    /** Whether the player is out in the dream and free to move: no moment starts otherwise. */
    active: boolean;
    moving: boolean;
    yaw: number;
    /** How hard the dreamer is fleeing (see `fleeingOf`): doors shut behind them the more often, and lock. */
    fleeing: number;
};

/**
 * What a moment does to the picture: `power` is how much light the lamps near the player give (1 as
 * normal), `dread` how far the dark closes in from the edges and the colour drains, from 0 to 1.
 */
export type UneaseEffects = { power: number; dread: number };

/** What the director acts through. */
export type UneaseHooks = {
    sound: (sound: UneasySound) => void;
    /** Drains the place's sound towards `level` (1 as it was) over about `seconds`. */
    hush: (level: number, seconds: number) => void;
    /** Someone else's step on `surface`, after the player's. */
    step: (surface: FootstepSurface, intensity: number, echo: StepEcho) => void;
    /**
     * Swings shut an open door behind the player, out of sight, and, `lock`ing, keeps it shut where that
     * leaves every way on open; false where there is none.
     */
    shutDoorBehind: (lock: boolean) => boolean;
    /** Stands a figure at the edge of sight, gone when looked at; false where there is no room for one. */
    glimpse: () => boolean;
};

/** How many times each kind of moment has played in this world. */
export type UneaseCounts = Partial<Record<UneaseKind, number>>;

/** A moment in progress: it advances each frame, may hear the player's steps, and ends. */
type Episode = {
    kind: UneaseKind;
    seconds: number;
    advance: (state: UneaseState, effects: UneaseEffects) => void;
    heardStep?: (surface: FootstepSurface, intensity: number) => void;
    /** Leaves everything as it was, whether it ran its course or was cut short. */
    finish: () => void;
    done: boolean;
};

const calm: UneaseEffects = { power: 1, dread: 0 };

/** When a moment being tried out plays: seconds after entering, and seconds between. */
const trial = { settle: 6, cooldown: [28, 32] as [number, number] };

const between = (low: number, high: number) => low + Math.random() * (high - low);
const eitherSide = (low: number, high: number) => (Math.random() < 0.5 ? -1 : 1) * between(low, high);

/** The difference between two headings, in radians from 0 to pi. */
const turnBetween = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/**
 * The director of uneasy moments: after the player has settled in, and once in a while after that, the
 * more often the more the place presses, it plays one fit for the place's mood (see `design/unease.ts`),
 * then lets things be. Walking into a haunted place sets one off, if the last has rested long enough.
 */
export class Unease {
    private played = 0;
    private nextAllowed: number;
    private episode?: Episode;
    private place?: string;
    private readonly counts: UneaseCounts;
    private readonly only?: UneaseKind;

    /**
     * @param options.counts How many times each kind has played in this world so far; counted on as they play.
     * @param options.only Plays only this kind of moment, a few seconds after entering and every half minute
     * after, wherever the player is and whatever the mood: for trying one out.
     */
    constructor(
        private readonly hooks: UneaseHooks,
        options: { counts?: UneaseCounts; only?: UneaseKind } = {},
    ) {
        this.counts = options.counts ?? {};
        this.only = options.only;
        this.nextAllowed = this.only ? trial.settle : uneaseConfig.settleSeconds;
    }

    /** The kind of moment playing, if any. */
    get playing(): UneaseKind | undefined {
        return this.episode?.kind;
    }

    update(state: UneaseState): UneaseEffects {
        this.played += state.deltaSeconds;
        const entered = state.place !== this.place;
        this.place = state.place;
        const effects = { ...calm };
        if (this.episode) {
            if (!state.active) this.episode.done = true;
            else {
                this.episode.seconds += state.deltaSeconds;
                this.episode.advance(state, effects);
            }
            if (this.episode.done) {
                this.episode.finish();
                this.episode = undefined;
                return calm;
            }
            return effects;
        }
        if (!state.active) return calm;

        if (this.only) {
            if (this.played < this.nextAllowed || (this.only === 'follower' && !state.moving)) return calm;

            this.begin(state);
            return effects;
        }
        if (state.pressure <= 0 || this.played < uneaseConfig.settleSeconds) return calm;

        const haunting = entered && state.haunted && this.played >= this.nextAllowed - uneaseConfig.haunting.early;
        const chance = (uneaseConfig.perMinute / 60) * state.pressure * state.deltaSeconds;
        if (haunting || (this.played >= this.nextAllowed && Math.random() < chance)) this.begin(state);
        return effects;
    }

    /** Hears one of the player's footfalls, which a follower keeps pace with. */
    heardStep(surface: FootstepSurface, intensity: number): void {
        this.episode?.heardStep?.(surface, intensity);
    }

    /** Starts a moment fit for where the player is, if one will play there. */
    private begin(state: UneaseState): void {
        const weights: Partial<Record<UneaseKind, number>> = this.only
            ? { [this.only]: 1 }
            : this.fitting(state.mood, state.fleeing);
        if (!state.moving) weights.follower = 0;
        for (let attempt = 0; attempt < 3; attempt++) {
            const kind = pick(weights);
            if (!kind) break;
            const episode = this.start(kind, state);
            if (episode) {
                this.episode = episode;
                this.counts[kind] = (this.counts[kind] ?? 0) + 1;
                const [low, high] = this.only ? trial.cooldown : uneaseConfig.cooldown;
                this.nextAllowed = this.played + between(low, high);
                return;
            }
            weights[kind] = 0;
        }
        // Nothing would play here: try again a little later.
        this.nextAllowed = this.played + 5;
    }

    /**
     * The odds of each kind of moment in a place of `mood`, leaving out those played as often as they may.
     * The harder the dreamer flees, the likelier a door shuts behind them.
     */
    private fitting(mood: Mood, fleeing: number): Partial<Record<UneaseKind, number>> {
        const weights: Partial<Record<UneaseKind, number>> = {};
        for (const kind of uneaseKinds) {
            const { weight, moods, times } = uneaseConfig.kinds[kind];
            const spent = times !== undefined && (this.counts[kind] ?? 0) >= times;
            weights[kind] = moods.includes(mood) && !spent ? weight : 0;
        }
        weights.doorShut = (weights.doorShut ?? 0) * (1 + fleeing * dreamerConfig.fleeing.doorShut);
        return weights;
    }

    private start(kind: UneaseKind, state: UneaseState): Episode | undefined {
        const { hooks } = this;
        switch (kind) {
            case 'follower':
                return follower(hooks, state.yaw);
            case 'brownout':
                return brownout(hooks);
            case 'hush':
                return silence(hooks);
            case 'swell':
                return swelling(hooks);
            case 'doorShut':
                return hooks.shutDoorBehind(state.fleeing >= dreamerConfig.fleeing.locksFrom)
                    ? lingering(kind, 6, 0.3)
                    : undefined;
            case 'glimpse':
                return hooks.glimpse() ? lingering(kind, 5, 0.25) : undefined;
            case 'runner':
                return running(hooks);
            default:
                hooks.sound({ kind, pan: eitherSide(0.45, 0.85) });
                return lingering(kind, 7, 0.35);
        }
    }
}

/** A random kind by weight, or none when every weight is 0. */
const pick = (weights: Partial<Record<UneaseKind, number>>): UneaseKind | undefined => {
    const total = uneaseKinds.reduce((sum, kind) => sum + (weights[kind] ?? 0), 0);
    if (total <= 0) return undefined;
    let roll = Math.random() * total;
    for (const kind of uneaseKinds) {
        roll -= weights[kind] ?? 0;
        if (roll < 0) return kind;
    }
    return undefined;
};

/** A moment whose sound plays at its start, leaving a little dread to ebb over `seconds`. */
const lingering = (kind: UneaseKind, seconds: number, dread: number): Episode => {
    const episode: Episode = {
        kind,
        seconds: 0,
        advance: (_, effects) => {
            effects.dread = dread * smoothstep(seconds, 0.5, episode.seconds);
            if (episode.seconds > seconds) episode.done = true;
        },
        finish: () => {},
        done: false,
    };
    return episode;
};

/**
 * Steps keeping pace with the player's, a beat behind and from behind, on the same floor. When the player
 * stops, one more lands; when they turn round, there is nothing, and silence.
 */
const follower = (hooks: UneaseHooks, startYaw: number): Episode => {
    const length = between(14, 24);
    const lag = between(0.28, 0.42);
    const pan = eitherSide(0.05, 0.25);
    let stillFor = 0;
    let lastStep: { surface: FootstepSurface; intensity: number } | undefined;
    const episode: Episode = {
        kind: 'follower',
        seconds: 0,
        advance: (state, effects) => {
            effects.dread = 0.35 * smoothstep(0, 8, episode.seconds);
            stillFor = state.moving ? 0 : stillFor + state.deltaSeconds;
            // Turned round to look: nothing there, and no more steps.
            if (turnBetween(state.yaw, startYaw) > 2.3) episode.done = true;
            if (stillFor > 0.5 || episode.seconds > length) {
                if (lastStep && stillFor > 0.5)
                    hooks.step(lastStep.surface, lastStep.intensity, { delay: between(0.3, 0.7), pan, level: 0.55 });
                episode.done = true;
            }
        },
        heardStep: (surface, intensity) => {
            lastStep = { surface, intensity };
            const swell = clamp(episode.seconds / 6, 0.25, 1);
            hooks.step(surface, intensity, { delay: lag + between(-0.03, 0.03), pan, level: 0.55 * swell });
        },
        finish: () => {},
        done: false,
    };
    return episode;
};

/** Someone running far off, across from one side to the other; sometimes a door slams after them. */
const running = (hooks: UneaseHooks): Episode => {
    const from = eitherSide(0.7, 1);
    hooks.sound({ kind: 'runner', pan: from });
    let slam = Math.random() < 0.4;
    const episode = lingering('runner', 5, 0.3);
    const ebb = episode.advance;
    episode.advance = (state, effects) => {
        ebb(state, effects);
        if (slam && episode.seconds > 2.4) {
            slam = false;
            hooks.sound({ kind: 'slam', pan: -from * 0.6, near: 0.3 });
        }
    };
    return episode;
};

/**
 * The lamps around the player stutter and die, the hum with them, and stay dead a few seconds, sometimes
 * with a breath or a knock in the dark, before they stutter back.
 */
const brownout = (hooks: UneaseHooks): Episode => {
    const length = between(4.5, 8);
    const something = Math.random() < 0.55;
    let heard = false;
    hooks.hush(0.35, 0.8);
    // The lamps stutter a few times a second, not every frame: a failing supply, not a strobe.
    let held = { until: -1, level: 1 };
    const stutter = (t: number) => {
        if (t >= held.until)
            held = { until: t + between(0.06, 0.16), level: Math.random() < 0.5 ? 0.05 : between(0.6, 1) };
        return held.level;
    };
    const episode: Episode = {
        kind: 'brownout',
        seconds: 0,
        advance: (_, effects) => {
            const t = episode.seconds;
            effects.power = t < 0.9 || t > length - 0.8 ? stutter(t) : 0.04;
            effects.dread = 0.5 * smoothstep(0, 1.5, t) * smoothstep(length, length - 1, t);
            if (something && !heard && t > length * 0.5) {
                heard = true;
                hooks.sound({ kind: Math.random() < 0.5 ? 'breath' : 'knock', pan: eitherSide(0.4, 0.8) });
            }
            if (t > length) episode.done = true;
        },
        finish: () => hooks.hush(1, 1.5),
        done: false,
    };
    return episode;
};

/**
 * The sound of the place drains away until only a ringing is left; it holds; then something, a door
 * slammed or knocks, and the hum comes back.
 */
const silence = (hooks: UneaseHooks): Episode => {
    const length = between(7, 11);
    hooks.hush(0.03, 2.5);
    hooks.sound({ kind: 'ringing', seconds: length - 0.5 });
    let broken = false;
    const episode: Episode = {
        kind: 'hush',
        seconds: 0,
        advance: (_, effects) => {
            const t = episode.seconds;
            effects.dread = 0.4 * smoothstep(0, 4, t);
            if (!broken && t > length) {
                broken = true;
                if (Math.random() < 0.6)
                    hooks.sound({ kind: 'slam', pan: eitherSide(0.2, 0.8), near: between(0.4, 1) });
                else hooks.sound({ kind: 'knock', pan: eitherSide(0.5, 0.9) });
            }
            if (t > length + 0.6) episode.done = true;
        },
        finish: () => hooks.hush(1, 4),
        done: false,
    };
    return episode;
};

/**
 * A low drone swells with a quickening heartbeat under it, the dark closing in, as if something were
 * coming; then it cuts off dead, into total silence, and nothing has happened.
 */
const swelling = (hooks: UneaseHooks): Episode => {
    const length = between(7, 10);
    hooks.sound({ kind: 'swell', seconds: length });
    hooks.hush(0.35, length);
    let cut = false;
    const episode: Episode = {
        kind: 'swell',
        seconds: 0,
        advance: (_, effects) => {
            const t = episode.seconds;
            effects.dread = t < length ? 0.85 * (t / length) ** 2 : 0;
            if (!cut && t >= length) {
                cut = true;
                hooks.hush(0, 0.1);
            }
            if (t > length + 1.8) episode.done = true;
        },
        finish: () => hooks.hush(1, 5),
        done: false,
    };
    return episode;
};
