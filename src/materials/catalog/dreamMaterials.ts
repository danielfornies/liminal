import { worldConfig } from '../../design/worldConfig';
import { type MaterialSpec, recipe } from '../materialSpec';
import { terrazzoTexture } from '../textures/bathTextures';
import { paintedSkyTexture } from '../textures/dreamTextures';
import { glow, grout, hex, swatches, tiles } from './helpers';

const textures = {
    dreamFloor: tiles({
        seed: 91,
        columns: 10,
        swatches: swatches(['#f4f5f1', 24], ['#eceeea', 6], ['#e3ecea', 1]),
        groutWidth: 0.07,
        bevelWidth: 0.1,
        grout: grout('#c9ccc6'),
        roughnessRange: [0.04, 0.12],
        brightnessJitter: 0.015,
    }),
    dreamWall: tiles({
        seed: 92,
        columns: 8,
        swatches: swatches(['#f6f6f2', 20], ['#eef0ec', 5]),
        groutWidth: 0.06,
        bevelWidth: 0.12,
        grout: grout('#cfd2cc'),
        roughnessRange: [0.03, 0.1],
        brightnessJitter: 0.012,
    }),
    dreamPool: tiles({
        seed: 93,
        columns: 12,
        swatches: swatches(['#cfeeee', 12], ['#bfe6e8', 4], ['#e4f6f4', 3]),
        groutWidth: 0.08,
        bevelWidth: 0.14,
        grout: grout('#eef6f4', 0.7),
        roughnessRange: [0.05, 0.15],
    }),
    dreamButterFloor: tiles({
        seed: 6201,
        columns: 10,
        swatches: swatches(['#f6efc9', 20], ['#f0e8bc', 6], ['#f7f3dc', 2]),
        groutWidth: 0.07,
        bevelWidth: 0.1,
        grout: grout('#d3cca8'),
        roughnessRange: [0.04, 0.12],
        brightnessJitter: 0.015,
    }),
    dreamButterWall: tiles({
        seed: 6202,
        columns: 8,
        swatches: swatches(['#f8f2d0', 20], ['#f1ebc6', 5]),
        groutWidth: 0.06,
        bevelWidth: 0.12,
        grout: grout('#d6d0ae'),
        roughnessRange: [0.03, 0.1],
        brightnessJitter: 0.012,
    }),
    dreamButterPool: tiles({
        seed: 6203,
        columns: 12,
        swatches: swatches(['#f2e8b0', 12], ['#ece0a2', 4], ['#f9f1c8', 3]),
        groutWidth: 0.08,
        bevelWidth: 0.14,
        grout: grout('#f6f2dc', 0.7),
        roughnessRange: [0.05, 0.15],
    }),
    dreamMintFloor: recipe(() =>
        terrazzoTexture({
            seed: 6204,
            base: hex('#e2efe8'),
            chips: [hex('#f7faf6'), hex('#b7d6c8'), hex('#9fc2b6'), hex('#d4e4dc')],
        }),
    ),
    dreamMintWall: tiles({
        seed: 6205,
        columns: 8,
        swatches: swatches(['#dcefe6', 20], ['#d2e8de', 6]),
        groutWidth: 0.06,
        bevelWidth: 0.12,
        grout: grout('#bfd4ca'),
        roughnessRange: [0.03, 0.1],
        brightnessJitter: 0.012,
    }),
    dreamMintPool: tiles({
        seed: 6206,
        columns: 12,
        swatches: swatches(['#c4e8dc', 12], ['#b4e0d2', 4], ['#d8f2ea', 3]),
        groutWidth: 0.08,
        bevelWidth: 0.14,
        grout: grout('#eaf6f1', 0.7),
        roughnessRange: [0.05, 0.15],
    }),
    paintedSky: recipe(() =>
        paintedSkyTexture({
            seed: 94,
            zenith: hex('#4f8fd0'),
            horizon: hex('#8fc2ea'),
            cloud: hex('#fbfbf6'),
            shade: hex('#c3cbd6'),
            cover: 0.45,
        }),
    ),
};

/**
 * The tiled dream and the things that do not belong: endless white tile, water clearer than water, a
 * painted sky that stays day in the deepest night, and the light behind doors that lead nowhere.
 */
export const dreamMaterials = {
    dreamFloor: { kind: 'standard', textures: textures.dreamFloor, reflection: { intensity: 1 }, normalScale: 0.5 },
    dreamWall: { kind: 'standard', textures: textures.dreamWall, repeatMeters: [1.2, 1.2], normalScale: 0.5 },
    dreamButterFloor: {
        kind: 'standard',
        textures: textures.dreamButterFloor,
        reflection: { intensity: 1 },
        normalScale: 0.5,
        footstep: 'tile',
    },
    dreamButterWall: {
        kind: 'standard',
        textures: textures.dreamButterWall,
        repeatMeters: [1.2, 1.2],
        normalScale: 0.5,
    },
    dreamButterPool: {
        kind: 'standard',
        textures: textures.dreamButterPool,
        normalScale: 0.5,
        caustics: { waterLevel: worldConfig.waterLevel, intensity: 1.2 },
    },
    dreamMintFloor: {
        kind: 'standard',
        textures: textures.dreamMintFloor,
        repeatMeters: [2.4, 2.4],
        reflection: { intensity: 1 },
        footstep: 'tile',
    },
    dreamMintWall: { kind: 'standard', textures: textures.dreamMintWall, repeatMeters: [1.2, 1.2], normalScale: 0.5 },
    dreamMintPool: {
        kind: 'standard',
        textures: textures.dreamMintPool,
        normalScale: 0.5,
        caustics: { waterLevel: worldConfig.waterLevel, intensity: 1.2 },
    },
    dreamPoolTile: {
        kind: 'standard',
        textures: textures.dreamPool,
        normalScale: 0.5,
        caustics: { waterLevel: worldConfig.waterLevel, intensity: 1.2 },
    },
    dreamWater: { kind: 'water', color: '#86dfe6', clarity: 0.92 },
    paintedSky: {
        kind: 'emissive',
        color: '#ffffff',
        luminance: 1.6,
        textures: textures.paintedSky,
        repeatMeters: [9, 9],
    },
    /** The same sky by night, clouds with the moon behind them: what the windows of the home show before the dream. */
    paintedNight: {
        kind: 'emissive',
        color: '#6f7c94',
        luminance: 0.16,
        textures: textures.paintedSky,
        repeatMeters: [9, 9],
    },
    /** The painted sky's own weather, endlessly far off: what is seen over a garden through a window. */
    skyAfar: { kind: 'emissive', color: '#ffffff', luminance: 1.6, textures: textures.paintedSky, afar: true },
    portalLight: glow('#fff6e6', 10),
} as const satisfies Record<string, MaterialSpec>;
