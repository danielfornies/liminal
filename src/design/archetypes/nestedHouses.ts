import type { ChunkContext } from '../../construction/ChunkContext';
import { addLeafClump } from '../../construction/elements/nature';
import { addFernClump, addTreeFern } from '../../construction/props/gardenProps';
import { rectAround } from '../../shared/rect';
import { onCircle } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { plantThickly } from './gardenKit';

/** The glasshouses, the largest first: half its width, how high its walls are, how high its ridge, and which side its door is on. */
const houses = [
    { half: 6.1, eaves: 3.9, ridge: 6.7 },
    { half: 4.35, eaves: 3.2, ridge: 5.1 },
    { half: 2.75, eaves: 2.6, ridge: 3.8 },
    { half: 1.3, eaves: 2.2, ridge: 2.85 },
] as const;

/** A doorway's half width and how high it is, and how high the brick runs that the glass stands on. */
const [doorHalf, doorHigh, plinth] = [0.62, 2.1, 0.42];

/** A point `along` a wall of a house `half` wide, on its `side` (each a quarter turn on from the last), at height `y`. */
const onWall = (side: number, half: number, along: number, y: number): Vec3 => {
    const [c, s] = [Math.round(Math.cos((side * Math.PI) / 2)), Math.round(Math.sin((side * Math.PI) / 2))];
    return [c * half - s * along, y, s * half + c * along];
};

/** One glasshouse about the origin, in white iron on a foot of brick, its door on side `door`; `thin` scales its bars. */
const glasshouse = (context: ChunkContext, index: number, door: number, glazed: boolean): void => {
    const { mesh } = context;
    const { half, eaves, ridge } = houses[index];
    const bar = (from: Vec3, to: Vec3, radius: number): void => mesh.tube('clownWhite', from, to, radius, 4);
    for (let side = 0; side < 4; side++) {
        const isDoor = side === door % 4;
        const bays = Math.max(2, Math.round((half * 2) / 0.8));
        for (let post = 0; post < bays; post++) {
            const along = -half + (post / bays) * half * 2;
            const inDoor = isDoor && Math.abs(along) < doorHalf + 0.12;
            bar(
                onWall(side, half, along, inDoor ? doorHigh : plinth),
                onWall(side, half, along, eaves),
                post ? 0.02 : 0.05,
            );
        }
        for (const y of [eaves, doorHigh])
            bar(onWall(side, half, -half, y), onWall(side, half, half, y), y === eaves ? 0.05 : 0.025);
        const stretches: Vec2[] = isDoor
            ? [
                  [-half, -doorHalf],
                  [doorHalf, half],
              ]
            : [[-half, half]];
        for (const [from, to] of stretches) {
            const [a, b] = [onWall(side, half + 0.07, from, 0), onWall(side, half - 0.07, to, plinth)];
            mesh.box(
                'terracotta',
                [Math.min(a[0], b[0]), 0, Math.min(a[2], b[2])],
                [Math.max(a[0], b[0]), plinth, Math.max(a[2], b[2])],
                ['bottom'],
            );
            if (!context.mesh.isInFrame || context.mesh.frameScale === 1) {
                const [p, q] = [onWall(side, half, from, 0), onWall(side, half, to, 0)];
                context.addSegmentCollider([p[0], p[2]], [q[0], q[2]], 0.08);
            }
        }
        if (isDoor)
            for (const jamb of [-doorHalf, doorHalf])
                bar(onWall(side, half, jamb, 0), onWall(side, half, jamb, doorHigh), 0.04);
        // The roof goes up from every wall to a point, with a finial on it.
        const rafters = Math.max(2, Math.round(half * 1.2));
        for (let rafter = 0; rafter < rafters; rafter++) {
            const along = -half + (rafter / rafters) * half * 2;
            const share = 1 - Math.abs(along) / half;
            const foot = onWall(side, half, along, eaves);
            const head = onWall(side, half * (1 - share), along, eaves + (ridge - eaves) * share);
            bar(foot, rafter ? head : [0, ridge, 0], rafter ? 0.02 : 0.045);
        }
        for (const share of [0.33, 0.66]) {
            const inner = half * (1 - share);
            const y = eaves + (ridge - eaves) * share;
            bar(onWall(side, inner, -inner, y), onWall(side, inner, inner, y), 0.02);
        }
        if (glazed) {
            const [a, b] = [onWall(side, half, -half, eaves), onWall(side, half, half, eaves)];
            mesh.triangle('glass', [a, b, [0, ridge, 0]], onWall(side, 0.6, 0, 0.8));
        }
    }
    mesh.taperedTube('clownWhite', [0, ridge, 0], [0, ridge + half * 0.16, 0], [half * 0.02, 0.004], 6);
};

/** What has been let grow up the bars: ivy climbing a post here and there, and more of it the further in you go. */
const ivy = (context: ChunkContext): void => {
    const { random } = context;
    for (const [index, { half, eaves }] of houses.entries())
        for (let plant = 0; plant < 3; plant++) {
            const [side, along] = [random.integer(0, 3), random.pick([-1, 1]) * random.range(0.72, 0.98) * half];
            const climbed = random.range(0.4, 1) * eaves;
            for (let y = plinth + 0.15; y < climbed; y += 0.62) {
                const at = onWall(side, half, along + random.range(-0.1, 0.1), y);
                const wide = 0.4 - index * 0.05 - (y / eaves) * 0.12;
                addLeafClump(context, 'leaf', at, { radii: [wide, 0.42, wide] });
            }
        }
};

/** A table in the smallest house, and on it a glasshouse as big as a hat, with another inside it, and another. */
const heart = (context: ChunkContext, doors: readonly number[]): void => {
    const { mesh } = context;
    mesh.cylinder('clownWhite', [0, 0], 0.5, [0.74, 0.78], { segments: 24 });
    mesh.tube('clownWhite', [0, 0.1, 0], [0, 0.74, 0], 0.035, 8);
    for (let foot = 0; foot < 3; foot++) {
        const angle = (foot / 3) * Math.PI * 2;
        mesh.tube('clownWhite', [0, 0.2, 0], onCircle(angle, 0.34, 0), 0.022, 5);
    }
    context.addCircleCollider([0, 0], 0.5, { top: 0.78 });
    mesh.withFrame(
        { position: [0, 0], turns: 0, pose: { scale: 0.062 } },
        () => {
            for (const [index] of houses.entries()) glasshouse(context, index, doors[index], false);
            mesh.sphere('lampWindow', [0, 1.1, 0], 0.75, 10);
        },
        0.78,
    );
    context.addLight([0, 1.35, 0], { color: 0xffd9a0, candela: 4, behavior: steadyLight });
};

/**
 * A glasshouse with a glasshouse in it, and one in that, and one in that, their doors never on the same side, so you walk
 * round each to find the way into the next. On a table in the last there is a model of the whole of it, with its lamp lit.
 */
export const nestedHouses: Archetype = {
    zone: 'winterGarden',
    label: 'A glasshouse in a glasshouse',
    weight: 1.7,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random, mesh, placement } = context;
        const centre: Vec2 = [size / 2, size / 2];
        placement.reserve(rectAround(centre, houses[0].half + 0.1));
        const first = random.integer(0, 3);
        const doors = houses.map((_, index) => first + index * 2 + (index > 1 ? 1 : 0));
        mesh.withoutRefinement(() =>
            context.withFrame({ position: centre, turns: 0, decay: 'whole' }, () => {
                for (const [index] of houses.entries()) glasshouse(context, index, doors[index], index === 3);
                ivy(context);
                heart(context, doors);
            }),
        );
        // The oldest planting stands outside the lot of them: a tree fern in each corner, and the way round left clear.
        for (const x of [0.85, size - 0.85])
            for (const z of [0.85, size - 0.85])
                if (placement.claim(rectAround([x, z], 0.4), { ignoreOpenEdges: true }))
                    addTreeFern(context, { position: [x, z], turns: 0 }, random.range(2.2, 3.4));
        plantThickly(context, [
            {
                attempts: 700,
                radius: 0.18,
                soft: true,
                grow: (at) => addFernClump(context, at, random.range(0.45, 0.9)),
            },
        ]);
        context.addSight(centre, 1.6, 'wondrous');
    },
};
