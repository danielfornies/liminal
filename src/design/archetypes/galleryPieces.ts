import type { ChunkContext } from '../../construction/ChunkContext';
import {
    addBoxStack,
    addBrickPile,
    addDressForm,
    addGiantObject,
    addGiantSpider,
    addHangingSpiral,
    addLongLegged,
    addMirrorBlob,
    addRadioTower,
    addRoundPlinth,
    addStandingStones,
    addSteelWalls,
    addTotem,
    addWalkingFigure,
} from '../../construction/props/artPieceProps';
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
    modern: {
        abstract: 4,
        monolith: 1.5,
        egg: 1.2,
        ring: 1.2,
        mirror: 1.6,
        steel: 1.3,
        stack: 1.2,
        bricks: 0.9,
        stones: 1.1,
        totem: 0.8,
        spiral: 1,
        walker: 1.2,
        radios: 1.1,
        spider: 0.7,
        dress: 0.9,
    },
    surreal: {
        hand: 2,
        head: 1.5,
        chairs: 1.2,
        egg: 1,
        apple: 1.5,
        bulb: 1,
        bigChair: 1,
        stilts: 1.5,
        walker: 1,
        spiral: 1,
        mirror: 1,
        radios: 1,
        spider: 1.3,
        dress: 1,
    },
} as const satisfies Record<PieceSchool, Partial<Record<PieceKind, number>>>;

type PieceKind =
    | 'abstract'
    | 'monolith'
    | 'egg'
    | 'ring'
    | 'hand'
    | 'head'
    | 'chairs'
    | 'mirror'
    | 'steel'
    | 'stack'
    | 'bricks'
    | 'stones'
    | 'totem'
    | 'spiral'
    | 'walker'
    | 'apple'
    | 'bulb'
    | 'bigChair'
    | 'stilts'
    | 'radios'
    | 'spider'
    | 'dress';

/** How far a piece of `height` reaches from its middle, as a share of the height. */
const reachOf = (kind: PieceKind): number =>
    ({
        ring: 0.6,
        steel: 0.95,
        stones: 0.7,
        bricks: 0.5,
        stilts: 0.45,
        walker: 0.35,
        totem: 0.2,
        bigChair: 0.35,
        bulb: 0.3,
        apple: 0.4,
    })[kind as 'ring'] ?? 0.5;

/**
 * One piece too big for a door, somewhere free in the room. A modern one is a huge abstract form, a slab
 * of black stone, an egg, a ring to walk through, a mirrored blob, curved steel to walk between, a stack
 * of boxes, a lay of bricks, standing stones, a totem, a hanging spiral or a thin walking figure; a
 * surreal one a giant hand, a fallen head, a tower of chairs, an egg, a giant apple, bulb or chair, a
 * beast on stilts, a walking figure, a spiral or a mirrored blob. A giant spider or a tower of radios may
 * stand in either. With `plinth`, the smaller pieces stand on a low round white plinth. Returns whether it
 * found room.
 */
export const addHugePiece = (
    context: ChunkContext,
    school: PieceSchool,
    options: { plinth?: boolean } = {},
): boolean => {
    const { random } = context;
    const odds: Partial<Record<PieceKind, number>> = { ...pieceOdds[school] };
    if (context.ceilingHeight < 4) odds.spiral = 0;
    const kind: PieceKind = random.weighted(odds);
    const wanted = random.range(3, 5);
    let height = wanted;
    let half = height * reachOf(kind);
    let position = claimFreeSpot(context, random, [half, half], { clearance: 1, attempts: 60 });
    if (!position) {
        // Too much in the way for the great one: a smaller form.
        height = wanted * 0.6;
        half *= 0.6;
        position = claimFreeSpot(context, random, [half, half], { clearance: 1, attempts: 60 });
    }
    if (!position) return false;

    const turns = random.pick([0, 1, 2, 3] as const);
    // Smaller pieces stand on a low round white plinth where the room asks for one.
    const plinthed = options.plinth && ['mirror', 'walker', 'bricks', 'apple', 'bulb', 'egg', 'stack'].includes(kind);
    const plinthHeight = plinthed ? addRoundPlinth(context, { position, turns }, half * 0.8) : 0;
    const placement: PropPlacement = { position, turns, elevation: plinthHeight };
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
    else if (kind === 'mirror')
        addMirrorBlob(context, placement, height * 0.8, random.pick(['chrome', 'chrome', 'brass'] as const));
    else if (kind === 'steel')
        addSteelWalls(context, placement, height * 0.8, random.pick(['rustedTank', 'metalDark', 'pewter'] as const));
    else if (kind === 'stack') addBoxStack(context, placement, height);
    else if (kind === 'bricks') addBrickPile(context, placement, height * 0.7);
    else if (kind === 'stones')
        addStandingStones(context, placement, height * 1.1, random.pick(['limestone', 'basalt', 'concrete'] as const));
    else if (kind === 'totem') addTotem(context, placement, height + 0.5);
    else if (kind === 'spiral') addHangingSpiral(context, placement, height);
    else if (kind === 'walker')
        addWalkingFigure(context, placement, height + 0.5, random.pick(['bronze', 'pewter', 'plasticWhite'] as const));
    else if (kind === 'apple' || kind === 'bulb' || kind === 'bigChair')
        addGiantObject(context, placement, kind === 'bigChair' ? 'chair' : kind, height * 0.8);
    else if (kind === 'radios') addRadioTower(context, placement, height + 0.5);
    else if (kind === 'spider') addGiantSpider(context, placement, height + 1.5);
    else if (kind === 'dress') addDressForm(context, placement, height * 0.6);
    else if (kind === 'stilts')
        addLongLegged(context, placement, height, random.pick(['bronze', 'pewter', 'plasticWhite'] as const));
    else addAbstractForm(context, placement, random.pick(abstractKinds), height, random.pick(formMaterials));
    context.addSight(position, half, kind === 'spider' ? 'dreadful' : 'wondrous');
    return true;
};
