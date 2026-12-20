import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addBacklitCeiling, type BacklitGlass } from '../../construction/elements/backlit';
import { polar } from '../../construction/elements/organic';
import { addDome, addRoundRoom, openCeilingOverCircle, type RoundRoomGap } from '../../construction/elements/rotunda';
import { addColumn } from '../../construction/elements/structure';
import { addBarrelVault, addVaultRib } from '../../construction/elements/vaults';
import {
    addCurvedBarrier,
    addGalleryBench,
    addGallerySpot,
    addGuardChair,
    addPilaster,
    addStanchionRope,
    addVitrine,
    addWallLabel,
} from '../../construction/props/galleryProps';
import { addStatue, drawPainting } from '../../construction/props/sculptureProps';
import { buildInteriorWall } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { paintingAspect } from '../../materials/textures/paintingTexture';
import type { SeededRandom } from '../../shared/random';
import { rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { classicSubjects, hangPainting, hangPaintings } from '../artworks';
import { facingAlong } from '../seating';
import type { Archetype } from './archetype';
import { addCornice, dressFloor, dressWalls, hangOnCurve, vastSubjects } from './galleryKit';
import { fullRect, scatter } from './grandKit';
import { type AxisFrame, axisFrame, claimFreeSpot, footprintOf, isSolidAt, preferredAxis } from './recipes';

/** How a hall under a barrel vault is done out: what it is floored, walled, roofed and hung with. */
type VaultedStyle = {
    floors: readonly MaterialKey[];
    walls: readonly MaterialKey[];
    vault: MaterialKey;
    rib: MaterialKey;
    pilaster: MaterialKey;
    capital: MaterialKey;
    frames: readonly MaterialKey[];
    /** Half the width of the skylight down the crown. */
    slot: number;
    glass: BacklitGlass;
    /** Metres between the ribs that divide the vault into bays; pilasters stand under every other one when it is 2. */
    ribSpacing: number;
    cases: boolean;
    /** Whether canvases hang in one row at eye level, a rope before each, and a statue stands on the axis. */
    singleRow: boolean;
    dado?: { material: MaterialKey; height: number };
    /** The widest a canvas may hang in a bay, in metres. */
    widest: number;
};

const springing = 4.2;

/** A canvas in each bay of the wall at `side`, a smaller one over it now and then, and a label beside the lower. */
const hangBays = (
    context: ChunkContext,
    random: SeededRandom,
    side: Side,
    bays: readonly number[],
    style: VaultedStyle,
): void => {
    for (const along of bays) {
        const subject = random.pick(classicSubjects);
        const width = Math.min(style.widest, random.range(1.6, style.widest + 0.4));
        const frame = random.pick(style.frames);
        const height = width / paintingAspect[subject];
        const bottom = style.singleRow ? Math.max(0.8, 2 - height / 2) : random.range(0.7, 1.1);
        const top = bottom + height + width * 0.12;
        if (!hangPainting(context, side, along, { subject, width, frame, centre: bottom + height / 2 })) continue;

        addWallLabel(context, side, along + width / 2 + 0.34, 1.1);
        if (style.singleRow) {
            const [ax, , az] = wallFacePoint(side, along - width / 2 + 0.3, 0, 1);
            const [bx, , bz] = wallFacePoint(side, along + width / 2 - 0.3, 0, 1);
            const strip = rectOf(
                Math.min(ax, bx) - 0.2,
                Math.min(az, bz) - 0.2,
                Math.max(ax, bx) + 0.2,
                Math.max(az, bz) + 0.2,
            );
            if (context.placement.claim(strip)) addStanchionRope(context, [ax, az], [bx, bz]);
        }
        if (style.singleRow || !random.chance(0.6) || top + 1.2 > springing - 0.2) continue;

        const upper = random.pick(classicSubjects);
        const smaller = Math.min(width * 0.7, 1.6);
        hangPainting(context, side, along, {
            subject: upper,
            width: smaller,
            frame,
            centre: top + 0.35 + smaller / paintingAspect[upper] / 2,
            above: true,
        });
    }
};

/** The skylight down a vault's crown: a well of plaster either side of a glass of daylight. */
const addSpineSkylight = (context: ChunkContext, frame: AxisFrame, style: VaultedStyle, strength: number): void => {
    const { size } = context;
    const middle = size / 2;
    const ceiling = context.ceilingHeight;
    const crownEdge = springing + Math.sqrt(middle * middle - style.slot * style.slot);
    for (const sign of [-1, 1]) {
        const wall = frame.rect([0, size], [middle + sign * style.slot - 0.06, middle + sign * style.slot + 0.06]);
        context.mesh.box('galleryWhite', [wall.x0, crownEdge - 0.1, wall.z0], [wall.x1, ceiling, wall.z1]);
    }
    addBacklitCeiling(context, frame.rect([0, size], [middle - style.slot, middle + style.slot]), ceiling, {
        glass: style.glass,
        frame: 'galleryWhite',
        strength,
    });
};

/**
 * A long hall under a barrel vault: ribs across it, over pilasters, divide it into bays, a canvas hangs in
 * every bay of both walls, and a skylight runs the length of the crown. Its length runs the way the chunk
 * opens, so it carries on into the next chunk when that is a hall too.
 */
const vaultedHall =
    (style: VaultedStyle) =>
    (context: ChunkContext): void => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const radius = size / 2;
        context.raiseCeiling(springing + radius + 0.9);
        dressFloor(context, random.pick(style.floors));
        dressWalls(context, random.pick(style.walls), springing + 1.2, style.dado);
        for (const side of frame.acrossSides) addCornice(context, side, springing, style.capital);
        for (let along = style.ribSpacing; along < size - 0.5; along += style.ribSpacing)
            addVaultRib(context, frame.axis, {
                springHeight: springing,
                radius,
                along,
                width: 0.46,
                drop: 0.2,
                material: style.rib,
                centre: radius,
                slot: style.slot,
            });
        addSpineSkylight(context, frame, style, 2.4);
        const bays = [2, 6, 10, 14].map((along) => (along * size) / 16);
        for (const side of frame.acrossSides) {
            for (const along of [4, 8, 12].map((cut) => (cut * size) / 16))
                if (isSolidAt(context, side, along, 0.5))
                    addPilaster(context, side, along, {
                        height: springing,
                        material: style.pilaster,
                        capital: style.capital,
                    });
            hangBays(context, random, side, bays, style);
        }
        for (const side of random.shuffle([frame.startSide, frame.endSide]))
            if (
                hangPainting(context, side, size / 2, {
                    subject: random.pick(vastSubjects),
                    width: 5.2,
                    frame: random.pick(style.frames),
                    centre: 2.6,
                })
            )
                break;
        // The vault cuts the ceiling open, so it goes up after the paintings, which want a clear wall.
        addBarrelVault(context, fullRect(context), frame.axis, {
            springHeight: springing,
            material: style.vault,
            slot: style.slot,
        });
        const middle = size / 2;
        if (style.singleRow) {
            const at = frame.point(middle, middle);
            if (context.placement.claim(rectAround(at, 1.4)))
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
            for (const along of [middle - 4, middle + 4]) {
                const bench = { position: frame.point(along, middle), turns: frame.facingAcross(1) };
                if (context.placement.claim(footprintOf(bench, [2.4, 0.8]))) addGalleryBench(context, bench, 2.4);
            }
            return;
        }
        for (const along of [3.2, 7.2, 11.2]) {
            const placement: PropPlacement = {
                position: frame.point(along + 0.8, middle),
                turns: frame.facingAcross(1),
            };
            if (style.cases) {
                if (context.placement.claim(footprintOf(placement, [1.4, 0.9]))) addVitrine(context, placement, 1.3);
            } else if (context.placement.claim(footprintOf(placement, [2.4, 0.8])))
                addGalleryBench(context, placement, 2.4);
        }
    };

/**
 * A long hall under a barrel vault with a skylight down its crown: ribs over fluted pilasters divide it into
 * bays, a big canvas hangs in each bay of both walls, a vast one fills the end, and benches stand down the
 * middle on a floor of boards, chequered marble or black and white stone.
 */
const longGallery: Archetype = {
    zone: 'gallery',
    label: 'Long gallery',
    weight: 3,
    takesStairs: false,
    build: vaultedHall({
        floors: ['galleryGranite', 'galleryGranite', 'grandBlackMarbleFloor', 'marbleChecker'],
        walls: ['galleryBlue', 'galleryBlue', 'galleryLilac', 'galleryGreen'],
        vault: 'galleryCeiling',
        rib: 'galleryWhite',
        pilaster: 'limestone',
        capital: 'limestone',
        frames: ['gold'],
        slot: 2.2,
        glass: 'backlitLaylight',
        ribSpacing: 2,
        cases: false,
        singleRow: true,
        dado: { material: 'limestone', height: 0.95 },
        widest: 2.8,
    }),
};

/**
 * A gilded gallery: a vault painted sky-blue and ribbed in gold every two metres, walls in silk, pilasters
 * of marble capped in gold, glass cases of treasure down the middle and a narrow warm skylight along the crown.
 */
const gildedGallery: Archetype = {
    zone: 'gallery',
    label: 'Gilded gallery',
    weight: 1.6,
    takesStairs: false,
    build: vaultedHall({
        floors: ['grandParquet', 'marbleChecker', 'grandBlackMarbleFloor'],
        walls: ['grandBlueDamask', 'damask', 'grandSilkRose', 'gallerySalonRed'],
        vault: 'grandCeilingBlue',
        rib: 'gold',
        pilaster: 'marbleWhite',
        capital: 'gold',
        frames: ['gold'],
        slot: 1.1,
        glass: 'backlitPanesWarm',
        ribSpacing: 2,
        cases: true,
        singleRow: false,
        widest: 2.4,
    }),
};

/** Whether `angle` round a round room lies clear of every one of its `gaps`, to within `margin` radians. */
const clearOfGaps = (gaps: readonly RoundRoomGap[], angle: number, margin: number): boolean =>
    !gaps.some((gap) => {
        const middle = (gap.from + gap.to) / 2;
        const offset = Math.atan2(Math.sin(angle - middle), Math.cos(angle - middle));
        return Math.abs(offset) <= (gap.to - gap.from) / 2 + margin;
    });

/**
 * A round hall under a dome with an oculus open to the sky: a ring of marble columns, statues on plinths
 * between them, a canvas on the wall in each sector the doors leave, and a colossal figure on a round plinth in the middle with
 * benches turned towards it.
 */
const rotunda: Archetype = {
    zone: 'gallery',
    label: 'Rotunda',
    weight: 2,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([9, 10]));
        const ceiling = context.ceilingHeight;
        const centre: Vec2 = [size / 2, size / 2];
        const radius = 7.6;
        dressFloor(context, random.pick(['marbleChecker', 'grandBlackMarbleFloor', 'marbleWhite', 'grandParquetPale']));
        const gaps = addRoundRoom(context, {
            radius,
            height: ceiling,
            inner: random.pick(['galleryWhite', 'palaceWall', 'galleryBlue', 'galleryOchre', 'grandStripe']),
            wainscot: { material: 'marbleWhite', height: 1.1 },
        });
        const rise = random.range(3.6, 4.6);
        const oculus = random.range(1.2, 1.8);
        const collarTop = ceiling + rise + 1.2;
        openCeilingOverCircle(context, radius + 0.2, ceiling);
        addDome(context, centre, radius - 0.2, [ceiling, rise], {
            oculus,
            collarTop,
            rings: 10,
            material: 'galleryWhite',
        });
        context.mesh.disc('sky', centre, [0, oculus], collarTop, 'down');
        context.addDaylight(rectAround(centre, 2.4), collarTop - 1);
        context.addDaylight(rectAround(centre, 6), ceiling - 1);
        context.mesh.torus('marbleWhite', [centre[0], ceiling - 0.3, centre[1]], radius - 0.45, 0.22, { axis: 'y' });
        const wall = radius - 0.2;
        const sectors = 12;
        const offset = random.range(0, Math.PI * 2);
        const sectorAngle = (sector: number) => offset + (sector / sectors) * Math.PI * 2;
        for (let sector = 0; sector < sectors; sector++) {
            const width = random.range(1.8, 2.4);
            const angle = sectorAngle(sector + 0.5);
            if (!clearOfGaps(gaps, angle, width / 2 / wall + 0.06)) continue;

            hangOnCurve(context, centre, wall, angle, {
                subject: random.pick(classicSubjects),
                width,
                frame: random.pick(['gold', 'gold', 'galleryDarkOak'] as const),
                bottom: random.range(0.9, 1.4),
            });
        }
        for (let sector = 0; sector < sectors; sector++) {
            const angle = sectorAngle(sector);
            if (!clearOfGaps(gaps, angle, 0.12)) continue;

            const facing = facingAlong([-Math.cos(angle), -Math.sin(angle)]);
            const column = polar(centre, angle, 5.5);
            const position = polar(centre, angle, 6.5);
            if (sector % 2 === 1) {
                if (context.placement.claim(rectAround(column, 0.8)))
                    addColumn(context, column, { style: 'round', radius: 0.32, material: 'marbleWhite' });
            } else if (context.placement.claim(rectAround(position, 0.8)))
                addStatue(
                    context,
                    { position, ...facing },
                    {
                        pose: random.pick(['standing', 'standing', 'mourning', 'reaching', 'armsOpen'] as const),
                        material: random.pick(['marbleStatuary', 'marbleStatuary', 'bronze', 'alabaster'] as const),
                        plinth: 'marbleWhite',
                        plinthHeight: random.range(0.7, 1.2),
                        scale: random.range(1, 1.25),
                    },
                );
        }
        if (context.placement.claim(rectAround(centre, 1.6)))
            addStatue(
                context,
                { position: centre, turns: 0 },
                {
                    pose: random.pick(['armsOpen', 'reaching', 'standing'] as const),
                    material: random.pick(['marbleStatuary', 'bronze'] as const),
                    plinth: 'marbleWhite',
                    plinthStyle: 'round',
                    plinthHeight: 1.4,
                    scale: 2,
                },
            );
        for (let seat = 0; seat < 4; seat++) {
            const angle = offset + (seat / 4) * Math.PI * 2 + Math.PI / 4;
            const position = polar(centre, angle, 3.6);
            const placement = { position, ...facingAlong([Math.cos(angle), Math.sin(angle)]) };
            if (context.placement.claim(rectAround(position, 1.3))) addGalleryBench(context, placement, 2.2);
        }
    },
};

/**
 * The room of the one famous small picture: a portrait no bigger than a window-pane behind glass, on a dark
 * panel in a freestanding wall, a curved brass barrier before it and rope queues snaking back across the
 * floor towards it. The ropes are empty and nobody is there. Its other face holds a vast dark canvas.
 */
const smallMasterpiece: Archetype = {
    zone: 'gallery',
    label: 'Room of the small picture',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(7);
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        addBacklitCeiling(context, rectOf(1.4, 1.4, size - 1.4, size - 1.4), context.ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'galleryWhite',
            strength: 1,
        });
        dressFloor(context, random.pick(['grandParquet', 'grandParquetPale', 'galleryOak']));
        dressWalls(context, random.pick(['galleryBlue', 'galleryCharcoal', 'galleryOxblood', 'galleryGreen']));
        const half = 3.2;
        if (
            !context.placement.claim(frame.rect([middle - half, middle + half], [middle - 0.3, middle + 0.3]), {
                borderMargin: 0,
            })
        )
            return;

        buildInteriorWall(context, frame.point(middle - half, middle), frame.point(middle + half, middle), {
            thickness: 0.5,
            height: 4.2,
        });
        const front = random.pick([-1, 1] as const);
        const back = -front as 1 | -1;
        const face = (sign: 1 | -1): Vec2 => frame.point(middle, middle + sign * 0.254);
        context.withFrame({ position: face(front), turns: frame.facingAcross(front) }, () => {
            const { mesh } = context;
            mesh.quad(
                'galleryCharcoal',
                [
                    [-1.3, 0.2, 0.004],
                    [1.3, 0.2, 0.004],
                    [1.3, 3.1, 0.004],
                    [-1.3, 3.1, 0.004],
                ],
                [0, 0, 1],
                [
                    [0, 0],
                    [1, 0],
                    [1, 1],
                    [0, 1],
                ],
            );
            drawPainting(mesh, 'portrait', 0.56, 1.2, 'galleryDarkOak');
            mesh.box('glass', [-0.4, 1.1, 0.075], [0.4, 2.05, 0.09], ['bottom']);
            mesh.box('brass', [-0.42, 1.08, 0.07], [0.42, 1.1, 0.1]);
            mesh.box('brass', [-0.42, 2.05, 0.07], [0.42, 2.07, 0.1]);
        });
        context.addSight(face(front), 1);
        context.withFrame({ position: face(back), turns: frame.facingAcross(back) }, () => {
            const subject = random.pick(vastSubjects);
            const width = 5;
            drawPainting(context.mesh, subject, width, 1.1, 'gold');
        });
        const [fx, fz] = frame.point(0, front);
        const [ox, oz] = frame.point(0, 0);
        const towards = Math.atan2(fz - oz, fx - ox);
        const focus = frame.point(middle, middle + front * 0.3);
        addCurvedBarrier(context, focus, 2.1, [towards - 0.85, towards + 0.85]);
        for (let row = 0; row < 3; row++) {
            const across = middle + front * (3.1 + row * 0.95);
            const [from, to] = row % 2 === 0 ? [middle - 2.6, middle + 1.8] : [middle - 1.8, middle + 2.6];
            if (context.placement.claim(frame.rect([from - 0.3, to + 0.3], [across - 0.3, across + 0.3])))
                addStanchionRope(context, frame.point(from, across), frame.point(to, across));
        }
        hangPaintings(context, random, {
            count: random.integer(3, 5),
            frame: 'gold',
            width: [0.8, 1.6],
            subjects: classicSubjects,
        });
        const chair = frame.point(middle + 4.6, middle + back * 3.6);
        if (context.placement.claim(rectAround(chair, 0.6)))
            addGuardChair(context, { position: chair, turns: frame.facingAcross(front) });
    },
};

/**
 * A room of dark paintings: oxblood or bottle-green walls, black boards, a ceiling nobody lights and a spot over every
 * canvas, so the gilt frames glow in the gloom and the pictures themselves hardly show. A bench or two, and in the
 * middle a black marble figure.
 */
const darkRoom: Archetype = {
    zone: 'gallery',
    label: 'Room of dark paintings',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([6.5, 7.5]));
        dressFloor(context, random.pick(['grandEbony', 'galleryDarkOak']));
        context.mesh.level('galleryCharcoal', fullRect(context), context.ceilingHeight - 0.01, 'down');
        dressWalls(context, random.pick(['galleryOxblood', 'galleryGreen', 'galleryCharcoal', 'galleryBlack']));
        const walls = random.shuffle(sides.filter((side) => context.info.edges[side].shape.kind !== 'open'));
        let hung = 0;
        for (let attempt = 0; attempt < 40 && hung < 11; attempt++) {
            const side = random.pick(walls);
            const subject = random.pick(classicSubjects);
            const width = random.range(0.9, 2.2);
            const along = random.range(1.8 + width / 2, size - 1.8 - width / 2);
            const height = width / paintingAspect[subject];
            if (
                !hangPainting(context, side, along, {
                    subject,
                    width,
                    frame: 'gold',
                    centre: 1.5 + Math.min(0.4, height * 0.1),
                })
            )
                continue;

            hung++;
            const [x, , z] = wallFacePoint(side, along, 0, 1.3);
            addGallerySpot(context, [x, z], context.ceilingHeight, 14);
        }
        const spot = claimFreeSpot(context, random, [0.6, 0.6], { clearance: 1.2 });
        if (spot) {
            addStatue(
                context,
                { position: spot, turns: random.pick([0, 1, 2, 3] as const) },
                {
                    pose: random.pick(['mourning', 'coveringEyes', 'standing'] as const),
                    material: 'marbleBlack',
                    plinth: 'basalt',
                    plinthHeight: 0.9,
                    scale: 1.1,
                },
            );
            addGallerySpot(context, spot, context.ceilingHeight, 18);
        }
        scatter(context, 2, [1.1, 0.4], (placement) => addGalleryBench(context, placement, 2.2), 0.8);
    },
};

export const galleryHallArchetypes = {
    longGallery,
    gildedGallery,
    rotunda,
    smallMasterpiece,
    darkRoom,
} satisfies Record<string, Archetype>;
