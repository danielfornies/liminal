import type { ChunkContext } from '../../construction/ChunkContext';
import { addNeonTube } from '../../construction/elements/fittings';
import { addBulb, addGlow } from '../../construction/elements/lighting';
import { addPlatform } from '../../construction/elements/platforms';
import { addWallPanel } from '../../construction/elements/wallDecor';
import { addDanceMachine } from '../../construction/props/arcadeProps';
import { addArcadeCabinet, addCrateStack, addVendingMachine, neonColors } from '../../construction/props/cityProps';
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
    clubBlink,
    clubCycle,
    dancerSpace,
    dancingPoses,
} from '../../construction/props/clubProps';
import { addFusedBodies, type FusedForm, fusedFootprint } from '../../construction/props/fusedBodies';
import { addAshStand } from '../../construction/props/hallProps';
import { addBeanBag, addRug } from '../../construction/props/homeFurniture';
import { addSofa } from '../../construction/props/homeProps';
import { addBoxStack } from '../../construction/props/officeProps';
import { addChangingCabin, addMopBucket, addWashstand } from '../../construction/props/serviceProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { expandRect, rectAround, rectCenter, rectOf, rectsOverlap } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { type LightBehavior, steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { Archetype } from './archetype';
import { innerRect, lowerCeiling, randomSolidSide } from './cityRecipes';
import { clubHallArchetypes, dancerStyle, dancersIn, fusedIn, headingTo, hysteriaOf } from './clubHalls';
import {
    alongWall,
    anyWay,
    axisFrame,
    type CellularPlan,
    type CellularRoom,
    cellularPlan,
    claimAgainstRoomWall,
    claimFreeSpot,
    layTrails,
    nudged,
    preferredAxis,
    solidSides,
    turnsToward,
} from './recipes';

/**
 * The club's tight rooms: black corridors, the toilets, booths behind a rope, a room of beanbags, the DJ's
 * back room and a maze of mirrors. Each is low and close, and the beat comes through its walls. The halls
 * are in `clubHalls.ts`.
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

/** What a small room off a corridor holds, against its back wall `back`. */
const furnishCell = (context: ChunkContext, rect: Rect, back: Side, kind: CellKind): void => {
    const { random } = context;
    if (kind === 'coats') {
        const rail = claimAgainstRoomWall(context, rect, back, [2.6, 0.7], 0.45, random.range(-0.4, 0.4));
        if (rail) addCoatRail(context, rail, 2.4);
        const crate = claimAgainstRoomWall(context, rect, back, [0.5, 0.5], 1.6, random.range(-0.8, 0.8));
        if (crate) addCrateStack(context, nudged(random, crate, 0.4));
    } else if (kind === 'store') {
        for (let pile = 0; pile < 3; pile++) {
            const spot = claimAgainstRoomWall(context, rect, back, [0.9, 0.9], 0.5, random.range(-1, 1));
            if (spot) addBoxStack(context, nudged(random, spot, 0.15));
        }
        const speaker = claimAgainstRoomWall(context, rect, back, [0.9, 0.8], 0.45, random.range(-1, 1));
        if (speaker) addSpeakerStack(context, speaker, 2);
    } else if (kind === 'cleaner') {
        const bucket = claimAgainstRoomWall(context, rect, back, [0.6, 0.6], 0.4, random.range(-0.8, 0.8));
        if (bucket) addMopBucket(context, bucket);
    } else if (kind === 'smoking') {
        for (const offset of [-0.7, 0.7]) {
            const spot = claimAgainstRoomWall(context, rect, back, [0.5, 0.5], 0.3, offset);
            if (spot) addAshStand(context, spot, 0.9);
        }
        const machine = claimAgainstRoomWall(context, rect, back, [0.9, 0.8], 1.9, random.range(-0.3, 0.3));
        if (machine) addVendingMachine(context, machine, random.pick(['plasticRed', 'metalPaint'] as const));
        addSmokeBank(context, rect, [1.7, 2.4]);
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
 * Dancers frozen against the walls of a corridor `span` across, as many as `count`, along one wall and then
 * the other but never two abreast, so the way between them stays a shoulder or more wide. Most face into the
 * corridor or down it; now and then one stands with its face to the wall. The plan holds the corridor's floor
 * for the way, so they keep off it only where a door of `rooms` opens.
 */
const lineTheWay = (context: ChunkContext, { rooms, frame, corridor: span }: CellularPlan, count: number): void => {
    const { random, size } = context;
    const strange = hysteriaOf(context) * 0.35;
    const doorways = rooms.flatMap(({ doorway }) =>
        doorway
            ? [frame.rect([doorway.span[0] - 0.4, doorway.span[1] + 0.4], [doorway.at - 0.6, doorway.at + 0.6])]
            : [],
    );
    let side = random.pick([-1, 1] as const);
    let placed = 0;
    for (let along = random.range(1.6, 2.6); along < size - 1.6 && placed < count; along += random.range(1.3, 2.4)) {
        if (random.chance(0.7)) side = side < 0 ? 1 : -1;
        const across = side < 0 ? span[0] + 0.52 : span[1] - 0.52;
        const position = frame.point(along, across);
        const footprint = dancerSpace(position);
        if (doorways.some((doorway) => rectsOverlap(doorway, footprint)) || !context.isClear(footprint)) continue;

        context.placement.reserve(footprint);
        const facing = random.weighted({ across: 3, down: 2, wall: 1 });
        const toward =
            facing === 'across'
                ? frame.point(along, (span[0] + span[1]) / 2)
                : facing === 'down'
                  ? frame.point(along + random.pick([-3, 3]), across)
                  : frame.point(along, across + side);
        const pose = facing === 'wall' ? 'dancingHands' : random.pick(dancingPoses);
        const yaw = headingTo(position, toward) + random.range(-0.4, 0.4);
        addDancer(context, { position, turns: 0, pose: { yaw } }, pose, { style: dancerStyle(context, pose, strange) });
        placed++;
    }
};

/**
 * A black corridor with a row of doors down it: the coat check, a store of cases and cables, a mop cupboard,
 * a room of ash stands where the smokers go. A hatch of red light sits over each door, and the tubes down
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
        const plan = cellularPlan(context, { corridorWidth: 2.4, roomLength: [3, 4.4] });
        const { rooms, frame, corridor: span } = plan;
        const middle = (span[0] + span[1]) / 2;
        for (const along of [2.5, 8, 13.5]) {
            const at = frame.point(along, middle);
            hungTube(context, at, ceiling, frame.axis, random.chance(0.4) ? { kind: 'flicker' } : { kind: 'buzz' });
        }
        lineTheWay(context, plan, random.integer(3, 6));
        for (const room of rooms) {
            if (room.doorway) redOverDoor(context, frame, room.doorway, ceiling);
            const kind = random.weighted<CellKind>({ coats: 2, store: 2, cleaner: 1, smoking: 1.4, bare: 1.5 });
            furnishCell(context, room.rect, backOf(room, frame, span), kind);
            if (kind === 'smoking' || kind === 'bare')
                dancersIn(context, expandRect(room.rect, -0.7), random.integer(1, 2));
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
        const plan = cellularPlan(context, { corridorWidth: 1.9, roomLength: [3.4, 4] });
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
        lineTheWay(context, plan, random.integer(3, 5));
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
        const mess = claimFreeSpot(context, random, [0.4, 0.4], { clearance: 0.8 });
        if (mess) addBoxStack(context, anyWay(random, mess));
        dancersIn(context, innerRect(context, 2.4), random.integer(2, 3));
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
        dancersIn(context, innerRect(context, 1.6), random.integer(3, 5), { focus: centre });
    },
};

/**
 * A low room of beanbags and slumped sofas where the night comes to rest, lava lamps pulsing on the floor, a
 * string of small bulbs across the ceiling, and against one wall two dance machines still waiting for someone
 * to match their arrows.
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
        const wall = rectOf(0, 0, size, size);
        const solid = random.pick(solidSides(context).length ? solidSides(context) : (['n'] as Side[]));
        for (let machine = 0; machine < random.integer(0, 2); machine++) {
            const offset = (machine - 0.5) * 3.6 + random.range(-0.3, 0.3);
            const spot = claimAgainstRoomWall(context, wall, solid, [2.1, 2.1], 1.1, offset);
            if (spot) addDanceMachine(context, spot);
        }
        const cabinet = claimAgainstRoomWall(context, wall, solid, [0.9, 0.8], 0.45, -5);
        if (cabinet) addArcadeCabinet(context, cabinet, random.pick(neonColors));
        for (let sofa = 0; sofa < 2; sofa++) {
            const at: Vec2 = [random.range(3, size - 3), random.range(3, size - 3)];
            if (context.placement.claim(rectAround(at, 1.2, 0.8)))
                addSofa(context, anyWay(random, at), random.pick(['clubVelvet', 'fabricDark'] as const), 2);
        }
        for (let bag = 0; bag < 9; bag++) {
            const at: Vec2 = [random.range(2.4, size - 2.4), random.range(2.4, size - 2.4)];
            if (context.placement.claim(rectAround(at, 0.55))) addBeanBag(context, anyWay(random, at));
        }
        for (let rug = 0; rug < 2; rug++) {
            const at: Vec2 = [random.range(4, size - 4), random.range(4, size - 4)];
            if (context.placement.claim(rectAround(at, 1.6, 1.2), { borderMargin: 0 }))
                addRug(context, anyWay(random, at), [3, 2.2]);
        }
        for (let lamp = 0; lamp < 3; lamp++) {
            const at: Vec2 = [random.range(3, size - 3), random.range(3, size - 3)];
            if (!context.placement.claim(rectAround(at, 0.3))) continue;

            const behavior: LightBehavior = { kind: 'pulse', periodSeconds: 5 + lamp * 1.7, minimum: 0.3 };
            addGlow(context, 'lavaLamp', { behavior, lightPosition: [at[0], 0.9, at[1]], candela: 5 }, (slot) =>
                context.mesh.cylinder(slot, at, 0.1, [0.05, 0.55], { segments: 8, topRadius: 0.06 }),
            );
            context.mesh.cylinder('chrome', at, 0.12, [0, 0.05], { segments: 8 });
            context.addCircleCollider(at, 0.14);
        }
        for (let bulb = 0; bulb < 9; bulb++) {
            const [x, z] = frame.point(1.8 + bulb * 1.55, 8 + Math.sin(bulb) * 3);
            addBulb(context, [x, ceiling - 0.45, z], { candela: 2.5, cableTop: ceiling });
        }
        glowBar(context, [1, ceiling - 0.1, 1], [size - 1, ceiling - 0.1, 1], 'neonViolet', clubCycle(4, 6), 6);
        dancersIn(context, innerRect(context, 2.4), random.integer(3, 5));
    },
};

/**
 * Behind the stage: a DJ's practice decks on a table against the wall, flight cases and crates of records
 * stacked about, a speaker, a slumped sofa, and a mirror ringed with bulbs where someone made up their face.
 */
const djRoom: Archetype = {
    zone: 'club',
    label: "DJ's back room",
    weight: 1.2,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const ceiling = lowerCeiling(context, 3);
        const [deckSide, mirrorSide] = random.shuffle([...solidSides(context)]);
        if (deckSide) {
            const booth = claimAgainstRoomWall(context, rectOf(0, 0, size, size), deckSide, [2.8, 1.1], 0.6);
            if (booth) addDjBooth(context, booth, 2.4);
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
        for (let pile = 0; pile < 5; pile++) {
            const at: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
            if (!context.placement.claim(rectAround(at, 0.6))) continue;

            if (random.chance(0.6)) addBoxStack(context, anyWay(random, at));
            else addCrateStack(context, anyWay(random, at));
        }
        const speaker = claimFreeSpot(context, random, [0.5, 0.45], { clearance: 0.7 });
        if (speaker) addSpeakerStack(context, anyWay(random, speaker), 2);
        const seat = claimFreeSpot(context, random, [1.1, 0.7], { clearance: 0.8 });
        if (seat) addSofa(context, anyWay(random, seat), 'fabricDark', 1.9);
        hungTube(context, [size / 2, size / 2], ceiling, 'x', { kind: 'flicker' });
        dancersIn(context, innerRect(context, 2), random.integer(1, 3));
    },
};

/** A unit vector at right angles to the way from `from` to `to` on the floor plane. */
const sideways = (from: Vec2, to: Vec2): Vec2 => {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz) || 1;
    return [-dz / length, dx / length];
};

/**
 * The crush: a low black room under a ceiling of LED dots, so packed that only a path a shoulder wide is
 * left from each way in to the middle, the dancers either side of it turned in towards whoever pushes past.
 * Strobes chase overhead down every path, and the crowd at the middle has run together.
 */
const crush: Archetype = {
    zone: 'club',
    label: 'The crush',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const ceiling = lowerCeiling(context, 2.6, crushingOdds);
        const hub: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
        const trails = layTrails(context, hub, 0.45);
        const hysteria = hysteriaOf(context);
        fusedIn(context, rectAround(hub, 3.2), random.chance(hysteria) ? 1 : 0, ['siamese', 'chain', 'knot'], hub);
        let dancers = 0;
        let strobes = 0;
        for (const { points } of trails) {
            let walked = 0;
            for (let index = 1; index < points.length; index++) {
                const [previous, point] = [points[index - 1], points[index]];
                walked += Math.hypot(point[0] - previous[0], point[1] - previous[1]);
                if (walked < 0.9) continue;

                walked = 0;
                const [nx, nz] = sideways(previous, point);
                for (const side of [-1, 1]) {
                    if (dancers >= 24) break;

                    const out = side * random.range(0.95, 1.2);
                    const position: Vec2 = [point[0] + nx * out, point[1] + nz * out];
                    if (!context.placement.claim(rectAround(position, 0.42), { borderMargin: 0.3 })) continue;

                    const pose = random.pick(dancingPoses);
                    const yaw = Math.atan2(point[0] - position[0], point[1] - position[1]) + random.range(-0.6, 0.6);
                    addDancer(context, { position, turns: 0, pose: { yaw } }, pose, {
                        crowd: 'packed',
                        style: dancerStyle(context, pose, hysteria * 0.35),
                    });
                    dancers++;
                }
                if (strobes < 10 && index % 2 === 0) {
                    addStrobe(context, [point[0], ceiling - 0.05, point[1]], clubBlink(strobes, 8, 0.9, 0.08), {
                        lit: strobes % 3 === 0,
                    });
                    strobes++;
                }
            }
        }
        addLedDots(context, innerRect(context, 0.6), ceiling - 0.02, preferredAxis(context), [0.6, 0.24]);
        context.addLight([hub[0], ceiling - 0.4, hub[1]], {
            color: 0xff1a50,
            candela: 8,
            behavior: { kind: 'pulse', periodSeconds: 0.47, minimum: 0.2 },
        });
        addSmokeBank(context, innerRect(context, 0.4), [1.2, 2.1]);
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
        if (context.placement.claim(rectAround(centre, half), { borderMargin: 0 }))
            addFusedBodies(context, { position: centre, turns: 0, pose: { yaw: random.range(0, Math.PI * 2) } }, form);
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
        const plan = cellularPlan(context, { corridorWidth: 2.2, roomLength: [2.6, 3.4] });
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
        lineTheWay(context, plan, random.integer(2, 4));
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
    clubCorridor: corridor,
    clubStrobeRun: strobeRun,
    clubToilets: toilets,
    clubVip: vip,
    clubChillOut: chillOut,
    clubDjRoom: djRoom,
    clubMirrorMaze: mirrorMaze,
    clubCrush: crush,
    clubTunnel: tunnel,
    ...clubHallArchetypes,
} satisfies Record<string, Archetype>;
