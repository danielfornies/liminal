import type { WindowLight } from '../shared/windowDesign';
import type { Rect, Vec2, Vec3 } from './geometry';

/**
 * How a light's brightness, and sometimes its colour, changes over time. Shared by the point lights that
 * follow fixtures and by the emissive surfaces of those fixtures, so both always agree.
 */
export type LightBehavior =
    | { kind: 'steady' }
    /** A failing fluorescent tube: steady, broken by bursts of rapid flicker. */
    | { kind: 'flicker' }
    /** A neon tube: a faint shimmer and, rarely, a stutter. */
    | { kind: 'buzz' }
    /** Embers or a candle: a restless, smooth wander. */
    | { kind: 'fire' }
    /** Slow breathing between `minimum` and full brightness. */
    | { kind: 'pulse'; periodSeconds: number; minimum: number }
    /** On for `duty` of every period, offset by `phase` (both fractions of a period). */
    | { kind: 'blink'; periodSeconds: number; duty: number; phase?: number }
    /** A flare: a low guttering flame that bursts up once every period, `phase` (from 0 to 1) into it, and dies back. */
    | { kind: 'burst'; periodSeconds: number; phase: number }
    /** Electricity jumping a gap: dark, but for crackling spells of about a second. */
    | { kind: 'arc' }
    /** Out by day, and on once it grows dark over the places that keep the hours: `after` is how late in the dusk, from 0 to 1. */
    | { kind: 'dusk'; after: number }
    /** Steps through `colors`, holding each for one period. */
    | { kind: 'cycle'; periodSeconds: number; colors: readonly number[] };

export const steadyLight = { kind: 'steady' } as const satisfies LightBehavior;
export const flickeringLight = { kind: 'flicker' } as const satisfies LightBehavior;
export const fireLight = { kind: 'fire' } as const satisfies LightBehavior;

/**
 * The hook a hanging lamp swings from, `pivot`, and the length of its cable down to the lamp, which sets how
 * slowly it swings. Chunk coordinates while building, world ones once built. See `rendering/weather/swing.ts`.
 */
export type Hang = { pivot: Vec3; length: number };

/**
 * The figures a great candelabra throws, in the order the shader numbers them (`nodes/spots.ts`): the `star` its arms cut
 * out of bright lamps; the `prisms` its glass breaks them into, small rainbows that wander and wink; the `lace` of lamps
 * inside pierced gilt; and the soft arcs of many `candles`, lapping over one another and never still.
 */
export const lustreFigures = ['star', 'prisms', 'lace', 'candles'] as const;
export type LustreFigure = (typeof lustreFigures)[number];

/**
 * Light thrown onto surfaces in a shape, as a point light cannot: the patch a beam lands in, the pool under
 * a hooded lamp, the light of lamps under water. Chunk coordinates while building, world ones once built.
 *
 * - `shaft`: daylight or moonlight falling through the opening `rect` at height `top`, sliding by `shear`
 *   metres for every metre it falls, down to `bottom`. The opening's glazing bars, `grid` panes across,
 *   stand at `barHeight` and cast their shadows into the patch. `level` is its irradiance where it lands.
 * - `cone`: a hooded lamp at `apex` shining straight down, `radius` wide where it reaches `bottom`; swinging
 *   with the wind where it `hang`s.
 * - `flood`: a work lamp at `apex` aimed along the unit `axis`, its beam widening by `spread` metres for
 *   every metre it travels, out to `reach`: it throws a soft-edged patch onto whatever it is aimed at. One that is
 *   `hooded` lights nothing outside its beam, which costs a frame far less.
 * - `pool`: lamps every 3 m round the walls of the pool `rect`, at height `lamps`, under water standing
 *   at `water`: they light the basin, and the water throws their shimmer up onto the ceiling and walls.
 * - `lava`: a pool of lava filling `rect`, brim-full at `surface`: the patches where it wells up hot wander over the walls
 *   and the roof as they creep across it.
 * - `window`: day falling through a great window of coloured glass, throwing the shape of its lancets and the
 *   colours of its panes across the room. `level` is its irradiance where it lands.
 * - `lustre`: a great candelabra whose lamps burn round `apex`, its own arms, glass or gilt cutting their light into a
 *   {@link LustreFigure} over whatever stands round it within `reach` metres. The figure comes round `arms` times and
 *   is turned by `turn`. It stays between the walls of its own room, `within`.
 * - `fan`: a lamp `depth` behind a ventilation fan of `radius` at `center`, shining along `axis` through
 *   its turning blades (turned by `phase`) for `reach` metres, so their shadows sweep the room.
 */
export type Spot =
    | {
          kind: 'lustre';
          apex: Vec3;
          figure: LustreFigure;
          arms: number;
          turn: number;
          reach: number;
          within: Rect;
          color: number;
          candela: number;
          behavior: LightBehavior;
      }
    | {
          kind: 'shaft';
          rect: Rect;
          top: number;
          bottom: number;
          shear: Vec2;
          grid: Vec2;
          barHeight: number;
          color: number;
          level: number;
          daylight: boolean;
      }
    | {
          kind: 'cone';
          apex: Vec3;
          radius: number;
          bottom: number;
          color: number;
          candela: number;
          behavior: LightBehavior;
          hang?: Hang;
      }
    | {
          kind: 'flood';
          apex: Vec3;
          axis: Vec3;
          spread: number;
          hooded?: boolean;
          reach: number;
          color: number;
          candela: number;
          behavior: LightBehavior;
      }
    | {
          kind: 'fan';
          center: Vec3;
          axis: Vec3;
          radius: number;
          depth: number;
          reach: number;
          phase: number;
          color: number;
          candela: number;
      }
    | {
          kind: 'pool';
          rect: Rect;
          water: number;
          lamps: number;
          color: number;
          candela: number;
          behavior: LightBehavior;
      }
    | { kind: 'lava'; rect: Rect; surface: number; color: number; candela: number }
    | { kind: 'window'; window: WindowLight; level: number };
