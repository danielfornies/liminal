import { type MaterialSpec, recipe } from '../materialSpec';
import { gravelTexture } from '../textures/groundTextures';
import { caveRockTexture } from '../textures/rockTextures';
import { glow, hex, plain } from './helpers';

const textures = {
    basalt: recipe(() =>
        caveRockTexture({ seed: 9701, color: hex('#2b2a2d'), stain: hex('#4a2418'), wetness: 0.15, pits: 0.9 }),
    ),
    basaltRed: recipe(() =>
        caveRockTexture({ seed: 9702, color: hex('#4a2a22'), stain: hex('#1e1210'), wetness: 0.1, pits: 0.7 }),
    ),
    sulphur: recipe(() =>
        caveRockTexture({ seed: 9703, color: hex('#7a6a2a'), stain: hex('#3a2a14'), wetness: 0.05, pits: 0.5 }),
    ),
    floor: recipe(() => gravelTexture({ seed: 9704, color: hex('#2a2422') })),
    ash: recipe(() => gravelTexture({ seed: 9705, color: hex('#4a4644') })),
};

/** Hell's black basalt, its lava and its embers, and the iron and bone left lying about. */
export const infernalMaterials = {
    hellBasalt: { kind: 'standard', textures: textures.basalt, repeatMeters: [3.2, 3.2], normalScale: 1.7 },
    hellBasaltRed: { kind: 'standard', textures: textures.basaltRed, repeatMeters: [3.2, 3.2], normalScale: 1.6 },
    hellSulphur: { kind: 'standard', textures: textures.sulphur, repeatMeters: [3.2, 3.2], normalScale: 1.5 },
    hellFloor: {
        kind: 'standard',
        textures: textures.floor,
        repeatMeters: [2.2, 2.2],
        footstep: 'gravel',
    },
    hellAsh: { kind: 'standard', textures: textures.ash, repeatMeters: [2.2, 2.2], footstep: 'gravel' },
    /** Iron gone black and scaled in the heat. */
    hellIron: plain('#241d1a', 0.62, 0.75),
    hellBone: plain('#8a7e68', 0.8),
    /** Lava creeping along a channel: molten veins in a dark crust, drifting. */
    lava: { kind: 'emissive', color: '#ff5a14', luminance: 3.4, lava: 'pool' },
    /** Lava pouring down a wall. */
    lavaFall: { kind: 'emissive', color: '#ff5a14', luminance: 3.4, lava: 'fall' },
    /** A seam of glowing rock in a wall or the floor's edge: only the heat shows through. */
    lavaSeam: glow('#ff3a0a', 3),
    /** A fire's flames, drawn as a flickering lump of light. */
    fireGlow: glow('#ff8a2a', 4.5),
} as const satisfies Record<string, MaterialSpec>;
