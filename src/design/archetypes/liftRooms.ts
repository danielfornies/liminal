import type { ChunkContext } from '../../construction/ChunkContext';
import { addTubeLight } from '../../construction/elements/lighting';
import {
    addEscapeStair,
    addStairHut,
    stairFace,
    stairHeight,
    stairHutSize,
    stairReach,
} from '../../construction/props/escapeStairProps';
import { addDeepLift, addLiftHut, liftFace, liftHutSize } from '../../construction/props/liftProps';
import { addEscapeLamp } from '../../construction/props/metroProps';
import { addWaitingBench } from '../../construction/props/officeProps';
import { addSafetySigns } from '../../construction/props/serviceProps';
import { wayOutProud, wayOutReveal } from '../../construction/props/wayOutProps';
import { expandRect, rectAround, rectCenter, subtractRects } from '../../shared/rect';
import type { PropPlacement, QuarterTurns, Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { deepLiftConfig as liftCar } from '../deepLift';
import { escapeStairConfig as escapeStair } from '../escapeStair';
import type { Archetype } from './archetype';
import { along, around, plantCorn, waysTo } from './countryKit';
import { metroLamps } from './metro';
import { layRound } from './openCabins';
import { layWindthrow, scatterTrees } from './openLand';
import { fixtureState, footprintOf, nearMiddle, randomTurns, type Trail } from './recipes';
import { drifts } from './winter';

/**
 * The two ends of a way up out of the metro: a lobby outside the walk, behind a door in the side of a line, and a brick hut
 * somewhere in open country (`WorldLayout.settleLifts`). Between them goes the emergency stair (`design/escapeStair.ts`), or a lift
 * (`design/deepLift.ts`) in the worlds that have one.
 */

/** How far the front of the car stands from its middle. */
const liftFront = liftCar.half[1] + liftCar.wall;

/** The quarter turns that face a frame's +z towards a side of the room. */
const towards = { s: 0, e: 1, n: 2, w: 3 } as const satisfies Record<Side, QuarterTurns>;

/**
 * How a lobby is laid, in the frame of the room, whose way in is at +z: half how wide its passage is, how far down it the lift's
 * front stands, and the block the lift stands in where there are ways round it, half its width and from its back to its front.
 */
const lobby = { half: 2.5, front: -3, block: { half: 1.95, z: [-4.5, -0.9] as Vec2 } } as const;

/** How far out to either side of its middle a car reaches, and how wide the iron lining of its doorway is. */
const [liftReach, lining] = [liftCar.half[0] + liftCar.wall, 0.1];

/** Tiled mass from floor to ceiling over `rect` of the current frame, in the two bands of the walls round it. */
const addMass = (context: ChunkContext, rect: Rect): void => {
    const { zone } = context.info;
    const { wallLower, wallUpper } = zone.materials;
    const { x0, x1, z0, z1 } = rect;
    context.mesh.box(wallLower, [x0, 0, z0], [x1, zone.wainscotHeight, z1], ['top', 'bottom']);
    context.mesh.box(wallUpper, [x0, zone.wainscotHeight, z0], [x1, context.ceilingHeight, z1], ['top', 'bottom']);
    context.addWallCollider(rect);
    context.placement.reserve(context.mesh.toChunkRect(rect));
};

/**
 * How the lobby of a stair is laid, as {@link lobby} is: how far down its passage the stair's front stands, or how far forward of the
 * middle of the room where there are ways round it, and how wide the mass it stands in is there.
 */
const stairLobby = { front: -2, among: stairFace, half: stairReach[0] + 0.5 } as const;

/** The mass a lift stands in, in a frame turned `turns`, from `back` to `front` and `half` as wide, iron round its door and its green lamp over it. */
const standLift = (
    context: ChunkContext,
    { half, z: [back, front] }: { half: number; z: Vec2 },
    turns: QuarterTurns,
): void => {
    const { mesh, ceilingHeight } = context;
    const middle = front - liftFace;
    for (const side of [-1, 1]) {
        const [x0, x1] = [side * liftReach, side * half].sort((a, b) => a - b);
        addMass(context, { x0, x1, z0: back, z1: front });
        const jamb = [side * (liftCar.doorway.half + lining), side * liftReach].sort((a, b) => a - b);
        mesh.box('metroIron', [jamb[0], 0, front - 0.12], [jamb[1], ceilingHeight, front], ['top', 'bottom']);
    }
    if (middle - liftFront > back)
        addMass(context, { x0: -liftReach, x1: liftReach, z0: back, z1: middle - liftFront });
    const { half: jamb, high } = liftCar.doorway;
    mesh.box(
        'metroIron',
        [-jamb - lining, high + lining, front - 0.12],
        [jamb + lining, ceilingHeight, front],
        ['top'],
    );
    context.placement.reserve(mesh.toChunkRect({ x0: -liftReach, x1: liftReach, z0: back, z1: front + 1.8 }));
    addDeepLift(context, [0, middle], turns);
    addEscapeLamp(context, { position: [0, front + 0.02], turns: 0, elevation: 0 }, 2.32);
    context.addSight([0, front], 2, 'wondrous');
};

/** Benches along the passage for whoever had to wait their turn, and the signs that told them how. */
const furnishPassage = (context: ChunkContext, front: number): void => {
    const { random } = context;
    const { half } = lobby;
    const side = random.pick([-1, 1]);
    const turns = side > 0 ? 3 : 1;
    for (const z of [0.4, 3.2])
        if (random.chance(0.8)) {
            const bench = { position: [side * (half - 0.36), z] satisfies Vec2, turns, elevation: 0 } as const;
            addWaitingBench(context, bench, 4);
        }
    const facing = side > 0 ? 1 : 3;
    addSafetySigns(context, { position: [-side * (half - 0.005), front + 1.6], turns: facing, elevation: 0 }, 3);
};

/** The mass a stair stands in, in a frame turned `turns`, from behind it to `front` and `half` as wide, its green lamp over its door. */
const standStair = (
    context: ChunkContext,
    { half, front }: { half: number; front: number },
    turns: QuarterTurns,
): void => {
    const { mesh, ceilingHeight } = context;
    const middle = front - stairFace;
    const back = Math.max(middle - stairReach[1], -context.size / 2);
    const { aside, half: jamb, high } = escapeStair.doorway;
    const lining = wayOutReveal;
    for (const side of [-1, 1]) {
        const [x0, x1] = [side * stairReach[0], side * half].sort((a, b) => a - b);
        addMass(context, { x0, x1, z0: back, z1: front });
    }
    const { wallUpper, wallLower } = context.info.zone.materials;
    const { wainscotHeight } = context.info.zone;
    // Flush with the iron round the door, so that nothing but the way in shows of what stands behind.
    for (const [from, to] of [
        [-stairReach[0], -aside - jamb - lining],
        [-aside + jamb + lining, stairReach[0]],
    ]) {
        mesh.box(wallLower, [from, 0, front - wayOutProud], [to, wainscotHeight, front], ['top', 'bottom', 'n']);
        mesh.box(
            wallUpper,
            [from, wainscotHeight, front - wayOutProud],
            [to, ceilingHeight, front],
            ['top', 'bottom', 'n'],
        );
        context.addWallCollider({ x0: from, x1: to, z0: front - wayOutProud, z1: front });
    }
    mesh.box(
        wallUpper,
        [-aside - jamb - lining, high + lining, front - wayOutProud],
        [-aside + jamb + lining, ceilingHeight, front],
        ['top', 'n'],
    );
    context.placement.reserve(mesh.toChunkRect({ x0: -stairReach[0], x1: stairReach[0], z0: back, z1: front + 1.8 }));
    // The stair goes on up through the ceiling of the passage, which hangs round it.
    const [edge, shaft] = [
        context.size / 2 - 0.02,
        { x0: -stairReach[0], x1: stairReach[0], z0: back, z1: front - wayOutProud },
    ];
    for (const rect of subtractRects({ x0: -edge, x1: edge, z0: -edge, z1: edge }, [shaft]))
        mesh.level(context.info.zone.materials.ceiling, rect, ceilingHeight, 'down');
    addEscapeStair(context, { position: [0, middle] }, { end: 'foot', turns });
    addEscapeLamp(context, { position: [-aside, front + 0.02], turns: 0, elevation: 0 }, 2.32);
    context.addSight([-aside, front], 2, 'wondrous');
};

/** What a lobby leads to at the end of its passage, and how it stands there, or in the middle of the room where there are ways round. */
type LobbyEnd = {
    front: number;
    /** From where on, along z, the lamps of the passage hang, where what stands there goes up through the ceiling. */
    lampsFrom?: (isAmong: boolean) => number;
    stand: (context: ChunkContext, place: { isAmong: boolean; inset: number }, turns: QuarterTurns) => void;
};

const liftEnd: LobbyEnd = {
    front: lobby.front,
    stand: (context, { isAmong, inset }, turns) =>
        standLift(context, isAmong ? lobby.block : { half: inset, z: [-inset, lobby.front] }, turns),
};

const stairEnd: LobbyEnd = {
    front: stairLobby.front,
    lampsFrom: (isAmong) => (isAmong ? stairLobby.among : stairLobby.front),
    stand: (context, { isAmong, inset }, turns) =>
        standStair(
            context,
            isAmong ? { half: stairLobby.half, front: stairLobby.among } : { half: inset, front: stairLobby.front },
            turns,
        ),
};

/** Lays the lobby of a way up: a short tiled passage behind a door in the side of a line, and what `end` stands at the end of it. */
const layLobby = (context: ChunkContext, { front, lampsFrom, stand }: LobbyEnd): void => {
    const { size, info, random } = context;
    const open = sides.filter((side) => info.edges[side].shape.kind !== 'wall');
    const [faces = 's'] = open;
    const middle: Vec2 = [size / 2, size / 2];
    context.withFrame({ position: middle, turns: towards[faces], decay: 'whole' }, () => {
        const edge = size / 2;
        const inset = edge - 0.02;
        // Where the only way in is before it, the passage is all there is; where there are more, they lead round what stands in it.
        stand(context, { isAmong: open.length > 1, inset }, towards[faces]);
        if (open.length > 1) return;

        for (const side of [-1, 1]) {
            const [x0, x1] = [side * lobby.half, side * inset].sort((a, b) => a - b);
            addMass(context, { x0, x1, z0: front, z1: inset });
        }
        furnishPassage(context, front);
    });
    const [ahead, across] = { s: [0, 1], e: [1, 0], n: [0, -1], w: [-1, 0] }[faces];
    for (const z of [-0.6, 2.6, 5.8]) {
        if (lampsFrom && z < lampsFrom(open.length > 1)) continue;

        const at: Vec2 = [size / 2 + ahead * z, size / 2 + across * z];
        const state = fixtureState(random, metroLamps(context), context.blackoutAt(at));
        addTubeLight(context, at, ahead ? 'z' : 'x', z < 0 ? 'lit' : state);
    }
};

/** A passage with a lift at the end of it, its door open and its lamp on. */
const metroLiftLobby: Archetype = {
    zone: 'metro',
    label: 'Emergency lift',
    weight: 0,
    isRetired: true,
    holdsOddities: false,
    takesStairs: false,
    build: (context) => layLobby(context, liftEnd),
};

/** A passage with an iron door standing open at the end of it, a green lamp over that, and concrete steps going up behind it. */
const metroStairLobby: Archetype = {
    zone: 'metro',
    label: 'Emergency stair',
    weight: 0,
    holdsOddities: false,
    takesStairs: false,
    build: (context) => {
        const low = context.ceilingHeight;
        context.raiseCeiling(stairHeight + 0.3);
        context.dropCeiling(low);
        context.underSoffit(low, () => layLobby(context, stairEnd));
    },
};

/** What comes up into open country: how much room its hut takes, and how it is built. */
type Head = { size: Vec2; addHut: (context: ChunkContext, placement: PropPlacement) => void };

const liftHead: Head = { size: liftHutSize, addHut: addLiftHut };
const stairHead: Head = { size: stairHutSize, addHut: addStairHut };

/** Stands the hut of a way up near the middle of the room, its door facing any way, on level ground. Returns where it is and the step before its door. */
const standHut = (context: ChunkContext, { size, addHut }: Head): { hut: Rect; step: Vec2 } => {
    const { random, placement } = context;
    const position = nearMiddle(context, 1);
    const placed = { position, turns: randomTurns(random) };
    const hut = footprintOf(placed, size);
    context.flatten(expandRect(hut, 1.5));
    const [x, z] = (
        [
            [0, 1],
            [1, 0],
            [0, -1],
            [-1, 0],
        ] as const
    )[placed.turns];
    const out = size[1] / 2 + 1.5;
    const step: Vec2 = [position[0] + x * out, position[1] + z * out];
    placement.reserve(expandRect(hut, 0.5));
    placement.reserve(rectAround(step, 1.2));
    addHut(context, placed);
    return { hut, step };
};

/** A hut among open country with trails to its door and round it. */
const hutOnTrails = (context: ChunkContext, head: Head): Trail[] => {
    const { hut, step } = standHut(context, head);
    return layRound(context, step, expandRect(hut, 1.1));
};

/** Brick among the trunks, and a green lamp over a door that stands open. */
const inTheWoods = (head: Head) => (context: ChunkContext) => {
    hutOnTrails(context, head);
    scatterTrees(context, {
        attempts: 80,
        kinds: { conifer: 2, birch: 1.6, broadleaf: 1, dead: 0.5 },
        height: [8, 14],
        spacing: 0.45,
    });
    layWindthrow(context, 2);
};

/** The same hut under snow, the only thing with a light in it as far as anyone can see. */
const inTheSnow = (head: Head) => (context: ChunkContext) => {
    hutOnTrails(context, head);
    scatterTrees(context, {
        attempts: 26,
        kinds: { dead: 4, conifer: 0.8, birch: 0.8 },
        height: [6, 12],
        spacing: 0.5,
    });
    drifts(context, 3);
};

/** A hut the corn has grown up round, met only when somebody is nearly at its door. */
const inTheCorn = (head: Head) => (context: ChunkContext) => {
    const { hut, step } = standHut(context, head);
    const middle = rectCenter(hut);
    const round = Math.max(3.5, Math.hypot(hut.x1 - hut.x0, hut.z1 - hut.z0) / 2 + 1.7);
    plantCorn(context, [along(waysTo(context, step, 2), 0.9), around(step, 1.7), around(middle, round)]);
};

/** A hut in the middle of a waste lot, where a street was to be. */
const onAWasteLot = (head: Head) => (context: ChunkContext) => {
    hutOnTrails(context, head);
    scatterTrees(context, { attempts: 8, kinds: { birch: 2, dead: 1 }, height: [4, 8], spacing: 0.6 });
};

/** Where a way up comes out in each kind of open country: laid by name (`WorldLayout.settleLifts`), never by its odds. */
const head = { weight: 0, holdsOddities: false } as const;

const forestLiftHead: Archetype = {
    ...head,
    zone: 'forest',
    label: 'Lift head in the woods',
    isRetired: true,
    relief: 0.5,
    build: inTheWoods(liftHead),
};
const winterLiftHead: Archetype = {
    ...head,
    zone: 'winter',
    label: 'Lift head in the snow',
    isRetired: true,
    build: inTheSnow(liftHead),
};
const cornLiftHead: Archetype = {
    ...head,
    zone: 'cornfield',
    label: 'Lift head in the corn',
    isRetired: true,
    build: inTheCorn(liftHead),
};
const fieldLiftHead: Archetype = {
    ...head,
    zone: 'field',
    label: 'Lift head on a waste lot',
    isRetired: true,
    build: onAWasteLot(liftHead),
};
const forestStairHead: Archetype = {
    ...head,
    zone: 'forest',
    label: 'Stair head in the woods',
    relief: 0.5,
    build: inTheWoods(stairHead),
};
const winterStairHead: Archetype = {
    ...head,
    zone: 'winter',
    label: 'Stair head in the snow',
    build: inTheSnow(stairHead),
};
const cornStairHead: Archetype = {
    ...head,
    zone: 'cornfield',
    label: 'Stair head in the corn',
    build: inTheCorn(stairHead),
};
const fieldStairHead: Archetype = {
    ...head,
    zone: 'field',
    label: 'Stair head on a waste lot',
    build: onAWasteLot(stairHead),
};

export const liftArchetypes = {
    metroLiftLobby,
    metroStairLobby,
    forestLiftHead,
    winterLiftHead,
    cornLiftHead,
    fieldLiftHead,
    forestStairHead,
    winterStairHead,
    cornStairHead,
    fieldStairHead,
} satisfies Record<string, Archetype>;
