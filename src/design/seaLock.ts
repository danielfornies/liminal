import { polar } from '../shared/geometry';
import { smoothstep } from '../shared/math';
import type { Vec2 } from '../types/geometry';
import type { ZoneId } from '../types/world';

/**
 * The lock between the sea and the dry: a chamber on the bed that a body walks into flooded, that shuts and drains
 * round them, and lets them out into a room of the walk; and from there back out into the sea the same way. Lengths are in
 * metres, in the chamber's own frame: its floor at 0, its middle at the origin, its way out to sea along +z.
 */
export const seaLockConfig = {
    /** Half its inner width and length, and how high it is inside. */
    half: [1.5, 2.1] as Vec2,
    height: 2.5,
    /** Its walls bend over into its ceiling, as any hull's do against the weight of the water, in an arc of this radius. */
    bend: 0.85,
    /** The doorway in each end: half its width, and how high it is. */
    doorway: { half: 0.52, high: 2.06 },
    /** How thick its ends are, the doors hung in them. */
    wall: 0.2,
    /** The iron drum round it: how wide it is, and how high its middle lies. */
    drum: { radius: 2.1, middle: 1.22 },
    /** The grate in its floor that the water leaves by, and the two mouths high in its walls that it comes in by. */
    drain: { at: [0, -0.5] as Vec2, radius: 0.27 },
    inlets: [
        [-1.5, 2.05, 1.1],
        [1.5, 2.05, -0.5],
    ],
} as const;

/** How long the warning lamp under its ceiling takes to turn once round, in seconds, and where it hangs. */
export const seaLockWarning = { at: [0, 2.37, -0.1], turns: 2.6 } as const;

/** The lights up the end wall that say how high the water stands: where the lowest is, and how many there are how far apart. */
export const seaLockGauge = { x: 0.95, from: 0.22, count: 10, apart: 0.2 } as const;

/** One side of its hull from the floor to where the ceiling runs level, as points across it: `[x, y]`, for x above 0. */
export const lockHull = (steps = 6): Vec2[] => {
    const { half, height, bend } = seaLockConfig;
    const bent = Array.from({ length: steps + 1 }, (_, step): Vec2 => {
        const angle = (step / steps) * (Math.PI / 2);
        return polar([half[0] - bend, height - bend], angle, bend);
    });
    return [[half[0], 0], ...bent];
};

/**
 * The bed heaped over the lock at the bottom of the sea, from its middle back, so that the door it lets out by is under the
 * ground and only its way in stands clear. In metres, in the chamber's own frame.
 */
const lockBank = {
    /** How high it lies over the back of the drum. */
    crest: 3.55,
    /** Along the lock: where it has all come down before the way in, where it lies whole, and where it falls away behind and is gone. */
    front: [2.15, -1.1],
    behind: [-2.9, -7.3],
    /** To either side: how far out it lies whole, and where it is gone. */
    aside: [1.1, 5.4],
} as const;

/** How high the bed is heaped at a point round the lock. */
export const bankOverLock = ([x, z]: Vec2): number => {
    const { crest, front, behind, aside } = lockBank;
    return crest * smoothstep(...front, z) * (1 - smoothstep(...behind, z)) * (1 - smoothstep(...aside, Math.abs(x)));
};

/**
 * What a body walks on over the lock, `half` as wide: the top of the bank, and before it the bare top of the drum. Each reaches
 * from one end to the other along the lock, at `top`, and is solid down to `bottom`.
 */
export const lockRoof = {
    half: 1.6,
    bottom: 2.5,
    parts: [
        { from: -2.6, to: -0.6, top: 3.52 },
        { from: -0.6, to: 2.55, top: 3.34 },
    ],
} as const;

/** Along the lock, where the bank has sunk under the drum's skin and its ground is cut away, or it would lie in the chamber. */
export const lockCutaway = { half: 1.6, from: 0, to: 2.2 } as const;

/** The places so far down that a door in them may let out onto the bed of the sea, off the shore of somewhere else. */
export const deepPlaces: readonly ZoneId[] = ['hell', 'cave', 'catacombs', 'sewer', 'metro'];

/** How long each part of the way through takes, in seconds. */
export const seaLockTiming = {
    /** Someone stands this long inside before the door to the sea shuts on them. */
    enters: 0.7,
    /** Between a door going home and the water moving, while its bolts are thrown and the pump is started. */
    bolts: 1.5,
    /** The last of the water running off before anything else happens. */
    drips: 1.6,
    /** The lamps fail for this long, and it is in the dark between that one end becomes the other. */
    dark: 0.9,
    /** From the light coming back, or the last of the air going, to the door letting go. */
    release: 1.1,
} as const;
