export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export const lerp = (from: number, to: number, t: number) => from + (to - from) * t;

export const smoothstep = (edge0: number, edge1: number, value: number) => {
    const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
};

/** Frame-rate independent blend factor for exponential smoothing at `ratePerSecond`. */
export const dampFactor = (ratePerSecond: number, deltaSeconds: number) => 1 - Math.exp(-ratePerSecond * deltaSeconds);

/** Rounds to centimetres, which keeps saved layouts compact. */
export const toCentimetres = (metres: number) => Math.round(metres * 100) / 100;
