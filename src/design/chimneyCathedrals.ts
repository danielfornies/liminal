import { polarOffset } from '../shared/geometry';
import { lerp } from '../shared/math';
import { hash, SeededRandom } from '../shared/random';
import type { Vec2, Vec3 } from '../types/geometry';
import type { PipeRank, RoofChimney, RoofStorey } from './roofChimneys';

/**
 * The cathedrals of chimneys that stand over the works on every side, as big as mountains and far past anything that is
 * built. Each is laid out as a great Gothic church is, and is a pipe organ all over: its aisles climb in tiers to a nave,
 * along every tier stand ranks of pipes between chimneys taller than they are, a furnace burns behind its great windows, and
 * the spire over its crossing is a sheaf of chimneys whose lips nobody sees for the clouds.
 */

/** A pipe flying up from the shoulder of a chimney to the wall of the next tier, by its ends. */
export type FlyingPipe = { from: Vec3; to: Vec3 };

/** A tall pointed window with fire behind it: the middle of its sill, its width and height, and which way it looks, in radians. */
export type FurnaceWindow = { at: Vec3; size: Vec2; facing: number };

export type Cathedral = {
    storeys: readonly RoofStorey[];
    chimneys: readonly RoofChimney[];
    ranks: readonly PipeRank[];
    pipes: readonly FlyingPipe[];
    windows: readonly FurnaceWindow[];
};

const chimneyCathedralConfig = {
    /**
     * The two ranks round a dream, the far ones in the gaps of the near: how many there are, how far off, how far from its
     * crossing the nave runs, and how high the tower over the crossing stands, in metres.
     */
    ranks: [
        { count: 5, away: [245, 315], reach: [92, 118], tower: [150, 205] },
        { count: 7, away: [410, 490], reach: [130, 175], tower: [290, 400] },
    ],
    /** How far the axis of a near one may be turned from lying square across the view, in radians. */
    turned: 0.95,
} as const;

/**
 * How one is laid out. Lengths over the ground are shares of how far its nave runs, and heights shares of its tower's.
 */
const plan = {
    bays: 7,
    /** The nave and what lies along either side of it: how far out from the axis each goes, and how high its roof is. */
    tiers: [
        { out: 0.17, roof: 0.52 },
        { out: 0.35, roof: 0.34 },
        { out: 0.53, roof: 0.2 },
        { out: 0.72, roof: 0.1 },
    ],
    /** How much lower the roofs are at the ends than by the crossing, so that the whole of it climbs. */
    falls: 0.3,
    /** How far over its own roof the chimneys along the edge of a tier rise, those of the nave first. */
    pinnacles: [0.15, 0.25, 0.23, 0.17],
    crossing: { half: 0.2, roof: 1, spire: 0.75 },
    front: { along: 0.9, aside: 0.25, half: 0.135, roof: 0.72, spire: 0.42 },
    /** The great windows in every face of the tower over the crossing, and the one of the front: how high the sill is, how tall and wide they are. */
    lantern: { sill: 0.545, tall: 0.175, wide: 0.27 },
    rose: { sill: 0.17, tall: 0.31 },
    transept: { half: 0.12, out: 0.8, roof: 0.44, spire: 0.34 },
    /** How tall the ranks along the tiers are, beside the chimneys they stand between, and those of the great organ at either end of the transept. */
    ranks: { ofPinnacle: 0.8, great: { foot: 0.16, tall: 0.42 } },
    /** The radius of the foot of a pinnacle, and of the middle chimney of a spire. */
    radius: { pinnacle: 0.021, spire: 0.042 },
} as const;

/** One as it goes up: how far its nave runs and how high its tower stands, and what stands of it so far. */
type Work = {
    random: SeededRandom;
    reach: number;
    tower: number;
    storeys: RoofStorey[];
    chimneys: RoofChimney[];
    ranks: PipeRank[];
    pipes: FlyingPipe[];
    windows: FurnaceWindow[];
};

/** How far the nave runs from the crossing before the front, how long a bay of it is, and how far out the wall behind a tier stands. */
const nave = plan.front.along - plan.front.half;
const bay = (nave * 2) / plan.bays;
const wallBehind = (tier: number): number => (tier ? plan.tiers[tier - 1].out : 0);

/** How high the roof of a tier is so far along the nave. */
const roofAt = ({ tower }: Work, tier: number, along: number): number =>
    tower * plan.tiers[tier].roof * (1 - plan.falls * Math.abs(along / nave) ** 1.3);

const addChimney = ({ chimneys }: Work, chimney: RoofChimney): void => void chimneys.push(chimney);

/** A tower in stages, each drawn in from the one below with a pinnacle on every corner it leaves, and a sheaf of chimneys out of its head. */
const raiseTower = (
    work: Work,
    at: Vec2,
    { half, from, roof, spire }: { half: number; from: number; roof: number; spire: number },
): void => {
    const { random, reach, tower, storeys } = work;
    const stages = 4;
    const heightAt = (stage: number): number => tower * lerp(from, roof, (stage / stages) ** 0.62);
    const halfAt = (stage: number): number => reach * half * (1 - 0.15 * stage);
    for (let stage = 0; stage < stages; stage++) {
        const [wide, low, high] = [halfAt(stage), heightAt(stage), heightAt(stage + 1)];
        storeys.push({ at, size: [wide * 2, wide * 2], from: stage ? low : 0, to: high, turns: stage });
        const corner = wide - reach * plan.radius.pinnacle * 0.8;
        for (const x of [-corner, corner])
            for (const z of [-corner, corner])
                addChimney(work, {
                    at: [at[0] + x, at[1] + z],
                    radius: reach * plan.radius.pinnacle * (1.15 - stage * 0.12),
                    foot: high - tower * 0.02,
                    top: high + tower * spire * random.range(0.3, 0.36),
                });
    }
    // One in the middle, a ring close round it and another round that, each lower: the outline of a spire.
    const [thick, foot] = [reach * plan.radius.spire * (half / plan.crossing.half) ** 0.6, heightAt(stages)];
    // The small ones over the transept are cold.
    const smokes = half > plan.transept.half && random.chance(0.7) ? random.integer(0, 5) : -1;
    for (const { count, away, radius, share } of [
        { count: 1, away: 0, radius: 1, share: 1 },
        { count: 6, away: 1.55, radius: 0.62, share: 0.7 },
        { count: 8, away: 2.5, radius: 0.46, share: 0.42 },
    ])
        for (let index = 0; index < count; index++) {
            const angle = ((index + (count === 8 ? 0.5 : 0)) / count) * Math.PI * 2;
            addChimney(work, {
                at: [at[0] + Math.cos(angle) * away * thick, at[1] + Math.sin(angle) * away * thick],
                radius: thick * radius,
                foot: foot - tower * 0.03,
                top: foot + tower * spire * share * (count === 1 ? 1 : random.range(0.94, 1.06)),
                ...(count === 6 && index === smokes ? { pours: 'smoke' } : {}),
            });
        }
};

/** The nave and its aisles, bay by bay, a rank of pipes along the edge of every roof. */
const layTiers = (work: Work): void => {
    const { random, reach, tower, storeys, ranks } = work;
    const { bays, tiers, pinnacles, radius } = plan;
    for (let index = 0; index < bays; index++) {
        const along = -nave + (index + 0.5) * bay;
        for (const [tier, { out }] of tiers.entries())
            for (const side of tier ? [-1, 1] : [0]) {
                const deep = side ? out - wallBehind(tier) : out * 2;
                storeys.push({
                    at: [along * reach, side * (wallBehind(tier) + deep / 2) * reach],
                    size: [bay * reach * 1.02, deep * reach],
                    from: 0,
                    to: roofAt(work, tier, along) * random.range(0.97, 1.03),
                    turns: 0,
                });
                for (const face of side ? [side] : [-1, 1])
                    ranks.push({
                        at: [along * reach, face * (out - radius.pinnacle * 0.7) * reach],
                        foot: roofAt(work, tier, along) * 0.9,
                        wide: (bay - radius.pinnacle * 2) * reach,
                        tall: roofAt(work, tier, along) * 0.1 + tower * pinnacles[tier] * plan.ranks.ofPinnacle,
                        facing: face > 0 ? 0 : Math.PI,
                    });
            }
    }
};

/** A chimney at every bay along the edge of every tier, and a pipe from its shoulder to the wall behind it. */
const setPinnacles = (work: Work): void => {
    const { random, reach, tower, pipes } = work;
    const { bays, tiers, pinnacles, radius } = plan;
    for (let pier = 0; pier <= bays; pier++) {
        const along = -nave + pier * bay;
        for (const [tier, { out }] of tiers.entries())
            for (const side of [-1, 1]) {
                const roof = roofAt(work, tier, along);
                const across = side * (out - radius.pinnacle * 0.7) * reach;
                const rises = tower * pinnacles[tier] * random.range(0.86, 1.1);
                addChimney(work, {
                    at: [along * reach, across],
                    radius: reach * radius.pinnacle * random.range(0.9, 1.15),
                    foot: roof * 0.9,
                    top: roof + rises,
                    ...(tier === 1 && random.chance(0.12) ? { pours: 'smoke' } : {}),
                });
                if (!tier) continue;

                const next = roofAt(work, tier - 1, along) * 0.96;
                pipes.push({
                    from: [along * reach, roof + Math.min(rises * 0.6, (next - roof) * 0.4), across],
                    to: [along * reach, next, side * wallBehind(tier) * reach],
                });
            }
    }
};

/** The two towers of the front, and the transept with a great organ before either end of it. */
const raiseFrontAndTransept = (work: Work): void => {
    const { random, reach, tower, storeys, ranks } = work;
    const { tiers, front, transept } = plan;
    // Now and then only one of the towers of the front was ever finished.
    const unfinished = random.chance(0.35) ? random.pick([-1, 1]) : 0;
    for (const side of [-1, 1]) {
        const { along, aside, half, roof, spire } = front;
        const share = side === unfinished ? 0.72 : 1;
        raiseTower(work, [along * reach, side * aside * reach], {
            half,
            from: tiers[1].roof,
            roof: roof * share,
            spire: spire * share,
        });
        const deep = transept.out - tiers[0].out;
        storeys.push({
            at: [0, side * (tiers[0].out + deep / 2) * reach],
            size: [transept.half * 2 * reach, deep * reach],
            from: 0,
            to: tower * transept.roof,
            turns: 0,
        });
        raiseTower(work, [0, side * transept.out * reach], {
            half: transept.half * 0.8,
            from: tiers[2].roof,
            roof: transept.roof * 1.12,
            spire: transept.spire,
        });
        const { foot, tall } = plan.ranks.great;
        ranks.push({
            at: [0, side * (transept.out + transept.half * 0.9) * reach],
            foot: tower * foot,
            wide: transept.half * 2.4 * reach,
            tall: tower * tall,
            facing: side > 0 ? 0 : Math.PI,
        });
    }
};

/** The far end: a round of stacks as thick as houses, lower the further out they stand. */
const roundFarEnd = (work: Work): void => {
    const { random, reach } = work;
    for (const [tier, { out }] of plan.tiers.entries())
        for (let index = 0; index <= tier + 2; index++) {
            const angle = Math.PI / 2 + (index / (tier + 2)) * Math.PI;
            const roof = roofAt(work, tier, nave);
            addChimney(work, {
                at: [(-nave + Math.cos(angle) * out) * reach, Math.sin(angle) * out * reach * 0.9],
                radius: reach * 0.075,
                foot: 0,
                top: roof * random.range(1.05, 1.3),
            });
        }
};

/** The fire of the whole place burns behind the lantern over the crossing, and behind the one great window of the front. */
const lightWindows = ({ reach, tower, storeys, windows }: Work): void => {
    const { crossing, front, lantern, rose } = plan;
    for (let face = 0; face < 4; face++) {
        const facing = (face * Math.PI) / 2;
        const out = (crossing.half + 0.012) * reach;
        windows.push({
            at: [Math.sin(facing) * out, tower * lantern.sill, Math.cos(facing) * out],
            size: [lantern.wide * reach, lantern.tall * tower],
            facing,
        });
    }
    const between = (front.aside - front.half) * 2;
    const [thick, head] = [front.half * 1.15, rose.sill + rose.tall + 0.04];
    storeys.push({
        at: [front.along * reach, 0],
        size: [thick * reach, between * reach],
        from: 0,
        to: tower * head,
        turns: 0,
    });
    windows.push({
        at: [(front.along + thick / 2 + 0.012) * reach, tower * rose.sill, 0],
        size: [between * reach * 0.8, tower * rose.tall],
        facing: Math.PI / 2,
    });
};

/** One of them, its crossing at the middle and its nave along x. */
const cathedralOf = (random: SeededRandom, reach: number, tower: number): Cathedral => {
    const work: Work = { random, reach, tower, storeys: [], chimneys: [], ranks: [], pipes: [], windows: [] };
    const { half, roof, spire } = plan.crossing;
    layTiers(work);
    setPinnacles(work);
    raiseTower(work, [0, 0], { half, from: plan.tiers[0].roof, roof, spire });
    raiseFrontAndTransept(work);
    roundFarEnd(work);
    lightWindows(work);
    // One chimney burns: a pinnacle by the crossing, under the clouds.
    const lit = random.pick(work.chimneys.filter(({ at, top, pours }) => !pours && isFlare(at, top, reach, tower)));
    const chimneys = work.chimneys.map((chimney) => (chimney === lit ? { ...lit, pours: 'fire' as const } : chimney));
    const { storeys, ranks, pipes, windows } = work;
    return { storeys, chimneys, ranks, pipes, windows };
};

/** Whether a chimney may burn: high up and near the middle, but not so high that the clouds hide it. */
const isFlare = ([along]: Vec2, top: number, reach: number, tower: number): boolean =>
    Math.abs(along) < reach * 0.7 && top > tower * 0.55 && top < tower * 0.8;

/** Where one stands from the eye, and how far its nave is turned from lying along x. */
export type StandingCathedral = { middle: Vec2; turned: number; cathedral: Cathedral };

/** All those round the works of a dream. */
export const chimneyCathedrals = (seed: number): StandingCathedral[] => {
    const random = new SeededRandom(hash(seed, 'chimney cathedrals'));
    return chimneyCathedralConfig.ranks.flatMap(({ count, away, reach, tower }) => {
        const first = random.range(0, Math.PI * 2);
        return Array.from({ length: count }, (_, index) => {
            const bearing = first + ((index + random.range(-0.25, 0.25)) / count) * Math.PI * 2;
            const distance = random.range(away[0], away[1]);
            const middle = polarOffset(bearing, distance);
            // Square across the view is a quarter turn from the way it lies; its front is as often at one end as the other.
            const { turned } = chimneyCathedralConfig;
            const across = -bearing + (random.chance(0.5) ? 0.5 : -0.5) * Math.PI + random.range(-turned, turned);
            const cathedral = cathedralOf(random, random.range(reach[0], reach[1]), random.range(tower[0], tower[1]));
            return { middle, turned: across, cathedral };
        });
    });
};
