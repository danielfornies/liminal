import { likenesses } from './likenesses';

/**
 * The photographs of real surfaces the generators lay at their real size, each a CC0 texture from Poly Haven:
 * its `asset` id there and the metres one image covers. Wood is photographed with its `grain` running down
 * the image. Those of the {@link likenesses} are wrapped round a thing rather than laid. `scripts/photos/import.ts` fetches each into `public/textures/<name>/`; `surfacePhotos.ts` reads
 * them.
 */
export const photoCatalog = {
    ...likenesses,
    /** A worn concrete floor, lending only its scuffs to the `wear` option. */
    wear: { asset: 'concrete_floor_worn_001', meters: 3 },
    /** Flat-sawn oak. */
    oak: { asset: 'oak_veneer_01', meters: 1.83, grain: true },
    /** Grey timber split and checked by years out of doors. */
    weatheredWood: { asset: 'rough_wood', meters: 0.5, grain: true },
    /** Pine needles, twigs and fallen leaves over dark earth. */
    forestFloor: { asset: 'forest_leaves_04', meters: 1.5 },
    /** Short grass and clover, earth showing between. */
    grass: { asset: 'leafy_grass', meters: 2 },
    /** Fine grey gravel, packed. */
    gravel: { asset: 'gravel_floor_02', meters: 2 },
    /** Dry sand, trodden. */
    sand: { asset: 'dense_sand', meters: 1.8 },
    /** Tilled earth, crumbled into clods. */
    soil: { asset: 'farm_soil', meters: 2 },
    /** Weathered rock, pale, pitted and fissured. */
    rock: { asset: 'rock_boulder_dry', meters: 1.8 },
    /** A cliff of dark rock, split along its joints and flaked. */
    cliff: { asset: 'dark_rock', meters: 2.42 },
    /** Thin stones laid dry, one course on another. */
    dryStone: { asset: 'stacked_stone_wall', meters: 2 },
    /** Plaster trowelled by hand and painted over, its strokes showing. */
    plaster: { asset: 'painted_plaster_wall', meters: 2 },
    /** Loop-pile carpet, trodden and grubby. */
    carpet: { asset: 'dirty_carpet', meters: 0.6 },
    /** Coarse cloth, its threads over and under one another. */
    hessian: { asset: 'hessian_230', meters: 0.27 },
    /** Steel rusted right over, in scales and runs. */
    rust: { asset: 'rust_coarse_01', meters: 2.2 },
    /** Smooth cast concrete, its pores and blowholes open. */
    concrete: { asset: 'concrete_wall_008', meters: 2.71 },
    /** Concrete washed while it set, so its pebbles stand out of it. */
    pebbledConcrete: { asset: 'gravel_embedded_concrete', meters: 2 },
    /** Worn asphalt, its stones showing. */
    asphalt: { asset: 'asphalt_01', meters: 2.08 },
    /** Wet brown mud, churned into lumps. */
    mud: { asset: 'brown_mud_03', meters: 1.3 },
    /** The deep-furrowed bark of an old willow, its furrows running down the image. */
    bark: { asset: 'bark_willow_02', meters: 2.15 },
    /** Powder snow, wind-pocked and untrodden. */
    snow: { asset: 'snow_02', meters: 2 },
    /** Snow trodden into a trail of footprints. */
    troddenSnow: { asset: 'snow_01', meters: 2 },
} as const satisfies Record<string, { asset: string; meters: number; grain?: true }>;

export type PhotoName = keyof typeof photoCatalog;

/** The photographs of wood, to cut boards from. */
export type WoodPhoto = {
    [Name in PhotoName]: (typeof photoCatalog)[Name] extends { grain: true } ? Name : never;
}[PhotoName];
