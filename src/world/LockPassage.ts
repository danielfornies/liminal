import type { LockPlace } from '../types/chunk';
import type { Vec2, Vec3 } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import type { LoadedChunk } from './ChunkStreamer';
import type { DoorSystem } from './DoorSystem';
import type { LockBasin } from './LockBasin';
import { SeaLock } from './SeaLock';
import type { WorldLayout } from './WorldLayout';

/** A chunk as far as the lock in it is concerned. */
export type LockChunk = Pick<LoadedChunk, 'coordinates' | 'doors' | 'lock'>;

/** What the way through a lock needs of the world. */
type Surroundings = {
    chunkAt: (position: Vec2) => LockChunk | undefined;
    /** The chunk, built now if it is not yet. */
    ensure: (coordinates: ChunkCoordinates) => LockChunk;
    /** Whether a chunk stands built, with all that is near it. */
    isBuilt: (coordinates: ChunkCoordinates) => boolean;
    doors: DoorSystem;
    layout: Pick<WorldLayout, 'lockRoomOf' | 'lockSeaOf' | 'liftFarEnd'>;
    /** Stands the player somewhere else, `turned` by so much about the vertical. */
    arrive: (position: Vec3, turned: number) => void;
};

/** Someone in the world: where they stand, and how fast they go over the floor. */
type Walker = { position: Vec2; velocity: Vec2 };

/** What the water in a lock at the bottom of the sea is to the sea outside it. */
export type HeldWater = {
    /** How far the lock's door has shut the sea and its day out, from 0 to 1. */
    shut: number;
    /** The world height the lock's own water stands at, once it is no longer one with the sea. */
    level?: number;
};

const quarter = Math.PI / 2;

/** A vector over the floor turned `turns` quarter turns about the vertical, as a frame of the chunk's is. */
const turned = ([x, z]: Vec2, turns: number): Vec2 => {
    const [cos, sin] = [Math.round(Math.cos(turns * quarter)), Math.round(Math.sin(turns * quarter))];
    return [x * cos + z * sin, z * cos - x * sin];
};

/** The door of the end a lock or a lift stands at. */
const doorOf = (place: LockPlace): string => (place.end === 'lift' ? place.doors.lift : place.doors[place.end]);

/**
 * The way through the locks between the sea and the dry, and the lifts of the metro: works the one the player is in (`SeaLock.ts`), its doors, and
 * the crossing from one of its ends to the other in the dark.
 */
export class LockPassage {
    readonly lock: SeaLock;
    /** The lock in the chunk the player is in. */
    place?: LockPlace;
    private here?: LockChunk;
    private at: Vec2 = [0, 0];
    private isOccupied = false;

    constructor(
        private readonly around: Surroundings,
        basin?: LockBasin,
    ) {
        this.lock = new SeaLock({ work: (open) => this.work(open), cross: () => this.cross() }, basin);
    }

    /** Whether the lock has the player in its hands. */
    get isWorking(): boolean {
        return this.lock.isWorking;
    }

    /** What its water is to the sea, for whoever is in the end of it at the bottom. */
    get held(): HeldWater | undefined {
        const { place, here } = this;
        if (!place || !here || place.end !== 'sea' || !this.isOccupied) return undefined;

        const depth = this.lock.depthAt('sea');
        return {
            shut: 1 - this.opennessOf(here, place.doors.sea),
            ...(depth === undefined ? {} : { level: place.middle[1] + depth }),
        };
    }

    /** The chunk its other end is in, while the player may be on their way there. */
    get ahead(): ChunkCoordinates | undefined {
        const { phase } = this.lock;
        const isThrough = ['filling', 'lighting', 'riding', 'releasing'].includes(phase);
        // From the dry end there is hardly a moment between its door going home and the dark.
        const mayGo = this.isWorking || (this.isOccupied && this.place?.end !== 'sea');
        return mayGo && !isThrough ? this.farEnd() : undefined;
    }

    update(deltaSeconds: number, { position, velocity }: Walker): void {
        const here = this.around.chunkAt(position);
        const place = here?.lock;
        if (place !== this.place && this.place) this.hold(false);
        [this.here, this.place] = [here, place];
        if (!here || !place) {
            this.isOccupied = false;
            this.lock.update(deltaSeconds);
            return;
        }
        this.at = turned([position[0] - place.middle[0], position[1] - place.middle[2]], -place.turns);
        const wasWorking = this.isWorking;
        const farEnd = this.farEnd();
        this.lock.update(deltaSeconds, {
            end: place.end,
            body: { at: this.at, velocity: turned(velocity, -place.turns) },
            openness: this.opennessOf(here, doorOf(place)),
            leads: farEnd !== undefined,
            isReady: !farEnd || this.around.isBuilt(farEnd),
        });
        this.isOccupied = this.lock.isOccupied;
        if (wasWorking !== this.isWorking) this.hold(this.isWorking);
    }

    private opennessOf({ doors }: LockChunk, key: string): number {
        const door = doors.find((each) => each.key === key);
        return door ? this.around.doors.openness(door) : 1;
    }

    private farEnd(): ChunkCoordinates | undefined {
        const { here, place } = this;
        if (!here || !place) return undefined;

        const { layout } = this.around;
        if (place.end === 'lift') return layout.liftFarEnd(here.coordinates);
        return place.end === 'sea' ? layout.lockRoomOf(here.coordinates) : layout.lockSeaOf(here.coordinates);
    }

    private hold(isHeld: boolean): void {
        if (!this.place) return;

        for (const key of Object.values(this.place.doors)) this.around.doors.hold(key, isHeld);
    }

    private work(open: boolean): void {
        const { here, place } = this;
        const door = place && here?.doors.find(({ key }) => key === doorOf(place));
        if (door && this.around.doors.isOpening(door) !== open) this.around.doors.toggle(door);
    }

    /** From this end to the other: the same step from the same drain, and the door they came by left as it was. */
    private cross(): void {
        const { place: from } = this;
        const far = this.farEnd();
        if (!from || !far) return;

        const { ensure, doors, arrive } = this.around;
        const there = ensure(far);
        const { lock: to } = there;
        if (!to) return;

        this.hold(false);
        doors.stand(doorOf(from), 1);
        doors.stand(doorOf(to), 0);
        const [x, z] = turned(this.at, to.turns);
        [this.here, this.place] = [there, to];
        this.hold(true);
        arrive([to.middle[0] + x, to.middle[1], to.middle[2] + z], (to.turns - from.turns) * quarter);
    }
}
