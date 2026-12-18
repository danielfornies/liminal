import type { ChunkContext } from '../../construction/ChunkContext';
import { addGallery as addGalleryRound, gallerySides } from '../../construction/elements/galleries';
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
    addLampTable,
    addLuggageCart,
    addReceptionDesk,
} from '../../construction/props/grandProps';
import { addPlant } from '../../construction/props/spaProps';
import { paintingMaterials } from '../../materials/catalog/artMaterials';
import { paintingAspect } from '../../materials/textures/paintingTexture';
import { expandRect, rectAround, rectCenter } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side } from '../../types/world';
import { addArtwork, hangPaintings, linePlinths, paintingSubjects } from '../artworks';
import { furnishAgainstWall, furnishFreely } from '../furnishings';
import type { Archetype } from './archetype';
import { addRoomWallPanel, backWallOf, dressCore, lightPlan } from './planRecipes';
import {
    axisFrame,
    cellularPlan,
    claimAgainstRoomWall,
    gridCenters,
    preferredAxis,
    quarterTurns,
    randomTurns,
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
    addLampTable(context, { position: center, turns: 0 }, context.random.chance(0.8));
    for (const sign of [-1, 1]) {
        const offset: Vec2 = alongX ? [sign * 0.85, 0] : [0, sign * 0.85];
        addArmchair(context, {
            position: [center[0] + offset[0], center[1] + offset[1]],
            turns: turnsToward([-offset[0], -offset[1]]),
        });
    }
    return true;
};

/** The two walls of a room either side of the line from its door to its back wall. */
const sideWallsOf = (back: Side): [Side, Side] => (back === 'n' || back === 's' ? ['w', 'e'] : ['n', 's']);

const hotelCorridor: Archetype = {
    zone: 'hotel',
    label: 'Guest corridor',
    weight: 1.5,
    build: (context) => {
        const { random, size } = context;
        const { rooms, frame } = cellularPlan(context, { corridorWidth: 2, roomLength: [3.4, 4.6] });
        context.mesh.level('velvet', frame.rect([0, size], [size / 2 - 0.6, size / 2 + 0.6]), 0.006);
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
                if (cart) addLuggageCart(context, cart);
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

            if (random.chance(0.75)) addPlant(context, { position, turns: 0 }, 1.6);
            else addLuggageCart(context, { position, turns: randomTurns(random) });
        }
        furnishFreely(context, random, 'lobby', random.integer(1, 3));
        if (random.chance(0.45)) addArtwork(context, random, 'small');
        hangPaintings(context, random, { count: random.integer(0, 3), frame: 'gold', width: [0.8, 1.6] });
    },
};

/** A gallery along one wall at `top`, guarded on its room side except where `entry` (a range across it) meets it. */
const addGallery = (context: ChunkContext, corners: Vec2[], top: number, entry: [Vec2, Vec2]): void => {
    const guard = { style: 'glass', material: 'brass' } as const;
    addSlab(context, corners, top, {
        thickness: 0.45,
        material: 'hotelCarpet',
        sideMaterial: 'woodPanel',
        underside: 'hotelCeiling',
        guard,
        openEdges: [3],
    });
    addEdgeGuard(context, corners[3], entry[0], top, guard);
    addEdgeGuard(context, entry[1], corners[0], top, guard);
};

/**
 * A lobby two storeys high, where a spiral stair winds round a brass post up to a bridge and a gallery
 * along one wall, armchairs waiting at the top for no one.
 */
const spiralGallery: Archetype = {
    zone: 'hotel',
    label: 'Spiral gallery',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        context.raiseCeiling(8.2);
        const walls = solidSides(context);
        const turns = walls.length ? turnsToSide(random.pick(walls)) : random.integer(0, 3);
        const at = quarterTurns(size, turns);
        const turn = (turns * Math.PI) / 2;
        const center = at([6.2, 8]);
        const [inner, outer, top] = [0.2, 1.9, 4.32];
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
        addGallery(context, [at([12, 1.5]), at([15.8, 1.5]), at([15.8, 14.5]), at([12, 14.5])], top, [
            at([12, 7.85]),
            at([12, 6.05]),
        ]);
        for (const along of [3.5, 11.5]) {
            addArmchair(context, {
                position: at([14.6, along]),
                turns: turnsToward(polar([0, 0], turn + Math.PI, 1)),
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
    },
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
    if (stand) addLampTable(context, stand, lit);
    if (random.chance(0.12)) {
        const cart = claimAgainstRoomWall(context, room.rect, oppositeSide[back], [1.1, 0.7], 0.5, random.range(-1, 1));
        if (cart) addLuggageCart(context, cart);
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
    linePlinths(context, random, random.integer(0, 3));
    if (random.chance(0.35)) furnishFreely(context, random, 'lobby', 1);
};

/** Doors to rooms off the gallery, shut, along the walls it runs past. */
const galleryDoors = (context: ChunkContext, side: Side, height: number): void => {
    for (let along = 2.2; along < context.size - 2; along += context.random.range(3, 4.2)) {
        addWallPanel(context, side, [along - 0.5, along + 0.5], [height, height + 2.15], 'woodPanel', 'doorFrame');
    }
};

/**
 * A ballroom two storeys high, a gallery round three or four of its walls on piers, a stair doubling back
 * up to it, doors all along the gallery that open on nothing, and chandeliers over the empty floor.
 */
const ballroomGallery: Archetype = {
    zone: 'hotel',
    label: 'Ballroom gallery',
    weight: 1.5,
    build: (context) => {
        const { random } = context;
        context.raiseCeiling(7.6);
        const [height, thickness] = [3.9, 0.45];
        const candidates = random.shuffle(gallerySides(context, height, thickness));
        const chosen = candidates.slice(0, Math.max(Math.min(2, candidates.length), random.integer(2, 4)));
        const gallery =
            chosen.length >= 2 &&
            addGalleryRound(context, {
                sides: chosen,
                height,
                depth: random.range(2.4, 3),
                thickness,
                floor: 'hotelCarpet',
                fascia: 'woodPanel',
                underside: 'hotelCeiling',
                guard: { style: 'glass', material: 'brass' },
                stair: { width: 1.3, material: 'woodPanel', guard: { style: 'railing', material: 'brass' } },
                piers: { material: 'marbleWhite', half: 0.22, spacing: 3.6 },
            });
        if (!gallery) {
            lobby.build(context);
            return;
        }
        for (const side of chosen) galleryDoors(context, side, height);
        const under = height - thickness - context.ceilingHeight;
        let lights = 0;
        for (const { side, rect } of gallery.strips) {
            const alongX = side === 'n' || side === 's';
            const [a0, a1] = alongX ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
            const across = alongX ? (rect.z0 + rect.z1) / 2 : (rect.x0 + rect.x1) / 2;
            for (let along = a0 + 2; along < a1 - 1.5 && lights < 12; along += 4) {
                const point: Vec2 = alongX ? [along, across] : [across, along];
                context.withFrame({ position: [0, 0], turns: 0, elevation: under }, () =>
                    addFlushLight(context, point, 5),
                );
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
