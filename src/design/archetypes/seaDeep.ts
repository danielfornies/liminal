import type { ChunkContext } from '../../construction/ChunkContext';
import { type Landform, shapeGround } from '../../construction/elements/relief';
import { addDoorToNowhere } from '../../construction/elements/surreal';
import {
    type AbyssGlow,
    addDivingBell,
    addGlowColony,
    addGreatChain,
    addGreatJaws,
    addSmoker,
} from '../../construction/props/deepProps';
import { addFigure, type FigurePose } from '../../construction/props/figures';
import { addShellShore } from '../../construction/props/reefProps';
import { addRowBoat } from '../../construction/props/rockProps';
import { addIronWreck } from '../../construction/props/seaProps';
import { polar } from '../../shared/geometry';
import { smoothstep } from '../../shared/math';
import { hash, hashUnit, valueNoise } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { standsBack } from '../washedUp';
import type { Archetype } from './archetype';
import { layLion } from './lionHall';
import { freeSpot } from './openLand';
import { anywhere, askew, forwardOf, turnsToward } from './recipes';
import { addSeaRock, depthAt, headingDown, layRockFalls, smallThingsWithin } from './seaGround';
import { growSeaLife, hangStoppedShoal } from './seaLife';
import { layLampsDown, layLampsOut } from './seaTales';
import { layGreatThing } from './seaThings';

/**
 * The floor of the sea past the end of the daylight, down two long slopes to the lip of the abyss. Most of it is mud
 * and black rock and nothing. What light there is belongs to what lives there, or was left on.
 */

/** How broad the meadows of glowing things are, in metres, how much of the bed they leave dark, from -1 to 1, and their colours. */
const meadows = {
    meters: 37,
    over: -0.05,
    glows: ['abyssGlow', 'abyssGlowGreen', 'abyssGlow', 'abyssGlowViolet', 'abyssGlowRed'],
} as const satisfies { meters: number; over: number; glows: readonly AbyssGlow[] };

/** Grows whatever of a meadow of glowing things lies in the room, all of one colour, two of its colonies lighting the mud. */
const growGlow = (context: ChunkContext, tries = 8): void => {
    const { random, size } = context;
    const { coordinates, worldSeed } = context.info;
    const { meters, over, glows } = meadows;
    const seed = hash(worldSeed, 'sea', 'glow');
    const patch = [coordinates.x, coordinates.z].map((at) => Math.floor(at / 4));
    const glow = glows[Math.floor(hashUnit(seed, ...patch) * glows.length)];
    let lights = 0;
    for (let attempt = 0; attempt < tries; attempt++) {
        const at = anywhere(context, 1);
        const [x, z] = [coordinates.x * size + at[0], coordinates.z * size + at[1]];
        const into = valueNoise(x / meters, z / meters, seed) - over;
        const radius = random.range(0.35, 1.1);
        if (into < 0 || !context.placement.claim(rectAround(at, radius * 0.7))) continue;

        addGlowColony(context, at, { radius, glow, tall: random.range(0.5, 1.5), lit: lights++ < 2 });
    }
};

/** Boulders of the black rock that breaks through, large ones with their own rubble. */
const strewRock = (context: ChunkContext, count: number): void => {
    const { random } = context;
    for (let rock = 0; rock < count; rock++) {
        const radius = random.range(0.5, 1) ** 2 * 2.4;
        const at = freeSpot(context, radius, Math.max(1.2, radius));
        if (!at) continue;

        addSeaRock(context, at, radius, 'abyssRock');
        for (let chip = random.integer(2, 4); chip > 0; chip--) {
            const [turn, away] = [random.range(0, Math.PI * 2), radius * random.range(1.15, 1.8)];
            const by = polar(at, turn, away);
            if (Math.min(...by) > 0.5 && Math.max(...by) < context.size - 0.5)
                addSeaRock(context, by, radius * random.range(0.12, 0.3), 'abyssRock');
        }
    }
};

/** What the deep has of its own in every room: rock, and things that glow. Lay the room's own piece first. */
const layDeepBed = (context: ChunkContext): void => {
    layRockFalls(context, 'deep');
    strewRock(context, context.random.integer(1, 3));
    growGlow(context);
};

/**
 * Where something `radius` metres across may stand near the middle of a room. In one the great wave leaves someone in (`variant` 1,
 * `design/washedUp.ts`) it stands in the very middle, the bed level and bare from there to where they come round.
 */
const nearMiddle = (context: ChunkContext, radius: number): Vec2 => {
    const { random, size, info } = context;
    if (info.record.variant === 1) {
        const [middle, down] = [size / 2, headingDown(context)];
        const up = -(standsBack[info.record.archetype] ?? 0) / 2;
        const level = rectAround([middle - Math.sin(down) * up, middle - Math.cos(down) * up], up + radius);
        context.flatten(level);
        context.placement.reserve(level);
        return [middle, middle];
    }
    const stray = Math.max(0, size / 2 - radius - 0.6);
    const at: Vec2 = [size / 2 + random.range(-1, 1) * stray, size / 2 + random.range(-1, 1) * stray];
    context.placement.claim(rectAround(at, radius));
    return at;
};

/** The long slope out of the last of the light. Down some of it someone set lamps, in single file, and most still burn. */
const seaSlope: Archetype = {
    zone: 'sea',
    label: 'The slope',
    weight: 13,
    relief: 1,
    offshore: { deep: [100, 192] },
    build: (context) => {
        if (!layLampsOut(context) && !layLampsDown(context) && !layGreatThing(context, 0.35)) hangStoppedShoal(context);
        layDeepBed(context);
        growSeaLife(context, 10);
    },
};

/** The floor of the deep: pale mud, black rock, and now and then something great that came down to it. */
const seaDeep: Archetype = {
    zone: 'sea',
    label: 'The deep',
    weight: 11,
    relief: 1,
    offshore: { deep: [192, 262] },
    build: (context) => {
        if (!layLampsOut(context) && !layLampsDown(context)) layGreatThing(context, 0.35);
        layDeepBed(context);
    },
};

/** A field of chimneys where hot water comes up black out of the rock, crusted, crowded round with things that glow red. */
const seaVents: Archetype = {
    zone: 'sea',
    label: 'Black smokers',
    weight: 1.6,
    relief: 1,
    offshore: { deep: [150, 262] },
    build: (context) => {
        const { random } = context;
        const heart = nearMiddle(context, 3);
        const chimneys = random.integer(5, 8);
        for (let chimney = 0; chimney < chimneys; chimney++) {
            const [turn, away] = [(chimney / chimneys) * Math.PI * 2 + random.range(-0.4, 0.4), random.range(0.9, 2.7)];
            const at = polar(heart, turn, away);
            // One stands over the rest.
            addSmoker(context, at, chimney === 0 ? random.range(6, 9) : random.range(1.4, 4.2));
        }
        for (const height of [0.9, 4])
            context.addLight([heart[0], context.groundHeight(heart) + height, heart[1]], {
                color: 0xff6a2a,
                candela: height > 1 ? 9 : 5,
                behavior: steadyLight,
            });
        for (let colony = random.integer(3, 5); colony > 0; colony--) {
            const at = freeSpot(context, 0.8, 1.4);
            if (at)
                addGlowColony(context, at, {
                    radius: random.range(0.5, 1),
                    glow: 'abyssGlowRed',
                    tall: random.range(0.8, 1.7),
                    lit: false,
                });
        }
        strewRock(context, 2);
    },
};

const walkers = [
    'walking',
    'walking',
    'standing',
    'coveringEyes',
    'mourning',
    'reaching',
] as const satisfies readonly FigurePose[];

/** Two files of them coming down past the middle of the room, close enough on either side of whoever lies there to touch. */
const inFiles = (context: ChunkContext): Vec2[] => {
    const { random, size, placement } = context;
    const down = headingDown(context);
    const [x, z] = [Math.sin(down), Math.cos(down)];
    const rows = Array.from({ length: 9 }, (_, row) => (row - 5) * 1.5);
    return rows
        .flatMap((along) => [-1, 1].map((side) => [along + random.range(-0.3, 0.3), side * random.range(1.25, 1.75)]))
        .map(([along, aside]): Vec2 => [size / 2 + x * along + z * aside, size / 2 + z * along - x * aside])
        .filter(
            (at) =>
                Math.min(...at) > 0.8 &&
                Math.max(...at) < size - 0.8 &&
                !random.chance(0.12) &&
                placement.claim(rectAround(at, 0.4)),
        );
};

/**
 * People of drowned stone, going down the slope together into the dark. One of them has turned round. In a room of them the
 * great wave leaves someone in (`variant` 1, `design/washedUp.ts`), they come down on either side of where that one lies.
 */
const seaProcession: Archetype = {
    zone: 'sea',
    label: 'Going down',
    weight: 1.3,
    relief: 1,
    offshore: { deep: [96, 230] },
    build: (context) => {
        const { random, info } = context;
        const down = headingDown(context);
        const files = info.record.variant === 1 ? inFiles(context) : undefined;
        const count = files?.length ?? 9;
        const looksBack = random.integer(0, 8);
        const material = random.pick(['drownedStone', 'drownedBronze'] as const);
        for (let walker = 0; walker < count; walker++) {
            const position = files ? files[walker] : freeSpot(context, 0.75, 1.2);
            if (!position) continue;

            const turned = walker === looksBack;
            addFigure(
                context,
                {
                    position,
                    turns: 0,
                    elevation: context.groundHeight(position) - random.range(0.03, 0.28),
                    pose: {
                        yaw: down + (turned ? Math.PI : 0) + random.range(-0.3, 0.3),
                        roll: random.range(-0.08, 0.08),
                    },
                },
                { pose: turned ? 'standing' : random.pick(walkers), material, crowd: 'loose' },
            );
        }
        growGlow(context, 4);
    },
};

/** The bow of a ship that went down whole, standing out of the mud with lamps lit yet behind her portholes. */
const seaLiner: Archetype = {
    zone: 'sea',
    label: 'The ship',
    weight: 1.1,
    relief: 1,
    offshore: { deep: [130, 262] },
    build: (context) => {
        const { random } = context;
        const position = nearMiddle(context, 6.6);
        addIronWreck(
            context,
            {
                position,
                turns: 0,
                elevation: context.groundHeight(position) - 1,
                pose: { yaw: random.range(0, Math.PI * 2), pitch: random.range(-0.12, 0.04) },
            },
            13.5,
            { high: random.range(9, 11), lit: true },
        );
        growGlow(context, 5);
    },
};

/** Jaws to walk in by, standing open on the bed. */
const seaJaws: Archetype = {
    zone: 'sea',
    label: 'The jaws',
    weight: 1,
    relief: 1,
    offshore: { deep: [186, 262] },
    build: (context) => {
        const { random } = context;
        const middle = nearMiddle(context, 5.4);
        const height = random.range(5.5, 7.5);
        // They open up the slope, towards whoever comes down it, and the back lies out behind them.
        const yaw = headingDown(context) + Math.PI + random.range(-0.35, 0.35);
        const ahead = height * 0.42;
        const position: Vec2 = [middle[0] + Math.sin(yaw) * ahead, middle[1] + Math.cos(yaw) * ahead];
        addGreatJaws(context, { position, turns: 0, elevation: context.groundHeight(position), pose: { yaw } }, height);
        growGlow(context, 9);
    },
};

/** A diving bell with its lamp lit, let down from somewhere far above, and a chain run out past it towards the lip. */
const seaBell: Archetype = {
    zone: 'sea',
    label: 'The diving bell',
    weight: 1,
    relief: 1,
    offshore: { deep: [140, 262] },
    build: (context) => {
        const { random, size } = context;
        const position = nearMiddle(context, 2);
        addDivingBell(
            context,
            { position, turns: 0, elevation: context.groundHeight(position), pose: askew(random, Math.PI, 0.07) },
            Math.max(8, depthAt(context, position) - 6),
        );
        const down = headingDown(context);
        const [x, z] = [Math.sin(down), Math.cos(down)];
        const aside = random.pick([-1, 1]) * random.range(3, 4.5);
        const end = (along: number): Vec2 => [
            Math.min(size - 1.2, Math.max(1.2, position[0] + x * along + z * aside)),
            Math.min(size - 1.2, Math.max(1.2, position[1] + z * along - x * aside)),
        ];
        addGreatChain(context, end(-6), end(6));
        layDeepBed(context);
    },
};

/** The floor under the lion on the bed: how many squares of it there are out from the middle, how wide each is, and the odds that one is gone. */
const lionFloor = { out: 5, square: 1.2, gone: 0.07 } as const;

/**
 * The lion of black marble (`lionHall.ts`) where its hall has been under the sea for longer than anyone knows: the black and white
 * squares lifting at the edges, its block sunk until it looks anyone in the eye, the lamps on it still lit, and no walls. It looks down the slope, at whoever the great wave has
 * left before it, and the way home is past it. No rule deals it: only someone who never came to its hall meets it here.
 */
const seaLion: Archetype = {
    zone: 'sea',
    label: 'The lion under the sea',
    weight: 0,
    relief: 0.6,
    holdsOddities: false,
    offshore: { deep: [140, 262] },
    build: (context) => {
        const { random, size, mesh } = context;
        const middle: Vec2 = [size / 2, size / 2];
        const { out, square, gone } = lionFloor;
        const level = rectAround(middle, (out + 0.5) * square);
        context.flatten(level);
        context.placement.reserve(level);
        const down = headingDown(context);
        const turns = turnsToward([Math.sin(down), Math.cos(down)]);
        const ahead = forwardOf(turns);
        for (let x = -out; x <= out; x++)
            for (let z = -out; z <= out; z++) {
                const edge = Math.max(Math.abs(x), Math.abs(z)) / out;
                const isGone = random.chance(edge > 0.9 ? gone * 5 : gone);
                // Those under whoever lies before it are whole.
                const [before, aside] = [x * ahead[0] + z * ahead[1], x * ahead[1] - z * ahead[0]];
                if (isGone && (before < 2 || Math.abs(aside) > 1)) continue;

                const tilt = edge ** 3 * 0.07;
                mesh.orientedBox(
                    (x + z) % 2 ? 'marbleNoir' : 'marbleWhite',
                    [middle[0] + x * square, -0.03, middle[1] + z * square],
                    [square - 0.015, 0.1, square - 0.015],
                    [random.range(-tilt, tilt), 0, random.range(-tilt, tilt)],
                );
            }
        // The water takes much of what shines on it.
        layLion(context, { middle, turns, brighter: 3.5, glinting: 2.2, sunk: 1.45 });
        layDeepBed(context);
    },
};

/** A door standing on the bed with the light on behind it, and a mat laid before it. It comes out on the bed off another shore. */
const seaDoor: Archetype = {
    zone: 'sea',
    label: 'The door in the deep',
    weight: 0.6,
    relief: 0.8,
    holdsOddities: false,
    offshore: { deep: [140, 262] },
    build: (context) => {
        const { random } = context;
        const position = nearMiddle(context, 1.6);
        context.flatten(rectAround(position, 1.4));
        // It faces up the slope, so whoever comes down out of the light sees it shine.
        const yaw = headingDown(context) + Math.PI + random.range(-0.25, 0.25);
        context.withFrame(
            { position, turns: 0, elevation: context.groundHeight(position) + 0.02, pose: { yaw }, decay: 'whole' },
            () => {
                addDoorToNowhere(
                    context,
                    { position: [0, 0], turns: 0 },
                    { fill: 'light', width: 1, height: 2.2, stands: 1.3 },
                );
                context.setWayToShore([0, 0], 0.42);
                context.addSight([0, 0], 1.6, 'wondrous');
            },
        );
        layDeepBed(context);
    },
};

/** How broad the lake at the bottom of the sea is, how far its bed sinks and how far under the mud round it it stands, in metres. */
const lake = { radius: [4.1, 5.2], deep: 1.05, under: 0.24 } as const;

/**
 * A lake at the bottom of the sea, black and perfectly still, with a shore of its own all of shells: water so salt that the
 * rest will not mix with it. There is a boat on it, afloat, and the lantern is lit.
 */
const seaBrine: Archetype = {
    zone: 'sea',
    label: 'The lake under the sea',
    weight: 0.6,
    relief: 1,
    holdsOddities: false,
    offshore: { deep: [112, 262] },
    build: (context) => {
        const { random, size, mesh } = context;
        const heart: Vec2 = [size / 2 + random.range(-0.5, 0.5), size / 2 + random.range(-0.5, 0.5)];
        const radius = random.range(...lake.radius);
        const [a, b] = [random.range(0, Math.PI * 2), random.range(0, Math.PI * 2)];
        const shoreAt = (turn: number): number =>
            radius * (1 + 0.13 * Math.sin(turn * 2 + a) + 0.07 * Math.sin(turn * 3 + b));
        const land = context.groundHeight.bind(context);
        const level = land(heart);
        const awayFrom = ([x, z]: Vec2): number => Math.hypot(x - heart[0], z - heart[1]);
        const levels: Landform = (point) =>
            (level - land(point)) * (1 - smoothstep(radius + 0.9, radius + 2.9, awayFrom(point)));
        const sinks: Landform = (point) => {
            const shore = shoreAt(Math.atan2(point[1] - heart[1], point[0] - heart[0]));
            return -lake.deep * (1 - smoothstep(shore * 0.42, shore + 0.5, awayFrom(point)));
        };
        shapeGround(context, [levels, sinks], [0, 1.4]);
        context.placement.reserve(rectAround(heart, radius));

        const surface = level - lake.under;
        const outline = Array.from({ length: 36 }, (_, step): Vec2 => {
            const turn = (step / 36) * Math.PI * 2;
            const reach = shoreAt(turn) + 0.35;
            return [heart[0] + Math.cos(turn) * reach, heart[1] + Math.sin(turn) * reach];
        });
        mesh.polygon('brine', outline, surface);
        mesh.within(smallThingsWithin, () => addShellShore(context, heart, shoreAt, surface));

        const position: Vec2 = [heart[0] + random.range(-0.9, 0.9), heart[1] + random.range(-0.9, 0.9)];
        const yaw = headingDown(context) + random.range(-0.5, 0.5);
        addRowBoat(context, { position, turns: 0, elevation: surface - 0.2, pose: { yaw } }, true);
        growGlow(context, 10);
        strewRock(context, 2);
    },
};

/** The deep, from the end of the daylight to the lip: each room lies as far out as its `offshore` says. */
export const seaDeepArchetypes = {
    seaSlope,
    seaDeep,
    seaVents,
    seaProcession,
    seaLiner,
    seaJaws,
    seaBell,
    seaLion,
    seaDoor,
    seaBrine,
};
