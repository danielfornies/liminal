import type { ChunkContext } from '../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../construction/edgeFrame';
import { addFloorBreach } from '../construction/elements/breach';
import { addPlainChair } from '../construction/elements/surreal';
import {
    type AnimalPose,
    type AnimalSpecies,
    addAnimal,
    animalExtent,
    animalPoses,
    animalSpecies,
    animalVisionOf,
    drawAnimal,
    waterAnimals,
} from '../construction/props/animals';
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
import {
    addCutWolf,
    addKill,
    addListeningStag,
    addWolfLeap,
    killHalf,
    leapHalf,
    stagHeight,
} from '../construction/props/frozenBeasts';
import { addDiningTable, addIronBed } from '../construction/props/homeProps';
import {
    type AbstractKind,
    addAbstractForm,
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
    addScannedSculpture,
    addStandingRing,
    addStatue,
    addTricycle,
    defaultPaintingFrame,
    drawPainting,
    drawPlinth,
    type HandGesture,
    type HeadAttitude,
    type HeadForm,
    headDecay,
    type PaintingFrame,
    paintingFrameTrim,
    scanHalf,
} from '../construction/props/sculptureProps';
import { addLocalFigure, drawMannered, mannerFor, settledIn } from '../construction/props/statueManners';
import type { Decay } from '../construction/sculpt/degenerate';
import { scanBounds } from '../construction/sculpt/scans';
import { drawScan, isDreamt, type ScanVision, scanVisionOf, visionReach } from '../construction/sculpt/scanVisions';
import type { MaterialKey } from '../materials/materialCatalog';
import {
    abstractPaintingSubjects,
    absurdPaintingSubjects,
    type PaintingSubject,
    paintingAspect,
} from '../materials/textures/paintingTexture';
import { polarOffset } from '../shared/geometry';
import { typedKeys } from '../shared/objects';
import { hashUnit, type SeededRandom } from '../shared/random';
import { expandRect, rectAround } from '../shared/rect';
import type { Motif, Tone } from '../types/dreamer';
import type { PropPlacement, QuarterTurns, Vec2 } from '../types/geometry';
import { type Side, sides, type ZoneId } from '../types/world';
import {
    claimAcrossWays,
    claimFreeSpot,
    type FreeSpotOptions,
    isSolidAt,
    randomTurns,
    turnsToward,
} from './archetypes/recipes';
import { artFitOf, keepsToPlace, type PieceSort } from './belongings';
import { toneLean } from './moodBends';
import { type ScanId, type ScanKind, scans, sharedScanIds } from './scans';
import { type StatueLook, statueLookOf } from './statueLooks';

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
type ArtStyle = Pick<StatueLook, 'stone' | 'metal' | 'plinth'>;

/** Sculpture left out in the wild so long the ground has begun to take it back. */
const wildStyle: ArtStyle = {
    stone: ['mossStone', 'mossStone', 'limestone', 'sandstone', 'basalt', 'marbleStatuary', 'alabaster'],
    metal: ['verdigris', 'verdigris', 'bronze', 'metalRust'],
    plinth: ['mossStone', 'limestone', 'basalt'],
};

/**
 * The open country, where nothing was put on show. What stands here stands on the ground, sunk in it a little and out of
 * true, as if it had been alive and walked this far.
 */
const wildCountry: ReadonlySet<ZoneId> = new Set([
    'forest',
    'winter',
    'swamp',
    'field',
    'downs',
    'cornfield',
    'desert',
    'canyon',
    'cave',
    'meadow',
    'skyway',
]);

const isWild = ({ info }: ChunkContext): boolean => wildCountry.has(info.record.zone);

/** How high a piece is raised on its plinth, within `range`; in the open country, not at all. */
const raisedBy = (context: ChunkContext, random: SeededRandom, range: Vec2): number => {
    const drawn = random.range(...range);
    return isWild(context) ? 0 : drawn;
};

/**
 * What a piece of art takes up, and how to set it down: `half` its footprint each way before turning. `tone`
 * is what it stirs in whoever looks at it.
 */
export type Piece = {
    half: Vec2;
    height: number;
    draw: (placement: PropPlacement) => void;
    tone?: Tone;
    motif?: Motif;
};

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
    const style = random.weighted<FigureStyle>({
        elongated: 1.4,
        hollow: 1.2,
        melting: 1,
        manyArmed: 0.8,
        eggHead: 1,
        giantHands: 0.8,
        headless: 0.8,
        stackedHeads: 0.7,
    });
    return { style, height: figureHeightOf(pose, style) };
};

/** A giant's body, seen as `vision`, or in the manner of the place's statues where it is seen as it is. */
const drawBody = (
    context: ChunkContext,
    pose: FigurePose,
    material: MaterialKey,
    { style, decay }: Pick<Vision, 'style' | 'decay'>,
): void => {
    if (style === 'classical' && !decay)
        drawMannered(context.mesh, pose, material, mannerFor(context, pose), { settled: settledIn(context) });
    else drawFigure(context.mesh, pose, material, style, decay);
};

/** A statue ready to be stood, on a plinth `plinth` high where that is more than nothing. */
const statuePiece = (
    context: ChunkContext,
    random: SeededRandom,
    style: ArtStyle,
    {
        pose,
        vision,
        material,
        plinth,
        scale,
    }: {
        pose: FigurePose;
        vision: Vision;
        material: MaterialKey;
        plinth: number;
        scale: number;
    },
): Piece => {
    return {
        half: [0.45 * scale, 0.45 * scale],
        height: plinth + vision.height * scale,
        draw: (placement) =>
            addStatue(context, placement, {
                pose,
                material,
                style: vision.style,
                decay: vision.decay,
                plinth: plinth ? random.pick(style.plinth) : undefined,
                plinthHeight: plinth,
                scale,
            }),
    };
};

const statue: PieceMaker = (context, random, room, style, surface) => {
    const pose = random.pick(statueLookOf(context).poses);
    const vision = visionOf(random, pose, 0.3);
    const drawn = raisedBy(context, random, [0.4, 1]);
    // A plinth whose top met the water's surface would flicker through it: it stays a little under.
    const plinth = surface !== undefined && Math.abs(drawn - surface) < 0.03 ? surface - 0.03 : drawn;
    const scale = Math.min(random.range(0.9, 1.15), (room - plinth - 0.15) / vision.height);
    if (scale < 0.8) return undefined;
    const material = random.chance(0.6) ? random.pick(style.stone) : random.pick(style.metal);
    return statuePiece(context, random, style, { pose, vision, material, plinth, scale });
};

/** Scans showing one of `kinds`: those the place keeps, or any where it keeps none of them. */
const scansOf = (context: ChunkContext, kinds: readonly ScanKind[]): readonly ScanId[] => {
    const fitting = (ids: readonly ScanId[]) => ids.filter((id) => kinds.includes(scans[id].kind));
    const kept = fitting(statueLookOf(context).scans ?? []);
    return kept.length ? kept : fitting(sharedScanIds);
};

/**
 * A sculpture scanned in a museum, showing one of `kinds`, `sizes` times as big as it is listed at, no
 * smaller than `smallest`, on a plinth whose height is drawn from `plinths`, or on the ground where that is 0;
 * seen as the fraying of the wing has it (`scanVisionOf`), or stranger by `strangeness`.
 */
const scanned =
    (
        kinds: readonly ScanKind[],
        sizes: Vec2,
        smallest: number,
        plinths: Vec2 | 0,
        { strangeness = 0, reach = Number.POSITIVE_INFINITY }: { strangeness?: number; reach?: number } = {},
    ): PieceMaker =>
    (context, random, room, style) => {
        const scan = random.pick(scansOf(context, kinds));
        const vision = scanVisionOf(random, scan, Math.min(1, context.fraying + strangeness));
        const [across, up, along] = visionReach(scan, vision);
        const height = scanBounds(scan)[1][1] * up;
        const plinth = plinths ? raisedBy(context, random, plinths) : 0;
        const [halfX, halfZ] = scanHalf(scan, 1);
        const scale = Math.min(
            random.range(...sizes),
            (room - plinth - 0.15) / height,
            reach / Math.max(halfX * across, halfZ * along),
        );
        if (scale < smallest) return undefined;

        const metal = random.chance(scans[scan].kind === 'bust' || scans[scan].kind === 'head' ? 0.3 : 0.4);
        return {
            half: [halfX * scale * across + 0.12, halfZ * scale * along + 0.12],
            height: plinth + height * scale,
            draw: (placement) =>
                addScannedSculpture(context, placement, {
                    scan,
                    material: random.pick(metal ? style.metal : style.stone),
                    vision,
                    scale,
                    plinth: plinth
                        ? {
                              material: random.pick(style.plinth),
                              height: plinth,
                              style: random.weighted({ moulded: 3, plain: 2, round: 1 }),
                          }
                        : undefined,
                }),
        };
    };

/** A scanned head and shoulders, a herm or a head on a plinth about chest high. */
const scannedBust = scanned(['bust', 'head'], [0.95, 1.1], 0.85, [1.05, 1.25]);

/** A scanned figure seated, crouching, or a group of figures, on a plinth. */
const scannedGroup = scanned(['seated', 'group'], [0.95, 1.15], 0.85, [0.45, 0.95]);

/** A scanned figure lying asleep on a long low block. */
const scannedReclining = scanned(['reclining'], [1, 1.2], 0.9, [0.35, 0.6]);

/** A scanned animal, or a beast of legend, on a block fitted to it. */
const scannedAnimal = scanned(['animal'], [0.9, 1.3], 0.7, [0.35, 0.8], { strangeness: 0.15, reach: 2.6 });

/** A scanned animal bigger than life, on a low block. */
const scannedAnimalLarge = scanned(['animal'], [1.5, 2.3], 1.2, [0.3, 0.6], { strangeness: 0.25, reach: 3.2 });

/** A scanned animal standing straight on the ground, as if it had walked there. */
const scannedAnimalAtLarge = scanned(['animal'], [1, 2.4], 0.8, 0, { strangeness: 0.25, reach: 3 });

/** A scanned animal no bigger than life, for between the trees or on a ledge. */
const scannedAnimalTucked = scanned(['animal'], [0.7, 1.15], 0.5, 0, { strangeness: 0.25, reach: 0.95 });

/** The head of a scanned animal on a plinth about chest high. */
const scannedAnimalHead = scanned(['animalHead'], [0.8, 1.2], 0.7, [0.9, 1.2], { strangeness: 0.1 });

/**
 * One animal becoming something else over a row of statues, nose to tail as in a chart of evolution, each a step
 * further on than the last: a beast turning into another beast, or a beast worn back into the rough rock it was
 * cut from. Which way it goes depends on the end it is walked from.
 */
const metamorphosis: PieceMaker = (context, random, room, style) => {
    const steps = random.integer(4, 5);
    const beasts = scansOf(context, ['animal']).filter(isDreamt);
    const from = random.pick(beasts);
    const into = random.pick(beasts.filter((other) => other !== from));
    const returning = random.chance(0.4);
    const visions = Array.from({ length: steps }, (_, step): ScanVision => {
        const amount = step / (steps - 1);
        if (!step) return { kind: 'whole' };
        if (returning) return { kind: 'unhewn', freed: 1 - amount * 0.85, seed: step };

        return { kind: 'morphed', into, amount };
    });
    const plinth = raisedBy(context, random, [0.15, 0.4]);
    const tall = Math.min(random.range(0.7, 1), room - plinth - 0.3);
    if (tall < 0.6) return undefined;

    /** Half the floor `id` covers once it stands `tall`. */
    const halfOf = (id: ScanId): Vec2 => scanHalf(id, tall / scanBounds(id)[1][1]);
    const [ownHalf, otherHalf] = [halfOf(from), halfOf(returning ? from : into)];
    const [halfX, halfZ] = [0, 1].map((axis) => Math.max(ownHalf[axis], otherHalf[axis]));
    const pitch = halfZ * 2 + 0.1;
    const half: Vec2 = [halfX + 0.15, (pitch * steps) / 2 + 0.1];
    if (half[1] > 4.2) return undefined;

    const [material, base] = [random.pick([...style.stone, ...style.metal]), random.pick(style.plinth)];
    return {
        half,
        height: plinth + tall,
        draw: (placement) =>
            context.withFrame({ ...placement, decay: 'whole' }, () => {
                const { mesh } = context;
                // Dug into open ground, which may slope away under so long a block.
                const foot = context.isOutdoor ? -0.45 : 0;
                if (plinth) mesh.roundedBox(base, [-half[0], foot, -half[1]], [half[0], plinth, half[1]], 0.03, 1);
                visions.forEach((vision, step) => {
                    const at: Vec2 = [0, (step - (steps - 1) / 2) * pitch];
                    mesh.withFrame(
                        { position: at, turns: 0, pose: { scale: tall / scanBounds(from)[1][1] } },
                        () => drawScan(mesh, material, from, vision, 1.7),
                        plinth,
                    );
                });
                context.addBoxCollider({ x0: -half[0], z0: -half[1], x1: half[0], z1: half[1] });
            }),
    };
};

/** How often a bust is one scanned in a museum rather than one modelled here. */
const scannedBustShare = 0.75;

/** A head and shoulders on a plinth: whole, turned to the wall, headless, or under a cloth. */
const bust: PieceMaker = (context, random, room, style) => {
    if (room < 2) return undefined;
    if (random.chance(scannedBustShare) || isWild(context)) return scannedBust(context, random, room, style);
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
    const { cast } = statueLookOf(context);
    const material = random.pick<MaterialKey>([...style.stone, cast, cast]);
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
                addLocalFigure(context, { position: [0, 0], turns: 0, elevation: 0 }, { pose, material });
            }),
    };
};

/** A plain thing from a childhood, cast whole in plaster on a low dais. */
const castMemory: PieceMaker = (context, random) => {
    const kind = random.pick(['rockingHorse', 'pram', 'tricycle', 'dollhouse'] as const);
    const material = random.chance(0.75)
        ? 'plasterCast'
        : random.pick(['bronze', 'marbleStatuary', 'porcelain', 'celadon'] as const);
    const dais = random.chance(0.6) && !isWild(context);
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
    // Sculpture for its own sake is left to places that show it: out in the open only what might have been raised there.
    const shown = isWild(context) ? 0 : 1;
    const kind = random.weighted({
        egg: shown,
        cairn: 1.2,
        monolith: 1.2,
        ring: shown,
        reclining: shown,
        chairs: room > 2.6 ? 1 : 0,
        twistedColumn: shown,
        pearls: shown * 0.9,
        hollowCube: shown * 0.9,
        linkedRings: shown * 0.8,
        spire: shown * 0.9,
        gate: room > 2.4 ? 0.8 : 0,
        leaningSlab: 0.7,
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
        case 'twistedColumn':
        case 'hollowCube':
        case 'linkedRings':
        case 'pearls':
        case 'spire':
        case 'gate':
        case 'leaningSlab': {
            const height = Math.min(random.range(1.4, 3), room - 0.25);
            if (height < 1.2) return undefined;
            const reach = {
                twistedColumn: 0.2,
                hollowCube: 0.55,
                linkedRings: 0.6,
                pearls: 0.65,
                spire: 0.2,
                gate: 0.5,
                leaningSlab: 0.95,
            }[kind];
            const wide = height * reach + 0.1;
            const stone = random.pick([...style.metal, ...style.stone]);
            return {
                half: [wide, kind === 'gate' ? 0.35 : kind === 'leaningSlab' ? height * 0.35 + 0.1 : wide],
                height,
                draw: (p) => addAbstractForm(context, p, kind as AbstractKind, height, stone),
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
    const pose = random.pick(statueLookOf(context).poses);
    const vision = visionOf(random, pose, 0.45);
    const plinth = raisedBy(context, random, [0.6, 1.4]);
    const scale = Math.min(random.range(1.5, 2.4), (room - plinth - 0.2) / vision.height);
    if (scale < 1.4) return undefined;
    const material = random.chance(0.5) ? random.pick(style.stone) : random.pick(style.metal);
    return statuePiece(context, random, style, { pose, vision, material, plinth, scale });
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
                        drawBody(context, pose, material, vision),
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
                const body = () => drawBody(context, pose, material, { style: 'classical', decay });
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

/** A giant buried to the chest: shoulders, a bowed head, an arm reaching out of the floor, heaved and broken round it. */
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
            draw: (placement) => {
                context.withFrame(placement, () => {
                    context.withFrame(
                        {
                            position: [0, 0],
                            turns: 0,
                            elevation: -0.95 * scale,
                            pose: { scale, pitch: random.range(-0.15, 0.15), roll: random.range(-0.12, 0.12) },
                        },
                        () => drawBody(context, pose, material, { style: 'classical', decay }),
                    );
                    context.addCircleCollider([0, 0.03 * scale], 0.24 * scale);
                });
                addFloorBreach(context, placement, {
                    radii: [0.3 * scale, 0.2 * scale],
                    reach: [0.4 * scale + 0.8, 0.4 * scale + 0.8],
                    sense: 'bursting',
                });
            },
        };
    };

// ---------------------------------------------------------------------------------------------------------
// Animals

/** What a sculptor means to carve: which animals, in which poses, how big, on what, how strangely. */
type AnimalPlan = {
    species: readonly AnimalSpecies[];
    poses?: readonly AnimalPose[];
    /** How many times the real animal's size. */
    sizes: Vec2;
    smallest: number;
    /** How high its plinth is: none to stand on the floor, or a range. */
    plinth: Vec2 | 0;
    strangeness: number;
    /** The widest it may reach each way, so a colossus still fits a chunk. */
    reach?: number;
};

const smallBeasts: readonly AnimalSpecies[] = [
    'cat',
    'owl',
    'hare',
    'tortoise',
    'snake',
    'swan',
    'carp',
    'dog',
    'ram',
    'heron',
    'wolf',
];
const bigBeasts: readonly AnimalSpecies[] = ['horse', 'stag', 'lion', 'bull', 'bear', 'wolf', 'ram', 'elephant', 'dog'];
const giants: readonly AnimalSpecies[] = [
    'dog',
    'whale',
    'elephant',
    'horse',
    'bear',
    'lion',
    'cat',
    'tortoise',
    'hare',
    'stag',
    'snake',
];

/** One animal of `plan`, fit to the room and, in water, one that can stand in it. */
const animalOf = (context: ChunkContext, random: SeededRandom, plan: AnimalPlan, room: number, surface?: number) => {
    const species = surface !== undefined ? random.pick(waterAnimals) : random.pick(plan.species);
    const wanted = plan.poses?.filter((pose) => animalPoses[species].includes(pose));
    const pose = random.pick(wanted?.length ? wanted : animalPoses[species]);
    const vision = animalVisionOf(random, species, pose, plan.strangeness);
    const drawn = plan.plinth ? raisedBy(context, random, plan.plinth) : 0;
    // A plinth whose top met the water's surface would flicker through it: it stays a little under.
    const plinth = surface !== undefined && Math.abs(drawn - surface) < 0.03 ? surface - 0.03 : drawn;
    const { half } = animalExtent(species, pose, vision.style);
    const widest = Math.max(...half) + 0.12;
    const scale = Math.min(
        random.range(...plan.sizes),
        (room - plinth - 0.15) / vision.height,
        (plan.reach ?? 3.2) / widest,
    );
    return {
        species,
        pose,
        vision,
        plinth,
        scale,
        half: [half[0] + 0.12, half[1] + 0.12] as Vec2,
        valid: scale >= plan.smallest,
    };
};

/** An animal from `plan` standing on a plinth, or on the floor: a statue of a beast. */
const animalPiece =
    (plan: AnimalPlan): PieceMaker =>
    (context, random, room, style, surface) => {
        const animal = animalOf(context, random, plan, room, surface);
        if (!animal.valid) return undefined;
        const { species, pose, vision, plinth, scale } = animal;
        const material = random.chance(0.6) ? random.pick(style.stone) : random.pick(style.metal);
        return {
            half: [animal.half[0] * scale, animal.half[1] * scale],
            height: plinth + vision.height * scale,
            draw: (placement) =>
                addAnimal(context, placement, {
                    species,
                    pose,
                    material,
                    style: vision.style,
                    decay: vision.decay,
                    plinth: plinth > 0 ? random.pick(style.plinth) : undefined,
                    plinthHeight: plinth,
                    scale,
                }),
            motif: { kind: 'animal', species },
        };
    };

/** Two of one animal side by side on the floor or a low plinth, facing the same way, as at a gate. */
const animalPair: PieceMaker = (context, random, room, style) => {
    const species = random.pick<AnimalSpecies>(['lion', 'lion', 'dog', 'stag', 'horse', 'ram', 'wolf', 'bull']);
    const pose = random.pick<AnimalPose>(
        ['standing', 'sitting', 'lying'].filter((p) => animalPoses[species].includes(p as AnimalPose)) as AnimalPose[],
    );
    const { half, height } = animalExtent(species, pose);
    const plinth = raisedBy(context, random, [0.3, 0.7]);
    const scale = Math.min(random.range(1.1, 1.7), (room - plinth - 0.15) / height);
    if (scale < 0.9) return undefined;
    const material = random.chance(0.5) ? random.pick(style.stone) : random.pick(style.metal);
    const base = random.pick(style.plinth);
    const gap = (half[0] + 0.35) * scale;
    return {
        half: [gap + half[0] * scale + 0.2, half[1] * scale + 0.2],
        height: plinth + height * scale,
        draw: (placement) =>
            context.withFrame(placement, () => {
                for (const side of [-1, 1])
                    addAnimal(
                        context,
                        { position: [side * gap, 0], turns: 0 },
                        { species, pose, material, plinth: plinth ? base : undefined, plinthHeight: plinth, scale },
                    );
            }),
    };
};

/** Animals buried to the back in the ground, the arch of a spine and a head breaking the floor. */
const buriedAnimal =
    (sizes: Vec2, smallest: number): PieceMaker =>
    (context, random, room, style) => {
        const species = random.pick(giants);
        const pose = random.pick<AnimalPose>(
            ['lying', 'standing', 'curled', 'sitting'].filter((p) =>
                animalPoses[species].includes(p as AnimalPose),
            ) as AnimalPose[],
        );
        const { half, height } = animalExtent(species, pose);
        const sunk = random.range(0.45, 0.6);
        const scale = Math.min(
            random.range(...sizes),
            (room - 0.2) / (height * (1 - sunk)),
            6.8 / (Math.max(...half) + 0.1),
        );
        if (scale < smallest) return undefined;
        const material = random.pick([...style.stone, ...style.metal]);
        return {
            half: [(half[0] + 0.1) * scale, (half[1] + 0.1) * scale],
            height: height * scale * (1 - sunk),
            draw: (placement) => addAnimal(context, placement, { species, pose, material, scale, sunk }),
            motif: { kind: 'animal', species },
        };
    };

const animalSmall = animalPiece({
    species: smallBeasts,
    sizes: [0.9, 1.5],
    smallest: 0.8,
    plinth: [0.4, 1],
    strangeness: 0.3,
});
const animalLarge = animalPiece({
    species: bigBeasts,
    sizes: [1.2, 2],
    smallest: 1,
    plinth: [0.5, 1.2],
    strangeness: 0.4,
});
const animalAny = animalPiece({
    species: animalSpecies,
    sizes: [0.8, 1.4],
    smallest: 0.55,
    plinth: [0.3, 0.9],
    strangeness: 0.3,
});
const animalColossal = animalPiece({
    species: giants,
    poses: ['lying', 'curled', 'sitting', 'standing', 'rearing'],
    sizes: [3.5, 7],
    smallest: 2.2,
    plinth: 0,
    strangeness: 0.5,
    reach: 6.8,
});
const animalMonumental = animalPiece({
    species: ['horse', 'whale', 'elephant', 'stag', 'bear', 'lion', 'bull'],
    poses: ['rearing', 'standing', 'calling', 'curled'],
    sizes: [6, 12],
    smallest: 4.5,
    plinth: 0,
    strangeness: 0.6,
    reach: 6.8,
});

type TonedMaker = PieceMaker & { tone: Tone };

/** A maker whose pieces stir `tone` in whoever looks at them (see `design/dreamer.ts`). */
const toned = (tone: Tone, maker: PieceMaker): TonedMaker =>
    Object.assign(
        (...parameters: Parameters<PieceMaker>) => {
            const piece = maker(...parameters);
            return piece && { ...piece, tone };
        },
        { tone },
    );

/** The makers of each size of piece, and their odds. */
const makers: Record<ArtScale, [TonedMaker, number, PieceSort][]> = {
    small: [
        [toned('wondrous', statue), 4, 'people'],
        [toned('wondrous', scannedGroup), 2.6, 'antique'],
        [toned('tender', scannedReclining), 1.4, 'antique'],
        [toned('sombre', bust), 3, 'people'],
        [toned('dreadful', veiled), 2, 'people'],
        [toned('sombre', castPerson), 2.4, 'people'],
        [toned('nostalgic', castMemory), 1.8, 'people'],
        [toned('tender', easel), 1.2, 'form'],
        [toned('wondrous', abstractForm), 2.4, 'form'],
        [toned('tender', animalSmall), 3.5, 'beast'],
        [toned('wondrous', scannedAnimal), 4, 'antique'],
        [toned('sombre', scannedAnimalHead), 1.2, 'antique'],
    ],
    large: [
        [toned('wondrous', heroicStatue), 3, 'people'],
        [toned('wondrous', giantHead(1.4, 2.4)), 2.4, 'giant'],
        [toned('wondrous', giantHand(1.8, 3)), 2, 'giant'],
        [toned('wondrous', abstractForm), 1.4, 'form'],
        [toned('wondrous', animalLarge), 2.4, 'beast'],
        [toned('wondrous', scannedAnimalLarge), 3, 'antique'],
        [toned('wondrous', metamorphosis), 1.4, 'form'],
        [toned('tender', animalPair), 1.8, 'beast'],
    ],
    colossal: [
        [toned('wondrous', colossalFigure([3, 7], 2.4, 0.5)), 3, 'giant'],
        [toned('wondrous', giantHead(2.8, 6)), 2.6, 'giant'],
        [toned('wondrous', giantHand(3.2, 8)), 2, 'giant'],
        [toned('sombre', toppledColossus), 1.8, 'giant'],
        [toned('dreadful', buriedColossus([3, 6], 2.2)), 1.8, 'giant'],
        [toned('wondrous', animalColossal), 3.4, 'beast'],
        [toned('dreadful', buriedAnimal([3, 6], 2.2)), 1.6, 'beast'],
    ],
    // As big as a building, for the open air: seen from three streets away through the haze.
    monumental: [
        [toned('wondrous', colossalFigure([7, 12], 5.5, 0.6)), 3, 'giant'],
        [toned('wondrous', giantHead(7, 12)), 2, 'giant'],
        [toned('wondrous', giantHand(9, 16)), 1.6, 'giant'],
        [toned('dreadful', buriedColossus([8, 14], 6)), 2, 'giant'],
        [toned('wondrous', animalMonumental), 3, 'beast'],
        [toned('dreadful', buriedAnimal([8, 14], 5.5)), 2, 'beast'],
    ],
};

/** Pieces an archetype may ask for by name. */
const namedMakers = {
    statue: toned('wondrous', statue),
    scannedGroup: toned('wondrous', scannedGroup),
    reclining: toned('tender', scannedReclining),
    bust: toned('sombre', bust),
    veiled: toned('dreadful', veiled),
    castPerson: toned('sombre', castPerson),
    castMemory: toned('nostalgic', castMemory),
    easel: toned('tender', easel),
    abstractForm: toned('wondrous', abstractForm),
    heroicStatue: toned('wondrous', heroicStatue),
    animal: toned('tender', animalAny),
    scannedAnimal: toned('wondrous', scannedAnimal),
    scannedAnimalAtLarge: toned('wondrous', scannedAnimalAtLarge),
    metamorphosis: toned('wondrous', metamorphosis),
    animalPair: toned('tender', animalPair),
    buriedBeast: toned('dreadful', buriedAnimal([1.2, 3], 0.9)),
} satisfies Record<string, PieceMaker>;

export type PieceKind = keyof typeof namedMakers;

/** A piece of one `kind`, fit for the room, or nothing when it does not fit. */
export const pieceOf = (
    context: ChunkContext,
    random: SeededRandom,
    kind: PieceKind,
    room = artHeadroom(context),
    surface?: number,
): Piece | undefined => namedMakers[kind](context, random, room, statueLookOf(context), surface);

/** What the open country's animals are carved in: weathered stone, moss and old bronze, but white in heaven's meadows. */
const wildStyleOf = (context: ChunkContext): ArtStyle =>
    context.info.record.zone === 'meadow' ? statueLookOf(context) : wildStyle;

/** Where wolves hunt. */
const wolfCountry: ReadonlySet<ZoneId> = new Set([
    'forest',
    'winter',
    'canyon',
    'field',
    'cornfield',
    'cemetery',
    'ghostPark',
]);

/** A stag brought down and the wolves round it, crows wheeling a long way over it. */
const kill: PieceMaker = (context, random) => ({
    half: [killHalf, killHalf],
    height: 1.6,
    draw: ({ position }) => addKill(context, position, random.integer(2, 3)),
    motif: { kind: 'animal', species: 'stag' },
});

const wolfLeap: PieceMaker = (context) => ({
    half: leapHalf,
    height: 1.6,
    draw: (placement) => addWolfLeap(context, placement),
    motif: { kind: 'animal', species: 'wolf' },
});

const loneWolf: PieceMaker = (context) => ({
    half: [0.6, 0.6],
    height: 1.4,
    draw: (placement) => addCutWolf(context, placement),
    motif: { kind: 'animal', species: 'wolf' },
});

const listeningStag: PieceMaker = (context, random) => {
    // Now and then one as tall as the trees, in the ground to its belly.
    const giant = random.chance(0.25);
    const [scale, sunk] = giant ? [random.range(2.2, 3), 0.33] : [random.range(1, 1.15), 0.02];
    return {
        half: [0.55 * scale, 0.95 * scale],
        height: stagHeight * scale * (1 - sunk),
        draw: (placement) => addListeningStag(context, placement, { scale, sunk }),
        motif: { kind: 'animal', species: 'stag' },
    };
};

/** What stands about in the wild, and its odds: scanned beasts on the ground, and a few cut in hard planes. */
const wildMakers = {
    atLarge: [toned('wondrous', scannedAnimalAtLarge), 5],
    pair: [toned('tender', animalPair), 0.8],
    modelled: [toned('tender', animalAny), 1.2],
    metamorphosis: [toned('wondrous', metamorphosis), 1.2],
    buried: [toned('dreadful', buriedAnimal([1.2, 3], 0.9)), 1.2],
    stag: [toned('wondrous', listeningStag), 1.6],
    kill: [toned('dreadful', kill), 1.8],
    leap: [toned('dreadful', wolfLeap), 1],
    wolf: [toned('dreadful', loneWolf), 1.2],
} satisfies Record<string, [PieceMaker, number]>;

type WildKind = keyof typeof wildMakers;

const wolfKinds: ReadonlySet<WildKind> = new Set<WildKind>(['kill', 'leap', 'wolf']);

/** An animal for the open country; none when what was drawn does not fit. */
export const wildBeast = (context: ChunkContext, random: SeededRandom): Piece | undefined => {
    const { zone } = context.info.record;
    const kinds = typedKeys(wildMakers).filter(
        (kind) =>
            (wolfCountry.has(zone) || !wolfKinds.has(kind)) && (kind !== 'stag' || !['cave', 'desert'].includes(zone)),
    );
    const odds = Object.fromEntries(kinds.map((kind) => [kind, wildMakers[kind][1]])) as Record<WildKind, number>;
    const [maker] = wildMakers[random.weighted(odds)];
    return maker(context, random, artHeadroom(context), wildStyleOf(context));
};

/** An animal of the open country small enough for close quarters: where there are wolves, one of them as often as not. */
export const tuckedBeast = (context: ChunkContext, random: SeededRandom): Piece | undefined => {
    const wolf = wolfCountry.has(context.info.record.zone) && random.chance(0.45);
    const maker = wolf ? toned('dreadful', loneWolf) : toned('wondrous', scannedAnimalTucked);
    return maker(context, random, artHeadroom(context), wildStyleOf(context));
};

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
    const keeps = keepsToPlace(context.info);
    for (let attempt = 0; attempt < 4; attempt++) {
        const weights = Object.fromEntries(
            options.map(([{ tone }, weight, sort], index) => [
                String(index),
                weight * artFitOf(context.info, sort) * (keeps ? toneLean(context.info.record, tone) : 1),
            ]),
        );
        const [maker] = options[Number(random.weighted(weights))];
        const piece = maker(context, random, room, statueLookOf(context));
        if (piece) return piece;
    }
    return undefined;
};

/** How far something `height` tall has gone down into open ground at `position`, and how it leans for it. */
const settledInto = (
    context: ChunkContext,
    height: number,
    position: Vec2,
): Pick<PropPlacement, 'elevation' | 'pose'> => {
    const settling = (salt: number) => hashUnit(context.info.worldSeed, 'settled', ...position, salt) - 0.5;
    const lean = 0.09 / Math.max(1, height / 2);
    return {
        elevation: context.standingHeight(position) - Math.min(height, 4) * (0.035 + settling(1) * 0.05),
        pose: { pitch: settling(2) * lean, roll: settling(3) * lean },
    };
};

/**
 * Sets `piece` down on free floor with room to walk round it, facing the middle of the room (or turned
 * away from it, `averted`). Returns whether it found a place.
 */
export const placePiece = (
    context: ChunkContext,
    random: SeededRandom,
    piece: Piece,
    options: FreeSpotOptions & { averted?: boolean; elevation?: number } = {},
): boolean => {
    const turns = randomTurns(random);
    const half: Vec2 = turns % 2 ? [piece.half[1], piece.half[0]] : piece.half;
    const position = claimFreeSpot(context, random, half, {
        clearance: options.clearance ?? 0.9,
        margin: options.margin,
        attempts: options.attempts,
    });
    if (!position) return false;

    const middle = context.size / 2;
    const toward: Vec2 = [middle - position[0], middle - position[1]];
    const facing =
        Math.hypot(...toward) < 1.5 ? turns : turnsToward(options.averted ? [-toward[0], -toward[1]] : toward);
    const square = Math.abs(piece.half[0] - piece.half[1]) < 0.05;
    if (context.isUneven) context.flatten(expandRect(rectAround(position, half[0], half[1]), 0.4));
    piece.draw({
        position,
        turns: square ? facing : turns,
        elevation: options.elevation,
        ...(isWild(context) && options.elevation === undefined ? settledInto(context, piece.height, position) : {}),
    });
    context.addSight(position, Math.max(...piece.half), piece.tone, piece.motif);
    return true;
};

/**
 * Puts a piece of art of `scale` somewhere free in the room. With `alike`, a stream that starts the same each time
 * it is asked for, it is the piece that stream makes, the same one wherever it is made. Returns whether one went in.
 */
export const addArtwork = (
    context: ChunkContext,
    random: SeededRandom,
    scale: ArtScale,
    { alike, ...options }: { averted?: boolean; clearance?: number; margin?: number; alike?: () => SeededRandom } = {},
): boolean => {
    for (let attempt = 0; attempt < 3; attempt++) {
        const piece = pickPiece(context, alike?.() ?? random, scale);
        if (piece && placePiece(context, random, piece, options)) return true;
    }
    return false;
};

/**
 * Stands one piece of `scale` in the very middle of the room, turned `turns`, for a room that is named for it: the ways
 * through go round it. Returns whether it stands.
 */
export const standCentrepiece = (
    context: ChunkContext,
    random: SeededRandom,
    scale: ArtScale,
    turns: QuarterTurns,
): boolean => {
    const piece = pickPiece(context, random, scale);
    if (!piece) return false;

    const position: Vec2 = [context.size / 2, context.size / 2];
    const [across, deep] = turns % 2 ? [piece.half[1], piece.half[0]] : piece.half;
    if (!claimAcrossWays(context, rectAround(position, across, deep), { round: 1.1 })) return false;

    piece.draw({ position, turns });
    context.addSight(position, Math.max(...piece.half), piece.tone, piece.motif);
    return true;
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
    // Now and then a hall of beasts, not of ancestors.
    const beasts = random.chance(0.25);
    for (let attempt = 0; attempt < count * 3 && placed < count; attempt++) {
        // A gallery stops short of filling the room past what a chunk may draw.
        if (context.mesh.layoutTriangles > 32_000) break;
        const piece = (beasts ? pieceOf(context, random, 'animal') : undefined) ?? pickPiece(context, random, scale);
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
                    drawMannered(context.mesh, 'seated', material, mannerFor(context, 'seated'), { coarseness: 1.25 });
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
        addLocalFigure(
            context,
            { position: [-0.55, 0], turns: 0, pose: { yaw: 0.05 } },
            { pose: 'standing', material },
        );
        addLocalFigure(
            context,
            { position: [0, 0.05], turns: 0, pose: { scale: 0.6 } },
            { pose: 'standing', material },
        );
        addLocalFigure(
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
                addLocalFigure(
                    context,
                    { position, turns: 0, pose: { yaw: random.range(-0.12, 0.12), scale: random.range(0.92, 1.05) } },
                    { pose, material },
                );
            }
    });
    return true;
};

/** A narrow bed with someone asleep in it under a sheet, bed and sleeper and sheet one cast, at the origin. */
const drawSleeper = (context: ChunkContext, material: MaterialKey): void => {
    addIronBed(context, { position: [0, 0], turns: 0 }, material);
    const { mesh } = context;
    mesh.ellipsoid(material, [0, 0.6, 0.15], [0.24, 0.1, 0.78], [0, 1, 0], 0, 12);
    mesh.ellipsoid(material, [0, 0.66, -0.72], [0.09, 0.1, 0.11], [0, 1, 0], 0, 10);
    for (const x of [-0.08, 0.08]) mesh.ellipsoid(material, [x, 0.66, 0.85], [0.05, 0.07, 0.05], [0, 1, 0], 0, 6);
};

/** Someone asleep in a narrow bed under a sheet, bed and sleeper and sheet one cast. */
const sleeper: Tableau = (context, random, material) => {
    const turns = randomTurns(random);
    const center = claimFreeSpot(context, random, turns % 2 ? [1.1, 0.6] : [0.6, 1.1], { clearance: 0.6 });
    if (!center) return false;

    context.withFrame({ position: center, turns }, () => drawSleeper(context, material));
    return true;
};

/** Someone asleep in a narrow bed, and a dog curled on the floor beside it, or a cat on the sheet. */
const sleeperAndPet: Tableau = (context, random, material) => {
    const turns = randomTurns(random);
    const center = claimFreeSpot(context, random, turns % 2 ? [1.5, 0.75] : [0.75, 1.5], { clearance: 0.6 });
    if (!center) return false;

    context.withFrame({ position: center, turns }, () => {
        drawSleeper(context, material);
        const dog = random.chance(0.6);
        addAnimal(
            context,
            dog
                ? { position: [0.55, 0.2], turns: 0, pose: { yaw: random.range(-0.5, 0.5) } }
                : { position: [-0.55, -0.5], turns: 0 },
            {
                species: dog ? 'dog' : 'cat',
                pose: dog ? random.pick(['curled', 'lying'] as const) : 'curled',
                material,
            },
        );
    });
    return true;
};

/** Two grown-ups and a child, and the family's dog or cat sat at their feet, looking at the wall. */
const familyPet: Tableau = (context, random, material) => {
    const center = claimFreeSpot(context, random, [1.5, 1.1], { clearance: 0.7 });
    if (!center) return false;

    const middle = context.size / 2;
    const away = turnsToward([center[0] - middle, center[1] - middle]);
    context.withFrame({ position: center, turns: away }, () => {
        addLocalFigure(
            context,
            { position: [-0.75, 0], turns: 0, pose: { yaw: 0.05 } },
            { pose: 'standing', material },
        );
        addLocalFigure(
            context,
            { position: [-0.2, 0.05], turns: 0, pose: { scale: 0.6 } },
            { pose: 'standing', material },
        );
        addLocalFigure(
            context,
            { position: [0.35, 0], turns: 0, pose: { scale: 0.96, yaw: -0.05 } },
            { pose: 'standing', material },
        );
        const dog = random.chance(0.5);
        addAnimal(
            context,
            { position: [1.0, 0.1], turns: 0 },
            { species: dog ? 'dog' : 'cat', pose: 'sitting', material },
        );
    });
    return true;
};

/** A shepherd with a crook and a flock of rams grazing round them, all one plaster. */
const flock: Tableau = (context, random, material) => {
    const count = random.integer(3, 5);
    const center = claimFreeSpot(context, random, [1.7, 1.5], { clearance: 0.7 });
    if (!center) return false;

    context.withFrame({ position: center, turns: 0 }, () => {
        addFigure(
            context,
            { position: [0, 0], turns: 0 },
            { pose: 'standing', material, outfit: { held: 'cane', hat: 'brim', hand: 1 } },
        );
        for (let animal = 0; animal < count; animal++) {
            const angle = (animal / count) * Math.PI * 2 + random.range(-0.3, 0.3);
            const radius = random.range(0.95, 1.2);
            addAnimal(
                context,
                { position: [Math.cos(angle) * radius * 1.1, Math.sin(angle) * radius], turns: randomTurns(random) },
                { species: 'ram', pose: random.pick(['grazing', 'grazing', 'standing', 'lying'] as const), material },
            );
        }
    });
    return true;
};

/** Pairs of animals walking two by two along a low dais, all facing one way, toward a corner of the room. */
const ark: Tableau = (context, random, material) => {
    const kinds = random.integer(2, 3);
    const species = Array.from({ length: kinds }, () =>
        random.pick<AnimalSpecies>(['dog', 'cat', 'hare', 'ram', 'wolf', 'owl', 'swan', 'tortoise']),
    );
    const length = kinds * 2 * 0.6 + 0.5;
    const turns = randomTurns(random);
    const center = claimFreeSpot(context, random, turns % 2 ? [0.9, length / 2 + 0.2] : [length / 2 + 0.2, 0.9], {
        clearance: 0.7,
    });
    if (!center) return false;

    context.withFrame({ position: center, turns }, () => {
        context.mesh.roundedBox('basalt', [-length / 2, 0, -0.55], [length / 2, 0.12, 0.55], 0.03, 1);
        context.addBoxCollider({ x0: -length / 2, z0: -0.55, x1: length / 2, z1: 0.55 });
        species.forEach((kind, index) => {
            for (const side of [-1, 1]) {
                const x = -length / 2 + 0.55 + (index * 2 + (side + 1) / 2) * 0.6;
                const pose = animalPoses[kind].includes('standing') ? 'standing' : 'sitting';
                context.withFrame({ position: [x, 0], turns: 1, elevation: 0.12, pose: { scale: 0.62 } }, () =>
                    drawAnimal(context.mesh, kind, pose, material),
                );
            }
        });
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
                position: polarOffset(angle, radius),
                turns: 0,
                pose: { yaw: -angle - Math.PI / 2 },
            };
            addPlainChair(context, placement, material);
            if (seat !== empty)
                context.withFrame(placement, () => {
                    drawMannered(context.mesh, 'seated', material, mannerFor(context, 'seated'), { coarseness: 1.25 });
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
    sleeperAndPet: [sleeperAndPet, 1.1],
    familyPet: [familyPet, 1.2],
    flock: [flock, 0.9],
    ark: [ark, 0.8],
};

/**
 * A frozen moment: a dinner, a family, a crowd, a sleeper, a vigil, an embrace, all one colour of
 * plaster or stone. Returns whether one found room.
 */
export const addTableau = (context: ChunkContext, random: SeededRandom): boolean => {
    if (!context.isOutdoor && context.ceilingHeight < 2.2) return false;
    const material = random.chance(0.65) ? statueLookOf(context).cast : random.pick(statueLookOf(context).stone);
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

export const paintingSubjects: readonly PaintingSubject[] = [
    'portrait',
    'corridor',
    'shore',
    'window',
    'house',
    'horse',
    'stairs',
    'table',
    'moon',
    'pool',
    'crowd',
];

/** What each subject of a painting stirs in whoever stands before it (see `design/dreamer.ts`). */
export const paintingTones = {
    portrait: 'sombre',
    shore: 'nostalgic',
    window: 'nostalgic',
    house: 'nostalgic',
    horse: 'tender',
    table: 'nostalgic',
    crowd: 'sombre',
    vanitas: 'sombre',
    seaStorm: 'dreadful',
    mythology: 'wondrous',
    courtGroup: 'wondrous',
    goldPanel: 'wondrous',
    pastoral: 'tender',
    battle: 'dreadful',
    blackFigures: 'dreadful',
    winterSkaters: 'nostalgic',
    nightCity: 'sombre',
    baroque: 'wondrous',
    panelScene: 'wondrous',
    corridor: 'sombre',
    stairs: 'wondrous',
    moon: 'wondrous',
    pool: 'tender',
    draped: 'dreadful',
    floatingRock: 'wondrous',
    hiddenFace: 'dreadful',
    giantFruit: 'wondrous',
    arcadedPiazza: 'sombre',
    loneDoor: 'sombre',
    dayNight: 'wondrous',
    cloudRoom: 'tender',
    chessPlain: 'wondrous',
    jungleFigure: 'wondrous',
    stripedHorse: 'wondrous',
    melons: 'tender',
    colourField: 'wondrous',
    stripes: 'wondrous',
    squares: 'wondrous',
    monochrome: 'sombre',
    gesture: 'wondrous',
    gridBlocks: 'wondrous',
    targets: 'wondrous',
    opWaves: 'wondrous',
    facets: 'wondrous',
    floatingShapes: 'tender',
    pours: 'wondrous',
    dots: 'tender',
    chevrons: 'wondrous',
    biomorphs: 'wondrous',
    eggSunset: 'wondrous',
    chairHerd: 'tender',
    teacupGale: 'wondrous',
    longNeck: 'wondrous',
} as const satisfies Record<PaintingSubject, Tone>;

/** A picture whose foot hangs higher than this, in metres, is looked up at. */
const headHeight = 2;

/** What a painting of `subject` stirs. */
/** Marks a painting of `subject` as worth looking at, `radius` across at `position` in the current frame. */
export const markPainting = (
    context: ChunkContext,
    position: Vec2,
    radius: number,
    subject: PaintingSubject,
    raised?: boolean,
): void => context.addSight(position, radius, paintingTones[subject], { kind: 'painting', subject }, raised);

/** The jokes painted with a straight face, for the rooms that mean them. */
export const absurdSubjects: readonly PaintingSubject[] = absurdPaintingSubjects;

/** The subjects of paintings that stir `tone`, the jokes left out: the house hangs its walls from these. */
export const subjectsOfTone = (tone: Tone): PaintingSubject[] =>
    typedKeys(paintingTones).filter((subject) => paintingTones[subject] === tone && !absurdSubjects.includes(subject));

/** What a gallery hangs of dreams painted plainly: stairs, a moon too near, a giant fruit, a door alone in a plain. */
export const surrealSubjects: readonly PaintingSubject[] = [
    'moon',
    'corridor',
    'stairs',
    'pool',
    'draped',
    'floatingRock',
    'hiddenFace',
    'giantFruit',
    'arcadedPiazza',
    'loneDoor',
    'dayNight',
    'cloudRoom',
    'chessPlain',
    'jungleFigure',
    'stripedHorse',
    'melons',
];

/** What a gallery hangs of the old masters: portraits, still lifes, storms, battles, a gold-ground saint. */
export const classicSubjects: readonly PaintingSubject[] = [
    ...paintingSubjects.filter((subject) => !surrealSubjects.includes(subject)),
    'vanitas',
    'seaStorm',
    'mythology',
    'courtGroup',
    'goldPanel',
    'pastoral',
    'battle',
    'blackFigures',
    'winterSkaters',
    'nightCity',
    'baroque',
    'panelScene',
];

/** What a gallery of recent work hangs: fields of colour, grids, targets, waves, facets, pours and dots. */
export const abstractSubjects: readonly PaintingSubject[] = abstractPaintingSubjects;

/**
 * A framed painting on the edge wall at `side`, `along` metres along it, its middle at eye height;
 * nothing where a doorway or anything standing against the wall is in the way. Returns whether it went up.
 * A painting hung `above` another leaves the floor in front of it alone, since the one below has claimed it.
 */
export const hangPainting = (
    context: ChunkContext,
    side: Side,
    along: number,
    options: {
        subject: PaintingSubject;
        width: number;
        frame?: PaintingFrame;
        /** Which of the subject's canvases; where it hangs decides when this is left out. */
        variant?: number;
        turned?: boolean;
        centre?: number;
        above?: boolean;
    },
): boolean => {
    if (!isSolidAt(context, side, along, options.width / 2 + 0.3)) return false;
    const [nx, , nz] = wallFaceNormal(side);
    const [x0, , z0] = wallFacePoint(side, along - options.width / 2 - 0.1, 0, 0);
    const [x1, , z1] = wallFacePoint(side, along + options.width / 2 + 0.1, 0, 0.5);
    const strip = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1) };
    if (!context.isClear(strip) || (!options.above && !context.placement.isFree(strip, { borderMargin: 0 })))
        return false;
    const height = options.width / paintingAspect[options.subject];
    const bottom = Math.max(0.5, (options.centre ?? 1.6) - height / 2);
    const frame = options.frame ?? defaultPaintingFrame(options.subject);
    const trim = paintingFrameTrim(frame, options.width);
    const covers: Vec2 = [along - options.width / 2 - trim, along + options.width / 2 + trim];
    if (!context.mountOnWall(side, covers, [bottom - trim, bottom + height + trim])) return false;
    if (!options.above) context.placement.reserve(strip);

    const [x, , z] = wallFacePoint(side, along, 0, options.turned ? 0.07 : 0.004);
    const turns = turnsToward(options.turned ? [-nx, -nz] : [nx, nz]);
    if (!options.turned) markPainting(context, [x, z], options.width / 2, options.subject, bottom > headHeight);
    context.withFrame({ position: [x, z], turns, elevation: 0 }, () => {
        drawPainting(context.mesh, options.subject, options.width, bottom, frame, options.variant);
    });
    return true;
};

/**
 * An altarpiece on the edge wall at `side`: a tall gold-ground panel in a gothic gilt frame and, either side
 * of it, two small scenes one above the other in plain gilt. Returns how many panels went up.
 */
export const hangAltarpiece = (
    context: ChunkContext,
    side: Side,
    along: number,
    options: { panelWidth?: number; centre?: number } = {},
): number => {
    const width = options.panelWidth ?? 0.55;
    const centre = options.centre ?? 1.75;
    const middle = width * 1.6;
    const [step, stack] = [middle / 2 + width / 2 + 0.22, width / paintingAspect.panelScene / 2 + 0.09];
    let hung = 0;
    if (hangPainting(context, side, along, { subject: 'goldPanel', width: middle, frame: 'gothic', centre })) hung++;
    for (const direction of [-1, 1])
        for (const row of [-1, 1])
            if (
                hangPainting(context, side, along + direction * step, {
                    subject: 'panelScene',
                    width,
                    frame: 'gold',
                    centre: centre + row * stack,
                    above: row > 0,
                })
            )
                hung++;
    return hung;
};

/**
 * Paintings along the solid edge walls: a few, spaced out, each a different subject now and then;
 * now and then one turned to face the wall. Returns how many went up.
 */
export const hangPaintings = (
    context: ChunkContext,
    random: SeededRandom,
    options: {
        count: number;
        frame?: PaintingFrame;
        width?: Vec2;
        centre?: number;
        turnedOdds?: number;
        subjects?: readonly PaintingSubject[];
    } = { count: 2 },
): number => {
    const walls = sides.filter((side) => context.edgeKind(side) !== 'open');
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
                subject: random.pick(options.subjects ?? paintingSubjects),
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
