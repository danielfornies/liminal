import type { ChunkContext } from '../../construction/ChunkContext';
import { addRockPool, discKeepout, ragged } from '../../construction/elements/rock';
import { drawModelHouse, type ModelHouse } from '../../construction/props/modelHouse';
import { addSodaStraws } from '../../construction/props/rockProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { chamberAt, clearings, hollow, lightTheWay, passagesAlong, wetOf } from './cave';
import { layTrails } from './recipes';

/** How deep the lake is. */
const depth = 1.9;

const roofs: readonly MaterialKey[] = ['slate', 'terracotta', 'slate', 'fieldBrick'];

/** The church in the middle of them, its steeple as tall as the lake is deep and a little over. */
const church = ({ mesh }: ChunkContext): void => {
    drawModelHouse(mesh, [0, 0, 0], {
        wide: 0.52,
        deep: 0.26,
        eaves: 0.5,
        ridge: 0.92,
        walls: 'concrete',
        roof: 'slate',
        door: 'plankOld',
        lit: true,
    });
    mesh.box('concrete', [-0.72, 0, -0.17], [-0.38, 1.25, 0.17], ['bottom']);
    for (const face of [-1, 1]) mesh.box('lampWindow', [-0.6, 0.9, face * 0.165], [-0.5, 1.12, face * 0.176]);
    for (const face of [-1, 1])
        mesh.box('lampWindow', [-0.55 + face * 0.165, 0.9, -0.05], [-0.55 + face * 0.176, 1.12, 0.05]);
    mesh.cylinder('slate', [-0.55, 0], 0.25, [1.25, depth + 0.22], { topRadius: 0.004, segments: 4 });
};

/** The houses on the bed of the lake, in two crooked rows down a lane to the church, and lamps along it. */
const village = (context: ChunkContext, centre: Vec2, heading: number): void => {
    const { mesh, random } = context;
    const at = (along: number, across: number): Vec2 => [
        centre[0] + Math.cos(heading) * along - Math.sin(heading) * across,
        centre[1] + Math.sin(heading) * along + Math.cos(heading) * across,
    ];
    mesh.withFrame({ position: at(1.5, 0), turns: 0, pose: { yaw: -heading } }, () => church(context), -depth);
    for (let row = 0; row < 7; row++)
        for (const side of [-1, 1])
            for (const back of [0, 1]) {
                const along = -2.9 + row * 0.82 + random.range(-0.12, 0.12);
                const across = side * (0.62 + back * 0.95 + random.range(0, 0.16) + (row > 4 ? 0.35 : 0));
                if ((along / 3.5) ** 2 + (across / 2.6) ** 2 > 0.92 || random.chance(back ? 0.3 : 0.06)) continue;

                const eaves = random.range(0.34, 0.52);
                const house: ModelHouse = {
                    wide: random.range(0.25, 0.36),
                    deep: random.range(0.19, 0.25),
                    eaves,
                    ridge: eaves + random.range(0.22, 0.34),
                    walls: random.pick(['heavenWhite', 'bleachedWood', 'concrete'] as const),
                    roof: random.pick(roofs),
                    door: 'plankOld',
                    lit: random.chance(0.72),
                };
                const pose = { yaw: -heading + (side > 0 ? 0 : Math.PI) + random.range(-0.2, 0.2) };
                mesh.withFrame(
                    { position: at(along, across), turns: 0, pose },
                    () => drawModelHouse(mesh, [0, 0, 0], house),
                    -depth,
                );
            }
    for (let lamp = 0; lamp < 5; lamp++) {
        const [x, z] = at(-2.8 + lamp * 0.95, lamp % 2 ? 0.16 : -0.16);
        mesh.tube('metalDark', [x, -depth, z], [x, -depth + 0.42, z], 0.008, 4);
        mesh.sphere('lampWindow', [x, -depth + 0.44, z], 0.03, 6);
    }
};

/**
 * A lake in a cave with a village on the bed of it, no bigger than a model and all its windows lit. The point of its
 * steeple comes a hand's breadth out of the water, which is all there is to see of it until you stand at the edge.
 */
const drownedVillage: Archetype = {
    zone: 'cave',
    label: 'Village under the lake',
    weight: 1.7,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size, mesh, placement } = context;
        const roof = random.range(6.5, 8);
        context.raiseCeiling(roof + 1.2);
        const centre: Vec2 = [size / 2 + random.range(-0.4, 0.4), size / 2 + random.range(-0.4, 0.4)];
        const heading = random.range(0, Math.PI * 2);
        const outline = ragged(context, centre, [4.4, 3.9], { turn: heading, rough: 0.035, corners: 36 });
        // Round the lake on every side, so a way leads from each mouth to each other along the shore.
        const trails = layTrails(context, centre, 0.9);
        addRockPool(context, outline, { depth, rim: wetOf(context), water: 'coldWater', bed: 'caveSand' });
        mesh.withoutRefinement(() => village(context, centre, heading));
        const cave = hollow(context, [
            chamberAt(context, centre, roof, 0.9),
            ...passagesAlong(trails, 1.3, 3.6),
            ...clearings([discKeepout(centre, 6.1)], 3),
        ]);
        for (let straws = random.integer(4, 6); straws > 0; straws--) {
            const at: Vec2 = [random.range(3, size - 3), random.range(3, size - 3)];
            const top = cave.roofAt(at);
            if (top !== undefined) addSodaStraws(context, at, top + 0.1, random.integer(6, 12));
        }
        context.addLight([centre[0], 1.5, centre[1]], { color: 0xffc070, candela: 14, behavior: steadyLight });
        context.addSight(centre, 3, 'wondrous');
        placement.reserve(rectAround(centre, 4.6));
        lightTheWay(context, cave, { trails, hub: centre, floods: 0, stones: random.integer(2, 3) });
    },
};

export const drownedVillageArchetypes = { drownedVillage } satisfies Record<string, Archetype>;
