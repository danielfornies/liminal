import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitWindow } from '../../construction/elements/backlit';
import { addPool } from '../../construction/elements/pool';
import { addColumn, addSkylight } from '../../construction/elements/structure';
import { addWallPanel } from '../../construction/elements/wallDecor';
import {
    addBrazier,
    addGranaryJar,
    addGreatPlinth,
    addLoom,
    addSackHeap,
    addScribeDesk,
    addScrollRack,
    addStoneBasin,
    addStoneBench,
    addWellHead,
} from '../../construction/props/amberProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { rectAround } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { pickPiece } from '../artworks';
import type { Archetype } from './archetype';
import { alongSolidWalls, fullRect, maybeDaylight, scatter } from './grandKit';
import { axisFrame, claimFreeSpot, gridCenters, preferredAxis, randomTurns, solidSides } from './recipes';

/** Low gold sun through louvres or leaded panes, strong enough to read by and no more. */
const amberGlasses = ['backlitLouvre', 'backlitLouvre', 'backlitPanesWarm', 'backlitLeaded'] as const;

/** A shallow step up, `height` high, over `rect`: walked on, claimed. */
const addStep = (context: ChunkContext, rect: Rect, height: number): boolean => {
    if (!context.clearOfStairs(rect) || !context.placement.claim(rect)) return false;

    context.mesh.box('amberStone', [rect.x0, 0, rect.z0], [rect.x1, height, rect.z1], ['bottom']);
    context.addFloorRegion(rect, height);
    return true;
};

/**
 * A scriptorium: rows of slanted desks facing a wall of louvred glass the colour of honey, a stool at each, rolls of
 * parchment lying open, racks of scrolls along the other walls. No lamp; the sun is enough while it lasts.
 */
const scriptorium: Archetype = {
    zone: 'amberHalls',
    label: 'Scriptorium',
    weight: 2,
    build: (context) => {
        const { random } = context;
        context.raiseCeiling(random.pick([9, 11]));
        maybeDaylight(context, 1, {
            walls: random.integer(1, 2),
            glass: [...amberGlasses],
            layout: 'ribbon',
            top: 5,
            frame: 'amberBronze',
            strength: 1.2,
        });
        const frame = axisFrame(preferredAxis(context));
        for (let row = 0; row < 3; row++)
            for (let desk = 0; desk < 2; desk++) {
                const position = frame.point(3.2 + row * 3.4, 4.6 + desk * 4.8);
                if (!random.chance(0.85) || !context.placement.claim(rectAround(position, 1.1, 1.1))) continue;

                addScribeDesk(context, { position, turns: frame.facingAlong(1) }, 1.6);
            }
        alongSolidWalls(context, 2.4, [2, 0.6], (position, turns) => {
            if (random.chance(0.3)) addScrollRack(context, { position, turns }, 2);
        });
    },
};

/**
 * A cistern: a hall nearly filled by dark water, round columns standing up out of it in a grid, a dry
 * path round it, and high windows of dappled glass letting down a light like the bottom of a lake.
 */
const cistern: Archetype = {
    zone: 'amberHalls',
    label: 'Cistern',
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([12, 14]));
        maybeDaylight(context, 1, {
            walls: 2,
            glass: 'backlitDappled',
            layout: 'clerestory',
            frame: 'amberBronze',
            strength: 1.1,
        });
        const inset = 3;
        const pool = { x0: inset, z0: inset, x1: size - inset, z1: size - inset };
        addPool(context, pool, {
            depth: 1.4,
            copingWidth: 0.35,
            finish: { coping: 'amberStone', tile: 'amberBasaltFloor', water: 'amberWater', light: 'amberGlow' },
        });
        for (const x of [5.4, 8, 10.6])
            for (const z of [5.4, 8, 10.6])
                if (random.chance(0.8))
                    addColumn(context, [x, z], {
                        style: 'round',
                        radius: 0.42,
                        material: random.pick(['amberStone', 'amberSand', 'amberDarkStone'] as const),
                    });
        scatter(context, random.integer(0, 2), [1.2, 0.3], (placement) => addStoneBench(context, placement, 2.4), 0.5);
    },
};

/**
 * A sun chapel: a whole wall of warm glass, the sun in it as large as a door, stone benches set in arcs
 * facing it, and at the middle a plinth on which one piece is shown to it.
 */
const sunChapel: Archetype = {
    zone: 'amberHalls',
    label: 'Sun chapel',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([12, 16]));
        const sides = solidSides(context);
        if (sides.length) {
            const side = random.pick(sides);
            addBacklitWindow(context, side, [2, size - 2], [0.8, Math.min(context.ceilingHeight - 1, 9)], {
                glass: 'backlitPanesWarm',
                frame: 'amberBronze',
                strength: 1.7,
            });
        }
        maybeDaylight(context, 0.4, { walls: 1, glass: 'backlitLouvre', layout: 'clerestory', frame: 'amberBronze' });
        const middle = size / 2;
        if (
            context.clearOfStairs(rectAround([middle, middle], 2)) &&
            context.placement.isFree(rectAround([middle, middle], 2))
        ) {
            const height = addGreatPlinth(context, [middle, middle], 1.2, random.range(0.9, 1.2));
            const piece = pickPiece(context, random, 'large');
            if (piece) {
                piece.draw({ position: [middle, middle], turns: 0, elevation: height });
                context.addSight([middle, middle], Math.max(...piece.half), piece.tone, piece.motif);
            }
        }
        scatter(context, random.integer(4, 7), [1, 0.3], (placement) => addStoneBench(context, placement, 2), 0.7);
    },
};

/**
 * A terrace of stone basins: shallow steps up the room in three tiers, each tier a row of wide basins of
 * still water on stems, a well-head at the top, brazier bowls gone cold between.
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
                if (random.chance(0.8))
                    addStoneBasin(context, { position, turns: 0, elevation: height }, random.range(0.6, 0.95));
            }
        }
        const top = frame.point(size - 2.2, size / 2);
        if (context.placement.claim(rectAround(top, 1))) addWellHead(context, { position: top, turns: 0 });
        scatter(context, random.integer(1, 3), [0.5, 0.5], (placement) => addBrazier(context, placement));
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
 * A granary: great clay jars in rows, higher than a person, sacks heaped between them on a floor of timber, a
 * clerestory of louvres under the roof laying slats of light across the lids.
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
        for (const x of gridCenters(size, 3.2))
            for (const z of gridCenters(size, 3.2)) {
                const position: Vec2 = [x + random.range(-0.2, 0.2), z + random.range(-0.2, 0.2)];
                if (random.chance(0.35) || !context.placement.claim(rectAround(position, 1))) continue;

                addGranaryJar(context, { position, turns: randomTurns(random) }, random.range(1.1, 2.1));
            }
        scatter(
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
        void claimFreeSpot;
        void fullRect;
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
} satisfies Record<string, Archetype>;
