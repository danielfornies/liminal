import { escapeStairConfig, escapeStairCrossing, roundsAt } from '../design/escapeStair';
import { headingOf, inTurnedFrame } from '../shared/geometry';
import type { StairPlace } from '../types/chunk';
import type { Vec2, Vec3 } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import type { LoadedChunk } from './ChunkStreamer';
import type { DoorSystem } from './DoorSystem';
import type { WorldLayout } from './WorldLayout';

/** A chunk as far as the emergency stair in it is concerned. */
export type StairChunk = Pick<LoadedChunk, 'coordinates' | 'doors' | 'stair'>;

/** What the way up the emergency stair needs of the world. */
type Surroundings = {
    chunkAt: (position: Vec2) => StairChunk | undefined;
    /** The chunk, built now if it is not yet. */
    ensure: (coordinates: ChunkCoordinates) => StairChunk;
    /** Whether a chunk stands built, with all that is near it. */
    isBuilt: (coordinates: ChunkCoordinates) => boolean;
    doors: DoorSystem;
    layout: Pick<WorldLayout, 'liftFarEnd'>;
    /** Stands the player somewhere else in mid-stride, `turned` by so much about the vertical. */
    carry: (position: Vec3, turned: number) => void;
    /** A draw from 0 to 1, for what leaves nothing behind. */
    draw: () => number;
};

/** Someone on the stair: where their feet are, which way they look, and how strange the place is. */
export type Climber = { position: Vec2; feet: number; yaw: number; pitch: number; strangeness: number };

const { half, rise, flight, wall } = escapeStairConfig;
const { shuts, up, down, latest, dark } = escapeStairCrossing;

/** How far the climb falls back when it goes round again: one turn of the stair, which brings them to the same step. */
const oneRound = flight.climb * 2;

/** What is about to happen to whoever climbs: they come to the other end, or go round again. */
type Move = 'cross' | 'round';

/**
 * The way up the emergency stair out of the metro, and down it (`design/escapeStair.ts`): its door draws itself shut behind whoever
 * is on it, and between the middle landings the lamps fail for a moment, in which they come from one of its ends to the other on the
 * same step. Nobody is ever held: the door they came by opens to their hand for as long as they are at its end.
 */
export class StairPassage {
    private here?: StairChunk;
    private place?: StairPlace;
    /** How many times more the climb goes round, drawn as somebody sets foot on it; undefined while nobody is. */
    private rounds?: number;
    /** What the dark is for, and how long it has lasted. */
    private move?: Move;
    private seconds = 0;
    /** Whether that has happened, and the lamps are coming back. */
    private isMoved = false;

    constructor(private readonly around: Surroundings) {}

    /** How dark it has gone, from 0 to 1, as the lamps fail and come back. */
    get dark(): number {
        if (!this.move) return 0;
        return Math.min(1, 1.6 * (1 - Math.abs((this.seconds / dark) * 2 - 1)));
    }

    /** The chunk its other end is in, while somebody is on it. */
    get ahead(): ChunkCoordinates | undefined {
        return this.rounds === undefined || !this.here
            ? undefined
            : this.around.layout.liftFarEnd(this.here.coordinates);
    }

    update(deltaSeconds: number, climber: Climber): void {
        this.here = this.around.chunkAt(climber.position);
        this.place = this.here?.stair;
        const at = this.place && this.within(this.place, climber);
        if (!this.place || !at) {
            this.rounds = undefined;
            this.move = undefined;
            return;
        }
        this.rounds ??= roundsAt(climber.strangeness, [this.around.draw(), this.around.draw()]);
        this.drawShut(this.place, at.high);
        if (this.move) this.goOn(deltaSeconds, climber);
        else this.begin(this.moveAt(this.place, at, climber));
    }

    /** Where someone on the stair is in its own frame, and how high over its foot; undefined for anyone not in it. */
    private within({ middle, turns }: StairPlace, { position, feet }: Climber): { at: Vec2; high: number } | undefined {
        const at = inTurnedFrame([position[0] - middle[0], position[1] - middle[2]], -turns);
        const high = feet - middle[1];
        const isIn = Math.abs(at[0]) < half[0] + wall && Math.abs(at[1]) < half[1] && high > -0.3 && high < rise + 0.3;
        return isIn ? { at, high } : undefined;
    }

    /** What there is for whoever is at `high` to come to now, if it is time. */
    private moveAt(
        { end, turns }: StairPlace,
        { at, high }: { at: Vec2; high: number },
        { yaw, pitch }: Climber,
    ): Move | undefined {
        const isFoot = end === 'foot';
        // How far past where it may happen they are, towards the far door, and how far that door still is.
        const past = isFoot ? high - up : down - high;
        const toGo = isFoot ? rise - high : high;
        if (past < 0 || !this.ahead) return undefined;
        if (toGo > latest && (!this.isShut || !this.around.isBuilt(this.ahead))) return undefined;

        // Going round again shows to whoever looks up at the ceiling, or back at a door that was not there.
        const [, back] = inTurnedFrame(headingOf(yaw), -turns);
        const isOnThird = isFoot && past < flight.climb / 2 && at[0] < 0;
        return this.rounds && isOnThird && back < -0.5 && pitch < 0.25 ? 'round' : 'cross';
    }

    private begin(move: Move | undefined): void {
        this.move = move;
        this.seconds = 0;
        this.isMoved = false;
    }

    private goOn(deltaSeconds: number, climber: Climber): void {
        this.seconds += deltaSeconds;
        if (!this.isMoved && this.seconds >= dark / 2) {
            this.isMoved = true;
            if (this.move === 'round') this.goRound(climber);
            else this.cross(climber);
        }
        if (this.seconds >= dark) this.move = undefined;
    }

    /** The door of the end they are at, which alone ever opens. */
    private get door() {
        const { place, here } = this;
        return place && here?.doors.find(({ key }) => key === place.doors[place.end]);
    }

    private get isShut(): boolean {
        const { door } = this;
        return !door || this.around.doors.openness(door) === 0;
    }

    private drawShut({ end }: StairPlace, high: number): void {
        const { door } = this;
        const { doors } = this.around;
        const away = end === 'foot' ? high : rise - high;
        if (door && away > shuts && doors.isOpening(door)) doors.toggle(door);
    }

    /** One turn of the stair back down, onto the same step under the same lamp. */
    private goRound({ position: [x, z], feet }: Climber): void {
        this.rounds = Math.max(0, (this.rounds ?? 0) - 1);
        // Past the head of the third flight, or back before its foot, there is no such step.
        if (feet - (this.place?.middle[1] ?? feet) < oneRound) return;

        this.around.carry([x, feet - oneRound, z], 0);
    }

    /** From this end to the other: the same step, both its doors shut, and the door they came by left standing open as it was. */
    private cross(climber: Climber): void {
        const { place: from, ahead, around } = this;
        const at = from && this.within(from, climber);
        if (!from || !at || !ahead) return;

        const there = around.ensure(ahead);
        const { stair: to } = there;
        if (!to) return;

        around.doors.stand(from.doors[from.end], 1);
        around.doors.stand(to.doors[to.end], 0);
        const [x, z] = inTurnedFrame(at.at, to.turns);
        [this.here, this.place, this.rounds] = [there, to, 0];
        around.carry(
            [to.middle[0] + x, to.middle[1] + at.high, to.middle[2] + z],
            (to.turns - from.turns) * (Math.PI / 2),
        );
    }
}
