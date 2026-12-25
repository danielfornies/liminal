import type { ChunkContext } from '../../construction/ChunkContext';
import type { BacklitGlass } from '../../construction/elements/backlit';
import { addPicnicShelter } from '../../construction/elements/farmBuildings';
import { polar } from '../../construction/elements/organic';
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
    addPlotShed,
    addPylon,
    addScarecrow,
    addWell,
    type CropKind,
} from '../../construction/props/farmProps';
import { addStones } from '../../construction/props/forestProps';
import { addArmchair, addBed } from '../../construction/props/grandProps';
import { addBasin, addBathtub, addToilet } from '../../construction/props/guestProps';
import { addSofa, addTelevision, addWardrobe } from '../../construction/props/homeProps';
import {
    addDrum,
    addLotChair,
    addParkBench,
    addPicnicTable,
    addSwingSet,
    addUtilityPole,
    addWires,
} from '../../construction/props/outdoorProps';
import { addKitchenRange } from '../../construction/props/salonProps';
import { addChangingCabin } from '../../construction/props/serviceProps';
import { addDivingBoard, addLifeguardChair, addLounger } from '../../construction/props/spaProps';
import { expandRect, rectAround, rectCenter, subtractRects } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import { pickPiece } from '../artworks';
import type { Archetype } from './archetype';
import { freeSpot, gravelLane } from './openLand';
import {
    type AxisFrame,
    askew,
    axisFrame,
    fixtureState,
    footprintOf,
    preferredAxis,
    randomTurns,
    turnsToward,
    twinsIn,
} from './recipes';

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

/** How the frame of an unfinished block is set out: columns this far apart, so many metres from floor to floor. */
const carcass = { bay: 16 / 3, storey: 3.05, column: 0.21, slab: 0.24, reach: 0.55 } as const;

/** One floor slab of an unfinished block and the ends of its steel, `top` metres up. */
const pourSlab = (context: ChunkContext, frame: AxisFrame, across: Vec2, top: number): void => {
    const { mesh, size, random } = context;
    const { x0, z0, x1, z1 } = frame.rect([0, size], across);
    mesh.box('concrete', [x0, top - carcass.slab, z0], [x1, top, z1]);
    for (const [edge, out] of [
        [across[0], -1],
        [across[1], 1],
    ])
        for (let along = 0.6; along < size; along += 1.6) {
            const [from, to] = [frame.point(along, edge), frame.point(along, edge + out * random.range(0.2, 0.5))];
            const height = top - carcass.slab / 2;
            mesh.tube('metalRust', [from[0], height, from[1]], [to[0], height - 0.05, to[1]], 0.014, 4);
        }
};

/**
 * A block of flats that stopped at its frame: columns and floors of bare concrete and nothing else, open on every side,
 * a storey higher here than there and running on into the next lot. Steel stands out of the tops of the columns, waiting
 * for a floor nobody poured, and one work lamp is still on under the first.
 */
const panelRuins: Archetype = {
    zone: 'field',
    label: 'Unfinished block',
    weight: 2,
    build: (context) => {
        const { size, random, mesh } = context;
        const frame = axisFrame(preferredAxis(context));
        const across: Vec2 = [size / 2 - carcass.bay - carcass.reach, size / 2 + carcass.bay + carcass.reach];
        const rows = [-1, 0, 1].map((row) => size / 2 + row * carcass.bay);
        const storeys = random.integer(2, 5);
        context.flatten(expandRect(frame.rect([1, size - 1], across), 0.4));
        mesh.level('concrete', frame.rect([2.2, size - 2.2], across), 0.03);
        for (const along of rows)
            for (const row of rows) {
                const [x, z] = frame.point(along, row);
                const top = storeys * carcass.storey;
                const half = carcass.column;
                context.placement.reserve(rectAround([x, z], half + 0.1));
                mesh.box('concrete', [x - half, -0.6, z - half], [x + half, top + 0.35, z + half]);
                context.addBoxCollider(rectAround([x, z], half));
                for (const [dx, dz] of [
                    [-1, -1],
                    [1, -1],
                    [1, 1],
                    [-1, 1],
                ]) {
                    const [sx, sz] = [x + dx * half * 0.7, z + dz * half * 0.7];
                    const lean = random.range(-0.08, 0.08);
                    mesh.tube('metalRust', [sx, top, sz], [sx + lean, top + random.range(0.9, 1.4), sz], 0.016, 4);
                }
            }
        for (let storey = 1; storey <= storeys; storey++) pourSlab(context, frame, across, storey * carcass.storey);
        const lamp = frame.point(rows[1] - carcass.bay / 2, rows[1]);
        const height = carcass.storey - carcass.slab;
        mesh.tube('cable', [lamp[0], height, lamp[1]], [lamp[0], height - 0.55, lamp[1]], 0.012, 4);
        mesh.sphere('bulbWarm', [lamp[0], height - 0.62, lamp[1]], 0.07, 8);
        context.addLight([lamp[0], height - 0.75, lamp[1]], {
            color: 0xffc98a,
            candela: 14,
            behavior: { kind: 'steady' },
        });
        context.addSight([size / 2, size / 2], 5, 'sombre');
    },
};

/** The widest a monument may stand, half its footprint, so a walk round it stays open on every side. */
const monumentReach = 4.4;

/**
 * A lot given over to one enormous thing: a figure as tall as the blocks, a head or a hand the size of a
 * house, standing in the waste ground with a gravel path worn past its feet. It goes down first, in the
 * open middle, and nothing else stands near it but a lamp and a bench to look up from.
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
    },
};

/** A hub for a lot's trails, off the middle of the chunk by up to `shift`. */
const _hubOf = (context: ChunkContext, shift = 2.5): Vec2 => [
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

const glasshouseGlass = [
    'backlitMilk',
    'backlitMilk',
    'backlitPanes',
    'backlitPanesWarm',
    'backlitDappled',
] as const satisfies readonly BacklitGlass[];

/**
 * A nursery nobody turned off: long glasshouses side by side, all one length and all of one glass, lit from behind as if
 * the whole sun were standing outside them, with trodden grass between.
 */
const glasshouse: Archetype = {
    zone: 'field',
    label: 'Glasshouses',
    weight: 1.8,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const glass = random.pick(glasshouseGlass);
        const length = random.range(9.5, 11.5);
        const alike = twinsIn(context);
        for (const across of [size / 2 - 5, size / 2, size / 2 + 5]) {
            const placement: PropPlacement = {
                position: frame.point(size / 2, across),
                turns: frame.axis === 'x' ? 0 : 1,
            };
            const footprint = footprintOf(placement, [length + 0.6, 3.1]);
            if (!context.placement.claim(footprint, { borderMargin: 0.5 })) continue;

            context.flatten(footprint);
            alike(() => addGreenhouse(context, placement, length, glass));
        }
    },
};

/**
 * A line of lattice pylons marching across the lot with their wires sagging between, a gravel path under
 * them and nothing else in the grass. One in three has lost its wires.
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
 * crop apiece and a fence at its back, a well, a row of hives. Nobody is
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
            (at: Vec2) => addBeehives(context, { position: at, turns: randomTurns(random) }, random.integer(2, 4)),
        ]) {
            const at = freeSpot(context, 0.9, 1.4);
            if (at && random.chance(0.8)) make(at);
        }
    },
};

/**
 * A picnic place laid for a great many: a ring of fire stones on worn grass, tables all round it an even step apart, each
 * turned to the fire, and one more under a shingled shelter. Nobody has come.
 */
const picnicSite: Archetype = {
    zone: 'field',
    label: 'Picnic site',
    weight: 1.6,
    build: (context) => {
        const { size } = context;
        const middle: Vec2 = [size / 2, size / 2];
        const frame = axisFrame(preferredAxis(context));
        const shelter: PropPlacement = { position: frame.point(size / 2, 2.6), turns: frame.axis === 'x' ? 0 : 1 };
        const roof = footprintOf(shelter, [5.4, 3.6]);
        context.flatten(rectAround(middle, 5));
        context.placement.reserve(rectAround(middle, 1.2));
        addStones(context, { position: middle, turns: 0 });
        if (context.placement.claim(roof, { borderMargin: 0.6 })) {
            context.flatten(expandRect(roof, 0.6));
            addPicnicShelter(context, shelter, [5.4, 3.6]);
            addPicnicTable(context, { position: shelter.position, turns: shelter.turns });
        }
        const alike = twinsIn(context);
        for (let seat = 0; seat < 7; seat++) {
            const position = polar(middle, (seat / 7) * Math.PI * 2 + 0.4, 4.6);
            if (context.placement.claim(rectAround(position, 1.1)))
                alike(() =>
                    addPicnicTable(context, {
                        position,
                        turns: 0,
                        pose: { yaw: -(seat / 7) * Math.PI * 2 - 0.4 + Math.PI / 2 },
                    }),
                );
        }
    },
};

/** A bus stop on a lane through the lots, with its shelter, its pole and the one lamp over it, and grass all round. */
const busStop: Archetype = {
    zone: 'field',
    label: 'Bus stop',
    weight: 1.2,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const across = random.range(5, size - 5);
        gravelLane(context, frame, across, 0.9);
        const side = across > size / 2 ? -1 : 1;
        const along = random.range(5, size - 5);
        const stop = frame.point(along, across - side * 2.4);
        const turns = frame.facingAcross(side > 0 ? 1 : -1);
        if (context.placement.claim(footprintOf({ position: stop, turns }, [4, 2])))
            addBusStop(context, { position: stop, turns });
        const lamp = frame.point(along + random.pick([-2.6, 2.6]), across - side * 1.7);
        if (context.placement.claim(rectAround(lamp, 0.3)))
            addStreetLamp(
                context,
                { position: lamp, turns, pose: askew(random, 0.03, 0.03) },
                { state: fixtureState(random, { flickering: 0.4, dead: 0.1 }), height: 5 },
            );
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
