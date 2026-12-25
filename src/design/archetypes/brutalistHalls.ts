import type { ChunkContext } from '../../construction/ChunkContext';
import { otherAxis, wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addRailing } from '../../construction/elements/fittings';
import { addGlow } from '../../construction/elements/lighting';
import { addSlab } from '../../construction/elements/organic';
import { addColumn, addSkylight } from '../../construction/elements/structure';
import { addCeilingBeams } from '../../construction/elements/vaults';
import { addWallPanel } from '../../construction/elements/wallDecor';
import { signedArea } from '../../construction/MeshBatcher';
import { addCastBench, addCastTable } from '../../construction/props/castProps';
import {
    addAshStand,
    addCouncilChair,
    addHorseshoeTable,
    addLectureRow,
    addNoticeBoard,
    addShowcase,
    addTrough,
} from '../../construction/props/hallProps';
import { addLectern } from '../../construction/props/salonProps';
import { addMonolith } from '../../construction/props/sculptureProps';
import { addPlant } from '../../construction/props/spaProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { QuarterTurns, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { addArtwork, linePlinths } from '../artworks';
import type { Archetype } from './archetype';
import { leftBehind } from './brutalist';
import { addRibs, dimLights } from './brutalistKit';
import { lowerCeiling } from './cityRecipes';
import { addTier, alongSolidWalls, maybeDaylight, scatter } from './grandKit';
import { type Face, rectFaces } from './megastructureFacades';
import { addWallFlights, cornersOf, guardRim } from './megastructureParts';
import { axisFrame, gridCenters, preferredAxis, randomTurns, solidSides } from './recipes';

/**
 * A lecture theatre as a university built one in concrete: seven rows of tip-up seats on a rake of steps,
 * three blocks of four seats with an aisle between each, a low dais at the front with a lectern and a long
 * demonstration bench, a bank of sliding blackboards on the front wall under a projection screen, and deep
 * ribs across the ceiling. A windowless room, lit by troffers.
 */
const brutalistLectureTheatre: Archetype = {
    zone: 'brutalist',
    label: 'Lecture theatre',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const toEnd = random.chance(0.5) ? 1 : -1;
        // Distances run from the front wall, the speaker's end, whichever end of the axis that is.
        const span = (from: number, to: number): Vec2 => (toEnd === 1 ? [from, to] : [size - to, size - from]);
        const along = (distance: number): number => (toEnd === 1 ? distance : size - distance);
        const [rows, pitch, riser, first] = [7, 1, 0.22, 6.2];
        for (let row = 0; row < rows; row++) {
            const height = (row + 1) * riser;
            const rect = frame.rect(span(first + row * pitch, first + (row + 1) * pitch), [3.4, size - 3.4]);
            if (!addTier(context, rect, height, 'hallAggregate')) break;

            for (const block of [-1, 0, 1])
                addLectureRow(
                    context,
                    {
                        position: frame.point(along(first + (row + 0.5) * pitch + 0.15), size / 2 + block * 3.3),
                        turns: frame.facingAlong(-toEnd as 1 | -1),
                        elevation: height,
                    },
                    4,
                );
        }
        const dais = 0.18;
        if (addTier(context, frame.rect(span(2.4, 5.4), [3.4, size - 3.4]), dais, 'boardConcrete')) {
            addLectern(
                context,
                {
                    position: frame.point(along(3.2), size / 2 - 2.4),
                    turns: frame.facingAlong(toEnd),
                    elevation: dais,
                },
                'boardConcrete',
            );
            addCastTable(
                context,
                {
                    position: frame.point(along(4.6), size / 2 + 1.8),
                    turns: frame.axis === 'x' ? 1 : 0,
                    elevation: dais,
                },
                [3.2, 0.9],
            );
        }
        const front = toEnd === 1 ? frame.startSide : frame.endSide;
        for (const [from, to] of [
            [3.6, 6.4],
            [6.6, 9.4],
            [9.6, 12.4],
        ])
            addWallPanel(context, front, [from, to], [1, 2.3], 'darkPaint', 'metalDark');
        addWallPanel(context, front, [5.8, 10.2], [2.7, 4.7], 'plaster', 'metalDark');
        addRibs(context, context.ceilingHeight, {
            axis: otherAxis(frame.axis),
            offset: 1.6,
            pitch: 3.2,
            width: 0.4,
            depth: 0.9,
            material: 'boardConcrete',
        });
        dimLights(context, 4, 0.3);
        scatter(context, random.integer(0, 1), [0.4, 0.4], (placement) => addAshStand(context, placement));
    },
};

/**
 * A council chamber: the chair on a dais at one end behind a desk, the clerk's table below, a horseshoe of
 * tables with a leather chair outside each arm, members facing the chair, and behind them a public gallery
 * of tip-up seats raked in two steps behind a steel rail. Daylight, when it comes, falls from a clerestory.
 */
const councilChamber: Archetype = {
    zone: 'brutalist',
    label: 'Council chamber',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        const daylit = maybeDaylight(context, 0.65, {
            walls: 2,
            glass: ['backlitMilk', 'backlitReeded'],
            layout: 'clerestory',
            frame: 'concrete',
        });
        const middle = size / 2;
        const frame = axisFrame(preferredAxis(context));
        const toEnd = random.chance(0.5) ? 1 : -1;
        // Distances run from the chair's wall, whichever end of the axis that is.
        const span = (from: number, to: number): Vec2 => (toEnd === 1 ? [from, to] : [size - to, size - from]);
        const along = (distance: number): number => (toEnd === 1 ? distance : size - distance);
        const toChair = frame.facingAlong(-toEnd as 1 | -1);
        const acrossTurns = frame.axis === 'x' ? 1 : 0;
        const dais = 0.3;
        if (addTier(context, frame.rect(span(1.2, 3.6), [4.4, size - 4.4]), dais, 'hallAggregate')) {
            addCastTable(
                context,
                { position: frame.point(along(2.9), middle), turns: acrossTurns, elevation: dais },
                [2.8, 0.9],
            );
            addCouncilChair(context, {
                position: frame.point(along(1.9), middle),
                turns: frame.facingAlong(toEnd),
                elevation: dais,
            });
        }
        if (context.placement.claim(frame.rect(span(3.9, 5.3), [middle - 1.3, middle + 1.3]))) {
            addCastTable(context, { position: frame.point(along(4.9), middle), turns: acrossTurns }, [1.8, 0.8]);
            addCouncilChair(context, { position: frame.point(along(4.2), middle), turns: frame.facingAlong(toEnd) });
        }
        const table = frame.rect(span(5.9, 10.9), [middle - 3.5, middle + 3.5]);
        if (context.placement.claim(table)) {
            const centre = frame.point(along(8), middle);
            addHorseshoeTable(context, { position: centre, turns: toChair }, 5.4);
            // Outside the back and the two arms, as local places of the horseshoe facing its table.
            const places: [Vec2, QuarterTurns][] = [
                ...[-2, -1, 0, 1, 2].map((x): [Vec2, QuarterTurns] => [[x, -2.4], 0]),
                ...[-0.5, 0.5, 1.5].flatMap((z): [Vec2, QuarterTurns][] => [
                    [[-3.2, z], 1],
                    [[3.2, z], 3],
                ]),
            ];
            context.withFrame({ position: centre, turns: toChair }, () => {
                for (const [position, turns] of places)
                    if (random.chance(0.85))
                        addCouncilChair(context, { position, turns, pose: { yaw: random.range(-0.4, 0.4) } });
            });
        }
        // The upper step only where the lower one stands to climb by.
        const tiers: [Vec2, number][] = [
            [[11.5, 12.9], 0.3],
            [[12.9, 14.3], 0.6],
        ];
        let gallery = 0;
        for (const [distances, height] of tiers) {
            if (!addTier(context, frame.rect(span(...distances), [3.4, size - 3.4]), height, 'boardConcrete')) break;

            gallery++;
            for (const side of [-1, 1])
                addLectureRow(
                    context,
                    {
                        position: frame.point(along((distances[0] + distances[1]) / 2 + 0.2), middle + side * 2.25),
                        turns: toChair,
                        elevation: height,
                    },
                    6,
                );
        }
        for (const [from, to] of gallery
            ? [
                  [3.4, middle - 0.6],
                  [middle + 0.6, size - 3.4],
              ]
            : [])
            addRailing(context, frame.point(along(11.1), from), frame.point(along(11.1), to), 0, {
                height: 1,
                material: 'metalDark',
                postSpacing: 1.5,
            });
        dimLights(context, 5.4, daylit ? 0.6 : 0.2);
        if (random.chance(0.4) && context.placement.claim(rectAround([2, 2], 0.9)))
            addNoticeBoard(context, { position: [2, 2], turns: 0 });
    },
};

/**
 * A concourse whose walls are clerestory, a band of glass under the roof on every side: nothing in it but
 * long benches, troughs of planting, a noticeboard and one monument, and the light coming down evenly on
 * the floor from nowhere. The lamps are mostly off.
 */
const clerestoryConcourse: Archetype = {
    zone: 'brutalist',
    label: 'Clerestory concourse',
    weight: 1.8,
    build: (context) => {
        const { random } = context;
        const glass = random.pick(['backlitMilk', 'backlitReeded', 'backlitPanes', 'backlitGlassBlock'] as const);
        maybeDaylight(context, 1, { walls: 4, glass, layout: 'clerestory', frame: 'concrete', strength: 1.3 });
        alongSolidWalls(context, 4.4, [3, 1], (position, turns) => {
            const roll = random.next();
            if (roll < 0.4) addTrough(context, { position, turns }, 3);
            else if (roll < 0.7) addCastBench(context, { position, turns }, random.pick([2, 2.4, 3]));
        });
        scatter(context, random.integer(2, 5), [1, 0.3], (placement) => addCastBench(context, placement, 2.4), 0.8);
        scatter(context, random.integer(0, 1), [0.9, 0.1], (placement) => addNoticeBoard(context, placement));
        if (random.chance(0.5))
            addArtwork(context, random, random.chance(0.4) ? 'colossal' : 'large', { clearance: 1.2 });
        dimLights(context, 5.4, 0.5);
    },
};

/**
 * An exhibition hall: rows of cast plinths each bearing a glass case with one small thing in it, a few
 * statues on the walls, and strips of sky cut between deep beams, throwing a slow bar of light down the aisles.
 */
const exhibitionHall: Archetype = {
    zone: 'brutalist',
    label: 'Exhibition hall',
    weight: 1.5,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        addCeilingBeams(context, { x0: 0, z0: 0, x1: size, z1: size }, [frame.axis], {
            spacing: 5.33,
            width: 0.5,
            depth: 1.2,
            material: 'boardConcrete',
        });
        for (const across of [5.33, 10.67])
            if (random.chance(0.8))
                addSkylight(context, frame.rect([0.8, size - 0.8], [across - 0.8, across + 0.8]), {
                    mullionSpacing: 2.5,
                    shaftHeight: 2,
                });
        for (const along of gridCenters(size, 3.2))
            for (const by of [4.5, size - 4.5]) {
                const position = frame.point(along, by);
                if (random.chance(0.8) && context.placement.claim(rectAround(position, 0.8)))
                    addShowcase(context, { position, turns: random.pick([0, 1, 2, 3]) });
            }
        linePlinths(context, random, random.integer(1, 3), 'small');
        dimLights(context, 5.4, 0.45);
    },
};

/**
 * A waffle hall: a two-way slab of square coffers 1.6 m across, ribs of bush-hammered concrete between
 * them, carried on square columns 8 m apart whose heads flare into solid drop panels. Some coffers glow as
 * luminous panels, the rest are dark. The ceiling is 4 to 5 m up where a stair does not climb through.
 */
const waffleHall: Archetype = {
    zone: 'brutalist',
    label: 'Waffle hall',
    weight: 1.5,
    build: (context) => {
        const { random, size } = context;
        const top = lowerCeiling(context, random.pick([4.4, 5.2]));
        const columns = [4, 12];
        for (const axis of ['x', 'z'] as const)
            addRibs(context, top, { axis, offset: 0.8, pitch: 1.6, width: 0.18, depth: 0.55, material: 'hallRibbed' });
        for (const x of columns)
            for (const z of columns) {
                addColumn(context, [x, z], { style: 'bare', radius: 0.4, material: 'hallBush' });
                context.mesh.box('hallBush', [x - 1.2, top - 0.7, z - 1.2], [x + 1.2, top, z + 1.2], ['top']);
            }
        const nearColumn = (at: number): boolean => columns.some((column) => Math.abs(at - column) < 1.8);
        const coffers = Array.from({ length: Math.floor(size / 1.6) - 1 }, (_, index) => 1.6 * (index + 1)).flatMap(
            (x) => Array.from({ length: Math.floor(size / 1.6) - 1 }, (_, index): Vec2 => [x, 1.6 * (index + 1)]),
        );
        const lit = random
            .shuffle(coffers.filter(([x, z]) => !(nearColumn(x) && nearColumn(z))))
            .slice(0, random.integer(3, 6));
        for (const [x, z] of lit)
            addBacklitCeiling(context, rectAround([x, z], 0.66), top, {
                glass: random.pick(['backlitLaylight', 'backlitMilk'] as const),
                frame: 'metalDark',
                strength: 0.9,
            });
        scatter(context, random.integer(1, 3), [1, 0.3], (placement) => addCastBench(context, placement, 2.4), 0.8);
        leftBehind(context, random.integer(1, 3));
    },
};

/**
 * A light well: a courtyard shaft open to the sky over its middle, troughs of planting round it holding
 * hedges and a tree, benches facing the light, and the walls of the building rising round it without a window.
 */
const brutalistLightWell: Archetype = {
    zone: 'brutalist',
    label: 'Light court',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        const middle = size / 2;
        addSkylight(context, rectAround([middle, middle], 3.6), { mullionSpacing: 3, shaftHeight: 3 });
        for (const sign of [-1, 1] as const) {
            for (const along of [-1.8, 1.8]) {
                const position: Vec2 = [middle + along, middle + sign * 3.9];
                if (context.placement.claim(rectAround(position, 1.6, 0.5)))
                    addTrough(context, { position, turns: sign > 0 ? 2 : 0 }, 3);
            }
        }
        scatter(
            context,
            random.integer(2, 4),
            [0.4, 0.4],
            (placement) => addPlant(context, placement, random.range(1.3, 1.9)),
            0.6,
        );
        scatter(context, random.integer(1, 3), [1.2, 0.3], (placement) => addCastBench(context, placement, 2.4), 0.7);
        addPlant(context, { position: [middle, middle], turns: 0 }, random.range(1.4, 1.9));
        leftBehind(context, random.integer(0, 2));
    },
};

/**
 * A field of monoliths: black slabs standing in a grid on the bare floor, no two the same height, a few
 * of them gone soft at the top as if the stone were still setting.
 */
const monolithField: Archetype = {
    zone: 'brutalist',
    label: 'Monolith field',
    weight: 0.8,
    build: (context) => {
        const { random, size } = context;
        for (const x of gridCenters(size, 4))
            for (const z of gridCenters(size, 4)) {
                if (random.chance(0.3)) continue;

                const position: Vec2 = [x + random.range(-0.4, 0.4), z + random.range(-0.4, 0.4)];
                if (!context.placement.claim(rectAround(position, 1.0))) continue;

                addMonolith(
                    context,
                    {
                        position,
                        turns: randomTurns(random),
                        decay: random.chance(0.35) ? randomPropDecay(random) : 'whole',
                    },
                    random.range(2.4, 6),
                    random.pick(['obsidian', 'basalt', 'hallBushDark'] as const),
                );
            }
        dimLights(context, 5.4, 0.6);
    },
};

/** The face of the wall at `side`, as {@link Face} gives one, for laying things up it. */
const wallFace = (context: ChunkContext, side: Side): Face => ({
    at: (along, height, out) => wallFacePoint(side, along, height, out),
    normal: wallFaceNormal(side),
    length: context.size,
});

/**
 * Doorways high in `face` between `bottom` and `top`, each a dark reveal with a pale light inside, opening
 * from rooms no stair reaches.
 */
const highDoorways = (context: ChunkContext, face: Face, [bottom, top]: Vec2): void => {
    const { random, mesh } = context;
    for (let door = random.integer(2, 4); door > 0; door--) {
        const along = random.range(1, face.length - 2.2);
        const y = random.range(bottom, top - 2.6);
        mesh.box('darkPaint', face.at(along, y, -0.02), face.at(along + 1.2, y + 2.3, 0.03));
        mesh.box('hallBush', face.at(along - 0.3, y - 0.3, 0), face.at(along + 1.5, y, 0.9));
        if (random.chance(0.6))
            mesh.box('paleWindow', face.at(along + 0.1, y + 0.1, 0.031), face.at(along + 1.1, y + 0.5, 0.04));
    }
};

/**
 * A bridge shaft: the floor gives way to a shaft falling thirty-six metres to a pale glow, a walk round its
 * rim and one heavy bridge across it, its deck carried on a deep beam with chamfered haunches at both
 * ends. Flights of steps zigzag up the walls above and down the shaft below, pipes run down its sides,
 * doorways open high in the walls onto rooms no stair reaches, and the day falls in from far overhead.
 */
const bridgeShaft: Archetype = {
    zone: 'brutalist',
    label: 'Bridge shaft',
    takesStairs: false,
    weight: 1.1,
    build: (context) => {
        const { size, random, mesh } = context;
        context.raiseCeiling(random.pick([26, 30, 34]));
        const frame = axisFrame(preferredAxis(context));
        const ring = random.range(2.7, 3.1);
        const hole = rectOf(ring, ring, size - ring, size - ring);
        const depth = 36;
        context.floorHoles.push(hole);
        context.placement.reserve(expandRect(hole, 0.3));
        const outline = cornersOf(hole);
        mesh.wall('boardConcrete', outline, [-depth, 0], signedArea(outline) > 0 ? 1 : -1, { closed: true });

        const at = size / 2 + random.range(-1.5, 1.5);
        const gap: Vec2 = [at - 1.2, at + 1.2];
        const deck = frame.rect([ring - 0.4, size - ring + 0.4], gap);
        guardRim(context, hole, 0, { [frame.startSide]: [gap], [frame.endSide]: [gap] });
        addSlab(context, cornersOf(deck), 0.03, {
            thickness: 0.7,
            material: 'polishedConcrete',
            sideMaterial: 'boardConcrete',
            guard: { style: 'parapet', material: 'boardConcrete', height: 1 },
            openEdges: frame.axis === 'x' ? [1, 3] : [0, 2],
        });
        const beam = frame.rect([ring, size - ring], [at - 0.7, at + 0.7]);
        mesh.box('boardConcrete', [beam.x0, -1.9, beam.z0], [beam.x1, -0.67, beam.z1], ['top']);
        for (const end of [ring, size - ring]) {
            const inward = end === ring ? 1 : -1;
            const [x, z] = frame.point(end + inward * 0.9, at);
            const tilt = inward * 0.6;
            mesh.orientedBox(
                'boardConcrete',
                [x, -1.6, z],
                frame.axis === 'x' ? [2.2, 1.2, 1.4] : [1.4, 1.2, 2.2],
                frame.axis === 'x' ? [0, 0, tilt] : [-tilt, 0, 0],
            );
        }

        const shaftFaces = random.shuffle(rectFaces(hole, 'in'));
        addWallFlights(context, shaftFaces[0], [-1.5, -depth + 6], 'boardConcrete');
        const walls = random.shuffle(solidSides(context));
        if (walls[0])
            addWallFlights(context, wallFace(context, walls[0]), [context.ceilingHeight - 2, 5], 'boardConcrete');
        for (const side of walls.slice(1))
            highDoorways(context, wallFace(context, side), [6, context.ceilingHeight - 3]);
        for (const face of shaftFaces.slice(1, 3)) highDoorways(context, face, [-depth + 10, -4]);
        for (let pipe = random.integer(3, 5); pipe > 0; pipe--) {
            const face = random.pick(shaftFaces);
            const along = random.range(0.5, face.length - 0.5);
            mesh.tube('metalDark', face.at(along, -0.4, 0.3), face.at(along, -depth, 0.3), random.range(0.12, 0.3), 8);
        }
        addGlow(context, 'chasmGlow', { lightPosition: [size / 2, 3 - depth, size / 2], candela: 46 }, (slot) =>
            mesh.level(slot, hole, -depth),
        );
        addSkylight(context, expandRect(hole, -0.5), { mullionSpacing: 4, shaftHeight: 2.5 });
    },
};

export const brutalistHallArchetypes = {
    brutalistLectureTheatre,
    councilChamber,
    clerestoryConcourse,
    exhibitionHall,
    waffleHall,
    brutalistLightWell,
    monolithField,
    bridgeShaft,
} satisfies Record<string, Archetype>;
