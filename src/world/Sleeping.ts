import { calls, type SleepTrial, sleepingConfig } from '../design/sleeping';
import { Drowsiness } from '../player/Drowsiness';
import { distanceBetween } from '../shared/geometry';
import { clamp, smoothFraction } from '../shared/math';
import { anyWithin } from '../shared/random';
import type { Door } from '../types/doors';
import type { Dreamer } from '../types/dreamer';
import type { Vec2 } from '../types/geometry';
import type { Seat } from '../types/world';

/** Where someone rests, by its `key`: in a bed or on a lounger, or sitting up. */
export type Rested = { key: string; at: Vec2; lies: boolean };

/** What sleeping needs to know each frame. */
export type SleepingState = {
    deltaSeconds: number;
    /** Where they rest, settled there; none while they are up. */
    rest?: Rested;
    position: Vec2;
    /** Whether they have looked about since the last frame. */
    looks: boolean;
    /** Whether anything else is going on that would keep them awake. */
    disturbed: boolean;
};

/** What the knocking acts through. */
export type SleepingHooks = {
    /** Somebody at `door`, as the call of this step is. */
    knock: (door: Door, step: number) => void;
    /** Has so many chairs stand round the bed at `at`, turned to it; none has them gone, once nobody looks. */
    stand: (chairs: number, at: Vec2) => void;
    /** The end of it: a bang, and `door` standing open. */
    bang: (door: Door) => void;
};

/** How they slept: `carried` on to `to`, `called` by a knock for the so-many-th time, or only a while, and nothing came of it. */
export type Sleep<Place> = { kind: 'carried'; to: Place } | { kind: 'called'; step: number } | { kind: 'dreamless' };

/** What a sleep may come to: somewhere to wake much further along, and the door somebody would knock at. */
export type Sleepers<Place> = { far: () => { place: Place; key: string } | undefined; door: () => Door | undefined };

type Calling = { bed: Rested; door: Door; step: number; untilNext: number };

/** A seat's or a bed's key: where it stands. */
export const keyOfSeat = ({ hips }: Pick<Seat, 'hips'>): string => hips.map((metres) => metres.toFixed(1)).join(' ');

/** Sleep in the dream, and the knock that wakes whoever goes back to the same bed (`design/sleeping.ts`). */
export class Sleeping {
    private drowsiness = new Drowsiness(sleepingConfig.drowsy.lying);
    private rest?: Rested;
    private gazedFor = 0;
    /** Seconds since they last woke, as their eyes open. */
    private wokenFor = Number.POSITIVE_INFINITY;
    /** The rest they have had all the sleep they will get in, until they get up. */
    private restedIn?: string;
    private calling?: Calling;
    /** Seconds since the bang, while the lamps are out. */
    private sinceBang = Number.POSITIVE_INFINITY;

    /** With `only`, every sleep comes to that, and comes soon, to try it. */
    constructor(
        private readonly dreamer: Dreamer,
        private readonly hooks: SleepingHooks,
        private readonly only?: SleepTrial,
    ) {}

    /** How far open the eyes are, from 0 to 1. */
    get eyesOpen(): number {
        const woken = smoothFraction(clamp(this.wokenFor / sleepingConfig.wakes, 0, 1));
        return Math.min(woken, this.rest ? this.drowsiness.eyesOpen : 1);
    }

    /** How much is heard of the place: less as they drift off, and nothing at all before the bang. */
    get heard(): number {
        if (this.isSilent) return 0;
        return this.rest ? this.drowsiness.heard : 1;
    }

    /** Whether somebody is at the door, or about to be, so that nothing else uneasy comes. */
    get isCalled(): boolean {
        return this.calling !== undefined || this.sinceBang < sleepingConfig.out;
    }

    /** The door somebody knocks at. */
    get door(): Door | undefined {
        return this.calling?.door;
    }

    /** How much of their light the lamps give, how far the dark has closed in, each from 0 to 1. */
    get lamps(): number {
        if (this.sinceBang < sleepingConfig.out) return 0;

        const { dreads } = sleepingConfig;
        const left = this.dreamer.dreads ? dreads.lamps : 1;
        return this.calling ? Math.min(left, this.call.lamps) : left;
    }

    get dread(): number {
        const { dreads } = sleepingConfig;
        const carried = this.dreamer.dreads ? dreads.dread : 0;
        if (this.sinceBang < sleepingConfig.out) return 1;
        return Math.max(carried, this.calling ? this.call.dread : 0);
    }

    /** Goes on a frame. Says when they have fallen asleep: `sleep` then tells what comes of it. */
    update(state: SleepingState): Rested | undefined {
        const { deltaSeconds, position } = state;
        this.wokenFor += deltaSeconds;
        this.sinceBang += deltaSeconds;
        if (this.calling) this.callOn(this.calling, deltaSeconds, position);
        return this.nod(state) ? this.rest : undefined;
    }

    /** What comes of falling asleep in `rest`, settled as they do. */
    sleep<Place>(rest: Rested, { far, door }: Sleepers<Place>): Sleep<Place> {
        this.dreamer.slept ??= { beds: [], carried: 0 };
        const { slept } = this.dreamer;
        const isKnown = slept.beds.includes(rest.key);
        if (!isKnown) slept.beds.push(rest.key);
        if (this.calling) {
            this.calling.step++;
            return this.called(this.calling);
        }
        const mayBeCalled = this.only ? this.only === 'called' : isKnown && !slept.called;
        const knocksAt = mayBeCalled ? door() : undefined;
        if (knocksAt) {
            this.calling = { bed: rest, door: knocksAt, step: 1, untilNext: 0 };
            return this.called(this.calling);
        }
        const mayBeCarried = this.only
            ? this.only === 'carried'
            : !isKnown && slept.carried < sleepingConfig.carries.times;
        const found = mayBeCarried ? far() : undefined;
        if (!found) return { kind: 'dreamless' };

        slept.carried++;
        if (!slept.beds.includes(found.key)) slept.beds.push(found.key);
        return { kind: 'carried', to: found.place };
    }

    /** Their eyes open again, wherever they are now. */
    wake(sleep: Sleep<unknown>['kind']): void {
        this.wokenFor = 0;
        this.gazedFor = 0;
        this.restedIn = sleep === 'called' ? undefined : this.rest?.key;
        this.drowsiness = new Drowsiness(sleepingConfig.drowsy.again);
        if (sleep === 'carried') this.rest = undefined;
    }

    /**
     * Hears a door being opened by them. Returns whether that was the one somebody knocked at, which answers it: the
     * dream lets go of all it held against them.
     */
    opened(door: Door): boolean {
        if (this.calling?.door.key !== door.key) return false;

        this.end('opened');
        return true;
    }

    /** The step of the knocking now, the last of them being the silence before the bang. */
    private get call() {
        return calls[Math.min(this.calling?.step ?? 1, calls.length) - 1];
    }

    private get isSilent(): boolean {
        return this.calling !== undefined && this.calling.step > calls.length;
    }

    private called(calling: Calling): Sleep<never> {
        const { step, bed } = calling;
        calling.untilNext = this.isSilent ? sleepingConfig.silence : anyWithin([1.5, 2.5]) + sleepingConfig.wakes;
        this.hooks.stand(this.call.chairs, bed.at);
        return { kind: 'called', step };
    }

    private callOn(calling: Calling, deltaSeconds: number, position: Vec2): void {
        const { door, bed, step } = calling;
        calling.untilNext -= deltaSeconds;
        if (this.isSilent) {
            if (calling.untilNext > 0) return;

            this.end('passed');
            this.dreamer.dreads = true;
            this.sinceBang = 0;
            this.hooks.bang(door);
            return;
        }
        if (distanceBetween(position, bed.at) > sleepingConfig.door.leaves) {
            this.end('passed');
            return;
        }
        if (calling.untilNext > 0) return;

        calling.untilNext = anyWithin(this.call.between);
        this.hooks.knock(door, step);
    }

    /** Remembers how the knocking was met, as any other door's is (`design/knocking.ts`). */
    private end(answer: 'opened' | 'passed'): void {
        const { calling, dreamer } = this;
        if (!calling) return;

        this.calling = undefined;
        dreamer.knocks.push({ door: calling.door.key, answer });
        if (dreamer.slept) dreamer.slept.called = answer;
        if (answer === 'opened') delete dreamer.dreads;
        this.hooks.stand(0, calling.bed.at);
    }

    /** Sinks towards sleep where they rest, or is wide awake again as they get up. Says whether they are asleep. */
    private nod({ deltaSeconds, rest, looks, disturbed }: SleepingState): boolean {
        if (rest?.key !== this.rest?.key) this.settle(rest);
        if (!rest || rest.key === this.restedIn || this.isSilent) return false;

        this.gazedFor = looks ? 0 : this.gazedFor + deltaSeconds;
        if (disturbed) this.drowsiness.reset();
        // Someone sitting nods only while they stare; in bed there is no fighting it.
        else if (rest.lies || this.gazedFor > sleepingConfig.gazes) this.drowsiness.update(deltaSeconds);
        else if (looks) this.drowsiness.reset();
        return this.drowsiness.isAsleep;
    }

    private settle(rest?: Rested): void {
        const { drowsy } = sleepingConfig;
        this.rest = rest;
        this.restedIn = undefined;
        this.gazedFor = 0;
        const timing = this.only || this.calling ? drowsy.again : rest?.lies ? drowsy.lying : drowsy.sitting;
        this.drowsiness = new Drowsiness(timing);
    }
}
