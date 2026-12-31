import type { ChunkContext } from '../../construction/ChunkContext';
import { addTubeLight } from '../../construction/elements/lighting';
import {
    addColdGlass,
    addColdVent,
    addConsole,
    addCoolingPillar,
    addLinePrinter,
    addProcessor,
    addScreenWall,
    addTapeDrive,
    addTwinRack,
    consoleSize,
    driveColors,
    linePrinterSize,
    processorSize,
    rackSize,
    type ScreenPicture,
    screenWall,
    screenWallWidth,
    strewCards,
    tapeDriveSize,
} from '../../construction/props/mainframeProps';
import { addCableTray, addCrtMonitor, addDesk, addOfficeChair } from '../../construction/props/officeProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { middleOfSpan } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { cellWalls, type MazeEdge, treeOf } from './officeKit';
import {
    type AxisFrame,
    alongWall,
    axisFrame,
    ceilingLightGrid,
    fixtureState,
    footprintOf,
    preferredAxis,
    solidSides,
    turnsToward,
} from './recipes';

/** The maze: so many cells across, the share of its walls left out so that it runs in rings, and how many are glass. */
const maze = { across: 5, leftOut: 0.14, glassOdds: 0.22, mostGlass: 3, vents: 7, tubes: 6, terminals: 2 } as const;

/** Where a run of racks along a cell's wall starts and ends: short of the pillars at its ends, or at the edge wall. */
const runOf = (size: number, { from, to }: MazeEdge): { alongX: boolean; at: number; span: Vec2 } => {
    const alongX = from[1] === to[1];
    const [start, end] = alongX ? [from[0], to[0]] : [from[1], to[1]];
    const pillar = rackSize.depth / 2;
    const wall = worldConfig.wallHalfThickness + 0.02;
    return {
        alongX,
        at: alongX ? from[1] : from[0],
        span: [start <= 0.01 ? wall : start + pillar, end >= size - 0.01 ? size - wall : end - pillar],
    };
};

/** Stands a wall of the maze: a pane of cold glass, or racks shut back to back, left out wherever a doorway needs the floor. */
const standMazeWall = (context: ChunkContext, wall: MazeEdge, isGlass: boolean): boolean => {
    const { alongX, at, span } = runOf(context.size, wall);
    const length = span[1] - span[0];
    const placed = (along: number): PropPlacement => ({
        position: alongX ? [along, at] : [at, along],
        turns: alongX ? 0 : 1,
    });
    if (isGlass) {
        const placement = placed(middleOfSpan(span));
        if (!context.placement.claim(footprintOf(placement, [length, 0.12]), { borderMargin: 0.1 })) return false;

        addColdGlass(context, placement, length);
        return true;
    }
    const count = Math.round(length / rackSize.width);
    const width = length / count;
    let stands = false;
    for (let rack = 0; rack < count; rack++) {
        const placement = placed(span[0] + (rack + 0.5) * width);
        const footprint = footprintOf(placement, [width - 0.01, rackSize.depth]);
        if (!context.placement.claim(footprint, { borderMargin: 0.1 })) continue;

        addTwinRack(context, placement, width);
        stands = true;
    }
    return stands;
};

/** A desk at the blind end of a way, its screen still on, turned to whoever comes down it. */
const addTerminal = (context: ChunkContext, middle: Vec2, [dx, dz]: Vec2): boolean => {
    const { placement } = context;
    const desk: PropPlacement = {
        position: [middle[0] + dx * 0.72, middle[1] + dz * 0.72],
        turns: turnsToward([-dx, -dz]),
    };
    if (!placement.claim(footprintOf(desk, [1.3, 0.62]))) return false;

    addDesk(context, desk, 1.2, 0.6, { screen: true });
    addCrtMonitor(context, desk, true);
    context.addLight([desk.position[0] - dx * 0.4, 1.15, desk.position[1] - dz * 0.4], {
        color: 0x7fb4ff,
        candela: 3,
        behavior: steadyLight,
    });
    const chair: PropPlacement = { position: [middle[0], middle[1]], turns: turnsToward([dx, dz]), pose: { yaw: 0.5 } };
    if (placement.claim(footprintOf(chair, [0.6, 0.6]))) addOfficeChair(context, chair, 'task');
    return true;
};

/** The middle of one cell of the maze. */
const middleOf = (size: number, index: number): Vec2 => {
    const cell = size / maze.across;
    return [(Math.floor(index / maze.across) + 0.5) * cell, ((index % maze.across) + 0.5) * cell];
};

/** Stands every wall of the maze that is no way through, and a pillar wherever one of them ends inside the room. */
const standMaze = (context: ChunkContext, walls: readonly MazeEdge[]): void => {
    const { random, size, placement } = context;
    const corners = new Map<string, Vec2>();
    let panes = 0;
    for (const wall of walls) {
        const isGlass = panes < maze.mostGlass && random.chance(maze.glassOdds);
        if (!standMazeWall(context, wall, isGlass)) continue;

        if (isGlass) panes++;
        for (const end of [wall.from, wall.to])
            if (Math.min(...end) > 0.01 && Math.max(...end) < size - 0.01) corners.set(end.join(), end);
    }
    for (const corner of corners.values())
        if (placement.claim(rectAround(corner, rackSize.depth / 2 - 0.01))) addCoolingPillar(context, corner);
};

/** Puts a desk at the ends of a few of the ways that lead nowhere, and returns the cells they stand in. */
const furnishBlindEnds = (
    context: ChunkContext,
    cells: readonly number[],
    ways: ReadonlySet<MazeEdge>,
): Set<number> => {
    const furnished = new Set<number>();
    for (const index of cells) {
        const out = [...ways].filter(({ cells: pair }) => pair.includes(index));
        if (furnished.size >= maze.terminals || out.length !== 1) continue;

        const before = out[0].cells.find((other) => other !== index) ?? index;
        const [from, to] = [middleOf(context.size, before), middleOf(context.size, index)];
        if (addTerminal(context, to, [Math.sign(to[0] - from[0]), Math.sign(to[1] - from[1])])) furnished.add(index);
    }
    return furnished;
};

/**
 * A maze of racks taller than anyone, most of its ways blind: machines on every side, their lamps blinking, a pillar
 * breathing cold at every corner. Here and there a wall is glass, and shows the way on without letting anyone take it.
 */
const rackMaze: Archetype = {
    zone: 'mainframe',
    label: 'Maze of racks',
    weight: 4,
    holdsOddities: false,
    build: (context) => {
        const { random, size } = context;
        const cell = size / maze.across;
        const walls = cellWalls(maze.across, cell);
        const ways = treeOf(random, maze.across, walls);
        for (const wall of walls) if (random.chance(maze.leftOut)) ways.add(wall);
        standMaze(
            context,
            walls.filter((wall) => !ways.has(wall)),
        );
        // The desks at the ends of the blind ways come before the racks along the walls, or those would take their floor.
        const cells = random.shuffle(Array.from({ length: maze.across ** 2 }, (_, index) => index));
        const furnished = furnishBlindEnds(context, cells, ways);
        for (const side of solidSides(context))
            if (random.chance(0.9))
                alongWall(context, side, rackSize.width, [rackSize.width, rackSize.depth], (position, turns) =>
                    addTwinRack(context, { position, turns }),
                );

        const dark = cells.filter((index) => !furnished.has(index)).map((index) => middleOf(size, index));
        for (const at of dark.slice(0, maze.vents)) addColdVent(context, at);
        for (const at of dark.slice(maze.vents, maze.vents + maze.tubes)) {
            const state = fixtureState(random, { flickering: 0.16, dead: 0.3 }, context.blackoutAt(at));
            addTubeLight(context, at, random.chance(0.5) ? 'x' : 'z', state);
        }
        for (const line of [2, 3]) addCableTray(context, [line * cell, 0.6], [line * cell, size - 0.6], 0.3);
        for (const [x, z] of dark.slice(0, 3)) context.addEmitter('serverRack', [x, 1.4, z]);
    },
};

/** What every screen of a wall shows, where they all show one thing. */
const oneThing = { waiting: 3, corridor: 2.5, snow: 2, someone: 1, face: 0.7 } satisfies Partial<
    Record<ScreenPicture, number>
>;

/** Rows of consoles before the screens, `far` from them, each with a chair pushed back from it. */
const standConsoles = (
    context: ChunkContext,
    frame: AxisFrame,
    at: number,
    sign: 1 | -1,
    only?: ScreenPicture,
): void => {
    const { random, size } = context;
    for (const [far, offsets] of [
        [3.3, [-2.6, 0, 2.6]],
        [6.3, [-3.9, -1.3, 1.3, 3.9]],
    ] as const)
        for (const offset of offsets) {
            const desk: PropPlacement = {
                position: frame.point(at + sign * far, size / 2 + offset),
                turns: frame.facingAlong(sign),
            };
            if (random.chance(0.08) || !context.placement.claim(footprintOf(desk, consoleSize))) continue;

            addConsole(context, desk, only);
            const chair: PropPlacement = {
                position: frame.point(
                    at + sign * (far + random.range(0.85, 1.1)),
                    size / 2 + offset + random.range(-0.3, 0.3),
                ),
                turns: frame.facingAlong(sign === 1 ? -1 : 1),
                pose: { yaw: random.range(-0.7, 0.7) },
            };
            if (context.placement.claim(footprintOf(chair, [0.6, 0.6]))) addOfficeChair(context, chair, 'task');
        }
};

/**
 * A room that was for watching everything from: a wall of screens as wide as a street, all on, and rows of consoles turned
 * to it with nobody at them. Now and then every screen shows the same thing. Behind it is all that hangs off the back.
 */
const monitorWall: Archetype = {
    zone: 'mainframe',
    label: 'Wall of screens',
    weight: 2.4,
    build: (context) => {
        const { random, size, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const sign = random.pick([1, -1] as const);
        const at = sign > 0 ? 4.9 : size - 4.9;
        const only = random.chance(0.25) ? random.weighted(oneThing) : undefined;
        const [back, front] = [at - sign * (screenWall.depth + 0.26), at + sign * 0.08];
        const half = screenWallWidth / 2;
        const floor = frame.rect([Math.min(back, front), Math.max(back, front)], [size / 2 - half, size / 2 + half]);
        if (placement.claim(floor)) {
            addScreenWall(context, { position: frame.point(at, size / 2), turns: frame.facingAlong(sign) }, only);
            context.addSight(frame.point(at + sign * 1.5, size / 2), 2.4, 'dreadful');
        }
        standConsoles(context, frame, at, sign, only);

        // What it all runs on, in the dark behind, with a way through the middle.
        for (let across = 3.2; across < size - 3; across += rackSize.width) {
            if (Math.abs(across - size / 2) < 0.8 || random.chance(0.12)) continue;

            const rack: PropPlacement = {
                position: frame.point(at - sign * 2.9, across),
                turns: frame.facingAlong(1),
            };
            if (placement.claim(footprintOf(rack, [rackSize.width - 0.01, rackSize.depth]))) addTwinRack(context, rack);
        }
        addCableTray(context, frame.point(at - sign * 1.6, 1.5), frame.point(at - sign * 1.6, size - 1.5), 0.3);
        for (const across of [4, size - 4]) addColdVent(context, frame.point(at - sign * 1.5, across));
        ceilingLightGrid(context, {
            kind: 'tube',
            spacing: 4,
            axis: frame.axis,
            odds: { flickering: 0.06, dead: 0.72 },
        });
    },
};

/** What stands between the banks of drives: the machine itself, the desk it was worked from and the printer it answered on. */
const standProcessor = (context: ChunkContext, frame: AxisFrame, color: MaterialKey): void => {
    const { random, size, placement } = context;
    const middle = size / 2;
    const processor: PropPlacement = { position: [middle, middle], turns: frame.axis === 'x' ? 0 : 1 };
    if (placement.claim(footprintOf(processor, processorSize))) {
        addProcessor(context, processor, color);
        context.addSight([middle, middle], 2.4);
    }
    const [deskEnd, printerEnd] = random.shuffle([-1, 1] as const);
    const desk: PropPlacement = {
        position: frame.point(middle + deskEnd * 3.9, middle),
        turns: frame.facingAlong(deskEnd),
    };
    if (placement.claim(footprintOf(desk, [1.6, 0.8]))) {
        addDesk(context, desk, 1.5, 0.75, { screen: true });
        addCrtMonitor(context, desk, true);
        const chair: PropPlacement = {
            position: frame.point(middle + deskEnd * 4.8, middle + random.range(-0.2, 0.2)),
            turns: frame.facingAlong(deskEnd === 1 ? -1 : 1),
            pose: { yaw: random.range(-0.6, 0.6) },
        };
        if (placement.claim(footprintOf(chair, [0.6, 0.6]))) addOfficeChair(context, chair, 'wooden');
    }
    const printer: PropPlacement = {
        position: frame.point(middle + printerEnd * 3.9, middle),
        turns: frame.facingAlong(printerEnd),
    };
    if (placement.claim(footprintOf(printer, [linePrinterSize[0], linePrinterSize[1] + 0.5])))
        addLinePrinter(context, printer, color);
    if (random.chance(0.6))
        strewCards(
            context,
            frame.point(middle + deskEnd * 2.6, middle + random.range(-1, 1)),
            1.4,
            random.integer(30, 90),
        );
};

/**
 * The hall of the first machines: banks of tape drives in one colour of enamel, most of them still winding back and forth,
 * and in the middle the processor they feed, counting on its lamps. It is bright, warm and tidy, and nobody has been in for
 * fifty years.
 */
const tapeHall: Archetype = {
    zone: 'mainframe',
    label: 'Tape hall',
    weight: 2.2,
    build: (context) => {
        const { random, size, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const color = random.pick(driveColors);
        context.finishIn({
            floor: 'raisedFloorPale',
            ceiling: 'ceilingTile',
            wallLower: 'frameTeak',
            wallUpper: 'frameEnamel',
        });
        for (const aisle of [3.9, size - 3.9])
            for (const sign of [-1, 1] as const)
                for (let along = 2.4; along < size - 2.2; along += tapeDriveSize[0] + 0.02) {
                    if (Math.abs(along - size / 2) < 1) continue;

                    const drive: PropPlacement = {
                        position: frame.point(along, aisle + sign * 1.45),
                        turns: frame.facingAcross(sign === 1 ? -1 : 1),
                    };
                    if (placement.claim(footprintOf(drive, tapeDriveSize)))
                        addTapeDrive(context, drive, color, random.chance(0.62));
                }
        standProcessor(context, frame, color);
        ceilingLightGrid(context, {
            kind: 'troffer',
            spacing: 4,
            axis: frame.axis,
            odds: { flickering: 0.08, dead: 0.3 },
        });
    },
};

export const mainframeArchetypes = { rackMaze, monitorWall, tapeHall } satisfies Record<string, Archetype>;
