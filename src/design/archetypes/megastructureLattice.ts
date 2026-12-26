import type { ChunkContext } from '../../construction/ChunkContext';
import { addSlab } from '../../construction/elements/organic';
import { addFlight } from '../../construction/elements/stairs';
import { edgeOpeningTop } from '../../construction/walls';
import { rectAround, rectCorners, rectOf } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import { stairLookFor } from '../stairLooks';
import type { Archetype } from './archetype';
import {
    cellWalls,
    coldBulb,
    guard,
    hangingCables,
    openingRandom,
    openOntoStructure,
    overOpening,
    railing,
} from './megastructureParts';
import { claimFreeSpot, randomTurns } from './recipes';

/**
 * A flight crossing overhead: how wide it is, how far it climbs, whether its steps are on the underside, whether its
 * rails are lit and it lights the hall, and where along z its foot and its head end.
 */
type Crossing = { width: number; rise: number; inverted: boolean; lit: boolean; burning: boolean; ends: Vec2 };

/**
 * One flight along z, `rise` high, level at each end of it, its foot at a height of 0. Nobody
 * can reach it, so it is only drawn.
 */
const drawCrossing = (context: ChunkContext, { width, rise, inverted, lit, burning, ends }: Crossing): void => {
    const { mesh } = context;
    const [foot, head] = ends;
    const steps = Math.round(rise / 0.2);
    const run = 0.3;
    const start = -(steps * run) / 2;
    const [walk, under] = inverted ? [-1, 1] : [1, -1];
    const treads: Vec2[] = [[foot, 0]];
    for (let step = 0; step < steps; step++) {
        const [near, far] = [start + step * run, start + (step + 1) * run];
        // Upside down, a riser comes at the far end of its tread rather than the near one.
        const level = ((step + (inverted ? 0 : 1)) * rise) / steps;
        treads.push([near, level], [far, level]);
    }
    treads.push([head, rise]);
    const soffit: Vec2[] = [
        [head, rise + under * 0.55],
        [-start, rise + under * 0.55],
        [start, under * 0.55],
        [foot, under * 0.55],
    ];
    mesh.extrudeSide('megaConcrete', [...treads, ...soffit], [-width / 2, width / 2]);
    const rail = walk * 1.05;
    for (const x of [-width / 2 + 0.06, width / 2 - 0.06]) {
        const line = [
            [foot, rail],
            [start, rail],
            [-start, rise + rail],
            [head, rise + rail],
        ] as const;
        for (let part = 0; part + 1 < line.length; part++)
            mesh.tube(
                lit ? 'lightSeam' : 'metalDark',
                [x, line[part][1], line[part][0]],
                [x, line[part + 1][1], line[part + 1][0]],
                0.035,
                5,
            );
        for (let step = 0; step <= steps; step += 5) {
            const [along, level] = [start + step * run, (step * rise) / steps];
            mesh.tube('metalDark', [x, level, along], [x, level + rail, along], 0.02, 4);
        }
    }
    if (burning)
        context.addLight([0, rise / 2 + walk * 1.6, 0], { color: 0xd8ecff, candela: 60, behavior: steadyLight });
};

/** An opening that reaches higher than this has no wall over it. */
const wideOpen = 12;

/** Flights crossing the hall from wall to wall overhead, each the other way from the one below it, up into the haze. */
const crossingFlights = (context: ChunkContext): void => {
    const { random, size } = context;
    const tops = sides.map((side) => edgeOpeningTop(context, side)).filter((top) => top < wideOpen);
    const lowest = Math.max(6.4, ...tops.map((top) => top + 1.6));
    // Where a side has no wall for a flight to go into, it stops short and ends in the air.
    const reachTo = (side: Side): number => size / 2 - (edgeOpeningTop(context, side) < wideOpen ? 0 : 1.3);
    for (let foot = lowest, flight = 0; foot + 8 < context.ceilingHeight && flight < 6; flight++) {
        const alongZ = flight % 2 === 0;
        const turned = random.chance(0.5);
        const [behind, ahead] = alongZ ? (['n', 's'] as const) : (['w', 'e'] as const);
        const crossing: Crossing = {
            width: random.range(1.6, 2.8),
            rise: random.range(4.4, 6.4),
            inverted: flight % 3 === 2,
            lit: flight % 2 === 0,
            // One flight lights the rest: every lamp more is a cost, and the others are read by their rails.
            burning: flight === 2,
            ends: turned ? [-reachTo(ahead), reachTo(behind)] : [-reachTo(behind), reachTo(ahead)],
        };
        const across = random.range(3, size - 3);
        context.withFrame(
            {
                position: alongZ ? [across, size / 2] : [size / 2, across],
                turns: alongZ ? (turned ? 2 : 0) : turned ? 3 : 1,
                elevation: foot,
            },
            () => drawCrossing(context, crossing),
        );
        foot += random.range(3.4, 5);
    }
};

/**
 * A hall of stairs that go nowhere: flights climb out of the floor and end on landings in the air, and over them
 * others cross from wall to wall, one above another until the haze takes them, some with their steps on the underside.
 */
export const stairLattice: Archetype = {
    zone: 'megastructure',
    label: 'Stair lattice',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        context.raiseCeiling(random.pick([34, 40]));
        const open = openingRandom(context).chance(0.6);
        if (open) openOntoStructure(context, rectAround([size / 2, size / 2], 3.4));
        const hungFrom = context.ceilingHeight + (open ? overOpening : 0);
        const flights = random.integer(3, 5);
        const treads = random.pick(['megaFloor', 'megaPlate', 'concrete'] as const);
        for (let attempt = 0, placed = 0; attempt < 16 && placed < flights; attempt++) {
            // The later the attempt, the lower the flight, so that it finds room.
            const rise = random.range(2.4, 4) * (1 - attempt * 0.03);
            const width = random.range(1.3, 2);
            const length = Math.ceil(rise / 0.18) * 0.3;
            const turns = randomTurns(random);
            const heading = (turns * Math.PI) / 2;
            const [dx, dz] = [Math.round(Math.cos(heading)), Math.round(Math.sin(heading))];
            const total = length + 2.2;
            const half: Vec2 = dx ? [total / 2, width / 2 + 0.2] : [width / 2 + 0.2, total / 2];
            const center = claimFreeSpot(context, random, half, { margin: 0.4, underOpenings: true });
            if (!center) continue;

            placed++;
            const start: Vec2 = [center[0] - (dx * total) / 2, center[1] - (dz * total) / 2];
            addFlight(context, {
                start,
                heading,
                width,
                from: 0,
                to: rise,
                material: treads,
                sideMaterial: 'megaConcrete',
                finish: stairLookFor(context, { salt: `lattice${placed}` }).finish,
                support: { kind: 'solid', base: 0 },
                left: guard,
                right: guard,
            });
            const top: Vec2 = [start[0] + dx * length, start[1] + dz * length];
            const landing: Vec2 = [top[0] + dx * 1.1, top[1] + dz * 1.1];
            addSlab(context, rectCorners(rectAround(landing, dx ? 1.1 : width / 2, dx ? width / 2 : 1.1)), rise, {
                material: treads,
                sideMaterial: 'megaConcrete',
                thickness: 0.6,
                guard: false,
            });
            // From a landing a second flight goes on above, seen from below as a stair that holds nothing up.
            const onward = heading + random.pick([Math.PI / 2, -Math.PI / 2]);
            const [ox, oz] = [Math.round(Math.cos(onward)), Math.round(Math.sin(onward))];
            const climb = random.range(2, 3.2);
            const reach = Math.ceil(climb / 0.18) * 0.3 + 0.8;
            const second = rectOf(
                Math.min(landing[0], landing[0] + ox * reach) - 0.6,
                Math.min(landing[1], landing[1] + oz * reach) - 0.6,
                Math.max(landing[0], landing[0] + ox * reach) + 0.6,
                Math.max(landing[1], landing[1] + oz * reach) + 0.6,
            );
            const inside = second.x0 > 0.8 && second.z0 > 0.8 && second.x1 < size - 0.8 && second.z1 < size - 0.8;
            if (inside && random.chance(0.6) && context.placement.claim(second)) {
                addFlight(context, {
                    start: [landing[0] + ox * 0.6, landing[1] + oz * 0.6],
                    heading: onward,
                    width: width * 0.8,
                    from: rise,
                    to: rise + climb,
                    material: treads,
                    sideMaterial: 'megaConcrete',
                    support: { kind: 'floating', thickness: 0.5 },
                    left: railing,
                    right: railing,
                });
            }
            if (placed === 1) coldBulb(context, [landing[0], rise + 2.8, landing[1]], hungFrom, { neverDead: true });
        }
        hangingCables(context, { x0: 1, z0: 1, x1: size - 1, z1: size - 1 }, random.integer(2, 3), 8, hungFrom);
        crossingFlights(context);
        cellWalls(context);
    },
};
