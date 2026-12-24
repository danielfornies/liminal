import type { DreamerPose } from '../construction/props/dreamer/poses';
import type { DreamerState } from '../construction/props/dreamer/slips';
import { rememberAnswer, statueConfig } from '../design/dreamerStatue';
import { type DarkFront, darkBehind, type FollowingDark, frontOf } from '../design/followingDark';
import {
    answerToTaken,
    inTheDark,
    mayBeTaken,
    saved,
    takenConfig,
    takenPoses,
    takenState,
} from '../design/takenByDark';
import { distanceBetween } from '../shared/geometry';
import { smoothstep } from '../shared/math';
import type { DarkAdvance } from '../types/followingDark';
import type { Vec2 } from '../types/geometry';
import type { Standing, StatueMemory } from '../types/statue';
import { alongHall, type Hall } from './hallAhead';

/** What the scene acts through and asks of the world. */
export type TakenHooks = {
    /** Has the statue carved in each of `poses`, as `stateOf` has it, and in no other. */
    prepare: (poses: readonly DreamerPose[], stateOf: (pose: DreamerPose) => DreamerState) => void;
    isReady: (pose: DreamerPose, state: DreamerState) => boolean;
    /** The hall running `aside` radians round from the middle of the view, if one does. */
    findHall: (aside: number) => Hall | undefined;
    /** Somewhere in plain sight on the floor near `at` where it may stand in the dark. */
    floorNear: (at: Vec2) => Standing['feet'] | undefined;
    isSeen: (standing: Standing) => boolean;
    couldBeSeen: (standing: Standing) => boolean;
    /** The same but for a looking-glass, which shows nothing of it in the dark. */
    isNearView: (standing: Standing) => boolean;
    arrive: (pose: DreamerPose, standing: Standing, state: DreamerState) => void;
    leave: () => void;
    /** A lamp dies where it stands, and the sigh it lets out as the dark takes it. */
    clunk: (standing: Standing) => void;
    sigh: (standing: Standing) => void;
    hush: (level: number, seconds: number) => void;
    /** Has the dark go on after the player from where it stands (`Unease.follow`). */
    follow: (dark: FollowingDark) => void;
};

/** What the scene needs to know each frame. */
export type TakenState = {
    deltaSeconds: number;
    /** Whether the player is out in the dream and free to move: the scene breaks off otherwise. */
    active: boolean;
    /** Whether something else is going on, or the place is no place for it, so that it does not begin now. */
    busy: boolean;
    position: Vec2;
    running: boolean;
    /** How the dark that follows takes the player, once it does. */
    dark?: DarkAdvance;
    /** Where that dark stands. */
    front?: DarkFront;
};

/** What the scene does to the picture: where the dark stands, before it follows, and how far all has gone black. */
export type TakenEffects = { front?: DarkFront; blackout: number };

/** All goes black, and in the black something changes. */
type Blink = { seconds: number; change?: () => void };

/** Whether the player sees it now, and whether they have at all. */
type Sight = { now: boolean; ever: boolean };

/**
 * Where the scene has come to. It `flees` down the hall, stand by stand, the front `edge` metres down it. It is
 * `taken`, the front coming on past it. In the dark that `follows` the player it goes with it. `saved`, it stands there
 * until they leave it.
 */
type Phase =
    | { kind: 'flees'; hall: Hall; edge: number; stand: number; stoodFor: number; waitedFor: number; sight: Sight }
    | { kind: 'taken'; hall: Hall; edge: number; seconds: number }
    | { kind: 'follows'; seconds: number; ranFor: number; sinceMoved: number; movesTo?: Standing; shutFor: number }
    | { kind: 'saved'; hiddenFor: number };

const { stands, front, blink, follows, hall: search } = takenConfig;

const flat = ({ feet: [x, , z] }: Standing): Vec2 => [x, z];
const between = ([low, high]: readonly [number, number]) => low + Math.random() * (high - low);
/** At `feet`, turned to someone at `towards`. */
const facing = (feet: Standing['feet'], [x, z]: Vec2): Standing => ({
    feet,
    turn: Math.atan2(x - feet[0], z - feet[2]),
});

/**
 * The statue taken by the dark (see `design/takenByDark.ts`). It comes, moves and goes only in the black of a blink, in
 * the dark with its eyes shut, or out of view, so nobody ever sees stone move.
 */
export class TakenByDark {
    private untilDue: number;
    private untilSearch = 0;
    private untilLook = 0;
    /** Whether to ask this frame what the player sees, which takes too long to ask in every one. */
    private looks = false;
    private searches = 0;
    private phase?: Phase;
    private standing?: Standing;
    private blinking?: Blink;

    /**
     * @param playedSeconds How long the world has been played already.
     * @param trial For trying it out: soon, and again and again.
     */
    constructor(
        private readonly memory: StatueMemory,
        private readonly hooks: TakenHooks,
        playedSeconds: number,
        private readonly trial = false,
    ) {
        this.untilDue = trial
            ? statueConfig.trial.settle
            : Math.max(takenConfig.soonest, between(takenConfig.due) - playedSeconds);
    }

    /** Where it stands, while it does. */
    get stands(): Standing | undefined {
        return this.standing;
    }

    /** Whether the scene is on, so that nothing else begins. */
    get plays(): boolean {
        return this.phase !== undefined;
    }

    /** Whether its eyes are open: once the dark has it, but for when it is about to come nearer. */
    get opensEyes(): boolean {
        const { phase, standing } = this;
        if (phase?.kind === 'follows') return !phase.movesTo;

        return phase?.kind === 'taken' && !!standing && phase.edge < alongHall(phase.hall, flat(standing));
    }

    update(state: TakenState): TakenEffects {
        const { phase } = this;
        if (!state.active) {
            if (phase) this.breakOff(phase);
            return { blackout: 0 };
        }
        const blackout = this.darken(state.deltaSeconds);
        this.untilLook -= state.deltaSeconds;
        this.looks = this.untilLook <= 0;
        if (this.looks) this.untilLook = takenConfig.lookSeconds;
        // Where it stood holds for the frame it is handed on in, or the lamps would flash back.
        const before = this.frontNow(state.position);
        if (!phase) this.wait(state);
        else if (phase.kind === 'flees') this.flee(phase, state);
        else if (phase.kind === 'taken') this.take(phase, state);
        else if (phase.kind === 'follows') this.goWith(phase, state);
        else this.stay(phase, state);
        return { blackout, front: this.frontNow(state.position) ?? (this.plays ? before : undefined) };
    }

    private readonly stateOf = (pose: DreamerPose): DreamerState => takenState(this.memory, pose);

    private wait({ deltaSeconds, busy }: TakenState): void {
        const may = this.trial || mayBeTaken(this.memory);
        this.untilDue -= deltaSeconds;
        this.hooks.prepare(may && this.untilDue < 60 ? takenPoses : [], this.stateOf);
        this.untilSearch -= deltaSeconds;
        if (!may || busy || this.untilDue > 0 || this.untilSearch > 0 || this.blinking) return;
        if (!takenPoses.every((pose) => this.hooks.isReady(pose, this.stateOf(pose)))) return;

        this.untilSearch = search.searchSeconds;
        const hall = this.hooks.findHall(search.aside[this.searches++ % search.aside.length]);
        if (hall) this.begin(hall);
    }

    /** All goes black for a blink, and as the light returns, someone is running up the hall. */
    private begin(hall: Hall): void {
        const feet = hall.places[hall.places.length - 1];
        const edge = alongHall(hall, [feet[0], feet[2]]) + front.sets;
        this.phase = {
            kind: 'flees',
            hall,
            edge,
            stand: 0,
            stoodFor: 0,
            waitedFor: 0,
            sight: { now: false, ever: false },
        };
        this.blinkTo(() => this.stand(stands[0].pose, facing(feet, hall.from)));
        this.hooks.clunk(facing(feet, hall.from));
    }

    private stand(pose: DreamerPose, standing: Standing): void {
        this.hooks.arrive(pose, standing, this.stateOf(pose));
        this.standing = standing;
        this.untilLook = 0;
    }

    private flee(phase: Extract<Phase, { kind: 'flees' }>, { deltaSeconds, position }: TakenState): void {
        const { standing } = this;
        if (!standing) return;

        const at = alongHall(phase.hall, flat(standing));
        phase.edge = Math.max(at + front.keeps, phase.edge - front.pace * deltaSeconds);
        const { sight } = phase;
        if (this.looks) sight.now = this.hooks.isSeen(standing);
        sight.ever ||= sight.now;
        if (sight.now) phase.stoodFor += deltaSeconds;
        else phase.waitedFor += deltaSeconds;
        if (!sight.ever && phase.waitedFor > takenConfig.waits && !this.hooks.couldBeSeen(standing)) {
            this.clear();
            return;
        }
        const reached = phase.edge <= at + front.keeps;
        const isLate = phase.stoodFor > stands[phase.stand].seconds || phase.waitedFor > takenConfig.waits;
        const isNear = distanceBetween(flat(standing), position) < takenConfig.tooNear;
        if (this.blinking || !(isNear || (reached && isLate))) return;

        const next = isNear ? undefined : this.nextPlace(phase.hall, at, position);
        if (!next || phase.stand + 1 >= stands.length) {
            this.phase = { kind: 'taken', hall: phase.hall, edge: phase.edge, seconds: 0 };
            this.memory.taken = true;
            this.hooks.sigh(standing);
            this.hooks.hush(takenConfig.hush, 1.5);
            return;
        }
        phase.stand++;
        phase.stoodFor = 0;
        phase.waitedFor = 0;
        this.hooks.clunk(standing);
        this.blinkTo(() => this.stand(stands[phase.stand].pose, facing(next, position)));
    }

    /** Where it is next, coming from `at` metres down the hall towards someone at `position`, if anywhere is nearer. */
    private nextPlace(hall: Hall, at: number, position: Vec2): Standing['feet'] | undefined {
        const them = alongHall(hall, position);
        const wanted = them + Math.max(takenConfig.nearest, (at - them) * takenConfig.closes);
        const off = ([x, , z]: Standing['feet']) => Math.abs(alongHall(hall, [x, z]) - wanted);
        const nearer = hall.places.filter(([x, , z]) => {
            const along = alongHall(hall, [x, z]);
            return along < at - 0.8 && along - them >= takenConfig.nearest - 0.6;
        });
        return nearer.sort((a, b) => off(a) - off(b))[0];
    }

    /** The front runs over it, its eyes open in the dark, and the dark comes on, to where the player stands looking. */
    private take(phase: Extract<Phase, { kind: 'taken' }>, { deltaSeconds, position }: TakenState): void {
        const { standing } = this;
        if (!standing) return;

        phase.seconds += deltaSeconds;
        const them = alongHall(phase.hall, position);
        const swallowed = alongHall(phase.hall, flat(standing)) - front.within;
        const pace = phase.edge > swallowed ? front.pace : front.comes;
        phase.edge = Math.min(phase.edge, Math.max(them + front.nears, phase.edge - pace * deltaSeconds));
        if (phase.seconds < front.regards) return;

        const [x, z] = phase.hall.direction;
        this.hooks.follow({
            ...darkBehind([-x, -z]),
            gap: Math.max(phase.edge - them, front.nears / 2),
            facedFor: -takenConfig.grace,
        });
        this.phase = { kind: 'follows', seconds: 0, ranFor: 0, sinceMoved: 0, shutFor: 0 };
    }

    /** Goes with the dark behind the player: nearer whenever they look away, or, watched, as its eyes shut and open. */
    private goWith(phase: Extract<Phase, { kind: 'follows' }>, state: TakenState): void {
        const { deltaSeconds, dark, running } = state;
        phase.seconds += deltaSeconds;
        phase.sinceMoved += deltaSeconds;
        if (running && dark?.state === 'coming') phase.ranFor += deltaSeconds;
        // The dark is heard of from the frame after it was sent.
        if (!dark && phase.seconds < 0.2) return;
        if (dark?.state !== 'coming') {
            this.settle(phase, state);
            return;
        }
        const { standing } = this;
        if (!standing || !state.front) return;
        if (phase.movesTo) {
            phase.shutFor += deltaSeconds;
            if (phase.shutFor < follows.shuts) return;

            this.moveInTheDark(phase, phase.movesTo);
            return;
        }
        if (!this.looks || phase.sinceMoved < follows.unseen) return;

        const next = this.placeInTheDark(state.front, standing, state.position);
        if (!next) return;
        if (this.hooks.isNearView(standing) || this.hooks.isNearView(next)) {
            if (phase.sinceMoved < follows.rests) return;

            phase.movesTo = next;
            phase.shutFor = 0;
        } else this.moveInTheDark(phase, next);
    }

    private moveInTheDark(phase: Extract<Phase, { kind: 'follows' }>, to: Standing): void {
        this.stand(inTheDark, to);
        phase.movesTo = undefined;
        phase.sinceMoved = 0;
    }

    /** Where it would stand just inside the dark, straight before the player, once it has fallen far enough behind. */
    private placeInTheDark({ heading, edge }: DarkFront, standing: Standing, [x, z]: Vec2): Standing | undefined {
        const gap = x * heading[0] + z * heading[1] - edge;
        const off = gap + front.within;
        const at: Vec2 = [x - heading[0] * off, z - heading[1] * off];
        if (distanceBetween(at, flat(standing)) < follows.behind) return undefined;

        const feet = this.hooks.floorNear(at);
        return feet && facing(feet, [x, z]);
    }

    /** The dark has caught them, draws off, or is gone: what becomes of the statue is as they took it. */
    private settle({ ranFor }: { ranFor: number }, { dark, position }: TakenState): void {
        const { standing } = this;
        if (!standing) return;

        const answer = answerToTaken({ faced: dark?.faced === true, caught: dark?.state === 'caught', ranFor });
        if (answer !== 'rescued') {
            // It stands well inside the dark still, where nobody sees it go.
            rememberAnswer(this.memory, answer, stands[stands.length - 1].pose);
            this.clear();
            return;
        }
        this.phase = { kind: 'saved', hiddenFor: 0 };
        this.blinkTo(() => {
            const isClear = distanceBetween(flat(standing), position) >= takenConfig.saved.nearest;
            if (isClear) this.stand(saved, facing(standing.feet, position));
            rememberAnswer(this.memory, 'rescued', saved);
        });
    }

    /** Saved, it stands there in the light until they have left it behind. */
    private stay(phase: Extract<Phase, { kind: 'saved' }>, { position }: TakenState): void {
        const { standing } = this;
        if (!standing || this.blinking || !this.looks) return;

        phase.hiddenFor = this.hooks.couldBeSeen(standing) ? 0 : phase.hiddenFor + takenConfig.lookSeconds;
        const { beyond, turned, lost } = statueConfig.leaves;
        const distance = distanceBetween(flat(standing), position);
        if (phase.hiddenFor > 0 && (distance > lost || (distance > beyond && phase.hiddenFor > turned))) this.clear();
    }

    /** Paused, or gone to bed, in the middle of it: before the dark had it, it was never there. */
    private breakOff(phase: Phase): void {
        if (phase.kind === 'saved') {
            this.finishBlink();
            return;
        }
        if (phase.kind === 'follows' || phase.kind === 'taken')
            rememberAnswer(this.memory, 'left', stands[stands.length - 1].pose);
        this.hooks.hush(1, 2);
        this.clear();
    }

    private clear(): void {
        if (this.standing) this.hooks.leave();
        this.standing = undefined;
        this.phase = undefined;
        this.blinking = undefined;
        this.untilDue = this.trial ? statueConfig.trial.rest[1] : takenConfig.again;
    }

    private blinkTo(change: () => void): void {
        this.blinking = { seconds: 0, change };
    }

    /** How black it is, changing what is to change once nothing can be seen. */
    private darken(deltaSeconds: number): number {
        const { blinking } = this;
        if (!blinking) return 0;

        blinking.seconds += deltaSeconds;
        const { shuts, black, opens } = blink;
        const reopens = shuts + black;
        // Changed only on a frame that is black already, and kept black for one more however long the frames are.
        if (blinking.change && blinking.seconds >= shuts) {
            blinking.seconds = Math.min(blinking.seconds, shuts);
            this.changeInTheBlack(blinking);
            return 1;
        }
        if (blinking.seconds >= reopens + opens) this.blinking = undefined;
        return smoothstep(0, shuts, blinking.seconds) * smoothstep(reopens + opens, reopens, blinking.seconds);
    }

    private changeInTheBlack(blinking: Blink): void {
        blinking.change?.();
        blinking.change = undefined;
    }

    private finishBlink(): void {
        if (this.blinking) this.changeInTheBlack(this.blinking);
        this.blinking = undefined;
    }

    /** Where the dark stands while it comes for the statue; once it follows the player, it is the uneasy moment's. */
    private frontNow(position: Vec2): DarkFront | undefined {
        const { phase } = this;
        if (phase?.kind !== 'flees' && phase?.kind !== 'taken') return undefined;

        const [x, z] = phase.hall.direction;
        const gap = phase.edge - alongHall(phase.hall, position);
        return frontOf({ ...darkBehind([-x, -z]), gap }, position, 1);
    }
}
