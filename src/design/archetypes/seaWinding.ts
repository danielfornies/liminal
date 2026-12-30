import type { ChunkContext } from '../../construction/ChunkContext';
import {
    type CliffFace,
    dropTo,
    faceOn,
    lane,
    leastDrop,
    lookOf,
    raiseCliff,
    type StandingRock,
    type Stretch,
    stretchesIn,
} from '../../construction/elements/carvedCliff';
import { addShadowedSunShaft } from '../../construction/elements/lightVolumes';
import { addLump } from '../../construction/elements/nature';
import { addLeafMass, addStrand, hangCurtain, layVineRoof, type RoofRib } from '../../construction/elements/vines';
import { addCliffHouse, type CliffHouse, houseReach } from '../../construction/props/cliffHouse';
import { addClayPot, addLemonTable, addRopeChair, addTerraceBench } from '../../construction/props/conventProps';
import { addCypress, addLemonTree, addUmbrellaPine } from '../../construction/props/estateProps';
import { addAgave } from '../../construction/props/gardenProps';
import { valueNoise } from '../../construction/sculpt/sdf';
import { lerp, smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type Clifftop, clifftops } from '../clifftops';
import { betweenTurns, faceOf, legAcross, turnAlong, type WoundEnd } from '../windingWay';
import type { Archetype } from './archetype';
import { plantScrub, plantTerrace } from './cliffKit';
import { drawGuard, postsAlong, railAlong, raiseColonnade, stopAt, upright } from './seaCliff';
import { shoreOfRoom } from './seaGround';
import { middleOfRun, middleRun, type Run, shoreLine } from './shoreLines';

/**
 * The cliff with a way down it, high over the water. The ground has the shape of it already (`design/windingWay.ts`), and the
 * rock is sculpted over that (`construction/elements/carvedCliff.ts`). What a room of it lays here is all that people have
 * done to it, and all that has grown on it since.
 */

/** Metres from one step of a stair to the next. */
const tread = 0.4;

/** Where the wall of rock over a leg stands, and where its rail does, in from its two edges. */
const inset = { wall: 0.55, rail: 0.14 } as const;

/** What a room of the cliff is laid from. */
type Laying = {
    context: ChunkContext;
    face: CliffFace;
    shore: Clifftop;
    /** Whether the convent stands over it, which has planted it and built on it. */
    isKept: boolean;
    rock: StandingRock;
    stretches: readonly Stretch[];
};

/** The line that lies so far `across` the face from its brink, all along the shore. */
const lineAcross = (context: ChunkContext, face: CliffFace, across: number): Run[] =>
    shoreLine(context, across, (at) => face.onFace(at).across);

const alongRun = (face: CliffFace, run: Run): number => face.onFace(middleOfRun(run)).along;

/** The point that lies so far out to sea from `at`, and so far along the shore. */
const offTo = (face: CliffFace, at: Vec2, out: number, along = 0): Vec2 => {
    const [ox, oz] = lookOf(face, at);
    return [at[0] + ox * out - oz * along, at[1] + oz * out + ox * along];
};

const yawAt = (face: CliffFace, at: Vec2): number => Math.atan2(...lookOf(face, at));

const isWithin = ({ size }: ChunkContext, [x, z]: Vec2, by: number): boolean =>
    x > by && z > by && x < size - by && z < size - by;

/** Points every so often along a line across the face, in order along it, from one place along the shore to another. */
const spotsAlong = (
    { context, face }: Laying,
    across: number,
    { every, from, to }: { every: number; from: number; to: number },
): { at: Vec2; along: number; isPost: boolean }[] =>
    postsAlong(context, lineAcross(context, face, across), every)
        .map(({ at, isPost }) => ({ at, isPost, along: face.onFace(at).along }))
        .filter(({ along }) => along >= from && along <= to);

/** A rail of thin iron pins let into the rock, and a rope through their eyes that hangs between them. */
const strungRope = (laying: Laying, across: number, stretch: Pick<Stretch, 'from' | 'to'>): void => {
    const { context } = laying;
    const { mesh } = context;
    const pins = spotsAlong(laying, across, { every: 1.7, ...stretch });
    pins.forEach(({ at, isPost }, index) => {
        if (isPost) {
            mesh.taperedTube('terraceIron', upright(context, at, -0.2), upright(context, at, 0.98), [0.017, 0.012], 5);
        }
        const next = pins[index + 1];
        if (!next) return;

        for (const height of [0.97, 0.52]) {
            const hung = (share: number): Vec3 => {
                const point: Vec2 = [lerp(at[0], next.at[0], share), lerp(at[1], next.at[1], share)];
                return upright(context, point, height - 0.3 * share * (1 - share));
            };
            for (let part = 0; part < 4; part++) mesh.tube('rope', hung(part / 4), hung((part + 1) / 4), 0.013, 5);
        }
    });
};

/** A rail of chestnut poles, the bark still on them. */
const poleRail = (laying: Laying, across: number, stretch: Pick<Stretch, 'from' | 'to'>): void => {
    const { context } = laying;
    const { mesh } = context;
    const posts = spotsAlong(laying, across, { every: 1.9, ...stretch });
    posts.forEach(({ at, isPost }, index) => {
        if (isPost)
            mesh.taperedTube(
                'chestnutPole',
                upright(context, at, -0.25),
                upright(context, at, 1.05),
                [0.052, 0.042],
                7,
            );
        const next = posts[index + 1];
        if (!next) return;

        for (const [height, radius] of [
            [0.98, 0.04],
            [0.5, 0.032],
        ])
            mesh.tube('chestnutPole', upright(context, at, height), upright(context, next.at, height), radius, 6);
    });
};

/** What keeps anyone on the way: rails along the edges, and stops along them and along the foot of the rock. */
const guardWay = (laying: Laying): void => {
    const { context, face, shore, isKept, stretches } = laying;
    const { way } = face;
    const steep = (across: number, leg: number) =>
        lineAcross(context, face, across).filter((run) => dropTo(face, leg, alongRun(face, run)) > leastDrop);
    for (const run of steep(-0.15, 0)) {
        if (isKept) railAlong(context, run);
        else drawGuard[shore.guard](context, run);
        stopAt(context, run, 0.08);
    }
    for (let leg = 0; leg < way.legs; leg++) {
        const [inner, outer] = legAcross(way, leg);
        const isLast = leg === way.legs - 1;
        for (const run of steep(inner + inset.wall, leg)) stopAt(context, run, 0.05);
        for (const run of isLast ? lineAcross(context, face, outer - inset.rail) : steep(outer - inset.rail, leg + 1))
            stopAt(context, run, 0.08);
    }
    for (const { turn, leg, edge, over, from, to } of stretches) {
        const outer = legAcross(way, leg)[1] - inset.rail;
        const isLast = leg === way.legs - 1;
        // The rail runs on round a turn wherever there is a drop past it.
        const [start, end] = [turnAlong(way, turn), turnAlong(way, turn + 1)];
        const isOpenAt = (along: number) => isLast || dropTo(face, leg + 1, along) > leastDrop;
        const bounds = { from: start, to: end };
        while (bounds.from < end && !isOpenAt(bounds.from)) bounds.from += 0.25;
        while (bounds.to > start && !isOpenAt(bounds.to)) bounds.to -= 0.25;
        const railing = edge === 'poles' ? poleRail : strungRope;
        // The rock itself keeps the edge in a passage, and where a lip of it was left standing.
        const kept = edge === 'lip' ? [from - 1.1, to + 1.1] : over === 'gate' ? [from + 0.2, to - 0.2] : [end, end];
        for (const part of [
            { from: bounds.from, to: Math.min(bounds.to, kept[0]) },
            { from: Math.max(bounds.from, kept[1]), to: bounds.to },
        ])
            if (part.to - part.from > 0.4) railing(laying, outer, part);
    }
};

/** The steps cut in every leg, none quite like the next, each worn down in the middle. */
const cutSteps = (laying: Laying): void => {
    const { context, face } = laying;
    const { mesh, random } = context;
    const { way } = face;
    for (let leg = 0; leg < way.legs; leg++) {
        const middle = legAcross(way, leg)[0] + lane.middle;
        for (const { at, isPost } of postsAlong(context, lineAcross(context, face, middle), tread)) {
            if (!isPost) continue;

            const { along } = face.onFace(at);
            const [before, after] = [-tread / 2, tread / 2].map((by) => face.legHeight(leg, along + by));
            if (Math.abs(after - before) < 0.02) continue;

            const falls = after < before ? 1 : -1;
            const [ox, oz] = lookOf(face, at);
            // As high as the ground is where the step begins, so that none of the ground stands out of it.
            const top = Math.max(before, after) + 0.015;
            const [low, high] = [-lane.half - 0.1, lane.half + 0.1];
            const point = (across: number, by: number, up: number): Vec3 => [
                at[0] + ox * across - oz * by * falls,
                up,
                at[1] + oz * across + ox * by * falls,
            ];
            const ends = [low, lerp(low, high, 0.3), lerp(low, high, 0.68), high];
            const nose = ends.map((_, index) => tread / 2 + 0.03 + random.range(-0.035, 0.03) - (index % 3 ? 0.02 : 0));
            const worn = ends.map((_, index) => (index % 3 ? -0.018 : 0) + random.range(-0.008, 0.008));
            for (let part = 0; part < 3; part++) {
                const [a, b] = [part, part + 1];
                mesh.quad(
                    'carvedStone',
                    [
                        point(ends[a], -tread / 2 - 0.05, top + worn[a]),
                        point(ends[b], -tread / 2 - 0.05, top + worn[b]),
                        point(ends[b], nose[b], top + worn[b]),
                        point(ends[a], nose[a], top + worn[a]),
                    ],
                    [0, 1, 0],
                );
                // What the rain leaves lying in the angle of every step.
                mesh.quad(
                    'stepShade',
                    [
                        point(ends[a], -tread / 2 - 0.05, top + worn[a] + 0.006),
                        point(ends[b], -tread / 2 - 0.05, top + worn[b] + 0.006),
                        point(ends[b], -tread / 2 + 0.055 + worn[b], top + worn[b] + 0.004),
                        point(ends[a], -tread / 2 + 0.055 + worn[a], top + worn[a] + 0.004),
                    ],
                    [0, 1, 0],
                );
                mesh.quad(
                    'stepRiser',
                    [
                        point(ends[a], nose[a], top + worn[a]),
                        point(ends[b], nose[b], top + worn[b]),
                        point(ends[b], nose[b] - 0.03, top - 0.4),
                        point(ends[a], nose[a] - 0.03, top - 0.4),
                    ],
                    [-oz * falls, 0.1, ox * falls],
                );
            }
        }
    }
};

/** Poles from the rail over to the rock all along a run, and a roof of leaves on them that comes down with the stair. */
const roofStretch = (laying: Laying, { leg, from, to, turn }: Stretch): void => {
    const { context, face } = laying;
    const { mesh } = context;
    const [inner, outer] = legAcross(face.way, leg);
    const posts = spotsAlong(laying, outer - inset.rail, { every: 2.1, from, to });
    if (posts.length < 2) return;

    const high = 2.62;
    const ribs = posts.map(({ at }): RoofRib => {
        const foot = upright(context, at, 0);
        const near = offTo(face, at, -(outer - inner - 0.05));
        return [
            [near[0], foot[1] + high + 0.22, near[1]],
            [foot[0], foot[1] + high, foot[2]],
        ];
    });
    context.outOfReach(() => {
        posts.forEach(({ at, isPost }, index) => {
            const [near, far] = ribs[index];
            if (isPost) {
                mesh.taperedTube('chestnutPole', upright(context, at, -0.2), far, [0.055, 0.044], 7);
                mesh.taperedTube('chestnutPole', near, offBeyond(near, far, 0.3), [0.05, 0.04], 6);
            }
            const next = ribs[index + 1];
            if (!next) return;

            for (const share of [0.12, 0.55, 1])
                mesh.tube(
                    'chestnutPole',
                    along3(near, far, share, 0.07),
                    along3(next[0], next[1], share, 0.07),
                    0.03,
                    5,
                );
        });
    });
    // The sun comes down through it here and there in a beam as narrow as the gap it found.
    for (const { at } of posts.filter((_, index) => index % 2 === 0)) {
        const lit = offTo(face, at, -context.random.range(0.5, 1.6), context.random.range(0.2, 1.2));
        if (isWithin(context, lit, 0.3))
            addShadowedSunShaft(
                context,
                upright(context, lit, 0),
                { top: upright(context, lit, 3.6)[1], bottom: upright(context, lit, -0.2)[1] },
                context.random.range(0.3, 0.6),
                'leafSunShaft',
            );
    }
    const grows = hashUnit(face.seed, 'grows', turn, leg);
    layVineRoof(context, grows < 0.4 ? 'bougainvillea' : grows < 0.75 ? 'flowering' : 'vine', ribs, { hangs: 0.75 });
};

const along3 = (a: Vec3, b: Vec3, share: number, up = 0): Vec3 => [
    lerp(a[0], b[0], share),
    lerp(a[1], b[1], share) + up,
    lerp(a[2], b[2], share),
];

/** The point `by` metres past `to`, straight on from `from`. */
const offBeyond = (from: Vec3, to: Vec3, by: number): Vec3 => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) || 1;
    return along3(from, to, 1 + by / long);
};

/** What hangs down the rock from the edge of the leg over it, or from the brink: curtains of it, and strands before a passage. */
const drapeRock = (laying: Laying): void => {
    const { context, face, isKept, rock, stretches } = laying;
    const { random } = context;
    const { way } = face;
    for (let leg = 0; leg < way.legs; leg++) {
        const [inner] = legAcross(way, leg);
        const from = leg ? legAcross(way, leg - 1)[1] : 0;
        for (const { at, isPost } of postsAlong(context, lineAcross(context, face, (from + inner) / 2), 2.3)) {
            const { along } = face.onFace(at);
            const drop = dropTo(face, leg, along);
            if (!isPost || drop < 2.6 || !isWithin(context, at, 0.4) || random.chance(isKept ? 0.3 : 0.72)) continue;

            const top = face.legHeight(leg, along) + drop;
            const facing = lookOf(face, at);
            const isBeforeHouse = isKept && isByHouse(face, leg, along);
            if (isBeforeHouse) continue;

            const hangsTo =
                leg &&
                stretches.some(
                    ({ leg: own, over, from: a, to: b }) => own === leg && over === 'green' && along > a && along < b,
                );
            const long = Math.min(random.range(1.8, leg ? 5.5 : 8), drop - (hangsTo ? 2.9 : 2.1));
            if (long < 0.7) continue;

            const id = isKept ? random.pick(['bougainvillea', 'flowering', 'vine', 'vine'] as const) : 'olive';
            hangCurtain(
                context,
                id,
                { from: [at[0], top + 0.2, at[1]], facing, wide: random.range(1.6, 3.6), long },
                (point) => rock(point) ?? point,
            );
        }
    }
    for (const { leg, over, from, to } of stretches) {
        if (over !== 'gate' || !isKept) continue;

        const [inner, outer] = legAcross(way, leg);
        for (const mouth of [from - 0.35, to + 0.35])
            for (const share of [0.25, 0.5, 0.78]) {
                const [spot] = spotsAlong(laying, lerp(inner, outer, share), {
                    every: 0.3,
                    from: mouth - 0.2,
                    to: mouth + 0.2,
                });
                if (spot && random.chance(0.75))
                    addStrand(
                        context,
                        random.chance(0.4) ? 'flowering' : 'vine',
                        upright(context, spot.at, 3.1),
                        random.range(0.5, 1),
                    );
            }
    }
};

/** The house of the hotel at a turn of a leg, if one stands there: at the turns where the rock over it is highest. */
const houseAt = (face: CliffFace, turn: number, leg: number): CliffHouse | undefined => {
    if (!isJoint(turn, leg)) return undefined;

    const over = dropTo(face, leg, turnAlong(face.way, turn));
    const roll = hashUnit(face.seed, 'house', turn, leg);
    if (!leg || over < 7.4 || roll > 0.86) return undefined;

    return { half: roll < 0.3 ? 3.2 : 2.6, storeys: over > 10.5 ? 2 : 1 };
};

const isByHouse = (face: CliffFace, leg: number, along: number): boolean => {
    const { turn, past, long } = betweenTurns(face.way, along);
    const [near, off] = past < long / 2 ? [turn, past] : [turn + 1, long - past];
    const house = houseAt(face, near, leg);
    return house !== undefined && off < houseReach(house) + 1.1;
};

/** Whether a turn is where a leg runs into the next. */
const isJoint = (turn: number, leg: number): boolean => Math.abs(turn % 2) === (leg + 1) % 2;

/** A place to sit at a turn under something green, with the water a long way under it. */
const furnishTurn = (laying: Laying, { at, turn, leg }: { at: Vec2; turn: number; leg: number }): void => {
    const { context, face, isKept } = laying;
    const { random } = context;
    const { way } = face;
    const [inner] = legAcross(way, leg);
    const isLast = leg === way.legs - 1;
    const outer = legAcross(way, isLast ? leg : leg + 1)[1];
    const { across } = face.onFace(at);
    const pose = { yaw: yawAt(face, at) };
    const to = (wanted: number, along = 0): Vec2 => offTo(face, at, wanted - across, along);
    const roll = hashUnit(face.seed, 'turn', turn, leg);
    context.addSight(to(outer + 3), 3, 'wondrous');
    if (!isKept) {
        addTerraceBench(context, { position: to(inner + 1), turns: 0, decay: 'whole', pose }, 1.5);
        return;
    }
    const house = houseAt(face, turn, leg);
    if (!house) {
        addTerraceBench(context, { position: to(inner + 0.95), turns: 0, decay: 'whole', pose }, 1.6);
        for (const side of [-1.15, 1.15])
            addClayPot(context, { position: to(inner + 0.9, side), turns: 0 }, { leaves: 'bougainvillea' });
    }
    if (isLast) return;

    const between = legAcross(way, leg)[1] + way.rock.between / 2;
    if (roll < 0.4) {
        addLemonTable(context, { position: to(between), turns: 0, pose }, 0.42);
        for (const side of [-1, 1])
            addRopeChair(context, {
                position: to(between - 0.1, side * 0.78),
                turns: 0,
                pose: { yaw: pose.yaw + side * 0.9 },
            });
        return;
    }
    const placement = { position: to(between), turns: 0, decay: 'whole', pose } as const;
    if (roll < 0.72) addUmbrellaPine(context, placement, random.range(7, 9), [random.range(-0.8, 0.8), 2.6]);
    else if (roll < 0.86) addCypress(context, placement, random.range(5.5, 8));
    else addLemonTree(context, placement, random.range(2.5, 3));
};

/** Every turn that lies in the room, with its house against the rock. */
const furnishTurns = (laying: Laying): void => {
    const { context, face, isKept } = laying;
    const { way } = face;
    for (let leg = 0; leg < way.legs; leg++) {
        const [inner, outer] = legAcross(way, leg);
        const isLast = leg === way.legs - 1;
        const across = isLast ? (inner + outer) / 2 : outer + way.rock.between / 2;
        for (const run of lineAcross(context, face, across)) {
            const [a, b] = [run.from, run.to].map((end) => face.onFace(end).along);
            const [low, high] = [Math.min(a, b), Math.max(a, b)];
            const turn = Math.round(low / way.turns);
            for (const each of [turn - 1, turn, turn + 1]) {
                const along = turnAlong(way, each);
                if (along < low || along >= high || !isJoint(each, leg)) continue;

                const share = (along - a) / (b - a || 1);
                const at: Vec2 = [lerp(run.from[0], run.to[0], share), lerp(run.from[1], run.to[1], share)];
                if (isWithin(context, at, 0.9)) furnishTurn(laying, { at, turn: each, leg });
                const house = isKept ? houseAt(face, each, leg) : undefined;
                const foot = offTo(face, at, inner + 0.62 - across);
                if (house && isWithin(context, foot, 0.8))
                    addCliffHouse(context, { position: foot, yaw: yawAt(face, foot) }, house);
            }
        }
    }
};

/**
 * What has a hold in the rock wherever it steps back: scrub in thickets a few metres across, with bare rock between them, and
 * agaves and tufts on their own.
 */
const growOnRock = (laying: Laying): void => {
    const { context, face, isKept, rock } = laying;
    const { random, size, origin } = context;
    const { way } = face;
    const whole = faceOf(way);
    // Every try that finds no rock costs next to nothing, and most of them find none.
    let left = isKept ? 64 : 22;
    for (let tries = 0; left > 0 && tries < (isKept ? 900 : 240); tries++) {
        const at: Vec2 = [random.range(0.6, size - 0.6), random.range(0.6, size - 0.6)];
        const { along, across } = face.onFace(at);
        const leg = Array.from({ length: way.legs }, (_, each) => each).find(
            (each) => across < legAcross(way, each)[0] && across > (each ? legAcross(way, each - 1)[1] : 0),
        );
        const isUnder = across > legAcross(way, way.legs - 1)[1] && across < whole - 0.5;
        if (leg === undefined && !isUnder) continue;
        if (leg !== undefined && (isByHouse(face, leg, along) || dropTo(face, leg, along) < 3)) continue;

        const foot = leg === undefined ? face.legHeight(way.legs - 1, along) - 4.5 : face.legHeight(leg, along) + 2.7;
        const over = leg === undefined ? 4 : dropTo(face, leg, along) - 3;
        const found = rock([at[0], foot + over * random.next(), at[1]]);
        if (!found) continue;

        const [ox, oz] = lookOf(face, at);
        const thicket = smoothstep(
            0.05,
            0.45,
            valueNoise((found[0] + origin[0]) * 0.21, found[1] * 0.17, (found[2] + origin[1]) * 0.21 + 5.3),
        );
        if (!random.chance(0.3 + thicket)) continue;

        left--;

        const wide = random.range(0.28, 0.6) * lerp(1, 2.3, thicket * random.next());
        const [x, y, z] = [found[0] + ox * wide * 0.3, found[1] + 0.1, found[2] + oz * wide * 0.3];
        if (random.chance(0.12) && isKept && thicket < 0.4)
            addAgave(context, { position: [x, z], turns: 0, elevation: y - 0.12 }, wide);
        else
            addLeafMass(context, isKept ? random.weighted(scrubOnRock) : 'olive', [x, y, z], {
                radii: [wide, wide * 0.8, wide],
                sprays: Math.round(10 + wide * 26),
                heart: [x - ox * 0.5, y - 0.2, z - oz * 0.5],
            });
    }
};

/** Mastic and myrtle for the most part, wild olive, and what has escaped from the terraces above. */
const scrubOnRock = { vine: 4, cypress: 2, olive: 3, flowering: 1.4 } as const;

/** What has come down off the cliff and lies in the water at its foot, the sea breaking on it. */
const strewBoulders = ({ context, face, shore }: Laying): void => {
    const { random, terrain, info } = context;
    const water = (terrain.ground?.coast?.level ?? 0) - info.elevation;
    const whole = faceOf(face.way);
    for (const { at, isPost } of postsAlong(context, lineAcross(context, face, whole + face.way.beach + 1.5), 1.7)) {
        if (!isPost || random.chance(0.4)) continue;

        const wide = random.range(0.4, 1.5);
        const spot = offTo(face, at, random.range(0, 3.5));
        const ground = context.groundHeight(spot);
        if (!isWithin(context, spot, wide * 0.8) || ground > water - 0.1) continue;

        addLump(
            context,
            shore.rock === 'cliffRock' ? 'cliffWet' : 'seaRock',
            [spot[0], Math.max(ground, water - wide) + wide * 0.35, spot[1]],
            {
                radii: [wide, wide * random.range(0.6, 1.1), wide * random.range(0.7, 1)],
                roughness: 0.45,
                facets: 11,
                cut: 0.42,
                detail: 2,
            },
        );
        context.addCircleCollider(spot, wide * 0.8);
    }
};

/** Keeps the whole of the face, and the water under it, clear of what is set down about the land. */
const keepClear = (context: ChunkContext, face: CliffFace): void => {
    const { size } = context;
    for (let x = 0.5; x < size; x++)
        for (let z = 0.5; z < size; z++)
            if (face.onFace([x, z]).across > -0.6) context.placement.reserve(rectAround([x, z], 0.5));
};

const layCliff = (context: ChunkContext): void => {
    const face = faceOn(context);
    if (!face) return;

    const style = shoreOfRoom(context);
    const shore: Clifftop = clifftops[style];
    const isKept = style === 'resort' || style === 'riviera';
    const rock = raiseCliff(context, face, shore.rock);
    const laying: Laying = { context, face, shore, isKept, rock, stretches: stretchesIn(context, face) };
    keepClear(context, face);
    guardWay(laying);
    if (style !== 'ice') cutSteps(laying);
    if (isKept) for (const stretch of laying.stretches) if (stretch.over === 'green') roofStretch(laying, stretch);
    furnishTurns(laying);
    drapeRock(laying);
    growOnRock(laying);
    strewBoulders(laying);
    const brink = lineAcross(context, face, -0.15);
    if (isKept) {
        raiseColonnade(context, brink, (at) => dropTo(face, 0, face.onFace(at).along) < leastDrop);
        plantTerrace(context, 4, { cypress: 1, pine: 2, agave: 2, lemon: 3 });
        plantScrub(context, 10);
    }
    const seen = middleRun(context, brink);
    if (seen) context.addSight(offTo(face, middleOfRun(seen), 2), 3, 'wondrous');
};

const cliffWith = (landsEnd: WoundEnd, label: string): Archetype => ({
    zone: 'sea',
    label,
    weight: 1,
    relief: 0,
    offshore: { deep: [-1e6, 8.5] },
    landsEnd,
    holdsOddities: false,
    build: layCliff,
});

/** A path back and forth down a high cliff over the sea, a turn, a bench and the water at the end of every leg of it. */
const windingCliff = cliffWith('winding', 'The path down the cliff');

/** A stair one body wide cut back and forth down a sheer cliff, through the rock and under the vines, with nothing past its rope. */
const carvedCliff = cliffWith('carved', 'The stair down the cliff');

export const seaWindingArchetypes = { windingCliff, carvedCliff };
