import type { ChunkContext } from '../../construction/ChunkContext';
import { addBulb, addGlow } from '../../construction/elements/lighting';
import { addEdgeGuard, type GuardOptions } from '../../construction/elements/organic';
import {
    brinksOf,
    drawDecks,
    isAir,
    parapetLine,
    type Roads,
    raiseSpans,
    roadsOf,
    runsOn,
    standOnLegs,
} from '../../construction/elements/viaductDecks';
import { addCar, carPaints } from '../../construction/props/car';
import { addStreetLamp } from '../../construction/props/cityProps';
import { subtractRects } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import { sides } from '../../types/world';
import { viaductConfig, viaductPlaceAt } from '../viaductLines';
import type { Archetype } from './archetype';
import { fixtureState, footprintOf } from './recipes';

/**
 * The viaducts: every room a length of road in the air, with a parapet along it wherever it does not lead on, and round it the other
 * roads, over, under and alongside, at heights nobody gets to (`design/viaductLines.ts`). The fog has the bottom of it.
 */

/** Lays the decks over the air: what is not road is cut from the floor, and along every brink stands a parapet over the face of the deck. */
const layDecks = (context: ChunkContext, roads: Roads): void => {
    const { mesh, size, placement, info } = context;
    const { decks, isGangway } = roads;
    const air = subtractRects({ x0: 0, z0: 0, x1: size, z1: size }, decks);
    context.floorHoles.push(...air);
    for (const rect of air) placement.reserve(rect);
    const { material } = drawDecks(mesh, roads);
    const guard: GuardOptions = isGangway
        ? { style: 'railing', material, height: 1.05 }
        : { style: 'parapet', material, height: 0.92 };
    const inset = isGangway ? 0.06 : 0.16;
    for (const brink of brinksOf(decks)) addEdgeGuard(context, ...parapetLine(brink, decks, inset), 0, guard);
    for (const side of sides) if (isAir(info, side) || runsOn(info, side)) context.hollowThrough.add(side);
};

/** Dashes down the middle of the road and a line along either side of it, where nothing crosses it. */
const paintRoad = (context: ChunkContext, { frame, place, half, broken }: Roads): void => {
    const { mesh, size } = context;
    if (place.row === 'gangway') return;

    const middle = size / 2;
    const from = broken.find(({ towards }) => towards === -1)?.along ?? 0;
    const to = broken.find(({ towards }) => towards === 1)?.along ?? size;
    const clear = viaductConfig.crossings.half + 0.6;
    const pieces: Vec2[] = place.isCrossing
        ? [
              [from, middle - clear],
              [middle + clear, to],
          ]
        : [[from, to]];
    const lay = (along: Vec2, across: number, wide: number) => {
        if (along[1] - along[0] > 0.3)
            mesh.level('roadPaint', frame.rect(along, [across - wide / 2, across + wide / 2]), 0.012);
    };
    for (const piece of pieces) {
        for (const aside of [-half + 0.75, half - 0.75]) lay(piece, middle + aside, 0.14);
        if (place.row === 'road')
            for (let dash = piece[0] + 1; dash + 2 <= piece[1]; dash += 4) lay([dash, dash + 2], middle, 0.12);
    }
};

/** One sodium lamp on a mast at the side of the road, most of them still coming on. */
const standLamp = (context: ChunkContext, { frame, half, place, isGangway }: Roads): void => {
    const { random, size } = context;
    const middle = size / 2;
    const hand = random.pick([1, -1] as const);
    if (isGangway) {
        const [x, z] = frame.point(middle, middle + hand * (half - 0.12));
        context.mesh.tube('metalRust', [x, 0, z], [x, 2.35, z], 0.025, 6);
        addBulb(context, [x, 2.45, z], { candela: 9, state: fixtureState(random, { flickering: 0.12, dead: 0.25 }) });
        return;
    }
    const along = place.isCrossing ? middle - viaductConfig.crossings.half - 1.2 : random.pick([5.2, size - 5.2]);
    const mast: PropPlacement = {
        position: frame.point(along, middle + hand * (half - 0.62)),
        turns: frame.facingAcross(hand === 1 ? -1 : 1),
    };
    if (!context.placement.claim(footprintOf(mast, [0.5, 0.5]), { borderMargin: -1 })) return;

    addStreetLamp(context, mast, {
        height: 7.2,
        head: 'arm',
        state: fixtureState(random, { flickering: 0.1, dead: 0.16 }),
    });
};

/** What is left at the end of a road nobody finished: the bars of its concrete out over the air, and a board across it with a red lamp. */
const leaveUnfinished = (context: ChunkContext, { frame, half, broken, place }: Roads): void => {
    const { mesh, random, size } = context;
    const middle = size / 2;
    for (const { along, towards } of broken) {
        if (place.row !== 'gangway')
            for (let across = -half + 0.4; across < half - 0.3; across += 0.55)
                for (const y of [-0.3, -0.95]) {
                    const [x, z] = frame.point(along, middle + across);
                    const [tx, tz] = frame.point(
                        along + towards * random.range(0.5, 1.6),
                        middle + across + random.range(-0.15, 0.15),
                    );
                    mesh.tube('metalRust', [x, y, z], [tx, y - random.range(0, 0.35), tz], 0.018, 5);
                }
        const board: PropPlacement = {
            position: frame.point(along - towards * 1.3, middle),
            turns: frame.facingAlong(towards === 1 ? -1 : 1),
        };
        const wide = Math.min(1.5, half - 0.3);
        if (!context.placement.claim(footprintOf(board, [wide * 2, 0.5]), { borderMargin: -1 })) continue;

        context.withFrame(board, () => {
            for (const x of [-wide + 0.1, wide - 0.1])
                mesh.box('metalRust', [x - 0.03, 0, -0.2], [x + 0.03, 1.05, 0.2]);
            for (const y of [0.45, 0.8]) mesh.box('plasticWhite', [-wide, y, 0.2], [wide, y + 0.2, 0.235]);
            for (const y of [0.45, 0.8])
                for (let x = -wide + 0.1; x < wide - 0.3; x += 0.7)
                    mesh.box('paintRed', [x, y, 0.235], [x + 0.34, y + 0.2, 0.239], ['n']);
            addGlow(context, 'signalRed', { lightPosition: [0, 1.25, 0.3], candela: 3 }, (slot) =>
                mesh.sphere(slot, [0, 1.12, 0.2], 0.08, 10),
            );
            context.addBoxCollider({ x0: -wide, x1: wide, z0: -0.2, z1: 0.24 });
        });
    }
};

/** The deck at the very end of a road that leads nowhere, broad enough for whatever is found there: along the road, and across from its middle. */
const deadEndDeck: [Vec2, Vec2] = [
    [2.5, 13.5],
    [-6.5, 6.5],
];

/** Builds a room of the viaducts round its roads, and whatever it `holds` besides. */
const buildViaduct = (
    context: ChunkContext,
    widened: [Vec2, Vec2] | undefined,
    holds: (roads: Roads) => void = () => {},
): void => {
    const { info, size, mesh } = context;
    context.standAlone();
    context.keepItsLight();
    const roads = roadsOf(info, info.record.deadEnd ? deadEndDeck : widened);
    if (roads.isGangway) context.finishIn({ floor: 'grating' });
    layDecks(context, roads);
    context.ceilingHoles.push({ x0: 0, z0: 0, x1: size, z1: size });
    context.glazed = true;
    standOnLegs(mesh, roads);
    paintRoad(context, roads);
    leaveUnfinished(context, roads);
    holds(roads);
    standLamp(context, roads);
    raiseSpans(mesh, info, roads.decks);
};

const viaduct = (label: string, weight: number, build: Archetype['build']): Archetype => ({
    zone: 'viaduct',
    label,
    weight,
    takesStairs: false,
    keepsSquare: true,
    worksWalls: true,
    build,
});

/** A length of road with no floor to spare for anything strange. */
const narrowly = (archetype: Archetype): Archetype => ({ ...archetype, holdsOddities: false });

/**
 * A length of road in the air, with its lamp, and the others over and under it going somewhere else. Where it was never joined to
 * anything it stops, with its bars sticking out.
 */
const viaductRoad = narrowly(viaduct('Road in the air', 4, (context) => buildViaduct(context, undefined)));

/** The signs over the road: a beam from side to side of it, and boards as big as a room, blue or green, with nothing on them. */
const viaductGantry = viaduct('Signs over the road', 1.5, (context) =>
    buildViaduct(context, undefined, ({ frame, half, place }) => {
        const { random, mesh, size } = context;
        if (place.row === 'gangway') return;

        const middle = size / 2;
        const at: PropPlacement = {
            position: frame.point(middle, middle),
            turns: frame.facingAlong(random.pick([1, -1])),
        };
        const paint = random.pick(['paintBlue', 'paintGreen'] as const);
        const [low, tall] = [5.3, 2.2];
        context.withFrame({ ...at, decay: 'whole' }, () => {
            const leg = half - 0.5;
            for (const x of [-leg, leg]) {
                mesh.box('metalDark', [x - 0.12, 0, -0.16], [x + 0.12, low + tall, 0.16]);
                context.addBoxCollider({ x0: x - 0.14, x1: x + 0.14, z0: -0.18, z1: 0.18 });
            }
            for (const y of [low + 0.2, low + tall - 0.35])
                mesh.box('metalDark', [-leg, y, -0.1], [leg, y + 0.16, 0.1]);
            const boards = half > 4 ? [-2.15, 2.15] : [0];
            const lit = random.integer(0, boards.length - 1);
            for (const [index, x] of boards.entries()) {
                mesh.box('plasticWhite', [x - 1.85, low, 0.12], [x + 1.85, low + tall, 0.18]);
                mesh.box(paint, [x - 1.78, low + 0.07, 0.18], [x + 1.78, low + tall - 0.07, 0.186], ['n']);
                mesh.box('metalDark', [x - 1.2, low - 0.16, 0.5], [x + 1.2, low - 0.1, 0.62]);
                if (index === lit)
                    addGlow(context, 'tube', { lightPosition: [x, low - 0.05, 0.9], candela: 9 }, (slot) =>
                        mesh.box(slot, [x - 1.1, low - 0.1, 0.52], [x + 1.1, low - 0.07, 0.6]),
                    );
            }
        });
        context.addSight(at.position, 2, 'sombre');
    }),
);

/** Where the road was paid for: it broadens under a canopy to a row of booths, every arm of them up, and one with its light on. */
const viaductToll = narrowly(
    viaduct('Toll booths', 0.9, (context) =>
        buildViaduct(
            context,
            [
                [3.2, 12.8],
                [-7.2, 7.2],
            ],
            ({ frame }) => {
                const { random, mesh, size } = context;
                const middle = size / 2;
                const islands = [-5, -1.7, 1.7, 5];
                const lit = random.integer(0, islands.length - 1);
                const canopy = frame.rect([middle - 2.6, middle + 2.6], [middle - 7, middle + 7]);
                mesh.box('metalPaint', [canopy.x0, 4.7, canopy.z0], [canopy.x1, 5.25, canopy.z1]);
                for (const [index, aside] of islands.entries()) {
                    const booth: PropPlacement = {
                        position: frame.point(middle, middle + aside),
                        turns: frame.facingAlong(1),
                    };
                    if (!context.placement.claim(footprintOf(booth, [1, 3.4]), { borderMargin: -1 })) continue;

                    context.withFrame({ ...booth, decay: 'whole' }, () => {
                        mesh.box('concrete', [-0.5, 0, -1.7], [0.5, 0.16, 1.7], ['bottom']);
                        mesh.box('metalPaint', [-0.42, 0.16, -0.9], [0.42, 1.05, 0.9], ['bottom']);
                        mesh.box('metalPaint', [-0.46, 2.3, -0.95], [0.46, 2.45, 0.95]);
                        for (const x of [-0.4, 0.4])
                            for (const z of [-0.87, 0.87])
                                mesh.box('metalDark', [x - 0.03, 1.05, z - 0.03], [x + 0.03, 2.3, z + 0.03]);
                        for (const x of [-0.41, 0.41])
                            mesh.box('glass', [x - 0.006, 1.05, -0.85], [x + 0.006, 2.3, 0.85], ['top', 'bottom']);
                        mesh.box('metalDark', [-0.08, 2.45, -1.55], [0.08, 4.7, -1.4]);
                        if (index === lit)
                            addGlow(context, 'bulbWarm', { lightPosition: [0, 2.05, 0], candela: 12 }, (slot) =>
                                mesh.box(slot, [-0.25, 2.26, -0.5], [0.25, 2.3, 0.5]),
                            );
                        mesh.box('paintYellow', [0.28, 0.16, 1.2], [0.48, 1.1, 1.45]);
                        mesh.orientedBox(
                            'plasticWhite',
                            [0.42, 2.45, 1.32],
                            [0.04, 1.5, 0.03],
                            [0, 0, random.range(-0.1, 0.06)],
                        );
                        context.addBoxCollider({ x0: -0.5, x1: 0.5, z0: -1.7, z1: 1.7 });
                    });
                }
                context.addSight(frame.point(middle, middle + islands[lit]), 1.5, 'sombre');
            },
        ),
    ),
);

/** A place to pull in: the road is wider for a few metres, with a telephone on a post, and at times a car that somebody walked away from. */
const viaductLayby = viaduct('Lay-by', 1.3, (context) => {
    const { info, random } = context;
    const { row } = viaductPlaceAt(info.worldSeed, info.coordinates);
    const hand = random.pick([1, -1] as const);
    const half = viaductConfig.half[row];
    const widened: [Vec2, Vec2] = [
        [3, 13],
        hand === 1 ? [0, Math.min(7.6, half + 2.9)] : [-Math.min(7.6, half + 2.9), 0],
    ];
    buildViaduct(context, widened, ({ frame }) => {
        const { mesh, size } = context;
        const middle = size / 2;
        const far = Math.min(7.6, half + 2.9);
        const post: PropPlacement = {
            position: frame.point(4, middle + hand * (far - 0.6)),
            turns: frame.facingAcross(hand === 1 ? -1 : 1),
        };
        if (context.placement.claim(footprintOf(post, [0.5, 0.5]), { borderMargin: -1 })) {
            context.withFrame({ ...post, decay: 'whole' }, () => {
                mesh.box('plasticYellow', [-0.17, 0, -0.14], [0.17, 1.5, 0.14], ['bottom']);
                mesh.box('metalDark', [-0.11, 0.95, 0.14], [0.11, 1.32, 0.15]);
                mesh.cylinder('chrome', [0, 0.155], 0.03, [1.0, 1.02], { segments: 8 });
                addGlow(context, 'signalAmber', { lightPosition: [0, 1.75, 0.2], candela: 4 }, (slot) =>
                    mesh.box(slot, [-0.13, 1.5, -0.1], [0.13, 1.62, 0.1]),
                );
                context.addBoxCollider({ x0: -0.18, x1: 0.18, z0: -0.15, z1: 0.16 });
            });
            context.addSight(post.position, 0.8, 'sombre');
        }
        if (row === 'gangway' || !random.chance(0.45)) return;

        const car: PropPlacement = {
            position: frame.point(9, middle + hand * (far - 1.45)),
            turns: frame.facingAlong(random.pick([1, -1])),
            elevation: 0,
        };
        if (context.placement.claim(footprintOf(car, [1.9, 4.5]), { borderMargin: -1 }))
            addCar(context, car, random.pick(carPaints), { state: 'parked' });
    });
});

export const viaductArchetypes = {
    viaductRoad,
    viaductGantry,
    viaductToll,
    viaductLayby,
} satisfies Record<string, Archetype>;
