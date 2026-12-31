import { bedDipAt, bedTops, strataOf } from '../../design/canyonBeds';
import { middleOfSpan } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import { cross, dot, minus, times, unit } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { openSpanOf } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import type { EdgeOwner } from '../walls';

/**
 * How the rock of a canyon is drawn from too far off to be built, in metres. It stands round a way `half` as wide to each side,
 * and round a hollow of radius `hollow` where the ways meet. `inset` keeps it off the faces of the chunk's own walls. The end
 * of each bed stands up to `ledge` further in or out than the last, and no corner lies truer than `rough`.
 */
const farRock = { half: 1.5, hollow: 2.6, inset: 0.5, ledge: 0.55, rough: 0.35 } as const;

/** The least of the canyon's beds that a mass of rock may end at, counted from the sand. */
const lowestTop = 2;

/** Where the way through `side` crosses the edge, or undefined where none does. */
const wayOver = ({ info, size }: EdgeOwner, side: Side): number | undefined => {
    const span = openSpanOf(info.edges[side].shape);
    if (!span) return undefined;

    return Math.min(size - 4, Math.max(4, middleOfSpan(span)));
};

/**
 * The rock that fills a chunk of the canyon but for its ways, in eight masses, two to a corner. They end at the beds the
 * built rock does, each as high as it happens to stand, so that from outside the canyon is a crowd of stacks and not an
 * empty yard behind a wall.
 */
export const drawFarCanyon = (owner: EdgeOwner, mesh: MeshBatcher): void => {
    const { info, size } = owner;
    if (info.zone.form?.border !== 'cliff') return;

    const { x: chunkX, z: chunkZ } = info.coordinates;
    const random = new SeededRandom(hash(info.worldSeed, 'canyon from afar', chunkX, chunkZ));
    const strata = strataOf(owner);
    const middle = size / 2;
    const { half, hollow, inset } = farRock;
    for (const alongX of ['n', 's'] as const)
        for (const alongZ of ['w', 'e'] as const) {
            // Told as if the corner were the north-west one, then turned to where it is.
            const place = ([x, z]: Vec2): Vec2 => [alongZ === 'w' ? x : size - x, alongX === 'n' ? z : size - z];
            const reachOf = (side: Side, isFlipped: boolean): number => {
                const way = wayOver(owner, side);
                return way === undefined ? middle : (isFlipped ? size - way : way) - half;
            };
            const [toX, toZ] = [reachOf(alongX, alongZ === 'e'), reachOf(alongZ, alongX === 's')];
            const [corner, elbow]: Vec2[] = [
                [inset, inset],
                [middle - hollow * 0.7, middle - hollow * 0.7],
            ];
            const wayX = Math.min(toX, middle);
            const wayZ = Math.min(toZ, middle);
            raiseStack(
                owner,
                mesh,
                random,
                strata,
                [corner, [toX, inset], [(toX + wayX) / 2, middle / 2], [wayX, middle - hollow], elbow].map((point) =>
                    place(point as Vec2),
                ),
            );
            raiseStack(
                owner,
                mesh,
                random,
                strata,
                [corner, elbow, [middle - hollow, wayZ], [middle / 2, (toZ + wayZ) / 2], [inset, toZ]].map((point) =>
                    place(point as Vec2),
                ),
            );
        }
};

/** One mass of rock over `outline`, bed over bed, each standing out over the last or back from it. */
const raiseStack = (
    { info, size, groundHeight }: EdgeOwner,
    mesh: MeshBatcher,
    random: SeededRandom,
    strata: ReturnType<typeof strataOf>,
    outline: readonly Vec2[],
): void => {
    const center: Vec2 = [0, 1].map(
        (axis) => outline.reduce((sum, point) => sum + point[axis], 0) / outline.length,
    ) as Vec2;
    const dip = bedDipAt(info.worldSeed, [
        info.coordinates.x * size + center[0],
        info.coordinates.z * size + center[1],
    ]);
    const beds = bedTops.slice(0, random.integer(lowestTop, bedTops.length - 1) + 1);
    const { ledge, rough } = farRock;
    const ringAt = (height: number, out: number): Vec3[] =>
        outline.map(([x, z]) => {
            const [dx, dz] = [x - center[0], z - center[1]];
            const pushed = 1 + (out + random.range(-rough, rough)) / Math.max(1, Math.hypot(dx, dz));
            const within = (value: number) => Math.min(size - farRock.inset, Math.max(farRock.inset, value));
            return [within(center[0] + dx * pushed), height, within(center[1] + dz * pushed)];
        });
    let below = ringAt(groundHeight(center) - 1, 0);
    let isOut = random.chance(0.5);
    beds.forEach((bed, index) => {
        const top = ringAt(bed + dip + random.range(-0.2, 0.2), isOut ? ledge : -ledge);
        isOut = !isOut || random.chance(0.3);
        const material = strata[index % strata.length];
        for (let at = 0; at < outline.length; at++) {
            const next = (at + 1) % outline.length;
            const [a, b, c, d] = [below[at], below[next], top[next], top[at]];
            const across = unit(cross(minus(c, a), minus(d, b)));
            const outward: Vec3 = [(a[0] + b[0]) / 2 - center[0], 0, (a[2] + b[2]) / 2 - center[1]];
            mesh.quad(material, [a, b, c, d], dot(across, outward) < 0 ? times(across, -1) : across);
        }
        below = top;
    });
    const [a, ...rest] = below;
    const material = strata[(beds.length - 1) % strata.length];
    for (let at = 0; at + 1 < rest.length; at++) mesh.triangle(material, [a, rest[at], rest[at + 1]], [0, 1, 0]);
};
