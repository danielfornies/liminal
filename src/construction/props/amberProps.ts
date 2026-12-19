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
