import { type MaterialSpec, recipe } from '../materialSpec';
import { photoGroundTexture } from '../textures/groundTextures';
import { fabricTexture, plasterTexture } from '../textures/surfaceTextures';
import { looseNet, runningBands, swellingSpots } from '../textures/thrownTextures';
import { plankTexture } from '../textures/woodTextures';
import { hex, laidAt, plain } from './helpers';

const textures = {
    whiteWall: recipe(() => plasterTexture({ seed: 12101, color: hex('#f1efea') })),
    greyWall: recipe(() => plasterTexture({ seed: 12102, color: hex('#b9b8b4') })),
    oakBoards: laidAt([3, 1.2], (meters) =>
        plankTexture({ seed: 12103, color: hex('#c9a87c'), boards: 4, gap: 0.02, contrast: 0.14, length: 1.2, meters }),
    ),
    darkBoards: laidAt([3, 1.2], (meters) =>
        plankTexture({ seed: 12104, color: hex('#5a3e2a'), boards: 4, gap: 0.02, contrast: 0.2, length: 1.2, meters }),
    ),
    salonRed: laidAt([1.2, 1.2], (meters) => fabricTexture({ seed: 12105, color: hex('#7c2228'), meters })),
    salonGreen: laidAt([1.2, 1.2], (meters) => fabricTexture({ seed: 12106, color: hex('#2f4a3e'), meters })),
    resin: recipe(() => plasterTexture({ seed: 12107, color: hex('#d6d4cf') })),
    blueWall: recipe(() => plasterTexture({ seed: 12108, color: hex('#4b5b72') })),
    oxbloodWall: recipe(() => plasterTexture({ seed: 12109, color: hex('#52211f') })),
    greenWall: recipe(() => plasterTexture({ seed: 12110, color: hex('#27402f') })),
    charcoalWall: recipe(() => plasterTexture({ seed: 12111, color: hex('#303236') })),
    ochreWall: recipe(() => plasterTexture({ seed: 12112, color: hex('#b98d4a') })),
    lilacWall: recipe(() => plasterTexture({ seed: 12114, color: hex('#a39aa6') })),
    granite: laidAt([5, 5], (meters) =>
        photoGroundTexture({ seed: 12115, color: hex('#8e9093'), meters, ground: 'pebbledConcrete', roughness: 0.3 }),
    ),
    turbineFloor: laidAt([6, 6], (meters) =>
        plasterTexture({ seed: 12116, color: hex('#9b9da0'), meters, photo: 'concrete' }),
    ),
    spotsOnBlue: recipe(() => swellingSpots({ seed: 12120, ground: hex('#1a2bb0'), ink: hex('#ff6a4a') })),
    spotsOnPink: recipe(() => swellingSpots({ seed: 12121, ground: hex('#e83a86'), ink: hex('#fff0dc') })),
    bandsInBlack: recipe(() => runningBands({ seed: 12122, ground: hex('#08080a'), ink: hex('#f2efe6') })),
    bandsOnFire: recipe(() => runningBands({ seed: 12123, ground: hex('#6a0f8a'), ink: hex('#ff8a1e') })),
    netOnGreen: recipe(() => looseNet({ seed: 12124, ground: hex('#0c6b52'), ink: hex('#ff9ec4') })),
    rawConcrete: laidAt([4, 4], (meters) =>
        plasterTexture({ seed: 12113, color: hex('#5b5a57'), meters, photo: 'concrete' }),
    ),
};

/**
 * The gallery's white walls and pale boards, the grey of a contemporary hall's resin floor, a museum's red
 * and green silk over dark boards, and the black of a room where a film plays.
 */
export const galleryMaterials = {
    /** Plaster painted white so often it has no texture left: the white cube. */
    galleryWhite: { kind: 'standard', textures: textures.whiteWall, repeatMeters: [3, 3], roughness: 0.92 },
    /** A warm mid grey, for a wall that sets off something pale. */
    galleryGrey: { kind: 'standard', textures: textures.greyWall, repeatMeters: [3, 3], roughness: 0.92 },
    /** Wide boards of pale oak, oiled, running the length of the room. */
    galleryOak: {
        kind: 'standard',
        ...textures.oakBoards,
        footstep: 'wood',
        reflection: { intensity: 0.25 },
    },
    /** Dark stained boards in an old museum's rooms. */
    galleryDarkOak: {
        kind: 'standard',
        ...textures.darkBoards,
        footstep: 'wood',
        reflection: { intensity: 0.35 },
    },
    /** A seamless floor of pale grey resin, polished so the room stands upside down in it. */
    galleryResin: {
        kind: 'standard',
        textures: textures.resin,
        repeatMeters: [5, 5],
        footstep: 'concrete',
        roughness: 0.3,
        reflection: { intensity: 0.7 },
    },
    /** Silk stretched over the walls of a picture gallery, in claret and in a deep bottle green. */
    gallerySalonRed: { kind: 'standard', ...textures.salonRed },
    gallerySalonGreen: { kind: 'standard', ...textures.salonGreen },
    /** Plaster in the colours of a picture gallery's rooms: a grey-blue, oxblood, bottle green, charcoal and ochre. */
    galleryBlue: { kind: 'standard', textures: textures.blueWall, repeatMeters: [3, 3], roughness: 0.92 },
    galleryOxblood: { kind: 'standard', textures: textures.oxbloodWall, repeatMeters: [3, 3], roughness: 0.92 },
    galleryGreen: { kind: 'standard', textures: textures.greenWall, repeatMeters: [3, 3], roughness: 0.92 },
    galleryCharcoal: { kind: 'standard', textures: textures.charcoalWall, repeatMeters: [3, 3], roughness: 0.92 },
    galleryLilac: { kind: 'standard', textures: textures.lilacWall, repeatMeters: [3, 3], roughness: 0.92 },
    /** Big slabs of polished grey granite, flecked and a little darker here and there. */
    galleryGranite: {
        kind: 'standard',
        ...textures.granite,
        normalScale: 0.12,
        footstep: 'tile',
        roughness: 0.3,
        reflection: { intensity: 0.65 },
    },
    /** Concrete ground to a gloss, the length of a hall, so every truss stands upside down in it. */
    galleryTurbineFloor: {
        kind: 'standard',
        ...textures.turbineFloor,
        footstep: 'concrete',
        roughness: 0.2,
        reflection: { intensity: 0.9 },
    },
    galleryOchre: { kind: 'standard', textures: textures.ochreWall, repeatMeters: [3, 3], roughness: 0.92 },
    /** Dark raw concrete, stained and cold: the walls and floors of a chamber built for a projection. */
    galleryRawConcrete: {
        kind: 'standard',
        ...textures.rawConcrete,
        footstep: 'concrete',
        normalScale: 1.2,
        roughness: 0.8,
    },
    /** What is left of a wall's own colour where a picture hung over it for years. */
    galleryOxbloodKept: plain('#8a2f2a', 0.92),
    galleryGreenKept: plain('#3a6b4a', 0.92),
    galleryBlueKept: plain('#5f7fae', 0.92),
    galleryCharcoalKept: plain('#50545d', 0.92),
    /** Hide and satin stretched over padding, for walls done up as an old sofa is. */
    padOxblood: { ...plain('#54161a', 0.42), clearcoat: { amount: 0.3, roughness: 0.45 } },
    padGreen: { ...plain('#1d4032', 0.42), clearcoat: { amount: 0.3, roughness: 0.45 } },
    padInk: { ...plain('#1a2338', 0.42), clearcoat: { amount: 0.3, roughness: 0.45 } },
    padRose: { ...plain('#d79aa0', 0.5), clearcoat: { amount: 0.25, roughness: 0.4 } },
    padRoseButton: plain('#b56f78', 0.5),
    /** The matt black of a room built to show a film. */
    galleryBlack: { ...plain('#141414', 0.95), footstep: 'concrete' },
    /** Black glass laid as a floor, for a room of lights: every one of them hangs under it too. */
    galleryBlackGlass: { ...plain('#08090b', 0.12), footstep: 'tile', reflection: { intensity: 1 } },
    /** Patterns thrown by a projector: flat light of their own, with no shade in them for a shape to show by. */
    thrownSpotsBlue: { kind: 'emissive', color: '#ffffff', luminance: 0.85, textures: textures.spotsOnBlue },
    thrownSpotsPink: { kind: 'emissive', color: '#ffffff', luminance: 0.8, textures: textures.spotsOnPink },
    thrownBandsBlack: { kind: 'emissive', color: '#ffffff', luminance: 0.75, textures: textures.bandsInBlack },
    thrownBandsFire: { kind: 'emissive', color: '#ffffff', luminance: 0.85, textures: textures.bandsOnFire },
    thrownNet: { kind: 'emissive', color: '#ffffff', luminance: 0.85, textures: textures.netOnGreen },
    /** Black lacquer, deep and wet, for a thing that ought to look as if it were breathing. */
    lacquerInk: { ...plain('#0c0b12', 0.18), clearcoat: { amount: 0.8, roughness: 0.1 } },
    /** A shadow painted on a white wall. */
    paintedShadow: plain('#3d3a38', 0.95),
    /** The white of a gallery's ceiling. */
    galleryCeiling: plain('#ecebe6', 0.95),
} as const satisfies Record<string, MaterialSpec>;
