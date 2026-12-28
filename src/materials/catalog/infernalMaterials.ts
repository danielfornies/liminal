import type { Vec2 } from '../../types/geometry';
import { type MaterialSpec, recipe, type StandardSpec } from '../materialSpec';
import { photoGroundTexture } from '../textures/groundTextures';
import { caveRockTexture } from '../textures/rockTextures';
import { glow, hex, laidAt, plain } from './helpers';

const ashMeters: Vec2 = [2.2, 2.2];
const ashSurface = () => photoGroundTexture({ seed: 9705, color: hex('#2e2a29'), meters: ashMeters, ground: 'gravel' });

const textures = {
    basalt: laidAt([3.2, 3.2], (meters) =>
        caveRockTexture({
            seed: 9701,
            color: hex('#2b2a2d'),
            stain: hex('#4a2418'),
            wetness: 0.15,
            pits: 0.9,
            ropes: 1,
            meters,
        }),
    ),
    basaltRed: laidAt([3.2, 3.2], (meters) =>
        caveRockTexture({
            seed: 9702,
            color: hex('#38211c'),
            stain: hex('#1e1210'),
            wetness: 0.1,
            pits: 0.7,
            ropes: 1,
            meters,
        }),
    ),
    sulphur: laidAt([3.2, 3.2], (meters) =>
        caveRockTexture({
            seed: 9703,
            color: hex('#5c5126'),
            stain: hex('#3a2a14'),
            wetness: 0.05,
            pits: 0.5,
            ropes: 0.7,
            meters,
        }),
    ),
    floor: laidAt([2.6, 2.6], (meters) =>
        caveRockTexture({
            seed: 9704,
            color: hex('#1a1514'),
            stain: hex('#3a1408'),
            wetness: 0.04,
            pits: 1,
            ropes: 0.8,
            meters,
        }),
    ),
};

const hellBasalt = {
    kind: 'standard',
    ...textures.basalt,
    patches: { cover: 0.06, meters: 1.3, amount: 0.55, color: '#4a2418' },
    normalScale: 1.7,
} satisfies MaterialSpec;

const hellAsh = {
    kind: 'standard',
    textures: recipe(ashSurface),
    repeatMeters: ashMeters,
    footstep: 'gravel',
} satisfies StandardSpec;

/** Hell's black basalt, its lava and its embers, and the iron and bone left lying about. */
export const infernalMaterials = {
    hellBasalt,
    /** The same rock on the outside of the player's home, where it hangs over hell on earth. */
    aloftBasalt: { ...hellBasalt, outside: true },
    hellBasaltRed: {
        kind: 'standard',
        ...textures.basaltRed,
        patches: { cover: 0.06, meters: 1.3, amount: 0.55, color: '#1e1210' },
        normalScale: 1.6,
    },
    hellSulphur: {
        kind: 'standard',
        ...textures.sulphur,
        patches: { cover: 0.06, meters: 1.3, amount: 0.55, color: '#3a2a14' },
        normalScale: 1.5,
    },
    /** The foot of hell's walls, cracked over the heat below, the cracks burning orange and cooling as they climb. */
    hellBasaltHot: {
        kind: 'standard',
        ...textures.basalt,
        patches: { cover: 0.06, meters: 1.3, amount: 0.55, color: '#4a2418' },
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
        ...textures.basaltRed,
        patches: { cover: 0.06, meters: 1.3, amount: 0.55, color: '#1e1210' },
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
        ...textures.floor,
        patches: { cover: 0.06, meters: 1, amount: 0.55, color: '#3a1408' },
        normalScale: 1.5,
        footstep: 'concrete',
    },
    hellAsh,
    /** Iron gone black and scaled in the heat. */
    hellIron: plain('#241d1a', 0.62, 0.75),
    hellBone: plain('#8a7e68', 0.8),
    /** Black stone worn smooth, that the damned are cut from: the fire shines along it. */
    hellStatue: plain('#070505', 0.3),
    /** People half gone to lava: a black skin still setting, split all over by what runs under it. */
    hellMolten: {
        kind: 'standard',
        ...textures.basalt,
        normalScale: 0.6,
        solid: {
            pattern: 'crackle',
            color: '#120503',
            scale: 5.5,
            amount: 0.9,
            smoulders: { color: '#ff4e0e', luminance: 3, reach: 6 },
        },
    },
    /** Lava creeping along a channel: molten veins in a dark crust, drifting. */
    lava: { kind: 'emissive', color: '#ff5a14', luminance: 1.7, lava: 'pool' },
    /** Lava pouring down a wall. */
    lavaFall: { kind: 'emissive', color: '#ff6a1a', luminance: 1.8, lava: 'fall' },
    /** Lava lying in the dark beside a way, crusted over and burning low, and the rills that feed it. */
    lavaBank: { kind: 'emissive', color: '#e8400c', luminance: 1.5, lava: 'pool' },
    lavaRill: { kind: 'emissive', color: '#f04c10', luminance: 2.2, lava: 'fall' },
    /** A seam of glowing rock in a wall or the floor's edge: only the heat shows through. */
    lavaSeam: glow('#ff3a0a', 3),
    /** What burns inside hell's lamps, seen as a flickering lump of light. */
    fireGlow: glow('#ff8a2a', 4.5),
    /** The flames of an open fire. */
    fireFlame: { kind: 'flame', color: '#ff8a2a', luminance: 4.5 },
} as const satisfies Record<string, MaterialSpec>;
