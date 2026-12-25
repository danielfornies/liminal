import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFacePoint } from '../../construction/edgeFrame';
import { addDescendingShaft } from '../../construction/elements/descent';
import { addRailing } from '../../construction/elements/fittings';
import { addBulb, addGlow, behaviorOf, type FixtureState } from '../../construction/elements/lighting';
import { addLightCone } from '../../construction/elements/lightVolumes';
import { addPathGuard } from '../../construction/elements/organic';
import { addPool, type PoolFinish } from '../../construction/elements/pool';
import { addWellStair, wellStairEntry } from '../../construction/elements/stairs';
import { addPlainChair } from '../../construction/elements/surreal';
import { addCrateStack, addWheelieBin } from '../../construction/props/cityProps';
import {
    addGrating,
    addPipeRiser,
    addPumpUnit,
    addSteamVent,
    addValveWheel,
    addWorkLamp,
} from '../../construction/props/sprawlProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { wingRandom } from '../moods';
import { stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { alikeInWing, pointOnSide } from './cityRecipes';
import { type AxisFrame, axisFrame, fixtureState, isSolidAt, preferredAxis } from './recipes';

const finish: Partial<PoolFinish> = { coping: 'sewerConcrete', tile: 'sewerSlime', water: 'sewerWater' };

/** The stretches of the edge wall at `side` left solid by its doorway, from `margin` either side of it. */
const solidSpans = (context: ChunkContext, side: Side, margin: number): Vec2[] => {
    const { size } = context;
    const span = openSpanOf(context.info.edges[side].shape);
    if (!span) return [[0.3, size - 0.3]];

    return (
        [
            [0.3, span[0] - margin],
            [span[1] + margin, size - 0.3],
        ] as Vec2[]
    ).filter(([from, to]) => to - from > 0.8);
};

/** Pipes running along the walls at `heights`, bracketed to the brick, broken where a doorway interrupts them. */
const wallPipes = (context: ChunkContext, wallSides: readonly Side[], heights: Vec2): void => {
    const { mesh, random } = context;
    for (const side of wallSides) {
        for (const [from, to] of solidSpans(context, side, 0.8)) {
            for (const [index, height] of heights.entries()) {
                if (random.chance(0.25)) continue;

                const radius = index === 0 ? 0.13 : 0.07;
                const a = wallFacePoint(side, from, height, radius + 0.06);
                const b = wallFacePoint(side, to, height, radius + 0.06);
                mesh.tube('metalRust', a, b, radius, 8);
                for (let bracket = from + 0.8; bracket < to; bracket += 2.6) {
                    const [foot, hand] = [
                        wallFacePoint(side, bracket, height, 0),
                        wallFacePoint(side, bracket, height, radius + 0.06),
                    ];
                    mesh.tube('metalDark', foot, hand, 0.025, 4);
                }
                mesh.sphere('metalRust', a, radius * 1.1, 8);
                mesh.sphere('metalRust', b, radius * 1.1, 8);
            }
        }
    }
};

/** A sparse string of work lamps on the walls, a few of them dead, the live ones hazing the air beneath. */
const workLamps = (context: ChunkContext, wallSides: readonly Side[], alongs: number[], height: number): void => {
    const { random } = context;
    for (const along of alongs) {
        const side = random.pick(wallSides);
        const at = Math.min(15, Math.max(1, along + random.range(-1, 1)));
        if (!isSolidAt(context, side, at, 1)) continue;

        const state: FixtureState = fixtureState(random, { flickering: 0.2, dead: 0.3 });
        addWorkLamp(context, side, at, height, state);
        if (state === 'dead') continue;

        const [x, , z] = wallFacePoint(side, at, height, 0.35);
        addLightCone(context, [x, height - 0.1, z], 1.3, {
            material: 'lampCone',
            behavior: behaviorOf(state),
            candela: 3,
        });
    }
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

/** A thread of water falling from a pipe mouth at `mouth` to the surface below. */
export const addFall = (context: ChunkContext, mouth: Vec3, width: number, bottom = -0.1): void => {
    const [x, y, z] = mouth;
    const uvs: [Vec2, Vec2, Vec2, Vec2] = [
        [0.5, 0],
        [0.5, 0],
        [0.5, 1],
        [0.5, 1],
    ];
    context.mesh.quad(
        'sewerFall',
        [
            [x - width, bottom, z],
            [x + width, bottom, z],
            [x + width, y, z],
            [x - width, y, z],
        ],
        [0, 0, 1],
        uvs,
    );
    context.mesh.quad(
        'sewerFall',
        [
            [x, bottom, z - width],
            [x, bottom, z + width],
            [x, y, z + width],
            [x, y, z - width],
        ],
        [1, 0, 0],
        uvs,
    );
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

/**
 * Lays a channel of sewage down the room's long axis between two walkways, bridged where doorways face. A
 * `cunette` is the narrow U of a real sewer's invert, a metre across and left without a coping, the
 * benching either side running down into it.
 */
const layChannel = (context: ChunkContext, depth = 1.4, cunette = false): Channel => {
    const { random, size } = context;
    const frame = axisFrame(preferredAxis(context));
    const middle = size / 2 + random.range(-1.2, 1.2);
    const half = cunette ? random.range(0.5, 0.62) : random.range(1.5, 1.9);
    const across: Vec2 = [middle - half, middle + half];
    // Water runs on to the end walls, but stops short of a doorway there so no one steps off into it.
    const [startSide, endSide] = [frame.startSide, frame.endSide];
    const ends = [startSide, endSide].map((side) => {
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
 * The old brick tunnel under the streets: a channel of murky water down its middle between two walkways,
 * grated footbridges across it, pipes riding the walls above, a sparse string of amber work lamps (a few
 * dead), outfall pipes spilling from the roof, steam rising from the gratings, and now and then a leak of pale
 * street light through a grate in the roof.
 */
const sewerChannel: Archetype = {
    zone: 'sewer',
    label: 'Channel tunnel',
    weight: 5,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const { frame, across, reach, lanes } = layChannel(context, 1.4, true);
        wallPipes(context, frame.acrossSides, [2.3, 3.1]);
        workLamps(context, frame.acrossSides, [2.5, 8, 13.5], 2.7);
        for (let outfall = 0; outfall < random.integer(1, 2); outfall++)
            addOutfall(
                context,
                frame.point(
                    random.range(reach[0] + 1.5, reach[1] - 1.5),
                    (across[0] + across[1]) / 2 + random.range(-0.3, 0.3),
                ),
                random.range(2.8, 3.5),
            );
        for (let vent = 0; vent < random.integer(0, 2); vent++) {
            const [from, to] = random.pick(lanes);
            const position = frame.point(random.range(1.5, size - 1.5), random.range(from + 0.5, to - 0.5));
            if (context.placement.claim(rectAround(position, 0.8))) addSteamVent(context, position);
        }
        if (random.chance(0.6)) {
            const [from, to] = random.pick(lanes);
            addStreetLeak(context, frame.point(random.range(4, 12), (from + to) / 2), [0.55, 0.55], 'streetBeam');
        }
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

/** A culvert mouth in the wall at `side` and the trough that carries its flow out over the walkway into the sump. */
const addCulvert = (context: ChunkContext, side: Side, along: number, height: number, reach: number): void => {
    const { mesh } = context;
    const [width, rise] = [1.8, 0.35];
    const at = (offset: number, y: number, depth: number) => wallFacePoint(side, along + offset, y, depth);
    mesh.box('darkPaint', at(-width / 2, height, 0), at(width / 2, height + 2.2, 0.06), [side]);
    mesh.box('concrete', at(-width / 2 - 0.25, height + 2.2, 0), at(width / 2 + 0.25, height + 2.5, 0.3));
    for (const offset of [-width / 2 - 0.25, width / 2 + 0.05])
        mesh.box('concrete', at(offset, height - 0.1, 0), at(offset + 0.2, height + 2.2, 0.3));
    mesh.box('sewerConcrete', at(-width / 2, height - rise, 0), at(width / 2, height, reach), [side]);
    for (const offset of [-width / 2 + 0.1, width / 2 - 0.1])
        mesh.tube('metalDark', at(offset, 2.2, 0.1), at(offset, height - rise, reach - 0.4), 0.04, 5);
    const [x, , z] = at(0, height, reach + 0.2);
    addFall(context, [x, height - rise, z], width / 2 - 0.1);
};

/** A ladder of iron rungs up a wall to a manhole in the roof. */
const addWallLadder = (context: ChunkContext, side: Side, along: number): void => {
    const { mesh, ceilingHeight } = context;
    const top = ceilingHeight - 0.4;
    for (const offset of [-0.22, 0.22])
        mesh.tube(
            'metalDark',
            wallFacePoint(side, along + offset, 0, 0.16),
            wallFacePoint(side, along + offset, top, 0.16),
            0.025,
            6,
        );
    for (let rung = 0.4; rung < top; rung += 0.32)
        mesh.tube(
            'metalDark',
            wallFacePoint(side, along - 0.22, rung, 0.16),
            wallFacePoint(side, along + 0.22, rung, 0.16),
            0.016,
            5,
        );
    for (let hoop = 2.4; hoop < top; hoop += 1.2) {
        for (const offset of [-0.35, 0.35])
            mesh.tube(
                'metalDark',
                wallFacePoint(side, along + offset, hoop, 0.12),
                wallFacePoint(side, along + offset, hoop, 0.62),
                0.012,
                4,
            );
        mesh.tube(
            'metalDark',
            wallFacePoint(side, along - 0.35, hoop, 0.62),
            wallFacePoint(side, along + 0.35, hoop, 0.62),
            0.012,
            4,
        );
    }
};

/**
 * A chamber where the tunnels meet, as tall as a chapel: culvert mouths high in its walls pouring into a
 * deep sump that fills most of the floor, a railed walkway round it, and a ladder up the wall to a manhole
 * in the roof, whose beam of pale street light falls slanting through the dark on to the black water.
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
        const mouthSides = sides.filter((side) => random.chance(0.75));
        for (const side of mouthSides) {
            const along = random.range(5, size - 5);
            if (isSolidAt(context, side, along, 2.4)) addCulvert(context, side, along, random.range(4, 5.4), 2.9);
        }
        const ladderSide = random.pick(['s', 'e'] as const);
        const ladderAt = random.range(4, 12);
        if (isSolidAt(context, ladderSide, ladderAt, 1.2)) {
            addWallLadder(context, ladderSide, ladderAt);
            const manhole = context.ceilingHeight;
            const reach: Vec2 = [0.306 * manhole, 0.435 * manhole];
            const hatch: Vec2 = ladderSide === 's' ? [ladderAt, size - 1.1] : [size - 1.1, ladderAt];
            const landing: Vec2 = [hatch[0] - reach[0], hatch[1] - reach[1]];
            if (landing[0] > 0.8 && landing[1] > 0.8) {
                const rect = rectAround(hatch, 0.55);
                addRoofGrate(context, rect);
                context.addBeam(rect, manhole, 'streetBeam', { spacing: 0.5, barHeight: manhole });
            }
        }
        wallPipes(context, sides, [3, 6.8]);
        workLamps(context, sides, [3, 8, 13], 3);
        for (const side of sides) {
            const along = random.range(2, size - 3);
            if (random.chance(0.5) && isSolidAt(context, side, along, 1.4))
                addPipeRiser(context, { side, depth: 0 }, along, context.ceilingHeight);
        }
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
    const uvs: [Vec2, Vec2, Vec2, Vec2] = [
        [0.5, 0],
        [0.5, 0],
        [0.5, 1],
        [0.5, 1],
    ];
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
            mesh.quad(
                'sewerFall',
                [
                    [center[0] + a[0], bottom, center[1] + a[1]],
                    [center[0] + b[0], bottom, center[1] + b[1]],
                    [center[0] + b[0], top, center[1] + b[1]],
                    [center[0] + a[0], top, center[1] + a[1]],
                ],
                [...normal],
                uvs,
            );
        for (const x of [-lip, lip])
            mesh.quad(
                'sewerFall',
                [
                    [center[0] + x, bottom, center[1] - half],
                    [center[0] + x, bottom, center[1] + half],
                    [center[0] + x, top, center[1] + half],
                    [center[0] + x, top, center[1] - half],
                ],
                [Math.sign(x), 0, 0],
                uvs,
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
        wallPipes(context, sides, [2.4, 3.2]);
        workLamps(context, sides, [3, 13], 2.8);
    },
};

/**
 * An outfall: the channel runs to an end wall where a great iron grille opens on the city, pale glow
 * leaking through its bars on to the water, three pipes of different sizes spilling in beside it.
 */
const outfallGrille: Archetype = {
    zone: 'sewer',
    label: 'Outfall grille',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const { frame, across, reach, lanes } = layChannel(context, 1.6);
        const end = frame.endSide;
        if (isSolidAt(context, end, size / 2, 2)) {
            const mid = (across[0] + across[1]) / 2;
            const at = (offset: number, y: number, depth: number) => wallFacePoint(end, mid + offset, y, depth);
            const [a, b] = [at(-1.7, 0.4, 0.04), at(1.7, 3.6, 0.06)];
            addGlow(
                context,
                'streetGlow',
                { lightPosition: at(0, 2, 1.4), candela: 18, behavior: { kind: 'steady' } },
                (slot) =>
                    context.mesh.box(
                        slot,
                        [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2])],
                        [Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])],
                    ),
            );
            for (let bar = -6; bar <= 6; bar++)
                context.mesh.tube('metalDark', at(bar * 0.28, 0.3, 0.12), at(bar * 0.28, 3.7, 0.12), 0.03, 5);
            for (const y of [0.9, 1.9, 2.9])
                context.mesh.tube('metalDark', at(-1.8, y, 0.12), at(1.8, y, 0.12), 0.035, 5);
        }
        wallPipes(context, frame.acrossSides, [2.5, 3.4]);
        workLamps(context, frame.acrossSides, [3, 9], 2.8);
        addOutfall(context, frame.point(reach[0] + 1.6, (across[0] + across[1]) / 2), random.range(3, 3.6));
        lineWalkway(context, frame, lanes);
        addStreetLeak(context, frame.point(8, (lanes[0][0] + lanes[0][1]) / 2), [0.6, 0.6], 'cisternBeam');
    },
};

/** Concrete weirs across a channel along `frame` at `alongs`, each with a notch that the water falls through. */
const addWeirs = (context: ChunkContext, frame: AxisFrame, alongs: number[], across: Vec2): void => {
    const { mesh, random } = context;
    for (const [index, along] of alongs.entries()) {
        const notch = (across[0] + across[1]) / 2 + random.range(-0.5, 0.5);
        const crest = 0.35 - index * 0.12;
        const [x0, z0] = frame.point(along - 0.2, across[0]);
        const [x1, z1] = frame.point(along + 0.2, notch - 0.5);
        const [x2, z2] = frame.point(along - 0.2, notch + 0.5);
        const [x3, z3] = frame.point(along + 0.2, across[1]);
        const box = (a: Vec2, b: Vec2, bottom: number, top: number) =>
            mesh.box(
                'sewerConcrete',
                [Math.min(a[0], b[0]), bottom, Math.min(a[1], b[1])],
                [Math.max(a[0], b[0]), top, Math.max(a[1], b[1])],
            );
        box([x0, z0], [x1, z1], -1.4, crest);
        box([x2, z2], [x3, z3], -1.4, crest);
        box(frame.point(along - 0.2, notch - 0.5), frame.point(along + 0.2, notch + 0.5), -1.4, -0.35);
        const [fx, fz] = frame.point(along + 0.3, notch);
        addFall(context, [fx, -0.35, fz], 0.45, -0.9);
    }
};

/**
 * A weir gallery: the channel stepped down in three drops, a concrete weir across it at each with a notch the
 * dark water pours through, the roar of it filling the vault, and lamps along a walkway on both banks.
 */
const weirGallery: Archetype = {
    zone: 'sewer',
    label: 'Weir gallery',
    weight: 1.8,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const { frame, across, reach, lanes } = layChannel(context, 1.8);
        const count = 3;
        const alongs = Array.from(
            { length: count },
            (_, index) => reach[0] + ((reach[1] - reach[0]) * (index + 0.5)) / count + random.range(-0.3, 0.3),
        );
        addWeirs(context, frame, alongs, across);
        wallPipes(context, frame.acrossSides, [2.2, 3.2]);
        workLamps(context, frame.acrossSides, [2, 6, 10, 14], 2.7);
        if (random.chance(0.5))
            addSteamVent(context, frame.point(random.range(2, size - 2), (lanes[1][0] + lanes[1][1]) / 2));
        lineWalkway(context, frame, lanes);
    },
};

/**
 * A siphon chamber: a round-cornered sump with a great inverted pipe arching over it from wall to wall, valve
 * wheels at its feet, a rail round the water and a slow drip from the crown of the pipe.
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
        wallPipes(context, sides, [2.4, 3.8]);
        workLamps(context, sides, [3, 8, 13], 2.9);
    },
};

/**
 * A pumping station: a dry hall of concrete with two or three pump sets bolted in a row, pipes climbing from them
 * into a manifold along the wall, valve wheels, a cabinet of dials, and cables across the floor.
 */
const pumpingStation: Archetype = {
    zone: 'sewer',
    label: 'Pumping station',
    weight: 1.8,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const pumps = random.integer(2, 3);
        const across = random.pick([4.6, size - 4.6]);
        const decay = random.chance(0.2) ? randomPropDecay(random) : undefined;
        for (let pump = 0; pump < pumps; pump++) {
            const along = 3 + ((size - 6) / pumps) * (pump + 0.5);
            const footprint = frame.rect([along - 1.1, along + 1.1], [across - 0.6, across + 0.6]);
            if (context.placement.claim(footprint, { borderMargin: 0.3 }))
                addPumpUnit(context, {
                    position: frame.point(along, across),
                    turns: frame.facingAlong(1),
                    ...(decay ? { decay } : {}),
                });
        }
        const [from, to] = [frame.point(1.2, across), frame.point(size - 1.2, across)];
        context.mesh.tube('metalRust', [from[0], 2.4, from[1]], [to[0], 2.4, to[1]], 0.14, 8);
        for (const side of sides) {
            const along = random.range(3, size - 3);
            if (isSolidAt(context, side, along, 1.4)) {
                if (random.chance(0.6)) addValveWheel(context, side, along, random.range(1.1, 1.5));
                else addPipeRiser(context, { side, depth: 0 }, along, context.ceilingHeight);
            }
        }
        const cabinet = pointOnSide(context, random.pick(sides), size / 2, 0.5);
        if (context.placement.claim(rectAround(cabinet, 0.4), { borderMargin: 0.05 })) addCabinet(context, cabinet);
        wallPipes(context, sides, [2.6, 3.6]);
        workLamps(context, sides, [3, 8, 13], 3);
        lineWalkway(context, frame, [[0.8, 3.2]]);
        if (random.chance(0.4)) addSteamVent(context, frame.point(random.range(3, 13), size - across));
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
 * A brick egg-section junction: great ribs of brick arching over the chamber at intervals, narrow culvert
 * mouths in its walls, a shallow channel down the middle on a stepped floor and rusted rungs up to a manhole.
 */
const eggJunction: Archetype = {
    zone: 'sewer',
    label: 'Brick egg junction',
    weight: 1.8,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const { frame, lanes } = layChannel(context, 1.2, true);
        const ribs = random.integer(3, 4);
        for (let rib = 0; rib < ribs; rib++) addEggRib(context, frame, 1.8 + ((size - 3.6) / (ribs - 1)) * rib);
        for (const side of frame.acrossSides) {
            const alongs = [4.5, 11.5];
            for (const along of alongs) if (isSolidAt(context, side, along, 1.4)) addCulvertMouth(context, side, along);
        }
        wallPipes(context, frame.acrossSides, [2.1, 3.0]);
        workLamps(context, frame.acrossSides, [3, 8, 13], 2.5);
        lineWalkway(context, frame, lanes);
    },
};

/** A small arched culvert mouth on a wall, black inside, with a rusted grille across it and a drip stain below. */
const addCulvertMouth = (context: ChunkContext, side: Side, along: number): void => {
    const { mesh } = context;
    const at = (offset: number, y: number, depth: number) => wallFacePoint(side, along + offset, y, depth);
    const [a, b] = [at(-0.6, 0.3, 0.03), at(0.6, 1.7, 0.05)];
    mesh.box(
        'darkPaint',
        [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2])],
        [Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])],
    );
    for (let bar = -3; bar <= 3; bar++)
        mesh.tube('metalRust', at(bar * 0.17, 0.3, 0.1), at(bar * 0.17, 1.7, 0.1), 0.02, 4);
    mesh.tube('metalRust', at(-0.6, 1.0, 0.1), at(0.6, 1.0, 0.1), 0.02, 4);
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
} satisfies Record<string, Archetype>;
