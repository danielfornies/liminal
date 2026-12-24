import type { ChunkContext } from '../../construction/ChunkContext';
import { addDoorToNowhere } from '../../construction/elements/surreal';
import { addStreetLamp } from '../../construction/props/cityProps';
import {
    type AbyssGlow,
    addDivingBell,
    addGlowColony,
    addGreatChain,
    addGreatJaws,
    addSmoker,
} from '../../construction/props/deepProps';
import { addFigure, type FigurePose } from '../../construction/props/figures';
import { addIronWreck } from '../../construction/props/seaProps';
import { hash, hashUnit, valueNoise } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { freeSpot } from './openLand';
import { askew } from './recipes';
import { addSeaRock, depthAt, headingDown } from './seaGround';
import { strewSeaThings } from './seaThings';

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
        const at: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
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
            const by: Vec2 = [at[0] + Math.cos(turn) * away, at[1] + Math.sin(turn) * away];
            if (Math.min(...by) > 0.5 && Math.max(...by) < context.size - 0.5)
                addSeaRock(context, by, radius * random.range(0.12, 0.3), 'abyssRock');
        }
    }
};

/** What the deep has of its own in every room: rock, and things that glow. Lay the room's own piece first. */
const layDeepBed = (context: ChunkContext): void => {
    strewRock(context, context.random.integer(1, 3));
    growGlow(context);
};

/** Where something `radius` metres across may stand near the middle of a room. */
const nearMiddle = (context: ChunkContext, radius: number): Vec2 => {
    const { random, size } = context;
    const stray = Math.max(0, size / 2 - radius - 0.6);
    const at: Vec2 = [size / 2 + random.range(-1, 1) * stray, size / 2 + random.range(-1, 1) * stray];
    context.placement.claim(rectAround(at, radius));
    return at;
};

/** The long slope out of the last of the light. Someone set lamps down it, far apart, and one or two still burn. */
const seaSlope: Archetype = {
    zone: 'sea',
    label: 'The slope',
    weight: 5,
    relief: 1,
    offshore: { deep: [100, 192] },
    build: (context) => {
        const { random } = context;
        const position = random.chance(0.34) ? freeSpot(context, 0.8) : null;
        if (position)
            addStreetLamp(
                context,
                {
                    position,
                    turns: 0,
                    elevation: context.groundHeight(position) - 0.15,
                    pose: askew(random, Math.PI, 0.09),
                },
                { state: random.weighted({ lit: 3, flickering: 1, dead: 2 }), height: random.range(4.2, 5.2) },
            );
        strewSeaThings(context, Number(random.weighted({ 0: 5, 1: 4 })));
        layDeepBed(context);
    },
};

/** The floor of the deep: pale mud, black rock, and now and then something great that came down to it. */
const seaDeep: Archetype = {
    zone: 'sea',
    label: 'The deep',
    weight: 4,
    relief: 1,
    offshore: { deep: [192, 262] },
    build: (context) => {
        strewSeaThings(context, Number(context.random.weighted({ 0: 4, 1: 4 })));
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
            const at: Vec2 = [heart[0] + Math.cos(turn) * away, heart[1] + Math.sin(turn) * away];
            // One stands over the rest.
            addSmoker(context, at, chimney === 0 ? random.range(6, 9) : random.range(1.4, 4.2));
        }
        for (const height of [0.9, 4])
            context.addLight([heart[0], context.groundHeight(heart) + height, heart[1]], {
                color: 0xff6a2a,
                candela: height > 1 ? 9 : 5,
                behavior: { kind: 'steady' },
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

/** People of drowned stone, going down the slope together into the dark. One of them has turned round. */
const seaProcession: Archetype = {
    zone: 'sea',
    label: 'Going down',
    weight: 1.3,
    relief: 1,
    offshore: { deep: [96, 230] },
    build: (context) => {
        const { random } = context;
        const down = headingDown(context);
        const looksBack = random.integer(0, 8);
        const material = random.pick(['drownedStone', 'drownedBronze'] as const);
        for (let walker = 0; walker < 9; walker++) {
            const position = freeSpot(context, 0.75, 1.2);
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

/** A door standing on the bed with the light on behind it, and a mat laid before it. It comes out on another shore. */
const seaDoor: Archetype = {
    zone: 'sea',
    label: 'The door in the deep',
    weight: 0.35,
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

/** The deep, from the end of the daylight to the lip: each room lies as far out as its `offshore` says. */
export const seaDeepArchetypes = { seaSlope, seaDeep, seaVents, seaProcession, seaLiner, seaJaws, seaBell, seaDoor };
