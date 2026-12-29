import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addLeaf, addRosette } from '../elements/leaves';
import { addLimb, trunkFoot, wanderingPath } from '../elements/nature';
import type { Quad } from '../quads';

/**
 * What is grown under glass: tree ferns and bananas, the ferns and broad leaves under them, columns and barrels of
 * cactus standing in gravel, and orchids in rows of pots, each with its label.
 */

/** A fern growing out of the ground, `size` its longest fronds. Nothing to stop anyone walking through. */
export const addFernClump = (context: ChunkContext, placement: PropPlacement, size: number): void =>
    context.withFrame(placement, () =>
        addRosette(context, 'fernFrond', [0, 0.02, 0], {
            leaves: context.random.integer(8, 12),
            length: [size * 0.75, size],
            width: size * 0.36,
            rise: [1.35, 0.55],
            droop: [0.9, 1.7],
            fold: 0.2,
            segments: 4,
        }),
    );

/** A tree fern: a dark shaggy trunk and a wheel of fronds over it as wide as a room, its young ones still curled. */
export const addTreeFern = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const top: Vec3 = [random.range(-0.25, 0.25), height, random.range(-0.25, 0.25)];
        const trunk = wanderingPath(context, trunkFoot(context, 0.26, 0.15), top, { steps: 3, wander: 0.05 });
        addLimb(context, 'peat', trunk, { radii: [0.2, 0.13], flare: 0.4, gnarl: 0.16, sides: 7, rings: 7 });
        addRosette(context, 'fernFrond', [top[0], top[1] - 0.05, top[2]], {
            leaves: random.integer(14, 18),
            length: [1.7, 2.4],
            width: 0.85,
            rise: [1.05, 0.1],
            droop: [0.9, 1.5],
            fold: 0.15,
            segments: 5,
        });
        for (let curled = random.integer(2, 4); curled > 0; curled--) {
            const [angle, tall] = [random.range(0, Math.PI * 2), random.range(0.35, 0.6)];
            const [x, z] = [top[0] + Math.cos(angle) * 0.1, top[2] + Math.sin(angle) * 0.1];
            mesh.taperedTube('leafPale', [x, height, z], [x, height + tall, z], [0.02, 0.014], 4);
            mesh.torus('leafPale', [x, height + tall, z + 0.05], 0.05, 0.016, { axis: 'x' });
        }
        context.addCircleCollider([0, 0], 0.24);
    });

/** A banana plant: a green stem of old leaf bases, and leaves longer than a person arching out of its top, torn. */
export const addBanana = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const lean: Vec2 = [random.range(-0.25, 0.25), random.range(-0.25, 0.25)];
        mesh.taperedTube('leafPale', [0, 0, 0], [lean[0], height, lean[1]], [0.15, 0.08], 8);
        addRosette(context, 'bananaLeaf', [lean[0], height - 0.1, lean[1]], {
            leaves: random.integer(7, 9),
            length: [1.8, 2.6],
            width: 0.72,
            rise: [1.4, 0.45],
            droop: [0.8, 1.9],
            fold: 0.3,
            segments: 5,
        });
        context.addCircleCollider([0, 0], 0.2);
    });

/**
 * A traveller's palm: a ringed trunk, and over it one flat fan of leaves like a peacock's tail, each a blade as long as a
 * person on a stalk as long again. The fan stands across z.
 */
export const addTravellersPalm = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        addLimb(
            context,
            'bark',
            [
                [0, -0.05, 0],
                [0, height, 0],
            ],
            { radii: [0.24, 0.19], flare: 0.5, gnarl: 0.05, sides: 9 },
        );
        const leaves = 21;
        for (let leaf = 0; leaf < leaves; leaf++) {
            const angle = 0.12 + (leaf / (leaves - 1)) * (Math.PI - 0.24) + random.range(-0.03, 0.03);
            const [c, s] = [Math.cos(angle), Math.sin(angle)];
            const depth = (leaf % 2 ? 1 : -1) * 0.05;
            // The stalks are packed one over the next at the heart of the fan, as wide as a hand there.
            const [from, to] = [0.1, random.range(1.7, 2.1)].map(
                (reach): Vec3 => [c * reach, height - 0.15 + (leaf % 2) * 0.06 + s * reach, depth],
            );
            mesh.taperedTube('leafPale', from, to, [0.075, 0.028], 5);
            addLeaf(context, 'bananaLeaf', to, {
                heading: c > 0 ? 0 : Math.PI,
                rise: Math.min(angle, Math.PI - angle),
                droop: random.range(0.25, 0.7),
                length: random.range(1.9, 2.4),
                width: 0.62,
                fold: 0.25,
                roll: (c > 0 ? 1 : -1) * (Math.PI / 2 - 0.35),
                segments: 5,
            });
        }
        context.addCircleCollider([0, 0], 0.3);
    });

/** A clump of broad leaves on long stalks, as a fan palm's or a climber's, `height` to its tallest. */
export const addStalkedClump = (
    context: ChunkContext,
    placement: PropPlacement,
    leaf: 'fanLeaf' | 'splitLeaf',
    height: number,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const stalks = random.integer(7, 10);
        const start = random.range(0, Math.PI * 2);
        const blade = leaf === 'fanLeaf' ? 0.95 : 0.7;
        for (let stalk = 0; stalk < stalks; stalk++) {
            const heading = start + stalk * 2.4;
            const age = stalk / stalks;
            const tall = height * (1 - age * 0.6) * random.range(0.85, 1);
            const out = height * (0.12 + age * 0.5);
            const end: Vec3 = [Math.cos(heading) * out, tall, Math.sin(heading) * out];
            mesh.taperedTube('leafPale', [0, 0, 0], end, [0.016, 0.01], 4);
            const long = blade * random.range(0.8, 1.1);
            addLeaf(context, leaf, end, {
                heading,
                rise: 0.35 - age * 0.5,
                droop: 0.9,
                length: long,
                width: long * (leaf === 'fanLeaf' ? 1.05 : 0.85),
                fold: 0.12,
                segments: 3,
            });
        }
    });

/** How round a ribbed trunk is at each height, from `[radius, height]` at its foot to its crown. */
type RibbedOptions = { at: Vec3; profile: readonly Vec2[]; ribs: number; depth: number };

/** A ribbed body of cactus: its section a star of deep ribs, following `profile` from foot to crown. */
const addRibbed = (context: ChunkContext, { at: [x, y, z], profile, ribs, depth }: RibbedOptions): void => {
    const { mesh } = context;
    const around = ribs * 2;
    const point = ([radius, height]: Vec2, step: number): Vec3 => {
        const angle = (step / around) * Math.PI * 2;
        const reach = radius * (step % 2 ? 1 - depth : 1);
        return [x + Math.cos(angle) * reach, y + height, z + Math.sin(angle) * reach];
    };
    for (let ring = 0; ring + 1 < profile.length; ring++) {
        const [low, high] = [profile[ring], profile[ring + 1]];
        const lean = Math.atan2(low[0] - high[0], high[1] - low[1]);
        for (let step = 0; step < around; step++) {
            const corners: Quad = [point(low, step), point(low, step + 1), point(high, step + 1), point(high, step)];
            // Each face of a rib turned well aside, so the ribs show by their shade.
            const angle = ((step + 0.5) / around) * Math.PI * 2 + (step % 2 ? -0.7 : 0.7);
            mesh.quad('cactusGreen', corners, [
                Math.cos(angle) * Math.cos(lean),
                Math.sin(lean),
                Math.sin(angle) * Math.cos(lean),
            ]);
        }
    }
};

/** The profile of a column `radius` thick and `height` tall, drawn in at its foot and rounded over at its top. */
const columnProfile = (radius: number, height: number): Vec2[] => [
    [radius * 0.82, 0],
    [radius, height * 0.18],
    [radius * 0.97, height * 0.6],
    [radius * 0.9, height - radius],
    [radius * 0.62, height - radius * 0.35],
    [0.01, height],
];

/** A column cactus as thick as a person, taller than two, holding up its arms or bare of any. */
export const addColumnCactus = (
    context: ChunkContext,
    placement: PropPlacement,
    { height, arms }: { height: number; arms: number },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const radius = 0.13 + height * 0.035;
        const body = { ribs: 13, depth: 0.2 };
        addRibbed(context, { at: [0, 0, 0], profile: columnProfile(radius, height), ...body });
        const start = random.range(0, Math.PI * 2);
        for (let arm = 0; arm < arms; arm++) {
            const heading = start + arm * 2.4;
            const [from, thick] = [height * random.range(0.3, 0.52), radius * 0.62];
            const out = radius + thick + random.range(0.14, 0.3);
            const elbow: Vec3 = [Math.cos(heading) * out, from + 0.12, Math.sin(heading) * out];
            mesh.taperedTube('cactusGreen', [0, from, 0], elbow, [thick * 0.8, thick * 0.92], 9);
            mesh.sphere('cactusGreen', elbow, thick * 0.95, 9);
            const tall = random.range(0.3, 0.48) * height;
            addRibbed(context, { at: elbow, profile: columnProfile(thick, tall), ribs: 9, depth: 0.2 });
        }
        context.addCircleCollider([0, 0], radius + 0.05);
    });

/** A golden barrel cactus, round as a ball and ribbed, a pale woolly crown sunk in its top. */
export const addBarrelCactus = (context: ChunkContext, placement: PropPlacement, radius: number): void =>
    context.withFrame(placement, () => {
        const profile = Array.from({ length: 8 }, (_, ring): Vec2 => {
            const angle = -0.75 + (ring / 7) * (Math.PI / 2 + 0.75);
            return [Math.max(0.01, Math.cos(angle) * radius), (Math.sin(angle) + 0.68) * radius];
        });
        addRibbed(context, { at: [0, 0, 0], profile, ribs: 21, depth: 0.13 });
        context.mesh.ellipsoid('fairCream', [0, radius * 1.62, 0], [radius * 0.3, radius * 0.09, radius * 0.3]);
        context.addCircleCollider([0, 0], radius, { top: radius * 1.7 });
    });

/** An agave: a rosette of thick blue-green blades, each as long as an arm and pointed at its end. */
export const addAgave = (context: ChunkContext, placement: PropPlacement, size: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const blades = 20;
        const start = random.range(0, Math.PI * 2);
        for (let blade = 0; blade < blades; blade++) {
            const heading = start + blade * 2.4;
            const rise = 1.4 - (blade / blades) * 1.15;
            const long = size * (0.7 + 0.3 * Math.min(1, blade / 8));
            const up: Vec3 = [Math.cos(heading) * Math.cos(rise), Math.sin(rise), Math.sin(heading) * Math.cos(rise)];
            mesh.taperedTube(
                'agaveBlue',
                [up[0] * 0.05, 0.04 + up[1] * 0.05, up[2] * 0.05],
                [up[0] * long * 0.5, up[1] * long * 0.5 + 0.04, up[2] * long * 0.5],
                [size * 0.085, size * 0.075],
                5,
            );
            mesh.taperedTube(
                'agaveBlue',
                [up[0] * long * 0.5, up[1] * long * 0.5 + 0.04, up[2] * long * 0.5],
                [up[0] * long, up[1] * long * 1.06 + 0.04, up[2] * long],
                [size * 0.075, 0.004],
                5,
            );
        }
        context.addCircleCollider([0, 0], size * 0.35, { top: size * 0.7 });
    });

/** How a barrel tub is made: how wide its mouth is, how high it stands and how full of soil it is kept. */
const tub = { radius: 0.62, height: 0.78, soil: 0.68 } as const;

/** Half a barrel standing on the floor full of soil, its staves held by three iron hoops. Returns how high its soil lies. */
export const addBarrelTub = (context: ChunkContext, placement: PropPlacement): number => {
    const { mesh } = context;
    const { radius, height, soil } = tub;
    const at = (share: number): number => radius * (0.82 + 0.18 * Math.sin((0.15 + share * 0.55) * Math.PI));
    context.withFrame(placement, () => {
        const staves = [0, 0.33, 0.66, 1].map((share): Vec2 => [at(share), share * height]);
        mesh.lathe('plankOld', [0, 0, 0], [...staves, [radius * 0.88, height], [radius * 0.86, soil]], 16);
        mesh.cylinder('peat', [0, 0], radius * 0.9, [soil - 0.04, soil], { segments: 12 });
        for (const share of [0.14, 0.5, 0.86])
            mesh.lathe(
                'gardenIron',
                [0, share * height, 0],
                [
                    [at(share) + 0.004, -0.03],
                    [at(share) + 0.016, -0.03],
                    [at(share) + 0.016, 0.03],
                    [at(share) + 0.004, 0.03],
                ],
                16,
            );
        context.addCircleCollider([0, 0], radius, { top: height });
    });
    return soil;
};

/** A terracotta pot, `radius` across its rim, full of dark soil. */
const addPot = (context: ChunkContext, radius: number): number => {
    const { mesh } = context;
    const tall = radius * 1.9;
    mesh.lathe(
        'terracotta',
        [0, 0, 0],
        [
            [radius * 0.68, 0],
            [radius * 0.92, tall * 0.78],
            [radius, tall * 0.78],
            [radius, tall],
            [radius * 0.86, tall],
            [radius * 0.84, tall * 0.88],
        ],
        7,
    );
    const soil = radius * 0.6;
    mesh.box('peat', [-soil, tall * 0.8, -soil], [soil, tall * 0.9, soil], ['bottom', 'n', 'e', 's', 'w']);
    return tall;
};

/** From how many metres to its chunk the writing on a pot's label shows. */
const inkWithin = 8;

/** The label stuck in a pot: a white tally on a stalk, a line of ink across it. */
const addPlantLabel = (context: ChunkContext, foot: Vec3): void => {
    const { mesh } = context;
    const [x, y, z] = foot;
    mesh.box('heavenWhite', [x - 0.035, y, z - 0.002], [x + 0.035, y + 0.11, z + 0.002]);
    mesh.within(inkWithin, () => {
        mesh.box('inkBlack', [x - 0.024, y + 0.075, z + 0.002], [x + 0.024, y + 0.083, z + 0.003]);
        mesh.box('inkBlack', [x - 0.024, y + 0.055, z + 0.002], [x + 0.012, y + 0.061, z + 0.003]);
    });
};

/** One of an orchid's thick strap leaves, lying out over the rim of its pot at `top`. */
const strapLeaf = ({ mesh }: ChunkContext, top: number, heading: number): void => {
    const at = (out: number, side: number, y: number): Vec3 => [
        Math.cos(heading) * out - Math.sin(heading) * side,
        top + y,
        Math.sin(heading) * out + Math.cos(heading) * side,
    ];
    for (const [near, far] of [
        [
            [0.01, 0.018, 0],
            [0.12, 0.034, 0.045],
        ],
        [
            [0.12, 0.034, 0.045],
            [0.23, 0.006, 0.015],
        ],
    ]) {
        const blade: Quad = [
            at(near[0], -near[1], near[2]),
            at(far[0], -far[1], far[2]),
            at(far[0], far[1], far[2]),
            at(near[0], near[1], near[2]),
        ];
        mesh.quad('leaf', blade, [0, 1, 0]);
        mesh.quad('leaf', blade, [0, -1, 0]);
    }
};

/**
 * An orchid in its pot, facing +z: four strap leaves, one stem arching over and seven white flowers along it, looking the
 * way it faces. Without `flowering`, the pot stands empty but for its label.
 */
export const addOrchidPot = (context: ChunkContext, placement: PropPlacement, flowering = true): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const top = addPot(context, 0.105);
        addPlantLabel(context, [0.06, top * 0.9, 0.08]);
        if (!flowering) return;

        for (const heading of [0.35, Math.PI - 0.35, -0.5, Math.PI + 0.5]) strapLeaf(context, top, heading);
        // The stem goes up behind the pot and arches forward over it, its flowers hung along the arch.
        const stem = (t: number): Vec3 => [
            Math.sin(t * 1.4) * 0.03,
            top + 0.56 * Math.sin(Math.min(1, t * 1.12) * (Math.PI / 2)) - Math.max(0, t - 0.75) * 0.16,
            -0.03 + 0.32 * t ** 2.4,
        ];
        for (let step = 0; step < 6; step++) mesh.tube('leafPale', stem(step / 6), stem((step + 1) / 6), 0.0035, 3);
        for (let flower = 0; flower < 7; flower++) {
            const [x, y, z] = stem(0.52 + flower * 0.08);
            const size = 0.052 - flower * 0.003;
            const [fx, fz] = [x + (flower % 2 ? 0.036 : -0.036), z + 0.012];
            for (const [dx, dy, wide, high] of [
                [-0.8, 0.1, 1, 0.8],
                [0.8, 0.1, 1, 0.8],
                [0, 0.9, 0.55, 0.95],
                [-0.5, -0.75, 0.5, 0.8],
                [0.5, -0.75, 0.5, 0.8],
            ])
                mesh.box(
                    'heavenWhite',
                    [fx + (dx - wide * 0.55) * size, y + (dy - high * 0.55) * size, fz],
                    [fx + (dx + wide * 0.55) * size, y + (dy + high * 0.55) * size, fz + 0.003],
                    ['top', 'bottom', 'e', 'w', 'n'],
                );
            mesh.box(
                'fairPlum',
                [fx - size * 0.28, y - size * 0.4, fz + 0.003],
                [fx + size * 0.28, y + size * 0.1, fz + 0.012],
                ['top', 'bottom', 'e', 'w', 'n'],
            );
        }
    });
