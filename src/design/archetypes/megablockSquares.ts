import type { ChunkContext } from '../../construction/ChunkContext';
import { addGlow, glowColorOf } from '../../construction/elements/lighting';
import { addPuddle } from '../../construction/elements/puddles';
import { neonColors } from '../../construction/props/cityProps';
import { holoColors } from '../../construction/props/sprawlProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import { plazaAt } from '../blockPlan';
import type { Archetype } from './archetype';
import { bladeSigns, scatterSigns, wallElevations, wetStreet } from './megablockKit';
import { type Quarter, quarterOf, runsOn } from './megablockPlaza';
import { guardRim } from './megastructureParts';

/** The plazas of the neon rain with no tower over them: a square sunk in steps, and one that is bare but for a ring of light. */

/** One stream of draws for all four quarters of a plaza. */
const plazaRandom = ({ info }: ChunkContext, salt: string): SeededRandom =>
    new SeededRandom(hash(info.worldSeed, salt, plazaAt(info.worldSeed, info.coordinates)?.name ?? ''));

/**
 * The steps of the sunk square, in metres: where the first goes down, seen from the plaza's outer corner, how many there
 * are, how deep each is trodden and how far it falls, after how many a line of light runs along
 * the edge, and what paving is left where the square ends.
 */
const steps = { rim: 3.6, count: 20, tread: 0.42, fall: 0.2, litEvery: 5, ledge: 1.8 } as const;

/**
 * How far the steps of a quarter go each way from the plaza's outer corner: on into the next quarter, or stopped short of a
 * side the square does not run on past, with paving left to walk round by.
 */
const extentOf = (context: ChunkContext, { inward }: Quarter): Vec2 =>
    inward.map((side) => (runsOn(context, side) ? context.size : context.size - steps.ledge)) as Vec2;

const facings = { n: [0, 0, 1], s: [0, 0, -1], w: [1, 0, 0], e: [-1, 0, 0] } as const satisfies Record<Side, Vec3>;

/** A line of light along the lip of the step at `at`, `height` up, on both of its arms. */
const lightLip = (
    context: ChunkContext,
    { point }: Quarter,
    [endU, endV]: Vec2,
    { at, height, color }: { at: number; height: number; color: MaterialKey },
): void => {
    const corner = point(at, at);
    addGlow(context, color, { behavior: steadyLight }, (slot) => {
        for (const end of [point(endU, at), point(at, endV)])
            context.mesh.tube(slot, [corner[0], height, corner[1]], [end[0], height, end[1]], 0.035, 4);
    });
};

/** The steps of a quarter, all the way round and down to its floor. */
const layDescent = (context: ChunkContext, quarter: Quarter, [endU, endV]: Vec2, color: MaterialKey): void => {
    const { mesh } = context;
    const { rim, count, tread, fall, litEvery } = steps;
    const { rect, outward, point } = quarter;
    context.floorHoles.push(rect([rim, endU], [rim, endV]));
    for (let step = 0; step < count; step++) {
        const [outer, inner] = [rim + step * tread, rim + (step + 1) * tread];
        const [top, height] = [-step * fall, -(step + 1) * fall];
        if (step % litEvery === 0)
            lightLip(context, quarter, [endU, endV], { at: outer + 0.04, height: top - 0.05, color });
        for (const side of outward) {
            const [a, b] = [
                point(outer, outer),
                side === 'n' || side === 's' ? point(endU, outer) : point(outer, endV),
            ];
            const corners = [
                [a[0], height, a[1]],
                [b[0], height, b[1]],
                [b[0], top, b[1]],
                [a[0], top, a[1]],
            ] satisfies [Vec3, Vec3, Vec3, Vec3];
            mesh.quad('blockConcrete', corners, [...facings[side]]);
        }
        const floors =
            step === count - 1
                ? [rect([outer, endU], [outer, endV])]
                : [rect([outer, endU], [outer, inner]), rect([outer, inner], [inner, endV])];
        for (const floor of floors) {
            mesh.level('blockPaving', floor, height);
            context.addFloorRegion(floor, height);
        }
    }
};

/** What closes the steps off on a side the square does not run on past: a wall up from its floor, and a rail along the top. */
const closeDescent = (context: ChunkContext, { rect, inward }: Quarter, [endU, endV]: Vec2): void => {
    const { rim, count, fall } = steps;
    const ends = [rect([endU, endU + 0.14], [rim, endV]), rect([rim, endU], [endV, endV + 0.14])];
    for (const [index, wall] of ends.entries()) {
        if (runsOn(context, inward[index])) continue;

        context.mesh.box('blockConcrete', [wall.x0, -count * fall, wall.z0], [wall.x1, 0.02, wall.z1]);
        const others = sides.filter((side) => side !== inward[index]);
        guardRim(context, wall, 0, Object.fromEntries(others.map((side) => [side, [[0, context.size]]])));
    }
};

/**
 * A quarter of a square sunk in the paving, 25 metres across: steps on all four sides of it, twenty of them, going down
 * to a black floor under water, and every fifth edged with one line of light the whole way round.
 */
const sunkSquare: Archetype = {
    zone: 'megablock',
    label: 'Sunk square',
    weight: 4,
    blockPlace: 'plaza',
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.standAlone();
        const quarter = quarterOf(context);
        const color = plazaRandom(context, 'sunk square').pick(neonColors);
        const extent = extentOf(context, quarter);
        layDescent(context, quarter, extent, color);
        closeDescent(context, quarter, extent);
        for (const side of quarter.inward) if (runsOn(context, side)) context.hollowThrough.add(side);
        const [x, z] = quarter.point(size - 2.4, size - 2.4);
        context.placement.reserve(quarter.rect([steps.rim, extent[0]], [steps.rim, extent[1]]));
        context.addLight([x, 3.2 - steps.count * steps.fall, z], {
            color: 0x9fe4ff,
            candela: 70,
            behavior: steadyLight,
        });

        const walls = sides.flatMap((side) => wallElevations(context, side));
        scatterSigns(context, walls, random.integer(3, 5), [4.8, 16]);
        bladeSigns(context, walls, random.integer(1, 3));
    },
};

/** The ring of light, in metres: how far round the middle of the plaza it goes, how high it hangs and how thick it is. */
const halo = { radius: 9.5, height: 7.4, thick: 0.34, cables: 70 } as const;

/**
 * A quarter of a plaza with nothing on it: wet paving from one side to the other, and over the middle a ring of light as
 * wide as a house, hung on cables from somewhere too high to see.
 */
const haloSquare: Archetype = {
    zone: 'megablock',
    label: 'Under the ring',
    weight: 3,
    blockPlace: 'plaza',
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh } = context;
        context.standAlone();
        const { point, first } = quarterOf(context);
        const color = plazaRandom(context, 'halo').pick(holoColors);
        const { radius, height, thick, cables } = halo;
        const at = (share: number, out: number): Vec2 =>
            point(size - Math.cos(share * (Math.PI / 2)) * out, size - Math.sin(share * (Math.PI / 2)) * out);
        const [middleX, middleZ] = point(size, size);
        // One quarter draws the whole ring, so that it has no joints, and each has the light it gives over itself.
        if (first)
            addGlow(context, color, { behavior: steadyLight }, (slot) =>
                mesh.torus(slot, [middleX, height, middleZ], radius, thick),
            );
        const [lightX, lightZ] = at(0.5, radius);
        context.addLight([lightX, height - 0.6, lightZ], {
            color: glowColorOf(color),
            candela: 90,
            behavior: steadyLight,
        });
        for (const share of [0.17, 0.83]) {
            const [x, z] = at(share, radius);
            mesh.tube('metalDark', [x, height + thick - 0.04, z], [x, height + cables, z], 0.025, 4);
        }
        const walls = sides.flatMap((side) => wallElevations(context, side));
        scatterSigns(context, walls, random.integer(1, 2), [6, 16]);
        const [px, pz] = at(0.5, radius - 2.4);
        addPuddle(context, [px, pz], [2.4, 1.9]);
        wetStreet(context, 0, random.integer(4, 6));
    },
};

export const megablockSquares = { sunkSquare, haloSquare } satisfies Record<string, Archetype>;
