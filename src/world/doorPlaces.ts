import type { DreamerPose } from '../construction/props/dreamer/poses';
import { statueConfig } from '../design/dreamerStatue';
import { distanceBetween } from '../shared/geometry';
import type { Door } from '../types/doors';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Standing } from '../types/statue';
import { headroom, isAbroad, type StatueWorld } from './statuePlaces';

/** Where the hand of `atDoorRight` is, to its right and ahead of its feet, in metres as the statue stands. */
export const doorHandAt = { aside: 0.5, ahead: 0.5 } as const;
/** How far in from the free edge of a leaf its handle is, and how far it stands off the leaf's face. */
const handleIn = 0.09;
const handleOut = 0.055;
/** How wide its body is by the wall, and how much clear floor someone needs behind it to pass. */
const bodyWidth = 0.24;
const passing = { behind: 0.95, radius: 0.3 } as const;
/** How far off the middle of the doorway it stands at least, so that whoever goes in walks by it. */
const fromDoorway = 0.65;

/**
 * How it stands with its hand on the handle of `door`, on the side of someone at `body`: beyond the free edge of the
 * leaf, so that the doorway stays clear. None at a door with no such handle.
 */
export const atHandle = (door: Door, body: Vec2): { pose: DreamerPose; standing: Standing } | undefined => {
    const [leaf, other] = door.leaves;
    if (door.motion !== 'swing' || door.sealed || !leaf || other) return undefined;

    const { center, normal, thickness, bottom } = door;
    const { hinge, closed, width } = leaf;
    const side = (body[0] - center[0]) * normal[0] + (body[1] - center[1]) * normal[1] < 0 ? -1 : 1;
    const out = side === 1 ? handleOut : -thickness - handleOut;
    const handle: Vec2 = [0, 1].map(
        (axis) => hinge[axis] + closed[axis] * (width - handleIn) + normal[axis] * out,
    ) as Vec2;
    const ahead: Vec2 = [-normal[0] * side, -normal[1] * side];
    const feet: Vec3 = [
        handle[0] - ahead[0] * doorHandAt.ahead + closed[0] * doorHandAt.aside,
        bottom,
        handle[1] - ahead[1] * doorHandAt.ahead + closed[1] * doorHandAt.aside,
    ];
    // Facing `ahead`, its own right is where the leaf lies, or its left.
    const isToRight = ahead[1] * closed[0] - ahead[0] * closed[1] > 0;
    return {
        pose: isToRight ? 'atDoorRight' : 'atDoorLeft',
        standing: { feet, turn: Math.atan2(ahead[0], ahead[1]), door },
    };
};

/** The first of `doors` where it may stand with its hand on the handle, unseen by someone at `from`, in nobody's way. */
export const placeAtDoor = (
    world: StatueWorld,
    doors: readonly Door[],
    from: Vec3,
): { pose: DreamerPose; standing: Standing } | undefined => {
    const body: Vec2 = [from[0], from[2]];
    const [nearest, furthest] = statueConfig.door.within;
    for (const door of doors) {
        const found = atHandle(door, body);
        if (!found) continue;

        const { feet, turn } = found.standing;
        const at: Vec2 = [feet[0], feet[2]];
        const distance = distanceBetween(at, body);
        const behind: Vec2 = [at[0] - Math.sin(turn) * passing.behind, at[1] - Math.cos(turn) * passing.behind];
        const isLevel = [at, behind].every((point) => {
            const under = world.physics.floorAt(point, door.bottom);
            return !under.water && !under.downhill && Math.abs(under.height - door.bottom) < 0.05;
        });
        if (
            distance >= nearest &&
            distance <= furthest &&
            distanceBetween(at, door.center) >= fromDoorway &&
            isLevel &&
            isAbroad(world, at) &&
            !world.physics.isAnyBlocked([at], door.bottom, headroom, bodyWidth) &&
            !world.physics.isAnyBlocked([behind], door.bottom, headroom, passing.radius) &&
            !world.couldBeSeen(found.standing)
        ) {
            // A door stands on its sill, a little over the floor.
            const height = world.physics.floorAt(at, door.bottom).height;
            return { ...found, standing: { ...found.standing, feet: [at[0], height, at[1]] } };
        }
    }
    return undefined;
};
