import { clamp, lerp } from '../shared/math';
import type { Vec2, Vec3 } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import type { WayFinder } from './WayFinder';

/** Where the walk is headed out of a chunk: roughly where, and what counts as there. */
export type WalkGoal = { aim: Vec3; isThere: (at: Vec3) => boolean };

/** What goes wrong with a walk: it stood `stuck` and looked for its way again, or had to be `carried` on. */
export type WalkTrouble = 'stuck' | 'carried';

/** What the autopilot asks of the world, and does in it. */
export type AutopilotHost = {
    feet: () => Vec3;
    yaw: () => number;
    chunk: () => ChunkCoordinates;
    /** Whether they stand in water, whose edge a body climbs out over by pushing at it. */
    isInWater: () => boolean;
    /** Where to go from a chunk, or undefined where there is nothing to do but stay. */
    goalFrom: (chunk: ChunkCoordinates) => WalkGoal | undefined;
    /**
     * Looks for the way there, on foot or crouched all the way, or undefined until the rooms it leads through are built.
     * `closely`, it also looks along the very edge of a drop, through gaps hardly wider than a body, and up the steepest banks.
     */
    findWay: (from: Vec3, goal: WalkGoal, crouched: boolean, closely: boolean) => WayFinder | undefined;
    /**
     * Opens the shut doors within reach that hang across `way`. Returns `opening` while one of them is still on its way
     * open, `open` once all are, and undefined where none is within reach.
     */
    openDoors: (way: readonly Vec3[]) => 'opening' | 'open' | undefined;
    /** Sets the player down at the goal, where they cannot get there on foot. */
    carryTo: (goal: WalkGoal) => void;
    onTrouble: (trouble: WalkTrouble) => void;
};

/** What the walker does next: whether it steps forward, stands or steps back, which way it faces, in radians, and if it crouches. */
export type WalkStep = { forward: -1 | 0 | 1; yaw: number; crouching: boolean };

const autopilotConfig = {
    /** Metres from a place on the way at which the walker makes for the next. */
    reaches: 0.45,
    /**
     * The same through a narrow place, or where the way climbs or falls by this many metres: a step or bank may be too
     * high a little to one side.
     */
    reachesOnSteps: 0.2,
    steps: 0.05,
    /** Metres from the last place at which it stands there. */
    stands: 0.1,
    /** Radians a second the walker turns, and how far off its way it still walks on while turning. */
    turns: 3,
    walksWithin: 0.9,
    /** How many places of the way ahead it looks for a door across. */
    looksAhead: 12,
    /** Seconds it waits on one way for a door to open before it steps back out of its way, and how long it waits in all. */
    waitsForDoor: 0.6,
    stepsBackUntil: 1.8,
    gaveUpOnDoor: 5,
    /** Milliseconds a step may spend looking for a way: long, as nobody watches, and the dream goes on meanwhile. */
    looksFor: 1500,
    /** Metres from the next place on its way at which it is no longer on it. */
    astray: 4,
    /** Metres towards the goal that one who must climb out of the water makes for at a time. */
    pushesFor: 3,
    /** Seconds without getting anywhere before it is stuck, or on one way: at least so long, and so many for each metre of it. */
    standsStill: 4,
    walksFor: 90,
    walksForMetre: 2,
    /** Metres a second below which it gets nowhere. */
    crawls: 0.2,
    /** How many times it looks for its way again before it is carried on. */
    tries: 2,
} as const;

const lengthOf = (way: readonly Vec3[]): number =>
    way.slice(1).reduce((sum, [x, , z], index) => sum + Math.hypot(x - way[index][0], z - way[index][2]), 0);

/**
 * Walks a dream from the bed to the exit by itself, for a playthrough nobody has to sit through: from room to room by
 * the way the journey leads on, round whatever stands there, opening the doors it comes to. It only ever does what
 * a player could, until it is stuck for good; then it is carried on, and says so.
 */
export class Autopilot {
    private goal?: WalkGoal;
    /** The last place it made for and has not come to, for where a room off the journey says nothing of where to go. */
    private headed?: WalkGoal;
    private finder?: WayFinder;
    private way?: readonly Vec3[];
    /** Whether the way leads all the way there, and how long it may have walked by its end. */
    private arrives = false;
    private walksUntil = 0;
    private next = 0;
    /** Whether it looks for a way crouched, having found none standing. */
    private crouches = false;
    /** Whether it looks for a way closely, having found none at first glance. */
    private looksClosely = false;
    /** Whether no way leads out of the water it is in, so that it pushes straight on, to climb out over the edge. */
    private climbsOut = false;
    private tries = 0;
    private walkedFor = 0;
    private stoodFor = 0;
    private waitedFor = 0;
    /** Whether it has waited for a door that it has not seen open since. */
    private waits = false;
    private last?: Vec2;

    constructor(private readonly host: AutopilotHost) {}

    /** Whether it knows where to go, but the rooms on the way there are still being built. */
    get awaitsRooms(): boolean {
        return this.goal !== undefined && !this.finder && !this.way;
    }

    /** The step to take in the next `deltaSeconds`. */
    update(deltaSeconds: number): WalkStep {
        const { host } = this;
        // A way is walked to its end, though it may step back over a border to get round a door.
        const isOut = this.climbsOut && (!host.isInWater() || this.isAtItsPlace());
        const isThere = this.goal?.isThere(host.feet());
        if (isThere) this.headed = undefined;
        if (isThere || isOut || this.isAstray()) this.arrive();
        if (!this.way && !this.lookForWay(host.chunk()))
            return { forward: 0, yaw: host.yaw(), crouching: this.crouches };

        const wanted = this.follow(deltaSeconds);
        const step = this.waitForDoors(wanted, deltaSeconds);
        this.watch(deltaSeconds, step === wanted);
        return step;
    }

    private arrive(): void {
        this.tries = 0;
        this.setOut();
    }

    private isAtItsPlace(): boolean {
        const [x, , z] = this.host.feet();
        const place = this.way?.[this.next];
        return place !== undefined && Math.hypot(place[0] - x, place[2] - z) < autopilotConfig.reaches;
    }

    /** Whether something has taken the walker off its way: a beast, the sea or the way home. */
    private isAstray(): boolean {
        const [x, , z] = this.host.feet();
        const place = this.way?.[this.next];
        return place !== undefined && Math.hypot(place[0] - x, place[2] - z) > autopilotConfig.astray;
    }

    /** Forgets the way, to look for it again from here. */
    private setOut(): void {
        this.goal = this.finder = this.way = this.last = undefined;
        this.crouches = this.looksClosely = this.climbsOut = this.arrives = this.waits = false;
        this.next = this.walkedFor = this.stoodFor = this.waitedFor = 0;
    }

    /** Looks on for the way out of `chunk`. Returns whether there is one to follow, if only to as near as one can come. */
    private lookForWay(chunk: ChunkCoordinates): boolean {
        this.goal ??= this.host.goalFrom(chunk) ?? this.headed;
        if (!this.goal) return false;

        this.headed = this.goal;

        this.finder ??= this.host.findWay(this.host.feet(), this.goal, this.crouches, this.looksClosely);
        const found = this.finder?.advance(autopilotConfig.looksFor);
        if (!found || found === 'looking') return false;

        if (!found.arrives && !this.looksClosely) {
            this.looksClosely = true;
            this.finder = undefined;
            return false;
        }
        // Under a ceiling too low to stand, a player goes on crouched.
        if (!found.arrives && !this.crouches) {
            this.crouches = true;
            this.looksClosely = false;
            this.finder = undefined;
            return false;
        }

        this.climbsOut = !found.arrives && this.host.isInWater();
        this.way = this.climbsOut ? [this.towards(this.goal.aim)] : found.places;
        this.arrives = found.arrives;
        this.walksUntil = Math.max(
            autopilotConfig.walksFor,
            this.walkedFor + lengthOf(this.way) * autopilotConfig.walksForMetre,
        );
        this.next = 0;
        return true;
    }

    /** A place a few metres straight on towards `aim`, whatever stands between. */
    private towards([aimX, , aimZ]: Vec3): Vec3 {
        const [x, y, z] = this.host.feet();
        const share = Math.min(1, autopilotConfig.pushesFor / Math.max(Math.hypot(aimX - x, aimZ - z), 1e-6));
        return [lerp(x, aimX, share), y, lerp(z, aimZ, share)];
    }

    /** Lets a door swing open before walking on: it stops against whoever stands in its way, so they step back from it. */
    private waitForDoors(step: WalkStep, deltaSeconds: number): WalkStep {
        const { looksAhead, waitsForDoor, stepsBackUntil, gaveUpOnDoor } = autopilotConfig;
        const ahead = this.way?.slice(this.next, this.next + looksAhead) ?? [];
        const doors = this.host.openDoors(ahead);
        if (doors === 'open' && this.waits) {
            // The open leaf may stand across the way found while the door was shut.
            this.waits = false;
            this.finder = this.way = undefined;
            return { ...step, forward: 0 };
        }
        if (doors !== 'opening' || this.waitedFor > gaveUpOnDoor) return step;

        this.waits = true;
        this.waitedFor += deltaSeconds;
        const isInTheWay = this.waitedFor > waitsForDoor && this.waitedFor < stepsBackUntil;
        return { ...step, forward: isInTheWay ? -1 : 0 };
    }

    private follow(deltaSeconds: number): WalkStep {
        const { reaches, reachesOnSteps, steps, stands, turns, walksWithin } = autopilotConfig;
        const [x, y, z] = this.host.feet();
        const yaw = this.host.yaw();
        const way = this.way ?? [];
        const isReached = (index: number) => {
            const [[px, py, pz], [, onward]] = [way[index], way[index + 1]];
            const isLevel = Math.abs(py - y) < steps && Math.abs(onward - py) < steps;
            return Math.hypot(px - x, pz - z) < (isLevel && !this.looksClosely ? reaches : reachesOnSteps);
        };
        while (this.next < way.length - 1 && isReached(this.next)) this.next++;
        const place = way[this.next];
        // The way ends short of the goal where nothing leads there; one that arrives is walked on over the end of.
        if (!place || (!this.arrives && Math.hypot(place[0] - x, place[2] - z) < stands))
            return { forward: 0, yaw, crouching: this.crouches };

        const wanted = Math.atan2(x - place[0], z - place[2]) - yaw;
        const turn = Math.atan2(Math.sin(wanted), Math.cos(wanted));
        const most = turns * deltaSeconds;
        return {
            forward: Math.abs(turn) < walksWithin ? 1 : 0,
            yaw: yaw + clamp(turn, -most, most),
            crouching: this.crouches,
        };
    }

    /** Notices a walker who gets nowhere: it looks for its way again, and at last is carried on. */
    private watch(deltaSeconds: number, goesOn: boolean): void {
        const { standsStill, crawls, tries } = autopilotConfig;
        const [x, , z] = this.host.feet();
        const moved = this.last ? Math.hypot(x - this.last[0], z - this.last[1]) : Number.POSITIVE_INFINITY;
        this.last = [x, z];
        this.walkedFor += deltaSeconds;
        const isHeld = goesOn && moved < crawls * deltaSeconds;
        this.stoodFor = isHeld ? this.stoodFor + deltaSeconds : Math.max(0, this.stoodFor - 2 * deltaSeconds);
        if (this.stoodFor < standsStill && this.walkedFor < this.walksUntil) return;

        const { goal } = this;
        this.tries++;
        this.setOut();
        if (this.tries <= tries || !goal) {
            // A way there is upright, but so tight under a vault that nobody walks it so, is gone crouched.
            this.crouches = true;
            this.host.onTrouble('stuck');
            return;
        }
        this.tries = 0;
        this.host.onTrouble('carried');
        this.host.carryTo(goal);
    }
}
