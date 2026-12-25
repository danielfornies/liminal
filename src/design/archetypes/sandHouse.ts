import type { ChunkContext } from '../../construction/ChunkContext';
import { addBulb } from '../../construction/elements/lighting';
import { type Landform, shapeGround } from '../../construction/elements/relief';
import { buildInteriorWall, type WallFinish, type WallOpening } from '../../construction/walls';
import { smoothstep } from '../../shared/math';
import { expandRect } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { type AxisFrame, axisFrame, preferredAxis } from './recipes';

/** A good house in the desert that nobody swept. */

/**
 * The house, in metres along its axis and across it: where its walls stand, where the two between its three rooms do, how high they go
 * and its ceilings, and the way through, where its doors are all in one line.
 */
const house = {
    along: [2.2, 13.8],
    across: [3.6, 11.8],
    partitions: [6.1, 9.9],
    height: 4.5,
    ceiling: 3.7,
    way: 5.6,
    door: { half: 0.6, height: 2.5 },
    window: { half: 0.6, sill: 1.15, head: 2.85 },
} as const;

/** How deep the sand lies against the house's far wall, in metres, and where across the house it begins. */
const dune = { height: 1.75, from: 6.4, crest: 11.6, foot: 15.4 } as const;

/** What each room was painted, below the rail and above it. */
const paints = [
    { lower: 'houseTeal', upper: 'houseMint', wainscotHeight: 1.45 },
    { lower: 'houseOchre', upper: 'houseCream', wainscotHeight: 1.45 },
    { lower: 'houseRose', upper: 'houseBlush', wainscotHeight: 1.45 },
] as const satisfies readonly WallFinish[];

const outside: WallFinish = { lower: 'houseTrim', upper: 'houseTrim', wainscotHeight: 0 };

/**
 * The dune: it lies up the far wall inside and out, runs down across the floor towards the way through, and reaches further over
 * the boards in one place than another.
 */
const duneOver = (context: ChunkContext, frame: AxisFrame): Landform => {
    const { random } = context;
    const [phase, swing] = [random.range(0, Math.PI * 2), random.range(0.7, 1.1)];
    return (point) => {
        const [along, across] = frame.axis === 'x' ? point : [point[1], point[0]];
        const begins = dune.from + Math.sin(along * 0.85 + phase) * swing;
        const rises = smoothstep(begins, dune.crest, across);
        const falls = 1 - smoothstep(house.across[1] + 0.4, dune.foot, across);
        const ends = smoothstep(0.6, 3.4, along) * smoothstep(0.6, 3.4, context.size - along);
        return dune.height * rises * falls * ends;
    };
};

/** The desert's own rolling ground brought level under `footprint`, so that the only sand in the house is what came in. */
const levelUnder = (context: ChunkContext, footprint: Rect): Landform => {
    const land = context.groundHeight.bind(context);
    return ([x, z]) => {
        const off = Math.hypot(
            Math.max(footprint.x0 - x, 0, x - footprint.x1),
            Math.max(footprint.z0 - z, 0, z - footprint.z1),
        );
        return -land([x, z]) * (1 - smoothstep(0.8, 3.6, off));
    };
};

/** A skin of wall from `from` to `to`, `thick` through, let down under the sand. */
const skin = (
    context: ChunkContext,
    ends: readonly [Vec2, Vec2],
    thick: number,
    finish: WallFinish,
    openings: WallOpening[],
): void =>
    buildInteriorWall(context, ...ends, { thickness: thick, height: house.height, bottom: -0.6, finish, openings });

const doorAt = (across: number): WallOpening => ({
    start: across - house.door.half,
    end: across + house.door.half,
    height: house.door.height,
});

const windowAt = (along: number): WallOpening => ({
    start: along - house.window.half,
    end: along + house.window.half,
    bottom: house.window.sill,
    height: house.window.head,
});

/** The rooms, one after the other along the house: where each begins and ends. */
const rooms = [house.along[0], ...house.partitions, house.along[1]].slice(0, -1).map((start, index, starts) => ({
    from: start,
    to: starts[index + 1] ?? house.along[1],
    paint: paints[index],
}));

/** The walls: whitewash outside, and in every room its own paint on all four sides. */
const raiseWalls = (context: ChunkContext, frame: AxisFrame): void => {
    const [a0, a1] = house.along;
    const [c0, c1] = house.across;
    const windows = rooms.map(({ from, to }) => windowAt((from + to) / 2));
    for (const across of [c0, c1])
        skin(context, [frame.point(a0 - 0.2, across), frame.point(a1 + 0.2, across)], 0.24, outside, windows);
    for (const along of [a0, a1])
        skin(context, [frame.point(along, c0), frame.point(along, c1)], 0.24, outside, [doorAt(house.way)]);
    for (const [index, { from, to, paint }] of rooms.entries()) {
        const [start, end] = [from + (index ? 0.05 : 0.14), to - (index < rooms.length - 1 ? 0.05 : 0.14)];
        for (const across of [c0 + 0.15, c1 - 0.15])
            skin(context, [frame.point(start, across), frame.point(end, across)], 0.06, paint, [windows[index]]);
        for (const along of [start, end])
            skin(context, [frame.point(along, c0 + 0.12), frame.point(along, c1 - 0.12)], 0.1, paint, [
                doorAt(house.way),
            ]);
    }
};

/** A white casing round every doorway and window, and a cornice round the top of the house. */
const trimWalls = (context: ChunkContext, frame: AxisFrame): void => {
    const { mesh } = context;
    const block = ([a0, a1]: Vec2, [c0, c1]: Vec2, [y0, y1]: Vec2): void => {
        const { x0, z0, x1, z1 } = frame.rect([a0, a1], [c0, c1]);
        mesh.box('houseTrim', [x0, y0, z0], [x1, y1, z1]);
    };
    const { door, window, way } = house;
    for (const along of [house.along[0], ...house.partitions, house.along[1]]) {
        const span: Vec2 = [along - 0.19, along + 0.19];
        for (const side of [-1, 1]) {
            const edge = way + side * (door.half + 0.03);
            block(span, [edge - 0.07, edge + 0.07], [-0.3, door.height]);
        }
        block(span, [way - door.half - 0.14, way + door.half + 0.14], [door.height - 0.02, door.height + 0.16]);
    }
    for (const across of house.across)
        for (const { from, to } of rooms) {
            const middle = (from + to) / 2;
            const span: Vec2 = [across - 0.2, across + 0.2];
            for (const side of [-1, 1]) {
                const edge = middle + side * (window.half + 0.02);
                block([edge - 0.06, edge + 0.06], span, [window.sill, window.head]);
            }
            const wide: Vec2 = [middle - window.half - 0.14, middle + window.half + 0.14];
            block(wide, span, [window.head - 0.02, window.head + 0.13]);
            block(wide, span, [window.sill - 0.09, window.sill + 0.02]);
            block([middle - 0.025, middle + 0.025], [across - 0.03, across + 0.03], [window.sill, window.head]);
        }
    const [a0, a1] = [house.along[0] - 0.3, house.along[1] + 0.3];
    const [c0, c1] = [house.across[0] - 0.3, house.across[1] + 0.3];
    const top: Vec2 = [house.height - 0.02, house.height + 0.18];
    block([a0, a1], [c0, c0 + 0.5], top);
    block([a0, a1], [c1 - 0.5, c1], top);
    block([a0, a0 + 0.5], [c0 + 0.5, c1 - 0.5], top);
    block([a1 - 0.5, a1], [c0 + 0.5, c1 - 0.5], top);
};

/** The joists across every room, and the boards still up on them: most of the first and last ceilings, and none of the middle one. */
const layCeilings = (context: ChunkContext, frame: AxisFrame): void => {
    const { mesh, random } = context;
    const [c0, c1] = [house.across[0] + 0.12, house.across[1] - 0.12];
    const beam = ([a0, a1]: Vec2, [b0, b1]: Vec2, [y0, y1]: Vec2): void => {
        const { x0, z0, x1, z1 } = frame.rect([a0, a1], [b0, b1]);
        mesh.box('plankOld', [x0, y0, z0], [x1, y1, z1]);
    };
    for (const [index, { from, to }] of rooms.entries()) {
        for (let along = from + 0.4; along < to - 0.2; along += 0.55)
            beam([along - 0.04, along + 0.04], [c0, c1], [house.ceiling, house.ceiling + 0.18]);
        if (index === 1) continue;

        for (let across = c0; across < c1 - 0.1; across += 0.42)
            if (random.chance(0.86))
                beam([from + 0.1, to - 0.1], [across, across + 0.4], [house.ceiling + 0.18, house.ceiling + 0.21]);
    }
};

/**
 * The house the dunes came into: three painted rooms in a row with their doors all in line, the roof gone off the middle one, and sand
 * lying up one side of every room to the window sills. There is nothing in it but the sand, and one bulb, which is on.
 */
const sandHouse: Archetype = {
    zone: 'desert',
    label: 'The house the dunes came into',
    weight: 1.8,
    takesStairs: false,
    build: (context) => {
        const { mesh, random, size } = context;
        context.standAlone();
        const frame = axisFrame(preferredAxis(context));
        const footprint = frame.rect([...house.along], [...house.across]);
        shapeGround(context, [levelUnder(context, footprint), duneOver(context, frame)], [0.2, 1.4]);
        context.placement.reserve(expandRect(footprint, 0.8));
        mesh.level('cabinBoards', expandRect(footprint, -0.05), 0.03);
        raiseWalls(context, frame);
        trimWalls(context, frame);
        layCeilings(context, frame);
        const [x, z] = frame.point((rooms[2].from + rooms[2].to) / 2, house.way + random.range(0.6, 1));
        addBulb(context, [x, 2.55, z], { cableTop: house.ceiling });
        context.addSight([size / 2, size / 2], 3.4, 'sombre');
    },
};

export const sandHouseArchetypes = { sandHouse } satisfies Record<string, Archetype>;
