import { clamp, smoothstep } from '../shared/math';

/**
 * How the surf reaches someone: how loud, 1 on the beach; above which pitch, in hertz, the way there takes it off; and how
 * much of it comes from where the sea lies rather than from all along the shore, from 0 to 1.
 */
export type SurfHeard = { level: number; hertz: number; afar: number };

/**
 * How the surf carries inland, in metres from the waterline: `whole` as far as the back of a beach, then a share less
 * with every `fades`, its hiss lost sooner (`dulls`) than its weight, and gone between `last`. By `afar` all of it comes from
 * one side. Through the walls of a building comes only the `walls` share of it, below `hertz`.
 */
export const surfConfig = {
    whole: 14,
    fades: 24,
    dulls: 13,
    last: [66, 98],
    afar: 40,
    hertz: { open: 16000, least: 260 },
    walls: { share: 0.75, hertz: 300 },
} as const;

/** The surf as heard `meters` from the waterline, in the open or `indoors`. */
export const surfHeard = (meters: number, indoors: boolean): SurfHeard => {
    const { whole, fades, dulls, last, afar: allAfar, hertz, walls } = surfConfig;
    const beyond = Math.max(0, meters - whole);
    const level = Math.exp(-beyond / fades) * (1 - smoothstep(...last, meters));
    const open = clamp(hertz.open * Math.exp(-beyond / dulls), hertz.least, hertz.open);
    const afar = smoothstep(whole, allAfar, meters);
    return indoors
        ? { level: level * walls.share, hertz: Math.min(open, walls.hertz), afar }
        : { level, hertz: open, afar };
};
