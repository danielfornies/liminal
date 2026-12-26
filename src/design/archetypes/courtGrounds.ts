import type { ChunkContext } from '../../construction/ChunkContext';
import { addRailing } from '../../construction/elements/fittings';
import { addArmchair } from '../../construction/props/grandProps';
import { addFloorLamp, addSideTable, addSofa } from '../../construction/props/homeProps';
import { addCoffeeTable, addPriceTag, addShowroomPendant } from '../../construction/props/storeProps';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { type Court, courtOf, courtRunsOn } from './courtKit';
import { turnsToward } from './recipes';

/**
 * The open ground under places nobody thinks of as having any: a garden inside a furniture store, and a sewer with its lid off.
 */

/**
 * The garden department: how wide the lawn is mown in stripes, how far off the middle of the court the room set stands on it,
 * and the store's one way round it, arrows and all.
 */
const garden = { stripe: 16 / 6, shift: 3.6, ring: 7.6, arrows: 16, sky: 60 } as const;

/** The lawn mown in stripes from one side of the court to the other. */
const mowLawn = ({ mesh, size }: ChunkContext, isAlongX: boolean): void => {
    for (let index = 1; index * garden.stripe < size; index += 2) {
        const [from, to] = [index * garden.stripe, (index + 1) * garden.stripe];
        const stripe = isAlongX ? { x0: 0, z0: from, x1: size, z1: to } : { x0: from, z0: 0, x1: to, z1: size };
        mesh.level('showLawnDeep', stripe, 0.008);
    }
};

/** The arrows of the store's one way, gone out over the grass and round the room set for ever. */
const markWay = ({ mesh, size }: ChunkContext, [x, z]: Vec2, hand: 1 | -1): void => {
    for (let index = 0; index < garden.arrows; index++) {
        const angle = (index / garden.arrows) * Math.PI * 2;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const at: Vec2 = [x + cos * garden.ring, z + sin * garden.ring];
        if (at[0] < 0 || at[0] >= size || at[1] < 0 || at[1] >= size) continue;

        const point = ([along, across]: Vec2): Vec2 => [
            at[0] - sin * hand * along - cos * across,
            at[1] + cos * hand * along - sin * across,
        ];
        const outline: Vec2[] = [
            [-0.55, -0.11],
            [0.1, -0.11],
            [0.1, -0.32],
            [0.55, 0],
            [0.1, 0.32],
            [0.1, 0.11],
            [-0.55, 0.11],
        ];
        mesh.polygon('signOrange', outline.map(point), 0.016);
    }
};

/** The department's sign, hung on two wires from nothing at all, its lettering worn to blocks. */
const hangSign = ({ mesh }: ChunkContext, [x, z]: Vec2, bottom: number): void => {
    const [half, tall] = [1.7, 0.62];
    mesh.box('signOrange', [x - half, bottom, z - 0.035], [x + half, bottom + tall, z + 0.035]);
    for (let letter = -half + 0.22; letter < half - 0.4; letter += 0.36)
        mesh.box('plasticWhite', [x + letter, bottom + 0.18, z - 0.04], [x + letter + 0.26, bottom + 0.44, z + 0.04]);
    for (const wire of [-half + 0.3, half - 0.3])
        mesh.tube('metalDark', [x + wire, bottom + tall, z], [x + wire, garden.sky, z], 0.008, 3);
};

/**
 * A room set exactly as it stands on the shop floor, rug, sofa, armchair and lamps, a ticket to each, out on the grass, with
 * its sign and its pendant hung from the sky.
 */
const dressSet = (context: ChunkContext): void => {
    const { mesh } = context;
    mesh.box('sofaOat', [-2.7, 0.008, -1.9], [2.7, 0.026, 2]);
    mesh.box('signOrange', [-2.82, 0.008, -2.02], [2.82, 0.02, 2.12], ['bottom']);
    addSofa(context, { position: [0, -1.25], turns: 0 }, 'velvet', 2.4);
    addCoffeeTable(context, { position: [0, 0.15], turns: 0 }, [1.2, 0.65]);
    addArmchair(context, { position: [1.95, 0.25], turns: 3 }, 'velvet');
    addSideTable(context, { position: [1.75, -1.3], turns: 0 }, 'teak');
    addFloorLamp(context, { position: [-1.75, -1.35], turns: 0 });
    for (const at of [
        [-2.25, 1.55],
        [1.45, -0.75],
        [2.35, 1.1],
    ] satisfies Vec2[])
        addPriceTag(context, { position: at, turns: 0 });
    addShowroomPendant(context, [0, 0.15], 2.25, { shade: 'signOrange', lit: true, castsLight: true });
    mesh.tube('rubber', [0, 2.5, 0.15], [0, garden.sky, 0.15], 0.006, 3);
    hangSign(context, [0, -2.05], 3.1);
};

export const gardenDepartment: Archetype = {
    zone: 'courtyard',
    label: 'Garden department',
    weight: 1,
    courtOf: ['furnitureStore'],
    build: (context) => {
        context.finishIn({ floor: 'showLawn' });
        context.standFronts(9);
        context.standAlone();
        const { middle, shared, first } = courtOf(context);
        const centre: Vec2 = [middle[0] - garden.shift, middle[1] - garden.shift];
        mowLawn(context, shared.chance(0.5));
        markWay(context, centre, shared.pick([1, -1]));
        const turns = turnsToward(
            shared.pick<Vec2>([
                [1, 0],
                [0, 1],
            ]),
        );
        if (!first) return;

        context.placement.claim(rectAround(centre, 3.2), { ignoreOpenEdges: true });
        context.withFrame({ position: centre, turns }, () => dressSet(context));
        context.addSight(centre, 3);
    },
};

/**
 * The storm channel, in metres across from the court's side wall and along from its end wall: the walk at the top, the foot of
 * the sloped side, how deep the bed lies, the apron at each end that it runs in under, and the half width of the thread of water.
 */
const channel = { walk: 3.4, toe: 9.6, depth: 3, apron: 3.6, thread: 0.9, sink: 0.14 } as const;

/** A quarter of the channel: `place` takes metres along it and across to a point of the chunk. */
type Reach = {
    court: Court;
    place: (along: number, across: number) => Vec2;
    at: (along: number, up: number, across: number) => Vec3;
};

const reachOf = (court: Court, isSwapped: boolean): Reach => {
    const place = (along: number, across: number): Vec2 =>
        isSwapped ? court.point(across, along) : court.point(along, across);
    return {
        court,
        place,
        at: (along, up, across) => {
            const [x, z] = place(along, across);
            return [x, up, z];
        },
    };
};

/** The bed, its two sloped sides being one to a quarter, and the thread of water down the middle of it. */
const castBed = (context: ChunkContext, { place, at }: Reach): void => {
    const { mesh, size } = context;
    const { walk, toe, depth, apron, thread, sink } = channel;
    const slope: [Vec3, Vec3, Vec3, Vec3] = [
        at(apron, 0, walk),
        at(size, 0, walk),
        at(size, -depth, toe),
        at(apron, -depth, toe),
    ];
    const [ax, , az] = at(apron, 0, 0);
    const [bx, , bz] = at(apron, 0, 1);
    mesh.quad('boardConcrete', slope, [(bx - ax) * 0.45, 0.9, (bz - az) * 0.45]);
    context.addFloorPolygon(slope);
    const flats = [
        { across: [toe, size - thread], level: -depth, material: 'polishedConcrete' },
        { across: [size - thread, size], level: -depth - sink, material: 'sewerSlime' },
    ] as const;
    for (const { across, level, material } of flats) {
        const [a, b] = [place(apron, across[0]), place(size, across[1])];
        const flat = {
            x0: Math.min(a[0], b[0]),
            z0: Math.min(a[1], b[1]),
            x1: Math.max(a[0], b[0]),
            z1: Math.max(a[1], b[1]),
        };
        mesh.level(material, flat, level);
        context.addFloorRegion(flat, level, level < -depth);
        if (level < -depth) mesh.level('mirrorPond', flat, -depth - 0.03);
    }
};

/** The joints between the pours of the side, and the dirty line the last storm left along it. */
const stain = ({ mesh, size }: ChunkContext, { at }: Reach): void => {
    const { walk, toe, depth, apron } = channel;
    const onSlope = (along: number, share: number): Vec3 =>
        at(along, -depth * share + 0.012, walk + (toe - walk) * share);
    const band = (from: number, to: number, [high, low]: Vec2, material: 'sewerSlime' | 'metalDark') =>
        mesh.quad(material, [onSlope(from, high), onSlope(to, high), onSlope(to, low), onSlope(from, low)], [0, 1, 0]);
    band(apron, size, [0.42, 0.5], 'sewerSlime');
    band(apron, size, [0.9, 1], 'sewerSlime');
    for (let along = apron + 4; along < size; along += 4) band(along, along + 0.05, [0, 1], 'metalDark');
};

/** The headwall the channel runs in under, two square black mouths in each half of it. */
const castHeadwall = (context: ChunkContext, { place, at }: Reach): void => {
    const { mesh, size } = context;
    const { walk, toe, depth, apron } = channel;
    const [x0, , z0] = at(apron, 0, 0);
    const [x1, , z1] = at(apron + 1, 0, 0);
    const facing: Vec3 = [x1 - x0, 0, z1 - z0];
    mesh.quad(
        'boardConcrete',
        [at(apron, 0, walk), at(apron, -depth, toe), at(apron, -depth, size), at(apron, 0, size)],
        facing,
    );
    const block = (material: 'concrete' | 'darkPaint', [from, to]: Vec2, [low, high]: Vec2, out: number) => {
        const [a, b] = [place(apron, from), place(apron + out, to)];
        mesh.box(
            material,
            [Math.min(a[0], b[0]), low, Math.min(a[1], b[1])],
            [Math.max(a[0], b[0]), high, Math.max(a[1], b[1])],
        );
    };
    for (const from of [toe + 0.3, toe + 3.45]) block('darkPaint', [from, from + 2.7], [-depth, -0.8], 0.03);
    for (const from of [toe, toe + 3, size - 0.3])
        block('concrete', [from, Math.min(size, from + 0.45)], [-depth, -0.55], 0.4);
    block('concrete', [toe - 0.6, size], [-0.8, -0.35], 0.5);
};

/** A limb of the drowned tree, from and to (metres along, over the bed, across), and how thick at each end. */
const limbs: readonly [Vec3, Vec3, Vec2][] = [
    // The trunk, lying up against the headwall with its root plate in the air.
    [
        [0.9, 2.5, 10.7],
        [2.6, 0.9, 12.6],
        [0.55, 0.46],
    ],
    [
        [2.6, 0.9, 12.6],
        [5.6, 0.45, 14.9],
        [0.46, 0.24],
    ],
    // The roots.
    [
        [0.9, 2.5, 10.7],
        [0.3, 3.9, 9.9],
        [0.26, 0.03],
    ],
    [
        [0.9, 2.5, 10.7],
        [0.5, 1.2, 9.6],
        [0.24, 0.03],
    ],
    [
        [0.9, 2.5, 10.7],
        [0.25, 3.4, 11.8],
        [0.22, 0.03],
    ],
    [
        [0.9, 2.5, 10.7],
        [1.6, 3.6, 10],
        [0.2, 0.02],
    ],
    [
        [0.9, 2.5, 10.7],
        [0.2, 2.2, 9.6],
        [0.2, 0.02],
    ],
    // The boughs, broken short.
    [
        [2.6, 0.9, 12.6],
        [3.4, 2.7, 13.2],
        [0.22, 0.07],
    ],
    [
        [3.4, 2.7, 13.2],
        [3.1, 3.7, 14],
        [0.07, 0.01],
    ],
    [
        [3.4, 2.7, 13.2],
        [4.5, 3.3, 13],
        [0.06, 0.01],
    ],
    [
        [4.1, 0.7, 13.7],
        [6, 1.9, 13],
        [0.18, 0.03],
    ],
    [
        [5, 0.55, 14.5],
        [6.9, 1.3, 15.6],
        [0.15, 0.02],
    ],
    [
        [5.6, 0.45, 14.9],
        [7.6, 0.2, 15.7],
        [0.2, 0.02],
    ],
];

/** A whole tree come down the channel in some storm and jammed across the mouths, roots and all. */
const jamTree = (context: ChunkContext, { place, at }: Reach): void => {
    const { depth, apron } = channel;
    for (const [from, to, radii] of limbs) {
        const [a, b] = [from, to].map(([along, up, across]) => at(apron + along, up - depth, across));
        context.mesh.taperedTube('bark', a, b, radii, 7);
        if (radii[1] > 0.03) continue;

        // Every bough and root that thins to nothing forks on its way out.
        const middle = a.map((value, axis) => (value + b[axis]) / 2) as Vec3;
        for (const [aside, rise] of [
            [0.55, 0.35],
            [-0.45, 0.6],
        ]) {
            const tip: Vec3 = [b[0] + aside, b[1] + rise, b[2] - aside];
            context.mesh.taperedTube('bark', middle, tip, [radii[0] * 0.35, 0.008], 4);
        }
    }
    context.addSegmentCollider(place(apron + 0.9, 10.7), place(apron + 5.6, 14.9), 0.45, {
        bottom: -depth,
        top: -depth + 1.6,
    });
};

/** Sinks a quarter of the channel into the court, walled off wherever the court does not run on. */
const digChannel = (context: ChunkContext, reach: Reach): void => {
    const { size, mesh } = context;
    const { walk, depth, apron } = channel;
    const { court, place } = reach;
    const [a, b] = [place(apron, walk), place(size, size)];
    context.floorHoles.push({
        x0: Math.min(a[0], b[0]),
        z0: Math.min(a[1], b[1]),
        x1: Math.max(a[0], b[0]),
        z1: Math.max(a[1], b[1]),
    });
    for (const side of court.inward)
        if (courtRunsOn(context, side)) context.hollowThrough.add(side);
        else {
            const isAlong = side === 'w' || side === 'e';
            const edge = side === 'w' || side === 'n' ? 0 : size;
            const [u, v] = [
                isAlong ? [edge - 0.02, edge + 0.02] : [a[0], b[0]],
                isAlong ? [a[1], b[1]] : [edge - 0.02, edge + 0.02],
            ];
            mesh.box(
                'boardConcrete',
                [Math.min(...u), -depth - 0.2, Math.min(...v)],
                [Math.max(...u), 0, Math.max(...v)],
            );
        }
};

export const stormChannel: Archetype = {
    zone: 'courtyard',
    label: 'Storm channel',
    weight: 1,
    courtOf: ['sewer'],
    build: (context) => {
        const { size } = context;
        context.finishIn({ floor: 'boardConcrete' });
        context.standFronts(12);
        context.standAlone();
        const court = courtOf(context);
        const isSwapped = court.shared.chance(0.5);
        const reach = reachOf(court, isSwapped);
        digChannel(context, reach);
        castBed(context, reach);
        stain(context, reach);
        castHeadwall(context, reach);
        addRailing(
            context,
            reach.place(channel.apron - 0.1, channel.walk + 0.7),
            reach.place(channel.apron - 0.1, size),
            0,
            {
                material: 'metalRust',
            },
        );
        const [cornerX, cornerZ] = court.point(0, 0);
        const [end, half] = isSwapped ? [cornerZ, cornerX] : [cornerX, cornerZ];
        if (half > 0 || end > 0 !== court.shared.chance(0.5)) return;

        jamTree(context, reach);
        context.addSight(reach.place(channel.apron + 2.5, 13), 2.5);
    },
};
