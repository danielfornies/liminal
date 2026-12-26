import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import type { RaisedOpening } from '../../construction/elements/levels';
import { addFlight } from '../../construction/elements/stairs';
import { addCar, carPaints } from '../../construction/props/car';
import { addStreetBench, addStreetLamp } from '../../construction/props/cityProps';
import { addTree } from '../../construction/props/forestProps';
import { type Face, faceBox, faceQuad } from '../../construction/props/sprawlProps';
import { addWashingLine } from '../../construction/props/streetProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp } from '../../shared/math';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { type StairLook, solidForms, stairLookFor, stairOf } from '../stairLooks';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import {
    addFrontDoor,
    addHomeFront,
    addHomeTower,
    addHomeWindow,
    type HomeLight,
    type HomePaint,
    homePaintOf,
    homeStorey,
} from './dwellingKit';
import { coldBulb } from './megastructureParts';
import { addChasm } from './megastructureSpaces';
import { lightHeadlamps } from './parkingSets';
import {
    type AxisFrame,
    axisFrame,
    axisFrameTowards,
    forwardOf,
    preferredAxis,
    randomTurns,
    turnsToward,
} from './recipes';
import { type FlightGround, flightTread, headDepth, layHead, layOnlyFlight, structure } from './straightFlight';

/**
 * The streets inside the megastructure: cobbles, a square, a flight of steps and a car deck, with front doors on them, at the
 * foot of concrete that goes on up out of sight.
 */

const wallDepth = worldConfig.wallHalfThickness;

/** The street's measures: how wide the lane is, how far its rows stop short of an opening at either end, and the alley behind them. */
const street = { lane: 5.4, crossing: 2.4, alley: 1.5, homes: 3, passage: 2.5 } as const;

type Row = { side: Side; along: Vec2; across: Vec2; front: Face; bays: Vec2[]; passage?: number };

/** The row of homes on one side of the lane: against the wall where there is one, or with an alley behind it, and the bay a way goes through under. */
const rowOf = (context: ChunkContext, frame: AxisFrame, index: 0 | 1): Row => {
    const { size } = context;
    const side = frame.acrossSides[index];
    const shapeAt = (each: Side) => context.info.edges[each].shape;
    const along: Vec2 = [
        shapeAt(frame.startSide).kind === 'wall' ? 0.2 : street.crossing,
        size - (shapeAt(frame.endSide).kind === 'wall' ? 0.2 : street.crossing),
    ];
    const depth = (size - street.lane) / 2;
    const back = shapeAt(side).kind === 'wall' ? wallDepth : street.alley;
    const across: Vec2 = index === 0 ? [back, depth] : [size - depth, size - back];
    const length = (along[1] - along[0]) / street.homes;
    const bays = Array.from(
        { length: street.homes },
        (_, bay): Vec2 => [along[0] + bay * length, along[0] + (bay + 1) * length],
    );
    const span = openSpanOf(shapeAt(side));
    const passage = span
        ? clamp(Math.floor(((span[0] + span[1]) / 2 - along[0]) / length), 0, street.homes - 1)
        : undefined;
    return { side, along, across, front: { side, depth: depth - wallDepth }, bays, passage };
};

/** The way through under the homes of `bay` to the alley behind them: a low concrete passage with one bulb in it. */
const layPassage = (
    context: ChunkContext,
    frame: AxisFrame,
    { across, front }: Row,
    bay: Vec2,
    paint: HomePaint,
): void => {
    const { passage } = street;
    const under = frame.rect(bay, across);
    context.mesh.level('megaConcrete', under, passage, 'down');
    faceQuad(context, paint.render, front, bay, [passage, homeStorey * 2], 0.004);
    faceBox(context, 'megaConcrete', front, bay, [passage, homeStorey], [0, 0.07], [front.side]);
    addHomeWindow(context, front, [bay[0] + 0.9, bay[1] - 0.9], [homeStorey + 0.9, homeStorey + 2.15], 'glow');
    const [x, z] = frame.point((bay[0] + bay[1]) / 2, (across[0] + across[1]) / 2);
    coldBulb(context, [x, passage - 0.25, z], undefined, { candela: 5, neverDead: true });
};

/** One row of the street: homes two storeys high under a ledge, in the foot of a tower that climbs to the roof. */
const layRow = (context: ChunkContext, frame: AxisFrame, row: Row, paint: HomePaint, awake: number): void => {
    const { mesh } = context;
    const { along, across, front, bays, passage, side } = row;
    const eaves = homeStorey * 2;
    for (const [index, bay] of bays.entries()) {
        const rect = frame.rect(bay, across);
        if (index === passage) {
            layPassage(context, frame, row, bay, paint);
            mesh.box('megaConcrete', [rect.x0, street.passage, rect.z0], [rect.x1, eaves, rect.z1], ['top', 'bottom']);
            continue;
        }
        mesh.box('megaPanel', [rect.x0, 0, rect.z0], [rect.x1, eaves, rect.z1], ['top', 'bottom']);
        context.addBoxCollider(rect);
        addHomeFront(context, front, [bay[0] + 0.02, bay[1] - 0.02], {
            paint,
            light: index === awake ? 'lamp' : 'dark',
        });
    }
    const whole = frame.rect(along, across);
    context.placement.reserve(whole);
    const lip = frame.rect(
        along,
        front.side === frame.acrossSides[0] ? [across[0], across[1] + 0.7] : [across[0] - 0.7, across[1]],
    );
    mesh.box('megaConcrete', [lip.x0, eaves, lip.z0], [lip.x1, eaves + 0.9, lip.z1]);
    addHomeTower(context, whole, eaves + 0.9, {
        lit: 0.14,
        bare: context.info.edges[side].shape.kind === 'wall' ? [side] : [],
    });
};

/** The beams of the structure that cross the slot of roof over a lane, one far above another. */
const beamsOver = (context: ChunkContext, frame: AxisFrame, across: Vec2): void => {
    const { random, mesh, size, ceilingHeight } = context;
    for (let y = random.range(13, 17); y < ceilingHeight - 3; y += random.range(6, 9)) {
        const at = random.range(3, size - 3);
        const beam = frame.rect([at - 0.8, at + 0.8], across);
        mesh.box('megaConcrete', [beam.x0, y, beam.z0], [beam.x1, y + 1.8, beam.z1]);
    }
};

/**
 * A street with a roof on it, forty metres up: cobbles between two rows of front doors, in the feet of two towers that
 * carry the slab. One lamp is lit over one door on either side, and a way goes through under the flats to whatever
 * is behind them.
 */
const roofedStreet: Archetype = {
    zone: 'megastructure',
    label: 'Street under the roof',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh } = context;
        context.standAlone();
        context.raiseCeiling(44);
        const frame = axisFrame(preferredAxis(context));
        const paint = homePaintOf(context);
        const edge = (size - street.lane) / 2;
        mesh.level('cobbleStreet', frame.rect([0, size], [edge, size - edge]), 0.012);
        for (const index of [0, 1] as const) {
            const row = rowOf(context, frame, index);
            const dwellings = [0, 1, 2].filter((bay) => bay !== row.passage);
            layRow(context, frame, row, paint, random.pick(dwellings));
        }
        beamsOver(context, frame, [edge, size - edge]);
        const line = random.range(5, 11);
        addWashingLine(context, frame.point(line, edge + 0.1), frame.point(line, size - edge - 0.1), homeStorey + 1.9);
        context.addSight([size / 2, size / 2], 3, 'tender');
    },
};

/** The square's measures: the towers in its corners, how far they keep off the edges, and the bed the tree stands in. */
const square = { tower: 4.4, inset: 0.3, bed: 1.1, tree: 7.5 } as const;

/** A tower in the corner of the square towards `signs`, with a front door on each of its two sides that look at it; false where a way comes in there. */
const cornerTower = (context: ChunkContext, signs: Vec2, paint: HomePaint, light: HomeLight): boolean => {
    const { size } = context;
    const reach = (sign: number): Vec2 =>
        sign < 0 ? [square.inset, square.tower] : [size - square.tower, size - square.inset];
    const [[x0, x1], [z0, z1]] = signs.map(reach);
    const rect = rectOf(x0, z0, x1, z1);
    if (!context.placement.claim(rect, { borderMargin: 0, ignoreOpenEdges: true, ignoreCorners: true })) return false;

    context.mesh.box('megaPanel', [x0, 0, z0], [x1, homeStorey * 2, z1], ['top', 'bottom']);
    context.addBoxCollider(rect);
    const fronts: Face[] = [
        { side: signs[0] < 0 ? 'w' : 'e', depth: square.tower - wallDepth },
        { side: signs[1] < 0 ? 'n' : 's', depth: square.tower - wallDepth },
    ];
    for (const [index, face] of fronts.entries())
        addHomeFront(context, face, index === 0 ? [z0, z1] : [x0, x1], { paint, light: index === 0 ? light : 'dark' });
    addHomeTower(context, rect, homeStorey * 2, { lit: 0.12 });
    return true;
};

/**
 * A square nobody has crossed for a while, forty metres under a slab: front doors in the feet of the towers at its
 * corners, and in the middle of it a tree in leaf, with one street lamp to grow by and a bench under it.
 */
const slabSquare: Archetype = {
    zone: 'megastructure',
    label: 'Square under the slab',
    weight: 1.5,
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh } = context;
        context.standAlone();
        context.raiseCeiling(44);
        const paint = homePaintOf(context);
        const middle: Vec2 = [size / 2, size / 2];
        mesh.level('cobbleStreet', rectAround(middle, size / 2 - 1.2), 0.012);
        const corners = random.shuffle<Vec2>([
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ]);
        let standing = 0;
        for (const corner of corners)
            if (cornerTower(context, corner, paint, standing === 0 ? 'lamp' : 'dark')) standing++;
        const bed = rectAround(middle, square.bed);
        mesh.box('megaConcrete', [bed.x0, 0, bed.z0], [bed.x1, 0.42, bed.z1], ['bottom', 'top']);
        mesh.level('plotSoil', bed, 0.4);
        context.addBoxCollider(bed);
        context.placement.reserve(expandRect(bed, 2.4));
        addTree(
            context,
            { position: middle, turns: 0, elevation: 0.38 },
            { kind: 'broadleaf', height: square.tree, girth: 0.17 },
        );
        const turns = randomTurns(random);
        const [dx, dz] = forwardOf(turns);
        const at = (out: number, aside: number): Vec2 => [
            middle[0] + dx * out + dz * aside,
            middle[1] + dz * out - dx * aside,
        ];
        addStreetLamp(
            context,
            { position: at(1.7, 1.9), turns: turnsToward([-dx, -dz]) },
            { state: 'lit', height: 4.6 },
        );
        addStreetBench(context, { position: at(1.65, 0), turns }, 1.8);
        context.addSight(middle, 3, 'tender');
    },
};

/** The deck's measures: its lane, the bays nosed up to the drop and how far down and up the decks go on. */
const deck = { lane: 5.2, edge: 10, far: 14, bays: 4, aside: 2.3, storey: 3.5 } as const;

/** The decks over the one that can be walked on, each a slab on its posts with a kerb along the drop, a cold tube on one in three. */
const decksOver = (context: ChunkContext, frame: AxisFrame): void => {
    const { random, mesh, size, ceilingHeight } = context;
    const box = (a: Vec2, c: Vec2, y: Vec2, material: MaterialKey = 'megaConcrete') => {
        const rect = frame.rect(a, c);
        mesh.box(material, [rect.x0, y[0], rect.z0], [rect.x1, y[1], rect.z1]);
    };
    for (let floor: number = deck.storey; floor < ceilingHeight - 2; floor += deck.storey) {
        box([deck.lane, deck.edge], [0.02, size - 0.02], [floor - 0.35, floor]);
        box([deck.edge - 0.2, deck.edge], [0.02, size - 0.02], [floor, floor + 0.75]);
        if (random.chance(0.34))
            box([deck.lane + 1, deck.lane + 1.08], [2, size - 2], [floor - 0.42, floor - 0.36], 'coldLight');
    }
    for (const across of [deck.aside, size / 2, size - deck.aside]) {
        const post = frame.rect([deck.lane + 0.1, deck.lane + 0.7], [across - 0.3, across + 0.3]);
        mesh.box('megaConcrete', [post.x0, 0, post.z0], [post.x1, ceilingHeight, post.z1], ['top', 'bottom']);
        context.addBoxCollider(post);
        context.placement.reserve(post);
    }
};

/**
 * A deck of a car park with a street's worth of cars in it, open along one side to a drop with no floor, and decks like it
 * overhead for as far as can be seen. Every car but one is under a dust sheet. That one has its headlamps on, out over the drop.
 */
const deckOverTheDrop: Archetype = {
    zone: 'megastructure',
    label: 'Car deck over the drop',
    weight: 1.3,
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh } = context;
        context.standAlone();
        context.raiseCeiling(44);
        const frame = axisFrameTowards(random.pick(sides));
        addChasm(context, frame.rect([deck.edge, deck.far], [1.8, size - 1.8]), 'endless', {}, 0.14);
        decksOver(context, frame);
        const width = (size - 2 * deck.aside) / deck.bays;
        const awake = random.integer(1, deck.bays - 2);
        const empty = (awake + random.integer(1, deck.bays - 1)) % deck.bays;
        const paint = random.pick(carPaints);
        for (let bay = 0; bay < deck.bays; bay++) {
            const across = deck.aside + (bay + 0.5) * width;
            for (const line of [across - width / 2, across + width / 2])
                mesh.level(
                    'roadPaint',
                    frame.rect([deck.lane + 0.2, deck.edge - 0.3], [line - 0.05, line + 0.05]),
                    0.012,
                );
            if (bay === empty) continue;

            const placement = {
                position: frame.point(deck.edge - 2.75, across),
                turns: frame.facingAlong(1),
                elevation: 0,
            };
            if (
                !context.placement.claim(frame.rect([deck.edge - 5, deck.edge - 0.5], [across - 0.95, across + 0.95]), {
                    ignoreDoorways: true,
                })
            )
                continue;

            addCar(context, placement, paint, { state: bay === awake ? 'parked' : 'covered' });
            if (bay === awake) lightHeadlamps(context, placement, 60);
        }
        const [x, z] = frame.point(2.6, size / 2);
        coldBulb(context, [x, 3.2, z], deck.storey * 3, { candela: 9, neverDead: true });
        context.addSight(frame.point(deck.edge, 8), 4, 'sombre');
    },
};

/** The front of the homes on one side of the steps, `edge` along the wall the steps climb to: `end` 0 for the lower coordinates. */
const stepFace = ({ size }: ChunkContext, side: Side, edge: number, end: 0 | 1): Face => {
    const across = side === 'n' || side === 's' ? (['w', 'e'] as const) : (['n', 's'] as const);
    return { side: across[end], depth: (end === 0 ? edge : size - edge) - wallDepth };
};

type StepHome = { along: Vec2; floor: number; eaves: number; paint: HomePaint; light: HomeLight };

/** One home on the steps: its door on the step outside it, and a window over it and one beside, all in its own render. */
const addStepHome = (
    context: ChunkContext,
    face: Face,
    { along: [from, to], floor, eaves, paint, light }: StepHome,
): void => {
    const middle = (from + to) / 2;
    faceQuad(context, paint.render, face, [from + 0.02, to - 0.02], [0, eaves], 0.004);
    addFrontDoor(context, face, [middle, floor], { paint: paint.door, light });
    for (let sill = floor + homeStorey + 0.8; sill + 1.4 < eaves; sill += homeStorey)
        addHomeWindow(
            context,
            face,
            [middle - 0.6, middle + 0.6],
            [sill, sill + 1.15],
            light === 'dark' ? 'dark' : 'glow',
        );
};

/** How deep the homes on the steps are, back from them. */
const stepHomeDepths = [3.6, 2.6, 1.7] as const;

/** Homes up one side of the steps, each with its door a little higher than the one before; false where a way comes in there. */
const homesUpSteps = (
    context: ChunkContext,
    { level, side }: RaisedOpening,
    { frame, middle, width, run }: FlightGround,
    paint: HomePaint,
    end: 0 | 1,
): boolean => {
    const { size, mesh } = context;
    const edge = middle + (end === 0 ? -width : width) / 2;
    const depths: Vec2 = [headDepth, headDepth + run];
    const rect = stepHomeDepths
        .map((depth) => ({ far: end === 0 ? edge - depth : edge + depth }))
        .filter(({ far }) => far > 0.2 && far < size - 0.2)
        .map(({ far }) => frame.rect([Math.min(edge, far), Math.max(edge, far)], depths))
        .find((each) => context.placement.isFree(each, structure));
    if (!rect) return false;

    const eaves = level + homeStorey * 1.6;
    context.placement.reserve(rect);
    mesh.box('megaPanel', [rect.x0, 0, rect.z0], [rect.x1, eaves, rect.z1], ['bottom']);
    context.addBoxCollider(rect);
    addHomeTower(context, rect, eaves, { lit: 0.14 });
    const face = stepFace(context, side, edge, end);
    const along = side === 'n' || side === 's' ? 1 : 0;
    const homes = Math.max(1, Math.round(run / 2.8));
    for (let home = 0; home < homes; home++) {
        const [near, far] = [home, home + 1].map((share) => headDepth + (run * share) / homes);
        const reach = [frame.point(edge, near)[along], frame.point(edge, far)[along]];
        const floor = level * (1 - (home + 0.5) / homes);
        const light = home === end ? 'lamp' : 'dark';
        addStepHome(context, face, { along: [Math.min(...reach), Math.max(...reach)], floor, eaves, paint, light });
    }
    const foot: Face = { side, depth: headDepth + run };
    const corner: Vec2 = along === 1 ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
    if (corner[1] - corner[0] > 2.5)
        addHomeFront(context, foot, corner, {
            paint,
            light: end === 0 ? 'lamp' : 'dark',
            storeys: Math.floor(eaves / homeStorey),
        });
    return true;
};

/**
 * A street that is a flight of steps, up between two towers to the next level of the structure, with a front door every
 * few steps and each a little higher than the last.
 */
const steppedStreet: Archetype = {
    zone: 'megastructure',
    label: 'Street of steps',
    weight: 0,
    connector: 2.4,
    takesStairs: false,
    build: (context) => {
        const flight = layOnlyFlight(context, [4.4, 3.6, 3]);
        if (!flight) return;

        const { opening, ground } = flight;
        const { frame, middle, width, run } = ground;
        context.standAlone();
        context.raiseCeiling(44);
        const paint = homePaintOf(context);
        const { guard } = stairLookFor(context, { allowed: solidForms });
        const stone = 'megaPaleConcrete';
        const look: StairLook = { material: stone, finish: { form: 'block', tread: 'cobbleStreet' }, guard };
        const homes = ([0, 1] as const).map((end) => homesUpSteps(context, opening, ground, paint, end));
        layHead(context, opening, ground, { stone, guard: look.guard, open: [middle - width / 2, middle + width / 2] });
        const lowIsLeft = opening.side === 'n' || opening.side === 'e';
        const [low, high] = homes.map((standing) => (standing ? false : look.guard));
        addFlight(context, {
            ...stairOf(look),
            material: stone,
            sideMaterial: stone,
            start: frame.point(middle, headDepth + run),
            heading: frame.heading + Math.PI,
            width,
            from: 0,
            to: opening.level,
            tread: flightTread,
            left: lowIsLeft ? low : high,
            right: lowIsLeft ? high : low,
        });
        if (homes.every(Boolean)) {
            const [from, to] = [
                frame.point(middle - width / 2 + 0.05, headDepth + run * 0.45),
                frame.point(middle + width / 2 - 0.05, headDepth + run * 0.45),
            ];
            addWashingLine(context, from, to, opening.level + 2.6);
        }
        context.addSight(frame.point(middle, headDepth + run / 2), 3, 'tender');
    },
};

export const megastructureStreets = {
    roofedStreet,
    slabSquare,
    deckOverTheDrop,
    steppedStreet,
} satisfies Record<string, Archetype>;
