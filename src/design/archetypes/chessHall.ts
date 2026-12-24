import type { ChunkContext } from '../../construction/ChunkContext';
import { addChandelier } from '../../construction/props/grandProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { claimClear } from './schoolKit';

type Piece = 'pawn' | 'rook' | 'bishop' | 'knight' | 'queen' | 'king';

/** The foot every piece shares, `reach` metres in radius, its collar moulded. */
const foot = (reach: number): Vec2[] => [
    [reach, 0],
    [reach, 0.16],
    [reach * 0.88, 0.22],
    [reach * 0.92, 0.32],
    [reach * 0.66, 0.46],
];

/** The outline each piece is turned to, from its foot to the top, in metres: a pawn stands a head over a person. */
const outlines: Record<Piece, readonly Vec2[]> = {
    pawn: [
        ...foot(0.62),
        [0.3, 0.9],
        [0.24, 1.35],
        [0.4, 1.42],
        [0.4, 1.5],
        [0.2, 1.56],
        [0.33, 1.72],
        [0.36, 1.9],
        [0.27, 2.12],
        [0, 2.22],
    ],
    rook: [...foot(0.72), [0.44, 1.1], [0.4, 1.8], [0.58, 1.95], [0.58, 2.35], [0.42, 2.35], [0.42, 2.2], [0, 2.2]],
    bishop: [
        ...foot(0.7),
        [0.36, 1.1],
        [0.26, 1.95],
        [0.46, 2.04],
        [0.46, 2.12],
        [0.24, 2.2],
        [0.38, 2.45],
        [0.34, 2.75],
        [0.12, 3.05],
        [0.1, 3.15],
        [0, 3.22],
    ],
    knight: [...foot(0.72), [0.52, 0.72], [0.5, 0.86], [0, 0.86]],
    queen: [
        ...foot(0.78),
        [0.4, 1.2],
        [0.27, 2.45],
        [0.52, 2.56],
        [0.52, 2.64],
        [0.27, 2.74],
        [0.46, 3.3],
        [0.3, 3.34],
        [0.14, 3.46],
        [0.13, 3.56],
        [0, 3.64],
    ],
    king: [
        ...foot(0.8),
        [0.42, 1.2],
        [0.3, 2.6],
        [0.56, 2.72],
        [0.56, 2.82],
        [0.3, 2.92],
        [0.44, 3.5],
        [0.36, 3.58],
        [0, 3.72],
    ],
};

/** A knight's head and neck cut from slabs: arched neck, long muzzle, ears, a mane in steps. */
const horseHead: readonly (readonly [number, Vec2[]])[] = [
    [
        0.2,
        [
            [-0.42, 0.86],
            [0.42, 0.86],
            [0.3, 1.35],
            [0.16, 1.62],
            [0.36, 1.66],
            [0.72, 1.48],
            [0.84, 1.62],
            [0.8, 1.84],
            [0.38, 2.24],
            [0.16, 2.44],
            [0.06, 2.72],
            [-0.06, 2.46],
            [-0.3, 2.2],
            [-0.48, 1.7],
        ],
    ],
    [
        0.11,
        [
            [-0.56, 0.9],
            [-0.3, 0.9],
            [-0.34, 1.7],
            [-0.1, 2.3],
            [-0.02, 2.56],
            [-0.24, 2.46],
            [-0.5, 2.12],
            [-0.64, 1.64],
        ],
    ],
];

/** A chess piece of `stone` standing on its square. */
const chessPiece = (context: ChunkContext, position: Vec2, piece: Piece, stone: MaterialKey, yaw: number): void =>
    context.withFrame({ position, turns: 0, pose: { yaw } }, () => {
        const { mesh } = context;
        mesh.lathe(stone, [0, 0, 0], outlines[piece], 28);
        if (piece === 'knight')
            // The head is drawn lying on the floor plane and stood up on its foot.
            for (const [half, outline] of horseHead)
                mesh.withFrame({ position: [0, 0], turns: 0, pose: { pitch: Math.PI / 2 } }, () =>
                    mesh.prism(
                        stone,
                        outline.map(([along, height]): Vec2 => [along, -height]),
                        [-half, half],
                    ),
                );
        if (piece === 'rook')
            for (let merlon = 0; merlon < 6; merlon++) {
                const angle = (merlon / 6) * Math.PI * 2;
                const [x, z] = [Math.cos(angle) * 0.5, Math.sin(angle) * 0.5];
                mesh.box(stone, [x - 0.1, 2.33, z - 0.1], [x + 0.1, 2.56, z + 0.1], ['bottom']);
            }
        if (piece === 'queen')
            for (let point = 0; point < 9; point++) {
                const angle = (point / 9) * Math.PI * 2;
                mesh.sphere('gold', [Math.cos(angle) * 0.43, 3.36, Math.sin(angle) * 0.43], 0.07, 8);
            }
        if (piece === 'king') {
            mesh.box('gold', [-0.05, 3.7, -0.05], [0.05, 4.2, 0.05]);
            mesh.box('gold', [-0.18, 3.9, -0.05], [0.18, 4, 0.05]);
        }
        mesh.torus('gold', [0, 0.27, 0], outlines[piece][0][0] * 0.9, 0.018);
        context.addCircleCollider([0, 0], outlines[piece][0][0]);
    });

const square = 1.9;
/** The first square's near edge, so that eight squares stand in the middle of the hall. */
const boardFrom = (16 - square * 8) / 2;

/** What each side has left, late in the game. */
const armies: readonly Piece[] = ['king', 'queen', 'rook', 'knight', 'bishop', 'pawn', 'pawn', 'pawn', 'pawn'];

/** Stands what `stone` has left on squares of its own half and a little beyond, facing the other side. */
const standArmy = (context: ChunkContext, stone: 'marbleWhite' | 'marbleBlack', facing: boolean): void => {
    const { random } = context;
    const black = stone === 'marbleBlack';
    for (const piece of armies) {
        if (piece !== 'king' && random.chance(0.2)) continue;

        for (let attempt = 0; attempt < 8; attempt++) {
            const file = random.integer(0, 7);
            const forward = random.integer(0, piece === 'king' ? 1 : 5);
            const rank = black ? 7 - forward : forward;
            const [x, z] = facing ? [file, rank] : [rank, file];
            const position: Vec2 = [boardFrom + (x + 0.5) * square, boardFrom + (z + 0.5) * square];
            if (!claimClear(context, rectAround(position, square / 2 - 0.05), 0)) continue;

            const yaw = (facing ? 0 : Math.PI / 2) + (black ? Math.PI / 2 : -Math.PI / 2);
            chessPiece(context, position, piece, stone, yaw + random.range(-0.12, 0.12));
            break;
        }
    }
};

/**
 * A hall whose floor is a chessboard, a game left standing on it late in its play: kings, queens and horses of white
 * and black marble twice as tall as you and more squares empty than held.
 */
const chessHall: Archetype = {
    zone: 'palace',
    label: 'The unfinished game',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { mesh, random, size } = context;
        const facing = random.chance(0.5);
        for (let file = 0; file < 8; file++)
            for (let rank = 0; rank < 8; rank++) {
                const [x, z] = [boardFrom + file * square, boardFrom + rank * square];
                mesh.level(
                    (file + rank) % 2 ? 'marbleBlack' : 'marbleWhite',
                    { x0: x, z0: z, x1: x + square, z1: z + square },
                    0.004,
                );
            }
        for (const stone of ['marbleWhite', 'marbleBlack'] as const) standArmy(context, stone, facing);
        addChandelier(context, [size / 2, size / 2], context.ceilingHeight - 2.6, 1.1);
        for (const corner of [4, 12])
            context.addDownlight([corner, context.ceilingHeight - 0.1, 16 - corner], 3.4, 0, {
                color: 0xffeccc,
                candela: 70,
                behavior: steadyLight,
            });
    },
};

export const chessHallArchetypes = { chessHall } satisfies Record<string, Archetype>;
