import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addGlow, addTroffer } from '../../construction/elements/lighting';
import { addSlab } from '../../construction/elements/organic';
import { addColumn, addSkylight } from '../../construction/elements/structure';
import { addCeilingBeams } from '../../construction/elements/vaults';
import { signedArea } from '../../construction/MeshBatcher';
import { addCastBench } from '../../construction/props/castProps';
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
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { addArtwork, linePlinths } from '../artworks';
import type { Archetype } from './archetype';
import { leftBehind } from './brutalist';
import { addTier, alongSolidWalls, maybeDaylight, scatter } from './grandKit';
import { addWallFlights, cornersOf, type Face, guardRim, rectFaces } from './megastructureParts';
import { axisFrame, gridCenters, preferredAxis, randomTurns, solidSides } from './recipes';

/** A few troffers over the hall, dead as often as not, left off where the day already lights it. */
const dimLights = (context: ChunkContext, spacing: number, deadOdds: number): void => {
    for (const x of gridCenters(context.size, spacing))
        for (const z of gridCenters(context.size, spacing)) {
            const dead = context.lampsOffAt([x, z]) || context.random.chance(deadOdds);
            addTroffer(context, [x, z], 'x', dead ? 'dead' : 'lit');
        }
};

/**
 * A lecture theatre: seats bolted to the concrete in rows, each row a step higher than the one before,
 * an aisle down the middle, and below them a lectern and a blank screen. A windowless room, lit by troffers.
 */
const lectureTheatre: Archetype = {
    zone: 'brutalist',
    label: 'Lecture theatre',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const toEnd = random.chance(0.5) ? 1 : -1;
        const tiers = 5;
        for (let tier = 0; tier < tiers; tier++) {
            const along: Vec2 =
                toEnd === 1
                    ? [6.4 + tier * 1.35, 6.4 + (tier + 1) * 1.35]
                    : [size - 6.4 - (tier + 1) * 1.35, size - 6.4 - tier * 1.35];
            const height = (tier + 1) * 0.3;
            const rect = frame.rect(along, [3.4, size - 3.4]);
            if (!addTier(context, rect, height, 'hallAggregate')) break;
            const middle = (along[0] + along[1]) / 2;
            for (const [from, to] of [
                [3.8, size / 2 - 0.8],
                [size / 2 + 0.8, size - 3.8],
            ]) {
                const count = Math.floor((to - from) / 0.55);
                if (count < 2) continue;

                addLectureRow(
                    context,
                    {
                        position: frame.point(middle - 0.1, (from + to) / 2),
                        turns: frame.facingAlong(-toEnd as 1 | -1),
                        elevation: height,
                    },
                    count,
                );
            }
        }
        addLectern(
            context,
            {
                position: frame.point(toEnd === 1 ? 4.2 : size - 4.2, size / 2 - 2),
                turns: frame.facingAlong(toEnd as 1 | -1),
            },
            'boardConcrete',
        );
        dimLights(context, 4, 0.3);
        scatter(context, random.integer(0, 2), [0.4, 0.4], (placement) => addAshStand(context, placement));
    },
};

/**
 * A council chamber: a horseshoe of long tables with a leather chair at every place, a public gallery of
 * tip-up seats on a step behind a rail of steel, a high clerestory of frosted glass and a flag-pole socket.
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
        const table = rectAround([middle, middle], 3.4);
        if (context.placement.claim(table)) {
            addHorseshoeTable(context, { position: [middle, middle - 0.5], turns: frame.axis === 'x' ? 0 : 1 }, 5.4);
            for (let seat = 0; seat < 9; seat++) {
                const angle = Math.PI * (0.15 + (seat / 8) * 0.7);
                const position: Vec2 = [
                    middle + Math.cos(angle) * 2.4 * (frame.axis === 'x' ? -1 : 1),
                    middle - 1.2 - Math.sin(angle) * 1.2,
                ];
                if (random.chance(0.85))
                    addCouncilChair(context, {
                        position,
                        turns: random.pick([0, 1, 2, 3]),
                        pose: { yaw: random.range(-0.5, 0.5) },
                    });
            }
        }
        const gallery = frame.rect([size - 5.4, size - 3.2], [3.4, size - 3.4]);
        if (addTier(context, gallery, 0.3, 'boardConcrete'))
            addLectureRow(
                context,
                { position: frame.point(size - 4, size / 2), turns: frame.facingAlong(-1), elevation: 0.3 },
                12,
            );
        dimLights(context, 5.4, daylit ? 0.6 : 0.2);
        if (random.chance(0.4)) addNoticeBoard(context, { position: [2, 2], turns: 0 });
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
 * A waffle hall: a slab of deep square coffers over the whole room carried on mushroom columns, a few coffers
 * glowing with daylight from a laylight above, the rest dark.
 */
const waffleHall: Archetype = {
    zone: 'brutalist',
    label: 'Waffle hall',
    weight: 1.5,
    build: (context) => {
        const { random, size, ceilingHeight } = context;
        addCeilingBeams(context, { x0: 0, z0: 0, x1: size, z1: size }, ['x', 'z'], {
            spacing: 4,
            width: 0.4,
            depth: 1.2,
            material: 'hallRibbed',
        });
        for (const x of [4, 12])
            for (const z of [4, 12]) {
                addColumn(context, [x, z], { style: 'shaft', radius: 0.5, material: 'hallBush' });
                context.mesh.box(
                    'hallBush',
                    [x - 1.1, ceilingHeight - 0.9, z - 1.1],
                    [x + 1.1, ceilingHeight - 0.6, z + 1.1],
                    ['top'],
                );
            }
        const coffers = gridCenters(size, 4);
        for (const x of coffers)
            for (const z of coffers)
                if (random.chance(0.28))
                    addBacklitCeiling(context, { x0: x - 1.5, z0: z - 1.5, x1: x + 1.5, z1: z + 1.5 }, ceilingHeight, {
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
const lightWell: Archetype = {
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
    lectureTheatre,
    councilChamber,
    clerestoryConcourse,
    exhibitionHall,
    waffleHall,
    lightWell,
    monolithField,
    bridgeShaft,
} satisfies Record<string, Archetype>;
