import { huntingWolves, type WolfLeg, type WolfPiece, wolfLegs } from '../construction/props/huntingWolf';
import { wolfBuilds } from '../construction/props/wolfBuilds';
import { distanceBetween, headingTo, polar } from '../shared/geometry';
import { clamp, lerp, smoothstep } from '../shared/math';
import type { WolfBreed } from '../types/chunk';
import type { Vec3 } from '../types/geometry';
import { type BeastPose, footAt, shareOf } from './beastPose';
import type { Paw } from './wolfTread';

/**
 * How the wolf that hunts walks: heavily, one paw at a time, its shoulders rolling and its head held low. The gait goes
 * by the metres it has walked and not by the clock, so as it slows its legs slow with it, and it stops as it was, a paw
 * still in the air. Out in the world its paws are set down on the ground itself (`wolfTread.ts`), and its body hangs over
 * them as they stand.
 */
export const wolfGait = {
    /** Metres from one fall of a paw to its next, and the share of that it stays on the ground. */
    stride: 0.78,
    planted: 0.68,
    /** When each leg sets out, as shares of a stride, in the order of its feet: a hind paw, then the fore one of its side. */
    starts: [0.25, 0.75, 0, 0.5],
    /** How high a paw is lifted, and how far its last bone folds back under it, in radians. */
    lift: 0.12,
    fold: 0.75,
    /** How much lower it carries itself than it is cut, how its body rises and rolls, and how its shoulder blades do. */
    crouch: 0.065,
    /** Down on its belly, where it carries itself lower as its breed `sinks`: how far its head sinks under its shoulders and reaches out. */
    crawl: { head: [-0.1, 0.05] },
    bob: 0.012,
    roll: 0.03,
    blades: 0.028,
    /** The share of a slope under it from side to side that it leans over with. */
    leans: 0.7,
    /** How far a paw rolls onto its toes, or back onto its heel, for its leg to reach, in radians, and where that end of it is. */
    rolls: { toes: { most: 0.8, end: 0.06 }, heel: { most: -0.6, end: -0.04 } },
    /** Gathered to spring: how far its haunches sink, how far it draws back over them, how far its front dips, and where its head goes. */
    gathers: { sinks: 0.13, back: 0.13, dips: 0.02, head: [0.2, 0.06] },
    /** Springing: how far its front is thrown up, how far it rises, and how much further up it is thrown on its way, at someone as tall as they come. */
    springs: { rears: 0.42, rises: 0.22, bucks: 0.2 },
    /** Where its fore paws reach as it springs, the higher the further it is thrown up, and its hind ones are left, from where they rest, and how those are folded. */
    throws: { fore: { up: [0.24, 0.7], ahead: 0.5, fold: -1.1 }, hind: { up: [0, 0], ahead: -0.24, fold: 0.5 } },
    /** Over which shares of its spring its fore paws leave the ground, and then its hind ones, which it pushes off with. */
    lets: { fore: [0, 0.3], hind: [0.3, 0.8] },
} as const;

/**
 * Where a piece's joint is, from where the wolf stands, and how it is turned about it. A leg swings out from its hip by
 * `splay` after that. The jaw is told from the head.
 */
export type PieceStance = { at: Vec3; pitch: number; yaw?: number; roll?: number; splay?: number };

type Point = readonly [y: number, z: number];
const distance = (a: Point, b: Point): number => distanceBetween(b, a);
/** Which way a bone points in the plane the wolf walks in, as a turn about the axis across it. */
const turnOf = (from: Point, to: Point): number => headingTo(from, to);
const inPlane = ([, y, z]: Vec3): Point => [y, z];

/** The bones of each leg of a wolf as cut: how long they are, how they point, and which way the first two bend. */
const bonesOf = (breed: WolfBreed) =>
    huntingWolves[breed].legs.map(({ root, upper, lower, lift }) => {
        const [r, u, l, p] = [root, upper, lower, lift].map(inPlane);
        return {
            lengths: [distance(r, u), distance(u, l)] as const,
            shank: [p[0] - l[0], p[1] - l[1]] as const,
            turns: [turnOf(r, u), turnOf(u, l)] as const,
            bend: Math.sign((u[0] - r[0]) * (l[1] - r[1]) - (u[1] - r[1]) * (l[0] - r[0])),
            paw: p,
        };
    });

/** A wolf of one breed for its gait to move: how it is cut, its bones, and its hips, which its body turns about. */
type Mover = { cut: (typeof huntingWolves)[WolfBreed]; bones: ReturnType<typeof bonesOf>; pivot: Point; sinks: number };

const moverOf = (breed: WolfBreed): Mover => {
    const cut = huntingWolves[breed];
    return { cut, bones: bonesOf(breed), pivot: inPlane(cut.frame.hips), sinks: wolfBuilds[breed].sinks };
};

const movers: Record<WolfBreed, Mover> = {
    watchful: moverOf('watchful'),
    old: moverOf('old'),
    starved: moverOf('starved'),
};

/** The lowest a leg may leave its body hanging, as a share of how far it stretches, so that it never locks straight. */
const stretched = 0.985;

/** Where the last bone of a leg is wanted: its paw's joint, how far that is to one side of where the leg hangs, and how it is folded. */
type Footing = { paw: Point; aside: number; fold: number };

/** Where `leg`, hanging from `root`, is wanted: as its gait has it over level ground, or over its `paw` on the ground, and thrown out as the wolf leaps. */
const footingOf = (
    { cut, bones }: Mover,
    leg: WolfLeg,
    root: Vec3,
    { walked, leap, rear }: BeastPose,
    paw?: Paw,
): Footing => {
    const { paw: rest } = bones[leg];
    const isHind = leg > 1;
    // Leaping, its forelegs reach out ahead and its hind ones push off behind.
    const { up: ups, ahead, fold: folded } = wolfGait.throws[isHind ? 'hind' : 'fore'];
    const up = lerp(ups[0], ups[1], rear);
    if (!paw) {
        const step = footAt(shareOf(walked, wolfGait.stride, wolfGait.starts[leg]), wolfGait);
        return {
            paw: [rest[0] + lerp(step.up, up, leap), rest[1] + lerp(step.ahead, ahead, leap)],
            aside: 0,
            fold: lerp(step.fold, folded, leap),
        };
    }
    const gone = letGo(leg, leap);
    return {
        paw: [lerp(paw.at[1], up, gone) + rest[0], lerp(paw.at[2], rest[1] + ahead, gone)],
        aside: (paw.at[0] - cut.frame.feet[leg][0] - (root[0] - cut.legs[leg].root[0])) * (1 - gone),
        fold: lerp(paw.fold + paw.slope, folded, gone),
    };
};

/** How far a leg has left the ground, `leap` through its spring. */
const letGo = (leg: WolfLeg, leap: number): number => {
    const [from, to] = wolfGait.lets[leg > 1 ? 'hind' : 'fore'];
    return smoothstep(from, to, leap);
};

/** Where the last bone of `leg` begins, for its paw to stand as `footing` has it. */
const kneeOver = ({ bones }: Mover, leg: WolfLeg, { paw, fold }: Footing): Point => {
    const { shank } = bones[leg];
    const [cosine, sine] = [Math.cos(fold), Math.sin(fold)];
    return [paw[0] - (shank[0] * cosine - shank[1] * sine), paw[1] - (shank[0] * sine + shank[1] * cosine)];
};

/**
 * How far `leg` swings out from its hip at `root` to stand on its paw, and that paw as it lies in the plane the leg then bends
 * in, where it is that much further down.
 */
const swungOut = (
    { bones }: Mover,
    leg: WolfLeg,
    root: Point,
    { paw, aside, fold }: Footing,
): Footing & { splay: number } => {
    const high = bones[leg].paw[0];
    const down = Math.max(root[0] - (paw[0] - high), 0.05);
    return { paw: [root[0] - Math.hypot(aside, down) + high, paw[1]], aside: 0, fold, splay: Math.atan2(aside, down) };
};

/** How much further from the root of `leg` its last bone begins than the leg stretches, with its paw where `footing` has it; below 0 where it reaches. */
const wanting = (wolf: Mover, leg: WolfLeg, root: Point, footing: Footing): number => {
    const [long, short] = wolf.bones[leg].lengths;
    return distance(root, kneeOver(wolf, leg, swungOut(wolf, leg, root, footing))) - (long + short) * stretched;
};

/**
 * `footing` with the paw rolled up onto its toes where the leg trails too far behind to reach it flat, or back onto its heel
 * where it is that far ahead: as far as it takes, or as far as a paw rolls. The end it rolls onto stays on the ground.
 */
const rolled = (wolf: Mover, leg: WolfLeg, root: Point, footing: Footing): Footing => {
    if (wanting(wolf, leg, root, footing) <= 0) return footing;

    const { toes, heel } = wolfGait.rolls;
    const { most, end } = footing.paw[1] < root[1] ? toes : heel;
    const by = (roll: number): Footing => ({
        ...footing,
        paw: [footing.paw[0] + Math.abs(end * Math.sin(roll)), footing.paw[1] + end * (1 - Math.cos(roll))],
        fold: footing.fold + roll,
    });
    let [low, high] = [0, 1];
    for (let look = 0; look < 6; look++) {
        const middle = (low + high) / 2;
        if (wanting(wolf, leg, root, by(most * middle)) > 0) low = middle;
        else high = middle;
    }
    return by(most * high);
};

/** The three bones of `leg` with its root at `root` and its paw where `footing` has it. */
const legStance = (wolf: Mover, leg: WolfLeg, hip: Vec3, footing: Footing): [WolfPiece, PieceStance][] => {
    const root = inPlane(hip);
    const { lengths, turns, bend } = wolf.bones[leg];
    const { fold } = footing;
    const { splay, ...within } = swungOut(wolf, leg, root, footing);
    const knee = kneeOver(wolf, leg, within);

    const [long, short] = lengths;
    const straight = distance(root, knee);
    const reach = clamp(straight, Math.abs(long - short) + 1e-3, long + short - 1e-3);
    const towards = turnOf(root, knee);
    // The first bone opens from the straight line between the joints by the angle the three lengths make.
    const opening = Math.acos(clamp((long * long + reach * reach - short * short) / (2 * long * reach), -1, 1));
    const first = towards - bend * opening;
    const elbow: Point = polar([root[0], root[1]], first, long);
    const end: Point = polar([root[0], root[1]], towards, reach);
    const { root: cut, upper, lower } = wolf.cut.legs[leg];
    /** `x` as cut, swung out about the hip. */
    const swung = (x: number, [y, z]: Point): Vec3 => {
        const [out, up] = [x - cut[0], y - root[0]];
        const [cosine, sine] = [Math.cos(splay), Math.sin(splay)];
        return [hip[0] + out * cosine - up * sine, root[0] + out * sine + up * cosine, z];
    };
    return [
        [`upper:${leg}`, { at: swung(cut[0], root), pitch: first - turns[0], splay }],
        [`lower:${leg}`, { at: swung(upper[0], elbow), pitch: turnOf(elbow, end) - turns[1], splay }],
        [`shank:${leg}`, { at: swung(lower[0], end), pitch: fold, splay }],
    ];
};

/** How far the ground under its `paws` lifts its hips, how far it tips it, nose down, and how far over to one side. */
const borneBy = ({ cut, pivot }: Mover, paws: readonly Paw[]): { lifts: number; tips: number; leans: number } => {
    const [fore, hind] = [0, 2].map((leg) => (paws[leg].ground + paws[leg + 1].ground) / 2);
    const { feet } = cut.frame;
    const [foreAt, hindAt] = [feet[0][2], feet[2][2]];
    const slope = clamp((fore - hind) / (foreAt - hindAt), -0.8, 0.8);
    const across = (paws[0].ground + paws[2].ground - paws[1].ground - paws[3].ground) / 2;
    const wide = feet[0][0] - feet[1][0];
    const leans = wolfGait.leans * Math.atan(clamp(across / wide, -0.8, 0.8));
    return { lifts: hind + slope * (pivot[1] - hindAt), tips: -Math.atan(slope), leans };
};

/** How much lower it must hang for every leg to reach its paw, with its roots where `rootOf` has them. */
const letDown = (wolf: Mover, footings: readonly Footing[], rootOf: (leg: WolfLeg) => Point, leap: number): number =>
    Math.max(
        0,
        ...wolfLegs.map((leg) => {
            const root = rootOf(leg);
            const knee = kneeOver(wolf, leg, swungOut(wolf, leg, root, footings[leg]));
            const [long, short] = wolf.bones[leg].lengths;
            const across = root[1] - knee[1];
            const high = Math.sqrt(Math.max(0, ((long + short) * stretched) ** 2 - across ** 2));
            return (root[0] - knee[0] - high) * (1 - Math.max(leap, letGo(leg, leap)));
        }),
    );

/**
 * How it carries its body in `pose`, over its `paws` where they are given: how far that is tipped, nose down, and rolled, and
 * where a point of it as cut then is, with its hips let down by `lower`.
 */
const carriageOf = (wolf: Mover, pose: BeastPose, paws?: readonly Paw[]) => {
    const { pivot, sinks } = wolf;
    const { stride, crouch, bob, roll, gathers, springs } = wolfGait;
    const { walked, leap, low, coil, rear } = pose;
    const turn = (walked / stride) * Math.PI * 2;
    const { lifts, tips, leans } = paws ? borneBy(wolf, paws) : { lifts: 0, tips: 0, leans: 0 };
    const rolls = (roll * Math.sin(turn) + leans) * (1 - leap);
    const held = lifts * (1 - leap) - crouch - sinks * low + bob * Math.sin(turn * 2);
    const rises = held - gathers.sinks * coil * (1 - low) + springs.rises * leap * rear;
    // About its hips: a leap throws its front up, the further on its way.
    const thrown = (springs.rears * leap + springs.bucks * Math.sin(Math.PI * leap)) * rear;
    const pitch = tips * (1 - leap) + gathers.dips * coil - thrown;
    const [cosine, sine] = [Math.cos(pitch), Math.sin(pitch)];
    const [cosineAcross, sineAcross] = [Math.cos(rolls), Math.sin(rolls)];
    const place = ([x, y, z]: Vec3, lower = 0): Vec3 => {
        const [over, ahead] = [y - pivot[0], z - pivot[1]];
        const up = x * sineAcross + over * cosineAcross;
        return [
            x * cosineAcross - over * sineAcross,
            pivot[0] + up * cosine - ahead * sine + rises - lower,
            pivot[1] + up * sine + ahead * cosine - gathers.back * coil,
        ];
    };
    return { pitch, roll: rolls, place };
};

/** Where the joint of its head is on a body carried so: that hardly moves as it walks, for it is watching. */
const headOn = ({ walked, low, coil }: BeastPose, [x, y, z]: Vec3): Vec3 => {
    const { stride, bob, crawl, gathers } = wolfGait;
    const steadied = bob * 0.7 * Math.sin((walked / stride) * Math.PI * 4);
    return [
        x,
        y + crawl.head[0] * low + gathers.head[0] * coil - steadied,
        z + crawl.head[1] * low + gathers.head[1] * coil,
    ];
};

/** Where the joint of the head of a wolf of `breed` is in `pose` over level ground, from where it stands and facing +z. */
export const huntingWolfHead = (pose: BeastPose, breed: WolfBreed): Vec3 =>
    headOn(pose, carriageOf(movers[breed], pose).place(huntingWolves[breed].joints.head));

/**
 * How every piece of a wolf of `breed` stands in `pose`, from the ground under it, facing +z: over level ground, or over its `paws`
 * where they are given, told from where it stands as everything here is.
 */
export const wolfStance = (pose: BeastPose, breed: WolfBreed, paws?: readonly Paw[]): Map<WolfPiece, PieceStance> => {
    const wolf = movers[breed];
    const { joints, legs } = wolf.cut;
    const { stride, blades } = wolfGait;
    const { walked, leap } = pose;
    const { pitch, roll, place } = carriageOf(wolf, pose, paws);
    const rootOf = (leg: WolfLeg): Vec3 => place(legs[leg].root);
    const footings = wolfLegs.map((leg) => {
        const footing = footingOf(wolf, leg, rootOf(leg), pose, paws?.[leg]);
        return paws ? rolled(wolf, leg, inPlane(rootOf(leg)), footing) : footing;
    });
    const lower = paws ? letDown(wolf, footings, (leg) => inPlane(rootOf(leg)), leap) : 0;
    const onBody = (point: Vec3): Vec3 => place(point, lower);
    const body: PieceStance = { at: onBody([0, 0, 0]), pitch, roll };
    const blade = (side: 0 | 1): PieceStance => {
        // A shoulder blade stands highest as its leg bears the weight, and slides back down as the paw is lifted.
        const { ahead } = footAt(shareOf(walked, wolfGait.stride, wolfGait.starts[side]), wolfGait);
        const rise = blades * Math.cos((ahead / (stride * wolfGait.planted)) * Math.PI * 2);
        return { ...body, at: [body.at[0], body.at[1] + rise, body.at[2] - ahead * 0.12] };
    };
    return new Map<WolfPiece, PieceStance>([
        ['body', body],
        ['stake', body],
        ['blade:0', blade(0)],
        ['blade:1', blade(1)],
        ['head', { at: headOn(pose, onBody(joints.head)), pitch: pose.headPitch, yaw: pose.headYaw }],
        ['jaw', { at: joints.jaw, pitch: pose.gape }],
        ...wolfLegs.flatMap((leg) => legStance(wolf, leg, onBody(legs[leg].root), footings[leg])),
    ]);
};
