import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { addBacklitCeiling, type BacklitGlass } from '../../construction/elements/backlit';
import {
    addBarrelVault,
    addDropCeiling,
    addVaultCoffers,
    addVaultLunettes,
    addVaultRib,
    type VaultSurface,
} from '../../construction/elements/vaults';
import { addGalleryBench, addPilaster, addStanchionRope, addVitrine } from '../../construction/props/galleryProps';
import { addStatue, drawPainting } from '../../construction/props/sculptureProps';
import { buildInteriorWall } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { paintingAspect } from '../../materials/textures/paintingTexture';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import { classicSubjects, hangPainting, paintingToneOf } from '../artworks';
import type { Archetype } from './archetype';
import { dressFloor, dressWalls, vastSubjects } from './galleryKit';
import { type AxisFrame, axisFrame, footprintOf, preferredAxis } from './recipes';

/** How a hall under a barrel vault is done out: what it is floored, walled, roofed and hung with. */
type VaultedStyle = {
    floors: readonly MaterialKey[];
    walls: readonly MaterialKey[];
    vault: MaterialKey;
    coffers: MaterialKey;
    rib: MaterialKey;
    pilaster: MaterialKey;
    capital: MaterialKey;
    frames: readonly MaterialKey[];
    glass: BacklitGlass;
    /** Whether glass cases stand down the middle, or a statue on the axis between benches. */
    cases: boolean;
    /** A band of stone round the foot of the walls, with grilles in it. */
    dado?: { material: MaterialKey; height: number };
};

const springing = 4.2;
/** Where the inset walls stand, from the edge of the chunk: the hall is the chunk's width less twice this. */
const inset = 2;
const faceOffset = 0.2;

/** The walls' faces in the hall: the across coordinate each looks from, and which way it faces. */
const faces = (size: number) => [
    { across: inset + faceOffset, sign: 1 as const },
    { across: size - inset - faceOffset, sign: -1 as const },
];

/** The doorway through an inset wall: where the edge's opening lies on that side, else the middle. */
const doorwayOf = (context: ChunkContext, frame: AxisFrame, index: 0 | 1): Vec2 => {
    const span = openSpanOf(context.info.edges[frame.acrossSides[index]].shape);
    const middle = span ? Math.min(context.size - 1.6, Math.max(1.6, (span[0] + span[1]) / 2)) : context.size / 2;
    return [middle - 1.2, middle + 1.2];
};

/** Builds the two long walls, a doorway in each, and the lowered strips behind them. */
const buildInsetWalls = (context: ChunkContext, frame: AxisFrame, style: VaultedStyle, wall: MaterialKey): Vec2[] => {
    const { size } = context;
    const doorways: Vec2[] = [];
    for (const index of [0, 1] as const) {
        const across = index === 0 ? inset : size - inset;
        const doorway = doorwayOf(context, frame, index);
        doorways.push(doorway);
        context.placement.reserve(frame.rect([0, size], [across - 0.25, across + 0.25]));
        buildInteriorWall(context, frame.point(0, across), frame.point(size, across), {
            thickness: faceOffset * 2,
            height: springing,
            openings: [{ start: doorway[0], end: doorway[1], height: 3.4 }],
            finish: { lower: style.dado?.material ?? wall, upper: wall, wainscotHeight: style.dado?.height ?? 0 },
        });
        addDropCeiling(
            context,
            index === 0 ? frame.rect([0, size], [0, inset]) : frame.rect([0, size], [size - inset, size]),
            springing + 0.2,
        );
    }
    return doorways;
};

/** The canvases in a row at eye level on both inset walls, a rope before each, between pilaster pairs under the ribs. */
const hangRow = (
    context: ChunkContext,
    frame: AxisFrame,
    random: SeededRandom,
    style: VaultedStyle,
    doorways: readonly Vec2[],
): void => {
    const { size } = context;
    for (const [index, { across, sign }] of faces(size).entries()) {
        const doorway = doorways[index];
        const clearOfDoor = (from: number, to: number) => to < doorway[0] - 0.3 || from > doorway[1] + 0.3;
        for (const rib of [4, 8, 12].map((cut) => (cut * size) / 16))
            for (const shift of [-0.35, 0.35])
                if (clearOfDoor(rib + shift - 0.3, rib + shift + 0.3))
                    addPilaster(
                        context,
                        { position: frame.point(rib + shift, across), turns: frame.facingAcross(sign) },
                        {
                            height: springing,
                            width: 0.46,
                            material: style.pilaster,
                            capital: style.capital,
                        },
                    );
        for (const along of [2, 6, 10, 14].map((centre) => (centre * size) / 16)) {
            const subject = random.pick(classicSubjects);
            const width = random.range(1.8, 2.7);
            if (!clearOfDoor(along - width / 2 - 0.2, along + width / 2 + 0.2)) continue;

            const height = width / paintingAspect[subject];
            const position = frame.point(along, across + sign * 0.004);
            context.withFrame({ position, turns: frame.facingAcross(sign) }, () =>
                drawPainting(context.mesh, subject, width, Math.max(0.8, 1.95 - height / 2), random.pick(style.frames)),
            );
            context.addSight(position, width / 2, paintingToneOf(subject));
            const rope = (at: number): Vec2 => frame.point(at, across + sign * 1.1);
            const strip = frame.rect(
                [along - width / 2, along + width / 2],
                [across + sign * 1.1 - 0.25, across + sign * 1.1 + 0.25],
            );
            if (context.placement.claim(strip))
                addStanchionRope(context, rope(along - width / 2 + 0.3), rope(along + width / 2 - 0.3));
        }
    }
};

/**
 * The vault over the hall between the inset walls: ribs over the pilaster pairs, coffers between them, lunettes
 * over each bay and a rectangular skylight in the crown of each.
 */
const roofHall = (context: ChunkContext, frame: AxisFrame, style: VaultedStyle): void => {
    const { size } = context;
    const radius = size / 2 - inset;
    const surface: VaultSurface = { springHeight: springing, radius, centre: size / 2 };
    const skylights: Vec2[] = [2, 6, 10, 14].map((centre) => [(centre * size) / 16 - 1.3, (centre * size) / 16 + 1.3]);
    const slot = 0.9;
    const edges = [0, ...skylights.flat(), size];
    for (let piece = 0; piece < edges.length - 1; piece++) {
        if (edges[piece + 1] - edges[piece] < 0.05) continue;

        const opens = piece % 2 === 1;
        addBarrelVault(context, frame.rect([edges[piece], edges[piece + 1]], [inset, size - inset]), frame.axis, {
            springHeight: springing,
            material: style.vault,
            slot: opens ? slot : undefined,
        });
        if (!opens) continue;

        const crown = springing + Math.sqrt(radius * radius - slot * slot) - 0.1;
        addSkylightWell(context, frame, [edges[piece], edges[piece + 1]], slot, crown);
    }
    for (let along = 4; along < size - 0.5; along += 4)
        addVaultRib(context, frame.axis, { ...surface, along, width: 0.5, drop: 0.2, material: style.rib, slot });
    addVaultLunettes(context, frame.axis, surface, {
        centres: [2, 6, 10, 14].map((centre) => (centre * size) / 16),
        halfWidth: 1.1,
        material: style.glass,
    });
    context.withDetail('coffers', () =>
        addVaultCoffers(context, frame.axis, surface, { along: [0, size], material: style.coffers, skylights }),
    );
};

/** The four sides of a skylight's well, from the crown of the vault up to the ceiling, and its glass. */
export const addSkylightWell = (
    context: ChunkContext,
    frame: AxisFrame,
    along: Vec2,
    slot: number,
    crown: number,
): void => {
    const { size } = context;
    const ceiling = context.ceilingHeight;
    const middle = size / 2;
    const sides: Array<[Vec2, Vec2]> = [
        [
            [along[0], middle - slot - 0.06],
            [along[1], middle - slot + 0.06],
        ],
        [
            [along[0], middle + slot - 0.06],
            [along[1], middle + slot + 0.06],
        ],
        [
            [along[0] - 0.06, middle - slot],
            [along[0] + 0.06, middle + slot],
        ],
        [
            [along[1] - 0.06, middle - slot],
            [along[1] + 0.06, middle + slot],
        ],
    ];
    for (const [from, to] of sides) {
        const wall = frame.rect([from[0], to[0]], [from[1], to[1]]);
        context.mesh.box('galleryWhite', [wall.x0, crown, wall.z0], [wall.x1, ceiling, wall.z1]);
    }
    addBacklitCeiling(context, frame.rect(along, [middle - slot, middle + slot]), ceiling, {
        glass: 'backlitLaylight',
        frame: 'galleryWhite',
        strength: 5,
    });
};

/**
 * A long hall under a coffered barrel vault with a skylight over every bay and a lunette beside each. Two
 * solid walls run its length inside the chunk's sides, one doorway in each where the chunk opens, so a continuous
 * hang of canvases carries on into the next chunk when that is a hall too. Ribs over pilaster pairs divide
 * it into bays, and the hall runs the way the chunk opens.
 */
const vaultedHall =
    (style: VaultedStyle) =>
    (context: ChunkContext): void => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        context.raiseCeiling(springing + size / 2 - inset + 0.9);
        const wall = random.pick(style.walls);
        dressFloor(context, random.pick(style.floors));
        dressWalls(context, wall, springing + 0.2);
        const doorways = buildInsetWalls(context, frame, style, wall);
        hangRow(context, frame, random, style, doorways);
        for (const side of random.shuffle([frame.startSide, frame.endSide]))
            if (
                hangPainting(context, side, size / 2, {
                    subject: random.pick(vastSubjects),
                    width: 5,
                    frame: 'gold',
                    centre: 2.6,
                })
            )
                break;
        roofHall(context, frame, style);
        furnishAxis(context, frame, random, style);
    };

/** The middle of the hall: a statue on a plinth on the axis between benches, or glass cases in a row. */
const furnishAxis = (context: ChunkContext, frame: AxisFrame, random: SeededRandom, style: VaultedStyle): void => {
    const middle = context.size / 2;
    if (style.cases) {
        for (const along of [3.2, 7.2, 11.2]) {
            const placement: PropPlacement = {
                position: frame.point(along + 0.8, middle),
                turns: frame.facingAcross(1),
            };
            if (context.placement.claim(footprintOf(placement, [1.4, 0.9]))) addVitrine(context, placement, 1.3);
        }
        return;
    }
    const at = frame.point(middle, middle);
    if (context.placement.claim({ x0: at[0] - 1.4, z0: at[1] - 1.4, x1: at[0] + 1.4, z1: at[1] + 1.4 }))
        addStatue(
            context,
            { position: at, turns: frame.facingAlong(1) },
            {
                pose: random.pick(['standing', 'reaching', 'armsOpen'] as const),
                material: random.pick(['bronze', 'marbleStatuary'] as const),
                plinth: 'marbleBlack',
                plinthHeight: 1.1,
                scale: 1.3,
            },
        );
    for (const along of [middle - 4.2, middle + 4.2]) {
        const bench = { position: frame.point(along, middle), turns: frame.facingAcross(1) };
        if (context.placement.claim(footprintOf(bench, [2.4, 0.8]))) addGalleryBench(context, bench, 2.4);
    }
};

/**
 * A long gallery: slate-blue walls over a stone dado with grilles, big gilt canvases evenly spaced at eye level
 * with a rope before each, a coffered barrel vault with lunettes and skylights, and a statue on the axis.
 * The vista carries through to the next hall.
 */
const longGallery: Archetype = {
    zone: 'gallery',
    label: 'Long gallery',
    weight: 3.2,
    takesStairs: false,
    build: vaultedHall({
        floors: ['galleryGranite', 'galleryGranite', 'galleryGranite', 'galleryGranite', 'marbleChecker'],
        walls: ['galleryBlue', 'galleryBlue', 'galleryBlue', 'galleryLilac', 'galleryGreen'],
        vault: 'galleryWhite',
        coffers: 'galleryWhite',
        rib: 'galleryWhite',
        pilaster: 'limestone',
        capital: 'limestone',
        frames: ['gold'],
        glass: 'backlitLaylight',
        cases: false,
        dado: { material: 'limestone', height: 0.95 },
    }),
};

/**
 * A gilded gallery: lilac or silk walls, a sky-blue vault coffered and ribbed in gold with a lunette over each
 * bay, and glass cases of bronzes and treasure down the middle.
 */
const gildedGallery: Archetype = {
    zone: 'gallery',
    label: 'Gilded gallery',
    weight: 1.6,
    takesStairs: false,
    build: vaultedHall({
        floors: ['grandParquet', 'grandBlackMarbleFloor', 'galleryGranite'],
        walls: ['galleryLilac', 'grandBlueDamask', 'damask', 'grandSilkRose', 'gallerySalonRed'],
        vault: 'grandCeilingBlue',
        coffers: 'gold',
        rib: 'gold',
        pilaster: 'marbleWhite',
        capital: 'gold',
        frames: ['gold'],
        glass: 'backlitPanesWarm',
        cases: true,
        dado: { material: 'marbleWhite', height: 0.9 },
    }),
};

export const galleryVaultArchetypes = { longGallery, gildedGallery } satisfies Record<string, Archetype>;
