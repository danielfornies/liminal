import type { ChunkContext } from '../../construction/ChunkContext';
import { addTubeLight } from '../../construction/elements/lighting';
import { addBoxStack } from '../../construction/props/officeProps';
import { addAirHandler, addDuctRun } from '../../construction/props/plantProps';
import { addFuseCabinet, addMopBucket, addSafetySigns, addWorkbench } from '../../construction/props/serviceProps';
import type { Axis, QuarterTurns, Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { againstWall } from './bathRecipes';
import { type AxisFrame, anyWay, axisFrame, claimFreeSpot, fixtureState, gridCenters, preferredAxis } from './recipes';

const lightOdds = { flickering: 0.14, dead: 0.14 };

/** A tube light on the ceiling at `at`, left dark where the day already lights it. */
const tubeAt = (context: ChunkContext, at: Vec2, axis: 'x' | 'z' = 'x'): void =>
    addTubeLight(
        context,
        at,
        axis,
        context.lampsOffAt(at) ? 'dead' : fixtureState(context.random, lightOdds, context.blackoutAt(at)),
    );

/**
 * A plant room's long wall as equipment stands against it: `at` and `rect` measure along the wall and out
 * from its face, `facing` turns a prop's front into the room and `alongSign` says which way a prop so
 * turned has its own x axis run along the wall.
 */
type PlantRow = {
    frame: AxisFrame;
    back: Side;
    front: Side;
    facing: QuarterTurns;
    alongSign: 1 | -1;
    at: (along: number, out: number) => Vec2;
    rect: (along: Vec2, out: Vec2) => Rect;
};

const rowAlong = (context: ChunkContext, axis: Axis, sign: 1 | -1): PlantRow => {
    const frame = axisFrame(axis);
    const wall = sign === 1 ? worldConfig.wallHalfThickness : context.size - worldConfig.wallHalfThickness;
    return {
        frame,
        back: sign === 1 ? frame.acrossSides[0] : frame.acrossSides[1],
        front: sign === 1 ? frame.acrossSides[1] : frame.acrossSides[0],
        facing: frame.facingAcross(sign),
        alongSign: axis === 'x' ? sign : sign === 1 ? -1 : 1,
        at: (along, out) => frame.point(along, wall + sign * out),
        rect: (along, [near, far]) => frame.rect(along, [wall + sign * near, wall + sign * far]),
    };
};

/**
 * A long wall of the chunk to stand a plant room's equipment against: one of the preferred axis drawn at
 * random, or where `slots` finds the floor along it taken, the first wall with at least `wanted` free.
 */
const backRow = (context: ChunkContext, slots?: (row: PlantRow) => number, wanted = 2): PlantRow => {
    const { random } = context;
    const axis = preferredAxis(context);
    const other = axis === 'x' ? 'z' : 'x';
    const candidates = [
        ...random.shuffle([1, -1] as const).map((sign) => rowAlong(context, axis, sign)),
        ...random.shuffle([1, -1] as const).map((sign) => rowAlong(context, other, sign)),
    ];
    return (slots && candidates.find((row) => slots(row) >= wanted)) || candidates[0];
};

const unitSpans: Vec2[] = [
    [2, 6.2],
    [7.3, 11.5],
];

/**
 * The air handling plant: two units on plinths end to end against one wall, each with a duct up through the
 * ceiling that runs on across the room overhead, room to pull a filter between them, spare filters on a
 * pallet, a control cabinet and the notices on the far wall.
 */
const airPlant: Archetype = {
    zone: 'service',
    label: 'Air handling plant',
    weight: 1.2,
    build: (context) => {
        const { size, random } = context;
        const row = backRow(
            context,
            (candidate) =>
                unitSpans.filter((span) => context.placement.isFree(candidate.rect(span, [0.2, 1.8]))).length,
            1,
        );
        let along = random.range(1.6, 2.6);
        for (const length of [random.pick([3.2, 3.6, 4.2]), random.pick([3, 3.6])]) {
            const centre = along + length / 2 + 0.1;
            if (centre + length / 2 > size - 1.4) break;

            along = centre + length / 2 + 1.1;
            if (!context.placement.claim(row.rect([centre - length / 2 - 0.1, centre + length / 2 + 0.1], [0.2, 1.8])))
                continue;

            addAirHandler(context, { position: row.at(centre, 0.9), turns: row.facing }, length);
            const supply = centre + row.alongSign * (length / 2 - 0.45);
            addDuctRun(context, row.at(supply, 0.9), row.at(supply, size - 1.2), {
                width: 0.6,
                height: 0.45,
                drop: 0.02,
            });
        }
        againstWall(
            context,
            random.pick([row.frame.startSide, row.frame.endSide]),
            [0.9, 0.5],
            (placement) => addFuseCabinet(context, placement),
            { stand: 0.2, offset: random.range(-3, 3) },
        );
        againstWall(context, row.front, [1.2, 0.2], (placement) => addSafetySigns(context, placement, 2), {
            stand: 0,
            offset: random.range(-3, 3),
        });
        const filters = claimFreeSpot(context, random, [0.5, 0.5], { clearance: 1 });
        if (filters) addBoxStack(context, anyWay(random, filters));
        if (random.chance(0.5))
            againstWall(context, random.pick(sides), [1.8, 0.8], (placement) => addWorkbench(context, placement, 1.8), {
                stand: 0.4,
                offset: random.range(-2, 2),
            });
        if (random.chance(0.3)) {
            const spot = claimFreeSpot(context, random, [0.5, 0.5], { clearance: 0.8 });
            if (spot) addMopBucket(context, anyWay(random, spot));
        }
        for (const out of [2.6, 5.8, 9])
            for (const distance of gridCenters(size, 4)) tubeAt(context, row.at(distance, out), row.frame.axis);
    },
};

export const servicePlaceArchetypes = {
    airPlant,
} satisfies Record<string, Archetype>;
