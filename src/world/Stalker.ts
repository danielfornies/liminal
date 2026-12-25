import { beasts, stalkConfig } from '../design/huntingBeasts';
import { worldConfig } from '../design/worldConfig';
import { lerp } from '../shared/math';
import type { Vec2, Vec3 } from '../types/geometry';
import type { ChunkCoordinates, Side } from '../types/world';
import { chunkAt, chunkKey, neighborOf } from './chunkKeys';
import type { Way, WayFinder } from './WayFinder';

/** A room some `rooms` off on foot, the next one on the way `back`, and the side the way to it sets out `by`. */
type RoomOnFoot = { chunk: ChunkCoordinates; rooms: number; back?: RoomOnFoot; by?: Side };

/** What the goat far off acts through and asks of the world. */
export type StalkerHooks = {
    /** The sides a room can be left by on foot into another where its kind goes. */
    sidesOf: (chunk: ChunkCoordinates) => readonly Side[];
    /** The side the way on leaves a room by. */
    wayOn: (from: ChunkCoordinates) => Side | undefined;
    /** Whether a room stands built. */
    isBuilt: (chunk: ChunkCoordinates) => boolean;
    /** Has the goat carved, to be ready when it is near. */
    prepare: () => void;
    /** Looks for a way from the player to somewhere in `chunk` where nobody would see it come. */
    findUnseen: (from: Vec3, chunk: ChunkCoordinates) => Pick<WayFinder, 'advance'>;
    /** Stands it at the start of `way`, to come along it; false where it cannot be there yet. */
    comeAlong: (way: Vec3[]) => boolean;
    /** How far off the goat itself is out in the world, and where, once it is; never another beast that hunts. */
    out: () => { distance: number; at: Vec2 } | undefined;
    /** A hoof coming down, `distance` metres of way off. */
    tread: (at: Vec2, distance: number, weight: number) => void;
    scream: (at: Vec2, distance: number) => void;
    /** Lets a scream still sounding die away. */
    hush: () => void;
};

/** What it needs to know each frame. */
export type StalkerState = {
    /** Seconds since the last frame, none while the player is not out in the dream. */
    deltaSeconds: number;
    feet: Vec3;
    /** Whether they are where its kind hunts. */
    isHunting: boolean;
};

const { chunkSize } = worldConfig;
const { setsOut, rests, rooms: startsAt, near, hurries, heard, appears, screams } = stalkConfig;
/** Set out from by one tried out: seconds after entering, and how many rooms off. */
const trial = { setsOut: [4, 6] as Vec2, rooms: [2, 4] as Vec2 };
/** How many rooms round the player's are looked over, and the milliseconds a frame that may take. */
const surveyed = startsAt[1] + 2;
const surveyMilliseconds = 0.5;
/** Seconds from one hoof to the next and how hard each comes down: uneven, as of something that limps. */
const gait: readonly Vec2[] = [
    [0.62, 0.8],
    [0.95, 1],
];
/** Milliseconds a frame it may spend looking for somewhere to come from, and the seconds until it looks again. */
const searchMilliseconds = 0.7;
const againSeconds = 1.5;
/** How near its way may start, in metres: it never comes out of nothing right beside them. */
const nearest = 9;
/** Seconds without a way to them before it sets out from somewhere else. */
const patience = 20;

/** Far off, in `room` and `gone` metres on towards the next, or away until it sets out. */
type Whereabouts = { kind: 'away'; seconds: number } | { kind: 'coming'; room: ChunkCoordinates; gone: number };

const between = ([low, high]: Vec2): number => lerp(low, high, Math.random());
const middleOf = ({ x, z }: ChunkCoordinates): Vec2 => [(x + 0.5) * chunkSize, (z + 0.5) * chunkSize];

/**
 * The goat that comes for the player from far off (`stalkConfig`). Where nothing is built it goes from room to room over
 * the plan of the world, heard and not seen. Near enough, it comes out into the world where nobody looks, and
 * `BeastHunt` takes it from there. Outrun, it is far off again, and goes on coming.
 */
export class Stalker {
    private where: Whereabouts;
    /** The rooms round the one the player was in when they were last looked over, nearest first. */
    private rooms = new Map<string, RoomOnFoot>();
    /** The same round the one they are in, as they are being looked over. */
    private survey?: { from: string; found: Map<string, RoomOnFoot>; queue: RoomOnFoot[]; isDone: boolean };
    private search?: { finder: Pick<WayFinder, 'advance'>; room: string };
    private untilSearch = 0;
    private untilTread = 0;
    private untilScream = 0;
    private step = 0;
    private strayedFor = 0;
    private wasHunting = false;

    /** @param isTrial For trying it out: soon, and from near by. */
    constructor(
        private readonly hooks: StalkerHooks,
        private readonly isTrial = false,
    ) {
        this.where = { kind: 'away', seconds: between(isTrial ? trial.setsOut : setsOut) };
    }

    /** How many metres of way off it is while it comes, unseen. */
    get distance(): number | undefined {
        const { where } = this;
        if (where.kind === 'away') return undefined;

        const room = this.roomOf(where.room);
        return room && room.rooms * chunkSize - where.gone;
    }

    update({ deltaSeconds, feet, isHunting }: StalkerState): void {
        if (this.wasHunting && !isHunting) this.hooks.hush();
        this.wasHunting = isHunting;
        if (deltaSeconds <= 0) return;

        const out = this.hooks.out();
        if (out) {
            if (isHunting) this.cry(deltaSeconds, out.at, out.distance);
            return;
        }
        if (!isHunting) {
            this.rest(setsOut);
            return;
        }
        const { where } = this;
        this.lookOver(chunkAt(feet[0], feet[2], chunkSize));
        if (where.kind === 'coming') {
            this.come(where, deltaSeconds, feet);
            return;
        }
        where.seconds -= deltaSeconds;
        if (where.seconds <= 0 && this.survey?.isDone) this.setOut(feet);
    }

    /** It is no longer out in the world: it `caught` them, or they left it behind at `at`. */
    over(how: 'caught' | 'lost', at: Vec3): void {
        if (how === 'caught') this.rest(rests);
        else this.where = { kind: 'coming', room: chunkAt(at[0], at[2], chunkSize), gone: 0 };
        this.untilSearch = againSeconds;
    }

    private rest(range: Vec2): void {
        this.search = undefined;
        if (this.where.kind === 'coming' || this.where.seconds > range[1])
            this.where = { kind: 'away', seconds: between(this.isTrial ? trial.setsOut : range) };
    }

    /** Sets out from a room some way off, not on the player's way on if there is another. */
    private setOut(feet: Vec3): void {
        const [least, most] = this.isTrial ? trial.rooms : startsAt;
        const rooms = [...this.rooms.values()];
        const furthest = rooms.at(-1)?.rooms ?? 0;
        const far = rooms.filter(({ rooms }) => rooms >= Math.min(least, furthest) && rooms <= most && rooms > 1);
        const wayOn = this.hooks.wayOn(chunkAt(feet[0], feet[2], chunkSize));
        const aside = far.filter(({ by }) => by !== wayOn);
        const from = aside.length ? aside : far;
        const chosen = from[Math.floor(Math.random() * from.length)];
        if (!chosen) {
            this.where = { kind: 'away', seconds: 5 };
            return;
        }
        this.where = { kind: 'coming', room: chosen.chunk, gone: 0 };
        this.untilScream = between([1, 4]);
        this.untilTread = 0;
        this.strayedFor = 0;
    }

    private come(where: Whereabouts & { kind: 'coming' }, deltaSeconds: number, feet: Vec3): void {
        const room = this.roomOf(where.room);
        this.strayedFor = room ? 0 : this.strayedFor + deltaSeconds;
        if (!room) {
            if (this.strayedFor > patience) this.setOut(feet);
            return;
        }
        this.hooks.prepare();
        const distance = room.rooms * chunkSize - where.gone;
        // Next door it waits until it can come in unseen.
        if (room.back && room.rooms > 1) {
            where.gone += (distance > near ? hurries : (beasts.goat.pace ?? hurries)) * deltaSeconds;
            if (where.gone >= chunkSize) {
                where.room = room.back.chunk;
                where.gone = 0;
            }
        }
        const at = middleOf(where.room);
        const next = room.back ? middleOf(room.back.chunk) : at;
        const share = where.gone / chunkSize;
        const place: Vec2 = [lerp(at[0], next[0], share), lerp(at[1], next[1], share)];
        this.cry(deltaSeconds, place, distance);
        this.walk(deltaSeconds, place, distance);
        if (room.rooms <= appears) this.comeOut(deltaSeconds, feet, where.room);
    }

    /** Looks for somewhere in `chunk` to come out into the world from. */
    private comeOut(deltaSeconds: number, feet: Vec3, chunk: ChunkCoordinates): void {
        const room = chunkKey(chunk);
        if (this.search && this.search.room !== room) this.search = undefined;
        if (!this.search) {
            this.untilSearch -= deltaSeconds;
            if (this.untilSearch > 0 || !this.hooks.isBuilt(chunk)) return;

            this.search = { finder: this.hooks.findUnseen(feet, chunk), room };
        }
        const found = this.search.finder.advance(searchMilliseconds);
        if (found === 'looking') return;

        this.search = undefined;
        this.untilSearch = againSeconds;
        if (found.arrives && lengthOf(found) >= nearest) this.hooks.comeAlong([...found.places].reverse());
    }

    private walk(deltaSeconds: number, at: Vec2, distance: number): void {
        this.untilTread -= deltaSeconds;
        if (this.untilTread > 0) return;

        const [seconds, weight] = gait[this.step++ % gait.length];
        this.untilTread = seconds;
        if (distance <= heard) this.hooks.tread(at, distance, weight);
    }

    private cry(deltaSeconds: number, at: Vec2, distance: number): void {
        this.untilScream -= deltaSeconds;
        if (this.untilScream > 0 || distance < screams.beyond) return;

        this.untilScream = between(screams.every);
        this.hooks.scream(at, distance);
    }

    private roomOf(chunk: ChunkCoordinates): RoomOnFoot | undefined {
        return this.rooms.get(chunkKey(chunk));
    }

    /** Looks over the rooms round `here`, a little each frame, once the player has stepped into another. */
    private lookOver(here: ChunkCoordinates): void {
        const from = chunkKey(here);
        if (this.survey?.from !== from) {
            const start: RoomOnFoot = { chunk: here, rooms: 0 };
            this.survey = { from, found: new Map([[from, start]]), queue: [start], isDone: false };
        }
        const { survey } = this;
        const until = performance.now() + surveyMilliseconds;
        while (!survey.isDone && performance.now() < until) {
            const room = survey.queue.shift();
            if (!room || room.rooms >= surveyed) {
                survey.isDone = true;
                this.rooms = survey.found;
                return;
            }
            for (const side of this.hooks.sidesOf(room.chunk)) {
                const chunk = neighborOf(room.chunk, side);
                const key = chunkKey(chunk);
                if (survey.found.has(key)) continue;

                const next = { chunk, rooms: room.rooms + 1, back: room, by: room.by ?? side };
                survey.found.set(key, next);
                survey.queue.push(next);
            }
        }
    }
}

const lengthOf = ({ places }: Way): number =>
    places.reduce((sum, [x, , z], index) => {
        const [bx, , bz] = places[Math.max(0, index - 1)];
        return sum + Math.hypot(x - bx, z - bz);
    }, 0);
