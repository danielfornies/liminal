import { worldConfig } from '../design/worldConfig';
import { lerp } from '../shared/math';
import type { Vec2, Vec3 } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import { chunkAt, chunkKey } from './chunkKeys';
import type { WayFinder } from './WayFinder';

/** The way on foot out of a room: every place of it, and where it leaves the room. */
export type FoundWay = { places: Vec3[]; leaves: Vec2 };

/**
 * The way on foot out of the room the player is in, on towards the exit. It is not always the opening the way on goes
 * through, which some rooms can only be gone round to. It is looked for a little each frame, and kept until they are in
 * another room or ask for it afresh.
 */
export class WayThrough {
    private looking?: { room: string; finder: WayFinder };
    private found?: { room: string; way?: FoundWay };

    /** `begin` starts looking for the way on from a room: `waiting` until what lies along it is built, none where there is none. */
    constructor(private readonly begin: (room: ChunkCoordinates) => WayFinder | 'waiting' | undefined) {}

    /** The way out of `room`, looking for it for up to `milliseconds` now; none where no way leads on. */
    from(room: ChunkCoordinates, milliseconds: number): FoundWay | 'looking' | undefined {
        const key = chunkKey(room);
        if (this.found?.room === key) return this.found.way;

        if (this.looking?.room !== key) {
            const finder = this.begin(room);
            if (finder === 'waiting') return 'looking';
            if (!finder) return this.keep(key);

            this.looking = { room: key, finder };
        }
        const way = this.looking.finder.advance(milliseconds);
        if (way === 'looking') return way;

        const leaves = way.places.find(([x, , z]) => chunkKey(chunkAt(x, z, worldConfig.chunkSize)) !== key);
        return this.keep(
            key,
            way.arrives && leaves ? { places: way.places, leaves: [leaves[0], leaves[2]] } : undefined,
        );
    }

    /** Looks again the next time it is asked, from where the player is then. */
    forget(): void {
        this.found = undefined;
        this.looking = undefined;
    }

    private keep(room: string, way?: FoundWay): FoundWay | undefined {
        this.looking = undefined;
        this.found = { room, ...(way && { way }) };
        return way;
    }
}

/** The place `metres` along a way, or its end where it is shorter. */
export const placeAlong = ({ places }: Pick<FoundWay, 'places'>, metres: number): Vec2 => {
    let left = metres;
    for (let index = 1; index < places.length; index++) {
        const [[x0, , z0], [x1, , z1]] = [places[index - 1], places[index]];
        const length = Math.hypot(x1 - x0, z1 - z0);
        if (length >= left) {
            const share = left / Math.max(length, 1e-6);
            return [lerp(x0, x1, share), lerp(z0, z1, share)];
        }
        left -= length;
    }
    const [x, , z] = places[places.length - 1];
    return [x, z];
};
