import { DataUtils } from 'three';
import { worldConfig } from '../../design/worldConfig';
import type { Vec2 } from '../../types/geometry';
import type { ChunkCoordinates, EdgeShape } from '../../types/world';
import {
    AtmosphereGrid,
    type AtmosphereWorld,
    channels,
    type Place,
    textureLayers,
    vectorLength,
} from './atmosphereBlend';
import { atmosphereMapConfig, atmosphereTexels } from './atmosphereMapConfig';
import { fogNoiseLayer, fogNoiseTexels } from './fogNoise';
import { soften } from './skyMap';

/**
 * What the sky reads, one texture layer each: haze colour and density, zenith and stars, sun and clouds,
 * the structure beyond, the sea of cloud, the land's height (see {@link landComponent}) and how far it
 * falls away, the aurora, the city beyond, and how open the place is to the sky.
 */
const skyChannels = [
    [channels.fog, channels.fog + 1, channels.fog + 2, channels.fogDensity],
    [channels.zenith, channels.zenith + 1, channels.zenith + 2, channels.stars],
    [channels.sun, channels.sun + 1, channels.sun + 2, channels.clouds],
    [channels.beyond, channels.cloudSea, undefined, channels.landFall],
    [channels.aurora, channels.polarAurora, channels.cityBeyond, channels.open],
] as const;
export const skyLayers = skyChannels.length;
/** The first of them are the sky's own colours, which only places under it have a say in (`channels.skyShare`). */
const colourLayers = 3;
/** The layers of the map itself: those of the air, and one of how the fog lies in it (`fogNoise.ts`). */
export const mapLayers = textureLayers + 1;
/** Where in the sky's map the world height of the land lies, read from the land under each cell. */
const landComponent = { layer: 3, component: 2 } as const;

/** Cells a side of the sky's map. */
export const skyTexels = Math.ceil(atmosphereTexels / atmosphereMapConfig.skyTexelsPerCell);

/** Plan reads kept before the memo starts over, after a long walk. */
const memoLimit = 20_000;

const memo = <T>(cache: Map<string, T>, key: string, read: () => T): T => {
    let value = cache.get(key);
    if (value === undefined) {
        value = read();
        cache.set(key, value);
    }
    return value;
};

/** The map of the air round `center`, baked, with what was read of the plan for it. */
export type BakedAir = {
    center: ChunkCoordinates;
    data: Uint16Array<ArrayBuffer>;
    sky: Uint16Array<ArrayBuffer>;
    /** The most of a sea of cloud anywhere in the sky's map, so the eye skips it where there is none. */
    mostCloudSea: number;
    plan: PlanRead;
};

/** What was read of the plan, by chunk, and by chunk and side. */
type PlanRead = { places: [string, Place][]; edges: [string, EdgeShape][] };

/** The plan as the air reads it, each answer read once and kept: it only changes through edits, when all is forgotten. */
export class KeptPlan implements AtmosphereWorld {
    private readonly places = new Map<string, Place>();
    private readonly edges = new Map<string, EdgeShape>();

    constructor(private readonly plan: AtmosphereWorld) {}

    placeOf = (coordinates: ChunkCoordinates): Place =>
        memo(this.places, placeKey(coordinates), () => this.plan.placeOf(coordinates));

    edgeOf: AtmosphereWorld['edgeOf'] = (coordinates, side) =>
        memo(this.edges, `${placeKey(coordinates)},${side}`, () => this.plan.edgeOf(coordinates, side));

    /** Starts over after a long walk, or at once where the plan `hasChanged`. */
    forget(hasChanged = false): void {
        if (!hasChanged && this.places.size <= memoLimit) return;

        this.places.clear();
        this.edges.clear();
    }

    /** All that is known of the chunks within `radius` of `center`, to hand over. */
    readRound(center: ChunkCoordinates, radius: number): PlanRead {
        const isNear = ([key]: [string, unknown]) => {
            const [x, z] = key.split(',').map(Number);
            return Math.abs(x - center.x) <= radius && Math.abs(z - center.z) <= radius;
        };
        return { places: [...this.places].filter(isNear), edges: [...this.edges].filter(isNear) };
    }

    /** Takes over what was read elsewhere. */
    learn({ places, edges }: PlanRead): void {
        for (const [key, place] of places) this.places.set(key, place);
        for (const [key, edge] of edges) this.edges.set(key, edge);
    }
}

const placeKey = ({ x, z }: ChunkCoordinates) => `${x},${z}`;

let keptFogNoise: ReturnType<typeof fogNoiseTexels> | undefined;

/**
 * One baking of the map of the air round a chunk, a stretch at a time: a page's between frames, or a worker's all at once
 * (`world/planMirror.ts`).
 */
export class AirBake {
    readonly grid: AtmosphereGrid;
    private readonly data: Uint16Array<ArrayBuffer>;
    private readonly sky = new Float32Array(skyTexels * skyTexels * skyLayers * 4);
    private readonly shares = new Float32Array(skyTexels * skyTexels);
    private readonly scratch = new Float32Array(vectorLength);
    private row = 0;
    private chunk = 0;

    constructor(
        private readonly world: KeptPlan,
        /** The world height of the land at a world point, which the sea of cloud floats over. */
        private readonly landAt: (point: Vec2) => number,
        readonly center: ChunkCoordinates,
    ) {
        this.grid = new AtmosphereGrid(world, center, atmosphereMapConfig.radiusChunks);
        this.data = blankAir();
    }

    get isDone(): boolean {
        return this.row === atmosphereTexels;
    }

    /** Bakes a chunk's stretch of a row: the first row over new chunks reads the plan of each, and all at once is long. */
    step(): void {
        this.bakeStretch(this.row, this.chunk++);
        if (this.chunk * worldConfig.chunkSize < atmosphereTexels * atmosphereMapConfig.texelMeters) return;

        this.chunk = 0;
        this.row++;
    }

    /** The map, once it {@link isDone}. */
    finish(): BakedAir {
        const sky = this.blurSky();
        // The grid goes a ring further out than the map, for what its last chunks neighbour.
        const plan = this.world.readRound(this.center, atmosphereMapConfig.radiusChunks + 1);
        return { center: this.center, data: this.data, sky, mostCloudSea: mostCloudSea(sky), plan };
    }

    /** Bakes the texels of `row` that lie over the chunk `chunk` along from the map's first. */
    private bakeStretch(row: number, chunk: number): void {
        const { texelMeters } = atmosphereMapConfig;
        const [x0, z0] = airOrigin(this.center);
        const z = z0 + (row + 0.5) * texelMeters;
        const layerStride = atmosphereTexels * atmosphereTexels * 4;
        const { scratch } = this;
        const { skyTexelsPerCell } = atmosphereMapConfig;
        const skyRow = Math.floor(row / skyTexelsPerCell);
        const skyLayerStride = skyTexels * skyTexels * 4;
        const stretch = worldConfig.chunkSize / texelMeters;
        for (let column = chunk * stretch; column < (chunk + 1) * stretch; column++) {
            this.grid.blendAt(x0 + (column + 0.5) * texelMeters, z, scratch);
            const base = (row * atmosphereTexels + column) * 4;
            for (let layer = 0; layer < textureLayers; layer++) {
                const index = base + layer * layerStride;
                for (let component = 0; component < 4; component++)
                    this.data[index + component] = DataUtils.toHalfFloat(scratch[layer * 4 + component]);
            }
            const skyCell = skyRow * skyTexels + Math.floor(column / skyTexelsPerCell);
            const skyBase = skyCell * 4;
            const share = scratch[channels.skyShare];
            this.shares[skyCell] += share;
            for (let layer = 0; layer < skyLayers; layer++) {
                const index = skyBase + layer * skyLayerStride;
                const counted = layer < colourLayers ? share : 1;
                skyChannels[layer].forEach((channel, component) => {
                    if (channel !== undefined) this.sky[index + component] += scratch[channel] * counted;
                });
            }
            // The land is read once a cell, at its corner, and counted for every fine texel in the cell.
            if (row % skyTexelsPerCell === 0 && column % skyTexelsPerCell === 0) {
                const cellTexels = this.cellTexels(skyRow) * this.cellTexels(column / skyTexelsPerCell);
                const land = this.landAt([x0 + (column + 0.5) * texelMeters, z]);
                this.sky[skyBase + landComponent.layer * skyLayerStride + landComponent.component] += land * cellTexels;
            }
        }
    }

    /** How many fine texels fall in the sky's cell `cell` along one axis: the last may be cut short. */
    private cellTexels(cell: number): number {
        const { skyTexelsPerCell } = atmosphereMapConfig;
        return Math.min(skyTexelsPerCell, atmosphereTexels - cell * skyTexelsPerCell);
    }

    /**
     * The sky's map, finished: each cell the mean of the fine texels in it, softened so that a far border between unlike
     * places shows as a gradient across the sky rather than an edge.
     */
    private blurSky(): Uint16Array<ArrayBuffer> {
        const { sky, shares } = this;
        const { skyBlend, skyTexelsPerCell, texelMeters } = atmosphereMapConfig;
        const cellMeters = skyTexelsPerCell * texelMeters;
        const cells = skyTexels * skyTexels;
        const weights = shares.slice();
        soften(weights, skyTexels, 1, skyBlend.colour / cellMeters);
        for (let layer = 0; layer < skyLayers; layer++) {
            const values = sky.subarray(layer * cells * 4, (layer + 1) * cells * 4);
            const isColour = layer < colourLayers;
            if (!isColour)
                for (let cell = 0; cell < cells; cell++) {
                    const count = this.cellTexels(Math.floor(cell / skyTexels)) * this.cellTexels(cell % skyTexels);
                    for (let component = 0; component < 4; component++) values[cell * 4 + component] /= count;
                }
            soften(values, skyTexels, 4, (isColour ? skyBlend.colour : skyBlend.rest) / cellMeters);
            if (isColour)
                for (let index = 0; index < values.length; index++) values[index] /= weights[Math.floor(index / 4)];
        }
        return Uint16Array.from(sky, (value) => DataUtils.toHalfFloat(value));
    }
}

/** Where the map round `center` begins, in world metres. */
export const airOrigin = (center: ChunkCoordinates): Vec2 => {
    const size = worldConfig.chunkSize;
    const { radiusChunks } = atmosphereMapConfig;
    return [(center.x - radiusChunks) * size, (center.z - radiusChunks) * size];
};

/** A map with nothing in it yet but how the fog lies. */
export const blankAir = (): Uint16Array<ArrayBuffer> => {
    keptFogNoise ??= fogNoiseTexels();
    const layer = atmosphereTexels * atmosphereTexels * 4;
    const data = new Uint16Array(layer * mapLayers);
    data.set(keptFogNoise, layer * fogNoiseLayer);
    return data;
};

/** The most of a sea of cloud anywhere in the sky's map, so the eye skips it where there is none. */
const mostCloudSea = (sky: Uint16Array): number => {
    const cells = skyTexels * skyTexels;
    const offset = cells * 4 * landComponent.layer + 1;
    let most = 0;
    for (let cell = 0; cell < cells; cell++) most = Math.max(most, DataUtils.fromHalfFloat(sky[offset + cell * 4]));
    return most;
};
