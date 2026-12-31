import { shoreOfRoom } from '../../design/archetypes/seaGround';
import { hashByStretch, settled } from '../../design/archetypes/seaThings';
import { type Run, shoreLine } from '../../design/archetypes/shoreLines';
import type { ShoreStyle } from '../../design/shores';
import { midpoint, yawTo } from '../../shared/geometry';
import { hash, SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { outFrom } from '../terrain';
import { addStrandedChair } from './classroomProps';
import { addDodgem, addPoleHorse, addPopcornCart, rustStripes } from './fairProps';
import { addArmchair, addBed, addLuggageCart } from './grandProps';
import { addIronBed, addUprightPiano, addWardrobe, addWheelchair } from './homeProps';
import { addDrum, addLoneDoorframe, addTyres, addWhiteChair } from './outdoorProps';
import { addRowBoat } from './rockProps';
import { addPew } from './salonProps';
import { addWrack } from './seaProps';
import { addSmallThing, type SmallThing } from './smallThings';

/**
 * What the great wave has left of the places it went through on the beach it came in over (`design/washedUp.ts`): two lines of
 * weed and planks, one where the last of it drew off and one as far up as it threw anything, heaps of broken house, and here
 * and there something whole, sunk where it was set down.
 */
const wreckConfig = {
    /** The lines it left, in metres out from the waterline, how far things stray from them, and the odds of something at each metre. */
    lines: { out: [-2.6, -9.4], strays: 0.9, odds: 0.5 },
    /** How many heaps lie in a room, how wide, in metres, and between which distances from the waterline. */
    heaps: { count: [2, 4], radius: [1.15, 1.9], out: [-13, -1] },
    /** The odds of something whole, and of a second. */
    whole: [0.85, 0.35],
    /** How much of a stretch of the coast has what somebody seems to have put in order since, and the odds of it in a room there. */
    order: { stretches: 0.5, odds: 0.45 },
    small: [5, 10],
} as const;

type Lay = (context: ChunkContext, placement: PropPlacement) => void;

const ofHouses: readonly Lay[] = [
    (context, at) => addWardrobe(context, at),
    (context, at) => addUprightPiano(context, at),
    (context, at) => addIronBed(context, at),
    addLoneDoorframe,
    addWheelchair,
];

/** What comes whole out of the places by each shore, over and above what comes out of any house. */
const ofShore: Partial<Record<ShoreStyle, readonly Lay[]>> = {
    resort: [addLuggageCart, (context, at) => addArmchair(context, at), (context, at) => addBed(context, at)],
    pier: [
        (context, at) => addPoleHorse(context, at, { coat: 'fairCream', saddle: 'fairRed' }),
        (context, at) => addDodgem(context, at, context.random.pick(['paintRed', 'paintBlue'] as const), 2.2),
        (context, at) => addPopcornCart(context, at, { stripe: context.random.pick(rustStripes), lights: 'dark' }),
    ],
    graves: [(context, at) => addPew(context, at, 2.2), (context, at) => addPew(context, at, 2.2)],
    seawall: [addTyres, addDrum],
    city: [addTyres, addDrum],
    strand: [(context, at) => addRowBoat(context, at)],
    riviera: [(context, at) => addRowBoat(context, at), (context, at) => addArmchair(context, at)],
};

const strewn: readonly SmallThing[] = [
    'bottle',
    'shoppingBag',
    'cap',
    'can',
    'umbrella',
    'book',
    'cushion',
    'flipFlops',
];

/** How a run of the shore goes, as a heading about the vertical. */
const headingOf = ({ from, to }: Run): number => yawTo(from, to);

/** A plank, or a length of one, flat on the sand. */
const addPlank = (context: ChunkContext, [x, z]: Vec2, heading: number): void => {
    const { mesh, random } = context;
    mesh.orientedBox(
        random.pick(['plankOld', 'bleachedWood', 'minePlank'] as const),
        [x, context.groundHeight([x, z]) + 0.02, z],
        [random.range(0.09, 0.2), 0.035, random.range(0.5, 1.9)],
        [random.range(-0.05, 0.05), heading, random.range(-0.08, 0.08)],
    );
};

/** Weed and planks along the lines the water drew. */
const layLines = (context: ChunkContext): void => {
    const { random } = context;
    const { out, strays, odds } = wreckConfig.lines;
    for (const line of out)
        for (const run of shoreLine(context, line)) {
            if (!random.chance(odds)) continue;

            const [x, z] = midpoint(run.from, run.to);
            const at: Vec2 = [x + random.range(-strays, strays), z + random.range(-strays, strays)];
            const heading = headingOf(run) + random.range(-0.4, 0.4);
            if (Math.min(...at) < 0.6 || Math.max(...at) > context.size - 0.6 || !context.isClear(rectAround(at, 0.3)))
                continue;

            if (random.chance(0.6))
                addWrack(
                    context,
                    {
                        position: at,
                        turns: 0,
                        elevation: context.groundHeight(at),
                        pose: { yaw: heading + Math.PI / 2 },
                    },
                    random.range(0.8, 1.9),
                );
            else addPlank(context, at, heading);
        }
};

/** What was the wall and the roof of a house, thrown together: joists, boards, a door, a window. */
const addHeap = (context: ChunkContext, at: Vec2, radius: number): void => {
    const { random } = context;
    // What slid off it lies round its foot, down the slope as well as up it.
    for (let slid = random.integer(8, 13); slid > 0; slid--) {
        const [angle, away] = [random.range(0, Math.PI * 2), radius * random.range(0.4, 1.15)];
        addPlank(context, [at[0] + Math.sin(angle) * away, at[1] + Math.cos(angle) * away], random.range(0, Math.PI));
    }
    context.withFrame(
        {
            position: at,
            turns: 0,
            elevation: context.groundHeight(at),
            pose: { yaw: random.range(0, Math.PI * 2) },
            decay: 'whole',
        },
        () => {
            const { mesh } = context;
            const about = (reach: number) => random.range(-reach, reach) * radius;
            for (let joist = random.integer(3, 5); joist > 0; joist--)
                mesh.orientedBox(
                    'plankOld',
                    [about(0.3), random.range(0.05, 0.5), about(0.3)],
                    [0.11, 0.16, random.range(1.4, 2.1) * radius * 0.9],
                    [random.range(-0.55, 0.55), random.range(0, Math.PI), random.range(-0.4, 0.4)],
                );
            for (let board = random.integer(12, 18); board > 0; board--)
                mesh.orientedBox(
                    random.pick(['plankOld', 'minePlank', 'bleachedWood'] as const),
                    [about(0.5), random.range(0.02, 0.5), about(0.45)],
                    [random.range(0.1, 0.22), 0.03, random.range(0.7, 1.7)],
                    [random.range(-0.5, 0.5), random.range(0, Math.PI), random.range(-0.5, 0.5)],
                );
            // A sheet of the roof over some of it.
            mesh.orientedBox(
                random.pick(['corrugatedRust', 'corrugatedGrey'] as const),
                [about(0.25), random.range(0.42, 0.6), about(0.25)],
                [random.range(0.9, 1.3), 0.025, random.range(1.5, 2.1)],
                [random.range(0.15, 0.5), random.range(0, Math.PI), random.range(-0.25, 0.25)],
            );
            if (random.chance(0.7)) addThrownDoor(context, [about(0.35), 0.5, about(0.35)]);
            if (random.chance(0.6)) addThrownWindow(context, [about(0.5), 0.42, about(0.5)]);
            for (let weed = random.integer(3, 6); weed > 0; weed--)
                mesh.ellipsoid(
                    'kelpDark',
                    [about(0.6), random.range(0.05, 0.4), about(0.5)],
                    [random.range(0.2, 0.45), 0.035, random.range(0.08, 0.16)],
                    [random.range(-0.4, 0.4), 1, random.range(-0.4, 0.4)],
                    random.range(0, Math.PI),
                    6,
                );
        },
    );
    context.addCircleCollider(at, radius * 0.78);
};

/** The door of a room, off its hinges, its handle still on it, lying as it was thrown. */
const addThrownDoor = (context: ChunkContext, at: [number, number, number]): void => {
    const { mesh, random } = context;
    const [pitch, yaw, roll] = [
        Math.PI / 2 + random.range(-0.6, 0.6),
        random.range(0, Math.PI),
        random.range(-0.3, 0.3),
    ];
    mesh.withFrame({ position: [at[0], at[2]], turns: 0, elevation: at[1], pose: { yaw, pitch, roll } }, () =>
        drawDoor(context, random.pick(['doorFrame', 'deskOak', 'plasticWhite'] as const)),
    );
};

/** A door by itself, upright about its middle, 0.82 by 2 metres. */
const drawDoor = ({ mesh }: ChunkContext, leaf: 'doorFrame' | 'deskOak' | 'plasticWhite'): void => {
    mesh.box(leaf, [-0.41, -1, -0.02], [0.41, 1, 0.02]);
    for (const side of [-1, 1]) {
        for (const [low, high] of [
            [-0.86, -0.12],
            [0.06, 0.86],
        ])
            for (const x of [-0.3, 0.04])
                mesh.box(leaf, [x, low, side * 0.026 - 0.006], [x + 0.26, high, side * 0.026 + 0.006]);
        mesh.ellipsoid('brass', [0.34, -0.03, side * 0.07], [0.028, 0.028, 0.028], [0, 1, 0], 0, 8);
    }
};

/** A window with the glass gone. */
const addThrownWindow = (context: ChunkContext, at: [number, number, number]): void => {
    const { mesh, random } = context;
    const pose = { yaw: random.range(0, Math.PI), pitch: random.range(0.5, 1.4) };
    mesh.withFrame({ position: [at[0], at[2]], turns: 0, elevation: at[1], pose }, () => {
        for (const x of [-0.45, 0, 0.45]) mesh.box('plasticWhite', [x - 0.03, -0.6, -0.025], [x + 0.03, 0.6, 0.025]);
        for (const y of [-0.57, 0, 0.57]) mesh.box('plasticWhite', [-0.48, y - 0.03, -0.024], [0.48, y + 0.03, 0.024]);
    });
};

/** A spot between two distances from the waterline with `radius` clear round it, and room to walk by: it is claimed. */
const spotAshore = (
    context: ChunkContext,
    radius: number,
    [least, most]: readonly [number, number],
): Vec2 | undefined => {
    const { random, size, terrain, placement } = context;
    const margin = radius + 0.5;
    for (let attempt = 0; attempt < 24; attempt++) {
        const at: Vec2 = [random.range(margin, size - margin), random.range(margin, size - margin)];
        const out = outFrom(terrain, at);
        const around = rectAround(at, radius + 0.45);
        if (out === undefined || out < least || out > most || !context.isClear(around)) continue;

        if (placement.claim(around, { ignoreOpenEdges: true })) return at;
    }
    return undefined;
};

/** What stands along the furthest line as if somebody had been by since: doors upright in the sand, shut, or chairs set out for the sea. */
const layOrder = (context: ChunkContext): void => {
    const { random, size, placement } = context;
    const isDoors = hashByStretch(context, 'order') < 0.5;
    const line = shoreLine(context, wreckConfig.lines.out[1] + 1.2);
    const leaf = random.pick(['doorFrame', 'deskOak'] as const);
    let last: Vec2 | undefined;
    for (const run of line) {
        const at = midpoint(run.from, run.to);
        const isApart = !last || Math.hypot(at[0] - last[0], at[1] - last[1]) > (isDoors ? 2.7 : 1.7);
        const around = rectAround(at, 0.55);
        if (!isApart || Math.min(...at) < 1 || Math.max(...at) > size - 1 || !context.isClear(around)) continue;
        if (!placement.claim(around, { ignoreOpenEdges: true })) continue;

        last = at;
        const [ahead, behind] = [1, -1].map((side) => {
            const yaw = headingOf(run) + (side * Math.PI) / 2;
            return { yaw, out: outFrom(context.terrain, [at[0] + Math.sin(yaw), at[1] + Math.cos(yaw)]) ?? 0 };
        });
        const yaw = (ahead.out > behind.out ? ahead : behind).yaw + random.range(-0.06, 0.06);
        const elevation = context.groundHeight(at);
        if (!isDoors) {
            // A chair has its back to +z.
            addWhiteChair(context, { position: at, turns: 2, elevation: elevation - 0.03, pose: { yaw } });
            continue;
        }
        const pose = { yaw, pitch: random.range(-0.07, 0.07), roll: random.range(-0.05, 0.05) };
        context.withFrame({ position: at, turns: 0, elevation: elevation + 0.9, pose }, () => drawDoor(context, leaf));
        context.addCircleCollider(at, 0.36);
    }
};

/** What came through whole, sunk where it was set down, and a chair on its side. */
const layWhole = (context: ChunkContext): void => {
    const { random } = context;
    const { heaps, whole } = wreckConfig;
    const own = ofShore[shoreOfRoom(context)] ?? [];
    for (const odds of whole) {
        const at = random.chance(odds) ? spotAshore(context, 1.05, heaps.out) : undefined;
        if (at) random.pick([...ofHouses, ...own, ...own])(context, settled(context, at, 0.34, 0.4));
    }
    const chair = random.chance(0.5) ? spotAshore(context, 0.6, heaps.out) : undefined;
    if (!chair) return;

    const elevation = context.groundHeight(chair) - 0.04;
    addStrandedChair(context, { position: chair, turns: 0, elevation }, random.range(0, Math.PI * 2));
};

/** Leaves on a beach what the wave had with it. All of it is laid over a finished room, out of a stream of its own. */
export const strewWreck = (context: ChunkContext): void => {
    const { worldSeed, coordinates } = context.info;
    const { heaps, order, small } = wreckConfig;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'wreck'));
    const lay = () => {
        if (hashByStretch(context, 'set out') < order.stretches && random.chance(order.odds)) layOrder(context);
        for (let heap = random.integer(...heaps.count); heap > 0; heap--) {
            const radius = random.range(...heaps.radius);
            const at = spotAshore(context, radius, heaps.out);
            if (at) addHeap(context, at, radius);
        }
        layWhole(context);
        layLines(context);
        for (let thing = random.integer(...small); thing > 0; thing--) {
            const at = spotAshore(context, 0.2, [-12, 0.5]);
            if (!at) continue;

            const pose = { yaw: random.range(0, Math.PI * 2), roll: random.range(-0.2, 0.2) };
            const elevation = context.groundHeight(at);
            addSmallThing(context, { position: at, turns: 0, elevation, pose }, random.pick(strewn), random);
        }
    };
    context.mesh.withoutHolding(() => context.withRandom(random, lay));
};
