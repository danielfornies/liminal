import { type DreamerPose, dreamerPoses } from '../construction/props/dreamer/poses';
import {
    comesNext,
    distanceBehind,
    guiding,
    isSeated,
    poseBehind,
    rememberAnswer,
    statueConfig,
} from '../design/dreamerStatue';
import { distanceBetween } from '../shared/geometry';
import type { Vec2 } from '../types/geometry';
import type { Standing, StatueAnswer, StatueMemory } from '../types/statue';
import { Bearing } from './Bearing';

/** Where the statue would come: behind the dreamer, between two distances in metres, on a seat or on its feet; or ahead. */
export type StatueWish = { where: 'behind'; between: [number, number]; seated: boolean } | { where: 'ahead' };

/** What the statue acts through and asks of the world. */
export type StatueHooks = {
    /** Has the statue carved in `pose`, ready to be stood somewhere without a hitch. */
    prepare: (pose: DreamerPose) => void;
    isReady: (pose: DreamerPose) => boolean;
    /** Somewhere it may stand, if a look round finds one. */
    find: (wish: StatueWish) => Standing | undefined;
    /** Whether anything of it, standing there, might be seen now, or by turning a little. */
    couldBeSeen: (standing: Standing) => boolean;
    /** How far from the middle of the view it is, in radians, while the player sees it. */
    offCentre: (standing: Standing) => number | undefined;
    arrive: (pose: DreamerPose, standing: Standing) => void;
    leave: () => void;
};

/** What the statue needs to know each frame. */
export type StatueState = {
    deltaSeconds: number;
    /** Whether the player is out in the dream and free to move: nothing changes otherwise. */
    active: boolean;
    /** Whether something else is going on, such as an uneasy moment, so that it does not come now. */
    busy: boolean;
    position: Vec2;
    moving: boolean;
    running: boolean;
    resting: boolean;
    yaw: number;
};

/** For trying it out: where it always comes, soon and as often as it can, and how it stands, if always one way. */
export type StatueTrial = { where: StatueWish['where']; pose?: DreamerPose };

/** The trial a word asks for: `behind`, `ahead`, or a pose to come in from behind; none for any other. */
export const statueTrialOf = (word: string | null): StatueTrial | undefined => {
    if (word === 'behind' || word === 'ahead') return { where: word };

    const pose = dreamerPoses.find((each) => each === word);
    return pose && { where: 'behind', pose };
};

/** The statue as it stands now, and what the player has made of it so far. */
type Visit = {
    pose: DreamerPose;
    standing: Standing;
    where: StatueWish['where'];
    seenFor: number;
    sinceSeen: number;
    hiddenFor: number;
    staredFor: number;
    restedFor: number;
    distance: number;
    answer?: StatueAnswer;
};

const between = ([low, high]: readonly [number, number]) => low + Math.random() * (high - low);

/**
 * The comings and goings of the statue (see `design/dreamerStatue.ts`). While it is away, it waits, then looks for
 * somewhere out of sight to stand. While it stands, it never changes, watches how the player takes it, and goes
 * once they could not see it go.
 */
export class DreamerStatue {
    private readonly bearing = new Bearing();
    private untilNext: number;
    private untilSearch = 0;
    private searches = 0;
    private next?: { pose: DreamerPose; wish: StatueWish };
    private visit?: Visit;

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

    update(state: StatueState): void {
        if (!state.active) {
            this.bearing.restart();
            return;
        }
        if (this.visit) this.watch(this.visit, state);
        else this.wait(state);
    }

    /** Settles how the player took it where it still stands, as the dream ends: walking up to it counts even then. */
    conclude(): void {
        if (this.visit) this.go(this.visit);
    }

    /** Counts down to its next coming, and then looks for somewhere to stand unseen. */
    private wait({ deltaSeconds, busy }: StatueState): void {
        this.next ??= this.plan(true);
        if (!this.next) return;

        const { pose, wish } = this.next;
        this.hooks.prepare(pose);
        this.untilNext -= deltaSeconds;
        this.untilSearch -= deltaSeconds;
        if (this.untilNext > 0 || this.untilSearch > 0 || busy || !this.hooks.isReady(pose)) return;

        this.untilSearch = statueConfig.searchSeconds;
        this.searches++;
        const standing = this.hooks.find(wish);
        if (standing && !this.hooks.couldBeSeen(standing)) {
            this.hooks.arrive(pose, standing);
            this.visit = {
                pose,
                standing,
                where: wish.where,
                seenFor: 0,
                sinceSeen: Number.POSITIVE_INFINITY,
                hiddenFor: 0,
                staredFor: 0,
                restedFor: 0,
                distance: Number.POSITIVE_INFINITY,
            };
            this.searches = 0;
            this.bearing.restart();
            return;
        }
        const { seatSearches, waySeconds, searchSeconds } = statueConfig;
        const patience = wish.where === 'ahead' ? waySeconds / searchSeconds : wish.seated ? seatSearches : undefined;
        if (patience === undefined || this.trial || this.searches < patience) return;

        this.searches = 0;
        this.next = this.plan(false);
    }

    /** How it comes next, if it does: `firstChoice` lets it look for a seat, or for the way on. */
    private plan(firstChoice: boolean): { pose: DreamerPose; wish: StatueWish } | undefined {
        const { memory, trial } = this;
        const where = trial?.where ?? comesNext(memory);
        if (!where) return undefined;
        if (where === 'ahead' && firstChoice) return { pose: guiding, wish: { where } };

        const pose = trial?.pose ?? poseBehind(memory, firstChoice);
        return { pose, wish: { where: 'behind', between: distanceBehind(memory), seated: isSeated(pose) } };
    }

    /** Reads how the player takes the statue standing there, and lets it go once they could not see it go. */
    private watch(visit: Visit, state: StatueState): void {
        const { deltaSeconds, position, resting } = state;
        const { answers, leaves } = statueConfig;
        const [x, , z] = visit.standing.feet;
        const distance = distanceBetween(position, [x, z]);
        const receding = distance > visit.distance;
        visit.distance = distance;

        const offCentre = this.hooks.offCentre(visit.standing);
        visit.sinceSeen = offCentre === undefined ? visit.sinceSeen + deltaSeconds : 0;
        if (offCentre !== undefined) this.see(visit, offCentre, deltaSeconds);
        const signs = this.bearing.update(state);
        if (this.isFound(visit)) {
            if (distance <= answers.approach) visit.answer = 'approached';
            if (receding && visit.sinceSeen < answers.flight && signs.some(({ kind }) => kind === 'ran'))
                visit.answer = 'fled';
            if (resting) visit.restedFor += deltaSeconds;
        }

        visit.hiddenFor = this.hooks.couldBeSeen(visit.standing) ? 0 : visit.hiddenFor + deltaSeconds;
        if (visit.hiddenFor === 0) return;

        const patience = this.isFound(visit)
            ? distance > leaves.beyond && !resting && visit.hiddenFor > leaves.turned
            : visit.hiddenFor > leaves.unseen;
        if (patience || distance > leaves.lost) this.go(visit);
    }

    private isFound({ seenFor }: Visit): boolean {
        return seenFor >= statueConfig.answers.seen;
    }

    private see(visit: Visit, offCentre: number, deltaSeconds: number): void {
        const before = this.isFound(visit);
        visit.seenFor += deltaSeconds;
        if (offCentre < statueConfig.answers.middle) visit.staredFor += deltaSeconds;
        if (!before && this.isFound(visit)) this.memory[visit.where]++;
    }

    private go(visit: Visit): void {
        this.hooks.leave();
        this.visit = undefined;
        const found = this.isFound(visit);
        if (found) {
            const { rest, stare } = statueConfig.answers;
            const quiet = visit.restedFor >= rest ? 'rested' : visit.staredFor >= stare ? 'stared' : 'passed';
            rememberAnswer(this.memory, visit.answer ?? quiet, visit.pose);
            this.next = undefined;
        }
        this.untilNext = between(this.trial ? statueConfig.trial.rest : statueConfig.rest[found ? 'seen' : 'unseen']);
    }
}
