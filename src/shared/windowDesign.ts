import type { Vec2 } from '../types/geometry';

/**
 * How a great window of coloured glass is laid out, in metres from the middle of its sill. The stonework is cut
 * by it, and the shaders lay the light that falls through it by the same measures (`materials/nodes/stainedLight.ts`),
 * so the patch on the floor is the window's own shape.
 *
 * - `tracery`: tall pointed lancets side by side under one pointed arch, roundels in its head.
 * - `tiers`: rows of round-headed lancets, a roundel over each, tier over tier under a great rose.
 */
export const windowStyles = ['tracery', 'tiers'] as const;
export type WindowStyle = (typeof windowStyles)[number];

/** A window `width` by `height`, `lights` lancets across. A `tracery` takes 1, 2 or 4. */
export type WindowDesign = { style: WindowStyle; width: number; height: number; lights: number };

/** How far a pointed arch rises over half its span, and its radius over the same (as `archHead`'s `pointed`). */
export const pointedArch = { rise: Math.sqrt(1.6 ** 2 - 0.6 ** 2), radius: 1.6 } as const;

/** The measures of `tracery`, as shares of half the window's width but for the bars, in metres. */
export const traceryShape = {
    /** Half the stone left between two lancets. */
    bar: 0.12,
    /** How far above the great arch's springing the lancets' own heads spring. */
    lancetSpring: 0.28,
    /** The roundel in the arch's head: how far above the springing, and its radius. */
    crown: { height: 1.08, radius: 0.29 },
    /** The two smaller roundels either side of it over four lancets: how far out, how high, their radius. */
    side: { out: 0.5, height: 0.8, radius: 0.15 },
} as const;

/** The measures of `tiers`, as shares of a tier's height but for the rose and the bars, in metres. */
export const tierShape = {
    bar: 0.13,
    /** The height a tier is nearest to. */
    height: 3.7,
    foot: 0.06,
    crown: 0.66,
    roundel: { height: 0.82, radius: 0.12 },
    /** The rose over the tiers: the most its radius takes of the window's width and of its height. */
    rose: { ofWidth: 0.32, ofHeight: 0.17 },
    /** Stone between the rose and the tiers under it. */
    gap: 0.2,
} as const;

/** A lancet of a window: its jambs up from `foot` to `spring`, then its head. */
export type Lancet = { middle: number; half: number; foot: number; spring: number; head: 'pointed' | 'round' };
export type Roundel = { center: Vec2; radius: number };

export const windowOpenings = ({
    style,
    width,
    height,
    lights,
}: WindowDesign): { lancets: Lancet[]; roundels: Roundel[] } => {
    const cell = width / lights;
    const middles = Array.from({ length: lights }, (_, index) => (index + 0.5) * cell - width / 2);
    if (style === 'tracery') {
        const across = width / 2;
        const half = cell / 2 - traceryShape.bar;
        const arch = height - across * pointedArch.rise;
        const spring = lights === 1 ? height - half * pointedArch.rise : arch + traceryShape.lancetSpring * across;
        const { crown, side } = traceryShape;
        return {
            lancets: middles.map((middle) => ({ middle, half, foot: 0, spring, head: 'pointed' })),
            roundels: [
                ...(lights > 1
                    ? [{ center: [0, arch + crown.height * across] satisfies Vec2, radius: crown.radius * across }]
                    : []),
                ...(lights > 2
                    ? [-1, 1].map((hand) => ({
                          center: [hand * side.out * across, arch + side.height * across] satisfies Vec2,
                          radius: side.radius * across,
                      }))
                    : []),
            ],
        };
    }
    const half = cell / 2 - tierShape.bar;
    const { rose, roundel } = tierShape;
    const radius = Math.min(width * rose.ofWidth, height * rose.ofHeight);
    const under = height - radius * 2 - tierShape.gap;
    const tiers = Math.max(1, Math.floor(under / tierShape.height + 0.5));
    const tier = under / tiers;
    const rows = Array.from({ length: tiers }, (_, index) => index * tier);
    return {
        lancets: rows.flatMap((row) =>
            middles.map((middle) => ({
                middle,
                half,
                foot: row + tierShape.foot * tier,
                spring: row + tierShape.crown * tier - half,
                head: 'round' as const,
            })),
        ),
        roundels: [
            ...rows.flatMap((row) =>
                middles.map((middle) => ({
                    center: [middle, row + roundel.height * tier] satisfies Vec2,
                    radius: Math.min(half, roundel.radius * tier),
                })),
            ),
            { center: [0, height - radius], radius },
        ],
    };
};

/**
 * The glass of the great windows, as sRGB: four colours from the sill to the head, and two that turn up among
 * them. `ember` is old gold with a little blue in it, `jewel` burns amber at the foot and cools to blue,
 * `sunset` runs from crimson up to yellow as the west windows of the Sagrada Família do, and `tide` from deep
 * blue up to green as its east windows do. `pearl` is grey and clear glass with hardly a colour in it, `night` a dark
 * blue with stars let into it, and `verdant` the green of leaves with the sun behind them.
 */
export const windowPalettes = {
    ember: { stops: ['#ff9a24', '#ffc25a', '#ffb23c', '#f0801e'], accents: ['#3f8fd8', '#d63a14'] },
    jewel: { stops: ['#ffa412', '#ff6a14', '#d02a9a', '#1a86e8'], accents: ['#e81e50', '#2448ff'] },
    sunset: { stops: ['#e01432', '#ff4a10', '#ff9a14', '#ffd84a'], accents: ['#c0127e', '#1f6ae8'] },
    tide: { stops: ['#1238d8', '#0c86d0', '#18b48a', '#b8e05a'], accents: ['#5a28e0', '#e8f4b0'] },
    pearl: { stops: ['#c9d3da', '#eee9dc', '#d3dee6', '#ffffff'], accents: ['#d8bd74', '#8fb2cc'] },
    night: { stops: ['#1a2a96', '#1c36c4', '#2a4ae6', '#1a2488'], accents: ['#fff6dc', '#6a3cf0'] },
    verdant: { stops: ['#1c7a34', '#46a82c', '#a2d63a', '#eef08a'], accents: ['#f4f8d8', '#ee7a9e'] },
} as const satisfies Record<
    string,
    { stops: readonly [string, string, string, string]; accents: readonly [string, string] }
>;

export type WindowPalette = keyof typeof windowPalettes;
export const windowPaletteIds = Object.keys(windowPalettes) as WindowPalette[];

/** The light through a whole window of each glass taken together: what it fills its room with. */
export const windowFill = {
    ember: 0xffb45a,
    jewel: 0xff8a5a,
    sunset: 0xff7a3a,
    tide: 0x4aa8d8,
    pearl: 0xdfe4e6,
    night: 0x5a70f0,
    verdant: 0xa4d46a,
} as const satisfies Record<WindowPalette, number>;

/**
 * A great window as its light needs it: the middle of its sill on the wall's face, the way it faces across the
 * floor, and how the light leaves it, sliding `along` the wall and falling `down` for every metre out of it.
 */
export type WindowLight = WindowDesign & {
    base: [number, number, number];
    facing: Vec2;
    slant: { along: number; down: number };
    palette: WindowPalette;
    seed: number;
};
