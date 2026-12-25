import type { ChunkContext } from '../../construction/ChunkContext';
import { addDescendingShaft } from '../../construction/elements/descent';
import { addTroffer, addTrofferPanel } from '../../construction/elements/lighting';
import { addPathGuard } from '../../construction/elements/organic';
import { addWellStair, wellStairEntry } from '../../construction/elements/stairs';
import { addCrtMonitor, addDesk, addOfficeChair } from '../../construction/props/officeProps';
import { expandRect, rectAround, rectCenter } from '../../shared/rect';
import type { QuarterTurns, Rect, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { oppositeSide, type Side, sides } from '../../types/world';
import { wingRandom } from '../moods';
import { stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { leftInOffice } from './officeKit';
import { gridCenters } from './recipes';

/** The well's measures: half its width, how far the floors run back behind their frames, and the thickness between two of them. */
const well = { half: 3, back: 2.3, slab: 0.5, storey: 3.2, above: 3, pane: 1.5 } as const;

/** An office floor cut open by the well: where its carpet and its ceiling lie, on which sides it is framed, and whether it works late. */
type OpenFloor = { floor: number; ceiling: number; framed: readonly Side[]; deskSide: Side; isDark: boolean };

/** The corners of a rect from its north-west round, and the side of it that runs from each to the next. */
const cornersOf = ({ x0, z0, x1, z1 }: Rect): Vec2[] => [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
];
const sideFrom = ['n', 'e', 's', 'w'] as const satisfies readonly Side[];

/** The strip of floor behind the frames on `side` of the well. */
const stripBehind = ({ x0, z0, x1, z1 }: Rect, side: Side): Rect =>
    ({
        n: { x0, z0: z0 - well.back, x1, z1: z0 },
        s: { x0, z0: z1, x1, z1: z1 + well.back },
        w: { x0: x0 - well.back, z0, x1: x0, z1 },
        e: { x0: x1, z0, x1: x1 + well.back, z1 },
    })[side];

/** The rooms of one floor round `hole`: a strip behind each framed side, and the corner between two that meet. */
const roomsRound = (hole: Rect, framed: readonly Side[]): { rect: Rect; walls: Side[] }[] => {
    const outer = expandRect(hole, well.back);
    const strips = framed.map((side) => {
        const at = sideFrom.indexOf(side as (typeof sideFrom)[number]);
        const beside = [sideFrom[(at + 1) % 4], sideFrom[(at + 3) % 4]];
        return { rect: stripBehind(hole, side), walls: [side, ...beside.filter((each) => !framed.includes(each))] };
    });
    const corners = (['n', 's'] as const).flatMap((across) =>
        (['w', 'e'] as const)
            .filter((along) => framed.includes(across) && framed.includes(along))
            .map((along) => ({
                rect: {
                    x0: along === 'w' ? outer.x0 : hole.x1,
                    x1: along === 'w' ? hole.x0 : outer.x1,
                    z0: across === 'n' ? outer.z0 : hole.z1,
                    z1: across === 'n' ? hole.z0 : outer.z1,
                },
                walls: [across, along] as Side[],
            })),
    );
    return [...strips, ...corners];
};

/**
 * The steel frames between the well and the floor behind it, floor to ceiling. They hold no glass, which nobody sees and
 * which, floor behind floor of it, costs every frame more than a millisecond.
 */
const frameFloor = (context: ChunkContext, [a, b]: [Vec2, Vec2], { floor, ceiling }: OpenFloor): void => {
    const { mesh } = context;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const panes = Math.round(length / well.pane);
    const at = (share: number): Vec2 => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
    const bar = ([x0, z0]: Vec2, [x1, z1]: Vec2, [bottom, top]: Vec2) =>
        mesh.box('metalPaint', [x0 - 0.025, bottom, z0 - 0.025], [x1 + 0.025, top, z1 + 0.025]);
    bar(a, b, [floor, floor + 0.07]);
    bar(a, b, [ceiling - 0.07, ceiling]);
    for (let post = 0; post <= panes; post++) bar(at(post / panes), at(post / panes), [floor, ceiling]);
};

/** Whichever way a desk faces with its back to the wall on `side`. */
const backTo: Record<Side, QuarterTurns> = { n: 0, w: 1, s: 2, e: 3 };

/**
 * The one desk each floor has, in the same place with the same things on it. Whoever works late has turned the chair round,
 * to look out at the well.
 */
const layDesk = (context: ChunkContext, hole: Rect, { floor, deskSide, isDark }: OpenFloor): void => {
    const [x, z] = rectCenter(stripBehind(hole, deskSide));
    context.withRandom(wingRandom(context.info, 'the desk on every floor'), () =>
        context.mesh.withFrame(
            { position: [x, z], turns: backTo[deskSide] },
            () => {
                const desk: Vec2 = [0, 0.45 - well.back / 2];
                addDesk(context, { position: desk, turns: 0 }, 1.5, 0.75, { screen: true });
                addCrtMonitor(context, { position: desk, turns: 0 }, true);
                addOfficeChair(context, { position: [0, desk[1] + 0.85], turns: isDark ? 0 : 2 });
            },
            floor,
        ),
    );
};

/** One floor of the office laid open by the well. */
const openFloor = (context: ChunkContext, hole: Rect, storey: OpenFloor): void => {
    const { mesh } = context;
    const { materials } = context.info.zone;
    const { floor, ceiling, framed, deskSide, isDark } = storey;
    for (const { rect, walls } of roomsRound(hole, framed)) {
        mesh.level(materials.floor, rect, floor);
        mesh.level(materials.ceiling, rect, ceiling, 'down');
        const corners = cornersOf(rect);
        for (const [index, side] of sideFrom.entries())
            if (walls.includes(side))
                mesh.wall(materials.wallUpper, [corners[index], corners[(index + 1) % 4]], [floor, ceiling], 1);
    }
    const rim = cornersOf(hole);
    for (const [index, side] of sideFrom.entries()) {
        if (!framed.includes(side)) continue;

        frameFloor(context, [rim[index], rim[(index + 1) % 4]], storey);
        const strip = stripBehind(hole, side);
        const [x, z] = rectCenter(strip);
        const axis = side === 'n' || side === 's' ? 'x' : 'z';
        for (const off of [-1.5, 1.5])
            mesh.withFrame(
                { position: axis === 'x' ? [x + off, z] : [x, z + off], turns: 0 },
                () => addTrofferPanel(context, [0, 0], axis, isDark ? 'dead' : 'lit'),
                ceiling - context.ceilingHeight,
            );
    }
    context.outOfReach(() => layDesk(context, hole, storey));
    const [x, z] = rectCenter(stripBehind(hole, deskSide));
    const light = isDark ? { color: 0x9fc4e8, candela: 2.4 } : { color: 0xfff1d8, candela: 16 };
    context.addLight([x, isDark ? floor + 1.2 : ceiling - 0.4, z], { ...light, behavior: steadyLight });
};

/** The edges of the floors where the well cuts through them, from `bottom` to `top`. */
const cutEdge = (context: ChunkContext, hole: Rect, cut: readonly Side[], heights: Vec2): void => {
    const rim = cornersOf(hole);
    for (const [index, side] of sideFrom.entries())
        if (cut.includes(side)) context.mesh.wall('plaster', [rim[index], rim[(index + 1) % 4]], heights, 1);
};

/** The floors below, as many as lie between here and `depth`, and as many again overhead as anybody can see. */
const stackFloors = (context: ChunkContext, hole: Rect, depth: number, way: Side | undefined): void => {
    const { random, mesh, ceilingHeight } = context;
    const { slab, storey, above } = well;
    const deskSide = way ? oppositeSide[way] : random.pick(sides);
    const below = Math.max(1, Math.round(depth / storey));
    const height = depth / below;
    const late = random.integer(0, below - 1);
    const framed = sides.filter((side) => side !== way);
    for (let down = 0; down < below; down++) {
        const [top, floor] = [-down * height, -(down + 1) * height];
        cutEdge(context, hole, framed, [top - slab, top]);
        openFloor(context, hole, { floor, ceiling: top - slab, framed, deskSide, isDark: down === late });
    }
    context.ceilingHoles.push(hole);
    for (let up = 0; up < above; up++) {
        const floor = ceilingHeight + slab + up * storey;
        cutEdge(context, hole, sides, [floor - slab, floor]);
        openFloor(context, hole, { floor, ceiling: floor + storey - slab, framed: sides, deskSide, isDark: false });
    }
    mesh.level(context.info.zone.materials.ceiling, hole, ceilingHeight + above * storey, 'down');
};

/**
 * A square well cut down through the office, floor after floor of it laid open between steel frames, above as far as below: the same
 * carpet, the same light, the same desk in the same place. A stair winds down past them. On one floor the lights are off, and
 * the chair has been turned round.
 */
export const stairwellVoid: Archetype = {
    zone: 'office',
    label: 'Stairwell void',
    takesStairs: false,
    weight: 0,
    descender: { weight: 1, drops: [9, 13.5] },
    build: (context) => {
        const { size, random } = context;
        const hole = rectAround([size / 2, size / 2], well.half);
        const width = 1.3;
        const railing = { style: 'railing', material: 'metalPaint' } as const;
        const stair = { width, ...stairOf(stairLookFor(context)), guard: railing } as const;
        const { depth, firstWall, descent } = addDescendingShaft(context, hole, {
            fallback: random.pick([9.6, 12.8]),
            wall: context.info.zone.materials.wallUpper,
            floor: context.info.zone.materials.floor,
            stair,
            unwalled: true,
        });
        addWellStair(context, hole, { ...stair, from: 0, to: -depth, firstWall });
        addPathGuard(context, cornersOf(hole), 0, {
            ...railing,
            closed: true,
            gaps: [wellStairEntry(hole, firstWall, width)],
        });
        stackFloors(context, hole, depth, descent?.side);
        const clear = expandRect(hole, 0.8);
        for (const x of gridCenters(size, 4))
            for (const z of gridCenters(size, 4)) {
                const isOverWell = x > clear.x0 && x < clear.x1 && z > clear.z0 && z < clear.z1;
                if (!isOverWell) addTroffer(context, [x, z], 'x');
            }
        context.addSight([size / 2, size / 2], well.half, 'dreadful');
        leftInOffice(context);
    },
};
