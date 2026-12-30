import { type Call, isSeen, mannerFor, type SignKind, sensingConfig, settlesAfter } from '../design/sensing';
import { clamp, lerp, smoothFraction, smoothstep } from '../shared/math';
import { anyWithin } from '../shared/random';
import type { Dreamer } from '../types/dreamer';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Mood } from '../types/moods';
import { type FoundWay, placeAlong } from './WayThrough';

/** How near they come to the place shown before it has shown them all it can, in metres. */
const reached = 1.2;

/** What sensing the way asks of the world each frame. */
export type SensingState = {
    deltaSeconds: number;
    /** Whether they sit, lie, lean or crouch without moving, out in the dream, with nothing else going on. */
    still: boolean;
    position: Vec2;
    mood: Mood;
    dreamer: Dreamer;
    /** The way on foot out of the room, `looking` until it is found; none where none leads on. */
    way: () => FoundWay | 'looking' | undefined;
};

/** What the signs act through. */
export type SensingHooks = {
    /** Whether the place has what this sign takes: a wind, a lamp by the way, a door on it, an open one behind. */
    has: (kind: SignKind, sensed: Sensed) => boolean;
    /** Something heard from `from`. */
    call: (call: Call, from: Vec2) => void;
    /** One knock at the first shut door along the way. */
    knock: (way: FoundWay) => void;
    /** Swings an open door shut that lies away from the way. */
    shutBehind: (sensed: Sensed) => void;
};

/** The way as someone senses it: `at` where, the unit vector towards the place it shows, `to`, and the way itself. */
export type Sensed = { at: Vec2; heading: Vec2; to: Vec2; way: FoundWay };

/**
 * Someone keeping still and finding their bearings (`design/sensing.ts`): the place draws back, and then one thing round
 * them shows the way on. What is seen stays a while after they get up. Nothing of it is kept.
 */
export class Sensing {
    private stillFor = 0;
    private sensed?: Sensed;
    /** What shows the way now, and what was last chosen, for the next time to choose another. */
    private shown: SignKind[] = [];
    private last?: SignKind;
    private lastCall?: Call;
    private untilAgain = 0;
    private untilKnock?: number;
    private sinceUp = 0;
    /** How far the place has drawn back, and the lamps behind have sunk, each from 0 to 1. */
    private quieted = 0;
    private sunk = 0;
    private quietest = 1;

    /** With `only`, that sign alone ever shows, to try it. */
    constructor(
        private readonly hooks: SensingHooks,
        private readonly only?: SignKind,
    ) {}

    /** The unit vector the wind comes round to blow along, while it shows the way. */
    get wind(): Vec2 | undefined {
        return this.shown.includes('wind') ? this.sensed?.heading : undefined;
    }

    /** Whether the lamp by the way on burns brighter. */
    get asksForLamp(): boolean {
        return this.shown.includes('lamp');
    }

    /** What shows the way now, for whoever looks on in architect mode. */
    get signs(): readonly SignKind[] {
        return this.shown;
    }

    /** How much of the place's sound is left. */
    get soundLeft(): number {
        return lerp(1, this.quietest, smoothFraction(this.quieted));
    }

    /** How much of its light a lamp at `position` keeps: those behind someone being pushed on sink. */
    lightLeftAt([x, , z]: Vec3): number {
        if (this.sunk === 0 || !this.sensed) return 1;

        const { at, heading } = this.sensed;
        const { least, over } = sensingConfig.lamps;
        const behind = -((x - at[0]) * heading[0] + (z - at[1]) * heading[1]);
        return lerp(1, least, smoothFraction(this.sunk) * smoothstep(over[0], over[1], behind));
    }

    update(state: SensingState): void {
        const { deltaSeconds, still, position, mood, dreamer } = state;
        const { quietens, lamps, outlasts } = sensingConfig;
        const towards = (level: number, up: boolean, seconds: number) =>
            clamp(level + (up ? deltaSeconds : -deltaSeconds) / seconds, 0, 1);
        this.sunk = towards(this.sunk, this.shown.includes('lampsBehind'), lamps.seconds);
        this.quieted = towards(this.quieted, still && this.stillFor > 1, quietens);
        if (!still) {
            this.stillFor = 0;
            this.untilKnock = undefined;
            this.sinceUp += deltaSeconds;
            if (this.sinceUp > outlasts || this.isPast(position)) this.shown = [];
            return;
        }
        if (this.stillFor === 0) this.settleDown(state);
        this.stillFor += deltaSeconds;
        this.sinceUp = 0;
        if (this.shown.length === 0) {
            if (this.stillFor >= settlesAfter(dreamer)) this.begin(state);
            return;
        }
        this.goOn(deltaSeconds, mood, dreamer);
    }

    /** Whether they have come as far as the signs show, past which the way may turn. */
    private isPast([x, z]: Vec2): boolean {
        if (!this.sensed) return true;

        const { to, heading } = this.sensed;
        return (to[0] - x) * heading[0] + (to[1] - z) * heading[1] < reached;
    }

    /** Keeping still somewhere anew: the signs of the last place give way to those of this one. */
    private settleDown({ mood, dreamer }: SensingState): void {
        this.shown = [];
        this.quietest = mannerFor(mood, dreamer).quiet;
    }

    /** Chooses what shows the way, once it is known: what suits the mood best of what the place has, but not the same twice running. */
    private begin({ position, mood, dreamer, way }: SensingState): void {
        const found = way();
        if (!found || found === 'looking') return;

        const to = placeAlong(found, sensingConfig.shows);
        const [dx, dz] = [to[0] - position[0], to[1] - position[1]];
        const length = Math.hypot(dx, dz);
        if (length < 1e-3) return;

        const sensed: Sensed = { at: position, heading: [dx / length, dz / length], to, way: found };
        const signs = this.only ? [this.only] : mannerFor(mood, dreamer).signs;
        const fits = signs.filter((kind) => this.hooks.has(kind, sensed));
        const kind = fits.find((each) => each !== this.last) ?? fits[0];
        if (!kind) return;

        this.sensed = sensed;
        this.last = kind;
        this.shown = [kind];
        this.give(kind, mood, dreamer, false);
    }

    /** Calls and knocks again now and then for someone who stays, and at last shows them something too. */
    private goOn(deltaSeconds: number, mood: Mood, dreamer: Dreamer): void {
        const { sensed } = this;
        if (!sensed) return;

        if (this.untilKnock !== undefined) {
            this.untilKnock -= deltaSeconds;
            if (this.untilKnock <= 0) {
                this.untilKnock = undefined;
                this.hooks.knock(sensed.way);
            }
        }
        this.untilAgain -= deltaSeconds;
        if (this.untilAgain <= 0) for (const kind of this.shown) this.give(kind, mood, dreamer, true);
        if (this.only || this.shown.some(isSeen) || this.stillFor < sensingConfig.seesAfter + settlesAfter(dreamer))
            return;

        const seen = (['lamp', 'wind'] as const).find((kind) => this.hooks.has(kind, sensed));
        if (seen) this.shown = [...this.shown, seen];
    }

    /** Has a sign that comes and goes come, once more if `again`. What is seen only has to be `shown`. */
    private give(kind: SignKind, mood: Mood, dreamer: Dreamer, again: boolean): void {
        const { sensed, hooks } = this;
        if (!sensed) return;

        this.untilAgain = anyWithin(sensingConfig.again);
        if (kind === 'call') {
            const { calls } = mannerFor(mood, dreamer);
            // Whoever stays hears the same one again, so that it can be followed.
            const call = (again && this.lastCall) || (calls.find((each) => each !== this.lastCall) ?? calls[0]);
            this.lastCall = call;
            hooks.call(call, sensed.way.leaves);
        } else if (kind === 'knock') hooks.knock(sensed.way);
        else if (kind === 'shutBehind') {
            // It shuts once: from then on there is only the knock.
            if (hooks.has(kind, sensed)) hooks.shutBehind(sensed);
            this.untilKnock = sensingConfig.thenKnock;
        }
    }
}
