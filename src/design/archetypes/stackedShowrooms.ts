import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addBed } from '../../construction/props/grandProps';
import { addLampStand, addPriceTag } from '../../construction/props/storeProps';
import { edgeOpeningTop } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { randomTurns } from './recipes';
import { claimClear } from './schoolKit';

const walls = ['roomSetSage', 'roomSetClay', 'roomSetNavy', 'roomSetMustard', 'showroomWall'] as const;
const cloths = ['fabric', 'fabricDark', 'velvet', 'linen', 'paintBlue', 'paintRed'] as const;
const cell = { width: 3.6, height: 2.75, depth: 2.1 };

/** Draws in one room of the stack: `along` it from its middle, up from its floor, and out from its back wall. */
type Piece = (material: MaterialKey, along: Vec2, heights: Vec2, out: Vec2) => void;

/** What one room of the stack is furnished as, in a few plain solids: it is only ever seen from across the hall. */
const furnishings: Record<'sofa' | 'bed' | 'table' | 'study' | 'bare', (piece: Piece, cloth: MaterialKey) => void> = {
    sofa: (piece, cloth) => {
        piece(cloth, [-1, 0.6], [0.1, 0.45], [0.1, 0.95]);
        piece(cloth, [-1, 0.6], [0.45, 0.85], [0.1, 0.32]);
        for (const end of [-1.14, 0.6]) piece(cloth, [end, end + 0.14], [0.1, 0.62], [0.1, 0.95]);
        piece('teak', [-0.7, 0.3], [0.32, 0.38], [1.25, 1.75]);
        piece('gold', [-0.75, 0.35], [1.25, 1.95], [0, 0.04]);
        piece('linen', [-0.68, 0.28], [1.32, 1.88], [0.04, 0.045]);
    },
    bed: (piece, cloth) => {
        piece('woodPanel', [-0.95, 0.75], [0, 1.1], [0.02, 0.1]);
        piece('linen', [-0.9, 0.7], [0.15, 0.5], [0.1, 1.95]);
        piece(cloth, [-0.93, 0.73], [0.3, 0.54], [0.7, 1.97]);
        for (const pillow of [-0.8, 0]) piece('linen', [pillow, pillow + 0.6], [0.5, 0.62], [0.15, 0.55]);
        piece('teak', [0.95, 1.35], [0, 0.5], [0.05, 0.45]);
    },
    table: (piece, cloth) => {
        piece('teak', [-0.8, 0.6], [0.7, 0.76], [0.6, 1.5]);
        piece('teak', [-0.2, 0], [0, 0.7], [0.95, 1.15]);
        for (const [x, z] of [
            [-0.6, 0.15],
            [0.1, 0.15],
            [-0.6, 1.55],
            [0.1, 1.55],
        ])
            piece(cloth, [x, x + 0.42], [0.4, 0.46], [z, z + 0.4]);
        for (const x of [-0.6, 0.1]) piece(cloth, [x, x + 0.42], [0.46, 0.95], [0.12, 0.16]);
    },
    study: (piece, cloth) => {
        piece('woodPanel', [-1.3, 0], [0, 2.1], [0, 0.3]);
        for (const shelf of [0.35, 0.8, 1.25, 1.7]) {
            piece(cloth, [-1.22, -0.75], [shelf, shelf + 0.28], [0.3, 0.315]);
            piece('cardboard', [-0.7, -0.1], [shelf, shelf + 0.24], [0.3, 0.315]);
        }
        piece('teak', [0.3, 1.3], [0.7, 0.76], [0.1, 0.75]);
        piece(cloth, [0.6, 1.05], [0.4, 0.95], [1, 1.45]);
    },
    bare: (piece) => {
        piece('cardboard', [-0.9, -0.3], [0, 0.5], [0.3, 0.8]);
        piece('cardboard', [-0.8, -0.35], [0.5, 0.85], [0.35, 0.75]);
    },
};

/** One room of the stack, open to the hall like a room of a doll's house: its own paint, its own furniture, a lamp on. */
const openRoom = (context: ChunkContext, side: Side, middle: number, floor: number): void => {
    const { mesh, random } = context;
    const piece: Piece = (material, along, heights, out) =>
        mesh.box(
            material,
            wallFacePoint(side, middle + along[0], floor + heights[0], out[0]),
            wallFacePoint(side, middle + along[1], floor + heights[1], out[1]),
            out[0] < 0.01 ? [side] : [],
        );
    const half = cell.width / 2;
    const paint = random.pick(walls);
    const top = cell.height - 0.12;
    mesh.box(paint, wallFacePoint(side, middle - half, floor), wallFacePoint(side, middle + half, floor + top, 0.01), [
        side,
    ]);
    for (const end of [-half, half - 0.06]) piece(paint, [end, end + 0.06], [0, top], [0, cell.depth]);
    piece('teak', [-half, half], [-0.12, 0], [0, cell.depth]);
    const kind = random.weighted({ sofa: 3, bed: 3, table: 2.4, study: 2, bare: 0.7 });
    furnishings[kind](piece, random.pick(cloths));
    if (kind === 'bare') return;

    // The lamp: a stand and a lit shade, now and then the one that has gone out.
    const lamp = 1.38;
    const lit = random.chance(0.85);
    piece('brass', [lamp - 0.015, lamp + 0.015], [0, 1.4], [0.5, 0.53]);
    piece(lit ? 'lampWindow' : 'linen', [lamp - 0.17, lamp + 0.17], [1.4, 1.72], [0.34, 0.68]);
};

/**
 * The showrooms stacked like a doll's house: three storeys of furnished rooms open to one tall hall on all four
 * sides, every lamp on, no stairs to any of them, and one bed with its price standing alone on the floor below.
 */
const stackedShowrooms: Archetype = {
    zone: 'furnitureStore',
    label: 'Stacked showrooms',
    weight: 2,
    takesStairs: false,
    build: (context) => {
        const { size, mesh, random } = context;
        const storeys = 3;
        const first = Math.max(3.3, ...sides.map((side) => edgeOpeningTop(context, side) + 0.45));
        context.raiseCeiling(first + storeys * cell.height + 0.4);
        const inner = size - 2 * (cell.depth + 0.15);
        const count = Math.floor(inner / cell.width);
        for (const side of sides) {
            for (let storey = 0; storey < storeys; storey++) {
                const floor = first + storey * cell.height;
                for (let room = 0; room < count; room++)
                    openRoom(context, side, size / 2 + (room - (count - 1) / 2) * cell.width, floor);
            }
            // The corners between the stacks, closed from floor to top.
            const reach = (size - count * cell.width) / 2;
            for (const [from, to] of [
                [0.1, reach],
                [size - reach, size - 0.1],
            ])
                mesh.box(
                    'showroomWall',
                    wallFacePoint(side, from, first - 0.12, 0),
                    wallFacePoint(side, to, first + storeys * cell.height, cell.depth),
                    [side],
                );
        }
        const centre: Vec2 = [size / 2, size / 2];
        for (const height of [first + 1.5, first + 5.5])
            context.addLight([centre[0], height, centre[1]], {
                color: 0xffd7a0,
                candela: 22,
                behavior: steadyLight,
                fill: true,
            });
        if (!claimClear(context, rectAround(centre, 1.3), 0.1)) return;

        const turns = randomTurns(random);
        addBed(context, { position: centre, turns });
        context.addDownlight([centre[0], context.ceilingHeight - 0.1, centre[1]], 2.4, 0, {
            color: 0xffe2b8,
            candela: 60,
            behavior: steadyLight,
        });
        for (const [x, z] of [
            [-1.9, 1.5],
            [1.9, -1.5],
        ]) {
            const position: Vec2 = [centre[0] + x, centre[1] + z];
            if (claimClear(context, rectAround(position, 0.35), 0.1))
                addLampStand(context, { position, turns: randomTurns(random) });
        }
        const tag: Vec2 = [centre[0] + 1.7, centre[1] + 1.7];
        if (claimClear(context, rectAround(tag, 0.3), 0.1)) addPriceTag(context, { position: tag, turns });
    },
};

export const stackedShowroomArchetypes = { stackedShowrooms } satisfies Record<string, Archetype>;
