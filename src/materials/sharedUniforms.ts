import {
    Color,
    Data3DTexture,
    DataArrayTexture,
    DataTexture,
    DepthTexture,
    HalfFloatType,
    LessEqualCompare,
    LinearFilter,
    Matrix4,
    RenderTarget,
    Vector2,
    Vector3,
    Vector4,
} from 'three';
import { cubeTexture, renderGroup, texture, texture3D, uniform, uniformArray } from 'three/tsl';
import { CubeRenderTarget } from 'three/webgpu';
import { windowPaletteIds, windowPalettes } from '../shared/windowDesign';

/** The light field's slots, one a chunk: `lightFieldConfig.slots` squared. */
const lightFieldSlotCount = 100;

/** The level `u_seaRooms` holds for a chunk with no water standing in it: under everything there is. */
export const noSea = -1e4;

/** Spots lit at once around the player, four vectors each. */
export const spotCount = 16;

/**
 * The map of which spots may light each square of the ground round the player, `across` squares of `cellMeters` a side:
 * a surface goes through those of its square alone.
 */
export const spotGround = { across: 48, cellMeters: 2 } as const;

/** The most lamps near the player that light surfaces at once: see `FixtureLights`. */
export const lampCount = 8;

/** The lamps that throw small shadows past what stands near a surface at once: see `ContactShadows`. */
export const contactShadowLights = 3;

/** Rooms along each side of the atlas of their sheens, one a chunk, wrapping: see `RoomSheens`. */
export const roomSlotsAcross = 8;

/** A texture of one texel holding `texel`, until the real one is made. */
const placeholder = (texel: [number, number, number, number]): DataTexture => {
    const image = new DataTexture(new Uint8Array(texel), 1, 1);
    image.needsUpdate = true;
    return image;
};

const placeholderVolume = (): Data3DTexture => {
    const volume = new Data3DTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1);
    volume.needsUpdate = true;
    return volume;
};

const placeholderLayers = (): DataArrayTexture => {
    const layers = new DataArrayTexture(new Uint8Array(4), 1, 1, 1);
    layers.minFilter = LinearFilter;
    layers.magFilter = LinearFilter;
    layers.needsUpdate = true;
    return layers;
};

/** A depth texture read by comparison, as the sun's shadow map is, until the real one is drawn. */
const comparingDepth = (): DepthTexture => {
    const depth = new DepthTexture(1, 1);
    depth.compareFunction = LessEqualCompare;
    // Held by a target, it is known to have one sample: three.js takes a loose one to have as many as the view,
    // and the shaders built on it, such as the sunbeams', fail.
    new RenderTarget(1, 1, { depthTexture: depth });
    return depth;
};

const sharedNumber = (value: number) => uniform(value).setGroup(renderGroup);
const sharedVector3 = (value: Vector3) => uniform(value).setGroup(renderGroup);
const sharedVector4 = (value: Vector4) => uniform(value).setGroup(renderGroup);
const sharedMatrix = (value: Matrix4) => uniform(value).setGroup(renderGroup);
const sharedArray = (values: Vector4[]) => uniformArray<'vec4'>(values, 'vec4').setGroup(renderGroup);

const roomVectors = () => Array.from({ length: roomSlotsAcross ** 2 }, () => new Vector4(0, 0, 0, 0));

/** What the floors, the looking-glasses and glossy surfaces mirror. */
const mirrorUniforms = () => ({
    /** The floors' shared mirror image: see `PlanarReflection`. */
    u_reflectionMap: texture(placeholder([0, 0, 0, 255])),
    /** World position to reflection texture coordinates. */
    u_reflectionMatrix: sharedMatrix(new Matrix4()),
    /** From 0 to 1; 0 while no reflection was rendered this frame. */
    u_reflectionIntensity: sharedNumber(0),
    /** World height of the mirror plane: floors far above or below it show no reflection. */
    u_reflectionHeight: sharedNumber(0),
    /** How far under that plane the mirror's camera lies while it draws, in metres; 0 in every other view (see `nodes/floorMirror.ts`). */
    u_mirrorEyeDepth: sharedNumber(0),
    /** The room round the nearest looking-glass, seen from in front of it: see `MirrorProbe`. */
    u_mirrorMap: cubeTexture(new CubeRenderTarget(1, { type: HalfFloatType }).texture),
    /** World position the room was seen from. */
    u_mirrorProbe: sharedVector3(new Vector3()),
    /** World corners of the box the room is taken as; a mirror outside it shows none of it. */
    u_mirrorBoxMin: sharedVector3(new Vector3(1e9, 1e9, 1e9)),
    u_mirrorBoxMax: sharedVector3(new Vector3(-1e9, -1e9, -1e9)),
    /** How each chunk's room looks from a fixed point in it, a strip a room: see `RoomSheens`. */
    u_roomAtlas: texture(placeholder([0, 0, 0, 0])),
    /** Texels a strip is tall. */
    u_roomTexels: sharedNumber(1),
    /** Where each room was seen from, and how far its sheen has come in, from 0 to 1. */
    u_roomProbes: sharedArray(roomVectors()),
    /** World corners of the box each room is taken as. */
    u_roomBoxesMin: sharedArray(roomVectors()),
    u_roomBoxesMax: sharedArray(roomVectors()),
});

/** The sea, where a bay of it lies near (see `rendering/sea/`). */
const seaUniforms = () => ({
    /**
     * The world height of the sea between its waves, how far it has come into view, from 0 to 1, whether the eye is under it, 0
     * or 1, and how hard it swells, 1 in an ordinary wind.
     */
    u_sea: sharedVector4(new Vector4(0, 0, 0, 1)),
    /**
     * Which way is out to sea where the eye is, along `x` and `z`, how many metres out from the waterline the eye is, and
     * how far the day is shut out from it, from 0 to 1, by the door of a lock.
     */
    u_seaOutward: sharedVector4(new Vector4()),
    /** The way out to the great wave, along `x` and `z`, and how far it has come into view, from 0 where there is none to 1. */
    u_greatWave: sharedVector3(new Vector3()),
    /**
     * How the shore gives before the great wave (`design/shoreGives.ts`): the way out to it along `x` and `z`, the seconds since it set
     * out, 0 while it has not, and how hard the ground shakes, from 0 to 1.
     */
    u_shoreGives: sharedVector4(new Vector4(0, 1, 0, 0)),
    /**
     * How far out it has drawn a boat, in metres; where the white water before it stands, in metres from the world's origin that same way,
     * and how high.
     */
    u_shoreDrawn: sharedVector3(new Vector3()),
    /** The light its water scatters just under the surface, in the water's own colour. */
    u_seaLight: sharedVector3(new Vector3()),
    /**
     * How the sky over it is met in the water where the eye is (`design/seaWaters.ts`): how plainly the sun stands in it in
     * beams, about 1 at noon and 0 under cloud; how much murk hangs there; and how hard it rains on it, from 0 to 1.
     */
    u_seaSky: sharedVector3(new Vector3(1, 1, 0)),
    /** What a metre of the water where the eye is takes of each colour of the light coming down in it. */
    u_seaSwallows: sharedVector3(new Vector3(0.3, 0.13, 0.122)),
    /**
     * The specks in the water (see `MarineSnow`): their colour against its light, and how far they shine by themselves; then
     * how many metres they have sunk since the world began, how large they are, and how many of them there are, from 0 to 1.
     */
    u_seaMotes: sharedVector4(new Vector4(1, 1, 1, 0)),
    u_seaMotesFall: sharedVector3(new Vector3(0, 1, 1)),
    /**
     * How deep the sea is round the player, in metres, below 0 on dry land and wherever it has no business to be; how
     * far out from the waterline it is; and which way is out, along `x` and `z`. See `SeaChart`.
     */
    u_seaChart: texture(placeholder([0, 0, 0, 0])),
    /**
     * How far the tide has sunk under the sea's level at rest, and how far out it has drawn its edge (see `Tide`); and
     * how far out the abyss begins. All in metres.
     */
    u_seaTide: sharedVector3(new Vector3(0, 0, 95)),
    /** How far the sea standing in rooms has sunk since it came into them, in metres (`design/draining.ts`). */
    u_drained: sharedNumber(0),
    /**
     * The dark water standing in the chunk in each slot of the light field: the world point it drains to in `xy`, how fast in `z`,
     * in metres a second, or below 0 where it never sinks, and the world height it stands at as built in `w`. See `SeaRooms`.
     */
    u_seaRooms: sharedArray(Array.from({ length: lightFieldSlotCount }, () => new Vector4(0, 0, -1, noSea))),
    /**
     * Whether any stands near, 0 or 1; how far over its level now it has stood of late, in metres, where all is still wet; and how
     * stirred it is by going out or coming in, from 0 to 1. `w` is how many metres from the door the first wave of it has got
     * where it comes in, and 0 otherwise.
     */
    u_seaIndoors: sharedVector4(new Vector4(0, 0, 0, 0)),
    /** The door it goes out by, or below 0 comes in by, while it does: its world `x` and `z`, how fast, and how far off that is felt. */
    u_seaDraw: sharedVector4(new Vector4(0, 0, 0, 1)),
    /** The rooms that is felt in: the world `x` and `z` of their least corner, and of their greatest. */
    u_seaDrawRooms: sharedVector4(new Vector4(0, 0, 0, 0)),
    /** How many metres it has drawn along what lies on the water since each round of that was laid: see `SeaRooms`. */
    u_seaDrawn: sharedVector4(new Vector4(0, 0, 0, 0)),
    /** Where that chart lies: its least world x and z, and one over its size. */
    u_seaWindow: sharedVector4(new Vector4(1e9, 1e9, 1, 0)),
    /** The lace of foam, a smooth unevenness, and the slope of fine ripples, repeating: see `seaPattern.ts`. */
    u_seaPattern: texture(placeholder([0, 128, 128, 128])),
});

/** The hour of the dream's clock where the player is (see `DayClock`): factors on a place's own light, all 1 by day. */
const hourUniforms = () => ({
    /** On the sky and ground fill, and on the sun or, by night, the moon. */
    u_hourFill: sharedVector3(new Vector3(1, 1, 1)),
    u_hourSun: sharedVector3(new Vector3(1, 1, 1)),
    /** On the haze; `w` is what is left of the cloud. */
    u_hourHaze: sharedVector4(new Vector4(1, 1, 1, 1)),
    /**
     * The hour and the weather together on the fill, the sun and the haze of an open place, worked out once a frame for
     * the surfaces, which read the air many times over (`foldHour` in `weatherAir.ts`).
     */
    u_openFill: sharedVector3(new Vector3(1, 1, 1)),
    u_openSun: sharedVector3(new Vector3(1, 1, 1)),
    u_openHaze: sharedVector3(new Vector3(1, 1, 1)),
    /** On the sky overhead; `w` is the stars it adds. */
    u_hourZenith: sharedVector4(new Vector4(1, 1, 1, 0)),
    /** The light the sun has left low in the sky, on the side `u_sunsetWay` points, a unit vector along `x` and `z`. */
    u_hourGlow: sharedVector3(new Vector3(0, 0, 0)),
    /** The red and pink over that; `w` is how much thin high cloud is out to catch it. */
    u_hourBlush: sharedVector4(new Vector4(0, 0, 0, 0)),
    /** The rays of a low sun, over the sky. */
    u_hourRays: sharedVector3(new Vector3(0, 0, 0)),
    u_sunsetWay: uniform(new Vector2(0, 1)).setGroup(renderGroup),
    /** How plainly the moon stands where the sun does by day, from 0 to 1. */
    u_moon: sharedNumber(0),
});

/**
 * What every shader of the world reads, as TSL nodes: one set shared by all materials, so a value set here
 * reaches them all, uploaded once a render. Scalars, vectors and textures change through `.value`; the
 * arrays through `.array`, in place. A texture starts as a placeholder of the same kind as the real one,
 * which its owner sets before anything is drawn.
 */
export const createSharedUniforms = () => ({
    u_time: sharedNumber(0),
    ...mirrorUniforms(),
    ...seaUniforms(),
    ...hourUniforms(),
    /** Strength of daylight where the player is, about 0 at night to 1 under a clear sun. */
    u_daylight: sharedNumber(1),
    /** Unit vector towards the sun, or by night the moon. */
    u_sunDirection: sharedVector3(new Vector3(0, 1, 0)),
    u_sunColor: uniform(new Color(1, 1, 1)).setGroup(renderGroup),
    /** The depth the sun sees from above, for what stands in its light: see `AtmosphereRig`. */
    u_sunShadow: texture(comparingDepth()),
    /** The sun's light that the air where the eye is catches, which hangs in shafts (see `SunShafts`): black where it does not. */
    u_sunShafts: sharedVector3(new Vector3(0, 0, 0)),
    /**
     * World position to the sun's shadow map coordinates and depth. All zeros until the sun's shadows are
     * first drawn, so whatever reads them stays dark until then.
     */
    u_sunShadowMatrix: sharedMatrix(new Matrix4().makeScale(0, 0, 0)),
    /**
     * The pools' water simulated round the player (`WaterSurface`): its slope along `x` and `z`, its height in
     * metres and its foam. Still water until it is first stepped.
     */
    u_waterSurface: texture(placeholder([0, 0, 0, 0])),
    /** Where the pools lie in that window: each texel's water depth in metres, its surface height, and 1 if water. */
    u_waterMask: texture(placeholder([0, 0, 0, 0])),
    /** Where that window lies: its least world x and z, one over its size, and the metres a texel spans. */
    u_waterWindow: sharedVector4(new Vector4(1e9, 1e9, 1, 1)),
    /** Someone wading: `x`, `z` in world metres and how hard the water churns around their legs, 0 when nobody wades. */
    u_wader: sharedVector4(new Vector4(0, 0, 0, 0)),
    /** How the wader moves through the water along `x` and `z`, in metres a second, and how much of them is in it. */
    u_waderFlow: sharedVector4(new Vector4(0, 0, 0, 0)),
    /** How the fixtures' light spreads around the player: see `LightField`. */
    u_lightField: texture3D(placeholderVolume()),
    /** The light field's wrapping width in metres, its bottom, its layer count and its light range. */
    u_lightFieldSpan: sharedVector4(new Vector4(160, -12, 36, 4)),
    /** Scales the fixtures' fill light from the light field. */
    u_lightFieldStrength: sharedNumber(1),
    /**
     * The floor plane of the chunk in each slot of the light field: every chunk's cells are baked from its own
     * floor up, so a sunken wing and a raised one each get the whole range.
     */
    u_lightFieldLevels: uniformArray<'float'>(new Array<number>(lightFieldSlotCount).fill(0), 'float').setGroup(
        renderGroup,
    ),
    /** Top-down map of the walls around the player, wrapping like the light field: see `occlusionConfig`. */
    u_lightOcclusion: texture(placeholder([0, 0, 0, 0])),
    /**
     * The lamps nearest the player, two vectors each: where one burns and how far it shines in metres, 0 while it is
     * out, then its colour times its strength and how far it spreads through the light field.
     */
    u_lamps: sharedArray(Array.from({ length: lampCount * 2 }, () => new Vector4())),
    /** How many of `u_lamps` to go through: no lamp past these burns. */
    u_lampsLit: sharedNumber(0),
    /** How far each lamp reaches past the walls around it, a tile a lamp: see `PointReach`. */
    u_pointReach: texture(placeholder([0, 0, 0, 0])),
    /**
     * How much of each of the lamps chosen for them is shadowed at each point of the last frame's view, in
     * `r`, `g`, `b`, and how far off that point lay along the view, in `a`: see `ContactShadows`.
     */
    u_contactMask: texture(placeholder([0, 0, 0, 0])),
    /** Which channel of `u_contactMask` holds each lamp's shadows, by its place in `u_lamps`; -1 for none. */
    u_contactChannels: uniformArray<'float'>(new Array<number>(lampCount).fill(-1), 'float').setGroup(renderGroup),
    /** Whose shadows each channel of `u_contactMask` holds, by its place in `u_lamps`; -1 for nobody's. */
    u_contactOwners: sharedVector3(new Vector3(-1, -1, -1)),
    /** World position to the last frame's clip space, which `u_contactMask` covers. */
    u_contactViewProjection: sharedMatrix(new Matrix4()),
    /** How dark those shadows fall, from 0 to 1; 0 until the first is found, and while they are off. */
    u_contactStrength: sharedNumber(0),
    /** The spots nearest the player, four vectors each: see `SpotLights`. */
    u_spots: sharedArray(Array.from({ length: spotCount * 4 }, () => new Vector4(0, 0, 0, -1))),
    /** The map of {@link spotGround}: a bit for each spot in every square, two squares to a number. */
    u_spotSquares: uniformArray<'uvec4'>(
        Array.from({ length: spotGround.across ** 2 / 8 }, () => new Vector4(0, 0, 0, 0)),
        'uvec4',
    ).setGroup(renderGroup),
    /** Where that map's corner stands, `x` and `z`, and in `z` the bits of every spot there is, for surfaces off the map. */
    u_spotGround: sharedVector3(new Vector3()),
    /**
     * The dark that follows (see `nodes/followingDark.ts`): the way it comes on, `x`, `z`, how far along that its
     * front stands in the world, and how dark it is behind it, 0 while there is none.
     */
    u_followingDark: sharedVector4(new Vector4(1, 0, 0, 0)),
    /**
     * The dark that stands in the tunnel a wolf waits in (`Lair`): the middle of it on the floor plane, and the unit vector
     * out of its mouth; then how far it reaches to either side and along the tunnel from there, the world height it lies
     * under in its middle, and 1 while there is such a tunnel near, or 0.
     */
    u_lairDark: sharedVector4(new Vector4(0, 0, 0, 1)),
    u_lairReach: sharedVector4(new Vector4(1, 1, 0, 0)),
    /** How much higher it reaches for every metre further in. */
    u_lairRise: sharedNumber(0),
    /** The one lamp gone dim (see `nodes/tiredLamp.ts`): where its light is, and how much of its glow is left. */
    u_tiredLamp: sharedVector4(new Vector4(0, 1e6, 0, 1)),
    /** The colours of the great windows' glass, linear, six a palette: see `nodes/stainedLight.ts`. */
    u_windowPalettes: sharedArray(
        windowPaletteIds.flatMap((id) =>
            [...windowPalettes[id].stops, ...windowPalettes[id].accents].map((hex) => {
                const { r, g, b } = new Color(hex);
                return new Vector4(r, g, b, 1);
            }),
        ),
    ),
    /** The air around the player, layer by layer: see `AtmosphereMap`. */
    u_atmosphere: texture(placeholderLayers()),
    /**
     * The air the sky shows, coarse and soft over the same window: haze, zenith, sun with cloud cover, and the
     * structure beyond with the sea of cloud and the height of its base.
     */
    u_skyAir: texture(placeholderLayers()),
    /** The most of a sea of cloud anywhere in `u_skyAir`, from 0 to 1: 0 where none lies near (see `CloudSea`). */
    u_cloudSeaNear: sharedNumber(0),
    /** The atmosphere map's world corner `x`, `z`, its width in metres, and how fast haze thins with height. */
    u_atmosphereWindow: sharedVector4(new Vector4(0, 0, 1, 0)),
    /**
     * How thick the haze is where the player stands, per metre: glowing air and particles fade into it with
     * their distance from the eye, as exponential-squared fog (see `fadeIntoHaze`).
     */
    u_fogDensity: sharedNumber(0.02),
    /** The haze of the view being drawn, marched once for everything in it, where the GPU can hold it: see `HazeGrid`. */
    u_hazeGrid: null as ReturnType<typeof texture3D> | null,
    /** How many metres round the eye the haze is kept out of, in a cabin with the weather outside (see `world/Shelter.ts`). */
    u_shelteredReach: sharedNumber(0),
    /** World height the haze thins above: the floor the player has lately stood on, followed slowly. */
    u_hazeBase: sharedNumber(0),
    /**
     * The weather now (see `rendering/weather/wind.ts`): the unit vector the wind blows towards in `x`, `y`
     * (world x, z), how hard it rains, as a share of a downpour, in `z`, and how hard it blows in `w`, 1 as usual.
     */
    u_weather: sharedVector4(new Vector4(1, 0, 1, 1)),
    /** What the wind turns about: a world point `x`, `z`, how far along the wind it lies and how far across (`WindPivot`). */
    u_windPivot: sharedVector4(new Vector4(0, 0, 0, 0)),
    /** What the weather does to the open air (see `WeatherTraits`): `fill`, `sun`, `haze` and `hazeFloor`. */
    u_weatherAir: sharedVector4(new Vector4(1, 1, 1, 0)),
    /** The weather's `hazeTint`, and the cloud cover it adds. */
    u_weatherHaze: sharedVector4(new Vector4(1, 1, 1, 0)),
    /** The weather's `gustiness`, how much the haze swells and thins in banks, and how far the air has drifted, `x`, `z`. */
    u_weatherWind: sharedVector4(new Vector4(1, 0, 0, 0)),
    /** How far the walls of fog have drifted, `x`, `z`, and how far the weather gathers its haze into them, from 0 to 1. */
    u_fogWalls: sharedVector3(new Vector3()),
    /** How far the clouds have drifted on the wind, `x`, `z`, and how far they have reshaped: see `cloudConfig`. */
    u_cloudDrift: sharedVector3(new Vector3()),
    /** Lightning: the unit vector `x`, `z` towards the strike, how near it is from 0 to 1, and how bright it flashes now. */
    u_weatherFlash: sharedVector4(new Vector4(1, 0, 0, 0)),
    /** The bolt of the last strike: the two ends of it, each in radians beside the way to the strike and over the horizon. */
    u_bolt: sharedVector4(new Vector4()),
    /** That bolt's own seed, how bright it is against the flash, its width in radians, and how high the strike lit the sky. */
    u_boltLook: sharedVector4(new Vector4(0, 0, 0.002, 0.1)),
    /**
     * Where the last strike fell among the endless structure (`rendering/structureStrikes.ts`): the middle of its bolt in the world, and how many
     * metres off over the ground that is, 0 where it fell anywhere else.
     */
    u_struck: sharedVector4(new Vector4()),
    /** The storm clouds over the horizon as last drawn, and as next (see `Thunderheads`). */
    u_thunderheads: texture(placeholder([0, 0, 0, 0])),
    u_thunderheadsNext: texture(placeholder([0, 0, 0, 0])),
    /** How plainly those clouds show, from 0 to 1, and how far the sky has passed from the one picture to the next. */
    u_thunder: sharedVector4(new Vector4()),
    /**
     * The front the next weather comes on behind (`weather/fronts.ts`): the unit vector `[x, z]` towards it, how far it has
     * come, from 0 on the horizon to 1 here, and how plainly it shows. Then its colour against the haze's, and 1 in `w`
     * where it is a shelf of cloud.
     */
    u_front: sharedVector4(new Vector4()),
    u_frontLook: sharedVector4(new Vector4(1, 1, 1, 0)),
    /** How far the haze of the open air is lit as mist by the sky's fill, from 0 to 1 (`hazeGlow`). */
    u_weatherGlow: sharedNumber(0),
    /** The works' smog round the eye (see `nodes/smog.ts`): how much of it hangs there, from 0 to 1, and the height of the land it hangs over. */
    u_smog: uniform(new Vector2()).setGroup(renderGroup),
    /** How far the sun is out through a break in the cloud where the player is, from 0 to 1 (see `sunBreaks.ts`). */
    u_sunBreak: sharedNumber(0),
    /** How much mist lies low over the ground of the open air, from 0 to 1 (`groundMist`). */
    u_groundMist: sharedNumber(0),
    /**
     * How soaked whatever lies in the rain near the player is, from 0 to 1: it soaks up as the rain falls and
     * dries slowly once it stops. 0 where no rain falls near, so surfaces skip all their rain work there.
     */
    u_rainSoak: sharedNumber(0),
    /** The most snow lying anywhere near the player, from 0 to 1: 0 where none lies, so surfaces skip its work. */
    u_snowNear: sharedNumber(0),
    /** How brightly the weather lets an aurora of the far north show, from 0 to 1 (`WeatherTraits.aurora`). */
    u_polarAurora: sharedNumber(0),
    /**
     * How far the player is in the summer of La Florida, from 0 to 1: its hills stand along the horizon (`rendering/farHills.ts`),
     * and the eye is used to the glare of its walls and lets them blaze (`EyeAdaptation.ts`).
     */
    u_summer: sharedNumber(0),
    /** 1 in a room without walls that looks out on the endless structure, 0 anywhere else: the well over it is wider (`wellAt`). */
    u_looksOut: sharedNumber(0),
    /**
     * The long crossing nearest by (`design/causeways.ts`): how far across its way it lies, from where to where it runs, and how high its
     * floor is, in metres in the world; and the way it runs, 1 along x, 2 along z, 0 where there is none.
     */
    u_causeway: sharedVector4(new Vector4()),
    u_causewayAxis: sharedNumber(0),
    /** How much of the endless structure the player has come far enough in to make out, from 0 where it begins to 1 in its heart. */
    u_vastness: sharedNumber(0),
    /** The height of the highest thing over each patch of ground around the player (see `CoverMap`). */
    u_cover: texture(new DepthTexture(1, 1)),
    /** Where that map lies: its least world x and z, one over its size, and the height it looks down from. */
    u_coverWindow: sharedVector4(new Vector4(1e9, 1e9, 1, 0)),
    /** The grain every lit surface shares (see `grainTexture.ts`): one texel of no change until it is baked. */
    u_grain: texture(placeholder([128, 128, 128, 128])),
    /** The wear worn surfaces take (see `wearTexture.ts`): one texel of no change until it is baked. */
    u_wear: texture(placeholder([128, 128, 128, 128])),
    /** The photograph of the real bedroom and its depth (see `design/bedroomView.ts`): 1 in `u_bedroomSeen` once loaded. */
    u_bedroomColor: texture(placeholder([255, 255, 255, 255])),
    u_bedroomDepth: texture(placeholder([255, 255, 255, 255])),
    u_bedroomSeen: sharedNumber(0),
});

/** An array handed to the shaders. three.js lets one stand without values, which none here does. */
type ShaderArray = { array: unknown[] | null };

/** The values of an array handed to the shaders, changed in place. */
export const valuesOf = ({ array }: ShaderArray): unknown[] => {
    if (!array) throw new Error('An array for the shaders has no values');

    return array;
};

/** The vectors of one of the arrays handed to the shaders (`u_spots`, `u_lamps`), changed in place. */
export const vectorsOf = (array: ShaderArray): Vector4[] =>
    valuesOf(array).filter((value): value is Vector4 => value instanceof Vector4);

/** The nodes every shader of the world shares: see {@link createSharedUniforms}. */
export type SharedUniforms = ReturnType<typeof createSharedUniforms>;
