import type { ArchetypeId } from '../design/archetypes';
import type { UneaseKind } from '../design/unease';
import type { Vec3 } from '../types/geometry';
import type { Mood } from '../types/moods';
import type { StatueMemory } from '../types/statue';
import type { WeatherState } from '../types/weather';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import type { WalkTrouble } from './Autopilot';
import { chunkKey } from './chunkKeys';

/** Where the walker is, as a playthrough writes it down. */
export type WalkPlace = {
    /** Seconds walked so far. */
    seconds: number;
    feet: Vec3;
    /** Metres from the ground of the chunk up to the feet, as `?view=` takes it. */
    height: number;
    yaw: number;
    chunk: ChunkCoordinates;
    zone: ZoneId;
    /** The zone's colour on the map. */
    color: string;
    archetype: ArchetypeId;
    mood: Mood;
    weather: WeatherState;
};

/** What happened: a room stepped into, an uneasy moment, the statue seen, trouble on the way, or a step of the ending. */
type Happening =
    | { kind: 'room' }
    | { kind: 'uneasy'; what: UneaseKind }
    | { kind: 'statue'; found: number }
    | { kind: WalkTrouble }
    | { kind: 'home' | 'morning' | 'end' };

/** The work of drawing one frame there, and the bytes the graphics card holds by then. */
export type DrawingCost = { triangles: number; drawCalls: number; memory: number };

/** Something a playthrough writes down, and, once photographed, what the picture took to draw. */
export type Moment = WalkPlace & Happening & { index: number; cost?: DrawingCost };

/** What the walk is like now, for {@link Playthrough.watch} to tell what has changed. */
export type WalkState = {
    place: WalkPlace;
    /** Whether there is something to see from here: the eyes open, and no wall right before them. */
    hasView: boolean;
    unease?: UneaseKind;
    statue: Pick<StatueMemory, 'behind' | 'ahead'>;
    ending?: 'home' | 'morning' | 'end';
};

const playthroughConfig = {
    /** Seconds after each kind of thing happens that it is photographed: a room is seen from inside, a figure once turned to. */
    photographedAfter: { room: 3, uneasy: 1.5, statue: 0, stuck: 0, carried: 0.5, home: 6, morning: 9, end: 0 },
    /** Seconds more that a room waits for a view worth the picture, less than it takes to cross one. */
    waitsForView: 5,
    /** Frames drawn with the world held still before a photograph, for its light and the eye's focus to settle. */
    settles: 3,
} as const satisfies { photographedAfter: Record<Moment['kind'], number>; waitsForView: number; settles: number };

/**
 * How fast a playthrough goes: steps of the world a frame, how long each is, and how long while it only waits for the
 * rooms ahead to be built (`waitsSeconds`), how many frames go undrawn, and how long
 * a frame lasts for the eye while the world is held still. It tries far more `placesTried` than a beast does before it takes
 * a room to have no way through: a hall of many stairs has tens of thousands.
 */
export const playthroughPace = {
    steps: 4,
    stepSeconds: 0.05,
    waitsSeconds: 0.0001,
    drawsEvery: 40,
    settleSeconds: 0.5,
    placesTried: 120_000,
} as const;

/**
 * The record of a dream that walks itself (`?playthrough`): every room, uneasy moment and trouble in order. For each
 * one worth a picture the world holds still until whoever watches has taken it (`scripts/playthrough/`).
 */
export class Playthrough {
    readonly moments: Moment[] = [];
    private readonly awaiting: Moment[] = [];
    private held?: Moment;
    private settledFor = 0;
    private frames = 0;
    private last?: WalkState;
    private rooms = 0;

    /**
     * @param every Photographs one room in so many. Everything else is always photographed.
     * @param copy The world as walked so far, as the title card reads a copy of one: a playthrough is saved nowhere else.
     */
    constructor(
        private readonly every: number,
        readonly copy: () => string,
    ) {}

    get isHeld(): boolean {
        return this.held !== undefined;
    }

    get hasEnded(): boolean {
        return this.last?.ending === 'end';
    }

    /** Whether this frame is one to draw: all of them while the world is held still, and a few on the way. */
    drawsNext(): boolean {
        return this.isHeld || this.frames++ % playthroughPace.drawsEvery === 0;
    }

    /** Hears that a frame was drawn, and what it took. */
    drawn(cost: DrawingCost): void {
        if (!this.held) return;

        this.settledFor++;
        this.held.cost = cost;
    }

    /** Writes down what has changed since the last step, and holds the world once something is due its photograph. */
    watch(state: WalkState): void {
        const { last } = this;
        this.last = state;
        const { place, unease, statue, ending } = state;
        if (!last || chunkKey(last.place.chunk) !== chunkKey(place.chunk)) {
            const isPictured = this.rooms++ % this.every === 0;
            // A room already left has missed its picture.
            const left = this.awaiting.findIndex(({ kind }) => kind === 'room');
            if (left >= 0) this.awaiting.splice(left, 1);
            this.note(place, { kind: 'room' }, isPictured);
        }
        if (unease && unease !== last?.unease) this.note(place, { kind: 'uneasy', what: unease });
        const found = statue.behind + statue.ahead;
        if (last && found > last.statue.behind + last.statue.ahead) this.note(place, { kind: 'statue', found });
        if (ending && ending !== last?.ending) this.note(place, { kind: ending });
        this.holdWhatIsDue(state);
    }

    /** Writes down trouble on the way. */
    trouble(place: WalkPlace, kind: WalkTrouble): void {
        this.note(place, { kind });
    }

    /** The moment whose photograph can be taken now, the world standing still for it. */
    due(): Moment | undefined {
        return this.settledFor >= playthroughConfig.settles ? this.held : undefined;
    }

    /** Lets the world go on, its photograph taken. */
    goOn(): void {
        this.held = undefined;
        this.settledFor = 0;
        if (this.last) this.holdWhatIsDue(this.last);
    }

    private note(place: WalkPlace, happening: Happening, isPictured = true): void {
        const moment: Moment = { ...place, ...happening, index: this.moments.length };
        this.moments.push(moment);
        if (isPictured) this.awaiting.push(moment);
    }

    private holdWhatIsDue({ place: { seconds }, hasView }: WalkState): void {
        if (this.held) return;

        const { photographedAfter, waitsForView } = playthroughConfig;
        const index = this.awaiting.findIndex((moment) => {
            const late = seconds - moment.seconds - photographedAfter[moment.kind];
            return late >= (moment.kind === 'room' && !hasView ? waitsForView : 0);
        });
        if (index < 0) return;

        [this.held] = this.awaiting.splice(index, 1);
        // The picture shows where the walker stands by now, a little past where it happened.
        if (this.last) Object.assign(this.held, this.last.place);
    }
}

declare global {
    /** The playthrough on this page, for the script that photographs it. */
    var playthrough: Playthrough | undefined;
    /** A copy of a world to walk on from where it was left ({@link Playthrough.copy}), in place of a new one. */
    var walkedSoFar: string | undefined;
}
