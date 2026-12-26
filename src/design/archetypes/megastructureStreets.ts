import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import type { RaisedOpening } from '../../construction/elements/levels';
import { addGlow } from '../../construction/elements/lighting';
import { addFlight } from '../../construction/elements/stairs';
import { addCar, carPaints } from '../../construction/props/car';
import { addTree } from '../../construction/props/forestProps';
import { addBench } from '../../construction/props/spaProps';
import { type Face, faceBox } from '../../construction/props/sprawlProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp } from '../../shared/math';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { type StairLook, solidForms, stairLookFor, stairOf } from '../stairLooks';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import {
    addHatch,
    addHomeFront,
    addHomeTower,
    addSlit,
    type HomeLight,
    type HomeLook,
    homeLookOf,
    homeStorey,
} from './dwellingKit';
import { slungCable } from './megastructureFacades';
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
 * The streets inside the megastructure: a slot between two towers, a square, a flight of steps and a car deck, with hatches on
 * them, at the foot of concrete that goes on up out of sight.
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
    look: HomeLook,
): void => {
    const { passage } = street;
    const under = frame.rect(bay, across);
    context.mesh.level(look.mass, under, passage, 'down');
    faceBox(context, look.mass, front, bay, [passage, homeStorey], [0, 0.3], [front.side]);
    addSlit(context, front, [bay[0] + 0.7, bay[1] - 0.7], homeStorey + 1.2, look, 'glow');
    const [x, z] = frame.point((bay[0] + bay[1]) / 2, (across[0] + across[1]) / 2);
    coldBulb(context, [x, passage - 0.25, z], undefined, { candela: 5, neverDead: true });
};

/** One row of the street: homes two storeys high under a ledge, in the foot of a tower that climbs to the roof. */
const layRow = (context: ChunkContext, frame: AxisFrame, row: Row, look: HomeLook, awake: number): void => {
    const { mesh } = context;
    const { along, across, front, bays, passage, side } = row;
    const eaves = homeStorey * 2;
    for (const [index, bay] of bays.entries()) {
        const rect = frame.rect(bay, across);
        if (index === passage) {
            layPassage(context, frame, row, bay, look);
            mesh.box(look.mass, [rect.x0, street.passage, rect.z0], [rect.x1, eaves, rect.z1], ['top', 'bottom']);
            continue;
        }
        mesh.box(look.front, [rect.x0, 0, rect.z0], [rect.x1, eaves, rect.z1], ['top', 'bottom']);
        context.addBoxCollider(rect);
        addHomeFront(context, front, [bay[0] + 0.02, bay[1] - 0.02], {
            look,
            light: index === awake ? 'lamp' : 'dark',
        });
    }
    const whole = frame.rect(along, across);
    context.placement.reserve(whole);
    const lip = frame.rect(
        along,
        front.side === frame.acrossSides[0] ? [across[0], across[1] + 0.7] : [across[0] - 0.7, across[1]],
    );
    mesh.box(look.mass, [lip.x0, eaves, lip.z0], [lip.x1, eaves + 0.9, lip.z1]);
    addHomeTower(context, whole, eaves + 0.9, {
        look,
        lit: 0.14,
        bare: context.info.edges[side].shape.kind === 'wall' ? [side] : [],
    });
};

/** The gutter down the middle of the street, under a grating, a line of light along either side of it. */
const layGutter = (context: ChunkContext, frame: AxisFrame): void => {
    const { mesh, size } = context;
    const middle = size / 2;
    mesh.level('grating', frame.rect([0, size], [middle - 0.4, middle + 0.4]), 0.012);
    for (const at of [middle - 0.47, middle + 0.43])
        mesh.level('lightSeam', frame.rect([0, size], [at, at + 0.04]), 0.013);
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
 * A street with a roof on it, forty metres up: a slot between two rows of hatches, in the feet of two towers that carry
 * the slab, capsules hung out over it on both sides. One hatch is lit on either side, and a way goes through under the
 * cells to whatever is behind them.
 */
const roofedStreet: Archetype = {
    zone: 'megastructure',
    label: 'Street under the roof',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.standAlone();
        context.raiseCeiling(44);
        const frame = axisFrame(preferredAxis(context));
        const look = homeLookOf(context);
        const edge = (size - street.lane) / 2;
        layGutter(context, frame);
        for (const index of [0, 1] as const) {
            const row = rowOf(context, frame, index);
            const dwellings = [0, 1, 2].filter((bay) => bay !== row.passage);
            layRow(context, frame, row, look, random.pick(dwellings));
        }
        beamsOver(context, frame, [edge, size - edge]);
        const line = random.range(5, 11);
        for (const [strand, rise] of [0, 0.5, 1.3].entries()) {
            const [start, end] = [frame.point(line + strand, edge), frame.point(line - strand * 0.6, size - edge)];
            const hung = homeStorey * 2 + 0.4 + rise;
            slungCable(context, [start[0], hung, start[1]], [end[0], hung, end[1]], 0.6 + strand * 0.2, 0.03);
        }
        context.addSight([size / 2, size / 2], 3, 'tender');
    },
};

/** The square's measures: the towers in its corners, how far they keep off the edges, and the bed the tree stands in. */
const square = { tower: 4.4, inset: 0.3, bed: 1.1, tree: 7.5 } as const;

/** A tower in the corner of the square towards `signs`, with a hatch on each of its two sides that look at it; false where a way comes in there. */
const cornerTower = (context: ChunkContext, signs: Vec2, look: HomeLook, light: HomeLight): boolean => {
    const { size } = context;
    const reach = (sign: number): Vec2 =>
        sign < 0 ? [square.inset, square.tower] : [size - square.tower, size - square.inset];
    const [[x0, x1], [z0, z1]] = signs.map(reach);
    const rect = rectOf(x0, z0, x1, z1);
    if (!context.placement.claim(rect, { borderMargin: 0, ignoreOpenEdges: true, ignoreCorners: true })) return false;

    context.mesh.box(look.front, [x0, 0, z0], [x1, homeStorey * 2, z1], ['top', 'bottom']);
    context.addBoxCollider(rect);
    const fronts: Face[] = [
        { side: signs[0] < 0 ? 'w' : 'e', depth: square.tower - wallDepth },
        { side: signs[1] < 0 ? 'n' : 's', depth: square.tower - wallDepth },
    ];
    for (const [index, face] of fronts.entries())
        addHomeFront(context, face, index === 0 ? [z0, z1] : [x0, x1], { look, light: index === 0 ? light : 'dark' });
    addHomeTower(context, rect, homeStorey * 2, { look, lit: 0.12 });
    return true;
};

/** A blade of concrete `height` tall, a seam of light up its edge, that holds one cold lamp out over what stands before it at +z. */
const addLampBlade = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const reach = 1.9;
        mesh.box('megaConcrete', [-0.12, 0, -0.35], [0.12, height, 0.2]);
        mesh.box('megaConcrete', [-0.12, height - 0.3, 0.2], [0.12, height, reach]);
        mesh.box('lightSeam', [-0.02, 0.4, 0.2], [0.02, height - 0.5, 0.215]);
        addGlow(context, 'coldLight', { lightPosition: [0, height - 0.6, reach - 0.6], candela: 34 }, (slot) =>
            mesh.box(slot, [-0.07, height - 0.34, 0.7], [0.07, height - 0.3, reach - 0.1], ['top']),
        );
        context.addBoxCollider({ x0: -0.14, z0: -0.37, x1: 0.14, z1: 0.22 });
    });

/**
 * A square nobody has crossed for a while, forty metres under a slab: hatches in the feet of the towers at its corners,
 * and in the middle of it the one thing that was not cast, a tree in leaf, under a cold lamp to grow by.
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
        const look = homeLookOf(context);
        const middle: Vec2 = [size / 2, size / 2];
        const corners = random.shuffle<Vec2>([
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ]);
        let standing = 0;
        for (const corner of corners)
            if (cornerTower(context, corner, look, standing === 0 ? 'lamp' : 'dark')) standing++;
        const bed = rectAround(middle, square.bed);
        mesh.level('grating', expandRect(bed, 0.9), 0.012);
        mesh.level('lightSeam', expandRect(bed, 0.05), 0.03);
        mesh.box(look.mass, [bed.x0, 0, bed.z0], [bed.x1, 0.42, bed.z1], ['bottom', 'top']);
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
        addLampBlade(context, { position: at(1.7, 1.9), turns: turnsToward([-dx, -dz]) }, 5.4);
        addBench(context, { position: at(1.65, 0), turns }, 1.8);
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

type StepHome = { along: Vec2; floor: number; eaves: number; look: HomeLook; light: HomeLight };

/** One home on the steps: its hatch on the step outside it, and a slit over it on every floor. */
const addStepHome = (
    context: ChunkContext,
    face: Face,
    { along: [from, to], floor, eaves, look, light }: StepHome,
): void => {
    const middle = (from + to) / 2;
    addHatch(context, face, [middle, floor], look, light);
    for (let sill = floor + homeStorey + 0.6; sill + 1.4 < eaves; sill += homeStorey)
        addSlit(context, face, [middle - 0.7, middle + 0.7], sill, look, light === 'dark' ? 'dark' : 'glow');
};

/** How deep the homes on the steps are, back from them. */
const stepHomeDepths = [3.6, 2.6, 1.7] as const;

/** Homes up one side of the steps, each with its hatch a little higher than the one before; false where a way comes in there. */
const homesUpSteps = (
    context: ChunkContext,
    { level, side }: RaisedOpening,
    { frame, middle, width, run }: FlightGround,
    look: HomeLook,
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
    mesh.box(look.front, [rect.x0, 0, rect.z0], [rect.x1, eaves, rect.z1], ['bottom']);
    context.addBoxCollider(rect);
    addHomeTower(context, rect, eaves, { look, lit: 0.14 });
    const face = stepFace(context, side, edge, end);
    const along = side === 'n' || side === 's' ? 1 : 0;
    const homes = Math.max(1, Math.round(run / 2.8));
    for (let home = 0; home < homes; home++) {
        const [near, far] = [home, home + 1].map((share) => headDepth + (run * share) / homes);
        const reach = [frame.point(edge, near)[along], frame.point(edge, far)[along]];
        const floor = level * (1 - (home + 0.5) / homes);
        const light = home === end ? 'lamp' : 'dark';
        addStepHome(context, face, { along: [Math.min(...reach), Math.max(...reach)], floor, eaves, look, light });
    }
    const foot: Face = { side, depth: headDepth + run };
    const corner: Vec2 = along === 1 ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
    if (corner[1] - corner[0] > 2.5)
        addHomeFront(context, foot, corner, {
            look,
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
        const look = homeLookOf(context);
        const { guard } = stairLookFor(context, { allowed: solidForms });
        const stone = 'megaPaleConcrete';
        const steps: StairLook = { material: stone, finish: { form: 'block', tread: 'megaPaleFloor' }, guard };
        const homes = ([0, 1] as const).map((end) => homesUpSteps(context, opening, ground, look, end));
        layHead(context, opening, ground, {
            stone,
            guard: steps.guard,
            open: [middle - width / 2, middle + width / 2],
        });
        const lowIsLeft = opening.side === 'n' || opening.side === 'e';
        const [low, high] = homes.map((standing) => (standing ? false : steps.guard));
        addFlight(context, {
            ...stairOf(steps),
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
            const hung = opening.level + 2.6;
            slungCable(context, [from[0], hung, from[1]], [to[0], hung + 0.4, to[1]], 0.5, 0.04);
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
