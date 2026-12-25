import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFacePoint } from '../../construction/edgeFrame';
import { addDescendingShaft } from '../../construction/elements/descent';
import { alongToFaceX, drawInWallFrame } from '../../construction/elements/facadeSite';
import { addFall, addWaterSheet } from '../../construction/elements/fallingWater';
import { addRailing } from '../../construction/elements/fittings';
import { addBulb, addGlow, behaviorOf, type FixtureState } from '../../construction/elements/lighting';
import { addLightCone } from '../../construction/elements/lightVolumes';
import { addPathGuard } from '../../construction/elements/organic';
import { addPool, type PoolFinish } from '../../construction/elements/pool';
import { addWellStair, wellStairEntry } from '../../construction/elements/stairs';
import { addPlainChair } from '../../construction/elements/surreal';
import { addCrateStack, addWheelieBin } from '../../construction/props/cityProps';
import { addGrating, addPumpUnit, addValveWheel, addWorkLamp } from '../../construction/props/sprawlProps';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { wingRandom } from '../moods';
import { stairLookFor, stairOf } from '../stairLooks';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { alikeInWing, pointOnSide } from './cityRecipes';
import { roofWithBarrel } from './grandKit';
import { type AxisFrame, axisFrame, fixtureState, isSolidAt, preferredAxis } from './recipes';
import { addGreatMouth, addRoundMouth, chandelierHall, greatMouth } from './sewerVaults';

const finish: Partial<PoolFinish> = {
    coping: 'sewerConcrete',
    tile: 'sewerSlime',
    water: 'sewerWater',
    lane: 'sewerConcrete',
};

/**
 * A string of work lamps all down one wall, `spacing` apart and at one height as whoever hung them hung them, some of them dead
 * since and at least one never. Each live one hazes the air under it.
 */
const lampLine = (context: ChunkContext, side: Side, spacing: number, height: number): void => {
    const { random, size } = context;
    const count = Math.floor((size - 2) / spacing);
    const first = (size - (count - 1) * spacing) / 2;
    const spots = Array.from({ length: count }, (_, index) => first + index * spacing).filter((along) =>
        isSolidAt(context, side, along, 0.6),
    );
    const kept = random.integer(0, Math.max(0, spots.length - 1));
    for (const [index, along] of spots.entries()) {
        const drawn = fixtureState(random, { flickering: 0.15, dead: 0.35 });
        const state: FixtureState = index === kept ? 'lit' : drawn;
        addWorkLamp(context, side, along, height, state);
        if (state === 'dead') continue;

        const [x, , z] = wallFacePoint(side, along, height, 0.35);
        addLightCone(context, [x, height - 0.1, z], 1.3, {
            material: 'lampCone',
            behavior: behaviorOf(state),
            candela: 3,
        });
    }
};

/** Bare bulbs on long flexes down the middle of a tunnel, at `spots`, a few dead, their light going up into the brick. */
const hangBulbs = (context: ChunkContext, spots: readonly Vec2[], height: number): void => {
    const { random, ceilingHeight } = context;
    const kept = random.integer(0, spots.length - 1);
    for (const [index, [x, z]] of spots.entries()) {
        const drawn = fixtureState(random, { flickering: 0.15, dead: 0.3 });
        context.mesh.tube('rubber', [x, height + 0.06, z], [x, ceilingHeight - 0.1, z], 0.008, 4);
        addBulb(context, [x, height, z], {
            material: 'sewerLamp',
            candela: 16,
            state: index === kept ? 'lit' : drawn,
        });
    }
};

/** The wall with room for something `half` metres either side of its middle, and where along it: the nearer the middle the better. */
const roomOnWall = (context: ChunkContext, half: number): { side: Side; along: number } | undefined => {
    const middle = context.size / 2;
    for (const offset of [0, -1.2, 1.2, -2.4, 2.4, -3.4, 3.4]) {
        const side = context.random.shuffle([...sides]).find((each) => isSolidAt(context, each, middle + offset, half));
        if (side) return { side, along: middle + offset };
    }
    return undefined;
};

/** A street grating in the roof: a pale square of the city's glow with iron bars across it. */
const addRoofGrate = (context: ChunkContext, rect: Rect): void => {
    const { mesh, ceilingHeight } = context;
    const top = ceilingHeight - 0.03;
    mesh.level('streetGlow', rect, top, 'down');
    const columns = Math.max(2, Math.round((rect.x1 - rect.x0) / 0.3));
    for (let bar = 0; bar <= columns; bar++) {
        const x = rect.x0 + ((rect.x1 - rect.x0) * bar) / columns;
        mesh.box('metalDark', [x - 0.015, top - 0.06, rect.z0], [x + 0.015, top, rect.z1], ['top']);
    }
    for (const z of [rect.z0, (rect.z0 + rect.z1) / 2, rect.z1])
        mesh.box('metalDark', [rect.x0, top - 0.08, z - 0.025], [rect.x1, top, z + 0.025], ['top']);
};

/**
 * Light from the street above falling through a roof grating on to `landing`: a slanted pale beam, since the
 * sun leans one way, from a grate set back by as much as it leans.
 */
const addStreetLeak = (
    context: ChunkContext,
    landing: Vec2,
    half: Vec2,
    material: 'streetBeam' | 'cisternBeam',
): void => {
    const { ceilingHeight } = context;
    const lean: Vec2 = [0.306 * ceilingHeight, 0.435 * ceilingHeight];
    const center: Vec2 = [landing[0] + lean[0], landing[1] + lean[1]];
    const rect = rectAround(center, half[0], half[1]);
    if (rect.x1 > context.size - 0.4 || rect.z1 > context.size - 0.4 || rect.x0 < 0.4 || rect.z0 < 0.4) return;

    addRoofGrate(context, rect);
    context.addBeam(rect, ceilingHeight, material, { spacing: 0.5, barHeight: ceilingHeight });
};

/** An outflow pipe stub coming out of the roof, its mouth over the water, a sheet of sewage falling from it. */
const addOutfall = (context: ChunkContext, position: Vec2, mouthHeight: number): void => {
    const { mesh, ceilingHeight } = context;
    const [x, z] = position;
    mesh.cylinder('metalRust', [x, z], 0.3, [mouthHeight, ceilingHeight], { segments: 12 });
    mesh.cylinder('sewerSlime', [x, z], 0.33, [mouthHeight - 0.08, mouthHeight + 0.05], { segments: 12 });
    mesh.cylinder('concrete', [x, z], 0.45, [ceilingHeight - 0.16, ceilingHeight], { segments: 12 });
    addFall(context, [x, mouthHeight, z], 0.22);
};

/** A grated footbridge across a channel along `frame`, `across` the water, with a rail down each side. */
const addFootbridge = (context: ChunkContext, frame: AxisFrame, along: number, across: Vec2): void => {
    const deck = frame.rect([along - 0.8, along + 0.8], across);
    context.addFloorRegion(deck, 0);
    addGrating(context, deck, 0, 0.1);
    for (const side of [along - 0.72, along + 0.72])
        context.mesh.box(
            'metalDark',
            ...(frame.axis === 'x'
                ? ([
                      [side - 0.05, -0.4, across[0]],
                      [side + 0.05, -0.1, across[1]],
                  ] as [Vec3, Vec3])
                : ([
                      [across[0], -0.4, side - 0.05],
                      [across[1], -0.1, side + 0.05],
                  ] as [Vec3, Vec3])),
        );
    for (const side of [along - 0.8, along + 0.8])
        addRailing(context, frame.point(side, across[0]), frame.point(side, across[1]), 0, {
            material: 'metalRust',
            height: 1,
            postSpacing: 1.4,
        });
    context.placement.reserve(deck);
};

/** The along-positions where bridges must cross a channel: opposite each doorway in the sides it runs between. */
const bridgeSpots = (context: ChunkContext, frame: AxisFrame, reach: Vec2): number[] => {
    const { random } = context;
    const spots: number[] = [];
    for (const side of frame.acrossSides) {
        const span = openSpanOf(context.info.edges[side].shape);
        if (!span) continue;

        const middle = Math.min(reach[1] - 1.2, Math.max(reach[0] + 1.2, (span[0] + span[1]) / 2));
        if (spots.every((spot) => Math.abs(spot - middle) > 2.2)) spots.push(middle);
    }
    if (!spots.length) spots.push(random.range(reach[0] + 1.5, reach[1] - 1.5));
    return spots;
};

/** What stands along a sewer's walkway, `fromWater` from its edge, or from the wall behind it. */
const walkwayThings = {
    chairs: { fromWater: 0.5, spacing: 1.5, half: 0.3, place: (context, at) => addPlainChair(context, at) },
    bins: {
        fromWall: 0.4,
        spacing: 1.1,
        half: 0.38,
        place: (context, at) => addWheelieBin(context, at, { standing: true }),
    },
    crates: { fromWall: 0.4, spacing: 1.7, half: 0.45, place: addCrateStack },
} satisfies Record<
    string,
    ({ fromWater: number } | { fromWall: number }) & {
        spacing: number;
        half: number;
        place: (context: ChunkContext, placement: PropPlacement) => void;
    }
>;

/**
 * What the walkways of a stretch of sewer hold, which is mostly nothing: a row of the same chair drawn up to the
 * water and facing it, the same bin again and again along the wall, or crates left there for a boat. It runs down
 * one of the `lanes` only, so the other stays bare.
 */
const lineWalkway = (context: ChunkContext, frame: AxisFrame, lanes: Vec2[]): void => {
    const { random, size } = context;
    const kind = wingRandom(context.info, 'walkway').weighted({ nothing: 5, chairs: 1.2, bins: 1, crates: 0.7 });
    if (kind === 'nothing') return;

    const thing = walkwayThings[kind];
    const [low, high] = random.pick(lanes);
    const waterIsHigher = low < size / 2;
    const [wall, water] = waterIsHigher ? [low, high] : [high, low];
    const outward = waterIsHigher ? 1 : -1;
    const across = 'fromWater' in thing ? water - outward * thing.fromWater : wall + outward * thing.fromWall;
    for (let along = 2; along <= size - 2; along += thing.spacing) {
        const position = frame.point(along, across);
        if (!context.placement.claim(rectAround(position, thing.half))) continue;

        const placement = { position, turns: frame.facingAcross(outward) };
        alikeInWing(context, kind, () => thing.place(context, placement));
    }
};

/** The water down the middle of a channel room and the footbridges over it: its axis, banks and reach. */
type Channel = { frame: AxisFrame; across: Vec2; reach: Vec2; lanes: Vec2[] };

/** How a channel is laid: how deep, whether it is a cunette, and the wall it runs to, if it runs to something. */
type ChannelOptions = { depth: number; cunette?: boolean; to?: { side: Side; along: number } };

/**
 * Lays a channel of sewage down the room's long axis, or to the wall at `to`, between two walkways, bridged where doorways
 * face. A `cunette` is the narrow U of a real sewer's invert, a metre across and left without a coping, the
 * benching either side running down into it.
 */
const layChannel = (context: ChunkContext, { depth, cunette = false, to }: ChannelOptions): Channel => {
    const { random, size } = context;
    const frame = axisFrame(to ? (to.side === 'w' || to.side === 'e' ? 'x' : 'z') : preferredAxis(context));
    const middle = to?.along ?? size / 2 + random.range(-1.2, 1.2);
    const half = cunette ? random.range(0.5, 0.62) : random.range(1.5, 1.9);
    const across: Vec2 = [middle - half, middle + half];
    // Water runs on to the end walls, but stops short of a doorway there so no one steps off into it.
    const ends = [frame.startSide, frame.endSide].map((side) => {
        const span = openSpanOf(context.info.edges[side].shape);
        return span && span[0] < across[1] + 0.6 && span[1] > across[0] - 0.6 ? 2.8 : 0.6;
    });
    const reach: Vec2 = [ends[0], size - ends[1]];
    addPool(context, frame.rect(reach, across), {
        depth,
        copingWidth: cunette ? 0.05 : 0.3,
        finish,
        underwaterLights: false,
    });
    const lanes: Vec2[] = [
        [0.5, across[0] - 0.6],
        [across[1] + 0.6, size - 0.5],
    ];
    for (const spot of bridgeSpots(context, frame, reach))
        addFootbridge(context, frame, spot, [across[0] - 0.45, across[1] + 0.45]);
    return { frame, across, reach, lanes };
};

/**
 * The old brick tunnel under the streets: one barrel of brick from wall to wall, a metre of murky water down its middle between
 * two broad walkways, grated footbridges over it, and a string of work lamps down one side, a few of them dead.
 */
const sewerChannel: Archetype = {
    zone: 'sewer',
    label: 'Channel tunnel',
    weight: 2.4,
    takesStairs: false,
    build: (context) => {
        const { size } = context;
        const { frame, lanes } = layChannel(context, { depth: 1.4, cunette: true });
        roofWithBarrel(context, frame);
        hangBulbs(
            context,
            [2, 6, 10, 14].map((along) => frame.point(along, size / 2)),
            4.6,
        );
        lineWalkway(context, frame, lanes);
    },
};

/** A rail round `rect`, `margin` out from it, running unbroken. */
const railAround = (context: ChunkContext, rect: Rect): void => {
    const corners: Vec2[] = [
        [rect.x0, rect.z0],
        [rect.x1, rect.z0],
        [rect.x1, rect.z1],
        [rect.x0, rect.z1],
    ];
    for (let corner = 0; corner < 4; corner++)
        addRailing(context, corners[corner], corners[(corner + 1) % 4], 0, {
            material: 'metalRust',
            height: 1,
            postSpacing: 1.5,
        });
};

/** A round culvert high in the wall at `side`, and the trough that carries its flow out over the walkway into the sump. */
const addCulvert = (context: ChunkContext, side: Side, along: number, height: number, reach: number): void => {
    const { mesh } = context;
    const [width, rise] = [1.3, 0.35];
    const at = (offset: number, y: number, depth: number) => wallFacePoint(side, along + offset, y, depth);
    addRoundMouth(context, side, along, { height: height + 0.95, radius: 1.1 });
    mesh.box('sewerConcrete', at(-width / 2, height - rise, 0), at(width / 2, height, reach), [side]);
    for (const offset of [-width / 2 + 0.1, width / 2 - 0.1])
        mesh.tube('metalDark', at(offset, 2.2, 0.1), at(offset, height - rise, reach - 0.4), 0.04, 5);
    const [x, , z] = at(0, height, reach + 0.2);
    addFall(context, [x, height - rise, z], width / 2 - 0.1);
};

/**
 * A chamber where the tunnels meet, as tall as a chapel: a round culvert in the middle of every wall that has room for one, all
 * at one height, pouring into a deep sump that fills most of the floor, with a railed walkway round it. The only light comes down
 * from the street: one pale beam through a grate in the roof, slanting through the dark on to the middle of the water.
 */
const sewerJunction: Archetype = {
    zone: 'sewer',
    label: 'Junction chamber',
    weight: 2,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([9, 10.5, 12]));
        const inset = 2.7;
        const sump = rectOf(inset, inset, size - inset, size - inset);
        addPool(context, sump, { depth: 3.2, copingWidth: 0.35, finish, underwaterLights: false });
        railAround(context, expandRect(sump, 0.5));
        const height = random.range(4.3, 5.4);
        for (const side of sides) addCulvert(context, side, size / 2, height, 2.9);
        const middle: Vec2 = [size / 2, size / 2];
        addStreetLeak(context, middle, [0.8, 0.8], 'streetBeam');
        context.addLight([middle[0], 2.4, middle[1]], { color: 0xa8c8e0, candela: 46, behavior: { kind: 'steady' } });
    },
};

/** A pillar of the cistern: a massive square shaft of concrete wet to head height, with a capital under the beams. */
const addCisternPillar = (context: ChunkContext, center: Vec2, half: number): void => {
    const { mesh, ceilingHeight } = context;
    const rect = rectAround(center, half);
    mesh.box('sewerSlime', [rect.x0, -0.5, rect.z0], [rect.x1, 1, rect.z1], ['top', 'bottom']);
    mesh.box(
        'sewerConcrete',
        [rect.x0 + 0.02, 1, rect.z0 + 0.02],
        [rect.x1 - 0.02, ceilingHeight - 1.4, rect.z1 - 0.02],
        ['bottom', 'top'],
    );
    mesh.box(
        'sewerConcrete',
        [rect.x0 - 0.3, ceilingHeight - 1.4, rect.z0 - 0.3],
        [rect.x1 + 0.3, ceilingHeight, rect.z1 + 0.3],
        ['top'],
    );
    context.addBoxCollider(rect);
};

/**
 * A flood cistern, a cathedral of wet concrete: rows of massive square pillars standing in a skin of water
 * under beams lost in the dark overhead, raised causeways threading between them from wall to wall, a lamp
 * on a pillar here and there, cold light falling through a few high grilles, outfalls spilling from the roof.
 */
const stormCistern: Archetype = {
    zone: 'sewer',
    label: 'Storm cistern',
    weight: 1.5,
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh } = context;
        context.raiseCeiling(random.pick([12, 14, 16]));
        const frame = axisFrame(random.pick(['x', 'z'] as const));
        const pool = rectOf(2.3, 2.3, size - 2.3, size - 2.3);
        addPool(context, pool, { depth: 0.5, copingWidth: 0.3, finish, underwaterLights: false });
        const gaps = [6.3, 9.7];
        const centers = [4.6, 8, 11.4];
        for (const x of centers) for (const z of centers) addCisternPillar(context, [x, z], 0.75);
        const reach: Vec2 = [2, size - 2];
        for (const deck of [
            frame.rect(reach, [gaps[0] - 0.75, gaps[0] + 0.75]),
            frame.rect([gaps[1] - 0.75, gaps[1] + 0.75], reach),
        ]) {
            mesh.box('sewerConcrete', [deck.x0, -0.5, deck.z0], [deck.x1, 0, deck.z1], ['bottom']);
            context.addFloorRegion(deck, 0);
        }
        // Beams run both ways over the pillars, hanging under the roof.
        const top = context.ceilingHeight;
        for (const center of centers) {
            mesh.box('sewerConcrete', [0.2, top - 1.3, center - 0.5], [size - 0.2, top - 0.1, center + 0.5], ['top']);
            mesh.box('sewerConcrete', [center - 0.5, top - 1.5, 0.2], [center + 0.5, top - 0.3, size - 0.2], ['top']);
        }
        addOutfall(context, frame.point(gaps[0], gaps[1]), top - 3.4);
        const lit = random.integer(3, 5);
        for (let lamp = 0; lamp < lit; lamp++) {
            const [cx, cz] = [random.pick(centers), random.pick(centers)];
            const side = random.pick([-1, 1]);
            const state = fixtureState(random, { flickering: 0.25, dead: 0.25 });
            const position: Vec3 = [cx + side * 1.05, random.range(2.8, 3.6), cz];
            mesh.tube(
                'metalDark',
                [cx + side * 0.75, position[1] + 0.1, cz],
                [position[0], position[1] + 0.12, cz],
                0.025,
                5,
            );
            addBulb(context, position, { material: 'sewerLamp', candela: 6, state });
        }
        for (let leak = 0; leak < random.integer(2, 3); leak++)
            addStreetLeak(context, [random.range(3.4, 10.2), random.range(3, 9)], [1.1, 0.8], 'cisternBeam');
    },
};

/** The stepped tower of an overflow: tiers widening down the shaft, each spilling over its edge to the next. */
const addWeirTower = (context: ChunkContext, center: Vec2, depth: number): void => {
    const { mesh, ceilingHeight } = context;
    const halves = [1.1, 1.85, 2.6, 3.2];
    const tiers = halves.map((half, index) => ({
        half,
        top: -0.7 - (index * (depth - 0.7)) / halves.length,
    }));
    tiers.forEach(({ half, top }, index) => {
        const rect = rectAround(center, half);
        mesh.box('sewerConcrete', [rect.x0, -depth, rect.z0], [rect.x1, top, rect.z1], ['bottom']);
        context.addBoxCollider(rect, { bottom: -depth, top });
        mesh.level('sewerWater', expandRect(rect, -0.15), top - 0.06);
        const next = tiers[index + 1];
        const bottom = next ? next.top - 0.04 : -depth + 0.1;
        const lip = half + 0.04;
        for (const [a, b, normal] of [
            [
                [-half, -lip],
                [half, -lip],
                [0, 0, -1],
            ],
            [
                [-half, lip],
                [half, lip],
                [0, 0, 1],
            ],
        ] as const)
            addWaterSheet(
                context,
                [
                    [center[0] + a[0], bottom, center[1] + a[1]],
                    [center[0] + b[0], bottom, center[1] + b[1]],
                    [center[0] + b[0], top, center[1] + b[1]],
                    [center[0] + a[0], top, center[1] + a[1]],
                ],
                [...normal],
            );
        for (const x of [-lip, lip])
            addWaterSheet(
                context,
                [
                    [center[0] + x, bottom, center[1] - half],
                    [center[0] + x, bottom, center[1] + half],
                    [center[0] + x, top, center[1] + half],
                    [center[0] + x, top, center[1] - half],
                ],
                [Math.sign(x), 0, 0],
            );
    });
    addOutfall(context, center, ceilingHeight - 1.3);
};

/**
 * An overflow shaft: a pipe in the roof pouring over a tower of stepped weirs that widen all the way down,
 * sheets of water falling tier to tier into a dark below, a stair winding down the shaft's walls beside it,
 * its rim railed in rust.
 */
const sewerCascade: Archetype = {
    zone: 'sewer',
    label: 'Overflow cascade',
    weight: 0,
    takesStairs: false,
    descender: { weight: 2, drops: [4.5, 13.5] },
    build: (context) => {
        const { random, size } = context;
        const inset = 2.6;
        const pit = rectOf(inset, inset, size - inset, size - inset);
        const stair = {
            width: 1.5,
            ...stairOf(stairLookFor(context)),
            guard: { style: 'railing', material: 'metalRust', height: 1.05 },
        } as const;
        const { depth, firstWall } = addDescendingShaft(context, pit, {
            fallback: random.pick([6, 9]),
            wall: 'sewerBrick',
            floor: 'sewerConcrete',
            stair,
        });
        addWellStair(context, pit, { ...stair, from: 0, to: -depth, firstWall });
        const corners: Vec2[] = [
            [pit.x0, pit.z0],
            [pit.x1, pit.z0],
            [pit.x1, pit.z1],
            [pit.x0, pit.z1],
        ];
        addPathGuard(context, corners, 0, {
            closed: true,
            ...stair.guard,
            gaps: [wellStairEntry(pit, firstWall, stair.width)],
        });
        addWeirTower(context, [size / 2, size / 2], depth);
        for (let level = 1; level * 4.5 < depth; level++) {
            const [x, z] = corners[level % 4];
            addBulb(context, [x + (x < size / 2 ? 0.5 : -0.5), -level * 4.5 + 2.2, z + (z < size / 2 ? 0.5 : -0.5)], {
                material: 'sewerLamp',
                candela: 7,
                state: fixtureState(random, { flickering: 0.25, dead: 0.3 }),
            });
        }
        lampLine(context, random.pick(sides), 5, 2.8);
    },
};

/**
 * An outfall: the brick barrel runs to an end wall where the sewer empties through one great round mouth, barred, with the pale
 * night of the city in it. It is the only light there is, and all of it lies down the water.
 */
const outfallGrille: Archetype = {
    zone: 'sewer',
    label: 'Outfall grille',
    weight: 2.2,
    takesStairs: false,
    build: (context) => {
        const end = roomOnWall(context, greatMouth.radius + 0.4);
        const { frame, lanes } = layChannel(context, { depth: 1.6, to: end });
        roofWithBarrel(context, frame);
        if (end) {
            context.standAlone();
            addGreatMouth(context, end.side, end.along);
        } else lampLine(context, frame.acrossSides[0], 6.4, 2.7);
        lineWalkway(context, frame, lanes);
    },
};

/** The stair of water's steps: how many, how high the top one stands and how deep each is. */
const waterStair = { steps: 5, top: 2.6, tread: 0.95 } as const;

/** A stair of concrete `half` metres either side of `along` on the wall at `side`, the sewage coming down every step of it in a sheet. */
const addWaterStair = (context: ChunkContext, side: Side, along: number, half: number): void => {
    const { steps, top, tread } = waterStair;
    drawInWallFrame(context.mesh, side, 0, () => {
        const x = alongToFaceX(side, along);
        for (let step = 0; step < steps; step++) {
            const crest = top * (1 - step / steps);
            const [back, front] = [step * tread, (step + 1) * tread];
            context.mesh.box('sewerConcrete', [x - half, -1.6, back], [x + half, crest, front], ['bottom', 'n']);
            context.mesh.level('sewerWater', { x0: x - half, z0: back, x1: x + half, z1: front }, crest + 0.03);
            const foot = step === steps - 1 ? worldConfig.waterLevel : top * (1 - (step + 1) / steps);
            for (const lean of [0.03, 0.16])
                addWaterSheet(
                    context,
                    [
                        [x - half, foot, front + lean],
                        [x + half, foot, front + lean],
                        [x + half, crest + 0.03, front + 0.02],
                        [x - half, crest + 0.03, front + 0.02],
                    ],
                    [0, 0, 1],
                );
        }
    });
    addRoundMouth(context, side, along, { height: top + 1.2, radius: 1.15 });
    for (let step = 0; step < steps; step++) {
        const [a, b] = [
            wallFacePoint(side, along - half, 0, step * tread),
            wallFacePoint(side, along + half, 0, (step + 1) * tread),
        ];
        context.addBoxCollider(
            rectOf(Math.min(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[2], b[2])),
            { bottom: -1.8, top: top * (1 - step / steps) },
        );
    }
};

/**
 * A stair that only water uses: out of a round culvert in the end wall the sewage comes down five broad concrete steps in five
 * sheets, as wide as the channel it falls into, under the brick barrel and one bulb.
 */
const weirGallery: Archetype = {
    zone: 'sewer',
    label: 'Stair of water',
    weight: 1.8,
    takesStairs: false,
    build: (context) => {
        const end = roomOnWall(context, 2.3);
        const { frame, across, lanes } = layChannel(context, { depth: 1.8, to: end });
        roofWithBarrel(context, frame);
        if (end) {
            context.standAlone();
            addWaterStair(context, end.side, end.along, (across[1] - across[0]) / 2);
            const [x, , z] = wallFacePoint(end.side, end.along, 0, waterStair.steps * waterStair.tread + 0.8);
            hangBulbs(context, [[x, z]], 4.4);
        } else lampLine(context, frame.acrossSides[0], 5, 2.7);
        lineWalkway(context, frame, lanes);
    },
};

/**
 * A siphon chamber: a sump with a great inverted pipe arching over it from wall to wall, and one bulb hung under the crown of
 * the arch. Valve wheels stand on the walls and a rail runs round the water.
 */
const siphonChamber: Archetype = {
    zone: 'sewer',
    label: 'Siphon chamber',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([6.5, 7.5, 8.5]));
        const inset = 3;
        const sump = rectOf(inset, inset, size - inset, size - inset);
        addPool(context, sump, { depth: 2.6, copingWidth: 0.35, finish, underwaterLights: false });
        railAround(context, expandRect(sump, 0.5));
        const radius = (size - inset * 2) / 2 - 0.4;
        const alongX = random.chance(0.5);
        const centre: Vec3 = [size / 2, 0.8, size / 2];
        context.mesh.torus('metalRust', centre, radius, 0.42, { axis: alongX ? 'z' : 'x', arc: Math.PI });
        for (const sign of [-1, 1]) {
            const [x, z] = alongX ? [centre[0] + sign * radius, centre[2]] : [centre[0], centre[2] + sign * radius];
            context.mesh.tube('metalRust', [x, centre[1], z], [x, -1.2, z], 0.42, 12);
        }
        for (const bracket of [-0.7, 0, 0.7]) {
            const angle = Math.PI / 2 + bracket;
            const [bx, by] = [Math.cos(angle) * radius, Math.sin(angle) * radius + centre[1]];
            context.mesh.tube(
                'metalDark',
                alongX ? [centre[0] + bx, by, centre[2]] : [centre[0], by, centre[2] + bx],
                [
                    alongX ? centre[0] + bx : centre[0],
                    Math.min(context.ceilingHeight, by + 2),
                    alongX ? centre[2] : centre[2] + bx,
                ],
                0.03,
                4,
            );
        }
        for (const side of sides) {
            const along = random.range(3.5, size - 3.5);
            if (isSolidAt(context, side, along, 1.4)) addValveWheel(context, side, along, random.range(1.2, 1.6));
        }
        hangBulbs(context, [[size / 2, size / 2]], 3.1);
    },
};

/**
 * A pumping station: a dry hall of concrete with one row of pump sets all alike bolted down the length of it, a pipe climbing from
 * each into the same main overhead, and a cabinet of dials facing them with its amber lamp lit.
 */
const pumpingStation: Archetype = {
    zone: 'sewer',
    label: 'Pumping station',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const across = random.pick([4.6, size - 4.6]);
        const main = 2.9;
        for (let pump = 0; pump < 5; pump++) {
            const along = 2.4 + pump * 2.8;
            const footprint = frame.rect([along - 1.1, along + 1.1], [across - 0.6, across + 0.6]);
            if (!context.placement.claim(footprint, { borderMargin: 0.3 })) continue;

            alikeInWing(context, 'pump', () =>
                addPumpUnit(context, { position: frame.point(along, across), turns: frame.facingAlong(1) }),
            );
            const [x, z] = frame.point(along + 0.6, across);
            context.mesh.tube('metalRust', [x, 0.7, z], [x, main, z], 0.09, 8);
        }
        const [from, to] = [frame.point(0.12, across), frame.point(size - 0.12, across)];
        context.mesh.tube('metalRust', [from[0], main, from[1]], [to[0], main, to[1]], 0.2, 12);
        const cabinet = pointOnSide(context, random.pick(sides), size / 2, 0.5);
        if (context.placement.claim(rectAround(cabinet, 0.4), { borderMargin: 0.05 })) addCabinet(context, cabinet);
        lampLine(context, frame.acrossSides[across < size / 2 ? 0 : 1], 2.8, 3.3);
    },
};

/** A steel cabinet of dials and breakers against a wall, an amber lamp lit on its face. */
const addCabinet = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh, random } = context;
    mesh.box('metalPaint', [x - 0.5, 0, z - 0.3], [x + 0.5, 1.9, z + 0.3]);
    for (let dial = 0; dial < 6; dial++)
        mesh.cylinder(
            'plasticWhite',
            [x - 0.35 + (dial % 3) * 0.35, z + 0.31],
            0.08,
            [1.4 + Math.floor(dial / 3) * 0.3 - 0.08, 1.4 + Math.floor(dial / 3) * 0.3 + 0.08],
            { segments: 6, capped: false },
        );
    addGlow(
        context,
        'signalAmber',
        { behavior: random.chance(0.5) ? { kind: 'flicker' } : { kind: 'steady' } },
        (slot) => mesh.sphere(slot, [x, 1.7, z + 0.32], 0.05, 6),
    );
    context.addBoxCollider(rectAround([x, z], 0.5, 0.3));
};

/** How many ribs stand over the egg junction, evenly down it and on into the next room. */
const eggRibs = 8;

/**
 * A rib of brick across the chamber at `along`: an egg-section arch, broader at its shoulders than at its
 * crown, springing from the floor at the walls and stopping short of the ceiling.
 */
const addEggRib = (context: ChunkContext, frame: AxisFrame, along: number): void => {
    const { mesh, size, ceilingHeight } = context;
    const [half, rise, steps] = [size / 2 - 0.45, ceilingHeight - 0.5, 24];
    const profile = Array.from({ length: steps + 1 }, (_, step): Vec2 => {
        const angle = Math.PI - (step / steps) * Math.PI;
        // The crown narrows: the egg's small end up.
        return [half * Math.cos(angle) * (1 - 0.14 * Math.sin(angle)), rise * Math.sin(angle)];
    });
    const [x, z] = frame.point(along, size / 2);
    mesh.withFrame({ position: [x, z], turns: frame.axis === 'x' ? 1 : 0 }, () => {
        for (let step = 0; step < steps; step++) {
            const [a, b] = [profile[step], profile[step + 1]];
            const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
            mesh.orientedBox(
                'sewerBrick',
                [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0],
                [length + 0.02, 0.4, 0.45],
                [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])],
            );
        }
    });
};

/**
 * A brick egg-section junction: rib after rib of brick arching over the chamber, close as an animal's, round culverts between
 * them in the walls and a shallow channel down the middle.
 */
const eggJunction: Archetype = {
    zone: 'sewer',
    label: 'Brick egg junction',
    weight: 1.8,
    takesStairs: false,
    build: (context) => {
        const { size } = context;
        context.raiseCeiling(6.4);
        const { frame, lanes } = layChannel(context, { depth: 1.2, cunette: true });
        const pitch = size / eggRibs;
        for (let rib = 0; rib < eggRibs; rib++) addEggRib(context, frame, (rib + 0.5) * pitch);
        for (const side of frame.acrossSides)
            for (const rib of [2, 4, 6])
                addRoundMouth(context, side, rib * pitch, { height: 1.15, radius: 0.62, bars: 5 });
        hangBulbs(
            context,
            [2, 6].map((rib) => frame.point(rib * pitch, size / 2)),
            4.3,
        );
        lineWalkway(context, frame, lanes);
    },
};

export const sewerArchetypes = {
    sewerChannel,
    sewerJunction,
    stormCistern,
    sewerCascade,
    outfallGrille,
    weirGallery,
    siphonChamber,
    pumpingStation,
    eggJunction,
    chandelierHall,
} satisfies Record<string, Archetype>;
