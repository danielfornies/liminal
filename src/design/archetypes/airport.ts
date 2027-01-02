import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import {
    fieldGroundOf,
    fieldLampsOf,
    frameGlass,
    glassWall,
    paintField,
} from '../../construction/elements/airportField';
import { wallFrame } from '../../construction/elements/levels';
import { addGlow } from '../../construction/elements/lighting';
import { raiseTerminal } from '../../construction/elements/terminalHall';
import {
    addApronMast,
    addCarousel,
    addCone,
    addDepartureBoard,
    addFieldLamp,
    addGateDesk,
    addSeatRow,
    addShutteredShop,
    addWalkway,
    carouselRadius,
    gateDeskSize,
    seatRowSize,
    walkwayWidth,
} from '../../construction/props/airportProps';
import { addAirstairs, airstairs } from '../../construction/props/airstairs';
import { addStreetLamp } from '../../construction/props/cityProps';
import { addFigure } from '../../construction/props/figures';
import { jetliner } from '../../construction/props/jetliner/form';
import { addJetliner } from '../../construction/props/jetliner/stand';
import { addShatteredGlass, addStruckPane } from '../../construction/props/shatteredGlass';
import { addPlant } from '../../construction/props/spaProps';
import { edgeOpeningHeight } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side, sides, turnsFromWall } from '../../types/world';
import { airportPlaceAt, airportSide, standOf } from '../airportHalls';
import { waitingIn } from '../waitingStatues';
import { type WearState, wearOf, wearStateOf } from '../wear';
import type { Archetype } from './archetype';
import { type AxisFrame, axisFrame, fixtureState, footprintOf, isSolidAt, solidSides } from './recipes';

/**
 * The airport at night: a concourse, its gates, and through the glass the field (`design/airportHalls.ts`). Everything in it is for
 * waiting, and there is nothing to wait for. **No name, number, word or arrow stands anywhere in it.**
 */

/** How the lamps of the halls fare, where they were only turned down for the night and where nobody has been for years. */
const turnedDown = { kept: { flickering: 0.01, dead: 0.42 }, gone: { flickering: 0.16, dead: 0.84 } } as const;

const frameOf = ({ info }: ChunkContext): { frame: AxisFrame; ahead: Side } => {
    const { axis, ahead } = airportPlaceAt(info.worldSeed, info.coordinates);
    return { frame: axisFrame(axis), ahead };
};

/** The black or the rust of the seats, by how the hall is done out. */
const clothOf = ({ info }: ChunkContext): MaterialKey => (info.record.finish ? 'gateSeatRust' : 'gateSeat');

/** A stream of its own for what has become of a hall, so that nothing else in it moves for that. */
const wearStream = ({ info: { worldSeed, coordinates } }: ChunkContext, name: string): SeededRandom =>
    new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'airport wear', name));

/** Raises the hall over whatever stands in it, its ceiling, its columns and its lamps, as far gone as its mood has it. */
const raiseHall = (context: ChunkContext, frame: AxisFrame): void => {
    const { random, info } = context;
    const wear = wearOf(info);
    const { kept, gone } = turnedDown;
    const odds = { flickering: lerp(kept.flickering, gone.flickering, wear), dead: lerp(kept.dead, gone.dead, wear) };
    raiseTerminal(context, frame, {
        state: wearStateOf(wear),
        next: (at) => {
            const state = fixtureState(random, odds, context.blackoutAt(at));
            return context.lampsOffAt(at) ? 'dead' : state;
        },
    });
};

/** A room of the concourse, its lamps hung last. */
const hall = (label: string, weight: number, fill: (context: ChunkContext, frame: AxisFrame) => void): Archetype => ({
    zone: 'airport',
    label,
    weight,
    takesStairs: false,
    keepsSquare: true,
    build: (context) => {
        const { frame } = frameOf(context);
        fill(context, frame);
        raiseHall(context, frame);
    },
});

/** Seats in a row about `at`, where there is floor for them. */
const placeSeats = (context: ChunkContext, at: Vec2, turns: PropPlacement['turns'], count: number): void => {
    const row: PropPlacement = { position: at, turns };
    if (!context.placement.claim(footprintOf(row, seatRowSize(count)), { borderMargin: 0.6 })) return;

    const random = wearStream(context, `seats ${at.map((part) => part.toFixed(1)).join()}`);
    const torn = { kept: 0, tired: 0.05, left: 0.3, wrecked: 0.65 }[wearStateOf(wearOf(context.info))];
    const { seated } = waitingIn(context.info);
    const taken = Math.min(3, Array.from({ length: count * 2 }, () => random.chance(seated)).filter(Boolean).length);
    addSeatRow(context, row, {
        count,
        cloth: clothOf(context),
        isTorn: random.chance(torn),
        waiting: taken,
        random,
    });
};

/** Two moving walkways side by side down the middle of the hall. Both have stopped, and it is quicker to walk beside them. */
const airportWalkway = hall('Walkways that have stopped', 3, (context, frame) => {
    const { size, random, placement } = context;
    const length = 12.4;
    for (const aside of [-walkwayWidth / 2 - 0.1, walkwayWidth / 2 + 0.1]) {
        const at: PropPlacement = {
            position: frame.point(size / 2, size / 2 + aside),
            turns: frame.axis === 'x' ? 0 : 1,
        };
        placement.claim(footprintOf(at, [length, walkwayWidth]), { borderMargin: 0 });
        addWalkway(context, at, length);
    }
    const side = random.pick([2, size - 2]);
    const plant = frame.point(random.pick([3, size - 3]), side);
    if (placement.claim(rectAround(plant, 0.4))) addPlant(context, { position: plant, turns: 0 }, 1.5);
});

/** The great board, its flaps all turned to black, over seats that face it from both sides. */
const airportBoard = hall('The board', 1.5, (context, frame) => {
    const { size } = context;
    const middle = size / 2;
    const across = frame.facingAlong(1);
    addDepartureBoard(
        context,
        { position: frame.point(middle, middle), turns: across },
        { width: 7.6, tall: 2.3, bottom: 3.1 },
    );
    context.addSight(frame.point(middle, middle), 3, 'sombre');
    for (const along of [3.2, size - 3.2])
        for (const aside of [-3, 3]) placeSeats(context, frame.point(along, middle + aside), across, 5);
});

/** The shops, every one of them shut, and light coming out from under one of the shutters. */
const airportShutters = hall('Shops with their shutters down', 2, (context, frame) => {
    const { random, size, placement } = context;
    const wide = 4.4;
    const fronts = solidSides(context).flatMap((side) => [3.4, 8, 12.6].map((along) => ({ side, along })));
    const lit = random.integer(0, Math.max(0, fronts.length - 1));
    for (const [index, { side, along }] of fronts.entries()) {
        if (!isSolidAt(context, side, along, wide / 2 + 0.2)) continue;

        const wall = wallFrame(side);
        if (!placement.claim(wall.rect([along - wide / 2, along + wide / 2], [0, 0.6]), { borderMargin: -1 })) continue;

        addShutteredShop(
            context,
            { position: wall.point(along, 0.01), turns: turnsFromWall[side] },
            wide,
            index === lit,
        );
    }
    placeSeats(context, [size / 2, size / 2], frame.axis === 'x' ? 0 : 1, 6);
});

/** Where the bags come round. One still does. */
const airportCarousel = hall('One suitcase', 1.3, (context) => {
    const { size, placement } = context;
    const middle: Vec2 = [size / 2, size / 2];
    placement.claim(rectAround(middle, carouselRadius + 0.2), { borderMargin: 0 });
    addCarousel(context, { position: middle, turns: 0 });
    context.addSight(middle, 3, 'sombre');
});

/** The odds in a hall so far gone that a pane of the glass before the field is cracked, and that it is out. */
const struckPanes: Record<WearState, { cracked: number; broken: number }> = {
    kept: { cracked: 0, broken: 0 },
    tired: { cracked: 0.04, broken: 0 },
    left: { cracked: 0.16, broken: 0.09 },
    wrecked: { cracked: 0.2, broken: 0.34 },
};

/** Lays the panes of a stretch of the glass from `low` up, each between two posts and two rails, with what has become of it, and what is out of it on the floor. */
const layPanes = (context: ChunkContext, side: Side, [from, to]: Vec2, low: number): void => {
    const { mesh } = context;
    const { top, depth, post, rail } = glassWall;
    const random = wearStream(context, `glass ${side} ${from} ${low}`);
    const { cracked, broken } = struckPanes[wearStateOf(wearOf(context.info))];
    const wall = wallFrame(side);
    for (let bay = Math.floor(from / post) * post; bay < to; bay += post) {
        const along: Vec2 = [Math.max(from, bay), Math.min(to, bay + post)];
        for (const up of low < rail
            ? ([
                  [low, rail],
                  [rail, top],
              ] as const)
            : ([[low, top]] as const)) {
            const state = random.weighted({ whole: 1 - cracked - broken, cracked, broken });
            const rect = wall.rect(along, [depth - 0.006, depth + 0.006]);
            if (state !== 'broken')
                mesh.box('glass', [rect.x0, up[0], rect.z0], [rect.x1, up[1], rect.z1], ['top', 'bottom']);
            const wide = along[1] - along[0];
            if (state === 'whole' || wide < 0.5) continue;

            const middle = (along[0] + along[1]) / 2;
            mesh.withFrame({ position: wall.point(middle, depth), turns: turnsFromWall[side] }, () =>
                addStruckPane(
                    context,
                    { across: [0.05 - wide / 2, wide / 2 - 0.05], up: [up[0] + 0.05, up[1] - 0.05], out: 0.01, state },
                    random,
                ),
            );
            if (state === 'broken') addShatteredGlass(context, wall.point(middle, depth + 0.75), random);
        }
    }
};

/** Statues that stand in line before the desk of a gate, one behind another, those with cases keeping hold of them. */
const standInLine = (context: ChunkContext, ahead: Side, [along, deep]: Vec2): void => {
    const { queue, isTurned } = waitingIn(context.info);
    const random = wearStream(context, 'queue');
    const wall = wallFrame(ahead);
    const facing = turnsFromWall[isTurned ? ahead : oppositeSide[ahead]];
    for (let place = 0; place < queue; place++) {
        const at = wall.point(along + random.range(-0.14, 0.14), deep + 1.25 + place * 0.95);
        if (!context.placement.claim(rectAround(at, 0.3), { borderMargin: 0.4 })) return;

        addFigure(
            context,
            { position: at, turns: facing },
            {
                pose: 'standing',
                crowd: place > 1 ? 'loose' : undefined,
                material: random.pick(['panelConcrete', 'concrete'] as const),
                build: random.pick(['slight', 'average', 'broad'] as const),
                outfit: {
                    garment: random.pick(['coat', 'skirt'] as const),
                    hat: random.pick([undefined, undefined, 'brim', 'cap'] as const),
                    held: random.pick([undefined, 'suitcase', 'suitcase', 'bag'] as const),
                },
            },
        );
    }
};

/** The glass before the field at `side`, in its frame, with a way through it where there is a door. */
const glaze = (context: ChunkContext, side: Side): void => {
    const { mesh, size, ceilingHeight, info } = context;
    context.hollowThrough.add(side);
    frameGlass(mesh, side, ceilingHeight);
    const wall = wallFrame(side);
    const span = openSpanOf(info.edges[side].shape);
    const head = span ? edgeOpeningHeight(context, side) : 0;
    const { depth } = glassWall;
    const pane = (along: Vec2, low: number): void => {
        if (along[1] - along[0] < 0.05) return;

        layPanes(context, side, along, low);
        if (low === 0) context.addSegmentCollider(wall.point(along[0], depth), wall.point(along[1], depth), 0.08);
    };
    if (!span) pane([0, size], 0);
    else {
        pane([0, span[0]], 0);
        pane([span[1], size], 0);
        pane(span, head);
    }
    context.mountOnWall(side, [0, size], [0, ceilingHeight]);
};

/**
 * A gate: rows of seats, back to back, before a wall of glass with the field behind it, and a desk beside the door, where somebody
 * left a screen on.
 */
const airportGate: Archetype = {
    zone: 'airport',
    label: 'Gate',
    weight: 1,
    takesStairs: false,
    keepsSquare: true,
    build: (context) => {
        const { random, size, info, placement } = context;
        const { frame, ahead } = frameOf(context);
        if (!info.record.finish) context.finishIn({ floor: 'schoolCarpetGrey' });
        for (const side of sides) if (airportSide(info, side) === 'glass') glaze(context, side);

        const wall = wallFrame(ahead);
        const span = openSpanOf(info.edges[ahead].shape);
        const beside = span ? (span[0] > size / 2 ? span[0] - 2.2 : span[1] + 2.2) : random.pick([3.2, size - 3.2]);
        const desk: PropPlacement = {
            position: wall.point(beside, 1.7),
            turns: turnsFromWall[ahead],
        };
        if (placement.claim(footprintOf(desk, gateDeskSize), { borderMargin: 0.3 }))
            addGateDesk(context, desk, random.chance(0.4));
        standInLine(context, ahead, [beside, 1.7]);
        for (const depth of [5, 8.4, 11.8])
            for (const along of [4.3, size - 4.3])
                placeSeats(context, wall.point(along, depth), frame.axis === 'x' ? 0 : 1, 6);
        raiseHall(context, frame);
    },
};

/** Lays a room of the field: its ground, what is painted on it and its lamps, open to the night, and whatever it `holds` besides. */
const layField = (context: ChunkContext, holds: (frame: AxisFrame) => void = () => {}): void => {
    const { info, mesh, size, placement } = context;
    context.standAlone();
    context.keepItsLight();
    context.finishIn({ floor: fieldGroundOf(info) });
    context.ceilingHoles.push({ x0: 0, z0: 0, x1: size, z1: size });
    context.glazed = true;
    for (const side of sides) if (airportSide(info, side)) context.hollowThrough.add(side);
    paintField(mesh, info);
    for (const [index, { at, kind }] of fieldLampsOf(info).entries()) {
        placement.reserve(rectAround(at, 0.15));
        addFieldLamp(context, at, kind, index === 0);
    }
    holds(frameOf(context).frame);
};

const field = (label: string, weight: number, build: Archetype['build']): Archetype => ({
    zone: 'airport',
    label,
    weight,
    takesStairs: false,
    holdsOddities: false,
    keepsSquare: true,
    worksWalls: true,
    build,
});

/** A tall lamp on the field, out from the middle of the room to one side or the other, and as likely `dead` as it says. */
const standMast = (context: ChunkContext, frame: AxisFrame, aside: number, dead: number): void => {
    const { random, size } = context;
    const hand = random.pick([1, -1] as const);
    const mast: PropPlacement = {
        position: frame.point(size / 2, size / 2 + hand * aside),
        turns: frame.facingAcross(hand),
    };
    if (context.placement.claim(rectAround(mast.position, 0.4)))
        addStreetLamp(context, mast, {
            height: 8,
            head: 'arm',
            material: 'tube',
            state: fixtureState(random, { flickering: 0.08, dead }),
        });
};

/**
 * The lamps over a stand, if this room has them: a mast either side of it, close by the glass, so that they shine along whatever stands
 * there. One in two are out, but before a plane somebody has left them on.
 */
const lightStand = (context: ChunkContext, isBusy: boolean): void => {
    const { info, size, random, placement } = context;
    const stand = standOf(info);
    const isOut = random.chance(0.5);
    const isFlickering = random.chance(0.12);
    if (!stand || !stand.cell[0] || stand.cell[1] !== -1) return;

    const { ahead } = frameOf(context);
    const glass = wallFrame(oppositeSide[ahead]);
    // In the corner of the stand, on the side away from its middle.
    const [near] = [1.6, size - 1.6]
        .map((along) => glass.point(along, 2.2))
        .sort((a, b) => asideOf(context, b) - asideOf(context, a));
    const mast: PropPlacement = { position: near, turns: turnsFromWall[oppositeSide[ahead]] };
    if (!placement.claim(rectAround(near, 0.6))) return;
    addApronMast(context, mast, { lit: isBusy ? 4 : isOut ? 0 : 2, flickers: isFlickering });
};

/** How far a point of a room lies from the line its stand is entered by. */
const asideOf = ({ info, size }: ChunkContext, [x, z]: Vec2): number => {
    const stand = standOf(info);
    if (!stand) return 0;

    const { axis } = airportPlaceAt(info.worldSeed, info.coordinates);
    return axis === 'x'
        ? Math.abs(x - (stand.middle.x - info.coordinates.x + 0.5) * size)
        : Math.abs(z - (stand.middle.z - info.coordinates.z + 0.5) * size);
};

/** The apron outside the glass, painted for planes that are not there, and the lamps over it. */
const airportApron = field('Apron', 2, (context) =>
    layField(context, (frame) => {
        if (standOf(context.info)) lightStand(context, false);
        else standMast(context, frame, 1.4, 0.4);
    }),
);

/** The one plane there is, as large as it would be: nine rooms of it. A bridge runs from the gate to its door and its cabin is lit, and nobody is going to it. */
const airportPlane = field('The one plane', 1.1, (context) =>
    layField(context, (frame) => {
        const { info, size } = context;
        const stand = standOf(info);
        if (!stand) {
            // In an airport with no room for one, only what was put out round it is left.
            for (const along of [3.2, size - 3.2])
                for (const aside of [-2.4, 2.4]) addCone(context, frame.point(along, size / 2 + aside));
            return;
        }
        addJetliner(context, stand);
        lightStand(context, true);
        if (!stand.cell[0]) context.addSight([size / 2, size / 2], 3, 'nostalgic');
    }),
);

/** Steps on wheels, rolled up to where the door of a plane would be. They can be climbed. There is no plane. */
const airportStair = field('Steps to no plane', 0.8, (context) =>
    layField(context, (frame) => {
        const { random, size, placement } = context;
        const middle = size / 2;
        context.withFrame({ position: [middle, middle], turns: frame.facingAcross(random.pick([1, -1])) }, () => {
            const end = airstairs.reach / 2;
            addAirstairs(context, { head: [end, 0], rise: jetliner.floor });
            placement.reserve(context.mesh.toChunkRect({ x0: -end, z0: -0.9, x1: end, z1: 0.9 }));
        });
        lightStand(context, false);
        context.addSight([middle, middle], 2, 'nostalgic');
    }),
);

/** The runway: white lamps down the middle of it, one after another, both ways, until the haze has them. */
const airportRunway = field('Runway', 1, (context) => layField(context));

/** The grass past the runway, dark but for the blue lamps along its edge and a tall lamp here and there, and at times a windsock hanging straight down. */
const airportVerge = field('The grass past the runway', 1, (context) =>
    layField(context, (frame) => {
        const { random, mesh, size, placement } = context;
        if (!random.chance(0.4)) {
            standMast(context, frame, 2, 0.3);
            return;
        }

        const [x, z] = frame.point(random.range(5, size - 5), size / 2);
        if (!placement.claim(rectAround([x, z], 0.5))) return;

        mesh.cylinder('plasticWhite', [x, z], 0.06, [0, 5.2], { segments: 10 });
        for (let band = 0; band < 5; band++)
            mesh.cylinder(
                band % 2 ? 'plasticWhite' : 'signOrange',
                [x + 0.24, z],
                0.2 - band * 0.022,
                [4.5 - band * 0.42, 4.92 - band * 0.42],
                { topRadius: 0.222 - band * 0.022, segments: 12 },
            );
        mesh.tube('metalDark', [x, 5.1, z], [x + 0.3, 4.95, z], 0.018, 5);
        addGlow(context, 'signalRed', { lightPosition: [x, 5.5, z], candela: 3 }, (slot) =>
            mesh.sphere(slot, [x, 5.28, z], 0.08, 8),
        );
        context.addCircleCollider([x, z], 0.1);
        context.addSight([x, z], 1, 'sombre');
    }),
);

export const airportArchetypes = {
    airportWalkway,
    airportBoard,
    airportShutters,
    airportCarousel,
    airportGate,
    airportApron,
    airportPlane,
    airportStair,
    airportRunway,
    airportVerge,
} satisfies Record<string, Archetype>;
