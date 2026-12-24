import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, QuarterTurns, Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { drawAnimal } from '../props/animals';
import { addEasel, addHarp, addMusicStand } from '../props/homeFurniture';
import { addBirdcage, addBookcase, addGramophone, addGrandfatherClock, addTelephoneTable } from '../props/homeProps';
import { addAnimalSkull } from '../props/rockProps';
import { addDollhouse, addRockingHorse } from '../props/sculptureProps';
import { addSmallThing, type SmallThing, smallThingReach } from '../props/smallThings';
import { addGlow } from './lighting';

/**
 * Who a cabin belonged to, read from what they kept in it: the one place out here where the weather stops at the door
 * and every shelf holds something someone could not part with.
 */
export const cabinKeepers = [
    'naturalist',
    'operator',
    'fisher',
    'musician',
    'clockMender',
    'astronomer',
    'child',
    'painter',
    'correspondent',
] as const;
export type CabinKeeper = (typeof cabinKeepers)[number];

type Furnishing = (context: ChunkContext, placement: PropPlacement) => void;

type Keeping = {
    /** What lies on the table, from its left end to the lamp. */
    table: readonly SmallThing[];
    /** What stands on the shelves, drawn from again and again. */
    shelves: readonly SmallThing[];
    /** Against the wall by the stove, and under the window at the back. */
    besideStove: Furnishing;
    underWindow: Furnishing;
    /** What hangs from the beams overhead: a length of string, and what is at the end of it. */
    hung: (context: ChunkContext, at: Vec3, random: SeededRandom) => void;
};

const books: Furnishing = (context, placement) => addBookcase(context, placement, 0.9, 'teak');

/** A crate with a few more things standing on it. */
const crateOf =
    (...things: readonly SmallThing[]): Furnishing =>
    (context, placement) =>
        context.withFrame({ ...placement, decay: 'whole' }, () => {
            const { mesh } = context;
            for (const y of [0.02, 0.2, 0.38]) mesh.box('plankOld', [-0.42, y, -0.24], [0.42, y + 0.15, 0.24]);
            for (const x of [-0.4, 0.4]) mesh.box('deadwood', [x - 0.03, 0, -0.26], [x + 0.03, 0.55, 0.26]);
            mesh.box('plankOld', [-0.45, 0.55, -0.27], [0.45, 0.575, 0.27]);
            standAlong(context, things, [-0.4, 0.4], 0, 0.576);
            context.addBoxCollider({ x0: -0.45, z0: -0.27, x1: 0.45, z1: 0.27 });
        });

/** Stands as many of `things` side by side along x as fit between `reach`, each turned a little. */
export const standAlong = (
    context: ChunkContext,
    things: readonly SmallThing[],
    [from, to]: Vec2,
    z: number,
    y: number,
): void => {
    const { random } = context;
    let x = from;
    for (const thing of things) {
        const reach = Math.min(smallThingReach[thing], 0.2);
        if (x + reach * 2 > to + 0.02) continue;

        addSmallThing(
            context,
            {
                position: [x + reach, z + random.range(-0.015, 0.02)],
                turns: 0,
                elevation: y,
                pose: { yaw: random.range(-0.35, 0.35) },
            },
            thing,
            random,
        );
        x += reach * 2 + random.range(0.015, 0.06);
    }
};

const string = ({ mesh }: ChunkContext, [x, y, z]: Vec3, length: number, material: MaterialKey = 'rope'): Vec3 => {
    const end: Vec3 = [x, y - length, z];
    mesh.tube(material, [x, y, z], end, 0.0025, 3);
    return end;
};

/** Stalks tied head down to dry. */
const hangHerbs: Keeping['hung'] = (context, at, random) => {
    const [x, y, z] = string(context, at, 0.07);
    for (let stalk = 0; stalk < 7; stalk++) {
        const [angle, out] = [random.range(0, 6.3), random.range(0.02, 0.06)];
        const tip: Vec3 = [x + Math.cos(angle) * out, y - random.range(0.2, 0.3), z + Math.sin(angle) * out];
        context.mesh.taperedTube(
            random.pick(['foliageOlive', 'bleachedWood'] as const),
            [x, y, z],
            tip,
            [0.004, 0.009],
            4,
        );
    }
};

/** Fish split and hung to dry over the stove. */
const hangFish: Keeping['hung'] = (context, at) => {
    const [x, y, z] = string(context, at, 0.05);
    context.mesh.withFrame(
        { position: [x, z], turns: 1, pose: { pitch: -Math.PI / 2, scale: 0.42 } },
        () => drawAnimal(context.mesh, 'carp', 'standing', 'furPale'),
        y - 0.2,
    );
};

/** A star folded from paper, one in a few of them faintly alight. */
const hangStar: Keeping['hung'] = (context, at, random) => {
    const [x, y, z] = string(context, at, random.range(0.08, 0.3));
    const size = random.range(0.035, 0.07);
    const material = random.pick(['fairCream', 'gold', 'lanternGlow'] as const);
    const [turn, points] = [random.range(0, 3), 5];
    const middle: Vec3 = [x, y - size, z];
    for (let point = 0; point < points; point++) {
        const around = (step: number, out: number): Vec3 => {
            const angle = (step / points) * Math.PI * 2 + Math.PI / 2;
            const across = Math.cos(angle) * out;
            return [
                middle[0] + across * Math.cos(turn),
                middle[1] + Math.sin(angle) * out,
                middle[2] + across * Math.sin(turn),
            ];
        };
        context.mesh.taperedTube(material, middle, around(point, size), [size * 0.32, 0.001], 4);
    }
};

/** A pocket watch on its chain, turning. */
const hangWatch: Keeping['hung'] = (context, at, random) => {
    const [x, y, z] = string(context, at, random.range(0.1, 0.32), 'brass');
    const turns = random.range(0, 3);
    context.mesh.withFrame(
        { position: [x, z], turns: 0, pose: { yaw: turns } },
        () => {
            const { mesh } = context;
            mesh.torus('brass', [0, 0, 0], 0.03, 0.005, { axis: 'z' });
            mesh.ellipsoid('fairCream', [0, 0, 0], [0.028, 0.028, 0.004]);
            mesh.box('charBlack', [-0.0015, 0, 0.004], [0.0015, 0.021, 0.0055]);
            mesh.box('charBlack', [0, -0.0015, 0.004], [0.015, 0.0015, 0.0055]);
        },
        y - 0.03,
    );
};

/** A world on a wire, some with a ring round it. */
const hangPlanet: Keeping['hung'] = (context, at, random) => {
    const [x, y, z] = string(context, at, random.range(0.06, 0.28), 'brass');
    const radius = random.range(0.025, 0.07);
    const material = random.pick(['fairRed', 'fairBlue', 'brass', 'fairCream', 'celadon', 'porcelain'] as const);
    context.mesh.sphere(material, [x, y - radius, z], radius, 12);
    if (random.chance(0.35)) context.mesh.torus('brass', [x, y - radius, z], radius * 1.6, 0.004, { axis: 'y' });
};

/** Sheet music, letters or drawings pegged on a line. */
const hangPaper: Keeping['hung'] = (context, at, random) => {
    const [x, y, z] = string(context, at, 0.04);
    const [wide, high] = [random.range(0.07, 0.1), random.range(0.2, 0.28)];
    context.mesh.withFrame(
        { position: [x, z], turns: 0, pose: { yaw: random.range(-0.5, 0.5), pitch: random.range(-0.1, 0.1) } },
        () => {
            const { mesh } = context;
            mesh.box('fairCream', [-wide, -high, -0.001], [wide, 0, 0.001]);
            for (let line = 1; line < 6; line++)
                for (const out of [-0.0018, 0.0016])
                    mesh.box(
                        'charBlack',
                        [-wide * 0.75, -high * (line / 6.5) - 0.003, out],
                        [wide * random.range(0.1, 0.75), -high * (line / 6.5), out + 0.0003],
                    );
            mesh.box('deadwood', [-0.006, -0.02, -0.006], [0.006, 0.02, 0.006]);
        },
        y,
    );
};

const keepings: Record<CabinKeeper, Keeping> = {
    naturalist: {
        table: ['openBook', 'jamJar', 'seashell', 'binoculars', 'scissors'],
        shelves: [
            'jamJar',
            'terrarium',
            'animalFigurine',
            'jamJar',
            'bookStack',
            'seashell',
            'birdhouse',
            'jamJar',
            'eggs',
        ],
        besideStove: crateOf('terrarium', 'pottedPlant'),
        underWindow: (context, placement) => {
            crateOf()(context, placement);
            addAnimalSkull(context, { ...placement, elevation: 0.58 });
        },
        hung: hangHerbs,
    },
    operator: {
        table: ['radio', 'headphones', 'notebook', 'mug'],
        shelves: [
            'radio',
            'cassette',
            'folder',
            'flashlight',
            'cassette',
            'bookStack',
            'headphones',
            'cassette',
            'clock',
        ],
        besideStove: crateOf('typewriter', 'mug'),
        underWindow: books,
        hung: hangPaper,
    },
    fisher: {
        table: ['compass', 'mug', 'paperBoat', 'bowl', 'pipe'],
        shelves: ['can', 'fishBowl', 'paperBoat', 'lantern', 'jug', 'seashell', 'can', 'paperBoat', 'compass'],
        besideStove: crateOf('kettle', 'cuttingBoard'),
        underWindow: crateOf('boots', 'lantern'),
        hung: hangFish,
    },
    musician: {
        table: ['musicBox', 'metronome', 'record', 'wineGlass'],
        shelves: ['record', 'metronome', 'musicBox', 'record', 'candelabra', 'bookStack', 'record', 'photoFrame'],
        besideStove: addGramophone,
        underWindow: (context, placement) =>
            context.random.chance(0.5) ? addHarp(context, placement) : addMusicStand(context, placement),
        hung: hangPaper,
    },
    clockMender: {
        table: ['pocketWatch', 'clock', 'scissors', 'glasses', 'oilCan'],
        shelves: ['clock', 'hourglass', 'clock', 'pocketWatch', 'clock', 'metronome', 'clock', 'musicBox', 'clock'],
        besideStove: addGrandfatherClock,
        underWindow: crateOf('clock', 'hourglass', 'clock'),
        hung: hangWatch,
    },
    astronomer: {
        table: ['telescope', 'openBook', 'globe', 'mug'],
        shelves: ['globe', 'hourglass', 'bookStack', 'snowGlobe', 'compass', 'telescope', 'notebook', 'globe'],
        besideStove: books,
        underWindow: crateOf('telescope', 'globe'),
        hung: hangPlanet,
    },
    child: {
        table: ['jigsaw', 'tinSoldiers', 'cardHouse'],
        shelves: [
            'doll',
            'toyTrain',
            'plush',
            'matryoshka',
            'tinSoldiers',
            'spinningTop',
            'snowGlobe',
            'rubberDuck',
            'puppet',
        ],
        besideStove: addDollhouse,
        underWindow: addRockingHorse,
        hung: hangStar,
    },
    painter: {
        table: ['paintTin', 'penCup', 'jamJar', 'rag'],
        shelves: ['paintTin', 'vase', 'figurine', 'jamJar', 'bookStack', 'mask', 'paintTin', 'photoFrame'],
        besideStove: crateOf('paintTin', 'flowers', 'jamJar'),
        underWindow: (context, placement) => addEasel(context, placement),
        hung: hangPaper,
    },
    correspondent: {
        table: ['typewriter', 'letters', 'photoFrame', 'inkwell'],
        shelves: ['letters', 'photoFrame', 'parcel', 'letters', 'bookStack', 'photoFrame', 'inkwell', 'hatbox'],
        besideStove: addTelephoneTable,
        underWindow: (context, placement) =>
            context.random.chance(0.4) ? addBirdcage(context, placement) : books(context, placement),
        hung: hangPaper,
    },
};

/** What `keeper` left on the table, along it from -x. */
export const tableOf = (keeper: CabinKeeper): readonly SmallThing[] => keepings[keeper].table;

/** What `keeper` has on the shelves, in an order of its own each time. */
export const shelvesOf = (keeper: CabinKeeper, random: SeededRandom): readonly SmallThing[] =>
    random.shuffle([...keepings[keeper].shelves]);

/** Photographs pinned up on a wall round `at`, facing `turns`, a string run between two of them. */
const addPinnedPhotographs = (context: ChunkContext, at: Vec3, turns: QuarterTurns, count: number): void => {
    const { mesh, random } = context;
    mesh.withFrame(
        { position: [at[0], at[2]], turns },
        () => {
            const pins: Vec3[] = [];
            for (let photograph = 0; photograph < count; photograph++) {
                const x = ((photograph + 0.5) / count - 0.5) * count * 0.19 + random.range(-0.02, 0.02);
                const y = (photograph % 2 ? 0.1 : -0.1) + random.range(-0.03, 0.03);
                const [wide, high] = random.chance(0.5) ? [0.075, 0.055] : [0.05, 0.068];
                const roll = random.range(-0.14, 0.14);
                mesh.orientedBox('fairCream', [x, y, 0.004], [wide * 2, high * 2, 0.002], [0, 0, roll]);
                mesh.orientedBox(
                    random.pick(['cardboard', 'plasticBeige', 'carBrown', 'foliageOlive', 'pewter'] as const),
                    [x, y, 0.0055],
                    [wide * 1.75, high * 1.7, 0.001],
                    [0, 0, roll],
                );
                // Whoever it was, small against whatever stood behind them.
                for (let person = random.integer(0, 2); person > 0; person--) {
                    const across = x + (person - 1) * 0.035 - 0.01;
                    mesh.orientedBox(
                        'carBlack',
                        [across, y - high * 0.3, 0.0062],
                        [0.018, high * 0.8, 0.0008],
                        [0, 0, roll],
                    );
                    mesh.ellipsoid(
                        'carBlack',
                        [across, y + high * 0.22, 0.0062],
                        [0.007, 0.009, 0.001],
                        [0, 1, 0],
                        0,
                        6,
                    );
                }
                pins.push([x, y + high * 0.86, 0.009]);
                mesh.sphere('fairRed', [x, y + high * 0.86, 0.009], 0.005, 5);
            }
            for (let pin = 0; pin + 1 < pins.length; pin += 1)
                if (random.chance(0.45)) mesh.tube('woolRed', pins[pin], pins[pin + 1], 0.0014, 3);
        },
        at[1],
    );
};

const flame = { kind: 'fire' } as const satisfies LightBehavior;

/** Candles let burn down on whatever they stand on, in a pool of their own wax. */
const addCandles = (context: ChunkContext, [x, y, z]: Vec3, count: number, candela: number): void => {
    const { mesh, random } = context;
    for (let candle = 0; candle < count; candle++) {
        const at: Vec2 = [x + (candle - (count - 1) / 2) * 0.09, z + random.range(-0.02, 0.02)];
        const top = y + random.range(0.05, 0.17);
        mesh.cylinder('candleWax', at, 0.017, [y, top], { segments: 8, topRadius: 0.015 });
        mesh.ellipsoid('candleWax', [at[0], y, at[1]], [0.034, 0.008, 0.03]);
        const light = candle ? {} : { lightPosition: [x, top + 0.25, z] as Vec3, candela };
        addGlow(context, 'nakedFlame', { behavior: flame, ...light }, (slot) =>
            mesh.flame(slot, [at[0], top, at[1]], 0.055, 30),
        );
    }
};

/** Where a keeper's belongings go in a cabin, in its own frame. */
export type CabinRoom = {
    /** Half the room inside, along x and z. */
    half: Vec2;
    /** The beams across it: how high, and where along x. */
    beams: { height: number; at: readonly number[] };
    besideStove: PropPlacement;
    underWindow: PropPlacement;
    /** Photographs on the wall here. */
    photographs: { at: Vec3; turns: QuarterTurns };
    /** Where candles burn. */
    candles: Vec3;
};

/** Everything `keeper` kept, but for what is on the table and the shelves. */
export const furnishKept = (context: ChunkContext, keeper: CabinKeeper, room: CabinRoom): void => {
    const { random } = context;
    const { besideStove, underWindow, hung } = keepings[keeper];
    besideStove(context, room.besideStove);
    underWindow(context, room.underWindow);
    for (const x of room.beams.at)
        for (let z = -room.half[1] + 0.35; z < room.half[1] - 0.3; z += random.range(0.24, 0.5))
            hung(context, [x + random.range(-0.03, 0.03), room.beams.height, z], random);
    addPinnedPhotographs(context, room.photographs.at, room.photographs.turns, random.integer(5, 8));
    addCandles(context, room.candles, random.integer(2, 4), 2.4);
};
