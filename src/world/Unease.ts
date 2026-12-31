import type { StepEcho, UneasySound } from '../audio/AudioEngine';
import { floodingConfig } from '../design/draining';
import { dreamerConfig } from '../design/dreamer';
import {
    advanceDark,
    type DarkFront,
    darkBehind,
    type FollowingDark,
    frontOf,
    hasCaught,
    isGone,
    noticedIn,
} from '../design/followingDark';
import { beasts, eyelidsAfter, type Hunt, huntConfig, overAfter } from '../design/huntingBeasts';
import {
    fadeReactions,
    holdsBack,
    type LearntReactions,
    learn,
    learntOdds,
    type Variation,
    variationOf,
    warinessAfter,
} from '../design/reactions';
import { type UneaseKind, uneaseConfig, uneaseKinds } from '../design/unease';
import { clamp, smoothstep } from '../shared/math';
import { anyBetween } from '../shared/random';
import type { Beast } from '../types/chunk';
import type { DarkAdvance } from '../types/followingDark';
import type { Vec2 } from '../types/geometry';
import type { Mood } from '../types/moods';
import type { FootstepSurface } from '../types/world';
import { Bearing, type Sign, turnBetween } from './Bearing';
import type { PassedBeast } from './StandingBeasts';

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
    /** Whether they sit beside the statue, or its room is still warm: no moment starts then either. */
    held: boolean;
    moving: boolean;
    running: boolean;
    /** Whether the player sits, reclines or leans, so the body does not say how they take a moment. */
    resting: boolean;
    yaw: number;
    /** Where the player stands, `[x, z]`, and how they move over the ground, in metres a second. */
    position: Vec2;
    velocity: Vec2;
    /** Whether the place has a roof, and lamps to go out. */
    roofed: boolean;
    /** The stone wolves and the wrecks they have walked past that stand behind them, by key, nearest first (`StandingBeasts.ts`). */
    beastsBehind: readonly Pick<PassedBeast, 'key' | 'beast'>[];
    /**
     * The beast that has come near them of itself, or has them: the goat (`Stalker.ts`), or the wolf in the tunnel
     * (`LurkingWolf.ts`).
     */
    stalked?: { by: Beast; how: 'near' | 'caught' };
    /** How hard the dreamer is fleeing (see `fleeingOf`): doors shut behind them the more often, and lock. */
    fleeing: number;
    /** Whether the dark is not to come of itself yet: it is first seen taking the statue (`design/takenByDark.ts`). */
    darkWaits: boolean;
    /** Whether someone in sight holds up a palm to the player, so stopping answers them and not the moment. */
    warned: boolean;
};

/**
 * What a moment does to the picture: `power` is how much light the lamps near the player give (1 as
 * normal), `dread` how far the dark closes in from the edges and the colour drains, from 0 to 1. `front` is
 * where the dark that follows stands, while it does, and `dark` how it takes the player. `blackout` is how far all
 * has gone black once it has caught them, from 0 to 1, with only their breath to hear. `eyesOpen` is how far open their
 * eyes are, from 0 to 1, while a moment has shut them.
 */
export type UneaseEffects = {
    power: number;
    dread: number;
    front?: DarkFront;
    dark?: DarkAdvance;
    blackout?: number;
    eyesOpen?: number;
};

/** A door shut behind the player: how far off, and how many seconds it takes to fall shut. */
export type ShutDoor = { distance: number; seconds: number };

/** What the director acts through. */
export type UneaseHooks = {
    /** Plays a sound; false where it was held back, and nothing is heard. */
    sound: (sound: UneasySound) => boolean;
    /** Drains the place's sound towards `level` (1 as it was) over about `seconds`. */
    hush: (level: number, seconds: number) => void;
    /** Someone else's step on `surface`, after the player's. */
    step: (surface: FootstepSurface, intensity: number, echo: StepEcho) => void;
    /**
     * Swings shut an open door behind the player, out of sight, and, `lock`ing, keeps it shut where that
     * leaves every way on open; none where there is none to shut.
     */
    shutDoorBehind: (lock: boolean, variation: Variation) => ShutDoor | undefined;
    /** Stands a figure at the edge of sight, gone when looked at; false where there is no room for one. */
    glimpse: (variation: Variation) => boolean;
    /** Whether the player looked at the last figure. */
    glimpseLookedAt: () => boolean;
    /** Wakes the beast `key` behind the player; false where it cannot come after them. */
    hunt: (variation: Variation, key: string) => boolean;
    /** The hunt as it goes, and how far off the beast is; none once it is over. */
    hunting: () => { hunt: Hunt; distance: number } | undefined;
    /** Has the sea come back into the rooms by the way behind the player; false where none stands, or it has no room to rise. */
    flood: () => boolean;
    /** Calls the hunt off: a wolf is stone again where it stands, and a wreck lies down. */
    callOff: () => void;
};

/** How many times each kind of moment has played in this world. */
export type UneaseCounts = Partial<Record<UneaseKind, number>>;

/** What a moment plays through: the hooks, and a way to say when the player can first tell something is wrong. */
type Stage = UneaseHooks & {
    /** Something can be noticed `delay` seconds from now; `surely`, unless the player may well miss it. */
    notice: (delay?: number, surely?: boolean) => void;
    /** The player looked at what there was to see. */
    lookedAt: () => void;
};

/**
 * What the player does about a moment, being read: `from` when they could notice it, and `until` when it is
 * too late to be an answer, in seconds of play. `surely` is whether they cannot have missed it. `walking` and
 * `lookingRound` are what they were doing before it.
 */
type Reading = {
    kind: UneaseKind;
    from?: number;
    until: number;
    surely: boolean;
    walking: boolean;
    lookingRound: boolean;
};

/** A moment in progress: it advances each frame, may hear the player's steps, and ends. */
type Episode = {
    kind: UneaseKind;
    seconds: number;
    advance: (state: UneaseState, effects: UneaseEffects) => void;
    heardStep?: (surface: FootstepSurface, intensity: number) => void;
    /** Leaves everything as it was, whether it ran its course or was cut short. */
    finish: () => void;
    done: boolean;
    /** Whether the player goes on noticing it for as long as it plays. */
    lasting?: true;
    /** Set while the player has had no way to notice it yet: it counts among its kind's `times` once they could. */
    unnoticed?: boolean;
};

const calm: UneaseEffects = { power: 1, dread: 0 };

/** When a moment being tried out plays: seconds after entering, and seconds between. */
const trial = { settle: 6, cooldown: [28, 32] as [number, number] };

/** The moments that come only to someone on the move. */
const setOffWalking: readonly UneaseKind[] = ['follower', 'dark'];

/** How a sound beside the player is changed from the usual. */
const changeOf = ({ far, slow, extra }: Variation) => ({ far, slow, extra });
const eitherSide = (low: number, high: number) => (Math.random() < 0.5 ? -1 : 1) * anyBetween(low, high);

/**
 * The director of uneasy moments: after the player has settled in, and once in a while after that, the
 * more often the more the place presses, it plays one fit for the place's mood (see `design/unease.ts`),
 * then lets things be. Walking into a haunted place sets one off, if the last has rested long enough. It
 * watches what each moment makes the player do, and learns which work on them (see `design/reactions.ts`).
 */
export class Unease {
    private played = 0;
    private nextAllowed: number;
    private episode?: Episode;
    private place?: string;
    private readonly counts: UneaseCounts;
    /** How many times the dark turned back before the player could notice it, since it last counted. */
    private unnoticed = 0;
    private readonly reactions: LearntReactions;
    private readonly only?: UneaseKind;
    private readonly stage: Stage;
    private readonly bearing = new Bearing();
    private reading?: Reading;
    /** The kind of the last moment, and how each kind last played. */
    private last?: UneaseKind;
    private readonly variations: Partial<Record<UneaseKind, Variation>> = {};
    /** Whether each beast walked past wakes, by key, the one that is waking, and when the next may try. */
    private readonly beasts = new Map<string, boolean>();
    private waking?: string;
    private nextHunt: number;
    /** How much the player seems to expect something, since the last moment. */
    private wary = 0;

    /**
     * @param options.counts How many times each kind has played in this world so far; counted on as they play.
     * @param options.reactions What was learnt in this world so far; learnt on as they play.
     * @param options.only Plays only this kind of moment, a few seconds after entering and every half minute
     * after, wherever the player is and whatever the mood: for trying one out.
     */
    constructor(
        hooks: UneaseHooks,
        options: { counts?: UneaseCounts; reactions?: LearntReactions; only?: UneaseKind } = {},
    ) {
        this.counts = options.counts ?? {};
        this.reactions = options.reactions ?? {};
        this.only = options.only;
        this.stage = {
            ...hooks,
            sound: (sound) => {
                const heard = hooks.sound(sound);
                if (heard) this.notice(uneaseConfig.reactions.madeOutAfter[sound.kind]);
                return heard;
            },
            step: (surface, intensity, echo) => {
                hooks.step(surface, intensity, echo);
                this.notice(echo.delay);
            },
            notice: (delay, surely) => this.notice(delay, surely),
            lookedAt: () => this.answer({ kind: 'turned', began: this.played }),
        };
        this.nextAllowed = this.only ? trial.settle : uneaseConfig.settleSeconds;
        this.nextHunt = this.only ? trial.settle : huntConfig.wakes.settles;
    }

    /** The kind of moment playing, if any. */
    get playing(): UneaseKind | undefined {
        return this.episode?.kind;
    }

    /** Whether the dark that follows is here, or may still come in this world. */
    get darkMayCome(): boolean {
        const { times = Number.POSITIVE_INFINITY } = uneaseConfig.kinds.dark;
        return this.playing === 'dark' || this.only === 'dark' || (!this.only && (this.counts.dark ?? 0) < times);
    }

    /**
     * Has the dark that stands in the world already go on after the player from here, in place of any other moment. It
     * counts among no `times`, and teaches the dream nothing.
     */
    follow(dark: FollowingDark): void {
        this.episode?.finish();
        this.reading = undefined;
        this.episode = creepingDark(this.stage, dark, 1);
        this.last = 'dark';
        this.nextAllowed = this.played + anyBetween(...uneaseConfig.cooldown);
    }

    /** Has a beast that comes of itself be the moment: `near` once whatever plays is over, and at once where it has `caught` them. */
    private beStalked({ by, how }: NonNullable<UneaseState['stalked']>): void {
        if (this.playing === by || (this.episode && how === 'near')) return;

        this.episode?.finish();
        this.reading = undefined;
        this.episode = hunted(this.stage, by);
        this.last = by;
        this.wary = 0;
        this.nextAllowed = this.played + anyBetween(...uneaseConfig.cooldown);
    }

    update(state: UneaseState): UneaseEffects {
        this.played += state.deltaSeconds;
        const entered = state.place !== this.place;
        this.place = state.place;
        this.watch(state);
        if (state.stalked) this.beStalked(state.stalked);
        const effects = { ...calm };
        if (this.episode) return this.playOn(this.episode, state);

        this.wakeBeast(state);
        if (this.episode || (this.only && isBeast(this.only)) || !this.mayBegin(state)) return effects;

        if (this.only) {
            if (this.played < this.nextAllowed || (setOffWalking.includes(this.only) && !state.moving)) return calm;

            this.begin(state);
            return effects;
        }
        if (holdsBack(this.wary, this.played - this.nextAllowed)) return calm;

        const haunting = entered && state.haunted && this.played >= this.nextAllowed - uneaseConfig.haunting.early;
        const chance = (uneaseConfig.perMinute / 60) * state.pressure * state.deltaSeconds;
        if (haunting || (this.played >= this.nextAllowed && Math.random() < chance)) this.begin(state);
        return effects;
    }

    /** Plays the moment under way on by a frame. */
    private playOn(episode: Episode, state: UneaseState): UneaseEffects {
        const effects = { ...calm };
        if (!state.active) episode.done = true;
        else {
            episode.seconds += state.deltaSeconds;
            const { unnoticed } = episode;
            episode.advance(state, effects);
            if (unnoticed && !episode.unnoticed) this.count(episode.kind);
        }
        if (!episode.done) return effects;

        episode.finish();
        // The rest after a moment that lasts begins once it is over.
        if (episode.lasting) this.nextAllowed += episode.seconds;
        if (episode.unnoticed && ++this.unnoticed >= uneaseConfig.dark.unnoticed) this.count(episode.kind);
        if (isBeast(episode.kind)) this.nextHunt = this.played + (this.only ? trial.settle : huntConfig.wakes.rests);
        this.episode = undefined;
        return calm;
    }

    /** Whether a moment may begin where the player is: one being tried out may, however calm the place. */
    private mayBegin({ active, held, pressure }: UneaseState): boolean {
        if (!active || held) return false;

        return this.only !== undefined || (pressure > 0 && this.played >= uneaseConfig.settleSeconds);
    }

    /** Hears one of the player's footfalls, which a follower keeps pace with. */
    heardStep(surface: FootstepSurface, intensity: number): void {
        this.episode?.heardStep?.(surface, intensity);
    }

    /**
     * Wakes one of the beasts the player has walked past, now and then, whatever the mood: the first of its kind in a
     * world for certain. Each is asked once whether it wakes, and one that will tries until it can.
     */
    private wakeBeast(state: UneaseState): void {
        if (!state.moving || !state.active || state.held || this.played < this.nextHunt) return;
        if (this.only && !isBeast(this.only)) return;

        this.nextHunt = this.played + 0.5;
        for (const { key, beast } of state.beastsBehind) {
            const count = this.counts[beast] ?? 0;
            const { times = Number.POSITIVE_INFINITY } = uneaseConfig.kinds[beast];
            if (this.only ? this.only !== beast : count >= times) continue;

            const wakes =
                this.beasts.get(key) ?? (!!this.only || count === 0 || Math.random() < huntConfig.wakes.chance);
            this.beasts.set(key, wakes);
            if (!wakes) continue;

            this.waking = key;
            if (this.play(beast, state)) return;
        }
    }

    /** Starts a moment fit for where the player is, if one will play there. */
    private begin(state: UneaseState): void {
        const weights: Partial<Record<UneaseKind, number>> = this.only
            ? { [this.only]: 1 }
            : this.fitting(state.mood, state.fleeing);
        if (!state.moving) weights.follower = 0;
        if (!state.moving || !state.roofed || (state.darkWaits && !this.only)) weights.dark = 0;
        // The same kind comes twice running only where no other will play.
        const again = this.last && weights[this.last] ? this.last : undefined;
        if (again) weights[again] = 0;
        for (let kind = pick(weights); kind; kind = pick(weights)) {
            if (this.play(kind, state)) return;

            weights[kind] = 0;
        }
        if (again && this.play(again, state)) return;

        // Nothing would play here: try again a little later.
        this.nextAllowed = this.played + 5;
    }

    /** Plays a moment of `kind`, if it will play where the player is, and starts reading how they take it. */
    private play(kind: UneaseKind, state: UneaseState): boolean {
        const variation = variationOf(this.reactions[kind], this.variations[kind]);
        const { walking, lookingRound } = this.bearing;
        this.reading = { kind, until: 0, surely: false, walking, lookingRound };
        const episode = this.start(kind, state, variation);
        if (!episode) {
            this.reading = undefined;
            return false;
        }
        this.episode = episode;
        this.last = kind;
        this.variations[kind] = variation;
        this.wary = 0;
        if (!episode.unnoticed) this.count(kind);
        const [low, high] = this.only ? trial.cooldown : uneaseConfig.cooldown;
        this.nextAllowed = this.played + anyBetween(low, high);
        return true;
    }

    private count(kind: UneaseKind): void {
        this.counts[kind] = (this.counts[kind] ?? 0) + 1;
        if (kind === 'dark') this.unnoticed = 0;
    }

    /**
     * Watches the player's body: what it does as a moment comes answers it, and what it does once a moment is
     * past shows whether they expect another. Out of the dream, or at rest, it says nothing.
     */
    private watch(state: UneaseState): void {
        if (state.active) fadeReactions(this.reactions, state.deltaSeconds);
        if (!state.active || state.resting) {
            this.bearing.restart();
            this.reading = undefined;
            this.wary = warinessAfter(this.wary, state.deltaSeconds, []);
            return;
        }
        const signs = this.bearing.update(state);
        const unasked = this.reading || this.episode?.lasting || !this.last ? [] : signs.map(({ kind }) => kind);
        this.wary = warinessAfter(this.wary, state.deltaSeconds, unasked);
        for (const sign of signs) {
            // Stopping before a raised palm says nothing of what the moment itself does to them.
            if (sign.kind === 'froze' && state.warned) this.reading = undefined;
            else this.answer({ ...sign, began: this.played - sign.heldSeconds });
        }
        this.stopReading();
    }

    /** Marks that something of the moment can be noticed `delay` seconds from now. */
    private notice(delay = 0, surely = true): void {
        const { reading } = this;
        if (!reading) return;

        reading.from ??= this.played + delay;
        reading.until = Math.max(reading.until, this.played + delay + uneaseConfig.reactions.afterSeconds);
        reading.surely ||= surely;
    }

    /** Takes what the player did as their answer to the moment, if it began once they could notice it. */
    private answer({ kind, began }: { kind: Sign['kind']; began: number }): void {
        const { reading } = this;
        if (reading?.from === undefined || began < reading.from) return;
        if (kind === 'turned' && reading.lookingRound) return;

        learn(this.reactions, reading.kind, kind);
        this.reading = undefined;
    }

    /**
     * Stops reading once it is too late for an answer. The player ignored the moment if they cannot have
     * missed it and were walking: someone already still may have frozen, or be away.
     */
    private stopReading(): void {
        const { reading, episode } = this;
        if (!reading) return;
        if (episode?.lasting && reading.from !== undefined) this.notice();
        if (reading.from === undefined ? episode : this.played <= reading.until) return;

        if (reading.surely && reading.walking) learn(this.reactions, reading.kind, 'ignored');
        this.reading = undefined;
    }

    /**
     * The odds of each kind of moment in a place of `mood`, leaving out those played as often as they may.
     * Those that move the player come more, and those they ignore less. The harder the dreamer flees, the
     * likelier a door shuts behind them.
     */
    private fitting(mood: Mood, fleeing: number): Partial<Record<UneaseKind, number>> {
        const weights: Partial<Record<UneaseKind, number>> = {};
        for (const kind of uneaseKinds) {
            const { weight, moods, times } = uneaseConfig.kinds[kind];
            const spent = times !== undefined && (this.counts[kind] ?? 0) >= times;
            weights[kind] = moods.includes(mood) && !spent ? weight * learntOdds(this.reactions[kind]) : 0;
        }
        weights.doorShut = (weights.doorShut ?? 0) * (1 + fleeing * dreamerConfig.fleeing.doorShut);
        return weights;
    }

    private start(kind: UneaseKind, state: UneaseState, variation: Variation): Episode | undefined {
        const { stage } = this;
        switch (kind) {
            case 'follower':
                return follower(stage, state.yaw, variation);
            case 'brownout':
                return brownout(stage, variation);
            case 'hush':
                return silence(stage, variation);
            case 'swell':
                return swelling(stage);
            case 'doorShut':
                return doorShutting(stage, state.fleeing >= dreamerConfig.fleeing.locksFrom, variation);
            case 'glimpse':
                return glimpsed(stage, variation);
            case 'runner':
                return running(stage);
            case 'flood':
                return flooded(stage);
            case 'dark':
                return Object.assign(creepingDark(stage, darkBehind(wayOf(state)), 1 / variation.slow), {
                    unnoticed: true,
                });
            case 'wolf':
            case 'wreck':
                return this.waking !== undefined && stage.hunt(variation, this.waking)
                    ? hunted(stage, kind)
                    : undefined;
            case 'goat':
                return undefined;
            default:
                stage.sound({ kind, pan: variation.side * anyBetween(0.45, 0.85), change: changeOf(variation) });
                return lingering(kind, 7, 0.35);
        }
    }
}

const isBeast = (kind: UneaseKind): kind is Beast => kind in beasts;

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

/** A door swinging shut behind the player, which they may not hear from far off. */
const doorShutting = (stage: Stage, lock: boolean, variation: Variation): Episode | undefined => {
    const door = stage.shutDoorBehind(lock, variation);
    if (!door) return undefined;

    const heard = door.distance <= uneaseConfig.reactions.doorHeardWithin;
    stage.notice(0, heard);
    stage.notice(door.seconds, heard);
    return lingering('doorShut', 6, 0.3);
};

/** The sea come back: the lamps falter as it reaches them, and it is over once it has stopped rising. */
const flooded = (stage: Stage): Episode | undefined => {
    if (!stage.flood()) return undefined;

    const { comes, stands } = floodingConfig;
    const falters = { from: comes * 0.25, until: comes * 0.42 };
    stage.notice(1.2);
    const episode: Episode = {
        kind: 'flood',
        lasting: true,
        seconds: 0,
        advance: (_, effects) => {
            const t = episode.seconds;
            if (t > falters.from && t < falters.until)
                effects.power = Math.sin(t * 23) * Math.sin(t * 7.1) > 0.1 ? 0.35 : 0.9;
            effects.dread = 0.3 * smoothstep(0, comes * 0.6, t) * smoothstep(comes + stands, comes, t);
            if (t > comes + stands) episode.done = true;
        },
        finish: () => {},
        done: false,
    };
    return episode;
};

/** A figure at the edge of sight, which the player may never see: only looking at it says they did. */
const glimpsed = (stage: Stage, variation: Variation): Episode | undefined => {
    if (!stage.glimpse(variation)) return undefined;

    stage.notice(0, false);
    const episode = lingering('glimpse', 5, 0.25);
    const ebb = episode.advance;
    let looked = false;
    episode.advance = (state, effects) => {
        ebb(state, effects);
        if (looked || !stage.glimpseLookedAt()) return;

        looked = true;
        stage.lookedAt();
    };
    return episode;
};

/**
 * Steps keeping pace with the player's, a beat behind and from behind, on the same floor. When the player
 * stops, one more lands, or a few; when they turn round, there is nothing, and silence.
 */
const follower = (stage: Stage, startYaw: number, { side, far, slow, extra }: Variation): Episode => {
    const length = anyBetween(14, 24);
    const lag = anyBetween(0.28, 0.42) * slow;
    const pan = side * anyBetween(0.05, 0.25);
    const level = 0.55 * (1.3 - 0.6 * far);
    const last = Math.max(1, 1 + extra);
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
                for (let step = 0; lastStep && stillFor > 0.5 && step < last; step++) {
                    const delay = anyBetween(0.3, 0.7) + 0.6 * slow * step;
                    stage.step(lastStep.surface, lastStep.intensity, { delay, pan, level });
                }
                episode.done = true;
            }
        },
        heardStep: (surface, intensity) => {
            lastStep = { surface, intensity };
            const swell = clamp(episode.seconds / 6, 0.25, 1);
            stage.step(surface, intensity, { delay: lag + anyBetween(-0.03, 0.03), pan, level: level * swell });
        },
        finish: () => {},
        done: false,
    };
    return episode;
};

/** Someone running far off, across from one side to the other; sometimes a door slams after them. */
const running = (stage: Stage): Episode => {
    const from = eitherSide(0.7, 1);
    stage.sound({ kind: 'runner', pan: from });
    let slam = Math.random() < 0.4;
    const episode = lingering('runner', 5, 0.3);
    const ebb = episode.advance;
    episode.advance = (state, effects) => {
        ebb(state, effects);
        if (slam && episode.seconds > 2.4) {
            slam = false;
            stage.sound({ kind: 'slam', pan: -from * 0.6, near: 0.3 });
        }
    };
    return episode;
};

/**
 * The lamps around the player stutter and die, the hum with them, and stay dead a few seconds, sometimes
 * with a breath or a knock in the dark, before they stutter back.
 */
const brownout = (stage: Stage, variation: Variation): Episode => {
    const length = anyBetween(4.5, 8) * variation.slow;
    const something = Math.random() < 0.55;
    let heard = false;
    stage.hush(0.35, 0.8);
    stage.notice();
    // The lamps stutter a few times a second, not every frame: a failing supply, not a strobe.
    let held = { until: -1, level: 1 };
    const stutter = (t: number) => {
        if (t >= held.until)
            held = { until: t + anyBetween(0.06, 0.16), level: Math.random() < 0.5 ? 0.05 : anyBetween(0.6, 1) };
        return held.level;
    };
    const episode: Episode = {
        kind: 'brownout',
        lasting: true,
        seconds: 0,
        advance: (_, effects) => {
            const t = episode.seconds;
            effects.power = t < 0.9 || t > length - 0.8 ? stutter(t) : 0.04;
            effects.dread = 0.5 * smoothstep(0, 1.5, t) * smoothstep(length, length - 1, t);
            if (something && !heard && t > length * 0.5) {
                heard = true;
                stage.sound({
                    kind: Math.random() < 0.5 ? 'breath' : 'knock',
                    pan: variation.side * anyBetween(0.4, 0.8),
                    change: changeOf(variation),
                });
            }
            if (t > length) episode.done = true;
        },
        finish: () => stage.hush(1, 1.5),
        done: false,
    };
    return episode;
};

/**
 * The sound of the place drains away until only a ringing is left; it holds; then something, a door
 * slammed or knocks, and the hum comes back.
 */
const silence = (stage: Stage, variation: Variation): Episode => {
    const { side, far, slow } = variation;
    const length = anyBetween(7, 11) * slow;
    stage.hush(0.03, 2.5);
    stage.sound({ kind: 'ringing', seconds: length - 0.5 });
    let broken = false;
    const episode: Episode = {
        kind: 'hush',
        lasting: true,
        seconds: 0,
        advance: (_, effects) => {
            const t = episode.seconds;
            effects.dread = 0.4 * smoothstep(0, 4, t);
            if (!broken && t > length) {
                broken = true;
                if (Math.random() < 0.6)
                    stage.sound({
                        kind: 'slam',
                        pan: side * anyBetween(0.2, 0.8),
                        near: anyBetween(0.9 - far, 1.5 - far),
                    });
                else stage.sound({ kind: 'knock', pan: side * anyBetween(0.5, 0.9), change: changeOf(variation) });
            }
            if (t > length + 0.6) episode.done = true;
        },
        finish: () => stage.hush(1, 4),
        done: false,
    };
    return episode;
};

/**
 * A low drone swells with a quickening heartbeat under it, the dark closing in, as if something were
 * coming; then it cuts off dead, into total silence, and nothing has happened.
 */
const swelling = (stage: Stage): Episode => {
    const length = anyBetween(7, 10);
    stage.sound({ kind: 'swell', seconds: length });
    stage.hush(0.35, length);
    let cut = false;
    const episode: Episode = {
        kind: 'swell',
        lasting: true,
        seconds: 0,
        advance: (_, effects) => {
            const t = episode.seconds;
            effects.dread = t < length ? 0.85 * (t / length) ** 2 : 0;
            if (!cut && t >= length) {
                cut = true;
                stage.hush(0, 0.1);
            }
            if (t > length + 1.8) episode.done = true;
        },
        finish: () => stage.hush(1, 5),
        done: false,
    };
    return episode;
};

/**
 * Lamps go out one after another behind the player, up to a front that follows them (see
 * `design/followingDark.ts`), the hum fading as it nears. Stopping holds it and facing it drives it off, the lamps
 * coming back. If it catches them all goes black, with only their own breath to hear; then the light returns, and
 * nothing has happened.
 */
const creepingDark = (stage: Stage, from: FollowingDark, eagerness: number): Episode => {
    const { near, faced, closes, holds, returns } = uneaseConfig.dark;
    let dark = from;
    let isFaced = false;
    // One the player already sees stands there whole; any other gathers unseen.
    const seen = from.gap <= near;
    let caughtAt: number | undefined;
    // The sound is drained in steps, as each asks the sound engine for a new fade.
    let hushed = 1;
    const drainTo = (level: number, seconds: number) => {
        if (Math.abs(level - hushed) < 0.1 && level !== 0) return;

        hushed = level;
        stage.hush(level, seconds);
    };
    const inTheBlack = (effects: UneaseEffects, since: number) => {
        const black = smoothstep(0, closes, since) * smoothstep(closes + holds + returns, closes + holds, since);
        effects.blackout = black;
        effects.dread = black;
        if (since > closes + holds) drainTo(1, returns);
        if (since > closes + holds + returns) episode.done = true;
    };
    const episode: Episode = {
        kind: 'dark',
        lasting: true,
        seconds: 0,
        advance: (state, effects) => {
            if (caughtAt === undefined) {
                dark = advanceDark(dark, state, eagerness);
                isFaced ||= dark.facedFor >= faced;
                if (!state.roofed) dark = { ...dark, withdrawing: true };
                if (dark.gap <= near && !dark.withdrawing) {
                    stage.notice();
                    episode.unnoticed = false;
                }
                effects.dark = takingOf(dark, isFaced);
                const closeness = smoothstep(near + 4, 1, dark.gap);
                effects.dread = 0.45 * closeness;
                drainTo(1 - 0.85 * closeness, 1);
                if (isGone(dark)) episode.done = true;
                if (!hasCaught(dark)) {
                    effects.front = frontOf(dark, state.position, seen ? 1 : smoothstep(0, 1.5, episode.seconds));
                    return;
                }
                caughtAt = episode.seconds;
                drainTo(0, closes);
            }
            effects.dark = { state: 'caught', noticedIn: 0 };
            const since = episode.seconds - caughtAt;
            // Until all is black the front still stands where it caught them.
            if (since < closes) effects.front = frontOf(dark, state.position, 1);
            inTheBlack(effects, since);
        },
        finish: () => stage.hush(1, 3),
        done: false,
    };
    return episode;
};

/**
 * A beast of stone coming after the player (see `design/huntingBeasts.ts` and `world/BeastHunt.ts`), the place falling
 * quieter as it nears. The moment is over once it is stone or a wreck again, or has lost them. If it reaches them, their eyes shut
 * on it, with only their own breath to hear, until it has dragged them off or they open on nothing.
 */
const hunted = (stage: Stage, beast: Beast): Episode => {
    let hushed = 1;
    const drainTo = (level: number, seconds: number) => {
        if (Math.abs(level - hushed) < 0.1) return;

        hushed = level;
        stage.hush(level, seconds);
    };
    const episode: Episode = {
        kind: beast,
        lasting: true,
        seconds: 0,
        advance: (_, effects) => {
            const now = stage.hunting();
            if (!now || (now.hunt.state !== 'hunting' && now.hunt.state !== 'caught')) {
                episode.done = true;
                return;
            }
            const { hunt, distance } = now;
            if (hunt.state === 'caught') {
                const { leaps, shuts, dark } = huntConfig.caught;
                const eyesOpen = eyelidsAfter(hunt.seconds);
                effects.eyesOpen = eyesOpen;
                effects.dread = 1 - eyesOpen;
                if (hunt.seconds < leaps + shuts + dark) drainTo(0, 0.2);
                else drainTo(1, 3);
                if (hunt.seconds >= overAfter) episode.done = true;
                return;
            }
            if (distance <= huntConfig.heard) stage.notice();
            const closeness = smoothstep(huntConfig.near + 2, huntConfig.reach, distance);
            effects.dread = 0.4 * closeness;
            drainTo(1 - 0.6 * closeness, 1.5);
        },
        finish: () => {
            stage.callOff();
            stage.hush(1, 3);
        },
        done: false,
    };
    return episode;
};

/** How `dark` takes the player, `isFaced` being whether they have walked into it. */
const takingOf = (dark: FollowingDark, isFaced: boolean): DarkAdvance => ({
    state: dark.withdrawing ? 'withdrawing' : 'coming',
    noticedIn: noticedIn(dark),
    ...(dark.withdrawing && isFaced ? { faced: true } : {}),
});

/** The way the player is going, or, standing still, the way they look. */
const wayOf = ({ velocity, yaw }: UneaseState): Vec2 =>
    Math.hypot(...velocity) > 0.1 ? unit(velocity) : [-Math.sin(yaw), -Math.cos(yaw)];

/** `vector` at a length of 1. */
const unit = ([x, z]: Vec2): Vec2 => {
    const length = Math.hypot(x, z);
    return [x / length, z / length];
};
