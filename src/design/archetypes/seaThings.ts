import type { ChunkContext } from '../../construction/ChunkContext';
import { addDoorToNowhere } from '../../construction/elements/surreal';
import { addAnimal } from '../../construction/props/animals';
import { addStreetLamp } from '../../construction/props/cityProps';
import { addPalm } from '../../construction/props/desertProps';
import { addFallenLog, addTree } from '../../construction/props/forestProps';
import { addArmchair, addBed } from '../../construction/props/grandProps';
import { addGraveAngel } from '../../construction/props/graveProps';
import { addDriftwoodJam } from '../../construction/props/rockProps';
import { addColossalHead, addGiantHand, addScannedSculpture } from '../../construction/props/sculptureProps';
import {
    addIcePlate,
    addIronWreck,
    addKelp,
    addSeaPost,
    addSeaweedTuft,
    addShipRibs,
    addTetrapod,
    addWhaleBones,
    addWrack,
} from '../../construction/props/seaProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, hashUnit, valueNoise } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ShoreStyle } from '../shores';
import { freeSpot } from './openLand';
import { anyWay, askew, randomTurns } from './recipes';
import { addSeaRock, depthAt, layRockFalls, layShoreBed, shoreOfRoom } from './seaGround';

/**
 * What lies on the shores of the sea and on its bed. Each thing keeps to the depths it belongs to, and most to the
 * shores of one kind of place. What people did there before the sea came is told in `seaTales.ts`, in lines; only what
 * the water moves lies anyhow, and most of the bed is bare.
 */

/**
 * A thing the sea holds: the room round it, in metres, the depths of water it is found in (below 0 for dry), its odds
 * among the rest there, and how it is laid at a spot under `depth` metres of water.
 */
export type Thing = {
    radius: number;
    depth: Vec2;
    odds: number;
    lay: (context: ChunkContext, at: Vec2, depth: number) => void;
};

/**
 * Set down any way round, tipped by up to `tilt` radians and sunk by up to `sink` metres, as the sea left it. A thing
 * `long` metres from end to end lies along the slope of the bed.
 */
export const settled = (context: ChunkContext, position: Vec2, tilt: number, sink: number, long = 0): PropPlacement => {
    const turns = randomTurns(context.random);
    const depth = context.random.range(0.2, 1) * sink;
    const pose = askew(context.random, Math.PI, tilt);
    const heading = (turns * Math.PI) / 2 + (pose.yaw ?? 0);
    const [stern, bow] = [-1, 1].map((end) =>
        context.groundHeight([
            position[0] + (Math.sin(heading) * end * long) / 2,
            position[1] + (Math.cos(heading) * end * long) / 2,
        ]),
    );
    return {
        position,
        turns,
        elevation: Math.min(context.groundHeight(position), (stern + bow) / 2) - depth,
        pose: { ...pose, pitch: (pose.pitch ?? 0) + (long ? Math.atan2(stern - bow, long) : 0) },
    };
};

/** A number from 0 to 1 that every room of a stretch of the bed, some 130 m across, has in common. */
export const hashByStretch = ({ info: { coordinates, worldSeed } }: ChunkContext, what: string): number =>
    hashUnit(worldSeed, Math.floor(coordinates.x / 8), Math.floor(coordinates.z / 8), 'sea stretch', what);

/** What the sea's statues are of, the same all over a stretch: stone, or bronze, green and bleeding rust. */
const drowned = (context: ChunkContext): MaterialKey =>
    hashByStretch(context, 'stone') < 0.5 ? 'drownedStone' : 'drownedBronze';

const boulder = (radius: Vec2, depth: Vec2, odds: number): Thing => ({
    radius: radius[1],
    depth,
    odds,
    lay: (context, at) => addSeaRock(context, at, context.random.range(...radius)),
});

/**
 * A shark or a ray cast in bronze or cut in stone, toppled off whatever it stood on long ago and half gone into the bed.
 */
const stoneSwimmer: Thing = {
    radius: 4.2,
    depth: [4.5, 78],
    odds: 1.1,
    lay: (context, position) => {
        const { random } = context;
        const scale = random.range(3, 5.5);
        addScannedSculpture(
            context,
            {
                position,
                turns: randomTurns(random),
                elevation: context.groundHeight(position) + scale * random.range(0, 0.12),
                pose: {
                    ...askew(random, Math.PI, 0.15),
                    roll: random.range(1.25, 1.75) * random.pick([-1, 1]),
                },
            },
            {
                scan: random.weighted({ bronzeShark: 4, bronzeRay: 1 }),
                material: drowned(context),
                vision: { kind: 'whole' },
                scale,
            },
        );
    },
};

const stoneWhale: Thing = {
    radius: 5,
    depth: [7, 78],
    odds: 0.8,
    lay: (context, position) =>
        addAnimal(context, settled(context, position, 0.06, 0.3), {
            species: 'whale',
            pose: context.random.pick(['lying', 'curled'] as const),
            material: drowned(context),
            scale: context.random.range(1.8, 2.8),
            sunk: context.random.range(0.2, 0.4),
        }),
};

const giantHead: Thing = {
    radius: 5,
    depth: [5, 78],
    odds: 1.5,
    lay: (context, position) =>
        addColossalHead(context, settled(context, position, 0.25, 2), {
            height: context.random.range(5.5, 10),
            material: drowned(context),
            attitude: context.random.weighted({ upright: 1, onSide: 3, faceUp: 2, sunken: 3 }),
        }),
};

const giantHand: Thing = {
    radius: 3.2,
    depth: [5, 78],
    odds: 1,
    lay: (context, position) =>
        addGiantHand(context, settled(context, position, 0.3, 1.8), {
            height: context.random.range(4.5, 8),
            material: drowned(context),
            gesture: context.random.pick(['reaching', 'grasping', 'pointing'] as const),
        }),
};

const whaleBones = (depth: Vec2, odds: number): Thing => ({
    radius: 5.2,
    depth,
    odds,
    lay: (context, at) => addWhaleBones(context, settled(context, at, 0.04, 0.1), context.random.range(9, 13)),
});

const shipRibs = (depth: Vec2, odds: number): Thing => ({
    radius: 5.6,
    depth,
    odds,
    lay: (context, at) => addShipRibs(context, settled(context, at, 0.05, 0.3, 9), context.random.range(9.5, 11.2)),
});

const ironWreck: Thing = {
    radius: 5.9,
    depth: [2, 78],
    odds: 1.1,
    lay: (context, at) => addIronWreck(context, settled(context, at, 0.05, 0.4, 9), context.random.range(9, 11.5)),
};

const wrack: Thing = {
    radius: 1.2,
    depth: [-1.3, -0.15],
    odds: 3,
    lay: (context, at) =>
        addWrack(context, anyWay(context.random, at, context.groundHeight(at)), context.random.range(1.2, 3)),
};

const driftwood: Thing = {
    radius: 1.3,
    depth: [-1.8, -0.1],
    odds: 1.6,
    lay: (context, at) => addDriftwoodJam(context, anyWay(context.random, at, context.groundHeight(at))),
};

const posts: Thing = {
    radius: 2.4,
    depth: [-0.4, 3.6],
    odds: 1.2,
    lay: (context, at, depth) => {
        const { random } = context;
        const heading = random.range(0, Math.PI);
        for (let post = -2; post <= 2; post++)
            for (const side of [-0.7, 0.7]) {
                if (random.chance(0.25)) continue;

                const [along, across] = [post * 1.15, side];
                addSeaPost(
                    context,
                    [
                        at[0] + Math.cos(heading) * along - Math.sin(heading) * across,
                        at[1] + Math.sin(heading) * along + Math.cos(heading) * across,
                    ],
                    Math.max(0.6, depth) + random.range(0.4, 1.5),
                );
            }
    },
};

/** One of the everyday things a place loses to the sea, laid by `add` however the water left it. */
const lost = (
    add: (context: ChunkContext, placement: PropPlacement) => void,
    {
        radius,
        depth,
        odds,
        tilt = 0.14,
        sink = 0.2,
    }: Pick<Thing, 'radius' | 'depth' | 'odds'> & { tilt?: number; sink?: number },
): Thing => ({
    radius,
    depth,
    odds,
    lay: (context, at, under) => {
        // Under the water it has keeled over, and the bed has begun to take it.
        const taken = under > 0.8 ? 2 : 1;
        add(context, settled(context, at, tilt * taken, sink * taken));
    },
});

const drownedTree: Thing = {
    radius: 1,
    depth: [-1.8, 9],
    odds: 7,
    lay: (context, position, depth) =>
        addTree(context, settled(context, position, 0.1, 0.2), {
            kind: depth > -0.3 ? 'dead' : context.random.weighted({ conifer: 3, dead: 1, birch: 1 }),
            height: context.random.range(5, 10),
            girth: context.random.range(0.16, 0.32),
            bare: depth > -0.3,
        }),
};

/** What the sea brings in or bares of itself, on any shore. */
const everywhere: readonly Thing[] = [
    boulder([0.4, 1.2], [-1.6, 5], 1.4),
    boulder([1.2, 2.6], [3, 17], 1),
    whaleBones([-1.4, 0.2], 0.12),
    wrack,
];

/** What a shore has of its own accord: what grew there, froze there or was thrown down against the waves. */
const byShore: Partial<Record<ShoreStyle, readonly Thing[]>> = {
    strand: [driftwood],
    dunes: [
        lost((context, at) => addPalm(context, at, context.random.range(4.5, 7)), {
            radius: 0.9,
            depth: [-2.4, 5],
            odds: 2.4,
        }),
    ],
    wood: [
        drownedTree,
        driftwood,
        lost((context, at) => addFallenLog(context, at, context.random.range(3, 5)), {
            radius: 1.9,
            depth: [-1.8, 9],
            odds: 2.2,
            tilt: 0.05,
        }),
    ],
    ice: [
        {
            radius: 1.9,
            depth: [0.3, 5],
            odds: 6,
            lay: (context, at) => {
                const surface = (context.info.seaLevel ?? 0) - (context.info.record.elevation ?? 0);
                addIcePlate(context, at, surface, context.random.range(0.8, 2.1));
            },
        },
        driftwood,
    ],
    seawall: [
        {
            radius: 2.2,
            depth: [-1.4, 7],
            odds: 6,
            lay: (context, at) => {
                const { random } = context;
                for (let block = random.integer(1, 3); block > 0; block--) {
                    const by: Vec2 = [at[0] + random.range(-1, 1), at[1] + random.range(-1, 1)];
                    addTetrapod(context, settled(context, by, 0.5, 0.3), random.range(0.8, 1.5));
                }
            },
        },
    ],
    pier: [posts],
    black: [boulder([0.8, 2.2], [-2, 12], 5)],
};

/** Scatters `count` of the things the sea itself leaves over a room, each where the water is as deep as it belongs in. */
export const strewSeaThings = (context: ChunkContext, count: number, most = Number.POSITIVE_INFINITY): void => {
    const { random, size } = context;
    const pool = [...everywhere, ...(byShore[shoreOfRoom(context)] ?? [])].filter(({ radius }) => radius <= most);
    for (let index = 0; index < count; index++) {
        // The depth hereabouts first, then something that belongs in it.
        const near = depthAt(context, [random.range(3, size - 3), random.range(3, size - 3)]);
        const choices = pool.filter(({ depth }) => near >= depth[0] && near <= depth[1]);
        if (choices.length) layThing(context, pickOf(context, choices));
    }
};

const pickOf = (context: ChunkContext, choices: readonly Thing[]): Thing =>
    choices[Number(context.random.weighted(Object.fromEntries(choices.map(({ odds }, at) => [`${at}`, odds]))))];

/** Lays a thing wherever in the room there is space for it and the water it belongs in. */
const layThing = (context: ChunkContext, thing: Thing): void => {
    const at = freeSpot(context, thing.radius, Math.max(1.2, thing.radius));
    if (!at) return;

    const depth = depthAt(context, at);
    if (depth >= thing.depth[0] && depth <= thing.depth[1]) thing.lay(context, at, depth);
};

/**
 * The great things of the bed, one kind to a stretch of it: here is where ships went down, there where whales did, and
 * over there lie all the heads.
 */
const greatThings: readonly (readonly Thing[])[] = [
    [shipRibs([1, 78], 1), ironWreck],
    [whaleBones([5, 78], 3), stoneWhale],
    [giantHead],
    [giantHand],
    [stoneSwimmer],
];

/** Lays one of `things` in the room, by their odds, if there is space for it in the water it belongs in. */
export const layOneOf = (context: ChunkContext, things: readonly Thing[]): void =>
    layThing(context, pickOf(context, things));

/** Lays, at `chance`, one of the great things that lie on this stretch of the bed; true if it was to. */
export const layGreatThing = (context: ChunkContext, chance: number): boolean => {
    const kinds = greatThings[Math.floor(hashByStretch(context, 'great') * greatThings.length)];
    if (!context.random.chance(chance)) return false;

    layOneOf(context, kinds);
    return true;
};

/**
 * What grows wild on the bed, in stretches that run on from room to room with bare sand between them: reefs of rock
 * heaped close under brown weed, and forests of kelp up to the light. `meters` is how broad the stretches are, `over`
 * how much of the bed they leave bare, from -1 to 1.
 */
const stretches = {
    kelp: { meters: 46, over: 0.2, depth: [3, 13.5] },
    reef: { meters: 31, over: 0.3, depth: [0.6, 16] },
} as const;

/** How far into a stretch of `kind` a point of the room lies, from 0 at its edge. */
const intoStretch = (context: ChunkContext, kind: keyof typeof stretches, [x, z]: Vec2): number => {
    const { coordinates, worldSeed } = context.info;
    const { meters, over } = stretches[kind];
    const [worldX, worldZ] = [coordinates.x * context.size + x, coordinates.z * context.size + z];
    return valueNoise(worldX / meters, worldZ / meters, hash(worldSeed, 'sea', kind)) - over;
};

/** The weed of a room: brown in some, nearly black in most, and one colour to each, so it is drawn in one go. */
export const weedOf = ({ info: { coordinates, worldSeed } }: ChunkContext): 'kelp' | 'kelpDark' =>
    hashUnit(worldSeed, coordinates.x, coordinates.z, 'weed') < 0.35 ? 'kelp' : 'kelpDark';

/** Heaps the rocks of a reef, great ones with small ones fallen against them, and grows the weed over them. */
const layReef = (context: ChunkContext): void => {
    const { random, size } = context;
    const [least, most] = stretches.reef.depth;
    for (let attempt = 0; attempt < 5; attempt++) {
        const heart: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
        const depth = depthAt(context, heart);
        const into = intoStretch(context, 'reef', heart);
        if (into < 0 || depth < least || depth > most) continue;

        const great = Math.min(random.range(0.9, 2.4) * (1 + into), depth * 0.7);
        if (!context.placement.claim(rectAround(heart, great * 1.15))) continue;

        addSeaRock(context, heart, great);
        for (let rock = random.integer(3, 6); rock > 0; rock--) {
            const [turn, away] = [random.range(0, Math.PI * 2), great * random.range(1, 1.9)];
            const at: Vec2 = [heart[0] + Math.cos(turn) * away, heart[1] + Math.sin(turn) * away];
            const small = great * random.range(0.2, 0.5);
            if (!context.placement.claim(rectAround(at, small * 0.8))) continue;

            addSeaRock(context, at, small);
        }
        for (let tuft = random.integer(2, 4); tuft > 0; tuft--) {
            const [turn, away] = [random.range(0, Math.PI * 2), great * random.range(1.1, 2.1)];
            const at: Vec2 = [heart[0] + Math.cos(turn) * away, heart[1] + Math.sin(turn) * away];
            if (Math.min(...at) > 0.6 && Math.max(...at) < size - 0.6)
                addSeaweedTuft(context, at, random.range(0.3, 0.7), weedOf(context));
        }
    }
};

/** Stands kelp close together through whatever of a forest of it lies in the room, thinning out at its edge. */
const growKelp = (context: ChunkContext): void => {
    const { random, size } = context;
    const [least, most] = stretches.kelp.depth;
    for (let attempt = 0; attempt < 26; attempt++) {
        const at: Vec2 = [random.range(0.4, size - 0.4), random.range(0.4, size - 0.4)];
        const depth = depthAt(context, at);
        const into = intoStretch(context, 'kelp', at);
        if (depth < least || depth > most || !random.chance(into * 4)) continue;

        addKelp(context, at, Math.min(depth * random.range(0.8, 1.04), 11), weedOf(context));
    }
};

/** Lays the wild bed under a room of the sea: call it before anything else is set down there. */
export const layWildBed = (context: ChunkContext): void => {
    layShoreBed(context);
    layRockFalls(context);
    layReef(context);
    growKelp(context);
};

/** What stands at the very edge of the deep, looking out over it. */
export const addLastThing = (context: ChunkContext, position: Vec2, outward: number): void => {
    const { random } = context;
    const placement: PropPlacement = {
        position,
        turns: 0,
        elevation: context.groundHeight(position) - 0.05,
        pose: { yaw: outward },
    };
    switch (random.weighted({ chair: 3, lamp: 3, door: 2, bed: 1, angel: 1 })) {
        case 'chair':
            addArmchair(context, placement);
            return;
        case 'lamp':
            addStreetLamp(context, placement, { state: 'lit', height: 4.4 });
            return;
        case 'door':
            addDoorToNowhere(context, placement, { fill: 'light', leaf: true });
            return;
        case 'bed':
            addBed(context, placement);
            return;
        case 'angel':
            addGraveAngel(context, placement, 1.5);
            return;
    }
};
