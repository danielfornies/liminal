import type { ChunkContext } from '../../construction/ChunkContext';
import {
    type AbstractKind,
    addAbstractForm,
    addChairTower,
    addColossalHead,
    addGiantEgg,
    addGiantHand,
    addMonolith,
    addStandingRing,
} from '../../construction/props/sculptureProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement } from '../../types/geometry';
import { claimFreeSpot } from './recipes';

const abstractKinds = [
    'twistedColumn',
    'pearls',
    'hollowCube',
    'linkedRings',
    'spire',
    'gate',
    'leaningSlab',
] as const satisfies AbstractKind[];
const formMaterials = [
    'chrome',
    'plasticWhite',
    'plasticRed',
    'concrete',
    'marbleBlack',
    'bronze',
] as const satisfies MaterialKey[];

/** The kinds of art a huge piece may belong to. */
export type PieceSchool = 'modern' | 'surreal';

const pieceOdds = {
    modern: { abstract: 4, monolith: 1.5, egg: 1.2, ring: 1.2 },
    surreal: { hand: 2, head: 1.5, chairs: 1.2, egg: 1 },
} as const satisfies Record<PieceSchool, Partial<Record<PieceKind, number>>>;

type PieceKind = 'abstract' | 'monolith' | 'egg' | 'ring' | 'hand' | 'head' | 'chairs';

/**
 * One piece too big for a door, somewhere free in the room. A modern one is a huge abstract form, a slab
 * of black stone, an egg or a ring to walk through; a surreal one a giant hand, a fallen head, a tower of
 * chairs or an egg. Returns whether it found room.
 */
export const addHugePiece = (context: ChunkContext, school: PieceSchool): boolean => {
    const { random } = context;
    const kind: PieceKind = random.weighted(pieceOdds[school]);
    const wanted = random.range(3, 5);
    let height = wanted;
    let half = kind === 'ring' ? height * 0.6 : height * 0.5;
    let position = claimFreeSpot(context, random, [half, half], { clearance: 1, attempts: 60 });
    if (!position) {
        // Too much in the way for the great one: a smaller form.
        height = wanted * 0.6;
        half *= 0.6;
        position = claimFreeSpot(context, random, [half, half], { clearance: 1, attempts: 60 });
    }
    if (!position) return false;

    const placement: PropPlacement = { position, turns: random.pick([0, 1, 2, 3] as const) };
    if (kind === 'monolith')
        addMonolith(context, placement, height + 1, random.pick(['obsidian', 'galleryBlack'] as const));
    else if (kind === 'egg')
        addGiantEgg(context, placement, height, random.pick(['plasticWhite', 'chrome', 'marbleStatuary'] as const));
    else if (kind === 'ring')
        addStandingRing(context, placement, height + 0.5, random.pick(['chrome', 'bronze', 'plasticRed'] as const));
    else if (kind === 'hand')
        addGiantHand(context, placement, {
            height,
            material: random.pick(['plasticWhite', 'bronze', 'marbleStatuary'] as const),
            gesture: random.pick(['reaching', 'offering', 'pointing'] as const),
        });
    else if (kind === 'head')
        addColossalHead(context, placement, {
            height,
            material: random.pick(['marbleStatuary', 'bronze', 'plasticWhite'] as const),
            attitude: random.pick(['onSide', 'faceUp', 'sunken'] as const),
        });
    else if (kind === 'chairs') addChairTower(context, placement, height + 1);
    else addAbstractForm(context, placement, random.pick(abstractKinds), height, random.pick(formMaterials));
    context.addSight(position, half);
    return true;
};
