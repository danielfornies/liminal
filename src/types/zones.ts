import type { MaterialKey } from '../materials/materialCatalog';
import type { Vec3 } from './geometry';
import type { EdgeKind, FootstepSurface, ZoneId } from './world';

export const particleKinds = [
    'dust',
    'rain',
    'steam',
    'sand',
    'ash',
    'leaves',
    'fireflies',
    'seeds',
    'vapour',
    'drips',
    'veils',
    'embers',
    'snow',
    'spindrift',
    'mapleLeaves',
] as const;
/**
 * What drifts in the air around the player: dust in sunbeams, rain, steam, blown sand, falling ash, leaves
 * carried on the wind, fireflies, thistledown and grass seed, a humid vapour hanging in warm halls, drops
 * falling from a damp ceiling, veils of fine dust dragged along open ground, sparks rising off fires, falling
 * snow, spindrift, the lying snow a wind drags along the ground, or red maple leaves letting go one by one.
 */
export type ParticleKind = (typeof particleKinds)[number];

export const soundBeds = [
    'water',
    'hum',
    'buzz',
    'rain',
    'wind',
    'steam',
    'drone',
    'city',
    'fire',
    'birds',
    'clock',
    'techno',
    'machines',
    'surf',
] as const;
/** A looping ambience. Zones mix several at their own levels. */
export type SoundBed = (typeof soundBeds)[number];

/** The beds a zone mixes itself: all but the surf, which is heard by how far off the water is (`audio/surfHeard.ts`). */
export type ZoneBed = Exclude<SoundBed, 'surf'>;

/** How a zone is lit, fogged and graded. The player's surroundings blend between zones' atmospheres. */
export type Atmosphere = {
    fog: { color: string; densityPerMeter: number };
    /**
     * The sky dome; its horizon always melts into the fog colour. `share` is how much of a say an open place has in the sky
     * over its borders, 1 when left out: next to none where all it has of it is a crack. An indoor place has
     * hardly any, but for one with no roof in sight, which says so here.
     */
    sky: { zenithColor: string; stars: number; clouds: number; share?: number };
    hemisphere: { skyColor: string; groundColor: string; intensity: number };
    /** Sunlight, or moonlight, in lux-like three.js units. 0 turns its shadows off. */
    sun: { intensity: number; color: string };
    /** How strongly the open sky glows besides its `hemisphere`, in the same colours. Under a roof there is none. */
    environment?: { intensity: number };
    exposure: number;
    /**
     * How dark the place goes where no fixture reaches, from 0 (the fill above lights it everywhere) to 1
     * (only its lamps do). Defaults to 0.6 indoors and 0 outdoors.
     */
    darkness?: number;
    /** How much floors mirror the room, from 0 to 1. */
    reflection: { intensity: number };
    /**
     * The final image: `tint` multiplies each channel, `saturation` and `contrast` are factors around 1,
     * `vignette` darkens the borders from 0 to 1. `shade` multiplies only the shadows and middle tones,
     * fading out towards white, so dark corners take a colour of their own while the lights stay clean.
     * Left out, the shadows keep the colour of the light.
     */
    grade: { tint: Vec3; shade?: Vec3; saturation: number; contrast: number; vignette: number };
    /**
     * How thick each kind of particle hangs in the air, by kind. Each kind shows all its motes at the density
     * `particleLooks` gives it (`rendering/weather/particleLooks.ts`). Rain is how thick it falls in a
     * downpour: it falls only as hard as the weather rains (`design/weather.ts`), coming and going in showers.
     */
    particles: Partial<Record<ParticleKind, number>>;
    /** The weather felt in the place. Left out, it is still and mild. */
    weather?: Weather;
    /**
     * How much of an endless structure stands where the place's sky would be, from 0 to 1: storeys of slab
     * and colossal pylons going on past the last stand-in, overhead and underfoot, into the haze. Left out,
     * there is only sky.
     */
    beyond?: number;
    /**
     * How much of a city without end stands over the place's roofs, from 0 to 1: towers stacked storey on storey out of
     * sight, and megablocks whose undersides roof whole districts, all hung with neon (`rendering/cityBeyond.ts`). The
     * sky still shows between them. Left out, there is none.
     */
    cityBeyond?: number;
    /**
     * How much of a sea of cloud lies over the land below, from 0 to 1: heaped cumulus with flat bases a
     * little above the land, drifting on the wind, the land showing far below through its gaps
     * (`rendering/CloudSea.ts`). Left out, there is none.
     */
    cloudSea?: number;
    /**
     * How bright an aurora of blood red hangs in the sky, from 0 to 1: curtains of light rippling high over
     * the place (`rendering/SkyDome.ts`). Left out, there is none.
     */
    aurora?: number;
    /**
     * How bright an aurora of the far north hangs in the sky, from 0 to 1, green at its hems and violet above, on
     * the nights the weather lets it (`WeatherTraits.aurora`). Left out, there is none.
     */
    polarAurora?: number;
    /**
     * How much snow lies on whatever faces the sky there, from 0 to 1 (`materials/nodes/snowCover.ts`). It thins
     * out across the border into the next place. Left out, there is none.
     */
    snowCover?: number;
    /**
     * How thick the smog hangs over the place, from 0 to 1: a ceiling of filth that chimneys go up into and are lost
     * in (`materials/nodes/smog.ts`). Left out, there is none.
     */
    smog?: number;
    /**
     * How far the sun comes out now and then, from 0 to 1, over a place dimmer than the day: it lights the ground
     * in patches and stands in beams for half a minute (`rendering/weather/sunBreaks.ts`). Left out, it never does.
     */
    sunBreaks?: number;
    /**
     * How far a place under a roof lets in the weather and the hours all the same, from 0 to 1, as a hall with its side gone
     * does. Places in the open air take all of both without it.
     */
    openAir?: number;
    /**
     * Whether the place keeps the hours of the dream's one clock (`design/hours.ts`), so evening comes to it, and night,
     * or stays for ever in its long gold evening. Or it keeps them `overhead`, sunk so deep that the light only ever falls
     * straight in: the sun's until it sinks behind the walls, then the moon's. Left out, the sun stands high over it.
     */
    hours?: true | 'gold' | 'overhead';
    /**
     * How thickly the air catches the sun, from 0 to 1, so that whatever stands in its light cuts it into shafts
     * (`rendering/SunShafts.ts`). Left out, it does not.
     */
    sunShafts?: number;
    /** The sea that whatever lies under its level there is drowned in (`rendering/sea/`), and the colour of its water. */
    sea?: { color: string };
};

/**
 * Weather, each from 0 to 1: `wind` is how much of the wind reaches the place (open ground all of it, a
 * street between tall façades some, indoors none), and so how hard its leaves stir and what drifts in
 * the air is carried, and how loud it blows; `heat`, how strongly the air shimmers over hot ground far
 * off; `mist`, how thickly steam rises off its pools.
 */
export type Weather = { wind?: number; heat?: number; mist?: number };

/**
 * What a zone sounds like: ambience levels from 0 to 1, how loud its rooms' echo is, and how often something stirs. The
 * `rain` bed is its level in a downpour, heard only as hard as the weather rains.
 */
export type Soundscape = {
    beds: Partial<Record<ZoneBed, number>>;
    reverb: number;
    /** Distant unexplained sounds per minute. */
    eventsPerMinute: number;
};

export const facadeStyles = [
    'court',
    'souk',
    'fair',
    'city',
    'backs',
    'slab',
    'estate',
    'plant',
    'suburb',
    'home',
    'premises',
    'farm',
    'garden',
    'gable',
    'lodge',
    'cabin',
    'temple',
    'store',
    'office',
    'seawall',
    'minster',
] as const;
/**
 * The buildings an outdoor zone's walls are dressed as, house by house: an old quarter of plastered
 * houses, arched doors and towers in the desert, the shopfronts and gabled houses of a small town, a
 * city's blocks of flats over shops, the plain backs of the same blocks, the arcaded slabs of a megacity,
 * the panel blocks of an estate, a mountain of plant with chimneys going up out of it, the backs of the
 * houses a back garden belongs to, the plaster wall of a Japanese garden under its own
 * small roof, a wall of concrete against the sea, cut into blades, or a cathedral's buttresses and gables.
 */
export type FacadeStyle = (typeof facadeStyles)[number];

/**
 * How the walls of a hall lean in over it on their way to the ceiling: from `rise` metres below the
 * ceiling to `reach` metres in from the wall. `straight` leans in one slope, as battered stone or raked
 * concrete; `barrel` curves over into the ceiling as a vault does; `pointed` climbs in a steep arc that
 * meets the ceiling at an angle, as the halves of a pointed vault meet. A pointed lean rises at least as
 * far as it reaches.
 */
export type WallLean = { shape: 'straight' | 'barrel' | 'pointed'; rise: number; reach: number };

export const wallOrders = [
    'classical',
    'colossal',
    'panelled',
    'stepped',
    'fins',
    'buttressed',
    'ribbed',
    'thermae',
    'gothic',
    'aureate',
] as const;
export const wallTrims = ['timber', 'skirting', 'shadowGap', 'tiledBase', 'kerb', 'vinylBase'] as const;
/**
 * The plain trim a zone's rooms take at the foot of their walls where it has no `order`:
 * - `timber`: a timber skirting, a picture rail and a plaster cornice, as a house has.
 * - `skirting`: a low skirting board in the wall's lower finish.
 * - `shadowGap`: a dark reveal along the foot, as a white cube or a club has in place of a skirting.
 * - `tiledBase`: a thin tiled upstand, as a wet room has.
 * - `kerb`: a stout concrete or stone plinth that shields the wall from trolleys and wheels.
 * - `vinylBase`: a dark rubber base, as a school or shop has.
 */
export type WallTrim = (typeof wallTrims)[number];

/**
 * How the walls of a zone's rooms are worked: in mouldings round every room, partitions included, and bay
 * by bay in a hall:
 * - `classical`: pilasters on bases under gilded capitals, a panelled dado and an entablature.
 * - `colossal`: the same twice as large, with a round-headed window high in every bay over a panel of marble.
 * - `panelled`: timber panelling to the dado rail, a picture rail and a crown cornice.
 * - `stepped`: tall niches sunk in stepped reveals between broad plain piers, under a deep cavetto.
 * - `fins`: deep cast fins, a shadow gap along the foot and a downstand beam along the top.
 * - `buttressed`: colossal stepped buttresses slit with seams of cold light, and ledges between them.
 * - `ribbed`: brick ribs across the vault on piers, and a brick string course where it springs.
 * - `thermae`: great blind arches between tiled piers, and a band of mosaic along their imposts.
 * - `gothic`: clusters of shafts rising to ribs across the vault, a lancet of stained glass in every bay.
 * - `aureate`: the same in white stone and gold, its lancets full of a light with no source.
 */
export type WallOrder = (typeof wallOrders)[number];

/**
 * How a zone softens the box of its rooms. Where two solid walls meet, the corner rounds off over
 * `cornerRadius` metres. Indoors, `ceilingCove` curves the walls into the ceiling and `floorCove` into
 * the floor, each over that many metres. With `arches`, wide openings to or from the zone get an arched
 * head. Outdoors, `facade` dresses the walls as fronts of buildings. Left out, edges stay sharp and walls plain.
 *
 * A hall is a room no walls of its own divide. In a hall, the walls `lean` in over it in place of the
 * ceiling cove, and the zone's `order` raises its bays along them. Every room indoors takes the order's
 * mouldings; rooms off a corridor keep the cove.
 *
 * Without an `order`, `trim` runs a plain skirting round every indoor room, partitions included.
 *
 * `edgeRadius` rounds the arris of what the zone builds, in metres: the jambs of bare openings, square
 * columns and piers, as bullnosed plaster, worn stone or eased concrete. `propEdgeRadius` eases the edges
 * of the furniture and fittings in its rooms, more where they are moulded, polished or upholstered rather
 * than cut; left out, they are eased by a centimetre, since nothing made is quite sharp.
 *
 * Open land with `crags` has no walls: where an edge is closed, a ridge of living rock stands along it, between
 * its two heights in metres (see `construction/elements/crags.ts`). A `border` stands there the same way, low
 * enough to see over or grown from the land itself.
 */
export type ZoneForm = {
    cornerRadius?: number;
    ceilingCove?: number;
    floorCove?: number;
    arches?: boolean;
    facade?: FacadeStyle;
    lean?: WallLean;
    order?: WallOrder;
    trim?: WallTrim;
    edgeRadius?: number;
    propEdgeRadius?: number;
    crags?: { height: [number, number] };
    border?: LandBorder;
};

/**
 * What stands along a closed edge of open land in place of a wall, toward a neighbour under the sky: a grassy
 * bank with a drystone wall and a hedge along it, a stand of corn, a long bank grown over with
 * flowers, iron railings on a low wall, a bank of mud and roots, one of slag round the open yards of the works
 * (`design/groundBanks.ts`), or a railing between white posts, low enough to lean on, where a terrace ends
 * (`design/cliffs.ts` says where that is, and where the cliff itself stands instead). `cliff` stands only between
 * two rooms of the one zone, where the rock both are cut from runs on across the edge, so nothing is built there at all
 * (`construction/elements/landBorders.ts`).
 */
export type LandBorder =
    'hedgebank' | 'corn' | 'flowerbank' | 'railings' | 'cliff' | 'mire' | 'slagbank' | 'terraceRail';

/** What land a wall is of, where it is the land itself (`construction/landCrest.ts`). */
export type LandWall = 'rock' | 'earth' | 'hedge';

/** What a zone's shell is made of: its floor, its ceiling, and its walls below and above the wainscot. */
export type ZoneMaterials = {
    floor: MaterialKey;
    ceiling: MaterialKey;
    wallLower: MaterialKey;
    wallUpper: MaterialKey;
};

/**
 * Another way a zone is finished: its materials, and where the wing sits under a light of its own, the
 * colour of that light (`Atmosphere.grade`). Left out, it keeps the zone's.
 */
export type ZoneFinish = ZoneMaterials & {
    grade?: Pick<Atmosphere['grade'], 'tint' | 'shade'>;
    /** For a zone that is another place altogether under a finish, as the sea's shores and a church's basilica are: what else it changes. */
    place?: Partial<
        Pick<ZoneDefinition, 'atmosphere' | 'ceilingHeight' | 'form' | 'footsteps' | 'soundscape' | 'wainscotHeight'>
    >;
};

export type ZoneDefinition = {
    label: string;
    /** Fill on the minimap. */
    mapColor: string;
    /** The zone it is one place with to the dreamer, as the yards are with the works: chosen with it, under its name. */
    partOf?: ZoneId;
    /** Outdoor zones have no ceiling: their walls rise as façades `ceilingHeight` tall, open to the sky. */
    enclosure: 'indoor' | 'outdoor';
    /**
     * Its chunks hang in the air over land of `land`, which falls away `depth` metres below where it would
     * lie, from the side of a neighbour on the ground to a chunk in. Where two such chunks meet, no edge wall
     * stands between them: their ways' own railings keep anyone from the drop.
     */
    aloft?: { land: MaterialKey; depth: number };
    ceilingHeight: number;
    /** Where wall tiles (or a skirting board) give way to the upper finish. */
    wainscotHeight: number;
    materials: ZoneMaterials;
    /**
     * Other ways the same place is finished: a wing of it may be done out in one of these instead of
     * `materials` (see `design/finishes.ts`), so the offices are carpet here and linoleum there. Open land
     * keeps its own ground under every finish, so its fields never change at a line.
     */
    finishes?: readonly ZoneFinish[];
    form?: ZoneForm;
    /** Rolling ground: the highest a dune or hill rises, in metres. Flat when left out. */
    terrain?: {
        amplitude: number;
        /** Set where the ground lies in the long waves of the downs, with their brooks and paths (`design/downland.ts`). */
        wold?: true;
        /** Set where great dunes stand on it, but for round the landmarks between them (`design/desertland.ts`). */
        erg?: true;
        /** Set where the ground is swamp: mud and standing water to wade (`design/mire.ts`). */
        mire?: true;
    };
    /** Relative odds of each opening kind on an edge between two chunks of this zone. */
    edges: Partial<Record<EdgeKind, number>>;
    /**
     * How wide a door between two chunks of this zone is, in metres, when it opens at the middle of the edge
     * instead of anywhere along it: a corridor that meets every neighbouring chunk's corridor.
     */
    centredDoorWidth?: number;
    footsteps: FootstepSurface;
    soundscape: Soundscape;
    atmosphere: Atmosphere;
};
