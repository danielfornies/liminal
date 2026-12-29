import { deepLiftConfig, deepLiftTiming } from '../design/deepLift';
import { seaLockConfig, seaLockTiming } from '../design/seaLock';
import { clamp } from '../shared/math';
import type { LockPlace } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import { type BasinFlow, LockBasin, type Stirred } from './LockBasin';

type End = LockPlace['end'];

/**
 * What a lock is about. `open`, it waits with the door of the end it is at standing open. From the sea its door closes
 * (`shutting`), its bolts go home (`bolting`), it is pumped dry (`draining`, `dripping`), and its lamps fail (`dimming`) and
 * come back (`lighting`) with the dry end round whoever is in it; then its other door lets go (`releasing`). Back from the
 * dry the lamps fail first, and it fills (`filling`) at the sea's end. A lift of the metro (`design/deepLift.ts`) shuts and bolts
 * the same way, its lamp fails, and it goes on for a while with whoever is in it (`riding`).
 */
export type LockPhase =
    | 'open'
    | 'shutting'
    | 'bolting'
    | 'draining'
    | 'dripping'
    | 'dimming'
    | 'lighting'
    | 'riding'
    | 'filling'
    | 'releasing';

/** What the lock is told of whoever stands in its chamber, or that nobody does. */
export type LockVisit = {
    end: End;
    /** Where they are in the chamber's own frame, and how they move there. */
    body: Stirred;
    /** How open the door of the end it is at stands, from 0 to 1. */
    openness: number;
    /** Whether the lock lets out anywhere else than where it let them in, and whether that stands ready for them. */
    leads: boolean;
    isReady: boolean;
};

/** What the lock does to the world about it. */
export type LockDeeds = {
    /** Opens or closes the door of the end it is at. */
    work: (open: boolean) => void;
    /** Puts whoever is in it into its other end, in the dark, where its door is shut. */
    cross: () => void;
};

/** How far past the ends of the chamber a body is still in it, once it was all the way in. */
const leaves = 0.12;
/** How far within the ends a body must be to be all the way in, clear of the door. */
const enters = 0.3;
/** Metres of water that are as good as none, and as good as a chamber full. */
const [emptied, filled] = [0.012, seaLockConfig.height - 0.06];

/** Seconds it waits, at the most, for its far end to be built before it lets anyone through. */
const longestWait = 12;

/** How the lamps go: how dark it is, by the share of the time it takes that has passed, until it is dark for good. */
const failing = [
    [0.1, 0.55],
    [0.2, 0.05],
    [0.34, 0.8],
    [0.46, 0.25],
] as const;

const darkAt = (share: number): number => failing.find(([until]) => share < until)?.[1] ?? 1;

/** Whether a body in the chamber's frame is in it, `spare` metres over its threshold. */
const isWithin = ([x, z]: Vec2, end: End, spare: number): boolean => {
    const { half } = end === 'lift' ? deepLiftConfig : seaLockConfig;
    return Math.abs(x) < half[0] + 0.1 && Math.abs(z) < half[1] + spare;
};

const timingOf = (end: End) => (end === 'lift' ? deepLiftTiming : seaLockTiming);

/** How dark the lamp of a lift goes as it passes from one floor to the next, `seconds` after it started. */
const passingDark = (seconds: number): number => {
    const { passes, rides } = deepLiftTiming;
    const since = seconds % passes;
    return seconds > passes && seconds < rides - 0.4 && since < 0.14 ? 0.55 : 0;
};

/**
 * A lock between the sea and the dry (`design/seaLock.ts`) as it takes someone through: whatever it does it does by itself,
 * once they have stepped into it from the sea or into a lift, or shut its door on themselves at the dry end.
 */
export class SeaLock {
    phase: LockPhase = 'open';
    private seconds = 0;
    /** Whether it goes about its work as soon as someone is in it: not when they have just come through. */
    private isArmed = true;
    private stood = 0;

    /** What each phase waits for, and what comes after it. */
    private readonly goOn: Record<LockPhase, (visit: LockVisit) => void> = {
        open: ({ end, openness }) => {
            // Shut by hand from inside, or left shut on someone when the dream was last left.
            if (openness === 0) this.begin('bolting');
            else if (end !== 'land' && this.isArmed && this.stood > timingOf(end).enters) {
                this.begin('shutting');
                this.deeds.work(false);
            }
        },
        shutting: ({ openness }) => {
            if (openness === 0) this.begin('bolting');
        },
        bolting: (visit) => {
            if (this.seconds < timingOf(visit.end).bolts) return;
            if (visit.end !== 'sea') {
                if (this.mayGo(visit)) this.begin(visit.leads ? 'dimming' : 'releasing');
                return;
            }
            this.basin.fill(seaLockConfig.height);
            this.begin('draining');
        },
        draining: () => {
            if (this.basin.level < emptied) this.begin('dripping');
        },
        dripping: (visit) => {
            if (this.seconds > seaLockTiming.drips && this.mayGo(visit))
                this.begin(visit.leads ? 'dimming' : 'filling');
        },
        dimming: () => {
            if (this.seconds < seaLockTiming.dark / 2) return;

            this.basin.fill(0);
            this.deeds.cross();
            this.begin('lighting');
        },
        lighting: ({ end }) => {
            if (this.seconds > seaLockTiming.dark / 2)
                this.begin(({ sea: 'filling', land: 'releasing', lift: 'riding' } as const)[end]);
        },
        riding: () => {
            if (this.seconds > deepLiftTiming.rides) this.begin('releasing');
        },
        filling: () => {
            if (this.basin.level > filled) this.begin('releasing');
        },
        releasing: ({ end, openness }) => {
            if (this.seconds < timingOf(end).release) return;

            // Its door stands shut a moment longer, until its latch has been worked.
            this.deeds.work(true);
            if (openness === 0) return;

            // It stays open until they have gone out of it.
            this.isArmed = false;
            this.begin('open');
        },
    };

    constructor(
        private readonly deeds: LockDeeds,
        readonly basin = new LockBasin(),
    ) {}

    /** Whether it is about its work, and its doors answer nobody. */
    get isWorking(): boolean {
        return this.phase !== 'open';
    }

    /** Whether both its doors are home, so nothing outside shines into it. */
    get isSealed(): boolean {
        return this.isWorking && this.phase !== 'shutting';
    }

    /** Whether anyone stands in it. */
    get isOccupied(): boolean {
        return this.stood > 0;
    }

    /** What its water is doing. */
    get flow(): BasinFlow {
        if (this.phase === 'draining' || this.phase === 'dripping') return 'draining';
        return this.phase === 'filling' ? 'filling' : 'still';
    }

    /** How dark it has gone, from 0 to 1, as its lamps fail and come back. */
    get dark(): number {
        const half = seaLockTiming.dark / 2;
        if (this.phase === 'dimming') return darkAt(this.seconds / half);
        if (this.phase === 'riding') return passingDark(this.seconds);
        return this.phase === 'lighting' ? darkAt(1 - this.seconds / half) : 0;
    }

    /** How hard a lift shudders as it goes, from 0 to 1: it starts and stops softly. */
    get shudder(): number {
        if (this.phase !== 'riding') return 0;
        return clamp(Math.min(this.seconds / 0.8, (deepLiftTiming.rides - this.seconds) / 1.2), 0, 1);
    }

    /** How deep its water stands at `end` on its own account, in metres; undefined while it is one with the sea, or where it is dry. */
    depthAt(end: End): number | undefined {
        if (end !== 'sea' || this.phase === 'open' || this.phase === 'shutting' || this.phase === 'bolting')
            return undefined;
        return this.phase === 'releasing' && this.basin.level >= filled ? undefined : this.basin.level;
    }

    /** Takes it on by `deltaSeconds` with whoever is in it. */
    update(deltaSeconds: number, visit?: LockVisit): void {
        const isIn =
            !!visit && isWithin(visit.body.at, visit.end, this.phase === 'open' && !this.stood ? -enters : leaves);
        if (!visit || !isIn) {
            this.leave(visit);
            return;
        }
        this.stood += deltaSeconds;
        this.seconds += deltaSeconds;
        if (this.flow !== 'still') this.basin.update(deltaSeconds, this.flow, visit.body);
        this.goOn[this.phase](visit);
    }

    /** Nobody is in it: it stands open for the next, from wherever it was left. */
    private leave(visit: LockVisit | undefined): void {
        if (this.phase === 'shutting' && visit) this.deeds.work(true);
        this.phase = 'open';
        this.isArmed = true;
        this.stood = 0;
    }

    /** Whether its far end is there to be let out into, or has been waited for long enough. */
    private mayGo({ isReady }: LockVisit): boolean {
        return isReady || this.seconds > longestWait;
    }

    private begin(phase: LockPhase): void {
        this.phase = phase;
        this.seconds = 0;
    }
}
