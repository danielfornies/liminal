import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitWindow } from '../../construction/elements/backlit';
import { addPool } from '../../construction/elements/pool';
import { addColumn, addSkylight } from '../../construction/elements/structure';
import { addWallPanel } from '../../construction/elements/wallDecor';
import {
    addBrazier,
    addDeck,
    addGranaryJar,
    addLoom,
    addSackHeap,
    addScribeDesk,
    addScrollRack,
    addStoneBasin,
    addStoneBench,
    addWellHead,
    slotAbove,
} from '../../construction/props/amberProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { alongSolidWalls, maybeDaylight, rankOf } from './grandKit';
import { axisFrame, axisFrameTowards, preferredAxis, randomTurns, solidSides } from './recipes';

/** Low gold sun through louvres or leaded panes, strong enough to read by and no more. */
const amberGlasses = ['backlitLouvre', 'backlitLouvre', 'backlitPanesWarm', 'backlitLeaded'] as const;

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
 * A scriptorium as a monastery cut it: a single row of carrels along the glazed wall, one desk and one stool to
 * each, every scribe facing the light, a brazier in the middle for the cold, and the armaria, the book
 * chests, along the other walls. No lamp; the sun is enough while it lasts.
 */
const scriptorium: Archetype = {
    zone: 'amberHalls',
    label: 'Scriptorium',
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([8, 9]));
        const solid = solidSides(context);
        const lit = solid.length ? random.pick(solid) : random.pick(['n', 's', 'w', 'e'] as const);
        maybeDaylight(context, 1, {
            sides: [lit],
            walls: 1,
            glass: [...amberGlasses],
            layout: 'ribbon',
            top: 5,
            frame: 'amberBronze',
            strength: 1.3,
        });
        const frame = axisFrameTowards(lit);
        for (let carrel = 0; carrel < 6; carrel++) {
            const position = frame.point(size - 1.9, 1.9 + carrel * 2.44);
            if (!random.chance(0.9) || !context.placement.claim(rectAround(position, 1.1, 0.9))) continue;

            addScribeDesk(context, { position, turns: frame.facingAlong(1) }, 1.6);
        }
        rankOf(context, 1, [0.6, 0.6], (placement) => addBrazier(context, placement), 0.6);
        alongSolidWalls(context, 2.4, [2, 0.6], (position, turns, side) => {
            if (side !== lit && random.chance(0.4)) addScrollRack(context, { position, turns }, 2);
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
 * A terrace of stone basins: shallow steps up the room in three tiers, each tier a row of wide basins of
 * still water on stems, a well-head at the top.
 */
const basinTerrace: Archetype = {
    zone: 'amberHalls',
    label: 'Basin terrace',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        maybeDaylight(context, 0.6, {
            walls: 1,
            glass: [...amberGlasses],
            layout: 'ribbon',
            top: 5,
            frame: 'amberBronze',
        });
        const frame = axisFrame(preferredAxis(context));
        for (let tier = 0; tier < 3; tier++) {
            const along: Vec2 = [4 + tier * 3.2, 4 + (tier + 1) * 3.2];
            const height = (tier + 1) * 0.3;
            const rect = frame.rect(along, [3, size - 3]);
            if (!addStep(context, rect, height)) break;

            for (const by of [4.8, size / 2, size - 4.8]) {
                const position = frame.point((along[0] + along[1]) / 2, by);
                // The well-head stands in the middle of the topmost tier, a basin either side of it.
                if (tier === 2 && by === size / 2) addWellHead(context, { position, turns: 0, elevation: height });
                else if (random.chance(0.8))
                    addStoneBasin(context, { position, turns: 0, elevation: height }, random.range(0.6, 0.95));
            }
        }
        rankOf(context, random.integer(1, 3), [0.5, 0.5], (placement) => addBrazier(context, placement));
    },
};

/**
 * A loom room: standing looms in rows with their warps hung and cloth half woven, long cloths in madder and
 * indigo hung down the walls, and a louvred window letting the light fall slantwise on the threads.
 */
const loomRoom: Archetype = {
    zone: 'amberHalls',
    label: 'Loom room',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([8, 10]));
        maybeDaylight(context, 1, {
            walls: 2,
            glass: ['backlitLouvre', 'backlitPaper'],
            layout: 'ribbon',
            frame: 'amberBronze',
            strength: 1.2,
        });
        const frame = axisFrame(preferredAxis(context));
        for (let row = 0; row < 3; row++)
            for (let loom = 0; loom < 3; loom++) {
                const position = frame.point(3.4 + row * 4.2, 3.2 + loom * 4.8);
                if (random.chance(0.85) && context.placement.claim(rectAround(position, 1.2, 1.2)))
                    addLoom(context, { position, turns: frame.facingAlong(1) }, 1.6);
            }
        for (const side of solidSides(context))
            for (let along = 3; along < size - 2; along += 4.4)
                addWallPanel(
                    context,
                    side,
                    [along - 0.9, along + 0.9],
                    [1.2, context.ceilingHeight - 2],
                    random.pick(['amberCloth', 'amberClothIndigo'] as const),
                    'amberBronze',
                );
    },
};

/**
 * A granary as the desert towns and the Roman horrea kept grain: two ranks of great clay jars, higher than a
 * person, down both long walls with a wide aisle between them for the carts, sacks heaped at the end where the
 * grain came in, and a clerestory of louvres under the roof laying slats of light across the lids.
 */
const granary: Archetype = {
    zone: 'amberHalls',
    label: 'Granary',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([9, 12]));
        maybeDaylight(context, 1, {
            walls: 3,
            glass: 'backlitLouvre',
            layout: 'clerestory',
            frame: 'amberBronze',
            strength: 1.1,
        });
        const frame = axisFrame(preferredAxis(context));
        for (const across of [1.7, 4.1, size - 4.1, size - 1.7])
            for (let along = 1.9; along < size - 1; along += 2.5) {
                const position = frame.point(along + random.range(-0.15, 0.15), across + random.range(-0.1, 0.1));
                if (random.chance(0.15) || !context.placement.claim(rectAround(position, 1))) continue;

                addGranaryJar(context, { position, turns: randomTurns(random) }, random.range(1.3, 2.1));
            }
        rankOf(
            context,
            random.integer(2, 4),
            [0.9, 0.35],
            (placement) => addSackHeap(context, placement, random.integer(3, 8)),
            0.6,
        );
    },
};

/**
 * The hall of the stopped sun: one shaft of gold standing in the middle of the floor like a pillar, round it
 * a ring of jars and basins each come apart in its own way, as if the afternoon had stopped them mid-fall.
 */
const stoppedSun: Archetype = {
    zone: 'amberHalls',
    label: 'Hall of the stopped sun',
    weight: 0.8,
    build: (context) => {
        const { random, size } = context;
        const middle = size / 2;
        addSkylight(context, rectAround([middle, middle], 1.2), {
            mullionSpacing: 30,
            shaftHeight: 1.6,
            beam: 'amberShaft',
        });
        for (const [radius, count] of [
            [2.8, 4],
            [5, 5],
        ] as const)
            for (let item = 0; item < count; item++) {
                const angle = (item / count) * Math.PI * 2 + radius;
                const position: Vec2 = [middle + Math.sin(angle) * radius, middle + Math.cos(angle) * radius];
                if (!context.placement.claim(rectAround(position, 0.8))) continue;

                const placement = {
                    position,
                    turns: 0 as const,
                    decay: randomPropDecay(random, context.ceilingHeight),
                };
                if (random.chance(0.5)) addStoneBasin(context, placement, random.range(0.6, 0.9));
                else addGranaryJar(context, placement, random.range(1.1, 1.8));
            }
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
