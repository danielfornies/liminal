import type { ChunkContext } from '../../construction/ChunkContext';
import { edgeAxis } from '../../construction/edgeFrame';
import { addDeckBlock, deckBlockPassage, deckBlockSides } from '../../construction/elements/decks';
import { addBulb, addGlow, behaviorOf, type FixtureState } from '../../construction/elements/lighting';
import { addEdgeGuard, addSlab } from '../../construction/elements/organic';
import { addPlatform } from '../../construction/elements/platforms';
import { addFlight } from '../../construction/elements/stairs';
import {
    addBollard,
    addCafeChair,
    addCafeTable,
    addHydrant,
    addStreetBench,
    addStreetBin,
    addStreetLamp,
    addTrafficSignal,
} from '../../construction/props/cityProps';
import { addWires } from '../../construction/props/outdoorProps';
import { addStatue } from '../../construction/props/sculptureProps';
import {
    addBicycle,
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
import type { PropPlacement, QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import { wingRandom } from '../moods';
import { facingAlong } from '../seating';
import { stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { alikeInWing, carIdeaOf, claimAlongSide, parkCar, placeBeast, randomSolidSide } from './cityRecipes';
import {
    type AxisFrame,
    axisFrame,
    fixtureState,
    isSolidAt,
    nudged,
    preferredAxis,
    randomTurns,
    turnsToward,
    twinsIn,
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
    if (!context.placement.claim(footprint, { ignoreOpenEdges: true })) return;

    const turns = frame.facingAlong(heading ?? (context.random.chance(0.5) ? 1 : -1));
    // Left a little off the curb, and not quite in line with the road.
    const placement = nudged(context.random, { position: frame.point(along, across), turns }, 0.04, 0.12);
    parkCar(context, placement);
};

/**
 * The car parked along the kerb at `across`, as the traffic runs on that side of the street, and none where `skip`
 * says so. Where every car of the stretch is under a dust sheet they stand nose to tail, with a way
 * through between them only where the street is open to the side.
 */
const parkingLane = (
    context: ChunkContext,
    frame: AxisFrame,
    across: number,
    heading: 1 | -1,
    options: { odds?: number; skip?: (along: number) => boolean } = {},
): void => {
    const { random } = context;
    const odds = { usual: options.odds ?? 0.78, sameCar: 0.9, deserted: 0.1, shrouded: 1 }[carIdeaOf(context)];
    const open = frame.acrossSides.some((side) => context.info.edges[side].shape.kind === 'open');
    const line = open ? [2.7, 13.3] : [2.7, 8, 13.3];
    for (const along of carIdeaOf(context) === 'shrouded' ? line : [8]) {
        if (!random.chance(odds) || options.skip?.(along)) continue;

        // Now and then one parked the wrong way round, by someone who came from the other end.
        const nose = random.chance(0.1) ? (heading === 1 ? -1 : 1) : heading;
        parkedCar(context, frame, along + random.range(-0.15, 0.15), across, nose);
    }
};

type StreetThing = {
    add: (context: ChunkContext, placement: PropPlacement) => void;
    /** Whether it stands along the kerb rather than facing the road. */
    lengthwise?: true;
};

/** What a stretch of streets has all the way along its kerbs. */
const streetThings = {
    trees: { add: addStreetTree },
    benches: { add: (context, placement) => addStreetBench(context, placement, 1.8) },
    telephones: { add: (context, placement) => addPayphone(context, placement, { hollow: true }) },
    bicycles: { add: addBicycle, lengthwise: true },
    scooters: { add: addScooter },
    hydrants: { add: addHydrant },
} as const satisfies Record<string, StreetThing>;

/** The one thing a stretch of streets has along its kerbs, the same in every street of it, or nothing but its lamps. */
const streetThingOf = ({ info }: ChunkContext): StreetThing | undefined => {
    const idea = wingRandom(info, 'streetThing').weighted({
        trees: 3,
        benches: 1.5,
        telephones: 1.5,
        bicycles: 1.5,
        scooters: 1,
        hydrants: 0.8,
        lamps: 1.5,
    });
    return idea === 'lamps' ? undefined : streetThings[idea];
};

/**
 * One of what the stretch has along its kerbs, facing `facing`, exactly like every other of them. A pavement takes
 * the whole of its own floor, so what stands on it is put there before the pavement is laid.
 */
const streetThingAt = (context: ChunkContext, position: Vec2, facing: QuarterTurns, elevation = curbHeight): void => {
    const thing = streetThingOf(context);
    if (!thing || !context.placement.claim(rectAround(position, 0.55), { ignoreOpenEdges: true })) return;

    const turns = thing.lengthwise ? (((facing + 1) % 4) as QuarterTurns) : facing;
    alikeInWing(context, 'streetThing', () => thing.add(context, { position, turns, elevation }));
};

/**
 * The stretch's one thing every eight metres along a kerb, clear of the lamps, in step with the chunks either side and
 * staggered with the kerb across the road.
 */
const kerbRow = (context: ChunkContext, frame: AxisFrame, across: number, facing: 1 | -1): void => {
    for (const along of facing === 1 ? [2, 10] : [6, 14])
        streetThingAt(context, frame.point(along, across), frame.facingAcross(facing));
    if (streetThingOf(context)) context.addSight([context.size / 2, context.size / 2], 4);
};

/** The stretch's one thing on each of the four corners of a crossing. */
const cornerThings = (context: ChunkContext): void => {
    const { size } = context;
    for (const x of [1.5, size - 1.5])
        for (const z of [1.5, size - 1.5]) streetThingAt(context, [x, z], turnsToward([0, size / 2 - z]));
};

const crossroads: Archetype = {
    zone: 'street',
    label: 'Crossroads',
    weight: 2,
    streetPlace: 'crossing',
    build: (context) => {
        const { size, random } = context;
        cornerThings(context);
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
        // Signals on two opposite corners, lamps on the other two.
        const signals = random.integer(0, 1);
        corners.forEach(({ position, reach }, index) => {
            const placement = {
                position,
                turns: reach[0] ? (reach[0] > 0 ? 1 : 3) : reach[1] > 0 ? 0 : 2,
                elevation: curbHeight,
            } as const;
            context.placement.claim(rectAround(position, 0.3));
            if ((index === 0 || index === 3) === (signals === 0))
                alikeInWing(context, 'signal', () => addTrafficSignal(context, placement));
            else addStreetLamp(context, placement, { state: lampState(context) });
        });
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
        kerbRow(context, frame, curb[0] - 0.7, 1);
        kerbRow(context, frame, curb[1] + 0.7, -1);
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
        const [shelterSide, shelterAcross, facing] = random.chance(0.5)
            ? ([frame.acrossSides[0], 1.6, 1] as const)
            : ([frame.acrossSides[1], size - 1.6, -1] as const);
        if (random.chance(0.6) && isSolidAt(context, shelterSide, 8, 2.4))
            busShelter(context, frame, 8, shelterAcross, facing);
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
        streetThingAt(context, frame.point(8, far(1.2)), frame.facingAcross(side === 'n' || side === 'w' ? -1 : 1), 0);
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
        cornerThings(context);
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
            if (context.placement.claim(rectAround(position, 0.15))) addBollard(context, { position, turns: 0 });
        }
    },
};

/**
 * A market square: rows of stalls, every one of them alike down to what is left on its trestles, a drained fountain
 * between them or a third row, and a lamp over each end. No one is selling.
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
        const alike = twinsIn(context);
        for (const across of rows) {
            for (let along = 2.8; along < size - 2.4; along += 3.6) {
                const side: 1 | -1 = across < size / 2 ? 1 : -1;
                const position = frame.point(along, across);
                if (
                    !context.placement.claim(frame.rect([along - 1.5, along + 1.5], [across - 0.85, across + 0.85]), {
                        borderMargin: 0.4,
                    })
                )
                    continue;

                const turns = frame.facingAcross(across === rows[1] && rows.length === 3 ? 1 : side);
                alike(() => addMarketStall(context, { position, turns }));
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
        if (rows.length === 2) addDryFountain(context, { position: [size / 2, size / 2], turns: 0 }, 1.5);
        context.addSight([size / 2, size / 2], 3);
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

/** What stands in the middle of a square: a statue high on its plinth, a dry fountain, a column, a
 * kiosk, or nothing. */
const squareCentrepiece = (context: ChunkContext, centre: Vec2): boolean => {
    const { random, mesh } = context;
    const piece = random.weighted({ statue: 2, fountain: 1.5, column: 1, kiosk: 0.8, none: 1.2 });
    if (piece === 'none' || !context.placement.claim(rectAround(centre, 2.5))) return false;

    if (piece === 'fountain') {
        addDryFountain(context, { position: centre, turns: 0 }, random.range(2, 2.4));
        return true;
    }
    if (piece === 'kiosk') {
        addKiosk(context, { position: centre, turns: randomTurns(random) });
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
        const trees = random.pick([4, 8]);
        const alike = twinsIn(context);
        for (let index = 0; index < trees; index++) {
            const angle = ((index + 0.5) / trees) * Math.PI * 2;
            const position: Vec2 = [centre[0] + Math.cos(angle) * 5.2, centre[1] + Math.sin(angle) * 5.2];
            if (context.placement.claim(rectAround(position, 0.6)))
                alike(() => addStreetTree(context, { position, turns: 0 }));
        }
        for (const [dx, dz] of [
            [0, -3.7],
            [3.7, 0],
            [0, 3.7],
            [-3.7, 0],
        ] as const) {
            const position: Vec2 = [centre[0] + dx, centre[1] + dz];
            const turns = turnsToward([-dx, -dz]);
            if (held && context.placement.claim(rectAround(position, 0.95)))
                alike(() => addStreetBench(context, { position, turns }, 1.8));
        }
        const terrace = randomSolidSide(context);
        if (terrace) for (const along of [3.2, 8, 12.8]) alike(() => cafeTerrace(context, terrace, along));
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
        context.addSight(centre, 1.5);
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
        kerbRow(context, frame, 1.9, 1);
        kerbRow(context, frame, size - 1.9, -1);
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
    },
};

/**
 * A petrol station: a flat canopy on four pillars lit from beneath over two islands of pumps, a booth at
 * its side with a lit window, and one car drawn up at a pump.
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
        // The one car, drawn up at a pump as if someone had gone in to pay.
        parkedCar(context, frame, 6.6, 4.7, 1);
        context.addSight([size / 2, size / 2], 4);
    },
};

/**
 * A pocket park between the blocks: a kerbed lawn gone to straw, a bare tree in each quarter of it, gravel paths
 * across, a bench on each side of a monument's plinth, and a lamp at the gate.
 */
const pocketPark: Archetype = {
    zone: 'street',
    label: 'Pocket park',
    weight: 1.6,
    streetPlace: 'square',
    build: (context) => {
        const { size, random } = context;
        const lawn = rectOf(2.4, 2.4, size - 2.4, size - 2.4);
        const alike = twinsIn(context);
        for (const x of [4.7, size - 4.7])
            for (const z of [4.7, size - 4.7])
                if (context.placement.claim(rectAround([x, z], 0.6)))
                    alike(() => addStreetTree(context, { position: [x, z], turns: 0, elevation: 0.18 }));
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
            alike(() =>
                addStreetBench(context, { position: [plinth[0] + dx, plinth[1] + dz], turns, elevation: 0.18 }, 1.6),
            );
        addStreetLamp(context, { position: [size / 2 + 1.5, 1.2], turns: 0 }, { state: lampState(context) });
        context.addSight(plinth, 1.2);
    },
};

/**
 * A zebra crossing with its furniture: bollards along both kerbs beside it, crowd barriers funnelling to the stripes,
 * and a signal at each end.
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
        const crossing = random.range(6.8, 9.2);
        const alike = twinsIn(context);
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
            for (const reach of [2.2, 3.4, 4.6])
                for (const along of [crossing - reach, crossing + reach]) {
                    const position = frame.point(along, edge - facing * 0.3);
                    if (context.placement.claim(rectAround(position, 0.3)))
                        alike(() => addBollard(context, { position, turns: 0, elevation: curbHeight }));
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
        sidewalk(context, frame.rect([0, size], [0, curb[0]]));
        sidewalk(context, frame.rect([0, size], [curb[1], size]));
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
        for (const along of [4.5, 11.5]) {
            const [x, z] = frame.point(along, edge + sign * 2);
            const state = random.chance(0.2) ? 'flickering' : 'lit';
            addGlow(
                context,
                'neonWhite',
                { behavior: behaviorOf(state), lightPosition: [x, 2.9, z], candela: 10 },
                (slot) => context.mesh.box(slot, [x - 0.6, 3.04, z - 0.08], [x + 0.6, 3.1, z + 0.08]),
            );
        }
        context.addSight(frame.point(size / 2, edge + sign * 1.6), 3);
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
