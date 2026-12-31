import type { Vec2, Vec3 } from '../../types/geometry';
import { fireLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { claddingOf, drawPlantFace, drawStack, type PlantSite, spires } from '../elements/plantFacades';

/** How wide a mountain of plant is across its foot, and the way that goes through it: its width and its height. */
export const plantMountain = { across: 11.4, way: { half: 1.35, height: 3.7 } } as const;

/** A step of the mountain: how far its faces stand from its middle, and from where to where it climbs. */
type Step = { half: number; heights: Vec2 };

/** The furnaces either side of the way through, their doors ajar, and the pipes along its roof. */
const drawWay = (context: ChunkContext, foot: Step): void => {
    const { mesh, random } = context;
    const { half: wide, height } = plantMountain.way;
    const deep = foot.half;
    for (const side of [-1, 1] as const) {
        for (let pipe = 0; pipe < 3; pipe++) {
            const [x, y] = [side * (wide - 0.12 - pipe * 0.27), height - 0.16 - (pipe % 2) * 0.1];
            mesh.tube(
                random.pick(['rustBright', 'rustDeep', 'machineGreen'] as const),
                [x, y, -deep],
                [x, y, deep],
                0.1,
                6,
            );
        }
        for (let rib = -deep + 0.4; rib < deep; rib += 1.9)
            mesh.box(
                'sootyIron',
                [side * wide - 0.1, 0, rib],
                [side * wide + 0.1, height, rib + 0.22],
                ['top', 'bottom'],
            );
    }
    for (const [side, z] of [
        [-1, random.range(-3.4, -1)],
        [1, random.range(1, 3.4)],
    ] as const) {
        const face = side * (wide - 0.02);
        const behavior = fireLight;
        addGlow(
            context,
            'furnaceMouth',
            { behavior, lightPosition: [side * (wide - 0.6), 1.3, z], candela: 34 },
            (slot) => mesh.tube(slot, [face, 1.25, z], [face - side * 0.05, 1.25, z], 0.62, 12, true),
        );
        mesh.tube(
            'sootyIron',
            [face - side * 0.03, 1.25, z + 0.2],
            [face - side * 0.12, 1.25, z + 0.24],
            0.58,
            12,
            true,
        );
        mesh.box(
            'greasyIron',
            [Math.min(face, face - side * 0.2), 0, z - 0.7],
            [Math.max(face, face - side * 0.2), 0.5, z + 0.7],
        );
    }
};

/** Plant on every face of every step, over the mouths of the way at its foot, and a chimney on each corner and the top. */
const dressSteps = (site: PlantSite, steps: readonly Step[]): void => {
    const { mesh, random } = site;
    const { height } = plantMountain.way;
    for (const { half, heights } of steps)
        for (const turns of [0, 1, 2, 3] as const) {
            const out: Vec2 = [
                [0, half],
                [half, 0],
                [0, -half],
                [-half, 0],
            ][turns] as Vec2;
            const low = heights[0] === 0 && turns % 2 === 0 ? height + 0.35 : Math.max(heights[0], 0.05);
            mesh.withFrame({ position: out, turns }, () => drawPlantFace(site, [-half, half], [low, heights[1]], 0.75));
        }
    const [, , upper, top] = steps;
    const lean = random.pick([-1, 1]);
    drawStack(site, [0, 0], top.heights[1], random.range(...spires.nave) - top.heights[1], false, 1.05);
    for (const [x, z] of [
        [-1, -1],
        [1, lean],
    ])
        drawStack(site, [x * 2.2, z * 2.2], upper.heights[1], random.range(...spires.aisle) - upper.heights[1], false);
    for (const [x, z] of [
        [1, -lean],
        [-1, 1],
    ])
        drawStack(site, [x * 3.3, z * 3.3], steps[1].heights[1], random.range(10, 14), true);
};

/**
 * A mountain of plant standing alone: works heaped on works in steps, vessels, ducts and hoppers on every face of
 * every step, and out of the top of it chimneys that go up until the smog has them. A way goes right through its
 * foot along z, between furnaces. In the current frame, its middle at the origin. Where cables can be hung from it.
 */
export const drawPlantMountain = (context: ChunkContext): Vec3[] => {
    const { mesh, random } = context;
    const site: PlantSite = { mesh, random, context };
    const cladding = claddingOf(site);
    const { half: way, height } = plantMountain.way;
    const foot: Step = { half: plantMountain.across / 2 - 0.7, heights: [0, random.range(6, 7.5)] };
    const steps = [foot];
    for (const [half, rise] of [
        [3.9, random.range(5, 7)],
        [2.8, random.range(6, 9)],
        [1.7, random.range(4, 8)],
    ]) {
        const from = steps[steps.length - 1].heights[1];
        steps.push({ half, heights: [from, from + rise] });
    }
    for (const side of [-1, 1])
        mesh.box(
            cladding,
            [Math.min(side * way, side * foot.half), 0, -foot.half],
            [Math.max(side * way, side * foot.half), height, foot.half],
            ['top'],
        );
    mesh.box(cladding, [-foot.half, height, -foot.half], [foot.half, foot.heights[1], foot.half]);
    for (const { half, heights } of steps.slice(1))
        mesh.box(cladding, [-half, heights[0], -half], [half, heights[1], half], ['bottom']);
    drawWay(context, foot);
    mesh.withoutRefinement(() => dressSteps(site, steps));
    return [
        [-foot.half, 5, foot.half],
        [foot.half, 5.4, -foot.half],
        [foot.half, 6, foot.half],
        [-foot.half, 5.6, -foot.half],
    ];
};
