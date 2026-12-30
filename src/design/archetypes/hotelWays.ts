import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { hangRoomDoor } from '../../construction/elements/doors';
import { addColumn } from '../../construction/elements/structure';
import { addCeilingBeams } from '../../construction/elements/vaults';
import { addVendingMachine } from '../../construction/props/cityProps';
import {
    addArmchair,
    addChandelier,
    addFlushLight,
    addLampTable,
    addLuggageCart,
    addReceptionDesk,
    addServiceTrolley,
    addUrn,
} from '../../construction/props/grandProps';
import { addPlant } from '../../construction/props/spaProps';
import { addStoreClock } from '../../construction/props/storeHallProps';
import { paintingMaterials } from '../../materials/catalog/artMaterials';
import type { MaterialKey } from '../../materials/materialCatalog';
import { paintingAspect } from '../../materials/textures/paintingTexture';
import { rectAround } from '../../shared/rect';
import type { Axis, Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side, sides } from '../../types/world';
import { paintingSubjects } from '../artworks';
import { hotelRunAt } from '../hotelRuns';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import { corridorOfRooms, staffDesk, stageCorridor, stageRing } from './hotelHorrorKit';
import { addHotelLamp, leaveInCorridor, numberRooms, starDoor, starLookOf, starRandom } from './hotelStarKit';
import { clearFloorOf, doorwayApproach, furnishStay, type Stay } from './hotelStayKit';
import { addFacePanel } from './planRecipes';
import {
    type AxisFrame,
    axisFrame,
    axisFrameTowards,
    type CellularRoom,
    cellularPlan,
    fixtureState,
    preferredAxis,
    solidSides,
    twinsIn,
} from './recipes';

/** How the corridor of a run lies through a chunk: as its wing's does, or the way more of its openings lie. */
const runAxis = (context: ChunkContext): Axis | undefined => {
    const run = hotelRunAt(context.info.worldSeed, context.info.coordinates);
    return run?.kind === 'corridors' ? run.axis : undefined;
};

/** Whether a way into the chunk leads into the room at `rect`, so that its door can never be a locked one. */
const isWayThrough = (context: ChunkContext, rect: Rect): boolean =>
    sides.some((side) => {
        const { shape } = context.info.edges[side];
        const isBeside = {
            n: rect.z0 < 0.1,
            s: rect.z1 > context.size - 0.1,
            w: rect.x0 < 0.1,
            e: rect.x1 > context.size - 0.1,
        };
        if (shape.kind === 'wall' || !isBeside[side]) return false;

        const [start, end] = openSpanOf(shape) ?? [0, context.size];
        const [from, to] = side === 'n' || side === 's' ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
        return start < to && end > from;
    });

/** How many rooms a chunk of the long corridor lets anyone into, besides those a way leads through. */
const openRoomsWanted = 2;
const corridorWidth = 2.4;

/**
 * What stands along the walls of a long corridor between its doors: tables with a lamp lit in the good hotels, a trolley
 * in the plain ones, and in the worst what nobody carried further.
 */
const lineCorridor = (context: ChunkContext, rooms: readonly CellularRoom[], axis: Axis, corridor: Vec2): void => {
    const { stars } = starLookOf(context);
    const random = starRandom(context, 'corridor');
    const frame = axisFrame(axis);
    const doorways = rooms.flatMap(({ doorway }) => doorway ?? []);
    let lit = 0;
    for (const [wallAt, into] of [
        [corridor[0], 1],
        [corridor[1], -1],
    ] as const) {
        const spans = doorways.filter(({ at }) => at === wallAt).map(({ span }) => span);
        for (let along = 1.6; along < context.size - 1.4; along += 0.4) {
            if (spans.some(([start, end]) => along > start - 0.95 && along < end + 0.95)) continue;

            const facing = frame.facingAcross(into);
            const place = (out: number) => ({
                position: frame.point(along, wallAt + into * (0.07 + out)),
                turns: facing,
            });
            if (stars === 1) {
                if (random.chance(0.3)) leaveInCorridor(context, random, place(0.42));
            } else if (stars >= 4) {
                if (random.chance(0.45)) {
                    // By a pale wall in a bright hotel a lamp's own light would drown it.
                    const on = stars === 4 && lit < 2;
                    context.withRandom(random, () => addLampTable(context, place(0.32), true, on));
                    if (on) lit++;
                } else {
                    const subject = random.pick(paintingSubjects);
                    const half = Math.min(0.45, 0.5 * paintingAspect[subject]);
                    const tall = (2 * half) / paintingAspect[subject];
                    addFacePanel(
                        context,
                        { axis, at: wallAt, facing: into },
                        [along - half, along + half],
                        [1.65 - tall / 2, 1.65 + tall / 2],
                        paintingMaterials[subject],
                        'gold',
                    );
                }
            } else if (random.chance(0.12)) context.withRandom(random, () => addServiceTrolley(context, place(0.4)));
            along += 1.8;
        }
    }
};

/** What a long corridor is where it is not as its hotel's stars have it: how wide, what its doors are painted, and all that is over it, on its floor and along its walls. */
export type CorridorManner = {
    width: number;
    door: MaterialKey;
    line: (laid: { frame: AxisFrame; corridor: Vec2; rooms: readonly CellularRoom[] }) => void;
};

/**
 * Lays a corridor through the whole of the chunk and on into the next, a door every few steps on either side, each with its
 * number, and nearly all of them locked.
 */
export const layLongCorridor = (context: ChunkContext, manner?: CorridorManner): void => {
    const { random, size } = context;
    const { rooms, frame, corridor } = cellularPlan(context, {
        corridorWidth: manner?.width ?? corridorWidth,
        roomLength: [3.7, 4.6],
        axis: runAxis(context),
    });
    const { runner, lamps, door } = starLookOf(context);
    const painted = manner ? { paint: manner.door } : {};
    const states = starRandom(context, 'lamps');
    const middle = (corridor[0] + corridor[1]) / 2;
    if (manner) manner.line({ frame, corridor, rooms });
    else {
        if (runner) context.mesh.level(runner, frame.rect([0, size], [middle - 0.65, middle + 0.65]), 0.006);
        for (const along of [2, 6, 10, 14]) {
            const at = frame.point(along, middle);
            addHotelLamp(context, at, frame.axis, fixtureState(states, lamps, context.blackoutAt(at)));
        }
    }
    const through = rooms.filter(({ rect }) => isWayThrough(context, rect));
    const rest = random.shuffle(rooms.filter((room) => !through.includes(room)));
    const open = new Set([...through, ...rest.slice(0, openRoomsWanted)]);
    const stays: Stay[] = [];
    for (const room of rooms) {
        if (!open.has(room)) {
            context.placement.reserve(room.rect);
            continue;
        }
        const avoid = room.doorway ? [doorwayApproach(room.doorway)] : [];
        const site = { clear: clearFloorOf(context, room.rect), doorSide: room.doorSide, avoid };
        const stay = furnishStay(context, site, { ensuite: 'wanted', lights: 2, windows: true });
        if (stay) stays.push(stay);
    }
    for (const room of rooms) {
        const { doorway } = room;
        if (!doorway) continue;
        if (open.has(room)) {
            hangRoomDoor(context, doorway, { ...starDoor(context, random), ...painted });
            continue;
        }
        const { at, span, height, half, into } = doorway;
        const [a, b] = [
            frame.point(span[0] - 0.05, at + into * (half + 0.02)),
            frame.point(span[1] + 0.05, at + into * (half + 0.03)),
        ];
        context.mesh.box('inkBlack', [a[0], 0.002, a[1]], [b[0], height + 0.05, b[1]]);
        hangRoomDoor(context, doorway, {
            ...door,
            ...painted,
            initial: 0,
            sealed: true,
            hingeAtStart: random.chance(0.5),
            ...(random.chance(0.2) ? { sign: 'doNotDisturb' as const } : {}),
        });
        context.addBoxCollider(frame.rect(span, [at - 0.02, at + 0.02]));
    }
    for (const stay of stays) stay.hangDoors();
    numberRooms(context, rooms);
    const { horror } = starLookOf(context);
    if (horror)
        stageCorridor(
            context,
            starRandom(context, 'horror'),
            horror,
            corridorOfRooms(frame, corridor, size, rooms, open),
        );
    else if (!manner) lineCorridor(context, rooms, frame.axis, corridor);
};

/** A corridor of doors that goes on and on. */
const longCorridor: Archetype = {
    zone: 'hotel',
    label: 'Endless corridor',
    takesStairs: false,
    weight: 1.6,
    build: (context) => layLongCorridor(context),
};

/** The lobby that goes on: how high it stands, which its neighbours must share, and where its columns are. */
const lobbyHeight = 4.4;
const bays = [4, 12] as const;

/** Four armchairs of one cover squarely about a lamp table on a rug, in the middle of a bay. */
const conversation = (
    context: ChunkContext,
    centre: Vec2,
    cover: MaterialKey,
    rug: MaterialKey,
    lit: boolean,
): void => {
    const alike = twinsIn(context);
    if (!context.placement.claim(rectAround(centre, 1.35))) return;

    context.mesh.level(rug, rectAround(centre, 1.55), 0.006);
    addLampTable(context, { position: centre, turns: 0, decay: 'whole' }, true, lit);
    for (const [dx, dz, turns] of [
        [0, -0.95, 0],
        [-0.95, 0, 1],
        [0, 0.95, 2],
        [0.95, 0, 3],
    ] as const)
        alike(() => addArmchair(context, { position: [centre[0] + dx, centre[1] + dz], turns, decay: 'whole' }, cover));
};

/**
 * A lobby with nobody at the end of it: columns eight metres apart, four chairs round a lamp between them, and then the
 * same again, and again, as far as anyone can see.
 */
const endlessLobby: Archetype = {
    zone: 'hotel',
    label: 'Endless lobby',
    weight: 0.8,
    build: (context) => {
        const { size, info } = context;
        context.raiseCeiling(lobbyHeight);
        const { stars, covers, trim, lamps, horror } = starLookOf(context);
        const wing = wingRandom(info, 'endless lobby');
        const cover = wing.pick(covers);
        const rug = wing.pick(['velvet', 'hotelCarpet', 'fabricDark'] as const);
        const states = starRandom(context, 'lamps');
        if (stars >= 3)
            addCeilingBeams(context, { x0: 0, z0: 0, x1: size, z1: size }, ['x', 'z'], {
                spacing: 4,
                width: 0.36,
                depth: 0.4,
                material: stars === 5 ? 'hotelPlateIvory' : 'hotelDoorWalnut',
            });
        for (const x of bays)
            for (const z of bays) {
                if (!context.placement.claim(rectAround([x, z], 0.55))) continue;
                addColumn(context, [x, z], { style: stars >= 4 ? 'round' : 'square', radius: 0.36, material: trim });
            }
        const heart: Vec2 = [size / 2, size / 2];
        if (!horror || !stageRing(context, starRandom(context, 'horror'), horror, heart))
            conversation(context, heart, cover, rug, true);
        for (const at of [
            [size / 2, 1.9],
            [size / 2, size - 1.9],
        ] as Vec2[])
            if (context.placement.claim(rectAround(at, 0.5)))
                stars >= 4
                    ? addUrn(context, { position: at, turns: 0, decay: 'whole' }, 1.5)
                    : addPlant(context, { position: at, turns: 0 }, 1.7);
        for (const x of [2, 8, 14])
            for (const z of [2, 14]) {
                const state = fixtureState(states, lamps, context.blackoutAt([x, z]));
                addHotelLamp(context, [x, z], 'x', state, 6);
            }
        if (stars >= 3) addChandelier(context, heart, context.ceilingHeight - 1.6, stars >= 4 ? 0.7 : 0.5);
        else addHotelLamp(context, heart, 'z', fixtureState(states, lamps), 9);
        context.addSight(heart, 2, 'nostalgic');
    },
};

/** The clocks over a grand desk, each of a city the hotel would like to be thought of with, and none of them told apart. */
const cityHours = [10.17, 4.17, 11.17, 7.17, 1.17] as const;

/** Where the desk of a grand reception stands: against a wall with nothing in it, else the side with the narrowest way in. */
const deskSide = (context: ChunkContext): Side => {
    const [solid] = solidSides(context);
    if (solid) return solid;

    const frame = axisFrame(preferredAxis(context));
    return context.random.pick([...frame.acrossSides]);
};

/** The wall of keys behind a grand desk, a screen of its own with a way round either end, clocks over it. */
const keyWall = (context: ChunkContext, rect: Rect, face: { axis: Axis; at: number; facing: 1 | -1 }): void => {
    const { mesh } = context;
    const { stars, trim } = starLookOf(context);
    const tall = 3.7;
    mesh.box(trim, [rect.x0, 0, rect.z0], [rect.x1, tall, rect.z1], ['bottom']);
    context.addBoxCollider(rect, { top: tall });
    const [from, to] = face.axis === 'x' ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
    const point = (along: number, up: number, out: number): [number, number, number] =>
        face.axis === 'x' ? [along, up, face.at + face.facing * out] : [face.at + face.facing * out, up, along];
    mesh.box('keyRack', point(from + 0.5, 0.95, 0), point(to - 0.5, 2.71, 0.03));
    for (const [low, high] of [
        [0.87, 0.95],
        [2.71, 2.8],
        [tall - 0.12, tall],
    ] as Vec2[])
        mesh.box(stars >= 3 ? 'brass' : 'doorFrame', point(from + 0.42, low, 0), point(to - 0.42, high, 0.07));
    if (stars < 3) return;

    const middle = (from + to) / 2;
    const turns = face.axis === 'x' ? (face.facing > 0 ? 0 : 2) : face.facing > 0 ? 1 : 3;
    for (const [index, hour] of cityHours.entries()) {
        const [x, , z] = point(middle + (index - 2) * 1.05, 0, 0.01);
        addStoreClock(context, { position: [x, z], turns }, 3.2, {
            radius: 0.2,
            hour,
            running: true,
            paint: { face: 'plasticWhite', hands: 'inkBlack' },
        });
    }
};

/**
 * The reception of a hotel that wants to be seen: a hall two storeys high, a desk nine metres long before a wall of keys,
 * a carpet laid up to it between columns, clocks for five cities, and nobody. Where the hotel has gone down in the world it is a
 * counter under tubes, with a drinks machine.
 */
const grandReception: Archetype = {
    zone: 'hotel',
    label: 'Grand reception',
    weight: 1.1,
    takesStairs: false,
    build: (context) => {
        context.standAlone();
        const { size } = context;
        const { stars, trim, covers, lamps, horror } = starLookOf(context);
        context.raiseCeiling(stars >= 3 ? 7.4 : 3.6);
        const side = deskSide(context);
        // The frame runs from the desk's wall into the room.
        const frame = axisFrameTowards(oppositeSide[side]);
        const middle = size / 2;
        const long = stars >= 3 ? 9 : 5;
        const span: Vec2 = [middle - long / 2, middle + long / 2];
        const alike = twinsIn(context);
        if (context.placement.claim(frame.rect([1.6, 4.2], span), { ignoreCorners: true, ignoreWays: true })) {
            keyWall(context, frame.rect([1.7, 1.9], span), {
                axis: frame.axis === 'x' ? 'z' : 'x',
                at: frame.point(1.9, 0)[frame.axis === 'x' ? 0 : 1],
                facing: frame.endSide === 'e' || frame.endSide === 's' ? 1 : -1,
            });
            addReceptionDesk(
                context,
                { position: frame.point(3.7, middle), turns: frame.facingAlong(1), decay: 'whole' },
                long,
            );
            if (horror)
                staffDesk(context, starRandom(context, 'horror'), frame.point(2.6, middle), frame.facingAlong(1));
        }
        const carpet = frame.rect([4.4, size - 0.4], [middle - 1.1, middle + 1.1]);
        if (stars >= 3) {
            context.mesh.level('velvet', carpet, 0.006);
            for (const edge of [middle - 1.1, middle + 1.02])
                context.mesh.level('gold', frame.rect([4.4, size - 0.4], [edge, edge + 0.08]), 0.008);
            addCeilingBeams(context, { x0: 0, z0: 0, x1: size, z1: size }, ['x', 'z'], {
                spacing: 4,
                width: 0.4,
                depth: 0.5,
                material: stars === 5 ? 'hotelPlateIvory' : 'hotelDoorWalnut',
            });
        }
        for (const along of [6, 10, 14])
            for (const across of [3.6, size - 3.6]) {
                const at = frame.point(along, across);
                if (!context.placement.claim(rectAround(at, 0.6))) continue;
                addColumn(context, at, {
                    style: stars >= 4 ? 'round' : 'square',
                    radius: stars >= 3 ? 0.42 : 0.24,
                    material: trim,
                });
            }
        const cover = wingRandom(context.info, 'reception').pick(covers);
        for (const along of [8, 12])
            for (const [across, look] of [
                [1.5, 1],
                [size - 1.5, -1],
            ] as const) {
                const at = frame.point(along, across);
                if (!context.placement.claim(rectAround(at, 0.6))) continue;
                alike(() =>
                    addArmchair(context, { position: at, turns: frame.facingAcross(look), decay: 'whole' }, cover),
                );
            }
        const cart = frame.point(5.4, middle + long / 2 + 0.4);
        if (context.placement.claim(rectAround(cart, 0.6))) {
            if (stars >= 3) addLuggageCart(context, { position: cart, turns: frame.facingAcross(1) });
            else addVendingMachine(context, { position: cart, turns: frame.facingAlong(1) }, 'plasticWhite');
        }
        if (stars >= 3) {
            addChandelier(context, frame.point(9.5, middle), context.ceilingHeight - 3.1, 1.3);
            for (const across of [2.2, size - 2.2])
                for (const along of [5, 13])
                    addChandelier(context, frame.point(along, across), context.ceilingHeight - 2.1, 0.5);
            context.withFrame({ position: [0, 0], turns: 0, elevation: 3.62 - context.ceilingHeight }, () => {
                for (const across of [middle - 2.6, middle + 2.6]) addFlushLight(context, frame.point(2.9, across), 0);
            });
        } else {
            const states = starRandom(context, 'lamps');
            for (const along of [3, 8, 13])
                for (const across of [4, 12]) {
                    const at = frame.point(along, across);
                    addHotelLamp(context, at, frame.axis, fixtureState(states, lamps, context.blackoutAt(at)), 8);
                }
        }
        context.addSight(frame.point(3.7, middle), 3, 'nostalgic');
    },
};

export const hotelWayArchetypes = { longCorridor, endlessLobby, grandReception } satisfies Record<string, Archetype>;
