/**
 * Small things scanned whole, each a CC0 model from Poly Haven: its `asset` id there, how tall it stands, in metres, and the
 * triangles kept of it. Its photograph is wrapped round its own shape and never laid anywhere else, so one image is all of it.
 * `scripts/likenesses/import.ts` writes their shapes to `construction/props/likenessShapes.ts`, and `scripts/photos/import.ts`
 * fetches their photographs with the rest.
 */
export const likenesses = {
    redApple: { asset: 'food_apple_01', meters: 1, height: 0.082, triangles: 460 },
    lemon: { asset: 'lemon', meters: 1, height: 0.095, triangles: 360 },
    greenLime: { asset: 'food_lime_01', meters: 1, height: 0.075, triangles: 360 },
    pomegranate: { asset: 'food_pomegranate_01', meters: 1, height: 0.1, triangles: 460 },
    /** Crackled white, its foot and lip left bare. */
    glazedVase: { asset: 'ceramic_vase_02', meters: 1, height: 0.28, triangles: 270 },
    /** Tall and narrow, its white rubbed back to the red clay. */
    chalkVase: { asset: 'ceramic_vase_03', meters: 1, height: 0.32, triangles: 270 },
    /** Smooth and unpainted, as it came from the kiln. */
    paleVase: { asset: 'ceramic_vase_01', meters: 1, height: 0.3, triangles: 270 },
    /** Turned from a burr, by hand. */
    burrBowl: { asset: 'wooden_bowl_02', meters: 1, height: 0.07, triangles: 260 },
    bathDuck: { asset: 'rubber_duck_toy', meters: 1, height: 0.09, triangles: 460 },
    armyFlask: { asset: 'plastic_thermos', meters: 1, height: 0.33, triangles: 480 },
} as const satisfies Record<string, { asset: string; meters: 1; height: number; triangles: number }>;

export type Likeness = keyof typeof likenesses;

export const isLikeness = (name: string): name is Likeness => name in likenesses;
