import { colliderBounds } from '../shared/geometry';
import type { SunBeam } from '../types/chunk';
import type { Rect, Vec2 } from '../types/geometry';
import type { Collider } from '../types/world';

/** How much of a beam's width a line of walls must close to stop it: a wall with doorways does, a pier does not. */
const stoppingShare = 0.5;

/** Walls whose faces lie this close, in metres, stand in one line. */
const lineTolerance = 0.05;

/** The length of `span` that `stretches` cover, counting where they overlap once. */
const coveredLength = ([start, end]: Vec2, stretches: readonly Vec2[]): number => {
    let covered = 0;
    let reached = start;
    for (const [from, to] of [...stretches].sort((a, b) => a[0] - b[0])) {
        const next = Math.min(to, end);
        covered += Math.max(0, next - Math.max(from, reached));
        reached = Math.max(reached, next);
    }
    return covered;
};

/** The rect a beam passes over between its top and its bottom. */
const sweptBy = ({ rect, top, bottom, shear }: SunBeam): Rect => {
    const [dx, dz] = shear.map((slide) => slide * (top - bottom));
    return {
        x0: rect.x0 + Math.min(0, dx),
        z0: rect.z0 + Math.min(0, dz),
        x1: rect.x1 + Math.max(0, dx),
        z1: rect.z1 + Math.max(0, dz),
    };
};

/**
 * The beam stopped at the first line of `walls` it slants into on each side of its opening. Light past such a
 * line could only have come through the walls, or through a doorway in them, whose sliver of glow is let go.
 */
export const stopAtWalls = (beam: SunBeam, colliders: readonly Collider[]): SunBeam => {
    const { rect } = beam;
    const swept = sweptBy(beam);
    const walls = colliders.filter(({ wall }) => wall).map(colliderBounds);
    const within = { ...beam.within };

    /** Whether the walls with their `face` side at `at` close enough of the beam, running along z or along x. */
    const stops = (face: keyof Rect, at: number): boolean => {
        const alongZ = face === 'x0' || face === 'x1';
        const span: Vec2 = alongZ ? [swept.z0, swept.z1] : [swept.x0, swept.x1];
        const stretches = walls
            .filter((wall) => Math.abs(wall[face] - at) < lineTolerance)
            .map((wall): Vec2 => (alongZ ? [wall.z0, wall.z1] : [wall.x0, wall.x1]));
        return coveredLength(span, stretches) >= (span[1] - span[0]) * stoppingShare;
    };

    for (const wall of walls) {
        if (wall.x1 <= rect.x0 && wall.x1 > Math.max(swept.x0, within.x0) && stops('x1', wall.x1)) within.x0 = wall.x1;
        if (wall.z1 <= rect.z0 && wall.z1 > Math.max(swept.z0, within.z0) && stops('z1', wall.z1)) within.z0 = wall.z1;
        if (wall.x0 >= rect.x1 && wall.x0 < Math.min(swept.x1, within.x1) && stops('x0', wall.x0)) within.x1 = wall.x0;
        if (wall.z0 >= rect.z1 && wall.z0 < Math.min(swept.z1, within.z1) && stops('z0', wall.z0)) within.z1 = wall.z0;
    }
    return { ...beam, within };
};
