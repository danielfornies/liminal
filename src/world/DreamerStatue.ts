import { type DreamerPose, dreamerPoses } from '../construction/props/dreamer/poses';
import type { DreamerState } from '../construction/props/dreamer/slips';
import {
    comesNext,
    distanceBehind,
    guiding,
    isPartingDue,
    isSeated,
    keepingPlace,
    lookingOn,
    mayKeepPlace,
    mayOffer,
    mayWarn,
    type OccasionKind,
    occasionFound,
    occasionKinds,
    occasionsLeft,
    offering,
    parting,
    poseBehind,
    rememberAnswer,
    stateFound,
    statueConfig,
    warding,
} from '../design/dreamerStatue';
import { lookedAtConfig, lookingPose, mayLook } from '../design/lookedAt';
import { worldConfig } from '../design/worldConfig';
import { distanceBetween } from '../shared/geometry';
import type { DarkAdvance } from '../types/followingDark';
import type { Vec2 } from '../types/geometry';
import type { Standing, StatueAnswer, StatueMemory } from '../types/statue';
import type { ChunkCoordinates } from '../types/world';
import { Bearing } from './Bearing';
import { chunkAt, chunkKey } from './chunkKeys';
import type { Looking } from './LookedAt';

/**
 * Where the statue would come: behind the dreamer, between two distances in metres, on a seat or on its feet; ahead;
 * or `beside` an empty place on a bench.
 */
export type StatueWish =
    { where: 'behind'; between: [number, number]; seated: boolean } | { where: 'ahead' } | { where: 'beside' };

/** A look for somewhere ahead to stand, taken on a little each frame: a place, none, or still looking. */
export type StatueSearch = { advance: (milliseconds: number) => Standing | 'looking' | undefined };

/** Somewhere that means something to the dreamer where it may stand now, and how it would. */
export type Occasion = { where: OccasionKind; pose: DreamerPose; standing: Standing };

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
    /** Takes on the look for a thing the dreamer stared at another of, and returns where it would stand before it. */
    lookedAt: (deltaSeconds: number, position: Vec2) => Looking | undefined;
    /** Somewhere out of view to stand for one of `kinds`, the first of them first, if there is any now. */
    occasion: (kinds: readonly OccasionKind[]) => Occasion | undefined;
    /** Whether anything of it, standing there, might be seen now, or by turning a little. */
    couldBeSeen: (standing: Standing) => boolean;
    /** How far from the middle of the view it is, in radians, while the player sees it. */
    offCentre: (standing: Standing) => number | undefined;
    /** How it would stand there to look at the way on, where it is dark and the player goes another way. */
    towardsWayOn: (standing: Standing) => Standing | undefined;
    arrive: (pose: DreamerPose, standing: Standing, state: DreamerState) => void;
    /** Lets out a sigh where it stands. */
    sigh: (standing: Standing) => void;
    /** Takes it from where it stood, `found` there or not. */
    leave: (standing: Standing, found: boolean) => void;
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
    /** Whether their hand is in the one it holds out, and whether they have held it a while. */
    holding: boolean;
    held: boolean;
    yaw: number;
};

/** Met on the way: `warning` the dreamer of the dark behind them, or, the last time, `parting` from them. */
type Meeting = 'warning' | 'parting';

/** Where it stands: as it wished, or where it is met on the way. */
type Whereabouts = StatueWish['where'] | Meeting | OccasionKind;

const isMeeting = (where: StatueTrial['where']): where is Meeting => where === 'warning' || where === 'parting';
const isOccasion = (where: StatueTrial['where'] | undefined): where is OccasionKind =>
    occasionKinds.some((kind) => kind === where);
const poseOf = { warning: warding, parting } as const satisfies Record<Meeting, DreamerPose>;

/**
 * For trying it out: where it always comes, soon and as often as it can, and how it stands and what has become of it, if
 * always one way. `looking` is before anything worth a look on the way, `hand` is holding out its hand, and `piece` only a
 * piece of it on the floor (`world/LostPiece.ts`), and `taken` only the dark taking it (`world/TakenByDark.ts`).
 */
export type StatueTrial = {
    where: Whereabouts | 'looking' | 'hand' | 'piece' | 'taken';
    pose?: DreamerPose;
    state?: DreamerState;
};

/** The places a trial word may name. */
const trialPlaces = [
    'behind',
    'ahead',
    'beside',
    'warning',
    'parting',
    'looking',
    'hand',
    'piece',
    'taken',
    ...occasionKinds,
] as const;

/** What has become of it, as a trial names it: `kind`, or the steps it is run from, stared at and passed by. */
const trialState = (word: string): DreamerState => {
    const [wear, split = 0, gone = 0] = [...word].map(Number);
    return word === 'kind' ? { mended: true } : { wear: wear / 3, split, gone };
};

/**
 * The trial a word asks for: one of `trialPlaces`, or a pose to come in from behind, and after a colon what has become of
 * it, as in `behind:2`, `behind:312` or `behind:kind` (see {@link trialState}); none for any other.
 */
export const statueTrialOf = (word: string | null): StatueTrial | undefined => {
    const [, named, state] = word?.match(/^(\w+)(?::(kind|[0-3](?:[0-2][0-2])?))?$/) ?? [];
    const found = state ? { state: trialState(state) } : {};
    const where = trialPlaces.find((each) => each === named);
    if (where) return { where, ...found };

    const pose = dreamerPoses.find((each) => each === named);
    return pose && { where: 'behind', pose, ...found };
};

/** The statue as it stands now, and what the player has made of it so far. */
type Visit = {
    pose: DreamerPose;
    standing: Standing;
    where: Whereabouts;
    /** Which of its ordinary comings it is; one before the dark is none of them. */
    coming?: 'behind' | 'ahead';
    /** The room it came to, where it is there to look at a thing of a kind they stared at. */
    looking?: ChunkCoordinates;
    /** Whether it was found holding up its palm while the dark came on. */
    warned: boolean;
    seenFor: number;
    sinceSeen: number;
    hiddenFor: number;
    staredFor: number;
    restedFor: number;
    distance: number;
    /** How often it has sighed, and the seconds until it would again. */
    sighs: number;
    untilSigh: number;
    /** Whether it has turned to look at the way on. */
    looksOn?: true;
    answer?: StatueAnswer;
};

const distanceTo = ({ feet: [x, , z] }: Standing, position: Vec2): number => distanceBetween(position, [x, z]);
/** Whether `position` lies in the chunk at `coordinates`. */
const isIn = (coordinates: ChunkCoordinates, [x, z]: Vec2): boolean =>
    chunkKey(chunkAt(x, z, worldConfig.chunkSize)) === chunkKey(coordinates);

/** The answers that stand, whatever they do after: they did what it asked of them. */
const settled: ReadonlySet<StatueAnswer | undefined> = new Set(['heeded', 'joined', 'held']);

const between = ([low, high]: readonly [number, number]) => low + Math.random() * (high - low);

/**
 * The comings and goings of the statue (see `design/dreamerStatue.ts`). While it is away, it waits, then looks for
 * somewhere out of sight to stand. While it stands, it never changes, watches how the player takes it, and goes
 * once they could not see it go. The dark that follows is the one moment it takes part in: it stands ahead with its
 * palm raised, where they will come upon it. One of its ordinary comings, wherever a bench allows it, is beside an
 * empty place, and one, wherever the way has one, before a thing they stared at another of, which goes first. One
 * each may come a little early, for the occasion: where they lingered, and at a door they left knocking.
 */
export class DreamerStatue {
    private readonly bearing = new Bearing();
    private untilNext: number;
    private untilSearch = 0;
    private searches = 0;
    private next?: { pose: DreamerPose; wish: StatueWish };
    private visit?: Visit;
    private search?: StatueSearch & { where: Meeting };
    private before?: Looking;
    private occasion?: Occasion;
    private untilOccasion = 0;
    /** Whether the last coming before a thing or on an occasion went unfound, so that the next is one of the others. */
    private passOver = false;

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
        pose === parting ? { bare: true } : (this.trial?.state ?? stateFound(this.memory));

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
        this.lookAhead(state);
        this.lookForOccasion(state);
        this.prepare(mayWarnNow, parts);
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

    /** Has it carved in every pose it may come in next. */
    private prepare(mayWarnNow: boolean, parts: boolean): void {
        const poses = [
            this.next?.pose,
            this.before && lookingPose,
            this.occasion?.pose,
            this.visit && this.mayLookOn(this.visit) && lookingOn,
            mayWarnNow && warding,
            parts && parting,
            !parts && this.keepsPlace && keepingPlace,
        ];
        this.hooks.prepare([...new Set(poses.filter((pose) => !!pose))], this.stateOf);
    }

    /** Stays away a while, and thinks again how it comes next, once it was met another way (`world/TakenByDark.ts`). */
    rest(): void {
        this.next = undefined;
        this.untilNext = between(statueConfig.rest.seen);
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

    /** Shortly before it is due, looks for a thing it might stand before instead. */
    private lookAhead({ deltaSeconds, position }: StatueState): void {
        const may = this.trial ? this.trial.where === 'looking' : !this.passOver && mayLook(this.memory);
        const soon = !this.visit && this.next && this.untilNext <= lookedAtConfig.ahead;
        this.before = may && soon ? this.hooks.lookedAt(deltaSeconds, position) : undefined;
    }

    /** From a while before it is due, looks for somewhere that means something to them, which it stands in instead. */
    private lookForOccasion({ deltaSeconds, busy }: StatueState): void {
        const { trial, memory } = this;
        const soon = !this.visit && this.next && !busy && this.untilNext <= (trial ? 0 : statueConfig.occasions.early);
        this.untilOccasion -= deltaSeconds;
        if (!soon) this.occasion = undefined;
        if (!soon || this.untilOccasion > 0) return;

        this.untilOccasion = statueConfig.searchSeconds;
        const left = this.passOver ? [] : occasionsLeft(memory);
        const kinds = !trial ? left : isOccasion(trial.where) ? [trial.where] : [];
        this.occasion = kinds.length ? this.hooks.occasion(kinds) : undefined;
    }

    /** Stands where it has the occasion to, in place of the coming that is due. Whether it does. */
    private takeOccasion(coming: 'behind' | 'ahead'): boolean {
        const { occasion } = this;
        if (!occasion || !this.hooks.isReady(occasion.pose, this.stateOf(occasion.pose))) return false;
        if (this.hooks.couldBeSeen(occasion.standing)) return false;

        this.occasion = undefined;
        this.stand(occasion.pose, occasion.standing, occasion.where, coming);
        return true;
    }

    /** The hand it holds out, while it stands so and they have not run from it: where it stands. */
    get offers(): Standing | undefined {
        const { visit } = this;
        return visit?.pose === offering && visit.answer !== 'fled' ? visit.standing : undefined;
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

    private stand(
        pose: DreamerPose,
        standing: Standing,
        where: Whereabouts,
        coming?: 'behind' | 'ahead',
        looking?: ChunkCoordinates,
    ): void {
        this.hooks.arrive(pose, standing, this.stateOf(pose));
        this.visit = {
            pose,
            standing,
            where,
            coming,
            looking,
            warned: false,
            seenFor: 0,
            sinceSeen: Number.POSITIVE_INFINITY,
            hiddenFor: 0,
            staredFor: 0,
            restedFor: 0,
            sighs: 0,
            untilSigh: between(statueConfig.sigh.after),
            distance: Number.POSITIVE_INFINITY,
        };
        this.searches = 0;
        this.bearing.restart();
    }

    /** Waits for its next coming, and then looks for somewhere to stand unseen. */
    private wait({ deltaSeconds, busy }: StatueState): void {
        if (!this.next) return;

        const { pose, wish } = this.next;
        const coming = wish.where === 'ahead' ? 'ahead' : 'behind';
        if (!busy && this.takeOccasion(coming)) return;

        this.untilSearch -= deltaSeconds;
        if (this.untilNext > 0 || this.untilSearch > 0 || busy || isOccasion(this.trial?.where)) return;
        if (this.standBefore(wish.where, coming)) {
            this.untilSearch = statueConfig.searchSeconds;
            return;
        }
        if (!this.hooks.isReady(pose, this.stateOf(pose))) return;

        this.untilSearch = statueConfig.searchSeconds;
        const place =
            this.keepsPlace && this.hooks.isReady(keepingPlace, this.stateOf(keepingPlace))
                ? this.hooks.find({ where: 'beside' })
                : undefined;
        if (place && !this.hooks.couldBeSeen(place)) {
            this.stand(keepingPlace, place, 'beside', coming);
            return;
        }
        if (!this.trial && this.keepsPlace && -this.untilNext < statueConfig.beside.patience) return;

        this.searches++;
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

    /**
     * Takes the place of the coming that is due with one before a thing they stared at another of, where there is
     * one near. While that is in view it holds the coming back a little. Whether the ordinary one must wait.
     */
    private standBefore(where: StatueWish['where'], coming: 'behind' | 'ahead'): boolean {
        const { before, trial } = this;
        if (!before) return trial?.where === 'looking';

        if (this.hooks.isReady(lookingPose, this.stateOf(lookingPose)) && !this.hooks.couldBeSeen(before.standing)) {
            this.stand(lookingPose, before.standing, where, coming, before.room);
            return true;
        }
        return trial?.where === 'looking' || -this.untilNext < lookedAtConfig.patience;
    }

    /** How it comes next, if it does: `firstChoice` lets it look for a seat, or for the way on. */
    private plan(firstChoice: boolean): { pose: DreamerPose; wish: StatueWish } | undefined {
        const { memory, trial } = this;
        const where = trial?.where ?? comesNext(memory);
        if (!where || where === 'piece' || where === 'taken' || isMeeting(where)) return undefined;
        if (where === 'hand' || (!trial && firstChoice && mayOffer(memory)))
            return {
                pose: offering,
                wish: { where: 'behind', between: statueConfig.hand.distances, seated: false },
            };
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
        const { answers } = statueConfig;
        const distance = distanceTo(visit.standing, position);
        const receding = distance > visit.distance;
        visit.distance = distance;

        const offCentre = this.hooks.offCentre(visit.standing);
        visit.sinceSeen = offCentre === undefined ? visit.sinceSeen + deltaSeconds : 0;
        const tooFar = visit.where === 'parting' && distance > statueConfig.parting.sight;
        // One looking at a thing is found once they come into its room: sight of it from outside may be from a level below.
        const inItsRoom = !visit.looking || isIn(visit.looking, position);
        if (offCentre !== undefined && !tooFar && inItsRoom) this.see(visit, offCentre, state);
        const signs = this.bearing.update(state);
        if (visit.warned) this.readWarned(visit, state, receding);
        if (state.beside && state.warmed && visit.where === 'beside') visit.answer = 'joined';
        else if (state.holding && state.held) visit.answer = 'held';
        else if (this.isFound(visit) && !settled.has(visit.answer)) {
            const ran = visit.sinceSeen < answers.flight && signs.some(({ kind }) => kind === 'ran');
            this.readUnasked(visit, state, receding && ran);
        }

        visit.hiddenFor = this.hooks.couldBeSeen(visit.standing) ? 0 : visit.hiddenFor + deltaSeconds;
        this.sigh(visit, state);
        if (visit.hiddenFor === 0 || state.beside || state.holding) return;

        if (this.isOver(visit, resting, meeting)) this.go(visit);
        else if (meeting && !this.isFound(visit)) this.comeAhead(state, meeting, visit.standing);
        else this.lookOn(visit);
    }

    /** Where it came in behind them, sighs once or twice until they turn and find it. */
    private sigh(visit: Visit, { deltaSeconds, busy }: StatueState): void {
        const { again, times, within } = statueConfig.sigh;
        const behind = visit.where === 'behind' || visit.where === 'stood';
        if (!behind || busy || visit.seenFor > 0 || visit.sighs >= times || visit.distance > within) return;

        visit.untilSigh -= deltaSeconds;
        if (visit.untilSigh > 0) return;

        this.hooks.sigh(visit.standing);
        visit.sighs++;
        visit.untilSigh = between(again);
    }

    /** Whether it may yet turn to the way on: once a visit, on its feet, its hands asking nothing of them. */
    private mayLookOn({ where, pose, standing, looksOn }: Visit): boolean {
        return where === 'behind' && pose !== offering && !standing.seat && !looksOn;
    }

    /** Hidden as it is, turns from someone it looked at to the way on they are not taking. */
    private lookOn(visit: Visit): void {
        const { seen, hidden } = statueConfig.looksOn;
        if (visit.seenFor < seen || visit.hiddenFor < hidden || !this.mayLookOn(visit)) return;
        if (!this.hooks.isReady(lookingOn, this.stateOf(lookingOn))) return;

        const standing = this.hooks.towardsWayOn(visit.standing);
        if (!standing) return;

        this.hooks.arrive(lookingOn, standing, this.stateOf(lookingOn));
        Object.assign(visit, { pose: lookingOn, standing, looksOn: true } satisfies Partial<Visit>);
    }

    /** Reads how they take one that asks nothing of them: walking up to it, fleeing it, or resting near it. */
    private readUnasked(visit: Visit, { deltaSeconds, resting }: StatueState, fled: boolean): void {
        if (visit.distance <= statueConfig.answers.approach) visit.answer = 'approached';
        if (fled) visit.answer = 'fled';
        if (resting) visit.restedFor += deltaSeconds;
    }

    /** Whether it may go, hidden as it is: left behind once found, or given up on. */
    private isOver(visit: Visit, resting: boolean, meeting: Meeting | undefined): boolean {
        const { leaves } = statueConfig;
        if (this.isFound(visit))
            return (
                visit.distance > leaves.lost ||
                (visit.distance > leaves.beyond && !resting && visit.hiddenFor > leaves.turned)
            );

        // One looking at a thing rooms ahead is waited on the longer.
        const { unseen, lost } = visit.looking ? lookedAtConfig.leaves : leaves;
        const givenUp = isMeeting(visit.where) ? visit.where !== meeting : meeting || visit.hiddenFor > unseen;
        return !!givenUp || visit.distance > lost;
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
            answer === 'joined' ||
            answer === 'held' ||
            seenFor >= (where === 'parting' ? statueConfig.parting : statueConfig.answers).seen
        );
    }

    private see(visit: Visit, offCentre: number, { deltaSeconds, dark }: StatueState): void {
        const before = this.isFound(visit);
        visit.seenFor += deltaSeconds;
        if (offCentre < statueConfig.answers.middle) visit.staredFor += deltaSeconds;
        if (before || !this.isFound(visit)) return;

        if (visit.where === 'parting') this.memory.unburdened = true;
        if (isOccasion(visit.where)) this.memory[occasionFound[visit.where]] = true;
        if (visit.pose === offering) this.memory.offered = true;
        if (visit.looking) this.memory.looked = { at: this.memory.looked?.at ?? [], found: true };
        if (visit.coming) this.memory[visit.coming]++;
        else if (dark?.state === 'coming') {
            visit.warned = true;
            this.memory.warned = true;
        }
    }

    private go(visit: Visit): void {
        // One come upon once the dark had gone asked nothing of them.
        const found = visit.where === 'warning' ? visit.warned : this.isFound(visit);
        this.hooks.leave(visit.standing, found);
        this.visit = undefined;
        // One that went unfound before a thing, or on an occasion, is not tried twice running, so the other comings get their turn.
        if (!isMeeting(visit.where)) this.passOver = (!!visit.looking || isOccasion(visit.where)) && !found;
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
