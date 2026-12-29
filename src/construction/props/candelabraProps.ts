import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { type LightBehavior, type LustreFigure, steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { band, thinRing } from '../elements/fixings';
import { glowColorOf } from '../elements/lighting';
import type { MeshBatcher, SlotInput } from '../MeshBatcher';

/**
 * The palace's great candelabras, each as large as a room and each lighting one in its own way: a crown of lamps that
 * throws a star, a fall of crystal that throws rainbows, a globe of pierced gilt that throws lace, and, dim, a wheel and
 * a tree of candles whose light laps over itself (`Spot`'s `lustre`).
 */

const fire = { kind: 'fire' } as const satisfies LightBehavior;

/**
 * The star that a chandelier of a `radius` over a metre throws, from its lights at `height`: what a hall hung with ordinary ones
 * shares with the great ones. Its lamps are the chandelier's own.
 */
export const throwStar = (context: ChunkContext, [x, z]: Vec2, height: number, radius: number, within?: Rect): void =>
    context.addLustre([x, height, z], {
        figure: 'star',
        arms: Math.max(6, Math.round(radius * 8)),
        turn: 0,
        reach: 13,
        candela: 11 + radius * 10,
        color: glowColorOf('bulbWarm'),
        behavior: steadyLight,
        within,
    });

/** How far a great candelabra's figure is thrown, in metres. */
const thrown = 19;

/** Sides round a branch's section: nobody comes near enough to count them. */
const branchSides = 5;

type Glow = {
    figure: LustreFigure;
    /** How many times its figure comes round. */
    arms: number;
    /** The strength of the figure, and of all the light it gives evenly to every side. */
    candela: number;
    fill: number;
    color: number;
    behavior: LightBehavior;
    /** The part of the room its figure stays in, where that is not all of it. */
    within?: Rect;
};

/** Lights the room from `middle`: the figure thrown from there, and lamps set `spread` metres round it for the rest. */
const shine = (context: ChunkContext, middle: Vec3, spread: number, glow: Glow): void => {
    const { figure, arms, candela, fill, color, behavior, within } = glow;
    context.addLustre(middle, { figure, arms, turn: 0, reach: thrown, candela, color, behavior, within });
    const lamps = spread > 1 ? 4 : 1;
    for (let lamp = 0; lamp < lamps; lamp++) {
        const angle = ((lamp + 0.5) / lamps) * Math.PI * 2;
        const out = lamps > 1 ? spread : 0;
        const at: Vec3 = [middle[0] + Math.cos(angle) * out, middle[1], middle[2] + Math.sin(angle) * out];
        context.addLight(at, { color, candela: fill / lamps, behavior });
    }
};

const scaled = (profile: readonly Vec2[], size: number, height = size): Vec2[] =>
    profile.map(([radius, up]): Vec2 => [radius * size, up * height]);

/** `[radius, height]` profiles of turned parts, bottom to top, for a size of 1. */
const profiles = {
    /** A baluster stem: a drop, a great vase, a neck and a collar. */
    stem: [
        [0, 0],
        [0.03, 0.01],
        [0.05, 0.05],
        [0.02, 0.08],
        [0.12, 0.17],
        [0.17, 0.27],
        [0.15, 0.35],
        [0.06, 0.41],
        [0.1, 0.44],
        [0.05, 0.48],
        [0.045, 0.62],
        [0.1, 0.72],
        [0.08, 0.8],
        [0.03, 0.86],
        [0.06, 0.9],
        [0.02, 0.94],
        [0, 1],
    ],
    canopy: [
        [0, 0],
        [0.2, 0.05],
        [0.75, 0.45],
        [1, 0.8],
        [1, 1],
        [0, 1],
    ],
    /** A pan to catch the wax, and the socket over it. */
    pan: [
        [0, 0],
        [0.3, 0.05],
        [1, 0.5],
        [1, 0.62],
        [0.36, 0.42],
        [0.36, 1],
        [0, 1],
    ],
    bulb: [
        [0, 0],
        [0.3, 0.22],
        [0.34, 0.48],
        [0.17, 0.8],
        [0, 1],
    ],
    drop: [
        [0, 0],
        [0.3, 0.42],
        [0.14, 0.92],
        [0, 1],
    ],
} as const satisfies Record<string, readonly Vec2[]>;

/** A drop of cut crystal `size` metres long hanging under `at`. */
const drawDrop = (mesh: MeshBatcher, [x, y, z]: Vec3, size: number): void =>
    mesh.lathe('glass', [x, y - size, z], scaled(profiles.drop, size), 4);

/** What burns at the end of a branch: an electric candle, its bulb drawn in `lit`, or wax and a naked flame. */
type Burner = { kind: 'bulb'; lit: SlotInput } | { kind: 'flame' };

/** The pan, the candle and the light at a branch's end, `size` times as large as on a table. */
const drawBurner = (mesh: MeshBatcher, metal: MaterialKey, [x, y, z]: Vec3, size: number, burner: Burner): void => {
    mesh.lathe(metal, [x, y, z], scaled(profiles.pan, 0.055 * size, 0.06 * size), 7);
    const foot = y + 0.05 * size;
    const isWax = burner.kind === 'flame';
    const top = foot + (isWax ? 0.12 : 0.1) * size;
    mesh.cylinder(isWax ? 'candleWax' : 'plasticWhite', [x, z], 0.017 * size, [foot, top], { segments: 5 });
    if (burner.kind === 'flame') mesh.flame({ material: 'nakedFlame', animation: fire }, [x, top, z], 0.15 * size, 12);
    else mesh.lathe(burner.lit, [x, top, z], scaled(profiles.bulb, 0.12 * size), 5);
};

/** The points of a branch from `from` out and down, then up again to `to`, as a swan's neck. */
const swanNeck = (from: Vec3, to: Vec3, sag: number, steps: number): Vec3[] =>
    Array.from({ length: steps + 1 }, (_, step): Vec3 => {
        const t = step / steps;
        // It leaves level, dips past the middle and comes up steeply under the light.
        const out = Math.sin((t * Math.PI) / 2) ** 0.9;
        const dip = Math.sin(t * Math.PI) ** 1.2 * sag;
        return [
            from[0] + (to[0] - from[0]) * out,
            from[1] + (to[1] - from[1]) * t ** 2 - dip,
            from[2] + (to[2] - from[2]) * out,
        ];
    });

const drawBranch = (mesh: MeshBatcher, metal: MaterialKey, points: readonly Vec3[], radius: number): void => {
    for (let step = 1; step < points.length; step++)
        mesh.taperedTube(
            metal,
            points[step - 1],
            points[step],
            [radius * (1.3 - (step - 1) / points.length), radius * (1.3 - step / points.length)],
            branchSides,
        );
};

/** Where a candelabra's lights stand: `count` round a ring of `radius` at `height`, their branches from `root` up its stem. */
type Tier = { radius: number; height: number; count: number; root: number };

/** The lights of one tier round `[x, z]`, each on a branch of its own, and where each stands. */
const drawTier = (
    mesh: MeshBatcher,
    metal: MaterialKey,
    [x, z]: Vec2,
    { radius, height, count, root }: Tier,
    { size, stem, burner }: { size: number; stem: number; burner: Burner },
): Vec3[] =>
    Array.from({ length: count }, (_, index): Vec3 => {
        const angle = ((index + 0.5) / count) * Math.PI * 2;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const tip: Vec3 = [x + cos * radius, height, z + sin * radius];
        const neck = swanNeck([x + cos * stem, root, z + sin * stem], tip, radius * 0.13, 5);
        drawBranch(mesh, metal, neck, 0.013 * size);
        drawBurner(mesh, metal, tip, size, burner);
        return tip;
    });

/** Swags of crystal from light to light round a tier, and a long drop under each. */
const hangCrystal = (mesh: MeshBatcher, tips: readonly Vec3[], size: number): void => {
    for (const [index, tip] of tips.entries()) {
        const next = tips[(index + 1) % tips.length];
        const apart = Math.hypot(next[0] - tip[0], next[2] - tip[2]);
        const beads = 4;
        for (let bead = 1; bead < beads; bead++) {
            const t = bead / beads;
            const y = tip[1] - apart * 1.1 * t * (1 - t);
            const at: Vec3 = [tip[0] + (next[0] - tip[0]) * t, y, tip[2] + (next[2] - tip[2]) * t];
            drawDrop(mesh, at, size * (bead === 2 ? 0.13 : 0.07));
        }
        drawDrop(mesh, [tip[0], tip[1] - 0.01, tip[2]], size * 0.17);
    }
};

/** The chain and canopy a candelabra hangs by, from `foot` up to the ceiling. */
const drawChain = ({ mesh, headroom }: ChunkContext, metal: MaterialKey, [x, z]: Vec2, foot: number, size: number) => {
    const canopy = 0.16 * size;
    mesh.lathe(metal, [x, headroom - canopy, z], scaled(profiles.canopy, 0.22 * size, canopy), 16);
    mesh.tube(metal, [x, foot, z], [x, headroom - canopy, z], 0.012 * size, 5);
    for (let up = foot + 0.12 * size, link = 0; up < headroom - canopy - 0.1; up += 0.42 * size, link++)
        thinRing(mesh, metal, [x, up, z], 0.05 * size, link % 2 ? 'x' : 'z');
};

/** What every great candelabra is told: how low it comes, how far it spreads, and what part of the room its figure keeps to. */
type Hung = { bottom: number; radius: number; within?: Rect };

/**
 * A crown of lamps as wide as a room: four tiers of gilt branches one over another on a stem taller than a person, some
 * hundred lights, crystal swagged between them. It is as bright as day, and its branches cut the light into a star.
 */
export const addCrownCandelabra = (context: ChunkContext, at: Vec2, { bottom, radius, within }: Hung): void => {
    const { mesh } = context;
    const size = radius / 1.5;
    const tall = radius * 1.25;
    const tier = (share: number, up: number, perMeter: number): Tier => ({
        radius: radius * share,
        height: bottom + tall * up,
        count: Math.round(radius * share * perMeter),
        root: bottom + tall * (up + 0.02),
    });
    const tiers = [tier(1, 0.32, 8), tier(0.74, 0.55, 8.5), tier(0.48, 0.78, 9), tier(0.24, 0.98, 10)];
    mesh.lathe('gold', [at[0], bottom, at[1]], scaled(profiles.stem, tall * 0.55, tall), 20);
    drawChain(context, 'gold', at, bottom + tall, size);
    mesh.withoutRefinement(() => {
        const burner = { kind: 'bulb', lit: { material: 'bulbWarm', animation: steadyLight } } as const;
        const lights = tiers.map((each) =>
            drawTier(mesh, 'gold', at, each, { size: Math.min(size, 1.9), stem: tall * 0.03, burner }),
        );
        context.withDetail('crown', () => {
            for (const tips of lights) hangCrystal(mesh, tips, Math.min(size, 1.7));
            for (const { radius: reach, height } of tiers)
                band(mesh, 'gold', [at[0], height - reach * 0.1, at[1]], reach * 0.62, 0.05);
            drawDrop(mesh, [at[0], bottom, at[1]], tall * 0.09);
        });
    });
    shine(context, [at[0], bottom + tall * 0.5, at[1]], radius * 0.7, {
        figure: 'star',
        arms: 16,
        candela: 120,
        fill: 40,
        color: glowColorOf('bulbWarm'),
        behavior: steadyLight,
        within,
    });
};

/**
 * A fall of crystal: hoops of silver hung one under another, each smaller than the last, with strands of cut glass
 * pouring from hoop to hoop round a core of white lamps. It throws small rainbows all over the room, always moving.
 */
export const addCrystalCascade = (context: ChunkContext, at: Vec2, { bottom, radius, within }: Hung): void => {
    const { mesh } = context;
    const [x, z] = at;
    const tall = radius * 2.3;
    const hoops = 7;
    const hoopAt = (hoop: number): Vec2 => {
        const t = hoop / (hoops - 1);
        return [radius * (0.12 + 0.88 * t ** 0.75), bottom + 0.3 + (tall - 0.3) * t];
    };
    drawChain(context, 'chrome', at, bottom + tall, radius);
    mesh.tube('chrome', [x, bottom + 0.2, z], [x, bottom + tall, z], 0.02, 6);
    mesh.withoutRefinement(() => {
        for (let hoop = 0; hoop < hoops; hoop++) {
            const [reach, height] = hoopAt(hoop);
            band(mesh, 'chrome', [x, height, z], reach, 0.05);
            const lamps = Math.max(3, Math.round(reach * 9));
            for (let lamp = 0; lamp < lamps; lamp++) {
                const angle = (lamp / lamps) * Math.PI * 2 + hoop;
                const foot: Vec3 = [x + Math.cos(angle) * reach * 0.8, height, z + Math.sin(angle) * reach * 0.8];
                mesh.lathe({ material: 'globe', animation: steadyLight }, foot, scaled(profiles.bulb, 0.13), 5);
            }
            for (let spoke = 0; spoke < 3; spoke++) {
                const angle = (spoke / 3) * Math.PI * 2 + hoop;
                const rim: Vec3 = [x + Math.cos(angle) * reach, height, z + Math.sin(angle) * reach];
                mesh.tube('chrome', [x, height + 0.05, z], rim, 0.008, 3);
            }
            // Strands fall from each hoop, bowing in to the next, of drops that lengthen as they go down.
            const [below, foot] = hoop > 0 ? hoopAt(hoop - 1) : [0.02, bottom];
            const strands = Math.max(6, Math.round(reach * 17));
            for (let strand = 0; strand < strands; strand++) {
                const angle = ((strand + (hoop % 2) / 2) / strands) * Math.PI * 2;
                for (let drop = 0; drop < 3; drop++) {
                    const t = (drop + 0.2) / 3;
                    const out = reach + (below - reach) * t ** 1.8;
                    const y = height + (foot - height) * t;
                    drawDrop(mesh, [x + Math.cos(angle) * out, y, z + Math.sin(angle) * out], 0.09 + drop * 0.035);
                }
            }
        }
    });
    drawDrop(mesh, [x, bottom + 0.2, z], 0.3);
    shine(context, [x, bottom + tall * 0.6, z], 0, {
        figure: 'prisms',
        arms: 20,
        candela: 40,
        fill: 12,
        color: glowColorOf('globe'),
        behavior: steadyLight,
        within,
    });
};

/**
 * A globe of gilt pierced through like lace, a lamp alight in the middle of it. The bars of the globe cross on the slant
 * from pole to pole, and what comes out between them lies over the room in stars.
 */
export const addPiercedGlobe = (context: ChunkContext, at: Vec2, { bottom, radius, within }: Hung): void => {
    const { mesh } = context;
    const [x, z] = at;
    const middle = bottom + radius * 1.25;
    const [bars, steps] = [12, 14];
    const half = 0.055;
    const onGlobe = (turn: number, t: number): Vec3 => {
        const up = (t - 0.5) * Math.PI * 0.92;
        const level = Math.cos(up) * radius;
        return [x + Math.cos(turn) * level, middle + Math.sin(up) * radius, z + Math.sin(turn) * level];
    };
    for (let bar = 0; bar < bars; bar++)
        for (const slant of [-1, 1])
            for (let step = 0; step < steps; step++) {
                const [t0, t1] = [step / steps, (step + 1) / steps];
                const turn = (t: number) => (bar / bars) * Math.PI * 2 + slant * t * Math.PI * 0.8;
                const wide = (t: number) => half / Math.max(0.25, Math.sin(Math.PI * (0.04 + t * 0.92)));
                const corners: [Vec3, Vec3, Vec3, Vec3] = [
                    onGlobe(turn(t0) - wide(t0), t0),
                    onGlobe(turn(t0) + wide(t0), t0),
                    onGlobe(turn(t1) + wide(t1), t1),
                    onGlobe(turn(t1) - wide(t1), t1),
                ];
                const heart = onGlobe(turn((t0 + t1) / 2), (t0 + t1) / 2);
                const out: Vec3 = [(heart[0] - x) / radius, (heart[1] - middle) / radius, (heart[2] - z) / radius];
                mesh.quad('gold', corners, out);
                mesh.quad('gold', corners, [-out[0], -out[1], -out[2]]);
            }
    for (const up of [-0.62, 0, 0.62])
        band(mesh, 'gold', [x, middle + Math.sin(up) * radius, z], Math.cos(up) * radius * 1.012, 0.07);
    for (const [end, stretch] of [
        [bottom - radius * 0.02, 0.32],
        [middle + radius * 0.94, 0.3],
    ])
        mesh.lathe('gold', [x, end, z], scaled(profiles.stem, radius * 0.9, radius * stretch), 12);
    drawChain(context, 'gold', at, middle + radius * 1.24, radius * 1.2);
    mesh.sphere({ material: 'globe', animation: steadyLight }, [x, middle, z], radius * 0.2, 14);
    shine(context, [x, middle, z], 0, {
        figure: 'lace',
        arms: 24,
        candela: 20,
        fill: 3.5,
        color: glowColorOf('bulbWarm'),
        behavior: steadyLight,
        within,
    });
};

/**
 * A wheel of candles let down on six chains: two hoops of bronze one inside the other, a candle at every hand's breadth
 * of both. Many as they are they light the room no better than a fire would.
 */
export const addCandleWheel = (context: ChunkContext, at: Vec2, { bottom, radius, within }: Hung): void => {
    const { mesh } = context;
    const [x, z] = at;
    const hub = bottom + radius * 1.5;
    mesh.withoutRefinement(() => {
        for (const [reach, height] of [
            [radius, bottom],
            [radius * 0.6, bottom + 0.45],
        ]) {
            mesh.torus('bronze', [x, height, z], reach, 0.045, { axis: 'y' });
            band(mesh, 'bronze', [x, height + 0.07, z], reach, 0.12);
            const candles = Math.round(reach * 13);
            for (let candle = 0; candle < candles; candle++) {
                const angle = (candle / candles) * Math.PI * 2;
                const foot: Vec3 = [x + Math.cos(angle) * reach, height + 0.04, z + Math.sin(angle) * reach];
                drawBurner(mesh, 'bronze', foot, 1.5, { kind: 'flame' });
            }
            for (let chain = 0; chain < 6; chain++) {
                const angle = (chain / 6) * Math.PI * 2;
                const rim: Vec3 = [x + Math.cos(angle) * reach, height, z + Math.sin(angle) * reach];
                mesh.tube('bronze', rim, [x, hub, z], 0.012, 4);
            }
        }
    });
    mesh.lathe('bronze', [x, hub - 0.2, z], scaled(profiles.stem, 0.7, 0.5), 12);
    drawChain(context, 'bronze', at, hub + 0.2, 1.3);
    shine(context, [x, bottom + 0.45, z], radius * 0.7, {
        figure: 'candles',
        arms: 9,
        candela: 46,
        fill: 14,
        color: glowColorOf('candleFlame'),
        behavior: fire,
        within,
    });
};

/**
 * A tree of candles standing on the floor, `height` tall: a gilt trunk on three clawed feet, and branches going up it
 * tier over tier, each narrower than the one below, with a candle at every tip.
 */
export const addCandleTree = (context: ChunkContext, placement: PropPlacement, height: number, within?: Rect): void => {
    context.withFrame(placement, () => {
        const { mesh } = context;
        const size = height / 2.6;
        mesh.lathe('gold', [0, 0.22 * size, 0], scaled(profiles.stem, height * 0.27, height * 0.93), 14);
        for (let foot = 0; foot < 3; foot++) {
            const angle = (foot / 3) * Math.PI * 2 + Math.PI / 2;
            const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
            const claw: Vec3 = [cos * 0.42 * size, 0.05 * size, sin * 0.42 * size];
            drawBranch(mesh, 'gold', swanNeck([0, 0.42 * size, 0], claw, -0.05 * size, 4), 0.05 * size);
            mesh.sphere('gold', claw, 0.05 * size, 8);
        }
        mesh.withoutRefinement(() => {
            const tiers = [
                { share: 1, up: 0.46, count: 12 },
                { share: 0.82, up: 0.6, count: 10 },
                { share: 0.62, up: 0.74, count: 8 },
                { share: 0.38, up: 0.87, count: 6 },
            ];
            for (const { share, up, count } of tiers) {
                const tier = { radius: height * 0.27 * share, height: height * up, count, root: height * (up - 0.02) };
                const tips = drawTier(mesh, 'gold', [0, 0], tier, { size, stem: 0.02, burner: { kind: 'flame' } });
                context.withDetail(`tree ${up}`, () => {
                    for (const [px, py, pz] of tips) drawDrop(mesh, [px, py, pz], 0.09 * size);
                });
            }
            drawBurner(mesh, 'gold', [0, 0.22 * size + height * 0.93, 0], size * 1.3, { kind: 'flame' });
        });
        context.addCircleCollider([0, 0], 0.4 * size);
    });
    const [x, z] = placement.position;
    shine(context, [x, (placement.elevation ?? 0) + height * 0.78, z], 0, {
        figure: 'candles',
        arms: 6,
        candela: 24,
        fill: 7,
        color: glowColorOf('candleFlame'),
        behavior: fire,
        within,
    });
};
