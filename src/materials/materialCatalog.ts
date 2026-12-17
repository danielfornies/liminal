import { worldConfig } from '../design/worldConfig';
import type { Vec2 } from '../types/geometry';
import { rgbFromHex } from './textures/colors';
import { muralTexture } from './textures/muralTexture';
import { ceilingTileTexture, diffuserTexture, lockerTexture, windowPaneTexture } from './textures/panelTextures';
import {
    carpetTexture,
    fabricTexture,
    plasterTexture,
    wallpaperTexture,
    woodTexture,
} from './textures/surfaceTextures';
import type { TextureSet } from './textures/TexelCanvas';
import { type TileTextureOptions, tileTexture } from './textures/tileTexture';

/** Creates a texture set on first use and shares it between every material that names it. */
export type TextureRecipe = () => TextureSet;

type Common = {
    /** Metres one texture repeat covers, `[u, v]`. */
    repeatMeters?: Vec2;
    textures?: TextureRecipe;
};

/** A lit PBR surface. `color` multiplies the texture. */
export type StandardSpec = Common & {
    kind: 'standard';
    color?: string;
    roughness?: number;
    metalness?: number;
    normalScale?: number;
    /** Mirror-like reflection of the room, for surfaces lying on the floor plane. */
    reflection?: { intensity: number };
    /** Animated light patterns cast by water above the surface. */
    caustics?: { waterLevel: number; intensity: number };
    castShadow?: boolean;
};

/** Unlit and brighter than white, so it blooms. `luminance` scales `color` in linear HDR. */
export type EmissiveSpec = Common & { kind: 'emissive'; color: string; luminance: number };

export type GlassSpec = { kind: 'glass'; color: string; opacity: number };

export type WaterSpec = { kind: 'water'; color: string };

export type MaterialSpec = StandardSpec | EmissiveSpec | GlassSpec | WaterSpec;

const recipe = (create: TextureRecipe): TextureRecipe => {
    let cached: TextureSet | undefined;
    return () => {
        cached ??= create();
        return cached;
    };
};

const hex = rgbFromHex;
const swatches = (...entries: [string, number][]) => entries.map(([color, weight]) => ({ color: hex(color), weight }));
const tiles = (options: TileTextureOptions) => recipe(() => tileTexture(options));
const grout = (color: string, roughness = 0.85) => ({ color: hex(color), roughness });

const textures = {
    spaFloor: tiles({
        seed: 11,
        columns: 8,
        swatches: swatches(['#e9ece7', 20], ['#dfe6e2', 6], ['#cfe3e1', 1]),
        groutWidth: 0.07,
        grout: grout('#a9aca4'),
        roughnessRange: [0.06, 0.2],
    }),
    spaWall: tiles({
        seed: 12,
        columns: 6,
        swatches: swatches(['#efe9da', 12], ['#e7e0cf', 4]),
        groutWidth: 0.05,
        grout: grout('#b9b4a6'),
        roughnessRange: [0.05, 0.14],
    }),
    poolMosaic: tiles({
        seed: 13,
        columns: 40,
        swatches: swatches(['#2e9fa8', 6], ['#2189a0', 4], ['#45b5b6', 3], ['#1c7590', 2], ['#7fcfcb', 1]),
        groutWidth: 0.12,
        bevelWidth: 0.18,
        grout: grout('#d5e3df', 0.7),
        roughnessRange: [0.1, 0.3],
        grime: 0.1,
    }),
    laneMosaic: tiles({
        seed: 14,
        columns: 40,
        swatches: swatches(['#1a2f55', 5], ['#223a66', 3], ['#142645', 2]),
        groutWidth: 0.12,
        bevelWidth: 0.18,
        grout: grout('#9fb2b8', 0.7),
        roughnessRange: [0.1, 0.3],
    }),
    coping: tiles({
        seed: 15,
        columns: 2,
        swatches: swatches(['#e8e1cf', 4], ['#ddd5c1', 3], ['#efe9db', 2]),
        groutWidth: 0.02,
        bevelWidth: 0.02,
        grout: grout('#9d988a'),
        roughnessRange: [0.12, 0.3],
        brightnessJitter: 0.03,
    }),
    columnMosaic: tiles({
        seed: 16,
        columns: 16,
        swatches: swatches(['#3fb0b4', 5], ['#e9efe9', 2], ['#2d8f9c', 3]),
        groutWidth: 0.1,
        grout: grout('#d8ddd6'),
        roughnessRange: [0.08, 0.25],
    }),
    serviceFloor: tiles({
        seed: 17,
        columns: 10,
        swatches: swatches(['#9b4a35', 5], ['#8a3f2d', 4], ['#b0705a', 2], ['#6e3427', 1]),
        groutWidth: 0.08,
        grout: grout('#6f675c'),
        roughnessRange: [0.25, 0.5],
        grime: 0.35,
    }),
    serviceWall: tiles({
        seed: 18,
        columns: 8,
        rows: 16,
        swatches: swatches(['#b9d3bd', 6], ['#aecaaf', 4], ['#c4dbc5', 2]),
        groutWidth: 0.06,
        grout: grout('#8c9a8b'),
        roughnessRange: [0.08, 0.2],
        staggered: true,
        grime: 0.3,
    }),
    plaster: recipe(() => plasterTexture({ seed: 21, color: hex('#e6e2d8') })),
    plasterGreen: recipe(() => plasterTexture({ seed: 22, color: hex('#9fb59c'), stain: 0.18 })),
    concrete: recipe(() => plasterTexture({ seed: 23, color: hex('#a9a69e'), stain: 0.2 })),
    carpet: recipe(() => carpetTexture({ seed: 24, color: hex('#7b7a62') })),
    wallpaper: recipe(() => wallpaperTexture({ seed: 25, color: hex('#cbbd84') })),
    ceilingTiles: recipe(() => ceilingTileTexture(26)),
    teak: recipe(() => woodTexture({ seed: 27, color: hex('#8a5a33'), contrast: 0.25 })),
    laminate: recipe(() => woodTexture({ seed: 28, color: hex('#c7a77d'), contrast: 0.1 })),
    fabric: recipe(() => fabricTexture({ seed: 29, color: hex('#7c838c') })),
    fabricDark: recipe(() => fabricTexture({ seed: 30, color: hex('#3c3f46') })),
    locker: recipe(() => lockerTexture(31, hex('#5f8580'))),
    windowPanes: recipe(() => windowPaneTexture(2, 4)),
    diffuser: recipe(() => diffuserTexture()),
    muralSunrise: recipe(() => muralTexture(41)),
    muralTide: recipe(() => muralTexture(42)),
    muralSwimmers: recipe(() => muralTexture(43)),
} as const;

const mural = (texture: TextureRecipe): StandardSpec => ({ kind: 'standard', textures: texture, roughness: 1 });
const plain = (color: string, roughness: number, metalness = 0): StandardSpec => ({
    kind: 'standard',
    color,
    roughness,
    metalness,
});

/** Every surface in the world, by key. Builders and zones name materials only through these keys. */
export const materialCatalog = {
    spaFloor: { kind: 'standard', textures: textures.spaFloor, reflection: { intensity: 1 }, normalScale: 0.6 },
    spaWall: { kind: 'standard', textures: textures.spaWall, repeatMeters: [0.9, 0.9], normalScale: 0.6 },
    plasterWall: { kind: 'standard', textures: textures.plaster, repeatMeters: [2.5, 2.5] },
    plaster: { kind: 'standard', textures: textures.plaster, repeatMeters: [3, 3] },
    poolTile: {
        kind: 'standard',
        textures: textures.poolMosaic,
        caustics: { waterLevel: worldConfig.waterLevel, intensity: 1 },
        normalScale: 0.7,
    },
    poolLane: {
        kind: 'standard',
        textures: textures.laneMosaic,
        caustics: { waterLevel: worldConfig.waterLevel, intensity: 1 },
    },
    fountainTile: {
        kind: 'standard',
        textures: textures.poolMosaic,
        caustics: { waterLevel: worldConfig.fountain.waterLevel, intensity: 0.8 },
    },
    coping: {
        kind: 'standard',
        textures: textures.coping,
        repeatMeters: [0.8, 0.8],
        reflection: { intensity: 0.7 },
    },
    columnTile: { kind: 'standard', textures: textures.columnMosaic, repeatMeters: [0.8, 0.8] },
    concrete: { kind: 'standard', textures: textures.concrete, repeatMeters: [2, 2] },
    serviceFloor: { kind: 'standard', textures: textures.serviceFloor, reflection: { intensity: 0.55 } },
    serviceWall: { kind: 'standard', textures: textures.serviceWall, repeatMeters: [0.8, 1.6], normalScale: 0.7 },
    paintGreen: { kind: 'standard', textures: textures.plasterGreen, repeatMeters: [2.5, 2.5] },
    carpet: { kind: 'standard', textures: textures.carpet, repeatMeters: [1.5, 1.5] },
    wallpaper: { kind: 'standard', textures: textures.wallpaper, repeatMeters: [1.1, 1.1] },
    ceilingTile: { kind: 'standard', textures: textures.ceilingTiles, repeatMeters: [1.2, 1.2] },
    baseboard: plain('#4a3b2c', 0.6),
    doorFrame: plain('#d9d3c2', 0.5),
    teak: { kind: 'standard', textures: textures.teak, repeatMeters: [1.5, 1.5] },
    laminate: { kind: 'standard', textures: textures.laminate, repeatMeters: [1.6, 1.6] },
    fabric: { kind: 'standard', textures: textures.fabric, repeatMeters: [0.6, 0.6] },
    fabricDark: { kind: 'standard', textures: textures.fabricDark, repeatMeters: [0.4, 0.4] },
    locker: { kind: 'standard', textures: textures.locker, repeatMeters: [1.6, 2.0] },
    frame: plain('#2a2e2f', 0.5, 0.6),
    metalPaint: plain('#8d9592', 0.45, 0.3),
    metalDark: plain('#2b2d30', 0.4, 0.7),
    chrome: plain('#e6e9ec', 0.08, 1),
    plasticWhite: plain('#e9e8e2', 0.35),
    plasticBeige: plain('#cdc4a8', 0.45),
    screen: plain('#0b0f10', 0.12),
    terracotta: plain('#a2563a', 0.8),
    leaf: plain('#3f6b35', 0.6),
    cardboard: plain('#a88358', 0.9),
    muralSunrise: mural(textures.muralSunrise),
    muralTide: mural(textures.muralTide),
    muralSwimmers: mural(textures.muralSwimmers),
    sky: { kind: 'emissive', color: '#e9f6ff', luminance: 7 },
    window: { kind: 'emissive', color: '#f4fbff', luminance: 4.5, textures: textures.windowPanes },
    troffer: { kind: 'emissive', color: '#fff4dc', luminance: 4.5, textures: textures.diffuser },
    trofferDead: { kind: 'emissive', color: '#a7a59c', luminance: 0.25, textures: textures.diffuser },
    tube: { kind: 'emissive', color: '#eefcff', luminance: 6 },
    globe: { kind: 'emissive', color: '#fff0d6', luminance: 5 },
    poolLight: { kind: 'emissive', color: '#d8fbff', luminance: 6 },
    screenGlow: { kind: 'emissive', color: '#5a8cff', luminance: 1.4 },
    glass: { kind: 'glass', color: '#cfe4e2', opacity: 0.18 },
    bottle: { kind: 'glass', color: '#7fb6e6', opacity: 0.45 },
    water: { kind: 'water', color: '#3fa7a6' },
} as const satisfies Record<string, MaterialSpec>;

export type MaterialKey = keyof typeof materialCatalog;

/** Materials that fit a mural panel; one is picked per wall. */
export const muralMaterials = ['muralSunrise', 'muralTide', 'muralSwimmers'] as const satisfies readonly MaterialKey[];

export const repeatMetersOf = (key: MaterialKey): Vec2 => {
    const spec: MaterialSpec = materialCatalog[key];
    return ('repeatMeters' in spec && spec.repeatMeters) || [1, 1];
};
