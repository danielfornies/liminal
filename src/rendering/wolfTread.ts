import { huntingWolves, type WolfLeg, wolfLegs } from '../construction/props/huntingWolf';
import { distanceBetween } from '../shared/geometry';
import { clamp, dampFactor, lerp, smoothFraction, smoothstep } from '../shared/math';
import type { WolfBreed } from '../types/chunk';
import type { Vec2, Vec3 } from '../types/geometry';
import { footAt, shareOf } from './beastPose';
import { wolfGait } from './wolfGait';

/**
 * The paws of a wolf on the ground it goes over. A paw set down stays where it came down, however the wolf turns or is
 * held up, until its turn comes to be lifted, and then swings to where its leg will need it next. Each stands on the
 * ground under itself, and `wolfGait.ts` hangs the rest of the wolf over them.
 */

/** A paw in the world: where its sole is, how high the ground is that bears it, how that slopes the way the wolf faces, nose down, and how far it is folded back. */
export type Paw = { at: Vec3; ground: number; slope: number; fold: number };

/**
 * How a paw goes: which of its strides it is in, and, while it is lifted, how far through that it was then, and where it was,
 * told from the wolf, and how high.
 */
type Tread = Paw & { stride: number; lifted?: { at: number; from: Vec2; ground: number } };

/** Its four paws, and how it goes, in metres and radians for each metre of its gait, by which it knows where to set them down. */
export type WolfTread = { paws: readonly Tread[]; onward: Vec2; turning: number };

/** Where a wolf of some `breed` is: `walked` as its pose has it (`BeastPose`). */
export type WolfPlace = { breed: WolfBreed; feet: Vec3; turn: number; size?: number; walked: number };

/** How high the ground is at a place in the world, for someone standing at the height `feet`. */
export type GroundUnder = (at: Vec2, feet: number) => number;

const treadConfig = {
    /** Metres a turn of one radian takes its paws, which it steps as it would walk them. */
    turns: 0.65,
    /** Metres a second from which it lengthens its stride, and by which it has, `longer` times; its paws are then down for this share of one, and lifted this much higher. */
    hurries: [0.9, 2.4],
    longer: 1.4,
    planted: 0.5,
    /** The share of the way it goes over a paw that still lies before it as that comes down: a leg reaches further behind it, up on its toes. */
    ahead: 0.42,
    higher: 0.05,
    /** How far over or under where it stands a paw still finds the ground, and how far it may be left behind, both in metres. */
    reach: 0.45,
    behind: 0.46,
    /** How deep its soles lie in the ground, and how far before and behind one the slope under it is taken. */
    sunk: 0.012,
    sole: 0.08,
    /** How fast the ground that bears it may rise or fall for its body, in metres a metre of its gait, so that no step jolts it. */
    steepest: 3,
    /** Metres of its gait over which it comes to know how it goes. */
    knows: 0.12,
} as const;

/** How far it is from creeping to running, from 0 to 1, at `speed` metres a second. */
const hurryAt = (speed: number, size: number): number => smoothstep(...treadConfig.hurries, speed / size);

/**
 * How many metres its gait goes on by as the wolf goes `metres` across the map at `speed` and turns by `turned` radians, over
 * ground that slopes by `tilt` radians, which is the longer way the steeper it is.
 */
export const gaitMetres = (
    metres: number,
    { turned, speed, tilt, size = 1 }: { turned: number; speed: number; tilt: number; size?: number },
): number =>
    Math.hypot(metres / Math.cos(tilt) / size, turned * treadConfig.turns) /
    lerp(1, treadConfig.longer, hurryAt(speed, size));

/** The place in the world of a point beside the wolf, as it stands and faces. */
const beside = ({ feet: [x, , z], turn, size = 1 }: WolfPlace, [aside, ahead]: Vec2): Vec2 => {
    const [sine, cosine] = [Math.sin(turn) * size, Math.cos(turn) * size];
    return [x + aside * cosine + ahead * sine, z - aside * sine + ahead * cosine];
};

/** `at` as the ground there bears a paw: never deeper or higher than a leg reaches. */
const groundAt = ({ feet, size = 1 }: WolfPlace, at: Vec2, under: GroundUnder): number => {
    const reach = treadConfig.reach * size;
    return clamp(under(at, feet[1]), feet[1] - reach, feet[1] + reach) - treadConfig.sunk * size;
};

/** How the ground at `at` slopes the way the wolf faces, nose down. */
const slopeAt = (place: WolfPlace, [x, z]: Vec2, under: GroundUnder): number => {
    const half = treadConfig.sole * (place.size ?? 1);
    const [ahead, across] = [Math.sin(place.turn) * half, Math.cos(place.turn) * half];
    const fore = groundAt(place, [x + ahead, z + across], under);
    const hind = groundAt(place, [x - ahead, z - across], under);
    return clamp(Math.atan2(hind - fore, half * 2), -0.6, 0.6);
};

/** A place in the world as told from the wolf: the inverse of {@link beside}. */
const fromWolf = ({ feet, turn, size = 1 }: WolfPlace, [x, z]: Vec2): Vec2 => {
    const [sine, cosine] = [Math.sin(turn) / size, Math.cos(turn) / size];
    const [dx, dz] = [x - feet[0], z - feet[2]];
    return [dx * cosine - dz * sine, dx * sine + dz * cosine];
};

/** Where the paw of `leg` rests, from where the wolf stands. */
const restOf = ({ breed }: WolfPlace, leg: WolfLeg): Vec2 => {
    const [aside, , ahead] = huntingWolves[breed].frame.feet[leg];
    return [aside, ahead];
};

/** The paws of a wolf that has only now come to stand there, each where its gait has it. */
export const treadBegun = (place: WolfPlace, under: GroundUnder): WolfTread => {
    const { size = 1, turn, walked } = place;
    const { stride, planted, starts } = wolfGait;
    const paws = wolfLegs.map((leg): Tread => {
        const share = shareOf(walked, stride, starts[leg]);
        const { ahead, up, fold } = footAt(share, wolfGait);
        const [aside, rest] = restOf(place, leg);
        const at = beside(place, [aside, rest + ahead]);
        const from: Vec2 = [aside, rest - (stride * planted) / 2];
        const ground = groundAt(place, at, under);
        return {
            at: [at[0], ground + up * size, at[1]],
            ground,
            slope: slopeAt(place, at, under),
            fold,
            stride: Math.floor(walked / stride - starts[leg]),
            ...(share < planted
                ? {}
                : { lifted: { at: planted, from, ground: groundAt(place, beside(place, from), under) } }),
        };
    });
    return { paws, onward: [Math.sin(turn) * size, Math.cos(turn) * size], turning: 0 };
};

/** Where the paw of `leg` comes down for the wolf to pass over it, `metres` of its gait from here. */
const landingOf = (
    leg: WolfLeg,
    place: WolfPlace,
    { onward, turning }: Pick<WolfTread, 'onward' | 'turning'>,
    metres: number,
): Vec2 => {
    const { feet, turn } = place;
    const there: Vec3 = [feet[0] + onward[0] * metres, feet[1], feet[2] + onward[1] * metres];
    return beside({ ...place, feet: there, turn: turn + clamp(turning * metres, -0.6, 0.6) }, restOf(place, leg));
};

/** The paws of the wolf once it has gone from `before` to `place` at `speed` metres a second. */
export const treadOn = (
    { paws, ...before }: WolfTread,
    from: WolfPlace,
    place: WolfPlace,
    speed: number,
    under: GroundUnder,
): WolfTread => {
    const gone = place.walked - from.walked;
    if (gone <= 0) return { paws, ...before };

    const { size = 1, feet, walked } = place;
    const known = dampFactor(1 / treadConfig.knows, gone);
    const onward: Vec2 = [
        lerp(before.onward[0], (feet[0] - from.feet[0]) / gone, known),
        lerp(before.onward[1], (feet[2] - from.feet[2]) / gone, known),
    ];
    const turning = lerp(before.turning, (place.turn - from.turn) / gone, known);
    const { stride, starts, lift, fold } = wolfGait;
    const hurry = hurryAt(speed, size);
    const planted = lerp(wolfGait.planted, treadConfig.planted, hurry);
    const bears = stride * planted * treadConfig.ahead;

    const most = treadConfig.steepest * gone * size;
    const eased = (paw: Tread, was: Tread): Tread => ({
        ...paw,
        ground: was.ground + clamp(paw.ground - was.ground, -most, most),
    });

    const stepped = wolfLegs.map((leg): Tread => {
        const paw = paws[leg];
        const strides = walked / stride - starts[leg];
        const share = shareOf(walked, stride, starts[leg]);
        /** The paw on the ground `metres` of its gait before the wolf has it right under the leg. */
        const landed = (metres: number): Tread => {
            const at = landingOf(leg, place, { onward, turning }, metres);
            const ground = groundAt(place, at, under);
            const slope = slopeAt(place, at, under);
            return { at: [at[0], ground, at[1]], ground, slope, fold: 0, stride: Math.floor(strides) };
        };
        const isNew = Math.floor(strides) > paw.stride;
        if (isNew && share < planted) return landed(bears - share * stride);
        if (!paw.lifted && share < planted) return heldBack(paw, leg, place, under);

        const lifted =
            !isNew && paw.lifted
                ? paw.lifted
                : { at: isNew ? planted : share, from: fromWolf(from, [paw.at[0], paw.at[2]]), ground: paw.ground };
        const through = clamp((share - lifted.at) / Math.max(1 - lifted.at, 1e-3), 0, 1);
        const swung = smoothFraction(through);
        const start = beside(place, lifted.from);
        const to = landed(bears);
        const at: Vec2 = [lerp(start[0], to.at[0], swung), lerp(start[1], to.at[2], swung)];
        const ground = groundAt(place, at, under);
        const arc = Math.sin(through * Math.PI);
        // From where it stood to where it comes down, and over whatever rises between them.
        const over = Math.max(ground, lerp(Math.min(lifted.ground, ground), to.ground, swung));
        return {
            at: [at[0], over + (lift + treadConfig.higher * hurry) * size * arc, at[1]],
            ground,
            slope: lerp(paw.slope, to.slope, swung),
            fold: fold * arc,
            lifted,
            stride: Math.floor(strides),
        };
    });
    return { paws: stepped.map((paw, leg) => eased(paw, paws[leg])), onward, turning };
};

/** A paw on the ground, dragged along where the wolf has left it further behind than its leg reaches. */
const heldBack = (paw: Tread, leg: WolfLeg, place: WolfPlace, under: GroundUnder): Tread => {
    const rest = beside(place, restOf(place, leg));
    const at: Vec2 = [paw.at[0], paw.at[2]];
    const most = treadConfig.behind * (place.size ?? 1);
    const left = distanceBetween(rest, at);
    if (left <= most) return paw;

    const to: Vec2 = [lerp(rest[0], at[0], most / left), lerp(rest[1], at[1], most / left)];
    const ground = groundAt(place, to, under);
    return { ...paw, at: [to[0], ground, to[1]], ground, slope: slopeAt(place, to, under) };
};
