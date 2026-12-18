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
    bronze: plain('#4b3a24', 0.38, 0.9),
    verdigris: plain('#5d8a78', 0.7, 0.25),
    plasterCast: plain('#e9e4d8', 0.92),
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
