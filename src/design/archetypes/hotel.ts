import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { addGallery as addGalleryRound } from '../../construction/elements/galleries';
import type { RaisedOpening } from '../../construction/elements/levels';
import { addEdgeGuard, addSlab, orientedRect, polar } from '../../construction/elements/organic';
import { addSpiralStair } from '../../construction/elements/stairs';
import { addColumn } from '../../construction/elements/structure';
import { addWallPanel } from '../../construction/elements/wallDecor';
import {
    buildFloorPlan,
    type FloorPlan,
    layFloorPlan,
    openRooms,
    type PlanRoom,
    type PlanStyle,
    roomCentre,
} from '../../construction/floorPlan';
import { addVendingMachine } from '../../construction/props/cityProps';
import {
    addArmchair,
    addBed,
    addChandelier,
    addFlushLight,
    addGiltChair,
    addLampTable,
    addLuggageCart,
    addReceptionDesk,
    addRoomTray,
    addServiceTrolley,
} from '../../construction/props/grandProps';
import { addPlant } from '../../construction/props/spaProps';
import { paintingMaterials } from '../../materials/catalog/artMaterials';
import { paintingAspect } from '../../materials/textures/paintingTexture';
import { expandRect, rectAround, rectCenter, rectOf } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side } from '../../types/world';
import { addArtwork, hangPaintings, linePlinths, paintingSubjects } from '../artworks';
import { furnishAgainstWall, furnishFreely } from '../furnishings';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import {
    buildStairHall,
    climbTo,
    climbToTheRest,
    planGalleryClimb,
    raisedCeiling,
    raisedOpeningWithin,
} from './levels';
import { addRoomWallPanel, backWallOf, dressCore, lightPlan } from './planRecipes';
import {
    anyWay,
    askew,
    axisFrame,
    cellularPlan,
    claimAgainstRoomWall,
    claimFreeSpot,
    gridCenters,
    nudged,
    preferredAxis,
    quarterTurns,
    solidSides,
    turnsToSide,
    turnsToward,
} from './recipes';

/** Two armchairs across a lamp table on a rug, if the floor is free. */
const seatingGroup = (context: ChunkContext, center: Vec2): boolean => {
    const area = rectAround(center, 1.3, 0.8);
    if (!context.placement.claim(area)) return false;

    const alongX = context.random.chance(0.5);
    const rug = alongX ? area : rectAround(center, 0.8, 1.3);
    context.mesh.level('velvet', expandRect(rug, -0.05), 0.006);
    addLampTable(context, { position: center, turns: 0, pose: askew(context.random, 3) }, context.random.chance(0.8));
    for (const sign of [-1, 1]) {
        if (context.random.chance(0.08)) continue;
        const offset: Vec2 = alongX ? [sign * 0.85, 0] : [0, sign * 0.85];
        // Swung a little towards each other, or the window, as people leave them.
        addArmchair(context, {
            position: [center[0] + offset[0], center[1] + offset[1]],
            turns: turnsToward([-offset[0], -offset[1]]),
            pose: askew(context.random, 0.3),
        });
    }
    return true;
};

/** The two walls of a room either side of the line from its door to its back wall. */
const sideWallsOf = (back: Side): [Side, Side] => (back === 'n' || back === 's' ? ['w', 'e'] : ['n', 's']);

const hotelCorridor: Archetype = {
    zone: 'hotel',
    label: 'Guest corridor',
    takesStairs: false,
    weight: 1.5,
    build: (context) => {
        const { random, size } = context;
        const { rooms, frame } = cellularPlan(context, { corridorWidth: 2, roomLength: [3.4, 4.6] });
        context.mesh.level('velvet', frame.rect([0, size], [size / 2 - 0.6, size / 2 + 0.6]), 0.004);
        for (const along of gridCenters(size, 4)) addFlushLight(context, frame.point(along, size / 2), 6);
        for (const room of rooms) {
            const back = oppositeSide[room.doorSide];
            const bed = claimAgainstRoomWall(context, room.rect, back, [1.7, 2.2], 1.15);
            if (bed) {
                addBed(context, bed, random.pick(['damask', 'velvet', 'hotelCarpet'] as const));
                const stand = claimAgainstRoomWall(context, room.rect, back, [0.7, 0.7], 0.45, 1.35);
                if (stand) addLampTable(context, stand, random.chance(0.85));
            }
            if (random.chance(0.7)) addFlushLight(context, rectCenter(room.rect), 5);
            if (random.chance(0.15)) {
                const cart = claimAgainstRoomWall(context, room.rect, room.doorSide, [1.1, 0.7], 1.3, -1);
                if (cart) addLuggageCart(context, nudged(random, cart, 0.4, 0.1));
            }
            if (random.chance(0.12)) {
                const tray = claimAgainstRoomWall(
                    context,
                    room.rect,
                    room.doorSide,
                    [0.6, 0.45],
                    0.5,
                    random.range(-0.6, 0.6),
                );
                if (tray) addRoomTray(context, nudged(random, tray, 0.5));
            }
            if (random.chance(0.65))
                furnishAgainstWall(
                    context,
                    random,
                    room.rect,
                    random.pick(sideWallsOf(back)),
                    'guestRoom',
                    random.range(-0.6, 0.6),
                );
        }
    },
};

const lobby: Archetype = {
    zone: 'hotel',
    label: 'Lobby',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const walls = solidSides(context);
        if (walls.length) {
            const side = random.pick(walls);
            const desk = claimAgainstRoomWall(context, { x0: 0, z0: 0, x1: size, z1: size }, side, [5, 0.8], 2.2);
            if (desk) addReceptionDesk(context, desk, 5);
        }
        for (const along of [size / 4, (size * 3) / 4]) {
            for (const across of [size / 4, (size * 3) / 4]) {
                addColumn(context, frame.point(along, across), {
                    style: 'square',
                    radius: 0.32,
                    material: 'woodPanel',
                });
            }
        }
        addChandelier(context, [size / 2, size / 2], context.ceilingHeight - 1.1, 0.9);
        for (const along of [size / 4, (size * 3) / 4])
            addChandelier(context, frame.point(along, size / 2), context.ceilingHeight - 0.8, 0.5);
        let groups = 0;
        for (let attempt = 0; attempt < 16 && groups < 3; attempt++) {
            const center: Vec2 = [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)];
            if (seatingGroup(context, center)) groups++;
        }
        for (let attempt = 0; attempt < 8; attempt++) {
            const position: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
            if (!context.placement.claim(rectAround(position, 0.6))) continue;

            if (random.chance(0.75)) addPlant(context, { position, turns: 0 }, random.range(1.3, 1.9));
            else if (random.chance(0.3)) addServiceTrolley(context, anyWay(random, position));
            else addLuggageCart(context, anyWay(random, position));
        }
        furnishFreely(context, random, 'lobby', random.integer(1, 3));
        if (random.chance(0.45)) addArtwork(context, random, 'small');
        hangPaintings(context, random, { count: random.integer(0, 3), frame: 'gold', width: [0.8, 1.6] });
    },
};

/** How far along the edge at `side` a point lies. */
const alongEdge = (side: Side, [x, z]: Vec2): number => (side === 'n' || side === 's' ? x : z);

/**
 * A gallery along one wall at `top`, against it from corner 1 to corner 2, guarded on its ends and on its
 * room side except where `entry` (a range across it) meets it.
 */
const addGallery = (context: ChunkContext, corners: Vec2[], top: number, entry: [Vec2, Vec2]): void => {
    const guard = { style: 'glass', material: 'brass' } as const;
    addSlab(context, corners, top, {
        thickness: 0.45,
        material: 'hotelCarpet',
        sideMaterial: 'woodPanel',
        underside: 'hotelCeiling',
        guard,
        openEdges: [1, 3],
    });
    addEdgeGuard(context, corners[3], entry[0], top, guard);
    addEdgeGuard(context, entry[1], corners[0], top, guard);
};

/**
 * A lobby two storeys high, where a spiral stair winds round a brass post up to a bridge and a gallery
 * along one wall, armchairs waiting at the top beside a doorway to the floor above. It stands only below
 * a floor a storey up, which its gallery meets; any other it reaches by stairs on the walls.
 */
const spiralGallery: Archetype = {
    zone: 'hotel',
    label: 'Spiral gallery',
    weight: 0,
    connector: 1.5,
    build: (context) => {
        const { size } = context;
        const target = raisedOpeningWithin(context, [3.6, 5.4]);
        if (!target) {
            buildStairHall(context);
            return;
        }
        context.raiseCeiling(Math.max(8.2, raisedCeiling(context, 3.6)));
        const turns = turnsToSide(target.side);
        const at = quarterTurns(size, turns);
        const turn = (turns * Math.PI) / 2;
        const center = at([6.2, 8]);
        const [inner, outer, top] = [0.2, 1.9, target.level];
        const { doorway, reach } = galleryReach(target, at([15.8, 0]), size);
        const back = size - worldConfig.wallHalfThickness;
        // Its own stair, bridge and gallery come first; stairs to any other raised opening go round them.
        for (const [a, b] of [
            [at([12, reach[0]]), at([back, reach[1]])],
            [at([6.2 - outer - 0.5, 8 - outer - 0.5]), at([12, 8 + outer + 0.5])],
        ])
            context.placement.reserve(rectOf(a[0], a[1], b[0], b[1]));
        climbToTheRest(context, [target]);
        const sweep = Math.PI * 2.5;
        const end = addSpiralStair(context, {
            center,
            inner,
            outer,
            startAngle: -Math.PI / 2 + turn - sweep,
            sweep,
            from: 0,
            to: top,
            material: 'woodPanel',
            post: 'brass',
            guard: { style: 'railing', material: 'brass' },
        });
        context.placement.reserve(rectAround(center, outer + 0.5));
        const bridgeStart = polar(center, end, (inner + outer) / 2);
        addSlab(context, orientedRect(bridgeStart, turn, 5.8, outer - inner), top, {
            thickness: 0.45,
            material: 'hotelCarpet',
            sideMaterial: 'woodPanel',
            underside: 'hotelCeiling',
            guard: { style: 'glass', material: 'brass' },
            openEdges: [1, 3],
        });
        addGallery(context, [at([12, reach[0]]), at([back, reach[0]]), at([back, reach[1]]), at([12, reach[1]])], top, [
            at([12, 7.85]),
            at([12, 6.05]),
        ]);
        furnishSpiralGallery(context, { at, turn, top, doorway });
    },
};

/**
 * How far a spiral gallery against the doorway's wall runs along it, in its own frame, where `corner`
 * is the frame's point (15.8, 0): from 1.5 to 14.5 m and on over the whole doorway. Also where the
 * doorway falls, in that frame.
 */
const galleryReach = (target: RaisedOpening, corner: Vec2, size: number): { doorway: number[]; reach: Vec2 } => {
    const flipped = Math.abs(alongEdge(target.side, corner) - size) < 0.01;
    const doorway = target.span.map((along) => (flipped ? size - along : along)).sort((a, b) => a - b);
    const edge = worldConfig.wallHalfThickness;
    const reach: Vec2 = [
        Math.max(edge, Math.min(1.5, doorway[0] - 0.3)),
        Math.min(size - edge, Math.max(14.5, doorway[1] + 0.3)),
    ];
    return { doorway, reach };
};

/**
 * A spiral gallery's furniture: armchairs on the gallery `top` up, clear of the doorway, chandeliers, and
 * seats about the floor, in the gallery's frame `at` turned `turn`.
 */
const furnishSpiralGallery = (
    context: ChunkContext,
    { at, turn, top, doorway }: { at: (point: Vec2) => Vec2; turn: number; top: number; doorway: number[] },
): void => {
    const { size, random } = context;
    for (const along of [3.5, 11.5].filter((along) => along < doorway[0] - 1 || along > doorway[1] + 1)) {
        addArmchair(context, {
            position: at([14.6, along]),
            turns: turnsToward(polar([0, 0], turn + Math.PI, 1)),
            pose: askew(random, 0.4),
            elevation: top,
        });
    }
    addChandelier(context, at([9.5, 11.5]), context.ceilingHeight - 3, 1.1);
    addChandelier(context, at([9, 3.6]), context.ceilingHeight - 2.4, 0.7);
    let groups = 0;
    for (let attempt = 0; attempt < 16 && groups < 2; attempt++) {
        if (seatingGroup(context, [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)])) groups++;
    }
    if (random.chance(0.5)) addArtwork(context, random, random.chance(0.3) ? 'large' : 'small');
    if (random.chance(0.4)) furnishFreely(context, random, 'lobby', 1);
};

/** Guest floors: corridors that turn and jog to meet the stairs, rooms in rows, nearly every door shut. */
const guestPlan: PlanStyle = {
    layouts: { spine: 4, ring: 1 },
    corridorWidth: [1.6, 2.1],
    roomWidth: [3.4, 4.6],
    roomDepth: 5.5,
    hall: 0.04,
    door: { width: 0.95, height: 2.15 },
    locked: 0.6,
    connecting: 0.05,
    core: { sealed: 3, rooms: 1 },
};

/** A runner down every corridor, a little in from its walls. */
const layRunners = (context: ChunkContext, plan: FloorPlan): void => {
    for (const { rect, axis } of plan.corridors) {
        const inset = Math.max(0.35, (axis === 'x' ? rect.z1 - rect.z0 : rect.x1 - rect.x0) / 2 - 0.55);
        const runner: Rect =
            axis === 'x'
                ? { x0: rect.x0 + 0.1, x1: rect.x1 - 0.1, z0: rect.z0 + inset, z1: rect.z1 - inset }
                : { x0: rect.x0 + inset, x1: rect.x1 - inset, z0: rect.z0 + 0.1, z1: rect.z1 - 0.1 };
        if (runner.x1 - runner.x0 > 0.4 && runner.z1 - runner.z0 > 0.4) context.mesh.level('velvet', runner, 0.006);
    }
};

/** The bed against the back wall with a lamp by it, sometimes a trolley left behind. Returns the lights it gave. */
const furnishGuestRoom = (context: ChunkContext, room: PlanRoom, lampsLeft: number): number => {
    const { random } = context;
    const back = backWallOf(room);
    const bed = claimAgainstRoomWall(context, room.rect, back, [1.7, 2.2], 1.15, random.range(-0.4, 0.4));
    if (!bed) return 0;
    addBed(context, bed, random.pick(['damask', 'velvet', 'hotelCarpet'] as const));
    const stand = claimAgainstRoomWall(context, room.rect, back, [0.6, 0.6], 0.35, random.pick([-1.4, 1.4]));
    const lit = lampsLeft > 0 && random.chance(0.6);
    if (stand) addLampTable(context, nudged(random, stand, 0.6), lit);
    if (random.chance(0.12)) {
        const cart = claimAgainstRoomWall(context, room.rect, oppositeSide[back], [1.1, 0.7], 0.5, random.range(-1, 1));
        if (cart)
            if (random.chance(0.4)) addServiceTrolley(context, nudged(random, cart, 0.5, 0.1));
            else addLuggageCart(context, nudged(random, cart, 0.5, 0.1));
    }
    if (random.chance(0.1)) {
        const tray = claimAgainstRoomWall(
            context,
            room.rect,
            oppositeSide[back],
            [0.6, 0.45],
            0.4,
            random.range(-1.5, 1.5),
        );
        if (tray) addRoomTray(context, nudged(random, tray, 0.5));
    }
    if (random.chance(0.7))
        furnishAgainstWall(
            context,
            random,
            room.rect,
            random.pick(sideWallsOf(back)),
            'guestRoom',
            random.range(-0.8, 0.8),
        );
    if (random.chance(0.45)) {
        const subject = random.pick(paintingSubjects);
        const width = random.range(0.7, 1.1);
        addRoomWallPanel(
            context,
            room,
            back,
            width,
            [1.5, 1.5 + width / paintingAspect[subject]],
            paintingMaterials[subject],
            'gold',
        );
    }
    return stand && lit ? 1 : 0;
};

/** An ice machine humming in an alcove off the corridor. */
const fillAlcoves = (context: ChunkContext, plan: FloorPlan): number => {
    let lights = 0;
    for (const alcove of plan.alcoves) {
        const [wide, deep] = [alcove.x1 - alcove.x0, alcove.z1 - alcove.z0];
        if (Math.min(wide, deep) < 0.9 || lights > 1 || !context.random.chance(0.5)) continue;
        const centre: Vec2 = [(alcove.x0 + alcove.x1) / 2, (alcove.z0 + alcove.z1) / 2];
        const facing = wide >= deep ? (alcove.z0 < 0.5 ? 0 : 2) : alcove.x0 < 0.5 ? 1 : 3;
        addVendingMachine(context, { position: centre, turns: facing }, 'plasticWhite');
        lights++;
    }
    return lights;
};

/**
 * A guest floor as built: the corridor turning to meet each stair and lift, a runner down it, brass lights,
 * rows of numbered rooms behind doors that are almost all shut, a bed and a lamp in the few that are not.
 */
const hotelWing: Archetype = {
    zone: 'hotel',
    label: 'Guest wing',
    takesStairs: false,
    weight: 3,
    build: (context) => {
        const plan = layFloorPlan(context, guestPlan);
        buildFloorPlan(context, plan, { leaf: 'woodPanel', casing: 'doorFrame', leafOpen: 0.85, fireDoors: 10 });
        dressCore(context, plan, 'brass');
        layRunners(context, plan);
        const used = lightPlan(context, plan, {
            spacing: 4,
            odds: { flickering: 0.04, dead: 0.1 },
            budget: 14,
            corridor: (point, _axis, state) => {
                if (state !== 'dead') addFlushLight(context, point, state === 'flickering' ? 4 : 6);
            },
            room: (room, state) => {
                if (state !== 'dead') addFlushLight(context, roomCentre(room), 5);
            },
            roomOdds: 0.5,
        });
        let lampsLeft = 22 - used - fillAlcoves(context, plan);
        for (const room of openRooms(plan)) lampsLeft -= furnishGuestRoom(context, room, lampsLeft);
    },
};

/** Seating groups out on a ballroom's floor, statues standing round it, now and then a piano or a clock. */
const furnishBallroom = (context: ChunkContext): void => {
    const { random, size } = context;
    let groups = 0;
    for (let attempt = 0; attempt < 14 && groups < 2; attempt++) {
        if (seatingGroup(context, [random.range(3, size - 3), random.range(3, size - 3)])) groups++;
    }
    // Gilt chairs left where the last dance ended: some pushed back, one now and then on its side.
    for (let chair = 0; chair < random.integer(2, 7); chair++) {
        const position = claimFreeSpot(context, random, [0.5, 0.5], { clearance: 0.4, margin: 1.5 });
        if (!position) break;

        addGiltChair(context, anyWay(random, position), chair === 0 && random.chance(0.4));
    }
    linePlinths(context, random, random.integer(0, 3));
    if (random.chance(0.35)) furnishFreely(context, random, 'lobby', 1);
};

/** Doors to rooms off the gallery, shut, along the walls it runs past, clear of a real doorway onto it. */
const galleryDoors = (context: ChunkContext, side: Side, height: number): void => {
    const span = openSpanOf(context.info.edges[side].shape);
    for (let along = 2.2; along < context.size - 2; along += context.random.range(3, 4.2)) {
        if (span && along + 0.5 > span[0] - 0.4 && along - 0.5 < span[1] + 0.4) continue;
        addWallPanel(context, side, [along - 0.5, along + 0.5], [height, height + 2.15], 'woodPanel', 'doorFrame');
    }
};

/** Lights flush under a ballroom's gallery, its underside `soffit` up, and chandeliers over its well. */
const lightBallroom = (
    context: ChunkContext,
    gallery: { well: Rect; strips: { side: Side; rect: Rect }[] },
    soffit: number,
) => {
    const under = soffit - context.ceilingHeight;
    let lights = 0;
    for (const { side, rect } of gallery.strips) {
        const alongX = side === 'n' || side === 's';
        const [a0, a1] = alongX ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
        const across = alongX ? (rect.z0 + rect.z1) / 2 : (rect.x0 + rect.x1) / 2;
        for (let along = a0 + 2; along < a1 - 1.5 && lights < 12; along += 4) {
            const point: Vec2 = alongX ? [along, across] : [across, along];
            context.withFrame({ position: [0, 0], turns: 0, elevation: under }, () => addFlushLight(context, point, 5));
            lights++;
        }
    }
    const { well } = gallery;
    const middle = rectCenter(well);
    addChandelier(context, middle, context.ceilingHeight - 2.2, 1.2);
    const alongX = well.x1 - well.x0 >= well.z1 - well.z0;
    for (const sign of [-1, 1]) {
        const offset = (alongX ? well.x1 - well.x0 : well.z1 - well.z0) / 4;
        addChandelier(
            context,
            alongX ? [middle[0] + sign * offset, middle[1]] : [middle[0], middle[1] + sign * offset],
            context.ceilingHeight - 1.8,
            0.7,
        );
    }
};

/**
 * A ballroom two storeys high, a gallery round three or four of its walls on piers, a stair doubling back
 * up to it, shut doors all along the gallery and one open onto the floor above, and chandeliers over the
 * empty floor. It stands only below a floor a storey up, which its gallery meets.
 */
const ballroomGallery: Archetype = {
    zone: 'hotel',
    label: 'Ballroom gallery',
    weight: 0,
    connector: 1.5,
    build: (context) => {
        const { random } = context;
        const target = raisedOpeningWithin(context, [3.6, 5.4]);
        if (!target) {
            buildStairHall(context);
            return;
        }
        context.raiseCeiling(Math.max(7.6, raisedCeiling(context, 3.6)));
        const [height, thickness, depth] = [target.level, 0.45, random.range(2.4, 3)];
        const { onGallery, others } = planGalleryClimb(context, height, depth, thickness);
        const chosen = [...onGallery, ...random.shuffle(others).slice(0, random.integer(1, 3))];
        const gallery =
            chosen.length > 0 &&
            addGalleryRound(context, {
                sides: chosen,
                height,
                depth,
                thickness,
                floor: 'hotelCarpet',
                fascia: 'woodPanel',
                underside: 'hotelCeiling',
                guard: { style: 'glass', material: 'brass' },
                stair: { width: 1.3, material: 'woodPanel', guard: { style: 'railing', material: 'brass' } },
                piers: { material: 'marbleWhite', half: 0.22, spacing: 3.6 },
            });
        if (!gallery) {
            climbTo(context, onGallery);
            lobby.build(context);
            return;
        }
        for (const side of chosen) galleryDoors(context, side, height);
        lightBallroom(context, gallery, height - thickness);
        furnishBallroom(context);
    },
};

export const hotelArchetypes = {
    hotelCorridor,
    lobby,
    spiralGallery,
    hotelWing,
    ballroomGallery,
} satisfies Record<string, Archetype>;
