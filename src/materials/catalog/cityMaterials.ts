import { type MaterialSpec, recipe, type StandardSpec } from '../materialSpec';
import { asphaltTexture } from '../textures/groundTextures';
import { boardFormedConcreteTexture } from '../textures/stoneTextures';
import { plasterTexture } from '../textures/surfaceTextures';
import { glow, grout, hex, plain, swatches, tiles } from './helpers';

const textures = {
    wetAsphalt: recipe(() => asphaltTexture({ seed: 51, color: hex('#3a3b3e'), wetness: 0.55 })),
    alleyAsphalt: recipe(() => asphaltTexture({ seed: 52, color: hex('#2f2e2c'), wetness: 0.85 })),
    garageFloor: recipe(() => asphaltTexture({ seed: 53, color: hex('#77746d'), wetness: 0.1 })),
    brickDark: tiles({
        seed: 54,
        size: 512,
        columns: 4,
        rows: 16,
        staggered: true,
        swatches: swatches(['#4a2a24', 5], ['#3e231f', 4], ['#5a3328', 2], ['#2e1c19', 2]),
        groutWidth: 0.12,
        bevelWidth: 0.05,
        grout: grout('#2a2624', 0.95),
        roughnessRange: [0.7, 0.92],
        grime: 0.6,
    }),
    brickRed: tiles({
        seed: 55,
        size: 512,
        columns: 4,
        rows: 16,
        staggered: true,
        swatches: swatches(['#7a3a2a', 5], ['#6a3224', 4], ['#8a4532', 2], ['#4f2a20', 2]),
        groutWidth: 0.12,
        bevelWidth: 0.05,
        grout: grout('#4a4440', 0.95),
        roughnessRange: [0.72, 0.95],
        grime: 0.7,
    }),
    grimeTile: tiles({
        seed: 56,
        columns: 10,
        swatches: swatches(['#1f2a2e', 5], ['#25333a', 3], ['#2c2730', 2]),
        groutWidth: 0.08,
        grout: grout('#0c0f10', 0.7),
        roughnessRange: [0.05, 0.25],
        grime: 0.5,
    }),
    concreteBlock: tiles({
        seed: 57,
        size: 512,
        columns: 2,
        rows: 4,
        staggered: true,
        swatches: swatches(['#8c8a84', 4], ['#83817b', 3], ['#96938c', 2]),
        groutWidth: 0.03,
        bevelWidth: 0.02,
        grout: grout('#6f6d68', 0.95),
        roughnessRange: [0.85, 0.97],
        grime: 0.45,
    }),
    garageConcrete: recipe(() => boardFormedConcreteTexture({ seed: 58, color: hex('#8e8b84'), boards: 4 })),
    grimeConcrete: recipe(() => plasterTexture({ seed: 59, color: hex('#55534f'), stain: 0.45 })),
};

/** Wet night streets, alleys, neon arcades and parking garages. */
/** Car paint: a coloured base under a clear lacquer that catches the lights. */
const carPaint = (color: string, roughness = 0.42, metalness = 0): StandardSpec => ({
    ...plain(color, roughness, metalness),
    clearcoat: { amount: 0.8, roughness: 0.14 },
});

export const cityMaterials = {
    carOxblood: carPaint('#5e1517'),
    carCream: carPaint('#d6ccb4'),
    carTeal: carPaint('#2a5557'),
    carSilver: carPaint('#8f949a', 0.35, 0.7),
    carBlack: carPaint('#121315', 0.3),
    carMustard: carPaint('#a88128'),
    carBrown: carPaint('#4a3222', 0.4, 0.3),
    carPowderBlue: carPaint('#7f9db3'),
    /** Tinted car glass: dark, glossy, mirroring the lights. */
    carGlass: plain('#0c1113', 0.12, 0.25),
    /** The canvas of a dust cover over a car that has not moved in years. */
    carCover: { ...plain('#8c8f8a', 0.96), translucency: { color: '#f0ece0', wrap: 0.4 } },
    wetAsphalt: {
        kind: 'standard',
        textures: textures.wetAsphalt,
        repeatMeters: [4, 4],
        reflection: { intensity: 1 },
        normalScale: 0.6,
        rainRings: true,
    },
    alleyAsphalt: {
        kind: 'standard',
        textures: textures.alleyAsphalt,
        repeatMeters: [3, 3],
        reflection: { intensity: 1 },
        normalScale: 0.6,
        rainRings: true,
    },
    garageFloor: {
        kind: 'standard',
        textures: textures.garageFloor,
        repeatMeters: [3, 3],
        reflection: { intensity: 0.4 },
    },
    brickDark: { kind: 'standard', textures: textures.brickDark, repeatMeters: [1, 1.2], normalScale: 1.2 },
    brickRed: { kind: 'standard', textures: textures.brickRed, repeatMeters: [1, 1.2], normalScale: 1.2 },
    grimeTile: { kind: 'standard', textures: textures.grimeTile, repeatMeters: [1, 1], reflection: { intensity: 0.9 } },
    grimeTileWall: { kind: 'standard', textures: textures.grimeTile, repeatMeters: [0.8, 0.8] },
    concreteBlock: { kind: 'standard', textures: textures.concreteBlock, repeatMeters: [0.8, 0.8] },
    garageConcrete: { kind: 'standard', textures: textures.garageConcrete, repeatMeters: [3, 3] },
    grimeConcrete: { kind: 'standard', textures: textures.grimeConcrete, repeatMeters: [2.5, 2.5] },
    roadPaint: { ...plain('#d9d6cc', 0.55), rainRings: true },
    darkWindow: plain('#14171c', 0.08, 0.3),
    litWindow: glow('#ffc98a', 1.6),
    paintYellow: plain('#d1a326', 0.6),
    curb: plain('#77746e', 0.85),
} as const satisfies Record<string, MaterialSpec>;
