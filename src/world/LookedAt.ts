import { isOneThing, likenessOf, lookedAtConfig } from '../design/lookedAt';
import { worldConfig } from '../design/worldConfig';
import type { Sight } from '../types/dreamer';
import type { Vec2 } from '../types/geometry';
import type { Standing, StatueMemory } from '../types/statue';
import type { ChunkCoordinates, Collider } from '../types/world';
import { chunkAt, neighborOf } from './chunkKeys';
import { roomRound } from './footholds';
import { type Entrance, placeBefore } from './lookingPlaces';
import { middleOfOpening, type StatueWorld } from './statuePlaces';
import { blocksBodyAt, pushOut } from './WorldPhysics';

/** What looking for a thing to stand before asks of the world. */
export type LookingWorld = StatueWorld & {
    /** The sights and colliders of a built chunk, or none. */
    room: (coordinates: ChunkCoordinates) => { sights: readonly Sight[]; colliders: readonly Collider[] } | undefined;
    isDiscovered: (coordinates: ChunkCoordinates) => boolean;
};

/** Where it would stand looking, and in which room. */
export type Looking = { standing: Standing; room: ChunkCoordinates };

const { chunkSize } = worldConfig;
/** How far inside an opening someone coming through it is taken to be. */
const inside = 1.5;
/** How far from the middle of a room anything that could matter to standing in it reaches. */
const reach = (chunkSize / 2) * Math.SQRT2 + roomRound;

/**
 * The world as it stands in one room: it asks only the colliders that reach into it, where the world's own physics
 * goes through every chunk round about each time, so that a step of the look stays short.
 */
const roomOnly = (world: LookingWorld, { x, z }: ChunkCoordinates): LookingWorld => {
    const middle: Vec2 = [(x + 0.5) * chunkSize, (z + 0.5) * chunkSize];
    const colliders = [-1, 0, 1]
        .flatMap((dx) => [-1, 0, 1].flatMap((dz) => world.room({ x: x + dx, z: z + dz })?.colliders ?? []))
        .filter((collider) => pushOut(middle, reach, collider) !== null);
    return {
        ...world,
        physics: {
            floorAt: (position, feet) => world.physics.floorAt(position, feet),
            isAnyBlocked: (points, feet, height, radius = 0.02) => {
                const inWay = colliders.filter((collider) => blocksBodyAt(collider, feet, height));
                return points.some((point) => inWay.some((collider) => pushOut(point, radius, collider) !== null));
            },
        },
    };
};

/**
 * Keeps an eye on the rooms on the way for a thing of a kind the dreamer stared at, and somewhere to stand before
 * it (see `design/lookedAt.ts`), a little each frame.
 */
export class LookedAt {
    private look?: Generator<void, Looking | undefined>;
    private found?: Looking;
    private untilLook = 0;

    /** @param anything For trying it out: whether any one thing will do, stared at or not. */
    constructor(
        private readonly world: LookingWorld,
        private readonly memory: StatueMemory,
        private readonly anything = false,
    ) {}

    /** Takes the look on, from `position`, and returns where it would stand, while there is somewhere. */
    advance(deltaSeconds: number, position: Vec2): Looking | undefined {
        this.untilLook -= deltaSeconds;
        if (!this.look && this.untilLook <= 0) this.look = this.lookRound(position);
        const began = performance.now();
        while (this.look && performance.now() - began < lookedAtConfig.look.milliseconds) {
            const { done, value } = this.look.next();
            if (!done) continue;

            this.found = value;
            this.look = undefined;
            this.untilLook = lookedAtConfig.look.seconds;
        }
        // They may have walked into the room since it was looked at.
        if (this.found && this.world.isDiscovered(this.found.room)) this.found = undefined;
        return this.found;
    }

    /** The rooms on along the way that are built and not yet walked into, each with where it is entered. */
    private ahead(position: Vec2): Entrance[] {
        const rooms: Entrance[] = [];
        let from = chunkAt(position[0], position[1], chunkSize);
        for (let count = 0; count < lookedAtConfig.rooms; count++) {
            const way = this.world.wayOn(from);
            const opening = way && middleOfOpening(from, way.side, way.shape);
            if (!way || !opening) break;

            const coordinates = neighborOf(from, way.side);
            const inwards: Vec2 = [coordinates.x - from.x, coordinates.z - from.z];
            const at: Vec2 = [opening[0] + inwards[0] * inside, opening[1] + inwards[1] * inside];
            if (!this.world.isDiscovered(coordinates)) rooms.push({ coordinates, at, height: way.height });
            from = coordinates;
        }
        return rooms;
    }

    /** The likeliest things first; a place out of sight now is taken before one in view. */
    private *lookRound(position: Vec2): Generator<void, Looking | undefined> {
        const stared = this.memory.looked?.at ?? [];
        const things = this.ahead(position).flatMap((entrance) => {
            const room = this.world.room(entrance.coordinates);
            return (room?.sights ?? []).flatMap((sight) => {
                const { motif, raised } = sight;
                // Nobody stands to look at a picture hung over their head.
                if (!motif || raised) return [];

                const likeness = this.anything && isOneThing(motif) ? 0 : likenessOf(stared, motif);
                return likeness === undefined ? [] : [{ sight, entrance, likeness, walls: room?.colliders ?? [] }];
            });
        });
        let inView: Looking | undefined;
        yield;
        for (const { sight, entrance, walls } of things.sort((a, b) => a.likeness - b.likeness)) {
            const standing = yield* placeBefore(roomOnly(this.world, entrance.coordinates), sight, entrance, walls);
            if (!standing) continue;

            const looking = { standing, room: entrance.coordinates };
            yield;
            if (!this.world.couldBeSeen(standing)) return looking;

            inView ??= looking;
        }
        return inView;
    }
}
