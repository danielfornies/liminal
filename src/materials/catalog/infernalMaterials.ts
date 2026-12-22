import { type MaterialSpec, recipe } from '../materialSpec';
import { photoGroundTexture } from '../textures/groundTextures';
import { caveRockTexture } from '../textures/rockTextures';
import { glow, hex, laidAt, plain } from './helpers';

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
    floor: recipe(() =>
        caveRockTexture({ seed: 9704, color: hex('#1a1514'), stain: hex('#3a1408'), wetness: 0.04, pits: 1 }),
    ),
    ash: laidAt([2.2, 2.2], (meters) =>
        photoGroundTexture({ seed: 9705, color: hex('#2e2a29'), meters, ground: 'gravel' }),
    ),
};

/** Hell's black basalt, its lava and its embers, and the iron and bone left lying about. */
export const infernalMaterials = {
    hellBasalt: {
        kind: 'standard',
        textures: textures.basalt,
        patches: { cover: 0.06, meters: 1.3, amount: 0.55, color: '#4a2418' },
        repeatMeters: [3.2, 3.2],
        normalScale: 1.7,
    },
    hellBasaltRed: {
        kind: 'standard',
        textures: textures.basaltRed,
        patches: { cover: 0.06, meters: 1.3, amount: 0.55, color: '#1e1210' },
        repeatMeters: [3.2, 3.2],
        normalScale: 1.6,
    },
    hellSulphur: {
        kind: 'standard',
        textures: textures.sulphur,
        patches: { cover: 0.06, meters: 1.3, amount: 0.55, color: '#3a2a14' },
        repeatMeters: [3.2, 3.2],
        normalScale: 1.5,
    },
    /** The foot of hell's walls, cracked over the heat below, the cracks burning orange and cooling as they climb. */
    hellBasaltHot: {
        kind: 'standard',
        textures: textures.basalt,
        patches: { cover: 0.06, meters: 1.3, amount: 0.55, color: '#4a2418' },
        repeatMeters: [3.2, 3.2],
        normalScale: 1.7,
        solid: {
            pattern: 'crackle',
            color: '#140604',
            scale: 2.6,
            amount: 0.85,
            smoulders: { color: '#ff4a0e', luminance: 2.4, reach: 1.5 },
        },
    },
    hellBasaltRedHot: {
        kind: 'standard',
        textures: textures.basaltRed,
        patches: { cover: 0.06, meters: 1.3, amount: 0.55, color: '#1e1210' },
        repeatMeters: [3.2, 3.2],
        normalScale: 1.6,
        solid: {
            pattern: 'crackle',
            color: '#1a0a06',
            scale: 2.4,
            amount: 0.8,
            smoulders: { color: '#ff5a14', luminance: 2.2, reach: 1.3 },
        },
    },
    /** The floor of hell: black basalt pitted and scorched, the crust over the lava. */
    hellFloor: {
        kind: 'standard',
        textures: textures.floor,
        patches: { cover: 0.06, meters: 1, amount: 0.55, color: '#3a1408' },
        repeatMeters: [2.6, 2.6],
        normalScale: 1.5,
        footstep: 'gravel',
    },
    hellAsh: { kind: 'standard', ...textures.ash, footstep: 'gravel' },
    /** Iron gone black and scaled in the heat. */
    hellIron: plain('#241d1a', 0.62, 0.75),
    hellBone: plain('#8a7e68', 0.8),
    /** Black stone worn smooth, that the damned are cut from: the fire shines along it. */
    hellStatue: plain('#070505', 0.3),
    /** Lava creeping along a channel: molten veins in a dark crust, drifting. */
    lava: { kind: 'emissive', color: '#ff5a14', luminance: 4.4, lava: 'pool' },
    /** Lava pouring down a wall. */
    lavaFall: { kind: 'emissive', color: '#ff6a1a', luminance: 5, lava: 'fall' },
    /** A seam of glowing rock in a wall or the floor's edge: only the heat shows through. */
    lavaSeam: glow('#ff3a0a', 3),
    /** A fire's flames, drawn as a flickering lump of light. */
    fireGlow: glow('#ff8a2a', 4.5),
} as const satisfies Record<string, MaterialSpec>;
