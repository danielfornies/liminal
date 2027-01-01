import type { StandardSpec } from '../materialSpec';
import { type Likeness, likenesses } from '../textures/likenesses';
import { wrappedPhotoTexture } from '../textures/likenessTextures';
import { laidAt } from './helpers';

/** About how many metres of a thing one image of it covers, for its height: it is cut up and laid out flat. */
const unwrapped = 3;

const likeness = (id: Likeness): StandardSpec => {
    const meters = likenesses[id].height * unwrapped;
    return { kind: 'standard', ...laidAt([meters, meters], () => wrappedPhotoTexture(id)) };
};

/** What each likeness is made of: its own photograph, which nothing else can wear. */
export const likenessMaterials = {
    redApple: likeness('redApple'),
    lemon: likeness('lemon'),
    greenLime: likeness('greenLime'),
    pomegranate: likeness('pomegranate'),
    glazedVase: likeness('glazedVase'),
    chalkVase: likeness('chalkVase'),
    paleVase: likeness('paleVase'),
    burrBowl: likeness('burrBowl'),
    bathDuck: likeness('bathDuck'),
    armyFlask: likeness('armyFlask'),
} satisfies Record<Likeness, StandardSpec>;
