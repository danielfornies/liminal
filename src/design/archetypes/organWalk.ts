import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { layTrails, type Trail, turnsToward } from './recipes';

const forest = { gap: 0.94, lowest: 2.6, tallest: 19 };

/** One pipe standing on its foot: a cone, the dark slot of its mouth with a lip over and under it, and its length. */
const pipe = (context: ChunkContext, position: Vec2, height: number, metal: MaterialKey, facing: number): void => {
    const { mesh } = context;
    const radius = 0.075 + height * 0.0165;
    const foot = 0.35 + radius * 1.5;
    mesh.cylinder(metal, position, 0.05, [0, foot], { segments: 14, topRadius: radius, capped: false });
    mesh.cylinder(metal, position, radius, [foot, height], { segments: 14, capped: false });
    mesh.disc('inkBlack', position, [0, radius], height - 0.05);
    const yaw = Math.PI / 2 - facing;
    mesh.withFrame({ position: polar(position, facing, radius - 0.01), turns: 0, pose: { yaw } }, () => {
        const wide = radius * 0.72;
        mesh.box('inkBlack', [-wide, foot + 0.02, 0], [wide, foot + 0.05 + radius * 0.55, 0.014], ['n']);
        mesh.box(
            'spireGold',
            [-wide, foot + 0.05 + radius * 0.55, 0],
            [wide, foot + 0.09 + radius * 0.55, 0.03],
            ['n'],
        );
        mesh.box('spireGold', [-wide, foot - 0.02, 0], [wide, foot + 0.02, 0.03], ['n']);
    });
    context.addCircleCollider(position, radius + 0.03);
};

const awayFrom = (trails: readonly Trail[], [x, z]: Vec2): number =>
    Math.min(9, ...trails.flatMap(({ points }) => points.map((point) => Math.hypot(point[0] - x, point[1] - z))));

/** The pipes, standing everywhere the ways are not, low beside them and taller the further in. */
const plantPipes = (context: ChunkContext, hub: Vec2, trails: readonly Trail[]): void => {
    const { random, size, placement } = context;
    const metals: readonly MaterialKey[] = ['pewter', 'pewter', 'pewter', 'copper', 'spireGold'];
    for (let row = 0; row * forest.gap < size - 1.2; row++)
        for (let column = 0; column * forest.gap < size - 1.2; column++) {
            const position: Vec2 = [
                0.75 + (column + (row % 2) / 2) * forest.gap + random.range(-0.1, 0.1),
                0.75 + row * forest.gap + random.range(-0.1, 0.1),
            ];
            if (position[0] > size - 0.6) continue;

            const depth = Math.min(
                awayFrom(trails, position) - 1.15,
                Math.hypot(position[0] - hub[0], position[1] - hub[1]) - 2.5,
            );
            if (depth < 0) continue;

            const height = Math.min(forest.tallest, forest.lowest + depth * 4.4 + random.range(-0.4, 1.4));
            const radius = 0.075 + height * 0.0165;
            if (!placement.claim(rectAround(position, radius), { borderMargin: 0.2 })) continue;

            const facing = Math.atan2(hub[1] - position[1], hub[0] - position[0]);
            pipe(context, position, height, random.pick(metals), facing);
        }
};

/** The console: four rows of keys stepped one over another between ranks of stops, candles on it, its bench drawn up. */
const keysAndBench = (context: ChunkContext, hub: Vec2, facing: Vec2): void => {
    const { mesh, random } = context;
    const position: Vec2 = [hub[0] + facing[0] * -1.05, hub[1] + facing[1] * -1.05];
    context.withFrame({ position, turns: turnsToward(facing) }, () => {
        mesh.box('pewOak', [-1.05, 0, -0.5], [1.05, 0.78, 0.05], ['bottom']);
        for (const x of [-1.05, 0.72]) mesh.box('pewOak', [x, 0.78, -0.5], [x + 0.33, 1.5, 0.1]);
        mesh.box('pewOak', [-0.72, 0.78, -0.5], [0.72, 1.75, -0.32]);
        for (let manual = 0; manual < 4; manual++) {
            const [y, z] = [0.8 + manual * 0.1, 0.22 - manual * 0.13];
            mesh.box('pewOak', [-0.72, y - 0.05, z - 0.2], [0.72, y, z]);
            mesh.box('ivory', [-0.7, y, z - 0.15], [0.7, y + 0.02, z]);
            for (let key = 0; key < 34; key++)
                if (![2, 6].includes(key % 7))
                    mesh.box(
                        'ebony',
                        [-0.68 + key * 0.0412, y + 0.02, z - 0.15],
                        [-0.66 + key * 0.0412, y + 0.032, z - 0.05],
                        ['bottom'],
                    );
        }
        for (const side of [-1, 1])
            for (let stop = 0; stop < 12; stop++)
                mesh.cylinder(
                    'ivory',
                    [side * (0.8 + (stop % 3) * 0.08), 0.12],
                    0.022,
                    [0.9 + Math.floor(stop / 3) * 0.13, 0.94 + Math.floor(stop / 3) * 0.13],
                    { segments: 8 },
                );
        for (const x of [-0.9, 0.9]) {
            const tall = random.range(0.14, 0.26);
            mesh.cylinder('candleWax', [x, -0.2], 0.035, [1.5, 1.5 + tall], { segments: 8 });
            mesh.flame('candleFlame', [x, 1.51 + tall, -0.2], 0.1, 8);
        }
        mesh.box('pewOak', [-0.6, 0.48, 0.52], [0.6, 0.54, 0.86]);
        for (const x of [-0.55, 0.47]) mesh.box('pewOak', [x, 0, 0.55], [x + 0.08, 0.48, 0.83]);
        context.addBoxCollider({ x0: -1.05, z0: -0.5, x1: 1.05, z1: 0.1 });
        context.addLight([0, 2.1, 0.5], { color: 0xffbf78, candela: 12, behavior: { kind: 'fire' } });
    });
};

/**
 * The inside of an organ nobody has finished building: pipes stand on the floor of a church as thick as a wood, waist
 * high beside the paths and up into the vault behind, and in the clearing in the middle are the keys, candles lit.
 */
const organWalk: Archetype = {
    zone: 'cathedral',
    label: 'Among the pipes',
    weight: 1.3,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size, placement } = context;
        context.raiseCeiling(21);
        const hub: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        const trails = layTrails(context, hub, 0.95);
        placement.reserve(rectAround(hub, 2.2));
        context.mesh.withoutRefinement(() => plantPipes(context, hub, trails));
        keysAndBench(
            context,
            hub,
            random.pick<Vec2>([
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1],
            ]),
        );
        context.addLight([hub[0], 13, hub[1]], { color: 0xcfe0ff, candela: 60, behavior: steadyLight, fill: true });
        context.addSight(hub, 1.6, 'wondrous');
    },
};

export const organWalkArchetypes = { organWalk } satisfies Record<string, Archetype>;
