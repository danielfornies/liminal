import type { ChunkContext } from '../../construction/ChunkContext';
import {
    addCaravanserai,
    addHypostyleHall,
    addShrine,
    addTempleGate,
    templeGateSize,
} from '../../construction/elements/desertBuildings';
import { addSunkenFloor } from '../../construction/elements/platforms';
import { addRockPool, ragged } from '../../construction/elements/rock';
import { addFlight } from '../../construction/elements/stairs';
import { addArcade } from '../../construction/elements/vaults';
import { signedArea } from '../../construction/MeshBatcher';
import { addGranaryJar, addWellHead } from '../../construction/props/amberProps';
import { addCar, addStrayCar, carPaints } from '../../construction/props/car';
import { addStreetLamp } from '../../construction/props/cityProps';
import {
    addMotelBlock,
    addMotelSign,
    addObelisk,
    addPalm,
    addSaltCone,
    addWaterTower,
} from '../../construction/props/desertProps';
import { addHangingLantern } from '../../construction/props/forestProps';
import { addRug } from '../../construction/props/homeFurniture';
import { addColumnStump, addLotChair } from '../../construction/props/outdoorProps';
import { addHoodoo, addRowBoat, addSandDrift, addWindKeel } from '../../construction/props/rockProps';
import { addLounger } from '../../construction/props/spaProps';
import { addReeds } from '../../construction/props/woodlandProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { boundsOf } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import { hash, valueNoise } from '../../shared/random';
import { expandRect, rectAround, rectCorners, subtractRects } from '../../shared/rect';
import type { PropPlacement, QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { wingRandom } from '../moods';
import { solidForms, stairLookFor, stairOf } from '../stairLooks';
import { nearestOnLine, wanderingLine } from '../worldLines';
import type { Archetype } from './archetype';
import { beastAmong } from './cave';
import { freeSpot } from './openLand';
import {
    type AxisFrame,
    askew,
    axisFrame,
    axisFrameTowards,
    claimAcrossWays,
    footprintOf,
    layTrails,
    preferredAxis,
    randomTurns,
    twinsIn,
} from './recipes';

/** The colonnade's second row, `across` along `frame`: columns a stride apart, each sunk deeper than the one before it. */
const sinkingRow = (context: ChunkContext, frame: AxisFrame, across: number): void => {
    const { random, size } = context;
    const alike = twinsIn(context);
    const [count, height] = [6, random.range(3.4, 4)];
    const deeperAhead = random.chance(0.5);
    for (let column = 0; column < count; column++) {
        const t = column / (count - 1);
        const position = frame.point(lerp(2.6, size - 2.6, deeperAhead ? t : 1 - t), across);
        if (!context.placement.claim(rectAround(position, 0.6))) continue;

        const elevation = context.groundHeight(position) - t * (height - 0.5);
        alike(() =>
            addColumnStump(
                context,
                { position, turns: 0, elevation, pose: { yaw: 0, pitch: 0.02 + t * 0.1, roll: 0 } },
                { height },
            ),
        );
    }
};

/**
 * How often the road the sand has swallowed turns, how long the stretches are that it shows in or lies buried for, both in
 * metres, and how many of its lamps are still lit.
 */
const lostRoad = { wavelength: 210, stretch: 130, lit: 0.18 } as const;

/**
 * The lamp of the lost road that stands in this chunk, if the road runs through it and is not buried here: one to a chunk, so they go off over
 * the dunes in a line, sunk to their knees.
 */
const lampOfLostRoad = (context: ChunkContext): void => {
    const { random, origin, size, info } = context;
    const middle: Vec2 = [origin[0] + size / 2, origin[1] + size / 2];
    const { stretch, wavelength, lit } = lostRoad;
    const stream = hash(info.worldSeed, 'lost road');
    if (valueNoise(middle[0] / stretch, middle[1] / stretch, stream + 2) < 0) return;

    const road = wanderingLine(stream, wavelength);
    const at = nearestOnLine(road, middle, size / 2 - 1);
    if (!at) return;

    const position: Vec2 = [at[0] - origin[0], at[1] - origin[1]];
    if (!context.placement.claim(rectAround(position, 0.9), { borderMargin: 0 })) return;

    addStreetLamp(
        context,
        {
            position,
            turns: 0,
            elevation: context.groundHeight(position) - random.range(0.7, 1.5),
            pose: askew(random, 0.1, 0.08),
        },
        random.chance(lit) ? {} : { state: 'dead' },
    );
};

/** Great bare dunes one behind another (`design/desertland.ts`), and now and then a line of street lamps going over them, along a road the sand has swallowed. */
const dunes: Archetype = {
    zone: 'desert',
    label: 'Open dunes',
    weight: 4,
    build: lampOfLostRoad,
};

/** A pool drained to its tiles, and four loungers in a line along its edge, all turned to look at it. */
const drainedPool: Archetype = {
    zone: 'desert',
    label: 'Drained pool',
    weight: 1,
    build: (context) => {
        const { size } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const pit = frame.rect([middle - 4.6, middle + 4.6], [middle - 2.4, middle + 2.4]);
        context.flatten(expandRect(pit, 3));
        addSunkenFloor(context, pit, { depth: 1.7, floor: 'poolTile', wall: 'poolTile', stairs: [frame.startSide] });
        for (const strip of subtractRects(expandRect(pit, 0.4), [pit])) context.mesh.level('coping', strip, 0.03);
        const [lx, lz] = frame.point(middle + 3, middle + 2.4);
        for (const offset of [-0.25, 0.25]) {
            const [x, z] = frame.axis === 'x' ? [lx + offset, lz] : [lx, lz + offset];
            const inward = frame.axis === 'x' ? [0, -0.16] : [-0.16, 0];
            context.mesh.tube(
                'chrome',
                [x + inward[0], -1.2, z + inward[1]],
                [x + inward[0], 0.85, z + inward[1]],
                0.022,
            );
            context.mesh.tube(
                'chrome',
                [x + inward[0], 0.85, z + inward[1]],
                [x - inward[0] * 2, 0.85, z - inward[1] * 2],
                0.022,
            );
            context.mesh.tube(
                'chrome',
                [x - inward[0] * 2, 0.03, z - inward[1] * 2],
                [x - inward[0] * 2, 0.85, z - inward[1] * 2],
                0.022,
            );
        }
        // Four loungers in a line along the edge, all turned to a pool with nothing in it, and nothing else about it.
        const alike = twinsIn(context);
        for (const step of [0, 1, 2, 3]) {
            const position = frame.point(middle - 3.6 + step * 2.4, middle - 4);
            if (context.placement.claim(rectAround(position, 0.8)))
                alike(() => addLounger(context, { position, turns: frame.facingAcross(1), elevation: 0 }));
        }
    },
};

/** An arcade still standing whole, and over from it a row of columns going under the sand, each deeper than the last. */
const sandRuins: Archetype = {
    zone: 'desert',
    label: 'Ruined colonnade',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const across = random.range(5.5, 10.5);
        const [start, end] = [3, size - 3];
        context.flatten(frame.rect([start - 1, end + 1], [across - 2, across + 2]));
        addArcade(context, frame.point(start, across), frame.point(end, across), {
            bays: 3,
            springHeight: 2.6,
            top: random.range(4.4, 5.2),
            thickness: 0.7,
            material: 'sandstone',
        });
        context.placement.reserve(frame.rect([start, end], [across - 0.6, across + 0.6]));
        sinkingRow(context, frame, across > 8 ? across - 4.2 : across + 4.2);
    },
};

/** One drop of a stepwell: the wall round `rim` from `floor` up to `top`, stopping those below from walking through it. */
const stepwellWall = (context: ChunkContext, rim: Rect, [floor, top]: Vec2): void => {
    const outline = rectCorners(rim);
    context.mesh.wall('sandstone', outline, [floor, top], signedArea(outline) > 0 ? 1 : -1, { closed: true });
    const inner = rectCorners(expandRect(rim, -0.06));
    for (let i = 0; i < 4; i++)
        context.addSegmentCollider(inner[i], inner[(i + 1) % 4], 0.06, { bottom: floor - 1, top: top - 0.02 });
};

/**
 * Where the sand round a stepwell's rim lies above the floor plane, as it may on a slope, the masonry rises
 * to meet it, so the cut never shows; underfoot the rim stays at the plane.
 */
const stepwellLip = (context: ChunkContext, rim: Rect, center: Vec2): void => {
    const corners = rectCorners(rim);
    const steps = 8;
    corners.forEach(([x0, z0], index) => {
        const [x1, z1] = corners[(index + 1) % 4];
        const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
        const inward = Math.hypot(center[0] - mx, center[1] - mz);
        const normal: Vec3 = [(center[0] - mx) / inward, 0, (center[1] - mz) / inward];
        for (let step = 0; step < steps; step++) {
            const at = (t: number): Vec2 => [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
            const [a, b] = [at(step / steps), at((step + 1) / steps)];
            const [ha, hb] = [a, b].map((point) => context.groundHeight(point) + 0.04);
            if (ha <= 0.05 && hb <= 0.05) continue;
            context.mesh.quad(
                'sandstone',
                [
                    [a[0], 0, a[1]],
                    [b[0], 0, b[1]],
                    [b[0], Math.max(0, hb), b[1]],
                    [a[0], Math.max(0, ha), a[1]],
                ],
                normal,
            );
        }
    });
};

/**
 * A square stepwell sunk in the sand: terraces narrowing as they fall to a dry floor, a short stair
 * from each to the next, turning a quarter round the well each time.
 */
const stepwell: Archetype = {
    zone: 'desert',
    label: 'Stepwell',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        const center: Vec2 = [size / 2, size / 2];
        const rims = [5.6, 3.4, 1.25].map((half) => rectAround(center, half));
        const drop = 1.08;
        context.flatten(expandRect(rims[0], 2));
        context.floorHoles.push(rims[0]);
        context.placement.reserve(expandRect(rims[0], 0.4));
        // The way in leaves from the side where the sand lies nearest the rim's height.
        const rimGround = (side: number) => {
            const heading = (side * Math.PI) / 2 + Math.PI / 2;
            const reach = rims[0].x1 - center[0] + 0.3;
            return context.groundHeight([center[0] - Math.cos(heading) * reach, center[1] - Math.sin(heading) * reach]);
        };
        const firstSide = [0, 1, 2, 3]
            .map((side) => ({ side, ground: Math.abs(rimGround(side)) + random.range(0, 0.15) }))
            .sort((a, b) => a.ground - b.ground)[0].side;
        stepwellLip(context, rims[0], center);
        rims.forEach((rim, level) => {
            const [top, floor] = [-level * drop, -(level + 1) * drop];
            stepwellWall(context, rim, [floor, top]);
            const inner = rims[level + 1];
            context.mesh.polygon('sandstone', rectCorners(rim), floor, 'up', inner ? [rectCorners(inner)] : []);
            for (const rect of inner ? subtractRects(rim, [inner]) : [rim]) context.addFloorRegion(rect, floor);
            const side = (firstSide + level) % 4;
            const heading = (side * Math.PI) / 2 + Math.PI / 2;
            const half = (rim.x1 - rim.x0) / 2;
            const along = random.range(-half * 0.4, half * 0.4);
            const start: Vec2 = [
                center[0] - Math.cos(heading) * half - Math.sin(heading) * along,
                center[1] - Math.sin(heading) * half + Math.cos(heading) * along,
            ];
            // The first flight leaves from the sand at the rim, within a step of where the slope has it.
            const outside: Vec2 = [start[0] - Math.cos(heading) * 0.3, start[1] - Math.sin(heading) * 0.3];
            const sand = Math.min(context.groundHeight(outside), 0.5);
            addFlight(context, {
                start,
                heading,
                width: 1.4,
                from: level === 0 ? Math.max(top, sand) : top,
                to: floor,
                ...stairOf(stairLookFor(context, { allowed: solidForms })),
                left: false,
                right: false,
            });
        });
        // Four columns of one height at its corners, or none: the well is the thing.
        if (!random.chance(0.5)) return;

        const [alike, height] = [twinsIn(context), random.range(2.4, 3.4)];
        for (const [dx, dz] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ]) {
            const position: Vec2 = [center[0] + dx * 7.2, center[1] + dz * 7.2];
            const elevation = context.groundHeight(position) - 0.1;
            alike(() => addColumnStump(context, { position, turns: 0, elevation }, { height }));
        }
    },
};

/**
 * An oasis: a still green pool sunk in the sand, palms leaning over it, reeds at its lip and nothing
 * else on the bank. The only green for a long way, and not quite real.
 */
const oasis: Archetype = {
    zone: 'desert',
    label: 'Oasis',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)];
        const radii: Vec2 = [random.range(2.4, 3.4), random.range(1.8, 2.6)];
        layTrails(context, centre, 0.9);
        addRockPool(context, ragged(context, centre, radii, { turn: random.range(0, Math.PI) }), {
            depth: 0.5,
            rim: 'sandstone',
            water: 'oasisWater',
            bed: 'sand',
        });
        const palms = random.integer(4, 8);
        for (let palm = 0; palm < palms; palm++) {
            const angle = (palm / palms) * Math.PI * 2 + random.range(-0.3, 0.3);
            const reach = Math.max(...radii) + random.range(1.1, 2.4);
            const position: Vec2 = [centre[0] + Math.cos(angle) * reach, centre[1] + Math.sin(angle) * reach];
            if (
                position[0] > 1.5 &&
                position[1] > 1.5 &&
                position[0] < size - 1.5 &&
                position[1] < size - 1.5 &&
                context.placement.claim(rectAround(position, 0.6))
            )
                addPalm(
                    context,
                    { position, turns: randomTurns(random), pose: askew(random, Math.PI, 0.05) },
                    random.range(4.5, 7),
                );
        }
        for (let reeds = random.integer(3, 6); reeds > 0; reeds--) {
            const angle = random.range(0, Math.PI * 2);
            const reach = Math.max(...radii) + 0.7;
            const position: Vec2 = [centre[0] + Math.cos(angle) * reach, centre[1] + Math.sin(angle) * reach];
            if (context.placement.isFree(rectAround(position, 0.4))) addReeds(context, { position, turns: 0 });
        }
        beastAmong(context, 0.12);
    },
};

/** Salt raked into cones and left in ranks across the pan, every one the same, as far apart as a rake reaches. */
const saltRanks = (context: ChunkContext): void => {
    const { random, size } = context;
    const [alike, radius, spacing] = [twinsIn(context), random.range(0.62, 0.8), random.range(2.5, 2.9)];
    const count = Math.floor((size - 3) / spacing);
    const first = (size - (count - 1) * spacing) / 2;
    for (let row = 0; row < count; row++)
        for (let column = 0; column < count; column++) {
            const position: Vec2 = [first + column * spacing, first + row * spacing];
            if (context.placement.claim(rectAround(position, radius + 0.1))) {
                const elevation = context.groundHeight(position) - 0.03;
                alike(() => addSaltCone(context, { position, turns: 0, elevation }, radius));
            }
        }
};

/** What one stretch of the salt holds, and no pan in it holds anything else. */
const saltSights = {
    ranks: saltRanks,
    /** A rowing boat a long way from any water. */
    boat: (context: ChunkContext, position: Vec2) => {
        if (context.placement.claim(rectAround(position, 1.4), { ignoreWays: true }))
            addRowBoat(context, {
                position,
                turns: randomTurns(context.random),
                pose: askew(context.random, 0.4, 0.05),
            });
    },
    /** One chair, set facing the shine. */
    chair: (context: ChunkContext, position: Vec2) => {
        if (context.placement.claim(rectAround(position, 0.6), { ignoreWays: true }))
            addLotChair(context, { position, turns: randomTurns(context.random) });
    },
    bare: () => {},
} as const satisfies Record<string, (context: ChunkContext, position: Vec2) => void>;

/**
 * A salt pan: a white crust broken into plates over the flat between two dunes. One stretch of it was worked, and
 * its salt stands in ranks of cones; another has a boat in the middle, or a chair, or only the white.
 */
const saltPan: Archetype = {
    zone: 'desert',
    label: 'Salt pan',
    weight: 1.4,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        const outline = ragged(context, centre, [random.range(6.4, 7.2), random.range(6, 7)], {
            turn: random.range(0, Math.PI),
            rough: 0.14,
            corners: 20,
        });
        context.flatten(boundsOf(outline));
        context.mesh.polygon('saltCrust', outline, 0.012, 'up');
        const sight = wingRandom(context.info, 'saltSight').weighted({ ranks: 3, boat: 1, chair: 1, bare: 1 });
        saltSights[sight](context, centre);
    },
};

/** A rusted water tower standing on its legs in empty sand, the only upright thing for a long way. */
const waterTowerYard: Archetype = {
    zone: 'desert',
    label: 'Water tower',
    weight: 1.2,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
        layTrails(context, centre, 0.9);
        context.flatten(rectAround(centre, 3));
        context.placement.reserve(rectAround(centre, 2.2));
        addWaterTower(
            context,
            { position: centre, turns: randomTurns(random), pose: askew(random, 0.05, 0.015) },
            random.range(9, 14),
        );
    },
};

/**
 * A motel in the sand: a row of numbered doors under a veranda, a tall sign over the road that spells nothing, a
 * petrol pump, a car left in front of one door. Now and then a window glows, the sun behind its glass.
 */
const motel: Archetype = {
    zone: 'desert',
    label: 'Motel',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const rooms = random.integer(3, 4);
        const long = rooms * 3.3 + 0.4;
        const across = random.range(3.5, 5);
        const position = frame.point(size / 2 + random.range(-1, 1), across + 1.5);
        const placement = { position, turns: frame.facingAcross(1) };
        const footprint = footprintOf(placement, [long, 6]);
        context.flatten(footprint);
        context.placement.reserve({
            x0: footprint.x0 - 0.2,
            z0: footprint.z0 - 0.2,
            x1: footprint.x1 + 0.2,
            z1: footprint.z1 + 0.2,
        });
        layTrails(context, frame.point(size / 2, across + 5.2), 0.9);
        addMotelBlock(
            context,
            placement,
            rooms,
            random.chance(0.55)
                ? random.pick(['backlitLouvre', 'backlitPanesWarm', 'backlitReeded'] as const)
                : undefined,
        );
        const sign = frame.point(random.range(2.5, size - 2.5), size - 2.4);
        if (context.placement.claim(rectAround(sign, 0.8)))
            addMotelSign(
                context,
                { position: sign, turns: frame.facingAcross(-1), pose: askew(random, 0.05, 0.02) },
                false,
            );
        const car = frame.point(random.range(4, size - 4), across + 7.4);
        const parked = footprintOf({ position: car, turns: frame.facingAcross(1) }, [2.2, 4.6]);
        if (random.chance(0.6) && claimAcrossWays(context, parked, { round: 0.7 })) {
            context.flatten(expandRect(parked, 0.4));
            addStrayCar(
                context,
                { position: car, turns: frame.facingAcross(random.chance(0.5) ? 1 : -1), pose: askew(random, 0.15) },
                random,
            );
        }
    },
};

/**
 * Cars planted nose down in the sand in a row, one to every few paces, all leaning at one angle with their tails to the
 * sky. Nobody drove them there.
 */
const plantedCars = (context: ChunkContext): void => {
    const { random, size } = context;
    const frame = axisFrame(preferredAxis(context));
    const across = size / 2 + random.range(-1.5, 1.5);
    const [alike, turns] = [twinsIn(context, 0.7), frame.facingAlong(1)];
    for (const along of [2.9, 5.45, 8, 10.55, 13.1]) {
        const position = frame.point(along, across);
        const paint = random.pick(carPaints);
        if (!context.placement.claim(rectAround(position, 1.1))) continue;

        const elevation = context.groundHeight(position);
        alike(() => addCar(context, { position, turns, elevation }, paint, { form: 'planted' }));
    }
};

/** One car the dune has nearly finished with, its roof and a mirror showing. */
const drownedCar = (context: ChunkContext): void => {
    const { random, size } = context;
    const position: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
    if (!context.placement.claim(rectAround(position, 2.4))) return;

    addCar(
        context,
        {
            position,
            turns: randomTurns(random),
            elevation: context.groundHeight(position) - random.range(0.3, 0.55),
            pose: { yaw: random.range(-0.5, 0.5), pitch: random.range(0.08, 0.2), roll: random.range(-0.18, 0.18) },
        },
        random.pick(carPaints),
        { model: random.chance(0.4) ? 'estate' : 'saloon', worn: true },
    );
    addSandDrift(context, [position[0] + 1.6, position[1]], random.range(1.6, 2.6), random.range(0, Math.PI), 'sand');
};

/** Cars and the sand: in one stretch a row of them planted nose down, in another a single one going under. */
const buriedCar: Archetype = {
    zone: 'desert',
    label: 'Buried car',
    weight: 1.3,
    build: (context) => (wingRandom(context.info, 'buriedCar').chance(0.6) ? plantedCars : drownedCar)(context),
};

/** A garden of hoodoos: thin spires carrying caps too big for them, low at its edges and as tall as houses at its heart. */
const desertHoodooGarden: Archetype = {
    zone: 'desert',
    label: 'Hoodoo garden',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        layTrails(context, [size / 2, size / 2], 0.9);
        const stone = wingRandom(context.info, 'hoodoos').pick(['canyonRock', 'canyonRockPale'] as const);
        for (let spire = random.integer(7, 11); spire > 0; spire--) {
            const at = freeSpot(context, 1.5, 2.2);
            if (!at) continue;

            const inward = 1 - Math.min(1, Math.hypot(at[0] - size / 2, at[1] - size / 2) / (size / 2));
            const height = 2.4 + inward * 7.5 + random.range(-0.3, 0.3);
            addHoodoo(
                context,
                {
                    position: at,
                    turns: randomTurns(random),
                    elevation: context.groundHeight(at) - 0.2,
                    pose: askew(random, Math.PI, 0.03),
                },
                height,
                0.4 + inward * 0.45,
                stone,
            );
        }
        beastAmong(context, 0.1);
    },
};

/** The turns that point a keel's tail, at its own +x, towards each side. */
const keelTurns = { e: 0, n: 1, w: 2, s: 3 } as const satisfies Record<Side, QuarterTurns>;

/**
 * Yardangs: keels of rock as long as buses that the wind has carved, lying side by side with their prows all to the
 * same wind, like a fleet run aground. The sand between them is bare, and the lanes go on into the next chunk.
 */
const yardangs: Archetype = {
    zone: 'desert',
    label: 'Yardangs',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        const wing = wingRandom(context.info, 'yardangs');
        const frame = axisFrameTowards(wing.pick(['e', 'w', 'n', 's'] as const));
        const stone = wing.pick(['canyonRock', 'canyonRockPale', 'sandstone'] as const);
        for (const across of [2.7, 8, 13.3]) {
            const [length, height] = [random.range(7, 11), random.range(2.4, 5.6)];
            const halfWidth = lerp(0.95, 1.45, (height - 2.4) / 3.2);
            const along = random.range(2.2 + length / 2, size - 2.2 - length / 2);
            const lying = frame.rect(
                [along - length / 2, along + length / 2],
                [across - halfWidth - 0.1, across + halfWidth + 0.1],
            );
            if (!context.placement.claim(lying)) continue;

            const ends = [-0.4, 0, 0.4].map((t) => context.groundHeight(frame.point(along + t * length, across)));
            const elevation = Math.min(...ends);
            addWindKeel(
                context,
                { position: frame.point(along, across), turns: keelTurns[frame.endSide], elevation },
                [length, height + Math.max(...ends) - elevation, halfWidth],
                stone,
            );
        }
    },
};

/**
 * A temple the sand has half forgotten: obelisks along the way to it, every one a little further gone than
 * the last, a pylon gate with its signs cut in rows, and through it a hall of papyrus columns with the
 * shrine at the end. The signs spell nothing.
 */
const obeliskCourt: Archetype = {
    zone: 'desert',
    label: 'Desert temple',
    weight: 1.3,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrameTowards(random.chance(0.5) ? 'e' : 's');
        const middle = size / 2;
        const gate: PropPlacement = { position: frame.point(5.2, middle), turns: frame.facingAlong(-1) };
        const [wide, deep] = [7.2, 6];
        const hall: PropPlacement = { position: frame.point(6.7 + deep / 2, middle), turns: frame.facingAlong(-1) };
        const footprints = [footprintOf(gate, templeGateSize), footprintOf(hall, [wide, deep])];
        for (const footprint of footprints) {
            context.flatten(expandRect(footprint, 1));
            context.placement.reserve(expandRect(footprint, 0.4));
        }
        const way = frame.rect([0, 4], [middle - 1.1, middle + 1.1]);
        context.placement.reserve(way);
        addTempleGate(context, gate, random.range(5.8, 7));
        addHypostyleHall(context, hall, [wide, deep]);
        addShrine(context, {
            position: frame.point(6.7 + deep - 0.9, middle),
            turns: frame.facingAlong(-1),
            elevation: 0,
        });

        const decay = randomPropDecay(random, 8);
        let gone = 0;
        for (const [along, side] of [
            [2.4, -1],
            [2.4, 1],
            [13.9, 1],
            [13.9, -1],
        ]) {
            const position = frame.point(along, middle + side * (along < middle ? 2.3 : 5.2));
            if (!context.placement.claim(rectAround(position, 0.75), { ignoreOpenEdges: true })) continue;

            context.flatten(rectAround(position, 1));
            const seed = decay.seed + gone;
            addObelisk(
                context,
                {
                    position,
                    turns: randomTurns(random),
                    pose: askew(random, 0.1, 0.03),
                    decay: gone > 1 ? { ...decay, seed, from: 0.65 - gone * 0.12, to: 1 } : 'whole',
                },
                random.range(3.6, 5),
            );
            gone++;
        }
        beastAmong(context, 0.2);
    },
};

/**
 * A caravanserai: mud walls and a tiled gate, and inside the arched galleries where the caravans slept,
 * round a court with its well and one palm. Rugs lie in rows with jars at their ends, as if they were expected.
 */
const caravanserai: Archetype = {
    zone: 'desert',
    label: 'Caravanserai',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        const axis = preferredAxis(context);
        const frame = axisFrame(axis);
        const middle = size / 2;
        const outer = rectAround([middle, middle], 5.7);
        context.flatten(expandRect(outer, 1.1));
        context.placement.reserve(expandRect(outer, 0.7));
        addCaravanserai(context, outer, { gates: axis, wall: random.pick(['adobe', 'adobe', 'sandstone'] as const) });

        addWellHead(context, { position: [middle, middle], turns: randomTurns(random), elevation: 0.03 });
        const court = random.pick([-1, 1]);
        addPalm(
            context,
            { position: frame.point(middle + court * 2.2, middle + 2.2), turns: 0, pose: askew(random, Math.PI, 0.03) },
            random.range(5, 6.5),
        );
        // Away from the gates the galleries are for sleeping: a rug, a jar or two, a lantern over them.
        for (const side of [-1, 1]) {
            const back = middle + side * 4.4;
            for (const along of [-2.6, 0, 2.6]) {
                const position = frame.point(middle + along + random.range(-0.2, 0.2), back);
                addRug(context, { position, turns: frame.axis === 'x' ? 0 : 1, elevation: 0.03 }, [2, 1.3]);
            }
            for (const along of [-4.9, 4.9])
                for (let jar = random.integer(1, 3); jar > 0; jar--)
                    addGranaryJar(
                        context,
                        {
                            position: frame.point(
                                middle + along + random.range(-0.15, 0.15),
                                middle + side * (3.5 + jar * 0.55),
                            ),
                            turns: randomTurns(random),
                            elevation: 0.03,
                        },
                        random.range(0.7, 1.15),
                    );
            const [x, z] = frame.point(middle, middle + side * 4.4);
            addHangingLantern(context, [x, 3.6, z], random.chance(0.6));
        }
    },
};

export const desertArchetypes = {
    dunes,
    drainedPool,
    sandRuins,
    stepwell,
    oasis,
    saltPan,
    waterTowerYard,
    motel,
    buriedCar,
    desertHoodooGarden,
    yardangs,
    obeliskCourt,
    caravanserai,
} satisfies Record<string, Archetype>;
