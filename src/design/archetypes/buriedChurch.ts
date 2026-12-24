import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { scatterTrees } from './openLand';
import { layTrails } from './recipes';
import { bootPrints, drifts, windfall } from './winter';

const tower = { half: 1.95, wall: 0.38, eaves: 4.4, spire: 9.5, arch: 1.25, spring: 2 };

/** One face of the belfry toward +z: two piers and what the arch between them carries, louvred unless you can walk in by it. */
const belfryFace = (context: ChunkContext, open: boolean): void => {
    const { mesh } = context;
    const { half, wall, eaves, arch, spring } = tower;
    const [inner, outer] = [half - wall, half];
    for (const side of [-1, 1])
        mesh.box(
            'frostRock',
            [Math.min(side * (arch / 2), side * half), -0.4, inner],
            [Math.max(side * (arch / 2), side * half), eaves, outer],
        );
    // The arch is stepped in stone round a half circle.
    const steps = 7;
    for (let step = 0; step < steps; step++) {
        const [from, to] = [step, step + 1].map((at) => -arch / 2 + (at / steps) * arch);
        const middle = (from + to) / 2;
        const under = spring + Math.sqrt(Math.max(0, (arch / 2) ** 2 - middle ** 2));
        mesh.box('frostRock', [from, under, inner], [to, eaves, outer], ['e', 'w']);
    }
    if (open) return;

    mesh.box('frostRock', [-arch / 2, -0.4, inner], [arch / 2, 0.55, outer]);
    for (let slat = 0; slat < 8; slat++) {
        const y = 0.6 + slat * 0.24;
        mesh.quad(
            'plankOld',
            [
                [-arch / 2, y, outer - 0.05],
                [arch / 2, y, outer - 0.05],
                [arch / 2, y + 0.22, inner + 0.05],
                [-arch / 2, y + 0.22, inner + 0.05],
            ],
            [0, 0.6, 0.8],
        );
    }
};

/** The clock on a face, just over the arch, stopped. */
const clockFace = (context: ChunkContext): void => {
    const { mesh } = context;
    const [y, z] = [3.55, tower.half];
    mesh.tube('ivory', [0, y, z - 0.02], [0, y, z + 0.05], 0.62, 28, true);
    mesh.torus('wroughtIron', [0, y, z + 0.05], 0.62, 0.045, { axis: 'z' });
    const hand = (angle: number, length: number, half: number) =>
        mesh.tube(
            'wroughtIron',
            [0, y, z + 0.075],
            [Math.sin(angle) * length, y + Math.cos(angle) * length, z + 0.075],
            half,
            4,
        );
    hand(3.9, 0.34, 0.028);
    hand(1.1, 0.52, 0.02);
    for (let hour = 0; hour < 12; hour++) {
        const angle = (hour / 12) * Math.PI * 2;
        mesh.tube(
            'wroughtIron',
            [Math.sin(angle) * 0.46, y + Math.cos(angle) * 0.46, z + 0.055],
            [Math.sin(angle) * 0.56, y + Math.cos(angle) * 0.56, z + 0.055],
            0.018,
            4,
        );
    }
};

/** The spire: four slopes of slate from its eaves to a point, snow lying on the side the wind comes from, a weathercock on top. */
const spire = (context: ChunkContext): void => {
    const { mesh } = context;
    const { eaves, spire: rise, half } = tower;
    const wide = half + 0.22;
    const point: Vec3 = [0, eaves + rise, 0];
    const corners: Vec3[] = [
        [-wide, eaves, wide],
        [wide, eaves, wide],
        [wide, eaves, -wide],
        [-wide, eaves, -wide],
    ];
    mesh.level('plankOld', { x0: -wide, z0: -wide, x1: wide, z1: wide }, eaves, 'down');
    for (let slope = 0; slope < 4; slope++) {
        const [a, b] = [corners[slope], corners[(slope + 1) % 4]];
        const out = Math.PI / 2 - (slope * Math.PI) / 2;
        const normal: Vec3 = [Math.cos(out) * 0.98, 0.2, Math.sin(out) * 0.98];
        const lifted = (corner: Vec3, up: number): Vec3 => [
            corner[0] * (1 - up) + Math.cos(out) * 0.05,
            eaves + rise * up,
            corner[2] * (1 - up) + Math.sin(out) * 0.05,
        ];
        mesh.quad('slate', [a, b, point, point], normal);
        const snow: Vec2 = slope === 3 ? [0, 0.55] : [0, 0.09];
        mesh.quad(
            'winterSnow',
            [lifted(a, snow[0]), lifted(b, snow[0]), lifted(b, snow[1]), lifted(a, snow[1])],
            normal,
        );
    }
    const top = eaves + rise;
    mesh.tube('wroughtIron', [0, top - 0.3, 0], [0, top + 1.1, 0], 0.03, 6);
    for (const [dx, dz] of [
        [1, 0],
        [0, 1],
    ])
        mesh.tube('wroughtIron', [-dx * 0.4, top + 0.45, -dz * 0.4], [dx * 0.4, top + 0.45, dz * 0.4], 0.018, 5);
    mesh.withFrame({ position: [0, 0], turns: 0, pose: { yaw: 0.7 } }, () =>
        mesh.extrudeSide(
            'gold',
            [
                [-0.5, top + 1.05],
                [-0.3, top + 1.5],
                [-0.12, top + 1.18],
                [0.2, top + 1.25],
                [0.3, top + 1.55],
                [0.52, top + 1.42],
                [0.32, top + 1.05],
                [0.05, top + 0.9],
            ],
            [-0.02, 0.02],
        ),
    );
};

/** The bell it still has, hung from a beam so low now that you stand beside it, and a lantern somebody left burning. */
const belfry = (context: ChunkContext): void => {
    const { mesh } = context;
    const inner = tower.half - tower.wall;
    mesh.level('plankOld', { x0: -inner, z0: -inner, x1: inner, z1: inner }, 0.02);
    mesh.box('oakBeam', [-inner, 3.1, -0.13], [inner, 3.36, 0.13]);
    mesh.lathe(
        'bronze',
        [0.55, 1.75, -0.6],
        [
            [0.55, 0],
            [0.5, 0.12],
            [0.37, 0.4],
            [0.31, 0.85],
            [0.2, 1.02],
            [0, 1.08],
        ],
        22,
    );
    mesh.lathe(
        'inkBlack',
        [0.55, 1.77, -0.6],
        [
            [0.5, 0],
            [0.3, 0.7],
            [0, 0.95],
        ],
        14,
    );
    mesh.box('oakBeam', [-inner, 2.83, -0.7], [inner, 3.02, -0.5]);
    mesh.tube('rope', [0.55, 1.95, -0.6], [0.62, 0.1, -0.55], 0.016, 5);
    context.addCircleCollider([0.55, -0.6], 0.5, { bottom: 1.2 });
    mesh.box('stoveIron', [-1.2, 0.02, -1.2], [-0.96, 0.08, -0.96]);
    mesh.box('lampWindow', [-1.17, 0.08, -1.17], [-0.99, 0.34, -0.99]);
    mesh.lathe(
        'stoveIron',
        [-1.08, 0.34, -1.08],
        [
            [0.15, 0],
            [0.03, 0.12],
            [0, 0.13],
        ],
        8,
    );
    context.addLight([-0.5, 1.5, 0.2], { color: 0xffb060, candela: 11, behavior: { kind: 'fire' } });
};

/** The ridge of the nave behind its tower, all that shows of the roof, going down into the snow toward the east. */
const ridge = (context: ChunkContext): void => {
    const { mesh } = context;
    const [near, far] = [-tower.half, -tower.half - 4.6];
    const slope = (side: number, material: MaterialKey, lift: number, [low, high]: Vec2, reach: number) => {
        const at = (up: number, z: number, sink: number): Vec3 => [
            side * 2 * (1 - up),
            1.3 * up - 0.12 - sink + lift,
            z,
        ];
        mesh.quad(
            material,
            [at(low, near, 0), at(high, near, 0), at(high, far + reach, 0.75), at(low, far + reach, 0.75)],
            [side * 0.55, 0.83, 0],
        );
    };
    for (const side of [-1, 1]) {
        slope(side, 'slate', 0, [0, 1], 0);
        slope(side, 'winterSnow', 0.05, side > 0 ? [0, 0.4] : [0, 0.85], 0.2);
    }
    mesh.tube('frostRock', [0, 1.2, near], [0, 0.45, far], 0.09, 6);
    context.addBoxCollider({ x0: -1.3, z0: far + 1.2, x1: 1.3, z1: near });
};

/**
 * A church snowed in to its bells: only its spire and the ridge of its roof stand out of the snow, and its belfry is
 * level with your feet, so you can step in off the drift and stand beside the bell.
 */
const buriedChurch: Archetype = {
    zone: 'winter',
    label: 'The church under the snow',
    weight: 1.6,
    build: (context) => {
        const { random, size, mesh, placement } = context;
        const turns = random.pick([0, 1, 2, 3] as const);
        const centre: Vec2 = [size / 2 + random.range(-0.5, 0.5), size / 2 + random.range(-0.5, 0.5)];
        const heading = Math.PI / 2 - (turns * Math.PI) / 2;
        const stand = polar(centre, heading, 1.2);
        const door = polar(centre, heading, 3.4);
        context.flatten(rectAround(centre, 3.4));
        context.withFrame({ position: stand, turns, elevation: 0, decay: 'whole' }, () => {
            const { half, wall, arch } = tower;
            placement.reserve(mesh.toChunkRect({ x0: -2.3, z0: -tower.half - 4.8, x1: 2.3, z1: half + 0.4 }));
            for (const side of [0, 1, 2, 3] as const) {
                mesh.withFrame({ position: [0, 0], turns: side }, () => {
                    belfryFace(context, side === 0);
                    if (side % 2 === 0) clockFace(context);
                });
            }
            for (const x of [-1, 1])
                context.addBoxCollider({
                    x0: Math.min(x * (arch / 2), x * half),
                    z0: half - wall,
                    x1: Math.max(x * (arch / 2), x * half),
                    z1: half,
                });
            context.addBoxCollider({ x0: -half, z0: -half, x1: half, z1: -half + wall });
            for (const x of [-half, half - wall]) context.addBoxCollider({ x0: x, z0: -half, x1: x + wall, z1: half });
            spire(context);
            belfry(context);
            ridge(context);
        });
        const trails = layTrails(context, door, 0.9);
        bootPrints(context, trails[0]);
        drifts(context, 5);
        scatterTrees(context, {
            attempts: 26,
            kinds: { dead: 2, conifer: 1.4 },
            height: [4, 9],
            spacing: 0.7,
        });
        windfall(context, { rocks: 3, wood: 1, grass: 6 });
        context.addSight(centre, 2, 'sombre');
    },
};

export const buriedChurchArchetypes = { buriedChurch } satisfies Record<string, Archetype>;
