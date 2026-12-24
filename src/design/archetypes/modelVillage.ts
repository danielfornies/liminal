import type { ChunkContext } from '../../construction/ChunkContext';
import { distanceToPath } from '../../construction/elements/caveHollow';
import { addPaling } from '../../construction/props/backGardenProps';
import { drawModelHouse, type ModelHouse } from '../../construction/props/modelHouse';
import { addLotChair } from '../../construction/props/outdoorProps';
import type { SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { gatesOf, waysTo } from './countryKit';
import { anyWay, axisFrame, preferredAxis } from './recipes';

/** How far apart the plots of the village lie, and how far from the middle of a way its houses keep. */
const [plot, verge] = [1.32, 1.05];

const houseIn = (random: SeededRandom): ModelHouse => {
    const eaves = random.range(0.34, 0.5) * (random.chance(0.15) ? 1.6 : 1);
    return {
        wide: random.range(0.24, 0.38),
        deep: random.range(0.19, 0.27),
        eaves,
        ridge: eaves + random.range(0.2, 0.34),
        walls: random.pick(['heavenWhite', 'heavenWhite', 'fieldStone'] as const),
        roof: random.pick(['terracotta', 'terracotta', 'slate'] as const),
        door: random.pick(['doorBlue', 'doorFrame'] as const),
        lit: random.chance(0.72),
    };
};

/** The village church, its spire level with your eyes and its windows lit. */
const drawChurch = ({ mesh }: ChunkContext): void => {
    drawModelHouse(mesh, [0.35, 0, 0], {
        wide: 0.62,
        deep: 0.3,
        eaves: 0.62,
        ridge: 1.05,
        walls: 'fieldStone',
        roof: 'slate',
        door: 'doorFrame',
        lit: true,
    });
    mesh.box('fieldStone', [-0.6, 0, -0.22], [-0.16, 1.15, 0.22], ['bottom']);
    mesh.taperedTube('slate', [-0.38, 1.13, 0], [-0.38, 1.95, 0], [0.32, 0.004], 4);
    for (const side of [-1, 1])
        mesh.box('lampWindow', [-0.44, 0.8, side * 0.215 - 0.008], [-0.32, 1, side * 0.215 + 0.008]);
};

/** A row of model street lamps, each a grain of light, along `way`. */
const lightWay = ({ mesh }: ChunkContext, way: readonly Vec2[]): void => {
    for (let index = 0; index + 1 < way.length; index++) {
        const [from, to] = [way[index], way[index + 1]];
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        if (length < 0.1) continue;

        const [ux, uz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
        for (let at = 0.5; at < length; at += 1.25) {
            const [x, z] = [from[0] + ux * at - uz * 0.72, from[1] + uz * at + ux * 0.72];
            mesh.tube('doorFrame', [x, 0, z], [x, 0.42, z], 0.009, 4);
            mesh.sphere('lampWindow', [x, 0.44, z], 0.028, 6);
        }
    }
};

/**
 * A back garden given over to a model village: streets of houses that come up to your knee, their lamps lit, round a church
 * as tall as you are. The path is a road down there. Whoever built it has left their chair in the square.
 */
const modelVillage: Archetype = {
    zone: 'backyards',
    label: 'Model village',
    weight: 1.6,
    holdsOddities: false,
    build: (context) => {
        const { random, size, mesh, placement } = context;
        context.flatten({ x0: 0.8, z0: 0.8, x1: size - 0.8, z1: size - 0.8 });
        const hub: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        const ways = waysTo(context, hub, 2.2);
        const clearOf = (at: Vec2) =>
            Math.min(
                Math.hypot(at[0] - hub[0], at[1] - hub[1]) - 0.9,
                ...ways.map((way) => distanceToPath(way, ...at)),
            );
        const frame = axisFrame(preferredAxis(context));
        const church = [0, 1, 2, 3, 4, 5, 6, 7]
            .map((step): Vec2 => {
                const angle = (step / 8) * Math.PI * 2;
                return [hub[0] + Math.cos(angle) * 2.9, hub[1] + Math.sin(angle) * 2.9];
            })
            .sort((a, b) => clearOf(b) - clearOf(a))[0];
        if (placement.claim(rectAround(church, 1), { borderMargin: 0.3 }))
            context.withFrame({ position: church, turns: random.integer(0, 3) as 0 | 1 | 2 | 3 }, () => {
                drawChurch(context);
                context.addBoxCollider({ x0: -0.62, z0: -0.34, x1: 1, z1: 0.34 });
            });
        for (let row = 1.5; row < size - 1.2; row += plot)
            for (let along = 1.4; along < size - 1.2; along += plot) {
                const at = frame.point(along + random.range(-0.1, 0.1), row + random.range(-0.08, 0.08));
                const clear = clearOf(at);
                if (clear < verge || !placement.isFree(rectAround(at, 0.42), { borderMargin: 0.4 })) continue;

                if (random.chance(0.14)) {
                    // A green, and a tree on it the size of a cabbage.
                    mesh.taperedTube('doorFrame', [at[0], 0, at[1]], [at[0], 0.24, at[1]], [0.03, 0.02], 5);
                    mesh.sphere('yewHedge', [at[0], 0.36, at[1]], random.range(0.15, 0.24), 9);
                    continue;
                }
                context.withFrame({ position: at, turns: random.chance(0.5) ? 0 : 1 }, () => {
                    drawModelHouse(mesh, [0, 0, 0], houseIn(random));
                    context.addBoxCollider({ x0: -0.36, z0: -0.28, x1: 0.36, z1: 0.28 });
                });
            }
        for (const way of ways) lightWay(context, way);
        addLotChair(context, anyWay(random, [hub[0] + 0.5, hub[1] + 0.4]));
        const fence = frame.point(0, 0.7);
        // Left open wherever a way comes in through that side.
        const gaps = gatesOf(context)
            .filter(({ side }) => side === (frame.axis === 'x' ? 'n' : 'w'))
            .map(({ at }): Vec2 => {
                const along = frame.axis === 'x' ? at[0] : at[1];
                return [Math.max(0.1, along - 0.6 - 1.3), Math.min(size - 1.3, along - 0.6 + 1.3)];
            });
        if (frame.axis === 'x') addPaling(context, [0.6, fence[1]], [size - 0.6, fence[1]], gaps);
        else addPaling(context, [fence[0], 0.6], [fence[0], size - 0.6], gaps);
        context.addSight(hub, 2.6, 'wondrous');
    },
};

export const modelVillageArchetypes = { modelVillage } satisfies Record<string, Archetype>;
