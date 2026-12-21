import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addDeckBlock, deckBlockPassage, deckBlockSides } from '../../construction/elements/decks';
import { alongToFaceX, drawInWallFrame } from '../../construction/elements/facadeSite';
import { addNeonTube, addRailing } from '../../construction/elements/fittings';
import { addBulb, addGlow } from '../../construction/elements/lighting';
import { addLightCone } from '../../construction/elements/lightVolumes';
import { addEdgeGuard, addShaft, addSlab } from '../../construction/elements/organic';
import { addPlatform } from '../../construction/elements/platforms';
import { addFlight } from '../../construction/elements/stairs';
import { addWallPanel } from '../../construction/elements/wallDecor';
import { addParkedCar } from '../../construction/props/car';
import {
    addCafeChair,
    addCafeTable,
    addCrateStack,
    addDumpster,
    addHydrant,
    addNewspaperBox,
    addStreetBench,
    addStreetBin,
    addTrafficCones,
    addTrashBags,
    addVendingMachine,
    addWheelieBin,
    neonColors,
} from '../../construction/props/cityProps';
import { addBoxStack } from '../../construction/props/officeProps';
import { addWires } from '../../construction/props/outdoorProps';
import { addSteamVent, faceBox } from '../../construction/props/sprawlProps';
import {
    addBicycle,
    addBikeRack,
    addDrum,
    addRollerDoor,
    addScooter,
    addWashingLine,
} from '../../construction/props/streetProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { rectAround, rectOf } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { facingAlong } from '../seating';
import { solidForms, stairLookFor, stairOf } from '../stairLooks';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { facingInto, innerRect, pointOnSide, randomSolidSide, scatterIn, sideStrip } from './cityRecipes';
import { type AxisFrame, alongWall, axisFrame, isSolidAt, nudged, preferredAxis, randomTurns } from './recipes';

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

/** Air-conditioning boxes stuck to a façade above head height. */
const airConditioners = (context: ChunkContext, side: Side, inset = 0): void => {
    const { random, size } = context;
    for (let unit = 0; unit < random.integer(1, 4); unit++) {
        const along = random.range(1.5, size - 1.5);
        const height = random.range(3, 8);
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

/** A blade sign sticking out from a façade, outlined in neon on both faces, glowing over the alley. */
const bladeSign = (context: ChunkContext, side: Side, along: number, inset = 0): void => {
    const { random, mesh } = context;
    const [bottom, top] = [3.2, random.range(5.5, 7.5)];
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

/** A metal back door with a caged bulb over it, its light cone on the wet ground. */
const backDoor = (context: ChunkContext, side: Side, along: number, inset = 0): void => {
    const door = context.random.pick([
        'metalPaint',
        'metalPaint',
        'darkPaint',
        'metalRust',
        'paintGreen',
        'plasticRed',
    ] as const);
    if (inset > 0) {
        const face = { side, depth: inset };
        faceBox(context, 'metalDark', face, [along - 0.58, along + 0.58], [0, 2.18], [0, 0.03], [side]);
        faceBox(context, door, face, [along - 0.5, along + 0.5], [0.02, 2.1], [0.03, 0.07], [side]);
    } else addWallPanel(context, side, [along - 0.5, along + 0.5], [0.02, 2.1], door, 'frame');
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
    const behavior = context.random.chance(0.4) ? ({ kind: 'flicker' } as const) : ({ kind: 'steady' } as const);
    addGlow(context, 'bulbWarm', { behavior, lightPosition: [bulb[0], bulb[1] - 0.2, bulb[2]], candela: 6 }, (slot) =>
        context.mesh.sphere(slot, bulb, 0.06, 8),
    );
    context.mesh.box(
        'metalDark',
        [bulb[0] - 0.09, bulb[1] + 0.06, bulb[2] - 0.09],
        [bulb[0] + 0.09, bulb[1] + 0.1, bulb[2] + 0.09],
    );
    addLightCone(context, [bulb[0], bulb[1] - 0.05, bulb[2]], 1.1, { behavior, candela: 5 });
};

/**
 * The span across a back alley left open as its lane, 3 to 5 m wide, widened to take in the doorways at its
 * two ends; none where an end is too wide to narrow.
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
    return lane[1] - lane[0] > 7 ? null : lane;
};

/**
 * The back of a block along the whole of an alley's side, standing the lane's edge out from the wall: brick
 * to the top, its storeys of small dark windows over concrete lintels, a few lit. Returns how far its face
 * stands out of the wall.
 */
const backBlock = (context: ChunkContext, frame: AxisFrame, side: Side, lane: Vec2): number => {
    const { random, size, ceilingHeight } = context;
    const depth = side === frame.acrossSides[0] ? lane[0] : size - lane[1];
    const inset = depth - worldConfig.wallHalfThickness;
    if (inset < 0.5) return 0;

    const across: Vec2 = side === frame.acrossSides[0] ? [0, depth] : [size - depth, size];
    const rect = frame.rect([0, size], across);
    context.mesh.box('brickRed', [rect.x0, 0, rect.z0], [rect.x1, ceilingHeight, rect.z1], ['top', 'bottom']);
    context.addBoxCollider(rect);
    context.placement.reserve(rect);
    const face = { side, depth: inset };
    faceBox(context, 'grimeConcrete', face, [0, size], [0, 1.2], [0, 0.05], [side]);
    faceBox(context, 'concrete', face, [0, size], [ceilingHeight - 0.4, ceilingHeight], [0, 0.3], [side]);
    for (let floor = 3.3; floor + 1.7 < ceilingHeight; floor += 3.1)
        for (let along = 1.4; along < size - 1; along += 2.6) {
            const glass = random.chance(0.1) ? 'litWindow' : 'darkWindow';
            faceBox(context, glass, face, [along - 0.45, along + 0.45], [floor, floor + 1.2], [0, 0.02], [side]);
            faceBox(
                context,
                'concrete',
                face,
                [along - 0.55, along + 0.55],
                [floor + 1.2, floor + 1.3],
                [0, 0.1],
                [side],
            );
            faceBox(context, 'concrete', face, [along - 0.55, along + 0.55], [floor - 0.1, floor], [0, 0.14], [side]);
        }
    return inset;
};

const backAlley: Archetype = {
    zone: 'alley',
    label: 'Back alley',
    weight: 3,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const lane = laneOf(context, frame);
        const insets = new Map<Side, number>();
        for (const side of frame.acrossSides) {
            if (context.info.edges[side].shape.kind !== 'wall') continue;

            const inset = lane ? backBlock(context, frame, side, lane) : 0;
            insets.set(side, inset);
            /** A spot `length` long along the façade, or null. */
            const free = (length: number): number => random.range(1, size - 1 - length);
            pipes(context, side, free(0.3), inset);
            if (random.chance(0.5)) fireEscape(context, side, free(3.6), inset);
            airConditioners(context, side, inset);
            if (random.chance(0.7)) bladeSign(context, side, free(0.2) + 0.1, inset);
            const doorAt = random.chance(0.7) ? free(1.2) : null;
            if (doorAt !== null && isSolidAt(context, side, doorAt + 0.6)) backDoor(context, side, doorAt + 0.6, inset);
        }
        for (const side of frame.acrossSides) {
            alongWall(
                context,
                side,
                3.4,
                [2.1, 1.3],
                (position, turns) => {
                    const placement = nudged(random, { position, turns }, 0.05, 0.1);
                    const kind = random.weighted({
                        dumpster: 2.5,
                        bags: 2,
                        bin: 1.5,
                        crates: 1.8,
                        cones: 0.8,
                        hydrant: 0.8,
                        streetBin: 1,
                        news: 0.6,
                        bench: 0.7,
                        chair: 0.6,
                        drum: 1.2,
                        bicycle: 1,
                        scooter: 0.5,
                        none: 1.8,
                    });
                    if (kind === 'dumpster') addDumpster(context, nudged(random, { position, turns }, 0.04));
                    else if (kind === 'bags') addTrashBags(context, placement);
                    else if (kind === 'bin') addWheelieBin(context, nudged(random, { position, turns }, 0.5, 0.2));
                    else if (kind === 'crates') addCrateStack(context, placement);
                    else if (kind === 'cones') addTrafficCones(context, placement);
                    else if (kind === 'hydrant') addHydrant(context, placement);
                    else if (kind === 'streetBin') addStreetBin(context, placement);
                    else if (kind === 'news') addNewspaperBox(context, placement);
                    else if (kind === 'bench') addStreetBench(context, placement, random.range(1.4, 1.9));
                    else if (kind === 'chair') addCafeChair(context, nudged(random, { position, turns }, 0.5, 0.3));
                    else if (kind === 'drum') addDrum(context, placement);
                    else if (kind === 'bicycle') addBicycle(context, nudged(random, { position, turns }, 0.4, 0.1));
                    else if (kind === 'scooter') addScooter(context, nudged(random, { position, turns }, 0.4, 0.1));
                },
                undefined,
                insets.get(side) ?? 0,
            );
        }
        if (random.chance(0.6)) {
            const at = random.range(4, 10);
            context.mesh.level('metalDark', frame.rect([at, at + 1.2], [size / 2 - 0.4, size / 2 + 0.4]), 0.004);
        }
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

/** A cafe table with a few chairs pushed back from it, or one chair left out alone. */
const cafeTable = (context: ChunkContext, center: Vec2): void => {
    if (!context.placement.claim(rectAround(center, 1.05))) return;

    const { random } = context;
    const alone = random.chance(0.12);
    if (!alone)
        addCafeTable(context, {
            position: center,
            turns: random.pick([0, 1] as const),
            pose: { yaw: random.range(-0.3, 0.3) },
        });
    const chairs = alone ? 1 : random.integer(1, 4);
    for (let chair = 0; chair < chairs; chair++) {
        const angle = random.range(0, Math.PI * 2);
        const reach = alone ? 0 : random.range(0.6, 1);
        const at: Vec2 = [center[0] + Math.cos(angle) * reach, center[1] + Math.sin(angle) * reach];
        // Each chair faces the table only roughly, as it was last pushed back.
        const facing = facingAlong([-Math.cos(angle), -Math.sin(angle)]);
        addCafeChair(context, {
            position: at,
            turns: facing.turns,
            pose: { yaw: (facing.pose?.yaw ?? 0) + random.range(-0.25, 0.25) },
        });
    }
};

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
        const tables = random.integer(5, 11);
        for (let attempt = 0; attempt < tables; attempt++)
            cafeTable(context, [random.range(3, size - 3), random.range(3, size - 3)]);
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
            alongWall(context, side, 4, [0.9, 0.8], (position, turns) => {
                const kind = random.weighted({ vending: 3, news: 1, streetBin: 1.2, hydrant: 0.6, bench: 1, none: 4 });
                if (kind === 'vending')
                    addVendingMachine(
                        context,
                        nudged(random, { position, turns }, 0.04, 0.05),
                        random.pick(['plasticRed', 'metalPaint', 'plasticYellow', 'paintGreen'] as const),
                    );
                else if (kind === 'news') addNewspaperBox(context, { position, turns });
                else if (kind === 'streetBin') addStreetBin(context, { position, turns });
                else if (kind === 'hydrant') addHydrant(context, { position, turns });
                else if (kind === 'bench') addStreetBench(context, { position, turns }, 0.9);
            });
        }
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
 * pavement bridging over the tunnel between them.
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
        for (let attempt = 0; attempt < 4; attempt++) {
            const position = frame.point(random.range(1, size - 1), random.pick([1.2, size - 1.2]));
            if (context.placement.claim(rectAround(position, 0.6)))
                addTrashBags(context, { position, turns: randomTurns(random) });
        }
        for (let attempt = 0; attempt < 4; attempt++) {
            const across = random.pick([1.1, size - 1.1]);
            const position = frame.point(random.range(1, size - 1), across);
            if (!random.chance(0.45) || !context.placement.claim(rectAround(position, 1))) continue;

            const placement = { position, turns: randomTurns(random), pose: { yaw: random.range(-0.5, 0.5) } };
            const kind = random.weighted({ bin: 3, streetBin: 2, news: 1.5, bench: 1.5, hydrant: 1 });
            // A bench has its back to the wall it stands by, looking out over the alley.
            const awayFromWall = frame.facingAcross(across < size / 2 ? 1 : -1);
            if (kind === 'bin') addWheelieBin(context, placement);
            else if (kind === 'streetBin') addStreetBin(context, placement);
            else if (kind === 'news') addNewspaperBox(context, placement);
            else if (kind === 'hydrant') addHydrant(context, placement);
            else
                addStreetBench(context, { position, turns: awayFromWall, pose: { yaw: random.range(-0.1, 0.1) } }, 1.5);
        }
    },
};

/**
 * The back of a tenement: walkways along every floor, washing lines and bins below, one stair up to the
 * first walkway and doors all the way along, a lamp over some of them.
 */
const tenementDecks: Archetype = {
    zone: 'alley',
    label: 'Tenement walkways',
    weight: 1.5,
    build: (context) => {
        const { random } = context;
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
        for (let attempt = 0; attempt < 9; attempt++) {
            const position: Vec2 = [random.range(1.5, context.size - 1.5), random.range(1.5, context.size - 1.5)];
            if (!context.placement.claim(rectAround(position, 1.1))) continue;
            const placement = { position, turns: randomTurns(random), pose: { yaw: random.range(-0.15, 0.15) } };
            const kind = random.weighted({
                skip: 3,
                bags: 3,
                bin: 2,
                crates: 1.5,
                cones: 1,
                hydrant: 0.6,
                streetBin: 1,
                bench: 0.8,
                chair: 0.7,
            });
            if (kind === 'skip') addDumpster(context, placement);
            else if (kind === 'bags') addTrashBags(context, placement);
            else if (kind === 'bin') addWheelieBin(context, placement);
            else if (kind === 'crates') addCrateStack(context, placement);
            else if (kind === 'hydrant') addHydrant(context, placement);
            else if (kind === 'streetBin') addStreetBin(context, placement);
            else if (kind === 'bench') addStreetBench(context, placement, random.range(1.4, 1.8));
            else if (kind === 'chair') addCafeChair(context, { ...placement, pose: { yaw: random.range(-1, 1) } });
            else addTrafficCones(context, placement);
        }
    },
};

/** What the back of a block has up its walls where it is solid: a drainpipe, a unit or two, a sign. */
const backFacades = (context: ChunkContext, sides: readonly Side[]): void => {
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

/**
 * A courtyard between four walls of flats, washing lines strung across it from pole to pole, tubs and a
 * mangle under them, a fire escape down one wall and a bulb on a wire. Everything hung is dry and no one comes.
 */
const washingCourt: Archetype = {
    zone: 'alley',
    label: 'Washing courtyard',
    weight: 2.2,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        washingLines(
            context,
            frame,
            [random.range(3, 5.5), random.range(7, 9), random.range(10.5, 13)].slice(0, random.integer(2, 3)),
        );
        scatterIn(context, innerRect(context, 2), random.integer(5, 9), 0.7, (position) => {
            const kind = random.weighted({
                drum: 1.5,
                bin: 2,
                crates: 1.5,
                chair: 1.5,
                bicycle: 1,
                bags: 1.2,
                cafe: 0.8,
            });
            const placement = { position, turns: randomTurns(random), pose: { yaw: random.range(-0.6, 0.6) } };
            if (kind === 'drum') addDrum(context, placement);
            else if (kind === 'bin') addWheelieBin(context, placement);
            else if (kind === 'crates') addCrateStack(context, placement);
            else if (kind === 'chair') addCafeChair(context, placement);
            else if (kind === 'bicycle') addBicycle(context, placement);
            else if (kind === 'bags') addTrashBags(context, placement);
            else addCafeTable(context, { ...placement, pose: undefined });
        });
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
 * A loading bay: a raised dock down one wall with roller doors in it and a stair at its end, pallets and
 * cardboard stacked on it, and a bay of cobbles in front where a lorry would back in, a dumpster left there.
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
        scatterIn(context, dock, 8, 0.5, (position) => {
            const kind = random.weighted({ crates: 3, boxes: 2, bags: 1, drum: 1 });
            const placement = { position, turns: randomTurns(random), elevation: 1.0 };
            if (kind === 'crates') addCrateStack(context, placement);
            else if (kind === 'boxes') addBoxStack(context, placement);
            else if (kind === 'bags') addTrashBags(context, placement);
            else addDrum(context, placement);
        });
        scatterIn(context, innerRect(context, 2), 3, 1.3, (position) =>
            addDumpster(context, { position, turns: randomTurns(random) }),
        );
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
 * A row of lock-up garages along a wall: roller doors shut or run half up on darkness, an oil-stained
 * apron, a car left nosed against one door, a bike against another and a bulb over each.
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
        const block = sideStrip(context, side, 0.5);
        context.placement.reserve(block);
        for (let bay = 0; bay < bays; bay++) {
            const along = 2 + ((size - 4) / bays) * (bay + 0.5);
            const height = random.chance(0.35) ? random.range(1.0, 1.7) : 2.4;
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
        const car = pointOnSide(context, side, random.pick([4, 8, 12]), 3.4);
        if (context.placement.claim(rectAround(car, 2.4, 1.2)))
            addParkedCar(context, { position: car, turns: towards }, random);
        scatterIn(context, innerRect(context, 3), 4, 0.6, (position) => {
            const kind = random.weighted({ bike: 2, scooter: 1, bin: 2, drum: 1.5, cones: 1 });
            const placement = { position, turns: randomTurns(random) };
            if (kind === 'bike') addBicycle(context, placement);
            else if (kind === 'scooter') addScooter(context, placement);
            else if (kind === 'bin') addWheelieBin(context, placement);
            else if (kind === 'drum') addDrum(context, placement);
            else addTrafficCones(context, placement);
        });
        backFacades(
            context,
            sides.filter((other) => other !== side),
        );
    },
};

/**
 * The back of a restaurant: a kitchen door with a step and a bulb over it, an extractor breathing out
 * steam, grease drums and bins crowding the wall, a crate of bottles and the chair where the cook smokes.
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
        for (const offset of [-1.5, -0.7, 0.7, 1.5, 2.4, -2.4]) {
            const position = pointOnSide(context, side, door + offset, 0.8);
            if (!context.placement.claim(rectAround(position, 0.5))) continue;

            const turns = facingInto(side);
            const kind = random.weighted({ drum: 2, bin: 2.5, crates: 2, bags: 1.5, skip: 0.6 });
            if (kind === 'drum') addDrum(context, { position, turns });
            else if (kind === 'bin') addWheelieBin(context, nudged(random, { position, turns }, 0.4, 0.1));
            else if (kind === 'crates') addCrateStack(context, nudged(random, { position, turns }, 0.1, 0.05));
            else if (kind === 'bags') addTrashBags(context, { position, turns });
            else addDumpster(context, { position, turns });
        }
        const chair = pointOnSide(context, side, door + random.range(3.2, 4.4), 1.0);
        if (context.placement.claim(rectAround(chair, 0.5)))
            addCafeChair(context, { position: chair, turns: facingInto(side), pose: { yaw: random.range(-0.5, 0.5) } });
        scatterIn(context, innerRect(context, 3), 3, 0.6, (position) => addCafeTable(context, { position, turns: 0 }));
        backFacades(
            context,
            sides.filter((other) => other !== side),
        );
    },
};

/** A bike shed: a corrugated roof on posts over racks of bicycles, a padlocked cage, a pile of tyres. */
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
        for (let row = 0; row < 2; row++) {
            const z = shed.z0 + 1.1 + row * 2;
            addBikeRack(context, { position: [shed.x0 + 2.4, z], turns: 0 }, 4);
            addBikeRack(context, { position: [shed.x0 + 5.1, z], turns: 0 }, 2);
            for (let slot = 0; slot < 5; slot++)
                if (random.chance(0.6))
                    addBicycle(context, {
                        position: [shed.x0 + 0.9 + slot * 1.1, z + 0.3],
                        turns: 1,
                        pose: { yaw: random.range(-0.1, 0.1) },
                    });
        }
        scatterIn(context, innerRect(context, 2), 5, 0.6, (position) => {
            const kind = random.weighted({ bin: 1, bicycle: 2, bags: 1, drum: 1, scooter: 1 });
            const placement = { position, turns: randomTurns(random) };
            if (kind === 'bin') addWheelieBin(context, placement);
            else if (kind === 'bicycle') addBicycle(context, placement);
            else if (kind === 'bags') addTrashBags(context, placement);
            else if (kind === 'drum') addDrum(context, placement);
            else addScooter(context, placement);
        });
        addBulb(context, [shed.x0 + 3.5, roofHeight - 0.1, shed.z0 + 2], {
            material: 'bulbWarm',
            candela: 8,
            cableTop: roofHeight,
        });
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
 * pipework, one bulb on a long cable and a ladder dangling short of the ground. Now and then the escapes
 * have melted into one another.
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
        const decay = random.chance(0.3) ? randomPropDecay(random) : undefined;
        scatterIn(context, innerRect(context, 2.4), 6, 0.7, (position) => {
            const kind = random.weighted({ bin: 2, crates: 1.5, bags: 1.5, drum: 1.2, chair: 1 });
            const placement = { position, turns: randomTurns(random), ...(decay ? { decay } : {}) };
            if (kind === 'bin') addWheelieBin(context, placement);
            else if (kind === 'crates') addCrateStack(context, placement);
            else if (kind === 'bags') addTrashBags(context, placement);
            else if (kind === 'drum') addDrum(context, placement);
            else addCafeChair(context, placement);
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
