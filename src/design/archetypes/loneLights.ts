import type { ChunkContext } from '../../construction/ChunkContext';
import { addCandelabra } from '../../construction/props/catacombProps';
import { addStreetLamp } from '../../construction/props/cityProps';
import { addPoleHorse } from '../../construction/props/fairProps';
import { addBusStop, addWell } from '../../construction/props/farmProps';
import { addHangingLantern, addStump } from '../../construction/props/forestProps';
import { addArmchair } from '../../construction/props/grandProps';
import { addGraveLantern } from '../../construction/props/graveProps';
import { addFirePit } from '../../construction/props/hellProps';
import { addClawBath, addDeckchair } from '../../construction/props/homeFurniture';
import {
    addFloorLamp,
    addGramophone,
    addIronBed,
    addRockingChair,
    addTelephoneTable,
    addTelevision,
    addUprightPiano,
} from '../../construction/props/homeProps';
import { addVendingMachine } from '../../construction/props/officeProps';
import { addParkBench, addSwingSet } from '../../construction/props/outdoorProps';
import { addRowBoat } from '../../construction/props/rockProps';
import { addRockingHorse } from '../../construction/props/sculptureProps';
import { addStoneLantern } from '../../construction/props/spaProps';
import { addPayphone } from '../../construction/props/streetProps';
import { addForestTent } from '../../construction/props/woodlandProps';
import type { Vec2 } from '../../types/geometry';
import { askew } from './recipes';

/**
 * One thing left under one light in the middle of a wood, in a frame of its own: whoever comes sees the light
 * between the trunks long before what stands in it. Each keeps within 1.9 m of its middle and faces +z.
 */
type LoneScene = { weight: number; set: (context: ChunkContext) => void };

const at = (x: number, z: number, yaw = 0) => ({ position: [x, z] as Vec2, turns: 0 as const, pose: { yaw } });

/** A post as high as a man can reach with a crook at its top and a storm lantern off it, leaning over `toward`. */
const lanternOnPost = (context: ChunkContext, [x, z]: Vec2, toward: 1 | -1, lit = true): void => {
    context.mesh.box('deadwood', [x - 0.05, -0.4, z - 0.05], [x + 0.05, 2.15, z + 0.05]);
    context.mesh.tube('deadwood', [x, 2.05, z], [x + toward * 0.45, 2.05, z], 0.03, 5);
    context.addCircleCollider([x, z], 0.08);
    addHangingLantern(context, [x + toward * 0.42, 2, z], lit);
};

const scenes = {
    benchUnderStreetLamp: {
        weight: 2.4,
        set: (context) => {
            addParkBench(context, at(0, 0), context.random.range(1.5, 1.9));
            addStreetLamp(context, at(1.5, -0.6), { height: context.random.range(3.2, 4.2) });
        },
    },
    benchAndLantern: {
        weight: 2,
        set: (context) => {
            addParkBench(context, at(0, 0), context.random.range(1.4, 1.8));
            lanternOnPost(context, [1.3, 0], -1);
        },
    },
    readingChair: {
        weight: 1.6,
        set: (context) => {
            addArmchair(context, at(-0.3, 0, context.random.range(-0.3, 0.3)));
            addFloorLamp(context, at(0.75, -0.2), true);
        },
    },
    rockingChair: {
        weight: 1.1,
        set: (context) => {
            addRockingChair(context, at(-0.2, 0, context.random.range(-0.4, 0.4)));
            lanternOnPost(context, [0.95, -0.2], -1);
        },
    },
    payphone: { weight: 1.3, set: (context) => addPayphone(context, at(0, 0)) },
    telephone: {
        weight: 0.8,
        set: (context) => {
            addTelephoneTable(context, at(-0.35, 0));
            addFloorLamp(context, at(0.6, -0.1), true);
        },
    },
    vendingMachine: { weight: 1, set: (context) => addVendingMachine(context, at(0, 0)) },
    television: {
        weight: 1.2,
        set: (context) => {
            addTelevision(context, at(0, -1), true);
            addArmchair(context, at(0, 1, Math.PI + context.random.range(-0.2, 0.2)));
        },
    },
    busStop: {
        weight: 1.1,
        set: (context) => {
            addBusStop(context, at(-0.2, -0.3));
            addStreetLamp(context, at(1.7, -0.5), { height: 3.8 });
        },
    },
    piano: {
        weight: 1,
        set: (context) => {
            addUprightPiano(context, at(0, 0));
            addCandelabra(context, at(1.2, 0.1), true);
        },
    },
    gramophone: {
        weight: 0.8,
        set: (context) => {
            addGramophone(context, at(-0.4, 0));
            addCandelabra(context, at(0.6, -0.1), true);
        },
    },
    well: {
        weight: 0.9,
        set: (context) => {
            addWell(context, at(-0.2, 0));
            lanternOnPost(context, [1.5, 0], -1);
        },
    },
    camp: {
        weight: 1.5,
        set: (context) => {
            addForestTent(context, at(-0.6, -0.9, 0.2));
            addFirePit(context, at(0.8, 0.9), 0.4);
        },
    },
    campfire: {
        weight: 1.4,
        set: (context) => {
            const { random } = context;
            addFirePit(context, at(0, 0), 0.5);
            const start = random.range(0, Math.PI * 2);
            for (let stump = random.integer(2, 4); stump > 0; stump--) {
                const angle = start + stump * 1.35;
                addStump(context, at(Math.cos(angle) * 1.4, Math.sin(angle) * 1.4, angle), random.range(0.2, 0.28));
            }
        },
    },
    bed: {
        weight: 0.9,
        set: (context) => {
            addIronBed(context, at(-0.3, 0));
            addFloorLamp(context, at(0.95, -0.8), true);
        },
    },
    bath: {
        weight: 0.7,
        set: (context) => {
            addClawBath(context, at(-0.2, 0));
            for (const [x, z] of [
                [0.8, -0.5],
                [0.9, 0.6],
            ])
                addCandelabra(context, at(x, z), true);
        },
    },
    swings: {
        weight: 1,
        set: (context) => {
            addSwingSet(context, at(0, 0.3));
            addStreetLamp(context, at(1.5, -1), { height: 3.6 });
        },
    },
    rockingHorse: {
        weight: 0.7,
        set: (context) => {
            addRockingHorse(context, at(0, 0, context.random.range(-0.5, 0.5)));
            lanternOnPost(context, [1, -0.3], -1);
        },
    },
    carouselHorse: {
        weight: 0.6,
        set: (context) => {
            addPoleHorse(context, at(0, 0), { coat: 'plasticWhite', saddle: 'fairRed' });
            addGraveLantern(context, at(1.2, -0.3), true);
        },
    },
    boat: {
        weight: 0.8,
        set: (context) => {
            addRowBoat(context, at(-0.3, 0, context.random.range(-0.5, 0.5)));
            lanternOnPost(context, [1.2, -0.4], -1);
        },
    },
    deckchairs: {
        weight: 0.8,
        set: (context) => {
            for (const x of [-0.65, 0.35]) addDeckchair(context, at(x, 0, context.random.range(-0.15, 0.15)));
            lanternOnPost(context, [1.2, -0.3], -1);
        },
    },
    shrine: {
        weight: 1.1,
        set: (context) => {
            const { random } = context;
            for (let lantern = random.integer(3, 5); lantern > 0; lantern--) {
                const angle = lantern * 1.257 + random.range(-0.2, 0.2);
                addStoneLantern(context, at(Math.cos(angle) * 1.5, Math.sin(angle) * 1.5, angle));
            }
        },
    },
} satisfies Record<string, LoneScene>;

/** Leaves one lonely, lit scene at `center`, turned any way. It needs level ground 2 m round. */
export const leaveLoneLight = (context: ChunkContext, center: Vec2): void => {
    const { random } = context;
    const odds = Object.fromEntries(Object.entries(scenes).map(([id, { weight }]) => [id, weight])) as Record<
        keyof typeof scenes,
        number
    >;
    const scene = scenes[random.weighted(odds)];
    context.withFrame({ position: center, turns: 0, pose: askew(random, Math.PI), decay: 'whole' }, () =>
        scene.set(context),
    );
};
