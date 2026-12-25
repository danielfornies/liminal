import type { Archetype } from './archetype';
import { buildGalleries, type GalleryStyle } from './catacombGalleries';
import { catacombHallArchetypes } from './catacombHalls';
import { catacombWallArchetypes } from './catacombWalls';

/** Galleries a body and a half wide, bending where the rock let them, burial chambers cut off their sides. */
const galleryStyle: GalleryStyle = {
    half: [0.62, 0.78],
    branches: [1, 2],
    chambers: [1, 3],
    endChamber: 0.6,
    bends: [0, 1],
    loculi: 0.7,
};

/** Galleries only just wide enough to pass, branching again and again, and ending blind. */
const mazeStyle: GalleryStyle = {
    half: [0.56, 0.64],
    branches: [3, 5],
    chambers: [0, 1],
    endChamber: 0.2,
    bends: [1, 2],
    loculi: 0.85,
};

/**
 * Galleries cut in the soft rock as the Romans cut them: a passage barely wide enough for two, its walls niche
 * on niche from floor to vault, loculi some sealed with a slab and some open on bones. Burial chambers open
 * straight off it with no door, arcosolia round their walls and tombs in them, and a candle is left on a ledge
 * here and there, most of them out.
 */
const burialGallery: Archetype = {
    zone: 'catacombs',
    label: 'Burial galleries',
    holdsOddities: false,
    weight: 3,
    takesStairs: false,
    winds: true,
    build: (context) => buildGalleries(context, galleryStyle),
};

/**
 * A maze of galleries so narrow the walls brush both shoulders, branching on the slant and ending in a bricked-up
 * niche or a chamber of the dead. Few of its candles are lit, so you feel along the wall.
 */
const boneMaze: Archetype = {
    zone: 'catacombs',
    label: 'Maze of galleries',
    holdsOddities: false,
    weight: 2,
    takesStairs: false,
    winds: true,
    build: (context) => buildGalleries(context, mazeStyle),
};

export const catacombsArchetypes = {
    burialGallery,
    boneMaze,
    ...catacombHallArchetypes,
    ...catacombWallArchetypes,
} satisfies Record<string, Archetype>;
