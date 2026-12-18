import type { ChunkContext } from '../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../construction/edgeFrame';
import { addPlainChair } from '../construction/elements/surreal';
import {
    addFigure,
    addVeiledFigure,
    drawFigure,
    type FigurePose,
    type FigureStyle,
    figureDecay,
    figureHeight,
    figureHeightOf,
} from '../construction/props/figures';
import { addDiningTable, addIronBed } from '../construction/props/homeProps';
import {
    addCairn,
    addChairTower,
    addColossalHead,
    addDollhouse,
    addEasel,
    addGiantEgg,
    addGiantHand,
    addMonolith,
    addPram,
    addRecliningForm,
    addRockingHorse,
    addStandingRing,
    addStatue,
    addTricycle,
    drawPainting,
    drawPlinth,
    type HandGesture,
    type HeadAttitude,
    type HeadForm,
    headDecay,
} from '../construction/props/sculptureProps';
import type { Decay } from '../construction/sculpt/degenerate';
import type { MaterialKey } from '../materials/materialCatalog';
import { type PaintingSubject, paintingAspect } from '../materials/textures/paintingTexture';
import type { SeededRandom } from '../shared/random';
import { expandRect, rectAround } from '../shared/rect';
import type { PropPlacement, QuarterTurns, Vec2 } from '../types/geometry';
import { type Side, sides, type ZoneId } from '../types/world';
import { claimFreeSpot, isSolidAt, randomTurns, turnsToward } from './archetypes/recipes';

/**
 * Art the world keeps of the people who are not in it: statues and busts, heads and hands at a giant's
 * size, the furniture of a childhood cast in plaster, whole moments frozen with the people still in them,
 * and paintings. Archetypes set a piece where a room wants one; oddities let one in where it should not be.
 */

/**
 * How big a piece is: something for a corner, a centrepiece, something far too big for the room, or, in
 * the open air, something the size of a building.
 */
export type ArtScale = 'small' | 'large' | 'colossal' | 'monumental';

/** What a place carves and casts its art in. */
type ArtStyle = { stone: readonly MaterialKey[]; metal: readonly MaterialKey[]; plinth: readonly MaterialKey[] };

const styles = {
    classical: {
        stone: ['marbleStatuary', 'marbleStatuary', 'alabaster', 'plasterCast', 'porcelain', 'marbleBlack'],
        metal: ['bronze', 'gold'],
        plinth: ['marbleWhite', 'marbleChecker', 'basalt'],
    },
    civic: {
        stone: ['concrete', 'plasterCast', 'basalt', 'marbleStatuary'],
        metal: ['bronze', 'verdigris', 'chrome'],
        plinth: ['concrete', 'basalt', 'boardConcrete'],
    },
    weathered: {
        stone: ['sandstone', 'basalt', 'concrete', 'alabaster'],
        metal: ['verdigris', 'bronze', 'metalRust'],
        plinth: ['sandstone', 'concrete', 'basalt'],
    },
    dream: {
        stone: ['porcelain', 'celadon', 'plasterCast', 'marbleStatuary'],
        metal: ['chrome', 'porcelain'],
        plinth: ['dreamWall', 'plasterCast', 'marbleWhite'],
    },
} satisfies Record<string, ArtStyle>;

const zoneStyles: Record<ZoneId, ArtStyle> = {
    spa: styles.classical,
    service: styles.civic,
    nightPools: styles.classical,
    sauna: styles.weathered,
    office: styles.civic,
    parking: styles.civic,
    hotel: styles.classical,
    palace: styles.classical,
    brutalist: styles.civic,
    arcade: styles.civic,
    street: styles.civic,
    alley: styles.weathered,
    megablock: styles.civic,
    sewer: styles.weathered,
    amberHalls: styles.classical,
    field: styles.weathered,
    desert: styles.weathered,
    forest: styles.weathered,
    canyon: styles.weathered,
    cave: styles.weathered,
    megastructure: styles.civic,
    furnitureStore: styles.dream,
    fair: styles.weathered,
    poolrooms: styles.dream,
    bedroom: styles.classical,
    realBedroom: styles.classical,
    house: styles.classical,
};

const styleOf = (context: ChunkContext): ArtStyle => zoneStyles[context.info.record.zone];

/** What a piece of art takes up, and how to set it down: `half` its footprint each way before turning. */
export type Piece = { half: Vec2; height: number; draw: (placement: PropPlacement) => void };

/**
 * Makes a piece for a room `room` metres high, or nothing when none fits. `surface` is how high above the piece's
 * foot a surface lies that it stands in, as a pool's water.
 */
type PieceMaker = (
    context: ChunkContext,
    random: SeededRandom,
    room: number,
    style: ArtStyle,
    surface?: number,
) => Piece | undefined;

/** Poses fit for a statue on a plinth. */
const statuePoses: readonly FigurePose[] = [
    'standing',
    'standing',
    'mourning',
    'reaching',
    'armsOpen',
    'coveringEyes',
    'kneeling',
    'praying',
    'walking',
];

/** How a sculptor saw a figure: as it is, as a dream of it, or coming apart partway into something else. */
type Vision = { style: FigureStyle; decay?: Decay; height: number };

/**
 * A way of seeing a figure in `pose`, drawn from `random`: a plain body unless, with odds `strangeness`,
 * it is stretched, bored through, melting, many-armed or egg-headed, or decays from a body into something
 * else partway up. `height` is how tall it then stands at life size, with room for what flies off it.
 */
const visionOf = (random: SeededRandom, pose: FigurePose, strangeness: number): Vision => {
    if (!random.chance(strangeness)) return { style: 'classical', height: figureHeight[pose] };
    if (random.chance(0.55))
        return { style: 'classical', decay: figureDecay(random, pose), height: figureHeight[pose] * 1.2 };
    const style = random.weighted<FigureStyle>({ elongated: 1.4, hollow: 1.2, melting: 1, manyArmed: 0.8, eggHead: 1 });
    return { style, height: figureHeightOf(pose, style) };
};

const statue: PieceMaker = (context, random, room, style, surface) => {
    const pose = random.pick(statuePoses);
    const vision = visionOf(random, pose, 0.3);
    const drawn = random.range(0.4, 1);
    // A plinth whose top met the water's surface would flicker through it: it stays a little under.
    const plinth = surface !== undefined && Math.abs(drawn - surface) < 0.03 ? surface - 0.03 : drawn;
    const scale = Math.min(random.range(0.9, 1.15), (room - plinth - 0.15) / vision.height);
    if (scale < 0.8) return undefined;
    const material = random.chance(0.6) ? random.pick(style.stone) : random.pick(style.metal);
    return {
        half: [0.45 * scale, 0.45 * scale],
        height: plinth + vision.height * scale,
        draw: (placement) =>
            addStatue(context, placement, {
                pose,
                material,
                style: vision.style,
                decay: vision.decay,
                plinth: random.pick(style.plinth),
                plinthHeight: plinth,
                scale,
            }),
    };
};

/** A head and shoulders on a plinth: whole, turned to the wall, headless, or under a cloth. */
const bust: PieceMaker = (context, random, room, style) => {
    if (room < 2) return undefined;
    const material = random.pick([...style.stone, ...style.metal]);
    const plinth = random.pick(style.plinth);
    const variant = random.weighted({ whole: 4, turned: 2, headless: 1.2, veiled: 1.5 });
    return {
        half: [0.32, 0.32],
        height: 1.85,
        draw: (placement) =>
            context.withFrame(placement, () => {
                const { mesh } = context;
                const top = drawPlinth(mesh, plinth, 0.22, 1.15);
                mesh.cylinder(material, [0, 0], 0.09, [top, top + 0.08], { segments: 12 });
                mesh.ellipsoid(material, [0, top + 0.2, 0], [0.24, 0.12, 0.12], [0, 1, 0], 0, 14);
                if (variant === 'headless') {
                    mesh.cylinder(material, [0, 0], 0.05, [top + 0.28, top + 0.36], { segments: 10 });
                } else {
                    const facing = variant === 'turned' ? -1 : 1;
                    mesh.taperedTube(material, [0, top + 0.27, 0], [0, top + 0.38, 0.01 * facing], [0.055, 0.05], 10);
                    mesh.ellipsoid(material, [0, top + 0.47, 0.01 * facing], [0.085, 0.112, 0.098], [0, 1, 0], 0, 14);
                    mesh.ellipsoid(
                        material,
                        [0, top + 0.46, 0.098 * facing],
                        [0.016, 0.03, 0.02],
                        [0, 1, 0.3 * facing],
                        0,
                        6,
                    );
                }
                if (variant === 'veiled')
                    mesh.shapedLathe(
                        'linen',
                        [0, top + 0.06, 0],
                        [
                            [0, 0],
                            [0.29, 0],
                            [0.27, 0.12],
                            [0.2, 0.24],
                            [0.11, 0.3],
                            [0.11, 0.45],
                            [0.08, 0.55],
                            [0, 0.57],
                        ],
                        { scale: [1, 1, 0.65], segments: 16 },
                    );
                context.addBoxCollider({ x0: -0.3, z0: -0.3, x1: 0.3, z1: 0.3 });
            }),
    };
};

const veiled: PieceMaker = (context, random, room) =>
    room < 2.1
        ? undefined
        : {
              half: [0.4, 0.4],
              height: 1.84,
              draw: (placement) =>
                  addVeiledFigure(
                      context,
                      placement,
                      random.pick(['linen', 'marbleStatuary', 'plasterCast', 'porcelain'] as const),
                  ),
          };

/** A person cast where they sat, on an ordinary chair; or curled on the floor, or kneeling, with no plinth at all. */
const castPerson: PieceMaker = (context, random, room, style) => {
    if (room < 2) return undefined;
    const material = random.pick<MaterialKey>([...style.stone, 'plasterCast', 'plasterCast']);
    const pose = random.weighted<FigurePose>({ seated: 3, huddled: 2, kneeling: 1.5, standing: 1.5, coveringEyes: 1 });
    return {
        half: [0.45, 0.5],
        height: figureHeight[pose],
        draw: (placement) =>
            context.withFrame(placement, () => {
                if (pose === 'seated') {
                    addPlainChair(context, { position: [0, 0], turns: 0 }, material);
                    context.occupySeat();
                }
                addFigure(context, { position: [0, 0], turns: 0, elevation: 0 }, { pose, material });
            }),
    };
};

/** A plain thing from a childhood, cast whole in plaster on a low dais. */
const castMemory: PieceMaker = (context, random) => {
    const kind = random.pick(['rockingHorse', 'pram', 'tricycle', 'dollhouse'] as const);
    const material = random.chance(0.75)
        ? 'plasterCast'
        : random.pick(['bronze', 'marbleStatuary', 'porcelain', 'celadon'] as const);
    const dais = random.chance(0.6);
    const draw = {
        rockingHorse: (placement: PropPlacement) => addRockingHorse(context, placement, material),
        pram: (placement: PropPlacement) => addPram(context, placement, material),
        tricycle: (placement: PropPlacement) => addTricycle(context, placement, material),
        dollhouse: (placement: PropPlacement) => addDollhouse(context, placement, material),
    }[kind];
    return {
        half: [0.7, 0.7],
        height: 1.6,
        draw: (placement) =>
            context.withFrame(placement, () => {
                const lift = dais ? 0.12 : 0;
                if (dais) context.mesh.roundedBox('basalt', [-0.7, 0, -0.7], [0.7, lift, 0.7], 0.02, 1);
                draw({ position: [0, 0], turns: 0, elevation: lift });
            }),
    };
};

const easel: PieceMaker = (context, random) => ({
    half: [0.5, 0.6],
    height: 1.9,
    draw: (placement) => addEasel(context, placement, random.pick(paintingSubjects)),
});

/** What a giant egg is made of: stone and glaze that hold the light, or metal that throws it back. */
const eggMaterials = [
    'marbleStatuary',
    'chrome',
    'bronze',
    'obsidian',
    'porcelain',
    'marbleBlack',
] as const satisfies readonly MaterialKey[];

const abstractForm: PieceMaker = (context, random, room, style) => {
    const kind = random.weighted({
        egg: 1,
        cairn: 1.2,
        monolith: 1.2,
        ring: 1,
        reclining: 1,
        chairs: room > 2.6 ? 1 : 0,
    });
    const material = random.pick([...style.metal, ...style.stone]);
    switch (kind) {
        case 'egg': {
            const height = Math.min(random.range(1.3, 2.4), room - 0.3);
            return {
                half: [height * 0.4, height * 0.4],
                height,
                draw: (p) => addGiantEgg(context, p, height, random.pick(eggMaterials)),
            };
        }
        case 'cairn': {
            const height = Math.min(random.range(1, 2.2), room - 0.3);
            return {
                half: [0.6, 0.6],
                height,
                draw: (p) => addCairn(context, p, height, random.pick(['basalt', 'sandstone', 'concrete'] as const)),
            };
        }
        case 'monolith': {
            const height = Math.min(random.range(2.2, 3.6), room - 0.2);
            if (height < 1.8) return undefined;
            return { half: [height * 0.24, height * 0.24], height, draw: (p) => addMonolith(context, p, height) };
        }
        case 'ring': {
            const diameter = Math.min(random.range(2, 3.4), room - 0.4);
            if (diameter < 1.6) return undefined;
            return {
                half: [diameter / 2 + 0.2, 0.4],
                height: diameter,
                draw: (p) => addStandingRing(context, p, diameter, material),
            };
        }
        case 'reclining': {
            const length = random.range(2, 3.2);
            return {
                half: [length / 2 + 0.1, length * 0.22],
                height: length * 0.5,
                draw: (p) => addRecliningForm(context, p, length, material),
            };
        }
        case 'chairs': {
            const height = Math.min(room - 0.15, random.range(2.6, 6));
            return {
                half: [0.55, 0.55],
                height,
                draw: (p) => addChairTower(context, p, height, random.pick(['teak', 'plasterCast', 'teak'] as const)),
            };
        }
    }
};

/** A statue of a person half again to twice as big as life. */
const heroicStatue: PieceMaker = (context, random, room, style) => {
    const pose = random.pick(statuePoses);
    const vision = visionOf(random, pose, 0.45);
    const plinth = random.range(0.6, 1.4);
    const scale = Math.min(random.range(1.5, 2.4), (room - plinth - 0.2) / vision.height);
    if (scale < 1.4) return undefined;
    const material = random.chance(0.5) ? random.pick(style.stone) : random.pick(style.metal);
    return {
        half: [0.45 * scale, 0.45 * scale],
        height: plinth + vision.height * scale,
        draw: (placement) =>
            addStatue(context, placement, {
                pose,
                material,
                style: vision.style,
                decay: vision.decay,
                plinth: random.pick(style.plinth),
                plinthHeight: plinth,
                scale,
            }),
    };
};

/** A head from a statue too large to exist, at a size the room can hold; sunk into the floor where it cannot. */
const giantHead =
    (minimum: number, maximum: number): PieceMaker =>
    (context, random, room, style) => {
        const material = random.pick(style.stone);
        let attitude: HeadAttitude = random.weighted<HeadAttitude>({ upright: 2, onSide: 2, faceUp: 1.2, sunken: 1.5 });
        const top = { upright: 1.13, onSide: 0.85, faceUp: 0.95, sunken: 0.8 };
        let height = random.range(minimum, maximum);
        if (height * top[attitude] > room - 0.2) {
            attitude = 'sunken';
            height = Math.min(height, (room - 0.2) / top.sunken);
        }
        if (height < minimum * 0.8) return undefined;
        const reach = attitude === 'onSide' || attitude === 'faceUp' ? 0.65 : 0.55;
        const form = random.weighted<HeadForm>({ whole: 3, split: 1, mask: 0.9, janus: 0.7 });
        const decay = form === 'whole' && random.chance(0.35) ? headDecay(random) : undefined;
        return {
            half: [height * reach, height * reach],
            height: height * top[attitude] * (decay ? 1.15 : 1),
            draw: (placement) => addColossalHead(context, placement, { height, material, attitude, form, decay }),
        };
    };

/** A hand rising out of the floor, reaching for the ceiling or the sky. */
const giantHand =
    (minimum: number, maximum: number): PieceMaker =>
    (context, random, room, style) => {
        const height = Math.min(random.range(minimum, maximum), room - 0.15);
        if (height < minimum * 0.85) return undefined;
        const gesture = random.weighted<HandGesture>({ reaching: 2, grasping: 1.4, offering: 1.6, pointing: 0.8 });
        const holding =
            gesture === 'offering' ? random.pick(['chair', 'sphere', 'house', undefined] as const) : undefined;
        const material = random.pick([...style.stone, ...style.metal]);
        return {
            half: [height * 0.32, height * 0.32],
            height,
            draw: (placement) => addGiantHand(context, placement, { height, material, gesture, holding }),
        };
    };

/**
 * A figure `sizes` times a person's size, no smaller than `smallest`: standing with its back turned,
 * kneeling, sitting hunched, or curled up; dreamt strange or coming apart with odds `strangeness`.
 */
const colossalFigure =
    (sizes: Vec2, smallest: number, strangeness: number): PieceMaker =>
    (context, random, room, style) => {
        const pose = random.weighted<FigurePose>({
            standing: 1.4,
            kneeling: 1.5,
            mourning: 1.2,
            huddled: 1.5,
            seated: 0.8,
            praying: 1,
            coveringEyes: 1,
        });
        const vision = visionOf(random, pose, strangeness);
        const scale = Math.min(random.range(...sizes), (room - 0.3) / vision.height);
        if (scale < smallest) return undefined;
        const material = random.pick([...style.stone, ...style.metal]);
        const half = pose === 'seated' || pose === 'huddled' || pose === 'kneeling' || pose === 'praying' ? 0.42 : 0.33;
        const spread = vision.style === 'manyArmed' || vision.style === 'melting' ? 1.4 : vision.decay ? 1.2 : 1;
        return {
            half: [half * scale * spread, half * scale * spread],
            height: vision.height * scale,
            draw: (placement) =>
                context.withFrame(placement, () => {
                    if (pose === 'seated')
                        context.mesh.roundedBox(
                            material === 'basalt' ? 'concrete' : 'basalt',
                            [-0.3 * scale, 0, -0.3 * scale],
                            [0.3 * scale, 0.45 * scale, 0.1 * scale],
                            0.04 * scale,
                            1,
                        );
                    context.withFrame({ position: [0, 0], turns: 0, elevation: 0, pose: { scale } }, () =>
                        drawFigure(context.mesh, pose, material, vision.style, vision.decay),
                    );
                    context.addCircleCollider(
                        [0, pose === 'kneeling' || pose === 'praying' ? -0.1 * scale : 0.05 * scale],
                        half * scale * 0.85,
                    );
                }),
        };
    };

/** A giant fallen on its back or its side, arms at its sides or flung wide, sinking a little into the ground. */
const toppledColossus: PieceMaker = (context, random, room, style) => {
    const scale = Math.min(random.range(2.6, 5), room / 0.65);
    if (scale < 2) return undefined;
    const pose = random.pick(['standing', 'armsOpen', 'reaching'] as const);
    const onBack = random.chance(0.6);
    const material = random.pick([...style.stone, ...style.metal]);
    const decay = random.chance(0.35) ? figureDecay(random, pose) : undefined;
    const width = pose === 'armsOpen' ? 0.85 : 0.35;
    const length = 1.85 * scale;
    return {
        half: [width * scale + 0.2, length / 2 + 0.2],
        height: 0.4 * scale,
        draw: (placement) =>
            context.withFrame(placement, () => {
                const { mesh } = context;
                const lie = onBack ? 0.08 * scale : 0.2 * scale;
                const body = () => drawFigure(mesh, pose, material, 'classical', decay);
                // Pitched back it lies face up; turned a quarter about its own length first, it lies on its side.
                mesh.withFrame(
                    { position: [0, length / 2 - 0.05 * scale], turns: 0, pose: { scale, pitch: -Math.PI / 2 } },
                    () => (onBack ? body() : mesh.withFrame({ position: [0, 0], turns: 1 }, body)),
                    lie,
                );
                context.addSegmentCollider(
                    [0, -length / 2 + 0.2 * scale],
                    [0, length / 2 - 0.2 * scale],
                    0.22 * scale,
                    { top: lie + 0.3 * scale },
                );
                if (pose === 'armsOpen')
                    context.addSegmentCollider(
                        [-0.75 * scale, 0.75 * scale - length / 2 + 0.2 * scale],
                        [0.75 * scale, 0.75 * scale - length / 2 + 0.2 * scale],
                        0.07 * scale,
                        { top: lie + 0.2 * scale },
                    );
            }),
    };
};

/** A giant buried to the chest: shoulders, a bowed head, an arm reaching out of the floor. */
const buriedColossus =
    (sizes: Vec2, smallest: number): PieceMaker =>
    (context, random, room, style) => {
        const scale = Math.min(random.range(...sizes), (room - 0.2) / 0.9);
        if (scale < smallest) return undefined;
        const pose = random.pick(['reaching', 'mourning', 'standing', 'coveringEyes'] as const);
        const material = random.pick([...style.stone, ...style.metal]);
        const decay = random.chance(0.35) ? figureDecay(random, pose) : undefined;
        return {
            half: [0.4 * scale, 0.4 * scale],
            height: 0.9 * scale,
            draw: (placement) =>
                context.withFrame(placement, () => {
                    context.withFrame(
                        {
                            position: [0, 0],
                            turns: 0,
                            elevation: -0.95 * scale,
                            pose: { scale, pitch: random.range(-0.15, 0.15), roll: random.range(-0.12, 0.12) },
                        },
                        () => drawFigure(context.mesh, pose, material, 'classical', decay),
                    );
                    context.addCircleCollider([0, 0.03 * scale], 0.24 * scale);
                }),
        };
    };

/** The makers of each size of piece, and their odds. */
const makers: Record<ArtScale, [PieceMaker, number][]> = {
    small: [
        [statue, 4],
        [bust, 3],
        [veiled, 2],
        [castPerson, 2.4],
        [castMemory, 1.8],
        [easel, 1.2],
        [abstractForm, 2.4],
    ],
    large: [
        [heroicStatue, 3],
        [giantHead(1.4, 2.4), 2.4],
        [giantHand(1.8, 3), 2],
        [abstractForm, 1.4],
    ],
    colossal: [
        [colossalFigure([3, 7], 2.4, 0.5), 3],
        [giantHead(2.8, 6), 2.6],
        [giantHand(3.2, 8), 2],
        [toppledColossus, 1.8],
        [buriedColossus([3, 6], 2.2), 1.8],
    ],
    // As big as a building, for the open air: seen from three streets away through the haze.
    monumental: [
        [colossalFigure([7, 12], 5.5, 0.6), 3],
        [giantHead(7, 12), 2],
        [giantHand(9, 16), 1.6],
        [buriedColossus([8, 14], 6), 2],
    ],
};

/** Pieces an archetype may ask for by name. */
const namedMakers = {
    statue,
    bust,
    veiled,
    castPerson,
    castMemory,
    easel,
    abstractForm,
    heroicStatue,
} satisfies Record<string, PieceMaker>;

export type PieceKind = keyof typeof namedMakers;

/** A piece of one `kind`, fit for the room, or nothing when it does not fit. */
export const pieceOf = (
    context: ChunkContext,
    random: SeededRandom,
    kind: PieceKind,
    room = artHeadroom(context),
    surface?: number,
): Piece | undefined => namedMakers[kind](context, random, room, styleOf(context), surface);

/** The highest a piece may stand in this room: under its ceiling, or as high as a building outdoors. */
export const artHeadroom = (context: ChunkContext): number => (context.isOutdoor ? 24 : context.ceilingHeight - 0.2);

/** A piece of `scale` fit for the room, made by a maker drawn by its odds; none when none fits. */
export const pickPiece = (
    context: ChunkContext,
    random: SeededRandom,
    scale: ArtScale,
    room = artHeadroom(context),
): Piece | undefined => {
    const options = makers[scale];
    for (let attempt = 0; attempt < 4; attempt++) {
        const weights = Object.fromEntries(options.map(([, weight], index) => [String(index), weight]));
        const [maker] = options[Number(random.weighted(weights))];
        const piece = maker(context, random, room, styleOf(context));
        if (piece) return piece;
    }
    return undefined;
};

/**
 * Sets `piece` down on free floor with room to walk round it, facing the middle of the room (or turned
 * away from it, `averted`). Returns whether it found a place.
 */
export const placePiece = (
    context: ChunkContext,
    random: SeededRandom,
    piece: Piece,
    options: { clearance?: number; margin?: number; averted?: boolean; elevation?: number } = {},
): boolean => {
    const turns = randomTurns(random);
    const half: Vec2 = turns % 2 ? [piece.half[1], piece.half[0]] : piece.half;
    const position = claimFreeSpot(context, random, half, {
        clearance: options.clearance ?? 0.9,
        margin: options.margin,
    });
    if (!position) return false;

    const middle = context.size / 2;
    const toward: Vec2 = [middle - position[0], middle - position[1]];
    const facing =
        Math.hypot(...toward) < 1.5 ? turns : turnsToward(options.averted ? [-toward[0], -toward[1]] : toward);
    const square = Math.abs(piece.half[0] - piece.half[1]) < 0.05;
    if (context.isOutdoor) context.flatten(expandRect(rectAround(position, half[0], half[1]), 0.4));
    piece.draw({ position, turns: square ? facing : turns, elevation: options.elevation });
    context.addSight(position, Math.max(...piece.half));
    return true;
};

/** Puts a piece of art of `scale` somewhere free in the room. Returns whether one went in. */
export const addArtwork = (
    context: ChunkContext,
    random: SeededRandom,
    scale: ArtScale,
    options: { averted?: boolean; clearance?: number } = {},
): boolean => {
    for (let attempt = 0; attempt < 3; attempt++) {
        const piece = pickPiece(context, random, scale);
        if (piece && placePiece(context, random, piece, options)) return true;
    }
    return false;
};

/**
 * Statues standing round the room on plinths against its walls, facing in, as in a gallery or a hall of
 * ancestors. Places up to `count`; returns how many went up.
 */
export const linePlinths = (
    context: ChunkContext,
    random: SeededRandom,
    count: number,
    scale: ArtScale = 'small',
): number => {
    let placed = 0;
    for (let attempt = 0; attempt < count * 3 && placed < count; attempt++) {
        const piece = pickPiece(context, random, scale);
        if (piece && placePiece(context, random, piece, { clearance: 0.6, margin: 0.4 })) placed++;
    }
    return placed;
};

// ---------------------------------------------------------------------------------------------------------
// Frozen moments

/** A moment in a life, set in plaster with the people still in it. */
type Tableau = (context: ChunkContext, random: SeededRandom, material: MaterialKey) => boolean;

/** A table laid for dinner, the family sat round it, an empty place. */
const lastSupper: Tableau = (context, random, material) => {
    const seats = random.pick([4, 6] as const);
    const turns: QuarterTurns = random.pick([0, 1]);
    const half = (seats / 2) * 0.32 + 0.6;
    const center = claimFreeSpot(context, random, turns ? [1.3, half] : [half, 1.3], { clearance: 0.7 });
    if (!center) return false;

    const empty = random.integer(0, seats - 1);
    context.withFrame({ position: center, turns }, () => {
        addDiningTable(context, { position: [0, 0], turns: 0 }, { seats, material, chairs: false });
        const perSide = seats / 2;
        const tableHalf = Math.max(0.5, perSide * 0.32);
        for (let seat = 0; seat < seats; seat++) {
            const side = seat < perSide ? -1 : 1;
            const x = -tableHalf + 0.32 + (seat % perSide) * 0.64;
            const placement: PropPlacement = { position: [x, side * 0.72], turns: side < 0 ? 0 : 2 };
            addPlainChair(context, placement, material);
            if (seat !== empty)
                context.withFrame(placement, () => {
                    drawFigure(context.mesh, 'seated', material);
                    context.occupySeat();
                });
        }
    });
    return true;
};

/** Two grown-ups and a child, standing side by side, looking at the wall. */
const family: Tableau = (context, random, material) => {
    const center = claimFreeSpot(context, random, [1.1, 1.1], { clearance: 0.7 });
    if (!center) return false;

    const middle = context.size / 2;
    const away = turnsToward([center[0] - middle, center[1] - middle]);
    context.withFrame({ position: center, turns: away }, () => {
        addFigure(context, { position: [-0.55, 0], turns: 0, pose: { yaw: 0.05 } }, { pose: 'standing', material });
        addFigure(context, { position: [0, 0.05], turns: 0, pose: { scale: 0.6 } }, { pose: 'standing', material });
        addFigure(
            context,
            { position: [0.55, 0], turns: 0, pose: { scale: 0.96, yaw: -0.05 } },
            { pose: random.pick(['standing', 'mourning'] as const), material },
        );
    });
    return true;
};

/** A crowd of people standing in loose rows, all turned the same way, towards a corner of the room. */
const congregation: Tableau = (context, random, material) => {
    const [columns, rows] = [random.integer(2, 3), random.integer(2, 3)];
    const [width, depth] = [columns * 0.8, rows * 0.85];
    const center = claimFreeSpot(context, random, [width / 2 + 0.2, depth / 2 + 0.2], { clearance: 0.7 });
    if (!center) return false;

    const middle = context.size / 2;
    const away = turnsToward([center[0] - middle, center[1] - middle]);
    context.withFrame({ position: center, turns: away }, () => {
        for (let row = 0; row < rows; row++)
            for (let column = 0; column < columns; column++) {
                if (random.chance(0.15)) continue;
                const position: Vec2 = [
                    (column - (columns - 1) / 2) * 0.8 + random.range(-0.1, 0.1),
                    (row - (rows - 1) / 2) * 0.85 + random.range(-0.1, 0.1),
                ];
                const pose = random.weighted<FigurePose>({
                    standing: 6,
                    mourning: 1,
                    coveringEyes: 0.6,
                    reaching: 0.3,
                });
                addFigure(
                    context,
                    { position, turns: 0, pose: { yaw: random.range(-0.12, 0.12), scale: random.range(0.92, 1.05) } },
                    { pose, material },
                );
            }
    });
    return true;
};

/** Someone asleep in a narrow bed under a sheet, bed and sleeper and sheet one cast. */
const sleeper: Tableau = (context, random, material) => {
    const turns = randomTurns(random);
    const center = claimFreeSpot(context, random, turns % 2 ? [1.1, 0.6] : [0.6, 1.1], { clearance: 0.6 });
    if (!center) return false;

    context.withFrame({ position: center, turns }, () => {
        addIronBed(context, { position: [0, 0], turns: 0 }, material);
        const { mesh } = context;
        mesh.ellipsoid(material, [0, 0.6, 0.15], [0.24, 0.1, 0.78], [0, 1, 0], 0, 12);
        mesh.ellipsoid(material, [0, 0.66, -0.72], [0.09, 0.1, 0.11], [0, 1, 0], 0, 10);
        for (const x of [-0.08, 0.08]) mesh.ellipsoid(material, [x, 0.66, 0.85], [0.05, 0.07, 0.05], [0, 1, 0], 0, 6);
    });
    return true;
};

/** A ring of chairs with people sat in them, turned in on one chair that stands empty. */
const vigil: Tableau = (context, random, material) => {
    const count = random.integer(4, 6);
    const radius = 1.2;
    const center = claimFreeSpot(context, random, [radius + 0.4, radius + 0.4], { clearance: 0.6 });
    if (!center) return false;

    const empty = random.integer(0, count - 1);
    const offset = random.range(0, Math.PI);
    context.withFrame({ position: center, turns: 0 }, () => {
        for (let seat = 0; seat < count; seat++) {
            const angle = offset + (seat / count) * Math.PI * 2;
            const placement: PropPlacement = {
                position: [Math.cos(angle) * radius, Math.sin(angle) * radius],
                turns: 0,
                pose: { yaw: -angle - Math.PI / 2 },
            };
            addPlainChair(context, placement, material);
            if (seat !== empty)
                context.withFrame(placement, () => {
                    drawFigure(context.mesh, 'seated', material);
                    context.occupySeat();
                });
        }
    });
    return true;
};

/** Two people holding each other, cast as one. */
const embrace: Tableau = (context, random, material) => {
    const center = claimFreeSpot(context, random, [0.7, 0.7], { clearance: 0.8 });
    if (!center) return false;

    const turns = randomTurns(random);
    const plinth = random.chance(0.5);
    context.withFrame({ position: center, turns }, () => {
        const lift = plinth ? drawPlinth(context.mesh, 'basalt', 0.6, 0.3) : 0;
        for (const side of [-1, 1] as const)
            context.withFrame(
                {
                    position: [0, side * 0.17],
                    turns: side > 0 ? 2 : 0,
                    elevation: lift,
                    pose: { scale: side > 0 ? 0.95 : 1 },
                },
                () => drawFigure(context.mesh, 'armsOpen', material),
            );
        context.addCircleCollider([0, 0], 0.55);
    });
    return true;
};

const tableaux: Record<string, [Tableau, number]> = {
    lastSupper: [lastSupper, 1.4],
    family: [family, 1.4],
    congregation: [congregation, 1.2],
    sleeper: [sleeper, 1],
    vigil: [vigil, 1],
    embrace: [embrace, 0.9],
};

/**
 * A frozen moment: a dinner, a family, a crowd, a sleeper, a vigil, an embrace, all one colour of
 * plaster or stone. Returns whether one found room.
 */
export const addTableau = (context: ChunkContext, random: SeededRandom): boolean => {
    if (!context.isOutdoor && context.ceilingHeight < 2.2) return false;
    const material = random.chance(0.65) ? 'plasterCast' : random.pick(styleOf(context).stone);
    const weights = Object.fromEntries(Object.entries(tableaux).map(([id, [, weight]]) => [id, weight]));
    for (let attempt = 0; attempt < 3; attempt++) {
        const id = random.weighted(weights);
        if (tableaux[id][0](context, random, material)) return true;
        weights[id] = 0;
    }
    return false;
};

// ---------------------------------------------------------------------------------------------------------
// Paintings

export const paintingSubjects: readonly PaintingSubject[] = ['portrait', 'corridor', 'shore', 'window', 'house'];

/**
 * A framed painting on the edge wall at `side`, `along` metres along it, its middle at eye height;
 * nothing where a doorway or anything standing against the wall is in the way. Returns whether it went up.
 */
export const hangPainting = (
    context: ChunkContext,
    side: Side,
    along: number,
    options: { subject: PaintingSubject; width: number; frame?: MaterialKey; turned?: boolean; centre?: number },
): boolean => {
    if (!isSolidAt(context, side, along, options.width / 2 + 0.3)) return false;
    const [nx, , nz] = wallFaceNormal(side);
    const [x0, , z0] = wallFacePoint(side, along - options.width / 2 - 0.1, 0, 0);
    const [x1, , z1] = wallFacePoint(side, along + options.width / 2 + 0.1, 0, 0.5);
    const strip = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1) };
    if (!context.isClear(strip) || !context.placement.isFree(strip, { borderMargin: 0 })) return false;
    const height = options.width / paintingAspect[options.subject];
    const bottom = Math.max(0.5, (options.centre ?? 1.6) - height / 2);
    const trim = Math.max(0.05, options.width * 0.06);
    const covers: Vec2 = [along - options.width / 2 - trim, along + options.width / 2 + trim];
    if (!context.mountOnWall(side, covers, [bottom - trim, bottom + height + trim])) return false;
    context.placement.reserve(strip);

    const [x, , z] = wallFacePoint(side, along, 0, options.turned ? 0.07 : 0.004);
    const turns = turnsToward(options.turned ? [-nx, -nz] : [nx, nz]);
    if (!options.turned) context.addSight([x, z], options.width / 2);
    context.withFrame({ position: [x, z], turns, elevation: 0 }, () => {
        drawPainting(context.mesh, options.subject, options.width, bottom, options.frame ?? 'gold');
    });
    return true;
};

/**
 * Paintings along the solid edge walls: a few, spaced out, each a different subject now and then;
 * now and then one turned to face the wall. Returns how many went up.
 */
export const hangPaintings = (
    context: ChunkContext,
    random: SeededRandom,
    options: { count: number; frame?: MaterialKey; width?: Vec2; centre?: number; turnedOdds?: number } = { count: 2 },
): number => {
    const walls = sides.filter((side) => context.info.edges[side].shape.kind !== 'open');
    if (!walls.length) return 0;
    let hung = 0;
    for (let attempt = 0; attempt < options.count * 4 && hung < options.count; attempt++) {
        const side = random.pick(walls);
        const width = random.range(...(options.width ?? [0.7, 1.4]));
        const along = random.range(1.5 + width / 2, context.size - 1.5 - width / 2);
        const centre = Math.min(
            options.centre ?? random.range(1.45, 1.75),
            context.isOutdoor ? 2 : context.ceilingHeight - width * 0.5 - 0.2,
        );
        if (
            hangPainting(context, side, along, {
                subject: random.pick(paintingSubjects),
                width,
                frame: options.frame,
                turned: random.chance(options.turnedOdds ?? 0),
                centre,
            })
        )
            hung++;
    }
    return hung;
};
