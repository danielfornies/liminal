import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import { ragged } from '../../construction/elements/rock';
import { addTree } from '../../construction/props/forestProps';
import { addFernClump } from '../../construction/props/gardenProps';
import {
    addBamboo,
    addCloudPine,
    addGardenPavilion,
    addHeron,
    addHumpBridge,
    addMossMound,
    addSetStone,
    type MapleColour,
} from '../../construction/props/japaneseProps';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { layGardenPaths, plantThickly } from './gardenKit';
import { cherryStream, hillPavilion } from './japaneseHills';
import { boardHall, viewingRoom } from './japaneseHouses';
import { cornersFrom, lantern, lilyPads, maple, pond, pondBank, pondDepth, undergrowth } from './japaneseKit';
import { type AxisFrame, alongHeading, anyWay, axisFrame, preferredAxis } from './recipes';

/**
 * The red bridge: a pond as still as glass, a lacquered bridge humped over it from bank to bank, and azaleas and maples
 * crowding down to their own reflections. A heron stands in the shallows with its back to nobody.
 */
const redBridge: Archetype = {
    zone: 'japaneseGarden',
    label: 'Red bridge',
    weight: 2.4,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2, size / 2];
        const frame = axisFrame(preferredAxis(context));
        const heading = alongHeading(frame);
        const radius = 4.7;
        layGardenPaths(context, centre, {
            half: 0.75,
            clearing: radius + 1.7,
            inner: radius + 0.35,
            paving: 'gardenSand',
        });
        pond(context, centre, radius);
        addHumpBridge(
            context,
            { position: centre, turns: frame.axis === 'x' ? 0 : 1, decay: 'whole' },
            { length: (radius + 0.5) * 2, rise: 1.35 },
        );
        pondBank(context, centre, radius, [heading, heading + Math.PI]);
        const side = random.pick([-1, 1]);
        const beside = heading + side * 1.15;
        lilyPads(context, polar(centre, beside + Math.PI, 2.6), [0, 1.4], 22);
        addHeron(context, {
            position: polar(centre, beside, 3),
            turns: 0,
            decay: 'whole',
            pose: { yaw: Math.PI / 2 - (heading + Math.PI / 2) },
        });
        const [first, second, third, last] = cornersFrom(context, 2.1);
        maple(context, first, random.range(5, 6), 'mapleRed');
        maple(context, third, random.range(4.2, 5.2), 'mapleGold');
        if (context.placement.claim(rectAround(second, 0.5), { ignoreOpenEdges: true }))
            addCloudPine(context, second, 4.6);
        lantern(context, last);
        undergrowth(context);
        context.addSight(centre, 3, 'tender');
    },
};

/** How far out the rock goes that the island hall stands on. */
const island = { shore: 6.1, rock: 3 } as const;

/**
 * The hall on the water: a red hall under a roof of tiles on an island of rock, its double hanging upside down below it, one
 * small bridge out to it and maples burning all round.
 */
const islandHall: Archetype = {
    zone: 'japaneseGarden',
    label: 'Hall on the water',
    weight: 1.9,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random, mesh } = context;
        const centre: Vec2 = [size / 2, size / 2];
        const heading = alongHeading(axisFrame(preferredAxis(context))) + (random.chance(0.5) ? Math.PI : 0);
        layGardenPaths(context, centre, {
            half: 0.7,
            clearing: island.shore + 1.35,
            inner: island.shore + 0.3,
            paving: 'gardenSand',
        });
        pond(context, centre, island.shore);
        const rock = ragged(context, centre, [island.rock, island.rock], { rough: 0.05, corners: 20 });
        mesh.wall('cragRock', rock, [-pondDepth, 0.02], -1, { closed: true, smooth: true });
        mesh.polygon('moss', rock, 0.02, 'up');
        context.addFloorPolygon(rock.map(([x, z]): Vec3 => [x, 0.02, z]));
        const turns = Math.round(((heading / Math.PI) * 2 + 4) % 4) as 0 | 1 | 2 | 3;
        const reach = (island.shore + 0.35 - island.rock + 0.45) / 2;
        addHumpBridge(
            context,
            { position: polar(centre, heading, island.rock - 0.45 + reach), turns: turns % 2 ? 1 : 0, decay: 'whole' },
            { length: reach * 2, rise: 0.55 },
        );
        addGardenPavilion(
            context,
            { position: centre, turns: turns % 2 ? 0 : 1, decay: 'whole' },
            { half: [1.6, 1.5], eaves: 2.6, sides: 'lattice' },
        );
        for (let stone = 0; stone < 13; stone++) {
            const angle = heading + 0.5 + (stone / 12) * (Math.PI * 2 - 1);
            const at = polar(centre, angle, island.rock + random.range(-0.05, 0.25));
            addSetStone(context, at, [random.range(0.35, 0.6), random.range(0.3, 0.7), random.range(0.3, 0.5)]);
        }
        pondBank(context, centre, island.shore, [heading]);
        addHeron(context, {
            position: polar(centre, heading + 0.75, 4.6),
            turns: 0,
            decay: 'whole',
            pose: { yaw: Math.PI / 2 - (heading + Math.PI) },
        });
        const colours: MapleColour[] = ['mapleRed', 'mapleRed', 'mapleGold', 'mapleRed'];
        cornersFrom(context, 1.5).forEach((corner, index) =>
            maple(context, corner, random.range(5, 6.8), colours[index]),
        );
        undergrowth(context, 14);
        context.addSight(centre, 3.4, 'wondrous');
    },
};

/**
 * The pavilion under the willows: red posts and a roof turned up at its corners at the edge of a lily pond, willows let
 * down all round it like curtains with the low sun behind them.
 */
const willowPavilion: Archetype = {
    zone: 'japaneseGarden',
    label: 'Pavilion under the willows',
    weight: 1.7,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random } = context;
        const frame: AxisFrame = axisFrame(preferredAxis(context));
        const side = random.pick([-1, 1]);
        const water = frame.point(8, 8 + side * 3.3);
        const seat = frame.point(8, 8 - side * 3.1);
        const towards = Math.atan2(water[1] - seat[1], water[0] - seat[0]);
        layGardenPaths(context, seat, { half: 0.75, clearing: 2.9, paving: 'gardenSand' });
        pond(context, water, 3.6);
        addGardenPavilion(
            context,
            { position: seat, turns: frame.axis === 'x' ? 0 : 1, decay: 'whole' },
            { half: [2.1, 1.5], eaves: 2.8 },
        );
        pondBank(context, water, 3.6, [towards + Math.PI]);
        lilyPads(context, water, [0.8, 3], 46);
        addHeron(context, {
            position: polar(water, towards, 1.4),
            turns: 0,
            decay: 'whole',
            pose: { yaw: Math.PI / 2 - (towards + Math.PI) },
        });
        for (const [along, across] of [
            [2.2, 8 + side * 5.6],
            [13.8, 8 + side * 5.6],
            [2, 8 - side * 5.8],
        ]) {
            const at = frame.point(along, across);
            if (context.placement.claim(rectAround(at, 0.5), { borderMargin: 0.2, ignoreOpenEdges: true }))
                addTree(context, anyWay(random, at), { kind: 'willow', height: random.range(6.5, 8), girth: 0.3 });
        }
        lantern(context, frame.point(13.6, 8 - side * 5.4));
        undergrowth(context, 16);
        context.addSight(seat, 3, 'tender');
    },
};

/** One island in the raked gravel: rocks in moss, and the furrows running round them as water would. */
const gravelIsland = (context: ChunkContext, at: Vec2, stones: readonly Vec3[]): void => {
    const { mesh, random } = context;
    const radius = 0.55 + stones.length * 0.22;
    for (let furrow = 0; furrow < 6; furrow++) {
        const reach = radius + 0.12 + furrow * 0.15;
        for (const [from, to, facing] of [
            [0, 0.05, -1],
            [0.05, 0.1, 1],
        ])
            mesh.lathe(
                'rakedGravelLoose',
                [at[0], 0.01, at[1]],
                facing < 0
                    ? [
                          [reach + from, 0],
                          [reach + to, 0.035],
                      ]
                    : [
                          [reach + from, 0.035],
                          [reach + to, 0],
                      ],
                40,
            );
    }
    addMossMound(context, at, radius, 0.13);
    stones.forEach((stone, index) => {
        const place = polar(at, index * 2.3 + random.range(-0.3, 0.3), stones.length > 1 ? radius * 0.5 : 0);
        addSetStone(context, place, stone);
    });
};

/**
 * The dry garden: a sea of raked gravel with nobody's footprint in it, fifteen stones in five islands of moss, and a step of
 * old timber along one side to sit on. From wherever you sit, one of the stones is hidden behind another.
 */
const dryGarden: Archetype = {
    zone: 'japaneseGarden',
    label: 'Dry garden',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, mesh, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const side = random.pick([-1, 1]);
        const across = (value: number): number => 8 + side * value;
        const lay = (from: number, to: number): [number, number] => [
            Math.min(across(from), across(to)),
            Math.max(across(from), across(to)),
        ];
        const bed = frame.rect([2.2, 13.8], lay(-3.6, 5.2));
        mesh.level('rakedGravel', bed, 0.012);
        for (const [a, b] of [
            [frame.rect([2, 2.2], lay(-3.8, 5.4)), 0.1],
            [frame.rect([13.8, 14], lay(-3.8, 5.4)), 0.1],
            [frame.rect([2, 14], lay(5.2, 5.4)), 0.1],
            [frame.rect([2, 14], lay(-3.8, -3.6)), 0.1],
        ] as const)
            mesh.box('stonePath', [a.x0, 0, a.z0], [a.x1, b, a.z1], ['bottom']);
        const tall: Vec3 = [0.42, 1.25, 0.36];
        const long: Vec3 = [0.75, 0.42, 0.4];
        const low: Vec3 = [0.4, 0.3, 0.34];
        for (const [along, away, stones] of [
            [4.1, 2.6, [tall, low, long]],
            [7.3, 3.7, [low, long]],
            [11.9, 3.2, [tall, long, low]],
            [9.6, 0.4, [long, low, low]],
            [5.4, -1.5, [low, low]],
        ] as const)
            gravelIsland(context, frame.point(along, across(away)), stones);
        placement.reserve(bed);
        const deck = frame.rect([3, 13], lay(-5.4, -4.2));
        mesh.box('plankOld', [deck.x0, 0.32, deck.z0], [deck.x1, 0.4, deck.z1]);
        for (const along of [3.3, 5.7, 8, 10.3, 12.7])
            for (const away of [-5.2, -4.4]) {
                const [x, z] = frame.point(along, across(away));
                mesh.box('pavilionTimber', [x - 0.07, 0, z - 0.07], [x + 0.07, 0.32, z + 0.07], ['bottom', 'top']);
            }
        context.addBoxCollider(deck, { top: 0.4 });
        placement.reserve(deck);
        const [sx, sz] = frame.point(8, across(-4.4));
        const looks = frame.point(8, across(5));
        context.withFrame(
            { position: [sx, sz], turns: 0, pose: { yaw: Math.atan2(looks[0] - sx, looks[1] - sz) } },
            () => context.addSeat([0, 0.4, 0], { posture: 'upright' }),
        );
        maple(context, frame.point(random.pick([1.7, 14.3]), across(6.6)), 6.2, 'mapleRed');
        context.addSight(frame.point(8, across(1)), 4, 'wondrous');
    },
};

/**
 * The bamboo grove: a path of sand no wider than it need be, and bamboo to either side of it too thick to see through and
 * three times your height, the last of the sun coming between the culms in blades.
 */
const bambooGrove: Archetype = {
    zone: 'japaneseGarden',
    label: 'Bamboo grove',
    weight: 2,
    takesStairs: false,
    build: (context) => {
        const { size, random } = context;
        const hub: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
        layGardenPaths(context, hub, { half: 0.75, clearing: 1.4, paving: 'gardenSand' });
        plantThickly(context, [
            { attempts: 350, radius: 0.3, grow: (at) => addBamboo(context, at, random.range(7.5, 10.5)) },
            {
                attempts: 160,
                radius: 0.22,
                soft: true,
                grow: (at) => addFernClump(context, at, random.range(0.3, 0.55)),
            },
        ]);
        lantern(context, hub);
        context.addSight(hub, 2, 'tender');
    },
};

/** The maple walk: a path under maples whose crowns have closed over it, red overhead, red underfoot and the sun in both. */
const mapleWalk: Archetype = {
    zone: 'japaneseGarden',
    label: 'Maple walk',
    weight: 2,
    takesStairs: false,
    build: (context) => {
        const { size, random } = context;
        const hub: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        layGardenPaths(context, hub, { half: 0.8, clearing: 1.6, paving: 'gardenFlags' });
        const start = random.range(0, Math.PI * 2);
        for (let tree = 0; tree < 14; tree++) {
            const [ring, count, first] = tree < 5 ? [3.6, 5, 0] : [7, 9, 5];
            const at = polar(hub, start + ((tree - first) / count) * Math.PI * 2, ring + random.range(-0.4, 0.4));
            const inside = at.every((value) => value > 0.9 && value < size - 0.9);
            if (inside) maple(context, at, random.range(4.8, 6.4), random.chance(0.75) ? 'mapleRed' : 'mapleGold');
        }
        undergrowth(context, 8);
        context.addSight(hub, 3, 'wondrous');
    },
};

/** The round gate: how wide it is, how high its middle stands, and the wall it is in. */
const gate = { radius: 1.45, middle: 1.25, height: 3.1, thick: 0.34, along: [3.3, 12.7] } as const;

/** The gate's wall as its parts are drawn: a point of it, `along` it, up, and `depth` out of its middle; and the way it faces. */
type GateWall = { at: (along: number, y: number, depth: number) => Vec3; across: Vec3 };

const gateWallOf = (frame: AxisFrame): GateWall => ({
    at: (along, y, depth) => {
        const [x, z] = frame.point(8 + depth, along);
        return [x, y, z];
    },
    across: frame.axis === 'x' ? [1, 0, 0] : [0, 0, 1],
});

/** One narrow piece of wall over and under the round opening, from `a` to `b` along it, `up` and `over` the opening's reach there. */
const roundPiece = ({ mesh }: ChunkContext, { at, across }: GateWall, [a, up]: Vec2, [b, over]: Vec2): void => {
    const half = gate.thick / 2;
    const { middle, height } = gate;
    for (const [low, high] of [
        [
            [middle + up, middle + over],
            [height, height],
        ],
        [
            [0, 0],
            [Math.max(0, middle - up), Math.max(0, middle - over)],
        ],
    ]) {
        if (high[0] - low[0] + high[1] - low[1] < 0.01) continue;

        for (const face of [-1, 1])
            mesh.quad(
                'gardenPlaster',
                [
                    at(a, low[0], face * half),
                    at(b, low[1], face * half),
                    at(b, high[1], face * half),
                    at(a, high[0], face * half),
                ],
                [across[0] * face, 0, across[2] * face],
            );
    }
};

/** The stone ring that lines the round opening, over and under its middle, between the same two points of it. */
const ringPiece = (
    { mesh }: ChunkContext,
    { at }: GateWall,
    frame: AxisFrame,
    [a, up]: Vec2,
    [b, over]: Vec2,
): void => {
    const half = gate.thick / 2;
    for (const flip of [-1, 1]) {
        const [y0, y1] = [gate.middle + flip * up, gate.middle + flip * over];
        if (Math.max(y0, y1) < 0) continue;

        const ring = [Math.max(0, y0), Math.max(0, y1)];
        for (const face of [-half - 0.03, half + 0.03])
            mesh.tube('stonePath', at(a, ring[0], face), at(b, ring[1], face), 0.055, 5);
        const [nx, nz] = frame.point(0, 1);
        const inward = -((a + b) / 2 - 8) / gate.radius;
        mesh.quad(
            'stonePath',
            [at(a, ring[0], -half), at(b, ring[1], -half), at(b, ring[1], half), at(a, ring[0], half)],
            [nx * inward, (-flip * (up + over)) / 2 / gate.radius, nz * inward],
        );
    }
};

/** The little roof of tiles along the top of the gate's wall. */
const gateTiles = ({ mesh }: ChunkContext, { at, across }: GateWall): void => {
    const { height } = gate;
    const [from, to] = [gate.along[0] - 0.1, gate.along[1] + 0.1];
    for (const face of [-1, 1]) {
        const [eave, crest] = [face * 0.55, height + 0.4];
        mesh.quad(
            'pavilionTile',
            [at(from, height, eave), at(to, height, eave), at(to, crest, 0), at(from, crest, 0)],
            [across[0] * face * 0.6, 0.8, across[2] * face * 0.6],
        );
        for (let tile = 0; tile <= 30; tile++) {
            const along = from + ((to - from) * tile) / 30;
            mesh.tube('pavilionTile', at(along, height + 0.02, eave), at(along, height + 0.43, 0), 0.045, 5);
        }
        mesh.quad(
            'pavilionTimber',
            [at(from, height, 0), at(to, height, 0), at(to, height, eave), at(from, height, eave)],
            [0, -1, 0],
        );
    }
    mesh.tube('pavilionTile', at(from - 0.05, height + 0.46, 0), at(to + 0.05, height + 0.46, 0), 0.1, 6);
};

/** The white wall the round gate is cut in, across the frame, with tiles along its top. */
const gateWall = (context: ChunkContext, frame: AxisFrame): void => {
    const wall = gateWallOf(frame);
    const half = gate.thick / 2;
    const [from, to] = gate.along;
    for (const [a, b] of [
        [from, 8 - gate.radius],
        [8 + gate.radius, to],
    ])
        context.mesh.box('gardenPlaster', wall.at(a, 0, -half), wall.at(b, gate.height, half), ['bottom']);
    const steps = 20;
    const rim = (step: number): Vec2 => {
        const angle = (step / steps) * Math.PI;
        return [8 - Math.cos(angle) * gate.radius, Math.sin(angle) * gate.radius];
    };
    for (let step = 0; step < steps; step++) {
        roundPiece(context, wall, rim(step), rim(step + 1));
        ringPiece(context, wall, frame, rim(step), rim(step + 1));
    }
    gateTiles(context, wall);
    for (const [a, b] of [
        [from, 8 - gate.radius * 0.8],
        [8 + gate.radius * 0.8, to],
    ])
        context.addSegmentCollider(frame.point(8, a), frame.point(8, b), half);
};

/**
 * The round gate: a white wall standing by itself across a garden with one round opening in it, and whatever you came to see
 * always on the other side. The sun lays the shape of it down on the path.
 */
const moonGate: Archetype = {
    zone: 'japaneseGarden',
    label: 'Round gate',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { size, random, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        layGardenPaths(context, [size / 2, size / 2], { half: 0.8, clearing: 1.7, paving: 'gardenFlags' });
        // The way round each end of the wall is kept open too.
        for (const along of [1.9, 14.1])
            for (const step of [5.5, 6.7, 8, 9.3, 10.5])
                placement.reserveWay(rectAround(frame.point(step, along), 0.7));
        placement.reserve(frame.rect([7.4, 8.6], [gate.along[0] - 0.2, gate.along[1] + 0.2]));
        gateWall(context, frame);
        const side = random.pick([-1, 1]);
        maple(context, frame.point(8 + side * 2.6, 4.4), 5.4, 'mapleRed');
        maple(context, frame.point(8 - side * 4.6, 12.2), 5, 'mapleGold');
        const pine = frame.point(8 + side * 3.4, 11.9);
        if (placement.claim(rectAround(pine, 0.5))) addCloudPine(context, pine, 4.4);
        plantThickly(context, [
            {
                attempts: 70,
                radius: 0.32,
                within: frame.rect([8 - side * 7.4, 8 - side * 5].sort((a, b) => a - b) as Vec2, [1, 15]),
                grow: (at) => addBamboo(context, at, random.range(5.5, 8)),
            },
        ]);
        undergrowth(context, 12);
        context.addSight([size / 2, size / 2], 3, 'wondrous');
    },
};

/** The Japanese garden: ponds and red bridges, halls on the water, raked gravel, bamboo and maples, always at sunset. */
export const japaneseGardenArchetypes = {
    redBridge,
    islandHall,
    willowPavilion,
    dryGarden,
    bambooGrove,
    mapleWalk,
    moonGate,
    cherryStream,
    hillPavilion,
    viewingRoom,
    boardHall,
} satisfies Record<string, Archetype>;
