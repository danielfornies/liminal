import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import { addParkedCar } from '../../construction/props/car';
import { edgeOpeningTop } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { sides } from '../../types/world';
import type { Archetype } from './archetype';
import { randomTurns } from './recipes';
import { claimClear } from './schoolKit';

const paints = [
    'paintRed',
    'paintBlue',
    'enamelGreen',
    'plasticWhite',
    'roomSetMustard',
    'darkPaint',
    'metalPaint',
] as const;
const tower = { storeys: 7, storey: 2.35, berths: 12, inner: 5.1 };

/** The side of a car in profile, `[along, height]`, nose first, seen from the hall as it stands in its berth. */
const profile: readonly Vec2[] = [
    [0, 0.35],
    [0, 0.72],
    [1.1, 0.86],
    [1.65, 1.36],
    [2.5, 1.38],
    [2.5, 0.35],
];

/** A car nosed into its berth far overhead: a bonnet, a dark windscreen, two lamps, no more than can be made out. */
const berthedCar = (context: ChunkContext, paint: MaterialKey, lit: boolean): void => {
    const { mesh } = context;
    const half = 0.82;
    const point = ([along, height]: Vec2, x: number): Vec3 => [x, height, -along];
    for (let edge = 0; edge < profile.length - 2; edge++) {
        const [a, b] = [profile[edge], profile[edge + 1]];
        const [along, up] = [b[0] - a[0], b[1] - a[1]];
        const length = Math.hypot(along, up);
        mesh.quad(
            edge === 2 ? 'screen' : paint,
            [point(a, -half), point(a, half), point(b, half), point(b, -half)],
            [0, along / length, up / length],
        );
    }
    for (const side of [-1, 1]) {
        const flank = (a: Vec2, b: Vec2, c: Vec2, d: Vec2) =>
            mesh.quad(
                paint,
                [point(a, side * half), point(b, side * half), point(c, side * half), point(d, side * half)],
                [side, 0, 0],
            );
        flank(profile[0], profile[1], profile[2], [1.1, 0.35]);
        flank([1.1, 0.35], profile[2], [2.5, 0.86], profile[5]);
        mesh.box('rubber', [side * half - 0.1, 0, -0.95], [side * half + 0.1, 0.6, -0.35]);
        mesh.box(lit ? 'lampWindow' : 'chrome', [side * 0.6 - 0.14, 0.52, 0], [side * 0.6 + 0.14, 0.68, 0.03], ['n']);
    }
    mesh.box('chrome', [-0.84, 0.36, 0], [0.84, 0.46, 0.05], ['n']);
};

/** The ring of berths, storey over storey: ledges, posts between the cars, and a car in most of them. */
const berths = (context: ChunkContext, centre: Vec2, first: number): void => {
    const { mesh, random } = context;
    const step = (Math.PI * 2) / tower.berths;
    const apothem = tower.inner;
    const corner = apothem / Math.cos(step / 2);
    for (let storey = 0; storey < tower.storeys; storey++) {
        const floor = first + storey * tower.storey;
        for (let berth = 0; berth < tower.berths; berth++) {
            const angle = berth * step;
            const [a, b] = [polar(centre, angle - step / 2, corner), polar(centre, angle + step / 2, corner)];
            const [c, d] = [
                polar(centre, angle + step / 2, corner + 2.6),
                polar(centre, angle - step / 2, corner + 2.6),
            ];
            mesh.prism('garageConcrete', [a, b, c, d], [floor - 0.2, floor]);
            mesh.tube('ledAmber', [a[0], floor - 0.1, a[1]], [b[0], floor - 0.1, b[1]], 0.025, 4);
            mesh.box(
                'streakedConcrete',
                [a[0] - 0.09, floor, a[1] - 0.09],
                [a[0] + 0.09, floor + tower.storey - 0.2, a[1] + 0.09],
                ['top', 'bottom'],
            );
            const back: [Vec3, Vec3, Vec3, Vec3] = [
                [c[0], floor, c[1]],
                [d[0], floor, d[1]],
                [d[0], floor + tower.storey - 0.2, d[1]],
                [c[0], floor + tower.storey - 0.2, c[1]],
            ];
            mesh.quad('streakedConcrete', back, [-Math.cos(angle), 0, -Math.sin(angle)]);
            if (random.chance(0.16)) continue;

            const position = polar(centre, angle, apothem + 0.12);
            // The car's nose, its frame's +z, looks in at the middle of the hall.
            const yaw = Math.atan2(centre[0] - position[0], centre[1] - position[1]);
            mesh.withFrame(
                { position, turns: 0, pose: { yaw } },
                () => berthedCar(context, random.pick(paints), random.chance(0.12)),
                floor,
            );
        }
    }
};

/** The lift that brings them down: a mast up the middle, and an arm that stopped with a berth's pallet held out. */
const carLift = (context: ChunkContext, centre: Vec2, first: number): void => {
    const { mesh, random, ceilingHeight } = context;
    const [x, z] = centre;
    for (const [dx, dz] of [
        [-0.45, -0.45],
        [0.45, -0.45],
        [0.45, 0.45],
        [-0.45, 0.45],
    ])
        mesh.box(
            'hazardYellow',
            [x + dx - 0.07, 2.6, z + dz - 0.07],
            [x + dx + 0.07, ceilingHeight, z + dz + 0.07],
            ['top'],
        );
    for (let brace = 2.8; brace < ceilingHeight - 1.2; brace += 1.2)
        for (const [from, to] of [
            [
                [-0.45, -0.45],
                [0.45, -0.45],
            ],
            [
                [0.45, 0.45],
                [-0.45, 0.45],
            ],
        ])
            mesh.tube('metalDark', [x + from[0], brace, z + from[1]], [x + to[0], brace + 1.1, z + to[1]], 0.03, 4);
    const height = first + random.integer(1, 3) * tower.storey;
    mesh.withFrame(
        {
            position: centre,
            turns: 0,
            pose: { yaw: (random.integer(0, tower.berths - 1) / tower.berths) * Math.PI * 2 },
        },
        () => {
            mesh.box('hazardYellow', [-0.7, -0.5, -0.7], [0.7, -0.15, 4.6]);
            mesh.box('metalDark', [-1, -0.15, 0.9], [1, -0.05, 4.7]);
        },
        height,
    );
};

/**
 * An automatic car park seen from the bottom of its tower: storeys of cars nosed into lit berths in a ring that goes
 * up into the dark, the lift stopped halfway with its arm out, and under it on a turntable the one car it brought.
 */
const carTower: Archetype = {
    zone: 'parking',
    label: 'Car tower',
    weight: 1.5,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { mesh, random, size } = context;
        const centre: Vec2 = [size / 2, size / 2];
        const first = Math.max(3.6, ...sides.map((side) => edgeOpeningTop(context, side) + 0.5));
        context.raiseCeiling(first + tower.storeys * tower.storey + 1);
        context.fitsItsCeiling = true;
        mesh.withoutRefinement(() => {
            berths(context, centre, first);
            carLift(context, centre, first);
        });
        mesh.disc('metalPaint', centre, [0, 3.1], 0.012);
        mesh.disc('hazardYellow', centre, [3.1, 3.3], 0.014);
        if (claimClear(context, rectAround(centre, 2.6), 0))
            addParkedCar(context, { position: centre, turns: randomTurns(random) }, random);
        for (const height of [first - 0.4, first + 5, first + 11])
            context.addLight([centre[0], height, centre[1]], {
                color: 0xffe2b0,
                candela: 26,
                behavior: steadyLight,
                fill: true,
            });
    },
};

export const carTowerArchetypes = { carTower } satisfies Record<string, Archetype>;
