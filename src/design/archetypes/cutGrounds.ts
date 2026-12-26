import { addPaling } from '../../construction/props/backGardenProps';
import { addTree } from '../../construction/props/forestProps';
import { addLotChair } from '../../construction/props/outdoorProps';
import { expandRect, rectAround, subtractRects } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { isBeside, layStubble, plantCorn } from './countryKit';
import { askew, axisFrame, nearMiddle, preferredAxis, randomTurns } from './recipes';

/** Gardens and fields shaped by nothing but how they are cut and fenced: a lawn, fences inside fences, and stubble. */

/** The mown lawn, in metres: how far in from the edge of the chunk it begins, how wide its trimmed edge is, and its stripes. */
const mown = { inset: 4 / 3, trimmed: 0.09, stripes: 5 } as const;

/** One lawn among the gardens gone wild that is still mown, in stripes, to its last straight edge. There is nothing on it. */
const mownLawn: Archetype = {
    zone: 'backyards',
    label: 'The one still mown',
    weight: 1.2,
    holdsOddities: false,
    build: (context) => {
        const { size, mesh } = context;
        const frame = axisFrame(preferredAxis(context));
        const [from, to] = [mown.inset, size - mown.inset];
        const lawn = frame.rect([from, to], [from, to]);
        const edging = expandRect(lawn, mown.trimmed);
        context.placement.reserve(edging);
        context.keptClear.push(edging);
        for (const strip of subtractRects(edging, [lawn])) mesh.level('peat', strip, 0.012);
        const wide = (to - from) / mown.stripes;
        for (let stripe = 0; stripe < mown.stripes; stripe++)
            mesh.level(
                stripe % 2 ? 'showLawnDeep' : 'showLawn',
                frame.rect([from, to], [from + stripe * wide, from + (stripe + 1) * wide]),
                0.012,
            );
        context.addSight([size / 2, size / 2], 3, 'sombre');
    },
};

/** The fences one inside another: how far in from the edge each stands, in metres, and how wide the gap is that lets one in. */
const nested = { insets: [1.7, 3.8, 5.9], gap: 1.3 } as const;

/** A garden fenced round inside a garden fenced round inside a garden, the way into each at the back of the last. */
const gardenInGarden: Archetype = {
    zone: 'backyards',
    label: 'Fence within fence',
    weight: 1,
    holdsOddities: false,
    build: (context) => {
        const { size, random } = context;
        const middle: Vec2 = [size / 2, size / 2];
        let opens = random.integer(0, 3);
        for (const inset of nested.insets) {
            const [low, high] = [inset, size - inset];
            const corners: Vec2[] = [
                [low, low],
                [high, low],
                [high, high],
                [low, high],
            ];
            const start = (high - low - nested.gap) / 2 + random.range(-1, 1) * (0.32 * (high - low) - nested.gap / 2);
            for (const [side, corner] of corners.entries())
                addPaling(
                    context,
                    corner,
                    corners[(side + 1) % 4],
                    side === opens ? [[start, start + nested.gap]] : [],
                );
            opens = (opens + 2) % 4;
        }
        context.placement.reserve(rectAround(middle, size / 2 - nested.insets[0]));
        addLotChair(context, { position: middle, turns: randomTurns(random) });
        context.addSight(middle, 1.5, 'dreadful');
    },
};

/**
 * A field already cut: stubble in rows from side to side, the corn standing in a wall round it, and all the sky there is. In some,
 * the one dead tree the plough always had to go round.
 */
const cutField: Archetype = {
    zone: 'cornfield',
    label: 'The cut field',
    weight: 1.8,
    holdsOddities: false,
    build: (context) => {
        const { size, random, info } = context;
        // Cut fields side by side are one field.
        const isCutBeyond = (side: Side) => info.edges[side].neighbor.archetype === 'cutField';
        const beyond = sides.filter(isCutBeyond);
        plantCorn(context, [() => true], {
            crossings: (point) => beyond.some((side) => isBeside(context, side, point)),
        });
        layStubble(context, axisFrame(preferredAxis(context)), [1.2, size - 1.2], [1.3, size - 1.2]);
        if (random.chance(0.5)) return;

        const spot = nearMiddle(context, 2.4);
        if (!context.placement.claim(rectAround(spot, 1), { borderMargin: 0.3 })) return;

        addTree(
            context,
            { position: spot, turns: 0, pose: askew(random, Math.PI) },
            { kind: 'ancient', girth: random.range(0.45, 0.6), height: random.range(7, 9), bare: true },
        );
        context.addSight(spot, 3, 'sombre');
    },
};

export const cutGroundArchetypes = { mownLawn, gardenInGarden, cutField } satisfies Record<string, Archetype>;
