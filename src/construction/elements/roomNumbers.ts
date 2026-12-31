import { type HotelStars, numberMannerOf, starsOfFinish } from '../../design/hotelStars';
import { wingCellOf } from '../../design/moods';
import { type DoorPlace, roomNumber } from '../../design/roomNumbers';
import type { MaterialKey } from '../../materials/materialCatalog';
import { directionTo, distanceBetween } from '../../shared/geometry';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { edgeAxis, wallFaceNormal, wallFacePoint } from '../edgeFrame';

/** Points round an ellipse at `centre`, from one angle to another in turns anticlockwise from its right. */
const arc = (centre: Vec2, [across, up]: Vec2, from: number, to: number, pieces = 8): Vec2[] =>
    Array.from({ length: pieces + 1 }, (_, index): Vec2 => {
        const angle = (from + ((to - from) * index) / pieces) * Math.PI * 2;
        return [centre[0] + Math.cos(angle) * across, centre[1] + Math.sin(angle) * up];
    });

/** The numerals as a signwriter's strokes, in a box 0.6 wide and 1 high. */
const glyphs: Readonly<Record<string, readonly (readonly Vec2[])[]>> = {
    0: [arc([0.3, 0.5], [0.25, 0.48], 0, 1, 14)],
    1: [
        [
            [0.12, 0.78],
            [0.33, 0.98],
            [0.33, 0.02],
        ],
        [
            [0.14, 0.02],
            [0.52, 0.02],
        ],
    ],
    2: [[...arc([0.3, 0.72], [0.24, 0.26], 0.45, -0.1, 7), [0.05, 0.03], [0.56, 0.03]]],
    3: [[...arc([0.28, 0.74], [0.23, 0.24], 0.4, -0.25, 6), ...arc([0.28, 0.26], [0.27, 0.24], 0.25, -0.42, 7)]],
    4: [
        [
            [0.42, 0.02],
            [0.42, 0.98],
            [0.03, 0.3],
            [0.58, 0.3],
        ],
    ],
    5: [[[0.52, 0.97], [0.13, 0.97], [0.1, 0.55], ...arc([0.28, 0.32], [0.27, 0.3], 0.3, -0.4, 8)]],
    6: [[...arc([0.42, 0.42], [0.36, 0.56], 0.26, 0.5, 5), ...arc([0.3, 0.3], [0.24, 0.28], 0.5, 1.5, 10)]],
    7: [
        [
            [0.05, 0.97],
            [0.55, 0.97],
            [0.22, 0.02],
        ],
    ],
    8: [arc([0.3, 0.74], [0.2, 0.23], 0, 1, 10), arc([0.3, 0.26], [0.25, 0.25], 0, 1, 10)],
    9: [[...arc([0.18, 0.58], [0.36, 0.56], 0.76, 1, 5), ...arc([0.3, 0.7], [0.24, 0.28], 0, 1, 10)]],
    A: [
        [
            [0.02, 0.02],
            [0.3, 0.98],
            [0.58, 0.02],
        ],
        [
            [0.12, 0.34],
            [0.48, 0.34],
        ],
    ],
};

/** What a number is made of at each number of stars: its plate, the rim round that, and its numerals. */
const plates: Record<HotelStars, { plate: MaterialKey; rim?: MaterialKey; numeral: MaterialKey; tall: number }> = {
    1: { plate: 'hotelPlateBrown', numeral: 'hotelNumberWhite', tall: 0.09 },
    2: { plate: 'hotelPlateBrown', numeral: 'hotelNumberWhite', tall: 0.09 },
    3: { plate: 'brass', numeral: 'inkBlack', tall: 0.09 },
    4: { plate: 'grandEbony', rim: 'brass', numeral: 'hotelPlateIvory', tall: 0.1 },
    5: { plate: 'hotelPlateIvory', rim: 'gold', numeral: 'inkBlack', tall: 0.1 },
};

/** A face to hang a number on: the middle of the plate, the way it looks, and the way its numerals run. */
export type NumberFace = { centre: Vec3; normal: Vec3 };

/** The width of a stroke against a numeral's height, and the room between two numerals. */
const [stroke, spacing] = [0.13, 0.2];

/** Draws `text` on a plate of a hotel of so many `stars`. In the worst of them a numeral has slipped on its pin, or gone. */
const drawNumber = (
    context: ChunkContext,
    { centre, normal }: NumberFace,
    text: string,
    stars: HotelStars,
    random: SeededRandom,
): void => {
    const { mesh } = context;
    const { plate, rim, numeral, tall } = plates[stars];
    const advance = 0.6 + spacing;
    const wide = (text.length * advance - spacing) * tall;
    // Seen from in front, with up as up, the numerals run to the right.
    const right: Vec3 = [normal[2], 0, -normal[0]];
    const tilt = stars === 1 ? random.range(-0.09, 0.09) : 0;
    const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
    const at = (across: number, up: number, out: number): Vec3 => {
        const [x, y] = [across * cos - up * sin, across * sin + up * cos];
        return [centre[0] + right[0] * x + normal[0] * out, centre[1] + y, centre[2] + right[2] * x + normal[2] * out];
    };
    const board = (material: MaterialKey, half: Vec2, depth: number) => {
        const [w, h] = half;
        const front = [at(-w, -h, depth), at(w, -h, depth), at(w, h, depth), at(-w, h, depth)] as const;
        mesh.quad(material, [...front], normal);
        const corners: Vec2[] = [
            [-w, -h],
            [w, -h],
            [w, h],
            [-w, h],
        ];
        corners.forEach(([x, y], index) => {
            const [nx, ny] = corners[(index + 1) % 4];
            const facing: Vec3 = index % 2 ? right : [0, 1, 0];
            const sign = index === 0 || index === 3 ? -1 : 1;
            mesh.quad(
                material,
                [at(x, y, 0), at(nx, ny, 0), at(nx, ny, depth), at(x, y, depth)],
                [facing[0] * sign, facing[1] * sign, facing[2] * sign],
            );
        });
    };
    const half: Vec2 = [wide / 2 + tall * 0.38, tall * 0.82];
    if (rim) board(rim, [half[0] + 0.008, half[1] + 0.008], 0.008);
    board(plate, half, 0.012);
    const slipped = stars === 1 && random.chance(0.4) ? random.integer(0, text.length - 1) : -1;
    const isGone = random.chance(0.35);
    [...text].forEach((character, index) => {
        if (index === slipped && isGone) return;

        const swing = index === slipped ? random.pick([-1, 1]) * random.range(0.35, 0.9) : 0;
        const start = -wide / 2 + index * advance * tall;
        const place = ([x, y]: Vec2): Vec2 => {
            // A slipped numeral hangs from the pin at its head.
            const [dx, dy] = [(x - 0.3) * tall, (y - 0.95) * tall];
            const [c, s] = [Math.cos(swing), Math.sin(swing)];
            return [start + 0.3 * tall + dx * c - dy * s, 0.45 * tall + dx * s + dy * c];
        };
        for (const line of glyphs[character] ?? [])
            for (let piece = 0; piece + 1 < line.length; piece++) {
                const [a, b] = [place(line[piece]), place(line[piece + 1])];
                const length = distanceBetween(a, b);
                if (length < 1e-5) continue;

                const [ux, uy] = directionTo(a, b);
                const thick = (stroke * tall) / 2;
                const [px, py, lap] = [-uy * thick, ux * thick, thick * 0.5];
                mesh.quad(
                    numeral,
                    [
                        at(a[0] - ux * lap + px, a[1] - uy * lap + py, 0.014),
                        at(a[0] - ux * lap - px, a[1] - uy * lap - py, 0.014),
                        at(b[0] + ux * lap - px, b[1] + uy * lap - py, 0.014),
                        at(b[0] + ux * lap + px, b[1] + uy * lap + py, 0.014),
                    ],
                    normal,
                );
            }
    });
};

/** The stars of the hotel a room is in: an ordinary one's where a room like a hotel's stands somewhere else. */
export const starsOf = ({ info }: Pick<ChunkContext, 'info'>): HotelStars =>
    info.record.zone === 'hotel' ? starsOfFinish(info.record.finish) : 3;

/**
 * Hangs the number of the door at `place` on `face`: worked out from where it is (`design/roomNumbers.ts`), in the
 * manner of its wing. Draws nothing from the room's own stream.
 */
export const addRoomNumber = (
    context: ChunkContext,
    face: NumberFace,
    place: Omit<DoorPlace, 'chunk' | 'level'> & { elevation?: number },
): void => {
    const { info, fraying } = context;
    const { worldSeed, coordinates, record } = info;
    const { axis, along, isOdd, elevation = 0 } = place;
    const stars = starsOf(context);
    const { cell } = wingCellOf(worldSeed, coordinates);
    const text = roomNumber(
        { chunk: coordinates, axis, along, isOdd, level: (record.elevation ?? 0) + elevation },
        numberMannerOf(worldSeed, coordinates, fraying, stars),
        hash(worldSeed, 'door numbers', cell.x, cell.z),
    );
    const random = new SeededRandom(
        hash(worldSeed, coordinates.x, coordinates.z, 'room number', axis, along.toFixed(2), text),
    );
    context.mesh.withoutRefinement(() => drawNumber(context, face, text, stars, random));
};

/** Hangs the number of a door on the edge wall at `side`, `along` metres down it and `elevation` up, beside it. */
export const numberEdgeDoor = (
    context: ChunkContext,
    side: Side,
    along: number,
    { elevation = 0, beside = 0.78 }: { elevation?: number; beside?: number } = {},
): void => {
    const at = along + beside;
    if (!context.mountOnWall(side, [at - 0.2, at + 0.2], [elevation + 1.4, elevation + 1.7])) return;

    addRoomNumber(
        context,
        { centre: wallFacePoint(side, at, elevation + 1.55, 0), normal: wallFaceNormal(side) },
        { axis: edgeAxis(side), along, isOdd: side === 'n' || side === 'w', elevation },
    );
};
