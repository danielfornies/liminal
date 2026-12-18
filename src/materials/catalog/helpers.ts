import { type MaterialSpec, recipe, type StandardSpec, type TextureRecipe } from '../materialSpec';
import { rgbFromHex } from '../textures/colors';
import { type TileSwatch, type TileTextureOptions, tileTexture } from '../textures/tileTexture';

/** Shorthands the catalogue files share. */
export const hex = rgbFromHex;

export const swatches = (...entries: [string, number][]): TileSwatch[] =>
    entries.map(([color, weight]) => ({ color: hex(color), weight }));

export const tiles = (options: TileTextureOptions): TextureRecipe => recipe(() => tileTexture(options));

export const grout = (color: string, roughness = 0.85) => ({ color: hex(color), roughness });

/** An untextured surface. */
export const plain = (color: string, roughness: number, metalness = 0): StandardSpec => ({
    kind: 'standard',
    color,
    roughness,
    metalness,
});

/** A glowing surface of a single colour. */
export const glow = (color: string, luminance: number): MaterialSpec => ({ kind: 'emissive', color, luminance });
