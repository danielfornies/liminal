import type { Vec2 } from '../types/geometry';
import type { ZoneId } from '../types/world';

/**
 * What shape the halls of each built place are. Every hall is laid on the same square, so left alone all of them are the
 * same box, whatever stands in it. Each place cuts that box down in its own way (`construction/elements/roomShape.ts`):
 * the baths to rounds and exedrae, the sewers to tanks, the amber halls to steps, the catacombs to what the picks left.
 */

/**
 * How a mass is cut. In a corner: hollowed `round`, swelling as a `drum`, `canted` across it, in three `faceted` planes,
 * `stepped` in and out, a square `block`, `hewn` rough, or a slow `wave`. Along a wall the same: `niches` are round-headed
 * recesses in a thickness of wall, and `saw` a row of slants that all lean one way.
 */
export type ShapeForm =
    'round' | 'drum' | 'canted' | 'faceted' | 'stepped' | 'block' | 'hewn' | 'wave' | 'niches' | 'saw';

type FormOdds = Partial<Record<ShapeForm, number>>;

/** How a place shapes its halls: how likely each corner and each wall is to be cut, how, and by how much, in metres. */
export type ZoneShape = {
    corners?: { odds: number; forms: FormOdds; reach: Vec2 };
    walls?: { odds: number; forms: FormOdds; length: Vec2; depth: Vec2 };
};

/**
 * Each place's shape. Those with none are cut from rock, are laid out by plans or lines of their own, stand between glass,
 * or lie under the sky.
 */
export const roomShapes: Partial<Record<ZoneId, ZoneShape>> = {
    // Rounds and exedrae, as in the baths of Rome.
    spa: {
        corners: { odds: 0.85, forms: { round: 1 }, reach: [2.8, 4.6] },
        walls: { odds: 0.45, forms: { niches: 1 }, length: [4, 7.5], depth: [1, 1.5] },
    },
    // Walls the water might have worn: nothing straight, and no two swellings alike.
    nightPools: {
        corners: { odds: 0.75, forms: { wave: 2, drum: 1 }, reach: [2, 4.2] },
        walls: { odds: 0.6, forms: { wave: 1 }, length: [5, 9], depth: [1, 1.9] },
    },
    // Smooth white drums and hollows, too large, for no reason.
    poolrooms: {
        corners: { odds: 0.7, forms: { drum: 1.4, round: 1 }, reach: [2.4, 5] },
        walls: { odds: 0.5, forms: { drum: 1 }, length: [3.4, 6.5], depth: [1.2, 2.4] },
    },
    // Boxed-in shafts wherever a pipe had to go up.
    service: {
        corners: { odds: 0.5, forms: { block: 1 }, reach: [1.1, 2.6] },
        walls: { odds: 0.6, forms: { block: 1 }, length: [2.4, 4], depth: [0.9, 1.5] },
    },
    // Boarding across every corner, as in a hut.
    sauna: {
        corners: { odds: 0.9, forms: { canted: 1 }, reach: [1.6, 3] },
        walls: { odds: 0.25, forms: { canted: 1 }, length: [3, 5], depth: [0.9, 1.2] },
    },
    // Meeting rooms nobody can find the door of, partitioned off the corners of the floor.
    office: {
        corners: { odds: 0.5, forms: { block: 3, canted: 1 }, reach: [2.4, 4.4] },
        walls: { odds: 0.25, forms: { block: 1 }, length: [3, 5], depth: [1, 1.8] },
    },
    // Canted bays, and a chimney breast between them.
    hotel: {
        corners: { odds: 0.6, forms: { canted: 1 }, reach: [1.2, 2.2] },
        walls: { odds: 0.5, forms: { canted: 1 }, length: [3, 4.6], depth: [0.9, 1.1] },
    },
    // Octagons, with recesses for statues.
    palace: {
        corners: { odds: 0.95, forms: { canted: 1 }, reach: [2.4, 3.8] },
        walls: { odds: 0.4, forms: { niches: 1 }, length: [2.7, 5.2], depth: [1, 1.3] },
    },
    // Whole towers of concrete let down into the corners of the hall.
    brutalist: {
        corners: { odds: 0.6, forms: { block: 2, faceted: 1 }, reach: [2.4, 5] },
        walls: { odds: 0.5, forms: { saw: 1, block: 1 }, length: [4, 8.4], depth: [1, 2] },
    },
    // Corners swept for whatever turns in them.
    parking: {
        corners: { odds: 0.6, forms: { round: 1 }, reach: [3, 5.5] },
        walls: { odds: 0.3, forms: { drum: 1 }, length: [2.4, 3.6], depth: [0.9, 1.4] },
    },
    // Slants and teeth, as a sign maker would do it.
    arcade: {
        corners: { odds: 0.6, forms: { saw: 1, canted: 1 }, reach: [2, 3.8] },
        walls: { odds: 0.6, forms: { saw: 1 }, length: [4, 8], depth: [0.9, 1.3] },
    },
    // Round tanks of brick, with the mouths of older pipes bricked up round them.
    sewer: {
        corners: { odds: 1, forms: { round: 1 }, reach: [4, 6.8] },
        walls: { odds: 0.35, forms: { niches: 1 }, length: [2.6, 5], depth: [1, 1.4] },
    },
    // Setbacks, one inside another, as in a temple of mud brick.
    amberHalls: {
        corners: { odds: 0.85, forms: { stepped: 1 }, reach: [2.4, 4.6] },
        walls: { odds: 0.55, forms: { stepped: 1 }, length: [3.8, 7], depth: [1, 1.7] },
    },
    // Slabs set back from one another, larger than any use for them.
    megastructure: {
        corners: { odds: 0.5, forms: { block: 1, stepped: 1 }, reach: [2.6, 5.4] },
        walls: { odds: 0.5, forms: { block: 1 }, length: [5, 9], depth: [1.1, 2.6] },
    },
    // Panels let across the corners of the cold hall.
    mainframe: { corners: { odds: 0.5, forms: { faceted: 1 }, reach: [1.4, 2.4] } },
    // Temporary walls, all put up at a slant by somebody in a hurry.
    furnitureStore: {
        corners: { odds: 0.35, forms: { faceted: 1, block: 1 }, reach: [1.8, 3.4] },
        walls: { odds: 0.6, forms: { saw: 1, canted: 1 }, length: [4, 7], depth: [0.9, 1.8] },
    },
    // The bays of a booth, all round the hall.
    fairHall: {
        corners: { odds: 0.7, forms: { faceted: 1, round: 1 }, reach: [1.8, 3.4] },
        walls: { odds: 0.4, forms: { drum: 1 }, length: [2.6, 4], depth: [0.9, 1.3] },
    },
    // The many sides of an apse, and chapels between the buttresses.
    cathedral: {
        corners: { odds: 0.8, forms: { faceted: 1 }, reach: [2.6, 4.6] },
        walls: { odds: 0.55, forms: { niches: 1 }, length: [4.8, 7.6], depth: [1.1, 1.6] },
    },
    // Towers in the corners, round as candles.
    celestial: {
        corners: { odds: 0.85, forms: { drum: 1 }, reach: [1.6, 3] },
        walls: { odds: 0.5, forms: { wave: 1 }, length: [4, 7], depth: [0.9, 1.4] },
    },
    // As far as they dug before they stopped.
    catacombs: {
        corners: { odds: 0.95, forms: { hewn: 1 }, reach: [2.4, 5.4] },
        walls: { odds: 0.8, forms: { hewn: 1 }, length: [3.4, 7.5], depth: [0.9, 1.9] },
    },
    // Black planes at no angle that helps.
    club: {
        corners: { odds: 0.75, forms: { faceted: 2, saw: 1 }, reach: [2, 4.4] },
        walls: { odds: 0.35, forms: { saw: 1 }, length: [3.4, 6], depth: [0.9, 1.4] },
    },
    // Cupboards built in between the windows.
    school: {
        corners: { odds: 0.45, forms: { block: 1 }, reach: [1.4, 2.8] },
        walls: { odds: 0.5, forms: { block: 1 }, length: [3, 6], depth: [0.9, 1.1] },
    },
    // Walls put up for one picture, and a corner taken off here and there to hang another across it.
    gallery: {
        corners: { odds: 0.45, forms: { canted: 1 }, reach: [2.4, 4.8] },
        walls: { odds: 0.4, forms: { block: 1 }, length: [4, 7], depth: [0.9, 1.2] },
    },
    // Housings for machines that were taken out, or are still in there.
    works: {
        corners: { odds: 0.5, forms: { drum: 1, block: 1 }, reach: [1.8, 3.8] },
        walls: { odds: 0.35, forms: { drum: 1, block: 1 }, length: [2.6, 5], depth: [1, 1.8] },
    },
};
