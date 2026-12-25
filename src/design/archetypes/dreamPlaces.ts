import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addPool } from '../../construction/elements/pool';
import { addDoorToNowhere } from '../../construction/elements/surreal';
import { addDropCeiling } from '../../construction/elements/vaults';
import {
    addBench,
    addDivingBoard,
    addLifeguardChair,
    addLounger,
    addMosaicMedallion,
    addPlant,
    addPoolsideTable,
    addSlipperRack,
    addTowelStand,
} from '../../construction/props/spaProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { buildInteriorWall } from '../../construction/walls';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import { sides } from '../../types/world';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import { alikeInWing } from './cityRecipes';
import { dreamFinishOf } from './dreamRecipes';
import { axisFrame, gridCenters, preferredAxis, randomTurns } from './recipes';

/** Four low or full-height tiled walls round the centre, half a side `half`, a gap `gap` wide in the middle of `open`. */
const wallRing = (
    context: ChunkContext,
    half: number,
    open: (typeof sides)[number],
    options: { height: number; bottom?: number; gap?: number },
): void => {
    const mid = context.size / 2;
    const gap = (options.gap ?? 1.8) / 2;
    const [lo, hi] = [mid - half, mid + half];
    const wall = (from: Vec2, to: Vec2, side: (typeof sides)[number]) => {
        const alongX = from[1] === to[1];
        const at = alongX ? from[1] : from[0];
        const [a, b] = alongX ? [from[0], to[0]] : [from[1], to[1]];
        const ends: [number, number][] =
            side === open
                ? [
                      [a, mid - gap],
                      [mid + gap, b],
                  ]
                : [[a, b]];
        for (const [x, y] of ends)
            buildInteriorWall(context, alongX ? [x, at] : [at, x], alongX ? [y, at] : [at, y], {
                height: options.height,
                bottom: options.bottom,
                thickness: 0.3,
            });
    };
    wall([lo, lo], [hi, lo], 'n');
    wall([lo, hi], [hi, hi], 's');
    wall([lo, lo], [lo, hi], 'w');
    wall([hi, lo], [hi, hi], 'e');
};

/**
 * Corridors of white tile one inside the next like a box in a box, a gap in each ring on the far side from the
 * last, a laylight over every walk and a basin of still water at the heart. Nothing is anywhere to be heard.
 */
const tiledCorridors: Archetype = {
    zone: 'poolrooms',
    label: 'Pool corridors',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const first = random.pick(sides);
        const second = { n: 's', s: 'n', e: 'w', w: 'e' }[first] as typeof first;
        const outer = size / 2 - 3.2;
        const inner = size / 2 - 5.6;
        wallRing(context, outer, first, { height: ceilingHeight, gap: 2 });
        wallRing(context, inner, second, { height: ceilingHeight, gap: 1.6 });
        const middle = size / 2;
        for (const [near, far] of [
            [3.5, 5.4],
            [size - 5.4, size - 3.5],
        ]) {
            addBacklitCeiling(context, rectOf(near, 3.4, far, size - 3.4), ceilingHeight, { glass: 'backlitLaylight' });
            addBacklitCeiling(context, rectOf(3.4, near, size - 3.4, far), ceilingHeight, { glass: 'backlitLaylight' });
        }
        const pool = rectAround([middle, middle], inner - 0.9);
        addPool(context, pool, { depth: 0.8, copingWidth: 0.2, stepsFrom: second, finish: dreamFinishOf(context) });
        addBacklitCeiling(context, expandRect(pool, 0.3), ceilingHeight, { glass: 'backlitMilk' });
        if (random.chance(0.5))
            addDoorToNowhere(
                context,
                { position: [middle, middle], turns: randomTurns(random), elevation: -0.8 },
                { fill: 'light', width: 1, height: 2.6 },
            );
        for (const along of gridCenters(size, 5.3)) {
            if (random.chance(0.4) && context.placement.claim(rectAround([along, 1.2], 0.5)))
                addPlant(context, { position: [along, 1.2], turns: 0 }, random.range(0.9, 1.5));
        }
    },
};

/** Three shallow basins stepping up in depth along the hall, a narrow ridge of coping between, sky behind the roof of each. */
const terracedBasins: Archetype = {
    zone: 'poolrooms',
    label: 'Terraced basins',
    takesStairs: false,
    weight: 1.8,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const depths = random.chance(0.5) ? [0.3, 0.5, 0.7] : [0.7, 0.5, 0.3];
        const width = random.range(6, 7.4);
        for (const [index, depth] of depths.entries()) {
            const from = 2.2 + index * 4;
            const rect = frame.rect([from, from + 3.2], [middle - width / 2, middle + width / 2]);
            addPool(context, rect, {
                depth,
                copingWidth: 0.25,
                stepsFrom: random.pick(frame.acrossSides),
                finish: dreamFinishOf(context),
                shape: 'varied',
            });
            if (random.chance(0.8))
                addBacklitCeiling(context, expandRect(rect, 0.3), ceilingHeight, {
                    glass: random.pick(['backlitLaylight', 'backlitMilk'] as const),
                });
        }
        for (const across of [1.4, size - 1.4])
            for (const along of gridCenters(size, 5.3))
                if (random.chance(0.6) && context.placement.claim(rectAround(frame.point(along, across), 0.5)))
                    addPlant(context, { position: frame.point(along, across), turns: 0 }, random.range(0.9, 1.6));
    },
};

/**
 * Rings of waist-high tiled wall standing in knee-deep water, a gap in each on the far side from the last. A
 * lifeguard's chair stands in the middle too tall for the ring that holds it, and nobody sits there.
 */
const tiledRings: Archetype = {
    zone: 'poolrooms',
    label: 'Tiled rings',
    takesStairs: false,
    weight: 1.6,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const depth = 0.7;
        const inset = 2.4;
        addPool(context, rectOf(inset, inset, size - inset, size - inset), {
            depth,
            copingWidth: 0.3,
            stepsFrom: random.pick(sides),
            finish: dreamFinishOf(context),
        });
        const first = random.pick(sides);
        const second = { n: 's', s: 'n', e: 'w', w: 'e' }[first] as typeof first;
        wallRing(context, size / 2 - inset - 0.9, first, { height: 1.1, bottom: -depth, gap: 1.8 });
        wallRing(context, size / 2 - inset - 3.1, second, { height: 1.1, bottom: -depth, gap: 1.6 });
        addLifeguardChair(context, {
            position: [size / 2, size / 2],
            turns: randomTurns(random),
            elevation: -depth,
            decay: random.chance(0.6) ? randomPropDecay(random, ceilingHeight) : undefined,
        });
        addBacklitCeiling(context, rectOf(1.5, 1.5, size - 1.5, size - 1.5), ceilingHeight, { glass: 'backlitMilk' });
    },
};

/**
 * A tunnel the length of the hall under a lowered ceiling that glows like the sky, a narrow channel of water
 * down its floor, gaps in its walls to the rooms either side.
 */
const skyTunnel: Archetype = {
    zone: 'poolrooms',
    label: 'Sky tunnel',
    takesStairs: false,
    weight: 1.8,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const height = 3;
        const tunnel = frame.rect([0, size], [middle - 1.8, middle + 1.8]);
        addDropCeiling(context, tunnel, height);
        addBacklitCeiling(context, frame.rect([0.4, size - 0.4], [middle - 1.5, middle + 1.5]), height, {
            glass: 'backlitLaylight',
            strength: 1.2,
        });
        const channel = frame.rect([2.2, size - 2.2], [middle - 0.5, middle + 0.5]);
        addPool(context, channel, {
            depth: 0.5,
            copingWidth: 0.15,
            stepsFrom: frame.startSide,
            finish: dreamFinishOf(context),
            underwaterLights: false,
        });
        for (const sign of [-1, 1] as const) {
            const across = middle + sign * 1.8;
            for (const [from, to] of [
                [2.2, middle - 1],
                [middle + 1, size - 2.2],
            ] as Vec2[]) {
                const [a, b] = [frame.point(from, across), frame.point(to, across)];
                buildInteriorWall(context, a, b, { height, thickness: 0.3 });
            }
        }
        const loungers = wingRandom(context.info, 'dreamSeats').chance(0.5);
        for (const sign of [-1, 1] as const)
            for (const along of [3.2, size - 3.2]) {
                const at = frame.point(along, middle + sign * 4.4);
                const placement: PropPlacement = { position: at, turns: frame.facingAcross(sign < 0 ? 1 : -1) };
                if (context.placement.claim(rectAround(at, 0.9)))
                    alikeInWing(context, 'dreamSeats', () => {
                        if (loungers) addLounger(context, placement);
                        else addBench(context, placement, 1.6);
                    });
            }
        for (const along of gridCenters(size, 5.3)) {
            const at = frame.point(along, middle + (random.chance(0.5) ? 4.4 : -4.4));
            if (random.chance(0.3) && context.placement.claim(rectAround(at, 0.6)))
                addSlipperRack(context, { position: at, turns: 0 });
        }
    },
};

/** Boards at three heights over a deep pool in a hall too tall to see the top of. */
const diveHall: Archetype = {
    zone: 'poolrooms',
    label: 'Dive hall',
    takesStairs: false,
    weight: 1.4,
    build: (context) => {
        const { size, random } = context;
        context.raiseCeiling(random.pick([9, 10.5]));
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const depth = random.pick([2.4, 3]);
        const pool = frame.rect([5, 14], [middle - 3.4, middle + 3.4]);
        addPool(context, pool, {
            depth,
            copingWidth: 0.5,
            stepsFrom: frame.endSide,
            ladders: [{ side: frame.acrossSides[0], along: middle }],
            finish: dreamFinishOf(context),
            shape: 'varied',
        });
        addBacklitCeiling(context, expandRect(pool, 0.8), context.ceilingHeight, {
            glass: 'backlitLaylight',
            strength: 1.3,
        });
        for (const [index, height] of [1, 3, 5].entries()) {
            const across = middle + (index - 1) * 2.4;
            const base = frame.point(4.1, across);
            if (!context.placement.claim(rectAround(base, 0.8))) continue;

            const tower: [Vec2, Vec2] = [
                [base[0] - 0.6, base[1] - 0.6],
                [base[0] + 0.6, base[1] + 0.6],
            ];
            if (height > 1) {
                context.mesh.box(
                    context.info.zone.materials.wallLower,
                    [tower[0][0], 0, tower[0][1]],
                    [tower[1][0], height, tower[1][1]],
                );
                context.addBoxCollider(rectOf(tower[0][0], tower[0][1], tower[1][0], tower[1][1]), { top: height });
            }
            addDivingBoard(
                context,
                {
                    position: base,
                    turns: frame.facingAlong(1),
                    elevation: height > 1 ? height : 0,
                    decay:
                        height === 5 && random.chance(0.6) ? randomPropDecay(random, context.ceilingHeight) : undefined,
                },
                2.2,
            );
        }
        for (const across of [1.6, size - 1.6]) {
            const at = frame.point(2.2, across);
            if (context.placement.claim(rectAround(at, 0.8)))
                addTowelStand(context, { position: at, turns: frame.facingAlong(1) });
        }
    },
};

/** A shallow pool wall to wall with a grid of lifeguard chairs standing in it, every one turned to the same far wall. */
const guardRow: Archetype = {
    zone: 'poolrooms',
    label: 'Chairs of the lifeguards',
    takesStairs: false,
    weight: 1.2,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const depth = 0.5;
        const inset = 2.2;
        addPool(context, rectOf(inset, inset, size - inset, size - inset), {
            depth,
            copingWidth: 0.25,
            stepsFrom: random.pick(sides),
            finish: dreamFinishOf(context),
        });
        addBacklitCeiling(context, rectOf(1.5, 1.5, size - 1.5, size - 1.5), ceilingHeight, {
            glass: 'backlitLaylight',
        });
        const turns = randomTurns(random);
        const spots = gridCenters(size - 2 * inset - 1, 3.2).map((value) => value + inset + 0.5);
        for (const x of spots)
            for (const z of spots) {
                if (random.chance(0.2)) continue;

                const decay = random.chance(0.18) ? randomPropDecay(random, ceilingHeight) : undefined;
                const at: Vec2 = [x, z];
                if (context.placement.claim(rectAround(at, 0.8)))
                    addLifeguardChair(context, { position: at, turns, elevation: -depth, decay });
            }
        addMosaicMedallion(context, { position: [1.1, 1.1], turns: 0 }, 0.9);
        if (random.chance(0.5)) addPoolsideTable(context, { position: [size - 1.1, size - 1.1], turns: 0 });
    },
};

export const dreamPlaceArchetypes = {
    tiledCorridors,
    terracedBasins,
    tiledRings,
    skyTunnel,
    diveHall,
    guardRow,
} satisfies Record<string, Archetype>;
