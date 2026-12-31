import { type MaterialKey, repeatMetersOf } from '../../materials/materialCatalog';
import { type PaintingSubject, paintingAspect } from '../../materials/textures/paintingTexture';
import {
    type BandOf,
    type BandSheet,
    bandSheets,
    bandSpan,
    type GlassRoom,
    glassRoomCells,
    glassRooms,
    paintRow,
    type SheetCell,
    type WallPaint,
} from '../../materials/wallSheets';
import { middleOfSpan } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { bySide, type Profile, stainFades } from '../perimeter';
import { defaultPaintingFrame, drawPainting, paintingFrameTrim } from '../props/sculptureProps';
import { framed, sheetCorners, sheetPiece } from './hangingParts';
import {
    alongEdge,
    freeStretches,
    placementOn,
    takeSpot,
    type WallFace,
    type WallFaces,
    type WallSpot,
} from './wallFace';

/**
 * What a room's walls are worked with once it is furnished: bands of mosaic, carving or paint that run round
 * it, painted stripes that turn up the wall, sheets of paper, sprayed names, murals, and glass onto the light
 * of another room. Everything lies all but flat, on wall that is bare. `design/wallWorks.ts` says what each
 * place gets.
 */

/** A room's bare walls, and the stream whatever goes up on them draws from. */
export type WallSite = { context: ChunkContext; walls: WallFaces; random: SeededRandom };

/** How far paint and paper lie off the wall, so that the two never flicker. */
const skin = 0.006;

const facing: Vec3 = [0, 0, 1];

const rectangle = ([x0, x1]: Vec2, [y0, y1]: Vec2, out: number): [Vec3, Vec3, Vec3, Vec3] => [
    [x0, y0, out],
    [x1, y0, out],
    [x1, y1, out],
    [x0, y1, out],
];

/** Draws in the frame of a face: x along it from `x`, y up from `bottom`, z out of it. */
const onFace = ({ context }: WallSite, face: WallFace, [x, bottom]: Vec2, draw: () => void): void =>
    context.mesh.withFrame(placementOn(face, x), draw, bottom);

const onSpot = (site: WallSite, spot: WallSpot, draw: () => void): void =>
    onFace(site, spot.face, [spot.x, spot.bottom], draw);

/**
 * What a band shows: a row of a sheet of bands, as tall as its material lays it, or a line of flat paint as
 * wide as asked.
 */
export type BandLook =
    | {
          [S in BandSheet]: { sheet: S; band: BandOf<S>; material: MaterialKey };
      }[BandSheet]
    | { sheet: 'paint'; paint: WallPaint; width: number };

/** How tall a band stands, and the stretch of its sheet it shows from foot to head. */
const bandShape = (look: BandLook): { material: MaterialKey; tall: number; v: Vec2 } => {
    if (look.sheet === 'paint') {
        const v = paintRow(look.paint);
        return { material: 'wallPaint', tall: look.width, v: [v, v + 0.002] };
    }
    const rows: readonly string[] = bandSheets[look.sheet];
    const [from, to] = bandSpan(rows.indexOf(look.band));
    // Cut a hair inside the row, clear of the band beside it on the sheet.
    const v: Vec2 = [from + 0.003, to - 0.003];
    return { material: look.material, tall: (to - from) * repeatMetersOf(look.material)[1], v };
};

/** The flat profile of a band whose foot is at `bottom`: its face, eased back to the wall above and below. */
const bandProfile = (look: BandLook, bottom: number): Profile => {
    const { material, tall, v } = bandShape(look);
    const repeat = repeatMetersOf(material)[1];
    const out = look.sheet === 'paint' ? skin : 0.014;
    return {
        points: [
            { out, height: bottom, normal: [1, 0], length: v[0] * repeat },
            { out, height: bottom + tall, normal: [1, 0], length: v[1] * repeat },
        ],
        corner: { out: 0, height: bottom + tall / 2 },
    };
};

/** The ranges of a side a band leaves bare: whatever lies between the stretches of it that are free. */
const gapsBetween = (stretches: readonly Vec2[], size: number): Vec2[] => {
    const cuts = [0, ...stretches.flat(), size];
    return Array.from({ length: stretches.length + 1 }, (_, index): Vec2 => [cuts[index * 2], cuts[index * 2 + 1]]);
};

/** A stretch of band along a face, for a wall the shell does not build. */
const drawBand = (site: WallSite, look: BandLook, face: WallFace, [from, to]: Vec2, bottom: number): void => {
    const { material, tall, v } = bandShape(look);
    const repeat = repeatMetersOf(material)[0];
    onFace(site, face, [from, bottom], () =>
        site.context.mesh.quad(
            material,
            rectangle([0, to - from], [0, tall], look.sheet === 'paint' ? skin : 0.014),
            facing,
            sheetCorners({ u: [from / repeat, to / repeat], v }),
        ),
    );
};

/** What of each edge wall lies outside the free `stretches` of its face. */
const blockedBeside = (
    { context, walls }: WallSite,
    stretches: ReadonlyMap<WallFace, readonly Vec2[]>,
): Record<Side, Vec2[]> =>
    bySide((side) => {
        const face = walls.faces.find((candidate) => candidate.side === side);
        const free = (face && stretches.get(face)) ?? [];
        const along = free
            .map(([from, to]): Vec2 => [alongEdge(side, from, context.size), alongEdge(side, to, context.size)])
            .map(([a, b]): Vec2 => [Math.min(a, b), Math.max(a, b)])
            .sort((a, b) => a[0] - b[0]);
        return gapsBetween(along, context.size).filter(([from, to]) => to - from > 1e-6);
    });

/** Less wall than this, in metres, takes no band: a scrap of border between cupboards looks like a mistake. */
const leastBand = 5;

/**
 * Runs bands one over another round the room at `bottom`, along its edge walls and round their corners and
 * along both faces of its partitions, stopping short of whatever opens, stands or hangs there. Stretches shorter
 * than `least` stay bare.
 */
export const runBands = (
    site: WallSite,
    looks: readonly BandLook[],
    bottom: number,
    { gap = 0, least = 0.9 }: { gap?: number; least?: number } = {},
): boolean => {
    const { context, walls } = site;
    const tall = looks.reduce((sum, look) => sum + bandShape(look).tall + gap, -gap);
    const heights: Vec2 = [bottom, bottom + tall];
    const stretches = new Map(walls.faces.map((face) => [face, freeStretches(walls, face, heights, least)] as const));
    const length = [...stretches.values()].flat().reduce((sum, [from, to]) => sum + to - from, 0);
    if (length < leastBand) return false;

    const blocked = blockedBeside(site, stretches);
    let foot = bottom;
    for (const look of looks) {
        const { material, tall: height } = bandShape(look);
        context.wallBands.push({ material, profile: bandProfile(look, foot), blocked });
        for (const [face, free] of stretches)
            if (!face.side) for (const stretch of free) drawBand(site, look, face, stretch, foot);
        foot += height + gap;
    }
    for (const [face, free] of stretches) for (const stretch of free) walls.take(face, stretch, heights);
    return true;
};

/** A point of a stain's cross-section: how far over its line, in metres, and how much of the wall it hides there. */
export type StainMark = readonly [over: number, cover: number];

/** A stretch of a face, in metres along it. */
export type StainRun = { face: WallFace; along: Vec2 };

/** How far a stain lies off the wall, under any paint or paper put up over it. */
const stainOut = 0.002;

/** A stain that ends no further than this from the end of its wall runs on into the corner. */
const intoCorner = 0.3;

/** A stain along a wall the shell does not build, thinning out wherever it ends short of the wall's own end. */
const drawStain = (
    site: WallSite,
    material: MaterialKey,
    { face, along: [from, to] }: StainRun,
    marks: readonly Vec2[],
): void => {
    const { mesh } = site.context;
    const fades = Math.min(stainFades, (to - from) / 2);
    const across = [0, fades, to - from - fades, to - from];
    const left = [from > 0 ? 0 : 1, 1, 1, to < face.width ? 0 : 1];
    const [repeatU, repeatV] = repeatMetersOf(material);
    onFace(site, face, [from, 0], () => {
        for (let column = 0; column < 3; column++) {
            const [x0, x1] = [across[column], across[column + 1]];
            if (x1 - x0 < 1e-3) continue;

            const [left0, left1] = [left[column], left[column + 1]];
            for (let row = 0; row + 1 < marks.length; row++) {
                const [[y0, foot], [y1, head]] = [marks[row], marks[row + 1]];
                mesh.laidQuad(
                    material,
                    rectangle([x0, x1], [y0, y1], stainOut),
                    [facing, facing, facing, facing],
                    [foot * left0, foot * left1, head * left1, head * left0],
                    [
                        [(from + x0) / repeatU, y0 / repeatV],
                        [(from + x1) / repeatU, y0 / repeatV],
                        [(from + x1) / repeatU, y1 / repeatV],
                        [(from + x0) / repeatU, y1 / repeatV],
                    ],
                );
            }
        }
    });
};

/**
 * Stains the walls all round the room at `level`, by its `marks` from the lowest up, wherever nothing lies flush on them there. It
 * takes none of the wall it lies on, so whatever is put up later goes over it. Returns where it runs: nowhere, and draws none,
 * if that is less than `least` metres in all.
 */
export const layStain = (
    site: WallSite,
    material: MaterialKey,
    marks: readonly StainMark[],
    level: number,
    least = 0,
): readonly StainRun[] => {
    const { context, walls } = site;
    const seen = marks.map(([over, cover]): Vec2 => [level + over, cover]);
    const span: Vec2 = [seen[0][0], seen[seen.length - 1][0]];
    if (span[0] < 0) return [];

    const bare: WallFaces = { ...walls, isFree: walls.isBare };
    const stretches = new Map(
        walls.faces.map((face) => {
            const free = freeStretches(bare, face, span, 0.4);
            const onIntoCorners = free.map(
                ([from, to]): Vec2 => [from < intoCorner ? 0 : from, to > face.width - intoCorner ? face.width : to],
            );
            return [face, onIntoCorners] as const;
        }),
    );
    const runs = [...stretches].flatMap(([face, free]) => free.map((along): StainRun => ({ face, along })));
    if (runs.reduce((sum, { along: [from, to] }) => sum + to - from, 0) < least) return [];

    const profile: Profile = {
        points: seen.map(([height]) => ({ out: stainOut, height, normal: [1, 0], length: height - span[0] })),
        corner: { out: 0, height: middleOfSpan(span) },
        covers: seen.map(([, cover]) => cover),
    };
    context.wallBands.push({ material, profile, blocked: blockedBeside(site, stretches) });
    for (const run of runs) if (!run.face.side) drawStain(site, material, run, seen);
    return runs;
};

/** A ribbon of flat paint `width` wide along `path`, a line on the face. */
const drawRibbon = ({ context }: WallSite, paint: WallPaint, path: readonly Vec2[], width: number): void => {
    const v = paintRow(paint);
    const edge = (index: number, sign: number): Vec3 => {
        const [before, after] = [path[Math.max(0, index - 1)], path[Math.min(path.length - 1, index + 1)]];
        const [dx, dy] = [after[0] - before[0], after[1] - before[1]];
        const length = Math.hypot(dx, dy) || 1;
        const [x, y] = path[index];
        return [x - (dy / length) * sign * (width / 2), y + (dx / length) * sign * (width / 2), skin];
    };
    for (let index = 0; index + 1 < path.length; index++)
        context.mesh.quad(
            'wallPaint',
            [edge(index, -1), edge(index + 1, -1), edge(index + 1, 1), edge(index, 1)],
            facing,
            [
                [0.5, v],
                [0.5, v],
                [0.5, v],
                [0.5, v],
            ],
        );
};

const drawHead = ({ context }: WallSite, paint: WallPaint, [x, y]: Vec2, half: number, sense: 1 | -1): void => {
    const v = paintRow(paint);
    context.mesh.triangle(
        'wallPaint',
        [
            [x, y - half, skin],
            [x + sense * half * 1.3, y, skin],
            [x, y + half, skin],
        ],
        facing,
        [
            [0.5, v],
            [0.5, v],
            [0.5, v],
        ],
    );
};

/** How many flat pieces a stripe's bend is drawn in. */
const bendPieces = 10;

/** The longest stretch of any wall bare between the heights `y`, clear of its rounded ends. */
const longestStretch = ({ walls }: WallSite, y: Vec2, least: number): { face: WallFace; along: Vec2 } | undefined =>
    walls.faces
        .flatMap((face) =>
            freeStretches(walls, face, y, least).map(([from, to]) => ({
                face,
                along: [Math.max(from, face.straight[0]) + 0.1, Math.min(to, face.straight[1]) - 0.1] as Vec2,
            })),
        )
        .filter(({ along: [from, to] }) => to - from >= least)
        .sort((a, b) => b.along[1] - b.along[0] - (a.along[1] - a.along[0]))[0];

/**
 * The line a stripe runs, `long` metres from `from` at height `y`, and where it bends at its far end, up
 * through a quarter circle of `radius` to `top`.
 */
const stripePath = (from: number, long: number, y: number, bend?: { radius: number; top: number }): Vec2[] => {
    if (!bend)
        return [
            [from, y],
            [long, y],
        ];

    const { radius, top } = bend;
    const arc = Array.from({ length: bendPieces + 1 }, (_, step): Vec2 => {
        const angle = (Math.PI / 2) * (step / bendPieces);
        return [long - radius + Math.sin(angle) * radius, y + radius - Math.cos(angle) * radius];
    });
    return [[from, y], ...arc, [long, top]];
};

/**
 * Broad stripes side by side along the longest bare stretch of a wall, as schools and stations painted them
 * in the 1970s: at one end they sweep up through a quarter circle to the ceiling, where the wall is bare
 * above. Now and then the other end is an arrow's head, where the way on runs along the wall that way.
 */
export const paintStripes = (
    site: WallSite,
    paints: readonly WallPaint[],
    { bottom, width }: { bottom: number; width: number },
): boolean => {
    const { walls, random } = site;
    const total = paints.length * width;
    const found = longestStretch(site, [bottom, bottom + total], 2.4);
    if (!found) return false;

    const { face, along } = found;
    const long = along[1] - along[0];
    // The stripes set off from `start` and run `sense` along the wall, right or left.
    const sense = random.chance(0.5) ? 1 : -1;
    const start = sense > 0 ? along[0] : along[1];
    const span = (from: number, to: number): Vec2 =>
        sense > 0 ? [start + from, start + to] : [start - to, start - from];
    const rise: Vec2 = [bottom + total, face.top - 0.1];
    const column = span(long - total, long);
    const bends = random.chance(0.7) && rise[1] - rise[0] > 0.8 && walls.isFree(face, column, rise);

    const half = total * 0.85;
    const head = half * 1.3;
    const middle = bottom + total / 2;
    const headed = random.chance(0.4) && walls.isFree(face, span(0, head), [middle - half, middle + half]);
    onFace(site, face, [start, 0], () => {
        const pointed = headed && walls.wayOn(face, start + sense) === -sense;
        paints.forEach((paint, index) => {
            const offset = (index + 0.5) * width;
            // The lowest stripe takes the outside of the bend, where it ends nearest the corner.
            const bend = bends ? { radius: 0.25 + total - offset, top: rise[1] } : undefined;
            const path = stripePath(pointed ? head : 0, long - (bend ? offset : 0), bottom + offset, bend);
            drawRibbon(
                site,
                paint,
                path.map(([x, y]): Vec2 => [x * sense, y]),
                width,
            );
        });
        if (pointed) drawHead(site, paints[0], [sense * head, middle], half, sense > 0 ? -1 : 1);
    });
    walls.take(face, along, [bottom - total * 0.4, bottom + total * 1.4]);
    if (bends) walls.take(face, column, rise);
    return true;
};

/** Paper put up on a wall: how big, and how it is held there. */
export type Papering = {
    material: MaterialKey;
    cells: readonly SheetCell[];
    size: Vec2;
    /** How the sheets hang: evenly in a `row`, in a `frame` each, or `pasted` edge over edge, two rows deep. */
    hung: 'row' | 'framed' | 'pasted';
    count: Vec2;
    bottom: Vec2;
    frame?: MaterialKey;
};

const rowsOf = ({ hung }: Papering): number => (hung === 'pasted' ? 2 : 1);

/** From the middle of one sheet to the next. */
const pitchOf = ({ hung }: Papering, width: number): number =>
    hung === 'pasted' ? width * 0.97 : width + (hung === 'framed' ? 0.3 : 0.08);

/** Hangs a run of sheets, `count` along, on the spot taken for it. */
const drawPapers = (site: WallSite, papering: Papering, spot: WallSpot, count: number, [width, height]: Vec2): void => {
    const { context, random } = site;
    const { material, cells, hung, frame = 'metalDark' } = papering;
    const same = hung !== 'framed' && random.chance(0.35) ? random.pick(cells) : undefined;
    const order = random.shuffle([...cells]);
    const pitch = pitchOf(papering, width);
    for (let index = 0; index < count * rowsOf(papering); index++) {
        // Now and then a pasted sheet has come away.
        if (hung === 'pasted' && random.chance(0.12)) continue;

        const [column, row] = [index % count, Math.floor(index / count)];
        const at: Vec2 = [(column - (count - 1) / 2) * pitch, row * height * 0.98];
        // Each sheet lies a hair over the last, as pasted paper does.
        const out = skin + (column % 3) * 0.002 + row * 0.006;
        const askew = random.range(-1, 1) * { row: 0.012, framed: 0, pasted: 0.03 }[hung];
        onSpot(site, spot, () => {
            sheetPiece(context, material, same ?? order[index % order.length], [width, height], { askew, at, out });
            if (hung === 'framed')
                context.mesh.withFrame(
                    { position: [at[0], 0], turns: 0 },
                    () => framed(context, frame, width + 0.05, height + 0.05, 0.025, 0.025),
                    -0.025,
                );
        });
    }
};

/** Posters or notices side by side on one wall, as many of them as there is room for. */
export const putUpPapers = (site: WallSite, papering: Papering): boolean => {
    const { walls, random } = site;
    const scale = random.range(0.9, 1.1);
    const [width, height]: Vec2 = [papering.size[0] * scale, papering.size[1] * scale];
    for (let count = random.integer(...papering.count); count > 0; count--) {
        const size: Vec2 = [pitchOf(papering, width) * (count - 1) + width, height * rowsOf(papering)];
        const spot = takeSpot(walls, random, size, papering.bottom);
        if (!spot) continue;

        drawPapers(site, papering, spot, count, [width, height]);
        return true;
    }
    return false;
};

/** One picture cut from a sheet straight onto the wall: a sprayed name, an old fresco, a hand in ochre. */
export const markWall = (
    site: WallSite,
    material: MaterialKey,
    cell: SheetCell,
    { size, bottom, askew = 0 }: { size: Vec2; bottom: Vec2; askew?: number },
): boolean => {
    const spot = takeSpot(site.walls, site.random, size, bottom);
    if (!spot) return false;

    onSpot(site, spot, () =>
        sheetPiece(site.context, material, cell, size, { askew: site.random.range(-askew, askew) }),
    );
    return true;
};

/**
 * A framed painting at eye height, `width` wide or as much narrower as the bare wall makes it: between the
 * panels of a palace's walls it is a small one. Returns where it hangs, if it found room.
 */
export const hangPicture = (site: WallSite, subject: PaintingSubject, width: number): Vec2 | undefined => {
    const { context, walls, random } = site;
    const frame = defaultPaintingFrame(subject);
    // Over the panelling, where a wall has some to waist height.
    const { wainscotHeight } = context.info.zone;
    const dado = wainscotHeight < 1.3 ? wainscotHeight + 0.12 : 0;
    for (const wide of [width, width * 0.75, width * 0.55]) {
        const trim = paintingFrameTrim(frame, wide);
        const tall = wide / paintingAspect[subject];
        const lowest = Math.max(0.6, dado, 1.6 - tall / 2);
        const spot = takeSpot(walls, random, [wide + trim * 2, tall + trim * 2], [lowest - trim, lowest - trim + 0.1]);
        if (!spot) continue;

        onSpot(site, spot, () => drawPainting(context.mesh, subject, wide, trim, frame));
        return placementOn(spot.face, spot.x).position;
    }
    return undefined;
};

/** A mural twice as wide as tall in a border of its own, as large as the wall has room for. */
export const layMural = (site: WallSite, material: MaterialKey, border: MaterialKey): boolean => {
    for (const width of [5, 4, 3.2, 2.4]) {
        const spot = takeSpot(site.walls, site.random, [width + 0.12, width / 2 + 0.12], [0.75, 1.15]);
        if (!spot) continue;

        onSpot(site, spot, () => {
            const whole = { u: [0, 1], v: [0, 1] } satisfies SheetCell;
            sheetPiece(site.context, material, whole, [width, width / 2], { at: [0, 0.06], out: 0.01 });
            framed(site.context, border, width + 0.12, width / 2 + 0.12, 0.02, 0.06);
        });
        return true;
    }
    return false;
};

/** The lights in a room past which a window onto another adds no light of its own. */
const litEnough = 14;

/**
 * A window of glass nobody sees clearly through, onto the light of another kind of room. It runs along the
 * wall in panes, framed as the place frames things.
 */
export const openWindow = (
    site: WallSite,
    room: GlassRoom,
    { frame, bottom, glow }: { frame: MaterialKey; bottom: Vec2; glow: number },
): boolean => {
    const { context, walls, random } = site;
    const cell = glassRoomCells[glassRooms.indexOf(room)];
    for (const width of [random.range(1.8, 2.8), 1.5, 1.1]) {
        const height = width / 2;
        const bar = 0.06;
        const spot = takeSpot(walls, random, [width + bar * 2, height + bar * 2], bottom);
        if (!spot) continue;

        onSpot(site, spot, () => {
            const { mesh } = context;
            sheetPiece(context, 'glassRooms', cell, [width, height], { at: [0, bar], out: 0.012 });
            framed(context, frame, width + bar * 2, height + bar * 2, 0.055, bar);
            const panes = Math.max(2, Math.round(width / 0.7));
            for (let pane = 1; pane < panes; pane++) {
                const x = (pane / panes - 0.5) * width;
                mesh.box(frame, [x - 0.014, bar, 0.01], [x + 0.014, height + bar, 0.04]);
            }
            mesh.box(frame, [-width / 2 - bar, 0, 0.055], [width / 2 + bar, 0.025, 0.1]);
            if (context.lights.length < litEnough)
                context.addLight([0, height / 2, 0.5], {
                    color: glow,
                    candela: 3,
                    behavior: steadyLight,
                    fill: true,
                });
        });
        return true;
    }
    return false;
};

/** How an arrow is put on a wall: painted straight on it, or cut into a plate screwed to it. */
export type ArrowLook = { paint: WallPaint; plate?: MaterialKey; size: number };

/**
 * An arrow at eye height that points the way on to the exit. It goes only on a wall that runs along that
 * way, so whoever follows it is led right; a room whose way on is not known takes none.
 */
export const pointTheWay = (site: WallSite, { paint, plate, size }: ArrowLook): boolean => {
    const { context, walls, random } = site;
    const [width, height] = [size * 1.6, size * 0.8];
    const spot = takeSpot(walls, random, [width, height], [1.4, 1.75], ({ face, x }) => !!walls.wayOn(face, x));
    const sense = spot && walls.wayOn(spot.face, spot.x);
    if (!spot || !sense) return false;

    onSpot(site, spot, () => {
        if (plate) context.mesh.box(plate, [-width / 2, 0, 0], [width / 2, height, 0.005]);
        const [y, half] = [height / 2, height * 0.34];
        drawRibbon(
            site,
            paint,
            [
                [-sense * width * 0.4, y],
                [sense * width * 0.12, y],
            ],
            height * 0.24,
        );
        drawHead(site, paint, [sense * width * 0.12, y], half, sense);
    });
    return true;
};
