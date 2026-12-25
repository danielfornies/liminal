import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addBacklitCeiling, addBacklitWindow, type BacklitGlass } from '../../construction/elements/backlit';
import { addPool, addRoundPool, bathPoolFinishes } from '../../construction/elements/pool';
import { addColumn, addSkylight } from '../../construction/elements/structure';
import { addDropCeiling } from '../../construction/elements/vaults';
import { addLounger } from '../../construction/props/spaProps';
import { buildInteriorWall } from '../../construction/walls';
import { expandRect, rectAround, rectCenter } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { isOpenFloor } from './bathRecipes';
import { solidSpans } from './galleryKit';
import { type AxisFrame, axisFrame, footprintOf, preferredAxis, solidSides, turnsToward, twinsIn } from './recipes';

/** How the pools of a set find their floor: into the rounded corners of the room too, since each has its place. */
const inLine = { ignoreCorners: true } as const;

/** The three waters of the old baths, in the order they are taken, and the light over each. */
const threeWaters = [
    { finish: bathPoolFinishes.onsen, glass: 'backlitPanesWarm' },
    { finish: bathPoolFinishes.hammam, glass: 'backlitMilk' },
    { finish: bathPoolFinishes.cold, glass: 'backlitGlassBlock' },
] as const satisfies readonly { finish: object; glass: BacklitGlass }[];

/** A round pool at `centre` with the light of its water over it, where the floor is free. */
const roundBath = (context: ChunkContext, centre: Vec2, radius: number, water: (typeof threeWaters)[number]): void => {
    if (!isOpenFloor(context, rectAround(centre, radius + 0.5), inLine)) return;

    addRoundPool(context, centre, radius, { depth: 1.2, steps: 2, finish: water.finish });
    addBacklitCeiling(context, rectAround(centre, radius), context.ceilingHeight, { glass: water.glass, strength: 1 });
};

/**
 * Three rooms in a line through arches as wide as a cart: hot, warm and cold, as the old baths went. The hot
 * and the cold have a round pool either side of the way through, the warm one a single pool in the middle of it.
 */
const bathSuite: Archetype = {
    zone: 'spa',
    label: 'Bath suite',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.standAlone();
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const [hot, warm, cold] = threeWaters;
        const [first, last] = random.chance(0.5) ? [hot, cold] : [cold, hot];
        for (const cut of [5.1, size - 5.1]) {
            buildInteriorWall(context, frame.point(cut, 0.1), frame.point(cut, size - 0.1), {
                thickness: 0.4,
                openings: [{ start: middle - 1.6, end: middle + 1.6, height: 3 }],
            });
            context.placement.reserve(frame.rect([cut - 0.25, cut + 0.25], [0, size]));
        }
        for (const across of [3.3, size - 3.3]) {
            roundBath(context, frame.point(2.95, across), 1.3, first);
            roundBath(context, frame.point(size - 2.95, across), 1.3, last);
        }
        roundBath(context, [middle, middle], 1.4, warm);
    },
};

/** The low marble ceiling over the two walks of a crossing, `half` either side of the middle. */
const lowerCrossing = (context: ChunkContext, frame: AxisFrame, half: number, height: number): void => {
    const { size } = context;
    const [near, far] = [size / 2 - half, size / 2 + half];
    addDropCeiling(context, frame.rect([0, size], [near, far]), height, 'hammamPlaster');
    for (const along of [
        [0, near],
        [far, size],
    ] as const satisfies Vec2[]) {
        addDropCeiling(context, frame.rect([near, far], [...along]), height, 'hammamPlaster');
    }
};

/**
 * Two walks of marble columns crossing in the middle of the room under a low ceiling, and in each of the four
 * corners they leave, a square pool as tall as the building with the sky over it. One of them is lit from under the
 * water.
 */
const romanSuite: Archetype = {
    zone: 'spa',
    label: 'Roman crossing',
    weight: 2,
    takesStairs: false,
    build: (context) => {
        const { size } = context;
        context.standAlone();
        const frame = axisFrame(preferredAxis(context));
        const line = 5.95;
        for (const cornerX of [0, 1] as const)
            for (const cornerZ of [0, 1] as const) {
                const from = (corner: 0 | 1, distance: number) => (corner ? size - distance : distance);
                const [x, z] = [from(cornerX, 3.2), from(cornerZ, 3.2)];
                const pool = rectAround([x, z], 1.9);
                if (isOpenFloor(context, expandRect(pool, 0.4), inLine)) {
                    addPool(context, pool, {
                        depth: 1.4,
                        stepsFrom: cornerX ? 'w' : 'e',
                        finish: bathPoolFinishes.roman,
                        oneOfMany: cornerX + cornerZ > 0,
                    });
                    addSkylight(context, pool, { mullionSpacing: 1.3, sunbeam: false });
                }
                for (const [along, across] of [
                    [line, line],
                    [line, 3.4],
                    [3.4, line],
                    [line, 0.9],
                    [0.9, line],
                ] as const) {
                    const at: Vec2 = [from(cornerX, along), from(cornerZ, across)];
                    if (!isOpenFloor(context, rectAround(at, 0.4), inLine)) continue;

                    context.placement.reserve(rectAround(at, 0.4));
                    addColumn(context, at, { style: 'round', radius: 0.28, material: 'marbleWhite' });
                }
            }
        lowerCrossing(context, frame, size / 2 - line, 3.4);
    },
};

/** How far apart the cells of the cold rooms stand, and how deep they are. */
const cell = { pitch: 2.9, depth: 6 };

/**
 * Cold cells: a walk with five bare cells down either side of it, each with one long deep tub the width of a
 * body in it, all of them alike, and no light but what comes up through the water.
 */
const coldSuite: Archetype = {
    zone: 'spa',
    label: 'Cold cells',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        const { size } = context;
        context.standAlone();
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const solid = new Set(solidSides(context));
        for (const [index, side] of frame.acrossSides.entries()) {
            const inward = (depth: number) => (index === 0 ? depth : size - depth);
            const foot = solid.has(side) ? 0.1 : 1.3;
            for (const step of [-1.5, -0.5, 0.5, 1.5]) {
                const along = middle + step * cell.pitch;
                const wall = frame.rect([along - 0.1, along + 0.1], [inward(foot), inward(cell.depth)]);
                if (!context.isClear(wall)) continue;

                buildInteriorWall(context, frame.point(along, inward(foot)), frame.point(along, inward(cell.depth)));
                context.placement.reserve(wall);
            }
            for (const step of [-2, -1, 0, 1, 2]) {
                const along = middle + step * cell.pitch;
                const tub = frame.rect([along - 0.8, along + 0.8], [inward(1.6), inward(4.8)]);
                if (!isOpenFloor(context, expandRect(tub, 0.3), inLine)) continue;

                addPool(context, tub, {
                    depth: 1.6,
                    copingWidth: 0.25,
                    stepsFrom: frame.acrossSides[1 - index],
                    finish: bathPoolFinishes.cold,
                    oneOfMany: true,
                });
                const [x, z] = rectCenter(tub);
                context.addLight([x, -1, z], { color: 0x9ff0ff, candela: 9, behavior: steadyLight });
            }
        }
    },
};

/**
 * One round well of black, cold water in the middle of a bare room, far deeper than a man is tall, and over it
 * the only light there is, falling down a shaft from a long way up.
 */
const coldPlunge: Archetype = {
    zone: 'spa',
    label: 'Cold plunge',
    weight: 1.6,
    build: (context) => {
        const { size } = context;
        context.standAlone();
        const centre: Vec2 = [size / 2, size / 2];
        if (!isOpenFloor(context, rectAround(centre, 2.6), inLine)) return;

        addRoundPool(context, centre, 2.1, { depth: 2.6, steps: 3, finish: bathPoolFinishes.cold });
        addSkylight(context, rectAround(centre, 1.2), { shaftHeight: 7, mullionSpacing: 3 });
    },
};

/**
 * Sixteen small square pools set out like the squares of a board, all the same, under a ceiling that is one
 * sheet of milky light. One of them has been drained.
 */
const plungeBaths: Archetype = {
    zone: 'spa',
    label: 'Plunge baths',
    weight: 2,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.standAlone();
        addBacklitCeiling(context, rectAround([size / 2, size / 2], 6.6), context.ceilingHeight, {
            glass: 'backlitMilk',
            strength: 1,
        });
        const lines = [2.05, 5.35, size - 5.35, size - 2.05];
        const drained = random.integer(0, lines.length ** 2 - 1);
        for (const [column, x] of lines.entries())
            for (const [row, z] of lines.entries()) {
                const pool = rectAround([x, z], 1.05);
                if (!isOpenFloor(context, expandRect(pool, 0.25), inLine)) continue;

                addPool(context, pool, {
                    depth: 1.3,
                    copingWidth: 0.25,
                    oneOfMany: true,
                    stepsFrom: x < size / 2 ? 'e' : 'w',
                    dry: column * lines.length + row === drained,
                });
            }
    },
};

/**
 * Loungers in ranks, every one alike and every one turned to the same wall, which is glass from floor to
 * ceiling with a light behind it like a sun that never moves.
 */
const restGallery: Archetype = {
    zone: 'spa',
    label: 'Rest gallery',
    weight: 1.6,
    build: (context) => {
        const { random, size, ceilingHeight } = context;
        context.standAlone();
        const walls = random.shuffle([...sides]);
        const stretchesOf = (side: Side) => solidSpans(context, side, 0.8).filter(([start, end]) => end - start > 1.5);
        const lengthOf = (side: Side) => stretchesOf(side).reduce((sum, [start, end]) => sum + end - start, 0);
        const lit = walls.reduce((best, side) => (lengthOf(side) > lengthOf(best) ? side : best));
        for (const stretch of stretchesOf(lit))
            addBacklitWindow(context, lit, stretch, [0.25, ceilingHeight - 0.35], {
                glass: 'backlitPanesWarm',
                frame: 'metalDark',
                strength: 1.6,
            });
        const [nx, , nz] = wallFaceNormal(lit);
        const turns = turnsToward([-nx, -nz]);
        const alike = twinsIn(context, 0.7);
        for (const depth of [4.2, 7.4, 10.6])
            for (const place of [1, 2, 3, 4, 5])
                for (const sign of [-1, 1]) {
                    const along = size / 2 + sign * (0.2 + place * 1.2);
                    const [x, , z] = wallFacePoint(lit, along, 0, depth);
                    const position: Vec2 = [x, z];
                    const floor: Rect = footprintOf({ position, turns }, [0.8, 2]);
                    if (context.placement.claim(floor, { ignoreCorners: true }))
                        alike(() => addLounger(context, { position, turns }));
                }
    },
};

export const spaBathArchetypes = {
    bathSuite,
    romanSuite,
    coldSuite,
    coldPlunge,
    plungeBaths,
    restGallery,
} satisfies Record<string, Archetype>;
