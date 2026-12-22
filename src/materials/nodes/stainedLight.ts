import {
    abs,
    clamp,
    dot,
    Fn,
    float,
    floor,
    fract,
    length,
    max,
    min,
    mix,
    select,
    sin,
    smoothstep,
    vec2,
    vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { WindowLight } from '../../shared/windowDesign';
import { pointedArch, tierShape, traceryShape, windowPaletteIds, windowStyles } from '../../shared/windowDesign';
import type { SharedUniforms } from '../sharedUniforms';

/** The light a great window lets through, laid by the measures its stonework is cut by (`shared/windowDesign.ts`). */

/** Colours a palette holds in `u_windowPalettes`: its four stops, then its two accents. */
const paletteColors = 6;

/** The most lancets a window has across, by which its style is packed beside them. */
const styleStep = 16;

/** The numbers of a window's design as one vector: its height, its lancets and style, its palette and its seed. */
export const packWindow = ({ height, lights, style, palette, seed }: WindowLight): [number, number, number, number] => [
    height,
    lights + windowStyles.indexOf(style) * styleStep,
    windowPaletteIds.indexOf(palette),
    seed,
];

/** How far inside a lancet's outline the point `(x, y)` from the middle of its springing line lies; negative outside. */
const insideHead = (x: Node<'float'>, y: Node<'float'>, half: Node<'float'>, radius: Node<'float'>): Node<'float'> =>
    select(y.lessThan(0), half.sub(abs(x)), radius.sub(length(vec2(abs(x).add(radius).sub(half), max(y, 0)))));

/**
 * How much light the stone lets through at `at` (metres along from the window's middle and up from its sill),
 * from 0 behind stone to 1 through glass, its edges `blur` metres soft.
 */
export const windowOpen = Fn(
    ([at, width, packed, blur]: [Node<'vec2'>, Node<'float'>, Node<'vec4'>, Node<'float'>]) => {
        const height = packed.x;
        const tiered = packed.y.greaterThan(styleStep);
        const lights = select(tiered, packed.y.sub(styleStep), packed.y).toVar();
        const cell = width.div(lights).toVar();
        const x = fract(at.x.add(width.mul(0.5)).div(cell))
            .sub(0.5)
            .mul(cell)
            .toVar();
        const within = width.mul(0.5).sub(abs(at.x));

        const across = width.mul(0.5).toVar();
        const { crown, side } = traceryShape;
        const pointedHalf = cell.mul(0.5).sub(traceryShape.bar).toVar();
        const arch = height.sub(across.mul(pointedArch.rise)).toVar();
        const spring = select(
            lights.lessThan(1.5),
            height.sub(pointedHalf.mul(pointedArch.rise)),
            arch.add(across.mul(traceryShape.lancetSpring)),
        );
        const pointed = min(insideHead(x, at.y.sub(spring), pointedHalf, pointedHalf.mul(pointedArch.radius)), at.y);
        const crowned = across.mul(crown.radius).sub(length(at.sub(vec2(0, arch.add(across.mul(crown.height))))));
        const flanked = across
            .mul(side.radius)
            .sub(length(vec2(abs(at.x).sub(across.mul(side.out)), at.y.sub(arch.add(across.mul(side.height))))));
        const tracery = max(
            pointed,
            max(
                select(lights.greaterThan(1.5), crowned, float(-1)),
                select(lights.greaterThan(2.5), flanked, float(-1)),
            ),
        );

        const { rose, roundel } = tierShape;
        const roundHalf = cell.mul(0.5).sub(tierShape.bar).toVar();
        const roseRadius = min(width.mul(rose.ofWidth), height.mul(rose.ofHeight)).toVar();
        const under = height.sub(roseRadius.mul(2)).sub(tierShape.gap).toVar();
        const tier = under.div(max(1, floor(under.div(tierShape.height).add(0.5)))).toVar();
        const y = fract(at.y.div(tier)).mul(tier).toVar();
        const lancet = min(
            insideHead(x, y.sub(tier.mul(tierShape.crown).sub(roundHalf)), roundHalf, roundHalf),
            y.sub(tier.mul(tierShape.foot)),
        );
        const round = min(roundHalf, tier.mul(roundel.radius)).sub(length(vec2(x, y.sub(tier.mul(roundel.height)))));
        const inTiers = min(max(lancet, round), under.sub(at.y));
        const inRose = roseRadius.sub(length(at.sub(vec2(0, height.sub(roseRadius)))));
        const tiers = max(inTiers, inRose);

        const inside = min(select(tiered, tiers, tracery), min(within, at.y));
        return smoothstep(blur.negate(), blur, inside);
    },
    { at: 'vec2', width: 'float', packed: 'vec4', blur: 'float', return: 'float' },
);

const paneHash = Fn(
    ([cell, seed]: [Node<'vec2'>, Node<'float'>]) =>
        fract(sin(dot(cell, vec2(12.9898, 78.233)).add(seed.mul(3.71))).mul(43758.5453)),
    { cell: 'vec2', seed: 'float', return: 'float' },
);

const paletteAt = (shared: SharedUniforms, packed: Node<'vec4'>, index: Node<'float'>): Node<'vec3'> =>
    shared.u_windowPalettes.element(packed.z.mul(paletteColors).add(index).toInt()).rgb;

/** The colour of a window's glass at `up`, from 0 at its sill to 1 at its head, its panes left out. */
export const glassTint = (shared: SharedUniforms, packed: Node<'vec4'>, up: Node<'float'>): Node<'vec3'> => {
    const at = clamp(up, 0, 1).mul(3).toVar();
    const from = min(floor(at), 2).toVar();
    return mix(paletteAt(shared, packed, from), paletteAt(shared, packed, from.add(1)), smoothstep(0, 1, at.sub(from)));
};

/** The size of a pane of glass in its lead, in metres. */
const paneMeters = vec2(0.26, 0.34);

/**
 * The colour of the glass at `at`: panes of the palette's stops, some of an accent, in dark lead. Where the light
 * has spread `blur` metres the panes run into one another and leave only the tint.
 */
export const glassPanes = (
    shared: SharedUniforms,
    packed: Node<'vec4'>,
    at: Node<'vec2'>,
    blur: Node<'float'>,
): Node<'vec3'> => {
    const row = floor(at.y.div(paneMeters.y)).toVar();
    const grid = vec2(
        at.x.div(paneMeters.x).add(paneHash(vec2(row, 7), packed.w).mul(0.8)),
        at.y.div(paneMeters.y),
    ).toVar();
    const cell = floor(grid).toVar();
    const roll = paneHash(cell, packed.w).toVar();
    const shade = paneHash(cell.add(17), packed.w).toVar();
    const tint = glassTint(shared, packed, at.y.div(packed.x)).toVar();
    const wandering = glassTint(shared, packed, at.y.div(packed.x).add(shade.sub(0.5).mul(0.7)));
    const accent = paletteAt(shared, packed, select(roll.greaterThan(0.93), float(5), float(4)));
    const pane = select(roll.greaterThan(0.86), accent, wandering).mul(shade.mul(1.1).add(0.45));
    const edge = abs(fract(grid).sub(0.5)).sub(0.5).negate().mul(paneMeters).toVar();
    const lead = smoothstep(0, blur.add(0.018), min(edge.x, edge.y)).mul(0.75).add(0.25);
    const clear = smoothstep(0.05, 0.3, blur).oneMinus();
    // Deepened, as light through coloured glass is, so the patch it throws keeps its colour on pale stone.
    return mix(tint, pane.mul(lead).mul(1.15), clear).pow(vec3(1.5));
};

/**
 * A window's light at `position`: where on the window it came through, in metres along from its middle and up
 * from its sill, and how far out from the wall the point lies. `first` holds the middle of the sill and the
 * window's width, `second` the way it faces and its slant.
 */
export const throughWindow = (
    first: Node<'vec4'>,
    second: Node<'vec4'>,
    position: Node<'vec3'>,
): { at: Node<'vec2'>; out: Node<'float'>; toLight: Node<'vec3'> } => {
    const offset = position.sub(first.xyz).toVar();
    const out = dot(offset.xz, second.xy).toVar();
    const along = vec2(second.y, second.x.negate());
    return {
        at: vec2(dot(offset.xz, along).sub(out.mul(second.z)), offset.y.add(out.mul(second.w))).toVar(),
        out,
        toLight: vec3(
            second.x.add(along.x.mul(second.z)).negate(),
            second.w,
            second.y.add(along.y.mul(second.z)).negate(),
        ).normalize(),
    };
};
