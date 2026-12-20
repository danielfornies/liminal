import { rectAround } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFacePoint } from '../edgeFrame';
import { band, rivet } from '../elements/fixings';

/** How high a deck's boards stand over the floor plane: just proud of the coping, clear of the water. */
export const deckTop = 0.06;

/**
 * A low deck of timber laid on the floor and out over the water, its boards `deckTop` above the plane and
 * its sides dropping a hand's breadth under the surface. Walked on, and kept clear of furniture.
 */
export const addDeck = (context: ChunkContext, rect: Rect): void => {
    context.mesh.box('amberWood', [rect.x0, -0.3, rect.z0], [rect.x1, deckTop, rect.z1], ['bottom']);
    context.withDetail('deckEdge', () => {
        // A bronze edge strip let into each side, and a plank seam at every metre of its length.
        const { x0, z0, x1, z1 } = rect;
        context.mesh.box('amberBronze', [x0, -0.02, z0 - 0.004], [x1, deckTop - 0.01, z0], ['n']);
        context.mesh.box('amberBronze', [x0, -0.02, z1], [x1, deckTop - 0.01, z1 + 0.004], ['s']);
        context.mesh.box('amberBronze', [x0 - 0.004, -0.02, z0], [x0, deckTop - 0.01, z1], ['w']);
        context.mesh.box('amberBronze', [x1, -0.02, z0], [x1 + 0.004, deckTop - 0.01, z1], ['e']);
    });
    context.addFloorRegion(rect, deckTop);
    context.placement.reserve(rect);
};

/** The finer parts of a light slit, drawn only where detail allows. */
const drawLightSlitDetails = (
    context: ChunkContext,
    side: 'e' | 'n' | 's' | 'w',
    along: number,
    bottom: number,
    top: number,
    half: number,
): void => {
    const { mesh } = context;
    // A sill and a lintel stepped out under and over the frame, bars across the light and bolts at the corners.
    mesh.box(
        'amberBronze',
        wallFacePoint(side, along - half - 0.14, bottom - 0.15, 0),
        wallFacePoint(side, along + half + 0.14, bottom - 0.1, 0.09),
    );
    mesh.box(
        'amberBronze',
        wallFacePoint(side, along - half - 0.14, top + 0.1, 0),
        wallFacePoint(side, along + half + 0.14, top + 0.15, 0.09),
    );
    for (const t of [0.25, 0.5, 0.75]) {
        const y = bottom + (top - bottom) * t;
        mesh.box(
            'amberBronze',
            wallFacePoint(side, along - half - 0.02, y - 0.012, 0.05),
            wallFacePoint(side, along + half + 0.02, y + 0.012, 0.085),
        );
    }
    for (const edge of [-1, 1])
        for (const y of [bottom - 0.02, top + 0.02])
            rivet(mesh, 'amberBronze', wallFacePoint(side, along + edge * (half + 0.05), y, 0.05), 0.014);
};

/**
 * A tall thin slit of gold light let into the wall at `side`, `along` it and from `bottom` to `top`, set in
 * a bronze frame, with a lamp standing off it to spill the light into the room. Nothing happens where
 * something else already hangs on the wall.
 */
export const addLightSlit = (
    context: ChunkContext,
    side: Side,
    along: number,
    [bottom, top]: Vec2,
    width = 0.3,
): void => {
    const half = width / 2;
    if (!context.mountOnWall(side, [along - half - 0.1, along + half + 0.1], [bottom, top])) return;

    const { mesh } = context;
    const frame = wallFacePoint(side, along - half - 0.1, bottom - 0.1, 0);
    mesh.box('amberBronze', frame, wallFacePoint(side, along + half + 0.1, top + 0.1, 0.04), ['top', 'bottom']);
    mesh.box(
        'amberGlowDim',
        wallFacePoint(side, along - half, bottom, 0),
        wallFacePoint(side, along + half, top, 0.07),
    );
    context.withDetail('slitFittings', () => drawLightSlitDetails(context, side, along, bottom, top, half));
    const lamp = wallFacePoint(side, along, (bottom + top) / 2, 0.8);
    context.addLight(lamp, { color: 0xffa83c, candela: 7, behavior: steadyLight });
};

/**
 * The rectangle in the roof, `half` either side of its middle, through which a shaft of sun lands on
 * `target` on the floor: the beam slants down and away from the sun, so the slot stands up-sun of its
 * patch. It keeps inside the chunk, landing nearer the middle than asked where the room is too small.
 */
export const slotAbove = (context: ChunkContext, target: Vec2, half: Vec2, sunward: Vec2 = [0.306, 0.435]): Rect => {
    const { ceilingHeight, size } = context;
    const margin = 0.5;
    const at = (value: number, reach: number, extent: number) =>
        Math.min(size - margin - extent, Math.max(margin + extent, value + reach * ceilingHeight));
    const centre: Vec2 = [at(target[0], sunward[0], half[0]), at(target[1], sunward[1], half[1])];
    return rectAround(centre, half[0], half[1]);
};

/** The finer parts of a stone bench, drawn only where detail allows. */
const drawStoneBenchDetails = (
    context: ChunkContext,
    length: number,
    half: number,
    make: 'backed' | 'block' | 'cushioned' | 'planks' | 'slab',
    seat: number,
): void => {
    const { mesh } = context;
    // Panels carved into the face of a block seat, a foot moulding, and bronze studs along a plank seat.
    if (make === 'slab' || make === 'planks') {
        mesh.box('amberStone', [-half, 0, -0.27], [-half + 0.04, 0.05, 0.27]);
        mesh.box('amberStone', [half - 0.04, 0, -0.27], [half, 0.05, 0.27]);
        if (make === 'planks')
            for (let stud = 0; stud < Math.round(length / 0.4); stud++)
                rivet(mesh, 'amberBronze', [-half + 0.2 + stud * 0.4, seat + 0.002, 0.28], 0.012);
        return;
    }
    mesh.box('amberSand', [-half - 0.01, 0, -0.31], [half + 0.01, 0.05, 0.31], ['top']);
    const panels = Math.max(2, Math.round(length / 0.8));
    for (let panel = 0; panel < panels; panel++) {
        const x = -half + ((panel + 0.5) * length) / panels;
        const wide = length / panels / 2 - 0.08;
        mesh.box('amberSand', [x - wide, 0.1, 0.296], [x + wide, seat - 0.1, 0.306]);
        mesh.box('amberDarkStone', [x - wide + 0.03, 0.14, 0.305], [x + wide - 0.03, seat - 0.14, 0.307]);
    }
};

/**
 * Somewhere to sit of stone, `length` along its front, facing +z in its frame, of one of several makes: a
 * block under a bronze rim; a slab on two stone ends with the floor showing under it; a seat of planks on
 * stone ends; a block with a low back of stone; a block with pads of velvet laid on it.
 */
export const addStoneBench = (context: ChunkContext, placement: PropPlacement, length = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const make = random.weighted({ block: 2, slab: 2, planks: 1.5, backed: 1.2, cushioned: 1 });
        const seat = 0.46;
        if (make === 'slab' || make === 'planks') {
            const end = random.range(0.16, 0.26);
            for (const sign of [-1, 1]) {
                const x = sign * (half - 0.12 - end / 2);
                mesh.box('amberStone', [x - end / 2, 0, -0.26], [x + end / 2, seat - 0.1, 0.26]);
            }
            if (make === 'slab') mesh.box('amberStone', [-half, seat - 0.1, -0.3], [half, seat, 0.3]);
            else
                for (let plank = 0; plank < 4; plank++) {
                    const z = -0.3 + plank * 0.152;
                    mesh.box('amberWood', [-half, seat - 0.06, z + 0.01], [half, seat, z + 0.142]);
                }
        } else {
            mesh.box('amberStone', [-half, 0, -0.3], [half, seat, 0.3]);
            if (make === 'block')
                mesh.box('amberBronze', [-half - 0.02, seat, -0.32], [half + 0.02, seat + 0.04, 0.32], ['bottom']);
            if (make === 'backed') mesh.box('amberStone', [-half, seat, -0.3], [half, seat + 0.38, -0.14], ['bottom']);
            if (make === 'cushioned')
                for (const sign of [-1, 1])
                    mesh.roundedBox(
                        'velvet',
                        [sign > 0 ? 0.04 : -half + 0.06, seat, -0.26],
                        [sign > 0 ? half - 0.06 : -0.04, seat + 0.07, 0.26],
                        0.03,
                    );
        }
        context.withDetail('benchRelief', () => drawStoneBenchDetails(context, length, half, make, seat));
        const top = make === 'block' ? seat + 0.04 : make === 'cushioned' ? seat + 0.07 : seat;
        const back = make === 'backed';
        context.addBoxCollider({ x0: -half, z0: -0.3, x1: half, z1: 0.3 });
        context.addSeat([-half / 2, top, back ? 0.05 : 0], { span: half / 2 - 0.3, backless: !back });
        context.addSeat([half / 2, top, back ? 0.05 : 0], { span: half / 2 - 0.3, backless: !back });
    });

/** The finer parts of a great plinth, drawn only where detail allows. */
const drawGreatPlinthDetails = (
    context: ChunkContext,
    x: number,
    z: number,
    half: number,
    height: number,
    upper: number,
): void => {
    const { mesh } = context;
    // A skirting step at the foot, a frieze of raised blocks round the shaft and bronze studs on the cap.
    mesh.box('amberStone', [x - half - 0.03, 0, z - half - 0.03], [x + half + 0.03, 0.06, z + half + 0.03]);
    const frieze = height * 0.35 + 0.06;
    for (let face = 0; face < 4; face++) {
        const angle = (face * Math.PI) / 2;
        for (let block = 0; block < 5; block++) {
            const along = -upper * 0.8 + block * ((upper * 1.6) / 4);
            const reach = upper + 0.006;
            mesh.orientedBox(
                'amberSand',
                [
                    x + Math.cos(angle) * reach - Math.sin(angle) * along,
                    frieze + 0.05,
                    z + Math.sin(angle) * reach + Math.cos(angle) * along,
                ],
                [0.012, 0.1, upper * 0.28],
                [0, -angle, 0],
            );
        }
    }
    for (const [dx, dz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
    ])
        rivet(mesh, 'amberBronze', [x + dx * (upper + 0.03), height - 0.04, z + dz * (upper + 0.03)], 0.022);
};

/**
 * A stepped plinth of stone with a bronze edge, `half` across at its foot and `height` tall, on which a
 * single piece is shown. Returns the height of its top.
 */
export const addGreatPlinth = (context: ChunkContext, [x, z]: Vec2, half: number, height: number): number => {
    const { mesh } = context;
    mesh.box('amberStone', [x - half, 0, z - half], [x + half, height * 0.35, z + half]);
    const upper = half * 0.72;
    mesh.box('amberStone', [x - upper, height * 0.35, z - upper], [x + upper, height - 0.08, z + upper], ['bottom']);
    mesh.box(
        'amberBronze',
        [x - upper - 0.06, height - 0.08, z - upper - 0.06],
        [x + upper + 0.06, height, z + upper + 0.06],
        ['bottom'],
    );
    context.withDetail('plinthMouldings', () => drawGreatPlinthDetails(context, x, z, half, height, upper));
    context.addBoxCollider({ x0: x - half, z0: z - half, x1: x + half, z1: z + half });
    context.placement.reserve(rectAround([x, z], half + 0.5));
    return height;
};

/** The finer parts of a stone basin, drawn only where detail allows. */
const drawStoneBasinDetails = (
    context: ChunkContext,
    radius: number,
    stone: 'amberDarkStone' | 'amberSand' | 'amberStone',
    high: number,
): void => {
    const { mesh } = context;
    // A footing under the stem, bronze collars on it, a bead of bronze round the lip and four lugs under the bowl.
    mesh.cylinder(stone, [0, 0], radius * 0.5, [0, 0.06], { segments: 14 });
    band(mesh, 'amberBronze', [0, 0.1, 0], radius * 0.4, 0.014 * 2);
    band(mesh, 'amberBronze', [0, high - 0.16, 0], radius * 0.27, 0.014 * 2);
    band(mesh, 'amberBronze', [0, high + 0.08, 0], radius - 0.045, 0.012 * 2);
    for (let lug = 0; lug < 4; lug++) {
        const turn = (lug / 4) * Math.PI * 2 + Math.PI / 4;
        mesh.sphere(
            'amberBronze',
            [Math.cos(turn) * radius * 0.78, high - 0.04, Math.sin(turn) * radius * 0.78],
            0.03,
            6,
        );
    }
    mesh.ellipsoid('amberDarkStone', [radius * 0.7, high + 0.1, 0], [0.02, 0.03, 0.12], [0, 1, 0], 0, 5);
};

/** A broad stone basin on a stem, `radius` across, its still water the colour of tea: round, or cut square with a lip of bronze. */
export const addStoneBasin = (context: ChunkContext, placement: PropPlacement, radius = 0.8): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const stone = random.pick(['amberStone', 'amberSand', 'amberDarkStone'] as const);
        const high = random.range(0.55, 0.85);
        mesh.cylinder(stone, [0, 0], radius * 0.4, [0, high - 0.12], { segments: 12, topRadius: radius * 0.25 });
        mesh.lathe(
            stone,
            [0, high - 0.12, 0],
            [
                [0, 0],
                [radius * 0.6, 0.02],
                [radius, 0.14],
                [radius, 0.2],
                [radius - 0.08, 0.2],
                [radius - 0.1, 0.1],
                [0, 0.1],
            ],
            random.pick([6, 16, 16]),
        );
        mesh.cylinder('amberBronze', [0, 0], radius - 0.09, [high - 0.03, high - 0.025], { segments: 16 });
        mesh.cylinder('amberGlowDim', [0, 0], 0.06, [high - 0.03, high - 0.02], { segments: 8 });
        context.withDetail('basinMouldings', () => drawStoneBasinDetails(context, radius, stone, high));
        context.addCircleCollider([0, 0], radius + 0.05);
    });

/** A great clay jar, `height` tall, round-bellied and narrow at the neck, stopped with a disc of stone or open to the dark. */
export const addGranaryJar = (context: ChunkContext, placement: PropPlacement, height = 1.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const clay = random.pick(['amberClay', 'amberClay', 'amberClayPale'] as const);
        const belly = height * random.range(0.28, 0.36);
        mesh.lathe(
            clay,
            [0, 0, 0],
            [
                [0, 0],
                [belly * 0.45, 0],
                [belly, height * 0.28],
                [belly * 0.95, height * 0.55],
                [belly * 0.5, height * 0.82],
                [belly * 0.4, height * 0.92],
                [belly * 0.5, height],
                [belly * 0.38, height],
                [0, height * 0.9],
            ],
            16,
        );
        mesh.torus('amberBronze', [0, height * 0.86, 0], belly * 0.46, 0.012, { arc: Math.PI * 2 });
        context.withDetail('jarDressing', () => {
            // Incised bands round the belly and shoulder, a thickened rim, a ring foot and two loop handles.
            band(mesh, clay, [0, height * 0.4, 0], belly * 0.985, 0.009 * 2);
            band(mesh, clay, [0, height * 0.46, 0], belly * 0.975, 0.007 * 2);
            band(mesh, clay, [0, height * 0.7, 0], belly * 0.7, 0.009 * 2);
            band(mesh, clay, [0, height, 0], belly * 0.44, 0.014 * 2);
            mesh.cylinder(clay, [0, 0], belly * 0.5, [0, 0.03], { segments: 14 });
            for (const side of [-1, 1])
                mesh.torus(clay, [side * belly * 0.78, height * 0.68, 0], height * 0.07, 0.014, {
                    axis: 'z',
                    arc: Math.PI,
                    turn: side > 0 ? -Math.PI / 2 : Math.PI / 2,
                });
        });
        if (random.chance(0.5))
            mesh.cylinder('amberStone', [0, 0], belly * 0.42, [height, height + 0.06], { segments: 10 });
        context.addCircleCollider([0, 0], belly);
    });

/** A heap of sacks of grain or flax, `count` of them piled in a pyramid with their mouths tied, a few slumped and split. */
export const addSackHeap = (context: ChunkContext, placement: PropPlacement, count = 6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        let placed = 0;
        for (let row = 0; placed < count; row++)
            for (let sack = 0; sack < Math.max(1, 3 - row) && placed < count; sack++, placed++) {
                const x = (sack - (Math.max(1, 3 - row) - 1) / 2) * 0.55 + random.range(-0.04, 0.04);
                const [y, z] = [0.14 + row * 0.26, random.range(-0.05, 0.05)];
                const [yaw, roll] = [random.range(-0.2, 0.2), random.range(-0.08, 0.08)];
                mesh.orientedBox('amberSack', [x, y, z], [0.5, 0.26, 0.34], [0, yaw, roll], 0.1);
                context.withDetail(
                    `sack${placed}`,
                    () => {
                        // The mouth gathered and tied with cord, a seam up the middle and a lumpy fill.
                        mesh.withFrame(
                            { position: [x, z], turns: 0, pose: { yaw, roll } },
                            () => {
                                mesh.ellipsoid('amberSack', [0.27, 0.01, 0], [0.07, 0.07, 0.09], [1, 0, 0], 0, 6);
                                mesh.ellipsoid('amberSack', [0.32, 0.02, 0.01], [0.05, 0.03, 0.04], [1, 0.4, 0], 0, 5);
                                mesh.box('amberClothIndigo', [-0.2, 0.127, -0.004], [0.2, 0.131, 0.004]);
                                mesh.ellipsoid('amberSack', [-0.08, 0.08, 0.1], [0.12, 0.07, 0.09], [0, 1, 0], 0.4, 5);
                            },
                            y,
                        );
                    },
                    true,
                );
            }
        context.addBoxCollider({ x0: -0.9, z0: -0.25, x1: 0.9, z1: 0.25 }, { top: 0.9 });
    });

/** The finer parts of a loom, drawn only where detail allows. */
const drawLoomDetails = (context: ChunkContext, half: number): void => {
    const { mesh } = context;
    // The reed in its beater, two heddle shafts hung from cords, ratchet wheels and cranks on the beams,
    // treadles on the floor, pegs in the posts and a shuttle in the shed.
    mesh.box('amberWood', [-half, 0.95, -0.25], [half, 1.0, -0.19]);
    mesh.box('amberWood', [-half, 1.25, -0.25], [half, 1.3, -0.19]);
    for (const x of [-half, half]) mesh.box('amberWood', [x - 0.015, 0.95, -0.25], [x + 0.015, 1.3, -0.19]);
    for (const [y, z] of [
        [1.55, -0.33],
        [1.7, -0.25],
    ]) {
        mesh.box('amberWood', [-half, y, z - 0.015], [half, y + 0.03, z + 0.015]);
        for (const x of [-half + 0.08, half - 0.08]) mesh.tube('rope', [x, y + 0.03, z], [x, 2.0, z], 0.004, 4);
    }
    for (const x of [-half - 0.14, half + 0.14]) {
        mesh.sphere('metalDark', [x, 2.07, -0.29], 0.05, 6);
        mesh.sphere('metalDark', [x, 0.62, -0.29], 0.05, 6);
        mesh.tube('amberWood', [x, 0.62, -0.29], [x, 0.62 + 0.14, -0.29 + 0.14], 0.012, 5);
        rivet(mesh, 'amberWood', [x, 0.76, -0.15], 0.02);
    }
    for (let treadle = 0; treadle < 3; treadle++) {
        const x = (treadle - 1) * 0.28;
        mesh.box('amberWood', [x - 0.05, 0.03, -0.1], [x + 0.05, 0.07, 0.5]);
        mesh.tube('rope', [x, 0.07, -0.1], [x, 1.0, -0.2], 0.003, 3);
    }
    mesh.box('amberWood', [-half - 0.12, 0.1, -0.3], [half + 0.12, 0.16, -0.26]);
    mesh.ellipsoid('amberBronze', [0.1, 0.93, 0.1], [0.08, 0.015, 0.025], [0, 1, 0], 0.3, 5);
    for (const x of [-half - 0.08, half + 0.08])
        for (const y of [0.4, 0.9]) mesh.cylinder('amberWood', [x, -0.12], 0.012, [y, y + 0.05], { segments: 5 });
};

/** A loom of timber standing on the floor, its warp threads hung taut from beam to beam and a band of cloth woven up from the foot, a shuttle left in the shed. Facing +z. */
export const addLoom = (context: ChunkContext, placement: PropPlacement, width = 1.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        for (const x of [-half - 0.08, half + 0.08]) {
            mesh.box('amberWood', [x - 0.06, 0, -0.35], [x + 0.06, 2.2, -0.23]);
            mesh.box('amberWood', [x - 0.06, 0, 0.0], [x + 0.06, 0.1, 0.5]);
            mesh.box('amberWood', [x - 0.04, 1.4, -0.3], [x + 0.04, 1.5, 0.4]);
        }
        mesh.box('amberWood', [-half - 0.1, 2.0, -0.38], [half + 0.1, 2.14, -0.2]);
        mesh.box('amberWood', [-half - 0.1, 0.55, -0.38], [half + 0.1, 0.69, -0.2]);
        const threads = Math.round(width / 0.05);
        for (let thread = 0; thread < threads; thread++) {
            const x = -half + (thread + 0.5) * (width / threads);
            mesh.tube('amberSack', [x, 0.69, -0.29], [x, 2.0, -0.29], 0.003, 3);
        }
        const woven = random.range(0.2, 0.9);
        mesh.box(
            random.pick(['amberCloth', 'amberClothIndigo'] as const),
            [-half, 0.69, -0.31],
            [half, 0.69 + woven, -0.27],
        );
        mesh.box('amberWood', [-0.04, 0.9, 0.05], [0.04, 0.96, 0.45]);
        mesh.box('amberWood', [-0.3, 0.35, 0.3], [0.3, 0.42, 0.7]);
        context.withDetail('loomWorks', () => drawLoomDetails(context, half));
        context.addBoxCollider({ x0: -half - 0.15, z0: -0.4, x1: half + 0.15, z1: 0.55 });
        context.addSeat([0, 0.42, 0.5], { backless: true });
    });

/** The finer parts of a scribe desk, drawn only where detail allows. */
const drawScribeDeskDetails = (context: ChunkContext, length: number, half: number): void => {
    const { mesh } = context;
    // A ledge for the pen along the low edge of the slope, a stopper and quill in the inkwell, a ruler,
    // braces between the trestles and a bronze cap on each foot.
    mesh.orientedBox('amberWood', [0, 0.84, 0.35], [length, 0.04, 0.03], [0.18, 0, 0], 0.008);
    rivet(mesh, 'amberClay', [half - 0.2, 0.99, -0.05], 0.025);
    mesh.tube('amberParchment', [half - 0.2, 0.98, -0.05], [half - 0.1, 1.14, -0.14], 0.003, 4);
    mesh.ellipsoid('amberParchment', [half - 0.13, 1.11, -0.125], [0.012, 0.05, 0.004], [0.5, 1, -0.6], 0, 5);
    mesh.orientedBox('amberBronze', [-half + 0.5, 0.945, 0.15], [0.03, 0.006, 0.4], [0.18, 0.1, 0], 0.002);
    mesh.tube('amberWood', [-half + 0.1, 0.25, 0], [half - 0.1, 0.25, 0], 0.015, 6);
    for (const x of [-half + 0.1, half - 0.1]) {
        mesh.box('amberBronze', [x - 0.055, 0, -0.31], [x + 0.055, 0.03, 0.31]);
        mesh.tube('amberWood', [x, 0.8, -0.28], [x, 0.4, -0.05], 0.012, 5);
    }
    mesh.cylinder('amberBronze', [0, 0.75], 0.205, [0.4, 0.415], { segments: 10 });
};

/** A scribe's desk: a sloped board on trestles with a clay inkwell, rolls of parchment and a reed pen, a stool behind it. Facing +z, the scribe sitting at +z. */
export const addScribeDesk = (context: ChunkContext, placement: PropPlacement, length = 1.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        for (const x of [-half + 0.1, half - 0.1]) mesh.box('amberWood', [x - 0.05, 0, -0.3], [x + 0.05, 0.8, 0.3]);
        mesh.orientedBox('amberWood', [0, 0.88, 0], [length, 0.05, 0.7], [0.18, 0, 0], 0.01);
        mesh.box('amberBronze', [-half, 0.74, 0.28], [half, 0.78, 0.32]);
        mesh.orientedBox(
            'amberParchment',
            [random.range(-0.3, 0.3), 0.92, 0.02],
            [0.4, 0.01, 0.55],
            [0.18, random.range(-0.2, 0.2), 0],
        );
        mesh.cylinder('amberClay', [half - 0.2, -0.05], 0.04, [0.9, 0.98], { segments: 8 });
        for (let roll = 0; roll < random.integer(0, 3); roll++)
            mesh.tube(
                'amberParchment',
                [-half + 0.15, 0.96 + roll * 0.05, -0.1],
                [-half + 0.45, 0.96 + roll * 0.05, -0.1],
                0.03,
                6,
                true,
            );
        mesh.cylinder('amberWood', [0, 0.75], 0.2, [0.4, 0.45], { segments: 8 });
        mesh.cylinder('amberWood', [0, 0.75], 0.03, [0, 0.4], { segments: 5 });
        context.withDetail('deskFittings', () => drawScribeDeskDetails(context, length, half));
        context.addBoxCollider({ x0: -half, z0: -0.35, x1: half, z1: 0.38 });
        context.addCircleCollider([0, 0.75], 0.2);
        context.addSeat([0, 0.45, 0.75], { backless: true });
    });

/** The finer parts of a scroll rack, drawn only where detail allows. */
const drawScrollRackDetails = (
    context: ChunkContext,
    length: number,
    half: number,
    columns: number,
    scrolls: Vec2[],
): void => {
    const { mesh } = context;
    // A cornice and a plinth, a stone seal on each scroll's end and a bronze tag under each cubby.
    mesh.box('amberWood', [-half - 0.04, 2.1, -0.22], [half + 0.04, 2.18, 0.16]);
    mesh.box('amberWood', [-half - 0.02, 0, -0.2], [half + 0.02, 0.07, 0.14]);
    for (const [x, y] of scrolls) {
        mesh.cylinder('amberParchment', [x, 0.085], 0.02, [y - 0.04, y + 0.04], { segments: 5 });
        rivet(mesh, 'amberClay', [x + 0.03, y + 0.02, 0.115], 0.014);
    }
    for (let column = 0; column < columns; column++)
        mesh.box(
            'amberBronze',
            [-half + (column + 0.5) * (length / columns) - 0.025, 0.31, 0.12],
            [-half + (column + 0.5) * (length / columns) + 0.025, 0.325, 0.125],
        );
};

/** A rack of pigeonholes `length` along x against a wall, facing +z, each holding a scroll end-on, a few left empty or spilling. */
export const addScrollRack = (context: ChunkContext, placement: PropPlacement, length = 2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const rows = 6;
        const columns = Math.round(length / 0.25);
        mesh.box('amberWood', [-half, 0, -0.18], [half, 2.1, -0.12]);
        for (let row = 0; row <= rows; row++)
            mesh.box('amberWood', [-half, row * 0.33, -0.18], [half, row * 0.33 + 0.025, 0.12]);
        for (let column = 0; column <= columns; column++)
            mesh.box(
                'amberWood',
                [-half + column * (length / columns) - 0.012, 0, -0.18],
                [-half + column * (length / columns) + 0.012, 2.0, 0.12],
            );
        const scrolls: Vec2[] = [];
        for (let row = 0; row < rows; row++)
            for (let column = 0; column < columns; column++)
                if (random.chance(0.35)) {
                    const x = -half + (column + 0.5) * (length / columns);
                    mesh.cylinder('amberParchment', [x, 0.08], 0.045, [row * 0.33 + 0.04, row * 0.33 + 0.12], {
                        segments: 6,
                    });
                    scrolls.push([x, row * 0.33 + 0.08]);
                }
        context.withDetail('rackFittings', () => drawScrollRackDetails(context, length, half, columns, scrolls));
        context.addBoxCollider({ x0: -half, z0: -0.2, x1: half, z1: 0.14 });
    });

/** The finer parts of a well head, drawn only where detail allows. */
const drawWellHeadDetails = (context: ChunkContext, radius: number): void => {
    const { mesh } = context;
    // Coping stones over the wall's top, courses of dressed blocks on its face, a crank on the windlass,
    // a rope coiled round it, a pulley, and braces and caps on the posts.
    mesh.lathe(
        'amberStone',
        [0, 0.8, 0],
        [
            [radius - 0.2, 0],
            [radius + 0.03, 0],
            [radius + 0.03, 0.05],
            [radius - 0.2, 0.05],
        ],
        12,
    );
    for (const y of [0.2, 0.4, 0.6]) band(mesh, 'amberDarkStone', [0, y, 0], radius, 0.01 * 2);
    for (let block = 0; block < 12; block++) {
        const turn = ((block + 0.5) / 12) * Math.PI * 2;
        mesh.orientedBox(
            'amberSand',
            [Math.cos(turn) * radius, 0.1 + (block % 2) * 0.2, Math.sin(turn) * radius],
            [0.02, 0.1, 0.22],
            [0, -turn, 0],
        );
    }
    mesh.tube('amberBronze', [radius, 1.65, 0], [radius + 0.16, 1.65, 0.05], 0.015, 5);
    mesh.tube('amberBronze', [radius + 0.16, 1.65, 0.05], [radius + 0.16, 1.65, 0.2], 0.015, 5);
    mesh.sphere('amberWood', [radius + 0.16, 1.65, 0.22], 0.03, 6);
    mesh.tube('rope', [-0.25, 1.65, 0], [0.25, 1.65, 0], 0.05, 8);
    mesh.torus('amberBronze', [0, 1.65, 0], 0.07, 0.01, { axis: 'x' });
    for (const x of [-radius, radius]) {
        mesh.tube('amberBronze', [x, 0.8, 0], [x + (x > 0 ? -0.12 : 0.12), 1.2, 0], 0.012, 5);
        mesh.sphere('amberBronze', [x, 1.72, 0], 0.04, 6);
    }
};

/** A well-head of dressed stone: a ring of blocks round a black shaft, a bronze windlass across it, a bucket on a chain. */
export const addWellHead = (context: ChunkContext, placement: PropPlacement, radius = 0.7): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.lathe(
            'amberStone',
            [0, 0, 0],
            [
                [radius - 0.18, 0],
                [radius, 0],
                [radius, 0.8],
                [radius - 0.18, 0.8],
            ],
            12,
        );
        mesh.cylinder('amberFloor', [0, 0], radius - 0.18, [0.7, 0.71], { segments: 12 });
        context.withDetail('wellMasonry', () => drawWellHeadDetails(context, radius));
        for (const x of [-radius, radius]) mesh.box('amberBronze', [x - 0.05, 0.8, -0.05], [x + 0.05, 1.7, 0.05]);
        mesh.tube('amberBronze', [-radius, 1.65, 0], [radius, 1.65, 0], 0.04, 8);
        if (random.chance(0.6)) {
            mesh.tube('amberBronze', [0, 1.65, 0], [0, 1.0, 0], 0.006, 3);
            mesh.cylinder('amberClay', [0, 0], 0.1, [0.85, 1.0], { segments: 8, topRadius: 0.12 });
            context.withDetail('wellBucket', () => {
                band(mesh, 'amberBronze', [0, 0.99, 0], 0.12, 0.007 * 2);
                band(mesh, 'amberBronze', [0, 0.87, 0], 0.102, 0.007 * 2);
                mesh.torus('amberBronze', [0, 1.0, 0], 0.12, 0.006, { axis: 'x', arc: Math.PI });
            });
        }
        context.addCircleCollider([0, 0], radius + 0.05);
        context.addSurface({ x0: -radius, z0: -radius, x1: radius, z1: radius }, 0.8, 'seat');
    });

/** The finer parts of a brazier, drawn only where detail allows. */
const drawBrazierDetails = (context: ChunkContext, radius: number): void => {
    const { mesh } = context;
    // A bead round the rim, a ring bracing the legs, hoof feet, two ring handles and lumps of old charcoal.
    band(mesh, 'amberBronze', [0, 0.75, 0], radius - 0.02, 0.015 * 2);
    band(mesh, 'amberBronze', [0, 0.28, 0], radius * 0.62, 0.012 * 2);
    for (let leg = 0; leg < 3; leg++) {
        const angle = (leg / 3) * Math.PI * 2;
        mesh.cylinder(
            'amberBronze',
            [Math.sin(angle) * radius * 0.8, Math.cos(angle) * radius * 0.8],
            0.03,
            [0, 0.02],
            { segments: 6 },
        );
    }
    for (const side of [-1, 1]) {
        mesh.torus('amberBronze', [side * (radius + 0.04), 0.7, 0], 0.045, 0.01, { axis: 'x' });
        rivet(mesh, 'amberBronze', [side * (radius - 0.01), 0.72, 0], 0.016);
    }
    for (let lump = 0; lump < 7; lump++) {
        const turn = lump * 2.4;
        const reach = radius * 0.35 * ((lump % 3) / 2);
        mesh.orientedBox(
            'amberDarkStone',
            [Math.cos(turn) * reach, 0.72 + (lump % 2) * 0.02, Math.sin(turn) * reach],
            [0.07, 0.05, 0.06],
            [lump, turn, 0],
            0.01,
        );
    }
};

/** A bronze brazier bowl on three legs, cold: a shallow dish heaped with ash and old charcoal. A thing to walk round, not a lamp. */
export const addBrazier = (context: ChunkContext, placement: PropPlacement, radius = 0.45): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        for (let leg = 0; leg < 3; leg++) {
            const angle = (leg / 3) * Math.PI * 2;
            mesh.tube(
                'amberBronze',
                [Math.sin(angle) * radius * 0.4, 0.6, Math.cos(angle) * radius * 0.4],
                [Math.sin(angle) * radius * 0.8, 0, Math.cos(angle) * radius * 0.8],
                0.02,
                5,
            );
        }
        mesh.lathe(
            'amberBronze',
            [0, 0.55, 0],
            [
                [0, 0],
                [radius * 0.6, 0.03],
                [radius, 0.2],
                [radius - 0.04, 0.2],
                [radius * 0.55, 0.07],
                [0, 0.07],
            ],
            14,
        );
        mesh.sphere('amberFloor', [0, 0.65, 0], radius * 0.6, 7);
        context.withDetail('brazierFittings', () => drawBrazierDetails(context, radius));
        context.addCircleCollider([0, 0], radius + 0.02);
    });
