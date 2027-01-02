import type { Vec2 } from '../types/geometry';
import type { FootstepSurface } from '../types/world';
import type { LavaFlow } from './nodes/lava';
import { currentTextureScale, halvedSet, type TextureSet } from './textures/TexelCanvas';

/** Creates a texture set on first use and shares it between every material that names it. */
export type TextureRecipe = () => TextureSet;

type Common = {
    /** Metres one texture repeat covers, `[u, v]`. */
    repeatMeters?: Vec2;
    textures?: TextureRecipe;
};

/** Patterns {@link StandardSpec.solid} draws through a material, in the order the shader numbers them. */
export const solidPatterns = ['veins', 'crackle', 'patina', 'runs'] as const;

export type SolidPattern = (typeof solidPatterns)[number];

/** A lit PBR surface. `color` multiplies the texture. */
export type StandardSpec = Common & {
    kind: 'standard';
    color?: string;
    roughness?: number;
    metalness?: number;
    normalScale?: number;
    /** Mirror-like reflection of the room, for surfaces lying on the floor plane. */
    reflection?: { intensity: number };
    /**
     * A looking-glass on a wall or a stand, flat or bent: it shows the room it stands in, softened by `blur`
     * (0 sharp, 3 a grey haze), tinted by `color` (see `rendering/MirrorProbe.ts`).
     */
    mirror?: { blur: number };
    /** Animated light patterns cast by water above the surface. */
    caustics?: { waterLevel: number; intensity: number };
    /**
     * A pattern running through the material in three dimensions, as veins run through a block of stone,
     * so a carved or cast shape shows it without seams: `veins` of marble, the `crackle` of an old glaze,
     * blotches of `patina` (which also dull a metal where they lie), the dark `runs` rain leaves down stone (at a
     * `scale` of 1, true to a person's size). `color` is the pattern's, `scale` how
     * many repeats a metre holds. A pattern that `smoulders` burns `color` at `luminance`, in patches, at
     * the foot of what it covers, and cools to nothing `reach` metres up, as cracked rock hot from below.
     */
    solid?: {
        pattern: SolidPattern;
        color: string;
        scale: number;
        amount?: number;
        smoulders?: { color: string; luminance: number; reach: number };
    };
    /**
     * Light that soaks into the material and comes out softer and tinted `color` on the shadowed side, as
     * in marble, alabaster and porcelain. `wrap` from 0 (none) to 1 is how far round it reaches.
     */
    translucency?: { color: string; wrap: number };
    /**
     * Beads of condensation, as on tile in a warm, wet hall, from 0 (none) to 1: close to, they glint as the
     * eye moves; further off they only leave the surface glossier. Down walls a drop now and then runs.
     */
    condensation?: number;
    /**
     * Ground that gathers puddles in its hollows in the rain, spreading as the shower builds. Rain soaks
     * every surface it reaches and rings whatever lies level; this adds the standing water.
     */
    puddles?: boolean;
    /**
     * Water that stands in the ground's hollows whether it rains or not, as in a car park or a street at night: the
     * share of the ground it covers, from 0 to 1. The rain's `puddles` spread out from the same hollows.
     */
    standingWater?: number;
    /**
     * The scuffs, scratches and grime of years of use, from 0 (none) to 1, taken from a scan and laid over the
     * surface's own texture at the scan's real size, so the floor of a hall that has seen many feet looks it.
     */
    wear?: number;
    /**
     * Rust and old grease eating into a metal or its paint, from 0 (none) to 1 (nearly all of it), rust at the edge of
     * each patch and black grease in the middle. Unlike `patches`, a flat paint may have it (`paints.ts`).
     */
    grime?: number;
    /**
     * Blotches over the surface, such as damp stains, scuffs, polish worn into lanes or moss, from noise that
     * never repeats, so no stain comes back at every repeat of the texture. `cover` is the share of the surface
     * they cover, from 0 to 1, and `meters` their rough size. They turn the surface's colour `amount` of the way
     * towards `color` (black, so darker, by default) and add `roughness` to its own, below 0 for a gloss.
     */
    patches?: { cover: number; meters: number; amount?: number; color?: string; roughness?: number };
    /**
     * How it takes the snow of a place where snow lies (`nodes/snowCover.ts`): blown `thin` and patchy, as off
     * ice, or `never`, as what is snow already. Left out, snow lies on it as on anything.
     */
    snow?: 'thin' | 'never';
    /** Rock laid down in beds so many metres thick, which are drawn on it from too far off for its texture. */
    beds?: number;
    /** Leaves and fronds: how far, in metres, its highest parts sway where the wind reaches them. */
    sway?: number;
    /**
     * Grass and corn standing on the ground: how far, in metres, the top of a card (`v` = 1) bends downwind as
     * waves of wind run over it, its foot staying put however the land lies.
     */
    wave?: number;
    /**
     * Cards of tall reeds a body wades through: from how many metres off they give way to it, folding down below the eye and away
     * from it, the whole card from half as far (see `givingWay` in `surfaceMaterial.ts`).
     */
    givesWay?: number;
    /** Cards lit as their normals say from either face, so that grass seen from behind does not turn dark. */
    litFromAbove?: boolean;
    /**
     * The outside of a building that stands over its own rooms, such as its roof: it is lit by the open air the eye is
     * in, since the air over a room is that of the room.
     */
    outside?: boolean;
    /** Afloat on the pool, riding its swell and ripples (see `Surface.position` in `surfaceMaterial.ts`). */
    afloat?: boolean;
    /** A thin clear layer over the surface: a glaze, a lacquer, car paint. */
    clearcoat?: { amount: number; roughness: number };
    /**
     * An oily film over the surface, its colour running through the rainbow as the eye moves over it, as on
     * a soap bubble or a beetle's back. `thickness` is the film's range in nanometres.
     */
    iridescence?: { amount: number; thickness: Vec2 };
    /** Holes where the texture's alpha is low, seen from both sides: fences, leaves, grilles. */
    cutout?: boolean;
    /** Something thin lying on another surface, such as mould: it hides as much of that as its texture's alpha says, softly. */
    film?: true;
    /** A sheet with no back of its own, as a frond is: drawn from both sides. */
    thin?: boolean;
    /** Whether it throws the sun's shadow: always, unless it says not, or only `near` the eye (`world/nearby.ts`). */
    castShadow?: boolean | 'near';
    /** Too small and low for the floor's blurred mirror to show, which leaves it out. */
    unmirrored?: boolean;
    /**
     * How a step on it sounds, for floors not listed in `footstepSurfaces.ts`; left out, and not listed
     * there, it is never taken for the ground.
     */
    footstep?: FootstepSurface;
};

/**
 * Unlit and brighter than white, so it blooms. `luminance` scales `color` in linear HDR.
 * Daylight surfaces (sky, windows) dim with the sun of the zone the player is in.
 */
export type EmissiveSpec = Common & {
    kind: 'emissive';
    color: string;
    luminance: number;
    daylight?: boolean;
    /** Endlessly far off: its texture is laid across the sky by where one looks, wherever the surface stands. */
    afar?: true;
    /** A doorway onto the real bedroom, clearing out of its light as one comes near (see `materials/nodes/bedroomBeyond.ts`). */
    ontoBedroom?: true;
    /** The face of a ventilation fan: its blades turn over the glow (see `materials/nodes/fan.ts`). */
    fan?: boolean;
    /**
     * Molten rock: veins of fire wander through a dark crust, creeping across the ground or pouring down a wall.
     * As `coals`, lumps burning low, the heat breathing over them.
     */
    lava?: LavaFlow;
};

/**
 * Glass, `opacity` where it is looked through straight on. Glass with a `reflection` lies on the floor plane,
 * as a floor of glass: it mirrors what stands over it, and grows brighter and less clear as the look glances.
 * Glass `overSky` hangs in the open with the sky behind it: it stands in the frame's depth, so the sea of cloud
 * passes before it and behind it (`rendering/CloudSea.ts`).
 */
export type GlassSpec = {
    kind: 'glass';
    color: string;
    opacity: number;
    reflection?: StandardSpec['reflection'];
    /** How much it hides of what is behind it where it is looked along, for a pane in a window, which shows the sky instead. */
    glances?: number;
    overSky?: true;
    /** Set for the sea seen from the side: it sinks as that is let out (`design/draining.ts`). */
    drains?: true;
    /** How a step on it sounds, where it is walked on. */
    footstep?: FootstepSurface;
};

/**
 * Pool water. `clarity` from 0 (murky) to 1 (clear) sets how much of the basin shows through. The further below 0 it
 * is, the thicker the water is with mud.
 */
export type WaterSpec = {
    kind: 'water';
    color: string;
    clarity?: number;
    /**
     * Set for murky or running water under the open sky, and for black water underground: the colour of sky it
     * shows, and nothing else, so that no mirror of the place is drawn for it. Left out, it mirrors the room, and the
     * pale light of a hall where no mirror reaches.
     */
    sky?: string;
    /** Set where water with a `sky` mirrors the room all the same, as a flood in the dark does, and shows its sky only where no mirror reaches. */
    mirrorsRoom?: true;
    /** Set for the sea standing in a room: it sinks as that is let out (`design/draining.ts`). */
    drains?: true;
    /**
     * Set for dark water standing in rooms (`nodes/seaRooms.ts`): the `scum` that lies on it, how much of that there is, from 0 to
     * 1, and the `silt` hanging in it, all carried along as it runs.
     */
    film?: { scum: string; silt: string; amount: number };
};

/**
 * Glowing air: sunbeams through skylights, cones under lamps. Additive, soft at its silhouette and fading
 * towards the bottom of its texture coordinates. Daylight volumes fade with the sun. A `fleeting` beam stands
 * only while the sun is out through a break in the cloud (see `rendering/weather/sunBreaks.ts`).
 */
export type VolumeSpec = { kind: 'volume'; color: string; intensity: number; daylight?: boolean; fleeting?: true };

/**
 * Fire, drawn only by `MeshBatcher.flame`: tongues that lick and tear as they climb, on a card that turns to the
 * eye (see `flameMaterial.ts`). `color` and `luminance` are those of the light it gives.
 */
export type FlameSpec = { kind: 'flame'; color: string; luminance: number };

/**
 * What pours out of a chimney or a flare, drawn on the tube `addPlume` gives it: `smoke`, which hides what is
 * behind it and is lit by the sky of its place, or `fire`, `luminance` bright, as tall as its light is strong.
 */
export type PlumeSpec = { kind: 'plume' } & (
    | { substance: 'smoke'; color: string; opacity: number }
    | { substance: 'fire'; color: string; luminance: number }
);

/**
 * A sheet of falling water, `opacity` where it is thickest, lit by its place (see `fallsMaterial.ts`). `whiteness` is how many
 * times more of that light it throws back than a plain sheet, for water broken white by a long drop; 1 if omitted.
 */
export type FallsSpec = { kind: 'falls'; color: string; opacity: number; whiteness?: number };

/**
 * A wall that is not there: it shows what the sky would along each look, whatever stands behind it (see
 * `beyondMaterial.ts`). `color` is what is left of it from far off.
 */
export type BeyondSpec = { kind: 'beyond'; color: string };

export type MaterialSpec =
    StandardSpec | EmissiveSpec | GlassSpec | WaterSpec | FallsSpec | VolumeSpec | FlameSpec | PlumeSpec | BeyondSpec;

/** Whether a set's pixels were handed to another thread, which leaves it with none. */
const isGivenAway = ({ map }: TextureSet): boolean => map.pixels.length === 0;

/**
 * Wraps a texture generator so it runs once, on first use, for each texture detail it is asked at, and again only
 * once what it made was given away. At a detail below 1 what it made is halved, and only the half is kept: the
 * whole is never given away, and would stay as long as its worker.
 */
export const recipe = (create: TextureRecipe): TextureRecipe => {
    const cached = new Map<number, TextureSet>();
    return () => {
        const scale = currentTextureScale();
        let set = cached.get(scale);
        if (!set || isGivenAway(set)) {
            set = create();
            for (let size = scale; size < 1; size *= 2) set = halvedSet(set);
            cached.set(scale, set);
        }
        return set;
    };
};
