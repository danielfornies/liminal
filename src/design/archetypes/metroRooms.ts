import type { ChunkContext } from '../../construction/ChunkContext';
import { type RaisedOpening, raisedOpenings, wallFrame } from '../../construction/elements/levels';
import { addBulb, behaviorOf } from '../../construction/elements/lighting';
import { addEdgeGuard, type GuardOptions } from '../../construction/elements/organic';
import { addFlight, flightLength } from '../../construction/elements/stairs';
import { addColumn } from '../../construction/elements/structure';
import { addFirePit } from '../../construction/props/hellProps';
import {
    addLineMap,
    addRelayRack,
    addShelterBunk,
    addTicketGate,
    addTicketMachine,
    relayRackSize,
    shelterBunkSize,
    ticketGateSize,
} from '../../construction/props/metroProps';
import {
    addGlassBalustrade,
    addGlassGate,
    addLineLamp,
    addSteelColumn,
    addTouchMachine,
} from '../../construction/props/modernMetroProps';
import { addDesk, addOfficeChair } from '../../construction/props/officeProps';
import { addTicketDesk } from '../../construction/props/spaProps';
import { clamp, lerp, middleOfSpan } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { isModernThrough } from '../metroLines';
import type { StairLook } from '../stairLooks';
import { type WearState, wearStateOf } from '../wear';
import type { Archetype } from './archetype';
import { lowerCeiling } from './cityRecipes';
import { buildSpiralHall, raisedCeiling } from './levels';
import { isGivenUp, isModern, isMosaic, metroIronOf, metroLamps, metroWearOf } from './metro';
import {
    type AxisFrame,
    alongWall,
    axisFrame,
    ceilingLightGrid,
    fixtureState,
    footprintOf,
    preferredAxis,
    solidSides,
    turnsToSide,
} from './recipes';
import {
    buildFlight,
    type FlightGround,
    flightTread,
    headDepth,
    layHead,
    layOnlyFlight,
    structure,
} from './straightFlight';

/** A row of gates from wall to wall, each way through a body and a half wide, one of them always red. */
const standGates = (context: ChunkContext, frame: AxisFrame): void => {
    const { random, size, placement } = context;
    const pitch = 1.24;
    const count = Math.floor((size - 2.2) / pitch);
    const shut = random.integer(1, count - 2);
    const isDark = isGivenUp(context);
    const { worldSeed, coordinates } = context.info;
    const struck = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'metro gates'));
    const broken = { kept: 0, tired: 0, left: 0.2, wrecked: 0.6 }[wearStateOf(metroWearOf(context))];
    for (let gate = 0; gate < count; gate++) {
        const across = size / 2 + (gate - (count - 1) / 2) * pitch;
        const post: PropPlacement = { position: frame.point(size / 2, across), turns: frame.facingAlong(1) };
        if (!placement.claim(footprintOf(post, ticketGateSize), { borderMargin: 0.1 })) continue;

        const lamp = isDark ? 'dead' : gate === shut ? 'red' : 'green';
        if (isModern(context)) addGlassGate(context, post, lamp, struck.chance(broken) ? struck : undefined);
        else addTicketGate(context, post, lamp);
    }
};

/** Light in two long lines down a hall built lately. */
const hangLines = (context: ChunkContext, frame: AxisFrame): void => {
    const { random, size, ceilingHeight } = context;
    for (const across of [5.2, size - 5.2])
        for (const along of [2, 6, 10, 14]) {
            const at = frame.point(along, across);
            addLineLamp(
                context,
                { position: at, turns: frame.axis === 'x' ? 0 : 1 },
                {
                    long: 3.9,
                    height: Math.min(3.5, ceilingHeight - 0.3),
                    roof: ceilingHeight,
                    state: fixtureState(random, metroLamps(context), context.blackoutAt(at)),
                },
            );
        }
};

/**
 * The hall where tickets were sold: a row of gates right across it, standing open, machines in a rank along a wall, a counter
 * with its lamp on, and a map of the lines on which nothing has a name.
 */
const metroTicketHall: Archetype = {
    zone: 'metro',
    label: 'Ticket hall',
    weight: 2.4,
    build: (context) => {
        const { random, size, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const isDark = isGivenUp(context);
        for (const along of [3.4, size - 3.4])
            for (const across of [4, size - 4]) {
                const at = frame.point(along, across);
                if (!placement.claim(rectAround(at, 0.42), { borderMargin: 0.4 })) continue;

                if (isModern(context)) addSteelColumn(context, at, [0, context.ceilingHeight]);
                else
                    addColumn(context, at, {
                        style: 'round',
                        radius: 0.34,
                        material: context.info.zone.materials[isMosaic(context) ? 'wallLower' : 'wallUpper'],
                    });
            }
        standGates(context, frame);
        const walls = random.shuffle(solidSides(context));
        const [machines, map] = walls;
        if (machines)
            alongWall(context, machines, 1.1, [0.9, 0.62], (position, turns) =>
                (isModern(context) ? addTouchMachine : addTicketMachine)(
                    context,
                    { position, turns },
                    !isDark && random.chance(0.4),
                ),
            );
        if (map) {
            let hung = false;
            alongWall(context, map, 2.8, [2.6, 0.3], (position, turns) => {
                if (hung) return;

                hung = true;
                addLineMap(context, { position, turns });
            });
        }
        const desk: PropPlacement = {
            position: frame.point(random.pick([4.6, size - 4.6]), size / 2),
            turns: frame.facingAlong(random.pick([1, -1])),
        };
        // Nobody has sold a ticket by hand in a station built lately.
        if (!isModern(context) && placement.claim(footprintOf(desk, [2.5, 1.5]))) {
            addTicketDesk(context, desk);
            const [x, z] = desk.position;
            if (!isDark) addBulb(context, [x, 2.5, z], { cableTop: context.headroom, candela: 12 });
        }
        if (isModern(context)) hangLines(context, frame);
        else ceilingLightGrid(context, { kind: 'tube', spacing: 4, axis: frame.axis, odds: metroLamps(context) });
    },
};

/**
 * What lies behind the green lamps: ranks of relays from wall to wall in a low room, ticking over the trains, and one chair
 * at a desk before them.
 */
const metroRelayRoom: Archetype = {
    zone: 'metro',
    label: 'Relay room',
    weight: 2.4,
    build: (context) => {
        const { random, size, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const isAwake = !isGivenUp(context);
        lowerCeiling(context, 3.1);
        const desk: PropPlacement = { position: [size / 2, size / 2], turns: frame.facingAlong(1) };
        if (placement.claim(footprintOf(desk, [1.5, 1.7]))) {
            addDesk(context, desk, 1.3, 0.65);
            const seat: PropPlacement = {
                position: frame.point(size / 2 + 0.62, size / 2),
                turns: frame.facingAlong(-1),
                pose: { yaw: random.range(-0.5, 0.5) },
            };
            addOfficeChair(context, seat, 'wooden');
            context.addSight(desk.position, 1.2, 'sombre');
        }
        for (const across of [3.2, 5.6, size - 5.6, size - 3.2])
            for (let along = 2.6; along < size - 2.2; along += relayRackSize[0] + 0.02) {
                if (Math.abs(along - size / 2) < 0.95) continue;

                const rack: PropPlacement = { position: frame.point(along, across), turns: frame.facingAcross(1) };
                if (placement.claim(footprintOf(rack, relayRackSize))) addRelayRack(context, rack, isAwake);
            }
        ceilingLightGrid(context, { kind: 'tube', spacing: 5.3, axis: frame.axis, odds: metroLamps(context) });
    },
};

/** Where people slept under the city: bunks three high in ranks, blankets still on some, round a fire that has not gone out. */
const metroShelter: Archetype = {
    zone: 'metro',
    label: 'Shelter',
    weight: 1.6,
    build: (context) => {
        const { random, size, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle: Vec2 = [size / 2, size / 2];
        if (placement.claim(rectAround(middle, 1.1))) {
            addFirePit(context, { position: middle, turns: 0 }, 0.55, true);
            context.addSight(middle, 1.6, 'sombre');
        }
        for (const across of [2.6, 5, size - 5, size - 2.6])
            for (let along = 2.6; along < size - 2; along += shelterBunkSize[0] + 0.5) {
                const bunk: PropPlacement = { position: frame.point(along, across), turns: frame.facingAcross(1) };
                if (random.chance(0.12) || !placement.claim(footprintOf(bunk, shelterBunkSize))) continue;

                addShelterBunk(context, bunk);
            }
        for (const at of [frame.point(3.8, size / 2), frame.point(size - 3.8, size / 2)])
            addBulb(context, [at[0], 2.7, at[1]], {
                cableTop: context.ceilingHeight,
                candela: 11,
                state: fixtureState(random, metroLamps(context), context.blackoutAt(at)),
            });
    },
};

/** A bank of escalators in its wall's frame: its middle along the wall, and where it stands at either end, `[depth, height]`. */
type Bank = { frame: FlightGround['frame']; middle: number; width: number; low: Vec2; high: Vec2 };

/** The share of the glass along the escalators of a station built lately that has been broken, by how far gone it is. */
const brokenSides: Record<WearState, number> = { kept: 0, tired: 0, left: 0.18, wrecked: 0.55 };

/** The sides of a bank in a station built lately, in steel and glass, with light along under the rails. */
const glazeBalustrades = (context: ChunkContext, { frame, middle, width, low, high }: Bank, lanes: number): void => {
    const { worldSeed, coordinates } = context.info;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'metro balustrades', low[1]));
    const broken = brokenSides[wearStateOf(metroWearOf(context))];
    for (let line = 0; line <= lanes; line++) {
        const along = middle + (line / lanes - 0.5) * width;
        const [head, foot] = [frame.point(along, high[0]), frame.point(along, low[0])];
        addEdgeGuard(context, head, foot, [high[1], low[1]], { style: 'none' });
        const lamps = fixtureState(random, metroLamps(context));
        addGlassBalustrade(
            context,
            { foot: [foot[0], low[1], foot[1]], head: [head[0], high[1], head[1]] },
            { lamps, broken, random },
        );
        if (lamps === 'dead' || line === 0 || line === lanes) continue;

        for (const share of [0.24, 0.74]) {
            const [x, z] = frame.point(along, lerp(high[0], low[0], share));
            context.addLight([x, lerp(high[1], low[1], share) + 1.5, z], {
                color: 0xf1f6ff,
                candela: 9,
                behavior: behaviorOf(lamps),
            });
        }
    }
};

/** Walls of teak between the escalators of a bank, `lanes` of them, with the black rail that ran round each, and lamps standing along them. */
const layBalustrades = (context: ChunkContext, bank: Bank, lanes: number): void => {
    if (isModernThrough(context.info)) {
        glazeBalustrades(context, bank, lanes);
        return;
    }
    const { frame, middle, width, low, high } = bank;
    const { mesh, random } = context;
    const odds = metroLamps(context);
    for (let line = 0; line <= lanes; line++) {
        const along = middle + (line / lanes - 0.5) * width;
        const [head, foot] = [frame.point(along, high[0]), frame.point(along, low[0])];
        addEdgeGuard(context, head, foot, [high[1], low[1]], { style: 'parapet', material: 'teak', height: 0.92 });
        const rail = ([x, z]: Vec2, y: number): Vec3 => [x, y + 0.96, z];
        mesh.tube('rubber', rail(head, high[1]), rail(foot, low[1]), 0.055, 8, true);
        if (line === 0 || line === lanes) continue;

        for (const share of [0.24, 0.74]) {
            const [x, z] = frame.point(along, lerp(high[0], low[0], share));
            const y = lerp(high[1], low[1], share) + 0.98;
            mesh.tube('brass', [x, y, z], [x, y + 0.62, z], 0.022, 7);
            addBulb(context, [x, y + 0.72, z], { candela: 12, state: fixtureState(random, odds) });
        }
    }
};

const escalatorSteps: StairLook['finish'] = { form: 'combed', trim: 'metalPaint' };

/** Two banks that double back at a landing half way, for a doorway two storeys up: how wide each is, how far apart, and the landing's depth. */
const doubling = { width: 3.2, apart: 0.36, landing: 2.3, reach: [6, 9.2] } as const;

type Doubled = { opening: RaisedOpening; ground: FlightGround; beside: number; landing: Rect };

/** Where two banks of escalators fit up to the room's one raised doorway, if they do. */
const findDoubled = (context: ChunkContext): Doubled | undefined => {
    const [opening, other] = raisedOpenings(context);
    const [least, most] = doubling.reach;
    if (!opening || other || context.climbsFailed || opening.level < least || opening.level > most) return undefined;

    const { size, placement } = context;
    const { width, apart, landing: deep } = doubling;
    const frame = wallFrame(opening.side);
    const run = flightLength(opening.level / 2, flightTread);
    const far = headDepth + run;
    const middle = clamp(middleOfSpan(opening.span), width / 2 + 0.6, size - width / 2 - 0.6);
    const along: Vec2 = [
        Math.max(0, Math.min(opening.span[0] - 0.4, middle - width / 2 - 0.2)),
        Math.min(size, Math.max(opening.span[1] + 0.4, middle + width / 2 + 0.2)),
    ];
    const across = (at: number): Vec2 => [at - width / 2 - 0.1, at + width / 2 + 0.1];
    const platform = frame.rect(along, [-0.1, headDepth]);
    const steps = frame.rect(across(middle), [headDepth, far]);
    for (const hand of [1, -1]) {
        const beside = middle + hand * (width + apart);
        const lane = frame.rect(across(beside), [headDepth - 1.2, far]);
        const landing = frame.rect(
            [Math.min(middle, beside) - width / 2 - 0.1, Math.max(middle, beside) + width / 2 + 0.1],
            [far, far + deep],
        );
        const isInside = beside - width / 2 > 0.5 && beside + width / 2 < size - 0.5;
        // The foot of the lower bank is walked to beside the platform at the head of the upper one.
        const isOpen = hand > 0 ? along[1] < beside + width / 2 - 1.3 : along[0] > beside - width / 2 + 1.3;
        if (isInside && isOpen && [platform, steps, lane, landing].every((rect) => placement.isFree(rect, structure)))
            return { opening, ground: { frame, width, middle, along, run, platform, steps }, beside, landing };
    }
    return undefined;
};

/** Builds two banks of escalators, the lower running out from the doorway's wall to a landing and the upper back to the doorway. */
const layDoubled = (context: ChunkContext, { opening, ground, beside, landing }: Doubled): void => {
    const { mesh, placement } = context;
    const { frame, width, middle, run } = ground;
    const [half, far] = [opening.level / 2, headDepth + run];
    const guard: GuardOptions = isModernThrough(context.info)
        ? { style: 'glass', height: 1 }
        : { style: 'parapet', material: 'teak', height: 1 };
    const flank = context.info.zone.materials.wallUpper;
    layHead(context, opening, ground, { stone: 'metalDark', guard, open: [middle - width / 2, middle + width / 2] });
    for (const { at, start, heading, from } of [
        { at: beside, start: headDepth, heading: frame.heading, from: 0 },
        { at: middle, start: far, heading: frame.heading + Math.PI, from: half },
    ])
        addFlight(context, {
            start: frame.point(at, start),
            heading,
            width,
            from,
            to: from + half,
            tread: flightTread,
            material: 'metalDark',
            sideMaterial: flank,
            finish: escalatorSteps,
            support: { kind: 'solid', base: 0 },
            left: false,
            right: false,
        });
    mesh.box(flank, [landing.x0, 0, landing.z0], [landing.x1, half - 0.03, landing.z1], ['bottom', 'top']);
    mesh.box('metalDark', [landing.x0, half - 0.03, landing.z0], [landing.x1, half, landing.z1], ['bottom']);
    context.addFloorRegion(landing, half);
    context.addBoxCollider(landing, { bottom: 0, top: half - 0.02 });
    for (const rect of [landing, ground.steps, frame.rect([beside - width / 2, beside + width / 2], [headDepth, far])])
        placement.reserve(rect);

    const [left, right] = [Math.min(middle, beside) - width / 2, Math.max(middle, beside) + width / 2];
    const edge = far + doubling.landing;
    addEdgeGuard(context, frame.point(left, far), frame.point(left, edge), half, guard);
    addEdgeGuard(context, frame.point(left, edge), frame.point(right, edge), half, guard);
    addEdgeGuard(context, frame.point(right, edge), frame.point(right, far), half, guard);
    layBalustrades(context, { frame, middle, width, low: [far, half], high: [headDepth, opening.level] }, 2);
    layBalustrades(context, { frame, middle: beside, width, low: [headDepth, 0], high: [far, half] }, 2);
};

/**
 * Escalators that have stopped, walls of teak between them and lamps on brass stems along those, up to a doorway a storey above,
 * or doubling back at a landing to one two storeys up.
 */
const metroEscalator: Archetype = {
    zone: 'metro',
    label: 'Escalators',
    weight: 0,
    connector: 2.6,
    takesStairs: false,
    build: (context) => {
        const doubled = findDoubled(context);
        const flight = doubled ?? layOnlyFlight(context, [5.2, 4.5]);
        if (!flight) return;

        const { opening, ground } = flight;
        const { frame, middle, width, run } = ground;
        context.raiseCeiling(raisedCeiling(context, 3.4));
        if (doubled) layDoubled(context, doubled);
        else {
            const look: StairLook = { material: 'metalDark', finish: escalatorSteps, guard: { style: 'none' } };
            buildFlight(context, opening, ground, { stone: 'metalDark', look });
            const bank = {
                frame,
                middle,
                width,
                low: [headDepth + run, 0],
                high: [headDepth, opening.level],
            } satisfies Bank;
            layBalustrades(context, bank, 3);
        }
        context.addSight(frame.point(middle, headDepth + run / 2), 2, 'sombre');
        ceilingLightGrid(context, {
            kind: 'tube',
            spacing: 5.3,
            axis: turnsToSide(opening.side) % 2 ? 'z' : 'x',
            odds: metroLamps(context),
        });
    },
};

/**
 * The way up that was never for passengers: a stair wound round inside a shaft of iron rings, with nothing in it but the cables
 * that go up too, to a door that opens somewhere there is a sky.
 */
const metroEscapeShaft: Archetype = {
    zone: 'metro',
    label: 'Escape shaft',
    weight: 0,
    connector: 2.4,
    build: (context) => {
        const iron = isMosaic(context) || isModern(context) ? 'panelConcrete' : metroIronOf(context);
        context.finishIn({ wallLower: iron, wallUpper: iron, ceiling: 'grimeConcrete', floor: 'grimeConcrete' });
        buildSpiralHall(context);
    },
};

export const metroRoomArchetypes = {
    metroTicketHall,
    metroRelayRoom,
    metroShelter,
    metroEscalator,
    metroEscapeShaft,
} satisfies Record<string, Archetype>;
