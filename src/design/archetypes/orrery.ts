import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import { drawRim } from '../../construction/elements/turnedParts';
import type { MeshBatcher } from '../../construction/MeshBatcher';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';

/** A world on its arm: how far out it goes round and how high, how big it is, what it is made of, and how often it comes round. */
type World = {
    reach: number;
    height: number;
    radius: number;
    material: MaterialKey;
    rate: number;
    rings?: MaterialKey;
    moons?: number;
};

const sun = { height: 5.6, radius: 1.05 };
const worlds: readonly World[] = [
    { reach: 2, height: 5.3, radius: 0.24, material: 'bronzeBright', rate: 0.05 },
    { reach: 2.9, height: 6.4, radius: 0.46, material: 'celadon', rate: 0.034 },
    { reach: 3.9, height: 4.9, radius: 0.56, material: 'jade', rate: 0.026, moons: 1 },
    { reach: 4.8, height: 7.3, radius: 0.44, material: 'terracotta', rate: 0.019 },
    { reach: 5.6, height: 5.2, radius: 1.15, material: 'marbleStatuary', rate: 0.011, moons: 3 },
    { reach: 6.5, height: 8.1, radius: 0.86, material: 'alabaster', rate: 0.007, rings: 'spireGold' },
];

/** How a world is held at `[x, y, z]`: pinned at its poles in a half hoop, circles of gold let into it, a stay back to `tie` on the column. */
const mountWorld = (mesh: MeshBatcher, [x, y, z]: Vec3, tie: Vec3, { radius, height, reach }: World): void => {
    const hoop = radius + 0.07;
    mesh.torus('spireGold', [x, y, z], hoop, 0.022, { axis: 'z', arc: Math.PI, turn: -Math.PI / 2 });
    for (const pole of [-1, 1])
        mesh.taperedTube(
            'spireGoldDeep',
            [x, y + pole * radius * 0.98, z],
            [x, y + pole * (hoop + 0.06), z],
            [0.05, 0.02],
            8,
        );
    for (const latitude of radius > 0.5 ? [-0.75, -0.4, 0.4, 0.75] : [-0.5, 0.5]) {
        const [out, up] = [Math.cos(latitude) * (radius + 0.004), Math.sin(latitude) * (radius + 0.004)];
        const broad = radius * 0.018;
        drawRim(
            mesh,
            'spireGold',
            { center: [x, y + up, z], axis: 'y' },
            [
                [out + broad * Math.sin(latitude), -broad],
                [out - broad * Math.sin(latitude), broad],
            ],
            28,
        );
    }
    // The stay meets the arm where it turns up to the world, so it never crosses another.
    const bend: Vec3 = [x, y - height + 2.75 + (reach / 6.5) * 1.35, z];
    mesh.tube('spireGold', [tie[0], bend[1] + 0.3, z], [bend[0] - reach * 0.35, bend[1] + 0.03, z], 0.01, 4);
};

/** One world and the bent gold arm that carries it, moons on wires of their own round it. */
const worldOnItsArm = (context: ChunkContext, centre: Vec2, world: World): void => {
    const { mesh, random } = context;
    const { reach, height, radius, material, rate, rings, moons = 0 } = world;
    const [x, z] = centre;
    // Its arm leaves the column at a collar of its own, so no two arms meet.
    const collar = 2.75 + (reach / 6.5) * 1.35;
    mesh.driven({ kind: 'turn', pivot: [x, 0, z], axis: [0, 1, 0], rate, phase: random.next() }, () => {
        const at = (along: number, up: number): Vec3 => [x + along, up, z];
        mesh.torus('spireGold', [x, collar, z], 0.3, 0.05);
        mesh.tube('spireGold', at(0.28, collar), at(reach, collar), 0.035, 8);
        mesh.sphere('spireGold', at(reach, collar), 0.075, 10);
        mesh.tube('spireGold', at(reach, collar), at(reach, height - radius), 0.03, 8);
        mesh.tube('spireGold', at(-0.28, collar), at(-reach * 0.32, collar), 0.035, 8);
        mesh.ellipsoid('spireGoldDeep', at(-reach * 0.32, collar), [0.2, 0.13, 0.13], [0, 1, 0], 0, 12);
        mesh.sphere(material, at(reach, height), radius, 28);
        mesh.torus('spireGold', at(reach, height), radius + 0.015, 0.018, { axis: 'y' });
        mesh.withoutHolding(() => mountWorld(mesh, at(reach, height), at(0.28, collar + 0.9), world));
        if (rings)
            for (const wide of [1.45, 1.62, 1.86])
                mesh.torus(rings, at(reach, height), radius * wide, wide === 1.62 ? 0.055 : 0.03, { axis: 'y' });
        for (let moon = 0; moon < moons; moon++) {
            const angle = (moon / moons) * Math.PI * 2 + reach;
            const [mx, mz] = polar([x + reach, z], angle, radius + 0.32 + moon * 0.12);
            mesh.tube('spireGold', at(reach, height), [mx, height + 0.1 * moon, mz], 0.012, 5);
            mesh.sphere('ivory', [mx, height + 0.1 * moon, mz], 0.085, 12);
        }
    });
};

/** The sun on its column, and the great circles of the sky standing still round all of it. */
const heavens = (context: ChunkContext, centre: Vec2): void => {
    const { mesh } = context;
    const [x, z] = centre;
    mesh.lathe(
        'spireMarble',
        [x, 0, z],
        [
            [1.25, 0],
            [1.25, 0.18],
            [1, 0.24],
            [0.92, 0.6],
            [0.5, 0.85],
            [0.3, 1.2],
            [0.36, 1.9],
            [0.22, 2.4],
        ],
        32,
    );
    mesh.cylinder('spireGold', centre, 0.14, [2.4, sun.height - sun.radius + 0.1], { segments: 14 });
    mesh.sphere('spireGlow', [x, sun.height, z], sun.radius, 32);
    for (let ray = 0; ray < 16; ray++) {
        const [angle, long] = [(ray / 16) * Math.PI * 2, ray % 2 ? 0.34 : 0.62];
        const [a, b] = [polar(centre, angle, sun.radius + 0.02), polar(centre, angle, sun.radius + long)];
        mesh.taperedTube('spireGold', [a[0], sun.height, a[1]], [b[0], sun.height, b[1]], [0.09, 0.01], 6);
    }
    for (const [axis, turn, radius] of [
        ['x', 0, 7.15],
        ['z', 0, 7.02],
    ] as const)
        mesh.torus('spireGold', [x, 3.2, z], radius, 0.07, { axis, turn, arc: Math.PI });
    mesh.torus('spireGold', [x, 3.2, z], 7.2, 0.09);
    for (let foot = 0; foot < 4; foot++) {
        const position = polar(centre, (foot * Math.PI) / 2 + Math.PI / 4, 7.2);
        mesh.cylinder('spireGold', position, 0.07, [0, 3.2], { segments: 10 });
        mesh.sphere('spireGoldDeep', [position[0], 3.2, position[1]], 0.17, 14);
        context.addCircleCollider(position, 0.12);
    }
    context.addCircleCollider(centre, 1.25);
};

/** The floor under it: a gold circle for every world's way round, and marks for the days of the year. */
const calendar = (context: ChunkContext, centre: Vec2): void => {
    const { mesh } = context;
    for (const { reach } of worlds) mesh.disc('spireGold', centre, [reach - 0.02, reach + 0.02], 0.012);
    mesh.disc('spireGoldDeep', centre, [6.85, 7], 0.012);
    for (let day = 0; day < 72; day++) {
        const angle = (day / 72) * Math.PI * 2;
        const corner = (reach: number, side: number): Vec3 => {
            const [x, z] = polar(polar(centre, angle, reach), angle + Math.PI / 2, side * (day % 6 ? 0.012 : 0.03));
            return [x, 0.013, z];
        };
        const inner = day % 6 ? 6.75 : 6.6;
        mesh.quad('spireGold', [corner(inner, -1), corner(inner, 1), corner(6.85, 1), corner(6.85, -1)], [0, 1, 0]);
    }
};

/**
 * A white hall with the whole sky in it, worked in gold: a sun on a column, and worlds of jade and marble as big as
 * carriages going round it on long arms over your head, each at its own pace, the farthest hardly moving at all.
 */
const orrery: Archetype = {
    zone: 'celestial',
    label: 'The orrery',
    weight: 1.5,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, mesh, placement } = context;
        context.raiseCeiling(12.5);
        const centre: Vec2 = [size / 2, size / 2];
        placement.reserve(rectAround(centre, 1.5));
        calendar(context, centre);
        mesh.withoutRefinement(() => {
            heavens(context, centre);
            for (const world of worlds) worldOnItsArm(context, centre, world);
        });
        context.addLight([centre[0], sun.height + 1.9, centre[1]], {
            color: 0xffdf9a,
            candela: 70,
            behavior: steadyLight,
        });
        context.addSight(centre, 3, 'wondrous');
    },
};

export const orreryArchetypes = { orrery } satisfies Record<string, Archetype>;
