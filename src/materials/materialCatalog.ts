import type { Vec2 } from '../types/geometry';
import { agedMaterials } from './catalog/agedMaterials';
import { airfieldMaterials } from './catalog/airfieldMaterials';
import { amberMaterials } from './catalog/amberMaterials';
import { artMaterials } from './catalog/artMaterials';
import { backlitMaterials } from './catalog/backlitMaterials';
import { bathMaterials } from './catalog/bathMaterials';
import { cityMaterials } from './catalog/cityMaterials';
import { clubMaterials } from './catalog/clubMaterials';
import { conventMaterials } from './catalog/conventMaterials';
import { coreMaterials } from './catalog/coreMaterials';
import { depotMaterials } from './catalog/depotMaterials';
import { dreamMaterials } from './catalog/dreamMaterials';
import { fairMaterials } from './catalog/fairMaterials';
import { galleryMaterials } from './catalog/galleryMaterials';
import { gardenMaterials } from './catalog/gardenMaterials';
import { grandMaterials } from './catalog/grandMaterials';
import { graveMaterials } from './catalog/graveMaterials';
import { heavenMaterials } from './catalog/heavenMaterials';
import { homeMaterials } from './catalog/homeMaterials';
import { hotelMaterials } from './catalog/hotelMaterials';
import { industryMaterials } from './catalog/industryMaterials';
import { infernalMaterials } from './catalog/infernalMaterials';
import { likenessMaterials } from './catalog/likenessMaterials';
import { mainframeMaterials } from './catalog/mainframeMaterials';
import { mallMaterials } from './catalog/mallMaterials';
import { megastructureMaterials } from './catalog/megastructureMaterials';
import { metroMaterials } from './catalog/metroMaterials';
import { officeMaterials } from './catalog/officeMaterials';
import { outdoorMaterials } from './catalog/outdoorMaterials';
import { overgrowthMaterials } from './catalog/overgrowthMaterials';
import { rockMaterials } from './catalog/rockMaterials';
import { sacredMaterials } from './catalog/sacredMaterials';
import { schoolMaterials } from './catalog/schoolMaterials';
import { seaMaterials } from './catalog/seaMaterials';
import { sprawlMaterials } from './catalog/sprawlMaterials';
import { storeMaterials } from './catalog/storeMaterials';
import { swampMaterials } from './catalog/swampMaterials';
import { wallMaterials } from './catalog/wallMaterials';
import { winterMaterials } from './catalog/winterMaterials';
import type { MaterialSpec } from './materialSpec';

/** Every surface in the world, by key. Builders and zones name materials only through these keys. */
export const materialCatalog = {
    ...airfieldMaterials,
    ...depotMaterials,
    ...coreMaterials,
    ...bathMaterials,
    ...officeMaterials,
    ...cityMaterials,
    ...grandMaterials,
    ...hotelMaterials,
    ...outdoorMaterials,
    ...overgrowthMaterials,
    ...dreamMaterials,
    ...artMaterials,
    ...homeMaterials,
    ...megastructureMaterials,
    ...storeMaterials,
    ...mallMaterials,
    ...fairMaterials,
    ...sprawlMaterials,
    ...amberMaterials,
    ...rockMaterials,
    ...backlitMaterials,
    ...sacredMaterials,
    ...graveMaterials,
    ...infernalMaterials,
    ...clubMaterials,
    ...schoolMaterials,
    ...galleryMaterials,
    ...heavenMaterials,
    ...wallMaterials,
    ...winterMaterials,
    ...swampMaterials,
    ...industryMaterials,
    ...seaMaterials,
    ...likenessMaterials,
    ...gardenMaterials,
    ...mainframeMaterials,
    ...metroMaterials,
    ...conventMaterials,
    ...agedMaterials,
} as const satisfies Record<string, MaterialSpec>;

export type MaterialKey = keyof typeof materialCatalog;

/** Materials that fit a mural panel; one is picked per wall. */
export const muralMaterials = ['muralSunrise', 'muralTide', 'muralSwimmers'] as const satisfies readonly MaterialKey[];

export const repeatMetersOf = (key: MaterialKey): Vec2 => {
    const spec: MaterialSpec = materialCatalog[key];
    return ('repeatMeters' in spec && spec.repeatMeters) || [1, 1];
};

export const isMaterialKey = (value: string): value is MaterialKey => value in materialCatalog;
