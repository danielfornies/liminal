import { type MaterialSpec, recipe } from '../materialSpec';
import { corkTexture, kilimTexture, tartanTexture, tickingTexture } from '../textures/homeTextures';
import { damaskTexture, patternCarpetTexture } from '../textures/patternTextures';
import { fabricTexture, plasterTexture, wallpaperTexture } from '../textures/surfaceTextures';
import { tileTexture } from '../textures/tileTexture';
import { plankTexture, woodTexture } from '../textures/woodTextures';
import { hex, laidAt, plain } from './helpers';

const textures = {
    floorboards: laidAt([2.4, 0.9], (meters) =>
        plankTexture({ seed: 101, color: hex('#8a6440'), boards: 6, gap: 0.025, contrast: 0.2, length: 1.2, meters }),
    ),
    patioClay: recipe(() =>
        tileTexture({
            seed: 117,
            columns: 4,
            swatches: [
                { color: hex('#b0684a'), weight: 3 },
                { color: hex('#a65c40'), weight: 2 },
                { color: hex('#bd7a59'), weight: 1.4 },
            ],
            groutWidth: 0.035,
            bevelWidth: 0.03,
            grout: { color: hex('#b9ab97'), roughness: 0.95 },
            roughnessRange: [0.72, 0.9],
            brightnessJitter: 0.07,
            grime: 0.35,
            normalStrength: 0.8,
        }),
    ),
    bedroomWallpaper: recipe(() => wallpaperTexture({ seed: 102, color: hex('#a7b29c') })),
    bedroomCeiling: recipe(() => plasterTexture({ seed: 103, color: hex('#ece7dc') })),
    bedroomRug: recipe(() =>
        patternCarpetTexture({ seed: 104, ground: hex('#6e3d34'), inks: [hex('#d1b27a'), hex('#33485c')] }),
    ),
    mahogany: laidAt([1.3, 1.3], (meters) => woodTexture({ seed: 211, color: hex('#6a2f1f'), contrast: 0.28, meters })),
    walnut: laidAt([1.3, 1.3], (meters) => woodTexture({ seed: 212, color: hex('#4d3626'), contrast: 0.22, meters })),
    pineWood: laidAt([1.2, 1.2], (meters) => woodTexture({ seed: 213, color: hex('#c99f66'), contrast: 0.2, meters })),
    oakBleached: laidAt([1.2, 1.2], (meters) =>
        woodTexture({ seed: 214, color: hex('#b9a888'), contrast: 0.14, meters }),
    ),
    tartan: recipe(() => tartanTexture({ seed: 215, ground: hex('#3c5b3e'), bands: [hex('#8c2b2b'), hex('#e0d6a8')] })),
    tartanBlue: recipe(() =>
        tartanTexture({ seed: 216, ground: hex('#2c3d5c'), bands: [hex('#9a8a3a'), hex('#c9c3b4')] }),
    ),
    ticking: recipe(() => tickingTexture({ seed: 217, ground: hex('#e4dccb'), stripe: hex('#3d5878') })),
    tickingRed: recipe(() => tickingTexture({ seed: 218, ground: hex('#e8e0d0'), stripe: hex('#9b3a34') })),
    feltGreen: recipe(() => fabricTexture({ seed: 219, color: hex('#2f5a3c') })),
    feltRed: recipe(() => fabricTexture({ seed: 220, color: hex('#7a2a2a') })),
    persianRug: recipe(() =>
        patternCarpetTexture({ seed: 221, ground: hex('#7a2e2a'), inks: [hex('#d8c28a'), hex('#1f3a52')] }),
    ),
    greenRug: recipe(() =>
        patternCarpetTexture({ seed: 222, ground: hex('#2d4a3a'), inks: [hex('#c8b070'), hex('#7a3b30')] }),
    ),
    kilim: recipe(() => kilimTexture({ seed: 223, ground: hex('#d6c3a0'), inks: [hex('#a14a32'), hex('#2f4a63')] })),
    kilimTeal: recipe(() =>
        kilimTexture({ seed: 224, ground: hex('#c9b98f'), inks: [hex('#2f6a68'), hex('#8a3b2e')] }),
    ),
    chintz: recipe(() => damaskTexture({ seed: 225, ground: hex('#c9aaa2'), ink: hex('#7f8c63') })),
    chintzBlue: recipe(() => damaskTexture({ seed: 226, ground: hex('#b8c1c9'), ink: hex('#445a78') })),
    cork: recipe(() => corkTexture({ seed: 227, color: hex('#b98d5b') })),
};

/** The bedroom every game starts in: worn floorboards, faded wallpaper, a rug and a quilt; and what other houses hold. */
export const homeMaterials = {
    /** The patio before the front door: square tiles of clay, a hand and a half across, no two of one fire. */
    patioClay: { kind: 'standard', textures: textures.patioClay, repeatMeters: [1.24, 1.24], footstep: 'tile' },
    /** The panes of a home on a street: clear straight on, and full of the sky at a glance. */
    homePane: { kind: 'glass', color: '#bcd2e4', opacity: 0.09, glances: 0.62 },
    /** The exit's doorway: daylight from across a room, and near by the real bedroom beyond it. */
    bedroomDoorway: { kind: 'emissive', color: '#fff1dc', luminance: 6, ontoBedroom: true },
    /** What the front door opens on in the morning. */
    morningLight: { kind: 'emissive', color: '#fff3df', luminance: 9, daylight: true },
    floorboards: {
        kind: 'standard',
        ...textures.floorboards,
        reflection: { intensity: 0.25 },
    },
    bedroomWallpaper: {
        kind: 'standard',
        textures: textures.bedroomWallpaper,
        patches: { cover: 0.05, meters: 0.8, amount: 0.6, color: '#856b3d' },
        repeatMeters: [1.1, 1.1],
    },
    /** The same paper in the hallway home, which nobody has aired in years: browned and damp in broad patches. */
    bedroomWallpaperWorn: {
        kind: 'standard',
        textures: textures.bedroomWallpaper,
        color: '#d6c6a6',
        patches: { cover: 0.4, meters: 1.3, amount: 0.75, color: '#6b5530' },
        repeatMeters: [1.1, 1.1],
    },
    bedroomCeiling: { kind: 'standard', textures: textures.bedroomCeiling, repeatMeters: [3, 3] },
    bedroomRug: { kind: 'standard', textures: textures.bedroomRug, repeatMeters: [1.4, 1.4] },
    quilt: plain('#6f8197', 0.92),
    // Woods and lacquers for the furniture of other rooms.
    mahogany: {
        kind: 'standard',
        ...textures.mahogany,
        clearcoat: { amount: 0.3, roughness: 0.4 },
    },
    walnut: { kind: 'standard', ...textures.walnut },
    pineWood: { kind: 'standard', ...textures.pineWood },
    oakBleached: { kind: 'standard', ...textures.oakBleached },
    ebony: { kind: 'standard', color: '#16120f', roughness: 0.3, clearcoat: { amount: 0.9, roughness: 0.12 } },
    lacquerRed: { kind: 'standard', color: '#8a1f1a', roughness: 0.28, clearcoat: { amount: 0.9, roughness: 0.1 } },
    enamelGreen: { kind: 'standard', color: '#2e5b46', roughness: 0.45 },
    enamelCream: { kind: 'standard', color: '#d9d0b4', roughness: 0.45 },
    bakelite: { kind: 'standard', color: '#2a1a14', roughness: 0.35, clearcoat: { amount: 0.5, roughness: 0.2 } },
    bronzeBright: { kind: 'standard', color: '#7a5a2e', roughness: 0.42, metalness: 0.8 },
    copper: { kind: 'standard', color: '#b4693f', roughness: 0.38, metalness: 0.85 },
    pewter: { kind: 'standard', color: '#8d8f8c', roughness: 0.5, metalness: 0.7 },
    parchment: plain('#e6dcc0', 0.96),
    chalkboard: plain('#1f2a24', 0.92),
    mirrorSilver: { ...plain('#b9c2c6', 0.04, 1), mirror: { blur: 1 } },
    inkBlack: plain('#14161a', 0.6),
    // Cloths: checks, ticking, baize, velvet, rugs, chintz.
    tartan: { kind: 'standard', textures: textures.tartan, repeatMeters: [0.5, 0.5] },
    tartanBlue: { kind: 'standard', textures: textures.tartanBlue, repeatMeters: [0.5, 0.5] },
    ticking: { kind: 'standard', textures: textures.ticking, repeatMeters: [0.6, 0.6] },
    tickingRed: { kind: 'standard', textures: textures.tickingRed, repeatMeters: [0.6, 0.6] },
    feltGreen: { kind: 'standard', textures: textures.feltGreen, repeatMeters: [0.6, 0.6] },
    feltRed: { kind: 'standard', textures: textures.feltRed, repeatMeters: [0.6, 0.6] },
    plumVelvet: plain('#4a2038', 0.95),
    tealVelvet: plain('#1f4a4c', 0.95),
    persianRug: { kind: 'standard', textures: textures.persianRug, repeatMeters: [1.6, 1.6] },
    greenRug: { kind: 'standard', textures: textures.greenRug, repeatMeters: [1.6, 1.6] },
    kilim: { kind: 'standard', textures: textures.kilim, repeatMeters: [1.8, 1.8] },
    kilimTeal: { kind: 'standard', textures: textures.kilimTeal, repeatMeters: [1.8, 1.8] },
    chintz: {
        kind: 'standard',
        textures: textures.chintz,
        patches: { cover: 0.04, meters: 0.8, amount: 0.3, color: '#665433' },
        repeatMeters: [0.9, 1.2],
    },
    chintzBlue: {
        kind: 'standard',
        textures: textures.chintzBlue,
        patches: { cover: 0.04, meters: 0.8, amount: 0.3, color: '#665433' },
        repeatMeters: [0.9, 1.2],
    },
    /** The papers of the empty houses, one household's after another: sprigs in rose and in blue, faded and browned by the damp. */
    paperRose: {
        kind: 'standard',
        textures: textures.chintz,
        color: '#e6d8c2',
        patches: { cover: 0.3, meters: 1.5, amount: 0.6, color: '#7a6038' },
        repeatMeters: [0.34, 0.45],
    },
    paperBlue: {
        kind: 'standard',
        textures: textures.chintzBlue,
        color: '#dfdccb',
        patches: { cover: 0.25, meters: 1.7, amount: 0.55, color: '#6b5a3a' },
        repeatMeters: [0.34, 0.45],
    },
    cork: { kind: 'standard', textures: textures.cork, repeatMeters: [0.6, 0.6] },
} as const satisfies Record<string, MaterialSpec>;
