import type { ChunkContext } from '../../construction/ChunkContext';
import { slabThickness } from '../../construction/elements/skyPaths';
import { polar } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { furnishWays, layWays } from './skyway';

const light = { radius: 1.3, top: 0.86, height: 10.5 };
/** Turns a second of the lamp. */
const rate = 0.045;

/** The tower: bands of red and white drawing in to a gallery, a door at its foot and small windows winding up it. */
const tower = (context: ChunkContext, centre: Vec2, doorway: number): void => {
    const { mesh } = context;
    const [x, z] = centre;
    const { radius, top, height } = light;
    const wide = (at: number) => lerp(radius, top, (at / height) ** 0.8);
    const bands = 7;
    for (let band = 0; band < bands; band++) {
        const [from, to] = [(band / bands) * height, ((band + 1) / bands) * height];
        mesh.cylinder(band % 2 ? 'fairRed' : 'heavenWhite', centre, wide(from), [from, to], {
            segments: 28,
            topRadius: wide(to),
            capped: false,
        });
    }
    mesh.cylinder('heavenWhite', centre, radius + 0.16, [0, 0.3], { segments: 28 });
    mesh.lathe(
        'heavenWhite',
        [x, height - 0.35, z],
        [
            [top, 0],
            [top + 0.45, 0.3],
            [top + 0.45, 0.42],
            [0, 0.42],
        ],
        28,
    );
    const deck = height + 0.07;
    for (let post = 0; post < 14; post++) {
        const [px, pz] = polar(centre, (post / 14) * Math.PI * 2, top + 0.4);
        mesh.tube('wroughtIron', [px, deck, pz], [px, deck + 0.75, pz], 0.018, 4);
    }
    for (const up of [0.4, 0.75]) mesh.torus('wroughtIron', [x, deck + up, z], top + 0.4, 0.022);
    for (let glazing = 0; glazing < 8; glazing++) {
        const [px, pz] = polar(centre, (glazing / 8) * Math.PI * 2, 0.55);
        mesh.tube('wroughtIron', [px, deck, pz], [px, deck + 1.35, pz], 0.025, 4);
    }
    mesh.lathe(
        'fairRed',
        [x, deck + 1.35, z],
        [
            [0.72, 0],
            [0.6, 0.2],
            [0.2, 0.62],
            [0.06, 0.7],
            [0.12, 0.82],
            [0, 0.95],
        ],
        20,
    );
    const onWall = (angle: number, up: number, draw: () => void) => {
        const position = polar(centre, angle, wide(up) - 0.05);
        mesh.withFrame({ position, turns: 0, pose: { yaw: Math.PI / 2 - angle } }, draw);
    };
    onWall(doorway, 0, () => {
        mesh.box('heavenWhite', [-0.6, 0, 0], [0.6, 2.3, 0.14]);
        mesh.box('doorBlue', [-0.45, 0.04, 0.14], [0.45, 2.1, 0.18]);
        mesh.sphere('brass', [0.33, 1.05, 0.22], 0.045, 8);
    });
    for (let window = 1; window < 5; window++) {
        const up = 1.4 + window * 1.75;
        onWall(doorway + window * 1.5, up, () => {
            mesh.box('heavenWhite', [-0.26, up - 0.42, -0.05], [0.26, up + 0.42, 0.08]);
            mesh.box('lampWindow', [-0.17, up - 0.33, 0.08], [0.17, up + 0.33, 0.095]);
        });
    }
};

/** The lamp and the two long beams it sends round over the clouds. */
const lamp = (context: ChunkContext, centre: Vec2): void => {
    const { mesh, random } = context;
    const [x, z] = centre;
    const y = light.height + 0.75;
    mesh.sphere('heavenGlow', [x, y, z], 0.36, 16);
    mesh.driven({ kind: 'turn', pivot: [x, y, z], axis: [0, 1, 0], rate, phase: random.next() }, () => {
        for (const way of [-1, 1])
            for (let plane = 0; plane < 3; plane++) {
                const angle = (plane / 3) * Math.PI;
                const [up, side] = [Math.sin(angle), Math.cos(angle)];
                const corner = (along: number, half: number): Vec3 => [x + way * along, y + up * half, z + side * half];
                const [near, far] = [0.3, 1.7];
                const corners: [Vec3, Vec3, Vec3, Vec3] = [
                    corner(0.5, -near),
                    corner(0.5, near),
                    corner(20, far),
                    corner(20, -far),
                ];
                mesh.quad(
                    'spireShaft',
                    corners,
                    [0, side, -up],
                    [
                        [0, 1],
                        [1, 1],
                        [1, 0],
                        [0, 0],
                    ],
                );
            }
    });
    context.addLight([x, 3.4, z + light.radius + 1], {
        color: 0xffe6b8,
        candela: 14,
        behavior: { kind: 'pulse', periodSeconds: 1 / rate / 2, minimum: 0.35 },
    });
};

/**
 * A lighthouse in the sky: a red and white tower on a rock of its own over the clouds, where there is no sea and no
 * ship, its lamp lit and its beams going round.
 */
const cloudLighthouse: Archetype = {
    zone: 'skyway',
    label: 'The lighthouse above the clouds',
    weight: 1.4,
    holdsOddities: false,
    build: (context) => {
        const { mesh, random } = context;
        const ways = layWays(context, { hub: 3.7 });
        const { hub } = ways;
        if (hub) {
            const { center, radius } = hub;
            ways.spots.push(rectAround(center, light.radius + 0.3));
            mesh.lathe(
                'cragPale',
                [center[0], -slabThickness, center[1]],
                [
                    [radius, 0],
                    [radius * 0.92, -1],
                    [radius * 0.6, -2.6],
                    [radius * 0.5, -5],
                    [radius * 0.16, -8.4],
                    [0, -9],
                ],
                11,
            );
            tower(context, center, random.range(0, Math.PI * 2));
            lamp(context, center);
            context.addCircleCollider(center, light.radius + 0.12);
            context.addSight(center, light.radius, 'wondrous', undefined, true);
        }
        furnishWays(context, ways);
    },
};

export const cloudLighthouseArchetypes = { cloudLighthouse } satisfies Record<string, Archetype>;
