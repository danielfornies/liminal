import type { MaterialKey } from '../../materials/materialCatalog';
import type { SheetCell } from '../../materials/wallSheets';
import { lerp } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/**
 * What one kind of hanging is: how big it comes, how high it hangs and how it is drawn. A hanging is drawn
 * facing +z with the middle of its foot at the origin, on the wall's face, `width` across x and `height` up y.
 */
export type DecorSpec = {
    width: Vec2;
    /** How tall it comes, or `'width'` for a round thing as tall as it is wide. */
    height: Vec2 | 'width';
    /** How high its foot hangs above the floor, from the lowest to the highest. */
    foot: Vec2;
    /** Screwed to the wall, so it never hangs askew: a fuse box, a sign, an alarm. */
    fixed?: true;
    /** Flat and framed, so it may as well stand on the floor leaning against the wall. */
    leans?: true;
    draw: (context: ChunkContext, random: SeededRandom, width: number, height: number) => void;
};

export const woods: readonly MaterialKey[] = [
    'woodPanel',
    'teak',
    'birch',
    'mahogany',
    'walnut',
    'pineWood',
    'ebony',
    'oakBleached',
];
export const metals: readonly MaterialKey[] = ['brass', 'chrome', 'metalDark', 'bronzeBright', 'pewter'];
export const paperWhites: readonly MaterialKey[] = ['plasticWhite', 'parchment', 'plasticBeige'];

/** What a photograph or a small print shows: a painting's picture, shrunk. */
export const pictures: readonly MaterialKey[] = [
    'paintingPortrait',
    'paintingShore',
    'paintingHouse',
    'paintingHorse',
    'paintingWindow',
    'paintingMoon',
    'paintingPool',
    'paintingCrowd',
    'paintingStairs',
];

/** A flat frame of `border` round a field, lying on z = 0 and standing `depth` off the wall. */
export const framed = (
    context: ChunkContext,
    frame: MaterialKey,
    width: number,
    height: number,
    depth = 0.03,
    border = 0.04,
): void => {
    const half = width / 2;
    context.mesh.box(frame, [-half, 0, 0], [-half + border, height, depth]);
    context.mesh.box(frame, [half - border, 0, 0], [half, height, depth]);
    context.mesh.box(frame, [-half + border, 0, 0], [half - border, border, depth]);
    context.mesh.box(frame, [-half + border, height - border, 0], [half - border, height, depth]);
    context.withDetail(
        'frameBeads',
        () => {
            // A thin bead round the inner edge, standing a little off the field.
            const { mesh } = context;
            const bead = Math.min(0.012, border * 0.35);
            const lip = depth * 0.8 + 0.004;
            const [left, right] = [-half + border, half - border];
            mesh.box(frame, [left - bead, border - bead, 0], [right + bead, border, lip]);
            mesh.box(frame, [left - bead, height - border, 0], [right + bead, height - border + bead, lip]);
            mesh.box(frame, [left - bead, border, 0], [left, height - border, lip]);
            mesh.box(frame, [right, border, 0], [right + bead, height - border, lip]);
        },
        true,
    );
};

/** A field laid inside a frame, a hair proud of the wall. */
export const field = (
    context: ChunkContext,
    material: MaterialKey,
    width: number,
    height: number,
    border = 0.04,
    depth = 0.012,
): void => context.mesh.box(material, [-width / 2 + border, border, 0], [width / 2 - border, height - border, depth]);

/** A picture stretched once across a rectangle facing +z, from `corner` to `opposite`. */
export const picture = (context: ChunkContext, material: MaterialKey, corner: Vec3, opposite: Vec2): void =>
    context.mesh.quad(
        material,
        [
            corner,
            [opposite[0], corner[1], corner[2]],
            [opposite[0], opposite[1], corner[2]],
            [corner[0], opposite[1], corner[2]],
        ],
        [0, 0, 1],
        [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
        ],
    );

/**
 * A flat shape facing +z, `outline` in `[x, y]` drawn round it, standing from `depths[0]` to `depths[1]` off the
 * wall: an arch, a shield, a banjo's body.
 */
export const plate = (context: ChunkContext, material: MaterialKey, outline: readonly Vec2[], depths: Vec2): void => {
    // Rounded to the millimetre, so outlines drawn at random sizes share their cached shapes more often.
    const rounded = outline.map(([x, y]): Vec2 => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]);
    context.mesh.withFrame({ position: [0, 0], turns: 1 }, () =>
        context.mesh.extrudeSide(material, rounded, [-depths[1], -depths[0]]),
    );
};

/** Points along an elliptical arc round `center`, from angle `from` to `to` (radians, from +x towards +y). */
export const arc = (center: Vec2, radii: Vec2, from: number, to: number, count: number): Vec2[] =>
    Array.from({ length: count + 1 }, (_, index) => {
        const angle = from + ((to - from) * index) / count;
        return [center[0] + Math.cos(angle) * radii[0], center[1] + Math.sin(angle) * radii[1]];
    });

/** A round face standing out of the wall, from `depths[0]` to `depths[1]`: a dial, a disc, a plate. */
export const disc = (
    context: ChunkContext,
    material: MaterialKey,
    [x, y]: Vec2,
    radius: number,
    depths: Vec2,
    segments = 16,
): void => context.mesh.tube(material, [x, y, depths[0]], [x, y, depths[1]], radius, segments, true);

/** A flat oval lying on the wall's face, `radii` across and up, `depth` thick and turned `angle` about +z. */
export const blot = (
    context: ChunkContext,
    material: MaterialKey,
    center: Vec3,
    radii: Vec2,
    depth: number,
    angle = 0,
    segments = 6,
): void =>
    context.mesh.ellipsoid(
        material,
        center,
        [radii[0], radii[1], depth],
        [-Math.sin(angle), Math.cos(angle), 0],
        0,
        segments,
    );

/** Two hands on a dial at `[x, y]`, set to some hour, standing just off its face at `depth`. */
export const hands = (
    context: ChunkContext,
    random: SeededRandom,
    [x, y]: Vec2,
    radius: number,
    depth: number,
): void => {
    const [hour, minute] = [random.range(0, Math.PI * 2), random.range(0, Math.PI * 2)];
    context.mesh.tube(
        'inkBlack',
        [x, y, depth],
        [x + Math.sin(hour) * radius * 0.5, y + Math.cos(hour) * radius * 0.5, depth],
        Math.max(0.003, radius * 0.03),
        4,
    );
    context.mesh.tube(
        'inkBlack',
        [x, y, depth + 0.002],
        [x + Math.sin(minute) * radius * 0.75, y + Math.cos(minute) * radius * 0.75, depth + 0.002],
        Math.max(0.002, radius * 0.02),
        4,
    );
};

/** Lines of writing across a field: dark strokes of uneven length, from `top` down, `spacing` apart. */
export const writing = (
    context: ChunkContext,
    random: SeededRandom,
    ink: MaterialKey,
    span: Vec2,
    rows: Vec2,
    depth: number,
    spacing = 0.035,
): void => {
    for (let y = rows[1]; y > rows[0]; y -= spacing) {
        const end = lerp(span[0], span[1], random.range(0.45, 1));
        context.mesh.box(ink, [span[0], y - spacing * 0.22, depth], [end, y, depth + 0.002]);
    }
};

/** The texture coordinates of a cell of a sheet at its corners, from its lower left round to its upper left. */
export const sheetCorners = ({ u, v }: SheetCell): [Vec2, Vec2, Vec2, Vec2] => [
    [u[0], v[0]],
    [u[1], v[0]],
    [u[1], v[1]],
    [u[0], v[1]],
];

/**
 * A piece cut from a sheet (see `materials/wallSheets.ts`), flat on the wall: its foot at `at`, turned `askew`
 * about its middle and lying `out` from the wall.
 */
export const sheetPiece = (
    { mesh }: ChunkContext,
    material: MaterialKey,
    cell: SheetCell,
    [width, height]: Vec2,
    { askew = 0, at = [0, 0], out = 0.006 }: { askew?: number; at?: Vec2; out?: number } = {},
): void => {
    const [sin, cos] = [Math.sin(askew), Math.cos(askew)];
    const corner = (x: number, y: number): Vec3 => [
        at[0] + x * cos - y * sin,
        at[1] + height / 2 + x * sin + y * cos,
        out,
    ];
    const [w, h] = [width / 2, height / 2];
    mesh.quad(material, [corner(-w, -h), corner(w, -h), corner(w, h), corner(-w, h)], [0, 0, 1], sheetCorners(cell));
};
