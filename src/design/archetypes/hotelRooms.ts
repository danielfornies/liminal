import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addFountain } from '../../construction/elements/structure';
import { addDropCeiling } from '../../construction/elements/vaults';
import { addWallPanel } from '../../construction/elements/wallDecor';
import { addVendingMachine } from '../../construction/props/cityProps';
import {
    addArmchair,
    addBanquette,
    addChandelier,
    addFlushLight,
    addGiltChair,
    addLampTable,
    addLuggageCart,
    addReceptionDesk,
    addServiceTrolley,
    addUrn,
} from '../../construction/props/grandProps';
import {
    addCoatStand,
    addDiningTable,
    addGrandfatherClock,
    addSofa,
    addSuitcases,
} from '../../construction/props/homeProps';
import {
    addBarCounter,
    addCardTable,
    addConsoleTable,
    addGrandPiano,
    addLinenCart,
    addLinenShelves,
    addOrangeTree,
    addWickerChair,
} from '../../construction/props/salonProps';
import { addPlant } from '../../construction/props/spaProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { rectAround, rectOf } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side, sides } from '../../types/world';
import { addArtwork, hangPaintings } from '../artworks';
import type { Archetype } from './archetype';
import { lowerCeiling } from './cityRecipes';
import { alongSolidWalls, fullRect, maybeDaylight, scatter } from './grandKit';
import { addCeilingGlobe } from './planRecipes';
import {
    anyWay,
    askew,
    axisFrame,
    claimAgainstRoomWall,
    claimFreeSpot,
    gridCenters,
    preferredAxis,
    solidSides,
    turnsToward,
} from './recipes';

/** A chandelier, unless the day already lights the room, when only now and then. */
const hangChandelier = (context: ChunkContext, at: Vec2, drop: number, radius: number, daylit: boolean): void => {
    if (!daylit || context.random.chance(0.25)) addChandelier(context, at, context.headroom - drop, radius);
};

/** Two armchairs and a sofa about a low table: a place to wait for someone who is not coming. */
const loungeGroup = (context: ChunkContext, daylit: boolean): boolean => {
    const { random } = context;
    const centre = claimFreeSpot(context, random, [1.6, 1.4], { clearance: 0.4, margin: 1.2 });
    if (!centre) return false;

    const cover = random.pick(['velvet', 'grandVelvetGreen', 'grandVelvetBlue', 'grandLeather', 'damask'] as const);
    addLampTable(context, { position: centre, turns: 0, pose: askew(random, 3) }, !daylit && random.chance(0.5));
    addSofa(context, { position: [centre[0], centre[1] - 1.0], turns: 0 }, cover, random.pick([1.8, 2.2]));
    for (const sign of [-1, 1] as const)
        if (random.chance(0.85))
            addArmchair(context, {
                position: [centre[0] + sign * 1.1, centre[1] + 0.5],
                turns: sign > 0 ? 3 : 1,
                pose: askew(random, 0.3),
            });
    return true;
};

/**
 * A bar lounge: a long bar against one wall with its stools and shelves of bottles, low sofas and armchairs
 * in groups, card tables, and a grand piano nobody has closed. A tall leaded window now and then lights it.
 */
const barLounge: Archetype = {
    zone: 'hotel',
    label: 'Bar lounge',
    weight: 1.6,
    build: (context) => {
        const { random } = context;
        const daylit = maybeDaylight(context, 0.35, {
            walls: 1,
            glass: ['backlitLeaded', 'backlitPanesWarm', 'backlitDappled'],
            layout: 'tall',
        });
        if (!daylit) lowerCeiling(context, random.pick([2.6, 2.8]));
        const room = fullRect(context);
        const side = solidSides(context);
        if (side.length) {
            const length = random.pick([3.6, 4.4, 5.2]);
            const bar = claimAgainstRoomWall(
                context,
                room,
                random.pick(side),
                [length, 1.9],
                0.45,
                random.range(-2, 2),
            );
            if (bar) addBarCounter(context, bar, length);
        }
        let groups = 0;
        for (let attempt = 0; attempt < 8 && groups < random.integer(1, 3); attempt++)
            if (loungeGroup(context, daylit)) groups++;
        if (random.chance(0.6)) {
            const spot = claimFreeSpot(context, random, [1, 1.8], { clearance: 0.5, margin: 1.4 });
            if (spot) addGrandPiano(context, { position: spot, turns: random.pick([0, 2]) });
        }
        scatter(context, random.integer(0, 2), [0.7, 0.7], (placement) => addCardTable(context, placement));
        hangChandelier(context, [8, 8], 1.0, 0.7, daylit);
        for (const at of gridCenters(context.size, 5.4))
            if (!context.lampsOffAt([at, 4]) && random.chance(0.5)) addFlushLight(context, [at, 4], 4);
        hangPaintings(context, random, { count: random.integer(1, 3), frame: 'gold' });
    },
};

/**
 * A breakfast room: a wall of milky glass or leaded panes, small round tables laid with cloths and cups,
 * a buffet along one wall under warm light, plants in the corners. By day most of its lamps are off.
 */
const breakfastRoom: Archetype = {
    zone: 'hotel',
    label: 'Breakfast room',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        const daylit = maybeDaylight(context, 0.8, {
            walls: random.integer(1, 2),
            glass: ['backlitPanesWarm', 'backlitMilk', 'backlitLeaded', 'backlitReeded'],
            layouts: { wall: 2, tall: 3, ribbon: 1.5 },
            frame: 'brass',
            strength: 1.1,
        });
        const room = fullRect(context);
        const sides = solidSides(context);
        if (sides.length) {
            const buffet = claimAgainstRoomWall(context, room, random.pick(sides), [4, 1], 0.5, random.range(-2, 2));
            if (buffet) {
                addReceptionDesk(context, buffet, 4);
                if (random.chance(0.5))
                    scatter(context, 1, [0.6, 0.45], (placement) => addServiceTrolley(context, placement));
            }
        }
        const wood = random.pick(['woodPanel', 'teak', 'laminate', 'grandOak'] as const);
        for (const x of gridCenters(size, 4))
            for (const z of gridCenters(size, 4)) {
                if (!random.chance(0.8)) continue;

                const spot: Vec2 = [x + random.range(-0.3, 0.3), z + random.range(-0.3, 0.3)];
                if (!context.placement.claim(rectAround(spot, 1.1, 0.8))) continue;
                addDiningTable(
                    context,
                    { position: spot, turns: random.pick([0, 1]), pose: askew(random, 0.04) },
                    { seats: random.pick([2, 4]), material: wood },
                );
            }
        for (const corner of [
            [1.2, 1.2],
            [size - 1.2, 1.2],
            [1.2, size - 1.2],
            [size - 1.2, size - 1.2],
        ] as Vec2[])
            if (random.chance(0.5) && context.placement.claim(rectAround(corner, 0.5)))
                addPlant(context, { position: corner, turns: 0 }, random.range(1.3, 1.9));
        for (const at of gridCenters(size, 5.4))
            if (!context.lampsOffAt([at, 8]) && !daylit) addFlushLight(context, [at, 8], 5);
        if (!daylit) hangChandelier(context, [8, 8], 0.9, 0.6, false);
    },
};

/**
 * A laundry corridor: linen shelving down both walls, canvas carts left across the way, an ice machine in a
 * nook, bare brass dishes with most of their light gone. The hotel's own back of house.
 */
const linenStore: Archetype = {
    zone: 'hotel',
    label: 'Linen store',
    weight: 1.2,
    build: (context) => {
        const { random, size } = context;
        alongSolidWalls(context, 2.3, [2, 0.6], (position, turns) => {
            if (random.chance(0.75)) addLinenShelves(context, { position, turns }, 2);
        });
        scatter(context, random.integer(2, 5), [0.6, 0.45], (placement) => addLinenCart(context, placement), 0.7);
        if (random.chance(0.6)) {
            const spot = claimFreeSpot(context, random, [0.4, 0.4], { clearance: 0.6, margin: 1.2 });
            if (spot) addVendingMachine(context, { position: spot, turns: random.pick([0, 1, 2, 3]) }, 'plasticWhite');
        }
        scatter(context, random.integer(0, 2), [0.6, 0.45], (placement) => addServiceTrolley(context, placement), 0.7);
        for (const x of gridCenters(size, 5.4))
            for (const z of gridCenters(size, 5.4))
                addFlushLight(context, [x, z], random.chance(0.4) ? 0 : random.chance(0.15) ? 3 : 5);
    },
};

/** A tall panel of lift doors, a pair in brushed steel and brass, with the indicator above it, in the wall at `side`. */
const liftDoors = (context: ChunkContext, side: 'n' | 'e' | 's' | 'w', centre: number): boolean => {
    const door = addWallPanel(context, side, [centre - 0.55, centre + 0.55], [0, 2.3], 'chrome', 'brass', {
        style: 'metal',
        motion: 'slide',
    });
    if (door) addWallPanel(context, side, [centre - 0.15, centre + 0.15], [2.5, 2.65], 'brass', 'brass');
    return door;
};

/** A point `along` the edge wall at `side` and `depth` out from it into the chunk, and the way a prop there faces. */
const nearWall = (size: number, side: Side, along: number, depth: number): { position: Vec2; heading: Vec2 } => {
    const near: Record<Side, { position: Vec2; heading: Vec2 }> = {
        n: { position: [along, depth], heading: [0, 1] },
        s: { position: [along, size - depth], heading: [0, -1] },
        w: { position: [depth, along], heading: [1, 0] },
        e: { position: [size - depth, along], heading: [-1, 0] },
    };
    return near[side];
};

/** The floor `depth` deep against the wall at `side`, from `from` to `to` along it. */
const wallStrip = (size: number, side: Side, [from, to]: Vec2, depth: number): Rect => {
    const strips: Record<Side, Rect> = {
        n: rectOf(from, 0, to, depth),
        s: rectOf(from, size - depth, to, size),
        w: rectOf(0, from, depth, to),
        e: rectOf(size - depth, from, size, to),
    };
    return strips[side];
};

/**
 * A lift lobby: a landing three metres deep under a lowered ceiling along one wall, a bank of two to four lifts
 * in steel and brass with call plates between them and the stair door at its end, and across from it a
 * console under a mirror, a banquette for the waiting and a green plant.
 */
const liftLobby: Archetype = {
    zone: 'hotel',
    label: 'Lift lobby',
    weight: 1.1,
    build: (context) => {
        const { random, size } = context;
        const solid = solidSides(context);
        const stretches = sides.flatMap((side): { side: Side; span: Vec2 }[] => {
            const { shape } = context.info.edges[side];
            if (shape.kind === 'open') return [];
            if (shape.kind === 'wall') return [{ side, span: [0.5, size - 0.5] }];

            const spans: Vec2[] = [
                [0.5, shape.start - 0.5],
                [shape.end + 0.5, size - 0.5],
            ];
            return spans.map((span) => ({ side, span }));
        });
        const fitting = stretches.filter(({ span }) => span[1] - span[0] >= 2 * 2.4 + 1.9);
        const bank = fitting.length > 0 ? random.pick(fitting) : undefined;
        const bankSide = bank?.side;
        if (bank && bankSide) {
            const lifts = random.integer(2, Math.min(4, Math.floor((bank.span[1] - bank.span[0] - 1.9) / 2.4)));
            const length = lifts * 2.4 + 1.9;
            const start = random.range(bank.span[0], bank.span[1] - length);
            const landing = wallStrip(size, bankSide, [start, start + length], 3.2);
            const landingCeiling = context.ceilingHeight - 0.45;
            addDropCeiling(context, landing, landingCeiling);
            context.placement.reserve(landing);
            for (let lift = 0; lift < lifts; lift++) {
                const at = start + 1.2 + lift * 2.4;
                liftDoors(context, bankSide, at);
                if (lift < lifts - 1)
                    addWallPanel(context, bankSide, [at + 1.14, at + 1.26], [0.95, 1.25], 'brass', 'metalDark');
                addCeilingGlobe(
                    context,
                    nearWall(size, bankSide, at, 1.6).position,
                    landingCeiling,
                    random.chance(0.15) ? 'dead' : 'lit',
                );
            }
            addWallPanel(
                context,
                bankSide,
                [start + length - 1.15, start + length - 0.25],
                [0, 2.1],
                'woodPanel',
                'doorFrame',
                { style: 'panel' },
            );
            const facing = oppositeSide[bankSide];
            const middle = start + length / 2;
            if (solid.includes(facing)) {
                const console = nearWall(size, facing, middle, 0.4);
                const turns = turnsToward(console.heading);
                if (context.placement.claim(rectAround(console.position, 0.8, 0.8)))
                    addConsoleTable(context, { position: console.position, turns }, 1.4);
                addWallPanel(context, facing, [middle - 0.6, middle + 0.6], [0.9, 2.2], 'chrome', 'brass');
            }
            const bench = nearWall(size, bankSide, middle, 5.4);
            const wide = bankSide === 'n' || bankSide === 's';
            if (context.placement.claim(rectAround(bench.position, wide ? 1.3 : 0.5, wide ? 0.5 : 1.3)))
                addBanquette(
                    context,
                    { position: bench.position, turns: turnsToward([-bench.heading[0], -bench.heading[1]]) },
                    2.4,
                );
        }
        alongSolidWalls(context, 4.5, [1.4, 0.5], (position, turns) => {
            const roll = random.next();
            if (roll < 0.35) addPlant(context, { position, turns }, random.range(1.3, 1.9));
            else if (roll < 0.55) addGrandfatherClock(context, { position, turns });
            else if (roll < 0.7) addUrn(context, { position, turns }, random.range(1.2, 1.6));
        });
        addChandelier(context, [size / 2, size / 2], context.ceilingHeight - 0.9, 0.5);
    },
};

/**
 * A conservatory: a roof of leaded or warm glass lit from above, the walls glass too, orange trees in tubs,
 * wicker chairs round little tables, now and then a basin of still water. No lamps; the sun is all it has.
 */
const conservatory: Archetype = {
    zone: 'hotel',
    label: 'Conservatory',
    weight: 1.2,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([4.6, 5.4]));
        const glass = random.pick(['backlitLeaded', 'backlitPanesWarm', 'backlitDappled'] as const);
        addBacklitCeiling(context, { x0: 3, z0: 3, x1: size - 3, z1: size - 3 }, context.ceilingHeight, {
            glass,
            frame: 'brass',
            strength: 1.1,
        });
        maybeDaylight(context, 0.8, {
            walls: 1,
            glass: ['backlitPanesWarm', 'backlitDappled'],
            layout: 'tall',
            frame: 'brass',
        });
        if (random.chance(0.4)) addFountain(context, [size / 2, size / 2], random.range(1.2, 1.7));
        scatter(
            context,
            random.integer(3, 6),
            [0.45, 0.45],
            (placement) => addOrangeTree(context, placement, random.range(1.8, 2.8)),
            0.6,
        );
        for (let group = 0; group < random.integer(2, 4); group++) {
            const centre = claimFreeSpot(context, random, [1.2, 1.2], { clearance: 0.4, margin: 1.4 });
            if (!centre) break;

            addLampTable(context, { position: centre, turns: 0 }, false);
            for (const sign of [-1, 1] as const)
                if (random.chance(0.8))
                    addWickerChair(context, {
                        position: [centre[0] + sign * 0.9, centre[1]],
                        turns: sign > 0 ? 3 : 1,
                        pose: askew(random, 0.4),
                    });
        }
        scatter(
            context,
            random.integer(2, 4),
            [0.4, 0.4],
            (placement) => addPlant(context, placement, random.range(1.4, 2.2)),
            0.5,
        );
    },
};

/**
 * The cloakroom of a ballroom: a counter with its hatch across the room, coat stands in ranks behind it,
 * trunks and suitcases left for collection, and a long bench for those who waited.
 */
const cloakroomHall: Archetype = {
    zone: 'hotel',
    label: 'Cloakroom',
    weight: 1,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const front = frame.rect([2, size - 2], [size / 2 - 0.4, size / 2 + 0.4]);
        if (context.placement.claim(front))
            addReceptionDesk(context, { position: frame.point(size / 2, size / 2), turns: frame.facingAcross(-1) }, 6);
        for (const row of [-1, 1] as const)
            for (let along = 2.5; along < size - 2; along += 1.1) {
                const position = frame.point(along, size / 2 + row * 2.4);
                if (random.chance(0.85) && context.placement.claim(rectAround(position, 0.4)))
                    addCoatStand(context, { position, turns: random.pick([0, 1, 2, 3]), pose: askew(random, 0.1) });
            }
        scatter(context, random.integer(1, 3), [0.6, 0.5], (placement) => addSuitcases(context, placement), 0.4);
        scatter(context, random.integer(0, 2), [0.6, 0.45], (placement) => addLuggageCart(context, placement), 0.5);
        alongSolidWalls(context, 2.6, [2.2, 0.7], (position, turns) => {
            if (random.chance(0.5)) addBanquette(context, { position, turns }, 2);
        });
        for (const at of gridCenters(size, 4)) addFlushLight(context, [at, 4], 5);
        if (random.chance(0.4)) addArtwork(context, random, 'small');
    },
};

/**
 * Reception without end: desks standing in a ring and in rows, each with its bell and ledger, a gilt chair
 * behind each, carts of luggage between, every piece come apart in its own way as if the clerk had never
 * finished a sentence.
 */
const receptionEchoes: Archetype = {
    zone: 'hotel',
    label: 'Reception of echoes',
    weight: 0.7,
    build: (context) => {
        const { random, size } = context;
        const middle = size / 2;
        for (let desk = 0; desk < 5; desk++) {
            const angle = (desk / 5) * Math.PI * 2;
            const position: Vec2 = [middle + Math.sin(angle) * 5.2, middle + Math.cos(angle) * 5.2];
            if (!context.placement.claim(rectAround(position, 2.4))) continue;

            addReceptionDesk(
                context,
                { position, turns: turnsToward([-Math.sin(angle), -Math.cos(angle)]), decay: randomPropDecay(random) },
                3.6,
            );
        }
        scatter(context, random.integer(3, 6), [0.6, 0.45], (placement) =>
            random.chance(0.6)
                ? addLuggageCart(context, { ...placement, decay: randomPropDecay(random) })
                : addGiltChair(context, { ...placement, decay: randomPropDecay(random) }),
        );
        addChandelier(context, [middle, middle], context.ceilingHeight - 1.0, 1.0);
        for (const at of gridCenters(size, 5.4)) addFlushLight(context, [at, at], 5);
        context.addSight([middle, middle], 3, 'wondrous');
        scatter(context, 2, [0.5, 0.5], (placement) =>
            addUrn(context, { ...placement, decay: randomPropDecay(random) }, 1.4),
        );
        void anyWay;
    },
};

export const hotelRoomArchetypes = {
    barLounge,
    breakfastRoom,
    linenStore,
    hotelLiftLobby: liftLobby,
    conservatory,
    cloakroomHall,
    receptionEchoes,
} satisfies Record<string, Archetype>;
