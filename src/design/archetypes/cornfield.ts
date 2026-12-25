import type { ChunkContext } from '../../construction/ChunkContext';
import { distanceToPath } from '../../construction/elements/caveHollow';
import { addTitheBarn, barnSize } from '../../construction/elements/farmBuildings';
import { addGlow } from '../../construction/elements/lighting';
import { addDoorToNowhere } from '../../construction/elements/surreal';
import { addCar } from '../../construction/props/car';
import { addCombine, addFarmHouse, addWindPump } from '../../construction/props/countryProps';
import { addHayBales, addScarecrow, addWheelbarrow } from '../../construction/props/farmProps';
import { addRockingChair } from '../../construction/props/homeProps';
import { addLoneDoorframe, addLotChair } from '../../construction/props/outdoorProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, hashUnit, type SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import { sides } from '../../types/world';
import type { Archetype } from './archetype';
import { beastAmong } from './cave';
import { along, around, besideIn, gatesOf, isBeside, plantCorn, runsOn, waysTo, within } from './countryKit';
import { anyWay, askew, axisFrame, footprintOf, preferredAxis, randomTurns, turnsToward } from './recipes';

/**
 * The corn: fields grown taller than a head in an evening that never ends, narrow ways winding through them, and
 * round each bend a clearing with something in it.
 */

/** How far the ring's doors stand from its middle. */
const doorReach = 4.9;

/** A spot near the middle of the chunk for the ways to meet at. */
const middleOf = (size: number, random: { range: (low: number, high: number) => number }, shift: number): Vec2 => [
    size / 2 + random.range(-shift, shift),
    size / 2 + random.range(-shift, shift),
];

const cornWays: Archetype = {
    zone: 'cornfield',
    label: 'Ways through the corn',
    weight: 3,
    build: (context) => {
        const { size, random } = context;
        const hub = middleOf(size, random, 3);
        const ways = waysTo(context, hub, 4.5);
        // Blind turnings off the ways, each ending in a little trodden room with something left in it.
        const dens: Vec2[] = [0, 1, 2].map(() => [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)]);
        for (const den of dens) ways.push([hub, [(hub[0] + den[0]) / 2 + random.range(-2, 2), den[1]], den]);
        plantCorn(context, [along(ways, 0.9), around(hub, 1.7), ...dens.map((den) => around(den, 1.5))]);
        const leavings = [
            (at: Vec2) => addLotChair(context, anyWay(random, at)),
            (at: Vec2) => addScarecrow(context, anyWay(random, at)),
            (at: Vec2) => addWheelbarrow(context, anyWay(random, at)),
            (at: Vec2) => addLoneDoorframe(context, { position: at, turns: randomTurns(random) }),
        ];
        for (const den of dens)
            if (context.placement.claim(rectAround(den, 0.6), { borderMargin: 0.3 })) random.pick(leavings)(den);
        beastAmong(context, 0.12);
    },
};

/** Where the lanes between the rows run across a chunk, so that they run on into the next, and half their width. */
const lanes = { places: [4.4, 12.4], half: 1 } as const;

/**
 * Corn sown in rows, and long straight lanes between them that run on from chunk to chunk into the haze, all one way over
 * the whole world. Over some the corn has closed. The only turnings are the odd gap through to the next lane.
 */
const cornRows: Archetype = {
    zone: 'cornfield',
    label: 'Between the rows',
    weight: 2.2,
    holdsOddities: false,
    build: (context) => {
        const { size, random, info, origin } = context;
        const isAlongX = hash(info.worldSeed, 'corn rows') % 2 === 0;
        const spot = (run: number, across: number): Vec2 => (isAlongX ? [run, across] : [across, run]);
        const nearestLane = (across: number) => (across < size / 2 ? lanes.places[0] : lanes.places[1]);
        const ways: Vec2[][] = lanes.places.map((place) => [spot(0, place), spot(size, place)]);
        const gap = random.range(3, size - 3);
        ways.push([spot(gap, lanes.places[0]), spot(gap + random.range(-1, 1), lanes.places[1])]);
        for (const { at } of gatesOf(context)) {
            const [run, across] = isAlongX ? at : [at[1], at[0]];
            // In at the end of the rows, a step or two along before it slips into a lane; from the side, straight in.
            const inside = Math.min(size - 1.6, Math.max(1.6, run));
            ways.push([at, spot(inside, across), spot(inside, nearestLane(across))]);
        }
        const isArched = ([x, z]: Vec2) => {
            const across = isAlongX ? origin[1] + z : origin[0] + x;
            return hashUnit(info.worldSeed, 'corn closes over', Math.floor(across / (size / 2))) < 0.55;
        };
        // The lanes run on only into more rows. Before any other corn they come to an end.
        const onward = sides.filter(
            (side) => runsOn(context, side) && info.edges[side].neighbor.archetype === 'cornRows',
        );
        const ends = onward.filter((side) => (side === 'w' || side === 'e') === isAlongX);
        const lane = along(ways.slice(0, lanes.places.length), lanes.half);
        const crossings = (point: Vec2) => lane(point) && ends.some((side) => isBeside(context, side, point));
        plantCorn(context, [along(ways, lanes.half)], { isArched, crossings });
    },
};

/** The maze: how many turnings stand each way across a chunk, how far each strays, and how many ways join up again. */
const maze = { across: 4, stray: 0.7, bend: 0.6, loops: 2, half: 0.9 } as const;

/** The ways of a maze as pairs of turnings: one long winding way with its blind ends, joined up again in a few places. */
const mazeLinks = (random: SeededRandom): Vec2[] => {
    const links: Vec2[] = [];
    const seen = new Set([random.integer(0, maze.across ** 2 - 1)]);
    const trail = [...seen];
    while (trail.length) {
        const node = trail[trail.length - 1];
        const fresh = besideIn(maze.across, node).filter((next) => !seen.has(next));
        if (!fresh.length) {
            trail.pop();
            continue;
        }
        const next = random.pick(fresh);
        links.push([node, next]);
        seen.add(next);
        trail.push(next);
    }
    for (let loop = 0; loop < maze.loops; loop++) {
        const node = random.integer(0, maze.across ** 2 - 1);
        links.push([node, random.pick(besideIn(maze.across, node))]);
    }
    return links;
};

/** The turnings of a maze over a chunk, none of them quite in line. */
const mazeTurnings = ({ size, random }: ChunkContext): Vec2[] => {
    const pitch = size / maze.across;
    const strayed = () => random.range(-maze.stray, maze.stray);
    return Array.from({ length: maze.across ** 2 }, (_, node) => [
        ((node % maze.across) + 0.5) * pitch + strayed(),
        (Math.floor(node / maze.across) + 0.5) * pitch + strayed(),
    ]);
};

/** A maze: narrow ways that turn back on themselves between stands of corn, most of them blind. At the end of one, a scarecrow. */
const cornMaze: Archetype = {
    zone: 'cornfield',
    label: 'Lost in the corn',
    weight: 1.6,
    holdsOddities: false,
    build: (context) => {
        const { random } = context;
        const turnings = mazeTurnings(context);
        const links = mazeLinks(random);
        const bent = (a: number, b: number) => (a + b) / 2 + random.range(-maze.bend, maze.bend);
        const ways = links.map(([a, b]): Vec2[] => {
            const [from, to] = [turnings[a], turnings[b]];
            return [from, [bent(from[0], to[0]), bent(from[1], to[1])], to];
        });
        const entered = gatesOf(context).map(({ at, inside }) => {
            const away = ([x, z]: Vec2) => Math.hypot(x - inside[0], z - inside[1]);
            const nearest = turnings.reduce((best, each) => (away(each) < away(best) ? each : best));
            ways.push([at, inside, nearest]);
            return nearest;
        });
        plantCorn(context, [along(ways, maze.half)]);
        const blind = turnings.filter(
            (turning, node) => !entered.includes(turning) && links.filter((link) => link.includes(node)).length === 1,
        );
        if (!blind.length || !random.chance(0.5)) return;

        const end = random.pick(blind);
        if (context.placement.claim(rectAround(end, 0.45), { borderMargin: 0.3 }))
            addScarecrow(context, anyWay(random, end));
    },
};

/** A ring of scarecrows in a trodden round, every one of them turned in to where a chair stands. */
const scarecrowField: Archetype = {
    zone: 'cornfield',
    label: 'Gathering of scarecrows',
    weight: 1.6,
    build: (context) => {
        const { size, random, mesh } = context;
        const hub = middleOf(size, random, 0.8);
        plantCorn(context, [around(hub, 5.6), along(waysTo(context, hub), 1)]);
        context.placement.reserve(rectAround(hub, 1));
        addLotChair(context, anyWay(random, hub));
        const count = random.integer(11, 15);
        for (let each = 0; each < count; each++) {
            const angle = (each / count) * Math.PI * 2;
            const reach = 4.3 + random.range(-0.4, 0.5);
            const position: Vec2 = [hub[0] + Math.cos(angle) * reach, hub[1] + Math.sin(angle) * reach];
            if (!context.placement.claim(rectAround(position, 0.45), { borderMargin: 0.3 })) continue;

            const turns = turnsToward([hub[0] - position[0], hub[1] - position[1]]);
            const pose = askew(random, 0.15, 0.06);
            // So many together, with corn all round them, are drawn no finer than they need be.
            mesh.withoutRefinement(() => addScarecrow(context, { position, turns, pose }));
        }
        context.addSight(hub, 2, 'sombre');
    },
};

/** A swath cut straight through the field and the combine that cut it, stopped half way, its lamps still on. */
const combineSwath: Archetype = {
    zone: 'cornfield',
    label: 'Combine in the corn',
    weight: 1.6,
    build: (context) => {
        const { size, random, mesh } = context;
        const frame = axisFrame(preferredAxis(context));
        const across = random.range(6.2, size - 6.2);
        const stop = random.range(7, 10);
        const swath = frame.rect([0, stop + 3.5], [across - 3, across + 3]);
        // Trodden down beside the machine too, for a way past it.
        const past = frame.rect([stop - 1, stop + 4.6], [across - 1, across + 4.2]);
        plantCorn(context, [within(swath), within(past), along(waysTo(context, frame.point(stop, across)), 1.1)]);
        context.placement.reserve(rectAround(frame.point(stop, across), 0.1));
        addCombine(context, { position: frame.point(stop, across), turns: frame.axis === 'x' ? 0 : 3, decay: 'whole' });
        // Stubble in rows where it has been, and the bales it dropped.
        for (let line = across - 2.7; line <= across + 2.7; line += 0.6)
            for (let at = 0.4; at < stop - 3.2; at += 0.42) {
                const [x, z] = frame.point(at + random.range(-0.1, 0.1), line + random.range(-0.08, 0.08));
                mesh.box('hay', [x - 0.03, 0, z - 0.03], [x + 0.03, random.range(0.08, 0.2), z + 0.03], ['bottom']);
            }
        const bales = frame.point(random.range(2.4, 3.6), across + random.pick([-0.9, 0.9]));
        if (context.placement.claim(rectAround(bales, 1.9), { borderMargin: 0.3 }))
            addHayBales(context, { position: bales, turns: 0 });
    },
};

/** A farmhouse alone in a clearing of its own, the porch lamp lit and a chair rocked back beside the door. */
const porchLight: Archetype = {
    zone: 'cornfield',
    label: 'House in the corn',
    weight: 1.3,
    build: (context) => {
        const { size, random } = context;
        const turns = randomTurns(random);
        const facing: Vec2 = [Math.sin((turns * Math.PI) / 2), Math.cos((turns * Math.PI) / 2)];
        const centre: Vec2 = [size / 2 - facing[0] * 1.6, size / 2 - facing[1] * 1.6];
        const placement: PropPlacement = { position: centre, turns };
        const footprint = footprintOf(placement, [6, 4.6]);
        const yard: Vec2 = [centre[0] + facing[0] * 4.2, centre[1] + facing[1] * 4.2];
        // Round behind the house too, so no way ends at its back wall.
        const behind: Vec2[] = [-1, 1].map((side) => [
            centre[0] + facing[1] * side * 4.2,
            centre[1] - facing[0] * side * 4.2,
        ]);
        plantCorn(
            context,
            [
                around(centre, 4.8),
                around(yard, 3),
                ...behind.map((spot) => around(spot, 1.6)),
                along(waysTo(context, yard), 1),
            ],
            { isSparse: true },
        );
        context.placement.reserve(footprint);
        addFarmHouse(context, placement);
        const chair: Vec2 = [
            centre[0] + facing[0] * 1.3 + facing[1] * 1.8,
            centre[1] + facing[1] * 1.3 - facing[0] * 1.8,
        ];
        addRockingChair(context, { position: chair, turns, elevation: 0.18 });
        context.addSight(centre, 3.5, 'tender');
    },
};

/** The picture house in the corn: how far along the field its screen stands, how wide it is, and its foot and head. */
const screen = { along: 2.4, half: 4.6, foot: 2.3, head: 7.4 } as const;

/**
 * The screen on its timber legs, facing along +z, and what is showing: a field of corn at dusk, and somebody standing in it
 * with their back to you.
 */
const drawPicture = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const { half, foot, head } = screen;
    mesh.box('oakBeam', [-half - 0.15, foot - 0.15, -0.12], [half + 0.15, head + 0.15, 0], []);
    const showing: LightBehavior = { kind: 'pulse', periodSeconds: 5.3, minimum: 0.82 };
    addGlow(context, 'paleWindow', { behavior: showing, lightPosition: [0, 4.2, 2.6], candela: 22 }, (slot) =>
        mesh.box(slot, [-half, foot, 0], [half, head, 0.02], ['n']),
    );
    /** A black shape standing on the foot of the picture, `points` along its top from left to right. */
    const shape = (points: readonly Vec2[], z: number): void => {
        for (let point = 0; point + 1 < points.length; point++) {
            const [[ax, ay], [bx, by]] = [points[point], points[point + 1]];
            mesh.quad(
                'galleryBlack',
                [
                    [ax, foot, z],
                    [bx, foot, z],
                    [bx, by, z],
                    [ax, ay, z],
                ],
                [0, 0, 1],
            );
        }
    };
    const blades = 92;
    shape(
        Array.from({ length: blades + 1 }, (_, blade): Vec2 => {
            const x = -half + (blade / blades) * half * 2;
            return [x, foot + 1.35 + 0.1 * Math.sin(x * 1.3) + (blade % 2 ? random.range(0.12, 0.4) : 0)];
        }),
        0.03,
    );
    const stands = 1.1;
    shape(
        (
            [
                [-0.62, 0],
                [-0.56, 1.5],
                [-0.46, 2],
                [-0.14, 2.2],
                [-0.13, 2.3],
                [-0.21, 2.42],
                [-0.22, 2.62],
                [-0.12, 2.8],
                [0.04, 2.84],
                [0.16, 2.76],
                [0.22, 2.58],
                [0.19, 2.4],
                [0.12, 2.3],
                [0.13, 2.2],
                [0.44, 2.02],
                [0.55, 1.5],
                [0.6, 0],
            ] satisfies Vec2[]
        ).map(([x, y]): Vec2 => [stands + x, foot + y]),
        0.04,
    );
    for (const x of [-3.9, -1.3, 1.3, 3.9]) {
        mesh.tube('oakBeam', [x, 0, -0.2], [x, head, -0.2], 0.11, 6);
        mesh.tube('oakBeam', [x, 0, -1.7], [x, head - 1.6, -0.25], 0.08, 6);
        context.addSegmentCollider([x, -0.2], [x, -1.7], 0.12);
    }
};

/** A post with a loudspeaker hooked on it, for a car that never came. */
const addSpeakerPost = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.tube('metalDark', [0, 0, 0], [0, 1.15, 0], 0.035, 6);
        for (const side of [-1, 1]) {
            mesh.roundedBox('fairCream', [side * 0.14 - 0.09, 0.86, -0.05], [side * 0.14 + 0.09, 1.12, 0.05], 0.02, 1);
            mesh.box('inkBlack', [side * 0.14 - 0.06, 0.9, 0.05], [side * 0.14 + 0.06, 1.04, 0.054]);
        }
        context.addCircleCollider([0, 0], 0.12, { top: 1.15 });
    });

/**
 * A drive-in in the corn, still showing. The film is of a field at dusk, and of somebody stood in it with their back to you,
 * who does not turn round. One car has come to see it, and nobody is in it.
 */
const cornPicture: Archetype = {
    zone: 'cornfield',
    label: 'The picture in the corn',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const lot = frame.rect([1.6, 13.4], [middle - 5.2, middle + 5.2]);
        const ways = waysTo(context, frame.point(8, middle));
        plantCorn(context, [([x, z]) => x > lot.x0 && x < lot.x1 && z > lot.z0 && z < lot.z1, along(ways, 1)]);
        const turns = frame.facingAlong(1);
        context.placement.reserve(frame.rect([0.5, 2.9], [middle - 4.8, middle + 4.8]));
        context.withFrame({ position: frame.point(screen.along, middle), turns, decay: 'whole' }, () =>
            drawPicture(context),
        );
        const parked = frame.point(9.6, middle + random.pick([-2.1, 2.1]));
        const watching = frame.facingAlong(-1);
        if (context.placement.claim(rectAround(parked, 2.3), { borderMargin: 0.3 }))
            addCar(
                context,
                { position: parked, turns: watching, pose: { yaw: random.range(-0.06, 0.06) }, decay: 'whole' },
                random.pick(['carPowderBlue', 'carCream', 'carOxblood']),
                { worn: true },
            );
        for (const [row, across] of [
            [6.6, -3.6],
            [6.6, 0],
            [6.6, 3.6],
            [10.4, -4.4],
            [10.4, 0],
            [10.4, 4.4],
        ]) {
            const position = frame.point(row, middle + across);
            if (context.placement.claim(rectAround(position, 0.3), { borderMargin: 0.3 }))
                addSpeakerPost(context, { position, turns: watching, pose: askew(random, 0.2, 0.07) });
        }
        for (let chair = 0; chair < 3; chair++) {
            const position = frame.point(random.range(5, 8), middle + random.range(-3.5, 3.5));
            if (context.placement.claim(rectAround(position, 0.5), { borderMargin: 0.3 }))
                addLotChair(context, { position, turns: watching, pose: askew(random, 0.5) });
        }
        context.addSight(frame.point(screen.along, middle), 4, 'sombre');
    },
};

/** What each door of the ring was taken from: its casing and leaf, how wide it is and how tall. */
const takenDoors: { material: MaterialKey; width: number; height: number }[] = [
    { material: 'doorFrame', width: 0.9, height: 2.1 },
    { material: 'teak', width: 1.1, height: 2.6 },
    { material: 'metalPaint', width: 0.9, height: 2 },
    { material: 'woodPanel', width: 0.8, height: 1.7 },
    { material: 'plasticWhite', width: 1, height: 2.1 },
    { material: 'metalDark', width: 1.2, height: 2.4 },
    { material: 'oakBeam', width: 0.8, height: 2 },
    { material: 'doorFrame', width: 0.6, height: 1.2 },
    { material: 'velvet', width: 1, height: 2.3 },
];

/**
 * A ring of doors standing in the corn, each off a different house and every one shut, facing in on a trodden round. They
 * all open. Behind most is corn. Behind one there is a room the corn has kept, and one is full of light.
 */
const doorRing: Archetype = {
    zone: 'cornfield',
    label: 'Ring of doors',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        const hub = middleOf(size, random, 0.8);
        const ways = waysTo(context, hub);
        const start = random.range(0, Math.PI * 2);
        // Only where no way comes in, and then as evenly round as that leaves them.
        const free = Array.from({ length: 72 }, (_, step): Vec2 => {
            const angle = start + (step / 72) * Math.PI * 2;
            return [Math.cos(angle), Math.sin(angle)];
        }).filter((out) => {
            const [x, z] = [hub[0] + out[0] * doorReach, hub[1] + out[1] * doorReach];
            return ways.every((way) => distanceToPath(way, x, z) > 1.45);
        });
        const count = Math.min(takenDoors.length, Math.floor(free.length / 5));
        const doors = random
            .shuffle([...takenDoors])
            .slice(0, count)
            .map((door, index) => ({ ...door, out: free[Math.floor(((index + 0.5) * free.length) / count)] }));
        const beyond = (out: Vec2, reach: number): Vec2 => [hub[0] + out[0] * reach, hub[1] + out[1] * reach];
        const [kept, lit] = doors;
        const room = kept && beyond(kept.out, doorReach + 2.2);
        plantCorn(context, [
            around(hub, doorReach + 0.95),
            along(ways, 0.95),
            ...(room ? [around(room, 1.25), along([[beyond(kept.out, doorReach), room]], 0.65)] : []),
        ]);
        for (const door of doors) {
            const yaw = Math.atan2(-door.out[0], -door.out[1]);
            addDoorToNowhere(
                context,
                { position: beyond(door.out, doorReach), turns: 0, pose: { yaw } },
                { ...door, fill: door === lit ? 'light' : 'empty', stands: door === lit ? 0.5 : 0 },
            );
        }
        if (room) {
            addLotChair(context, { position: room, turns: turnsToward([-kept.out[0], -kept.out[1]]) });
            context.addLight([room[0], 1.6, room[1]], { color: 0xffc98a, candela: 5, behavior: { kind: 'flicker' } });
        }
        context.placement.reserve(rectAround(hub, 1));
        context.addSight(hub, 2.6, 'wondrous');
    },
};

/** A windpump standing over the field, to be seen from three fields away, and its tank full of black water. */
const windPumpClearing: Archetype = {
    zone: 'cornfield',
    label: 'Windpump in the corn',
    weight: 1,
    build: (context) => {
        const { size, random } = context;
        const centre = middleOf(size, random, 1);
        const turns = randomTurns(random);
        plantCorn(context, [around(centre, 5), along(waysTo(context, centre), 1)]);
        context.placement.reserve(rectAround(centre, 1.8));
        addWindPump(context, { position: centre, turns }, random.range(10.5, 13));
    },
};

/** A tithe barn among the corn with its great doors open both ends, the way running straight over its floor. */
const titheBarn: Archetype = {
    zone: 'cornfield',
    label: 'Tithe barn',
    weight: 1,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const placement: PropPlacement = { position: [middle, middle], turns: frame.axis === 'x' ? 1 : 0 };
        const footprint = footprintOf(placement, barnSize);
        const ends = [2.4, size - 2.4].map((at) => frame.point(at, middle));
        plantCorn(context, [
            ([x, z]) =>
                x > footprint.x0 - 1.4 && x < footprint.x1 + 1.4 && z > footprint.z0 - 1.4 && z < footprint.z1 + 1.4,
            along([[ends[0], ends[1]]], 1.2),
            ...ends.map((end) => along(waysTo(context, end, 1), 1.1)),
        ]);
        context.placement.reserve(footprint);
        addTitheBarn(context, placement, random.chance(0.6));
        beastAmong(context, 0.12);
    },
};

export const cornfieldArchetypes = {
    cornWays,
    cornRows,
    cornMaze,
    scarecrowField,
    combineSwath,
    porchLight,
    cornPicture,
    windPumpClearing,
    titheBarn,
    doorRing,
} satisfies Record<string, Archetype>;
