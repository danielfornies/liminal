import type { ChunkContext } from '../../construction/ChunkContext';
import type { BacklitGlass } from '../../construction/elements/backlit';
import { addPicnicShelter } from '../../construction/elements/farmBuildings';
import { addPool } from '../../construction/elements/pool';
import { drawPoolShape } from '../../construction/elements/poolShapes';
import { mound, shapeGround } from '../../construction/elements/relief';
import { addSlide } from '../../construction/elements/slides';
import { addStreetLamp } from '../../construction/props/cityProps';
import {
    addBeehives,
    addBusStop,
    addCropBed,
    addGreenhouse,
    addHayBales,
    addPlotShed,
    addPumpkins,
    addPylon,
    addScarecrow,
    addTrough,
    addWell,
    addWheelbarrow,
    type CropKind,
} from '../../construction/props/farmProps';
import { addStones } from '../../construction/props/forestProps';
import { addArmchair, addBed } from '../../construction/props/grandProps';
import { addBasin, addBathtub, addToilet } from '../../construction/props/guestProps';
import { addSofa, addTelevision, addWardrobe } from '../../construction/props/homeProps';
import {
    addBentSign,
    addDrum,
    addFenceRun,
    addLotChair,
    addParkBench,
    addPicnicTable,
    addSlabPile,
    addSwingSet,
    addTrolley,
    addTyres,
    addUtilityPole,
    addWires,
} from '../../construction/props/outdoorProps';
import { addKitchenRange } from '../../construction/props/salonProps';
import { addChangingCabin } from '../../construction/props/serviceProps';
import { addDivingBoard, addLifeguardChair, addLounger } from '../../construction/props/spaProps';
import { buildInteriorWall, type WallFinish } from '../../construction/walls';
import { expandRect, rectAround, rectCenter, subtractRects } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import { pickPiece } from '../artworks';
import type { Archetype } from './archetype';
import { beastAmong } from './cave';
import { freeSpot, gravelLane } from './openLand';
import {
    type AxisFrame,
    anyWay,
    askew,
    axisFrame,
    fixtureState,
    footprintOf,
    layTrails,
    nudged,
    preferredAxis,
    randomTurns,
    turnsToward,
} from './recipes';

/** Concrete slabs dropped wherever the ground is free, each turned however it landed. */
const scatterSlabs = (context: ChunkContext, count: number): void => {
    const { random, size } = context;
    for (let attempt = 0, placed = 0; attempt < count * 4 && placed < count; attempt++) {
        const position: Vec2 = [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)];
        const turns = randomTurns(random);
        const footprint = turns % 2 ? rectAround(position, 1.3, 2.1) : rectAround(position, 2.1, 1.3);
        if (!context.placement.claim(footprint)) continue;

        addSlabPile(context, { position, turns, pose: askew(random, 0.2) });
        placed++;
    }
};

/** What gets dumped on waste ground: tyres, a trolley, a chair, drums, a run of fence, a bent sign. */
const litter = (context: ChunkContext, count: number): void => {
    const { random, size } = context;
    const kinds = {
        tyres: { radius: 0.55, draw: addTyres },
        trolley: { radius: 0.8, draw: addTrolley },
        chair: { radius: 0.5, draw: addLotChair },
        chairs: {
            radius: 0.5,
            draw: (c: ChunkContext, at: PropPlacement) => {
                addLotChair(c, at);
                // A second, a little way off, as if someone had sat across from the first.
                const [x, z] = at.position;
                const other: Vec2 = [x + random.range(-0.9, 0.9), z + random.range(-0.9, 0.9)];
                if (c.placement.claim(rectAround(other, 0.5))) addLotChair(c, anyWay(random, other));
            },
        },
        bench: { radius: 1.1, draw: (c: ChunkContext, at: PropPlacement) => addParkBench(c, at, random.range(1.4, 2)) },
        picnic: { radius: 1.5, draw: addPicnicTable },
        drum: { radius: 0.6, draw: addDrum },
        barrow: { radius: 0.8, draw: addWheelbarrow },
        trough: { radius: 1.5, draw: addTrough },
        bales: { radius: 1.8, draw: addHayBales },
        pumpkins: { radius: 0.9, draw: addPumpkins },
        scarecrow: { radius: 0.5, draw: addScarecrow },
        sign: { radius: 0.3, draw: addBentSign },
        fence: {
            radius: 2.4,
            draw: (c: ChunkContext, at: PropPlacement) => addFenceRun(c, at, random.range(2.4, 5)),
        },
    };
    for (let attempt = 0, placed = 0; attempt < count * 5 && placed < count; attempt++) {
        const kind = kinds[random.pick(Object.keys(kinds) as (keyof typeof kinds)[])];
        const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
        if (!context.placement.claim(rectAround(position, kind.radius), { borderMargin: 0.3 })) continue;

        kind.draw(context, anyWay(random, position));
        placed++;
    }
};

/**
 * Waste ground where somebody carried a sitting room out and set it up round a fire in a drum: the sofa, the
 * armchairs and the television all facing in, a rug under them, a path across the lot and its one lamp.
 */
const emptyLot: Archetype = {
    zone: 'field',
    label: 'Empty lot',
    weight: 2,
    build: (context) => {
        const { size, random, mesh } = context;
        const frame = axisFrame(preferredAxis(context));
        const side = random.pick([-1, 1]);
        const pathAcross = size / 2 + side * random.range(4.4, 5.4);
        gravelLane(context, frame, pathAcross);
        const room: Vec2 = frame.point(size / 2 + random.range(-2, 2), size / 2 - side * 1.6);
        context.flatten(rectAround(room, 3.2));
        context.placement.reserve(rectAround(room, 3.2));
        const at = (angle: number, reach: number): PropPlacement => {
            const position: Vec2 = [room[0] + Math.sin(angle) * reach, room[1] + Math.cos(angle) * reach];
            return {
                position,
                turns: turnsToward([room[0] - position[0], room[1] - position[1]]),
                pose: askew(random, 0.2),
            };
        };
        mesh.level('kilim', rectAround(room, 2.2, 1.6), 0.02);
        const turn = random.range(0, Math.PI * 2);
        addSofa(context, at(turn, 2.3));
        addArmchair(context, at(turn + 1.7, 2.1));
        addArmchair(context, at(turn - 1.7, 2.1));
        addTelevision(context, at(turn + Math.PI, 2.2), true);
        addDrum(context, { position: room, turns: 0 });
        context.addLight([room[0], 1.2, room[1]], { color: 0xff8a3c, candela: 9, behavior: { kind: 'fire' } });
        const poles = [3, 13].map((along) => frame.point(along, pathAcross + side * 1.6));
        if (poles.every((position) => context.placement.claim(rectAround(position, 0.25), { borderMargin: 0.3 }))) {
            const [a, b] = poles.map((position) =>
                addUtilityPole(context, {
                    position,
                    turns: frame.axis === 'x' ? 1 : 0,
                    pose: askew(random, 0.03, 0.03),
                }),
            );
            addWires(context, a, b, 0.8);
        }
        const lamp = frame.point(random.range(4, 12), pathAcross - side * 1.2);
        if (context.placement.claim(rectAround(lamp, 0.3)))
            addStreetLamp(
                context,
                { position: lamp, turns: frame.facingAcross(side > 0 ? -1 : 1), pose: askew(random, 0.05, 0.04) },
                { state: fixtureState(random, { flickering: 0.25, dead: 0.25 }), height: 5 },
            );
        context.addSight(room, 2.5, 'tender');
    },
};

/**
 * On a slope a ruin's pad may not quite reach the ends of a wall from `from` to `to`: where the ground
 * falls below the floor plane, the wall's foot goes down into it.
 */
const footInGround = (context: ChunkContext, from: Vec2, to: Vec2): { bottom?: number } => {
    const lowest = Math.min(
        ...[0, 0.25, 0.5, 0.75, 1].map((t) =>
            context.groundHeight([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]),
        ),
    );
    return lowest < 0.02 ? { bottom: Math.min(0, lowest) - 0.3 } : {};
};

const panelRuins: Archetype = {
    zone: 'field',
    label: 'Unfinished block',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const [halfAlong, halfAcross] = [random.range(3.2, 4.4), random.range(2.4, 3.2)];
        const footprint: Rect = frame.rect(
            [middle - halfAlong, middle + halfAlong],
            [middle - halfAcross, middle + halfAcross],
        );
        context.flatten(expandRect(footprint, 0.6));
        context.placement.reserve(expandRect(footprint, 0.4));
        context.mesh.level('concrete', expandRect(footprint, 0.3), 0.03);
        const finish: WallFinish = { lower: 'panelConcrete', upper: 'panelConcrete', wainscotHeight: 0 };
        const corners: Vec2[] = [
            [footprint.x0, footprint.z0],
            [footprint.x1, footprint.z0],
            [footprint.x1, footprint.z1],
            [footprint.x0, footprint.z1],
        ];
        corners.forEach((corner, index) => {
            if (random.chance(0.25)) return;

            const next = corners[(index + 1) % 4];
            const length = Math.hypot(next[0] - corner[0], next[1] - corner[1]);
            const door = random.range(0.8, length - 2.2);
            const height = random.pick([1.4, 2.2, 2.8, 2.8, 4.2, 5.6]);
            const low = corner[1] === next[1] ? Math.min(corner[0], next[0]) : Math.min(corner[1], next[1]);
            buildInteriorWall(context, corner, next, {
                thickness: 0.22,
                ...footInGround(context, corner, next),
                height,
                finish,
                openings: random.chance(0.6) ? [{ start: low + door, end: low + door + 1.2, height: 2.2 }] : [],
            });
            for (let rebar = random.integer(1, 6); rebar > 0; rebar--) {
                const t = random.range(0.05, 0.95);
                const [x, z] = [corner[0] + (next[0] - corner[0]) * t, corner[1] + (next[1] - corner[1]) * t];
                context.mesh.tube(
                    'metalRust',
                    [x, height, z],
                    [x + random.range(-0.15, 0.15), height + random.range(0.4, 0.9), z + random.range(-0.15, 0.15)],
                    0.012,
                    4,
                );
            }
        });
        scatterSlabs(context, random.integer(1, 4));
        litter(context, random.integer(2, 6));
        if (random.chance(0.5)) {
            const position = frame.point(random.pick([2, size - 2]), random.pick([2.5, size - 2.5]));
            if (context.placement.claim(rectAround(position, 0.3)))
                addStreetLamp(
                    context,
                    { position, turns: randomTurns(random), pose: askew(random, Math.PI, 0.1) },
                    { state: 'dead', height: random.range(4, 5.5) },
                );
        }
    },
};

/** The widest a monument may stand, half its footprint, so a walk round it stays open on every side. */
const monumentReach = 4.4;

/**
 * A lot given over to one enormous thing: a figure as tall as the blocks, a head or a hand the size of a
 * house, standing in the waste ground with a gravel path worn past its feet. It goes down first, in the
 * open middle, and the poles and slabs find what room is left.
 */
const monument: Archetype = {
    zone: 'field',
    label: 'Monument',
    weight: 1.4,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const pathSide = random.chance(0.5) ? 1 : -1;
        const pathAcross = size / 2 + pathSide * random.range(5.2, 5.8);
        const middle: Vec2 = frame.point(size / 2 + random.range(-1, 1), size / 2 - pathSide * random.range(0.4, 1));
        const piece = [0, 1, 2, 3]
            .map((attempt) => pickPiece(context, random, attempt < 3 ? 'monumental' : 'colossal'))
            .find((candidate) => candidate && Math.max(...candidate.half) <= monumentReach);
        if (piece) {
            const turns = frame.facingAcross(pathSide > 0 ? 1 : -1);
            const half: Vec2 = turns % 2 ? [piece.half[1], piece.half[0]] : piece.half;
            const footprint = expandRect(rectAround(middle, half[0], half[1]), 0.4);
            context.flatten(footprint);
            context.placement.reserve(footprint);
            piece.draw({ position: middle, turns });
            context.addSight(middle, Math.max(...piece.half), piece.tone, piece.motif);
        }
        const path = frame.rect([0, size], [pathAcross - 0.7, pathAcross + 0.7]);
        context.flatten(path);
        context.mesh.level('gravel', frame.rect([1.6, size - 1.6], [pathAcross - 0.7, pathAcross + 0.7]), 0.012);
        context.placement.reserve(expandRect(path, 0.3));
        const lamp = frame.point(random.range(3, 13), pathAcross - pathSide * 1.3);
        if (random.chance(0.6) && context.placement.claim(rectAround(lamp, 0.3)))
            addStreetLamp(
                context,
                { position: lamp, turns: frame.facingAcross(pathSide > 0 ? 1 : -1), pose: askew(random, 0.05, 0.04) },
                { state: fixtureState(random, { flickering: 0.3, dead: 0.4 }), height: 5 },
            );
        // A bench by the path, set to look up at it.
        const seat = frame.point(random.range(3, 13), pathAcross - pathSide * 1.4);
        if (random.chance(0.6) && context.placement.claim(rectAround(seat, 1, 0.4)))
            addParkBench(
                context,
                { position: seat, turns: frame.facingAcross(pathSide > 0 ? -1 : 1), pose: askew(random, 0.1) },
                random.range(1.5, 2),
            );
        scatterSlabs(context, random.integer(0, 3));
        litter(context, random.integer(2, 5));
    },
};

/** A hub for a lot's trails, off the middle of the chunk by up to `shift`. */
const hubOf = (context: ChunkContext, shift = 2.5): Vec2 => [
    context.size / 2 + context.random.range(-shift, shift),
    context.size / 2 + context.random.range(-shift, shift),
];

/** A stair still climbing to a landing that is not there, in the frame of its house. */
const drawStairToNothing = (context: ChunkContext): void => {
    const { mesh } = context;
    for (let step = 0; step < 9; step++) {
        const [x, y] = [-0.75 + step * 0.3, (step + 1) * 0.22];
        mesh.box('plankOld', [x, y - 0.07, -0.55], [x + 0.32, y, 0.55]);
        mesh.box('deadwood', [x + 0.1, 0, 0.45], [x + 0.18, y - 0.07, 0.53], ['bottom']);
    }
    context.addBoxCollider({ x0: -0.75, z0: -0.55, x1: 2, z1: 0.55 });
};

/**
 * A house pulled down and left as its floor: brick stubs round each room, and in each room what stood there,
 * the bath on its tiles, the cooker against the kitchen wall, the armchair turned to the television, the bed,
 * and the stair still climbing to nothing.
 */
const demolishedHouse: Archetype = {
    zone: 'field',
    label: 'Pulled-down house',
    weight: 2.6,
    build: (context) => {
        const { size, random, mesh } = context;
        const turns = randomTurns(random);
        const middle = size / 2;
        const house: Rect = { x0: middle - 5.2, z0: middle - 4.2, x1: middle + 5.2, z1: middle + 4.2 };
        context.flatten(expandRect(house, 0.6));
        context.placement.reserve(expandRect(house, 0.3));
        context.withFrame({ position: [middle, middle], turns, decay: 'whole' }, () => {
            const stub = (x0: number, z0: number, x1: number, z1: number) => {
                const length = Math.max(x1 - x0, z1 - z0);
                const alongX = x1 - x0 > z1 - z0;
                // Broken off at every height, a brick or two or a length of wall to the waist.
                for (let at = 0; at < length - 0.05; at += 0.55) {
                    const end = Math.min(length, at + 0.55);
                    const height = random.chance(0.1) ? random.range(1.1, 1.9) : random.range(0.14, 0.65);
                    const [a, b, c, d] = alongX ? [x0 + at, z0, x0 + end, z1] : [x0, z0 + at, x1, z0 + end];
                    mesh.box('fieldBrick', [a, 0, b], [c, height, d], ['bottom']);
                    context.addBoxCollider({ x0: a, z0: b, x1: c, z1: d }, { top: height });
                }
            };
            // Outer walls with their front and back doors gone, and the walls between the rooms.
            for (const z of [-3.6, 3.38]) {
                stub(-4.6, z, -0.8, z + 0.22);
                stub(0.8, z, 4.6, z + 0.22);
            }
            for (const x of [-4.6, 4.38]) {
                stub(x, -3.6, x + 0.22, -0.7);
                stub(x, 0.7, x + 0.22, 3.6);
            }
            stub(-4.4, -0.11, -2, 0.11);
            stub(2, -0.11, 4.4, 0.11);
            stub(-0.11, -3.4, 0.11, -1.7);
            stub(-0.11, 1.7, 0.11, 3.4);
            // Floors: linoleum in the kitchen, tiles in the bathroom, a carpet where they sat, boards in the bedroom.
            mesh.level('hexFloor', { x0: -4.38, z0: -3.38, x1: -0.11, z1: -0.11 }, 0.015);
            mesh.level('coping', { x0: 0.11, z0: -3.38, x1: 4.38, z1: -0.11 }, 0.015);
            mesh.level('kilim', { x0: -3.9, z0: 0.6, x1: -0.8, z1: 3 }, 0.022);
            mesh.level('plankOld', { x0: 0.11, z0: 0.11, x1: 4.38, z1: 3.38 }, 0.018);
            addKitchenRange(context, { position: [-3.2, -2.9], turns: 0 });
            addLotChair(context, { position: [-1.4, -1.5], turns: 3, pose: askew(random, 0.6) });
            addPicnicTable(context, { position: [-2.3, -1.4], turns: 1 });
            addBathtub(context, { position: [2.9, -2.8], turns: 0 });
            addToilet(context, { position: [0.8, -2.8], turns: 0 });
            addBasin(context, { position: [3.9, -1.2], turns: 3 });
            addArmchair(context, { position: [-3.2, 1.8], turns: 1, pose: askew(random, 0.2) });
            addArmchair(context, { position: [-2.3, 2.6], turns: 2, pose: askew(random, 0.2) });
            addTelevision(context, { position: [-0.9, 1.6], turns: 3 }, true);
            addBed(context, { position: [3.1, 1.9], turns: 0 }, 'linen');
            addWardrobe(context, { position: [0.65, 2.7], turns: 1 });
            drawStairToNothing(context);
        });
        // Where its front garden was: the gate posts, the path, a lamp at the kerb.
        const lamp = freeSpot(context, 0.4, 2.2);
        if (lamp)
            addStreetLamp(
                context,
                { position: lamp, turns: randomTurns(random), pose: askew(random, 0.3, 0.05) },
                { state: fixtureState(random, { flickering: 0.5, dead: 0.2 }), height: 5 },
            );
    },
};

/**
 * A playground sunk in a hollow of the grass, banked all round so that it shows only from its lip: the swings,
 * the slide, the roundabout and the climbing frame on their red tarmac, benches looking down into it.
 */
const sunkPlayground: Archetype = {
    zone: 'field',
    label: 'Sunken playground',
    weight: 2,
    build: (context) => {
        const { size, random, mesh } = context;
        const middle = size / 2;
        const depth = random.range(1.7, 2.1);
        shapeGround(context, [mound([middle, middle], 7.6, -depth)], [0.3, 1.6]);
        const turn = random.range(0, Math.PI * 2);
        const spot = (angle: number, reach: number): Vec2 => [
            middle + Math.cos(turn + angle) * reach,
            middle + Math.sin(turn + angle) * reach,
        ];
        context.placement.reserve(rectAround([middle, middle], 4.6));
        const facing = (at: Vec2): PropPlacement => ({
            position: at,
            turns: turnsToward([middle - at[0], middle - at[1]]),
        });
        addSwingSet(context, facing(spot(0, 2.9)));
        addSlide(context, {
            top: spot(2.2, 3.4),
            heading: turn + 2.2 + Math.PI,
            length: 3,
            from: context.groundHeight(spot(2.2, 3.4)) + 1.7,
            to: context.groundHeight(spot(2.2, 0.5)) + 0.25,
            width: 0.7,
            material: 'paintRed',
        });
        // The roundabout, its bars painted turn about.
        const wheel = spot(4.2, 2.3);
        const ground = context.groundHeight(wheel);
        mesh.cylinder('blockPanelBlue', wheel, 1.2, [ground, ground + 0.22], { segments: 14 });
        for (let bar = 0; bar < 6; bar++) {
            const angle = (bar / 6) * Math.PI * 2;
            const [x, z] = [wheel[0] + Math.cos(angle) * 1.05, wheel[1] + Math.sin(angle) * 1.05];
            mesh.tube(bar % 2 ? 'paintRed' : 'sunYellow', [x, ground + 0.2, z], [x, ground + 0.95, z], 0.025, 5);
            mesh.tube('metalPaint', [x, ground + 0.95, z], [wheel[0], ground + 0.95, wheel[1]], 0.022, 5);
        }
        context.addCircleCollider(wheel, 1.2);
        for (const angle of [1.1, 3.3, 5.3]) {
            const at = spot(angle, 6);
            if (context.placement.claim(rectAround(at, 0.9), { borderMargin: 0.3 }))
                addParkBench(context, facing(at), 1.6);
        }
        context.addSight([middle, middle], 3.5, 'sombre');
    },
};

/** Crates and a ladder left where the pickers stopped: a few cardboard boxes, some tipped, fruit spilled. */
const crates = (context: ChunkContext, count: number): void => {
    const { random, mesh } = context;
    for (let each = 0; each < count; each++) {
        const at = freeSpot(context, 0.7, 2);
        if (!at) continue;

        const ground = context.groundHeight(at);
        const tipped = random.chance(0.3);
        mesh.orientedBox(
            random.pick(['cardboard', 'woodPanel', 'deadwood'] as const),
            [at[0], ground + 0.2, at[1]],
            [0.55, 0.38, 0.4],
            [tipped ? random.range(0.4, 1) : 0, random.range(0, 3), 0],
            0.01,
        );
        context.addCircleCollider(at, 0.3);
        for (let fruit = random.integer(0, 4); fruit > 0; fruit--)
            mesh.sphere(
                random.pick(['fruitRed', 'fruitYellow'] as const),
                [at[0] + random.range(-0.6, 0.6), ground + 0.05, at[1] + random.range(-0.6, 0.6)],
                0.05,
                5,
            );
    }
};

const glasshouseGlass = [
    'backlitMilk',
    'backlitMilk',
    'backlitPanes',
    'backlitPanesWarm',
    'backlitDappled',
] as const satisfies readonly BacklitGlass[];

/**
 * A glasshouse in a lot: panes of milky glass lit from behind as if the whole sun were standing outside
 * them, benches of pots inside, beds of cabbages and beans round it, a rain barrel under a gutter.
 */
const glasshouse: Archetype = {
    zone: 'field',
    label: 'Glasshouse',
    weight: 1.8,
    build: (context) => {
        const { size, random } = context;
        const houses = random.integer(1, 2);
        const glass = random.pick(glasshouseGlass);
        for (let each = 0; each < houses; each++) {
            let length = random.range(3.6, 6.2);
            for (let attempt = 0; attempt < 30; attempt++, length = Math.max(3, length * 0.97)) {
                const reach = (length + 0.6) / 2 + 1;
                const position: Vec2 = [random.range(reach, size - reach), random.range(reach, size - reach)];
                const placement: PropPlacement = { position, turns: randomTurns(random) };
                const footprint = footprintOf(placement, [length + 0.6, 3.4]);
                if (!context.placement.claim(footprint, { borderMargin: 0.5 })) continue;

                context.flatten(footprint);
                addGreenhouse(context, nudged(random, placement, 0.04), length, glass);
                break;
            }
        }
        layTrails(context, hubOf(context), 0.9);
        const crops: CropKind[] = ['cabbage', 'beans', 'pumpkin', 'corn'];
        for (let bed = random.integer(1, 3); bed > 0; bed--) {
            const length = random.range(2.6, 4);
            const placement: PropPlacement = {
                position: [random.range(3, size - 3), random.range(3, size - 3)],
                turns: randomTurns(random),
            };
            const footprint = footprintOf(placement, [length, 1.6]);
            if (context.placement.claim(footprint)) {
                context.flatten(footprint);
                addCropBed(context, placement, length, 1.5, random.pick(crops));
            }
        }
        crates(context, random.integer(0, 2));
        const barrow = freeSpot(context, 0.8, 2);
        if (barrow && random.chance(0.5)) addWheelbarrow(context, anyWay(random, barrow));
    },
};

/**
 * A line of lattice pylons marching across the lot with their wires sagging between, a gravel path under
 * them. One in three has lost its wires. A bus shelter stands beside the path, and no bus comes.
 */
const pylonLine: Archetype = {
    zone: 'field',
    label: 'Pylon line',
    weight: 1.8,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const across = random.range(4.5, size - 4.5);
        const pathAcross = across > size / 2 ? across - 5.4 : across + 5.4;
        gravelLane(context, frame, pathAcross);
        const height = random.range(13, 18);
        const anchors = [3.4, size - 3.4].map((along) => {
            const position = frame.point(along, across);
            if (!context.placement.claim(rectAround(position, 2.2))) return undefined;

            context.flatten(rectAround(position, 2));
            return addPylon(
                context,
                { position, turns: frame.axis === 'x' ? 0 : 1, pose: askew(random, 0.02) },
                height,
            );
        });
        const [a, b] = anchors;
        if (a && b && random.chance(0.67)) addWires(context, a, b, random.range(1.2, 2));
        const stop = frame.point(random.range(4, size - 4), pathAcross + (across > size / 2 ? 1.8 : -1.8));
        if (random.chance(0.75) && context.placement.claim(rectAround(stop, 1.9, 1)))
            addBusStop(context, {
                position: stop,
                turns: frame.facingAcross(across > size / 2 ? 1 : -1),
                pose: askew(random, 0.05),
            });
        litter(context, random.integer(1, 4));
        beastAmong(context, 0.08);
    },
};

/**
 * One allotment on its `ground`, fenced off from its neighbours: a shed in a corner away from the lane, long
 * beds side by side with a trodden way between them, each with its own crop, and whatever its keeper left.
 */
const layPlot = (context: ChunkContext, frame: AxisFrame, ground: { along: Vec2; across: Vec2 }): void => {
    const { random, size } = context;
    const { along, across } = ground;
    const outward = across[0] < size / 2 ? -1 : 1;
    const back = outward < 0 ? across[0] : across[1];
    const shed = frame.point(random.pick([along[0] + 1.2, along[1] - 1.2]), back - outward * 1.1);
    if (context.placement.claim(rectAround(shed, 1.15), { borderMargin: 0.3 })) {
        context.flatten(rectAround(shed, 1.3));
        addPlotShed(context, {
            position: shed,
            turns: frame.facingAcross(outward < 0 ? 1 : -1),
            pose: askew(random, 0.05),
        });
    }
    const crops: CropKind[] = ['cabbage', 'corn', 'wheat', 'sunflower', 'beans', 'pumpkin'];
    const [near, far] = outward < 0 ? [across[0] + 2.5, across[1]] : [across[0], across[1] - 2.5];
    const length = far - near;
    for (let bed = along[0] + 0.75; bed < along[1] - 0.6; bed += 1.85) {
        const position = frame.point(bed, (near + far) / 2);
        const placement: PropPlacement = { position, turns: frame.axis === 'x' ? 1 : 0 };
        const footprint = footprintOf(placement, [length, 1.2]);
        if (!context.placement.claim(footprint, { borderMargin: 0.3 })) continue;

        context.flatten(footprint);
        addCropBed(context, placement, length, 1.1, random.pick(crops));
        if (random.chance(0.12))
            addScarecrow(context, { position, turns: randomTurns(random), pose: askew(random, 0.5, 0.1) });
    }
};

/**
 * Allotments: four plots about the crossing of two trodden lanes, each with its shed, its long beds of one
 * crop apiece and a fence at its back, a well or a tap where the lanes meet, bees, a barrow. Nobody is
 * working them.
 */
const allotments: Archetype = {
    zone: 'field',
    label: 'Allotments',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        gravelLane(context, frame, middle, 0.8);
        gravelLane(context, axisFrame(frame.axis === 'x' ? 'z' : 'x'), middle, 0.8);
        const [inner, outer] = [middle - 1.3, 1.1];
        for (const along of [
            [outer, inner],
            [size - inner, size - outer],
        ] as Vec2[])
            for (const across of [
                [outer, inner],
                [size - inner, size - outer],
            ] as Vec2[])
                layPlot(context, frame, { along, across });
        for (const make of [
            (at: Vec2) => addWell(context, { position: at, turns: randomTurns(random) }),
            (at: Vec2) => addWheelbarrow(context, anyWay(random, at)),
            (at: Vec2) => addBeehives(context, { position: at, turns: randomTurns(random) }, random.integer(2, 4)),
            (at: Vec2) => addPumpkins(context, { position: at, turns: 0 }),
        ]) {
            const at = freeSpot(context, 0.9, 1.4);
            if (at && random.chance(0.8)) make(at);
        }
    },
};

/**
 * A picnic place: a table under a shingled shelter, two more in the open, a ring of fire stones between them,
 * rugs spread and abandoned, a well, the grass worn bare.
 */
const picnicSite: Archetype = {
    zone: 'field',
    label: 'Picnic site',
    weight: 1.6,
    build: (context) => {
        const { size, random, mesh } = context;
        const frame = axisFrame(preferredAxis(context));
        const hub = hubOf(context, 1);
        const shelterSide = random.pick([-1, 1]);
        const shelter: PropPlacement = {
            position: frame.point(size / 2 + random.range(-1.5, 1.5), size / 2 + shelterSide * 4.6),
            turns: frame.axis === 'x' ? 0 : 1,
        };
        const roof = footprintOf(shelter, [5.4, 3.6]);
        // Claimed ahead of the trails, which would otherwise take the ground from under it.
        if (context.placement.claim(roof, { borderMargin: 0.8 })) {
            context.flatten(expandRect(roof, 0.6));
            addPicnicShelter(context, shelter, [5.4, 3.6]);
            addPicnicTable(context, { position: shelter.position, turns: shelter.turns });
        }
        for (const angle of [-0.75, 0.75]) {
            const position = frame.point(
                size / 2 + Math.sin(angle) * 5.2,
                size / 2 - shelterSide * Math.cos(angle) * 5.2,
            );
            if (context.placement.claim(rectAround(position, 1.4)))
                addPicnicTable(context, {
                    position,
                    turns: turnsToward([hub[0] - position[0], hub[1] - position[1]]),
                    pose: askew(random, 0.1),
                });
        }
        layTrails(context, hub, 0.9);
        context.flatten(rectAround(hub, 2));
        addStones(context, { position: hub, turns: 0, pose: askew(random, Math.PI) });
        for (let rug = random.integer(1, 3); rug > 0; rug--) {
            const at = freeSpot(context, 1.1, 2.5);
            if (!at) continue;

            const [x, z] = at;
            const ground = context.groundHeight(at);
            mesh.orientedBox(
                random.pick(['tartan', 'tartanBlue', 'kilim', 'ticking'] as const),
                [x, ground + 0.015, z],
                [1.5, 0.02, 1.1],
                [0, random.range(0, 3), 0],
            );
            if (random.chance(0.5))
                mesh.cylinder('woodPanel', [x + 0.2, z], 0.2, [ground, ground + 0.22], { segments: 8 });
        }
        const well = freeSpot(context, 1.2, 2.5);
        if (well && random.chance(0.5)) addWell(context, { position: well, turns: 0 });
        litter(context, random.integer(2, 6));
    },
};

/** A bus stop on a lane through the lots: the shelter, a bench, a bin, a pole with its sign and a lamp that has failed. */
const busStop: Archetype = {
    zone: 'field',
    label: 'Bus stop',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const across = random.range(5, size - 5);
        gravelLane(context, frame, across, 0.9);
        const side = across > size / 2 ? -1 : 1;
        const stop = frame.point(random.range(4, size - 4), across - side * 2);
        const turns = frame.facingAcross(side > 0 ? 1 : -1);
        if (context.placement.claim(rectAround(stop, 2, 1.4)))
            addBusStop(context, { position: stop, turns, pose: askew(random, 0.05) });
        const lamp = frame.point(random.range(3, size - 3), across + side * 1.6);
        if (context.placement.claim(rectAround(lamp, 0.3)))
            addStreetLamp(
                context,
                { position: lamp, turns: frame.facingAcross(side > 0 ? -1 : 1), pose: askew(random, 0.06, 0.04) },
                { state: fixtureState(random, { flickering: 0.2, dead: 0.6 }), height: 5 },
            );
        if (random.chance(0.5)) {
            const seat = frame.point(random.range(3, size - 3), across + side * 1.5);
            if (context.placement.claim(rectAround(seat, 1.1, 0.5)))
                addParkBench(
                    context,
                    { position: seat, turns: frame.facingAcross(side > 0 ? -1 : 1) },
                    random.range(1.4, 2),
                );
        }
        scatterSlabs(context, random.integer(0, 2));
        litter(context, random.integer(2, 6));
        beastAmong(context, 0.08);
    },
};

/**
 * What stands round a lido's pool over `ends` along and `across` its frame: a diving board at the deep end,
 * over water rather than over the deck a `notch` leaves there, loungers along one side, the lifeguard's
 * chair and the changing cabins along the other.
 */
const furnishLido = (
    context: ChunkContext,
    frame: AxisFrame,
    { ends, across, notch }: { ends: Vec2; across: Vec2; notch?: Rect },
): void => {
    const { random, size } = context;
    const middle = size / 2;
    const centre = (across[0] + across[1]) / 2;
    const width = across[1] - across[0];
    const cut = notch && rectCenter(notch);
    const notched = cut && (frame.axis === 'x' ? cut[1] : cut[0]);
    const boardAcross = notched === undefined ? centre : notched > centre ? centre - width / 4 : centre + width / 4;
    const base = ends[1] + 1.15;
    if (context.placement.claim(frame.rect([base - 0.35, base + 0.45], [boardAcross - 0.4, boardAcross + 0.4])))
        addDivingBoard(context, { position: frame.point(base, boardAcross), turns: frame.facingAlong(-1) });
    const lounging = across[0] - 1.85;
    for (let along = ends[0] + 1.2; along < ends[1] - 1; along += random.range(1.4, 1.9)) {
        const rect = frame.rect([along - 0.45, along + 0.45], [lounging - 1, lounging + 1]);
        if (random.chance(0.75) && context.placement.claim(rect))
            addLounger(context, {
                position: frame.point(along, lounging),
                turns: frame.facingAcross(1),
                pose: askew(random, 0.15),
            });
    }
    const chair = frame.point(middle + random.range(-1.5, 1.5), across[1] + 1.4);
    if (context.placement.claim(rectAround(chair, 0.6)))
        addLifeguardChair(context, { position: chair, turns: frame.facingAcross(-1) });
    const backs = across[1] + 1.5 + 1.45;
    for (let along = ends[0] + 0.6; along < ends[1] - 0.6; along += 1.15) {
        const rect = frame.rect([along - 0.55, along + 0.55], [backs - 1.35, backs]);
        if (context.placement.claim(rect))
            addChangingCabin(context, { position: frame.point(along, backs), turns: frame.facingAcross(-1) });
    }
};

/**
 * An open-air lido left to the weather: a pool sunk in a paved deck, an L, a kidney or an hourglass as
 * often as a box, often shallow at the steps and deep at the far end, a diving board over the deep end,
 * loungers along one side, a lifeguard's chair and a row of changing cabins facing the water.
 */
const lido: Archetype = {
    zone: 'field',
    label: 'Open-air lido',
    weight: 1.2,
    build: (context) => {
        const { size, random, mesh } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const [length, width] = [random.range(8, 10), random.range(5, 6.2)];
        const centre = middle + random.range(-0.8, 0.8);
        const [ends, across]: [Vec2, Vec2] = [
            [middle - length / 2, middle + length / 2],
            [centre - width / 2, centre + width / 2],
        ];
        const pool = frame.rect(ends, across);
        const deck = expandRect(pool, 1.5);
        context.flatten(expandRect(deck, 0.8));
        const depth = random.range(1.8, 2.3);
        const shape = drawPoolShape(random, pool, { depth, coping: 0.45, stepsFrom: frame.startSide });
        addPool(context, pool, {
            depth,
            copingWidth: 0.45,
            stepsFrom: frame.startSide,
            underwaterLights: false,
            shape,
            surround: 'coping',
        });
        for (const strip of subtractRects(deck, [expandRect(pool, 0.45)])) mesh.level('coping', strip, 0.012);
        furnishLido(context, frame, { ends, across, notch: shape.plan.kind === 'box' ? shape.plan.notch : undefined });
        const lamp = frame.point(random.pick([ends[0] - 2, ends[1] + 2.2]), across[0] - 1.2);
        if (context.placement.claim(rectAround(lamp, 0.4)))
            addStreetLamp(
                context,
                { position: lamp, turns: frame.facingAcross(1), pose: askew(random, 0.05, 0.04) },
                { state: fixtureState(random, { flickering: 0.3, dead: 0.5 }), height: 5 },
            );
        litter(context, random.integer(2, 6));
    },
};

export const fieldArchetypes = {
    emptyLot,
    panelRuins,
    monument,
    demolishedHouse,
    sunkPlayground,
    glasshouse,
    pylonLine,
    allotments,
    picnicSite,
    busStop,
    lido,
} satisfies Record<string, Archetype>;
