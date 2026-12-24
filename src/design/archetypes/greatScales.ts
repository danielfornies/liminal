import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { preferredAxis } from './recipes';

/** How high the beam lies, how far it reaches either side, and how high the pans hang under its ends. */
const [beam, arm, pans] = [9.4, 5, 3.1];

/** The pillar: a stepped foot, a fluted shaft drawing in, and the knife edge the beam rests on. */
const pillar = ({ mesh }: ChunkContext): void => {
    for (let step = 0; step < 3; step++)
        mesh.cylinder('spireMarble', [0, 0], 1.7 - step * 0.35, [step * 0.18, (step + 1) * 0.18], { segments: 36 });
    mesh.lathe(
        'spireGold',
        [0, 0.54, 0],
        [
            [0.8, 0],
            [0.74, 0.16],
            [0.4, 0.42],
            [0.3, 0.7],
            [0.34, 1],
            [0.24, 1.25],
            [0.17, 7.8],
            [0.32, 8.05],
            [0.32, 8.2],
            [0.12, 8.5],
        ],
        20,
    );
    mesh.sphere('spireGoldDeep', [0, beam + 0.75, 0], 0.22, 14);
    mesh.taperedTube('spireGold', [0, beam + 0.9, 0], [0, beam + 1.7, 0], [0.07, 0.005], 8);
};

/** The beam: two arms thinning to their hooks, scrolled above, a needle down the pillar's front. */
const balance = ({ mesh }: ChunkContext): void => {
    for (const side of [-1, 1]) {
        const at = (share: number): Vec3 => [side * arm * share, beam + Math.sin(share * Math.PI) * 0.42, 0];
        for (let length = 0; length < 8; length++)
            mesh.taperedTube(
                'spireGold',
                at(length / 8),
                at((length + 1.05) / 8),
                [0.15 - length * 0.011, 0.139 - length * 0.011],
                10,
            );
        for (const [share, radius] of [
            [0.2, 0.34],
            [0.45, 0.24],
        ])
            mesh.torus('spireGold', [side * arm * share, beam + 0.42 + radius * 1.3, 0], radius, 0.035, { axis: 'z' });
        mesh.torus('spireGold', [side * arm, beam - 0.12, 0], 0.11, 0.025, { axis: 'z' });
    }
    mesh.sphere('spireGoldDeep', [0, beam, 0], 0.3, 16);
    mesh.taperedTube('spireGold', [0, beam - 0.2, 0.36], [0, beam - 2.1, 0.36], [0.05, 0.006], 8);
};

/** One pan on its three chains, its lip rolled. */
const pan = ({ mesh }: ChunkContext, side: number): void => {
    const x = side * arm;
    mesh.lathe(
        'spireGold',
        [x, pans, 0],
        [
            [0, -0.36],
            [0.7, -0.3],
            [1.2, -0.14],
            [1.42, 0.08],
            [1.47, 0.08],
            [1.24, -0.19],
            [0.7, -0.36],
            [0, -0.42],
        ],
        32,
    );
    mesh.torus('spireGoldDeep', [x, pans + 0.08, 0], 1.45, 0.035);
    for (let chain = 0; chain < 3; chain++) {
        const [cx, cz] = polar([x, 0], (chain / 3) * Math.PI * 2 + 0.5, 1.45);
        mesh.tube('spireGold', [cx, pans + 0.08, cz], [x, beam - 0.2, 0], 0.018, 5);
    }
};

/** A whole small house, its lamps lit and its chimney smokeless, set down on the pan on `side`. */
const house = ({ mesh }: ChunkContext, side: number): void => {
    const [x, floor] = [side * arm, pans - 0.3];
    const [wide, deep, eaves, ridge] = [0.8, 0.62, floor + 1.15, floor + 1.95];
    mesh.box('heavenWhite', [x - wide, floor, -deep], [x + wide, eaves, deep], ['bottom']);
    for (const front of [-1, 1]) {
        mesh.quad(
            'fairRed',
            [
                [x - wide - 0.1, eaves - 0.08, front * (deep + 0.12)],
                [x + wide + 0.1, eaves - 0.08, front * (deep + 0.12)],
                [x + wide + 0.1, ridge, 0],
                [x - wide - 0.1, ridge, 0],
            ],
            [0, 0.6, front * 0.8],
        );
        for (const along of [-0.48, 0.48]) {
            const z = front * (deep + 0.006);
            mesh.box(
                'lampWindow',
                [x + along - 0.15, floor + 0.55, z - 0.01],
                [x + along + 0.15, floor + 0.95, z + 0.01],
            );
            mesh.box(
                'heavenWhite',
                [x + along - 0.012, floor + 0.55, z - 0.02],
                [x + along + 0.012, floor + 0.95, z + 0.02],
            );
        }
        mesh.box(
            'doorBlue',
            [x - 0.13, floor, front * deep - 0.02],
            [x + 0.13, floor + 0.62, front * (deep + 0.02) + 0.01],
        );
        mesh.triangle(
            'heavenWhite',
            [
                [x + front * wide, eaves, -deep],
                [x + front * wide, eaves, deep],
                [x + front * wide, ridge - 0.1, 0],
            ],
            [front, 0, 0],
        );
    }
    mesh.box('terracotta', [x + 0.38, ridge - 0.5, 0.12], [x + 0.6, ridge + 0.3, 0.34]);
};

/** A white feather, longer than you are, lying on the pan on `side`. */
const feather = ({ mesh }: ChunkContext, side: number): void => {
    const at = (share: number): Vec3 => [
        side * arm - 0.95 + share * 1.95,
        pans - 0.2 + 0.5 * share ** 2,
        -0.3 + share * 0.55,
    ];
    for (let length = 0; length < 10; length++) {
        const [from, to] = [at(length / 10), at((length + 1) / 10)];
        mesh.taperedTube('ivory', from, to, [0.022 - length * 0.0018, 0.02 - length * 0.0018], 5);
        if (length < 2) continue;

        const wide = 0.27 * Math.sin(((length - 1.4) / 8.8) * Math.PI) + 0.05;
        const next = 0.27 * Math.sin(((length - 0.4) / 8.8) * Math.PI) + (length === 9 ? 0 : 0.05);
        for (const way of [-1, 1])
            for (const up of [1, -1])
                mesh.quad(
                    'heavenWhite',
                    [
                        from,
                        to,
                        [to[0] + 0.12, to[1] + 0.05, to[2] + way * next],
                        [from[0] + 0.12, from[1] + 0.05, from[2] + way * wide],
                    ],
                    [0, up, 0],
                );
    }
};

/**
 * A pair of scales as tall as the hall, worked in gold. A house with its lamps lit stands on one pan and a feather lies on
 * the other, and the beam is all but level: it has been making up its mind for a long time.
 */
const greatScales: Archetype = {
    zone: 'celestial',
    label: 'The weighing',
    weight: 1.5,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, mesh, placement, random } = context;
        context.raiseCeiling(12.5);
        const centre: Vec2 = [size / 2, size / 2];
        placement.reserve(rectAround(centre, 1.9));
        const turns = preferredAxis(context) === 'x' ? 1 : 0;
        const side = random.pick([-1, 1]);
        mesh.withoutRefinement(() =>
            context.withFrame({ position: centre, turns, decay: 'whole' }, () => {
                pillar(context);
                mesh.driven(
                    {
                        kind: 'rock',
                        pivot: [0, beam, 0],
                        axis: [0, 0, 1],
                        angle: 0.035,
                        rate: 0.035,
                        phase: random.next(),
                    },
                    () => {
                        balance(context);
                        for (const each of [-1, 1]) pan(context, each);
                        house(context, side);
                        feather(context, -side);
                    },
                );
                for (const reach of [2.6, 2.75, 6.6]) mesh.disc('spireGold', [0, 0], [reach, reach + 0.05], 0.012);
            }),
        );
        context.addCircleCollider(centre, 1.7);
        const [dx, dz] = turns ? [0, 1] : [1, 0];
        context.addLight([centre[0] + dx * 1.5, beam - 1.4, centre[1] + dz * 1.5], {
            color: 0xffe3a8,
            candela: 60,
            behavior: { kind: 'steady' },
        });
        context.addSight(centre, 3, 'wondrous');
    },
};

export const greatScalesArchetypes = { greatScales } satisfies Record<string, Archetype>;
