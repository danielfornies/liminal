import { Color } from 'three';
import type { ArchetypeId } from '../../design/archetypes';
import { finishedZone } from '../../design/finishes';
import { moodAirAt } from '../../design/moodAir';
import { zoneUnderSky } from '../../design/openYards';
import { worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import { clamp, lerp, smoothstep } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Mood } from '../../types/moods';
import type { ChunkCoordinates, ChunkRecord, EdgeShape, Side, ZoneId } from '../../types/world';
import { type ParticleKind, particleKinds, type ZoneDefinition } from '../../types/zones';
import { defaultDarkness, luminanceWeights } from '../lightField/bake';

/** The first channel after the particles' densities, which run on from 20, one for each kind. */
const afterParticles = 20 + particleKinds.length;

/**
 * Where each quantity sits in an atmosphere vector. Colours are linear and already scaled by their
 * intensity. The first {@link textureLayers} groups of four go to the GPU, one texture layer each.
 */
export const channels = {
    /** Hemisphere fill from above. Layer 0, whose fourth channel is free. */
    sky: 0,
    /** Hemisphere fill from below; `reflection` is how much floors mirror. Layer 1. */
    ground: 4,
    reflection: 7,
    /** Sunlight, or moonlight. Layer 2. */
    sun: 8,
    exposure: 11,
    /** Haze colour and its density per metre. Layer 3. */
    fog: 12,
    fogDensity: 15,
    /** The sky straight up, and how many stars show in it. Layer 4. */
    zenith: 16,
    stars: 19,
    /** How thick each kind of particle hangs in the air (see {@link particleChannels}). Layer 5 onwards. */
    particles: 20,
    /** How much of the wind reaches the place, from 0 to 1. On the GPU too, for the leaves that sway in it. */
    wind: afterParticles,
    /**
     * How open the place is to the sky, from 0 under a roof to 1 under the sky: how much of the weather
     * (`world/WeatherSpells.ts`) it takes. On the GPU, where every read of the air weathers it.
     */
    open: afterParticles + 1,
    /**
     * How much of the works' smog hangs over the place (`Atmosphere.smog`). On the GPU, where whatever stands up into
     * it is lost in it. It shares its layer with `open`.
     */
    smog: afterParticles + 2,
    /** How much snow lies on what faces the sky (`Atmosphere.snowCover`). On the GPU, where surfaces read it. */
    snowCover: afterParticles + 3,
    /** How far the place is the sea's (`Atmosphere.sea`). On the GPU, where whatever lies under its level is drowned. */
    sea: afterParticles + 4,
    /** The final grade's multiplier, CPU only. */
    tint: afterParticles + 5,
    /** How much of the sky cloud hides, from 0 to 1. Only in the sky's own map (see `AtmosphereMap`). */
    clouds: afterParticles + 8,
    /** How strongly the air shimmers over hot ground, from 0 to 1. CPU only: the eye sees it. */
    heat: afterParticles + 9,
    /** How dark the place goes where no lamp reaches (`Atmosphere.darkness`). CPU only: the light field bakes it. */
    darkness: afterParticles + 10,
    /** The colour the final grade gives the shadows and middle tones (`Atmosphere.grade.shade`), CPU only. */
    shade: afterParticles + 11,
    /** How much of an endless structure stands in place of the sky (`Atmosphere.beyond`). Sky map only. */
    beyond: afterParticles + 14,
    /** How much of a sea of cloud lies below (`Atmosphere.cloudSea`). Sky map only. */
    cloudSea: afterParticles + 15,
    /** How far the land falls away under a place in the air (`ZoneDefinition.aloft`). Sky map only. */
    landFall: afterParticles + 16,
    /** How bright an aurora hangs in the sky (`Atmosphere.aurora`). Sky map only. */
    aurora: afterParticles + 17,
    /** How bright a polar aurora hangs in the sky (`Atmosphere.polarAurora`). Sky map only. */
    polarAurora: afterParticles + 18,
    /** How far the sun comes out through breaks in the cloud (`Atmosphere.sunBreaks`). CPU only. */
    sunBreaks: afterParticles + 19,
    /** The colour of the sea's water, as far as the place is the sea's. CPU only: the eye sees it. */
    seaColor: afterParticles + 20,
    /** How far the place keeps the hours of the dream's clock (`Atmosphere.hours`). CPU only: `DayClock` reads it. */
    hours: afterParticles + 23,
    /** How far the place stays in its gold evening. CPU only, as `hours`. */
    gold: afterParticles + 24,
    /** How thickly the air catches the sun (`Atmosphere.sunShafts`). CPU only: the eye sees it. */
    sunShafts: afterParticles + 25,
    /** How much of a city without end stands over the roofs (`Atmosphere.cityBeyond`). Sky map only. */
    cityBeyond: afterParticles + 26,
    /** How much of a say the place has in the sky's colour round it. CPU only: the sky's map is softened by it. */
    skyShare: afterParticles + 27,
    /** How far the light falls straight into the place at whatever hour (`Atmosphere.hours`). CPU only, as `hours`. */
    overhead: afterParticles + 28,
} as const;

export const vectorLength = channels.overhead + 1;
/** Enough layers for every particle kind, the wind, the open sky, the smog, the snow and the sea, which the shaders read on the GPU. */
export const textureLayers = Math.ceil((channels.sea + 1) / 4);

/** Where each kind of particle's density sits in an atmosphere vector. */
export const particleChannels = Object.fromEntries(
    particleKinds.map((kind, index) => [kind, channels.particles + index]),
) as Record<ParticleKind, number>;

/** Where a channel sits on the GPU: the texture layer, and the component within it. */
export const gpuChannel = (channel: number) => ({ layer: Math.floor(channel / 4), component: channel % 4 });

const linear = (hex: string, scale = 1): [number, number, number] => {
    const color = new Color(hex);
    return [color.r * scale, color.g * scale, color.b * scale];
};

/** What the glow of an open sky (`Atmosphere.environment`) adds to the fill from above and from below, as light on a surface. */
const openSky = { above: 2.4, below: 0.3 } as const;

/** How strongly the open sky over a place glows: less where lamps are meant to light it. */
const skyGlowOf = ({ environment, darkness = 0 }: ZoneDefinition['atmosphere']): number =>
    (environment?.intensity ?? 0) * Math.sqrt(1 - darkness);

/** The light of a sky or a ground of colour `hex`, `intensity` strong, made brighter by `more` in that same colour. */
const litBy = (hex: string, intensity: number, more: number): [number, number, number] => {
    const [r, g, b] = linear(hex);
    const brightness = luminanceWeights[0] * r + luminanceWeights[1] * g + luminanceWeights[2] * b;
    return linear(hex, intensity + more / Math.max(brightness, 0.02));
};

/** How much of the sky a place under a roof still counts for: nothing beside open air, and all of it far from any. */
const underRoof = 0.004;

/** How much of a say a place has in the sky's colour: one under it, or with something of its own in its stead. */
const shareOfSky = (isOutdoor: boolean, { sky, beyond = 0, cityBeyond = 0 }: ZoneDefinition['atmosphere']): number =>
    isOutdoor ? (sky.share ?? 1) : Math.max(sky.share ?? 0, beyond, cityBeyond, underRoof);

/** A zone's atmosphere, in the wing done out in `finish` and over a room of `archetype`, flattened into numbers that blend linearly. */
export const atmosphereVector = (zone: ZoneId, finish = 0, archetype?: ArchetypeId): Float32Array => {
    const { atmosphere, enclosure, aloft } = definitionOf({ zone, finish, archetype });
    const vector = new Float32Array(vectorLength);
    const { hemisphere } = atmosphere;
    const glow = enclosure === 'outdoor' ? skyGlowOf(atmosphere) : 0;
    vector.set(litBy(hemisphere.skyColor, hemisphere.intensity, glow * openSky.above), channels.sky);
    vector.set(litBy(hemisphere.groundColor, hemisphere.intensity, glow * openSky.below), channels.ground);
    vector[channels.reflection] = atmosphere.reflection.intensity;
    vector.set(linear(atmosphere.sun.color, atmosphere.sun.intensity), channels.sun);
    vector[channels.exposure] = atmosphere.exposure;
    vector.set(linear(atmosphere.fog.color), channels.fog);
    vector[channels.fogDensity] = atmosphere.fog.densityPerMeter;
    vector.set(linear(atmosphere.sky.zenithColor), channels.zenith);
    vector[channels.stars] = atmosphere.sky.stars;
    vector[channels.clouds] = atmosphere.sky.clouds;
    vector.set(atmosphere.grade.tint, channels.tint);
    vector.set(atmosphere.grade.shade ?? [1, 1, 1], channels.shade);
    for (const kind of particleKinds) vector[particleChannels[kind]] = atmosphere.particles[kind] ?? 0;
    vector[channels.wind] = atmosphere.weather?.wind ?? 0;
    vector[channels.open] = enclosure === 'outdoor' ? 1 : (atmosphere.openAir ?? 0);
    vector[channels.smog] = atmosphere.smog ?? 0;
    vector[channels.heat] = atmosphere.weather?.heat ?? 0;
    vector[channels.darkness] = atmosphere.darkness ?? defaultDarkness(enclosure === 'outdoor');
    vector[channels.beyond] = atmosphere.beyond ?? 0;
    vector[channels.cityBeyond] = atmosphere.cityBeyond ?? 0;
    vector[channels.skyShare] = shareOfSky(enclosure === 'outdoor', atmosphere);
    vector[channels.cloudSea] = atmosphere.cloudSea ?? 0;
    vector[channels.landFall] = aloft?.depth ?? 0;
    vector[channels.aurora] = atmosphere.aurora ?? 0;
    vector[channels.polarAurora] = atmosphere.polarAurora ?? 0;
    vector[channels.snowCover] = atmosphere.snowCover ?? 0;
    vector[channels.sunBreaks] = atmosphere.sunBreaks ?? 0;
    vector[channels.hours] = atmosphere.hours === true || atmosphere.hours === 'overhead' ? 1 : 0;
    vector[channels.overhead] = atmosphere.hours === 'overhead' ? 1 : 0;
    vector[channels.gold] = atmosphere.hours === 'gold' ? 1 : 0;
    vector[channels.sunShafts] = atmosphere.sunShafts ?? 0;
    vector[channels.sea] = atmosphere.sea ? 1 : 0;
    if (atmosphere.sea) vector.set(linear(atmosphere.sea.color), channels.seaColor);
    return vector;
};

/**
 * Whose air a chunk holds: its zone, the finish its wing is done out in, and its room, since some lie under a sky of
 * their own (`zoneUnderSky`). Its `mood` colours that as firmly as it has `hold` of it (`design/moodAir.ts`). A shore is `litBy` the place it lies below,
 * by some `share`, from 0 to 1. Where it `isFlooded`, the water mirrors the place, however dull its floors are.
 */
export type Place = Pick<ChunkRecord, 'zone' | 'finish' | 'mood' | 'hold'> &
    Partial<Pick<ChunkRecord, 'archetype'>> & { litBy?: { zone: ZoneId; share: number }; isFlooded?: boolean };

/** What a place lends of its air to the shore below it: its light, its sky and the hour it keeps, but not its haze or its wind. */
const lentChannels: readonly number[] = [
    ...[
        channels.sky,
        channels.ground,
        channels.sun,
        channels.fog,
        channels.zenith,
        channels.tint,
        channels.shade,
    ].flatMap((first) => [first, first + 1, first + 2]),
    channels.exposure,
    channels.clouds,
    channels.stars,
    channels.sunBreaks,
    channels.hours,
    channels.gold,
];

const definitionOf = ({ zone, finish, archetype }: Omit<Place, 'litBy' | 'isFlooded'>): ZoneDefinition => {
    const finished = finishedZone(zones[zone], finish);
    return archetype ? zoneUnderSky(finished, archetype) : finished;
};

/** The air of each place, by the mood that has hold of it and how firmly. */
const placeVectors = new Map<ZoneDefinition, Map<string, Float32Array>>();

/** How strongly the still water of a flood mirrors the room over it. */
const floodMirror = 0.9;

const vectorOf = ({ litBy, isFlooded, ...place }: Place): Float32Array => {
    const own = ownVectorOf(place);
    if (isFlooded) {
        const flooded = own.slice();
        flooded[channels.reflection] = floodMirror;
        return flooded;
    }
    if (!litBy?.share) return own;

    const lender = ownVectorOf({ zone: litBy.zone });
    const vector = own.slice();
    for (const channel of lentChannels) vector[channel] = lerp(own[channel], lender[channel], litBy.share);
    return vector;
};

/** Multiplies the colour of `vector` that begins at `channel`. */
const colour = (vector: Float32Array, channel: number, by: Vec3): void => {
    for (let index = 0; index < 3; index++) vector[channel + index] *= by[index];
};

/** The air of a place as `mood` has made it, where it has `hold` of it. */
const mooded = (own: Float32Array, mood: Mood, hold: number): Float32Array => {
    const vector = own.slice();
    const air = moodAirAt(mood, hold);
    colour(vector, channels.sky, [air.fill, air.fill, air.fill]);
    colour(vector, channels.ground, [air.fill, air.fill, air.fill]);
    colour(vector, channels.sun, [air.sun, air.sun, air.sun]);
    colour(vector, channels.zenith, air.zenith);
    colour(vector, channels.fog, air.hazeTint);
    vector[channels.fogDensity] *= air.haze;
    colour(vector, channels.tint, air.tint);
    colour(vector, channels.shade, air.shade);
    vector[channels.darkness] = lerp(vector[channels.darkness], 1, air.darkness);
    vector[channels.wind] *= air.wind;
    for (const kind of particleKinds) vector[particleChannels[kind]] *= air.motes[kind] ?? 1;
    // An indoor place has no sky of its own to cloud over, but lends its own to whatever stands open beside it.
    vector[channels.clouds] = clamp(vector[channels.clouds] + air.clouds, 0, 1);
    vector[channels.stars] = clamp(vector[channels.stars] + air.stars, 0, Math.max(1, vector[channels.stars]));
    return vector;
};

const ownVectorOf = ({ zone, finish = 0, archetype, mood, hold = 0 }: Place): Float32Array => {
    const definition = definitionOf({ zone, finish, archetype });
    const known = placeVectors.get(definition) ?? new Map<string, Float32Array>();
    placeVectors.set(definition, known);
    const key = mood && hold ? `${mood} ${hold}` : '';
    let vector = known.get(key);
    if (!vector) {
        const own = known.get('') ?? atmosphereVector(zone, finish, archetype);
        vector = mood && hold ? mooded(own, mood, hold) : own;
        known.set(key, vector);
    }
    return vector;
};

/** What the blend reads of the world plan. */
export type AtmosphereWorld = {
    placeOf: (coordinates: ChunkCoordinates) => Place;
    edgeOf: (coordinates: ChunkCoordinates, side: Side) => EdgeShape;
};

/**
 * How far one place's air reaches into the next, in metres: through a wide-open edge indoors, and
 * between two open-air places, whose sky is one. Narrower passages carry it a fraction of that.
 */
const blendConfig = {
    indoorReach: 6,
    outdoorReach: 14,
    passage: { wall: 0, door: 0.4, wide: 0.75, open: 1 },
    /** Between two open-air chunks even a façade lets the sky through, over its top. */
    outdoorPassage: 0.6,
} as const;

/**
 * How a neighbour's air reaches into a chunk: its atmosphere, how far it carries, and for a side
 * neighbour joined by a door or a wide opening, the span along the edge it comes in through.
 */
type Link = { vector: Float32Array; dx: number; dz: number; reach: number; span?: Vec2 };

type Cell = {
    vector: Float32Array;
    outdoor: boolean;
    edges?: Record<Side, EdgeShape>;
    links?: Link[];
    /** How far from its border any neighbour's air still counts: deeper in, the chunk's air is its own. */
    maxReach?: number;
};

/** How far chunk-local `(u, v)` lies from where a neighbour's air comes in. */
const linkDistance = ({ dx, dz, span }: Link, u: number, v: number): number => {
    const size = worldConfig.chunkSize;
    const gapX = dx < 0 ? u : dx > 0 ? size - u : 0;
    const gapZ = dz < 0 ? v : dz > 0 ? size - v : 0;
    if (dx !== 0 && dz !== 0) return Math.hypot(gapX, gapZ);
    if (!span) return gapX + gapZ;

    const along = dz !== 0 ? u : v;
    const spanGap = Math.max(0, span[0] - along, along - span[1]);
    return spanGap > 0 ? Math.hypot(gapX + gapZ, spanGap) : gapX + gapZ;
};

const sideToward = (dx: number, dz: number): Side => (dx < 0 ? 'w' : dx > 0 ? 'e' : dz < 0 ? 'n' : 's');

const neighbourOffsets = [-1, 0, 1]
    .flatMap((dz) => [-1, 0, 1].map((dx) => [dx, dz] as const))
    .filter(([dx, dz]) => dx !== 0 || dz !== 0);

/**
 * The atmospheres of a square of chunks, blended across their borders: open-air places melt into one
 * another over a long stretch, rooms take in a little of the air beyond their doorways, and walls keep
 * each side to itself.
 *
 * A neighbour's air counts against 1 for the chunk's own. It comes in through the opening between them,
 * fading over a reach that narrower passages shorten, and right at the opening it counts as much as the
 * chunk's own, so the light never jumps at a threshold.
 */
export class AtmosphereGrid {
    /** Each chunk's place, read of the plan only once the blend comes to it: all of them at once would hold up a frame. */
    private readonly cells: (Cell | undefined)[];
    private readonly width: number;
    private readonly first: ChunkCoordinates;

    /** Covers the chunks within `radius` of `center`, plus a ring of their neighbours. */
    constructor(
        private readonly world: AtmosphereWorld,
        readonly center: ChunkCoordinates,
        readonly radius: number,
    ) {
        this.width = radius * 2 + 3;
        this.first = { x: center.x - radius - 1, z: center.z - radius - 1 };
        this.cells = new Array(this.width * this.width);
    }

    /** Whether any chunk within `radius` of the centre has a sun (or moon) worth casting shadows. */
    hasSunWithin(radius: number): boolean {
        for (let dz = -radius; dz <= radius; dz++) {
            for (let dx = -radius; dx <= radius; dx++) {
                const { vector } = this.cell(this.center.x + dx, this.center.z + dz);
                if (vector[channels.sun] + vector[channels.sun + 1] + vector[channels.sun + 2] > 0.05) return true;
            }
        }
        return false;
    }

    /** The blended atmosphere at world point `(x, z)`, written into `out`. */
    blendAt(x: number, z: number, out: Float32Array): void {
        const size = worldConfig.chunkSize;
        const cx = Math.floor(x / size);
        const cz = Math.floor(z / size);
        const u = x - cx * size;
        const v = z - cz * size;
        const own = this.cell(cx, cz);
        out.set(own.vector);
        const links = this.linksOf(own, cx, cz);
        if (Math.min(u, v, size - u, size - v) >= (own.maxReach ?? 0)) return;

        let total = 1;
        for (const link of links) {
            const distance = linkDistance(link, u, v);
            if (distance >= link.reach) continue;

            const weight = smoothstep(link.reach, 0, distance);
            total += weight;
            for (let index = 0; index < vectorLength; index++) out[index] += link.vector[index] * weight;
        }
        if (total === 1) return;

        for (let index = 0; index < vectorLength; index++) out[index] /= total;
    }

    /** The neighbours whose air reaches into chunk `(cx, cz)`, worked out once per chunk. */
    private linksOf(own: Cell, cx: number, cz: number): Link[] {
        if (own.links) return own.links;

        const links = neighbourOffsets.flatMap(([dx, dz]) => {
            const link = this.linkTo(own, cx, cz, dx, dz);
            return link ? [link] : [];
        });
        own.links = links;
        own.maxReach = Math.max(0, ...links.map((link) => link.reach));
        return links;
    }

    private linkTo(own: Cell, cx: number, cz: number, dx: number, dz: number): Link | undefined {
        const neighbour = this.cell(cx + dx, cz + dz);
        const outdoors = own.outdoor && neighbour.outdoor;
        let passage: number;
        let span: Vec2 | undefined;
        if (dx === 0 || dz === 0) {
            const edge = this.edgesOf(cx, cz)[sideToward(dx, dz)];
            passage = this.passageOf(edge, outdoors);
            if (!outdoors && 'start' in edge) span = [edge.start, edge.end];
        } else {
            // Round the corner either way: through the side neighbour across x, or the one across z.
            const [sideX, sideZ] = [sideToward(dx, 0), sideToward(0, dz)];
            const [besideX, besideZ] = [this.cell(cx + dx, cz), this.cell(cx, cz + dz)];
            const viaX =
                this.passageOf(this.edgesOf(cx, cz)[sideX], own.outdoor && besideX.outdoor) *
                this.passageOf(this.edgesOf(cx + dx, cz)[sideZ], outdoors);
            const viaZ =
                this.passageOf(this.edgesOf(cx, cz)[sideZ], own.outdoor && besideZ.outdoor) *
                this.passageOf(this.edgesOf(cx, cz + dz)[sideX], outdoors);
            passage = 0.5 * (viaX + viaZ);
        }
        const reach = (outdoors ? blendConfig.outdoorReach : blendConfig.indoorReach) * passage;
        if (reach < 0.05) return undefined;
        return { vector: neighbour.vector, dx, dz, reach, ...(span ? { span } : {}) };
    }

    private passageOf(edge: EdgeShape, outdoors: boolean): number {
        const passage = blendConfig.passage[edge.kind];
        return outdoors ? Math.max(passage, blendConfig.outdoorPassage) : passage;
    }

    private cell(x: number, z: number): Cell {
        const column = Math.min(this.width - 1, Math.max(0, x - this.first.x));
        const row = Math.min(this.width - 1, Math.max(0, z - this.first.z));
        const index = column + row * this.width;
        const known = this.cells[index];
        if (known) return known;

        const place = this.world.placeOf({ x: this.first.x + column, z: this.first.z + row });
        const cell: Cell = { vector: vectorOf(place), outdoor: zones[place.zone].enclosure === 'outdoor' };
        this.cells[index] = cell;
        return cell;
    }

    private edgesOf(x: number, z: number): Record<Side, EdgeShape> {
        const cell = this.cell(x, z);
        if (!cell.edges) {
            const coordinates = { x, z };
            cell.edges = {
                n: this.world.edgeOf(coordinates, 'n'),
                e: this.world.edgeOf(coordinates, 'e'),
                s: this.world.edgeOf(coordinates, 's'),
                w: this.world.edgeOf(coordinates, 'w'),
            };
        }
        return cell.edges;
    }
}
