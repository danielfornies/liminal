import { rectAround } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFacePoint } from '../edgeFrame';

/** How high a deck's boards stand over the floor plane: just proud of the coping, clear of the water. */
export const deckTop = 0.06;

/**
 * A low deck of timber laid on the floor and out over the water, its boards `deckTop` above the plane and
 * its sides dropping a hand's breadth under the surface. Walked on, and kept clear of furniture.
 */
export const addDeck = (context: ChunkContext, rect: Rect): void => {
    context.mesh.box('amberWood', [rect.x0, -0.3, rect.z0], [rect.x1, deckTop, rect.z1], ['bottom']);
    context.addFloorRegion(rect, deckTop);
    context.placement.reserve(rect);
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
        const top = make === 'block' ? seat + 0.04 : make === 'cushioned' ? seat + 0.07 : seat;
        const back = make === 'backed';
        context.addBoxCollider({ x0: -half, z0: -0.3, x1: half, z1: 0.3 });
        context.addSeat([-half / 2, top, back ? 0.05 : 0], { span: half / 2 - 0.3, backless: !back });
        context.addSeat([half / 2, top, back ? 0.05 : 0], { span: half / 2 - 0.3, backless: !back });
    });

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
    context.addBoxCollider({ x0: x - half, z0: z - half, x1: x + half, z1: z + half });
    context.placement.reserve(rectAround([x, z], half + 0.5));
    return height;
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
                mesh.orientedBox(
                    'amberSack',
                    [x, 0.14 + row * 0.26, random.range(-0.05, 0.05)],
                    [0.5, 0.26, 0.34],
                    [0, random.range(-0.2, 0.2), random.range(-0.08, 0.08)],
                    0.1,
                );
            }
        context.addBoxCollider({ x0: -0.9, z0: -0.25, x1: 0.9, z1: 0.25 }, { top: 0.9 });
    });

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
        context.addBoxCollider({ x0: -half - 0.15, z0: -0.4, x1: half + 0.15, z1: 0.55 });
        context.addSeat([0, 0.42, 0.5], { backless: true });
    });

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
        context.addBoxCollider({ x0: -half, z0: -0.35, x1: half, z1: 0.38 });
        context.addCircleCollider([0, 0.75], 0.2);
        context.addSeat([0, 0.45, 0.75], { backless: true });
    });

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
        for (let row = 0; row < rows; row++)
            for (let column = 0; column < columns; column++)
                if (random.chance(0.35))
                    mesh.cylinder(
                        'amberParchment',
                        [-half + (column + 0.5) * (length / columns), 0.08],
                        0.045,
                        [row * 0.33 + 0.04, row * 0.33 + 0.12],
                        { segments: 6 },
                    );
        context.addBoxCollider({ x0: -half, z0: -0.2, x1: half, z1: 0.14 });
    });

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
        for (const x of [-radius, radius]) mesh.box('amberBronze', [x - 0.05, 0.8, -0.05], [x + 0.05, 1.7, 0.05]);
        mesh.tube('amberBronze', [-radius, 1.65, 0], [radius, 1.65, 0], 0.04, 8);
        if (random.chance(0.6)) {
            mesh.tube('amberBronze', [0, 1.65, 0], [0, 1.0, 0], 0.006, 3);
            mesh.cylinder('amberClay', [0, 0], 0.1, [0.85, 1.0], { segments: 8, topRadius: 0.12 });
        }
        context.addCircleCollider([0, 0], radius + 0.05);
        context.addSurface({ x0: -radius, z0: -radius, x1: radius, z1: radius }, 0.8, 'seat');
    });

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
        context.addCircleCollider([0, 0], radius + 0.02);
    });
