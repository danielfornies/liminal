import { addCarving, mirrored, splinter } from '../../construction/elements/carving';
import { rectKeepout } from '../../construction/elements/rock';
import { rectAround } from '../../shared/rect';
import type { Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { chamberWithPassages, clearings, hubOf } from './cave';
import { carve, dressRock } from './hell';
import { layTrails } from './recipes';

/** The way in under its teeth, half as wide as this, between jaws this far apart from front to back. */
const gullet = { half: 1.45, deep: 1.5 };

/** Half of its face, looking toward +z: jaws like gateposts, cheeks and brow in slanting slabs, a crown of blades. */
const halfOfFace = (): Vec3[][] => [
    // The post of its jaw, and the cheekbone thrown out over it.
    [
        [1.47, 0, 1.25],
        [2.7, 0, 1.05],
        [3, 0, -1.3],
        [1.5, 0, -1.4],
        [1.55, 2.3, 1.05],
        [2.95, 2.7, 0.75],
        [3.1, 2.6, -1],
        [1.6, 2.4, -1.2],
    ],
    [
        [1.15, 2.7, 1.75],
        [2.75, 2.15, 1.15],
        [3.75, 3.95, -0.1],
        [2.2, 4, 1.35],
        [0.95, 3.7, 1.95],
        [1.3, 2.75, -1.1],
        [3, 2.6, -1.2],
    ],
    // The brow: low between the eyes, high and sharp at the temple.
    [
        [0.08, 4.1, 2.65],
        [0.08, 4.75, 2.2],
        [1.7, 4.75, 2.35],
        [3.9, 6.55, 0.5],
        [3, 5.5, 1.5],
        [0.4, 5, 0.9],
        [2.6, 6.1, -0.2],
    ],
    // The temple, falling back from it.
    [
        [2, 4.2, 0.9],
        [3.1, 4, -0.2],
        [3.2, 5.9, -0.3],
        [1.2, 7.1, -0.2],
        [2.6, 3.6, -1.6],
        [1.4, 6.3, -1.7],
        [0.4, 5, 0.9],
    ],
    // Its horns, each in three lengths that turn on themselves like a broken branch.
    [
        [1.3, 6.1, 0.7],
        [2.3, 5.9, 0.3],
        [1.8, 6.5, -0.7],
        [3.35, 7.55, 0.35],
        [3.65, 7.15, 0.1],
        [3.3, 7.35, -0.3],
    ],
    [
        [3.2, 7.6, 0.45],
        [3.75, 7.05, 0.15],
        [3.25, 7.3, -0.35],
        [4.15, 8.65, 0.8],
        [4.35, 8.45, 0.6],
        [4.1, 8.45, 0.45],
    ],
    splinter([4.2, 8.45, 0.62], [3.65, 9.95, 1.95], 0.22),
    // Blades swept back from its cheek and its jaw.
    splinter([3, 4.3, -0.4], [4.95, 5.35, -1.5], 0.42),
    splinter([3, 3.3, -0.3], [4.8, 3.6, -1.35], 0.4),
    splinter([2.8, 1.9, 0.1], [4.25, 2.05, -0.7], 0.36),
    splinter([2.6, 0.9, 0.6], [3.75, 0.5, 1.5], 0.32),
    splinter([0.75, 6.5, 0], [1.05, 8.5, -0.9], 0.4),
];

/** What runs down its middle: the roof of its mouth, the keel of its nose, and the crest over its brow. */
const middleOfFace = (): Vec3[][] => [
    [
        [-1.35, 2.75, 1.6],
        [1.35, 2.75, 1.6],
        [0, 3.05, 2.35],
        [-1.2, 4.2, 1.6],
        [1.2, 4.2, 1.6],
        [-1.5, 2.95, -1.3],
        [1.5, 2.95, -1.3],
        [-1.4, 4.6, -1.3],
        [1.4, 4.6, -1.3],
    ],
    [
        [0, 4.95, 2.1],
        [0, 3.35, 3.15],
        [-0.62, 3.2, 2.05],
        [0.62, 3.2, 2.05],
        [0, 3.05, 2.3],
    ],
    [
        [-2.2, 4.2, 0.9],
        [2.2, 4.2, 0.9],
        [-1.3, 7, -0.1],
        [1.3, 7, -0.1],
        [0, 5, 1.3],
        [-1.9, 4.2, -1.6],
        [1.9, 4.2, -1.6],
        [0, 6.9, -1.5],
    ],
    splinter([0, 6.3, 0.3], [0, 9.3, -1.1], 0.55),
];

/** Its teeth: splinters of every length hung from the roof of the mouth, more down its jaws, and a tusk at each corner. */
const teethOf = (): Vec3[][] => {
    const upper = [0.95, 0.5, 0.78, 0.4, 0.66, 0.46, 0.84, 0.42, 1].map((long, tooth) => {
        const x = -1.24 + tooth * 0.31;
        return splinter([x, 3, 1.75], [x * 0.92, 2.95 - long, 1.95], 0.2);
    });
    const jaws = [0, 1, 2, 3].map((tooth) =>
        splinter(
            [1.52, 0.35 + tooth * 0.5, 1.05 - tooth * 0.12],
            [1.12 + tooth * 0.05, 0.62 + tooth * 0.52, 1.4],
            0.12,
        ),
    );
    return [
        ...upper,
        ...mirrored([
            ...jaws,
            splinter([1.85, 0.05, 1.45], [1.65, 2.3, 2.45], 0.3),
            splinter([1.42, 3, 1.6], [1.22, 1.15, 2.15], 0.3),
        ]),
    ];
};

/** The slits of its eyes, burning in the dark under the brow. */
const eyes = (): Vec3[][] =>
    mirrored([
        [
            [0.55, 4.12, 2.02],
            [2.35, 4.85, 1.72],
            [1.75, 4.28, 1.72],
            [0.6, 4.1, 1.5],
            [2.3, 4.8, 1.3],
        ],
    ]);

/**
 * The mouth of hell as it is painted over church doors: a face as tall as a house, all blades and edges, jaws
 * open to the floor, fire in the slits of its eyes. The way through the cavern goes in between its teeth and out at the back of its throat.
 */
const hellMouth: Archetype = {
    zone: 'hell',
    label: 'The mouth',
    // Too plainly a demon: held back until it is something you have to look at twice.
    weight: 0,
    takesStairs: false,
    build: (context) => {
        const { random, mesh, placement } = context;
        const roof = 10.4;
        context.raiseCeiling(roof + 1.2);
        const hub = hubOf(context, 0.6);
        const trails = layTrails(context, hub, 0.9);
        const turns = random.pick([0, 1, 2, 3] as const);
        // Room to go round it as well as through it.
        const [aside, ahead] = turns % 2 === 0 ? [5, 4.2] : [4.2, 5];
        const cave = carve(context, [
            ...chamberWithPassages(context, { hub, trails, roof, inset: 1.4 }),
            ...clearings([rectKeepout(rectAround(hub, aside, ahead), 0.2)], 6.5),
        ]);
        context.withFrame({ position: hub, turns, elevation: 0, decay: 'whole' }, () => {
            placement.reserve(mesh.toChunkRect({ x0: -3.4, z0: -2, x1: 3.4, z1: 2.3 }));
            addCarving(mesh, 'hellStatue', 'hellMouth:face', () => [...mirrored(halfOfFace()), ...middleOfFace()]);
            addCarving(mesh, 'hellBone', 'hellMouth:teeth', teethOf);
            addCarving(mesh, 'fireGlow', 'hellMouth:eyes', eyes);
            for (const side of [-1, 1])
                context.addBoxCollider({
                    x0: Math.min(side * (gullet.half - 0.02), side * 2.95),
                    z0: -gullet.deep,
                    x1: Math.max(side * (gullet.half - 0.02), side * 2.95),
                    z1: gullet.deep,
                });
            const glow = (at: Vec3, candela: number) =>
                context.addLight(at, { color: 0xff5a14, candela, behavior: { kind: 'fire' } });
            glow([0, 2.3, -1.2], 26);
            glow([0, 3.4, 3.6], 16);
        });
        dressRock(context, cave, trails, {
            spires: [random.integer(2, 4), random.integer(10, 16)],
            stones: random.integer(6, 10),
            bones: random.integer(3, 5),
            cracks: random.integer(2, 4),
            thorns: random.integer(1, 3),
        });
        context.addSight(hub, 3, 'dreadful');
    },
};

export const hellMouthArchetypes = { hellMouth } satisfies Record<string, Archetype>;
