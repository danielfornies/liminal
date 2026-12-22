import type { ChunkContext } from '../../construction/ChunkContext';
import { addPlatform } from '../../construction/elements/platforms';
import { addColumn } from '../../construction/elements/structure';
import { addDropCeiling } from '../../construction/elements/vaults';
import {
    addBlinder,
    addCo2Jet,
    addDancer,
    addDiscoFloor,
    addDjBooth,
    addLaserFan,
    addLedDots,
    addLedWall,
    addMirrorBall,
    addMovingHead,
    addPartySmoke,
    addSmokeBank,
    addSpeakerStack,
    addStrobe,
    addTruss,
    clubBlink,
    clubColors,
    clubCycle,
    dancingPoses,
    hystericalStyles,
    type LaserMaterial,
    laserMaterials,
} from '../../construction/props/clubProps';
import { type FigureCrowd, type FigurePose, type FigureStyle, figureHeightOf } from '../../construction/props/figures';
import { addFusedBodies, type FusedForm, fusedFootprint, fusedHeight } from '../../construction/props/fusedBodies';
import { addBarCounter } from '../../construction/props/salonProps';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import { chunkStrangeness, frayingOf } from '../strangeness';
import type { Archetype } from './archetype';
import { claimSpot, innerRect, scatterIn, sideStrip } from './cityRecipes';
import { raisedCeiling } from './levels';
import {
    type AxisFrame,
    axisFrame,
    claimAgainstRoomWall,
    footprintOf,
    layTrails,
    preferredAxis,
    solidSides,
    turnsToward,
} from './recipes';

/** Raises the hall to one of `heights`, or higher where a raised opening asks for it, and returns it. */
const raiseHall = (context: ChunkContext, heights: readonly number[]): number => {
    const height = Math.max(context.random.pick(heights), raisedCeiling(context, 4));
    context.raiseCeiling(height);
    return height;
};

/**
 * How far the club's crowd has lost itself, from a quarter where the world is plausible to all the way where
 * it frays most: how many of its dancers are cast strange, and how many have run together.
 */
export const hysteriaOf = (context: ChunkContext): number =>
    0.25 + 0.75 * frayingOf(chunkStrangeness(context.info.worldSeed, context.info.coordinates));

/**
 * The style a dancer in `pose` is cast in: now and then, as often as `strange` says, one of the dream's,
 * so long as it stands under the ceiling.
 */
export const dancerStyle = (context: ChunkContext, pose: FigurePose, strange: number): FigureStyle | undefined => {
    if (!context.random.chance(strange)) return undefined;

    const style = context.random.pick(hystericalStyles);
    return figureHeightOf(pose, style) < context.headroom - 0.15 ? style : undefined;
};

/** The heading on the floor plane, in radians, from `from` towards `to` (0 along +z, π/2 along +x). */
export const headingTo = (from: Vec2, to: Vec2): number => Math.atan2(to[0] - from[0], to[1] - from[1]);

/**
 * A scatter of dancers in `area`, each caught in one of the floor's few moves and turned any way: towards
 * `focus` now and then, as a crowd faces the stage. As often as `strange` says (by default, as the place's
 * hysteria has it), one is cast in a style of the dream's.
 */
export const dancersIn = (
    context: ChunkContext,
    area: Rect,
    count: number,
    {
        focus,
        elevation,
        crowd,
        strange = hysteriaOf(context) * 0.3,
    }: { focus?: Vec2; elevation?: number; crowd?: FigureCrowd; strange?: number } = {},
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
                    ? headingTo(position, focus) + random.range(-0.5, 0.5)
                    : random.range(0, Math.PI * 2);
            const pose = random.pick(dancingPoses);
            addDancer(
                context,
                { position, turns: 0, pose: { yaw }, ...(elevation === undefined ? {} : { elevation }) },
                pose,
                { crowd, style: dancerStyle(context, pose, strange) },
            );
        },
        count * 9,
    );

/**
 * Dancers run together into one of `forms` in `area`, as many as `count`, each where it fits under the
 * ceiling, turned any way or towards `focus`. Most are cast in pale wax, so they stand out of the black crowd.
 */
export const fusedIn = (
    context: ChunkContext,
    area: Rect,
    count: number,
    forms: readonly FusedForm[],
    focus?: Vec2,
): number => {
    const { random } = context;
    let placed = 0;
    for (let attempt = 0; attempt < count * 8 && placed < count; attempt++) {
        const form = random.pick(forms);
        if (fusedHeight[form] > context.headroom - 0.2) continue;

        const half = Math.max(...fusedFootprint[form]);
        const position: Vec2 = [
            random.range(area.x0 + half, area.x1 - half),
            random.range(area.z0 + half, area.z1 - half),
        ];
        if (!context.clearOfStairs(rectAround(position, half)) || !claimSpot(context, position, half)) continue;

        const yaw = focus ? headingTo(position, focus) : random.range(0, Math.PI * 2);
        const material = random.chance(0.7) ? 'clubWax' : 'clubStatue';
        addFusedBodies(context, { position, turns: 0, pose: { yaw } }, form, material);
        placed++;
    }
    return placed;
};

/**
 * A crowd of `count` dancers in `area`, as {@link dancersIn} scatters them, where, as often as the place's
 * hysteria says, three of them have run together into one.
 */
const crowdIn = (
    context: ChunkContext,
    area: Rect,
    count: number,
    options: { focus?: Vec2; crowd?: FigureCrowd } = {},
): void => {
    const odds = hysteriaOf(context);
    const fused = fusedIn(
        context,
        area,
        context.random.chance(odds) ? 1 : 0,
        ['knot', 'chain', 'siamese'],
        options.focus,
    );
    dancersIn(context, area, count - fused * 3, options);
};

/**
 * Banks of the crowd in `area`, each two rows deep and pressed together, turned to face `focus` give or
 * take: from behind they are a sea of raised arms, and only close to do they turn out to be one body.
 */
const throngsIn = (context: ChunkContext, area: Rect, count: number, focus: Vec2): number =>
    scatterIn(
        context,
        area,
        count,
        fusedFootprint.throng[0],
        (position) =>
            addFusedBodies(
                context,
                {
                    position,
                    turns: 0,
                    pose: { yaw: headingTo(position, focus) + context.random.range(-0.25, 0.25) },
                },
                'throng',
                'clubStatue',
            ),
        count * 8,
    );

/**
 * Lamps hung low round the middle of the hall, each stepping through the club's colours a few along from
 * the last, so the black crowd always has some colour running over it between the flashes.
 */
const colourWash = (context: ChunkContext, lamps: number, height = 2.8): void => {
    const { size } = context;
    for (let lamp = 0; lamp < lamps; lamp++) {
        const angle = (lamp / lamps) * Math.PI * 2;
        context.addLight([size / 2 + Math.cos(angle) * 4.5, height, size / 2 + Math.sin(angle) * 4.5], {
            color: clubColors[(lamp * 2) % clubColors.length],
            candela: 22,
            behavior: clubCycle(lamp * 2, 1.9),
        });
    }
};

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

/** Where a point stands on the floor plane. */
const onFloor = ([x, , z]: Vec3): Vec2 => [x, z];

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

/**
 * A bar along a wall of the hall, other than those in `avoid`: a counter backed against it with its stools drawn up,
 * under a ceiling dropped over it to a drinking room's height, so the bar is a low room of its own at the hall's edge.
 */
const barAlongWall = (context: ChunkContext, avoid: readonly Side[]): void => {
    const { random, size } = context;
    const length = random.pick([4.4, 5.2]);
    const wall = rectOf(0, 0, size, size);
    for (const side of random.shuffle(sides.filter((candidate) => !avoid.includes(candidate)))) {
        for (const offset of [random.range(-3, 3), -4, 4]) {
            const bar = claimAgainstRoomWall(context, wall, side, [length, 1.9], 0.45, offset);
            if (!bar) continue;

            addBarCounter(context, bar, length);
            const front = footprintOf(bar, [length, 1.9]);
            const under = expandRect(
                {
                    x0: side === 'w' ? 0 : front.x0,
                    z0: side === 'n' ? 0 : front.z0,
                    x1: side === 'e' ? size : front.x1,
                    z1: side === 's' ? size : front.z1,
                },
                0.3,
            );
            if (context.clearOfStairs(under)) addDropCeiling(context, under, 3.2);
            return;
        }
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
 * heads and blinders that flash in your eyes, a fan of lasers sweeping the floor, speaker stacks in the
 * corners, a DJ's table at the far end and a crowd caught mid-dance between, a bank of it pressed together.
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
        for (const along of [4, 12])
            for (const across of [4, 12]) {
                const at = frame.point(along, across);
                if (context.placement.claim(rectAround(at, 0.5)))
                    addColumn(context, at, { style: 'bare', radius: 0.35, material: 'clubSlab' });
            }
        barAlongWall(context, [frame.endSide]);
        cornerSpeakers(context, 1.6, 3);
        const trusses = [4.8, 11.2];
        trusses.forEach((across, index) => {
            const [from, to] = [atHeight(frame, 2.6, across, rig), atHeight(frame, size - 2.6, across, rig)];
            hangTruss(context, from, to);
            headsAlong(context, from, to, 3, index * 3);
            addStrobe(context, atHeight(frame, size / 2, across, rig - 0.2), clubBlink(index, 2, 2.6, 0.05));
            addBlinder(
                context,
                { position: frame.point(size / 2 - 2.5, across), turns: frame.facingAlong(-1), elevation: rig - 0.45 },
                clubBlink(index, 2, 3.2, 0.07),
            );
            const origin = atHeight(frame, size / 2, across, rig - 0.35);
            const heading = headingTo(onFloor(origin), frame.point(size / 2, size - across));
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
        const focus = frame.point(size - 3.2, size / 2);
        throngsIn(context, floor, 1, focus);
        dancersIn(context, floor, 12, { focus, crowd: 'packed' });
        addSmokeBank(context, innerRect(context, 0.5), [1.4, 2.8, 4.4]);
        context.addLight([size / 2, 3, size / 2], {
            color: clubColors[random.integer(0, 5)],
            candela: 16,
            behavior: { kind: 'pulse', periodSeconds: 0.9375, minimum: 0.25 },
        });
        addPartySmoke(context, innerRect(context, 1.5), 10);
    },
};

/**
 * The main room: a DJ's island of a stage in the middle of a lit floor of tiles stepping through colours, a
 * wall of LED panels behind it where a wall is bare, a mirror ball over the floor throwing beams through the
 * smoke, speakers either side of the stage, a mezzanine along a solid wall reached by a stair, and the crowd
 * round it all, turned to face the DJ.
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
        addMirrorBall(context, centre, 0.55, 12, { burst: 20 });
        mezzanine(context, frame);
        barAlongWall(context, [frame.endSide]);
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
                heading: headingTo(frame.point(size / 2, across), frame.point(size / 2, size / 2)),
                tilt: 0.3,
                plane: 'vertical',
                periodSeconds: 2.6,
            });
        }
        const focus = frame.point(size - 5.2, size / 2);
        throngsIn(context, floor, 1, focus);
        dancersIn(context, floor, 10, { focus, crowd: 'packed' });
        addSmokeBank(context, innerRect(context, 0.5), [1.6, 3.4]);
        addPartySmoke(context, innerRect(context, 1.5), 10);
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
        addDancer(context, placement, context.random.pick(dancingPoses), { crowd: 'packed' });
    }
};

/** A projector on a pole hung in each corner of the hall at `high`, throwing two fans of lasers at its middle. */
const cornerLasers = (context: ChunkContext, high: number): void => {
    const { size } = context;
    const middle = size / 2;
    const corners: Vec2[] = [
        [2.2, 2.2],
        [size - 2.2, 2.2],
        [2.2, size - 2.2],
        [size - 2.2, size - 2.2],
    ];
    corners.forEach(([x, z], index) => {
        const origin: Vec3 = [x, high, z];
        const heading = headingTo(onFloor(origin), [middle, middle]);
        context.mesh.tube('clubTruss', [x, high, z], [x, context.ceilingHeight, z], 0.02, 4);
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
        const frame = axisFrame(preferredAxis(context));
        const high = raiseHall(context, [9, 10]) - 1.2;
        const middle = size / 2;
        addMirrorBall(context, [middle, middle], 0.65, 12, { burst: 16 });
        hangTruss(context, atHeight(frame, 2.4, middle, high), atHeight(frame, size - 2.4, middle, high));
        cornerLasers(context, high);
        for (const across of [middle - 3, middle + 3])
            addLaserFan(context, {
                origin: atHeight(frame, middle, across, high),
                material: random.pick(laserMaterials),
                beams: 6,
                spread: 2,
                heading: headingTo(frame.point(middle, across), frame.point(middle, across < middle ? 0 : size)),
                tilt: 0.12,
                plane: 'horizontal',
                periodSeconds: 2.6,
            });
        headsAlong(context, atHeight(frame, 2.4, middle, high), atHeight(frame, size - 2.4, middle, high), 4, 1);
        cornerSpeakers(context, 1.5, 2);
        crowdIn(context, innerRect(context, 3.4), 15, { crowd: 'packed' });
        addSmokeBank(context, innerRect(context, 0.5), [1.2, 2.4, 3.8, 5.4]);
        context.addLight([middle, 2.6, middle], {
            color: 0x30ff80,
            candela: 14,
            behavior: { kind: 'pulse', periodSeconds: 1.5, minimum: 0.3 },
        });
        addPartySmoke(context, innerRect(context, 1.5), 12);
    },
};

/**
 * A floor so crowded with frozen dancers that the way through it has to be felt for: figures shoulder to
 * shoulder, arms up, heads back, in every direction, banks of them pressed into one, under a strobe that
 * chases across the ceiling.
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
        const focus: Vec2 = [size / 2, size / 2];
        const area = innerRect(context, 1.6);
        throngsIn(context, area, 2, focus);
        crowdIn(context, area, 15, { focus, crowd: 'packed' });
        colourWash(context, 4);
        addSmokeBank(context, innerRect(context, 0.5), [1.1, 2.3, 3.6]);
    },
};

/** The behaviour of a blinder that flashes `step` of `steps` round a short period: a white-out in the eyes. */
const blinderFlash = (step: number, steps: number): LightBehavior => clubBlink(step, steps, 2.2, 0.06);

/**
 * The arena: a stage across the far end under a wall of LED panels, a truss over its front whose moving heads
 * throw their beams across one another and whose blinders flash full at the floor, jets of CO2 firing up off
 * the stage, a great mirror ball bursting into beams, and banks of the crowd facing it all, arms up.
 */
const arena: Archetype = {
    zone: 'club',
    label: 'Arena',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        const ceiling = raiseHall(context, [11, 12]);
        const frame = axisFrame(preferredAxis(context));
        const stageHeight = 1.3;
        const stage = frame.rect([size - 4.6, size - 1.4], [3, size - 3]);
        const staged = context.clearOfStairs(stage);
        if (staged) {
            addPlatform(context, stage, {
                height: stageHeight,
                material: 'clubFloor',
                sideMaterial: 'clubSpeaker',
                stairs: [
                    { side: frame.acrossSides[0], width: 1.6 },
                    { side: frame.acrossSides[1], width: 1.6 },
                ],
            });
            addDjBooth(context, {
                position: frame.point(size - 3, size / 2),
                turns: frame.facingAlong(-1),
                elevation: stageHeight,
            });
            for (const [jet, across] of [4, 6.6, 9.4, 12].entries())
                addCo2Jet(context, atHeight(frame, size - 4.3, across, stageHeight), ceiling - 2, jet % 2, 2);
        }
        if (solidSides(context).includes(frame.endSide))
            addLedWall(context, frame.endSide, [2.6, size - 2.6], [stageHeight + 0.8, Math.min(9, ceiling - 1.5)]);
        const rig = ceiling - 2.6;
        const front = size - 5.4;
        const [from, to] = [atHeight(frame, front, 2.2, rig), atHeight(frame, front, size - 2.2, rig)];
        hangTruss(context, from, to);
        // Beams from either end of the truss cross over the floor, as an X of light.
        for (const [head, across] of [2.8, 5.6, 10.4, 13.2].entries()) {
            const target = frame.point(random.range(3, 6), across < size / 2 ? size - 3.5 : 3.5);
            addMovingHead(context, atHeight(frame, front, across, rig - 0.2), [target[0], 0, target[1]], {
                shift: head,
                periodSeconds: 0.9,
            });
        }
        for (const [step, across] of [6.4, 9.6].entries())
            addBlinder(
                context,
                { position: frame.point(front, across), turns: frame.facingAlong(-1), elevation: rig - 0.5 },
                blinderFlash(step, 2),
            );
        addMirrorBall(context, frame.point(size / 2 - 1.5, size / 2), 0.75, 12, { burst: 28 });
        const floor = frame.rect([1.8, front - 1.2], [2, size - 2]);
        const focus = frame.point(size - 3, size / 2);
        throngsIn(context, floor, 2, focus);
        dancersIn(context, floor, 7, { focus, crowd: 'packed' });
        colourWash(context, 3);
        addSmokeBank(context, innerRect(context, 0.5), [1.6, 3.4, 5.6]);
        if (!staged) cornerSpeakers(context, 1.6, 3);
    },
};

/**
 * A hall where the crowd has run together: a tower of bodies sunk into one another to the ceiling with one
 * plunged in head first on top, a mound of flesh with bodies surfacing in it, knots, chains and bodies three
 * from one pair of legs, in pale wax, and the black dancers left among them cast strange. Red strobes chase
 * round the middle, blinders flash from the walls, and a field of LED dots hangs high in the smoke.
 */
const fusedHall: Archetype = {
    zone: 'club',
    label: 'Hall of the fused',
    weight: 1.3,
    build: (context) => {
        const { random, size } = context;
        const ceiling = raiseHall(context, [9, 10]);
        const hub: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)];
        layTrails(context, hub, 0.9);
        const area = innerRect(context, 1.8);
        const hysteria = hysteriaOf(context);
        fusedIn(context, area, 1, ['tower'], hub);
        fusedIn(context, area, 1, ['mound']);
        fusedIn(context, area, hysteria > 0.6 ? 3 : 2, ['knot', 'chain', 'siamese', 'siamese'], hub);
        dancersIn(context, area, 7, { focus: hub, crowd: 'packed', strange: 0.3 + hysteria * 0.4 });
        colourWash(context, 3, 4.5);
        const strobes = 6;
        for (let strobe = 0; strobe < strobes; strobe++) {
            const angle = (strobe / strobes) * Math.PI * 2;
            addStrobe(
                context,
                [hub[0] + Math.cos(angle) * 3.4, ceiling - 0.8, hub[1] + Math.sin(angle) * 3.4],
                clubBlink(strobe, strobes, 0.8, 0.07),
                { lit: strobe % 2 === 0 },
            );
        }
        context.addLight([hub[0], 2.4, hub[1]], {
            color: 0xff1a2a,
            candela: 14,
            behavior: { kind: 'pulse', periodSeconds: 0.47, minimum: 0.15 },
        });
        for (const [step, side] of solidSides(context).slice(0, 2).entries()) {
            const along = random.range(4, size - 4);
            if (!context.mountOnWall(side, [along - 0.6, along + 0.6], [2.3, 2.9])) continue;

            const [x, z] = { n: [along, 0.35], s: [along, size - 0.35], w: [0.35, along], e: [size - 0.35, along] }[
                side
            ] as Vec2;
            addBlinder(
                context,
                { position: [x, z], turns: turnsToward([size / 2 - x, size / 2 - z]), elevation: 2.6 },
                blinderFlash(step, 2),
            );
        }
        addLedDots(context, innerRect(context, 3), ceiling - 0.05, preferredAxis(context), [0.8, 0.4]);
        addSmokeBank(context, innerRect(context, 0.5), [1.3, 2.6, 4.2]);
    },
};

export const clubHallArchetypes = {
    clubWarehouse: warehouse,
    clubMainRoom: mainRoom,
    clubLaserHall: laserHall,
    clubPackedFloor: packedFloor,
    clubArena: arena,
    clubFusedHall: fusedHall,
} satisfies Record<string, Archetype>;
