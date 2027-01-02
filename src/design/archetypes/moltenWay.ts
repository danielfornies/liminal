import type { ChunkContext } from '../../construction/ChunkContext';
import { type Cave, distanceToPath, openMouthAt } from '../../construction/elements/caveHollow';
import { addPathGuard } from '../../construction/elements/organic';
import { addMoltenFigure, addSunkFigure } from '../../construction/props/hellProps';
import { addFaceInRock } from '../../construction/props/screamingHead';
import { lerp2, yawTo } from '../../shared/geometry';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { chamberAt, headingAt, passagesAlong } from './cave';
import { carve, dressRock, glowOver, runRill } from './hell';
import { layTrails, nearMiddle, type Trail } from './recipes';

/** The way between the lava, either side of its middle, and how far out the rock stands behind the lava. */
const [crust, reach] = [1.2, 2.7];

/** How far the lava stands off the floor where it laps at the way, and where it is banked up against the rock. */
const [lapping, banked] = [0.52, 0.74];

/** The most lights the lava throws: past these it only glows. */
const mostLights = 6;

/** A stretch of lava along one side of a way: its shore beside the way, and as far out as it lies there. */
type Bank = { shore: Vec2[]; back: Vec2[] };

/**
 * The lava along both sides of every trail, wherever it keeps clear of every other trail, of stairs and of the
 * chunk's edges, broken off where it does not.
 */
const banksAlong = (context: ChunkContext, trails: readonly Trail[]): Bank[] => {
    const { size } = context;
    const isOffTheWay = ([x, z]: Vec2): boolean =>
        Math.min(x, z, size - x, size - z) > 1.7 &&
        trails.every(({ points }) => distanceToPath(points, x, z) > crust - 0.06) &&
        context.clearOfStairs(rectAround([x, z], 0.3));
    return trails.flatMap(({ points }) =>
        [-1, 1].flatMap((side): Bank[] => {
            const banks: Bank[] = [{ shore: [], back: [] }];
            for (let index = 0; index < points.length; index++) {
                const [hx, hz] = headingAt(points, index);
                const out = (by: number): Vec2 => [
                    points[index][0] - hz * by * side,
                    points[index][1] + hx * by * side,
                ];
                const reaches = [2.7, 2.3, 1.9].find(
                    (by) => isOffTheWay(out(by)) && isOffTheWay(out((by + crust) / 2)),
                );
                if (reaches && isOffTheWay(out(crust))) {
                    banks[banks.length - 1].shore.push(out(crust));
                    banks[banks.length - 1].back.push(out(reaches + 0.25));
                } else if (banks[banks.length - 1].shore.length) banks.push({ shore: [], back: [] });
            }
            return banks.filter(({ shore }) => shore.length > 3);
        }),
    );
};

/** The lava of a bank, creeping down from the rock to a lip of crust beside the way, too high to step over. */
const layBank = (context: ChunkContext, { shore, back }: Bank): void => {
    for (let index = 0; index + 1 < shore.length; index++) {
        const lap = (point: Vec2, height: number): Vec3 => [point[0], height, point[1]];
        context.mesh.quad(
            'lavaBank',
            [
                lap(shore[index], lapping),
                lap(shore[index + 1], lapping),
                lap(back[index + 1], banked),
                lap(back[index], banked),
            ],
            [0, 1, 0],
        );
    }
    const lip = [back[0], ...shore, back[back.length - 1]];
    addPathGuard(context, lip, 0, { style: 'rock', material: 'hellBasalt', height: 0.8 });
};

/** The people in a bank of lava, a stride or two apart, each turned to whoever goes by on the way. */
const crowdBank = (context: ChunkContext, { shore, back }: Bank): void => {
    const { random } = context;
    for (let index = random.integer(1, 3); index < shore.length - 1; index += random.integer(3, 5)) {
        const out = random.range(0.35, 0.62);
        const at = lerp2(shore[index], back[index], out);
        const yaw = yawTo(at, shore[index]) + random.range(-0.5, 0.5);
        addMoltenFigure(context, at, yaw);
    }
};

/** People in the rock itself, from the floor to the roof, half out of it, and here and there a face far too big. */
const peopleTheWalls = (context: ChunkContext, cave: Cave, count: number): void => {
    const { random } = context;
    for (const spot of cave.wallSpots(count, [0.9, 3.4])) addSunkFigure(context, spot, { molten: true });
    for (const spot of cave.wallSpots(random.integer(2, 4), [1.7, 2.5]))
        addFaceInRock(context, spot, random.range(4.5, 8));
};

/**
 * A corridor through hell with lava down both walls and banked along both sides of the way, and people in all of it:
 * wading in it up to the chest with their arms held out, running down with it, set into the rock up to the roof.
 */
const moltenWay: Archetype = {
    zone: 'hell',
    label: 'The molten way',
    weight: 3,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size } = context;
        const roof = random.range(4.2, 5);
        context.raiseCeiling(roof + 1.2);
        const hub = nearMiddle(context, 3);
        const trails = layTrails(context, hub, crust, 0.4, (side) => openMouthAt(context.info, side));
        const banks = banksAlong(context, trails);
        // Before the rock is carved, which melds the lips of the lava into its own.
        for (const bank of banks) layBank(context, bank);
        const cave = carve(
            context,
            [...passagesAlong(trails, reach, roof), chamberAt(context, hub, roof + 0.6, size / 2 - 2.2)],
            'close',
            // Lower than the lava laps, or the rock would come up through it.
            { highest: lapping - 0.12 },
        );
        // A crowd this size is seen against its own light, in outline.
        for (const bank of banks) context.mesh.withoutRefinement(() => crowdBank(context, bank), 0.65);
        for (const spot of cave.wallSpots(random.integer(24, 34), [1.2, 3]))
            runRill(context, cave, spot, [banked - 0.2, random.range(2.4, roof - 0.2)], random.range(0.05, 0.2));
        context.mesh.withoutRefinement(() => peopleTheWalls(context, cave, random.integer(9, 13)), 0.6);
        const lit = banks.flatMap(({ shore, back }) =>
            shore.flatMap((point, index): Vec3[] =>
                index % 9 === 4 ? [[(point[0] + back[index][0]) / 2, 1, (point[1] + back[index][1]) / 2]] : [],
            ),
        );
        glowOver(context, random.shuffle(lit).slice(0, mostLights), 16);
        dressRock(context, cave, trails, { ordeal: 'bare' });
        context.addSight([hub[0], hub[1]], 2.5, 'dreadful');
    },
};

export const moltenWayArchetypes = { moltenWay } satisfies Record<string, Archetype>;
