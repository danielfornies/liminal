import type { ChunkContext } from '../../construction/ChunkContext';
import { addNeonTube } from '../../construction/elements/fittings';
import { addBulb, addGlow } from '../../construction/elements/lighting';
import { addPlatform } from '../../construction/elements/platforms';
import { addWallPanel } from '../../construction/elements/wallDecor';
import { addDanceMachine } from '../../construction/props/arcadeProps';
import { addCrateStack, addVendingMachine } from '../../construction/props/cityProps';
import {
    addBlinder,
    addClubSign,
    addDancer,
    addDjBooth,
    addLedDots,
    addLightBars,
    addSmokeBank,
    addSpeakerStack,
    addStrobe,
    addVelvetRope,
    addWatcher,
    clubBlink,
    clubCycle,
    watchingPoses,
} from '../../construction/props/clubProps';
import { addFusedBodies, type FusedForm, fusedFootprint } from '../../construction/props/fusedBodies';
import { addAshStand } from '../../construction/props/hallProps';
import { addBeanBag } from '../../construction/props/homeFurniture';
import { addSofa } from '../../construction/props/homeProps';
import { addBoxStack } from '../../construction/props/officeProps';
import { addChangingCabin, addMopBucket, addWashstand } from '../../construction/props/serviceProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { yawTo } from '../../shared/geometry';
import { rectAround, rectCenter, rectOf, rectsOverlap } from '../../shared/rect';
import type { PropPlacement, QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import { type LightBehavior, steadyLight } from '../../types/lights';
import { oppositeSide, type Side } from '../../types/world';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import { facingInto, innerRect, lowerCeiling, pointOnSide, randomSolidSide } from './cityRecipes';
import { dancerStyle, dancersIn, hysteriaOf } from './clubCrowd';
import { clubCrushArchetypes } from './clubCrushes';
import { clubHallArchetypes } from './clubHalls';
import { redFrames } from './clubSteps';
import { clubVenueArchetypes } from './clubVenues';
import { rankOf } from './grandKit';
import {
    alongWall,
    axisFrame,
    type CellularPlan,
    type CellularRoom,
    cellularPlan,
    claimAgainstRoomWall,
    claimFreeSpot,
    preferredAxis,
    solidSides,
    turnsToward,
    twinsIn,
} from './recipes';

/**
 * The club's tight rooms: black corridors, the toilets, booths behind a rope, a room of beanbags, the DJ's
 * back room and a maze of mirrors. Each is low and close, and the beat comes through its walls. The rooms
 * packed with people are in `clubCrushes.ts`, and the halls in `clubHalls.ts`.
 */

/** How often a close room's ceiling comes down to a hand or two over the head. */
const crushingOdds = 0.35;

/** A bar of neon from `from` to `to`, with the light it gives. */
const glowBar = (
    context: ChunkContext,
    from: Vec3,
    to: Vec3,
    material: MaterialKey,
    behavior: LightBehavior = steadyLight,
    candela = 5,
): void => addNeonTube(context, [from, to], { material, behavior, candela, radius: 0.03 }, [0, -0.35, 0]);

/** A fluorescent tube hung at `height` over `[x, z]`, `along` an axis, failing now and then. */
const hungTube = (
    context: ChunkContext,
    [x, z]: Vec2,
    height: number,
    axis: 'x' | 'z',
    behavior: LightBehavior,
): void => {
    const [dx, dz] = axis === 'x' ? [0.6, 0] : [0, 0.6];
    addGlow(context, 'tube', { behavior, lightPosition: [x, height - 0.3, z], candela: 8 }, (slot) =>
        context.mesh.tube(slot, [x - dx, height - 0.06, z - dz], [x + dx, height - 0.06, z + dz], 0.02, 8),
    );
    context.mesh.box(
        'metalPaint',
        [x - dx - 0.03, height - 0.03, z - dz - 0.03],
        [x + dx + 0.03, height, z + dz + 0.03],
    );
};

/** A point on the edge wall at `side`, `along` it and `height` up, a hand's breadth off the face. */
const wallPoint = (context: ChunkContext, side: Side, along: number, height: number): Vec3 => {
    const near = 0.2;
    const far = context.size - near;
    switch (side) {
        case 'n':
            return [along, height, near];
        case 's':
            return [along, height, far];
        case 'w':
            return [near, height, along];
        case 'e':
            return [far, height, along];
    }
};

/** Scribbles in ultraviolet paint on the edge wall at `side`, glowing where the black light finds them. */
const blackLightTags = (context: ChunkContext, side: Side, count: number): void => {
    const { random, size } = context;
    for (let tag = 0; tag < count; tag++) {
        const along = random.range(2, size - 2);
        const height = random.range(1, 2.2);
        if (!context.mountOnWall(side, [along - 0.6, along + 0.6], [height - 0.4, height + 0.4])) continue;

        const points = Array.from({ length: 7 }, (_, index) =>
            wallPoint(
                context,
                side,
                along - 0.5 + index * 0.17,
                height + (index % 2 === 0 ? 0.18 : -0.18) * random.range(0.4, 1.2),
            ),
        );
        addNeonTube(context, points, {
            material: random.pick(['neonViolet', 'neonCyan', 'neonPink', 'neonGreen'] as const),
            radius: 0.012,
            candela: 0.6,
        });
    }
};

/** A rail of coats on hangers, `length` along x, facing +z: dark wool, leather and the odd bright anorak. */
const addCoatRail = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        mesh.tube('chrome', [-half, 1.85, 0], [half, 1.85, 0], 0.014, 6);
        for (const x of [-half, half]) {
            mesh.tube('chrome', [x, 0, 0], [x, 1.85, 0], 0.014, 6);
            mesh.box('chrome', [x - 0.2, 0, -0.2], [x + 0.2, 0.03, 0.2]);
        }
        const coats = Math.floor(length / 0.13);
        for (let coat = 0; coat < coats; coat++) {
            const x = -half + 0.15 + (coat * (length - 0.3)) / Math.max(1, coats - 1);
            const cloth = random.pick([
                'fabricDark',
                'fabricDark',
                'velvet',
                'rubber',
                'plumVelvet',
                'fairBlue',
            ] as const);
            const drop = random.range(0.85, 1.25);
            mesh.ellipsoid(
                cloth,
                [x, 1.78 - drop / 2, random.range(-0.03, 0.03)],
                [0.1, drop / 2, 0.17],
                [0, 1, 0],
                0,
                6,
            );
        }
        context.addBoxCollider({ x0: -half, z0: -0.25, x1: half, z1: 0.25 });
    });

type CellKind = 'coats' | 'store' | 'cleaner' | 'smoking' | 'bare';

/** What a small room off a corridor holds, against its back wall `back`: a `bare` one, a person with their face to it. */
const furnishCell = (context: ChunkContext, rect: Rect, back: Side, kind: CellKind): void => {
    const { random } = context;
    if (kind === 'coats') {
        const rail = claimAgainstRoomWall(context, rect, back, [2.6, 0.7], 0.45, random.range(-0.4, 0.4));
        if (rail) addCoatRail(context, rail, 2.4);
    } else if (kind === 'store') {
        const alike = twinsIn(context);
        for (const offset of [-1, 0, 1]) {
            const spot = claimAgainstRoomWall(context, rect, back, [0.9, 0.9], 0.5, offset);
            if (spot) alike(() => addBoxStack(context, spot, false));
        }
    } else if (kind === 'cleaner') {
        const bucket = claimAgainstRoomWall(context, rect, back, [0.6, 0.6], 0.4, random.range(-0.8, 0.8));
        if (bucket) addMopBucket(context, bucket);
    } else if (kind === 'smoking') {
        for (const offset of [-0.9, 0.9]) {
            const spot = claimAgainstRoomWall(context, rect, back, [0.5, 0.5], 0.3, offset);
            if (spot) addAshStand(context, spot, 0.9);
        }
        const machine = claimAgainstRoomWall(context, rect, back, [0.9, 0.8], 0.45);
        if (machine) addVendingMachine(context, machine, random.pick(['plasticRed', 'metalPaint'] as const));
        addSmokeBank(context, rect, [1.7, 2.4]);
    } else {
        const spot = claimAgainstRoomWall(context, rect, back, [0.6, 0.6], 0.45);
        if (spot)
            addDancer(context, { ...spot, turns: ((spot.turns + 2) % 4) as QuarterTurns }, 'dancingHands', {
                crowd: 'packed',
            });
    }
};

/** A strip of red light over the doorway of a room off a corridor, on the corridor's side of the wall. */
const redOverDoor = (
    context: ChunkContext,
    frame: ReturnType<typeof axisFrame>,
    doorway: NonNullable<CellularRoom['doorway']>,
    ceiling: number,
): void => {
    const across = doorway.at - doorway.into * 0.2;
    const height = Math.min(doorway.height + 0.18, ceiling - 0.3);
    const [x0, z0] = frame.point(doorway.span[0] - 0.05, across);
    const [x1, z1] = frame.point(doorway.span[1] + 0.05, across);
    glowBar(context, [x0, height, z0], [x1, height, z1], 'clubRedLight', steadyLight, 3);
};

/** The side of a corridor's wall a room's back faces. */
const backOf = (room: CellularRoom, frame: ReturnType<typeof axisFrame>, span: Vec2): Side => {
    const facesHigher = (frame.axis === 'x' ? room.rect.z1 : room.rect.x1) <= span[0] + 0.01;
    return frame.acrossSides[facesHigher ? 0 : 1];
};

/**
 * Someone at `position` against a corridor's wall: watching whoever comes to its `middle`, as most do, dancing
 * towards it or `down` the corridor, or with their face to the `wall`.
 */
const standInTheWay = (
    context: ChunkContext,
    position: Vec2,
    toward: Record<'middle' | 'down' | 'wall', Vec2>,
): void => {
    const { random } = context;
    const facing = random.weighted({ watching: 5, middle: 1, down: 1, wall: 1 });
    const yaw = yawTo(position, toward[facing === 'watching' ? 'middle' : facing]) + random.range(-0.4, 0.4);
    const placement = { position, turns: 0, pose: { yaw } } as const;
    if (facing === 'watching') {
        addWatcher(context, placement, random.pick(watchingPoses));
        return;
    }
    const pose = facing === 'wall' ? 'dancingHands' : random.pick(['dancingHands', 'dancingUp'] as const);
    const style = dancerStyle(context, pose, hysteriaOf(context) * 0.35);
    addDancer(context, placement, pose, { crowd: 'packed', style });
};

/**
 * People against the walls of a corridor `span` across, as many as `count`, along one wall and then the other
 * but never two abreast, so whoever comes down it has to turn a shoulder to each. Most of them watch: arms
 * folded, a word in the next one's ear, a phone held up. The rest dance on, and now and then one stands with
 * its face to the wall. The plan holds the corridor's floor for the way, so they keep off it only where a door
 * of `rooms` opens.
 */
const lineTheWay = (context: ChunkContext, { rooms, frame, corridor: span }: CellularPlan, count: number): void => {
    const { random, size } = context;
    const doorways = rooms.flatMap(({ doorway }) =>
        doorway
            ? [frame.rect([doorway.span[0] - 0.4, doorway.span[1] + 0.4], [doorway.at - 0.6, doorway.at + 0.6])]
            : [],
    );
    let side = random.pick([-1, 1] as const);
    let placed = 0;
    /** Where someone may stand against one wall, unless a door opens there. */
    const against = (along: number, wall: -1 | 1): Vec2 | undefined => {
        const position = frame.point(along, wall < 0 ? span[0] + 0.4 : span[1] - 0.4);
        const footprint = rectAround(position, 0.3);
        if (doorways.some((doorway) => rectsOverlap(doorway, footprint)) || !context.isClear(footprint))
            return undefined;

        context.placement.reserve(footprint);
        return position;
    };
    for (let along = random.range(1.6, 2.6); along < size - 1.6 && placed < count; along += random.range(1.05, 1.7)) {
        if (random.chance(0.7)) side = side < 0 ? 1 : -1;
        let position = against(along, side);
        if (!position) {
            side = side < 0 ? 1 : -1;
            position = against(along, side);
        }
        if (!position) continue;

        const wall = frame.point(along, side < 0 ? span[0] : span[1]);
        const middle = frame.point(along, (span[0] + span[1]) / 2);
        standInTheWay(context, position, {
            middle,
            wall,
            down: frame.point(along + random.pick([-3, 3]), (span[0] + span[1]) / 2),
        });
        placed++;
    }
};

/**
 * A black corridor with a row of doors down it: the coat check, a store of cases and cables, a mop cupboard,
 * a room of ash stands where the smokers go, or a bare room where someone stands with their face to the wall. All
 * down a wing the doors open on the same one. A hatch of red light sits over each door, and the tubes down
 * the corridor buzz and flicker.
 */
const corridor: Archetype = {
    zone: 'club',
    label: 'Black corridor',
    weight: 2.4,
    takesStairs: false,
    build: (context) => {
        const { random } = context;
        const ceiling = lowerCeiling(context, 3.1, crushingOdds);
        const plan = cellularPlan(context, { corridorWidth: 2.1, roomLength: [3, 4.4] });
        const { rooms, frame, corridor: span } = plan;
        const middle = (span[0] + span[1]) / 2;
        for (const along of [2.5, 8, 13.5]) {
            const at = frame.point(along, middle);
            hungTube(context, at, ceiling, frame.axis, random.chance(0.4) ? { kind: 'flicker' } : { kind: 'buzz' });
        }
        lineTheWay(context, plan, random.integer(7, 10));
        // Every door of a wing opens on the same small room.
        const cells: Record<CellKind, number> = { coats: 2, store: 1.5, cleaner: 0.7, smoking: 1.4, bare: 1.5 };
        const behindTheDoors = wingRandom(context.info, 'cells').weighted(cells);
        for (const room of rooms) {
            if (room.doorway) redOverDoor(context, frame, room.doorway, ceiling);
            const kind = random.chance(0.25) ? 'bare' : behindTheDoors;
            furnishCell(context, room.rect, backOf(room, frame, span), kind);
            const lamp: Vec2 = [(room.rect.x0 + room.rect.x1) / 2, (room.rect.z0 + room.rect.z1) / 2];
            if (random.chance(0.5))
                context.addLight([lamp[0], ceiling - 0.4, lamp[1]], {
                    color: 0xff2030,
                    candela: 4,
                    behavior: steadyLight,
                });
        }
    },
};

/**
 * A narrow black run lit by strobes that flash in turn down its length, so the dark seems to chase you, and a
 * row of doors exactly alike on each side, a hatch of red light over every one.
 */
const strobeRun: Archetype = {
    zone: 'club',
    label: 'Strobe corridor',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { random } = context;
        const ceiling = lowerCeiling(context, 3, crushingOdds);
        const plan = cellularPlan(context, { corridorWidth: 2, roomLength: [3.4, 4] });
        const { rooms, frame, corridor: span } = plan;
        const middle = (span[0] + span[1]) / 2;
        const strobes = 7;
        for (let strobe = 0; strobe < strobes; strobe++) {
            const along = 1.4 + (strobe * (context.size - 2.8)) / (strobes - 1);
            const [x, z] = frame.point(along, middle);
            addStrobe(context, [x, ceiling - 0.05, z], clubBlink(strobe, strobes, 1.4, 0.13), {
                lit: strobe % 2 === 0,
            });
        }
        lineTheWay(context, plan, random.integer(7, 10));
        for (const room of rooms) {
            if (room.doorway) redOverDoor(context, frame, room.doorway, ceiling);
            if (random.chance(0.3)) furnishCell(context, room.rect, backOf(room, frame, span), 'store');
        }
        addSmokeBank(context, innerRect(context, 0.4), [1.5, 2.3]);
    },
};

/**
 * The toilets: a row of stalls down one wall, basins and mirrors down the other under a tube that buzzes and
 * dies, tiles gone dark, and tags in ultraviolet paint glowing on the walls.
 */
const toilets: Archetype = {
    zone: 'club',
    label: 'Club toilets',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const ceiling = lowerCeiling(context, 3, crushingOdds);
        context.mesh.level('clubToiletTile', rectOf(0.3, 0.3, size - 0.3, size - 0.3), 0.003);
        const solid = random.shuffle([...solidSides(context)]);
        const [stallsSide, basinsSide] = solid;
        if (stallsSide)
            alongWall(
                context,
                stallsSide,
                1.15,
                [1.1, 1.3],
                (position, turns) => addChangingCabin(context, { position, turns }),
                0,
            );
        if (basinsSide) {
            const stand = claimAgainstRoomWall(context, rectOf(0, 0, size, size), basinsSide, [3.2, 0.6], 0);
            if (stand) addWashstand(context, stand, 3.2);
            const along = random.range(4, size - 4);
            addWallPanel(context, basinsSide, [along - 1.6, along + 1.6], [1.15, 2.3], 'clubMirror', 'chrome');
        }
        for (const side of solid.slice(2)) blackLightTags(context, side, 3);
        if (stallsSide) blackLightTags(context, stallsSide, 2);
        for (const x of [size * 0.3, size * 0.7])
            hungTube(
                context,
                [x, size * 0.5],
                ceiling,
                'x',
                random.pick<LightBehavior>([{ kind: 'buzz' }, { kind: 'flicker' }, steadyLight]),
            );
        dancersIn(context, innerRect(context, 2.4), random.integer(5, 8), { crowd: 'packed', watching: 0.6 });
    },
};

/** A velvet rope in two pieces with a way through between, along one side of the VIP corner. */
const ropeOff = (context: ChunkContext, area: Rect, side: Side): void => {
    const horizontal = side === 'n' || side === 's';
    const line = { n: area.z0, s: area.z1, w: area.x0, e: area.x1 }[side];
    const [from, to] = horizontal ? [area.x0, area.x1] : [area.z0, area.z1];
    const gap = (from + to) / 2;
    const point = (along: number): Vec2 => (horizontal ? [along, line] : [line, along]);
    addVelvetRope(context, point(from), point(gap - 0.9));
    addVelvetRope(context, point(gap + 0.9), point(to));
};

/** How high the VIP booths stand above the dance floor: three low steps, a rise anyone may step over. */
const vipLift = 0.4;

/** A round table of chrome on the VIP dais, ringed by light and a candle, a plum sofa on three sides of it. */
const vipTable = (context: ChunkContext, table: Vec2, dx: number): void => {
    context.mesh.cylinder('chrome', table, 0.4, [vipLift + 0.5, vipLift + 0.54], { segments: 14 });
    context.mesh.cylinder('chrome', table, 0.05, [vipLift, vipLift + 0.5], { segments: 6 });
    addGlow(context, 'ledStrip', { behavior: clubCycle(dx < 0 ? 0 : 3, 2.4) }, (slot) =>
        context.mesh.torus(slot, [table[0], vipLift + 0.52, table[1]], 0.4, 0.018, { axis: 'y' }),
    );
    context.addCircleCollider(table, 0.4);
    addGlow(context, 'bulbWarm', { lightPosition: [table[0], vipLift + 1, table[1]], candela: 3 }, (slot) =>
        context.mesh.sphere(slot, [table[0], vipLift + 0.6, table[1]], 0.05, 6),
    );
    for (const [sx, sz] of [
        [0, -1],
        [0, 1],
        [dx < 0 ? -1 : 1, 0],
    ] as Vec2[]) {
        const position: Vec2 = [table[0] + sx * 1.25, table[1] + sz * 1.25];
        addSofa(context, { position, turns: turnsToward([-sx, -sz]), elevation: vipLift }, 'clubVelvet', 1.4);
    }
};

/**
 * Booths behind a velvet rope: round tables each ringed by plum sofas and by a ring of light round its rim,
 * a carpet under them, a candle on every table, a ceiling of LED dots rolling with colour over them, a purple
 * glow washing the black walls and a neon sign over the whole.
 */
const vip: Archetype = {
    zone: 'club',
    label: 'VIP booths',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const ceiling = lowerCeiling(context, 3.4);
        const centre = claimFreeSpot(context, random, [3.6, 3], { clearance: 0.4, margin: 1.5 }) ?? [
            size / 2,
            size / 2,
        ];
        const ropeSide = random.pick(['n', 's', 'w', 'e'] as const);
        addPlatform(context, rectAround(centre, 3.6, 3), {
            height: vipLift,
            material: 'clubCarpet',
            sideMaterial: 'clubBlack',
            stairs: [{ side: ropeSide, width: 1.8 }],
        });
        for (const dx of [-1.8, 1.8]) vipTable(context, [centre[0] + dx, centre[1]], dx);
        ropeOff(context, rectAround(centre, 4.2, 3.6), ropeSide);
        addLedDots(context, rectAround(centre, 4.6, 3.8), ceiling - 0.02, preferredAxis(context), [0.45, 0.18]);
        for (const side of solidSides(context))
            glowBar(
                context,
                wallPoint(context, side, size * 0.25, ceiling - 0.4),
                wallPoint(context, side, size * 0.75, ceiling - 0.4),
                'neonViolet',
                { kind: 'pulse', periodSeconds: 7, minimum: 0.4 },
                5,
            );
        const sign = randomSolidSide(context);
        if (sign)
            addClubSign(
                context,
                sign,
                size / 2,
                2.4,
                random.pick(['neonPink', 'neonCyan', 'neonAmber'] as const),
                random.pick(['ring', 'bolt', 'arrow'] as const),
            );
        dancersIn(context, innerRect(context, 1.6), random.integer(8, 11), {
            focus: centre,
            crowd: 'packed',
            watching: 0.6,
        });
    },
};

/** A lava lamp on the floor at `at`, `height` tall, swelling and dimming slowly. */
const addLavaLamp = (context: ChunkContext, at: Vec2, height: number): void => {
    if (!context.placement.claim(rectAround(at, 0.3))) return;

    const behavior: LightBehavior = { kind: 'pulse', periodSeconds: 7, minimum: 0.3 };
    const radius = 0.1 + height * 0.09;
    addGlow(context, 'lavaLamp', { behavior, lightPosition: [at[0], height + 0.35, at[1]], candela: 8 }, (slot) =>
        context.mesh.cylinder(slot, at, radius, [0.05, height], { segments: 12, topRadius: radius * 0.6 }),
    );
    context.mesh.cylinder('chrome', at, radius * 1.2, [0, 0.05], { segments: 12 });
    context.addCircleCollider(at, radius * 1.4);
};

/** Bean bags all of one colour in two rings round a lava lamp as tall as a person, every one turned to it. */
const ringOfBeanBags = (context: ChunkContext): void => {
    const middle = context.size / 2;
    addLavaLamp(context, [middle, middle], 1.7);
    const alike = twinsIn(context);
    for (const { count, radius } of [
        { count: 8, radius: 2.7 },
        { count: 13, radius: 4.9 },
    ])
        for (let bag = 0; bag < count; bag++) {
            const angle = (bag / count) * Math.PI * 2;
            const position: Vec2 = [middle + Math.sin(angle) * radius, middle + Math.cos(angle) * radius];
            if (context.placement.claim(rectAround(position, 0.5)))
                alike(() => addBeanBag(context, { position, turns: 0, pose: { yaw: angle + Math.PI } }));
        }
};

/** Two dance machines against the wall at `side`, and bean bags of one colour drawn up before them like a cinema. */
const rowsOfBeanBags = (context: ChunkContext, side: Side): void => {
    const { size } = context;
    const alike = twinsIn(context);
    for (const offset of [-1.6, 1.6]) {
        const spot = claimAgainstRoomWall(context, rectOf(0, 0, size, size), side, [2.1, 2.1], 1.1, offset);
        if (spot) alike(() => addDanceMachine(context, spot));
    }
    const alikeBags = twinsIn(context);
    for (const depth of [5, 7.2, 9.4, 11.6])
        for (const along of [3.8, 5.2, 6.6, 9.4, 10.8, 12.2]) {
            const position = pointOnSide(context, side, along, depth);
            if (context.placement.claim(rectAround(position, 0.5)))
                alikeBags(() => addBeanBag(context, { position, turns: facingInto(oppositeSide[side]) }));
        }
    for (const along of [2, size - 2]) addLavaLamp(context, pointOnSide(context, side, along, 2.4), 1.2);
};

/**
 * A low room where the night comes to rest, a string of small bulbs across its ceiling. Its bean bags are all of
 * one colour and all turned one way: to a lava lamp as tall as a person, in rings, or in rows to two dance
 * machines that play to them. All over a wing it is one or the other.
 */
const chillOut: Archetype = {
    zone: 'club',
    label: 'Chill-out room',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const ceiling = lowerCeiling(context, 3.2, crushingOdds);
        context.mesh.level('clubCarpet', innerRect(context, 1), 0.006);
        const frame = axisFrame(preferredAxis(context));
        const [solid] = random.shuffle(solidSides(context));
        if (solid && wingRandom(context.info, 'chillOut').chance(0.5)) rowsOfBeanBags(context, solid);
        else ringOfBeanBags(context);
        for (let bulb = 0; bulb < 9; bulb++) {
            const [x, z] = frame.point(1.8 + bulb * 1.55, 8 + Math.sin(bulb) * 3);
            addBulb(context, [x, ceiling - 0.45, z], { candela: 2.5, cableTop: ceiling });
        }
        glowBar(context, [1, ceiling - 0.1, 1], [size - 1, ceiling - 0.1, 1], 'neonViolet', clubCycle(4, 6), 6);
        dancersIn(context, innerRect(context, 2.4), random.integer(7, 10), { crowd: 'packed', watching: 0.7 });
    },
};

/**
 * Behind the stage: a DJ's practice decks on a table against the wall, a speaker either side and a sofa drawn up
 * before them, a rank of the same crates of records, and a mirror ringed with bulbs where someone made up their face.
 */
const djRoom: Archetype = {
    zone: 'club',
    label: "DJ's back room",
    weight: 1.2,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const ceiling = lowerCeiling(context, 3);
        const room = rectOf(0, 0, size, size);
        const [deckSide, mirrorSide] = random.shuffle([...solidSides(context)]);
        if (deckSide) {
            const booth = claimAgainstRoomWall(context, room, deckSide, [2.8, 1.1], 0.6);
            if (booth) addDjBooth(context, booth, 2.4);
            for (const offset of [-2.1, 2.1]) {
                const speaker = claimAgainstRoomWall(context, room, deckSide, [0.9, 0.8], 0.45, offset);
                if (speaker) addSpeakerStack(context, speaker, 2);
            }
            const position = pointOnSide(context, deckSide, size / 2, 4.6);
            if (context.placement.claim(rectAround(position, 1.1)))
                addSofa(context, { position, turns: facingInto(oppositeSide[deckSide]) }, 'fabricDark', 1.9);
        }
        if (mirrorSide) {
            const along = random.range(5, size - 5);
            addWallPanel(context, mirrorSide, [along - 1.4, along + 1.4], [0.9, 2.2], 'clubMirror', 'chrome');
            const inward: Vec2 = { n: [0, 0.2], s: [0, -0.2], w: [0.2, 0], e: [-0.2, 0] }[mirrorSide] as Vec2;
            for (let bulb = 0; bulb < 7; bulb++) {
                const [x, , z] = wallPoint(context, mirrorSide, along - 1.5 + bulb * 0.5, 2.4);
                addBulb(context, [x + inward[0], 2.35, z + inward[1]], { material: 'bulbWarm', candela: 2 });
            }
        }
        rankOf(context, 5, [0.45, 0.45], (placement) => addCrateStack(context, placement), 0.7);
        hungTube(context, [size / 2, size / 2], ceiling, 'x', { kind: 'flicker' });
        dancersIn(context, innerRect(context, 2), random.integer(5, 8), { crowd: 'packed', watching: 0.8 });
    },
};

type PeepKind = 'fused' | 'facing' | 'blinder' | 'mirror' | 'empty';

/** What waits in a small room off the tunnel of light, against its back wall `back`. */
const furnishPeepRoom = (context: ChunkContext, rect: Rect, back: Side, kind: PeepKind): void => {
    const { random } = context;
    const centre = rectCenter(rect);
    if (kind === 'fused') {
        const form = random.pick<FusedForm>(['siamese', 'chain', 'knot']);
        const half = Math.max(...fusedFootprint[form]);
        // Against one of the side walls, since a way may run through the room past it.
        const across = back === 'n' || back === 's' ? rect.x1 - rect.x0 : rect.z1 - rect.z0;
        const aside = Math.max(0, across / 2 - half - 0.12) * random.pick([-1, 1]);
        const position: Vec2 =
            back === 'n' || back === 's' ? [centre[0] + aside, centre[1]] : [centre[0], centre[1] + aside];
        if (context.placement.claim(rectAround(position, half), { borderMargin: 0 }))
            addFusedBodies(context, { position, turns: 0, pose: { yaw: random.range(0, Math.PI * 2) } }, form);
    } else if (kind === 'facing') {
        // One dancer with its face in the corner, its back to the door.
        const spot = claimAgainstRoomWall(context, rect, back, [0.45, 0.45], 0.35, random.chance(0.5) ? -1 : 1);
        if (spot)
            addDancer(context, { position: spot.position, turns: spot.turns, pose: { yaw: Math.PI } }, 'dancingHands');
    } else if (kind === 'blinder') {
        const spot = claimAgainstRoomWall(context, rect, back, [0.5, 0.3], 0.25);
        if (spot) addBlinder(context, { ...spot, elevation: 1.5 }, clubBlink(random.integer(0, 3), 4, 3.1, 0.05));
    } else if (kind === 'mirror') {
        const along = { n: centre[0], s: centre[0], w: centre[1], e: centre[1] }[back];
        addWallPanel(context, back, [along - 0.8, along + 0.8], [0.3, 2.3], 'clubMirror', 'chrome');
        // A dancer before the glass, looking into it.
        const toGlass = { n: Math.PI, s: 0, w: -Math.PI / 2, e: Math.PI / 2 }[back];
        if (context.placement.claim(rectAround(centre, 0.45), { borderMargin: 0 }))
            addDancer(context, { position: centre, turns: 0, pose: { yaw: toGlass } }, 'dancingSway');
    }
};

/**
 * A tunnel of light: a narrow black passage hooped overhead with rings of light that roll through colours
 * one after the next, chevrons of blue bars chasing down its ceiling, and a row of small rooms off it, a red
 * light over each door. What waits in them: dancers grown into one another, a figure with its face in the
 * corner, a blinder that flashes at whoever looks in, a mirror, or nothing.
 */
const tunnel: Archetype = {
    zone: 'club',
    label: 'Tunnel of light',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const ceiling = lowerCeiling(context, 2.7);
        const plan = cellularPlan(context, { corridorWidth: 2, roomLength: [2.6, 3.4] });
        const { rooms, frame, corridor: span } = plan;
        addLightBars(
            context,
            frame.rect([0.3, size - 0.3], [span[0] + 0.2, span[1] - 0.2]),
            ceiling - 0.03,
            frame.axis,
        );
        const hoops = 9;
        for (let hoop = 0; hoop < hoops; hoop++) {
            const along = 0.9 + (hoop * (size - 1.8)) / (hoops - 1);
            const [left, right] = [span[0] + 0.1, span[1] - 0.1];
            const point = (across: number, height: number): Vec3 => {
                const [x, z] = frame.point(along, across);
                return [x, height, z];
            };
            addNeonTube(
                context,
                [point(left, 2.25), point(left, ceiling - 0.1), point(right, ceiling - 0.1), point(right, 2.25)],
                { material: 'ledStrip', behavior: clubCycle(hoop % 6, 0.7), candela: 0, radius: 0.025 },
            );
        }
        for (const lamp of [3, 8, 13]) {
            const [x, z] = frame.point(lamp, size / 2);
            context.addLight([x, ceiling - 0.5, z], { color: 0x5a70ff, candela: 6, behavior: clubCycle(lamp, 0.7) });
        }
        lineTheWay(context, plan, random.integer(5, 8));
        let blinders = 0;
        for (const room of rooms) {
            if (room.doorway) redOverDoor(context, frame, room.doorway, ceiling);
            const kind = random.weighted<PeepKind>({
                fused: 1 + hysteriaOf(context),
                facing: 1.2,
                blinder: blinders < 2 ? 0.8 : 0,
                mirror: 0.8,
                empty: 1,
            });
            if (kind === 'blinder') blinders++;
            furnishPeepRoom(context, room.rect, backOf(room, frame, span), kind);
        }
        addSmokeBank(context, innerRect(context, 0.4), [1.4, 2.3]);
    },
};

/** The colours of the lights over the mirror maze. */
const mirrorLights = [0xff2fd0, 0x30e0ff, 0xa040ff] as const;

/**
 * Standing mirrors in staggered rows, so every way on is a corridor of reflections, and a figure caught
 * dancing in front of one has its twin on the other side, arms up, head back, a little out of step. Strips of
 * light run along the tops of the glass and step through colours.
 */
const mirrorMaze: Archetype = {
    zone: 'club',
    label: 'Hall of mirrors',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const ceiling = lowerCeiling(context, 3.4);
        const frame = axisFrame(preferredAxis(context));
        const slabs: Vec2[] = [];
        [3.4, 6.2, 9, 11.8].forEach((across, row) => {
            for (let along = 2.2 + (row % 2) * 2.3; along < size - 3; along += 4.6) {
                const length = 2.6;
                const footprint = frame.rect([along, along + length], [across - 0.1, across + 0.1]);
                if (!context.clearOfStairs(footprint) || !context.placement.claim(footprint, { borderMargin: 1.2 }))
                    continue;

                slabs.push([along + length / 2, across]);
                const [x0, z0] = frame.point(along, across - 0.06);
                const [x1, z1] = frame.point(along + length, across + 0.06);
                context.mesh.box('clubMirror', [x0, 0.06, z0], [x1, 2.5, z1]);
                context.mesh.box('chrome', [x0 - 0.02, 0, z0 - 0.02], [x1 + 0.02, 0.06, z1 + 0.02]);
                context.addBoxCollider(
                    rectOf(
                        Math.min(x0, x1) - 0.02,
                        Math.min(z0, z1) - 0.02,
                        Math.max(x0, x1) + 0.02,
                        Math.max(z0, z1) + 0.02,
                    ),
                );
                const behavior = clubCycle(row + slabs.length, 1.7);
                addGlow(
                    context,
                    'ledStrip',
                    { behavior, lightPosition: [(x0 + x1) / 2, 2.2, (z0 + z1) / 2], candela: 5 },
                    (slot) => context.mesh.box(slot, [x0, 2.5, z0], [x1, 2.56, z1]),
                );
            }
        });
        // Each pair of dancers stands either side of a slab, one the reflection of the other.
        for (const [along, across] of random.shuffle([...slabs]).slice(0, 7)) {
            const offset = random.range(0.9, 1.5);
            const slide = along + random.range(-0.9, 0.9);
            const near = frame.point(slide, across - offset);
            const far = frame.point(slide, across + offset);
            if (!context.placement.isFree(rectAround(near, 0.5)) || !context.placement.isFree(rectAround(far, 0.5)))
                continue;

            context.placement.claim(rectAround(near, 0.5));
            context.placement.claim(rectAround(far, 0.5));
            // A reflection faces back the way it came: across a slab running along x, a heading of π minus the
            // original's; across one running along z, its negative.
            const yaw = random.range(-0.8, 0.8);
            const twin = frame.axis === 'x' ? Math.PI - yaw : -yaw;
            addDancer(context, { position: near, turns: 0, pose: { yaw } }, 'dancingUp');
            addDancer(context, { position: far, turns: 0, pose: { yaw: twin } }, 'dancingUp');
        }
        mirrorLights.forEach((color, light) =>
            context.addLight([2 + light * 6, ceiling - 0.5, size / 2], {
                color,
                candela: 7,
                behavior: clubCycle(light * 2, 1.7),
            }),
        );
        addSmokeBank(context, innerRect(context, 0.4), [1.3, 2.2]);
    },
};

export const clubArchetypes = {
    redFrames,
    clubCorridor: corridor,
    clubStrobeRun: strobeRun,
    clubToilets: toilets,
    clubVip: vip,
    clubChillOut: chillOut,
    clubDjRoom: djRoom,
    clubMirrorMaze: mirrorMaze,
    clubTunnel: tunnel,
    ...clubCrushArchetypes,
    ...clubHallArchetypes,
    ...clubVenueArchetypes,
} satisfies Record<string, Archetype>;
