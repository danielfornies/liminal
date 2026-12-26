import type { MaterialKey } from '../materials/materialCatalog';

/**
 * What streets and squares are paved with, the oldest first. Where two meet, the later has been laid over the earlier and
 * is worn through in a ragged edge: tar over bricks, and bricks over cobbles.
 */
const pavings = [
    'cobbleStreet',
    'cobbleAlley',
    'herringboneGrey',
    'herringboneRed',
    'blockHerringbone',
    'blockPaving',
    'blockTerrazzo',
    'alleyAsphalt',
    'wetAsphalt',
] as const satisfies readonly MaterialKey[];

/**
 * The loose grounds, the firmest first. Where two run into one another, the looser lies over the firmer and thins out
 * across it. Whatever is not listed, such as paving or rock, lies under all of them and never spreads.
 */
const looseSoils = [
    'fairGround',
    'parkGround',
    'slagGround',
    'hellAsh',
    'swampMud',
    'cornEarth',
    'forestFloor',
    'downsTurf',
    'grass',
    'gardenMoss',
    'heavenLawn',
    'seaShingle',
    'canyonSand',
    'sand',
    'blackSand',
    'beachSand',
    'seaRipples',
    'seaSilt',
    'abyssSilt',
    'winterSnow',
] as const satisfies readonly MaterialKey[];

const loose: ReadonlySet<MaterialKey> = new Set(looseSoils);
const order = new Map<MaterialKey, number>([...pavings, ...looseSoils].map((soil, index) => [soil, index]));

/** Whether a ground is loose: it spreads over what lies beside it, however the line between chunks runs. */
export const isLoose = (soil: MaterialKey): boolean => loose.has(soil);

/** Where a ground comes in the order they are laid over one another, the undermost first. */
export const layingOrder = (soil: MaterialKey): number => order.get(soil) ?? -1;

/** Orders grounds from what lies undermost to what lies on top of all the others. */
export const undermostFirst = (a: MaterialKey, b: MaterialKey): number =>
    layingOrder(a) - layingOrder(b) || (a < b ? -1 : a > b ? 1 : 0);

/** Whether a ground runs in over a floor of `under` beside it, wherever the way between them is open. */
export const runsOver = (ground: MaterialKey, under: MaterialKey): boolean =>
    isLoose(ground) || (order.has(ground) && order.has(under) && layingOrder(ground) > layingOrder(under));
