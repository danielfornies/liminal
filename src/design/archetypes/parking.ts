import type { ChunkContext } from '../../construction/ChunkContext';
import { addDescendingShaft } from '../../construction/elements/descent';
import { addBareBulb, addGlow, addTubeLight } from '../../construction/elements/lighting';
import { addEdgeGuard, addPathGuard, addSlab, arcPath, polar } from '../../construction/elements/organic';
import { addHelixRamp } from '../../construction/elements/ramps';
import { circlePoints } from '../../construction/elements/rotunda';
import { addColumn } from '../../construction/elements/structure';
import {
    buildFloorPlan,
    layFloorPlan,
    openRooms,
    type PlanRoom,
    type PlanStyle,
    roomCentre,
} from '../../construction/floorPlan';
import { addCeilingPipe, addShelving, addTank } from '../../construction/props/basementProps';
import { addParkedCar } from '../../construction/props/car';
import {
    addBollard,
    addCafeChair,
    addCrateStack,
    addDumpster,
    addHydrant,
    addNewspaperBox,
    addStreetBench,
    addStreetBin,
    addTrafficCones,
    addTrashBags,
    addWheelieBin,
} from '../../construction/props/cityProps';
import { addBoxStack } from '../../construction/props/officeProps';
import { buildInteriorWall } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { Archetype } from './archetype';
import { alongRoomWall, backWallOf, freeInRoom, halfMetres, roomShape, roomSides } from './planRecipes';
import {
    type AxisFrame,
    alongWall,
    anyWay,
    axisFrame,
    ceilingLightGrid,
    claimAgainstRoomWall,
    fixtureState,
    gridCenters,
    nudged,
    preferredAxis,
    randomTurns,
    solidSides,
} from './recipes';

const paintHeight = 0.004;

/** A painted rect on the floor. */
const paint = (context: ChunkContext, rect: Rect, material: MaterialKey = 'paintYellow'): void =>
    context.mesh.level(material, rect, paintHeight);

/** A low box on the floor, such as a wheel stop. */
const floorBox = (
    context: ChunkContext,
    frame: AxisFrame,
    along: Vec2,
    across: Vec2,
    height: number,
    material: MaterialKey,
) => {
    const [x0, z0] = frame.point(along[0], across[0]);
    const [x1, z1] = frame.point(along[1], across[1]);
    context.mesh.box(
        material,
        [Math.min(x0, x1), 0, Math.min(z0, z1)],
        [Math.max(x0, x1), height, Math.max(z0, z1)],
        ['bottom'],
    );
};

/** A painted arrow down the lane, pointing towards the frame's end. */
const laneArrow = (context: ChunkContext, frame: AxisFrame, along: number, across: number): void => {
    paint(context, frame.rect([along - 1.2, along + 0.2], [across - 0.12, across + 0.12]), 'roadPaint');
    const tip = (a: number, c: number): Vec3 => {
        const [x, z] = frame.point(a, c);
        return [x, paintHeight, z];
    };
    context.mesh.quad(
        'roadPaint',
        [
            tip(along + 0.2, across - 0.45),
            tip(along + 0.9, across),
            tip(along + 0.9, across),
            tip(along + 0.2, across + 0.45),
        ],
        [0, 1, 0],
    );
};

/** Diagonal yellow hatching over `rect`: no parking. */
const hatching = (context: ChunkContext, frame: AxisFrame, along: Vec2, across: Vec2): void => {
    const point = (a: number, c: number): Vec3 => {
        const [x, z] = frame.point(a, c);
        return [x, paintHeight, z];
    };
    const depth = across[1] - across[0];
    for (let start = along[0]; start + depth < along[1]; start += 0.7) {
        context.mesh.quad(
            'paintYellow',
            [
                point(start, across[0]),
                point(start + 0.25, across[0]),
                point(start + 0.25 + depth, across[1]),
                point(start + depth, across[1]),
            ],
            [0, 1, 0],
        );
    }
    for (const c of across) paint(context, frame.rect(along, [c - 0.05, c + 0.05]));
};

type BayRow = { across: Vec2; nose: 1 | -1 };

const bayWidth = 2.5;

/** Six painted bays along one side of the lane, a column every second line, some bays taken. */
const bayRow = (context: ChunkContext, frame: AxisFrame, row: BayRow, start: number, occupancy: number): void => {
    const { random } = context;
    const rowMiddle = (row.across[0] + row.across[1]) / 2;
    const [laneEdge, wallEdge] = row.nose > 0 ? [row.across[0], row.across[1]] : [row.across[1], row.across[0]];
    for (let index = 0; index < 6; index++) {
        const center = start + (index + 0.5) * bayWidth;
        const wheelStop = wallEdge - row.nose * 0.9;
        floorBox(context, frame, [center - 0.8, center + 0.8], [wheelStop - 0.08, wheelStop + 0.08], 0.1, 'curb');
        if (!random.chance(occupancy)) continue;

        const across = rowMiddle + random.range(-0.15, 0.15);
        const position = frame.point(center, across);
        const footprint = frame.rect([center - 1, center + 1], [across - 2.35, across + 2.35]);
        const noseIn = random.chance(0.8) ? row.nose : row.nose === 1 ? -1 : 1;
        if (context.placement.claim(footprint, { borderMargin: 0.15, ignoreOpenEdges: true }))
            addParkedCar(context, nudged(random, { position, turns: frame.facingAcross(noseIn) }, 0.03, 0.12), random);
    }
    for (let index = 0; index <= 6; index++) {
        const along = start + index * bayWidth;
        paint(context, frame.rect([along - 0.05, along + 0.05], [row.across[0] + 0.4, row.across[1] - 0.2]));
        if (index === 2 || index === 4) {
            addColumn(context, frame.point(along, laneEdge + row.nose * 0.45), {
                style: 'square',
                radius: 0.3,
                material: 'garageConcrete',
            });
        }
    }
};

/** Something left in a car park by whoever last used it: bags, cones, crates, a bin, a bollard or a lone chair. */
const deckThing = (context: ChunkContext, placement: PropPlacement): void => {
    const { random } = context;
    const kind = random.weighted({
        bags: 3,
        bin: 2,
        crates: 2,
        cones: 2.5,
        bollard: 1.5,
        streetBin: 1.5,
        chair: 1.2,
        news: 0.5,
        hydrant: 0.5,
        bench: 0.6,
        skip: 0.8,
    });
    if (kind === 'bags') addTrashBags(context, placement);
    else if (kind === 'bin') addWheelieBin(context, placement);
    else if (kind === 'crates') addCrateStack(context, placement);
    else if (kind === 'cones') addTrafficCones(context, placement);
    else if (kind === 'bollard') addBollard(context, placement);
    else if (kind === 'streetBin') addStreetBin(context, placement);
    else if (kind === 'chair') addCafeChair(context, { ...placement, pose: { yaw: random.range(-1, 1) } });
    else if (kind === 'news') addNewspaperBox(context, placement);
    else if (kind === 'hydrant') addHydrant(context, placement);
    else if (kind === 'bench') addStreetBench(context, placement, 1.3);
    else addDumpster(context, placement);
};

/** A few things against the walls of the deck that are solid, where the bays leave room. */
const deckLitter = (context: ChunkContext, odds: number): void => {
    const { random } = context;
    for (const side of solidSides(context))
        alongWall(context, side, 3.4, [2.1, 1.3], (position, turns) => {
            if (random.chance(odds)) deckThing(context, nudged(random, { position, turns }, 0.05, 0.1));
        });
};

/** Bays down both sides of a two-way lane, with its centre line and arrows painted on. */
const parkingBays = (context: ChunkContext, frame: AxisFrame, occupancy: number): void => {
    const { size } = context;
    const middle = size / 2;
    const start = (size - bayWidth * 6) / 2;
    bayRow(context, frame, { across: [0.3, middle - 3], nose: -1 }, start, occupancy);
    bayRow(context, frame, { across: [middle + 3, size - 0.3], nose: 1 }, start, occupancy);
    for (let along = 1; along < size - 1; along += 3)
        paint(context, frame.rect([along, along + 1.5], [middle - 0.06, middle + 0.06]));
    laneArrow(context, frame, size * 0.3, middle + 1.5);
    laneArrow(context, frame, size * 0.7, middle + 1.5);
    if (context.random.chance(0.25)) {
        const position = frame.point(context.random.range(2, size - 2), middle + context.random.range(-0.8, 0.8));
        if (context.placement.claim(rectAround(position, 0.9)))
            addTrafficCones(context, { position, turns: randomTurns(context.random) });
    }
};

const parkingDeck: Archetype = {
    zone: 'parking',
    label: 'Parking bays',
    weight: 3,
    build: (context) => {
        const frame = axisFrame(preferredAxis(context));
        parkingBays(context, frame, context.random.range(0.25, 0.6));
        deckLitter(context, 0.35);
        ceilingLightGrid(context, {
            kind: 'tube',
            spacing: 4,
            axis: frame.axis,
            odds: { flickering: 0.2, dead: 0.25 },
        });
    },
};

/** A glowing sign on its own little box. */
const exitSign = (context: ChunkContext, center: Vec3, alongX: boolean): void => {
    const [x, y, z] = center;
    const [hx, hz] = alongX ? [0.3, 0.06] : [0.06, 0.3];
    addGlow(context, 'signalGreen', { behavior: steadyLight, lightPosition: [x, y - 0.3, z], candela: 2 }, (slot) =>
        context.mesh.box(slot, [x - hx, y - 0.12, z - hz], [x + hx, y + 0.12, z + hz]),
    );
};

const liftLobby: Archetype = {
    zone: 'parking',
    label: 'Lift lobby',
    takesStairs: false,
    weight: 1,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const core = frame.rect([middle - 2.2, middle + 2.2], [middle - 1.6, middle + 1.6]);
        const facing = random.chance(0.5) ? 1 : -1;
        const front = facing > 0 ? middle + 1.6 : middle - 1.6;
        const back = facing > 0 ? middle - 1.6 : middle + 1.6;
        const corner = (a: number, c: number) => frame.point(a, c);
        buildInteriorWall(context, corner(middle - 2.2, front), corner(middle + 2.2, front), {
            thickness: 0.25,
            openings: [{ start: middle - 0.7, end: middle + 0.7, height: 2.1 }],
        });
        buildInteriorWall(context, corner(middle - 2.2, back), corner(middle + 2.2, back), { thickness: 0.25 });
        for (const along of [middle - 2.2, middle + 2.2])
            buildInteriorWall(context, corner(along, middle - 1.6), corner(along, middle + 1.6), { thickness: 0.25 });
        context.placement.reserve(core);
        const doorFace = back + facing * 0.14;
        for (const along of [middle - 1, middle + 1]) {
            const [ax, az] = frame.point(along - 0.5, doorFace);
            const [bx, bz] = frame.point(along + 0.5, doorFace + facing * 0.03);
            context.mesh.box('chrome', [ax, 0, az], [bx, 2.1, bz]);
            const [lx, lz] = frame.point(along, doorFace + facing * 0.04);
            addGlow(context, 'signalAmber', { behavior: steadyLight }, (slot) =>
                context.mesh.sphere(slot, [lx, 2.3, lz], 0.04, 8),
            );
        }
        const [sx, sz] = frame.point(middle, front + facing * 0.16);
        exitSign(context, [sx, 2.35, sz], frame.axis === 'x');
        hatching(
            context,
            frame,
            [middle - 2.2, middle + 2.2],
            facing > 0 ? [front + 0.3, front + 2.4] : [front - 2.4, front - 0.3],
        );
        for (const along of [middle - 2.6, middle + 2.6]) {
            for (const across of [middle - 2, middle + 2]) {
                const position = frame.point(along, across);
                if (context.placement.claim(rectAround(position, 0.15))) addBollard(context, { position, turns: 0 });
            }
        }
        // A row of painted bays behind the core, noses to the outer wall; in front, past the hatching, a car or
        // two left lengthwise along the lane.
        const taken = random.range(0.3, 0.65);
        const behind: Vec2 = facing > 0 ? [0.3, back - 0.4] : [back + 0.4, size - 0.3];
        bayRow(context, frame, { across: behind, nose: facing > 0 ? -1 : 1 }, (size - bayWidth * 6) / 2, taken);
        const lane = facing > 0 ? (front + 2.4 + size) / 2 : front - 2.4 - (front - 2.4) / 2;
        for (const along of [3.2, size - 3.2]) {
            const position = frame.point(along + random.range(-0.6, 0.6), lane);
            const footprint = frame.rect([along - 2.35, along + 2.35], [lane - 1.05, lane + 1.05]);
            if (random.chance(taken * 0.6) && context.placement.claim(footprint))
                addParkedCar(
                    context,
                    nudged(random, { position, turns: frame.facingAlong(random.chance(0.5) ? 1 : -1) }, 0.04, 0.1),
                    random,
                    0.3,
                );
        }
        deckLitter(context, 0.3);
        ceilingLightGrid(context, {
            kind: 'tube',
            spacing: 4,
            axis: frame.axis,
            odds: { flickering: 0.25, dead: 0.35 },
        });
    },
};

/**
 * A round pit in the deck where a ramp spirals down round a concrete core, two turns and more, to a
 * level the rest of the car park does not have.
 */
/** Tube lights on a 4 m grid over the deck, except within `clearance` of `center`. */
const addTubesAround = (context: ChunkContext, center: Vec2, clearance: number): void => {
    for (const x of gridCenters(context.size, 4)) {
        for (const z of gridCenters(context.size, 4)) {
            if (Math.hypot(x - center[0], z - center[1]) <= clearance) continue;

            const state = fixtureState(context.random, { flickering: 0.2, dead: 0.2 }, context.blackoutAt([x, z]));
            addTubeLight(context, [x, z], 'x', state);
        }
    }
};

/** The way each side lies from a chunk's middle, as an angle on the floor plane. */
const sideAngle: Record<Side, number> = { e: 0, s: Math.PI / 2, w: Math.PI, n: -Math.PI / 2 };

/**
 * Where a helix ramp winding `direction` from a corner starts and how many turns it takes, to end a little
 * before the doorway at the foot of its shaft facing `side`: one corner leaves it a little over a turn and
 * a half, the turn above then passing over the doorway high enough to clear it.
 */
const helixToward = (side: Side, direction: number): { entry: number; turns: number } => {
    const end = sideAngle[side] - direction * 0.45;
    const turn = Math.PI * 2;
    const options = [0, 1, 2, 3].map((corner) => {
        const entry = corner * (Math.PI / 2) + Math.PI / 4;
        const rest = ((((end - entry) * direction) % turn) + turn) % turn;
        return { entry, turns: 1 + rest / turn };
    });
    return options.reduce((best, option) =>
        Math.abs(option.turns - 1.55) < Math.abs(best.turns - 1.55) ? option : best,
    );
};

/**
 * A round shaft with a ramp winding down round a core to the room a storey below, its foot opening onto
 * it through a passage; or, with nowhere below to reach, to a floor of its own.
 */
const helixRamp: Archetype = {
    zone: 'parking',
    label: 'Helix ramp',
    weight: 0,
    descender: { weight: 1.5, drops: [4.5, 4.5] },
    takesStairs: false,
    build: (context) => {
        const { size, random } = context;
        const center: Vec2 = [size / 2, size / 2];
        const [core, radius] = [2, 5.6];
        const direction = random.pick([1, -1]);
        const wall = 'garageConcrete';
        const { depth, descent } = addDescendingShaft(context, rectAround(center, radius), {
            fallback: random.pick([4.6, 5.2]),
            wall,
            floor: wall,
            round: circlePoints(center, radius, 48),
            height: 2.25,
        });
        const { entry, turns } = descent
            ? helixToward(descent.side, direction)
            : { entry: random.integer(0, 3) * (Math.PI / 2) + Math.PI / 4, turns: 1.6 };
        const landing = 0.55 * direction;
        const ramp: Vec2 = [core + 0.05, radius - 0.05];
        addSlab(
            context,
            [
                ...arcPath(center, ramp[1], entry - landing, entry, 6),
                ...arcPath(center, ramp[0], entry, entry - landing, 3),
            ],
            0,
            { thickness: 0.35, material: wall, guard: false },
        );
        addEdgeGuard(context, polar(center, entry - landing, ramp[0]), polar(center, entry - landing, ramp[1]), 0, {
            style: 'parapet',
            material: wall,
        });
        addHelixRamp(context, {
            center,
            radii: ramp,
            startAngle: entry,
            sweep: direction * turns * Math.PI * 2,
            from: 0,
            to: -depth,
            material: wall,
        });
        const [a, b] = [entry - landing, entry].sort((x, y) => x - y);
        const toPath = (angle: number) => (((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) * radius;
        addPathGuard(context, circlePoints(center, radius + 0.08, 48), 0, {
            closed: true,
            style: 'parapet',
            material: wall,
            gaps: [[toPath(a), toPath(a) + (b - a) * radius]],
        });
        context.mesh.cylinder(wall, center, core, [-depth, context.ceilingHeight], { segments: 28 });
        context.addCircleCollider(center, core);
        for (const level of [0.3, 0.75]) {
            const angle = entry + direction * turns * Math.PI * 2 * level + direction * 0.6;
            const [x, z] = polar(center, angle, core + 0.12);
            addBareBulb(context, [x, -depth * level + 1.9, z], { material: 'sodium', candela: 6 });
        }
        addTubesAround(context, center, radius + 0.6);
    },
};

/** Rooms along a car park's back wall: plant, bins, storage cages, behind steel doors off the lane. */
const plantRooms: PlanStyle = {
    layouts: { hall: 1 },
    corridorWidth: [1.6, 2],
    roomWidth: [2.8, 5.5],
    roomDepth: 5,
    hall: 0.04,
    door: { width: 1.2, height: 2.1 },
    locked: 0.3,
    connecting: 0.1,
};

/** A few things left about a room off the car park at free spots: crates, bags, cones, a bin, a chair. */
const roomClutter = (context: ChunkContext, room: PlanRoom, count: number): void => {
    const { random } = context;
    const { interior } = room;
    for (let attempt = 0, placed = 0; attempt < count * 4 && placed < count; attempt++) {
        const at: Vec2 = [
            random.range(interior.x0 + 0.8, interior.x1 - 0.8),
            random.range(interior.z0 + 0.8, interior.z1 - 0.8),
        ];
        if (!freeInRoom(room, at, [0.8, 0.8]) || !context.placement.claim(rectAround(at, 0.6))) continue;
        const kind = random.weighted({ crates: 3, bags: 2.5, cones: 2, bin: 1.5, chair: 1.5, streetBin: 1 });
        const placement = anyWay(random, at);
        if (kind === 'crates') addCrateStack(context, placement);
        else if (kind === 'bags') addTrashBags(context, placement);
        else if (kind === 'cones') addTrafficCones(context, placement);
        else if (kind === 'bin') addWheelieBin(context, placement);
        else if (kind === 'chair') addCafeChair(context, placement);
        else addStreetBin(context, placement);
        placed++;
    }
};

/** Tanks on legs and pipes along the ceiling: a plant room humming to itself. */
const plantRoom = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const { interior } = room;
    const wanted = random.integer(1, 3);
    for (let attempt = 0, tanks = 0; attempt < 8 && tanks < wanted; attempt++) {
        const radius = random.range(0.45, 0.7);
        const at: Vec2 = [
            random.range(interior.x0 + radius + 0.2, interior.x1 - radius - 0.2),
            random.range(interior.z0 + radius + 0.2, interior.z1 - radius - 0.2),
        ];
        if (!freeInRoom(room, at, [radius + 0.1, radius + 0.1])) continue;
        if (!context.placement.claim(rectAround(at, radius + 0.1))) continue;
        addTank(context, at, radius, Math.min(context.ceilingHeight - 0.5, random.range(1.4, 2)));
        tanks++;
    }
    const { axis } = roomShape(room);
    const across = axis === 'x' ? interior.z0 + 0.3 : interior.x0 + 0.3;
    const [from, to]: [Vec2, Vec2] =
        axis === 'x'
            ? [
                  [interior.x0, across],
                  [interior.x1, across],
              ]
            : [
                  [across, interior.z0],
                  [across, interior.z1],
              ];
    addCeilingPipe(context, from, to, {
        drop: 0.2,
        radius: 0.08,
        material: random.pick(['metalPaint', 'metalRust', 'metalDark'] as const),
    });
    roomClutter(context, room, random.integer(0, 2));
};

/** Wheelie bins in a row down a wall, a skip at the back, bags dumped round them. */
const binStore = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    const back = backWallOf(room);
    const skip = claimAgainstRoomWall(context, room.rect, back, [2, 1.3], 0.65, random.range(-0.4, 0.4));
    if (skip) addDumpster(context, nudged(random, skip, 0.05, 0.05));
    for (const side of roomSides(room).long.filter((each) => each !== back))
        alongRoomWall(
            context,
            room,
            side,
            0.85,
            [0.7, 0.8],
            (placement) => {
                if (random.chance(0.75)) addWheelieBin(context, nudged(random, placement, 0.1, 0.02));
            },
            0.4,
        );
    const { interior } = room;
    const piles = random.integer(1, 3);
    for (let attempt = 0, heaps = 0; attempt < 6 && heaps < piles; attempt++) {
        const at: Vec2 = [
            random.range(interior.x0 + 1, interior.x1 - 1),
            random.range(interior.z0 + 1, interior.z1 - 1),
        ];
        if (!freeInRoom(room, at, [0.9, 0.9]) || !context.placement.claim(rectAround(at, 0.8))) continue;
        addTrashBags(context, anyWay(random, at));
        heaps++;
    }
    roomClutter(context, room, random.integer(0, 1));
};

/** Steel shelving down the walls of a storage cage, boxes on the floor between. */
const storageCage = (context: ChunkContext, room: PlanRoom): void => {
    const { random } = context;
    for (const side of roomSides(room).long)
        alongRoomWall(context, room, side, 2.1, [2, 0.6], (placement) => addShelving(context, placement, 2, 2.1), 0.3);
    const { interior } = room;
    const boxes = random.integer(2, 6);
    for (let attempt = 0; attempt < boxes; attempt++) {
        const at: Vec2 = [
            random.range(interior.x0 + 0.8, interior.x1 - 0.8),
            random.range(interior.z0 + 0.8, interior.z1 - 0.8),
        ];
        if (freeInRoom(room, at, [0.75, 0.75]) && context.placement.claim(rectAround(at, 0.35)))
            addBoxStack(context, anyWay(random, at));
    }
    roomClutter(context, room, random.integer(0, 2));
};

/**
 * A deck with one row of bays along a wall, the lane before them, and across the lane a band of rooms
 * behind steel doors: plant rooms, bin stores, storage cages, under the same low ceiling.
 */
const serviceDeck: Archetype = {
    zone: 'parking',
    label: 'Bays and plant rooms',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        // The bays and the lane take eleven metres or so against one side; the rooms take the rest.
        const deck = halfMetres(context, [10.5, 11.5]);
        const atStart = random.chance(0.5);
        const across: Vec2 = atStart ? [0, deck] : [size - deck, size];
        const rect = frame.rect([0, size], across);
        const plan = layFloorPlan(context, plantRooms, { halls: [rect] });
        buildFloorPlan(context, plan, {
            finish: { lower: 'garageConcrete', upper: 'garageConcrete', wainscotHeight: 1.2 },
            leaf: 'metalPaint',
            casing: 'metalDark',
            leafOpen: 0.7,
        });
        const row: BayRow = atStart ? { across: [0.3, 5.3], nose: -1 } : { across: [size - 5.3, size - 0.3], nose: 1 };
        bayRow(context, frame, row, (size - bayWidth * 6) / 2, random.range(0.25, 0.65));
        deckLitter(context, 0.3);
        const lane = atStart ? deck - 3 : size - deck + 3;
        for (let along = 1; along < size - 1; along += 3)
            paint(context, frame.rect([along, along + 1.5], [lane - 0.06, lane + 0.06]));
        laneArrow(context, frame, size * 0.3, lane + (atStart ? 1.5 : -1.5));
        laneArrow(context, frame, size * 0.7, lane + (atStart ? 1.5 : -1.5));
        ceilingLightGrid(
            context,
            { kind: 'tube', spacing: 4, axis: frame.axis, odds: { flickering: 0.2, dead: 0.25 } },
            rect,
        );
        for (const room of openRooms(plan)) {
            const kind = random.weighted({ plant: 2, bins: 1.5, cage: 1.5, bare: 0.6 });
            if (kind === 'plant') plantRoom(context, room);
            else if (kind === 'bins') binStore(context, room);
            else if (kind === 'cage') storageCage(context, room);
            else roomClutter(context, room, random.integer(1, 3));
            if (random.chance(0.8))
                addTubeLight(
                    context,
                    roomCentre(room),
                    roomShape(room).axis,
                    fixtureState(random, { flickering: 0.3, dead: 0.25 }, context.blackoutAt(roomCentre(room))),
                );
        }
    },
};

export const parkingArchetypes = { parkingDeck, liftLobby, helixRamp, serviceDeck } satisfies Record<string, Archetype>;
