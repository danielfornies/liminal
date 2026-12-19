import type { ChunkContext } from '../../construction/ChunkContext';
import { edgeAxis } from '../../construction/edgeFrame';
import { addDeckBlock, deckBlockPassage, deckBlockSides } from '../../construction/elements/decks';
import type { FixtureState } from '../../construction/elements/lighting';
import { addBareBulb, addGlow } from '../../construction/elements/lighting';
import { addEdgeGuard, addSlab } from '../../construction/elements/organic';
import { addPlatform } from '../../construction/elements/platforms';
import { addFlight } from '../../construction/elements/stairs';
import { addParkedCar } from '../../construction/props/car';
import {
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
import { rectAround, rectOf } from '../../shared/rect';
import type { QuarterTurns, Rect, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { facingAlong } from '../seating';
import { stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import {
    type AxisFrame,
    axisFrame,
    facadeWindows,
    fixtureState,
    isSolidAt,
    nudged,
    preferredAxis,
    randomTurns,
    solidSides,
    turnsToward,
} from './recipes';

const curbHeight = 0.15;
const markingHeight = 0.004;

const sidewalk = (context: ChunkContext, rect: Rect): void =>
    addPlatform(context, rect, { height: curbHeight, material: 'concrete', sideMaterial: 'curb' });

const lampState = (context: ChunkContext): FixtureState =>
    fixtureState(context.random, { flickering: 0.2, dead: 0.15 });

/** Zebra stripes 0.5 m wide every metre along `along`, each spanning `across`. */
const zebra = (context: ChunkContext, frame: AxisFrame, along: Vec2, across: Vec2): void => {
    for (let start = along[0] + 0.25; start + 0.5 < along[1]; start += 1) {
        context.mesh.level('roadPaint', frame.rect([start, start + 0.5], across), markingHeight);
    }
};

/** Lit and dark windows up every solid façade. */
const facades = (context: ChunkContext): void => {
    for (const side of solidSides(context)) facadeWindows(context, side, { lit: 0.12 });
};

/** A car parked against the curb along `frame` at `across`, if the road is free there. */
const parkedCar = (context: ChunkContext, frame: AxisFrame, along: number, across: number): void => {
    const footprint = frame.rect([along - 2.3, along + 2.3], [across - 1.05, across + 1.05]);
    if (!context.placement.claim(footprint)) return;

    const turns = frame.facingAlong(context.random.chance(0.5) ? 1 : -1);
    // Left a little off the curb, and not quite in line with the road.
    const placement = nudged(context.random, { position: frame.point(along, across), turns }, 0.04, 0.12);
    addParkedCar(context, placement, context.random);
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
        ...(roadway ? {} : { bench: 2.5, hydrant: 1.2, news: 1.2, streetBin: 1.8, cafe: 1 }),
    });
    const square = {
        position,
        turns: facing ?? randomTurns(random),
        pose: { yaw: random.range(-0.12, 0.12) },
        ...(elevation ? { elevation } : {}),
    };
    if (kind === 'bin') addWheelieBin(context, placement);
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
            sidewalk(context, rectOf(x, z, x + block, z + block));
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
        const corners: { position: Vec2; reach: Vec2 }[] = [
            { position: [block - 0.5, block - 0.5], reach: [1, 0] },
            { position: [far + 0.5, block - 0.5], reach: [0, 1] },
            { position: [block - 0.5, far + 0.5], reach: [0, -1] },
            { position: [far + 0.5, far + 0.5], reach: [-1, 0] },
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
        facades(context);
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
        { position: frame.point(along, across), turns: frame.facingAcross(facing), elevation: curbHeight },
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
        for (const along of [3, 8, 13]) {
            if (random.chance(0.35)) parkedCar(context, frame, along, curb[0] + 1.2);
            if (random.chance(0.35)) parkedCar(context, frame, along, curb[1] - 1.2);
        }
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
        facades(context);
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
        addBareBulb(context, [x, deckHeight - 0.75, z], {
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
        for (const along of [3, 8]) {
            if (random.chance(0.4)) parkedCar(context, frame, along, curb[1] - 1.2);
        }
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
        facades(context);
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
        if (random.chance(0.6)) parkedCar(context, frame, random.range(4, 12), far(3.4));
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

export const streetArchetypes = { boulevard, crossroads, overpass, deckAccess } satisfies Record<string, Archetype>;
