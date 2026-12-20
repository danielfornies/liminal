import { type MaterialSpec, recipe, type StandardSpec, type TextureRecipe } from '../materialSpec';
import { rgbFromHex } from '../textures/colors';
import { fringeTexture } from '../textures/groundTextures';
import type { TextureSet } from '../textures/TexelCanvas';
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
/**
 * Ragged patches of a ground, laid over the ground beside it where the two run into each other: the
 * ground's own surface, painted afresh by `paint`, torn up by `seed` (see `fringeTexture`).
 */
export const fringe = (ground: StandardSpec, paint: () => TextureSet, seed: number): StandardSpec => ({
    ...ground,
    textures: recipe(() => fringeTexture(paint(), seed)),
    cutout: true,
    castShadow: false,
});

export const glow = (color: string, luminance: number): MaterialSpec => ({ kind: 'emissive', color, luminance });
