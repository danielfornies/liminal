import type { ChunkContext } from '../../construction/ChunkContext';
import { addCabin, type CabinState, cabinSize } from '../../construction/elements/cabin';
import { addGranaryJar } from '../../construction/props/amberProps';
import { addCactus } from '../../construction/props/desertProps';
import { addBeehives, addFruitTree, addWell, addWheelbarrow } from '../../construction/props/farmProps';
import { addStump } from '../../construction/props/forestProps';
import { addAnimalSkull, addRowBoat, addTumbleweed } from '../../construction/props/rockProps';
import { addForestSignpost, addMushroomRing, addWoodpile } from '../../construction/props/woodlandProps';
import { clamp } from '../../shared/math';
import { expandRect, rectAround } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { freeSpot, scatterTrees } from './openLand';
import { anyWay, footprintOf, layTrails, randomTurns, type Trail, turnsToward } from './recipes';

/**
 * Cabins alone in open country, each with a door that shuts out the weather and somebody's whole life indoors: in the
 * woods, in the fields and out in the desert. The winter's own is with its other rooms, in `winter.ts`.
 */

/** Ways from every opening to `hub` that go round `block` rather than through it: along the ground outside its corners. */
export const layRound = (context: ChunkContext, hub: Vec2, block: Rect): Trail[] => {
    const { size, placement } = context;
    const corners: Vec2[] = [
        [block.x0, block.z0],
        [block.x1, block.z0],
        [block.x1, block.z1],
        [block.x0, block.z1],
    ];
    const trails = layTrails(context, hub, 0.5);
    // A ring just outside the walls is kept free, so that whichever way a trail meets the cabin it gets round.
    corners.forEach((from, index) => {
        const to = corners[(index + 1) % 4];
        for (let t = 0; t < 1; t += 0.06)
            placement.reserve(
                rectAround(
                    [
                        clamp(from[0] + (to[0] - from[0]) * t, 0.8, size - 0.8),
                        clamp(from[1] + (to[1] - from[1]) * t, 0.8, size - 0.8),
                    ],
                    0.55,
                ),
            );
    });
    return trails;
};

/**
 * Stands a cabin in the middle of the room, its door facing any way, the ways through meeting on its step and going
 * round it. Returns the ways.
 */
export const standCabin = (context: ChunkContext, state: CabinState): Trail[] => {
    const { random, size, placement } = context;
    const centre: Vec2 = [size / 2 + random.range(-0.8, 0.8), size / 2 + random.range(-0.8, 0.8)];
    const placed = { position: centre, turns: randomTurns(random) };
    const footprint = footprintOf(placed, cabinSize);
    context.flatten(expandRect(footprint, 1.3));
    const ahead: Vec2 = [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
    ][placed.turns] as Vec2;
    const across: Vec2 = [ahead[1], -ahead[0]];
    // The door stands left of the middle of its front.
    const step: Vec2 = [
        centre[0] + ahead[0] * (cabinSize[1] / 2 + 1.5) - across[0] * 0.45,
        centre[1] + ahead[1] * (cabinSize[1] / 2 + 1.5) - across[1] * 0.45,
    ];
    placement.reserve(expandRect(footprint, 0.4));
    placement.reserve(rectAround(step, 1.1));
    const trails = layRound(context, step, expandRect(footprint, 1.1));
    addCabin(context, placed, state);
    return trails;
};

/** Sets down each of `things` that comes up and finds room, `[room it needs, odds, how it is drawn]`. */
const about = (context: ChunkContext, things: readonly (readonly [number, number, (at: Vec2) => void])[]): void => {
    const { random } = context;
    for (const [radius, odds, draw] of things) {
        const at = random.chance(odds) && freeSpot(context, radius, 1 + radius);
        if (at) draw(at);
    }
};

const stateOf = ({ random }: ChunkContext): CabinState => random.weighted({ kept: 4, empty: 1.6, lost: 0.8 });

/** A cabin under the trees, a light in its window and its woodpile in, mushrooms in a ring behind it. */
const woodCabin: Archetype = {
    zone: 'forest',
    label: 'Cabin in the woods',
    weight: 1.5,
    relief: 0.6,
    build: (context) => {
        const { random } = context;
        standCabin(context, stateOf(context));
        about(context, [
            [1.3, 0.9, (at) => addWoodpile(context, anyWay(random, at), random.range(1.6, 2.4))],
            [0.6, 0.7, (at) => addStump(context, anyWay(random, at), 0.34)],
            [1.4, 0.5, (at) => addMushroomRing(context, { position: at, turns: 0 }, 1.1)],
            [0.8, 0.4, (at) => addForestSignpost(context, anyWay(random, at))],
            [0.6, 0.3, (at) => addAnimalSkull(context, anyWay(random, at))],
        ]);
        scatterTrees(context, {
            attempts: 60,
            kinds: { conifer: 2, broadleaf: 1.5, birch: 1, dead: 0.6 },
            height: [7, 13],
            spacing: 0.5,
        });
    },
};

/** A bothy of dry stone in the long grass, left unlocked for whoever is caught out by the weather. */
const bothy: Archetype = {
    zone: 'field',
    label: 'Bothy',
    weight: 1.5,
    build: (context) => {
        const { random } = context;
        standCabin(context, stateOf(context));
        about(context, [
            [1.2, 0.6, (at) => addWell(context, { position: at, turns: 0 })],
            [0.9, 0.5, (at) => addWheelbarrow(context, anyWay(random, at))],
            [1.3, 0.4, (at) => addBeehives(context, { position: at, turns: randomTurns(random) }, 3)],
            [1.3, 0.5, (at) => addWoodpile(context, anyWay(random, at), 1.8)],
        ]);
        for (let tree = random.integer(1, 4); tree > 0; tree--) {
            const at = freeSpot(context, 0.8, 1.8);
            if (at) addFruitTree(context, anyWay(random, at), random.pick(['apple', 'pear', 'bare'] as const));
        }
    },
};

/** One room of whitewashed earth with the desert up to its walls, a boat beside it a long way from any water. */
const adobeRoom: Archetype = {
    zone: 'desert',
    label: 'Adobe room',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        standCabin(context, stateOf(context));
        about(context, [
            [
                1.6,
                0.45,
                (at) => addRowBoat(context, { position: at, turns: turnsToward([size / 2 - at[0], size / 2 - at[1]]) }),
            ],
            [0.6, 0.8, (at) => addGranaryJar(context, { position: at, turns: 0 })],
            [0.7, 0.8, (at) => addCactus(context, anyWay(random, at))],
            [0.7, 0.5, (at) => addCactus(context, anyWay(random, at))],
            [0.6, 0.5, (at) => addAnimalSkull(context, anyWay(random, at))],
            [0.6, 0.6, (at) => addTumbleweed(context, anyWay(random, at))],
        ]);
    },
};

export const openCabinArchetypes = { woodCabin, bothy, adobeRoom } as const satisfies Record<string, Archetype>;
