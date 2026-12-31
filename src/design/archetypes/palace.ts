import type { ChunkContext } from '../../construction/ChunkContext';
import { edgeLength } from '../../construction/edgeFrame';
import { addBacklitWindow } from '../../construction/elements/backlit';
import { addCurtain } from '../../construction/elements/surreal';
import {
    addArcade,
    addBarrelVault,
    addDropCeiling,
    addVaultCoffers,
    addVaultRib,
    type VaultSurface,
} from '../../construction/elements/vaults';
import {
    buildFloorPlan,
    corridorLightPoints,
    layFloorPlan,
    openRooms,
    type PlanRoom,
    type PlanStyle,
    roomCentre,
} from '../../construction/floorPlan';
import { throwStar } from '../../construction/props/candelabraProps';
import {
    addArmchair,
    addBanquette,
    addChandelier,
    addFlushLight,
    addGiltChair,
    addLampTable,
} from '../../construction/props/grandProps';
import { addBookcase, addGramophone, addStandingMirror, addUprightPiano } from '../../construction/props/homeProps';
import { addGiltCasing } from '../../construction/props/palaceHallProps';
import { buildInteriorWall } from '../../construction/walls';
import { paintingMaterials } from '../../materials/catalog/artMaterials';
import { paintingAspect } from '../../materials/textures/paintingTexture';
import { onAxis } from '../../shared/geometry';
import { rectAround, rectCenter } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { oppositeSide, type Side } from '../../types/world';
import { paintingSubjects } from '../artworks';
import { furnishAgainstWall } from '../furnishings';
import type { Archetype } from './archetype';
import { dressFloor, dressWalls } from './galleryKit';
import { buildArcadedWall, type InsetHall } from './grandKit';
import { palaceHallArchetypes } from './palaceHalls';
import { palaceRoomArchetypes } from './palaceRooms';
import { grandStair } from './palaceStair';
import {
    addCeilingGlobe,
    addRoomWallPanel,
    alongRoomWall,
    backWallOf,
    freeInRoom,
    halfMetres,
    lowerRoomCeiling,
    placeHall,
    roomShape,
    roomSides,
} from './planRecipes';
import {
    type AxisFrame,
    askew,
    axisFrame,
    claimAgainstRoomWall,
    claimFreeSpot,
    clearOfEdgeDoors,
    fixtureState,
    nudged,
    preferredAxis,
    randomTurns,
    turnedAround,
    twinsIn,
} from './recipes';

const mirrorHall: InsetHall = { inset: 2.5, springing: 5.2 };
/** The bays of the arcades: the same number of mirrored arches as of windows, each facing each. */
const mirrorBays = 7;
const archSpring = 3.9;

/** The window side: an arcade open on a recess of the same depth as the wall, daylight in every bay. */
const buildWindowWall = (context: ChunkContext, frame: AxisFrame, index: 0 | 1): void => {
    const { size } = context;
    const across = index === 0 ? mirrorHall.inset : size - mirrorHall.inset;
    context.placement.reserve(frame.rect([0, size], [across - 0.2, across + 0.2]));
    addArcade(context, frame.point(0, across), frame.point(size, across), {
        bays: mirrorBays,
        springHeight: archSpring,
        top: mirrorHall.springing,
        thickness: 0.5,
        pierWidth: 0.6,
        material: 'marbleWhite',
    });
    addDropCeiling(
        context,
        index === 0
            ? frame.rect([0, size], [0, mirrorHall.inset])
            : frame.rect([0, size], [size - mirrorHall.inset, size]),
        mirrorHall.springing + 0.2,
    );
    const bay = size / mirrorBays;
    const side = frame.acrossSides[index];
    for (let window = 0; window < mirrorBays; window++)
        addBacklitWindow(context, side, [window * bay + 0.45, (window + 1) * bay - 0.45], [0.3, archSpring + 0.8], {
            glass: 'backlitPanesWarm',
            frame: 'gold',
            strength: 1.2,
        });
};

/** A vaulted hall: ribs over the piers, a painted vault coffered in gilt, a rib's width of gold at each. */
const roofMirrorHall = (context: ChunkContext, frame: AxisFrame): void => {
    const { size } = context;
    const radius = size / 2 - mirrorHall.inset;
    const surface: VaultSurface = { springHeight: mirrorHall.springing, radius, centre: size / 2 };
    addBarrelVault(context, frame.rect([0, size], [mirrorHall.inset, size - mirrorHall.inset]), frame.axis, {
        springHeight: mirrorHall.springing,
        material: 'grandCeilingBlue',
    });
    for (let pier = 1; pier < mirrorBays; pier++)
        addVaultRib(context, frame.axis, {
            ...surface,
            along: (pier * size) / mirrorBays,
            width: 0.5,
            drop: 0.2,
            material: 'gold',
        });
    context.withDetail('coffers', () =>
        addVaultCoffers(context, frame.axis, surface, {
            along: [0, size],
            material: 'gold',
            skylights: [],
            spacing: 1.6,
        }),
    );
};

/**
 * A long barrel-vaulted hall, eleven metres wide: a blind arcade of mirrors down one wall facing an arcade of
 * tall windows down the other, a painted and gilded vault over both, and three chandeliers let down on their chains to
 * the height of your chest, as if to be lit.
 */
const mirrorGallery: Archetype = {
    zone: 'palace',
    label: 'Hall of mirrors',
    weight: 2,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        context.standAlone();
        const { size } = context;
        const frame = axisFrame(preferredAxis(context));
        context.raiseCeiling(mirrorHall.springing + size / 2 - mirrorHall.inset + 0.15);
        dressFloor(context, 'grandBlackMarbleFloor');
        dressWalls(context, 'palaceWall', mirrorHall.springing + 0.2);
        const mirrors = context.random.pick([0, 1] as const);
        buildArcadedWall(context, frame, mirrorHall, mirrors, {
            bays: mirrorBays,
            springHeight: archSpring,
            material: 'marbleWhite',
            finish: { lower: 'marbleWhite', upper: 'mirrorSilver', wainscotHeight: 0.9 },
            doorWidth: 1.6,
            doorHeight: 3.2,
        });
        buildWindowWall(context, frame, mirrors === 0 ? 1 : 0);
        roofMirrorHall(context, frame);
        const bay = size / mirrorBays;
        for (const index of [1, 3, 5]) {
            const at = frame.point((index + 0.5) * bay, size / 2);
            const isLow = context.placement.claim(rectAround(at, 1.4));
            const bottom = isLow ? 0.75 : 2.5;
            addChandelier(context, at, bottom, 1.3);
            throwStar(
                context,
                at,
                bottom + 0.6,
                1.3,
                frame.rect([0, size], [mirrorHall.inset, size - mirrorHall.inset]),
            );
            if (isLow) context.addCircleCollider(at, 1.25, { top: 2 });
        }
    },
};

/** The doorways of the enfilade, from the largest to the least: the first a gateway, the last as high as a person. */
const dwindling: readonly { wide: number; high: number }[] = [
    { wide: 7.2, high: 7.4 },
    { wide: 5, high: 5.6 },
    { wide: 3.3, high: 4.1 },
    { wide: 2, high: 2.9 },
    { wide: 1.15, high: 2.05 },
];

/**
 * An enfilade: five walls of rose silk across the hall one behind another, a gilt doorway in the middle of each, and
 * every doorway smaller than the last. From one end it runs away for a hundred metres. From the other it ends at once.
 */
const enfilade: Archetype = {
    zone: 'palace',
    label: 'Enfilade',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'grandParquet', wallLower: 'grandSilkRose', wallUpper: 'grandSilkRose' });
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const towards = random.pick([1, -1] as const);
        const thick = 0.4;
        let last = 0;
        for (const [index, { wide, high }] of dwindling.entries()) {
            const wanted = (size * (index + 1)) / (dwindling.length + 1);
            // Its walls run from one edge wall to the other: clear of the doors in them, or not at all.
            const along = clearOfEdgeDoors(context, frame.acrossSides, wanted, thick / 2, [last, size], 1.6);
            if (along === null) continue;

            last = along;
            const doorway = towards === 1 ? { wide, high } : dwindling[dwindling.length - 1 - index];
            buildInteriorWall(context, frame.point(along, 0), frame.point(along, size), {
                thickness: thick,
                openings: [{ start: middle - doorway.wide / 2, end: middle + doorway.wide / 2, height: doorway.high }],
            });
            const at = { position: frame.point(along, middle), turns: frame.axis === 'x' ? 0 : 1 } as const;
            addGiltCasing(context, at, [doorway.wide, doorway.high, thick]);
        }
        for (const along of [1.4, middle, size - 1.4]) addFlushLight(context, frame.point(along, middle), 26);
    },
};

/** State apartments: a galerie down the wing, suites off it whose doors line up from room to room. */
const apartmentsPlan: PlanStyle = {
    layouts: { spine: 1 },
    corridorWidth: [3, 3.8],
    roomWidth: [4.5, 6.5],
    roomDepth: 7,
    hall: 0.2,
    door: { width: 1.8, height: 3.9 },
    locked: 0.1,
    connecting: 1,
    alignConnecting: true,
};

/**
 * A wing of state apartments: a galerie hung with chandeliers, and off it suites of rooms nine metres
 * high in blue damask, every doorway on one axis so the eye runs through room after room after room. Each holds the same
 * gilt chair, drawn up to the same tall glass.
 */
const stateApartments: Archetype = {
    zone: 'palace',
    label: 'State apartments',
    weight: 2,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'grandParquet', wallLower: 'grandBlueDamask', wallUpper: 'grandBlueDamask' });
        const { ceilingHeight, random } = context;
        const plan = layFloorPlan(context, apartmentsPlan);
        buildFloorPlan(context, plan, { casing: 'gold' });
        let chandeliers = 0;
        for (const { point } of corridorLightPoints(plan, 6.5)) {
            if (chandeliers >= 3) break;
            addChandelier(context, point, ceilingHeight - 3.2, 0.6);
            chandeliers++;
        }
        const alike = twinsIn(context);
        for (const room of random.shuffle(openRooms(plan))) {
            if (chandeliers < 7) addChandelier(context, roomCentre(room), ceilingHeight - 3.6, 0.7);
            else addFlushLight(context, roomCentre(room), 8);
            chandeliers++;
            const back = backWallOf(room);
            addRoomWallPanel(context, room, back, 1.8, [0.3, ceilingHeight - 3], 'chrome', 'gold');
            const chair = claimAgainstRoomWall(context, room.rect, back, [0.6, 0.6], 1.5, 0);
            if (chair) alike(() => addGiltChair(context, { ...turnedAround(chair), decay: 'whole' }, false, 'gold'));
        }
    },
};

/** Cabinets off a salon: rooms of a few metres, each reached from the salon, some from each other. */
const cabinetPlan: PlanStyle = {
    layouts: { hall: 1 },
    corridorWidth: [2.4, 3],
    roomWidth: [3.6, 6],
    roomDepth: 5.5,
    hall: 0.04,
    door: { width: 1.6, height: 3.2 },
    locked: 0.06,
    connecting: 0.35,
};

/** A painting, or now and then a mirror, in a gilt frame on the wall of `room` at `side`. */
const hangOnRoomWall = (context: ChunkContext, room: PlanRoom, side: Side, ceiling: number): boolean => {
    const { random } = context;
    if (random.chance(0.2))
        return addRoomWallPanel(context, room, side, 1.4, [0.9, Math.min(ceiling - 0.8, 3.4)], 'chrome', 'gold');
    const subject = random.pick(paintingSubjects);
    const width = random.range(1.1, 2);
    const bottom = random.range(1.3, 1.7);
    const top = Math.min(ceiling - 0.6, bottom + width / paintingAspect[subject]);
    return addRoomWallPanel(context, room, side, width, [bottom, top], paintingMaterials[subject], 'gold');
};

/** A painting on every wall that takes one, and a banquette in the middle to look at them from. */
const paintingCabinet = (context: ChunkContext, room: PlanRoom, ceiling: number): void => {
    const { random } = context;
    for (const side of ['n', 'e', 's', 'w'] as const) hangOnRoomWall(context, room, side, ceiling);
    const { axis, short } = roomShape(room);
    const centre = roomCentre(room);
    const half = onAxis(axis, 0.9, 0.35);
    if (short >= 3 && freeInRoom(room, centre, half) && context.placement.claim(rectAround(centre, half[0], half[1])))
        addBanquette(
            context,
            nudged(random, { position: centre, turns: axis === 'x' ? 0 : 1 }, 0.12, 0.1),
            random.pick([1.4, 1.6, 1.8]),
        );
    else if (
        random.chance(0.5) &&
        freeInRoom(room, centre, [0.5, 0.5]) &&
        context.placement.claim(rectAround(centre, 0.5))
    )
        addGiltChair(context, { position: centre, turns: randomTurns(random), pose: askew(random, 0.3) });
};

/** A piano against the back wall and rows of gilt chairs set out before it, some gone astray. */
const musicRoom = (context: ChunkContext, room: PlanRoom): boolean => {
    const { random } = context;
    const back = backWallOf(room);
    const piano = claimAgainstRoomWall(context, room.rect, back, [1.6, 1.3], 0.65, random.range(-0.5, 0.5));
    if (!piano) return false;
    addUprightPiano(context, nudged(random, piano, 0.05, 0.03), 'woodPanel');
    const width = edgeLength(room.interior, back);
    // Two blocks of chairs either side of an aisle, the rows far enough apart to file in between.
    const perSide = Math.floor((width - 2) / 2 / 0.6);
    const offsets = Array.from({ length: perSide }, (_, seat) => 0.55 + seat * 0.6).flatMap((at) => [-at, at]);
    for (const depth of [2.3, 3.5]) {
        for (const offset of offsets) {
            if (!random.chance(0.8)) continue;
            const chair = claimAgainstRoomWall(context, room.rect, back, [0.5, 0.5], depth, offset);
            if (!chair || !freeInRoom(room, chair.position, [0.25, 0.25])) continue;
            addGiltChair(context, nudged(random, turnedAround(chair), 0.08, 0.05), random.chance(0.04));
        }
    }
    if (random.chance(0.4)) {
        const corner = claimAgainstRoomWall(
            context,
            room.rect,
            oppositeSide[back],
            [0.6, 0.6],
            0.4,
            random.pick([-1, 1]) * 1.2,
        );
        if (corner) addGramophone(context, corner);
    }
    return true;
};

/** Bookcases down the long walls and across the back, an armchair to read in. */
const libraryCabinet = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    for (const side of new Set([...roomSides(room).long, back]))
        alongRoomWall(
            context,
            room,
            side,
            1.25,
            [1.2, 0.32],
            (placement) => {
                if (random.chance(0.9)) addBookcase(context, placement, 1.2);
            },
            0.18,
        );
    const centre = roomCentre(room);
    if (freeInRoom(room, centre, [0.5, 0.5]) && context.placement.claim(rectAround(centre, 0.5)))
        addArmchair(context, { position: centre, turns: randomTurns(random), pose: askew(random, 0.3) });
    if (random.chance(0.5)) {
        const table = claimFreeSpot(context, random, [0.7, 0.7], { clearance: 0.4, margin: 0.8 });
        if (table && freeInRoom(room, table, [0.4, 0.4]))
            addLampTable(context, { position: table, turns: 0 }, random.chance(0.7), random.chance(0.5));
    }
};

/** A dressing room: a cheval glass, chairs, a dress form, whatever a palace keeps against its walls. */
const boudoir = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    const glass = claimAgainstRoomWall(context, room.rect, back, [0.7, 0.5], 0.4, random.range(-0.8, 0.8));
    if (glass) addStandingMirror(context, nudged(random, glass, 0.1, 0.1), random.range(0.03, 0.12));
    for (const side of random.shuffle(['n', 'e', 's', 'w'] as Side[]).slice(0, 3))
        furnishAgainstWall(context, random, room.rect, side, 'palace', random.range(-1, 1));
};

type CabinetKind = 'paintings' | 'music' | 'library' | 'boudoir' | 'bare';

/** One cabinet off the salon, furnished as one of the things a palace keeps behind its doors. */
const furnishCabinet = (context: ChunkContext, room: PlanRoom, ceiling: number, chandelier: boolean): void => {
    const { short } = roomShape(room);
    const kind = context.random.weighted<CabinetKind>({
        paintings: 3,
        music: short >= 3.6 ? 1.5 : 0,
        library: 2,
        boudoir: 2,
        bare: 0.6,
    });
    if (chandelier) addChandelier(context, roomCentre(room), ceiling - 1.4, 0.5);
    else if (context.random.chance(0.85))
        addCeilingGlobe(
            context,
            roomCentre(room),
            ceiling,
            fixtureState(context.random, { flickering: 0.1, dead: 0.15 }),
        );
    if (kind === 'bare' || (kind === 'music' && musicRoom(context, room))) return;
    if (kind === 'library') libraryCabinet(context, room);
    else if (kind === 'boudoir') boudoir(context, room);
    else paintingCabinet(context, room, ceiling);
};

/** Velvet hung from the roof to the floor along `by`, a length to each bay, one bay in three left open to go through. */
const hangVelvet = (context: ChunkContext, frame: AxisFrame, by: number, [a0, a1]: Vec2): void => {
    const first = context.random.integer(0, 2);
    const bays = Math.floor((a1 - a0 - 2) / 2.4);
    for (let bay = 0; bay < bays; bay++) {
        const from = a0 + 1 + bay * 2.4;
        if (bay % 3 === first || !context.placement.claim(frame.rect([from, from + 2.4], [by - 0.2, by + 0.2])))
            continue;

        const heights: Vec2 = [0.03, context.ceilingHeight - 0.25];
        addCurtain(context, frame.point(from, by), frame.point(from + 2.4, by), heights);
    }
};

/**
 * A salon nine metres high down part of the wing, red velvet hung down both its sides from the roof to the floor, so that
 * the hall is a street between curtains and the doors are all behind them; off it, cabinets under ceilings half as high: paintings, a music room, a library, a boudoir.
 */
const salon: Archetype = {
    zone: 'palace',
    label: 'Salon with cabinets',
    weight: 2.5,
    windingStairs: false,
    build: (context) => {
        context.finishIn({ floor: 'marbleChecker', wallLower: 'grandEbony', wallUpper: 'grandStripeRose' });
        const { random, ceilingHeight } = context;
        const { frame, along, across, rect } = placeHall(context, [8, 11]);
        const plan = layFloorPlan(context, cabinetPlan, { halls: [rect] });
        buildFloorPlan(context, plan, { casing: 'gold' });
        const ceiling = halfMetres(context, [4.5, 5.5]);
        const rooms = openRooms(plan);
        for (const room of rooms) lowerRoomCeiling(context, room, ceiling);
        const [a0, a1] = along;
        const [c0, c1] = across;
        const middle = (c0 + c1) / 2;
        for (const by of [c0 + 1.4, c1 - 1.4]) hangVelvet(context, frame, by, along);
        for (let at = a0 + 3; at < a1 - 2; at += 5)
            addChandelier(context, frame.point(at, middle), ceilingHeight - 3.8, 1.1);
        // Chandeliers in two of the cabinets at most; the rest have an opal globe under the ceiling.
        random.shuffle([...rooms]).forEach((room, index) => furnishCabinet(context, room, ceiling, index < 2));
        if (!rooms.length) addChandelier(context, rectCenter(rect), ceilingHeight - 4, 1.3);
    },
};

export const palaceArchetypes = {
    mirrorGallery,
    grandStair,
    enfilade,
    stateApartments,
    salon,
    ...palaceRoomArchetypes,
    ...palaceHallArchetypes,
} satisfies Record<string, Archetype>;
