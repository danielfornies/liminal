import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

export type PuddleOptions = { material?: MaterialKey; height?: number };

/** Points round a puddle's edge, and round each drop beside it. */
const edgePoints = 30;
const dropPoints = 9;

/**
 * A blob of unit size whose edge wanders in and out, in waves of a few lengths round it, then bent to one
 * side: a shape as water finds it on a floor that is not quite level.
 */
const blob = (random: SeededRandom, points: number, wander: number): Vec2[] => {
    const waves = [2, 3, 4, 5, 7].map((count) => ({
        count,
        size: random.range(0, wander / count ** 0.7),
        phase: random.range(0, Math.PI * 2),
    }));
    const bend = random.range(-0.4, 0.4);
    return Array.from({ length: points }, (_, index): Vec2 => {
        const angle = (index / points) * Math.PI * 2;
        const reach = Math.max(
            0.3,
            waves.reduce((sum, { count, size, phase }) => sum + size * Math.cos(count * angle + phase), 1),
        );
        const [x, z] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
        // Bent along one axis alone, so the edge never crosses itself.
        return [x, z + bend * (x * x - 0.3)];
    });
};

/**
 * Water standing on the floor round `center`, about `radii` across in x and z: a blob whose edge wanders
 * in and out, bent, with a drop or two beside it. Its shape is drawn from where it lies, so drawing one
 * moves nothing else in the room.
 */
export const addPuddle = (
    context: ChunkContext,
    center: Vec2,
    radii: Vec2,
    { material = 'puddle', height = 0.006 }: PuddleOptions = {},
): void => {
    const { mesh } = context;
    const [x, , z] = mesh.toChunk([center[0], height, center[1]]);
    const { worldSeed, coordinates } = context.info;
    const random = new SeededRandom(
        hash(worldSeed, coordinates.x, coordinates.z, 'puddle', Math.round(x * 100), Math.round(z * 100)),
    );
    // A long puddle keeps to the way it was asked to run; a round one lies any way.
    const elongated = Math.max(radii[0], radii[1]) > Math.min(radii[0], radii[1]) * 1.3;
    const turn = elongated ? random.range(-0.3, 0.3) : random.range(0, Math.PI * 2);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const place = ([u, v]: Vec2, scale = 1): Vec2 => {
        const [rx, rz] = [u * radii[0] * scale, v * radii[1] * scale];
        return [center[0] + rx * cos - rz * sin, center[1] + rx * sin + rz * cos];
    };
    mesh.polygon(
        material,
        blob(random, edgePoints, 0.34).map((point) => place(point)),
        height,
    );
    for (let drop = random.integer(0, 3); drop > 0; drop--) {
        const angle = random.range(0, Math.PI * 2);
        const away = random.range(1.25, 1.6);
        const size = random.range(0.08, 0.2);
        const middle: Vec2 = [Math.cos(angle) * away, Math.sin(angle) * away];
        const outline = blob(random, dropPoints, 0.2).map(([u, v]) =>
            place([
                middle[0] + (u * size * Math.min(radii[0], radii[1])) / radii[0],
                middle[1] + (v * size * Math.min(radii[0], radii[1])) / radii[1],
            ]),
        );
        mesh.polygon(material, outline, height);
    }
};

/** How much of the floor a drift hides, from its middle out to its rim, as shares of the way there. */
const driftSlope: readonly { out: number; cover: number }[] = [
    { out: 0, cover: 1 },
    { out: 0.45, cover: 0.72 },
    { out: 1, cover: 0 },
];

/**
 * Loose ground lying on a level floor round `center`, about `radii` across: whole in its middle, thinning out into crumbs
 * and grains at its rim. Its shape is drawn from where it lies, as a puddle's is.
 */
export const addDrift = (
    context: ChunkContext,
    center: Vec2,
    radii: Vec2,
    material: MaterialKey,
    height: number,
): void => {
    const { worldSeed, coordinates } = context.info;
    const place = [Math.round(center[0] * 100), Math.round(center[1] * 100)];
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'drift', ...place));
    const edge = blob(random, dropPoints * 2, 0.3);
    const up: Vec3 = [0, 1, 0];
    const at = ([u, v]: Vec2, out: number): Vec3 => [
        center[0] + u * radii[0] * out,
        height,
        center[1] + v * radii[1] * out,
    ];
    for (const [index, point] of edge.entries()) {
        const next = edge[(index + 1) % edge.length];
        for (let ring = 1; ring < driftSlope.length; ring++) {
            const [near, far] = [driftSlope[ring - 1], driftSlope[ring]];
            context.mesh.laidQuad(
                material,
                [at(point, near.out), at(point, far.out), at(next, far.out), at(next, near.out)],
                [up, up, up, up],
                [near.cover, far.cover, far.cover, near.cover],
            );
        }
    }
};
