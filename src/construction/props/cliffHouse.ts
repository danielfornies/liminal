import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { archHead, archOpening } from '../elements/facadeSite';
import { hangCurtain, layVineRoof, type RoofRib } from '../elements/vines';
import { addClayPot, addDishLamp } from './conventProps';

/**
 * The houses of the convent that are built on to its cliff, one over another: thick white walls with round corners, small
 * arched windows with shutters, a vault for a roof and a vine over the terrace.
 */

const walls: MaterialKey = 'conventWhite';

/** An outline in the plane of a front, `[across, up]`, filled from `back` to `front` before the front. */
export const fillOutline = (
    { mesh }: ChunkContext,
    material: MaterialKey,
    outline: readonly Vec2[],
    [back, front]: Vec2,
    bevel = 0,
): void =>
    mesh.withFrame({ position: [0, 0], turns: 3 }, () =>
        mesh.extrudeSide(
            material,
            outline.map(([across, up]): Vec2 => [-across, up]),
            [back, front],
            bevel,
        ),
    );

/** An arched door or window of a front, `middle` and `wide` along it, from `bottom` to where its arch springs, in the convent's stone or its own `trim`. */
export type Opening = {
    middle: number;
    wide: number;
    bottom: number;
    springing: number;
    filling: MaterialKey;
    trim?: MaterialKey;
};

/** An opening in a wall whose face is at `z`: a deep surround of plaster, whatever fills it at the back of that, and a sill. */
export const addOpening = (
    context: ChunkContext,
    z: number,
    { middle, wide, bottom, springing, filling, trim = 'conventStone' }: Opening,
): void => {
    const { mesh } = context;
    const span = (by: number): Vec2 => [middle - wide / 2 - by, middle + wide / 2 + by];
    fillOutline(context, filling, archOpening('round', span(0.02), [bottom, springing], 14), [z, z + 0.012]);
    const [inner, outer] = [archHead('round', span(0), springing, 14), archHead('round', span(0.13), springing, 14)];
    fillOutline(
        context,
        trim,
        [
            [inner[0][0], bottom],
            ...inner,
            [inner[inner.length - 1][0], bottom],
            [outer[outer.length - 1][0], bottom],
            ...outer.toReversed(),
            [outer[0][0], bottom],
        ],
        [z, z + 0.1],
    );
    if (bottom > 0.3)
        mesh.box(trim, [middle - wide / 2 - 0.18, bottom - 0.09, z], [middle + wide / 2 + 0.18, bottom, z + 0.16]);
};

/** What stands on a door of boards that fills an opening: two rails across it, the straps of its hinges, and a ring to pull it by. */
export const addDoorIrons = (
    { mesh }: ChunkContext,
    paint: MaterialKey,
    { middle, wide, springing }: Opening,
): void => {
    const half = wide / 2 - 0.05;
    for (const up of [0.22, springing - 0.12]) {
        mesh.box(paint, [middle - half, up, 0.012], [middle + half, up + 0.15, 0.034]);
        mesh.box('terraceIron', [middle - half, up + 0.055, 0.034], [middle + half * 0.4, up + 0.095, 0.046]);
    }
    const [x, y] = [middle + half - 0.09, 1.02];
    mesh.box('terraceIron', [x - 0.03, y - 0.05, 0.012], [x + 0.03, y + 0.07, 0.022]);
    const ring = Array.from({ length: 8 }, (_, step): Vec2 => {
        const angle = (step / 7) * Math.PI * 2;
        return [x + Math.sin(angle) * 0.05, y - 0.02 + Math.cos(angle) * 0.05];
    });
    for (let step = 1; step < ring.length; step++)
        mesh.tube('terraceIron', [...ring[step - 1], 0.034], [...ring[step], 0.034], 0.008, 3);
};

/** A pair of louvred shutters folded back against the wall either side of a window. */
export const addShutters = ({ mesh }: ChunkContext, z: number, { middle, wide, bottom, springing }: Opening): void => {
    const top = springing + wide * 0.32;
    for (const side of [-1, 1]) {
        const at = middle + side * (wide / 2 + 0.34);
        mesh.box('doorTeal', [at - 0.19, bottom, z + 0.02], [at + 0.19, top, z + 0.05]);
        for (let up = bottom + 0.09; up < top - 0.05; up += 0.095)
            mesh.box('doorTeal', [at - 0.15, up, z + 0.05], [at + 0.15, up + 0.05, z + 0.066]);
    }
};

/** A long balcony over the drop, `half` its length either way, its floor `floor` up, on two brackets. */
export const addBalcony = ({ mesh }: ChunkContext, half: number, floor: number): void => {
    mesh.roundedBox('conventStone', [-half, floor - 0.15, 0], [half, floor, 1], 0.03);
    for (const x of [-half + 0.4, half - 0.4])
        mesh.extrudeSide(
            'conventStone',
            [
                [0.06, floor - 0.15],
                [0.8, floor - 0.15],
                [0.06, floor - 0.62],
            ],
            [x - 0.07, x + 0.07],
        );
    const bars = Math.round((half * 2) / 0.13);
    for (let bar = 0; bar <= bars; bar++) {
        const x = -half + 0.05 + (bar / bars) * (half * 2 - 0.1);
        mesh.tube('terraceIron', [x, floor, 0.94], [x, floor + 0.92, 0.94], 0.008, 3);
    }
    for (const up of [0.08, 0.92]) {
        for (const x of [-half + 0.05, half - 0.05])
            mesh.tube('terraceIron', [x, floor + up, 0.08], [x, floor + up, 0.94], 0.016, 4);
        mesh.tube('terraceIron', [-half + 0.05, floor + up, 0.94], [half - 0.05, floor + up, 0.94], 0.018, 5);
    }
};

/** The size of a house on the cliff: half as wide as it stands, how high its walls go, and whether another stands on its roof. */
export type CliffHouse = { half: number; storeys: 1 | 2 };

const storey = 3.05;

/** The little house on the roof, a vault for its own, and before it a terrace with a vine over it. */
const addRoofHouse = (context: ChunkContext, half: number, floor: number): void => {
    const { mesh, random } = context;
    const [middle, wide, back, front] = [half - 1.35, 1.25, -3, -1.15];
    const vault = archOpening('round', [middle - wide, middle + wide], [floor - 0.1, floor + 1.55], 16);
    fillOutline(context, walls, vault, [back, front]);
    for (const x of [middle - 0.5, middle + 0.5])
        addOpening(context, front, {
            middle: x,
            wide: 0.55,
            bottom: floor + 0.7,
            springing: floor + 1.3,
            filling: 'inkBlack',
        });
    for (const [from, to] of [
        [
            [-half, -2.6],
            [-half + 0.22, 0.1],
        ],
        [
            [-half, -0.12],
            [half, 0.1],
        ],
        [
            [half - 0.22, front],
            [half, 0.1],
        ],
    ])
        mesh.roundedBox(walls, [from[0], floor - 0.05, from[1]], [to[0], floor + 0.62, to[1]], 0.05);
    const [low, high] = [-half + 0.12, middle - wide - 0.15];
    if (high - low < 1) return;

    const ribs = [low, (low + high) / 2, high].map(
        (x): RoofRib => [
            [x, floor + 2.25, -2.5],
            [x, floor + 2.2, 0],
        ],
    );
    for (const [near, far] of ribs) mesh.taperedTube('chestnutPole', near, far, [0.05, 0.045], 6);
    for (const x of [low, high])
        mesh.taperedTube('chestnutPole', [x, floor, 0], [x, floor + 2.25, 0], [0.055, 0.045], 6);
    layVineRoof(context, random.chance(0.5) ? 'flowering' : 'vine', ribs, { hangs: 0.7 });
};

/**
 * A house of the convent built on to the rock behind the frame, its front at the frame's own line: a door that nobody has
 * opened from this side, windows over a balcony, and where it is high enough another house on its roof.
 */
export const addCliffHouse = (
    context: ChunkContext,
    { position, yaw }: { position: Vec2; yaw: number },
    { half, storeys }: CliffHouse,
): void =>
    context.withFrame({ position, turns: 0, decay: 'whole', pose: { yaw } }, () => {
        const { mesh, random } = context;
        const top = storeys * storey + 0.15;
        mesh.roundedBox(walls, [-half, -0.6, -2.8], [half, top, 0], 0.09);
        // A moulding of plaster all along under the roof.
        mesh.roundedBox('conventStone', [-half - 0.07, top - 0.16, -2.8], [half + 0.07, top - 0.03, 0.08], 0.03);
        const doorAt = random.chance(0.5) ? -half * 0.42 : half * 0.42;
        const door: Opening = { middle: doorAt, wide: 1.05, bottom: 0, springing: 1.7, filling: 'doorTeal' };
        addOpening(context, 0, door);
        addDoorIrons(context, 'doorTeal', door);
        mesh.box('conventStone', [doorAt - 0.75, -0.3, 0], [doorAt + 0.75, 0.06, 0.34]);
        addOpening(context, 0, { middle: -doorAt, wide: 0.72, bottom: 1, springing: 1.75, filling: 'inkBlack' });
        if (storeys > 1) {
            const windows = half > 3 ? 3 : 2;
            const lit = random.integer(0, windows * 2);
            for (let window = 0; window < windows; window++) {
                const middle = (window - (windows - 1) / 2) * ((half * 2 - 0.9) / windows);
                const filling = window === lit ? 'litWindow' : 'inkBlack';
                const opening = {
                    middle,
                    wide: 0.82,
                    bottom: storey + 0.12,
                    springing: storey + 1.5,
                    filling,
                } as const;
                addOpening(context, 0, opening);
                addShutters(context, 0, opening);
            }
            addBalcony(context, half - 0.25, storey + 0.06);
        }
        addRoofHouse(context, half, top);
        const side = doorAt > 0 ? -1 : 1;
        hangCurtain(context, 'bougainvillea', {
            from: [side * (half - 0.55), top + 0.35, 0.06],
            facing: [0, 1],
            wide: 1.9,
            long: top * random.range(0.6, 0.85),
        });
        for (const x of [doorAt - 0.95, doorAt + 0.95])
            addClayPot(context, { position: [x, 0.32], turns: 0 }, { leaves: 'leaf', size: 0.2 });
        addDishLamp(context, { position: [doorAt + side * 0.85, 0], turns: 0 }, 2.3);
        context.addBoxCollider({ x0: -half, z0: -2.8, x1: half, z1: 0.05 }, { top: top + 3 });
    });

/** How far the front of a house looks to either side of its middle, for whatever keeps clear of it. */
export const houseReach = ({ half }: CliffHouse): number => half + 0.3;
