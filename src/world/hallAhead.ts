import { takenConfig } from '../design/takenByDark';
import { worldConfig } from '../design/worldConfig';
import { zones } from '../design/zones';
import { distanceBetween } from '../shared/geometry';
import type { Vec2, Vec3 } from '../types/geometry';
import { chunkAt } from './chunkKeys';
import { headingOf, walkOut } from './footholds';
import { isAbroad, mayStand, type StatueWorld } from './statuePlaces';

/** A straight clear way down a hall: where it sets out from, which way it runs, and where someone may stand along it. */
export type Hall = { from: Vec2; direction: Vec2; places: Vec3[] };

/** How far along `hall` a point lies, in metres from where it sets out. */
export const alongHall = ({ from, direction }: Pick<Hall, 'from' | 'direction'>, [x, z]: Vec2): number =>
    (x - from[0]) * direction[0] + (z - from[1]) * direction[1];

/** What looking for a hall asks of the world, besides what choosing a place does. */
export type HallWorld = StatueWorld & {
    /** Whether someone standing at a place would be lit at least so brightly by the lamps there, the day left out: it is lamps that die. */
    isLit: (feet: Vec3, least: number) => boolean;
};

/**
 * The hall that runs from someone at `feet`, out in the dream, the way of `yaw`, where one does: under a roof, in plain sight as far as its
 * far end, with a lit place there for the statue and others on the way back.
 */
export const hallAhead = (world: HallWorld, feet: Vec3, yaw: number): Hall | undefined => {
    const [nearest, furthest] = takenConfig.hall.from;
    const from: Vec2 = [feet[0], feet[2]];
    const direction = headingOf(yaw);
    // Most looks end here, at home or at a wall near by.
    if (!isAbroad(world, from) || !isWalkable(world, feet, direction, nearest)) return undefined;

    const open = openFor(world, feet, direction, furthest);
    if (open < nearest) return undefined;

    const way = walkOut(world.physics, feet, direction, open).filter((_, index) => index % 2 === 0);
    const far = furthestPlace(
        world,
        way.filter(([x, , z]) => distanceBetween(from, [x, z]) >= nearest),
    );
    if (!far) return undefined;

    const places = way.filter((place) => place === far || (isBefore(place, far, from) && mayStand(world, place)));
    return places.length >= takenConfig.stands.length ? { from, direction, places } : undefined;
};

/** How many places at the far end of a hall are looked at for their light. */
const litPlaces = 3;

const isBefore = (place: Vec3, far: Vec3, from: Vec2): boolean =>
    distanceBetween(from, [place[0], place[2]]) < distanceBetween(from, [far[0], far[2]]);

/** Whether a body at `feet` could walk `length` metres along `direction`, tried at a few points, the furthest first. */
const isWalkable = ({ physics }: StatueWorld, [x, y, z]: Vec3, direction: Vec2, length: number): boolean =>
    [1, 0.75, 0.5, 0.25].every(
        (share) =>
            !physics.isAnyBlocked(
                [[x + direction[0] * length * share, z + direction[1] * length * share]],
                y,
                undefined,
                0.35,
            ),
    );

/** How many metres along `direction` nothing stands at eye height, `open` metres to either side, for someone at `feet`. */
const openFor = ({ physics }: StatueWorld, [x, y, z]: Vec3, [dx, dz]: Vec2, furthest: number): number => {
    const { open } = takenConfig.hall;
    // Two bands side by side, each as wide as its beads are.
    const bead = open / 2;
    for (let along = 1; along < furthest; along += bead * 1.6) {
        const across = [-bead, bead].map((side): Vec2 => [x + dx * along - dz * side, z + dz * along + dx * side]);
        if (physics.isAnyBlocked(across, y + 1.2, 0.5, bead)) return along - bead;
    }
    return furthest;
};

/** The furthest of `places` in the light where it may stand: towards the ends of a hall the light often falls away. */
const furthestPlace = (world: HallWorld, places: readonly Vec3[]): Vec3 | undefined => {
    let looks = 0;
    for (const place of [...places].reverse()) {
        if (!isRoofed(world, place) || !mayStand(world, place)) continue;
        if (world.isLit(place, takenConfig.hall.lit)) return place;
        if (++looks >= litPlaces) return undefined;
    }
    return undefined;
};

const isRoofed = (world: StatueWorld, [x, , z]: Vec3): boolean => {
    const zone = world.builtZone(chunkAt(x, z, worldConfig.chunkSize));
    return !!zone && zones[zone].enclosure === 'indoor';
};
