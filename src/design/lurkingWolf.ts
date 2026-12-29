import { clamp, smoothstep } from '../shared/math';
import type { Lair } from '../types/chunk';
import type { Vec3 } from '../types/geometry';

/**
 * The wolf in the tunnel. The swamp ends in a bank with one low hole through it (`archetypes/wolfTunnel.ts`), and in there,
 * in a dark nothing shows in, a wolf lies waiting. Whoever looks in from outside sees two eyes open. They look back for a
 * moment, and it comes for them on its belly. Nothing stops it and nobody outruns it. All goes dark, and they come round
 * on the ground before the hole with the wolf lying dead beside them. Then the tunnel is the way on, and empty. Once in a
 * world. Played out by `world/LurkingWolf.ts`.
 */
export const lurkingConfig = {
    /** What it is cut from: the blackest there is. */
    stone: 'basalt',
    /**
     * Who looks in: from no further off than `within` metres, no more than `aside` radians off its eyes, and with nothing
     * of the bank before them. Whoever is `near` it wakes it however they came.
     */
    looksIn: { within: 7, aside: 0.55, near: 2.6 },
    /** How far its eyes lie before its middle and over the ground, in metres. */
    eyes: { ahead: 0.75, up: 0.4 },
    /** Seconds its eyes take to open, and how long it then only looks. */
    wakes: { opens: 0.9, looks: 1.5 },
    /**
     * How fast it comes, in metres a second, on its belly under the bank and on its feet outside, faster than anyone runs;
     * how fast it gathers speed, a second; and how many metres out of the mouth it stands up, in how many seconds.
     */
    comes: { crawling: 1.75, running: 3.7, gathers: 2.6, rises: { from: 0.7, seconds: 0.6 } },
    /** It leaps from this near, in metres. */
    reach: 2,
    /** It goes back into its hole, unseen, once they are `lost` metres from it, or it has got no nearer for `patience` seconds. */
    lost: 19,
    patience: 5,
    /** Its body as it goes. */
    body: { radius: 0.3, height: 0.7 },
    /** Seconds the player lies in the dark once it has leapt before their eyes open, and how long they are hurt. */
    after: { dark: 3.4, hurts: 45 },
    /** How far in from either end of the tunnel its dark is whole, in metres, and how far over its roof it still reaches. */
    dark: { fades: 1, over: 0.45 },
    /** How much of the haze is left round its mouth, as far out as `within` metres, and how far off it is all there again. */
    haze: { left: 0.05, within: 6, by: 13 },
} as const;

/** Someone's eye: where it is, and the unit vector it looks along. */
export type Look = { eye: Vec3; along: Vec3 };

/** How far out of the mouth of `lair` a place lies, and how far to one side of its middle, in metres. */
export const fromMouth = ({ mouth, outward }: Pick<Lair, 'mouth' | 'outward'>, [x, , z]: Vec3) => {
    const [dx, dz] = [x - mouth[0], z - mouth[2]];
    return { out: dx * outward[0] + dz * outward[1], aside: dz * outward[0] - dx * outward[1] };
};

/** Where the eyes of the wolf are as it lies waiting. */
export const lurkingEyes = ({ lies: [x, y, z], outward }: Pick<Lair, 'lies' | 'outward'>): Vec3 => {
    const { ahead, up } = lurkingConfig.eyes;
    return [x + outward[0] * ahead, y + up, z + outward[1] * ahead];
};

/** Whether someone who looks so sees the eyes of the wolf in `lair`, were they open: straight in under the bank. */
export const looksIn = (lair: Lair, { eye, along }: Look): boolean => {
    const { within, aside } = lurkingConfig.looksIn;
    const eyes = lurkingEyes(lair);
    const to: Vec3 = [eyes[0] - eye[0], eyes[1] - eye[1], eyes[2] - eye[2]];
    const far = Math.hypot(...to);
    const { out, aside: off } = fromMouth(lair, eye);
    if (out > within) return false;
    if (far > 1e-6 && Math.acos(clamp((to[0] * along[0] + to[1] * along[1] + to[2] * along[2]) / far, -1, 1)) > aside)
        return false;
    if (out <= 0) return Math.abs(off) < lair.half;

    // Where the look goes in at the mouth.
    const share = out / (out - fromMouth(lair, eyes).out);
    const { half, roof, mouth } = lair;
    return Math.abs(off * (1 - share)) < half * 0.9 && eye[1] + to[1] * share < mouth[1] + roof - 0.12;
};

/** How far its lids have come open `seconds` after it woke, from 0 to 1: slowly, then all at once. */
export const lidsOpen = (seconds: number): number => smoothstep(0, lurkingConfig.wakes.opens, seconds) ** 1.6;
