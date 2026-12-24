import type { ChunkContext } from '../../construction/ChunkContext';
import { addDoorToNowhere } from '../../construction/elements/surreal';
import { addAnimal } from '../../construction/props/animals';
import { addCar } from '../../construction/props/car';
import {
    addBollard,
    addHydrant,
    addStreetBench,
    addStreetLamp,
    addTrafficSignal,
    addVendingMachine,
} from '../../construction/props/cityProps';
import { addMotelSign, addObelisk, addPalm, addPetrolPump } from '../../construction/props/desertProps';
import { addCarousel, addChairSwing, addDodgem, addHelterSkelter } from '../../construction/props/fairProps';
import { addFallenLog, addTree } from '../../construction/props/forestProps';
import { addArmchair, addBed } from '../../construction/props/grandProps';
import { addCrossMonument, addGrave, addGraveAngel, addGraveLantern } from '../../construction/props/graveProps';
import { addClawBath } from '../../construction/props/homeFurniture';
import {
    addColumnStump,
    addDrum,
    addGoal,
    addLoneDoorframe,
    addLotChair,
    addSwingSet,
} from '../../construction/props/outdoorProps';
import { addDriftwoodJam, addRowBoat } from '../../construction/props/rockProps';
import { addGrandPiano } from '../../construction/props/salonProps';
import { addColossalHead, addGiantHand, addScannedSculpture } from '../../construction/props/sculptureProps';
import {
    addBathingCabin,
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
import { addLifeguardChair, addLounger } from '../../construction/props/spaProps';
import { addPlaneWreck, addSled } from '../../construction/props/winterProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, hashUnit, valueNoise } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ShoreStyle } from '../shores';
import { freeSpot } from './openLand';
import { anyWay, askew, randomTurns } from './recipes';
import { addSeaRock, depthAt, layShoreBed, shoreOfRoom } from './seaGround';

/**
 * What lies on the shores of the sea and on its bed. Each thing keeps to the depths it belongs to, and most to the
 * shores of one kind of place: what a town, a wood or a fair was runs on down under the water, thinning out, until
 * only the great things are left.
 */

/**
 * A thing the sea holds: the room round it, in metres, the depths of water it is found in (below 0 for dry), its odds
 * among the rest there, and how it is laid at a spot under `depth` metres of water.
 */
type Thing = {
    radius: number;
    depth: Vec2;
    odds: number;
    lay: (context: ChunkContext, at: Vec2, depth: number) => void;
};

/** Set down any way round, tipped by up to `tilt` radians and sunk by up to `sink` metres, as the sea left it. */
const settled = (context: ChunkContext, position: Vec2, tilt: number, sink: number): PropPlacement => ({
    position,
    turns: randomTurns(context.random),
    elevation: context.groundHeight(position) - context.random.range(0.2, 1) * sink,
    pose: askew(context.random, Math.PI, tilt),
});

/** What the sea's statues are of: stone, or bronze, green and bleeding rust, all of them hung with weed. */
const drowned = (context: ChunkContext): MaterialKey =>
    context.random.weighted({ drownedStone: 3, drownedBronze: 3, wreckIron: 1 });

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
    depth: [4.5, 17],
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
    depth: [7, 17],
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
    depth: [5, 17],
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
    depth: [5, 17],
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
    lay: (context, at) => addShipRibs(context, settled(context, at, 0.05, 0.3), context.random.range(10, 14)),
});

const ironWreck: Thing = {
    radius: 5.9,
    depth: [2, 17],
    odds: 1.1,
    lay: (context, at) => addIronWreck(context, settled(context, at, 0.05, 0.4), context.random.range(9, 11.5)),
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

const doorframe = (depth: Vec2, odds: number): Thing => ({
    radius: 0.9,
    depth,
    odds,
    lay: (context, at) => addLoneDoorframe(context, settled(context, at, 0.05, 0.05)),
});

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

/** Upright as it was built, lit more often than not, however deep it stands. */
const streetLamp: Thing = {
    // Its arm reaches out over the street, and it leans.
    radius: 1.6,
    depth: [-1.5, 15],
    odds: 5,
    lay: (context, position) =>
        addStreetLamp(
            context,
            {
                position,
                turns: randomTurns(context.random),
                elevation: context.groundHeight(position) - 0.1,
                pose: askew(context.random, 0.2, 0.07),
            },
            {
                state: context.random.weighted({ lit: 3, flickering: 1, dead: 1.6 }),
                height: context.random.range(4, 5.4),
            },
        ),
};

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

const everywhere: readonly Thing[] = [
    boulder([0.4, 1.2], [-1.6, 5], 1.4),
    boulder([1.2, 2.6], [3, 17], 1),
    stoneSwimmer,
    stoneWhale,
    giantHead,
    giantHand,
    whaleBones([-1.4, 0.2], 0.25),
    whaleBones([5, 17], 0.8),
    shipRibs([1, 16], 0.9),
    ironWreck,
    wrack,
];

/** The great things again, for the dark past the end of the daylight, where they are all there is. */
const inTheDeep: readonly Thing[] = [stoneSwimmer, stoneWhale, giantHead, giantHand, whaleBones([5, 17], 2)].map(
    (thing) => ({ ...thing, depth: [19, 78] }),
);

const byShore: Record<ShoreStyle, readonly Thing[]> = {
    strand: [
        driftwood,
        posts,
        doorframe([-1.4, 8], 0.7),
        lost(addRowBoat, { radius: 1.3, depth: [-1.6, 12], odds: 1.4 }),
        lost(addLotChair, { radius: 0.6, depth: [-1.4, 14], odds: 1 }),
        lost(addGrandPiano, { radius: 1.6, depth: [-1, 10], odds: 0.4, tilt: 0.1 }),
        lost((context, at) => addGoal(context, at, 'football'), {
            radius: 2.4,
            depth: [-1.2, 6],
            odds: 0.5,
            tilt: 0.05,
        }),
        {
            radius: 1.3,
            depth: [-2.6, -1],
            odds: 2,
            lay: (context, at) =>
                addBathingCabin(
                    context,
                    settled(context, at, 0.05, 0.1),
                    context.random.pick(['fairRed', 'fairBlue', 'fairTeal'] as const),
                ),
        },
    ],
    dunes: [
        lost((context, at) => addPalm(context, at, context.random.range(4.5, 7)), {
            radius: 0.9,
            depth: [-2.4, 5],
            odds: 2.4,
        }),
        lost((context, at) => addColumnStump(context, at, { height: context.random.range(1, 4.5) }), {
            radius: 0.8,
            depth: [-2, 15],
            odds: 3,
        }),
        lost((context, at) => addObelisk(context, at, context.random.range(4, 8)), {
            radius: 1.1,
            depth: [-1, 15],
            odds: 1,
            tilt: 0.2,
            sink: 0.8,
        }),
        lost(addPetrolPump, { radius: 0.8, depth: [-1.6, 12], odds: 0.8 }),
        lost((context, at) => addMotelSign(context, at, true), {
            radius: 1.2,
            depth: [0.5, 11],
            odds: 0.7,
            tilt: 0.08,
        }),
        lost(addRowBoat, { radius: 1.3, depth: [-2, 6], odds: 0.8 }),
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
        lost(addSwingSet, { radius: 1.8, depth: [-1.5, 9], odds: 0.6, tilt: 0.05 }),
        lost(addRowBoat, { radius: 1.3, depth: [-1.6, 9], odds: 0.8 }),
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
        lost(addSled, { radius: 1, depth: [-1.8, 6], odds: 0.6 }),
        lost((context, at) => addPlaneWreck(context, at, false), {
            radius: 5.4,
            depth: [0.8, 13],
            odds: 0.9,
            tilt: 0.06,
        }),
        lost(addRowBoat, { radius: 1.3, depth: [-1.8, 9], odds: 0.9 }),
        driftwood,
    ],
    city: [
        streetLamp,
        {
            radius: 2.7,
            depth: [0.4, 15],
            odds: 3,
            lay: (context, at) =>
                addCar(
                    context,
                    settled(context, at, 0.1, 0.3),
                    context.random.pick(['wreckTeal', 'wreckOchre', 'wreckBone', 'wreckOxblood'] as const),
                    { model: context.random.pick(['saloon', 'estate'] as const), state: 'parked', form: 'whole' },
                ),
        },
        lost(addTrafficSignal, { radius: 0.6, depth: [-1.2, 13], odds: 1.2, tilt: 0.06, sink: 0.05 }),
        lost(addVendingMachine, { radius: 0.9, depth: [0.5, 14], odds: 0.9 }),
        lost(addStreetBench, { radius: 1.2, depth: [-1.4, 11], odds: 1, tilt: 0.06, sink: 0.05 }),
        lost(addBollard, { radius: 0.4, depth: [-1.4, 5], odds: 1 }),
        lost(addHydrant, { radius: 0.4, depth: [-1.4, 9], odds: 0.5 }),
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
        lost(addDrum, { radius: 0.6, depth: [-1.4, 12], odds: 0.8, tilt: 0.6 }),
        lost(
            (context, at) =>
                addColumnStump(context, at, {
                    height: context.random.range(3, 8),
                    radius: 0.7,
                    material: 'seaConcrete',
                }),
            {
                radius: 1.3,
                depth: [1, 17],
                odds: 2,
            },
        ),
    ],
    resort: [
        lost(addLounger, { radius: 1.3, depth: [-2.2, 12], odds: 3, tilt: 0.08 }),
        lost(addLifeguardChair, { radius: 1, depth: [-1.6, 6], odds: 0.8, tilt: 0.06 }),
        lost(addArmchair, { radius: 0.9, depth: [0.4, 16], odds: 1.4 }),
        lost(addBed, { radius: 1.8, depth: [0.8, 14], odds: 0.9, tilt: 0.08 }),
        lost(addGrandPiano, { radius: 1.6, depth: [0.4, 14], odds: 0.8, tilt: 0.1 }),
        lost(addClawBath, { radius: 1.1, depth: [-1.4, 12], odds: 0.6 }),
    ],
    pier: [
        posts,
        lost((context, at) => addDodgem(context, at, 'fairRed', 0), { radius: 1.2, depth: [-1.4, 14], odds: 1.4 }),
        lost((context, at) => addHelterSkelter(context, at, { height: 9, stripe: ['fairRed', 'fairCream'] }), {
            radius: 3,
            depth: [1.5, 11],
            odds: 0.6,
            tilt: 0.07,
        }),
        lost((context, at) => addChairSwing(context, at, 3.4, { stripe: ['fairBlue', 'fairCream'], lights: 'dark' }), {
            radius: 4.4,
            depth: [1.5, 12],
            odds: 0.6,
            tilt: 0.07,
        }),
        {
            radius: 4,
            depth: [1.2, 13],
            odds: 0.8,
            lay: (context, at) => {
                context.flatten({ x0: at[0] - 3.4, z0: at[1] - 3.4, x1: at[0] + 3.4, z1: at[1] + 3.4 });
                addCarousel(context, at, 3.1, {
                    stripe: ['fairTeal', 'fairYellow'],
                    lights: context.random.chance(0.5) ? 'bulbs' : 'dark',
                });
            },
        },
    ],
    graves: [
        {
            radius: 0.9,
            depth: [-2.2, 9],
            odds: 7,
            lay: (context, at) =>
                addGrave(context, settled(context, at, 0.12, 0.15), {
                    shape: context.random.pick(['round', 'gothic', 'cross'] as const),
                    width: context.random.range(0.5, 0.75),
                    height: context.random.range(0.7, 1.2),
                    mound: false,
                    kerb: false,
                    wreath: false,
                }),
        },
        lost((context, at) => addCrossMonument(context, at, context.random.range(2, 3.2)), {
            radius: 0.9,
            depth: [-2, 13],
            odds: 1.4,
        }),
        lost(addGraveAngel, { radius: 1, depth: [-1.4, 15], odds: 1.4, tilt: 0.1 }),
        lost((context, at) => addGraveLantern(context, at, true), {
            radius: 0.4,
            depth: [-1.8, 14],
            odds: 1.6,
            tilt: 0.05,
            sink: 0.02,
        }),
    ],
    black: [
        boulder([0.8, 2.2], [-2, 12], 5),
        lost((context, at) => addObelisk(context, at, context.random.range(3, 7)), {
            radius: 1.1,
            depth: [-1, 15],
            odds: 1,
            tilt: 0.25,
            sink: 0.6,
        }),
    ],
};

/** Scatters `count` of the things of a room's shore over it, each where the water is as deep as it belongs in. */
export const strewSeaThings = (context: ChunkContext, count: number, most = Number.POSITIVE_INFINITY): void => {
    const { random, size } = context;
    const pool = [...everywhere, ...inTheDeep, ...byShore[shoreOfRoom(context)]].filter(({ radius }) => radius <= most);
    const taken = new Set<Thing>();
    for (let index = 0; index < count; index++) {
        // The depth hereabouts first, then something that belongs in it.
        const near = depthAt(context, [random.range(3, size - 3), random.range(3, size - 3)]);
        const choices = pool.filter(
            ({ depth, radius }) => near >= depth[0] && near <= depth[1] && (radius < 3 || taken.size === 0),
        );
        if (!choices.length) continue;

        const thing =
            choices[Number(random.weighted(Object.fromEntries(choices.map(({ odds }, at) => [`${at}`, odds]))))];
        const at = freeSpot(context, thing.radius, Math.max(1.2, thing.radius));
        if (!at) continue;

        const depth = depthAt(context, at);
        if (depth < thing.depth[0] || depth > thing.depth[1]) continue;

        thing.lay(context, at, depth);
        if (thing.radius >= 3) taken.add(thing);
    }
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
const weedOf = ({ info: { coordinates, worldSeed } }: ChunkContext): 'kelp' | 'kelpDark' =>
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
