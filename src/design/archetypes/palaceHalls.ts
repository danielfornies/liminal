import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addPlatform, stairsFootprint } from '../../construction/elements/platforms';
import { addWallPanel } from '../../construction/elements/wallDecor';
import { throwStar } from '../../construction/props/candelabraProps';
import { addChandelier, addGiltChair } from '../../construction/props/grandProps';
import {
    addBookStack,
    addLongKitchenTable,
    addPanRail,
    bookStackDepth,
} from '../../construction/props/palaceHallProps';
import { addGrandPiano, addKitchenRange, addThrone } from '../../construction/props/salonProps';
import { paintingMaterials } from '../../materials/catalog/artMaterials';
import { paintingAspect } from '../../materials/textures/paintingTexture';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { oppositeSide, type Side } from '../../types/world';
import type { Archetype } from './archetype';
import { fullRect } from './grandKit';
import {
    axisFrame,
    axisFrameTowards,
    claimAgainstRoomWall,
    footprintOf,
    gridCenters,
    preferredAxis,
    solidSides,
    twinsIn,
} from './recipes';

/** The halls of the palace that are each made of one thing, and each done out in stuffs of its own. */

/** The throne's flight: how wide it is, how deep the landing at its head. */
const ascent = { wide: 5, landing: 2.6 } as const;

/**
 * A throne hall: black boards and black panelling, and out of it a flight of red velvet steps, as wide as a street and
 * twice your height, going up to one small gilt throne under the only light.
 */
const throneHall: Archetype = {
    zone: 'palace',
    label: 'Throne hall',
    takesStairs: false,
    weight: 1.5,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'grandEbonyFloor', wallLower: 'grandEbony', wallUpper: 'grandEbony' });
        context.raiseCeiling(9);
        const { size, random } = context;
        const middle = size / 2;
        const across: Vec2 = [middle - ascent.wide / 2, middle + ascent.wide / 2];
        const [behind] = random.shuffle(solidSides(context));
        const frame = behind ? axisFrameTowards(oppositeSide[behind]) : axisFrame(preferredAxis(context));
        // Against a wall where there is one, and as high as the room allows; otherwise climbed from both ends.
        const [height, foot] = behind ? [4.08, 0.3] : [2.55, middle - ascent.landing / 2];
        const landing = frame.rect([foot, foot + ascent.landing], across);
        const flights = (behind ? [frame.endSide] : [frame.endSide, frame.startSide]).map((side: Side) => ({
            side,
            width: ascent.wide,
        }));
        for (const flight of flights) context.placement.reserve(stairsFootprint(landing, height, flight));
        addPlatform(context, landing, { height, material: 'velvet', stairs: flights, railing: false });
        const seat = frame.point(foot + ascent.landing / 2 - 0.2, middle);
        addThrone(context, { position: seat, turns: frame.facingAlong(1), elevation: height, decay: 'whole' });
        addChandelier(context, seat, height + 2.9, 0.65);
    },
};

/** The stacks of the library: how high, how far apart, and where across the hall. */
const stacks = { height: 7.6, across: [3.1, 6.4, 9.6, 12.9] } as const;

/**
 * A library: stacks of books five times your height in close ranks, no table and no chair, the lanes between them as
 * narrow as a street in an old town, a way through each stack at a different place.
 */
const library: Archetype = {
    zone: 'palace',
    label: 'Library',
    weight: 1.6,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'grandParquet', wallLower: 'grandEbony', wallUpper: 'grandEbony' });
        context.raiseCeiling(9);
        const { size, random, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const turns = frame.axis === 'x' ? 0 : 1;
        for (const across of stacks.across) {
            const gap = random.range(4.6, size - 4.6);
            for (const [from, to] of [
                [2.5, gap - 0.85],
                [gap + 0.85, size - 2.5],
            ] as const) {
                const stack = { position: frame.point((from + to) / 2, across), turns } as const;
                const footprint = footprintOf(stack, [to - from, bookStackDepth]);
                if (context.clearOfStairs(footprint) && placement.claim(footprint))
                    addBookStack(context, stack, [to - from, stacks.height]);
            }
        }
        for (const [index, across] of [4.75, 8, 11.25].entries())
            addChandelier(context, frame.point(size * [0.3, 0.68, 0.4][index], across), 4.4, 0.4);
    },
};

/** The rows of the portrait gallery, lowest first: where each hangs from, and how tall its frames are. */
const hang = [
    { bottom: 1.3, tall: 1.5 },
    { bottom: 3.05, tall: 2 },
    { bottom: 5.3, tall: 1.4 },
] as const;

/** Frames edge to edge along the wall at `side` in three rows, one sitter in all of them. */
const hangOneSitter = (context: ChunkContext, side: Side): void => {
    const { random, size, ceilingHeight } = context;
    for (const { bottom, tall } of hang) {
        if (bottom + tall > ceilingHeight - 0.4) continue;

        let along = 0.9 + random.range(0, 0.6);
        while (along < size - 1.6) {
            const height = tall * random.range(0.7, 1);
            const width = height * paintingAspect.hiddenFace;
            const low = bottom + (tall - height) / 2;
            if (along + width < size - 0.7)
                addWallPanel(
                    context,
                    side,
                    [along, along + width],
                    [low, low + height],
                    paintingMaterials.hiddenFace,
                    'gold',
                );
            along += width + 0.5;
        }
    }
};

/**
 * A portrait gallery under a strip of frosted glass: striped walls hung from the dado to the cornice with gilt frames
 * of every size, and in every one the same sitter, whose face you cannot see. The floor is bare.
 */
const portraitGallery: Archetype = {
    zone: 'palace',
    label: 'Portrait gallery',
    worksWalls: true,
    weight: 1.6,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'grandParquetPale', wallLower: 'grandLacquer', wallUpper: 'grandStripe' });
        const { size } = context;
        const frame = axisFrame(preferredAxis(context));
        addBacklitCeiling(context, frame.rect([1, size - 1], [size / 2 - 2, size / 2 + 2]), context.ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'gold',
            strength: 2,
        });
        for (const side of ['n', 'e', 's', 'w'] as const) hangOneSitter(context, side);
    },
};

/**
 * A music salon: nine concert grands in ranks, black on pale parquet, their lids all up and their stools all drawn out,
 * and nobody to play any of them.
 */
const musicSalon: Archetype = {
    zone: 'palace',
    label: 'Music salon',
    weight: 1.4,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'grandParquetPale', wallLower: 'palaceCeiling', wallUpper: 'palaceCeiling' });
        const { size, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const alike = twinsIn(context);
        const turns = frame.facingAlong(-1);
        for (const along of [3.6, 8.2, 12.8])
            for (const across of [3.6, 8, 12.4]) {
                const piano = { position: frame.point(along, across), turns, decay: 'whole' } as const;
                const footprint = frame.rect([along - 1.6, along + 2.2], [across - 0.95, across + 0.95]);
                if (context.clearOfStairs(footprint) && placement.claim(footprint, { ignoreCorners: true }))
                    alike(() => addGrandPiano(context, piano, 'grandEbony'));
            }
        for (const at of gridCenters(size, 8)) addChandelier(context, frame.point(at, size / 2), 3.6, 1);
    },
};

/**
 * A palace kitchen: a scrubbed table as long as the room allows, nothing on it, and over it a rail of copper pans going
 * from one you could sit in down to one for a single egg. The range is at the end of the room, and is cold.
 */
const palaceKitchen: Archetype = {
    zone: 'palace',
    label: 'Palace kitchen',
    worksWalls: true,
    weight: 1,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'grandLozenge', wallLower: 'storeSageTile', wallUpper: 'palaceCeiling' });
        context.raiseCeiling(5.5);
        const { size, placement, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const turns = frame.axis === 'x' ? 0 : 1;
        for (const length of [11, 9, 7]) {
            const table = { position: frame.point(middle, middle), turns } as const;
            const footprint = footprintOf(table, [length, 1.2]);
            if (!context.clearOfStairs(footprint) || !placement.claim(footprint)) continue;

            addLongKitchenTable(context, table, length);
            addPanRail(context, table, length - 0.6, 3.1);
            break;
        }
        const [wall] = random.shuffle(solidSides(context));
        const range = wall && claimAgainstRoomWall(context, fullRect(context), wall, [1.8, 1], 0.45, 0);
        if (range) addKitchenRange(context, range);
        for (const side of [-1, 1])
            addChandelier(context, frame.point(middle + side * 3.4, middle + side * 2.6), 3.3, 0.5);
    },
};

/**
 * Gilded ring: a hall gold from the skirting to the ceiling, and in the middle of its floor of black boards a ring of gilt chairs,
 * all alike and all looking in at nothing, a chandelier let down over it to the height of a head.
 */
const gildedRing: Archetype = {
    zone: 'palace',
    label: 'Gilded ring',
    weight: 0.7,
    build: (context) => {
        context.standAlone();
        context.finishIn({
            floor: 'grandEbonyFloor',
            wallLower: 'giltLeaf',
            wallUpper: 'giltLeaf',
            ceiling: 'giltLeaf',
        });
        const { size, placement } = context;
        const middle: Vec2 = [size / 2, size / 2];
        const alike = twinsIn(context);
        const [reach, seats] = [3.9, 16];
        for (let seat = 0; seat < seats; seat++) {
            const angle = ((seat + 0.5) / seats) * Math.PI * 2;
            const position: Vec2 = [middle[0] + Math.sin(angle) * reach, middle[1] + Math.cos(angle) * reach];
            if (placement.claim(rectAround(position, 0.3)))
                alike(() =>
                    addGiltChair(
                        context,
                        { position, turns: 0, pose: { yaw: angle + Math.PI }, decay: 'whole' },
                        false,
                        'gold',
                    ),
                );
        }
        addChandelier(context, middle, 2.1, 1.4);
        throwStar(context, middle, 2.7, 1.4);
    },
};

export const palaceHallArchetypes = {
    throneHall,
    library,
    portraitGallery,
    musicSalon,
    palaceKitchen,
    gildedRing,
} satisfies Record<string, Archetype>;
