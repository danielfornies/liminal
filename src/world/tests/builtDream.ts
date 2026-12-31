import { assembleChunk } from '../../construction/buildChunk';
import { parseSteps } from '../../design/dreamSteps';
import { worldConfig } from '../../design/worldConfig';
import type { ChunkContents } from '../../types/chunk';
import type { Door } from '../../types/doors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkCoordinates, Side } from '../../types/world';
import { chunkAt, chunkKey, chunkOfKey, neighborOf } from '../chunkKeys';
import { DoorSystem } from '../DoorSystem';
import { Obstacles } from '../Obstacles';
import { resting } from '../restingPlaces';
import { WayFinder } from '../WayFinder';
import { WayThrough } from '../WayThrough';
import { WorldLayout } from '../WorldLayout';
import { WorldPhysics } from '../WorldPhysics';
import { emptySave } from '../worldSave';

/** How wide the player is from the middle, in metres (`App.ts`). */
const bodyRadius = 0.3;

/**
 * A dream of these places with its rooms built as they are come to, and nothing drawn: its plan, its doors, its floors and
 * the way on foot out of each room, for the parts that act on a world to be tried in a real one.
 */
export const builtDream = (seed: number, words: string) => {
    const layout = new WorldLayout(seed, { ...emptySave(), steps: parseSteps(words).steps });
    void layout.exit;
    const built = new Map<string, ChunkContents>();
    const chunk = (coordinates: ChunkCoordinates): ChunkContents => {
        const key = chunkKey(coordinates);
        const standing = built.get(key);
        if (standing) return standing;

        const contents = assembleChunk(layout.commitInfo(coordinates)).contents();
        built.set(key, contents);
        return contents;
    };
    const chunkOf = ([x, z]: Vec2) => chunk(chunkAt(x, z, worldConfig.chunkSize));
    /** The chunks round a position that stand built, as the streamer has them. */
    const around = ([x, z]: Vec2): ChunkContents[] => {
        const here = chunkAt(x, z, worldConfig.chunkSize);
        return [-1, 0, 1].flatMap((dx) =>
            [-1, 0, 1].flatMap((dz) => built.get(chunkKey({ x: here.x + dx, z: here.z + dz })) ?? []),
        );
    };
    const doors = new DoorSystem({}, []);
    const physics = new WorldPhysics({
        around,
        chunkAt: (at) => built.get(chunkKey(chunkAt(at[0], at[1], worldConfig.chunkSize))),
        moving: (at) => doors.colliders(around(at).flatMap((each) => each.doors)),
    });

    /** The rooms of the way itself, one to each step along it, from the bedroom on. */
    const along = new Map<number, ChunkCoordinates>();
    for (const [key, place] of layout.journey?.places ?? []) {
        const at = Math.round(place.along);
        if (place.deadEnd === undefined && at >= 0 && !along.has(at)) along.set(at, chunkOfKey(key));
    }
    const rooms = [...along].sort(([a], [b]) => a - b).map(([, room]) => room);

    /** Builds a room and the four beside it, as someone walking into it would find it. */
    const enter = (room: ChunkCoordinates): ChunkContents => {
        layout.dreamAhead(room);
        for (const side of ['n', 'e', 's', 'w'] as const) chunk(neighborOf(room, side));
        return chunk(room);
    };

    /** The way on foot from `from` out of its room, on towards the exit or out `by` one side of it. */
    const wayFrom = (from: Vec3, by?: Side) => {
        const through = new WayThrough((room) => {
            const side = by ?? layout.wayOn(room);
            if (!side) return undefined;

            const next = chunkKey(neighborOf(room, side));
            const { chunkSize } = worldConfig;
            const middle = neighborOf(room, side);
            const solid = (door: Door) => door.sealed || doors.openness(door) > 0.5;
            return new WayFinder(
                {
                    floorAt: (at, feet) => ({ ...physics.floorAt(at, feet), water: false }),
                    obstacles: new Obstacles((coordinates) => {
                        const each = built.get(chunkKey(coordinates));
                        return each && [...each.colliders, ...doors.colliders(each.doors.filter(solid))];
                    }),
                    mayGo: () => true,
                },
                { radius: bodyRadius + 0.02, height: worldConfig.bodyHeight, climbs: worldConfig.maximumStep },
                {
                    from,
                    aim: [(middle.x + 0.5) * chunkSize, from[1], (middle.z + 0.5) * chunkSize],
                    isThere: ([x, , z]) => chunkKey(chunkAt(x, z, chunkSize)) === next,
                },
            );
        });
        const room = chunkAt(from[0], from[2], worldConfig.chunkSize);
        for (;;) {
            const way = through.from(room, 50);
            if (way !== 'looking') return way;
        }
    };

    /** Where in a built room someone may stand with room round them: before its seats, where it has any, and else about its floor. */
    const placesToRest = (room: ChunkCoordinates): Vec3[] => {
        const { chunkSize } = worldConfig;
        const { seats, elevation } = chunk(room);
        const before = seats
            .filter(({ posture }) => posture === 'upright')
            .map(({ hips: [x, , z], yaw, floor }): Vec3 => {
                const { upright } = resting.standOff;
                return [x - Math.sin(yaw) * upright, floor, z - Math.cos(yaw) * upright];
            });
        const about = [0.5, 0.25, 0.75].flatMap((u) =>
            [0.5, 0.3, 0.7].map((v): Vec3 => {
                const [x, z] = [(room.x + u) * chunkSize, (room.z + v) * chunkSize];
                return [x, physics.floorAt([x, z], elevation + 1).height, z];
            }),
        );
        return [...before, ...about].filter(([x, y, z]) => {
            const [rx, rz] = physics.resolveCircle([x, z], bodyRadius, y);
            const floor = physics.floorAt([x, z], y);
            const isInRoom = chunkKey(chunkAt(x, z, chunkSize)) === chunkKey(room);
            return isInRoom && !floor.water && Math.abs(floor.height - y) < 0.1 && Math.hypot(rx - x, rz - z) < 0.02;
        });
    };

    return { placesToRest, layout, doors, physics, rooms, enter, chunkOf, around, wayFrom };
};

export type BuiltDream = ReturnType<typeof builtDream>;
