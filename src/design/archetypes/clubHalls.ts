import type { ChunkContext } from '../../construction/ChunkContext';
import { addPlatform } from '../../construction/elements/platforms';
import {
    addDancer,
    addDiscoFloor,
    addDjBooth,
    addLaserFan,
    addLedWall,
    addMirrorBall,
    addMovingHead,
    addSmokeBank,
    addSpeakerStack,
    addStrobe,
    addTruss,
    clubBlink,
    clubColors,
    dancingPoses,
    type LaserMaterial,
    laserMaterials,
} from '../../construction/props/clubProps';
import type { FigureCrowd } from '../../construction/props/figures';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { Archetype } from './archetype';
import { innerRect, scatterIn, sideStrip } from './cityRecipes';
import { raisedCeiling } from './levels';
import { type AxisFrame, axisFrame, layTrails, preferredAxis, solidSides, turnsToward } from './recipes';

/** Raises the hall to one of `heights`, or higher where a raised opening asks for it, and returns it. */
const raiseHall = (context: ChunkContext, heights: readonly number[]): number => {
    const height = Math.max(context.random.pick(heights), raisedCeiling(context, 4));
    context.raiseCeiling(height);
    return height;
};

/**
 * A scatter of dancers in `area`, each caught in one of the floor's few moves and turned any way: towards
 * `focus` now and then, as a crowd faces the stage.
 */
export const dancersIn = (
    context: ChunkContext,
    area: Rect,
    count: number,
    { focus, elevation, crowd }: { focus?: Vec2; elevation?: number; crowd?: FigureCrowd } = {},
): number =>
    scatterIn(
        context,
        area,
        count,
        0.45,
        (position) => {
            const { random } = context;
            const yaw =
                focus && random.chance(0.65)
                    ? Math.atan2(focus[0] - position[0], focus[1] - position[1]) + random.range(-0.5, 0.5)
                    : random.range(0, Math.PI * 2);
            addDancer(
                context,
                { position, turns: 0, pose: { yaw }, ...(elevation === undefined ? {} : { elevation }) },
                random.pick(dancingPoses),
                crowd,
            );
        },
        count * 9,
    );

/** Rigging hangs from the ceiling of a hall this far below it, to the truss's middle. */
const rigDrop = 1.9;

/** A truss between two points of a hall, hung from the ceiling on thin cables every few metres. */
const hangTruss = (context: ChunkContext, from: Vec3, to: Vec3): void => {
    addTruss(context, from, to);
    const length = Math.hypot(to[0] - from[0], to[2] - from[2]);
    const hangers = Math.max(2, Math.round(length / 4));
    for (let hanger = 0; hanger < hangers; hanger++) {
        const t = (hanger + 0.5) / hangers;
        const [x, z] = [from[0] + (to[0] - from[0]) * t, from[2] + (to[2] - from[2]) * t];
        context.mesh.tube('clubTruss', [x, from[1] + 0.15, z], [x, context.ceilingHeight, z], 0.012, 4);
    }
};

/** Moving heads along a truss, each thrown at a different patch of the floor, stepping through the colours. */
const headsAlong = (context: ChunkContext, from: Vec3, to: Vec3, count: number, mark: number): void => {
    const { random, size } = context;
    for (let head = 0; head < count; head++) {
        const t = (head + 0.5) / count;
        const x = from[0] + (to[0] - from[0]) * t;
        const z = from[2] + (to[2] - from[2]) * t;
        const target: Vec3 = [
            Math.min(size - 1.5, Math.max(1.5, x + random.range(-4, 4))),
            0,
            Math.min(size - 1.5, Math.max(1.5, z + random.range(-4, 4))),
        ];
        addMovingHead(context, [x, from[1] - 0.2, z], target, { shift: mark + head });
    }
};

/** Points of a hall's frame as chunk positions at `height`. */
const atHeight = (frame: AxisFrame, along: number, across: number, height: number): Vec3 => {
    const [x, z] = frame.point(along, across);
    return [x, height, z];
};

/** The floor plane heading, in radians, from `from` towards `to`. */
const headingTo = (from: Vec3, to: Vec2): number => Math.atan2(to[0] - from[0], to[1] - from[1]);

/** Speaker stacks in the hall's corners, facing the middle, where the floor is free. */
const cornerSpeakers = (context: ChunkContext, inset: number, tiers: number): void => {
    const { size } = context;
    const middle: Vec2 = [size / 2, size / 2];
    for (const [x, z] of [
        [inset, inset],
        [size - inset, inset],
        [inset, size - inset],
        [size - inset, size - inset],
    ] as Vec2[]) {
        if (!context.clearOfStairs(rectAround([x, z], 1.2)) || !context.placement.claim(rectAround([x, z], 0.8)))
            continue;

        const turns = turnsToward([middle[0] - x, middle[1] - z]);
        addSpeakerStack(context, { position: [x, z], turns }, tiers);
    }
};

/** A DJ's table backed against the far end of the hall, facing down it, where there is room. */
const boothAtEnd = (context: ChunkContext, frame: AxisFrame, elevation?: number): void => {
    const { size } = context;
    const rect = frame.rect([size - 4.4, size - 2.2], [5.6, 10.4]);
    if (!context.clearOfStairs(rect) || !context.placement.claim(rect)) return;

    addDjBooth(context, {
        position: frame.point(size - 3.2, size / 2),
        turns: frame.facingAlong(-1),
        ...(elevation === undefined ? {} : { elevation }),
    });
};

/**
 * A warehouse given to a rave: board-marked ceiling lost in smoke, black trusses across it hung with moving
 * heads, a fan of lasers sweeping the floor, speaker stacks in the corners, a DJ's table at the far end and a
 * crowd of pale figures caught mid-dance between.
 */
const warehouse: Archetype = {
    zone: 'club',
    label: 'Warehouse rave',
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        const ceiling = raiseHall(context, [9, 10, 11]);
        const frame = axisFrame(preferredAxis(context));
        const rig = ceiling - rigDrop;
        boothAtEnd(context, frame);
        cornerSpeakers(context, 1.6, 3);
        const trusses = [4.8, 11.2];
        trusses.forEach((across, index) => {
            const [from, to] = [atHeight(frame, 2.6, across, rig), atHeight(frame, size - 2.6, across, rig)];
            hangTruss(context, from, to);
            headsAlong(context, from, to, 3, index * 3);
            addStrobe(context, atHeight(frame, size / 2, across, rig - 0.2), clubBlink(index, 2, 2.6, 0.05));
            const origin = atHeight(frame, size / 2, across, rig - 0.35);
            const heading = headingTo(origin, frame.point(size / 2, size - across));
            const material: LaserMaterial = laserMaterials[(index * 2 + random.integer(0, 1)) % laserMaterials.length];
            addLaserFan(context, { origin, material, beams: 7, spread: 1.1, heading, tilt: 0.28, plane: 'vertical' });
            addLaserFan(context, {
                origin: atHeight(frame, size / 2 + 2, across, rig - 0.35),
                material: laserMaterials[(index + 1) % laserMaterials.length],
                beams: 7,
                spread: 1.5,
                heading: heading + 0.4,
                tilt: 0.22,
                plane: 'horizontal',
                periodSeconds: 2.6,
            });
        });
        const floor = frame.rect([4.2, size - 5.2], [3.6, 12.4]);
        dancersIn(context, floor, 11, { focus: frame.point(size - 3.2, size / 2) });
        addSmokeBank(context, innerRect(context, 0.5), [1.4, 2.8, 4.4]);
        context.addLight([size / 2, 3, size / 2], {
            color: clubColors[random.integer(0, 5)],
            candela: 16,
            behavior: { kind: 'pulse', periodSeconds: 0.9375, minimum: 0.25 },
        });
    },
};

/**
 * The main room: a DJ's island of a stage in the middle of a lit floor of tiles stepping through colours, a
 * wall of LED panels behind it where a wall is bare, a mirror ball over the floor, speakers either side of the
 * stage, a mezzanine along a solid wall reached by a stair, and the crowd round it all, turned to face the DJ.
 */
const mainRoom: Archetype = {
    zone: 'club',
    label: 'Main room',
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        const ceiling = raiseHall(context, [9, 10]);
        const frame = axisFrame(preferredAxis(context));
        const stageHeight = 1.1;
        const stage = frame.rect([size - 7.4, size - 2.6], [5.4, 10.6]);
        if (context.clearOfStairs(stage)) {
            addPlatform(context, stage, {
                height: stageHeight,
                material: 'clubFloor',
                sideMaterial: 'clubSpeaker',
                stairs: [
                    { side: frame.acrossSides[0], width: 1.8 },
                    { side: frame.acrossSides[1], width: 1.8 },
                ],
            });
            addDjBooth(context, {
                position: frame.point(size - 5.2, size / 2),
                turns: frame.facingAlong(-1),
                elevation: stageHeight,
            });
            for (const across of [6.2, 9.8])
                addSpeakerStack(
                    context,
                    { position: frame.point(size - 3.5, across), turns: frame.facingAlong(-1), elevation: stageHeight },
                    2,
                );
        }
        const endSide: Side = frame.endSide;
        if (solidSides(context).includes(endSide)) addLedWall(context, endSide, [3.4, size - 3.4], [1.8, 7.2]);
        const floor = frame.rect([2.8, size - 8.4], [3.6, 12.4]);
        if (context.clearOfStairs(floor)) addDiscoFloor(context, floor);
        const centre = frame.point(size / 2 - 2, size / 2);
        addMirrorBall(context, centre);
        mezzanine(context, frame);
        const rig = ceiling - rigDrop;
        for (const across of [3, size - 3]) {
            const [start, end] = [atHeight(frame, 2.4, across, rig), atHeight(frame, size - 2.4, across, rig)];
            hangTruss(context, start, end);
            headsAlong(context, start, end, 3, across > 8 ? 3 : 0);
            addLaserFan(context, {
                origin: atHeight(frame, size / 2, across, rig - 0.35),
                material: laserMaterials[random.integer(0, 3)],
                beams: 6,
                spread: 1.2,
                heading: headingTo(atHeight(frame, size / 2, across, rig), frame.point(size / 2, size / 2)),
                tilt: 0.3,
                plane: 'vertical',
                periodSeconds: 2.6,
            });
        }
        dancersIn(context, floor, 10, { focus: frame.point(size - 5.2, size / 2) });
        addSmokeBank(context, innerRect(context, 0.5), [1.6, 3.4]);
    },
};

/** A balcony along a solid wall, a stair up one end of it, and a few figures at its rail looking down, seen from afar. */
const mezzanine = (context: ChunkContext, frame: AxisFrame): void => {
    const side = frame.acrossSides.find((candidate) => solidSides(context).includes(candidate));
    if (!side) return;

    const strip = sideStrip(context, side, 2.6, [7.4, context.size - 3.2], 0.1);
    if (!context.clearOfStairs(strip) || !context.placement.isFree(strip)) return;

    const height = 2.4;
    addPlatform(context, strip, {
        height,
        material: 'clubFloor',
        sideMaterial: 'clubBlack',
        stairs: [{ side: frame.startSide, width: 1.8 }],
    });
    const rail = side === 'n' || side === 'w' ? 2.2 : context.size - 2.2;
    const [x, z] = side === 'n' || side === 's' ? [0, rail] : [rail, 0];
    for (let figure = 0; figure < 3; figure++) {
        const along = 9 + figure * 1.7;
        const position: Vec2 = side === 'n' || side === 's' ? [along, z] : [x, along];
        const focus: Vec2 = [context.size / 2, context.size / 2];
        const placement: PropPlacement = {
            position,
            turns: 0,
            elevation: height,
            pose: { yaw: Math.atan2(focus[0] - position[0], focus[1] - position[1]) },
        };
        addDancer(context, placement, context.random.pick(dancingPoses), 'packed');
    }
};

/**
 * A hall of lasers: projectors on the ceiling throwing fans of green, red, violet and cyan across the haze in
 * every direction, a mirror ball with its ring of spots wheeling on the floor, and dancers caught in the
 * crossing beams.
 */
const laserHall: Archetype = {
    zone: 'club',
    label: 'Laser hall',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        const ceiling = raiseHall(context, [9, 10]);
        const frame = axisFrame(preferredAxis(context));
        const high = ceiling - 1.2;
        const middle = size / 2;
        addMirrorBall(context, [middle, middle], 0.65);
        hangTruss(context, atHeight(frame, 2.4, middle, high), atHeight(frame, size - 2.4, middle, high));
        const corners: Vec2[] = [
            [2.2, 2.2],
            [size - 2.2, 2.2],
            [2.2, size - 2.2],
            [size - 2.2, size - 2.2],
        ];
        corners.forEach(([x, z], index) => {
            const origin: Vec3 = [x, high, z];
            const heading = headingTo(origin, [middle, middle]);
            context.mesh.tube('clubTruss', [x, high, z], [x, ceiling, z], 0.02, 4);
            addLaserFan(context, {
                origin,
                material: laserMaterials[index % laserMaterials.length],
                beams: 6,
                spread: 1.6,
                heading,
                tilt: 0.42,
                plane: 'horizontal',
                periodSeconds: index % 2 ? 1.8 : 2.6,
            });
            addLaserFan(context, {
                origin,
                material: laserMaterials[(index + 2) % laserMaterials.length],
                beams: 6,
                spread: 0.8,
                heading,
                tilt: 0.25,
                plane: 'vertical',
            });
        });
        for (const across of [middle - 3, middle + 3])
            addLaserFan(context, {
                origin: atHeight(frame, middle, across, high),
                material: random.pick(laserMaterials),
                beams: 6,
                spread: 2,
                heading: headingTo(
                    atHeight(frame, middle, across, high),
                    frame.point(middle, across < middle ? 0 : size),
                ),
                tilt: 0.12,
                plane: 'horizontal',
                periodSeconds: 2.6,
            });
        headsAlong(context, atHeight(frame, 2.4, middle, high), atHeight(frame, size - 2.4, middle, high), 4, 1);
        cornerSpeakers(context, 1.5, 2);
        dancersIn(context, innerRect(context, 3.4), 9);
        addSmokeBank(context, innerRect(context, 0.5), [1.2, 2.4, 3.8, 5.4]);
        context.addLight([middle, 2.6, middle], {
            color: 0x30ff80,
            candela: 14,
            behavior: { kind: 'pulse', periodSeconds: 1.5, minimum: 0.3 },
        });
    },
};

/**
 * A floor so crowded with frozen dancers that the way through it has to be felt for: figures shoulder to
 * shoulder, arms up, heads back, in every direction, under a strobe that chases across the ceiling.
 */
const packedFloor: Archetype = {
    zone: 'club',
    label: 'Packed floor',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        const ceiling = raiseHall(context, [8, 9]);
        const frame = axisFrame(preferredAxis(context));
        layTrails(context, [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)], 0.85);
        const rows = 6;
        for (let row = 0; row < rows; row++) {
            const across = 1.8 + (row * (size - 3.6)) / (rows - 1);
            for (const along of [3, 8, 13])
                addStrobe(
                    context,
                    atHeight(frame, along, across, ceiling - 0.6),
                    clubBlink(row + (along > 6 ? 2 : 0), 6, 1.8, 0.07),
                    { lit: row % 2 === 0 },
                );
        }
        cornerSpeakers(context, 1.4, 3);
        dancersIn(context, innerRect(context, 1.6), 17, { focus: [size / 2, size / 2], crowd: 'packed' });
        addSmokeBank(context, innerRect(context, 0.5), [1.1, 2.3, 3.6]);
    },
};

export const clubHallArchetypes = {
    clubWarehouse: warehouse,
    clubMainRoom: mainRoom,
    clubLaserHall: laserHall,
    clubPackedFloor: packedFloor,
} satisfies Record<string, Archetype>;
