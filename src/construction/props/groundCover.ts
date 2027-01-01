import type { MaterialKey } from '../../materials/materialCatalog';
import { bladeTones, tuftClumps } from '../../materials/textures/wildTextures';
import { polar } from '../../shared/geometry';
import type { SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { placementOn } from '../elements/wallFace';
import type { StainRun } from '../elements/wallWorks';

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
 * How a tuft spreads: `cards` of blades crossed at its middle, `width` across at their tops in metres. A
 * low tuft of two cards is a wisp of sward. `raised` is how far over the ground it roots, as on a bank.
 */
type TuftSpread = { cards?: number; width?: number; raised?: number };

/**
 * A tuft of grass at `position` on the ground, `height` tall: cards crossed about its middle, three unless
 * its spread says otherwise, each showing one clump of the texture's blades, or flowering stems, fanning up
 * from a tight root. Nothing stops a body walking through it.
 */
export const addGrassTuft = (
    context: ChunkContext,
    random: SeededRandom,
    position: Vec2,
    height: number,
    material: Extract<MaterialKey, `${string}Tuft` | 'windGrass'>,
    { cards = 3, width = height * random.range(0.95, 1.35), raised = 0 }: TuftSpread = {},
): void => {
    const ground = context.groundHeight(position) + raised - rootDepth;
    const start = random.range(0, Math.PI);
    for (let card = 0; card < cards; card++) {
        const angle = start + (card * Math.PI) / cards + random.range(-0.25, 0.25);
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        // Each card a little off the middle, so the tuft is never a perfect star from above.
        const [x, z] = [
            position[0] + random.range(-0.12, 0.12) * width,
            position[1] + random.range(-0.12, 0.12) * width,
        ];
        const [dx, dz] = [(c * width) / 2, (s * width) / 2];
        // Splayed: the tops lean out to one side or the other of the middle of the tuft.
        const lean = random.pick([-1, 1]) * height * random.range(0.05, 0.18);
        const [lx, lz] = [s * lean, -c * lean];
        const top = ground + height * random.range(0.85, 1.1);
        const clump = random.integer(0, tuftClumps - 1);
        const [u0, u1] = random.chance(0.5) ? [clump, clump + 1] : [clump + 1, clump];
        // Lit as if facing mostly up, so neither face of a card goes dark against the light.
        const normal: Vec3 = [s * 0.3, 0.95, -c * 0.3];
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
                [u0 / tuftClumps, 0],
                [u1 / tuftClumps, 0],
                [u1 / tuftClumps, 1],
                [u0 / tuftClumps, 1],
            ],
        );
    }
};

/** How many blades a tuft of long grass has, how wide each is at its root for its height, and how far its tip leans out. */
const bladed = { count: [6, 9], breadth: 0.07, lean: [0.12, 0.6] } as const;

/**
 * A tuft of long grass at `position`, `height` tall, green or gone to straw, cut blade by blade: each one solid sliver out of a
 * tight root, leaning out. Nothing stops a body walking through it.
 */
export const addBladeTuft = (
    context: ChunkContext,
    random: SeededRandom,
    position: Vec2,
    height: number,
    isStraw: boolean,
    raised = 0,
): void => {
    const ground = context.groundHeight(position) + raised - rootDepth;
    const strips: Vec2 = isStraw ? [bladeTones.green, bladeTones.all - 1] : [0, bladeTones.green - 1];
    for (let blade = random.integer(...bladed.count); blade > 0; blade--) {
        const angle = random.range(0, Math.PI * 2);
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        const tall = height * random.range(0.55, 1.05);
        const lean = tall * random.range(...bladed.lean);
        const root = random.range(0.02, 0.16) * height;
        const half = tall * bladed.breadth * random.range(0.7, 1.2) * 0.5;
        const at = (out: number, across: number, y: number): Vec3 => [
            position[0] + c * (root + out) - s * across,
            ground + y,
            position[1] + s * (root + out) + c * across,
        ];
        const u = (random.integer(...strips) + 0.5) / bladeTones.all;
        context.mesh.triangle(
            'grassBlade',
            [at(0, -half, 0), at(0, half, 0), at(lean, 0, tall)],
            [c * 0.3, 0.95, s * 0.3],
            [
                [u, 0],
                [u, 0],
                [u, 1],
            ],
        );
    }
};

/**
 * A cushion of moss at `position`, `size` across: a few low mounds run together over the ground,
 * sunk at their feet where the ground slopes away under them.
 */
export const addMossCushion = (context: ChunkContext, random: SeededRandom, position: Vec2, size: number): void =>
    context.mesh.withoutRefinement(() => {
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
        drawMossBuds(context, position, size);
    });

/** A few small round buds of moss at the edge of a cushion, as it creeps over the ground. */
const drawMossBuds = (context: ChunkContext, position: Vec2, size: number): void =>
    context.withDetail(
        `mossBuds:${position[0].toFixed(2)}:${position[1].toFixed(2)}`,
        () => {
            const { random } = context;
            for (let bud = random.integer(2, 4); bud > 0; bud--) {
                const angle = random.range(0, Math.PI * 2);
                const reach = size * random.range(0.5, 0.8);
                const at = polar(position, angle, reach);
                const radius = size * random.range(0.05, 0.1);
                context.mesh.shapedLathe('moss', [at[0], context.groundHeight(at) - rootDepth, at[1]], moundProfile, {
                    scale: [radius, radius * random.range(0.6, 0.9), radius],
                    segments: 5,
                });
            }
        },
        true,
    );

/** One seedling in the frame of a wall, rooted at `x` and `y`: a thin stem bent up to the light, a few leaves, a flower on some. */
const drawSeedling = (context: ChunkContext, random: SeededRandom, [x, y]: Vec2): void => {
    const { mesh } = context;
    const tall = random.range(0.06, 0.16);
    const [aside, out] = [random.range(-0.35, 0.35) * tall, random.range(0.35, 0.6) * tall];
    const foot: Vec3 = [x, y, 0];
    const elbow: Vec3 = [x + aside * 0.4, y + tall * 0.3, out * 0.8];
    const tip: Vec3 = [x + aside, y + tall, out];
    mesh.tube('leaf', foot, elbow, 0.0022, 3);
    mesh.tube('leaf', elbow, tip, 0.0018, 3);
    const long = tall * random.range(0.3, 0.42);
    for (const [sense, share] of [
        [-1, 0.55],
        [1, 0.75],
        [-1, 1],
        [1, 1],
    ]) {
        const [bx, by, bz]: Vec3 = [x + aside * share, y + tall * share, out * share + (1 - share) * out * 0.4];
        mesh.quad(
            'leaf',
            [
                [bx, by, bz],
                [bx + sense * long * 0.5, by + long * 0.2, bz + long * 0.32],
                [bx + sense * long, by + long * 0.3, bz + long * 0.1],
                [bx + sense * long * 0.5, by + long * 0.2, bz - long * 0.2],
            ],
            [0, 1, 0.3],
        );
    }
    if (random.chance(0.3)) mesh.sphere('petalPale', [tip[0], tip[1] + 0.004, tip[2]], random.range(0.007, 0.012), 4);
};

/** How many clumps of seedlings come up along a line in one room, near enough: along a longer one they stand further apart. */
const mostClumps = 26;

/** Seedlings come up in small clumps along a line `level` metres up the walls, wherever `runs` says the line lies. */
export const addWallSeedlings = (
    context: ChunkContext,
    random: SeededRandom,
    runs: readonly StainRun[],
    level: number,
): void => {
    const length = runs.reduce((sum, { along: [from, to] }) => sum + to - from, 0);
    const apart = Math.max(2.85, length / mostClumps);
    for (const { face, along } of runs) {
        const [from, to] = [Math.max(along[0], face.straight[0]) + 0.1, Math.min(along[1], face.straight[1]) - 0.1];
        for (let at = from + random.range(0, apart / 2); at < to; at += apart * random.range(0.42, 1.58))
            context.mesh.withFrame(placementOn(face, at), () => {
                for (let left = random.integer(2, 5); left > 0; left--)
                    drawSeedling(context, random, [random.range(-0.09, 0.09), level + random.range(-0.012, 0.008)]);
            });
    }
};
