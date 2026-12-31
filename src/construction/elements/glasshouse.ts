/**
 * What a glasshouse is built of: roofs of dark iron over the sky, and walls of brick piers with tall arched windows
 * between them, whose bars and arches cut the low sun into shafts (`rendering/SunShafts.ts`). The glass itself is the
 * zone's upper wall (`hothouseGlass`), which lets the sun through.
 */

import { openingConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { middleOfSpan } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../edgeFrame';

/** The pitch of a glasshouse's arched ribs, in metres. */
const ribPitch = 3.1;

/** How far the arched roof of a glasshouse of the gardens rises over its eaves, in metres. */
export const barrelRise = 3.6;

/** The light the sky lets down through a glazed roof, from each of four places. */
export type Skylight = { color: number; candela: number };

export type GlazedRoofOptions = {
    paint: MaterialKey;
    light: Skylight;
    /** How far the ribs rise over the eaves, in metres. */
    rise?: number;
};

/** Opens the whole ceiling to the sky, so the weather and the light come through. Returns how far the opening runs. */
const openToSky = (context: ChunkContext, light: Skylight): Vec2 => {
    const { size, ceilingHeight } = context;
    const reach: Vec2 = [0.35, size - 0.35];
    const rect = { x0: reach[0], z0: reach[0], x1: reach[1], z1: reach[1] };
    context.ceilingHoles.push(rect);
    context.glazed = true;
    // The sky's light over the whole floor from four places, rather than a lamp to every pane.
    context.addNaturalLight(rect, 3 + size * 1.2);
    for (const x of [size / 4, (size * 3) / 4])
        for (const z of [size / 4, (size * 3) / 4])
            context.addLight([x, ceilingHeight - 0.5, z], { ...light, behavior: steadyLight });
    return reach;
};

/** A run of iron through `points`, `radius` thick. */
const ironRun = ({ mesh }: ChunkContext, paint: MaterialKey, points: readonly Vec3[], radius: number, sides = 4) => {
    for (let index = 0; index + 1 < points.length; index++)
        mesh.tube(paint, points[index], points[index + 1], radius, sides);
};

/** A rib of two irons, `points` along its back and `under` along its belly, laced together between them. */
const lacedRib = (context: ChunkContext, paint: MaterialKey, points: readonly Vec3[], under: readonly Vec3[]) => {
    ironRun(context, paint, points, 0.075, 5);
    ironRun(context, paint, under, 0.05);
    const lacing = points.map((point, index) => (index % 2 ? under[index] : point));
    ironRun(context, paint, lacing, 0.024, 3);
};

/** Numbers spaced evenly from `from` to `to`, both among them. */
const spaced = (from: number, to: number, steps: number): number[] =>
    Array.from({ length: steps + 1 }, (_, index) => from + ((to - from) * index) / steps);

/** A glasshouse's barrel roof over the whole room: laced iron ribs arching from wall to wall and purlins along them. */
export const addGlazedRoof = (context: ChunkContext, { paint, light, rise = 2.4 }: GlazedRoofOptions): void => {
    const { ceilingHeight } = context;
    const [near, far] = openToSky(context, light);
    const share = (x: number) => Math.sin((Math.PI * (x - near)) / (far - near));
    const xs = spaced(near, far, 12);
    const ribs = Math.round((far - near) / ribPitch);
    const over = (z: number, lift: number): Vec3[] => xs.map((x) => [x, ceilingHeight + (rise + lift) * share(x), z]);
    for (const z of spaced(near, far, ribs)) lacedRib(context, paint, over(z, 0), over(z, -0.45));
    for (const x of xs)
        ironRun(
            context,
            paint,
            [near, far].map((z): Vec3 => [x, ceilingHeight + rise * share(x), z]),
            0.04,
            3,
        );
    // The glazing bars, fine between the ribs.
    const bars = ribs * 4;
    for (let bar = 0; bar < bars; bar++)
        ironRun(context, 'frame', over(near + ((far - near) * (bar + 0.5)) / bars, 0), 0.016, 3);
};

/** A palm house's dome: how wide it stands on its ring, how wide its lantern is, and how high each goes. */
const dome = { radius: 7.4, lantern: 1.5, rise: 4.8, lanternHeight: 1.1 } as const;

/**
 * A round dome over the whole room, standing on an iron ring at the eaves: laced ribs closing on a lantern of glass at its
 * crown, with rings and fine glazing bars between them.
 */
export const addGlazedDome = (context: ChunkContext, { paint, light }: Omit<GlazedRoofOptions, 'rise'>): void => {
    const { size, ceilingHeight } = context;
    const [near, far] = openToSky(context, light);
    const centre = size / 2;
    const [ribs, steps] = [16, 8];
    const round = (angle: number, reach: number, y: number): Vec3 => [
        centre + Math.cos(angle) * reach,
        y,
        centre + Math.sin(angle) * reach,
    ];
    const ring = (reach: number, y: number, thick: number): void =>
        ironRun(
            context,
            paint,
            spaced(0, Math.PI * 2, ribs * 2).map((angle) => round(angle, reach, y)),
            thick,
        );
    const lean = Math.acos(dome.lantern / dome.radius);
    const at = (share: number): Vec2 => [
        dome.radius * Math.cos(share * lean),
        ceilingHeight + dome.rise * (Math.sin(share * lean) / Math.sin(lean)),
    ];
    const shares = spaced(0, 1, steps);
    const over = (angle: number, inward: number): Vec3[] =>
        shares.map((share) => {
            const [reach, y] = at(share);
            return round(angle, reach - inward, y - inward * share);
        });
    for (let rib = 0; rib < ribs; rib++) {
        const angle = (rib / ribs) * Math.PI * 2;
        lacedRib(context, paint, over(angle, 0), over(angle, 0.38));
        for (const between of [0.25, 0.5, 0.75])
            ironRun(context, 'frame', over(angle + (between / ribs) * Math.PI * 2, 0), 0.016, 3);
    }
    for (const share of shares.slice(1)) {
        const [reach, y] = at(share);
        ring(reach, y, share === 1 ? 0.09 : 0.03);
    }
    ring(dome.radius, ceilingHeight, 0.12);
    ring(dome.radius - 0.38, ceilingHeight, 0.06);
    const crown = ceilingHeight + dome.rise;
    for (let post = 0; post < ribs; post++) {
        const angle = (post / ribs) * Math.PI * 2;
        const head = round(angle, dome.lantern, crown + dome.lanternHeight);
        ironRun(context, paint, [round(angle, dome.lantern, crown), head], 0.03);
        ironRun(context, paint, [head, [centre, crown + dome.lanternHeight + 0.8, centre]], 0.025, 3);
    }
    ring(dome.lantern, crown + dome.lanternHeight, 0.06);
    glazeCorners(context, paint, [near, far], round);
};

/** The four corners a dome's ring leaves of a square room, glazed flat. `round` finds a point of the ring. */
const glazeCorners = (
    context: ChunkContext,
    paint: MaterialKey,
    [near, far]: Vec2,
    round: (angle: number, reach: number, y: number) => Vec3,
): void => {
    const { size, ceilingHeight } = context;
    const centre = size / 2;
    for (const x of [near, far])
        for (const z of [near, far]) {
            const angle = Math.atan2(z - centre, x - centre);
            for (const turn of [-0.3, -0.15, 0, 0.15, 0.3])
                ironRun(
                    context,
                    paint,
                    [round(angle + turn, dome.radius, ceilingHeight), [x, ceilingHeight, z]],
                    0.03,
                    3,
                );
        }
};

/** A modern house's roof: a shallow vault of steel laced into triangles, with nothing under it to hold it up. */
export const addTriangleRoof = (context: ChunkContext, { paint, light, rise = 3 }: GlazedRoofOptions): void => {
    const { ceilingHeight } = context;
    const [near, far] = openToSky(context, light);
    const cells = 7;
    const middle = (near + far) / 2;
    const node = (x: number, z: number): Vec3 => {
        const [u, v] = [x, z].map((value) => (value - middle) / (far - middle));
        return [x, ceilingHeight + rise * (1 - u * u) * (1 - 0.35 * v * v), z];
    };
    const line = spaced(near, far, cells);
    for (let row = 0; row <= cells; row++)
        for (let column = 0; column <= cells; column++) {
            const from = node(line[column], line[row]);
            const [nextColumn, nextRow] = [line[column + 1], line[row + 1]];
            if (nextColumn) ironRun(context, paint, [from, node(nextColumn, line[row])], 0.05);
            if (nextRow) ironRun(context, paint, [from, node(line[column], nextRow)], 0.05);
            if (nextColumn && nextRow) ironRun(context, paint, [from, node(nextColumn, nextRow)], 0.05);
        }
};

/** An iron arch pierced with rings between its two flanges, `points` along its back and `under` along its belly. */
const piercedArch = (context: ChunkContext, paint: MaterialKey, points: readonly Vec3[], under: readonly Vec3[]) => {
    ironRun(context, paint, points, 0.06);
    ironRun(context, paint, under, 0.05);
    for (let index = 0; index < points.length; index++) {
        const [[x, top, z], [, foot]] = [points[index], under[index]];
        const half = (top - foot) / 2;
        const hole = spaced(0, Math.PI * 2, 10).map(
            (angle): Vec3 => [x + Math.cos(angle) * half, foot + half + Math.sin(angle) * half, z],
        );
        ironRun(context, paint, hole, 0.028, 3);
    }
};

/**
 * A shade house's roof: no glass, only slats of dark wood laid over pierced iron arches with as much sky between them as
 * wood, so all the sun that comes in comes in blades.
 */
export const addSlattedRoof = (context: ChunkContext, { paint, light, rise = 2.6 }: GlazedRoofOptions): void => {
    const { ceilingHeight } = context;
    const [near, far] = openToSky(context, light);
    const over = (x: number): number => ceilingHeight + rise * Math.sin((Math.PI * (x - near)) / (far - near));
    const xs = spaced(near, far, 18);
    for (const z of spaced(near, far, Math.round((far - near) / ribPitch))) {
        const arch = (drop: number): Vec3[] => xs.map((x) => [x, over(x) - drop, z]);
        piercedArch(context, paint, arch(0), arch(0.5));
    }
    const slats = 48;
    for (const x of spaced(near, far, slats)) {
        const lean = Math.atan2(over(x + 0.05) - over(x - 0.05), 0.1);
        context.mesh.orientedBox(
            'pavilionTimber',
            [x, over(x) + 0.1, (near + far) / 2],
            [0.16, 0.03, far - near],
            [0, 0, lean],
        );
    }
};

/**
 * The wall of a glasshouse, bay by bay: `wide` from pier to pier at most, each pier half `pier` across and standing `deep`
 * out from the glass, the crown of its window `head`
 * under the eaves, and a `lintel` of brick over every way in.
 */
export const glasshouseBay = { wide: 3.4, pier: 0.4, deep: 0.3, head: 0.5, lintel: 0.35 } as const;

/** How high its windows stand on their apron of brick, as the zone's wainscot does. */
export const glasshouseSill = 0.9;

/** How far brick laps round into an opening, so its reveal is brick too, and how far through the wall it goes. */
const lap = { into: 0.03, through: -0.15 } as const;

/** A piece of one of a glasshouse's walls: how far along it runs, what it stands on and how high it goes. */
type WallPiece = { side: Side; along: Vec2; heights: Vec2 };

/** Where `side`'s wall stands: whole beside its opening, and over it. */
const wallPieces = (context: ChunkContext, side: Side, eaves: number): WallPiece[] => {
    const { shape, level = 0 } = context.info.edges[side];
    const span = openSpanOf(shape);
    const foot = glasshouseSill;
    if (!span || shape.kind === 'wall' || shape.kind === 'open')
        return shape.kind === 'open' ? [] : [{ side, along: [0, context.size], heights: [foot, eaves] }];

    const over = Math.max(0, level) + openingConfig[shape.kind].height + glasshouseBay.lintel;
    const beside = [
        [0, span[0]],
        [span[1], context.size],
    ].map(([from, to]): WallPiece => ({ side, along: [from, to], heights: [foot, eaves] }));
    const pieces = [...beside, { side, along: span, heights: [over, eaves] as Vec2 }];
    if (level > foot + 2) pieces.push({ side, along: span, heights: [foot, level - 0.4] });
    return pieces.filter(({ along: [from, to], heights: [low, high] }) => to - from > 0.5 && high - low > 0.6);
};

/** What a window's bay needs to be drawn: a point of its wall, `depth` out from the glass, and which way the wall faces. */
type Bay = { at: (along: number, y: number, depth: number) => Vec3; facing: Vec3; along: Vec2; heights: Vec2 };

/** The iron in an arched window: upright and level bars up to where the arch springs, and a fan of them in its head. */
const windowIron = (
    context: ChunkContext,
    paint: MaterialKey,
    { at, heights: [foot] }: Bay,
    { middle, half, springs }: { middle: number; half: number; springs: number },
): void => {
    const depth = 0.09;
    const run = (from: Vec2, to: Vec2, radius: number): void =>
        context.mesh.tube(paint, at(from[0], from[1], depth), at(to[0], to[1], depth), radius, 4);
    for (const share of [-1 / 3, 1 / 3]) run([middle + half * share, foot], [middle + half * share, springs], 0.024);
    const rows = Math.max(1, Math.round((springs - foot) / 1.15));
    for (const y of spaced(foot, springs, rows))
        run([middle - half, y], [middle + half, y], y === springs ? 0.045 : 0.02);
    const spoke = (angle: number, reach: number): Vec2 => [
        middle + Math.cos(angle) * half * reach,
        springs + Math.sin(angle) * half * reach,
    ];
    for (let step = 1; step < 6; step++) run(spoke((step / 6) * Math.PI, 0.42), spoke((step / 6) * Math.PI, 1), 0.02);
    for (let step = 0; step < 6; step++)
        run(spoke((step / 6) * Math.PI, 0.42), spoke(((step + 1) / 6) * Math.PI, 0.42), 0.02);
};

/** One window: the brick over its arch, the arch's own thickness and a moulding round it. */
const archedWindow = (context: ChunkContext, { iron, brick }: GlasshouseWalls, drawn: Bay): void => {
    const { mesh } = context;
    const { at, facing, along, heights } = drawn;
    const middle = middleOfSpan(along);
    const half = (along[1] - along[0]) / 2 - glasshouseBay.pier;
    const top = heights[1];
    // A window too low for its width takes a flatter arch.
    const tall = Math.min(half, (top - heights[0] - glasshouseBay.head) * 0.75);
    const springs = top - glasshouseBay.head - tall;
    const steps = 10;
    const arch = Array.from({ length: steps + 1 }, (_, step): Vec2 => {
        const angle = (step / steps) * Math.PI;
        return [middle + Math.cos(angle) * half, springs + Math.sin(angle) * tall];
    });
    for (let step = 0; step < steps; step++) {
        const [a, b] = [arch[step], arch[step + 1]];
        mesh.quad(
            brick,
            [
                at(...a, glasshouseBay.deep),
                at(...b, glasshouseBay.deep),
                at(b[0], top, glasshouseBay.deep),
                at(a[0], top, glasshouseBay.deep),
            ],
            facing,
        );
        const angle = ((step + 0.5) / steps) * Math.PI;
        const [inward, down] = [-Math.cos(angle), -Math.sin(angle)];
        const across: Vec3 = facing[0] ? [0, down, inward] : [inward, down, 0];
        mesh.quad(
            brick,
            [at(...a, glasshouseBay.deep), at(...b, glasshouseBay.deep), at(...b, 0), at(...a, 0)],
            across,
        );
        mesh.tube('coping', at(...a, glasshouseBay.deep), at(...b, glasshouseBay.deep), 0.05, 5);
    }
    windowIron(context, iron, drawn, { middle, half, springs });
};

/** What a glasshouse's walls are done in. */
export type GlasshouseWalls = { iron: MaterialKey; brick: MaterialKey };

/** A stretch of wall as an arcade: brick piers on their stone caps, and a tall arched window between each two. */
const arcade = (context: ChunkContext, walls: GlasshouseWalls, { side, along, heights }: WallPiece): void => {
    const { mesh } = context;
    const [from, to] = along;
    const [foot, top] = heights;
    const at: Bay['at'] = (place, y, depth) => wallFacePoint(side, place, y, depth);
    const length = to - from;
    const bays = length < 1.7 ? 0 : Math.max(1, Math.round(length / glasshouseBay.wide));
    const isOver = foot > glasshouseSill;
    const base = isOver ? foot - glasshouseBay.lintel - lap.into : 0;
    const back = isOver ? lap.through : 0;
    const pier = (a: number, b: number): void =>
        mesh.box(walls.brick, at(a, base, back), at(b, top, glasshouseBay.deep));
    if (!isOver)
        for (const [edge, into] of [
            [from, -lap.into],
            [to, lap.into],
        ])
            if (edge > 0.1 && edge < context.size - 0.1)
                mesh.box(walls.brick, at(edge - into, 0, lap.through), at(edge + into, top, glasshouseBay.deep));
    mesh.box('coping', at(from, foot - 0.07, 0), at(to, foot + 0.02, glasshouseBay.deep + 0.05));
    if (!bays) {
        pier(from, to);
        return;
    }
    mesh.box(walls.brick, at(from, base, back), at(to, foot - 0.07, glasshouseBay.deep - 0.02));
    const wide = length / bays;
    for (let index = 0; index <= bays; index++) {
        const place = from + index * wide;
        const [a, b] = [Math.max(from, place - glasshouseBay.pier), Math.min(to, place + glasshouseBay.pier)];
        pier(a, b);
        if (index === bays) continue;

        archedWindow(context, walls, {
            at,
            facing: wallFaceNormal(side),
            along: [place, place + wide],
            heights,
        });
    }
};

/**
 * The front a glasshouse shows from outside, along the closed or doored edge at `side`: the same arcade as within, up to
 * `top`, the evening in its panes.
 */
export const addGlasshouseFront = (context: ChunkContext, side: Side, top: number): void => {
    const { mesh } = context;
    const walls: GlasshouseWalls = { iron: 'gardenIron', brick: 'yellowBrick' };
    for (const piece of wallPieces(context, side, top)) {
        const { along, heights } = piece;
        const at = (place: number, y: number) => wallFacePoint(side, place, y, 0.03);
        mesh.quad(
            'hothouseGlass',
            [at(along[0], heights[0]), at(along[1], heights[0]), at(along[1], top), at(along[0], top)],
            wallFaceNormal(side),
        );
        arcade(context, walls, piece);
        mesh.box(
            'coping',
            wallFacePoint(side, along[0], top - 0.12, 0),
            wallFacePoint(side, along[1], top + 0.06, glasshouseBay.deep + 0.14),
        );
        if (heights[0] > glasshouseSill) continue;

        const [a, b] = along.map((place) => wallFacePoint(side, place, 0, glasshouseBay.deep / 2));
        context.addSegmentCollider([a[0], a[2]], [b[0], b[2]], glasshouseBay.deep / 2, { top: heights[1] });
    }
};

/**
 * A glasshouse's four walls: brick piers and arched windows wherever a wall stands, beside its ways in and over them, and an
 * iron girder at the eaves where a side is left open to the next house.
 */
export const addGlasshouseWalls = (context: ChunkContext, walls: GlasshouseWalls): void => {
    const { size, ceilingHeight } = context;
    for (const side of sides) {
        const pieces = wallPieces(context, side, ceilingHeight);
        for (const piece of pieces) {
            arcade(context, walls, piece);
            if (piece.heights[0] > glasshouseSill) continue;

            const [a, b] = piece.along.map((along) => wallFacePoint(side, along, 0, glasshouseBay.deep / 2));
            context.addSegmentCollider([a[0], a[2]], [b[0], b[2]], glasshouseBay.deep / 2, { top: piece.heights[1] });
        }
        if (pieces.length) continue;

        const line = spaced(0.2, size - 0.2, 12);
        const girder = (y: number): Vec3[] => line.map((along) => wallFacePoint(side, along, y, 0.05));
        lacedRib(context, walls.iron, girder(ceilingHeight - 0.05), girder(ceilingHeight - 0.7));
    }
};
