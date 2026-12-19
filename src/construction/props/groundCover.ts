import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** How far the foot of ground cover sinks into the ground, so it never floats where the ground slopes. */
const rootDepth = 0.04;

/** A mound of moss a unit across and a unit high, its foot upright so it can sink into a slope. */
const moundProfile: Vec2[] = [
    [1, 0],
    [0.85, 0.45],
    [0.45, 0.88],
    [0, 1],
];

/**
 * How a tuft spreads: `cards` of blades crossed at its middle, `width` across in metres. A low, wide tuft
 * of two cards is a stretch of sward, its blades as close as a lawn's.
 */
type TuftSpread = { cards?: number; width?: number };

/**
 * A tuft of grass at `position` on the ground, `height` tall: cards of blades crossed at its middle,
 * three unless its spread says otherwise, each showing its own stretch of the tuft's texture. Nothing stops
 * a body walking through it.
 */
export const addGrassTuft = (
    context: ChunkContext,
    random: SeededRandom,
    position: Vec2,
    height: number,
    material: Extract<MaterialKey, 'grassTuft' | 'dryTuft'>,
    { cards = 3, width = height * random.range(0.9, 1.4) }: TuftSpread = {},
): void => {
    const [x, z] = position;
    const ground = context.groundHeight(position) - rootDepth;
    const start = random.range(0, Math.PI);
    for (let card = 0; card < cards; card++) {
        const angle = start + (card * Math.PI) / cards + random.range(-0.2, 0.2);
        const [dx, dz] = [(Math.cos(angle) * width) / 2, (Math.sin(angle) * width) / 2];
        // Splayed: the tops lean out a little from the middle of the tuft.
        const [lx, lz] = [Math.sin(angle) * height * 0.12, -Math.cos(angle) * height * 0.12];
        const top = ground + height * random.range(0.85, 1.1);
        const u = random.range(0, 1);
        const span = (width / height) * 0.35;
        // Lit as if facing mostly up, so neither face of a card goes dark against the light.
        const normal: Vec3 = [Math.sin(angle) * 0.3, 0.95, -Math.cos(angle) * 0.3];
        context.mesh.quad(
            material,
            [
                [x - dx, ground, z - dz],
                [x + dx, ground, z + dz],
                [x + dx + lx, top, z + dz + lz],
                [x - dx + lx, top, z - dz + lz],
            ],
            normal,
            [
                [u, 0],
                [u + span, 0],
                [u + span, 1],
                [u, 1],
            ],
        );
    }
};

/**
 * A cushion of moss at `position`, `size` across: a few low mounds run together over the ground,
 * sunk at their feet where the ground slopes away under them.
 */
export const addMossCushion = (context: ChunkContext, random: SeededRandom, position: Vec2, size: number): void => {
    for (let mound = random.integer(1, 3); mound > 0; mound--) {
        const radius = size * random.range(0.25, 0.5);
        const centre: Vec2 = [
            position[0] + random.range(-0.5, 0.5) * size,
            position[1] + random.range(-0.5, 0.5) * size,
        ];
        const heights = [-1, 1].flatMap((sign) => [
            context.groundHeight([centre[0] + sign * radius, centre[1]]),
            context.groundHeight([centre[0], centre[1] + sign * radius]),
        ]);
        const foot = Math.min(...heights) - rootDepth;
        const rise = Math.max(...heights) - foot + radius * random.range(0.3, 0.55);
        context.mesh.shapedLathe('moss', [centre[0], foot, centre[1]], moundProfile, {
            scale: [radius, rise, radius * random.range(0.7, 1)],
            rotation: [0, random.range(0, Math.PI), 0],
            segments: 6,
        });
    }
};
