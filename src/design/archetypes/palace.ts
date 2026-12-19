import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addPlatform } from '../../construction/elements/platforms';
import { addColumn } from '../../construction/elements/structure';
import { addCeilingBeams } from '../../construction/elements/vaults';
import { addWallPanel } from '../../construction/elements/wallDecor';
import {
    buildFloorPlan,
    corridorLightPoints,
    layFloorPlan,
    openRooms,
    type PlanRoom,
    type PlanStyle,
    roomCentre,
} from '../../construction/floorPlan';
import {
    addArmchair,
    addBanquette,
    addChandelier,
    addFlushLight,
    addGiltChair,
    addLampTable,
    addServiceTrolley,
    addUrn,
} from '../../construction/props/grandProps';
import { addBookcase, addGramophone, addStandingMirror, addUprightPiano } from '../../construction/props/homeProps';
import { addStatue } from '../../construction/props/sculptureProps';
import { buildInteriorWall } from '../../construction/walls';
import { paintingMaterials } from '../../materials/catalog/artMaterials';
import { paintingAspect } from '../../materials/textures/paintingTexture';
import { rectAround, rectCenter } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side } from '../../types/world';
import { addArtwork, linePlinths, paintingSubjects, pieceOf } from '../artworks';
import { furnishAgainstWall } from '../furnishings';
import type { Archetype } from './archetype';
import { palaceRoomArchetypes } from './palaceRooms';
import {
    addCeilingGlobe,
    addRoomWallPanel,
    alongRoomWall,
    backWallOf,
    freeInRoom,
    halfMetres,
    lowerRoomCeiling,
    placeHall,
    roomShape,
    roomSides,
} from './planRecipes';
import {
    type AxisFrame,
    anyWay,
    askew,
    axisFrame,
    claimAgainstRoomWall,
    claimFreeSpot,
    clearOfEdgeDoors,
    fixtureState,
    gridCenters,
    isSolidAt,
    nudged,
    preferredAxis,
    randomTurns,
    turnedAround,
    turnsToward,
} from './recipes';

const fullChunk = (size: number) => ({ x0: 0, z0: 0, x1: size, z1: size });

/** A banquette out in front of a room's back wall, facing into the room. */
const claimBench = (context: ChunkContext, room: Rect, back: Side) =>
    claimAgainstRoomWall(context, room, back, [2.1, 0.7], 1.6, context.random.range(-0.4, 0.4));

/** An urn by the back wall, off to one side. */
const claimUrn = (context: ChunkContext, room: Rect, back: Side) =>
    claimAgainstRoomWall(context, room, back, [0.7, 0.7], 0.5, context.random.pick([-1.8, 1.8]));

/** Tall gilt-framed mirrors down a solid wall, with marble pilasters between them. */
const mirrorWall = (context: ChunkContext, side: Side, top: number): void => {
    const { size } = context;
    for (const along of gridCenters(size, 3.2)) {
        if (!isSolidAt(context, side, along, 1)) continue;

        addWallPanel(context, side, [along - 0.8, along + 0.8], [0.9, top], 'chrome', 'gold');
    }
    for (const along of gridCenters(size, 3.2)
        .map((value) => value + 1.6)
        .filter((value) => value < size - 0.5)) {
        if (!isSolidAt(context, side, along, 0.7)) continue;

        const [x, , z] = wallFacePoint(side, along, 0, 0.3);
        addColumn(context, [x, z], { style: 'round', radius: 0.22, material: 'marbleWhite' });
    }
};

/** Velvet benches down the middle of a gallery, facing the mirrors. */
const banquettes = (context: ChunkContext, frame: AxisFrame): void => {
    const middle = context.size / 2;
    for (const along of gridCenters(context.size, 5.33)) {
        for (const sign of [-1, 1] as const) {
            const across = middle + sign * 2.2;
            const footprint = frame.rect([along - 1.1, along + 1.1], [across - 0.35, across + 0.35]);
            if (context.random.chance(0.6) && context.placement.claim(footprint))
                addBanquette(
                    context,
                    {
                        position: frame.point(along, across + context.random.range(-0.15, 0.15)),
                        turns: frame.facingAcross(sign),
                        pose: askew(context.random, 0.1),
                    },
                    context.random.pick([1.6, 2, 2, 2.2]),
                );
        }
    }
};

const mirrorGallery: Archetype = {
    zone: 'palace',
    label: 'Hall of mirrors',
    weight: 2,
    build: (context) => {
        const { size, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        for (const side of frame.acrossSides) mirrorWall(context, side, ceilingHeight - 2.6);
        addCeilingBeams(context, fullChunk(size), ['x', 'z'], {
            spacing: 2,
            width: 0.22,
            depth: 0.45,
            material: 'gold',
        });
        for (const along of gridCenters(size, 5.33))
            addChandelier(context, frame.point(along, size / 2), ceilingHeight - 4, 1.3);
        banquettes(context, frame);
        // A cheval glass someone leant against the light, giving the hall back once more.
        const glass = claimFreeSpot(context, context.random, [0.5, 0.5], { clearance: 0.5, margin: 1.5 });
        // Gilt chairs set in a row along the mirrors, and one the dancers knocked over.
        if (context.random.chance(0.4)) {
            const spot = claimFreeSpot(context, context.random, [0.5, 0.5], { clearance: 0.5, margin: 1.5 });
            if (spot) addGiltChair(context, anyWay(context.random, spot), context.random.chance(0.25));
        }
        if (context.random.chance(0.2)) {
            const spot = claimFreeSpot(context, context.random, [0.6, 0.9], { clearance: 0.5, margin: 1.5 });
            if (spot) addServiceTrolley(context, anyWay(context.random, spot));
        }
        if (glass && context.random.chance(0.5))
            addStandingMirror(
                context,
                { position: glass, turns: randomTurns(context.random), pose: askew(context.random, 0.5) },
                context.random.range(0.02, 0.2),
            );
        if (context.random.chance(0.45)) linePlinths(context, context.random, context.random.integer(1, 2));
    },
};

const grandStair: Archetype = {
    zone: 'palace',
    label: 'Grand staircase',
    takesStairs: false,
    weight: 1,
    build: (context) => {
        const { size, ceilingHeight, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const height = random.pick([1.36, 1.7]);
        const landing = frame.rect([middle - 2.6, middle + 2.6], [middle - 2.8, middle + 2.8]);
        addPlatform(context, landing, {
            height,
            material: 'marbleWhite',
            sideMaterial: 'marbleChecker',
            stairs: [
                { side: frame.startSide, width: 3 },
                { side: frame.endSide, width: 3 },
            ],
            railing: { material: 'gold', postSpacing: 0.4, height: 0.95 },
        });
        context.mesh.level(
            'velvet',
            frame.rect([middle - 2.4, middle + 2.4], [middle - 1.4, middle + 1.4]),
            height + 0.006,
        );
        const statues = random.chance(0.5);
        const pose = random.pick(['standing', 'mourning', 'reaching', 'coveringEyes', 'praying'] as const);
        const stone = random.pick(['marbleWhite', 'bronze', 'plasterCast'] as const);
        for (const along of [middle - 1.6, middle + 1.6]) {
            for (const across of [middle - 2.1, middle + 2.1]) {
                const position = frame.point(along, across);
                if (statues && random.chance(0.85))
                    addStatue(
                        context,
                        { position, turns: frame.facingAlong(along < middle ? -1 : 1), elevation: height },
                        {
                            pose,
                            material: stone,
                            plinth: 'marbleChecker',
                            plinthHeight: 0.6,
                        },
                    );
                else
                    addUrn(
                        context,
                        { position, turns: randomTurns(random), elevation: height },
                        random.range(1.2, 1.6),
                    );
            }
        }
        if (random.chance(0.35)) addArtwork(context, random, 'large');
        addChandelier(context, [middle, middle], ceilingHeight - 4.2, 1.6);
        for (const along of [1.6, size - 1.6]) {
            for (const across of [middle - 4.6, middle + 4.6]) {
                addColumn(context, frame.point(along, across), {
                    style: 'round',
                    radius: 0.4,
                    material: 'marbleWhite',
                });
            }
        }
        addCeilingBeams(context, fullChunk(size), ['x', 'z'], {
            spacing: 4,
            width: 0.4,
            depth: 0.7,
            material: 'palaceWall',
        });
    },
};

/**
 * An urn either side of a doorway, `offset` across from the middle of the room at `along`; or, now and then,
 * a pair of busts looking into the room on side `sign`.
 */
const flankDoorway = (context: ChunkContext, frame: AxisFrame, along: number, offset: number, sign: 1 | -1): void => {
    const { random } = context;
    const middle = context.size / 2;
    const busts = random.chance(0.4);
    for (const across of [middle + offset, middle - offset]) {
        const spot = frame.point(along, across);
        if (!context.placement.claim(rectAround(spot, 0.36))) continue;
        const bust = busts && pieceOf(context, random, 'bust');
        if (bust) bust.draw({ position: spot, turns: frame.facingAlong(sign) });
        else addUrn(context, { position: spot, turns: turnsToward([0, 1]) }, random.range(1.3, 1.7));
    }
};

const enfilade: Archetype = {
    zone: 'palace',
    label: 'Enfilade',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { size, ceilingHeight, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const doorway = random.range(2.2, 3);
        // Its walls run from one edge wall to the other: clear of the doors in them, or not at all.
        const walls: number[] = [];
        for (const third of [size / 3, (size * 2) / 3]) {
            const at = clearOfEdgeDoors(context, frame.acrossSides, third, 0.2, [walls.at(-1) ?? 0, size], 3);
            if (at !== null) walls.push(at);
        }
        const rooms = [0, ...walls, size];
        for (const along of rooms.slice(1, -1)) {
            buildInteriorWall(context, frame.point(along, 0), frame.point(along, size), {
                thickness: 0.4,
                openings: [{ start: middle - doorway / 2, end: middle + doorway / 2, height: 5 }],
            });
            for (const sign of [-1, 1] as const)
                flankDoorway(context, frame, along + sign * 0.6, doorway / 2 + 0.5, sign);
        }
        for (let room = 0; room < rooms.length - 1; room++) {
            const along = (rooms[room] + rooms[room + 1]) / 2;
            addChandelier(context, frame.point(along, middle), ceilingHeight - 3.6, 1.1);
            const across = random.pick([middle - 4.8, middle + 4.8]);
            const footprint = frame.rect([along - 1.1, along + 1.1], [across - 0.35, across + 0.35]);
            if (context.placement.claim(footprint))
                addBanquette(
                    context,
                    {
                        position: frame.point(along, across),
                        turns: frame.facingAcross(across < middle ? 1 : -1),
                        pose: askew(random, 0.12),
                    },
                    2,
                );
            else if (random.chance(0.5)) {
                const chair = claimFreeSpot(context, random, [0.5, 0.5], { clearance: 0.5, margin: 1.5 });
                if (chair)
                    addArmchair(context, { position: chair, turns: randomTurns(random), pose: askew(random, 0.6) });
            }
            if (random.chance(0.3)) {
                // A small table with a lamp, left standing in the middle of the floor.
                const table = claimFreeSpot(context, random, [0.7, 0.7], { clearance: 0.5, margin: 1.5 });
                if (table) addLampTable(context, { position: table, turns: 0 }, random.chance(0.6), random.chance(0.5));
            }
        }
        for (const side of frame.acrossSides) {
            for (let room = 0; room < rooms.length - 1; room++) {
                const along = (rooms[room] + rooms[room + 1]) / 2;
                if (isSolidAt(context, side, along, 1.4))
                    addWallPanel(context, side, [along - 1.1, along + 1.1], [1, ceilingHeight - 2.8], 'chrome', 'gold');
            }
        }
    },
};

/** State apartments: a galerie down the wing, suites off it whose doors line up from room to room. */
const apartmentsPlan: PlanStyle = {
    layouts: { spine: 1 },
    corridorWidth: [3, 3.8],
    roomWidth: [4.5, 6.5],
    roomDepth: 7,
    hall: 0.2,
    door: { width: 1.8, height: 3.9 },
    locked: 0.1,
    connecting: 1,
    alignConnecting: true,
};

/**
 * A wing of state apartments: a galerie hung with chandeliers, and off it suites of rooms nine metres
 * high, every doorway on one axis so the eye runs through room after room after room, a mirror at the end
 * of each, giving the rooms back again.
 */
const stateApartments: Archetype = {
    zone: 'palace',
    label: 'State apartments',
    weight: 2,
    build: (context) => {
        const { ceilingHeight, random } = context;
        const plan = layFloorPlan(context, apartmentsPlan);
        buildFloorPlan(context, plan, { casing: 'gold' });
        let chandeliers = 0;
        for (const { point } of corridorLightPoints(plan, 6.5)) {
            if (chandeliers >= 3) break;
            addChandelier(context, point, ceilingHeight - 3.2, 0.6);
            chandeliers++;
        }
        if (random.chance(0.6)) linePlinths(context, random, random.integer(1, 2));
        for (const room of random.shuffle(openRooms(plan))) {
            if (chandeliers < 7) addChandelier(context, roomCentre(room), ceilingHeight - 3.6, 0.7);
            else addFlushLight(context, roomCentre(room), 8);
            chandeliers++;
            const back = backWallOf(room);
            if (random.chance(0.6))
                addRoomWallPanel(context, room, back, 1.8, [0.9, ceilingHeight - 3], 'chrome', 'gold');
            else {
                const subject = random.pick(paintingSubjects);
                const width = random.range(1.6, 2.6);
                const bottom = random.range(1.6, 2.4);
                addRoomWallPanel(
                    context,
                    room,
                    back,
                    width,
                    [bottom, bottom + width / paintingAspect[subject]],
                    paintingMaterials[subject],
                    'gold',
                );
            }
            const bench = claimBench(context, room.rect, back);
            if (bench) addBanquette(context, nudged(random, bench, 0.1, 0.1), random.pick([1.4, 1.6, 2, 2.4]));
            if (random.chance(0.5)) {
                const urn = claimUrn(context, room.rect, back);
                if (urn) addUrn(context, urn, random.range(1.3, 1.7));
            }
            if (random.chance(0.35)) {
                const chair = claimFreeSpot(context, random, [0.5, 0.5], { clearance: 0.5, margin: 1.5 });
                if (chair) {
                    if (random.chance(0.75))
                        addArmchair(context, { position: chair, turns: randomTurns(random), pose: askew(random, 0.6) });
                    else addGiltChair(context, anyWay(random, chair), random.chance(0.15));
                }
            }
            if (random.chance(0.3)) {
                const table = claimFreeSpot(context, random, [0.7, 0.7], { clearance: 0.5, margin: 1.5 });
                if (table) addLampTable(context, { position: table, turns: 0 }, random.chance(0.5), random.chance(0.5));
            }
            if (random.chance(0.4))
                furnishAgainstWall(context, random, room.rect, oppositeSide[back], 'palace', random.range(-1.5, 1.5));
        }
    },
};

/** Cabinets off a salon: rooms of a few metres, each reached from the salon, some from each other. */
const cabinetPlan: PlanStyle = {
    layouts: { hall: 1 },
    corridorWidth: [2.4, 3],
    roomWidth: [3.6, 6],
    roomDepth: 5.5,
    hall: 0.04,
    door: { width: 1.6, height: 3.2 },
    locked: 0.15,
    connecting: 0.35,
};

/** A painting, or now and then a mirror, in a gilt frame on the wall of `room` at `side`. */
const hangOnRoomWall = (context: ChunkContext, room: PlanRoom, side: Side, ceiling: number): boolean => {
    const { random } = context;
    if (random.chance(0.2))
        return addRoomWallPanel(context, room, side, 1.4, [0.9, Math.min(ceiling - 0.8, 3.4)], 'chrome', 'gold');
    const subject = random.pick(paintingSubjects);
    const width = random.range(1.1, 2);
    const bottom = random.range(1.3, 1.7);
    const top = Math.min(ceiling - 0.6, bottom + width / paintingAspect[subject]);
    return addRoomWallPanel(context, room, side, width, [bottom, top], paintingMaterials[subject], 'gold');
};

/** A painting on every wall that takes one, and a banquette in the middle to look at them from. */
const paintingCabinet = (context: ChunkContext, room: PlanRoom, ceiling: number): void => {
    const { random } = context;
    for (const side of ['n', 'e', 's', 'w'] as const) hangOnRoomWall(context, room, side, ceiling);
    const { axis, short } = roomShape(room);
    const centre = roomCentre(room);
    const half: Vec2 = axis === 'x' ? [0.9, 0.35] : [0.35, 0.9];
    if (short >= 3 && freeInRoom(room, centre, half) && context.placement.claim(rectAround(centre, half[0], half[1])))
        addBanquette(
            context,
            nudged(random, { position: centre, turns: axis === 'x' ? 0 : 1 }, 0.12, 0.1),
            random.pick([1.4, 1.6, 1.8]),
        );
    else if (
        random.chance(0.5) &&
        freeInRoom(room, centre, [0.5, 0.5]) &&
        context.placement.claim(rectAround(centre, 0.5))
    )
        addGiltChair(context, { position: centre, turns: randomTurns(random), pose: askew(random, 0.3) });
};

/** A piano against the back wall and rows of gilt chairs set out before it, some gone astray. */
const musicRoom = (context: ChunkContext, room: PlanRoom): boolean => {
    const { random } = context;
    const back = backWallOf(room);
    const piano = claimAgainstRoomWall(context, room.rect, back, [1.6, 1.3], 0.65, random.range(-0.5, 0.5));
    if (!piano) return false;
    addUprightPiano(context, nudged(random, piano, 0.05, 0.03), 'woodPanel');
    const width =
        back === 'n' || back === 's' ? room.interior.x1 - room.interior.x0 : room.interior.z1 - room.interior.z0;
    // Two blocks of chairs either side of an aisle, the rows far enough apart to file in between.
    const perSide = Math.floor((width - 2) / 2 / 0.6);
    const offsets = Array.from({ length: perSide }, (_, seat) => 0.55 + seat * 0.6).flatMap((at) => [-at, at]);
    for (const depth of [2.3, 3.5]) {
        for (const offset of offsets) {
            if (!random.chance(0.8)) continue;
            const chair = claimAgainstRoomWall(context, room.rect, back, [0.5, 0.5], depth, offset);
            if (!chair || !freeInRoom(room, chair.position, [0.25, 0.25])) continue;
            addGiltChair(context, nudged(random, turnedAround(chair), 0.08, 0.05), random.chance(0.04));
        }
    }
    if (random.chance(0.4)) {
        const corner = claimAgainstRoomWall(
            context,
            room.rect,
            oppositeSide[back],
            [0.6, 0.6],
            0.4,
            random.pick([-1, 1]) * 1.2,
        );
        if (corner) addGramophone(context, corner);
    }
    return true;
};

/** Bookcases down the long walls and across the back, an armchair to read in. */
const libraryCabinet = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    for (const side of new Set([...roomSides(room).long, back]))
        alongRoomWall(
            context,
            room,
            side,
            1.25,
            [1.2, 0.32],
            (placement) => {
                if (random.chance(0.9)) addBookcase(context, placement, 1.2);
            },
            0.18,
        );
    const centre = roomCentre(room);
    if (freeInRoom(room, centre, [0.5, 0.5]) && context.placement.claim(rectAround(centre, 0.5)))
        addArmchair(context, { position: centre, turns: randomTurns(random), pose: askew(random, 0.3) });
    if (random.chance(0.5)) {
        const table = claimFreeSpot(context, random, [0.7, 0.7], { clearance: 0.4, margin: 0.8 });
        if (table && freeInRoom(room, table, [0.4, 0.4]))
            addLampTable(context, { position: table, turns: 0 }, random.chance(0.7), random.chance(0.5));
    }
};

/** A dressing room: a cheval glass, chairs, a dress form, whatever a palace keeps against its walls. */
const boudoir = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    const glass = claimAgainstRoomWall(context, room.rect, back, [0.7, 0.5], 0.4, random.range(-0.8, 0.8));
    if (glass) addStandingMirror(context, nudged(random, glass, 0.1, 0.1), random.range(0.03, 0.12));
    for (const side of random.shuffle(['n', 'e', 's', 'w'] as Side[]).slice(0, 3))
        furnishAgainstWall(context, random, room.rect, side, 'palace', random.range(-1, 1));
};

type CabinetKind = 'paintings' | 'music' | 'library' | 'boudoir' | 'bare';

/** One cabinet off the salon, furnished as one of the things a palace keeps behind its doors. */
const furnishCabinet = (context: ChunkContext, room: PlanRoom, ceiling: number, chandelier: boolean): void => {
    const { short } = roomShape(room);
    const kind = context.random.weighted<CabinetKind>({
        paintings: 3,
        music: short >= 3.6 ? 1.5 : 0,
        library: 2,
        boudoir: 2,
        bare: 0.6,
    });
    if (chandelier) addChandelier(context, roomCentre(room), ceiling - 1.4, 0.5);
    else if (context.random.chance(0.85))
        addCeilingGlobe(
            context,
            roomCentre(room),
            ceiling,
            fixtureState(context.random, { flickering: 0.1, dead: 0.15 }),
        );
    if (kind === 'bare' || (kind === 'music' && musicRoom(context, room))) return;
    if (kind === 'library') libraryCabinet(context, room);
    else if (kind === 'boudoir') boudoir(context, room);
    else paintingCabinet(context, room, ceiling);
};

/** Mirrors in gilt down the edge wall at `side` the salon runs along, between `along`, where it is solid. */
const salonMirrors = (context: ChunkContext, frame: AxisFrame, side: Side, [a0, a1]: Vec2): void => {
    const top = context.ceilingHeight - 2.6;
    for (let along = a0 + 2; along < a1 - 1.5; along += 3.2) {
        if (!isSolidAt(context, side, along, 1)) continue;
        const [x, z] = frame.point(along, 0);
        const at = frame.axis === 'x' ? x : z;
        addWallPanel(context, side, [at - 0.8, at + 0.8], [0.9, top], 'chrome', 'gold');
    }
};

/**
 * A salon nine metres high down part of the wing, columns down both its sides and chandeliers down its
 * middle; off it, cabinets under ceilings half as high: paintings, a music room, a library, a boudoir.
 */
const salon: Archetype = {
    zone: 'palace',
    label: 'Salon with cabinets',
    weight: 2.5,
    build: (context) => {
        const { random, size, ceilingHeight } = context;
        const { frame, along, across, rect } = placeHall(context, [8, 11]);
        const plan = layFloorPlan(context, cabinetPlan, { halls: [rect] });
        buildFloorPlan(context, plan, { casing: 'gold' });
        const ceiling = halfMetres(context, [4.5, 5.5]);
        const rooms = openRooms(plan);
        for (const room of rooms) lowerRoomCeiling(context, room, ceiling);
        const [a0, a1] = along;
        const [c0, c1] = across;
        if (c0 <= 0.01) salonMirrors(context, frame, frame.acrossSides[0], along);
        if (c1 >= size - 0.01) salonMirrors(context, frame, frame.acrossSides[1], along);
        // Columns down both sides, standing off the walls and the doors in them.
        for (let at = a0 + 2.2; at < a1 - 1.5; at += 3.2) {
            for (const by of [c0 + 1.1, c1 - 1.1]) {
                const centre = frame.point(at, by);
                if (!context.placement.claim(rectAround(centre, 0.45))) continue;
                addColumn(context, centre, { style: 'round', radius: 0.28, material: 'marbleWhite' });
            }
        }
        const middle = (c0 + c1) / 2;
        for (let at = a0 + 3; at < a1 - 2; at += 5)
            addChandelier(context, frame.point(at, middle), ceilingHeight - 3.8, 1.1);
        for (let at = a0 + 4.5; at < a1 - 3; at += 5) {
            const centre = frame.point(at, middle + random.range(-0.3, 0.3));
            const footprint = frame.rect([at - 1.1, at + 1.1], [middle - 0.6, middle + 0.6]);
            if (!random.chance(0.7) || !context.placement.claim(footprint)) continue;
            addBanquette(
                context,
                nudged(random, { position: centre, turns: frame.facingAcross(random.chance(0.8) ? 1 : -1) }, 0.1, 0.1),
                random.pick([1.6, 2, 2, 2.2]),
            );
        }
        // Chandeliers in two of the cabinets at most; the rest have an opal globe under the ceiling.
        random.shuffle([...rooms]).forEach((room, index) => furnishCabinet(context, room, ceiling, index < 2));
        if (!rooms.length) addChandelier(context, rectCenter(rect), ceilingHeight - 4, 1.3);
    },
};

export const palaceArchetypes = {
    mirrorGallery,
    grandStair,
    enfilade,
    stateApartments,
    salon,
    ...palaceRoomArchetypes,
} satisfies Record<string, Archetype>;
