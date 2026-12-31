import type { ChunkContext } from '../../construction/ChunkContext';
import { addHydrant, addTrafficSignal, addVendingMachine } from '../../construction/props/cityProps';
import { addSmoker } from '../../construction/props/deepProps';
import { addMotelSign, addPetrolPump, addWaterTower } from '../../construction/props/desertProps';
import { addDodgem, addPoleHorse, addTicketBooth } from '../../construction/props/fairProps';
import { addFigure } from '../../construction/props/figures';
import { addTree } from '../../construction/props/forestProps';
import { addArmchair, addGiltChair, addLuggageCart, addUrn } from '../../construction/props/grandProps';
import {
    addCrossMonument,
    addGraveAngel,
    addGraveLantern,
    addIronFence,
    addLychGate,
} from '../../construction/props/graveProps';
import { addDrum, addLotChair, addSwingSet } from '../../construction/props/outdoorProps';
import { addPhoneBooths } from '../../construction/props/phoneBooths';
import { addAmphora, addAnchor, addBrineFinger, addMooredFloat, addSeaMine } from '../../construction/props/reefProps';
import { addRowBoat } from '../../construction/props/rockProps';
import { addGrandPiano } from '../../construction/props/salonProps';
import { addTetrapod } from '../../construction/props/seaProps';
import { addFishingHut, addFrozenBlock } from '../../construction/props/winterProps';
import { addFallenGiant, addForestTent } from '../../construction/props/woodlandProps';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import { wheelHeartsIn } from '../seaForms';
import type { ShoreStyle } from '../shores';
import { askew } from './recipes';
import { depthAt, headingDown, shoreOfRoom } from './seaGround';
import { hashByStretch, layOneOf, settled, type Thing } from './seaThings';

/**
 * What the place ashore lost to the sea, standing about on the bed as far down as the day comes, one kind of thing to a
 * stretch of it. It is what tells someone down there whose sea this is: a fair's horses, a street's signals, a hotel's
 * chairs. Past the last of the daylight nothing of it is left.
 */

/** Upright yet, more or less, and sunk a little: where it stood when the sea came. */
const stood = (context: ChunkContext, position: Vec2, tilt = 0.09, sink = 0.18): PropPlacement => {
    const { random } = context;
    return {
        position,
        turns: 0,
        elevation: context.groundHeight(position) - random.range(0.2, 1) * sink,
        pose: askew(random, Math.PI, tilt),
    };
};

/** How far down each shore's things lie, in metres of water. */
const daylight: Vec2 = [2.2, 24];

type Relic = Omit<Thing, 'depth'> & { depth?: Vec2 };
const relic = ({ depth = daylight, ...thing }: Relic): Thing => ({ ...thing, depth });

const stripes = [
    ['fairRed', 'fairCream'],
    ['fairTeal', 'fairYellow'],
    ['fairBlue', 'fairCream'],
] as const;

/** A row of floats on their lines, all moored for boats that never came back to them. */
const floats = (paint: 'fairRed' | 'fairYellow' | 'fairCream'): Relic => ({
    radius: 2.6,
    odds: 1.2,
    depth: [4, 26],
    lay: (context, at) => {
        const { random } = context;
        const heading = random.range(0, Math.PI);
        for (let line = -1; line <= 1; line++) {
            const by: Vec2 = [at[0] + Math.cos(heading) * line * 1.7, at[1] + Math.sin(heading) * line * 1.7];
            addMooredFloat(context, by, depthAt(context, by) * random.range(0.35, 0.8), paint);
        }
    },
});

const anchor: Relic = {
    radius: 1.4,
    odds: 1.2,
    lay: (context, at) => addAnchor(context, stood(context, at, 0.5, 0.5), context.random.range(1.9, 3)),
};

const jars: Relic = {
    radius: 1.7,
    odds: 2.6,
    lay: (context, at) => {
        const { random } = context;
        for (let jar = random.integer(4, 7); jar > 0; jar--) {
            const by: Vec2 = [at[0] + random.range(-1.5, 1.5), at[1] + random.range(-1.5, 1.5)];
            const lies = random.chance(0.75);
            addAmphora(
                context,
                {
                    position: by,
                    turns: 0,
                    elevation: context.groundHeight(by) + (lies ? random.range(0, 0.1) : -0.2),
                    pose: {
                        yaw: random.range(-Math.PI, Math.PI),
                        pitch: lies ? random.range(1.3, 1.6) : random.range(-0.3, 0.3),
                    },
                },
                random.range(0.8, 1.25),
            );
        }
    },
};

/** Trees that stood here when the sea came up round them, and have not been told. */
const drownedStand: Relic = {
    radius: 4.6,
    odds: 5,
    depth: [3, 22],
    lay: (context, at, depth) => {
        const { random } = context;
        for (let tree = random.integer(3, 5); tree > 0; tree--) {
            const by: Vec2 = [at[0] + random.range(-4, 4), at[1] + random.range(-4, 4)];
            addTree(context, stood(context, by, 0.09, 0.3), {
                kind: random.weighted({ dead: 3, conifer: 1 }),
                height: Math.min(12, Math.max(4.5, depth * random.range(0.55, 1.05))),
                girth: random.range(0.17, 0.33),
                bare: true,
            });
        }
    },
};

/** One figure with its back to the shore. */
const bather = (material: 'drownedStone' | 'marbleWhite'): Relic => ({
    radius: 0.8,
    odds: 1.3,
    lay: (context, position) =>
        addFigure(
            context,
            {
                position,
                turns: 0,
                elevation: context.groundHeight(position) - context.random.range(0.05, 0.6),
                pose: { yaw: headingDown(context), roll: context.random.range(-0.1, 0.1) },
            },
            { pose: context.random.pick(['standing', 'walking', 'coveringEyes'] as const), material },
        ),
});

/** What each shore has lost, and how often against the rest of it. */
const relics: Record<ShoreStyle, readonly Relic[]> = {
    strand: [
        anchor,
        floats('fairCream'),
        { radius: 1.9, odds: 1, lay: (context, at) => addSwingSet(context, stood(context, at)) },
        { radius: 1.3, odds: 1.2, lay: (context, at) => addRowBoat(context, settled(context, at, 0.35, 0.25)) },
        { radius: 0.6, odds: 0.8, lay: (context, at) => addLotChair(context, stood(context, at)) },
    ],
    dunes: [
        // Its lights are on yet. There are rooms.
        { radius: 1.3, odds: 2, depth: [6, 24], lay: (context, at) => addMotelSign(context, stood(context, at), true) },
        { radius: 0.8, odds: 1.4, lay: (context, at) => addPetrolPump(context, stood(context, at, 0.16)) },
        {
            radius: 2.2,
            odds: 0.9,
            depth: [9, 24],
            lay: (context, at) => addWaterTower(context, stood(context, at, 0.12, 0.6), 8),
        },
        jars,
    ],
    wood: [
        drownedStand,
        { radius: 1.7, odds: 0.9, lay: (context, at) => addForestTent(context, stood(context, at, 0.04, 0.08)) },
        {
            radius: 4.6,
            odds: 1.2,
            lay: (context, at) => addFallenGiant(context, settled(context, at, 0.04, 0.2, 8), 8),
        },
        { radius: 1.9, odds: 0.8, lay: (context, at) => addSwingSet(context, stood(context, at)) },
    ],
    ice: [
        {
            radius: 1.8,
            odds: 3,
            depth: [2, 9],
            lay: (context, at) => {
                const { random } = context;
                for (let finger = random.integer(1, 3); finger > 0; finger--) {
                    const by: Vec2 = [at[0] + random.range(-1.7, 1.7), at[1] + random.range(-1.7, 1.7)];
                    addBrineFinger(context, by, depthAt(context, by) + 0.1);
                }
            },
        },
        {
            radius: 1.4,
            odds: 1.6,
            lay: (context, at) =>
                addFrozenBlock(
                    context,
                    stood(context, at, 0.2, 0.4),
                    context.random.pick(['door', 'chair', 'person', 'telephone'] as const),
                ),
        },
        { radius: 1.7, odds: 0.8, lay: (context, at) => addFishingHut(context, stood(context, at, 0.14, 0.2), false) },
        {
            radius: 0.8,
            odds: 1.2,
            depth: [6, 26],
            lay: (context, at, depth) => addSeaMine(context, at, depth * context.random.range(0.4, 0.7)),
        },
    ],
    city: [
        {
            radius: 0.8,
            odds: 2,
            depth: [4, 24],
            lay: (context, at) => addTrafficSignal(context, stood(context, at, 0.12)),
        },
        // Somebody has only just left it hanging.
        {
            radius: 1.1,
            odds: 1.6,
            lay: (context, at) => addPhoneBooths(context, stood(context, at, 0.06), { count: 1, calling: 0 }),
        },
        { radius: 0.9, odds: 1.4, lay: (context, at) => addVendingMachine(context, stood(context, at, 0.12)) },
        { radius: 0.6, odds: 0.8, lay: (context, at) => addHydrant(context, stood(context, at, 0.08)) },
    ],
    seawall: [
        {
            radius: 0.8,
            odds: 2,
            depth: [6, 26],
            lay: (context, at, depth) => addSeaMine(context, at, depth * context.random.range(0.4, 0.75)),
        },
        {
            radius: 2.4,
            odds: 2,
            lay: (context, at) => {
                const { random } = context;
                for (let block = random.integer(2, 4); block > 0; block--) {
                    const by: Vec2 = [at[0] + random.range(-1.4, 1.4), at[1] + random.range(-1.4, 1.4)];
                    addTetrapod(context, settled(context, by, 0.5, 0.4), random.range(0.9, 1.7));
                }
            },
        },
        {
            radius: 1.3,
            odds: 1.2,
            lay: (context, at) => {
                for (let drum = context.random.integer(2, 4); drum > 0; drum--) {
                    const { random } = context;
                    const by: Vec2 = [at[0] + random.range(-1.1, 1.1), at[1] + random.range(-1.1, 1.1)];
                    addDrum(context, settled(context, by, 0.5, 0.3));
                }
            },
        },
        anchor,
    ],
    resort: [
        { radius: 1.6, odds: 1.2, lay: (context, at) => addGrandPiano(context, stood(context, at, 0.12, 0.2)) },
        {
            radius: 1.6,
            odds: 2,
            lay: (context, at) => {
                const { random } = context;
                for (let chair = random.integer(2, 5); chair > 0; chair--) {
                    const by: Vec2 = [at[0] + random.range(-1.4, 1.4), at[1] + random.range(-1.4, 1.4)];
                    addGiltChair(context, stood(context, by, 0.12, 0.08), random.chance(0.4));
                }
            },
        },
        { radius: 0.9, odds: 1.4, lay: (context, at) => addUrn(context, stood(context, at, 0.12), 1.7) },
        { radius: 1, odds: 1, lay: (context, at) => addLuggageCart(context, stood(context, at, 0.1)) },
        { ...bather('marbleWhite'), odds: 1 },
    ],
    pier: [
        // They have got away from the ride, and are making for the deep.
        {
            radius: 2.6,
            odds: 3,
            lay: (context, at) => {
                const { random } = context;
                const heading = headingDown(context);
                for (let horse = random.integer(2, 4); horse > 0; horse--) {
                    const position: Vec2 = [at[0] + random.range(-2.3, 2.3), at[1] + random.range(-2.3, 2.3)];
                    addPoleHorse(
                        context,
                        {
                            position,
                            turns: 0,
                            elevation: context.groundHeight(position) - random.range(0.1, 0.7),
                            pose: { yaw: heading + random.range(-0.35, 0.35), roll: random.range(-0.16, 0.16) },
                        },
                        {
                            coat: random.pick(['fairCream', 'fairCream', 'fairTeal'] as const),
                            saddle: random.pick(['fairRed', 'fairBlue', 'fairYellow'] as const),
                            fine: false,
                        },
                    );
                }
            },
        },
        {
            radius: 1.3,
            odds: 1.6,
            lay: (context, at) =>
                addDodgem(
                    context,
                    settled(context, at, 0.2, 0.25),
                    context.random.pick(['fairRed', 'fairBlue', 'fairYellow'] as const),
                    2.6,
                ),
        },
        {
            radius: 1.4,
            odds: 1.2,
            lay: (context, at) =>
                addTicketBooth(
                    context,
                    stood(context, at, 0.08),
                    context.random.pick(stripes),
                    context.random.chance(0.6) ? 'bulbs' : 'dark',
                ),
        },
        floats('fairRed'),
    ],
    graves: [
        { radius: 1, odds: 2, lay: (context, at) => addGraveAngel(context, stood(context, at, 0.12, 0.3), 1.3) },
        { radius: 1.1, odds: 1.4, lay: (context, at) => addCrossMonument(context, stood(context, at, 0.14, 0.3)) },
        { radius: 2, odds: 0.9, lay: (context, at) => addLychGate(context, stood(context, at, 0.05)) },
        {
            radius: 2,
            odds: 1.2,
            lay: (context, at) => {
                const turn = context.random.range(0, Math.PI);
                const end = (way: number): Vec2 => [at[0] + Math.cos(turn) * way, at[1] + Math.sin(turn) * way];
                context.mesh.withFrame({ position: [0, 0], turns: 0, elevation: context.groundHeight(at) - 0.1 }, () =>
                    addIronFence(context, end(-1.8), end(1.8)),
                );
            },
        },
        { radius: 0.6, odds: 1.2, lay: (context, at) => addGraveLantern(context, stood(context, at), true) },
    ],
    black: [
        {
            radius: 1.4,
            odds: 3,
            depth: [5, 26],
            lay: (context, at) => {
                addSmoker(context, at, context.random.range(1.4, 2.8));
                context.addLight([at[0], context.groundHeight(at) + 0.8, at[1]], {
                    color: 0xff6a2a,
                    candela: 4,
                    behavior: { kind: 'steady' },
                });
            },
        },
        { ...bather('drownedStone'), odds: 1.4 },
    ],
    // The trees are there already (`seaGround.ts`).
    mudflat: [
        { radius: 1.3, odds: 1.6, lay: (context, at) => addRowBoat(context, settled(context, at, 0.4, 0.4)) },
        { ...bather('drownedStone'), odds: 1.4 },
        { radius: 0.6, odds: 1.2, lay: (context, at) => addGraveLantern(context, stood(context, at), true) },
    ],
    riviera: [
        jars,
        { ...bather('marbleWhite'), odds: 2 },
        { radius: 0.9, odds: 1, lay: (context, at) => addUrn(context, stood(context, at, 0.4, 0.4), 1.6) },
        floats('fairYellow'),
    ],
};

/** What a stretch of the bed is where its shore's things lie, all of one kind: here the horses, and further on the booths. */
const relicOfStretch = (context: ChunkContext): Thing => {
    const things = relics[shoreOfRoom(context)];
    let drawn = hashByStretch(context, 'relic') * things.reduce((sum, { odds }) => sum + odds, 0);
    const found = things.find(({ odds }) => {
        drawn -= odds;
        return drawn < 0;
    });
    return relic(found ?? things[0]);
};

/** Whether what lies on a stretch of the bed is what its shore lost to it, rather than one of the great things. */
export const isLostStretch = (context: ChunkContext): boolean => hashByStretch(context, 'lost') < 0.55;

/** Lays, at `chance`, one more of what its shore has lost on this stretch of the bed, where the day still reaches it. */
export const layRelic = (context: ChunkContext, chance: number): void => {
    if (isLostStretch(context) && context.random.chance(chance)) layOneOf(context, [relicOfStretch(context)]);
};

/** Sets one thing down at the very middle of each wheel drawn on the bed in the room, dead upright, facing the shore. */
export const layWheelHearts = (context: ChunkContext): void => {
    const { info, random, origin, size } = context;
    if (!info.ground?.coast?.formed) return;

    for (const [x, z] of wheelHeartsIn(shoreOfRoom(context), origin, size)) {
        const position: Vec2 = [x - origin[0], z - origin[1]];
        const isDeepEnough = depthAt(context, position) > 1.6;
        if (!isDeepEnough || !context.placement.claim(rectAround(position, 0.8))) continue;

        const placement: PropPlacement = {
            position,
            turns: 0,
            elevation: context.groundHeight(position),
            pose: { yaw: headingDown(context) + Math.PI },
        };
        switch (random.weighted({ chair: 3, lantern: 2, armchair: 1.4, child: 1 })) {
            case 'chair':
                addLotChair(context, placement);
                break;
            case 'lantern':
                addGraveLantern(context, placement, true);
                break;
            case 'armchair':
                addArmchair(context, placement);
                break;
            case 'child':
                addFigure(context, placement, { pose: 'crouching', material: 'drownedStone' });
                break;
        }
    }
};
