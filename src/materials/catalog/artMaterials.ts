import { type MaterialSpec, recipe, type StandardSpec, type TextureRecipe } from '../materialSpec';
import { type PaintingSubject, paintingTexture } from '../textures/paintingTexture';
import { plain } from './helpers';

const textures = {
    paintingPortrait: recipe(() => paintingTexture('portrait', 81)),
    paintingCorridor: recipe(() => paintingTexture('corridor', 82)),
    paintingShore: recipe(() => paintingTexture('shore', 83)),
    paintingWindow: recipe(() => paintingTexture('window', 84)),
    paintingHouse: recipe(() => paintingTexture('house', 85)),
} satisfies Record<string, TextureRecipe>;

const painting = (texture: TextureRecipe): StandardSpec => ({ kind: 'standard', textures: texture, roughness: 0.55 });

/** Statues, casts and paintings: what the world remembers people with. */
export const artMaterials = {
    bronze: { ...plain('#5a4326', 0.34, 0.9), solid: { pattern: 'patina', color: '#4f8a74', scale: 1.6, amount: 0.8 } },
    verdigris: {
        ...plain('#5d8a78', 0.7, 0.25),
        solid: { pattern: 'patina', color: '#2f4f45', scale: 1.3, amount: 0.7 },
    },
    plasterCast: { ...plain('#e9e4d8', 0.92), translucency: { color: '#fff0dc', wrap: 0.3 } },
    /** Carrara for statues: soft white, grey veins running through the block, light glowing into it. */
    marbleStatuary: {
        ...plain('#eeeae3', 0.3),
        solid: { pattern: 'veins', color: '#8e8a86', scale: 1.4, amount: 0.8 },
        translucency: { color: '#ffd6b0', wrap: 0.6 },
    },
    /** Black marble with bright veins, polished. */
    marbleBlack: { ...plain('#19181a', 0.16), solid: { pattern: 'veins', color: '#d9d4cc', scale: 1.1, amount: 0.9 } },
    /** Honey-white stone that light sinks into, faintly banded. */
    alabaster: {
        ...plain('#eadcc4', 0.42),
        solid: { pattern: 'veins', color: '#c9b089', scale: 0.7, amount: 0.45 },
        translucency: { color: '#ffc27a', wrap: 0.85 },
    },
    /** White porcelain under a clear glaze crazed with fine lines. */
    porcelain: {
        ...plain('#f3f4f5', 0.22),
        clearcoat: { amount: 1, roughness: 0.05 },
        solid: { pattern: 'crackle', color: '#a8a296', scale: 9, amount: 0.35 },
        translucency: { color: '#e6eeff', wrap: 0.35 },
    },
    /** Pale green-grey celadon, its glaze crackled. */
    celadon: {
        ...plain('#a8c4b0', 0.24),
        clearcoat: { amount: 1, roughness: 0.06 },
        solid: { pattern: 'crackle', color: '#5f7466', scale: 7, amount: 0.5 },
        translucency: { color: '#d8f2de', wrap: 0.35 },
    },
    basalt: plain('#2b2a2b', 0.72),
    obsidian: plain('#0b0b0e', 0.06, 0.3),
    linen: plain('#d8d2c4', 0.95),
    paintingPortrait: painting(textures.paintingPortrait),
    paintingCorridor: painting(textures.paintingCorridor),
    paintingShore: painting(textures.paintingShore),
    paintingWindow: painting(textures.paintingWindow),
    paintingHouse: painting(textures.paintingHouse),
} as const satisfies Record<string, MaterialSpec>;

/** Each painted canvas, by what it shows. */
export const paintingMaterials = {
    portrait: 'paintingPortrait',
    corridor: 'paintingCorridor',
    shore: 'paintingShore',
    window: 'paintingWindow',
    house: 'paintingHouse',
} as const satisfies Record<PaintingSubject, keyof typeof artMaterials>;
