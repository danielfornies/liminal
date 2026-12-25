import type { ChunkContext } from '../../construction/ChunkContext';
import { addBulb } from '../../construction/elements/lighting';
import { polar } from '../../construction/elements/organic';
import type { WindingShaft } from '../../construction/elements/windingShaft';
import type { Quad } from '../../construction/quads';
import { valueNoise } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { buildSinkhole, lampState, lightTheWay } from './cave';

/** The pillar's radius, how many sides and how tall a course of it is drawn with, and how many folds hang round it. */
const pillar = { radius: 1.7, sides: 72, course: 0.3, folds: 13 } as const;

/** How far apart the skirts of flowstone lap over one another down the pillar. */
const skirt = 2.3;

/** How far out the flowstone stands at an angle and a height: in folds, skirt over skirt, spreading at its foot and its head. */
const flowstoneAt = (seed: number, angle: number, y: number, [bottom, top]: Vec2): number => {
    const sway = valueNoise(Math.cos(angle) * 1.6 + 9, Math.sin(angle) * 1.6 + y * 0.09, seed);
    const fold = Math.abs(Math.sin(angle * (pillar.folds / 2) + sway * 3.2)) ** 0.6;
    const lap = (((y / skirt + sway * 1.7) % 1) + 1) % 1;
    // Each skirt tucks back in under itself over its last hand's breadth.
    const down = lap < 0.14 ? 1 - lap / 0.14 : (lap - 0.14) / 0.86;
    const foot = Math.max(0, 1 - (y - bottom) / 1.4) ** 2 * 0.45;
    const head = Math.max(0, 1 - (top - y) / 4) ** 2 * 1.9;
    return pillar.radius - 0.42 + fold * (0.2 + 0.24 * (1 - down)) + (1 - down) ** 3 * 0.16 + foot + head;
};

/** A pillar of flowstone from the floor of the hole to the roof of the dome, run down in flutes for longer than anyone can say. */
const drawPillar = (context: ChunkContext, center: Vec2, heights: Vec2): void => {
    const { mesh, info } = context;
    const [bottom, top] = heights;
    const courses = Math.ceil((top - bottom) / pillar.course);
    const at = (side: number, course: number): Vec3 => {
        const angle = ((side % pillar.sides) / pillar.sides) * Math.PI * 2;
        const y = bottom + ((top - bottom) * course) / courses;
        const [x, z] = polar(center, angle, flowstoneAt(info.worldSeed, angle, y, heights));
        return [x, y, z];
    };
    const normalAt = (side: number, course: number): Vec3 => {
        const [a, b] = [at(side + pillar.sides - 1, course), at(side + 1, course)];
        const [c, d] = [at(side, Math.max(0, course - 1)), at(side, course + 1)];
        const around: Vec3 = [b[0] - a[0], 0, b[2] - a[2]];
        const up: Vec3 = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
        const across: Vec3 = [up[1] * around[2], up[2] * around[0] - up[0] * around[2], -up[1] * around[0]];
        const long = Math.hypot(...across) || 1;
        // Leant outward, so that no crease is so deep that its face turns from whoever looks at it.
        const [x, , z] = at(side, course);
        const [outX, outZ] = [(x - center[0]) / pillar.radius, (z - center[1]) / pillar.radius];
        return [across[0] / long + outX * 0.5, across[1] / long, across[2] / long + outZ * 0.5];
    };
    for (let course = 0; course < courses; course++)
        for (let side = 0; side < pillar.sides; side++) {
            const corners = [
                [side, course],
                [side + 1, course],
                [side + 1, course + 1],
                [side, course + 1],
            ] as const;
            mesh.smoothQuad(
                'dripstone',
                corners.map(([around, up]) => at(around, up)) as Quad,
                corners.map(([around, up]) => normalAt(around, up)) as Quad,
                corners.map(([around, up]): Vec2 => [(around / pillar.sides) * 4, up * 0.12]) as [
                    Vec2,
                    Vec2,
                    Vec2,
                    Vec2,
                ],
            );
        }
    context.addCircleCollider(center, pillar.radius + 0.08, { bottom, top });
};

/** A flex let down from the roof past the ledge to the bottom of the hole, `off` round from the bridge, a work lamp on it every
 * few metres, the first of them `late` by a share of that. */
const letDownLamps = (
    context: ChunkContext,
    { center, depth, along }: WindingShaft,
    off: number,
    late: number,
): void => {
    const [headX, , headZ] = along(0, 1);
    const ahead = along(0.02, 1);
    const head = Math.atan2(headZ - center[1], headX - center[0]);
    const turn = Math.sign(Math.sin(Math.atan2(ahead[2] - center[1], ahead[0] - center[0]) - head));
    const [x, z] = polar(center, head + turn * off, 4.45);
    context.mesh.tube('rubber', [x, 1.2 - depth, z], [x, context.ceilingHeight, z], 0.012, 4);
    const apart = Math.max(3.6, depth / 3.5);
    for (let y = 2.6 - late * apart; y > 1 - depth; y -= apart)
        addBulb(context, [x, y, z], { material: 'workLamp', candela: 26, state: lampState(context, [x, z]) });
};

/**
 * The great pillar: a dome whose floor has fallen in all round one pillar of flowstone, which goes on down through the hole
 * and up into the roof. A wedge of the floor still reaches it, and the way down winds round it with nothing on its outside.
 */
const greatPillar: Archetype = {
    zone: 'cave',
    label: 'Great pillar',
    holdsOddities: false,
    weight: 0.5,
    takesStairs: false,
    descender: { weight: 3, drops: [4.5, 27] },
    build: (context) =>
        buildSinkhole(context, {
            lamp: 'workLamp',
            mouth: { corners: 34, broken: 0.7, lip: [0.4, 0.72] },
            pillar: pillar.radius,
            furnish: ({ cave, shaft, trails, reach, roof }) => {
                const { random, size } = context;
                const [x, z] = shaft.center;
                drawPillar(context, shaft.center, [-shaft.depth, (cave.roofAt([x, z]) ?? roof) + 1.1]);
                for (const [index, off] of [1.3, 3.05, 4.8].entries()) letDownLamps(context, shaft, off, index / 3);
                lightTheWay(context, cave, {
                    trails,
                    hub: [size / 2, size / 2],
                    floods: 0,
                    stones: random.integer(3, 6),
                });
                context.addSight(shaft.center, reach, 'wondrous');
            },
        }),
};

export const cavePillarArchetypes = { greatPillar } satisfies Record<string, Archetype>;
