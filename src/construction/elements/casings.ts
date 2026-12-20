import { type OpeningStyle, openingsOf } from '../../design/openingLooks';
import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFacePoint } from '../edgeFrame';

/**
 * A doorway in an edge wall, on this chunk's side of it: from `span[0]` to `span[1]` along the wall, from
 * the floor at `level` to its head at `height`, in a wall whose top is at `top`.
 */
export type CasedDoorway = { side: Side; span: Vec2; level: number; height: number; top: number };

/**
 * One piece of a casing in the wall's frame: `along` it, over `vertical`, and `depth` from inside this
 * chunk's half of the wall (negative) out into the room (positive), its edges rounded by `rounding`.
 */
type Piece = (material: MaterialKey, along: Vec2, vertical: Vec2, depth: Vec2, rounding?: number) => void;

const pieceOn =
    (context: ChunkContext, side: Side): Piece =>
    (material, along, vertical, depth, rounding = 0) => {
        if (vertical[1] - vertical[0] < 0.005) return;

        const min = wallFacePoint(side, along[0], vertical[0], depth[0]);
        const max = wallFacePoint(side, along[1], vertical[1], depth[1]);
        if (rounding > 0) context.mesh.roundedBox(material, min, max, rounding);
        else context.mesh.box(material, min, max);
    };

/** A hair into the opening, so a lining's faces never share a plane with the wall's reveal and flicker. */
const proud = 0.002;

/** A lining over both jambs and the head of the opening, through this chunk's half of the wall. */
const lining = (piece: Piece, material: MaterialKey, { span: [start, end], level, height }: CasedDoorway) => {
    const width = 0.07;
    const depth: Vec2 = [-worldConfig.wallHalfThickness, 0.012];
    piece(material, [start - width, start + proud], [level, height + width], depth);
    piece(material, [end - proud, end + width], [level, height + width], depth);
    piece(material, [start - width, end + width], [height - proud, height + width], depth);
};

/** Two jambs and a head on the wall face, `width` wide and standing `depth` proud of it. */
const surround = (
    piece: Piece,
    material: MaterialKey,
    { span: [start, end], level, height }: CasedDoorway,
    [width, depth]: Vec2,
    rounding = 0,
) => {
    piece(material, [start - width, start - 0.02], [level, height + width], [0, depth], rounding);
    piece(material, [end + 0.02, end + width], [level, height + width], [0, depth], rounding);
    piece(material, [start - width, end + width], [height + 0.02, height + width], [0, depth], rounding);
};

/** A board or block over the doorway running `overhang` past it each side, `rise` tall, clear of the wall's top. */
const lintel = (piece: Piece, material: MaterialKey, doorway: CasedDoorway, [overhang, rise, depth]: number[]) => {
    const { span, height, top } = doorway;
    piece(
        material,
        [span[0] - overhang, span[1] + overhang],
        [height, Math.min(height + rise, top - 0.02)],
        [0, depth],
    );
};

const casings = {
    architrave: (piece, material, doorway) => {
        const { span, level, height } = doorway;
        const [start, end] = span;
        lining(piece, material, doorway);
        for (const [a, b] of [
            [start - 0.16, start - 0.02],
            [end + 0.02, end + 0.16],
        ] as Vec2[]) {
            piece(material, [a, b], [level + 0.2, height + 0.14], [0, 0.04], 0.012);
            piece(material, [a - 0.01, b + 0.01], [level, level + 0.22], [0, 0.055], 0.01);
        }
        piece(material, [start - 0.16, end + 0.16], [height + 0.02, height + 0.16], [0, 0.04], 0.012);
        piece(material, [start - 0.2, end + 0.2], [height + 0.16, height + 0.2], [0, 0.065], 0.01);
    },
    steel: (piece, material, doorway) => {
        lining(piece, material, doorway);
        surround(piece, material, doorway, [0.05, 0.015]);
    },
    reveal: () => {},
    lintel: (piece, material, doorway) => lintel(piece, material, doorway, [0.45, 0.38, 0.09]),
    stone: (piece, material, doorway) => {
        lining(piece, material, doorway);
        surround(piece, material, doorway, [0.24, 0.045]);
        lintel(piece, material, doorway, [0.32, 0.3, 0.09]);
    },
    tiled: (piece, material, doorway) => {
        lining(piece, material, doorway);
        surround(piece, material, doorway, [0.13, 0.03], 0.024);
    },
    timber: (piece, material, doorway) => {
        lining(piece, material, doorway);
        surround(piece, material, doorway, [0.11, 0.025]);
        lintel(piece, material, doorway, [0.22, 0.15, 0.04]);
    },
    seam: (piece, material, doorway) => {
        const {
            span: [start, end],
            level,
            height,
            top,
        } = doorway;
        const inset: Vec2 = [-0.09, -0.05];
        piece('lightSeam', [start - proud, start + 0.012], [level + 0.04, height], inset);
        piece('lightSeam', [end - 0.012, end + proud], [level + 0.04, height], inset);
        piece('lightSeam', [start, end], [height - 0.012, height + proud], inset);
        const line = Math.min(height + 0.32, top - 0.05);
        piece('lightSeam', [start - 0.5, end + 0.5], [line, line + 0.025], [0, 0.012]);
        piece(material, [start - 0.6, end + 0.6], [line - 0.04, line], [0, 0.05]);
    },
} as const satisfies Record<OpeningStyle, (piece: Piece, material: MaterialKey, doorway: CasedDoorway) => void>;

/**
 * The casing of a door in the edge wall at `side`, in its zone's idiom (`design/openingLooks.ts`): moulded in
 * the grand halls, pressed steel in the city, bare under a cast lintel in the concrete halls.
 */
export const addDoorCasing = (context: ChunkContext, doorway: CasedDoorway): void => {
    const look = openingsOf(context.info.record.zone);
    casings[look.style](pieceOn(context, doorway.side), look.casing, doorway);
};

/** How far the casing of `doorway` reaches past its jambs (`reach`) and above its head (`rise`), in metres. */
export const casingExtent = (context: ChunkContext, doorway: CasedDoorway): { reach: number; rise: number } => {
    const look = openingsOf(context.info.record.zone);
    const [start, end] = doorway.span;
    let [reach, rise] = [0, 0];
    casings[look.style](
        (_, along, vertical) => {
            reach = Math.max(reach, start - along[0], along[1] - end);
            rise = Math.max(rise, vertical[1] - doorway.height);
        },
        look.casing,
        doorway,
    );
    return { reach, rise };
};
