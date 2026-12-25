import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitWindow } from '../../construction/elements/backlit';
import { addBulb } from '../../construction/elements/lighting';
import { addPool } from '../../construction/elements/pool';
import { addColumn, addSkylight } from '../../construction/elements/structure';
import { addGrainHill, addHungScroll, addRestingSun, addThreadFan } from '../../construction/props/amberHallProps';
import {
    addDeck,
    addLoom,
    addScribeDesk,
    addStoneBasin,
    addStoneBench,
    slotAbove,
} from '../../construction/props/amberProps';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { oppositeSide } from '../../types/world';
import type { Archetype } from './archetype';
import { maybeDaylight, rankOf } from './grandKit';
import { axisFrame, axisFrameTowards, preferredAxis, solidSides, twinsIn } from './recipes';

/** The pool's finish in the baths and the cistern: dark stone under tea-coloured water, with gold lamps under it. */
const darkPool = { coping: 'amberStone', tile: 'amberBasaltFloor', water: 'amberWater', light: 'amberGlow' } as const;

/** A shallow step up, `height` high, over `rect`: walked on, claimed. */
const addStep = (context: ChunkContext, rect: Rect, height: number): boolean => {
    if (!context.clearOfStairs(rect) || !context.placement.claim(rect)) return false;

    context.mesh.box('amberStone', [rect.x0, 0, rect.z0], [rect.x1, height, rect.z1], ['bottom']);
    context.addFloorRegion(rect, height);
    return true;
};

/**
 * A scriptorium: one desk, one stool, one brazier for the cold, and the one scroll that has been written at it, hung to dry
 * in loops from the floor to the roof down both sides of the hall, every hand's breadth of it covered.
 */
const scriptorium: Archetype = {
    zone: 'amberHalls',
    label: 'Scriptorium',
    weight: 2,
    build: (context) => {
        context.standAlone();
        const { size, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        for (const across of [middle - 4.1, middle + 4.1]) {
            const hung = { wide: 2.6, sheets: 8, pitch: 1.5, heights: [0.5, 9] as Vec2 };
            const run = hung.pitch * (hung.sheets - 1);
            const from = middle - run / 2;
            const footprint = frame.rect([from - 0.2, from + run + 0.2], [across - 1.4, across + 1.4]);
            if (!context.clearOfStairs(footprint) || !placement.claim(footprint)) continue;

            addHungScroll(context, { position: frame.point(from, across), turns: frame.facingAlong(1) }, hung);
        }
        const desk = frame.point(middle, middle);
        if (placement.claim(rectAround(desk, 1.1))) {
            addScribeDesk(context, { position: desk, turns: frame.facingAlong(1) }, 1.6);
            addBulb(context, [desk[0], 2.2, desk[1]], { cableTop: context.ceilingHeight, candela: 22 });
        }
        addSkylight(context, slotAbove(context, frame.point(size - 2.6, middle), [0.8, 0.8]), {
            mullionSpacing: 30,
            shaftHeight: 1.6,
            beam: 'amberShaft',
        });
    },
};

/**
 * A cistern after the great ones of Constantinople: a hall nearly filled by dark water, round columns standing up
 * out of it on a grid of 4.8 m, two timber walks among them, a dry path round the edge, and high windows of
 * dappled glass letting down a light like the bottom of a lake.
 */
const cistern: Archetype = {
    zone: 'amberHalls',
    label: 'Cistern',
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([9, 10]));
        maybeDaylight(context, 1, {
            walls: 2,
            glass: 'backlitDappled',
            layout: 'clerestory',
            frame: 'amberBronze',
            strength: 1.1,
        });
        const inset = 2.2;
        const pool = rectOf(inset, inset, size - inset, size - inset);
        addPool(context, pool, { depth: 1.4, copingWidth: 0.35, finish: darkPool });
        const frame = axisFrame(preferredAxis(context));
        const walks = [frame.rect([0, size], [5.6 - 0.7, 5.6 + 0.7]), frame.rect([0, size], [10.4 - 0.7, 10.4 + 0.7])];
        for (const walk of walks) addDeck(context, walk);
        const columns = [3.2, 8, 12.8];
        for (const x of columns)
            for (const z of columns)
                if (random.chance(0.9))
                    addColumn(context, [x, z], {
                        style: 'round',
                        radius: 0.45,
                        material: random.pick(['amberStone', 'amberSand', 'amberDarkStone'] as const),
                    });
        rankOf(context, random.integer(0, 2), [1.2, 0.3], (placement) => addStoneBench(context, placement, 2.4), 0.5);
    },
};

/**
 * A chapel of light after the small churches of Osaka: a bare room of plain stone and nothing in it but rows of
 * benches facing one wall, in which a cross is cut clean through, vertical and crossbar, so the sun stands there
 * as a cross of its own. The aisle is down the middle.
 */
const sunChapel: Archetype = {
    zone: 'amberHalls',
    label: 'Sun chapel',
    weight: 1.6,
    build: (context) => {
        context.standAlone();
        const { random, size } = context;
        context.raiseCeiling(random.pick([8, 10]));
        const solid = solidSides(context);
        const facing = solid.length ? random.pick(solid) : random.pick(['n', 's', 'w', 'e'] as const);
        const top = context.ceilingHeight - 0.6;
        const bar = Math.round(top * 0.6);
        const [middle, stem, arm] = [size / 2, 0.3, 4.6];
        const glass = { glass: 'backlitPanesWarm', frame: 'amberBronze', strength: 1.8 } as const;
        if (context.info.edges[facing].shape.kind === 'wall') {
            addBacklitWindow(context, facing, [middle - stem, middle + stem], [0.3, top], glass);
            addBacklitWindow(context, facing, [middle - arm, middle - stem], [bar, bar + 0.6], glass);
            addBacklitWindow(context, facing, [middle + stem, middle + arm], [bar, bar + 0.6], glass);
        }
        const frame = axisFrameTowards(facing);
        for (let along = 3; along < size - 4.4; along += 1.3)
            for (const sign of [-1, 1]) {
                const across = middle + sign * 2.1;
                const seat = frame.rect([along - 0.45, along + 0.45], [across - 1.25, across + 1.25]);
                if (context.placement.claim(seat, { borderMargin: 0.1 }))
                    addStoneBench(context, { position: frame.point(along, across), turns: frame.facingAlong(1) }, 2.4);
            }
    },
};

/**
 * A terrace of stone basins: a low stone island in the middle of the floor and nine wide bowls of still water standing on
 * it in ranks, all alike, as if set out for a crowd to wash its hands. One shaft of sun finds the one in the middle.
 */
const basinTerrace: Archetype = {
    zone: 'amberHalls',
    label: 'Basin terrace',
    weight: 1.6,
    worksWalls: true,
    build: (context) => {
        context.standAlone();
        const { size } = context;
        const middle: Vec2 = [size / 2, size / 2];
        const half = [4.6, 4, 3.4].find((reach) => addStep(context, rectAround(middle, reach), 0.3));
        if (!half) return;

        const alike = twinsIn(context);
        const pitch = (half * 2) / 3;
        for (let x = 0; x < 3; x++)
            for (let z = 0; z < 3; z++) {
                const position: Vec2 = [middle[0] + (x - 1) * pitch, middle[1] + (z - 1) * pitch];
                alike(() =>
                    addStoneBasin(context, { position, turns: 0, elevation: 0.3, decay: 'whole' }, half * 0.21),
                );
            }
        addSkylight(context, slotAbove(context, middle, [0.7, 0.7]), {
            mullionSpacing: 30,
            shaftHeight: 1.6,
            beam: 'amberShaft',
        });
    },
};

/**
 * A loom room: one loom against the end of the hall, and its threads let out over the whole of it, a hundred and more of them
 * fanning up from the beam to a rail under the roof, so that you walk about beneath a cloth nobody has woven yet.
 */
const loomRoom: Archetype = {
    zone: 'amberHalls',
    label: 'Loom room',
    weight: 1.6,
    build: (context) => {
        context.standAlone();
        const { random, size, placement } = context;
        maybeDaylight(context, 1, {
            walls: 1,
            glass: ['backlitLouvre', 'backlitPaper'],
            layout: 'ribbon',
            frame: 'amberBronze',
            strength: 1.2,
        });
        const [behind] = random.shuffle(solidSides(context));
        const frame = behind ? axisFrameTowards(oppositeSide[behind]) : axisFrame(preferredAxis(context));
        const middle = size / 2;
        // At the end of the hall where the doors leave room for it, or else further out on the floor.
        const place = [1.9, 3.6, 5.2]
            .flatMap((along) => [middle, middle - 3, middle + 3].map((across): Vec2 => [along, across]))
            .find(([along, across]) => placement.claim(rectAround(frame.point(along, across), 1.3)));
        if (!place) return;

        const [along, across] = place;
        addLoom(context, { position: frame.point(along, across), turns: frame.facingAlong(-1), decay: 'whole' }, 2.2);
        const threads = {
            beam: 2.1,
            from: 2.1,
            reach: size - 1.5 - along,
            rail: 11 - Math.abs(across - middle),
            to: 8.2,
        };
        addThreadFan(context, { position: frame.point(along + 0.3, across), turns: frame.facingAlong(1) }, threads);
        const under = frame.point(8.5, middle);
        context.addLight([under[0], 3, under[1]], { color: 0xffb35a, candela: 40, behavior: steadyLight });
    },
};

/**
 * A granary: no jars and no sacks, only the grain, a hill of it as high as a house in the middle of the floor, and the thin
 * bright stream it is still growing from, coming down with the sun through one hole in the roof.
 */
const granary: Archetype = {
    zone: 'amberHalls',
    label: 'Granary',
    weight: 1.6,
    build: (context) => {
        context.standAlone();
        const { size } = context;
        const middle: Vec2 = [size / 2, size / 2];
        const radius = [4.4, 3.6, 2.8].find((reach) => context.placement.claim(rectAround(middle, reach)));
        if (!radius) return;

        addGrainHill(context, middle, radius);
        addSkylight(context, slotAbove(context, middle, [1.5, 1.5]), {
            mullionSpacing: 30,
            shaftHeight: 1.6,
            beam: 'amberShaft',
        });
        context.addLight([middle[0] + radius * 0.8, radius * 0.72 + 1.6, middle[1] + radius * 0.6], {
            color: 0xffb35a,
            candela: 60,
            behavior: steadyLight,
        });
    },
};

/**
 * The hall of the stopped sun: it has come down through the roof as far as the floor, and there it rests, in a ring of black
 * stone, taller than you are by three times. There is no other light, and no need of any.
 */
const stoppedSun: Archetype = {
    zone: 'amberHalls',
    label: 'Hall of the stopped sun',
    weight: 0.8,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'amberBasaltFloor', wallLower: 'amberDarkStone', wallUpper: 'amberDarkStone' });
        const middle: Vec2 = [context.size / 2, context.size / 2];
        const radius = [3, 2.5, 2].find((reach) => context.placement.claim(rectAround(middle, reach + 0.9)));
        if (radius) addRestingSun(context, middle, radius);
    },
};

/**
 * Stone baths after the thermal baths of Vals: a hall of dark stone cut into four blocks by a cross of dry
 * walkways, a pool sunk in each block, one of them a slab to rest on instead. Slits in the roof slabs lay thin bars
 * of sun along the walkways and the water throws them back up the stone.
 */
const stoneBaths: Archetype = {
    zone: 'amberHalls',
    label: 'Stone baths',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([6, 7]));
        const [margin, walk] = [2.2, 1.8];
        const block = (size - 2 * margin - walk) / 2;
        const spans = [
            [margin, margin + block],
            [margin + block + walk, size - margin],
        ] as const;
        const resting = random.integer(0, 3);
        spans.forEach(([x0, x1], column) =>
            spans.forEach(([z0, z1], row) => {
                const rect = rectOf(x0, z0, x1, z1);
                if (!context.clearOfStairs(expandRect(rect, 0.6))) return;

                if (column * 2 + row === resting && random.chance(0.6)) {
                    addStep(context, rect, 0.42);
                    return;
                }
                addPool(context, rect, {
                    depth: random.pick([0.9, 1.1, 1.3]),
                    copingWidth: 0.3,
                    stepsFrom: column ? 'w' : 'e',
                    finish: darkPool,
                });
            }),
        );
        const middle = size / 2;
        const slots = [
            slotAbove(context, [middle, 3.4], [0.3, 1.5]),
            slotAbove(context, [middle, size - 3.4], [0.3, 1.5]),
            slotAbove(context, [3.4, middle], [1.5, 0.3]),
            slotAbove(context, [size - 3.4, middle], [1.5, 0.3]),
        ];
        for (const slot of slots)
            addSkylight(context, slot, { mullionSpacing: 30, shaftHeight: 1.6, beam: 'amberShaft' });
        rankOf(context, random.integer(1, 3), [1.2, 0.3], (placement) => addStoneBench(context, placement, 2.2), 0.5);
    },
};

export const amberRoomArchetypes = {
    scriptorium,
    cistern,
    sunChapel,
    basinTerrace,
    loomRoom,
    granary,
    stoppedSun,
    stoneBaths,
} satisfies Record<string, Archetype>;
