import type { ChunkContext } from '../../construction/ChunkContext';
import { edgeAxis } from '../../construction/edgeFrame';
import { addDeckBlock, deckBlockPassage, deckBlockSides } from '../../construction/elements/decks';
import { addBulb, addGlow, behaviorOf, type FixtureState } from '../../construction/elements/lighting';
import { addEdgeGuard, addSlab } from '../../construction/elements/organic';
import { addPlatform } from '../../construction/elements/platforms';
import { addFlight } from '../../construction/elements/stairs';
import { addParkedCar } from '../../construction/props/car';
import {
    addBollard,
    addCafeChair,
    addCafeTable,
    addCrateStack,
    addDumpster,
    addHydrant,
    addNewspaperBox,
    addStreetBench,
    addStreetBin,
    addStreetLamp,
    addTrafficCones,
    addTrafficSignal,
    addTrashBags,
    addWheelieBin,
} from '../../construction/props/cityProps';
import { addWires } from '../../construction/props/outdoorProps';
import { addStatue } from '../../construction/props/sculptureProps';
import {
    addBicycle,
    addDrum,
    addDryFountain,
    addGlyphSign,
    addKiosk,
    addMarketStall,
    addPayphone,
    addPedestrianBarrier,
    addPetrolPump,
    addScooter,
    addStreetTree,
} from '../../construction/props/streetProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import { facingAlong } from '../seating';
import { stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { claimAlongSide, innerRect, placeBeast, randomSolidSide, scatterIn } from './cityRecipes';
import {
    type AxisFrame,
    axisFrame,
    fixtureState,
    isSolidAt,
    nudged,
    preferredAxis,
    randomTurns,
    turnsToward,
} from './recipes';

const curbHeight = 0.15;
const markingHeight = 0.004;

const sidewalk = (context: ChunkContext, rect: Rect): void =>
    addPlatform(context, rect, { height: curbHeight, material: 'concrete', sideMaterial: 'curb' });

/** Kerb radii of a crossing's pavement corners: real junctions round them off, 3 to 6 m. */
const kerbRadius = { crossroads: 3.6, roundabout: 3.2 } as const;

/** The corner of `rect` nearest the middle of the chunk, and the unit vectors running from it along its two edges. */
const cornerTowardsCentre = (context: ChunkContext, rect: Rect): { corner: Vec2; along: [Vec2, Vec2] } => {
    const middle = context.size / 2;
    const [x, sx] = Math.abs(rect.x0 - middle) < Math.abs(rect.x1 - middle) ? [rect.x0, 1] : [rect.x1, -1];
    const [z, sz] = Math.abs(rect.z0 - middle) < Math.abs(rect.z1 - middle) ? [rect.z0, 1] : [rect.z1, -1];
    return {
        corner: [x, z],
        along: [
            [sx, 0],
            [0, sz],
        ],
    };
};

/** The middle of the circle a rounded corner follows, `radius` in from the corner along both its edges. */
const kerbCentre = ({ corner, along: [a, b] }: ReturnType<typeof cornerTowardsCentre>, radius: number): Vec2 => [
    corner[0] + (a[0] + b[0]) * radius,
    corner[1] + (a[1] + b[1]) * radius,
];

/**
 * A kerbed pavement block whose corner towards the crossing is rounded to `radius`, so the road turns the
 * corner as a real junction's does.
 */
const roundedPavement = (context: ChunkContext, rect: Rect, radius: number): void => {
    const towards = cornerTowardsCentre(context, rect);
    const { corner, along } = towards;
    const centre = kerbCentre(towards, radius);
    const corners: Vec2[] = [
        [rect.x0, rect.z0],
        [rect.x1, rect.z0],
        [rect.x1, rect.z1],
        [rect.x0, rect.z1],
    ];
    const index = corners.findIndex(([x, z]) => x === corner[0] && z === corner[1]);
    // Swept from the foot on one edge to the foot on the other, bulging towards the corner.
    const arc = Array.from({ length: 9 }, (_, step): Vec2 => {
        const angle = (step / 8) * (Math.PI / 2);
        return [
            centre[0] - (along[0][0] * Math.cos(angle) + along[1][0] * Math.sin(angle)) * radius,
            centre[1] - (along[0][1] * Math.cos(angle) + along[1][1] * Math.sin(angle)) * radius,
        ];
    });
    const previous = corners[(index + 3) % 4];
    const nearer = (point: Vec2) => Math.hypot(point[0] - previous[0], point[1] - previous[1]);
    if (nearer(arc[0]) > nearer(arc[8])) arc.reverse();
    corners.splice(index, 1, ...arc);
    context.flatten(expandRect(rect, 1));
    addSlab(context, corners, curbHeight, {
        thickness: curbHeight,
        material: 'concrete',
        sideMaterial: 'curb',
        guard: false,
    });
};

/** Where a lamp or signal stands on a rounded pavement corner, `inset` metres in from its kerb. */
const kerbPost = (context: ChunkContext, rect: Rect, radius: number, inset: number): Vec2 => {
    const towards = cornerTowardsCentre(context, rect);
    const [a, b] = towards.along;
    const centre = kerbCentre(towards, radius);
    return [
        centre[0] - (a[0] + b[0]) * Math.SQRT1_2 * (radius - inset),
        centre[1] - (a[1] + b[1]) * Math.SQRT1_2 * (radius - inset),
    ];
};

const lampState = (context: ChunkContext): FixtureState =>
    fixtureState(context.random, { flickering: 0.2, dead: 0.15 });

/** Zebra stripes 0.5 m wide every metre along `along`, each spanning `across`. */
const zebra = (context: ChunkContext, frame: AxisFrame, along: Vec2, across: Vec2): void => {
    for (let start = along[0] + 0.25; start + 0.5 < along[1]; start += 1) {
        context.mesh.level('roadPaint', frame.rect([start, start + 0.5], across), markingHeight);
    }
};

/**
 * A car parked against the curb along `frame` at `across`, if the road is free there, nose towards `heading`
 * along the frame or either way.
 */
const parkedCar = (context: ChunkContext, frame: AxisFrame, along: number, across: number, heading?: 1 | -1): void => {
    const footprint = frame.rect([along - 2.3, along + 2.3], [across - 1.05, across + 1.05]);
    if (!context.placement.claim(footprint)) return;

    const turns = frame.facingAlong(heading ?? (context.random.chance(0.5) ? 1 : -1));
    // Left a little off the curb, and not quite in line with the road.
    const placement = nudged(context.random, { position: frame.point(along, across), turns }, 0.04, 0.12);
    addParkedCar(context, placement, context.random);
};

/**
 * Cars parked nose to tail along the kerb at `across`, as the traffic runs on that side of the street, with
 * a gap here and there where one has left, and none where `skip` says so.
 */
const parkingLane = (
    context: ChunkContext,
    frame: AxisFrame,
    across: number,
    heading: 1 | -1,
    options: { odds?: number; skip?: (along: number) => boolean } = {},
): void => {
    const { random, size } = context;
    for (let along = 2.6; along + 2.3 < size - 0.2; along += 5.3) {
        if (!random.chance(options.odds ?? 0.78) || options.skip?.(along)) continue;

        // Now and then one parked the wrong way round, by someone who came from the other end.
        const nose = random.chance(0.1) ? (heading === 1 ? -1 : 1) : heading;
        parkedCar(context, frame, along + random.range(-0.15, 0.15), across, nose);
    }
};

/**
 * Something left on the pavement at `position`: a bin, bags, crates, cones or a skip, a bench, a hydrant, a
 * newspaper box, a street bin or a cafe table with a chair or two, any way round (a bench faces `facing`).
 * Out in the `roadway` only what could be dumped or left there: bags, crates, cones, a skip.
 */
const pavementLitter = (
    context: ChunkContext,
    position: Vec2,
    elevation = 0,
    facing?: QuarterTurns,
    roadway = false,
): void => {
    const { random } = context;
    if (!context.placement.claim(rectAround(position, 1.0))) return;

    const placement = {
        position,
        turns: randomTurns(random),
        pose: { yaw: random.range(-0.4, 0.4) },
        ...(elevation ? { elevation } : {}),
    };
    const kind = random.weighted({
        bin: 3,
        bags: 3,
        crates: 2,
        cones: 2,
        skip: 1,
        drum: 1,
        ...(roadway
            ? {}
            : {
                  bench: 2.5,
                  hydrant: 1.2,
                  news: 1.2,
                  streetBin: 1.8,
                  cafe: 1,
                  phone: 0.9,
                  bicycle: 1.2,
                  scooter: 0.8,
                  sign: 0.9,
                  tree: 0.7,
                  barrier: 0.7,
              }),
    });
    const square = {
        position,
        turns: facing ?? randomTurns(random),
        pose: { yaw: random.range(-0.12, 0.12) },
        ...(elevation ? { elevation } : {}),
    };
    if (kind === 'bin') addWheelieBin(context, placement);
    else if (kind === 'drum') addDrum(context, placement);
    else if (kind === 'phone') addPayphone(context, square);
    else if (kind === 'bicycle') addBicycle(context, placement);
    else if (kind === 'scooter') addScooter(context, placement);
    else if (kind === 'sign') addGlyphSign(context, placement);
    else if (kind === 'tree') addStreetTree(context, placement);
    else if (kind === 'barrier') addPedestrianBarrier(context, square, 1.6);
    else if (kind === 'bags') addTrashBags(context, placement);
    else if (kind === 'crates') addCrateStack(context, placement);
    else if (kind === 'cones') addTrafficCones(context, placement);
    else if (kind === 'bench') addStreetBench(context, square, random.range(1.4, 1.8));
    else if (kind === 'hydrant') addHydrant(context, placement);
    else if (kind === 'news') addNewspaperBox(context, square);
    else if (kind === 'streetBin') addStreetBin(context, placement);
    else if (kind === 'cafe') {
        addCafeTable(context, { ...placement, pose: undefined });
        for (let chair = 0; chair < random.integer(1, 2); chair++) {
            const angle = random.range(0, Math.PI * 2);
            const reach = random.range(0.6, 0.85);
            const at: Vec2 = [position[0] + Math.cos(angle) * reach, position[1] + Math.sin(angle) * reach];
            const facing = facingAlong([-Math.cos(angle), -Math.sin(angle)]);
            addCafeChair(context, {
                position: at,
                turns: facing.turns,
                pose: { yaw: (facing.pose?.yaw ?? 0) + random.range(-0.2, 0.2) },
                ...(elevation ? { elevation } : {}),
            });
        }
    } else if (elevation === 0) addDumpster(context, placement);
    else addWheelieBin(context, placement);
};

const crossroads: Archetype = {
    zone: 'street',
    label: 'Crossroads',
    weight: 2,
    streetPlace: 'crossing',
    build: (context) => {
        const { size, random } = context;
        const block = 4.6;
        const far = size - block;
        for (const [x, z] of [
            [0, 0],
            [far, 0],
            [0, far],
            [far, far],
        ]) {
            roundedPavement(context, rectOf(x, z, x + block, z + block), kerbRadius.crossroads);
        }
        for (const frame of [axisFrame('x'), axisFrame('z')]) {
            zebra(context, frame, [block + 0.2, far - 0.2], [1.4, 3.8]);
            zebra(context, frame, [block + 0.2, far - 0.2], [size - 3.8, size - 1.4]);
        }
        context.mesh.disc(
            'metalDark',
            [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)],
            [0, 0.35],
            markingHeight,
        );
        const post = (x: number, z: number): Vec2 =>
            kerbPost(context, rectOf(x, z, x + block, z + block), kerbRadius.crossroads, 0.5);
        const corners: { position: Vec2; reach: Vec2 }[] = [
            { position: post(0, 0), reach: [1, 0] },
            { position: post(far, 0), reach: [0, 1] },
            { position: post(0, far), reach: [0, -1] },
            { position: post(far, far), reach: [-1, 0] },
        ];
        const signal = random.integer(0, 3);
        corners.forEach(({ position, reach }, index) => {
            const placement = {
                position,
                turns: reach[0] ? (reach[0] > 0 ? 1 : 3) : reach[1] > 0 ? 0 : 2,
                elevation: curbHeight,
            } as const;
            context.placement.claim(rectAround(position, 0.3));
            if (index === signal) addTrafficSignal(context, placement);
            else if (random.chance(0.75)) addStreetLamp(context, placement, { state: lampState(context) });
        });
        const frame = axisFrame(preferredAxis(context));
        if (random.chance(0.6)) parkedCar(context, frame, random.pick([2.3, size - 2.3]), block + 1.2);
        for (const [x, z] of [
            [0, 0],
            [far, 0],
            [0, far],
            [far, far],
        ])
            if (random.chance(0.5)) {
                const at: Vec2 = [x + random.range(1.2, block - 1), z + random.range(1.2, block - 1)];
                // A bench on a corner looks out over the crossing.
                const facing = turnsToward([size / 2 - at[0], size / 2 - at[1]]);
                pavementLitter(context, at, curbHeight, facing);
            }
        for (let attempt = 0; attempt < 2; attempt++)
            if (random.chance(0.35))
                pavementLitter(
                    context,
                    [random.range(5.5, size - 5.5), random.range(5.5, size - 5.5)],
                    0,
                    undefined,
                    true,
                );
        if (random.chance(0.3))
            parkedCar(context, axisFrame(preferredAxis(context)), random.pick([2.3, size - 2.3]), size - block - 1.2);
    },
};

/**
 * A bus shelter on the sidewalk, its open side towards +z: a glass or slatted back, a roof of glass or
 * sheet metal, a lit advert, a dark poster or a timetable, and a bench, now and then a bin beside it.
 */
const busShelter = (context: ChunkContext, frame: AxisFrame, along: number, across: number, facing: 1 | -1): void => {
    const { random } = context;
    const hw = random.range(1.2, 1.8);
    const back = random.weighted({ glass: 3, slats: 1.5, mesh: 1 });
    const roof = random.weighted({ glass: 2, metal: 2, none: 0.5 });
    const advert = random.weighted({ lit: 3, poster: 2, timetable: 2, none: 1 });
    context.withFrame(
        {
            position: frame.point(along, across),
            turns: frame.facingAcross(facing),
            elevation: curbHeight,
            decay: 'whole',
        },
        () => {
            const { mesh } = context;
            if (back === 'glass') mesh.box('glass', [-hw, 0.12, -0.615], [hw, 2.26, -0.585]);
            else if (back === 'slats')
                for (let slat = 0; slat < 9; slat++) {
                    const y = 0.14 + slat * 0.24;
                    mesh.box('metalPaint', [-hw, y, -0.62], [hw, y + 0.18, -0.58]);
                }
            else mesh.box('grating', [-hw, 0.12, -0.61], [hw, 2.26, -0.59]);
            for (const y of [0.1, 1.2, 2.26]) mesh.box('metalDark', [-hw, y - 0.02, -0.63], [hw, y + 0.02, -0.57]);
            if (roof !== 'none') {
                mesh.roundedBox('metalDark', [-hw - 0.15, 2.32, -0.8], [hw + 0.15, 2.44, 0.7], 0.03);
                mesh.box(
                    roof === 'glass' ? 'glass' : 'metalPaint',
                    [-hw - 0.1, 2.3, -0.75],
                    [hw + 0.1, 2.32, 0.65],
                    ['top'],
                );
            }
            for (const x of [-hw, 0, hw]) {
                mesh.roundedBox(
                    'metalDark',
                    [x - 0.04, 0, -0.64],
                    [x + 0.04, roof === 'none' ? 2.26 : 2.32, -0.56],
                    0.015,
                );
                mesh.box('metalDark', [x - 0.09, 0, -0.69], [x + 0.09, 0.015, -0.51]);
            }
            mesh.box('plasticYellow', [-hw + 0.15, 1.9, -0.57], [-hw + 0.7, 2.1, -0.56], ['n']);
            if (advert === 'lit')
                addGlow(
                    context,
                    'neonWhite',
                    { behavior: steadyLight, lightPosition: [hw + 0.3, 1.3, 0], candela: 3 },
                    (slot) => mesh.box(slot, [hw + 0.02, 0.4, -0.5], [hw + 0.08, 2.1, 0.5]),
                );
            else if (advert === 'poster') {
                mesh.box('metalDark', [hw + 0.02, 0.4, -0.5], [hw + 0.08, 2.1, 0.5]);
                mesh.box(
                    random.pick(['cardboard', 'plasticWhite', 'plasticYellow'] as const),
                    [hw + 0.08, 0.6, -0.4],
                    [hw + 0.084, 1.9, 0.4],
                );
            } else if (advert === 'timetable') mesh.box('plasticWhite', [-0.3, 1.3, -0.56], [0.3, 1.9, -0.55], ['n']);
            context.addBoxCollider({ x0: -hw, z0: -0.64, x1: hw, z1: -0.56 });
            if (advert !== 'none') context.addBoxCollider({ x0: hw - 0.04, z0: -0.6, x1: hw + 0.12, z1: 0.55 });
        },
    );
    addStreetBench(
        context,
        {
            position: frame.point(along + random.range(-0.4, 0.2), across - facing * 0.25),
            turns: frame.facingAcross(facing),
            elevation: curbHeight,
        },
        Math.min(2, hw * 1.5),
    );
    if (random.chance(0.4))
        addStreetBin(context, {
            position: frame.point(along - hw - 0.5, across - facing * 0.2),
            turns: frame.facingAcross(facing),
            elevation: curbHeight,
        });
};

const boulevard: Archetype = {
    zone: 'street',
    label: 'Boulevard',
    weight: 3,
    streetPlace: 'way',
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const curb: Vec2 = [4.4, size - 4.4];
        sidewalk(context, frame.rect([0, size], [0, curb[0]]));
        sidewalk(context, frame.rect([0, size], [curb[1], size]));
        for (let along = 0.6; along < size; along += 3.2) {
            context.mesh.level(
                'roadPaint',
                frame.rect([along, along + 1.8], [size / 2 - 0.06, size / 2 + 0.06]),
                markingHeight,
            );
        }
        for (const along of [4, 12]) {
            addStreetLamp(
                context,
                { position: frame.point(along, curb[0] - 0.5), turns: frame.facingAcross(1), elevation: curbHeight },
                { state: lampState(context) },
            );
        }
        addStreetLamp(
            context,
            { position: frame.point(8, curb[1] + 0.5), turns: frame.facingAcross(-1), elevation: curbHeight },
            { state: lampState(context) },
        );
        parkingLane(context, frame, curb[0] + 1.2, 1);
        parkingLane(context, frame, curb[1] - 1.2, -1);
        for (let attempt = 0; attempt < 6; attempt++) {
            if (!random.chance(0.5)) continue;

            const onNear = random.chance(0.5);
            const across = onNear ? random.range(0.9, curb[0] - 1.3) : random.range(curb[1] + 1.3, size - 0.9);
            pavementLitter(
                context,
                frame.point(random.range(1, size - 1), across),
                curbHeight,
                frame.facingAcross(onNear ? 1 : -1),
            );
        }
        const [shelterSide, shelterAcross, facing] = random.chance(0.5)
            ? ([frame.acrossSides[0], 1.6, 1] as const)
            : ([frame.acrossSides[1], size - 1.6, -1] as const);
        if (random.chance(0.6) && isSolidAt(context, shelterSide, 8, 2.4))
            busShelter(context, frame, 8, shelterAcross, facing);
        else {
            const along = random.range(3, 13);
            if (isSolidAt(context, shelterSide, along, 1.5))
                addTrashBags(context, {
                    position: frame.point(along, shelterAcross),
                    turns: randomTurns(random),
                    elevation: curbHeight,
                });
        }
    },
};

/** The piers under a footbridge's deck, one on each pavement, and the lamps hanging beneath it. */
const underDeck = (context: ChunkContext, frame: AxisFrame, along: number, lanes: Vec2, deckHeight: number): void => {
    for (const lane of lanes) {
        const [x, z] = frame.point(along, lane);
        context.mesh.box('grimeConcrete', [x - 0.35, curbHeight, z - 0.35], [x + 0.35, deckHeight - 0.6, z + 0.35]);
        context.addCircleCollider([x, z], 0.45, { bottom: 0, top: deckHeight - 0.6 });
    }
    for (const across of [6.5, 9.5]) {
        const [x, z] = frame.point(along, across);
        addBulb(context, [x, deckHeight - 0.75, z], {
            material: 'sodium',
            candela: 9,
            state: lampState(context),
        });
    }
};

/** A footbridge across the street: a stair up each pavement, a deck between them on two piers. */
const footbridge = (context: ChunkContext, frame: AxisFrame): void => {
    const { size } = context;
    const [ax, az] = frame.point(0, 0);
    const [bx, bz] = frame.point(1, 0);
    const heading = Math.atan2(bz - az, bx - ax);
    const deckHeight = curbHeight + 28 * 0.18;
    const [deck0, deck1] = [10.9, 13.3];
    const lanes: Vec2 = [2.6, size - 2.6];
    const width = 1.8;
    const look = stairLookFor(context);
    const railing = { ...look.guard, height: 1.1 };
    addFlight(context, {
        start: frame.point(deck0 - 8.4, lanes[0]),
        heading,
        width,
        from: curbHeight,
        to: deckHeight,
        ...stairOf(look),
        support: { kind: 'floating', thickness: 0.45 },
        left: railing,
        right: railing,
    });
    addFlight(context, {
        start: frame.point(deck0, lanes[1]),
        heading: heading + Math.PI,
        width,
        from: deckHeight,
        to: curbHeight,
        ...stairOf(look),
        support: { kind: 'floating', thickness: 0.45 },
        left: railing,
        right: railing,
    });
    const across: Vec2 = [lanes[0] - width / 2, lanes[1] + width / 2];
    const deck = frame.rect([deck0, deck1], across);
    addSlab(
        context,
        [
            [deck.x0, deck.z0],
            [deck.x1, deck.z0],
            [deck.x1, deck.z1],
            [deck.x0, deck.z1],
        ],
        deckHeight,
        { thickness: 0.6, material: 'concrete', sideMaterial: 'grimeConcrete', guard: false },
    );
    const guard = (from: Vec2, to: Vec2) =>
        addEdgeGuard(context, frame.point(...from), frame.point(...to), deckHeight, railing);
    guard([deck0, lanes[0] + width / 2], [deck0, lanes[1] - width / 2]);
    guard([deck1, across[0]], [deck1, across[1]]);
    guard([deck0, across[0]], [deck1, across[0]]);
    guard([deck0, across[1]], [deck1, across[1]]);
    underDeck(context, frame, (deck0 + deck1) / 2, lanes, deckHeight);
};

/**
 * A footbridge over the street: a long stair up each pavement, in opposite directions, and a caged deck
 * across the road between them, lit from beneath.
 */
const overpass: Archetype = {
    zone: 'street',
    label: 'Overpass',
    weight: 1.5,
    streetPlace: 'way',
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const curb: Vec2 = [4.4, size - 4.4];
        sidewalk(context, frame.rect([0, size], [0, curb[0]]));
        sidewalk(context, frame.rect([0, size], [curb[1], size]));
        footbridge(context, frame);
        addStreetLamp(
            context,
            { position: frame.point(5, curb[1] + 0.5), turns: frame.facingAcross(-1), elevation: curbHeight },
            { state: lampState(context) },
        );
        parkingLane(context, frame, curb[0] + 1.2, 1, { odds: 0.55 });
        parkingLane(context, frame, curb[1] - 1.2, -1, { odds: 0.65 });
        for (let attempt = 0; attempt < 3; attempt++)
            if (random.chance(0.5)) {
                const near = random.chance(0.6);
                // Clear of the long stairs and the piers under the deck, which take the middle of both pavements.
                pavementLitter(
                    context,
                    frame.point(random.range(13.8, size - 1), near ? 1.6 : size - 1.6),
                    curbHeight,
                    frame.facingAcross(near ? 1 : -1),
                );
            }
    },
};

/**
 * A deck-access block along the street: flats stacked over shuttered shops, every floor reached along an
 * open walkway with a concrete parapet, the first up an outside stair; the walkways above it reached by
 * nothing at all. A passage cuts through the ground floor where the street goes on behind it.
 */
const deckAccess: Archetype = {
    zone: 'street',
    label: 'Deck-access block',
    weight: 2,
    streetPlace: 'way',
    build: (context) => {
        const { size, random } = context;
        const [depth, deck] = [3.2, 1.9];
        const [side] = deckBlockSides(context, depth);
        if (!side) {
            boulevard.build(context);
            return;
        }
        const storey = 3.1;
        const levels = Math.max(1, Math.floor((context.ceilingHeight - 1) / storey) - 1);
        const look = stairLookFor(context);
        addDeckBlock(context, {
            side,
            passage: deckBlockPassage(context, side),
            stair: { ...stairOf(look), guard: look.guard },
            storey,
            levels,
            depth,
            deck,
            materials: {
                wall: 'brickDark',
                deck: 'concrete',
                soffit: 'concrete',
                door: 'darkPaint',
                frame: 'concrete',
            },
        });
        const frame = axisFrame(edgeAxis(side));
        const far = (offset: number) => (side === 'n' || side === 'w' ? size - offset : offset);
        for (const along of [3.5, 12.5]) {
            const position = frame.point(along, far(1.2));
            if (context.placement.claim(rectAround(position, 0.4)))
                addStreetLamp(
                    context,
                    { position, turns: frame.facingAcross(side === 'n' || side === 'w' ? -1 : 1) },
                    { state: lampState(context) },
                );
        }
        parkingLane(context, frame, far(3.4), side === 'n' || side === 'w' ? -1 : 1, { odds: 0.6 });
        if (random.chance(0.5)) {
            const position = frame.point(random.range(2, 14), far(1));
            if (context.placement.claim(rectAround(position, 0.5)))
                addTrashBags(context, { position, turns: randomTurns(random) });
        }
        for (let attempt = 0; attempt < 3; attempt++)
            if (random.chance(0.4))
                pavementLitter(
                    context,
                    frame.point(random.range(2, 14), far(2.2)),
                    0,
                    frame.facingAcross(side === 'n' || side === 'w' ? 1 : -1),
                );
    },
};

/** A ring of kerb round `radius`: a raised island you step up on to, in concrete with a curb face. */
const roundIsland = (context: ChunkContext, centre: Vec2, radius: number, height = curbHeight): void => {
    const { mesh } = context;
    mesh.ring('curb', centre, radius, [0, height], 'outward');
    mesh.disc('concrete', centre, [0, radius], height);
};

/**
 * A roundabout: a raised island at the crossing with a dry fountain of stacked bowls on it, bollards round
 * its kerb, and four corner pavements with lamps and a bench or kiosk. Now and then the fountain has come
 * apart the way dreams take things.
 */
const roundabout: Archetype = {
    zone: 'street',
    label: 'Roundabout',
    weight: 2,
    streetPlace: 'crossing',
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2, size / 2];
        const radius = random.range(3.4, 4);
        roundIsland(context, centre, radius);
        context.addCircleCollider(centre, radius - 0.3, { bottom: 0.2, top: 8 });
        const beast =
            random.chance(0.3) &&
            placeBeast(context, centre, randomTurns(random), { elevation: curbHeight, pair: random.chance(0.3) });
        context.placement.reserve(rectAround(centre, radius));
        if (!beast) {
            const decay = random.chance(0.22) ? randomPropDecay(random) : undefined;
            addDryFountain(
                context,
                { position: centre, turns: 0, elevation: curbHeight, ...(decay ? { decay } : {}) },
                radius - 1.1,
            );
        }
        const block = 3.8;
        for (const [x, z] of [
            [0, 0],
            [size - block, 0],
            [0, size - block],
            [size - block, size - block],
        ] as const) {
            const rect = rectOf(x, z, x + block, z + block);
            roundedPavement(context, rect, kerbRadius.roundabout);
            const corner = kerbPost(context, rect, kerbRadius.roundabout, 0.6);
            if (context.placement.claim(rectAround(corner, 0.3)))
                addStreetLamp(
                    context,
                    {
                        position: corner,
                        turns: turnsToward([size / 2 - corner[0], size / 2 - corner[1]]),
                        elevation: curbHeight,
                    },
                    { state: lampState(context) },
                );
        }
        for (let index = 0; index < 10; index++) {
            const angle = (index / 10) * Math.PI * 2 + 0.3;
            const position: Vec2 = [
                centre[0] + Math.cos(angle) * (radius + 0.5),
                centre[1] + Math.sin(angle) * (radius + 0.5),
            ];
            if (random.chance(0.8) && context.placement.claim(rectAround(position, 0.15)))
                addBollard(context, { position, turns: 0 });
        }
        for (const [x, z] of [
            [1.4, 2.6],
            [size - 2.6, 1.4],
            [2.6, size - 1.4],
            [size - 1.4, size - 2.6],
        ] as const)
            if (random.chance(0.45)) {
                const at: Vec2 = [x, z];
                if (random.chance(0.5))
                    pavementLitter(context, at, curbHeight, turnsToward([size / 2 - x, size / 2 - z]));
                else if (context.placement.claim(rectAround(at, 0.8)))
                    addNewspaperBox(context, {
                        position: at,
                        turns: turnsToward([size / 2 - x, size / 2 - z]),
                        elevation: curbHeight,
                    });
            }
        if (random.chance(0.4))
            parkedCar(
                context,
                axisFrame(preferredAxis(context)),
                random.pick([2.3, size - 2.3]),
                size / 2 + radius + 1.4,
            );
    },
};

/**
 * A market square: rows of stalls with their awnings down and their trestles bare or heaped, barrels and
 * crates between them, a bicycle against a pole and a lamp over each aisle. No one is selling.
 */
const marketSquare: Archetype = {
    zone: 'street',
    label: 'Market square',
    weight: 2.2,
    streetPlace: 'square',
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const rows = random.pick([
            [5.2, 10.8],
            [4.8, 8, 11.2],
        ] as const);
        for (const across of rows) {
            for (let along = 2.8; along < size - 2.4; along += 3.6) {
                if (random.chance(0.15)) continue;

                const side: 1 | -1 = across < size / 2 ? 1 : -1;
                const position = frame.point(along, across);
                if (
                    !context.placement.claim(frame.rect([along - 1.5, along + 1.5], [across - 0.85, across + 0.85]), {
                        borderMargin: 0.4,
                    })
                )
                    continue;

                addMarketStall(
                    context,
                    nudged(
                        random,
                        { position, turns: frame.facingAcross(across === rows[1] && rows.length === 3 ? 1 : side) },
                        0.04,
                        0.05,
                    ),
                );
            }
        }
        for (const along of [3.5, size - 3.5]) {
            const position = frame.point(along, size / 2);
            if (context.placement.claim(rectAround(position, 0.3)))
                addStreetLamp(
                    context,
                    { position, turns: frame.facingAcross(random.chance(0.5) ? 1 : -1) },
                    { state: lampState(context), height: 4.6 },
                );
        }
        scatterIn(context, innerRect(context, 2.2), 7, 0.55, (position) => {
            const kind = random.weighted({ drum: 2, crates: 3, bicycle: 1.5, bags: 1, cafe: 0.8 });
            const placement = { position, turns: randomTurns(random), pose: { yaw: random.range(-0.5, 0.5) } };
            if (kind === 'drum') addDrum(context, placement);
            else if (kind === 'crates') addCrateStack(context, placement);
            else if (kind === 'bicycle') addBicycle(context, placement);
            else if (kind === 'bags') addTrashBags(context, placement);
            else addCafeTable(context, { ...placement, pose: undefined });
        });
        if (random.chance(0.3)) addDryFountain(context, { position: [size / 2, size / 2], turns: 0 }, 1.5);
    },
};

/** A café's table left out under its parasol against a front, a chair or two drawn up to it. */
const cafeTerrace = (context: ChunkContext, side: Side, along: number): void => {
    const { random, mesh } = context;
    const placement = claimAlongSide(context, side, along, 2.6, 3, 1.6);
    if (!placement) return;

    const [x, z] = placement.position;
    addCafeTable(context, placement);
    for (const angle of [0, Math.PI].map((base) => base + random.range(-0.5, 0.5) + (placement.turns * Math.PI) / 2))
        if (random.chance(0.8)) {
            const at: Vec2 = [x + Math.cos(angle) * 0.75, z + Math.sin(angle) * 0.75];
            const facing = facingAlong([-Math.cos(angle), -Math.sin(angle)]);
            addCafeChair(context, {
                position: at,
                turns: facing.turns,
                pose: { yaw: (facing.pose?.yaw ?? 0) + random.range(-0.3, 0.3) },
            });
        }
    if (!random.chance(0.7)) return;

    // The parasol, furled now and then.
    const canvas = random.pick(['awningCream', 'awningRed', 'awningGreen'] as const);
    mesh.tube('metalDark', [x, 0, z], [x, 2.45, z], 0.025, 6);
    if (random.chance(0.25)) mesh.cylinder(canvas, [x, z], 0.1, [1.2, 2.3], { segments: 6, topRadius: 0.04 });
    else mesh.cylinder(canvas, [x, z], 1.25, [2.05, 2.5], { segments: 8, topRadius: 0.06 });
};

/** What stands in the middle of a square: a statue high on its plinth, a dry fountain, a column, or trees. */
const squareCentrepiece = (context: ChunkContext, centre: Vec2): boolean => {
    const { random, mesh } = context;
    const piece = random.weighted({ statue: 2, fountain: 1.5, column: 1, none: 1.2 });
    if (piece === 'none' || !context.placement.claim(rectAround(centre, 2.8))) return false;

    if (piece === 'fountain') {
        addDryFountain(context, { position: centre, turns: 0 }, random.range(2.2, 2.7));
        return true;
    }
    addPlatform(context, rectAround(centre, 1.7), { height: 0.3, material: 'limestone', sideMaterial: 'limestone' });
    if (piece === 'statue') {
        addStatue(
            context,
            { position: centre, turns: randomTurns(random), elevation: 0.3 },
            {
                pose: random.pick(['standing', 'reaching', 'armsOpen', 'walking', 'mourning'] as const),
                material: random.pick(['bronze', 'verdigris', 'limestone'] as const),
                plinth: 'limestone',
                plinthHeight: random.range(1.8, 2.6),
                scale: 1.35,
            },
        );
        return true;
    }
    // A column with a ball on it, as tall as the fronts round it.
    const height = random.range(8, 11);
    mesh.box('limestone', [centre[0] - 0.75, 0.3, centre[1] - 0.75], [centre[0] + 0.75, 1.9, centre[1] + 0.75]);
    mesh.cylinder('limestone', centre, 0.42, [1.9, height], { segments: 14, topRadius: 0.36 });
    mesh.box(
        'limestone',
        [centre[0] - 0.6, height, centre[1] - 0.6],
        [centre[0] + 0.6, height + 0.35, centre[1] + 0.6],
    );
    mesh.sphere(random.pick(['bronze', 'gold', 'limestone'] as const), [centre[0], height + 0.85, centre[1]], 0.5, 12);
    context.addBoxCollider(rectAround(centre, 0.8), { top: 1.9 });
    return true;
};

/**
 * A square paved in setts and ruled into flags with stone: a statue high on its plinth, a dry fountain or a
 * column in the middle, trees in iron gratings round it and benches facing in, and a café's tables left out
 * under their parasols against the fronts. A square of several chunks has several, as squares do.
 */
const square: Archetype = {
    zone: 'street',
    label: 'Square',
    weight: 2.6,
    streetPlace: 'square',
    build: (context) => {
        const { size, random, mesh } = context;
        mesh.level('cobbleStreet', rectOf(0, 0, size, size), markingHeight);
        for (const line of [4, 8, 12]) {
            mesh.level('limestone', rectOf(line - 0.12, 0, line + 0.12, size), markingHeight * 2);
            mesh.level('limestone', rectOf(0, line - 0.12, size, line + 0.12), markingHeight * 2);
        }
        const centre: Vec2 = [size / 2 + random.range(-0.6, 0.6), size / 2 + random.range(-0.6, 0.6)];
        const held = squareCentrepiece(context, centre);
        for (let index = 0; index < 8; index++) {
            const angle = (index / 8) * Math.PI * 2 + Math.PI / 8;
            const position: Vec2 = [centre[0] + Math.cos(angle) * 5.2, centre[1] + Math.sin(angle) * 5.2];
            if (random.chance(index % 2 ? 0.75 : 0.35) && context.placement.claim(rectAround(position, 0.6)))
                addStreetTree(context, { position, turns: randomTurns(random) });
        }
        for (const [dx, dz] of [
            [0, -3.6],
            [3.6, 0],
            [0, 3.6],
            [-3.6, 0],
        ] as const) {
            const position: Vec2 = [centre[0] + dx, centre[1] + dz];
            if (held && random.chance(0.6) && context.placement.claim(rectAround(position, 1, 0.5)))
                addStreetBench(context, { position, turns: turnsToward([-dx, -dz]) }, 1.8);
        }
        const terrace = randomSolidSide(context);
        if (terrace) for (const along of [3.2, 8, 12.8]) if (random.chance(0.7)) cafeTerrace(context, terrace, along);
        const corners: Vec2[] = [
            [1.4, 1.4],
            [size - 1.4, size - 1.4],
        ];
        for (const corner of corners)
            if (context.placement.claim(rectAround(corner, 0.3)))
                addStreetLamp(
                    context,
                    {
                        position: [corner[0], corner[1]],
                        turns: turnsToward([size / 2 - corner[0], size / 2 - corner[1]]),
                    },
                    { state: lampState(context), height: 4.8 },
                );
        for (let attempt = 0; attempt < 3; attempt++)
            if (random.chance(0.45)) pavementLitter(context, [random.range(2, size - 2), random.range(2, size - 2)]);
    },
};

/** Two rails let into the road along `frame`, `gauge` apart, with sleepers' worth of grooves cut across them. */
const tramRails = (context: ChunkContext, frame: AxisFrame, across: number, gauge = 1.44): void => {
    for (const offset of [-gauge / 2, gauge / 2]) {
        context.mesh.level(
            'metalDark',
            frame.rect([0, context.size], [across + offset - 0.04, across + offset + 0.04]),
            0.01,
        );
        context.mesh.level(
            'chrome',
            frame.rect([0, context.size], [across + offset - 0.015, across + offset + 0.015]),
            0.012,
        );
    }
};

/**
 * A tram stop: a raised island platform down the middle of the street between two lines of rail, a glass
 * shelter and a bench on it, a glyph on a pole, and the wires hung from poles over the rails.
 */
const tramStop: Archetype = {
    zone: 'street',
    label: 'Tram stop',
    weight: 1.8,
    streetPlace: 'way',
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        sidewalk(context, frame.rect([0, size], [0, 2.6]));
        sidewalk(context, frame.rect([0, size], [size - 2.6, size]));
        const platform = frame.rect([3.5, 12.5], [middle - 1.4, middle + 1.4]);
        addPlatform(context, platform, { height: curbHeight, material: 'concrete', sideMaterial: 'curb' });
        for (const across of [middle - 3.3, middle + 3.3]) tramRails(context, frame, across);
        for (let along = 3.8; along < 12.4; along += 0.6)
            context.mesh.level(
                'plasticYellow',
                frame.rect([along, along + 0.3], [middle - 1.38, middle - 1.28]),
                curbHeight + 0.004,
            );
        const facing: 1 | -1 = random.chance(0.5) ? 1 : -1;
        busShelter(context, frame, 8, middle - facing * 0.7, facing);
        addGlyphSign(context, {
            position: frame.point(4.4, middle),
            turns: frame.facingAcross(facing),
            elevation: curbHeight,
        });
        if (random.chance(0.5))
            addStreetBin(context, { position: frame.point(11.6, middle + 0.5), turns: 0, elevation: curbHeight });
        const poleAcross = [middle - 3.3, middle + 3.3];
        for (const along of [2, 14]) {
            const [leftX, leftZ] = frame.point(along, poleAcross[0] - 0.9);
            const [rightX, rightZ] = frame.point(along, poleAcross[1] + 0.9);
            const wire = (across: number, y: number): Vec3 => {
                const [x, z] = frame.point(along, across);
                return [x, y, z];
            };
            for (const [x, z] of [
                [leftX, leftZ],
                [rightX, rightZ],
            ] as const) {
                context.mesh.tube('metalDark', [x, 0, z], [x, 6.4, z], 0.07, 8);
                context.addCircleCollider([x, z], 0.1);
            }
            context.mesh.tube('metalDark', wire(poleAcross[0] - 0.9, 6.3), wire(poleAcross[1] + 0.9, 6.3), 0.03, 5);
            addWires(
                context,
                [wire(poleAcross[0], 5.6), wire(poleAcross[1], 5.6)],
                [wire(poleAcross[0], 5.6), wire(poleAcross[1], 5.6)],
                0,
            );
        }
        addWires(
            context,
            [frame.point(0, poleAcross[0]), frame.point(0, poleAcross[1])].map(([x, z]): Vec3 => [x, 5.6, z]),
            [frame.point(size, poleAcross[0]), frame.point(size, poleAcross[1])].map(([x, z]): Vec3 => [x, 5.6, z]),
            0.3,
        );
        addStreetLamp(
            context,
            { position: frame.point(14, middle + 1.2), turns: frame.facingAcross(-1), elevation: curbHeight },
            { state: lampState(context) },
        );
        if (random.chance(0.5))
            pavementLitter(context, frame.point(random.range(3, 13), 1.4), curbHeight, frame.facingAcross(1));
        if (random.chance(0.4))
            addBicycle(context, {
                position: frame.point(random.range(4, 12), size - 1.5),
                turns: frame.facingAlong(1),
                elevation: curbHeight,
            });
    },
};

/**
 * A petrol station: a flat canopy on four pillars lit from beneath over two islands of pumps, a booth at
 * its side with a lit window, drums and a tyre stack, and the forecourt painted in bays.
 */
const petrolStation: Archetype = {
    zone: 'street',
    label: 'Petrol station',
    weight: 1.6,
    streetPlace: 'way',
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const roofHeight = 5.2;
        const area = frame.rect([3.2, 12.8], [3.4, 9.4]);
        context.mesh.box('concrete', [area.x0, roofHeight, area.z0], [area.x1, roofHeight + 0.5, area.z1]);
        context.mesh.box('paintRed', [area.x0, roofHeight - 0.35, area.z0], [area.x1, roofHeight, area.z1], ['top']);
        for (const along of [3.6, 12.4])
            for (const across of [3.8, 9.0]) {
                const [x, z] = frame.point(along, across);
                context.mesh.box('concrete', [x - 0.25, 0, z - 0.25], [x + 0.25, roofHeight, z + 0.25]);
                context.addBoxCollider({ x0: x - 0.25, z0: z - 0.25, x1: x + 0.25, z1: z + 0.25 });
                context.placement.reserve(rectAround([x, z], 0.5));
            }
        for (const along of [5.5, 10.5]) {
            const [x, z] = frame.point(along, 6.4);
            const state = lampState(context);
            if (state === 'dead')
                context.mesh.box(
                    'screen',
                    [x - 0.8, roofHeight - 0.37, z - 0.8],
                    [x + 0.8, roofHeight - 0.35, z + 0.8],
                );
            else
                addGlow(
                    context,
                    'neonWhite',
                    { behavior: behaviorOf(state), lightPosition: [x, roofHeight - 1, z], candela: 24 },
                    (slot) =>
                        context.mesh.box(
                            slot,
                            [x - 0.8, roofHeight - 0.37, z - 0.8],
                            [x + 0.8, roofHeight - 0.35, z + 0.8],
                        ),
                );
        }
        for (const along of [5.5, 10.5]) {
            const position = frame.point(along, 6.4);
            addPlatform(context, frame.rect([along - 0.9, along + 0.9], [5.9, 6.9]), {
                height: 0.2,
                material: 'concrete',
                sideMaterial: 'curb',
            });
            addPetrolPump(context, { position, turns: frame.facingAcross(1), elevation: 0.2 });
        }
        const booth = frame.rect([13.2, 15.4], [5, 8]);
        if (context.placement.claim(booth, { borderMargin: 0.3 })) {
            const [bx0, bz0, bx1, bz1] = [booth.x0, booth.z0, booth.x1, booth.z1];
            const boothLight = frame.point(12.8, 6.5);
            context.mesh.box('paintCream', [bx0, 0, bz0], [bx1, 2.8, bz1]);
            context.mesh.box('metalDark', [bx0 - 0.1, 2.8, bz0 - 0.1], [bx1 + 0.1, 3.0, bz1 + 0.1]);
            addGlow(context, 'litWindow', { lightPosition: [boothLight[0], 1.9, boothLight[1]], candela: 6 }, (slot) =>
                context.mesh.box(
                    slot,
                    [Math.min(bx0, bx1) - 0.02, 1.2, Math.min(bz0, bz1)],
                    [Math.min(bx0, bx1), 2.3, Math.max(bz0, bz1)],
                ),
            );
            context.addBoxCollider({ x0: bx0, z0: bz0, x1: bx1, z1: bz1 });
        }
        scatterIn(context, innerRect(context, 1.8), 4, 0.6, (position) => {
            if (random.chance(0.5)) addDrum(context, { position, turns: 0 });
            else addTrafficCones(context, { position, turns: randomTurns(random) });
        });
        if (random.chance(0.5)) parkedCar(context, frame, random.pick([2.3, size - 2.3]), 1.6);
    },
};

/**
 * A pocket park between the blocks: a kerbed lawn gone to straw with bare trees in it, a gravel path, benches
 * round a monument's plinth, a lamp and a payphone at the gate.
 */
const pocketPark: Archetype = {
    zone: 'street',
    label: 'Pocket park',
    weight: 1.6,
    streetPlace: 'square',
    build: (context) => {
        const { size, random } = context;
        const lawn = rectOf(2.4, 2.4, size - 2.4, size - 2.4);
        addPlatform(context, lawn, { height: 0.18, material: 'grass', sideMaterial: 'curb' });
        context.mesh.level('gravel', rectOf(size / 2 - 0.8, 2.4, size / 2 + 0.8, size - 2.4), 0.185);
        context.mesh.level('gravel', rectOf(2.4, size / 2 - 0.8, size - 2.4, size / 2 + 0.8), 0.185);
        context.placement.reserve(rectOf(size / 2 - 1, 2.4, size / 2 + 1, size - 2.4));
        context.placement.reserve(rectOf(2.4, size / 2 - 1, size - 2.4, size / 2 + 1));
        const plinth: Vec2 = [size / 2, size / 2];
        context.mesh.cylinder('concrete', plinth, 1.1, [0.18, 0.5], { segments: 12 });
        context.addCircleCollider(plinth, 1.1, { top: 0.6 });
        const beast =
            random.chance(0.55) && placeBeast(context, plinth, randomTurns(random), { elevation: 0.5, reserved: true });
        if (!beast) {
            context.mesh.box(
                'basalt',
                [plinth[0] - 0.5, 0.5, plinth[1] - 0.5],
                [plinth[0] + 0.5, 1.5, plinth[1] + 0.5],
            );
            context.addCircleCollider(plinth, 0.6, { top: 1.6 });
        }
        for (const [dx, dz, turns] of [
            [0, -2.2, 0],
            [2.2, 0, 3],
            [0, 2.2, 2],
            [-2.2, 0, 1],
        ] as const)
            if (random.chance(0.75))
                addStreetBench(context, { position: [plinth[0] + dx, plinth[1] + dz], turns, elevation: 0.18 }, 1.6);
        for (const quadrant of [
            rectOf(3, 3, 6.4, 6.4),
            rectOf(9.6, 3, 13, 6.4),
            rectOf(3, 9.6, 6.4, 13),
            rectOf(9.6, 9.6, 13, 13),
        ])
            if (random.chance(0.75))
                scatterIn(
                    context,
                    quadrant,
                    1,
                    0.6,
                    (position) => addStreetTree(context, { position, turns: randomTurns(random), elevation: 0.18 }),
                    8,
                );
        addStreetLamp(context, { position: [size / 2 + 1.5, 1.2], turns: 0 }, { state: lampState(context) });
        if (random.chance(0.4)) addPayphone(context, { position: [1.2, size / 2 + 2.5], turns: 1 });
    },
};

/**
 * A zebra crossing with its furniture: bollards along both kerbs, crowd barriers funnelling to the stripes,
 * a signal at each end, and things left against the barriers by people who crossed and did not come back.
 */
const barrierCrossing: Archetype = {
    zone: 'street',
    label: 'Crossing with barriers',
    weight: 2,
    streetPlace: 'way',
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const curb: Vec2 = [4.4, size - 4.4];
        sidewalk(context, frame.rect([0, size], [0, curb[0]]));
        sidewalk(context, frame.rect([0, size], [curb[1], size]));
        const crossing = random.range(6.8, 9.2);
        for (let across = curb[0] + 0.4; across < curb[1] - 0.4; across += 1) {
            context.mesh.level(
                'roadPaint',
                frame.rect([crossing - 1.6, crossing + 1.6], [across, across + 0.5]),
                markingHeight,
            );
        }
        for (const [edge, facing] of [
            [curb[0], 1],
            [curb[1], -1],
        ] as const) {
            for (let along = 1; along < size - 1; along += 1.1) {
                if (Math.abs(along - crossing) < 1.9) continue;

                const position = frame.point(along, edge - facing * 0.3);
                if (random.chance(0.65) && context.placement.claim(rectAround(position, 0.3)))
                    addBollard(context, { position, turns: 0, elevation: curbHeight });
            }
            for (const side of [-1, 1]) {
                const along = crossing + side * 2.6;
                const position = frame.point(along, edge - facing * 1.6);
                if (
                    context.placement.claim(
                        frame.rect([along - 1.1, along + 1.1], [edge - facing * 1.6 - 0.2, edge - facing * 1.6 + 0.2]),
                        { borderMargin: 0.3 },
                    )
                )
                    addPedestrianBarrier(context, { position, turns: frame.facingAlong(1), elevation: curbHeight }, 2);
            }
            addTrafficSignal(context, {
                position: frame.point(crossing + 2, edge - facing * 0.5),
                turns: frame.facingAcross(facing === 1 ? -1 : 1),
                elevation: curbHeight,
            });
        }
        for (const across of [curb[0] - 2.6, curb[1] + 2.6])
            if (random.chance(0.6))
                pavementLitter(
                    context,
                    frame.point(random.range(1.5, size - 1.5), across),
                    curbHeight,
                    frame.facingAcross(across < size / 2 ? 1 : -1),
                );
        if (random.chance(0.5))
            addScooter(context, {
                position: frame.point(random.range(2, 5), 2),
                turns: randomTurns(random),
                elevation: curbHeight,
            });
        // Kept back from the stripes, so the crossing can be seen from the kerb.
        const clearOfStripes = (along: number) => Math.abs(along - crossing) < 4.6;
        parkingLane(context, frame, curb[0] + 1.2, 1, { odds: 0.6, skip: clearOfStripes });
        parkingLane(context, frame, curb[1] - 1.2, -1, { odds: 0.6, skip: clearOfStripes });
    },
};

/**
 * A bus station: a long canopy on posts down one side with benches under it, glyph poles and timetables at
 * each bay, the bays lined in yellow, and the buses long gone.
 */
const busStation: Archetype = {
    zone: 'street',
    label: 'Bus station',
    weight: 1.6,
    streetPlace: 'way',
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const near = random.chance(0.5);
        const edge = near ? 0 : size;
        const sign: 1 | -1 = near ? 1 : -1;
        addPlatform(context, frame.rect([0, size], near ? [0, 4.4] : [size - 4.4, size]), {
            height: curbHeight,
            material: 'concrete',
            sideMaterial: 'curb',
        });
        const roof = frame.rect([1.2, size - 1.2], near ? [0.2, 3.2] : [size - 3.2, size - 0.2]);
        context.mesh.box('metalPaint', [roof.x0, 3.1, roof.z0], [roof.x1, 3.25, roof.z1]);
        context.mesh.box('glass', [roof.x0 + 0.1, 3.25, roof.z0 + 0.1], [roof.x1 - 0.1, 3.28, roof.z1 - 0.1]);
        for (let along = 1.4; along < size - 1.2; along += 3.4) {
            const [x, z] = frame.point(along, edge + sign * 3.0);
            context.mesh.tube('metalDark', [x, curbHeight, z], [x, 3.1, z], 0.06, 8);
            context.addCircleCollider([x, z], 0.1);
            addGlyphSign(context, {
                position: frame.point(along + 1.1, edge + sign * 3.7),
                turns: frame.facingAcross(sign),
                elevation: curbHeight,
            });
            addStreetBench(
                context,
                {
                    position: frame.point(along + 1.7, edge + sign * 1.6),
                    turns: frame.facingAcross(-sign as 1 | -1),
                    elevation: curbHeight,
                },
                1.8,
            );
            context.mesh.level(
                'paintYellow',
                frame.rect(
                    [along - 0.05, along + 0.05],
                    [edge + sign * 4.6 - 0.6, edge + sign * 7.6 + 0.6].sort((a, b) => a - b) as Vec2,
                ),
                markingHeight,
            );
        }
        for (let light = 0; light < 2; light++) {
            const [x, z] = frame.point(4.5 + light * 7, edge + sign * 2);
            addGlow(
                context,
                'neonWhite',
                {
                    behavior: behaviorOf(lampState(context) === 'dead' ? 'lit' : (lampState(context) as 'lit')),
                    lightPosition: [x, 2.9, z],
                    candela: 10,
                },
                (slot) => context.mesh.box(slot, [x - 0.6, 3.04, z - 0.08], [x + 0.6, 3.1, z + 0.08]),
            );
        }
        if (random.chance(0.6))
            addKiosk(context, {
                position: frame.point(random.range(3, 13), edge + sign * 1.0),
                turns: frame.facingAcross(sign),
                elevation: curbHeight,
            });
        if (random.chance(0.5))
            addPayphone(context, {
                position: frame.point(random.range(2, 14), edge + sign * 0.6),
                turns: frame.facingAcross(sign),
                elevation: curbHeight,
            });
        for (let attempt = 0; attempt < 2; attempt++)
            if (random.chance(0.4)) parkedCar(context, frame, random.pick([3, 8, 13]), near ? size - 1.8 : 1.8);
    },
};

export const streetArchetypes = {
    boulevard,
    crossroads,
    overpass,
    deckAccess,
    roundabout,
    marketSquare,
    tramStop,
    petrolStation,
    pocketPark,
    barrierCrossing,
    busStation,
    square,
} satisfies Record<string, Archetype>;
