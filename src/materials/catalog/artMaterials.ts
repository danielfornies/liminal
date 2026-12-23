import { type MaterialSpec, recipe, type StandardSpec } from '../materialSpec';
import { type PaintingSubject, paintingSubjectIds, paintingTexture } from '../textures/paintingTexture';
import { plasterTexture } from '../textures/surfaceTextures';
import { hex, plain } from './helpers';

/** How many different canvases each subject has, each painted from a seed of its own. */
export const paintingVariantCount = 3;

type PaintingVariant = 0 | 1 | 2;

/** The key of one canvas: `paintingPortrait` is the first of a subject, `paintingPortrait1` the second. */
type PaintingKey<Subject extends PaintingSubject> = `painting${Capitalize<Subject>}${'' | 1 | 2}`;

/** The seeds the first canvas of each of the oldest subjects was painted from, kept so that it stays as it was. */
const firstSeeds: Partial<Record<PaintingSubject, number>> = {
    portrait: 81,
    corridor: 82,
    shore: 83,
    window: 84,
    house: 85,
    horse: 86,
    stairs: 87,
    table: 88,
    moon: 89,
    pool: 90,
    crowd: 91,
    colourField: 12111,
    stripes: 12112,
    squares: 12113,
    monochrome: 12114,
    gesture: 12115,
};

const paintingKey = <Subject extends PaintingSubject>(subject: Subject, variant: PaintingVariant) =>
    `painting${subject.charAt(0).toUpperCase()}${subject.slice(1)}${variant || ''}` as PaintingKey<Subject>;

const painting = (subject: PaintingSubject, variant: PaintingVariant): StandardSpec => ({
    kind: 'standard',
    textures: recipe(() =>
        paintingTexture(
            subject,
            (variant === 0 ? firstSeeds[subject] : undefined) ??
                13000 + paintingSubjectIds.indexOf(subject) * 3 + variant,
        ),
    ),
    roughness: 0.55,
});

const variants: readonly PaintingVariant[] = [0, 1, 2];

/** Every canvas of every subject. */
const paintingSpecs = Object.fromEntries(
    paintingSubjectIds.flatMap((subject) =>
        variants.map((variant) => [paintingKey(subject, variant), painting(subject, variant)]),
    ),
) as Record<PaintingKey<PaintingSubject>, StandardSpec>;

const wornStoneTexture = recipe(() => plasterTexture({ seed: 13901, color: hex('#b9b3a7') }));

/** The worn stone left out in the rain, darker and more stained the longer it stood there. */
const rainwornStone = (color: string, stain: number): StandardSpec => ({
    kind: 'standard',
    color,
    textures: wornStoneTexture,
    repeatMeters: [0.9, 0.9],
    normalScale: 1,
    solid: { pattern: 'runs', color: '#1f1e1a', scale: 1, amount: stain },
});

/** Statues, casts and paintings: what the world remembers people with. */
export const artMaterials = {
    bronze: { ...plain('#5a4326', 0.34, 0.9), solid: { pattern: 'patina', color: '#4f8a74', scale: 1.6, amount: 0.8 } },
    verdigris: {
        ...plain('#5d8a78', 0.7, 0.25),
        solid: { pattern: 'patina', color: '#2f4f45', scale: 1.3, amount: 0.7 },
    },
    plasterCast: { ...plain('#e9e4d8', 0.92), translucency: { color: '#fff0dc', wrap: 0.3 } },
    /** Carrara for statues: soft white, grey veins running through the block, light glowing into it. */
    marbleStatuary: {
        ...plain('#eeeae3', 0.3),
        solid: { pattern: 'veins', color: '#8e8a86', scale: 1.4, amount: 0.8 },
        translucency: { color: '#ffd6b0', wrap: 0.6 },
    },
    /** Black marble with bright veins, polished. */
    marbleBlack: { ...plain('#19181a', 0.16), solid: { pattern: 'veins', color: '#d9d4cc', scale: 1.1, amount: 0.9 } },
    /** Honey-white stone that light sinks into, faintly banded. */
    alabaster: {
        ...plain('#eadcc4', 0.42),
        solid: { pattern: 'veins', color: '#c9b089', scale: 0.7, amount: 0.45 },
        translucency: { color: '#ffc27a', wrap: 0.85 },
    },
    /** White porcelain under a clear glaze crazed with fine lines. */
    porcelain: {
        ...plain('#f3f4f5', 0.22),
        clearcoat: { amount: 1, roughness: 0.05 },
        solid: { pattern: 'crackle', color: '#a8a296', scale: 9, amount: 0.35 },
        translucency: { color: '#e6eeff', wrap: 0.35 },
    },
    /** Pale green-grey celadon, its glaze crackled. */
    celadon: {
        ...plain('#a8c4b0', 0.24),
        clearcoat: { amount: 1, roughness: 0.06 },
        solid: { pattern: 'crackle', color: '#5f7466', scale: 7, amount: 0.5 },
        translucency: { color: '#d8f2de', wrap: 0.35 },
    },
    /** Fired clay, unglazed, patchy where the kiln was hot. */
    terracotta: { ...plain('#b5694a', 0.85), solid: { pattern: 'patina', color: '#7d3f2b', scale: 2.2, amount: 0.5 } },
    /** Pale limestone full of the shells it was made from. */
    limestone: { ...plain('#d9d3c2', 0.8), solid: { pattern: 'crackle', color: '#a8a190', scale: 5, amount: 0.3 } },
    /** Grey limestone that generations of hands and rain have rubbed smooth, pitted here and there and gone dark in blotches. */
    wornStone: {
        kind: 'standard',
        textures: wornStoneTexture,
        repeatMeters: [0.9, 0.9],
        normalScale: 0.5,
        solid: { pattern: 'patina', color: '#5b574f', scale: 1.9, amount: 0.5 },
    },
    /** The same stone as rain and years leave it, step by step: see `props/dreamer/wear.ts`. */
    wornStoneStained: rainwornStone('#d8d3c8', 0.56),
    wornStoneWeathered: rainwornStone('#aaa599', 0.8),
    wornStoneBlackened: rainwornStone('#827d73', 0.92),
    /** Grey-green jade, deep and waxy, light staying in it. */
    jade: {
        ...plain('#6f9c84', 0.28),
        solid: { pattern: 'veins', color: '#cfe4d4', scale: 1.8, amount: 0.5 },
        translucency: { color: '#b8f0cc', wrap: 0.7 },
    },
    /** Dull grey pewter, soft under the thumb, a little tarnished. */
    pewter: { ...plain('#8b8d90', 0.45, 0.85), solid: { pattern: 'patina', color: '#4a4c50', scale: 2, amount: 0.5 } },
    /** Bone-white ivory, faintly yellowed, with a fine grain. */
    ivory: {
        ...plain('#efe6cf', 0.38),
        solid: { pattern: 'crackle', color: '#c8b68c', scale: 12, amount: 0.25 },
        translucency: { color: '#ffe2b0', wrap: 0.5 },
    },
    basalt: plain('#2b2a2b', 0.72),
    obsidian: plain('#0b0b0e', 0.06, 0.3),
    linen: plain('#d8d2c4', 0.95),
    ...paintingSpecs,
} as const satisfies Record<string, MaterialSpec>;

/** The first canvas of each subject, the one a painting gets where no other is asked for. */
export const paintingMaterials = Object.fromEntries(
    paintingSubjectIds.map((subject) => [subject, paintingKey(subject, 0)]),
) as { readonly [Subject in PaintingSubject]: PaintingKey<Subject> };

/** One of the {@link paintingVariantCount} canvases of `subject`; any whole number picks one. */
export const paintingMaterialOf = (subject: PaintingSubject, variant: number): keyof typeof artMaterials =>
    paintingKey(
        subject,
        (((Math.floor(variant) % paintingVariantCount) + paintingVariantCount) %
            paintingVariantCount) as PaintingVariant,
    );
