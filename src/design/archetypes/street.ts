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
    addCrateStack,
    addDumpster,
    addStreetLamp,
    addTrafficCones,
    addTrafficSignal,
    addTrashBags,
    addWheelieBin,
} from '../../construction/props/cityProps';
import { addBench } from '../../construction/props/spaProps';
import { rectAround, rectOf } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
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

/** Something left on the pavement at `position`: a bin, bags, crates, cones or a skip, any way round. */
const pavementLitter = (context: ChunkContext, position: Vec2, elevation = 0): void => {
    const { random } = context;
    if (!context.placement.claim(rectAround(position, 1.0))) return;

    const placement = {
        position,
        turns: randomTurns(random),
        pose: { yaw: random.range(-0.4, 0.4) },
        ...(elevation ? { elevation } : {}),
    };
    const kind = random.weighted({ bin: 3, bags: 3, crates: 2, cones: 2, skip: 1 });
    if (kind === 'bin') addWheelieBin(context, placement);
    else if (kind === 'bags') addTrashBags(context, placement);
    else if (kind === 'crates') addCrateStack(context, placement);
    else if (kind === 'cones') addTrafficCones(context, placement);
    else if (elevation === 0) addDumpster(context, placement);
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
            if (index === signal) addTrafficSignal(context, placement);
            else if (random.chance(0.75)) addStreetLamp(context, placement, { state: lampState(context) });
        });
        const frame = axisFrame(preferredAxis(context));
        if (random.chance(0.6)) parkedCar(context, frame, random.pick([2.3, size - 2.3]), block + 1.2);
        if (random.chance(0.5))
            pavementLitter(context, [random.range(1.2, block - 1), random.range(1.2, block - 1)], curbHeight);
        if (random.chance(0.35))
            pavementLitter(context, [random.range(5.5, size - 5.5), random.range(5.5, size - 5.5)]);
        facades(context);
    },
};

/** A bus shelter on the sidewalk, its open side towards +z: glass back, a roof, a bench and a lit advert. */
const busShelter = (context: ChunkContext, frame: AxisFrame, along: number, across: number, facing: 1 | -1): void => {
    context.withFrame(
        { position: frame.point(along, across), turns: frame.facingAcross(facing), elevation: curbHeight },
        () => {
            const { mesh } = context;
            mesh.box('glass', [-1.6, 0.12, -0.615], [1.6, 2.26, -0.585]);
            for (const y of [0.1, 1.2, 2.26]) mesh.box('metalDark', [-1.6, y - 0.02, -0.63], [1.6, y + 0.02, -0.57]);
            mesh.roundedBox('metalDark', [-1.75, 2.32, -0.8], [1.75, 2.44, 0.7], 0.03);
            mesh.box('glass', [-1.7, 2.3, -0.75], [1.7, 2.32, 0.65], ['top']);
            for (const x of [-1.6, 0, 1.6]) {
                mesh.roundedBox('metalDark', [x - 0.04, 0, -0.64], [x + 0.04, 2.32, -0.56], 0.015);
                mesh.box('metalDark', [x - 0.09, 0, -0.69], [x + 0.09, 0.015, -0.51]);
            }
            mesh.box('plasticYellow', [-1.45, 1.9, -0.57], [-0.9, 2.1, -0.56], ['n']);
            addGlow(context, 'neonWhite', { behavior: steadyLight, lightPosition: [1.9, 1.3, 0], candela: 3 }, (slot) =>
                mesh.box(slot, [1.62, 0.4, -0.5], [1.68, 2.1, 0.5]),
            );
            context.addBoxCollider({ x0: -1.6, z0: -0.64, x1: 1.6, z1: -0.56 });
            context.addBoxCollider({ x0: 1.56, z0: -0.6, x1: 1.72, z1: 0.55 });
        },
    );
    addBench(
        context,
        {
            position: frame.point(along - 0.3, across - facing * 0.25),
            turns: frame.facingAcross(facing),
            elevation: curbHeight,
        },
        2,
    );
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
        for (let attempt = 0; attempt < 3; attempt++) {
            if (!random.chance(0.45)) continue;

            const onNear = random.chance(0.5);
            const across = onNear ? random.range(0.9, curb[0] - 1.3) : random.range(curb[1] + 1.3, size - 0.9);
            pavementLitter(context, frame.point(random.range(1, size - 1), across), curbHeight);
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
    const railing = { style: 'railing', material: 'metalPaint', height: 1.1 } as const;
    addFlight(context, {
        start: frame.point(deck0 - 8.4, lanes[0]),
        heading,
        width,
        from: curbHeight,
        to: deckHeight,
        material: 'concrete',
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
        material: 'concrete',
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
        if (random.chance(0.6)) pavementLitter(context, frame.point(random.range(1, size - 1), 1.6), curbHeight);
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
        addDeckBlock(context, {
            side,
            passage: deckBlockPassage(context, side),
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
        if (random.chance(0.4)) pavementLitter(context, frame.point(random.range(2, 14), far(2.2)));
    },
};

export const streetArchetypes = { boulevard, crossroads, overpass, deckAccess } satisfies Record<string, Archetype>;
