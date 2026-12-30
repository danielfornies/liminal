import { type MaterialSpec, recipe, type StandardSpec, type TextureRecipe } from '../materialSpec';
import { carvedBandTexture, mosaicBandTexture, paintedBandTexture } from '../textures/bandTextures';
import { frescoTexture, rockPictureTexture } from '../textures/frescoTexture';
import { glassRoomTexture } from '../textures/glassRoomTexture';
import { graffitiTexture } from '../textures/graffitiTexture';
import { algaeTexture, mouldTexture, scumTexture } from '../textures/mouldTexture';
import { muralTexture } from '../textures/muralTexture';
import { paperTexture } from '../textures/paperTexture';
import { wallPaintTexture } from '../textures/wallPaintTexture';

const carved = recipe(() => carvedBandTexture(9601));

/** Laid flat on a wall, where it casts no shadow of its own. */
const flat = (textures: TextureRecipe, more: Partial<StandardSpec> = {}): StandardSpec => ({
    kind: 'standard',
    textures,
    roughness: 1,
    castShadow: false,
    ...more,
});

/** A carved frieze whose bands stand `tall` metres high, in the colour of what it is cut from. */
const frieze = (tall: number, color: string, more: Partial<StandardSpec> = {}): StandardSpec =>
    flat(carved, { color, repeatMeters: [tall * 8, tall * 8], ...more });

/**
 * What walls are worked with: bands that run along them, painted stripes, sprayed names, paper, murals, old
 * frescoes, and glass onto other rooms. Most are sheets of many things (see `wallSheets.ts`).
 */
export const wallMaterials = {
    /** Mosaic borders, a hand and a half tall. */
    mosaicBands: flat(
        recipe(() => mosaicBandTexture(9602)),
        { repeatMeters: [2, 2], normalScale: 0.6 },
    ),
    friezePine: frieze(0.2, '#c08a52'),
    friezeStone: frieze(0.4, '#b9ad98'),
    friezeMarble: frieze(0.4, '#f0ebe0'),
    friezePlaster: frieze(0.25, '#ece2cc'),
    friezeGilt: frieze(0.25, '#d9a441', { metalness: 0.75, roughness: 0.65 }),
    paintedBands: flat(
        recipe(() => paintedBandTexture(9603)),
        { repeatMeters: [2, 2] },
    ),
    wallPaint: flat(recipe(() => wallPaintTexture(9604))),
    graffiti: flat(
        recipe(() => graffitiTexture(9605)),
        { cutout: true },
    ),
    townPapers: flat(recipe(() => paperTexture(9606, 'town'))),
    housePapers: flat(recipe(() => paperTexture(9607, 'house'))),
    fresco: flat(
        recipe(() => frescoTexture(9608)),
        { cutout: true },
    ),
    rockPictures: flat(
        recipe(() => rockPictureTexture(9609)),
        { cutout: true },
    ),
    /** Hands and beasts in soot, on hell's rock. */
    sootPictures: flat(
        recipe(() => rockPictureTexture(9610)),
        { cutout: true, color: '#2c2320' },
    ),
    muralReef: flat(recipe(() => muralTexture(9611, 'reef'))),
    muralHerons: flat(recipe(() => muralTexture(9612, 'herons'))),
    muralDivers: flat(recipe(() => muralTexture(9613, 'divers'))),
    muralMedallion: flat(recipe(() => muralTexture(9614, 'medallion'))),
    /** Mould: black, green, brown with damp, and dry rot. */
    mould: flat(
        recipe(() => mouldTexture(9616)),
        { film: true },
    ),
    /** Algae along the line water stands at, wet at its foot, and what is left of it where the water stood before. */
    waterlineAlgae: flat(
        recipe(() => algaeTexture(9617, 'living')),
        { film: true, repeatMeters: [1.9, 0.95] },
    ),
    driedAlgae: flat(
        recipe(() => algaeTexture(9620, 'dried')),
        { film: true, repeatMeters: [1.9, 0.95] },
    ),
    /** Duckweed, blanket weed, wrack and froth, flat on the water. */
    pondScum: flat(
        recipe(() => scumTexture(9618)),
        { film: true },
    ),
    /** What a flood leaves on a wall, laid on it in patches (`layStain`): dried silt, silt still wet, and a crust of salt. */
    seaStain: { kind: 'standard', color: '#574c3c', roughness: 0.95, castShadow: false },
    seaStainWet: { kind: 'standard', color: '#453b2e', roughness: 0.2, castShadow: false },
    seaSalt: { kind: 'standard', color: '#d6d0c0', roughness: 0.9, castShadow: false },
    /** Another room's light through frosted, reeded or block glass. */
    glassRooms: { kind: 'emissive', color: '#ffffff', luminance: 0.85, textures: recipe(() => glassRoomTexture(9615)) },
} as const satisfies Record<string, MaterialSpec>;
