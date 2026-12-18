import { worldConfig } from '../../design/worldConfig';
import { type MaterialSpec, recipe } from '../materialSpec';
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
    portalLight: glow('#fff6e6', 10),
} as const satisfies Record<string, MaterialSpec>;
