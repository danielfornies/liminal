import { restingLegs, type WolfPiece, wolfLegs } from '../construction/props/huntingWolf';
import { clamp, lerp, smoothFraction } from '../shared/math';
import type { Vec3 } from '../types/geometry';

/**
 * How the wolf that hunts walks: heavily, one paw at a time, its shoulders rolling and its head held low. The gait goes
 * by the metres it has walked and not by the clock, so as it slows its legs slow with it, and it stops as it was, a paw
 * still in the air.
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
    bob: 0.012,
    roll: 0.03,
    blades: 0.028,
} as const;

/** How the wolf holds itself now: metres `walked`, where it looks, how open its jaws are, and how far into its leap. */
export type WolfPose = { walked: number; headYaw: number; headPitch: number; gape: number; leap: number };

/** Where a piece's joint is, from where the wolf stands, and how it is turned about it. The jaw is told from the head. */
export type PieceStance = { at: Vec3; pitch: number; yaw?: number; roll?: number };

type Point = readonly [y: number, z: number];
const distance = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Which way a bone points in the plane the wolf walks in, as a turn about the axis across it. */
const turnOf = (from: Point, to: Point): number => Math.atan2(to[1] - from[1], to[0] - from[0]);
const inPlane = ([, y, z]: Vec3): Point => [y, z];

/** Where a paw is `share` of the way through its stride: how far ahead of where it hangs, how high, and how folded. */
const pawAt = (share: number): { ahead: number; up: number; fold: number } => {
    const { stride, planted, lift, fold } = wolfGait;
    const reach = (stride * planted) / 2;
    if (share < planted) return { ahead: lerp(reach, -reach, share / planted), up: 0, fold: 0 };

    const through = (share - planted) / (1 - planted);
    const arc = Math.sin(through * Math.PI);
    return { ahead: lerp(-reach, reach, smoothFraction(through)), up: lift * arc, fold: fold * arc };
};

const shareOf = (walked: number, leg: number): number => {
    const share = (walked / wolfGait.stride - wolfGait.starts[leg]) % 1;
    return share < 0 ? share + 1 : share;
};

/** The legs whose paws came down on the way from one point of its walk to a later one. */
export const pawsFallen = (from: number, to: number): number[] =>
    wolfLegs.filter((leg) => to > from && shareOf(to, leg) < shareOf(from, leg));

/** The bones of each leg as cut: how long they are, how they point, and which way the first two bend. */
const bones = restingLegs.map(({ root, upper, lower, lift }) => {
    const [r, u, l, p] = [root, upper, lower, lift].map(inPlane);
    return {
        lengths: [distance(r, u), distance(u, l)] as const,
        shank: [p[0] - l[0], p[1] - l[1]] as const,
        turns: [turnOf(r, u), turnOf(u, l)] as const,
        bend: Math.sign((u[0] - r[0]) * (l[1] - r[1]) - (u[1] - r[1]) * (l[0] - r[0])),
        paw: p,
    };
});

/** The three bones of `leg` with its root at `root` and its paw where the stride has it. */
const legStance = (
    leg: (typeof wolfLegs)[number],
    root: Point,
    { walked, leap }: WolfPose,
): [WolfPiece, PieceStance][] => {
    const { lengths, shank, turns, bend, paw } = bones[leg];
    const isHind = leg > 1;
    const step = pawAt(shareOf(walked, leg));
    // Leaping, its forelegs reach out ahead and its hind ones push off behind.
    const up = lerp(step.up, isHind ? 0 : 0.5, leap);
    const ahead = lerp(step.ahead, isHind ? -0.2 : 0.38, leap);
    const fold = lerp(step.fold, isHind ? 0.3 : -0.9, leap);
    const [cosine, sine] = [Math.cos(fold), Math.sin(fold)];
    const folded: Point = [shank[0] * cosine - shank[1] * sine, shank[0] * sine + shank[1] * cosine];
    const knee: Point = [paw[0] + up - folded[0], paw[1] + ahead - folded[1]];

    const [long, short] = lengths;
    const straight = distance(root, knee);
    const reach = clamp(straight, Math.abs(long - short) + 1e-3, long + short - 1e-3);
    const towards = turnOf(root, knee);
    // The first bone opens from the straight line between the joints by the angle the three lengths make.
    const opening = Math.acos(clamp((long * long + reach * reach - short * short) / (2 * long * reach), -1, 1));
    const first = towards - bend * opening;
    const elbow: Point = [root[0] + Math.cos(first) * long, root[1] + Math.sin(first) * long];
    const end: Point = [root[0] + Math.cos(towards) * reach, root[1] + Math.sin(towards) * reach];
    const { root: hip, upper, lower } = restingLegs[leg];
    return [
        [`upper:${leg}`, { at: [hip[0], ...root], pitch: first - turns[0] }],
        [`lower:${leg}`, { at: [upper[0], ...elbow], pitch: turnOf(elbow, end) - turns[1] }],
        [`shank:${leg}`, { at: [lower[0], ...end], pitch: fold }],
    ];
};

/** How every piece of the wolf stands in `pose`, from the ground under it, facing +z. */
export const wolfStance = (pose: WolfPose, head: Vec3, jaw: Vec3): Map<WolfPiece, PieceStance> => {
    const { stride, crouch, bob, roll, blades } = wolfGait;
    const { walked, leap } = pose;
    const turn = (walked / stride) * Math.PI * 2;
    const sinks = -crouch + bob * Math.sin(turn * 2) + 0.22 * leap;
    // About its hips: a leap throws its front up.
    const pitch = -0.42 * leap;
    const [cosine, sine] = [Math.cos(pitch), Math.sin(pitch)];
    const pivot: Point = [0.7, -0.5];
    const onBody = ([x, y, z]: Vec3, from: Point = pivot): Vec3 => {
        const [up, ahead] = [y - from[0], z - from[1]];
        return [x, from[0] + up * cosine - ahead * sine + sinks, from[1] + up * sine + ahead * cosine];
    };
    const body: PieceStance = { at: onBody([0, 0, 0]), pitch, roll: roll * Math.sin(turn) * (1 - leap) };
    const blade = (side: 0 | 1): PieceStance => {
        // A shoulder blade stands highest as its leg bears the weight, and slides back down as the paw is lifted.
        const { ahead } = pawAt(shareOf(walked, side));
        const rise = blades * Math.cos((ahead / (stride * wolfGait.planted)) * Math.PI * 2);
        return { ...body, at: [body.at[0], body.at[1] + rise, body.at[2] - ahead * 0.12] };
    };
    const steady = onBody(head);
    return new Map<WolfPiece, PieceStance>([
        ['body', body],
        ['blade:0', blade(0)],
        ['blade:1', blade(1)],
        // Its head hardly moves as it walks: it is watching.
        [
            'head',
            {
                at: [steady[0], steady[1] - bob * 0.7 * Math.sin(turn * 2), steady[2]],
                pitch: pose.headPitch,
                yaw: pose.headYaw,
            },
        ],
        ['jaw', { at: jaw, pitch: pose.gape }],
        ...wolfLegs.flatMap((leg) => legStance(leg, inPlane(onBody(restingLegs[leg].root)), pose)),
    ]);
};
