import type { Vec2 } from '../../types/geometry';
import { type MaterialSpec, recipe, type StandardSpec } from '../materialSpec';
import { ballastTexture } from '../textures/ballastTexture';
import { cornLeafTexture, cornStandSize, cornStandTexture } from '../textures/cornTextures';
import {
    crazyPavingTexture,
    panotTexture,
    pantileTexture,
    planeBarkTexture,
    ribbedPavingTexture,
} from '../textures/estateTextures';
import { courseStoneTexture } from '../textures/grandTextures';
import { photoGroundTexture } from '../textures/groundTextures';
import { reedStandTexture } from '../textures/reedTextures';
import { dryStoneTexture } from '../textures/rockTextures';
import { boardFormedConcreteTexture } from '../textures/stoneTextures';
import { plasterTexture } from '../textures/surfaceTextures';
import {
    adobeTexture,
    birchBarkTexture,
    clippedHedgeTexture,
    frondTexture,
    furrowTexture,
    grassBladeTexture,
    grassTuftTexture,
    hedgeFringeAspect,
    hedgeFringeTexture,
    leafClusterTexture,
    mossTexture,
    pebbledashTexture,
    pineTuftTexture,
    planeTwigTexture,
    rootBankTexture,
    saltCrustTexture,
    strawTexture,
    willowStrandTexture,
} from '../textures/wildTextures';
import { grout, hex, laidAt, leafCard, plain, swatches, tiles } from './helpers';

/** The open grounds' surfaces, painted again for the ragged fringes they lay over the ground beside them. */
const sandMeters: Vec2 = [3, 3];
const sandSurface = () => photoGroundTexture({ seed: 71, color: hex('#d8b98a'), meters: sandMeters, ground: 'sand' });
const grassMeters: Vec2 = [2.5, 2.5];
const grassSurface = () =>
    photoGroundTexture({ seed: 72, color: hex('#5c7a3a'), meters: grassMeters, ground: 'grass' });
const forestFloorMeters: Vec2 = [3, 3];
const forestFloorSurface = () =>
    photoGroundTexture({ seed: 76, color: hex('#4a3a26'), meters: forestFloorMeters, ground: 'forestFloor' });

/** A garden hedge in daylight, its face and the shoots along its top. */
const hedgeLeaf = { color: hex('#3a5030'), tip: hex('#75904e') };
const hedgeMeters = 1.5;

/** The sward of the downs, a fresher green than any lot's, and as far from the green of a toy. */
const downsMeters: Vec2 = [2.5, 2.5];
const downsSurface = () =>
    photoGroundTexture({ seed: 8240, color: hex('#5f8338'), meters: downsMeters, ground: 'grass' });

/** Corn at the end of its year: still green at the head, straw lower down, brown where it is dead. */
const cornTones = { green: hex('#56642f'), turning: hex('#87803f'), dry: hex('#b39a68'), dead: hex('#6e5638') };

const textures = {
    downsTurf: recipe(downsSurface),
    downsPath: laidAt([2, 2], (meters) =>
        photoGroundTexture({ seed: 8244, color: hex('#cdbf98'), meters, ground: 'gravel', contrast: 0.6 }),
    ),
    brookBed: laidAt([2, 2], (meters) =>
        photoGroundTexture({ seed: 8245, color: hex('#2c5f3c'), meters, ground: 'gravel', contrast: 0.7 }),
    ),
    windGrass: recipe(() => grassTuftTexture({ seed: 8241, color: hex('#39541f'), tip: hex('#5a7533'), foot: 1 })),
    corn: recipe(() => cornLeafTexture({ seed: 8242, tones: cornTones })),
    cornStand: recipe(() => cornStandTexture({ seed: 8246, tones: cornTones })),
    giantReeds: recipe(() =>
        reedStandTexture({
            seed: 8261,
            tones: { green: hex('#86a05a'), turning: hex('#a9b06a'), dry: hex('#c9b98a'), plume: hex('#d6bf98') },
        }),
    ),
    cornEarth: laidAt([3, 3], (meters) =>
        photoGroundTexture({ seed: 8247, color: hex('#4b463c'), meters, ground: 'soil', roughness: 0.96 }),
    ),
    sand: recipe(sandSurface),
    grass: recipe(grassSurface),
    gravel: laidAt([2, 2], (meters) =>
        photoGroundTexture({ seed: 73, color: hex('#7d776c'), meters, ground: 'gravel' }),
    ),
    ballast: recipe(() =>
        ballastTexture({
            seed: 8262,
            tones: ['#a39c91', '#8d8880', '#b3aa9b', '#79756f', '#9a8d7c', '#c0b8aa'].map((each) => hex(each)),
            rust: hex('#7d5b40'),
        }),
    ),
    railwayStone: laidAt([2.4, 2], (meters) =>
        courseStoneTexture({ seed: 8263, color: hex('#b39169'), courses: 5, meters }),
    ),
    sandstone: laidAt([3, 3], (meters) => plasterTexture({ seed: 74, color: hex('#c79f72'), meters, photo: 'rock' })),
    panelConcrete: laidAt([3.2, 2.8], (meters) =>
        boardFormedConcreteTexture({ seed: 75, color: hex('#a7a49b'), boards: 2, meters }),
    ),
    forestFloor: recipe(forestFloorSurface),
    bark: laidAt([1.2, 2.4], (meters) =>
        photoGroundTexture({ seed: 77, color: hex('#3b3128'), meters, ground: 'bark', turned: false, roughness: 0.95 }),
    ),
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
    forestThicket: laidAt([4, 4], (meters) =>
        photoGroundTexture({ seed: 79, color: hex('#2a3322'), meters, ground: 'grass' }),
    ),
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
    estateAsphalt: laidAt([4.4, 4.4], (meters) =>
        photoGroundTexture({ seed: 8241, color: hex('#6b6963'), meters, ground: 'asphalt', contrast: 1.1, cracks: 1 }),
    ),
    estatePatch: laidAt([3.1, 3.1], (meters) =>
        photoGroundTexture({ seed: 8244, color: hex('#4b4a47'), meters, ground: 'asphalt', contrast: 1 }),
    ),
    estateCream: laidAt([2.5, 2.5], (meters) => plasterTexture({ seed: 8249, color: hex('#e6dcc2'), meters })),
    estateRose: laidAt([2.5, 2.5], (meters) => plasterTexture({ seed: 8248, color: hex('#d9a090'), meters })),
    estateRoughcast: recipe(() => pebbledashTexture({ seed: 8250, color: hex('#b7a78f') })),
    estateGranite: recipe(() => pebbledashTexture({ seed: 8251, color: hex('#ad8578'), size: 256 })),
    crazyPaving: recipe(() =>
        crazyPavingTexture({
            seed: 8252,
            color: hex('#b9ad94'),
            stones: [hex('#7d4a2c'), hex('#5f5a48'), hex('#8a6a45'), hex('#6d6350'), hex('#96603a'), hex('#4f4d43')],
        }),
    ),
    planeBark: recipe(() => planeBarkTexture({ seed: 8253, color: hex('#837c69') })),
    ribbedPaving: recipe(() => ribbedPavingTexture({ seed: 8254, color: hex('#a9a497'), slabs: [4, 4] })),
    archedPaving: recipe(() => ribbedPavingTexture({ seed: 8255, color: hex('#7d5147'), slabs: [4, 6], arched: true })),
    estateBrick: tiles({
        seed: 8256,
        size: 512,
        columns: 4,
        rows: 16,
        staggered: true,
        swatches: swatches(['#bd7450', 5], ['#b06745', 3], ['#c98560', 3], ['#9f5a3c', 1]),
        groutWidth: 0.1,
        bevelWidth: 0.05,
        grout: grout('#a3917d', 0.95),
        roughnessRange: [0.78, 0.95],
        grime: 0.35,
    }),
    estatePaving: recipe(() => panotTexture({ seed: 8245, color: hex('#aba596') })),
    estateStone: laidAt([2.2, 2.2], (meters) => dryStoneTexture({ seed: 8242, color: hex('#a8987c'), meters })),
    pantile: recipe(() =>
        pantileTexture({
            seed: 8243,
            clays: [hex('#b4603f'), hex('#a65237'), hex('#c4744d'), hex('#94482f'), hex('#b96a4a')],
            across: 8,
            rows: 5,
        }),
    ),
    greyRubble: recipe(() =>
        crazyPavingTexture({
            seed: 8257,
            color: hex('#8f8b82'),
            stones: [hex('#6f6e6a'), hex('#83807a'), hex('#696966'), hex('#928d84'), hex('#77706a')],
            cells: 9,
        }),
    ),
    estateBlind: tiles({
        seed: 8258,
        size: 256,
        columns: 1,
        rows: 10,
        swatches: swatches(['#e4dfd0', 5], ['#ddd7c6', 3]),
        groutWidth: 0.1,
        bevelWidth: 0.3,
        grout: grout('#7c776b', 0.7),
        roughnessRange: [0.45, 0.6],
        grime: 0.25,
    }),
    adobe: recipe(() => adobeTexture({ seed: 8203, color: hex('#b98d62') })),
    adobeWhite: recipe(() => adobeTexture({ seed: 8204, color: hex('#d9cdb4') })),
    saltCrust: recipe(() => saltCrustTexture({ seed: 8205, color: hex('#e6e1d6') })),
    birchWall: recipe(() => birchBarkTexture({ seed: 8206, color: hex('#cfc8b8') })),
    rootBank: laidAt([2.4, 2.4], (meters) => rootBankTexture({ seed: 8207, color: hex('#2e2318'), meters })),
    hay: recipe(() => strawTexture({ seed: 8210, color: hex('#c9a95a') })),
    plotSoil: laidAt([2, 2], (meters) => furrowTexture({ seed: 8211, color: hex('#4a3626'), meters })),
    grassTuft: recipe(() => grassTuftTexture({ seed: 8212, color: hex('#46592a'), tip: hex('#8c9850') })),
    grassBlade: recipe(() =>
        grassBladeTexture({
            seed: 8212,
            color: hex('#46592a'),
            tip: hex('#8c9850'),
            dry: hex('#8a7448'),
            dryTip: hex('#d6c08a'),
        }),
    ),
    dryTuft: recipe(() => grassTuftTexture({ seed: 8213, color: hex('#8a7448'), tip: hex('#d6c08a') })),
    moss: recipe(() => mossTexture({ seed: 8214, color: hex('#1f3316'), tint: hex('#5d7a2a') })),
    clippedHedge: recipe(() => clippedHedgeTexture({ seed: 8221, ...hedgeLeaf })),
    hedgeFringe: recipe(() => hedgeFringeTexture({ seed: 8222, ...hedgeLeaf })),
    leafDark: recipe(() => leafClusterTexture({ seed: 8215, color: hex('#1a2614'), tip: hex('#4c6a2c') })),
    leafPine: recipe(() => pineTuftTexture({ seed: 8246, color: hex('#1b2f13'), tip: hex('#54722a') })),
    planeLeaf: recipe(() => planeTwigTexture({ seed: 8264, color: hex('#2c4d17'), tip: hex('#7a9c36') })),
    bougainvillea: recipe(() => leafClusterTexture({ seed: 8247, color: hex('#6a1558'), tip: hex('#bd4aa0') })),
    leafOlive: recipe(() =>
        leafClusterTexture({ seed: 8216, color: hex('#29331c'), tip: hex('#727e56'), size: 512, narrow: true }),
    ),
    leafAutumn: recipe(() => leafClusterTexture({ seed: 8217, color: hex('#5a2a12'), tip: hex('#c8762c') })),
    leafBirch: recipe(() => leafClusterTexture({ seed: 8218, color: hex('#6a5c1c'), tip: hex('#d8c45a') })),
    leafGreen: recipe(() => leafClusterTexture({ seed: 8219, color: hex('#2c4a1c'), tip: hex('#7a9e3c') })),
    needleDark: recipe(() => frondTexture({ seed: 8220, color: hex('#141e12'), tip: hex('#3e5832') })),
    cypressLeaf: recipe(() => frondTexture({ seed: 8265, color: hex('#121e10'), tip: hex('#3a5529'), close: true })),
    needleOlive: recipe(() => frondTexture({ seed: 8221, color: hex('#222a16'), tip: hex('#5a643c') })),
    willowStrands: recipe(() => willowStrandTexture({ seed: 8235, color: hex('#2e3d18'), tip: hex('#a3a84c') })),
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

const sand = { kind: 'standard', textures: textures.sand, repeatMeters: sandMeters } satisfies StandardSpec;
const grass = {
    kind: 'standard',
    textures: textures.grass,
    repeatMeters: grassMeters,
    patches: { cover: 0.24, meters: 0.8, amount: 0.7, color: '#8c804d' },
} satisfies StandardSpec;
const forestFloor = {
    kind: 'standard',
    textures: textures.forestFloor,
    repeatMeters: forestFloorMeters,
    patches: { cover: 0.12, meters: 0.8, amount: 0.65, color: '#263317', roughness: -0.08 },
} satisfies StandardSpec;

const cornSheet = {
    kind: 'standard',
    textures: textures.cornStand,
    repeatMeters: [...cornStandSize],
    sway: 0.12,
    litFromAbove: true,
} satisfies StandardSpec;

/** Sand, grass, gravel and leaf litter under an open sky, the walls that rise out of them, and the woods. */
/** Distemper that has had the desert blowing at it, down to the plaster in blotches. */
const sandblown = (color: string): StandardSpec => ({
    ...plain(color, 0.92),
    patches: { cover: 0.16, meters: 1.5, amount: 0.5, color: '#d8c9a6' },
});

/** The rooms of a good house left to the dunes, darker below the rail than above it. */
const housePaints = {
    houseTeal: sandblown('#3f7f7c'),
    houseMint: sandblown('#a9cdbb'),
    houseOchre: sandblown('#b9762c'),
    houseCream: sandblown('#e6cf96'),
    houseRose: sandblown('#9c4a44'),
    houseBlush: sandblown('#dcaa98'),
    houseTrim: sandblown('#e9e4d6'),
} as const satisfies Record<string, StandardSpec>;

export const outdoorMaterials = {
    sand,
    downsTurf: {
        kind: 'standard',
        textures: textures.downsTurf,
        repeatMeters: downsMeters,
        patches: { cover: 0.3, meters: 2.2, amount: 0.3, color: '#7c9a45', roughness: 0 },
        footstep: 'grass',
    },
    /** The chalk of the paths over the downs, trodden bare, and the gravel their brooks run over. */
    downsPath: { kind: 'standard', ...textures.downsPath },
    brookBed: { kind: 'standard', ...textures.brookBed },
    /** A lawn mown as no lawn ever is, in stripes: the pale ones and the deep. */
    showLawn: { kind: 'standard', textures: textures.downsTurf, repeatMeters: downsMeters, footstep: 'grass' },
    showLawnDeep: {
        kind: 'standard',
        textures: textures.downsTurf,
        repeatMeters: downsMeters,
        color: '#a9bd9c',
        footstep: 'grass',
    },
    /** The long grass of the downs, in waves before the wind. */
    windGrass: {
        kind: 'standard',
        textures: textures.windGrass,
        repeatMeters: [1, 1],
        // Quite dull, or a low moon ahead turns every blade of a whole hillside white.
        roughness: 1.33,
        cutout: true,
        litFromAbove: true,
        wave: 0.3,
        castShadow: false,
    },
    /** The leaves, stalks and tassels of corn over head height. */
    corn: {
        kind: 'standard',
        textures: textures.corn,
        repeatMeters: [1, 1],
        thin: true,
        sway: 0.16,
        castShadow: false,
    },
    /**
     * The stand behind the nearest plants: its ragged top, and its foot, too thick to see through. The foot is drawn
     * without holes, at half the cost. It alone throws the stand's shadow.
     */
    cornStand: { ...cornSheet, cutout: true, castShadow: false },
    cornThicket: { ...cornSheet, thin: true },
    /** Giant reeds beside a railway, twice as high as a man. */
    giantReeds: {
        kind: 'standard',
        textures: textures.giantReeds,
        repeatMeters: [1, 1],
        cutout: true,
        sway: 0.2,
        litFromAbove: true,
    },
    /** The broken stone a railway lies on. */
    ballast: {
        kind: 'standard',
        textures: textures.ballast,
        repeatMeters: [2.3, 2.3],
        patches: { cover: 0.16, meters: 1.6, amount: 0.3, color: '#4c3a2c' },
        normalScale: 1.2,
        footstep: 'gravel',
    },
    /** The stone a railway faces its banks with, black in streaks where the wet has come through. */
    railwayStone: {
        kind: 'standard',
        ...textures.railwayStone,
        patches: { cover: 0.2, meters: 1.3, amount: 0.45, color: '#3b3026' },
    },
    /** A field of corn seen from too far off to tell one stalk from the next. */
    cornFar: plain('#4c4627', 1),
    /** The earth between the rows, trodden and crumbled. */
    cornEarth: {
        kind: 'standard',
        ...textures.cornEarth,
        footstep: 'grass',
    },
    combineRed: plain('#a63a22', 0.55),
    sunYellow: plain('#d8a824', 0.55),
    grass,
    gravel: { kind: 'standard', ...textures.gravel },
    sandstone: {
        kind: 'standard',
        ...textures.sandstone,
        patches: { cover: 0.07, meters: 0.9, amount: 0.42 },
    },
    panelConcrete: {
        kind: 'standard',
        ...textures.panelConcrete,
        patches: { cover: 0.09, meters: 1.2, amount: 0.35 },
    },
    forestFloor,
    bark: { kind: 'standard', ...textures.bark },
    ...housePaints,
    /** An estate's streets, bleached by years of sun, the stone its walls are faced with, and the red tiles of its roofs. */
    estateAsphalt: { kind: 'standard', ...textures.estateAsphalt, footstep: 'concrete' },
    estatePatch: { kind: 'standard', ...textures.estatePatch, footstep: 'concrete' },
    estatePaving: {
        kind: 'standard',
        textures: textures.estatePaving,
        patches: { cover: 0.12, meters: 0.7, amount: 0.25, color: '#3b372f' },
        repeatMeters: [0.8, 0.8],
        normalScale: 0.8,
        footstep: 'concrete',
    },
    estateStone: { kind: 'standard', ...textures.estateStone, normalScale: 1.2 },
    /** The cream and the pink the houses of the estate are washed with, bleached on their sunny side. */
    estateCream: {
        kind: 'standard',
        ...textures.estateCream,
        patches: { cover: 0.05, meters: 1.2, amount: 0.14 },
    },
    estateRose: {
        kind: 'standard',
        ...textures.estateRose,
        patches: { cover: 0.05, meters: 1.2, amount: 0.16 },
    },
    /** Pebbles thrown at a wall while its render was wet, and the pink granite some of the garden posts are cased in. */
    estateRoughcast: { kind: 'standard', textures: textures.estateRoughcast, repeatMeters: [1.6, 1.6] },
    estateGranite: { kind: 'standard', textures: textures.estateGranite, repeatMeters: [0.9, 0.9], normalScale: 0.4 },
    /** Rust and olive stones fitted together like a puzzle, round the foot of a house and along a garden wall. */
    crazyPaving: { kind: 'standard', textures: textures.crazyPaving, repeatMeters: [1.7, 1.7], normalScale: 1.2 },
    /** Grey stones no two alike, faced and fitted, under the gardens of the later houses. */
    greyRubble: { kind: 'standard', textures: textures.greyRubble, repeatMeters: [1.7, 1.7], normalScale: 1.1 },
    /** The slats of a roller blind, and of the door of a garage. */
    estateBlind: { kind: 'standard', textures: textures.estateBlind, repeatMeters: [0.8, 0.8] },
    /** The orange brick of the houses from the estate's later years. */
    estateBrick: { kind: 'standard', textures: textures.estateBrick, repeatMeters: [1, 1.2] },
    planeBark: { kind: 'standard', textures: textures.planeBark, repeatMeters: [1.3, 1.3] },
    /** The avenue's pavement of grooved slabs, and the red carpets of them laid down its middle, each laid once whole. */
    ribbedPaving: {
        kind: 'standard',
        textures: textures.ribbedPaving,
        repeatMeters: [1.6, 1.6],
        footstep: 'concrete',
    },
    archedPaving: {
        kind: 'standard',
        textures: textures.archedPaving,
        repeatMeters: [1.6, 2.4],
        footstep: 'concrete',
    },
    lemonSkin: plain('#e2b51e', 0.55),
    /** The yellow a kerb is painted where nobody may stop, most of it worn off by those who did. */
    kerbYellow: plain('#b99a48', 0.9),
    /** The canvas of an awning let down over a window in the sun. */
    awningTeal: plain('#2f8f76', 0.85),
    /** The green cloth strung up over a low garden wall, so nobody sees in. */
    gardenNetting: plain('#1f4a38', 0.95),
    pantile: { kind: 'standard', textures: textures.pantile, repeatMeters: [1.8, 1.7], normalScale: 1.5 },
    /** An old dry-stone wall gone green, where the woods are walled in. */
    mossStone: { kind: 'standard', textures: textures.mossStone, repeatMeters: [2.4, 1.6] },
    /** Undergrowth too dense to see into, where a wall of the woods rises. */
    forestThicket: {
        kind: 'standard',
        ...textures.forestThicket,
        patches: { cover: 0.07, meters: 1.2, amount: 0.87 },
    },
    /** Needles and leaves high in the dark canopy, and the ferns under it. */
    foliageDark: { ...plain('#1e2a19', 0.85), sway: 0.22 },
    foliageOlive: { ...plain('#2f3a1f', 0.85), sway: 0.22 },
    fern: { ...plain('#2c4223', 0.7), sway: 0.1 },
    deadwood: plain('#4a4238', 0.95),
    /** Glazed tilework round a doorway or over a dome, its colours dulled by sand. */
    zellige: { kind: 'standard', textures: textures.zellige, repeatMeters: [0.8, 0.8] },
    /** Painted doors and shutters of the desert quarter, the paint gone chalky. */
    doorBlue: plain('#2e5872', 0.75),
    doorGreen: plain('#3a5f4d', 0.75),
    /** A pale toadstool cap, the only bright thing on the forest floor. */
    toadstool: plain('#c9bfa6', 0.55),
    /** Pebbledash and brick for the lots' walls, in the finishes of a wing. */
    fieldRender: {
        kind: 'standard',
        textures: textures.fieldRender,
        patches: { cover: 0.18, meters: 1.2, amount: 0.35, color: '#33332e' },
        repeatMeters: [3, 3],
    },
    fieldBrick: { kind: 'standard', textures: textures.fieldBrick, repeatMeters: [2.4, 2.4] },
    /** Mud walls, brown and whitewashed, and the white crust of a dried salt lake. */
    adobe: { kind: 'standard', textures: textures.adobe, repeatMeters: [3, 3] },
    adobeWhite: { kind: 'standard', textures: textures.adobeWhite, repeatMeters: [3, 3] },
    saltCrust: { kind: 'standard', textures: textures.saltCrust, repeatMeters: [2.6, 2.6], footstep: 'gravel' },
    /** The bark of white birches, and a bank of earth and roots. */
    birchWall: { kind: 'standard', textures: textures.birchWall, repeatMeters: [1.4, 2.8] },
    rootBank: { kind: 'standard', ...textures.rootBank },
    /** Straw, for bales, ricks and scarecrows. */
    hay: {
        kind: 'standard',
        textures: textures.hay,
        patches: { cover: 0.2, meters: 0.4, amount: 0.4, color: '#6d5f3a' },
        repeatMeters: [0.8, 0.8],
    },
    /** Ploughed ground of an allotment or an orchard's rows. */
    plotSoil: { kind: 'standard', ...textures.plotSoil, footstep: 'grass' },
    cropGreen: { ...plain('#4c7a2e', 0.8), sway: 0.1 },
    cropGold: { ...plain('#b8962f', 0.85), sway: 0.1 },
    fruitRed: plain('#a3281f', 0.45),
    fruitYellow: plain('#c9a62c', 0.5),
    pumpkin: plain('#c4621a', 0.6),
    palmFrond: { ...plain('#3f6a2a', 0.65), sway: 0.14, thin: true },
    palmFrondDry: { ...plain('#8a7347', 0.85), sway: 0.14, thin: true },
    birchLeaf: { ...plain('#b5a53a', 0.8), sway: 0.22 },
    autumnLeaf: { ...plain('#a4521e', 0.85), sway: 0.22 },
    /** The shaded hearts of crowns gone to autumn and to aspen yellow, under their sprays. */
    autumnShade: { ...plain('#4e2410', 0.9), sway: 0.22 },
    birchShade: { ...plain('#4e4818', 0.9), sway: 0.22 },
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
        litFromAbove: true,
        sway: 0.14,
        castShadow: false,
    },
    /**
     * Long grass and straw cut blade by blade, for where it stands to the waist, since cards of it that high show for what
     * they are.
     */
    grassBlade: {
        kind: 'standard',
        textures: textures.grassBlade,
        repeatMeters: [1, 1],
        thin: true,
        litFromAbove: true,
        sway: 0.14,
        castShadow: false,
    },
    dryTuft: {
        kind: 'standard',
        textures: textures.dryTuft,
        repeatMeters: [1, 1],
        cutout: true,
        litFromAbove: true,
        sway: 0.14,
        castShadow: false,
    },
    /** A clipped garden hedge in daylight, leaf by leaf, and the shoots that stand ragged along its top. */
    clippedHedge: {
        kind: 'standard',
        textures: textures.clippedHedge,
        repeatMeters: [hedgeMeters, hedgeMeters],
        patches: { cover: 0.4, meters: 0.9, amount: 0.22, roughness: 0 },
    },
    hedgeFringe: {
        kind: 'standard',
        textures: textures.hedgeFringe,
        repeatMeters: [hedgeMeters, hedgeMeters / hedgeFringeAspect],
        cutout: true,
        castShadow: false,
    },
    /**
     * Sprays of leaves fringing a crown, dark green, olive, autumn rust, aspen yellow and an orchard's
     * fresh green: cards with air between the leaves, the light soaking through them.
     */
    leafDark: { ...leafCard, textures: textures.leafDark, translucency: { color: '#3c5a1c', wrap: 0.6 } },
    leafPine: { ...leafCard, textures: textures.leafPine, translucency: { color: '#6f8a24', wrap: 0.5 } },
    /** The broad leaves of a plane tree, which the sun comes through. */
    planeLeaf: { ...leafCard, textures: textures.planeLeaf, translucency: { color: '#a8c43a', wrap: 0.8 } },
    bougainvillea: { ...leafCard, textures: textures.bougainvillea, translucency: { color: '#b03490', wrap: 0.6 } },
    leafOlive: { ...leafCard, textures: textures.leafOlive, translucency: { color: '#5a6224', wrap: 0.6 } },
    leafAutumn: { ...leafCard, textures: textures.leafAutumn, translucency: { color: '#a44a14', wrap: 0.6 } },
    leafBirch: { ...leafCard, textures: textures.leafBirch, translucency: { color: '#a89a2a', wrap: 0.6 } },
    leafGreen: { ...leafCard, textures: textures.leafGreen, translucency: { color: '#5a7e22', wrap: 0.6 } },
    /** Sprays of needles feathering the rims of a spruce's tiers. */
    needleDark: { ...leafCard, textures: textures.needleDark, translucency: { color: '#24361a', wrap: 0.5 } },
    /** The close dark green of a cypress, which takes hardly any of the sun in. */
    cypressLeaf: {
        ...leafCard,
        textures: textures.cypressLeaf,
        translucency: { color: '#1c2a14', wrap: 0.3 },
    },
    needleOlive: { ...leafCard, textures: textures.needleOlive, translucency: { color: '#3c4422', wrap: 0.5 } },
    /** Curtains of willow strands, hung with narrow leaves, falling from a willow's limbs to the ground. */
    willowStrands: { ...leafCard, textures: textures.willowStrands, translucency: { color: '#6a7424', wrap: 0.6 } },
    /** Cushions of moss heaped over the forest floor. */
    moss: { kind: 'standard', textures: textures.moss, repeatMeters: [0.6, 0.6], footstep: 'grass' },
    /** Spring water in an oasis, and the brown water of a bog. */
    oasisWater: { kind: 'water', color: '#2c7a70', clarity: 0.7 },
    bogWater: { kind: 'water', color: '#2a2a18', clarity: 0.3, sky: '#8f9ca3' },
    brookWater: { kind: 'water', color: '#2f9fb8', clarity: 0.4, sky: '#6fabf0' },
    streamWater: { kind: 'water', color: '#35564f', clarity: 0.75 },
    rustedTank: plain('#7a4a2e', 0.8, 0.3),
    signEnamel: plain('#2f5a7a', 0.45),
    greenhouseFrame: plain('#cfd2cf', 0.5),
} as const satisfies Record<string, MaterialSpec>;
