import { type MaterialSpec, recipe } from '../materialSpec';
import { grassTexture, gravelTexture, leafLitterTexture, sandTexture } from '../textures/groundTextures';
import { boardFormedConcreteTexture } from '../textures/stoneTextures';
import { barkTexture, plasterTexture } from '../textures/surfaceTextures';
import {
    adobeTexture,
    birchBarkTexture,
    furrowTexture,
    grassTuftTexture,
    mossTexture,
    pebbledashTexture,
    rootBankTexture,
    saltCrustTexture,
    strawTexture,
    thicketTexture,
} from '../textures/wildTextures';
import { grout, hex, plain, swatches, tiles } from './helpers';

const textures = {
    sand: recipe(() => sandTexture({ seed: 71, color: hex('#d8b98a') })),
    grass: recipe(() => grassTexture({ seed: 72, color: hex('#5c7a3a'), dryness: 0.45 })),
    gravel: recipe(() => gravelTexture({ seed: 73, color: hex('#7d776c') })),
    sandstone: recipe(() => plasterTexture({ seed: 74, color: hex('#c79f72'), stain: 0.22 })),
    panelConcrete: recipe(() => boardFormedConcreteTexture({ seed: 75, color: hex('#a7a49b'), boards: 2 })),
    forestFloor: recipe(() => leafLitterTexture({ seed: 76, color: hex('#4a3a26') })),
    bark: recipe(() => barkTexture({ seed: 77, color: hex('#3b3128') })),
    mossStone: tiles({
        seed: 78,
        size: 512,
        columns: 3,
        rows: 5,
        staggered: true,
        swatches: swatches(['#4b5040', 4], ['#3f4537', 3], ['#565a48', 2], ['#33382c', 2]),
        groutWidth: 0.1,
        bevelWidth: 0.12,
        grout: grout('#1c2117', 0.95),
        roughnessRange: [0.8, 0.97],
        brightnessJitter: 0.2,
        grime: 0.85,
    }),
    forestThicket: recipe(() => plasterTexture({ seed: 79, color: hex('#2a3322'), stain: 0.6 })),
    fieldRender: recipe(() => pebbledashTexture({ seed: 8201, color: hex('#b3ab98') })),
    fieldBrick: tiles({
        seed: 8202,
        size: 512,
        columns: 6,
        rows: 14,
        staggered: true,
        swatches: swatches(['#8a5a43', 4], ['#7a4c38', 3], ['#9a6a4e', 2], ['#5f3b2e', 1]),
        groutWidth: 0.07,
        bevelWidth: 0.06,
        grout: grout('#8d877b', 0.95),
        roughnessRange: [0.8, 0.96],
        brightnessJitter: 0.18,
        grime: 0.6,
    }),
    adobe: recipe(() => adobeTexture({ seed: 8203, color: hex('#b98d62') })),
    adobeWhite: recipe(() => adobeTexture({ seed: 8204, color: hex('#d9cdb4') })),
    saltCrust: recipe(() => saltCrustTexture({ seed: 8205, color: hex('#e6e1d6') })),
    birchWall: recipe(() => birchBarkTexture({ seed: 8206, color: hex('#cfc8b8') })),
    rootBank: recipe(() => rootBankTexture({ seed: 8207, color: hex('#2e2318') })),
    thicketAutumn: recipe(() => thicketTexture({ seed: 8208, color: hex('#6d4a1c'), tint: hex('#a8561e') })),
    thicketFern: recipe(() => thicketTexture({ seed: 8209, color: hex('#22351b'), tint: hex('#4a6a2a') })),
    hay: recipe(() => strawTexture({ seed: 8210, color: hex('#c9a95a') })),
    plotSoil: recipe(() => furrowTexture({ seed: 8211, color: hex('#4a3626') })),
    grassTuft: recipe(() => grassTuftTexture({ seed: 8212, color: hex('#26381a'), tip: hex('#6f8a3c') })),
    dryTuft: recipe(() => grassTuftTexture({ seed: 8213, color: hex('#6b5a36'), tip: hex('#c9b27a') })),
    moss: recipe(() => mossTexture({ seed: 8214, color: hex('#1f3316'), tint: hex('#5d7a2a') })),
    zellige: tiles({
        seed: 8303,
        size: 512,
        columns: 8,
        rows: 8,
        swatches: swatches(['#2f6b62', 4], ['#d9cfb8', 3], ['#2b4f78', 2], ['#7a8f5a', 1], ['#a8552f', 1]),
        groutWidth: 0.08,
        bevelWidth: 0.1,
        grout: grout('#bfae8e', 0.95),
        roughnessRange: [0.25, 0.5],
        brightnessJitter: 0.15,
        grime: 0.55,
    }),
};

/** Sand, grass, gravel and leaf litter under an open sky, the walls that rise out of them, and the woods. */
export const outdoorMaterials = {
    sand: { kind: 'standard', textures: textures.sand, repeatMeters: [3, 3] },
    grass: { kind: 'standard', textures: textures.grass, repeatMeters: [2.5, 2.5] },
    gravel: { kind: 'standard', textures: textures.gravel, repeatMeters: [2, 2] },
    sandstone: { kind: 'standard', textures: textures.sandstone, repeatMeters: [3, 3] },
    panelConcrete: { kind: 'standard', textures: textures.panelConcrete, repeatMeters: [3.2, 2.8] },
    forestFloor: { kind: 'standard', textures: textures.forestFloor, repeatMeters: [2.6, 2.6] },
    bark: { kind: 'standard', textures: textures.bark, repeatMeters: [1.2, 2.4] },
    /** An old dry-stone wall gone green, where the woods are walled in. */
    mossStone: { kind: 'standard', textures: textures.mossStone, repeatMeters: [2.4, 1.6] },
    /** Undergrowth too dense to see into, where a wall of the woods rises. */
    forestThicket: { kind: 'standard', textures: textures.forestThicket, repeatMeters: [4, 4] },
    /** Needles and leaves high in the dark canopy, and the ferns under it. */
    foliageDark: { ...plain('#1e2a19', 0.85), sway: 0.12 },
    foliageOlive: { ...plain('#2f3a1f', 0.85), sway: 0.12 },
    fern: { ...plain('#2c4223', 0.7), sway: 0.06 },
    deadwood: plain('#4a4238', 0.95),
    /** Glazed tilework round a doorway or over a dome, its colours dulled by sand. */
    zellige: { kind: 'standard', textures: textures.zellige, repeatMeters: [0.8, 0.8] },
    /** Painted doors and shutters of the desert quarter, the paint gone chalky. */
    doorBlue: plain('#2e5872', 0.75),
    doorGreen: plain('#3a5f4d', 0.75),
    /** A pale toadstool cap, the only bright thing on the forest floor. */
    toadstool: plain('#c9bfa6', 0.55),
    /** Pebbledash and brick for the lots' walls, in the finishes of a wing. */
    fieldRender: { kind: 'standard', textures: textures.fieldRender, repeatMeters: [3, 3] },
    fieldBrick: { kind: 'standard', textures: textures.fieldBrick, repeatMeters: [2.4, 2.4] },
    /** Mud walls, brown and whitewashed, and the white crust of a dried salt lake. */
    adobe: { kind: 'standard', textures: textures.adobe, repeatMeters: [3, 3] },
    adobeWhite: { kind: 'standard', textures: textures.adobeWhite, repeatMeters: [3, 3] },
    saltCrust: { kind: 'standard', textures: textures.saltCrust, repeatMeters: [2.6, 2.6], footstep: 'gravel' },
    /** A wall of white birch trunks, a bank of earth and roots, and leaves gone to autumn or to fern. */
    birchWall: { kind: 'standard', textures: textures.birchWall, repeatMeters: [1.4, 2.8] },
    rootBank: { kind: 'standard', textures: textures.rootBank, repeatMeters: [2.4, 2.4] },
    thicketAutumn: { kind: 'standard', textures: textures.thicketAutumn, repeatMeters: [3.5, 3.5] },
    thicketFern: { kind: 'standard', textures: textures.thicketFern, repeatMeters: [3.5, 3.5] },
    /** Straw, for bales, ricks and scarecrows. */
    hay: { kind: 'standard', textures: textures.hay, repeatMeters: [0.8, 0.8] },
    /** Ploughed ground of an allotment or an orchard's rows. */
    plotSoil: { kind: 'standard', textures: textures.plotSoil, repeatMeters: [2, 2], footstep: 'grass' },
    cropGreen: { ...plain('#4c7a2e', 0.8), sway: 0.1 },
    cropGold: { ...plain('#b8962f', 0.85), sway: 0.1 },
    fruitRed: plain('#a3281f', 0.45),
    fruitYellow: plain('#c9a62c', 0.5),
    pumpkin: plain('#c4621a', 0.6),
    palmFrond: { ...plain('#3f6a2a', 0.65), sway: 0.14 },
    birchLeaf: { ...plain('#b5a53a', 0.8), sway: 0.14 },
    autumnLeaf: { ...plain('#a4521e', 0.85), sway: 0.12 },
    mushroomRed: plain('#a3302a', 0.5),
    peat: { ...plain('#2b2218', 0.97), footstep: 'grass' },
    /**
     * Grass growing up out of the ground in tufts, green under the trees and straw-dry on the sand: crossed
     * cards of blades with air between them.
     */
    grassTuft: {
        kind: 'standard',
        textures: textures.grassTuft,
        repeatMeters: [1, 1],
        cutout: true,
        sway: 0.08,
        castShadow: false,
    },
    dryTuft: {
        kind: 'standard',
        textures: textures.dryTuft,
        repeatMeters: [1, 1],
        cutout: true,
        sway: 0.08,
        castShadow: false,
    },
    /** Cushions of moss heaped over the forest floor. */
    moss: { kind: 'standard', textures: textures.moss, repeatMeters: [0.6, 0.6], footstep: 'grass' },
    /** Spring water in an oasis, and the brown water of a bog. */
    oasisWater: { kind: 'water', color: '#2c7a70', clarity: 0.7 },
    bogWater: { kind: 'water', color: '#2a2a18', clarity: 0.3 },
    streamWater: { kind: 'water', color: '#35564f', clarity: 0.75 },
    rustedTank: plain('#7a4a2e', 0.8, 0.3),
    signEnamel: plain('#2f5a7a', 0.45),
    greenhouseFrame: plain('#cfd2cf', 0.5),
} as const satisfies Record<string, MaterialSpec>;
