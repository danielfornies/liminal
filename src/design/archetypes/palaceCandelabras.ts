import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFacePoint } from '../../construction/edgeFrame';
import { addWallPanel } from '../../construction/elements/wallDecor';
import {
    addCandleTree,
    addCandleWheel,
    addCrownCandelabra,
    addCrystalCascade,
    addPiercedGlobe,
} from '../../construction/props/candelabraProps';
import { edgeOpeningTop } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { palaceFrescoCells } from '../../materials/wallSheets';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { axisFrame, preferredAxis } from './recipes';

/**
 * The halls of the palace that are each made of one great candelabra and what its light falls on: looking-glasses, a
 * painted sky, frescoes. Nothing stands on their floors but candles.
 */

/** How far panels keep from the rounding in a room's corners, from an opening and from one another, in metres. */
const clear = { corner: 1.75, opening: 0.45, apart: 0.8 } as const;

/** Panels between `least` and `most` metres wide, standing over a wall from `bottom` up to the height `top` gives one so wide. */
type Panels = { least: number; most: number; bottom: number; top: (wide: number) => number };

/**
 * Calls `hang` for each panel of a rank along the wall at `side`: as many as go, all of one width, in every stretch of it that
 * no opening cuts into.
 */
const alongEdge = (
    context: ChunkContext,
    side: Side,
    { least, most, bottom, top }: Panels,
    hang: (span: Vec2, heights: Vec2, index: number) => void,
): void => {
    const { shape } = context.info.edges[side];
    if (shape.kind === 'open') return;

    const [start, end] = [clear.corner, context.size - clear.corner];
    const opening = openSpanOf(shape);
    const isCut = opening && bottom < edgeOpeningTop(context, side) + clear.opening;
    const stretches: Vec2[] = isCut
        ? [
              [start, opening[0] - clear.opening],
              [opening[1] + clear.opening, end],
          ]
        : [[start, end]];
    let index = 0;
    for (const [from, to] of stretches) {
        const count = Math.max(1, Math.ceil((to - from + clear.apart) / (most + clear.apart) - 0.35));
        const wide = Math.min(most, (to - from + clear.apart) / count - clear.apart);
        if (wide < least) continue;

        const first = (from + to - count * wide - (count - 1) * clear.apart) / 2;
        for (let panel = 0; panel < count; panel++) {
            const at = first + panel * (wide + clear.apart);
            hang([at, at + wide], [bottom, top(wide)], index++);
        }
    }
};

/** Tall looking-glasses in frames of `frame` round every wall, each made up of panes as the old ones were. */
const hangGlasses = (context: ChunkContext, panels: Panels, frame: MaterialKey): void => {
    for (const side of sides)
        alongEdge(context, side, panels, ([from, to], [bottom, top]) => {
            if (!addWallPanel(context, side, [from, to], [bottom, top], 'mirrorSilver', frame)) return;

            context.withDetail(`glass ${side} ${from.toFixed(2)}`, () => {
                const bar = (along: Vec2, up: Vec2) =>
                    context.mesh.box(
                        frame,
                        wallFacePoint(side, along[0], up[0], 0),
                        wallFacePoint(side, along[1], up[1], 0.022),
                        [side],
                    );
                const middle = (from + to) / 2;
                bar([middle - 0.012, middle + 0.012], [bottom, top]);
                const panes = Math.round((top - bottom) / 1.15);
                for (let pane = 1; pane < panes; pane++) {
                    const up = bottom + ((top - bottom) * pane) / panes;
                    bar([from, to], [up - 0.012, up + 0.012]);
                }
            });
        });
};

/** The palace's own frescoes in a rank round every wall, over the doors, one picture and then the other. */
const paintWalls = (context: ChunkContext, panels: Panels): void => {
    sides.forEach((side, turn) => {
        alongEdge(context, side, panels, (span, heights, index) => {
            const cell = palaceFrescoCells[(index + turn) % palaceFrescoCells.length];
            addWallPanel(context, side, span, heights, 'grandFrescoWalls', 'gold', undefined, cell);
        });
    });
};

/**
 * Crown of light: a hall thirteen metres high with nothing in it but one candelabra as wide as a house, its hundred
 * lamps burning over a floor of green marble. Tall glasses stand all round the walls and hold it over and over, and the
 * star it throws lies across a painted sky.
 */
const crownOfLight: Archetype = {
    zone: 'palace',
    label: 'Crown of light',
    worksWalls: true,
    holdsOddities: false,
    weight: 2,
    build: (context) => {
        context.standAlone();
        context.finishIn({
            floor: 'grandGreenMarble',
            wallLower: 'marbleWhite',
            wallUpper: 'palaceCeiling',
            ceiling: 'grandFrescoSky',
        });
        context.raiseCeiling(13);
        const { size } = context;
        hangGlasses(context, { least: 1, most: 2.4, bottom: 0.5, top: () => 6.6 }, 'gold');
        addCrownCandelabra(context, [size / 2, size / 2], { bottom: 3.6, radius: 4 });
    },
};

/**
 * Crystal falls: three falls of cut glass down the middle of a pale hall of looking-glasses, each let down nearly to
 * your head. Small rainbows wander over the walls and the floor, and do not go out when you look at them.
 */
const crystalFalls: Archetype = {
    zone: 'palace',
    label: 'Crystal falls',
    worksWalls: true,
    holdsOddities: false,
    weight: 1.8,
    build: (context) => {
        context.standAlone();
        context.finishIn({
            floor: 'grandBlackMarbleFloor',
            wallLower: 'marbleWhite',
            wallUpper: 'grandCeilingBlue',
            ceiling: 'grandCeilingBlue',
        });
        const { size } = context;
        const frame = axisFrame(preferredAxis(context));
        hangGlasses(context, { least: 0.9, most: 2, bottom: 0.5, top: () => 5.4 }, 'chrome');
        for (const [index, along] of [3.3, 8, 12.7].entries()) {
            const [bottom, radius] = index === 1 ? [2.5, 1.75] : [3.3, 1.35];
            addCrystalCascade(context, frame.point(along, size / 2), { bottom, radius });
        }
    },
};

/**
 * Lace: a globe of pierced gilt as wide as a carriage, hung in the middle of a bare pale room, and one lamp inside it.
 * The whole room, walls, ceiling and floor, is covered in the stars that come out through its holes.
 */
const laceRoom: Archetype = {
    zone: 'palace',
    label: 'Room of lace',
    worksWalls: true,
    holdsOddities: false,
    weight: 1.6,
    build: (context) => {
        context.standAlone();
        context.finishIn({
            floor: 'grandEbonyFloor',
            wallLower: 'palaceCeiling',
            wallUpper: 'palaceCeiling',
        });
        const { size } = context;
        addPiercedGlobe(context, [size / 2, size / 2], { bottom: 2.6, radius: 1.5 });
    },
};

/** Where the trees of candles stand in the candlelit gallery, along both ways. */
const grove = [4.2, 11.8] as const;

/**
 * Candlelit gallery: frescoes all the way round over the doors, looking-glasses under them, and nothing to see them by
 * but a wheel of candles let down on chains and four trees of them on the floor. The people in the paintings have
 * candles too.
 */
const candlelitGallery: Archetype = {
    zone: 'palace',
    label: 'Candlelit gallery',
    worksWalls: true,
    holdsOddities: false,
    weight: 2,
    build: (context) => {
        context.standAlone();
        context.finishIn({
            floor: 'grandParquet',
            wallLower: 'grandEbony',
            wallUpper: 'hotelRedDamask',
            ceiling: 'grandFrescoSky',
        });
        const { size, placement } = context;
        paintWalls(context, { least: 2.4, most: 6, bottom: 4, top: (wide) => 4 + wide / 2 });
        hangGlasses(context, { least: 0.9, most: 1.8, bottom: 0.5, top: () => 3.4 }, 'gold');
        addCandleWheel(context, [size / 2, size / 2], { bottom: 4.4, radius: 2.4 });
        for (const x of grove)
            for (const z of grove) {
                const footprint = rectAround([x, z], 0.7);
                if (context.clearOfStairs(footprint) && placement.claim(footprint))
                    addCandleTree(context, { position: [x, z], turns: 0, decay: 'whole' }, 3.9);
            }
    },
};

export const palaceCandelabraArchetypes = {
    crownOfLight,
    crystalFalls,
    laceRoom,
    candlelitGallery,
} satisfies Record<string, Archetype>;
