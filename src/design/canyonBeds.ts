import type { MaterialKey } from '../materials/materialCatalog';
import { hash, valueNoise } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import type { ZoneDefinition } from '../types/zones';

/** The beds the canyon's rock is laid down in. The rooms that are built and their likeness from afar are cut from the same ones. */

/** The rock that pairs with each canyon wall finish in the tiers above it. */
const companion: Partial<Record<MaterialKey, MaterialKey>> = {
    canyonRock: 'canyonRockPale',
    canyonRockViolet: 'canyonRockBuff',
    canyonRockBuff: 'canyonRockViolet',
};

/**
 * The finishes of a canyon wall's tiers, one above the other: the zone's wall and the rock that goes with
 * it, so a wing done out in another finish is cut from another stone.
 */
export const strataOf = ({ info }: { info: { zone: Pick<ZoneDefinition, 'materials'> } }): MaterialKey[] => {
    const { wallLower, wallUpper } = info.zone.materials;
    const pair = [wallLower, companion[wallLower] ?? wallUpper];
    return pair.filter((material, index) => pair.indexOf(material) === index);
};

/** The most the canyon's walls rise above its floor, in metres. */
export const highestRim = 28;

/** How high over the floor each bed of the canyon's rock ends, in metres. They dip and rise together over a long way. */
export const bedTops = [6.8, 11.2, 15.4, 20.4, 24.2, highestRim] as const;
const bedDip = { by: 1.1, over: 34 } as const;

/** How much higher the beds lie at a point of the world. */
export const bedDipAt = (worldSeed: number, [x, z]: Vec2): number =>
    bedDip.by * valueNoise(x / bedDip.over, z / bedDip.over, hash(worldSeed, 'canyon beds'));
