import { leadingLightConfig } from '../design/leadingLight';
import { sensingConfig } from '../design/sensing';
import { distanceBetween } from '../shared/geometry';
import type { ChunkContents } from '../types/chunk';
import type { Door } from '../types/doors';
import type { Vec2 } from '../types/geometry';
import type { DoorSystem } from './DoorSystem';
import type { Sensed, SensingHooks } from './Sensing';
import type { FoundWay } from './WayThrough';

/** What stands round someone keeping still, for the signs of the way on to be found in. */
export type SignWorld = {
    around: (position: Vec2) => readonly Pick<ChunkContents, 'doors' | 'fixtures'>[];
    doors: Pick<DoorSystem, 'openness' | 'isLocked' | 'isOpening' | 'toggle' | 'knockOn'>;
    /** Whether the wind reaches them and is free to come round. */
    hasWind: () => boolean;
    /** Whether they are in a cabin, where nobody knocks and no door moves. */
    isRefuge: () => boolean;
    /** A knock heard from `door`. */
    hearKnock: (door: Door) => void;
};

type Lamps = Pick<ChunkContents, 'fixtures'>['fixtures'];

const burning = (fixtures: Lamps): Vec2[] =>
    fixtures.filter(({ fill, candela }) => !fill && candela > 0).map(({ position: [x, , z] }): Vec2 => [x, z]);

/** The lamp among `fixtures` nearest where `way` leaves the room, if one hangs near enough to be over it. */
export const lampOverWay = ({ leaves }: Pick<FoundWay, 'leaves'>, fixtures: Lamps): Vec2 | undefined => {
    const [nearest] = burning(fixtures).sort((a, b) => distanceBetween(a, leaves) - distanceBetween(b, leaves));
    return nearest && distanceBetween(nearest, leaves) < leadingLightConfig.within ? nearest : undefined;
};

/** The first of `doors` that `way` goes through. */
export const doorAlong = ({ places }: Pick<FoundWay, 'places'>, doors: readonly Door[]): Door | undefined => {
    for (const [x, y, z] of places) {
        const door = doors.find(
            ({ center, bottom }) =>
                distanceBetween(center, [x, z]) < sensingConfig.doorWithin && Math.abs(bottom - y) < 1.5,
        );
        if (door) return door;
    }
    return undefined;
};

/** The doors among `doors` a few metres behind someone at `from` turned along `forward`, the nearest first. */
export const doorsBehind = (from: Vec2, forward: Vec2, doors: readonly Door[]): { door: Door; distance: number }[] =>
    doors
        .map((door) => {
            const [dx, dz] = [door.center[0] - from[0], door.center[1] - from[1]];
            const distance = Math.hypot(dx, dz);
            return { door, distance, facing: (dx * forward[0] + dz * forward[1]) / Math.max(distance, 1e-6) };
        })
        .filter(({ distance, facing }) => distance > 3 && distance < 15 && facing < -0.15)
        .sort((a, b) => a.distance - b.distance);

/** The signs of the way on, found among what stands round someone, and acting on it. */
export const signsRound = (world: SignWorld): Pick<SensingHooks, 'has' | 'knock' | 'shutBehind'> => {
    const { doors } = world;
    const hung = (at: Vec2) => world.around(at).flatMap((chunk) => chunk.doors.filter((door) => !door.ofProp));
    const lamps = (at: Vec2) => world.around(at).flatMap(({ fixtures }) => fixtures);

    const doorAhead = (way: FoundWay) => {
        const [[x, , z]] = way.places;
        return doorAlong(
            way,
            hung([x, z]).filter((door) => !doors.isLocked(door) && doors.openness(door) === 0),
        );
    };
    /** The nearest open door away from the way on, which the way does not come round to either. */
    const doorLeft = ({ at, heading, way }: Sensed) =>
        doorsBehind(
            at,
            heading,
            hung(at).filter((door) => doors.isOpening(door)),
        ).find(({ door }) => !doorAlong(way, [door]))?.door;
    const hasLampsBehind = ({ at, heading }: Sensed) => {
        const { over, within } = sensingConfig.lamps;
        return burning(lamps(at)).some((lamp) => {
            const [dx, dz] = [lamp[0] - at[0], lamp[1] - at[1]];
            return -(dx * heading[0] + dz * heading[1]) > over[1] / 2 && Math.hypot(dx, dz) < within;
        });
    };

    return {
        has: (kind, sensed) => {
            switch (kind) {
                case 'wind':
                    return world.hasWind();
                case 'lamp':
                    return lampOverWay(sensed.way, lamps(sensed.at)) !== undefined;
                case 'call':
                    return true;
                case 'knock':
                    return !world.isRefuge() && doorAhead(sensed.way) !== undefined;
                case 'shutBehind':
                    return !world.isRefuge() && doorLeft(sensed) !== undefined;
                case 'lampsBehind':
                    return hasLampsBehind(sensed);
            }
        },
        knock: (way) => {
            const door = doorAhead(way);
            if (!door) return;

            world.hearKnock(door);
            doors.knockOn(door, 'knuckle');
        },
        shutBehind: (sensed) => {
            const door = doorLeft(sensed);
            if (door) doors.toggle(door);
        },
    };
};
