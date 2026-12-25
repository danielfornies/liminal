import type { ChunkContext } from '../../construction/ChunkContext';
import {
    addAncientTortoise,
    addHauler,
    addHeavyRope,
    addSinkingBeast,
    addSinkingPerson,
    addTwistedTree,
    type Gone,
    halterOf,
    haulingHands,
    type SinkingBeast,
    sinkingPersonFrom,
} from '../../construction/props/swampProps';
import { addGravePost, addSunkenCauseway } from '../../construction/props/swampWays';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { freeSpot } from './openLand';
import { layTrails, nearMiddle } from './recipes';

/**
 * The Swamps of Sadness. The ground is the swamp in every room of it (`design/mire.ts`): mud and sheets of water, waded
 * from one side to the other. Each room adds one thing to it and nothing else, and all that is here is going under.
 */

/** Trees standing apart in the mud, each leaning its own way, as many as there is room for up to `count`. */
const standTrees = (context: ChunkContext, count: number, height: Vec2, spacing = 1): void => {
    const { random } = context;
    for (let tree = 0; tree < count; tree++) {
        const tall = random.range(...height);
        const girth = tall * random.range(0.035, 0.05);
        const position = freeSpot(context, girth + spacing, 1.2);
        if (position) addTwistedTree(context, { position, turns: 0 }, { height: tall, girth });
    }
};

/** The heading about the vertical that faces `to` from `from`. */
const facing = (from: Vec2, to: Vec2): number => Math.atan2(to[0] - from[0], to[1] - from[1]);

/** Mud and water, and a tree or two that did not get any further either. */
const openMire: Archetype = {
    zone: 'swamp',
    label: 'Open mire',
    weight: 3.2,
    build: (context) => {
        layTrails(context, nearMiddle(context, 2), 0.8);
        standTrees(context, context.random.integer(1, 3), [3.5, 6.5]);
    },
};

/** A wood that drowned standing: trunks wrung like cloth on every side, their roots up out of the mud. */
const drownedWood: Archetype = {
    zone: 'swamp',
    label: 'Drowned wood',
    weight: 3,
    build: (context) => {
        layTrails(context, nearMiddle(context, 2), 0.85);
        standTrees(context, context.random.integer(12, 17), [5, 9], 0.55);
    },
};

/** One tree older than the swamp, its roots standing over whoever wades in under them. */
const greatTree: Archetype = {
    zone: 'swamp',
    label: 'Great dead tree',
    weight: 0.9,
    standsTall: true,
    build: (context) => {
        const { random } = context;
        const hub = nearMiddle(context, 0.8);
        const girth = random.range(0.95, 1.2);
        context.placement.reserve(rectAround(hub, girth + 0.5));
        addTwistedTree(
            context,
            { position: hub, turns: 0 },
            { height: random.range(11, 14), girth, strands: 5, roots: { reach: 6.2, arch: 2.3 } },
        );
    },
};

/** What each of a herd looks like, from the last in the file, still fighting, to the first, nearly gone. */
const herds = {
    horses: [
        { beast: 'rearingHorse', gone: 0 },
        { beast: 'rearingHorse', gone: 1 },
        { beast: 'horseHead', gone: 0 },
        { beast: 'horseHead', gone: 1 },
        { beast: 'horseHead', gone: 2 },
    ],
    cattle: [
        { beast: 'bullHead', gone: 0 },
        { beast: 'bullHead', gone: 0 },
        { beast: 'bullHead', gone: 1 },
        { beast: 'bullHead', gone: 1 },
        { beast: 'bullHead', gone: 2 },
    ],
} as const satisfies Record<string, readonly { beast: SinkingBeast; gone: Gone }[]>;

/** A herd that was crossing in single file. The last of it still fights the mud, and of the first there is a muzzle. */
const sinkingHerd: Archetype = {
    zone: 'swamp',
    label: 'Sinking herd',
    weight: 1.1,
    build: (context) => {
        const { random, size } = context;
        const herd = herds[random.weighted({ horses: 2.5, cattle: 1 })];
        const heading = random.range(0, Math.PI * 2);
        const [ahead, across]: [Vec2, Vec2] = [
            [Math.sin(heading), Math.cos(heading)],
            [Math.cos(heading), -Math.sin(heading)],
        ];
        const middle: Vec2 = [size / 2 + random.range(-0.8, 0.8), size / 2 + random.range(-0.8, 0.8)];
        const bend = random.range(-1.4, 1.4);
        const last = herd.length - 1;
        herd.forEach((kind, index) => {
            const along = (index - last / 2) * 2.8;
            const aside = bend * Math.sin((index / last) * Math.PI) + random.range(-0.25, 0.25);
            const position: Vec2 = [
                middle[0] + ahead[0] * along + across[0] * aside,
                middle[1] + ahead[1] * along + across[1] * aside,
            ];
            context.placement.reserve(rectAround(position, 1.2));
            const yaw = heading + random.range(-0.2, 0.2);
            addSinkingBeast(context, { position, turns: 0, pose: { yaw } }, { ...kind, crowded: true });
        });
        layTrails(context, [middle[0] + across[0] * 3.4, middle[1] + across[1] * 3.4], 0.8);
        standTrees(context, 2, [3.5, 5.5]);
    },
};

/** Someone who would not let go of their horse, though it had stopped. */
const lastHaul: Archetype = {
    zone: 'swamp',
    label: 'Last haul',
    weight: 0.8,
    build: (context) => {
        const { random } = context;
        const hub = nearMiddle(context, 1.4);
        const yaw = random.range(0, Math.PI * 2);
        const gone = random.pick([0, 1] as const);
        const apart = random.range(3, 3.8);
        const at = (along: number): Vec2 => [hub[0] + Math.sin(yaw) * along, hub[1] + Math.cos(yaw) * along];
        const [horse, person] = [at(-apart / 2), at(apart / 2)];
        for (const position of [horse, person]) context.placement.reserve(rectAround(position, 1.3));
        const [horseGround, personGround] = [context.groundHeight(horse), context.groundHeight(person)];
        addSinkingBeast(context, { position: horse, turns: 0, pose: { yaw } }, { beast: 'horseHead', gone });
        addHauler(context, { position: person, turns: 0, pose: { yaw: yaw + Math.PI } });
        const [, jaw, muzzle] = halterOf(gone);
        const [, hands, reach] = haulingHands;
        const [tied, held] = [at(-apart / 2 + muzzle), at(apart / 2 - reach)];
        const [from, to]: [Vec3, Vec3] = [
            [tied[0], horseGround + jaw, tied[1]],
            [held[0], personGround + hands, held[1]],
        ];
        addHeavyRope(context, from, to, 0.05);
        layTrails(context, [hub[0] + Math.cos(yaw) * 3.2, hub[1] - Math.sin(yaw) * 3.2], 0.8);
        standTrees(context, 2, [3.5, 6]);
    },
};

/** People half under, all of them turned to the one tree that still stands, and none of them there yet. */
const sinkingCrowd: Archetype = {
    zone: 'swamp',
    label: 'Sinking crowd',
    weight: 1.1,
    build: (context) => {
        const { random, size, placement } = context;
        const hub = nearMiddle(context, 1.6);
        placement.reserve(rectAround(hub, 1.2));
        addTwistedTree(context, { position: hub, turns: 0 }, { height: random.range(5.5, 7.5), girth: 0.34 });
        layTrails(context, [hub[0] + 1.9, hub[1] + 1.4], 0.85);
        let standing = 0;
        for (let attempt = 0; attempt < 140 && standing < 12; attempt++) {
            const position: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
            const away = Math.hypot(position[0] - hub[0], position[1] - hub[1]);
            if (away < 2 || !placement.claim(rectAround(position, 0.55), { borderMargin: 0.4 })) continue;

            addSinkingPerson(
                context,
                {
                    position,
                    turns: 0,
                    pose: { yaw: facing(position, hub) + random.range(-0.2, 0.2), roll: random.range(-0.14, 0.14) },
                },
                // The nearer to it, the deeper they got.
                { person: sinkingPersonFrom(random), gone: away < 4 ? 2 : away < 6.5 ? 1 : 0, crowded: true },
            );
            standing++;
        }
    },
};

/** A causeway somebody laid through the swamp, whose posts still show where it went. */
const sunkenCauseway: Archetype = {
    zone: 'swamp',
    label: 'Sunken causeway',
    weight: 1.2,
    build: (context) => {
        const { random } = context;
        const trails = layTrails(context, nearMiddle(context, 2), 0.9, 0.4, true);
        for (const { points } of trails) addSunkenCauseway(context, points);
        standTrees(context, random.integer(2, 4), [4, 7]);
    },
};

/** Posts driven into the mud in rows, one for each of those it took, and something of theirs on some of them. */
const markedDead: Archetype = {
    zone: 'swamp',
    label: 'Marked dead',
    weight: 0.8,
    build: (context) => {
        const { random, size, placement } = context;
        layTrails(context, nearMiddle(context, 2), 0.8);
        const yaw = random.range(-0.2, 0.2);
        for (let x = 1.6; x < size - 1; x += 2.1)
            for (let z = 1.6; z < size - 1; z += 2.1) {
                const position: Vec2 = [x + random.range(-0.18, 0.18), z + random.range(-0.18, 0.18)];
                if (random.chance(0.12) || !placement.claim(rectAround(position, 0.3), { borderMargin: 0.3 })) continue;

                addGravePost(context, { position, turns: 0, pose: { yaw } });
            }
    },
};

/** Something as big as a hill that went to sleep here before there was a swamp. */
const ancientOne: Archetype = {
    zone: 'swamp',
    label: 'Ancient one',
    weight: 0.45,
    standsTall: true,
    build: (context) => {
        const { random } = context;
        const hub = nearMiddle(context, 0.5);
        const yaw = random.range(0, Math.PI * 2);
        context.placement.reserve(rectAround(hub, 4.4));
        addAncientTortoise(context, { position: hub, turns: 0, pose: { yaw } }, random.range(8.5, 10));
        standTrees(context, 2, [3.5, 5]);
    },
};

export const swampArchetypes = {
    openMire,
    drownedWood,
    greatTree,
    sinkingHerd,
    lastHaul,
    sinkingCrowd,
    sunkenCauseway,
    markedDead,
    ancientOne,
} satisfies Record<string, Archetype>;
