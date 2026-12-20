import type { ChunkContext } from '../../construction/ChunkContext';
import { addNeonTube } from '../../construction/elements/fittings';
import { addBulb, addGlow } from '../../construction/elements/lighting';
import { addDropCeiling } from '../../construction/elements/vaults';
import { addWallPanel } from '../../construction/elements/wallDecor';
import { addDanceMachine } from '../../construction/props/arcadeProps';
import { addArcadeCabinet, addCrateStack, addVendingMachine, neonColors } from '../../construction/props/cityProps';
import {
    addClubSign,
    addDancer,
    addDjBooth,
    addSmokeBank,
    addSpeakerStack,
    addStrobe,
    addVelvetRope,
    clubBlink,
    clubCycle,
} from '../../construction/props/clubProps';
import { addAshStand } from '../../construction/props/hallProps';
import { addBeanBag, addRug } from '../../construction/props/homeFurniture';
import { addSofa } from '../../construction/props/homeProps';
import { addBoxStack } from '../../construction/props/officeProps';
import { addChangingCabin, addMopBucket, addWashstand } from '../../construction/props/serviceProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { type LightBehavior, steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { Archetype } from './archetype';
import { innerRect, randomSolidSide } from './cityRecipes';
import { clubHallArchetypes } from './clubHalls';
import {
    alongWall,
    anyWay,
    axisFrame,
    type CellularRoom,
    cellularPlan,
    claimAgainstRoomWall,
    claimFreeSpot,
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

/**
 * Drops the ceiling to `height` over the whole chunk, so the room is low and close, and returns where the
 * ceiling is now. Where a stair climbs through the room the real ceiling stays.
 */
const lowerCeiling = (context: ChunkContext, height = 3.1): number => {
    if (context.stairwells.length || context.ceilingHoles.length) return context.ceilingHeight;

    addDropCeiling(context, rectOf(0, 0, context.size, context.size), height);
    return height;
};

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
        const ceiling = lowerCeiling(context);
        const { rooms, frame, corridor: span } = cellularPlan(context, { corridorWidth: 2.4, roomLength: [3, 4.4] });
        const middle = (span[0] + span[1]) / 2;
        for (const along of [2.5, 8, 13.5]) {
            const at = frame.point(along, middle);
            hungTube(context, at, ceiling, frame.axis, random.chance(0.4) ? { kind: 'flicker' } : { kind: 'buzz' });
        }
        for (const room of rooms) {
            if (room.doorway) redOverDoor(context, frame, room.doorway, ceiling);
            const kind = random.weighted<CellKind>({ coats: 2, store: 2, cleaner: 1, smoking: 1.4, bare: 1.5 });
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
        const ceiling = lowerCeiling(context, 3);
        const { rooms, frame, corridor: span } = cellularPlan(context, { corridorWidth: 1.9, roomLength: [3.4, 4] });
        const middle = (span[0] + span[1]) / 2;
        const strobes = 7;
        for (let strobe = 0; strobe < strobes; strobe++) {
            const along = 1.4 + (strobe * (context.size - 2.8)) / (strobes - 1);
            const [x, z] = frame.point(along, middle);
            addStrobe(context, [x, ceiling - 0.05, z], clubBlink(strobe, strobes, 1.4, 0.13), {
                lit: strobe % 2 === 0,
            });
        }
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
        const ceiling = lowerCeiling(context, 3);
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

/**
 * Booths behind a velvet rope: round tables each ringed by plum sofas, a carpet under them, a candle on
 * every table, a purple glow washing the black walls and a neon sign over the whole.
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
        context.mesh.level('clubCarpet', rectAround(centre, 3.6, 3), 0.006);
        for (const dx of [-1.8, 1.8]) {
            const table: Vec2 = [centre[0] + dx, centre[1]];
            context.mesh.cylinder('chrome', table, 0.4, [0.5, 0.54], { segments: 14 });
            context.mesh.cylinder('chrome', table, 0.05, [0, 0.5], { segments: 6 });
            context.addCircleCollider(table, 0.4);
            addGlow(context, 'bulbWarm', { lightPosition: [table[0], 1, table[1]], candela: 3 }, (slot) =>
                context.mesh.sphere(slot, [table[0], 0.6, table[1]], 0.05, 6),
            );
            for (const [sx, sz] of [
                [0, -1],
                [0, 1],
                [dx < 0 ? -1 : 1, 0],
            ] as Vec2[]) {
                const position: Vec2 = [table[0] + sx * 1.25, table[1] + sz * 1.25];
                addSofa(context, { position, turns: turnsToward([-sx, -sz]) }, 'clubVelvet', 1.4);
            }
        }
        ropeOff(context, rectAround(centre, 4.2, 3.6), random.pick(['n', 's', 'w', 'e'] as const));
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
        const ceiling = lowerCeiling(context, 3.2);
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
        const cast = random.chance(0.5) ? claimFreeSpot(context, random, [0.4, 0.4], { clearance: 0.6 }) : undefined;
        if (cast)
            addDancer(context, { position: cast, turns: 0, pose: { yaw: random.range(0, 6.28) } }, 'dancingHands');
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
        for (const [along, across] of random.shuffle([...slabs]).slice(0, 4)) {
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
    ...clubHallArchetypes,
} satisfies Record<string, Archetype>;
