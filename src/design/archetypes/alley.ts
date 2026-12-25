import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addDeckBlock, deckBlockPassage, deckBlockSides } from '../../construction/elements/decks';
import { addLockedDoor } from '../../construction/elements/doors';
import { alongToFaceX, drawInWallFrame } from '../../construction/elements/facadeSite';
import { addNeonTube, addRailing } from '../../construction/elements/fittings';
import { addBulb, addGlow } from '../../construction/elements/lighting';
import { addLightCone } from '../../construction/elements/lightVolumes';
import { addEdgeGuard, addShaft, addSlab } from '../../construction/elements/organic';
import { addPlatform } from '../../construction/elements/platforms';
import { addFlight } from '../../construction/elements/stairs';
import { addParkedCar } from '../../construction/props/car';
import {
    addCafeChair,
    addCafeTable,
    addCrateStack,
    addDumpster,
    addStreetBench,
    addVendingMachine,
    addWheelieBin,
    neonColors,
} from '../../construction/props/cityProps';
import { addWires } from '../../construction/props/outdoorProps';
import { addSteamVent, faceBox } from '../../construction/props/sprawlProps';
import { addBicycle, addBikeRack, addDrum, addRollerDoor, addWashingLine } from '../../construction/props/streetProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { oppositeSide, type Side, sides } from '../../types/world';
import { wingRandom } from '../moods';
import { solidForms, stairLookFor, stairOf } from '../stairLooks';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { facingInto, pointOnSide, randomSolidSide, sideStrip } from './cityRecipes';
import { outsideOf } from './megastructureParts';
import {
    type AxisFrame,
    alongWall,
    axisFrame,
    isSolidAt,
    preferredAxis,
    randomTurns,
    turnsToward,
    twinsIn,
} from './recipes';

/** A point `depth` metres off the façade at `side`, `along` it, `height` up, in chunk space. */
const offWall = (side: Side, along: number, height: number, depth: number): Vec3 =>
    wallFacePoint(side, along, height, depth);

/** Rusty pipes climbing a façade, with a horizontal run joining them. */
const pipes = (context: ChunkContext, side: Side, along: number, inset = 0): void => {
    const { random, ceilingHeight } = context;
    const top = random.range(6, ceilingHeight);
    for (const offset of [0, 0.3]) {
        context.mesh.tube(
            'metalRust',
            offWall(side, along + offset, 0, 0.12 + inset),
            offWall(side, along + offset, top, 0.12 + inset),
            0.06,
            8,
        );
    }
    const run = random.range(3, 4.5);
    const runEnd = Math.min(context.size - 0.3, Math.max(0.3, along + random.range(-4, 4)));
    context.mesh.tube(
        'metalRust',
        offWall(side, along, run, 0.12 + inset),
        offWall(side, runEnd, run, 0.12 + inset),
        0.05,
        8,
    );
};

/** Where the windows of a back stand along it, and how high its storeys go. */
const windowBays = { first: 1.4, pitch: 2.6, sill: 3.3, storey: 3.1 };

/** Air-conditioning boxes up a façade, one under each window of a single bay. */
const airConditioners = (context: ChunkContext, side: Side, inset = 0): void => {
    const { random } = context;
    const along = windowBays.first + windowBays.pitch * random.integer(0, 5);
    for (let floor = 0; floor < 3; floor++) {
        const height = windowBays.sill + floor * windowBays.storey - 0.7;
        if (!context.mountOnWall(side, [along - 0.4, along + 0.4], [height, height + 0.55])) continue;

        const a = offWall(side, along - 0.4, height, inset);
        const b = offWall(side, along + 0.4, height + 0.55, 0.5 + inset);
        context.mesh.box(
            'metalPaint',
            [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2])],
            [Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])],
        );
    }
};

/** Landings and a ladder bolted to a façade, all above head height so nothing collides. */
const fireEscape = (context: ChunkContext, side: Side, start: number, inset = 0): void => {
    const { mesh } = context;
    const length = 3.6;
    for (const height of [3.6, 6.8]) {
        // Its landings take their stretch of wall, so nothing is fixed to the wall through them.
        context.mountOnWall(side, [start, start + length], [height, height + 0.06]);
        const a = offWall(side, start, height, inset);
        const b = offWall(side, start + length, height + 0.06, 1.2 + inset);
        mesh.box(
            'metalDark',
            [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2])],
            [Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])],
        );
        const corners = [offWall(side, start, 0, 1.15 + inset), offWall(side, start + length, 0, 1.15 + inset)].map(
            ([x, , z]): Vec2 => [x, z],
        );
        addRailing(context, corners[0], corners[1], height + 0.06, { collides: false, postSpacing: 0.9 });
    }
    const ladder = start + length - 0.5;
    for (const offset of [-0.2, 0.2])
        mesh.tube(
            'metalDark',
            offWall(side, ladder + offset, 2.6, 1.1 + inset),
            offWall(side, ladder + offset, 6.8, 1.1 + inset),
            0.02,
            6,
        );
    for (let rung = 2.8; rung < 6.8; rung += 0.3)
        mesh.tube(
            'metalDark',
            offWall(side, ladder - 0.2, rung, 1.1 + inset),
            offWall(side, ladder + 0.2, rung, 1.1 + inset),
            0.015,
            5,
        );
};

/** A blade sign sticking out from a façade over a `floor`, outlined in neon on both faces, glowing over the alley. */
export const bladeSign = (context: ChunkContext, side: Side, along: number, inset = 0, floor = 0): void => {
    const { random, mesh } = context;
    const [bottom, top] = [floor + 3.2, floor + random.range(5.5, 7.5)];
    const a = offWall(side, along - 0.06, bottom, 0.2 + inset);
    const b = offWall(side, along + 0.06, top, 1.4 + inset);
    mesh.box(
        'darkPaint',
        [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2])],
        [Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])],
    );
    const material = random.pick(neonColors);
    for (const offset of [-0.09, 0.09]) {
        const outline = [
            offWall(side, along + offset, bottom + 0.15, 0.35 + inset),
            offWall(side, along + offset, bottom + 0.15, 1.25 + inset),
            offWall(side, along + offset, top - 0.15, 1.25 + inset),
            offWall(side, along + offset, top - 0.15, 0.35 + inset),
        ];
        const [nx, , nz] = wallFaceNormal(side);
        addNeonTube(
            context,
            outline,
            { material, closed: true, behavior: { kind: 'buzz' }, candela: offset > 0 ? 14 : undefined, radius: 0.03 },
            [nx * 0.6, -1.5, nz * 0.6],
        );
    }
};

/** A locked metal back door with a caged bulb over it, its light cone on the wet ground unless the bulb is `dead`. */
const backDoor = (context: ChunkContext, side: Side, along: number, inset = 0, dead = false): void => {
    const door = context.random.pick([
        'metalPaint',
        'metalPaint',
        'darkPaint',
        'metalRust',
        'paintGreen',
        'plasticRed',
    ] as const);
    addLockedDoor(context, side, along, { style: 'metal', paint: door, width: 1, inset });
    // Some have a worn step in front, or a hand-lettered card taped beside them.
    const [sx, , sz] = offWall(side, along, 0, 0.15 + inset);
    const [nx, , nz] = wallFaceNormal(side);
    if (context.random.chance(0.3))
        context.mesh.box(
            'concrete',
            [sx - Math.abs(nz) * 0.45 - Math.abs(nx) * 0.15, 0, sz - Math.abs(nx) * 0.45 - Math.abs(nz) * 0.15],
            [sx + Math.abs(nz) * 0.45 + Math.abs(nx) * 0.15, 0.1, sz + Math.abs(nx) * 0.45 + Math.abs(nz) * 0.15],
        );
    const bulb = offWall(side, along, 2.55, 0.22 + inset);
    context.mesh.box(
        'metalDark',
        [bulb[0] - 0.09, bulb[1] + 0.06, bulb[2] - 0.09],
        [bulb[0] + 0.09, bulb[1] + 0.1, bulb[2] + 0.09],
    );
    if (dead) {
        context.mesh.sphere('deadBulb', bulb, 0.06, 8);
        return;
    }
    const behavior = context.random.chance(0.4) ? ({ kind: 'flicker' } as const) : ({ kind: 'steady' } as const);
    addGlow(context, 'bulbWarm', { behavior, lightPosition: [bulb[0], bulb[1] - 0.2, bulb[2]], candela: 6 }, (slot) =>
        context.mesh.sphere(slot, bulb, 0.06, 8),
    );
    addLightCone(context, [bulb[0], bulb[1] - 0.05, bulb[2]], 1.1, { behavior, candela: 5 });
};

/**
 * The span across a back alley left open as its lane, 3 to 5 m wide, widened to take in the ways through at
 * its two ends; none where an end is too wide to narrow.
 */
const laneOf = (context: ChunkContext, frame: AxisFrame): Vec2 | null => {
    const { random, size } = context;
    const width = random.range(3.2, 5);
    const middle = size / 2 + random.range(-2.5, 2.5);
    const lane: Vec2 = [middle - width / 2, middle + width / 2];
    for (const side of [frame.startSide, frame.endSide]) {
        const { kind } = context.info.edges[side].shape;
        const span = kind === 'open' ? null : openSpanOf(context.info.edges[side].shape);
        if (!span) continue;

        lane[0] = Math.min(lane[0], span[0] - 0.5);
        lane[1] = Math.max(lane[1], span[1] + 0.5);
    }
    return lane[1] - lane[0] > 9.6 ? null : lane;
};

/** What the face of a block's back carries over the stretch `from`..`to` of its side. */
export const backOfBlock = (context: ChunkContext, face: { side: Side; depth: number }, [from, to]: Vec2): void => {
    const { random, ceilingHeight } = context;
    const { side } = face;
    faceBox(context, context.info.zone.materials.wallLower, face, [from, to], [0, 1.2], [0, 0.05], [side]);
    faceBox(context, 'concrete', face, [from, to], [ceilingHeight - 0.4, ceilingHeight], [0, 0.3], [side]);
    for (let floor = windowBays.sill; floor + 1.7 < ceilingHeight; floor += windowBays.storey)
        for (let along = windowBays.first; along < to - 0.7; along += windowBays.pitch) {
            if (along < from + 0.7) continue;

            const glass = random.chance(0.1) ? 'litWindow' : 'darkWindow';
            faceBox(context, glass, face, [along - 0.45, along + 0.45], [floor, floor + 1.2], [0, 0.02], [side]);
            const frame: Vec2 = [along - 0.55, along + 0.55];
            faceBox(context, 'concrete', face, frame, [floor + 1.2, floor + 1.3], [0, 0.1], [side]);
            faceBox(context, 'concrete', face, frame, [floor - 0.1, floor], [0, 0.14], [side]);
        }
};

/**
 * The back of a block along an alley's side, standing the lane's edge out from the wall: brick to the top, its
 * storeys of small dark windows over concrete lintels, a few lit. Where a way out opens in the wall behind it, the
 * block is two, and a gap between them leads to it. Returns how far its face stands out of the wall.
 */
const backBlock = (context: ChunkContext, frame: AxisFrame, side: Side, lane: Vec2): number => {
    const { size, ceilingHeight } = context;
    const depth = side === frame.acrossSides[0] ? lane[0] : size - lane[1];
    const inset = depth - worldConfig.wallHalfThickness;
    const across: Vec2 = side === frame.acrossSides[0] ? [0, depth] : [size - depth, size];
    if (inset < 0.5 || !context.clearOfStairs(frame.rect([0, size], across))) return 0;

    const { wallUpper } = context.info.zone.materials;
    const wayOut = openSpanOf(context.info.edges[side].shape);
    const gap: Vec2[] = wayOut ? [[wayOut[0] - 0.6, wayOut[1] + 0.6]] : [];
    // Nothing the alley is lined with stands across the mouth of the gap.
    const mouth: Vec2 = side === frame.acrossSides[0] ? [0, depth + 1.3] : [size - depth - 1.3, size];
    for (const span of gap) context.placement.reserve(frame.rect(span, mouth));
    for (const block of outsideOf([0, size], gap)) {
        const rect = frame.rect(block, across);
        context.mesh.box(wallUpper, [rect.x0, 0, rect.z0], [rect.x1, ceilingHeight, rect.z1], ['top', 'bottom']);
        context.addBoxCollider(rect);
        context.placement.reserve(rect);
        backOfBlock(context, { side, depth: inset }, block);
    }
    return inset;
};

type Rank = {
    /** Metres from the middle of one to the middle of the next. */
    pitch: number;
    /** Width along the wall and depth off it, in metres. */
    footprint: Vec2;
    add: (context: ChunkContext, placement: PropPlacement) => void;
    inset?: number;
};

/** The same thing again and again along a wall, as evenly as the openings let it, each exactly like the last. */
const rankAlong = (context: ChunkContext, side: Side, { pitch, footprint, add, inset }: Rank): void => {
    const alike = twinsIn(context);
    alongWall(
        context,
        side,
        pitch,
        footprint,
        (position, turns) => alike(() => add(context, { position, turns })),
        undefined,
        inset,
    );
};

const binRank: Rank = {
    pitch: 0.8,
    footprint: [0.74, 0.8],
    add: (context, placement) => addWheelieBin(context, placement, { standing: true }),
};

/** What a stretch of back alleys has all the way down one of its walls. */
const alleyRanks = {
    bins: binRank,
    skips: { pitch: 2.5, footprint: [2.1, 1.3], add: addDumpster },
    bicycles: { pitch: 2, footprint: [1.8, 0.6], add: addBicycle },
} as const satisfies Record<string, Rank>;

/** What each stretch of back alleys is about, the same in every alley of it: a rank of one thing, or its doors. */
const alleyIdeaOf = ({ info }: ChunkContext): keyof typeof alleyRanks | 'doors' =>
    wingRandom(info, 'alleyIdea').weighted({ bins: 2, skips: 1.5, bicycles: 1.5, doors: 2 });

/** Back doors all the way down a wall, one to every other window, all the same and only one with its bulb still lit. */
const rowOfDoors = (context: ChunkContext, side: Side, inset: number): void => {
    const doors = [0, 1, 2]
        .map((door) => windowBays.first + windowBays.pitch * (door * 2 + 0.5))
        .filter((along) => isSolidAt(context, side, along, 0.8));
    const lit = context.random.integer(0, Math.max(0, doors.length - 1));
    const alike = twinsIn(context);
    for (const [index, along] of doors.entries()) alike(() => backDoor(context, side, along, inset, index !== lit));
};

/** A lamp hung on a wire over the middle of an alley, the one light every alley has. */
const lampOverLane = (context: ChunkContext, frame: AxisFrame, [near, far]: Vec2): void => {
    const height = 5.2;
    const over = (across: number, y: number): Vec3 => {
        const [x, z] = frame.point(context.size / 2, across);
        return [x, y, z];
    };
    const middle = over((near + far) / 2, height - 0.5);
    addWires(context, [over(near, height)], [over(far, height)], 0.5);
    addBulb(context, middle, { material: 'workLamp', candela: 24, state: 'lit', cableTop: middle[1] + 0.4 });
};

/**
 * A lane between the backs of two blocks, a lamp hung over it. One wall of it carries what its whole stretch of alleys
 * is about, all alike and all the way along: bins, skips, bicycles or doors. The other has nothing against it.
 */
const backAlley: Archetype = {
    zone: 'alley',
    label: 'Back alley',
    weight: 3,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const lane = laneOf(context, frame);
        const idea = alleyIdeaOf(context);
        const kindOf = (side: Side) => context.info.edges[side].shape.kind;
        const ranked =
            frame.acrossSides.find((side) => kindOf(side) === 'wall') ??
            frame.acrossSides.find((side) => kindOf(side) !== 'open');
        for (const side of frame.acrossSides) {
            if (kindOf(side) === 'open') continue;

            const inset = lane ? backBlock(context, frame, side, lane) : 0;
            /** A spot `length` long along the façade, clear of any way out through it. */
            const free = (length: number): number => {
                const spots = Array.from({ length: 6 }, () => random.range(1, size - 1 - length));
                return spots.find((at) => isSolidAt(context, side, at) && isSolidAt(context, side, at + length)) ?? 1;
            };
            pipes(context, side, free(0.3), inset);
            if (random.chance(0.5) && kindOf(side) === 'wall') fireEscape(context, side, free(3.6), inset);
            else airConditioners(context, side, inset);
            if (side !== ranked) continue;

            if (random.chance(0.5)) bladeSign(context, side, free(0.2) + 0.1, inset);

            if (idea === 'doors') rowOfDoors(context, side, inset);
            else rankAlong(context, side, { ...alleyRanks[idea], inset });
        }
        lampOverLane(context, frame, lane ?? [0.4, size - 0.4]);
    },
};

/** A string of bulbs sagging between two points. */
const bulbString = (context: ChunkContext, from: Vec3, to: Vec3, sag: number): void => {
    addWires(context, [from], [to], sag);
    const count = Math.round(Math.hypot(to[0] - from[0], to[2] - from[2]) / 0.7);
    const at = (t: number): Vec3 => [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t) - 0.08,
        from[2] + (to[2] - from[2]) * t,
    ];
    addGlow(context, 'bulbWarm', { behavior: { kind: 'buzz' }, lightPosition: at(0.5), candela: 6 }, (slot) => {
        for (let bulb = 1; bulb < count; bulb++) context.mesh.sphere(slot, at(bulb / count), 0.045, 6);
    });
};

/** Three drinks machines side by side against a solid wall, all the same. */
const machinesAbreast = (context: ChunkContext): void => {
    const side = randomSolidSide(context);
    if (!side) return;

    const body = context.random.pick(['plasticRed', 'metalPaint', 'plasticYellow', 'paintGreen'] as const);
    const middle = context.random.range(4, context.size - 4);
    const alike = twinsIn(context);
    for (const offset of [-1, 0, 1]) {
        const position = pointOnSide(context, side, middle + offset, 0.6);
        if (context.placement.claim(rectAround(position, 0.48), { borderMargin: 0.05 }))
            alike(() => addVendingMachine(context, { position, turns: facingInto(side) }, body));
    }
};

/** A cafe table laid for two, a chair either side of it along the court, if the ground there is free. */
const tableForTwo = (context: ChunkContext, frame: AxisFrame, centre: Vec2): void => {
    if (!context.placement.claim(rectAround(centre, 1.05))) return;

    addCafeTable(context, { position: centre, turns: 0 });
    const chair = twinsIn(context);
    for (const towards of [1, -1] as const) {
        const [ax, az] = frame.point(0, 0);
        const [bx, bz] = frame.point(towards, 0);
        const position: Vec2 = [centre[0] - (bx - ax) * 0.8, centre[1] - (bz - az) * 0.8];
        chair(() => addCafeChair(context, { position, turns: turnsToward([bx - ax, bz - az]) }));
    }
};

/**
 * A courtyard under strings of bulbs, set out for the evening: nine tables in rows, each laid for two and all
 * alike, neon on the walls and three drinks machines side by side.
 */
const neonCourt: Archetype = {
    zone: 'alley',
    label: 'Neon courtyard',
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const poleHeight = 4.6;
        const poles: Vec3[][] = [];
        for (const across of [2.6, size - 2.6]) {
            const row: Vec3[] = [];
            for (const along of [3, 8, 13]) {
                const position = frame.point(along, across);
                if (!context.placement.claim(rectAround(position, 0.2))) continue;

                context.mesh.cylinder('metalDark', position, 0.06, [0, poleHeight], { segments: 8 });
                context.addCircleCollider(position, 0.08);
                row.push([position[0], poleHeight, position[1]]);
            }
            poles.push(row);
        }
        for (const row of poles)
            for (let index = 1; index < row.length; index++) bulbString(context, row[index - 1], row[index], 0.3);
        const [near, far] = poles;
        for (let index = 0; index < Math.min(near.length, far.length); index++)
            bulbString(context, near[index], far[index], 0.8);
        const alike = twinsIn(context);
        for (const along of [-3.7, 0, 3.7])
            for (const across of [-3.7, 0, 3.7])
                alike(() => tableForTwo(context, frame, frame.point(size / 2 + along, size / 2 + across)));
        context.addSight([size / 2, size / 2], 1, 'nostalgic');
        for (const side of frame.acrossSides) {
            if (context.info.edges[side].shape.kind !== 'wall') continue;

            const along = random.range(4, size - 4);
            const width = random.range(1.6, 3);
            const material = random.pick(neonColors);
            const [nx, , nz] = wallFaceNormal(side);
            addNeonTube(
                context,
                [
                    offWall(side, along - width / 2, 3.4, 0.08),
                    offWall(side, along + width / 2, 3.4, 0.08),
                    offWall(side, along + width / 2, 4.4, 0.08),
                    offWall(side, along - width / 2, 4.4, 0.08),
                ],
                { material, closed: true, behavior: { kind: 'buzz' }, candela: 8 },
                [nx * 0.8, -0.6, nz * 0.8],
            );
        }
        machinesAbreast(context);
    },
};

/** The trench of a subway entrance across the chunk: a stair down at each end and a roofed tunnel between. */
const subwayTrench = (context: ChunkContext, frame: AxisFrame): void => {
    const { size, random } = context;
    const middle = size / 2;
    const half = 1.6;
    const depth = 3.24;
    const [roof0, roof1] = [5.6, 10.4];
    addShaft(context, frame.rect([1, size - 1], [middle - half, middle + half]), {
        depth,
        wall: 'grimeTileWall',
        floor: 'concrete',
    });
    const [ax, az] = frame.point(0, 0);
    const [bx, bz] = frame.point(1, 0);
    const heading = Math.atan2(bz - az, bx - ax);
    for (const [along, towards] of [
        [1, heading],
        [size - 1, heading + Math.PI],
    ] as const) {
        addFlight(context, {
            start: frame.point(along, middle),
            heading: towards,
            width: half * 2,
            from: 0,
            to: -depth,
            ...stairOf(stairLookFor(context, { salt: 'underpass', allowed: solidForms })),
            left: false,
            right: false,
        });
    }
    const roof = frame.rect([roof0, roof1], [middle - half - 0.3, middle + half + 0.3]);
    const outline: Vec2[] = [
        [roof.x0, roof.z0],
        [roof.x1, roof.z0],
        [roof.x1, roof.z1],
        [roof.x0, roof.z1],
    ];
    // The roof is the street's surface over the tunnel: none of the street under its lips, to flicker through.
    context.floorHoles.push(roof);
    addSlab(context, outline, 0, { thickness: 0.5, material: 'grimeConcrete', guard: false });
    const railing = { style: 'railing', material: 'metalRust' } as const;
    for (const across of [middle - half, middle + half]) {
        addEdgeGuard(context, frame.point(1, across), frame.point(roof0, across), 0, railing);
        addEdgeGuard(context, frame.point(roof1, across), frame.point(size - 1, across), 0, railing);
    }
    for (const along of [roof0, roof1]) {
        addEdgeGuard(context, frame.point(along, middle - half), frame.point(along, middle + half), 0, railing);
    }
    for (const along of [roof0 + 1.2, roof1 - 1.2]) {
        const [x, z] = frame.point(along, middle);
        addBulb(context, [x, -0.68, z], {
            material: 'tube',
            candela: 5,
            state: random.chance(0.3) ? 'flickering' : 'lit',
        });
    }
};

/**
 * Stairs dropping out of the alley into a tiled underpass and climbing out again on the far side, the
 * pavement bridging over the tunnel between them. Four benches, all alike, look down into it.
 */
const subwayStairs: Archetype = {
    zone: 'alley',
    label: 'Subway stairs',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        subwayTrench(context, frame);
        for (const side of frame.acrossSides) {
            if (context.info.edges[side].shape.kind !== 'wall') continue;
            pipes(context, side, random.range(2, size - 2));
            airConditioners(context, side);
        }
        const alike = twinsIn(context);
        for (const across of [1, -1] as const)
            for (const along of [4.5, size - 4.5]) {
                const edge = across > 0 ? 0.9 : size - 0.9;
                const position = frame.point(along, edge);
                if (
                    context.placement.claim(frame.rect([along - 0.8, along + 0.8], [edge - 0.35, edge + 0.35]), {
                        borderMargin: 0.1,
                    })
                )
                    alike(() => addStreetBench(context, { position, turns: frame.facingAcross(across) }, 1.5));
            }
    },
};

/**
 * The back of a tenement: walkways along every floor, one stair up to the first of them and doors all the way
 * along, a lamp over some, and across the yard from them a row of bins, all alike.
 */
const tenementDecks: Archetype = {
    zone: 'alley',
    label: 'Tenement walkways',
    weight: 1.5,
    build: (context) => {
        const [depth, deck] = [3, 1.8];
        const [side] = deckBlockSides(context, depth);
        if (!side) {
            backAlley.build(context);
            return;
        }
        const storey = 3;
        const levels = Math.max(1, Math.floor((context.ceilingHeight - 1) / storey) - 1);
        const look = stairLookFor(context);
        addDeckBlock(context, {
            side,
            passage: deckBlockPassage(context, side),
            stair: { ...stairOf(look), guard: look.guard },
            storey,
            levels,
            depth,
            deck,
            materials: {
                wall: 'brickRed',
                deck: 'grimeConcrete',
                soffit: 'grimeConcrete',
                door: 'metalPaint',
                frame: 'grimeConcrete',
            },
        });
        rankAlong(context, oppositeSide[side], binRank);
    },
};

/** What the back of a block has up its walls where it is solid: a drainpipe, a unit or two, a sign. */
export const backFacades = (context: ChunkContext, sides: readonly Side[]): void => {
    const { random, size } = context;
    for (const side of sides) {
        if (context.info.edges[side].shape.kind !== 'wall') continue;

        if (random.chance(0.6)) pipes(context, side, random.range(1.5, size - 1.5));
        if (random.chance(0.6)) airConditioners(context, side);
        const signAt = random.range(2, size - 2);
        if (random.chance(0.4) && isSolidAt(context, side, signAt)) bladeSign(context, side, signAt);
    }
};

/** A washing line strung between two poles across the courtyard at `along`, hung with whatever is dry. */
const washingLines = (context: ChunkContext, frame: AxisFrame, alongs: number[]): void => {
    const { random, size } = context;
    for (const along of alongs) {
        const [from, to] = [frame.point(along, 1.4), frame.point(along, size - 1.4)];
        for (const position of [from, to]) {
            if (!context.placement.claim(rectAround(position, 0.25))) continue;

            context.mesh.tube('metalRust', [position[0], 0, position[1]], [position[0], 4.2, position[1]], 0.04, 6);
            context.addCircleCollider(position, 0.08);
        }
        addWashingLine(context, from, to, random.range(3.6, 4.2));
    }
};

/** One chair, and it is what the room is about: it stands in the open, where people would walk, clear only of stairs. */
const loneChair = (context: ChunkContext, placement: PropPlacement): void => {
    const ground = rectAround(placement.position, 0.5);
    if (!context.clearOfStairs(ground)) return;

    context.placement.reserve(ground);
    addCafeChair(context, placement);
    context.addSight(placement.position, 0.4, 'sombre');
};

/**
 * A courtyard between four walls of flats, three washing lines strung across it from pole to pole, a chair set
 * between two of them, a fire escape down one wall and a bulb on a wire. Everything hung is dry and no one comes.
 */
const washingCourt: Archetype = {
    zone: 'alley',
    label: 'Washing courtyard',
    weight: 2.2,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        washingLines(context, frame, [4, 8, 12]);
        loneChair(context, { position: frame.point(6, size / 2), turns: frame.facingAcross(1) });
        for (const side of frame.acrossSides) {
            if (context.info.edges[side].shape.kind === 'wall' && random.chance(0.6))
                fireEscape(context, side, random.range(1.5, size - 5.5));
        }
        const bulb: Vec3 = [size / 2 + random.range(-1, 1), 4.8, size / 2 + random.range(-1, 1)];
        addBulb(context, bulb, {
            material: 'bulbWarm',
            candela: 14,
            state: random.chance(0.3) ? 'flickering' : 'lit',
            cableTop: 7,
        });
        backFacades(context, sides);
    },
};

/**
 * A loading bay: a raised dock down one wall with roller doors in it and a stair at its end, the same stack of
 * crates between each door and the next, and a bay of cobbles in front where a lorry would back in, one skip in it.
 */
const loadingBay: Archetype = {
    zone: 'alley',
    label: 'Loading bay',
    weight: 1.8,
    build: (context) => {
        const { random, size } = context;
        const side = randomSolidSide(context);
        if (!side) {
            washingCourt.build(context);
            return;
        }
        const depth = random.range(2.6, 3.4);
        const dock = sideStrip(context, side, depth, [1.6, size - 5.4], 0.1);
        const stairSide: Side = side === 'n' || side === 's' ? 'e' : 's';
        addPlatform(context, dock, {
            height: 1.0,
            material: 'concrete',
            sideMaterial: 'grimeConcrete',
            stairs: [{ side: stairSide, width: 1.8 }],
        });
        const doors = random.integer(2, 3);
        for (let door = 0; door < doors; door++) {
            const along = 1.6 + ((size - 7) / doors) * (door + 0.5);
            addRollerDoor(context, side, along, 2.2, 2.8);
        }
        const alike = twinsIn(context);
        for (let gap = 0; gap <= doors; gap++) {
            const position = pointOnSide(context, side, 1.6 + ((size - 7) / doors) * gap, 0.75);
            alike(() => addCrateStack(context, { position, turns: facingInto(side), elevation: 1.0 }));
        }
        const skip = pointOnSide(context, side, size / 2, size - 4);
        if (context.placement.claim(rectAround(skip, 1.3)))
            addDumpster(context, { position: skip, turns: facingInto(side) });
        for (let light = 0; light < 2; light++) {
            const [x, z] = pointOnSide(context, side, 3 + light * 6, 0.4);
            addBulb(context, [x, 3.4, z], {
                material: 'bulbWarm',
                candela: 9,
                state: random.chance(0.3) ? 'flickering' : 'lit',
            });
        }
        backFacades(
            context,
            sides.filter((other) => other !== side),
        );
    },
};

/**
 * A row of lock-up garages along a wall, the same car nosed against every door but one. That door is run half up
 * on darkness, with nothing before it but the oil on the apron. A bulb hangs over each.
 */
const garageRow: Archetype = {
    zone: 'alley',
    label: 'Garage row',
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        const side = randomSolidSide(context);
        if (!side) {
            washingCourt.build(context);
            return;
        }
        const towards = facingInto(side);
        const bays = 4;
        const open = random.integer(0, bays - 1);
        const block = sideStrip(context, side, 0.5);
        context.placement.reserve(block);
        for (let bay = 0; bay < bays; bay++) {
            const along = 2 + ((size - 4) / bays) * (bay + 0.5);
            const height = bay === open ? 1.3 : 2.4;
            addRollerDoor(context, side, along, 2.6, height);
            if (height < 2.4) {
                const [x0, z0] = pointOnSide(context, side, along - 1.3, 0.12);
                const [x1, z1] = pointOnSide(context, side, along + 1.3, 0.14);
                context.mesh.box(
                    'darkPaint',
                    [Math.min(x0, x1), height, Math.min(z0, z1)],
                    [Math.max(x0, x1), 2.4, Math.max(z0, z1)],
                );
            }
            const [lx, lz] = pointOnSide(context, side, along, 0.3);
            addBulb(context, [lx, 2.9, lz], {
                material: 'bulbWarm',
                candela: 7,
                state: random.chance(0.35) ? 'dead' : 'lit',
            });
            const stain = pointOnSide(context, side, along, 2.2);
            context.mesh.disc('darkPaint', stain, [0.2, random.range(0.6, 1.2)], 0.004);
        }
        context.addSight(pointOnSide(context, side, 2 + ((size - 4) / bays) * (open + 0.5), 0.5), 1.2, 'sombre');
        const alike = twinsIn(context);
        for (let bay = 0; bay < bays; bay++) {
            const car = pointOnSide(context, side, 2 + ((size - 4) / bays) * (bay + 0.5), 3.4);
            const [halfX, halfZ] = side === 'n' || side === 's' ? [1, 2.4] : [2.4, 1];
            if (bay !== open && context.placement.claim(rectAround(car, halfX, halfZ)))
                alike(() => addParkedCar(context, { position: car, turns: towards }, context.random));
        }
        backFacades(
            context,
            sides.filter((other) => other !== side),
        );
    },
};

/**
 * The back of a restaurant: a kitchen door with a step and a bulb over it, an extractor breathing out
 * steam, four grease drums in a row along the wall and the chair where the cook smokes.
 */
const restaurantBack: Archetype = {
    zone: 'alley',
    label: 'Back of a restaurant',
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        const side = randomSolidSide(context);
        if (!side) {
            neonCourt.build(context);
            return;
        }
        const door = size / 2 + random.range(-3, 3);
        backDoor(context, side, door);
        const vent = door + random.pick([-3, 3]);
        const [vx, , vz] = offWall(side, vent, 2.8, 0.25);
        addGlow(context, 'fanFaceWarm', { lightPosition: [vx, 2.4, vz], candela: 3 }, (slot) =>
            context.mesh.cylinder(slot, [vx, vz], 0.35, [2.45, 3.15], { segments: 12 }),
        );
        context.mesh.cylinder('metalPaint', [vx, vz], 0.38, [2.4, 3.2], { segments: 12, capped: false });
        const steam = pointOnSide(context, side, vent, 1.6);
        if (context.placement.claim(rectAround(steam, 0.6))) addSteamVent(context, steam);
        const alike = twinsIn(context);
        const away = Math.sign(door - vent);
        for (const offset of [1.2, 1.95, 2.7, 3.45]) {
            const position = pointOnSide(context, side, door + away * offset, 0.6);
            if (context.placement.claim(rectAround(position, 0.36), { borderMargin: 0.1 }))
                alike(() => addDrum(context, { position, turns: facingInto(side) }));
        }
        const chair = pointOnSide(context, side, door - away * 1.3, 1.0);
        if (context.placement.claim(rectAround(chair, 0.5)))
            addCafeChair(context, { position: chair, turns: facingInto(side) });
        backFacades(
            context,
            sides.filter((other) => other !== side),
        );
    },
};

/** A bike shed: a corrugated roof on posts over two racks of the same bicycle, every place taken but one. */
const bikeShed: Archetype = {
    zone: 'alley',
    label: 'Bike shed',
    weight: 1.4,
    build: (context) => {
        const { random } = context;
        const roofHeight = 2.4;
        const [x0, z0] = [random.range(2.4, 5), random.range(2.4, 5)];
        const shed = rectOf(x0, z0, x0 + 7, z0 + 4.2);
        context.mesh.box(
            'corrugatedGreen',
            [shed.x0 - 0.3, roofHeight, shed.z0 - 0.3],
            [shed.x1 + 0.3, roofHeight + 0.08, shed.z1 + 0.3],
        );
        for (const [x, z] of [
            [shed.x0, shed.z0],
            [shed.x1, shed.z0],
            [shed.x0, shed.z1],
            [shed.x1, shed.z1],
            [(shed.x0 + shed.x1) / 2, shed.z0],
        ] as const) {
            context.mesh.tube('metalDark', [x, 0, z], [x, roofHeight, z], 0.05, 6);
            context.addCircleCollider([x, z], 0.07);
        }
        context.placement.reserve(shed);
        const alike = twinsIn(context);
        const empty = random.integer(0, 9);
        for (let row = 0; row < 2; row++) {
            const z = shed.z0 + 1.1 + row * 2;
            addBikeRack(context, { position: [shed.x0 + 2.4, z], turns: 0 }, 4);
            addBikeRack(context, { position: [shed.x0 + 5.1, z], turns: 0 }, 2);
            for (let slot = 0; slot < 5; slot++)
                if (row * 5 + slot !== empty)
                    alike(() => addBicycle(context, { position: [shed.x0 + 0.9 + slot * 1.1, z + 0.3], turns: 1 }));
        }
        addBulb(context, [shed.x0 + 3.5, roofHeight - 0.1, shed.z0 + 2], {
            material: 'bulbWarm',
            candela: 8,
            cableTop: roofHeight,
        });
        context.addSight([shed.x0 + 3.5, shed.z0 + 2.1], 2, 'nostalgic');
        backFacades(context, sides);
    },
};

/**
 * A fire escape up a back as the codes draw it: a grated landing at every storey and a steep flight between
 * each pair, switching back along the front, with a counterweighted ladder hung short of the ground. All
 * above head height, so nothing collides.
 */
const escapeStair = (context: ChunkContext, side: Side, start: number, top: number): void => {
    const { mesh } = context;
    const length = 3.6;
    const [x0, x1] = [alongToFaceX(side, start), alongToFaceX(side, start + length)].sort((a, b) => a - b);
    const [front, back, storey] = [1.1, 0.4, 3.1];
    const floors: number[] = [];
    for (let floor = 3.4; floor + 0.8 < top; floor += storey) floors.push(floor);
    if (!context.mountOnWall(side, [start, start + length], [floors[0] - 0.4, floors[floors.length - 1] + 1.2])) return;

    drawInWallFrame(mesh, side, 0, () => {
        for (const [index, floor] of floors.entries()) {
            mesh.box('grating', [x0, floor - 0.05, 0], [x1, floor, front]);
            mesh.box('metalDark', [x0, floor - 0.14, 0], [x1, floor - 0.05, 0.03], ['n']);
            mesh.tube('metalDark', [x0, floor + 1, front], [x1, floor + 1, front], 0.02, 4);
            for (const x of [x0, x1]) mesh.tube('metalDark', [x, floor, front], [x, floor + 1, front], 0.02, 4);
            const next = floors[index + 1];
            if (next === undefined) continue;

            const run = length - 0.8;
            const direction = index % 2 === 0 ? 1 : -1;
            const foot = direction > 0 ? x0 + 0.3 : x1 - 0.3;
            const treads = Math.round((next - floor) / 0.2);
            for (let tread = 0; tread < treads; tread++) {
                const [a, b] = [
                    foot + (direction * run * tread) / treads,
                    foot + (direction * run * (tread + 1)) / treads,
                ];
                const height = floor + ((next - floor) * (tread + 1)) / treads;
                mesh.box(
                    'grating',
                    [Math.min(a, b), height - 0.02, back],
                    [Math.max(a, b), height + 0.01, front - 0.1],
                );
            }
            for (const z of [back, front - 0.1])
                mesh.tube('metalDark', [foot, floor + 0.9, z], [foot + direction * run, next + 0.9, z], 0.016, 4);
        }
        for (const x of [x1 - 0.4, x1 - 0.1])
            mesh.tube('metalDark', [x, 2.4, front - 0.1], [x, floors[0], front - 0.1], 0.015, 4);
        for (let rung = 2.6; rung < floors[0]; rung += 0.3)
            mesh.tube('metalDark', [x1 - 0.4, rung, front - 0.1], [x1 - 0.1, rung, front - 0.1], 0.012, 4);
    });
};

/**
 * A narrow well between blocks climbing out of sight, every wall hung with fire escapes, washing and
 * pipework, one bulb on a long cable, a single chair under it and a ladder dangling short of the ground.
 */
const escapeWell: Archetype = {
    zone: 'alley',
    label: 'Fire escape well',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        for (const side of sides) {
            if (context.info.edges[side].shape.kind !== 'wall') continue;

            escapeStair(context, side, random.range(1.2, size - 5), Math.min(context.ceilingHeight, 12));
            if (random.chance(0.7)) pipes(context, side, random.range(1.5, size - 1.5));
        }
        const frame = axisFrame(preferredAxis(context));
        washingLines(context, frame, [random.range(5, 11)]);
        const top = Math.min(context.ceilingHeight, 12);
        const bulb: Vec3 = [size / 2, 3.2, size / 2];
        addBulb(context, bulb, {
            material: 'bulbWarm',
            candela: 16,
            cableTop: top,
            state: random.chance(0.3) ? 'flickering' : 'lit',
        });
        // The cone of light swings with the bulb on its long cable.
        context.hanging({ pivot: [bulb[0], top, bulb[2]], length: top - bulb[1] }, () =>
            addLightCone(context, [bulb[0], bulb[1] - 0.1, bulb[2]], 3, { behavior: { kind: 'steady' }, candela: 10 }),
        );
        // The one thing down here stands under the lamp.
        loneChair(context, {
            position: [size / 2, size / 2 + 0.4],
            turns: randomTurns(random),
            ...(random.chance(0.3) ? { decay: randomPropDecay(random) } : {}),
        });
    },
};

export const alleyArchetypes = {
    backAlley,
    neonCourt,
    subwayStairs,
    tenementDecks,
    washingCourt,
    loadingBay,
    garageRow,
    restaurantBack,
    bikeShed,
    escapeWell,
} satisfies Record<string, Archetype>;
