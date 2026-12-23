import { type DreamerPose, dreamerPoses } from '../construction/props/dreamer/poses';
import type { DreamerState } from '../construction/props/dreamer/statue';
import {
    comesNext,
    distanceBehind,
    guiding,
    isPartingDue,
    isSeated,
    keepingPlace,
    mayKeepPlace,
    mayWarn,
    parting,
    poseBehind,
    rememberAnswer,
    statueConfig,
    warding,
    wearOf,
} from '../design/dreamerStatue';
import { distanceBetween } from '../shared/geometry';
import type { DarkAdvance } from '../types/followingDark';
import type { Vec2 } from '../types/geometry';
import type { Standing, StatueAnswer, StatueMemory } from '../types/statue';
import { Bearing } from './Bearing';

/**
 * Where the statue would come: behind the dreamer, between two distances in metres, on a seat or on its feet; ahead;
 * or `beside` an empty place on a bench.
 */
export type StatueWish =
    { where: 'behind'; between: [number, number]; seated: boolean } | { where: 'ahead' } | { where: 'beside' };

/** A look for somewhere ahead to stand, taken on a little each frame: a place, none, or still looking. */
export type StatueSearch = { advance: (milliseconds: number) => Standing | 'looking' | undefined };

/** What the statue acts through and asks of the world. */
export type StatueHooks = {
    /** Has the statue carved in each of `poses`, as `stateOf` has it, ready to be stood somewhere without a hitch, and in no other. */
    prepare: (poses: readonly DreamerPose[], stateOf: (pose: DreamerPose) => DreamerState) => void;
    isReady: (pose: DreamerPose, state: DreamerState) => boolean;
    /** Somewhere it may stand, if a look round finds one. */
    find: (wish: StatueWish) => Standing | undefined;
    /**
     * Starts looking for where someone hurrying on would come upon it, after walking `soonest` metres at least: where
     * it is `standing` already, unless somewhere else has become much likelier. For the `parting` it looks only on
     * the way to the exit.
     */
    searchAhead: (soonest: number, where: Meeting, standing?: Standing) => StatueSearch;
    /** Whether anything of it, standing there, might be seen now, or by turning a little. */
    couldBeSeen: (standing: Standing) => boolean;
    /** How far from the middle of the view it is, in radians, while the player sees it. */
    offCentre: (standing: Standing) => number | undefined;
    arrive: (pose: DreamerPose, standing: Standing, state: DreamerState) => void;
    leave: () => void;
};

/** What the statue needs to know each frame. */
export type StatueState = {
    deltaSeconds: number;
    /** Whether the player is out in the dream and free to move: nothing changes otherwise. */
    active: boolean;
    /** Whether something else is going on, such as an uneasy moment, so that it does not come now. */
    busy: boolean;
    /** How the dark that follows takes the player, while it is here, and whether it is here or may yet come. */
    dark?: DarkAdvance;
    darkMayCome: boolean;
    /** Whether the exit is a few rooms off, on foot (`statueConfig.parting`). */
    nearExit: boolean;
    position: Vec2;
    moving: boolean;
    running: boolean;
    /** Metres a second. */
    speed: number;
    resting: boolean;
    /** Whether they sit in the place it left free beside it, and whether they stayed until the room warmed. */
    beside: boolean;
    warmed: boolean;
    yaw: number;
};

/** Met on the way: `warning` the dreamer of the dark behind them, or, the last time, `parting` from them. */
type Meeting = 'warning' | 'parting';

/** Where it stands: as it wished, or where it is met on the way. */
type Whereabouts = StatueWish['where'] | Meeting;

const isMeeting = (where: Whereabouts): where is Meeting => where === 'warning' || where === 'parting';
const poseOf = { warning: warding, parting } as const satisfies Record<Meeting, DreamerPose>;

/** For trying it out: where it always comes, soon and as often as it can, and how it stands and how worn, if always one way. */
export type StatueTrial = { where: Whereabouts; pose?: DreamerPose; wear?: number };

/**
 * The trial a word asks for: `behind`, `ahead`, `beside`, `warning`, `parting`, or a pose to come in from behind, and
 * after a colon how many thirds worn, as in `behind:2`; none for any other.
 */
export const statueTrialOf = (word: string | null): StatueTrial | undefined => {
    const [, where, thirds] = word?.match(/^(\w+)(?::([0-3]))?$/) ?? [];
    const worn = thirds ? { wear: Number(thirds) / 3 } : {};
    if (where === 'behind' || where === 'ahead' || where === 'beside' || where === 'warning' || where === 'parting')
        return { where, ...worn };

    const pose = dreamerPoses.find((each) => each === where);
    return pose && { where: 'behind', pose, ...worn };
};

/** The statue as it stands now, and what the player has made of it so far. */
type Visit = {
    pose: DreamerPose;
    standing: Standing;
    where: Whereabouts;
    /** Which of its ordinary comings it is; one before the dark is none of them. */
    coming?: 'behind' | 'ahead';
    /** Whether it was found holding up its palm while the dark came on. */
    warned: boolean;
    seenFor: number;
    sinceSeen: number;
    hiddenFor: number;
    staredFor: number;
    restedFor: number;
    distance: number;
    answer?: StatueAnswer;
};

const distanceTo = ({ feet: [x, , z] }: Standing, position: Vec2): number => distanceBetween(position, [x, z]);

const between = ([low, high]: readonly [number, number]) => low + Math.random() * (high - low);

/**
 * The comings and goings of the statue (see `design/dreamerStatue.ts`). While it is away, it waits, then looks for
 * somewhere out of sight to stand. While it stands, it never changes, watches how the player takes it, and goes
 * once they could not see it go. The dark that follows is the one moment it takes part in: it stands ahead with its
 * palm raised, where they will come upon it. One of its ordinary comings, wherever a bench allows it, is beside an
 * empty place.
 */
export class DreamerStatue {
    private readonly bearing = new Bearing();
    private untilNext: number;
    private untilSearch = 0;
    private searches = 0;
    private next?: { pose: DreamerPose; wish: StatueWish };
    private visit?: Visit;
    private search?: StatueSearch & { where: Meeting };

    /** @param playedSeconds How long the world has been played already. */
    constructor(
        private readonly memory: StatueMemory,
        private readonly hooks: StatueHooks,
        playedSeconds: number,
        private readonly trial?: StatueTrial,
    ) {
        const { settleSeconds, arrivingSeconds } = statueConfig;
        this.untilNext = trial
            ? statueConfig.trial.settle
            : Math.max(arrivingSeconds, settleSeconds - playedSeconds) + between([0, 60]);
    }

    /** Where it stands, while it does. */
    get standing(): Standing | undefined {
        return this.visit?.standing;
    }

    /** What the dreamer has made of it. It follows from what it remembers, which changes only as it goes. */
    private readonly stateOf = (pose: DreamerPose): DreamerState =>
        pose === parting ? { bare: true } : { wear: this.trial?.wear ?? wearOf(this.memory) };

    update(state: StatueState): void {
        if (!state.active) {
            this.bearing.restart();
            return;
        }
        const mayWarnNow = this.trial ? this.trial.where === 'warning' : mayWarn(this.memory, state.darkMayCome);
        const parts = this.trial ? this.trial.where === 'parting' : isPartingDue(this.memory, state.nearExit);
        // It takes the place of the next ordinary coming, and its wait.
        if (parts) this.next = undefined;
        else if (!this.visit) this.next ??= this.plan(true);
        const poses = [
            this.next?.pose,
            mayWarnNow && warding,
            parts && parting,
            !parts && this.keepsPlace && keepingPlace,
        ].filter((pose) => !!pose);
        this.hooks.prepare(poses, this.stateOf);
        const warns = mayWarnNow && state.dark?.state === 'coming';
        const meeting = warns ? 'warning' : parts ? 'parting' : undefined;
        if (this.search?.where !== meeting) this.search = undefined;
        if (this.visit) this.watch(this.visit, state, meeting);
        else {
            if (!warns) this.untilNext -= state.deltaSeconds;
            if (warns || (parts && this.untilNext <= 0 && !state.busy))
                this.comeAhead(state, warns ? 'warning' : 'parting');
            else this.wait(state);
        }
    }

    /** Settles how the player took it where it still stands, as the dream ends: walking up to it counts even then. */
    conclude(): void {
        if (this.visit) this.go(this.visit);
    }

    /** Whether the player has it in sight, its palm raised, and has not run past it: stopping is an answer to it. */
    get warns(): boolean {
        const { visit } = this;
        return !!visit?.warned && visit.answer !== 'fled' && visit.distance <= statueConfig.answers.sight;
    }

    /**
     * Looks for where someone the dark comes after, or near the exit, would come upon it, and stands there. Until
     * they find it, it goes on looking, for they may turn another way, and moves where neither place is in view.
     */
    private comeAhead({ deltaSeconds, dark, speed, position }: StatueState, where: Meeting, already?: Standing): void {
        const pose = poseOf[where];
        this.untilSearch -= deltaSeconds;
        if (this.untilSearch > 0 || !this.hooks.isReady(pose, this.stateOf(pose))) return;

        const { pace, share, searchMilliseconds } = statueConfig.warning;
        const beforeDark = dark ? Math.max(2, dark.noticedIn * Math.max(speed, pace) * share) : 0;
        const soonest = where === 'warning' ? beforeDark : statueConfig.parting.soonest;
        this.search ??= Object.assign(this.hooks.searchAhead(soonest, where, already), { where });
        const standing = this.search.advance(searchMilliseconds);
        // They have walked on since it began, and a place hidden then may be in view now: the next best may do.
        if (standing === 'looking') return;
        if (standing && standing !== already && this.hooks.couldBeSeen(standing)) return;
        if (standing && where === 'parting' && distanceTo(standing, position) < statueConfig.parting.fromDreamer)
            return;

        this.search = undefined;
        this.untilSearch = statueConfig.searchSeconds;
        if (standing && standing !== already) this.stand(pose, standing, where);
    }

    /** Whether its next coming may be beside an empty place. */
    private get keepsPlace(): boolean {
        return this.trial ? this.trial.where === 'beside' : mayKeepPlace(this.memory);
    }

    private stand(pose: DreamerPose, standing: Standing, where: Whereabouts, coming?: 'behind' | 'ahead'): void {
        this.hooks.arrive(pose, standing, this.stateOf(pose));
        this.visit = {
            pose,
            standing,
            where,
            coming,
            warned: false,
            seenFor: 0,
            sinceSeen: Number.POSITIVE_INFINITY,
            hiddenFor: 0,
            staredFor: 0,
            restedFor: 0,
            distance: Number.POSITIVE_INFINITY,
        };
        this.searches = 0;
        this.bearing.restart();
    }

    /** Waits for its next coming, and then looks for somewhere to stand unseen. */
    private wait({ deltaSeconds, busy }: StatueState): void {
        if (!this.next) return;

        const { pose, wish } = this.next;
        this.untilSearch -= deltaSeconds;
        if (this.untilNext > 0 || this.untilSearch > 0 || busy || !this.hooks.isReady(pose, this.stateOf(pose))) return;

        this.untilSearch = statueConfig.searchSeconds;
        this.searches++;
        const coming = wish.where === 'ahead' ? 'ahead' : 'behind';
        const place =
            this.keepsPlace && this.hooks.isReady(keepingPlace, this.stateOf(keepingPlace))
                ? this.hooks.find({ where: 'beside' })
                : undefined;
        if (place && !this.hooks.couldBeSeen(place)) {
            this.stand(keepingPlace, place, 'beside', coming);
            return;
        }
        const standing = wish.where === 'beside' ? undefined : this.hooks.find(wish);
        if (standing && !this.hooks.couldBeSeen(standing)) {
            this.stand(pose, standing, wish.where, coming);
            return;
        }
        const { seatSearches, waySeconds, searchSeconds } = statueConfig;
        const patience =
            wish.where === 'ahead'
                ? waySeconds / searchSeconds
                : wish.where === 'behind' && wish.seated
                  ? seatSearches
                  : undefined;
        if (patience === undefined || this.trial || this.searches < patience) return;

        this.searches = 0;
        this.next = this.plan(false);
    }

    /** How it comes next, if it does: `firstChoice` lets it look for a seat, or for the way on. */
    private plan(firstChoice: boolean): { pose: DreamerPose; wish: StatueWish } | undefined {
        const { memory, trial } = this;
        const where = trial?.where ?? comesNext(memory);
        if (!where || isMeeting(where)) return undefined;
        if (where === 'beside') return { pose: keepingPlace, wish: { where } };
        if (where === 'ahead' && firstChoice) return { pose: guiding, wish: { where } };

        const pose = trial?.pose ?? poseBehind(memory, firstChoice);
        return { pose, wish: { where: 'behind', between: distanceBehind(memory), seated: isSeated(pose) } };
    }

    /**
     * Reads how the player takes the statue standing there, and lets it go once they could not see it go. Where they
     * should have a `meeting` with it now, one that stands otherwise unfound makes way at once.
     */
    private watch(visit: Visit, state: StatueState, meeting: Meeting | undefined): void {
        const { deltaSeconds, position, resting } = state;
        const { answers, leaves } = statueConfig;
        const distance = distanceTo(visit.standing, position);
        const receding = distance > visit.distance;
        visit.distance = distance;

        const offCentre = this.hooks.offCentre(visit.standing);
        visit.sinceSeen = offCentre === undefined ? visit.sinceSeen + deltaSeconds : 0;
        const tooFar = visit.where === 'parting' && distance > statueConfig.parting.sight;
        if (offCentre !== undefined && !tooFar) this.see(visit, offCentre, state);
        const signs = this.bearing.update(state);
        if (visit.warned) this.readWarned(visit, state, receding);
        if (state.beside && state.warmed && visit.where === 'beside') visit.answer = 'joined';
        else if (this.isFound(visit) && visit.answer !== 'heeded' && visit.answer !== 'joined') {
            const ran = visit.sinceSeen < answers.flight && signs.some(({ kind }) => kind === 'ran');
            this.readUnasked(visit, state, receding && ran);
        }

        visit.hiddenFor = this.hooks.couldBeSeen(visit.standing) ? 0 : visit.hiddenFor + deltaSeconds;
        if (visit.hiddenFor === 0 || state.beside) return;

        const patience = this.isFound(visit)
            ? distance > leaves.beyond && !resting && visit.hiddenFor > leaves.turned
            : isMeeting(visit.where)
              ? visit.where !== meeting
              : meeting || visit.hiddenFor > leaves.unseen;
        if (patience || distance > leaves.lost) this.go(visit);
        else if (meeting && !this.isFound(visit)) this.comeAhead(state, meeting, visit.standing);
    }

    /** Reads how they take one that asks nothing of them: walking up to it, fleeing it, or resting near it. */
    private readUnasked(visit: Visit, { deltaSeconds, resting }: StatueState, fled: boolean): void {
        if (visit.distance <= statueConfig.answers.approach) visit.answer = 'approached';
        if (fled) visit.answer = 'fled';
        if (resting) visit.restedFor += deltaSeconds;
    }

    /** Reads how they take its raised palm: stopping until the dark draws off heeds it, and running on flees. */
    private readWarned(visit: Visit, { dark, moving, running }: StatueState, receding: boolean): void {
        if (visit.answer === 'heeded' || visit.answer === 'fled') return;

        if (dark?.state === 'withdrawing' && !moving) visit.answer = 'heeded';
        else if (dark?.state === 'caught') visit.answer = 'fled';
        else if (dark?.state === 'coming' && running && receding && visit.sinceSeen < statueConfig.answers.flight)
            visit.answer = 'fled';
    }

    private isFound({ seenFor, where, answer }: Visit): boolean {
        return (
            answer === 'joined' || seenFor >= (where === 'parting' ? statueConfig.parting : statueConfig.answers).seen
        );
    }

    private see(visit: Visit, offCentre: number, { deltaSeconds, dark }: StatueState): void {
        const before = this.isFound(visit);
        visit.seenFor += deltaSeconds;
        if (offCentre < statueConfig.answers.middle) visit.staredFor += deltaSeconds;
        if (before || !this.isFound(visit)) return;

        if (visit.where === 'parting') this.memory.unburdened = true;
        else if (visit.coming) this.memory[visit.coming]++;
        else if (dark?.state === 'coming') {
            visit.warned = true;
            this.memory.warned = true;
        }
    }

    private go(visit: Visit): void {
        this.hooks.leave();
        this.visit = undefined;
        // One come upon once the dark had gone asked nothing of them.
        const found = visit.where === 'warning' ? visit.warned : this.isFound(visit);
        if (found) {
            const { rest, stare } = statueConfig.answers;
            const quiet = visit.restedFor >= rest ? 'rested' : visit.staredFor >= stare ? 'stared' : 'passed';
            rememberAnswer(this.memory, visit.answer ?? quiet, visit.pose);
            this.next = undefined;
        }
        // A last meeting missed is looked for again further on, while there is a way left to the exit.
        const missed = visit.where === 'parting' && !found;
        const { rest, trial } = statueConfig;
        this.untilNext = missed ? 0 : between(this.trial ? trial.rest : rest[found ? 'seen' : 'unseen']);
    }
}
