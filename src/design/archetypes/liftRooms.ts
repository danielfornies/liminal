import type { ChunkContext } from '../../construction/ChunkContext';
import { addTubeLight } from '../../construction/elements/lighting';
import { addDeepLift, addLiftHut, liftFace, liftHutSize } from '../../construction/props/liftProps';
import { addEscapeLamp } from '../../construction/props/metroProps';
import { addWaitingBench } from '../../construction/props/officeProps';
import { addSafetySigns } from '../../construction/props/serviceProps';
import { expandRect, rectAround } from '../../shared/rect';
import type { QuarterTurns, Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { deepLiftConfig as liftCar } from '../deepLift';
import type { Archetype } from './archetype';
import { along, around, plantCorn, waysTo } from './countryKit';
import { metroLamps } from './metro';
import { layRound } from './openCabins';
import { layWindthrow, scatterTrees } from './openLand';
import { fixtureState, footprintOf, randomTurns, type Trail } from './recipes';
import { drifts } from './winter';

/**
 * The two ends of a lift out of the metro (`design/deepLift.ts`): a lobby outside the walk, behind a door in the side of a line,
 * and a brick hut somewhere in open country (`WorldLayout.settleLifts`).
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
const furnishPassage = (context: ChunkContext): void => {
    const { random } = context;
    const { half, front } = lobby;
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

/** A short tiled passage behind a door in the side of a line, and a lift at the end of it with its door open and its lamp on. */
const metroLiftLobby: Archetype = {
    zone: 'metro',
    label: 'Emergency lift',
    weight: 0,
    holdsOddities: false,
    takesStairs: false,
    build: (context) => {
        const { size, info, random } = context;
        const open = sides.filter((side) => info.edges[side].shape.kind !== 'wall');
        const [faces = 's'] = open;
        const middle: Vec2 = [size / 2, size / 2];
        context.withFrame({ position: middle, turns: towards[faces], decay: 'whole' }, () => {
            const edge = size / 2;
            // Where the only way in is before it, the passage is all there is; where there are more, they lead round the lift.
            if (open.length > 1) {
                standLift(context, lobby.block, towards[faces]);
                return;
            }
            const inset = edge - 0.02;
            standLift(context, { half: inset, z: [-inset, lobby.front] }, towards[faces]);
            for (const side of [-1, 1]) {
                const [x0, x1] = [side * lobby.half, side * inset].sort((a, b) => a - b);
                addMass(context, { x0, x1, z0: lobby.front, z1: inset });
            }
            furnishPassage(context);
        });
        const [ahead, across] = { s: [0, 1], e: [1, 0], n: [0, -1], w: [-1, 0] }[faces];
        for (const z of [-0.6, 2.6, 5.8]) {
            const at: Vec2 = [size / 2 + ahead * z, size / 2 + across * z];
            const state = fixtureState(random, metroLamps(context), context.blackoutAt(at));
            addTubeLight(context, at, ahead ? 'z' : 'x', z < 0 ? 'lit' : state);
        }
    },
};

/** Stands a lift's hut near the middle of the room, its door facing any way, on level ground. Returns where it is and the step before its door. */
const standHut = (context: ChunkContext): { hut: Rect; step: Vec2 } => {
    const { random, size, placement } = context;
    const position: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
    const placed = { position, turns: randomTurns(random) };
    const hut = footprintOf(placed, liftHutSize);
    context.flatten(expandRect(hut, 1.5));
    const [x, z] = (
        [
            [0, 1],
            [1, 0],
            [0, -1],
            [-1, 0],
        ] as const
    )[placed.turns];
    const out = liftHutSize[1] / 2 + 1.5;
    const step: Vec2 = [position[0] + x * out, position[1] + z * out];
    placement.reserve(expandRect(hut, 0.5));
    placement.reserve(rectAround(step, 1.2));
    addLiftHut(context, placed);
    return { hut, step };
};

/** A hut among open country with trails to its door and round it. */
const hutOnTrails = (context: ChunkContext): Trail[] => {
    const { hut, step } = standHut(context);
    return layRound(context, step, expandRect(hut, 1.1));
};

/** Brick among the trunks, and a green lamp over a door that stands open. */
const forestLiftHead: Archetype = {
    zone: 'forest',
    label: 'Lift head in the woods',
    weight: 0,
    relief: 0.5,
    holdsOddities: false,
    build: (context) => {
        hutOnTrails(context);
        scatterTrees(context, {
            attempts: 80,
            kinds: { conifer: 2, birch: 1.6, broadleaf: 1, dead: 0.5 },
            height: [8, 14],
            spacing: 0.45,
        });
        layWindthrow(context, 2);
    },
};

/** The same hut under snow, the only thing with a light in it as far as anyone can see. */
const winterLiftHead: Archetype = {
    zone: 'winter',
    label: 'Lift head in the snow',
    weight: 0,
    holdsOddities: false,
    build: (context) => {
        hutOnTrails(context);
        scatterTrees(context, {
            attempts: 26,
            kinds: { dead: 4, conifer: 0.8, birch: 0.8 },
            height: [6, 12],
            spacing: 0.5,
        });
        drifts(context, 3);
    },
};

/** A hut the corn has grown up round, met only when somebody is nearly at its door. */
const cornLiftHead: Archetype = {
    zone: 'cornfield',
    label: 'Lift head in the corn',
    weight: 0,
    holdsOddities: false,
    build: (context) => {
        const { hut, step } = standHut(context);
        const middle: Vec2 = [(hut.x0 + hut.x1) / 2, (hut.z0 + hut.z1) / 2];
        plantCorn(context, [along(waysTo(context, step, 2), 0.9), around(step, 1.7), around(middle, 3.5)]);
    },
};

/** A hut in the middle of a waste lot, where a street was to be. */
const fieldLiftHead: Archetype = {
    zone: 'field',
    label: 'Lift head on a waste lot',
    weight: 0,
    holdsOddities: false,
    build: (context) => {
        hutOnTrails(context);
        scatterTrees(context, { attempts: 8, kinds: { birch: 2, dead: 1 }, height: [4, 8], spacing: 0.6 });
    },
};

export const liftArchetypes = {
    metroLiftLobby,
    forestLiftHead,
    winterLiftHead,
    cornLiftHead,
    fieldLiftHead,
} satisfies Record<string, Archetype>;
