import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addBacklitCeiling, addBacklitPanel } from '../../construction/elements/backlit';
import { addMannerlyColumn, type ColumnManner } from '../../construction/elements/bentShafts';
import { drawCushion } from '../../construction/elements/soft';
import { addPlainChair } from '../../construction/elements/surreal';
import { addZippedWall, padWall } from '../../construction/elements/tailoredWalls';
import type { MeshBatcher } from '../../construction/MeshBatcher';
import { addFigure } from '../../construction/props/figures';
import { addGalleryBench, addGuardChair, addStanchionRope } from '../../construction/props/galleryProps';
import { addStatue, drawPainting, drawPlinth } from '../../construction/props/sculptureProps';
import { edgeOpeningTop } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { type PaintingSubject, paintingAspect } from '../../materials/textures/paintingTexture';
import { rectAround, rectOf } from '../../shared/rect';
import { onCircle } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import { absurdSubjects, surrealSubjects } from '../artworks';
import type { Archetype } from './archetype';
import { benchBeforeWall, dressFloor, solidSpans, undisturbed } from './galleryKit';
import {
    axisFrame,
    axisFrameTowards,
    claimAcrossWays,
    claimFreeSpot,
    claimNearMiddle,
    footprintOf,
    preferredAxis,
    turnsToward,
} from './recipes';

/**
 * The gallery's rooms where the building is the work: one laid on its side, one that is a model of itself, one whose columns
 * have manners, one upholstered to the ceiling and one that has come undone.
 */

/** Everything of an edge wall that is wall: its bare stretches, and what is over its opening, up to `top`. */
const wallPieces = (context: ChunkContext, side: Side, top: number, margin = 0.12): { span: Vec2; heights: Vec2 }[] => {
    const pieces = solidSpans(context, side, margin)
        .filter(([from, to]) => to - from > 0.3)
        .map((span): { span: Vec2; heights: Vec2 } => ({ span, heights: [0, top] }));
    const open = openSpanOf(context.info.edges[side].shape);
    const over = edgeOpeningTop(context, side) + margin;
    if (open && top - over > 0.3)
        pieces.push({
            span: [Math.max(margin, open[0] - margin), Math.min(context.size - margin, open[1] + margin)],
            heights: [over, top],
        });
    return pieces;
};

/** The room that has gone over: the edge wall that is its floor now, and how high its old ceiling is over that. */
type Tipped = { floor: Side; deep: number };

/**
 * Draws `draw` in the room as it stood before it went over: y runs out from the wall that was its floor, x along that wall
 * and z down, from the wall that is the ceiling now to the one that is walked on.
 */
const asItStood = (context: ChunkContext, { floor, deep }: Tipped, draw: () => void): void => {
    const [x, , z] = wallFacePoint(floor, context.size / 2, 0, 0);
    const [nx, , nz] = wallFaceNormal(floor);
    context.withFrame(
        {
            position: [x, z],
            turns: turnsToward([nx, nz]),
            elevation: deep,
            decay: 'whole',
            pose: { pitch: Math.PI / 2 },
        },
        () => context.withoutSeats(draw),
    );
};

/** What hangs on the walls of a room gone over: along each, how high, and how wide. */
const hungIn = [
    { x: -4.6, up: 2.5, wide: 3.1 },
    { x: 0.4, up: 2.2, wide: 2.3 },
    { x: 4.6, up: 2.7, wide: 2.9 },
    { x: -2.6, up: 6.3, wide: 3.4 },
    { x: 3, up: 6.7, wide: 3.2 },
] as const;

/**
 * The room on its side: a gallery that has gone over by a quarter turn with everything in it. The boards run up one wall with
 * the bench, the ropes, a statue and the guard's chair still standing on them, the pictures lie on the floor and look down
 * from overhead, and the laylight is a window.
 */
const roomOnItsSide: Archetype = {
    zone: 'gallery',
    label: 'Room on its side',
    weight: 1.4,
    takesStairs: false,
    keepsSquare: true,
    build: undisturbed((context) => {
        const { random, mesh, size, ceilingHeight } = context;
        const free = (side: Side) =>
            solidSpans(context, side).reduce((sum, [from, to]) => sum + Math.max(0, to - from), 0);
        const floor = random.shuffle([...sides]).sort((a, b) => free(b) - free(a))[0];
        const frame = axisFrameTowards(floor);
        const boards = random.pick(['galleryOak', 'galleryDarkOak', 'grandParquet'] as const);
        const wall = random.pick(['galleryWhite', 'galleryBlue', 'galleryGreen', 'galleryOxblood'] as const);
        context.wallIn(wall);
        dressFloor(context, wall);
        mesh.level(wall, rectOf(0, 0, size, size), ceilingHeight - 0.006, 'down');
        // What was the ceiling, now the wall over the way: its laylight.
        for (const { span, heights } of wallPieces(context, frame.startSide, ceilingHeight - 0.5, 0.7)) {
            const [ax, , az] = wallFacePoint(frame.startSide, span[0], 0, 0.02);
            const [bx, , bz] = wallFacePoint(frame.startSide, span[1], 0, 0.02);
            const flipped = frame.startSide === 'n' || frame.startSide === 'e';
            const [from, to]: [Vec2, Vec2] = flipped
                ? [
                      [bx, bz],
                      [ax, az],
                  ]
                : [
                      [ax, az],
                      [bx, bz],
                  ];
            if (span[1] - span[0] > 0.8)
                addBacklitPanel(context, from, to, [Math.max(0.5, heights[0]), heights[1]], {
                    glass: 'backlitLaylight',
                    strength: 0.75,
                });
        }
        const pieces = wallPieces(context, floor, ceilingHeight, 0.1);
        const mirrored = floor === 'n' || floor === 'w' ? 1 : -1;
        const alongFloor = (x: number) => size / 2 + (floor === 'n' || floor === 's' ? 1 : -1) * mirrored * x;
        const onBoards = (x: number, half: number) =>
            pieces.some(({ span, heights }) => {
                const at = alongFloor(x);
                return heights[0] === 0 && at - half > span[0] && at + half < span[1];
            });
        asItStood(context, { floor, deep: ceilingHeight }, () => {
            for (const { span, heights } of pieces) {
                const [a, b] = span.map((at) => (at - size / 2) * (alongFloor(1) > size / 2 ? 1 : -1));
                mesh.level(
                    boards,
                    rectOf(Math.min(a, b), ceilingHeight - heights[1], Math.max(a, b), ceilingHeight - heights[0]),
                    0.012,
                );
            }
            const subjects = random.shuffle([...absurdSubjects, ...surrealSubjects]);
            const hang = (turns: 0 | 2, z: number, places: readonly (typeof hungIn)[number][], from: number) =>
                places.forEach(({ x, up, wide }, index) => {
                    const subject: PaintingSubject = subjects[(from + index) % subjects.length];
                    const width = Math.min(wide, 3.1 * paintingAspect[subject]);
                    mesh.withFrame({ position: [turns ? -x : x, z], turns }, () =>
                        drawPainting(mesh, subject, width, up - width / paintingAspect[subject] / 2, 'gold'),
                    );
                });
            // On the wall that is walked on now, and on the one overhead.
            hang(2, ceilingHeight - 0.012, hungIn, 0);
            hang(0, 0.008, hungIn, hungIn.length);
            const middle = ceilingHeight * 0.44;
            const stand = (x: number, half: number, draw: () => void) => {
                if (onBoards(x, half)) draw();
            };
            stand(-4.4, 1.3, () => addGalleryBench(context, { position: [-4.4, middle], turns: 0 }, 2.4));
            stand(4.5, 0.7, () => addGuardChair(context, { position: [4.5, middle - 1.3], turns: 0 }));
            stand(0.3, 0.7, () =>
                addStatue(
                    context,
                    { position: [0.3, middle - 0.2], turns: 0 },
                    {
                        pose: random.pick(['standing', 'reaching', 'mourning'] as const),
                        material: random.pick(['marbleStatuary', 'bronze'] as const),
                        plinth: 'marbleBlack',
                        plinthHeight: 0.7,
                    },
                ),
            );
            stand(-4.4, 1.8, () => addStanchionRope(context, [-6, 1.2], [-2.8, 1.2]));
            stand(6.2, 0.4, () => {
                const top = drawPlinth(mesh, 'galleryWhite', 0.24, 1.05, 'plain');
                mesh.ellipsoid('celadon', [6.2, top, middle], [0.01, 0.01, 0.01]);
            });
            for (const x of [-3.6, 3.6]) {
                // The lamps still hang straight down, as they see it.
                const [z, drop] = [ceilingHeight * 0.42, 6.4];
                mesh.tube('metalDark', [x, size - 0.3, z], [x, drop + 0.3, z], 0.012, 5);
                mesh.lathe(
                    'brass',
                    [x, drop, z],
                    [
                        [0.42, 0],
                        [0.4, 0.05],
                        [0.12, 0.28],
                        [0.05, 0.36],
                        [0, 0.36],
                    ],
                    22,
                );
                mesh.sphere('bulbWarm', [x, drop + 0.05, z], 0.1, 12);
                context.addLight([x, drop - 0.35, z], { color: 0xffe2b8, candela: 12, behavior: steadyLight });
            }
        });
    }),
};

/** How many of the model's rooms go into this one, how high its card walls are cut, and how thick the card is. */
const model = { scale: 1 / 12, walls: 4.6, card: 0.28, table: 0.86 };

/** One wall of card, its corrugations showing along the cut at the top, in chunk coordinates. */
const drawCard = (mesh: MeshBatcher, side: Side, { span, heights }: { span: Vec2; heights: Vec2 }): void => {
    const { card, walls } = model;
    const [near, far] = [
        wallFacePoint(side, span[0], heights[0], -0.1),
        wallFacePoint(side, span[1], heights[1], card),
    ];
    mesh.box('galleryWhite', near, far, heights[1] === walls ? ['top'] : []);
    if (heights[1] !== walls) return;

    const cut = (depth: Vec2, top: number, material: MaterialKey) =>
        mesh.box(
            material,
            wallFacePoint(side, span[0], walls - 0.02, depth[0]),
            wallFacePoint(side, span[1], top, depth[1]),
            ['bottom'],
        );
    cut([-0.1, 0.02], walls + 0.012, 'plasticWhite');
    cut([card - 0.05, card], walls + 0.012, 'plasticWhite');
    cut([0.02, card - 0.05], walls, 'cardboard');
};

/** The pencil and the steel rule somebody left lying across the corners of the walls, as big to the model as they are to us. */
const drawLeftTools = (mesh: MeshBatcher): void => {
    const y = model.walls + 0.11;
    const [from, to]: [Vec3, Vec3] = [
        [0.1, y, 4.5],
        [4.7, y, 0.05],
    ];
    const along = (share: number): Vec3 => [
        from[0] + (to[0] - from[0]) * share,
        y,
        from[2] + (to[2] - from[2]) * share,
    ];
    mesh.tube('plasticYellow', along(0.12), along(0.86), 0.1, 6);
    mesh.tube('brass', along(0.07), along(0.12), 0.106, 10);
    mesh.tube('fairRed', along(0), along(0.07), 0.094, 10, true);
    mesh.taperedTube('pineWood', along(0.86), along(0.97), [0.1, 0.028], 8);
    mesh.taperedTube('inkBlack', along(0.97), along(1), [0.028, 0.004], 6);
    mesh.orientedBox('chrome', [13.8, model.walls + 0.025, 13.8], [6, 0.02, 0.6], [0, Math.PI / 4, 0]);
};

/** Where the model stands on its table in the room, and who has come to look at it. */
type ModelRoom = {
    pieces: readonly { side: Side; piece: { span: Vec2; heights: Vec2 } }[];
    at: Vec2;
    visitor?: PropPlacement;
};

/** The table the model lies on. */
const modelTable = (mesh: MeshBatcher, at: Vec2): void => {
    const half = 1.05;
    mesh.withFrame({ position: at, turns: 0 }, () => {
        mesh.box(
            'galleryWhite',
            [-half + 0.12, 0, -half + 0.12],
            [half - 0.12, model.table - 0.05, half - 0.12],
            ['bottom'],
        );
        mesh.box('galleryWhite', [-half, model.table - 0.05, -half], [half, model.table, half]);
    });
};

/**
 * The room again, a twelfth of the size, on the table in its middle: its walls, its ways in, the pencil on the wall, the visitor,
 * and the table with the room on it, `deep` rooms down.
 */
const drawModel = (context: ChunkContext, room: ModelRoom, deep: number): void => {
    const { mesh, size } = context;
    mesh.withFrame(
        { position: room.at, turns: 0, pose: { scale: model.scale } },
        () =>
            mesh.withFrame({ position: [-size / 2, -size / 2], turns: 0 }, () => {
                mesh.box('galleryOak', [-0.35, 0, -0.35], [size + 0.35, 0.12, size + 0.35], ['bottom']);
                mesh.withFrame(
                    { position: [0, 0], turns: 0 },
                    () => {
                        for (const { side, piece } of room.pieces) drawCard(mesh, side, piece);
                        drawLeftTools(mesh);
                        modelTable(mesh, room.at);
                        if (room.visitor && deep > 1)
                            context.withFrame({ ...room.visitor, decay: 'whole' }, () =>
                                mesh.withoutRefinement(() => drawVisitor(context), 0.5),
                            );
                        if (deep > 1) drawModel(context, room, deep - 1);
                    },
                    0.12,
                );
            }),
        model.table,
    );
};

/** Somebody in plaster, bent a little to look. */
const drawVisitor = (context: ChunkContext): void =>
    addFigure(
        context,
        { position: [0, 0], turns: 0, elevation: 0 },
        { pose: 'mourning', material: 'plasterCast', build: 'average', outfit: { garment: 'coat' } },
    );

/**
 * The room, to scale: on a table in the middle stands a model of this very room in white card, with the same ways in, the same
 * table, and on that table the same model. Somebody left a pencil lying across a corner of its walls. The walls round whoever
 * looks are of white card too, cut off short, and across a corner of them, overhead, lies a pencil as long as a bed.
 */
const roomToScale: Archetype = {
    zone: 'gallery',
    label: 'The room, to scale',
    weight: 1.4,
    takesStairs: false,
    keepsSquare: true,
    build: undisturbed((context) => {
        const { random, mesh, size } = context;
        context.raiseCeiling(13);
        context.wallIn('galleryCharcoal');
        dressFloor(context, 'galleryOak');
        mesh.level('galleryBlack', rectOf(0, 0, size, size), context.ceilingHeight - 0.01, 'down');
        const pieces = sides
            .filter((side) => Math.abs(context.info.edges[side].level) < 0.05)
            .flatMap((side) => {
                // Card comes right up to an opening, but for one with a door hung in it, whose casing it leaves clear.
                const margin = context.edgeKind(side) === 'door' ? 0.14 : 0.004;
                return wallPieces(context, side, model.walls, margin).map((piece) => ({ side, piece }));
            });
        for (const { side, piece } of pieces) {
            drawCard(mesh, side, piece);
            const [ax, , az] = wallFacePoint(side, piece.span[0], 0, 0);
            const [bx, , bz] = wallFacePoint(side, piece.span[1], 0, model.card);
            context.addBoxCollider(rectOf(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)), {
                bottom: piece.heights[0],
                top: model.walls,
            });
        }
        drawLeftTools(mesh);
        const at = claimNearMiddle(context, 1.1);
        // The lamp over the table it is all being made on.
        const lamp: Vec2 = at ?? [size / 2, size / 2];
        mesh.lathe(
            'enamelGreen',
            [lamp[0], 9.6, lamp[1]],
            [
                [2.3, 0],
                [2.2, 0.12],
                [1.1, 1.5],
                [0.5, 1.9],
                [0.42, 2.5],
                [0, 2.5],
            ],
            40,
        );
        mesh.disc('galleryWhite', lamp, [0.7, 2.25], 9.62, 'down');
        mesh.sphere('globe', [lamp[0], 9.75, lamp[1]], 0.72, 20);
        mesh.tube('fabricDark', [lamp[0], 12, lamp[1]], [lamp[0], 13, lamp[1]], 0.14, 10);
        context.addDownlight([lamp[0], 9.6, lamp[1]], 8.5, 0, { color: 0xfff0d6, candela: 190, behavior: steadyLight });
        for (const [x, z] of [
            [3.6, 3.6],
            [size - 3.6, 3.6],
            [3.6, size - 3.6],
            [size - 3.6, size - 3.6],
        ])
            context.addLight([x, 6.4, z], { color: 0xfff0dc, candela: 20, behavior: steadyLight });
        if (!at) return;

        const turns = random.pick([0, 1, 2, 3] as const);
        const visitor: PropPlacement = {
            position: [at[0] + [0, -1.75, 0, 1.75][turns], at[1] + [-1.75, 0, 1.75, 0][turns]],
            turns,
        };
        const room: ModelRoom = { pieces, at, visitor };
        modelTable(mesh, at);
        context.addBoxCollider(rectAround(at, 1.05));
        context.withFrame({ ...visitor, decay: 'whole' }, () => drawVisitor(context));
        // Only what is drawn is made small: the colliders of the visitor in the model lie inside the table's.
        drawModel(context, room, 2);
        context.addSight(at, 1, 'wondrous');
    }),
};

/** The ranks of the columns, and how near the way through them one must stand to give way to it. */
const ranks = { spacing: 2.7, first: 2.6, count: 5, yields: 1.7, height: 5.9, radius: 0.27 };

/**
 * Columns that stand aside: five ranks of stone columns under their beams, and a way winds between them that they are keeping
 * open, each one beside it bent back from the hips as if to let somebody by. One has lifted its foot, and one, further off, has
 * been tied in a knot.
 */
const politeColumns: Archetype = {
    zone: 'gallery',
    label: 'Columns that stand aside',
    weight: 1.4,
    takesStairs: false,
    holdsOddities: false,
    build: undisturbed((context) => {
        const { random, mesh, size } = context;
        context.raiseCeiling(ranks.height + 0.6);
        const stone = random.pick(['marbleStatuary', 'limestone', 'marbleBlack'] as const);
        dressFloor(context, random.pick(['galleryGranite', 'marbleChecker', 'galleryResin'] as const));
        const frame = axisFrame(preferredAxis(context));
        const [swing, phase] = [random.range(2, 2.7), random.range(0, Math.PI * 2)];
        const wayAt = (along: number) => size / 2 + Math.sin((along / size) * Math.PI * 1.7 + phase) * swing;
        const rows = Array.from({ length: ranks.count }, (_, index) => ranks.first + index * ranks.spacing);
        for (const across of rows) {
            const { x0, z0, x1, z1 } = frame.rect([0.12, size - 0.12], [across - 0.3, across + 0.3]);
            mesh.box(
                stone === 'marbleBlack' ? 'galleryWhite' : stone,
                [x0, ranks.height, z0],
                [x1, context.ceilingHeight, z1],
                ['top'],
            );
        }
        const places = rows.flatMap((along) => rows.map((across) => ({ along, across, from: across - wayAt(along) })));
        const nearby = places.filter(({ from }) => Math.abs(from) < ranks.yields);
        const stepping = random.pick(nearby);
        const knotted = random.pick(places.filter(({ from }) => Math.abs(from) >= ranks.yields));
        for (const place of places) {
            const { along, across, from } = place;
            const position = frame.point(along, across);
            if (!context.placement.claim(rectAround(position, 0.42), { ignoreCorners: true })) continue;

            const isNear = Math.abs(from) < ranks.yields;
            const manner: ColumnManner =
                place === stepping ? 'stepping' : place === knotted ? 'knotted' : isNear ? 'aside' : 'plain';
            // Its frame's x is the way it gives, away from whoever comes.
            const [ox, oz] = frame.point(0, 0);
            const [ax, az] = frame.point(0, from < 0 ? -1 : 1);
            const [dx, dz] = [ax - ox, az - oz];
            addMannerlyColumn(
                context,
                { position, turns: turnsToward([-dz, dx]) },
                {
                    manner,
                    height: ranks.height,
                    radius: ranks.radius,
                    reach: manner === 'stepping' ? 0.42 : 0.3 + 0.42 * (1 - Math.abs(from) / ranks.yields),
                    stone,
                },
            );
        }
        for (const along of [rows[0] + 1.35, rows[2] + 1.35])
            addBacklitCeiling(context, frame.rect([along - 0.9, along + 0.9], [1.4, size - 1.4]), ranks.height + 0.58, {
                glass: 'backlitLaylight',
                frame: 'galleryWhite',
                strength: 1,
            });
        const last = rows[4] - 1.35;
        addBacklitCeiling(context, frame.rect([last - 0.9, last + 0.9], [1.4, size - 1.4]), ranks.height + 0.58, {
            glass: 'backlitLaylight',
            frame: 'galleryWhite',
            strength: 1,
        });
    }),
};

/** What a room is upholstered in, its buttons, and the carpet that goes with it. */
const upholstery = [
    { cover: 'padOxblood', button: 'brass', floor: 'hotelRedPile' },
    { cover: 'padGreen', button: 'brass', floor: 'feltGreen' },
    { cover: 'padRose', button: 'padRoseButton', floor: 'feltRed' },
    { cover: 'padInk', button: 'brass', floor: 'fabricDark' },
] as const satisfies readonly { cover: MaterialKey; button: MaterialKey; floor: MaterialKey }[];

/**
 * The upholstered room: every wall of it padded to the ceiling and buttoned in diamonds like the back of an old sofa. The only
 * thing in it is a heap of cushions on a plinth, and those are of marble.
 */
const upholsteredRoom: Archetype = {
    zone: 'gallery',
    label: 'Upholstered room',
    weight: 1.2,
    takesStairs: false,
    keepsSquare: true,
    build: undisturbed((context) => {
        const { random, mesh, size, ceilingHeight } = context;
        const { cover, button, floor } = random.pick(upholstery);
        dressFloor(context, floor);
        for (const side of sides)
            for (const { span, heights } of wallPieces(context, side, ceilingHeight - 0.12, 0.28)) {
                if (!context.mountOnWall(side, span, heights)) continue;

                padWall(context, side, span, [heights[0] ? heights[0] : 0.12, heights[1]], { cover, button });
            }
        addBacklitCeiling(context, rectOf(3, 3, size - 3, size - 3), ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'brass',
            strength: 1.1,
        });
        const at = claimNearMiddle(context, 0.95);
        if (!at) return;

        const marble = random.pick(['marbleStatuary', 'grandRoseMarble'] as const);
        context.withFrame({ position: at, turns: 0, decay: 'whole' }, () => {
            const top = drawPlinth(mesh, 'galleryWhite', 0.72, 0.42, 'plain');
            const heap = [
                { size: 1.12, thick: 0.3, turn: 0.06 },
                { size: 0.98, thick: 0.28, turn: 0.5 },
                { size: 0.84, thick: 0.26, turn: -0.2 },
                { size: 0.66, thick: 0.24, turn: 0.72 },
            ];
            let y = top;
            for (const { size: wide, thick, turn } of heap) {
                drawCushion(mesh, marble, [0, y + thick / 2, 0], [wide, thick, wide], [0, turn, 0]);
                for (let corner = 0; corner < 4; corner++) {
                    const [x, , z] = onCircle((corner / 4) * Math.PI * 2 + Math.PI / 4 - turn, wide * 0.7, 0);
                    mesh.sphere(marble, [x, y + thick / 2, z], 0.035, 9);
                    mesh.taperedTube(
                        marble,
                        [x, y + thick / 2, z],
                        [x * 1.05, y + thick / 2 - 0.13, z * 1.05],
                        [0.016, 0.034],
                        8,
                    );
                }
                y += thick * 0.86;
            }
            context.addBoxCollider(rectAround([0, 0], 0.78));
            context.addSight([0, 0], 0.8, 'wondrous');
        });
        context.addDownlight([at[0], ceilingHeight - 0.05, at[1]], 1.4, 0, {
            color: 0xfff2dc,
            candela: 60,
            behavior: steadyLight,
        });
        for (const side of random.shuffle([...sides]).slice(0, 2)) benchBeforeWall(context, side, size / 2, 3.2, 2.2);
    }),
};

/**
 * The wall that came undone: one white wall standing across a bare room, done up the middle with a brass zip as tall as the
 * room. It has stuck a little over head height on the way down, the plaster rolls back from it on a claret lining, and there
 * is a blue day inside. Round the back it has begun to go too, on the night.
 */
const undoneWall: Archetype = {
    zone: 'gallery',
    label: 'The wall that came undone',
    weight: 1.4,
    takesStairs: false,
    build: undisturbed((context) => {
        const { random, size, ceilingHeight } = context;
        dressFloor(context, random.pick(['galleryResin', 'galleryOak', 'galleryDarkOak'] as const));
        const [half, thickness] = [4.2, 0.6];
        const frame = random
            .shuffle([axisFrame('x'), axisFrame('z')])
            .find((frame) =>
                claimAcrossWays(
                    context,
                    frame.rect([size / 2 - 0.5, size / 2 + 0.5], [size / 2 - half, size / 2 + half]),
                    { round: 1.3 },
                ),
            );
        const place = (): { position: Vec2; turns: PropPlacement['turns']; half: number } | undefined => {
            const facing = random.pick([-1, 1] as const);
            if (frame) return { position: [size / 2, size / 2], turns: frame.facingAlong(facing), half };

            const spot = claimFreeSpot(context, random, [2.4, 2.4], { clearance: 1 });
            return spot && { position: spot, turns: random.pick([0, 1] as const), half: 2.3 };
        };
        const wall = place();
        if (!wall) return;

        addZippedWall(context, wall, {
            half: wall.half,
            height: ceilingHeight,
            thickness,
            plaster: 'galleryWhite',
            lining: random.pick(['gallerySalonRed', 'gallerySalonGreen'] as const),
            faces: [
                { onto: 'day', slider: 1.35, gape: 1.45 },
                { onto: 'night', slider: 3.2, gape: 0.75 },
            ],
        });
        addBacklitCeiling(context, rectOf(3.6, 3.6, size - 3.6, size - 3.6), ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'galleryWhite',
            strength: 0.45,
        });
        const [fx, fz] = [Math.sin((wall.turns * Math.PI) / 2), Math.cos((wall.turns * Math.PI) / 2)];
        const bench: PropPlacement = {
            position: [wall.position[0] + fx * 4.6, wall.position[1] + fz * 4.6],
            turns: turnsToward([-fx, -fz]),
        };
        if (context.placement.claim(footprintOf(bench, [2.4, 0.8]))) addGalleryBench(context, bench, 2.4);
        const guard: Vec2 = [wall.position[0] - fx * 3.4 + fz * 3, wall.position[1] - fz * 3.4 + fx * 3];
        if (context.placement.claim(rectAround(guard, 0.4)))
            addPlainChair(context, { position: guard, turns: turnsToward([fx, fz]) }, 'galleryOak');
    }),
};

export const galleryUpendedArchetypes = {
    roomOnItsSide,
    roomToScale,
    politeColumns,
    upholsteredRoom,
    undoneWall,
} satisfies Record<string, Archetype>;
