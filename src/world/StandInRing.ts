import { BufferAttribute, BufferGeometry, type InterleavedBufferAttribute, Mesh, type Scene } from 'three';
import type { MeshBasicNodeMaterial } from 'three/webgpu';
import { standInLayer } from '../construction/buildChunk';
import type { BatchedGeometry } from '../construction/MeshBatcher';
import type { StandInGrain } from '../construction/standIn';
import { worldConfig } from '../design/worldConfig';
import { zones } from '../design/zones';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import { materialCatalog } from '../materials/materialCatalog';
import type { MaterialSpec } from '../materials/materialSpec';
import { farSnowColor, farSnowOn } from '../materials/nodes/snowCover';
import { burning } from '../materials/standInMaterial';
import { arrivalConfig } from '../rendering/Arrivals';
import { ambientFactor, defaultDarkness } from '../rendering/lightField/bake';
import { clamp, lerp } from '../shared/math';
import type { ChunkInfo } from '../types/chunk';
import type { Vec2, Vec3 } from '../types/geometry';
import { type ChunkCoordinates, type Side, sides } from '../types/world';
import type { ZoneDefinition } from '../types/zones';
import { chunkAt, chunkKey, chunkOfKey, chunksBetween, metersToChunk, offsetsAround } from './chunkKeys';

/**
 * How the ring of stand-ins behaves. A stand-in dissolves away over `dissolveSeconds` once its chunk is
 * built, and in over as long when it comes into the ring's far rim; nearer in, where a built chunk has just
 * been taken down, it is there at once. Far off, where the eye eases the change itself, it comes and goes at once. Further than
 * `coarseFrom` chunks off its ground is drawn coarsely, until it comes nearer. Before the world is shown the ring is
 * drawn within `atOnceWithin` chunks. A ring at rest looks
 * for places gone every `looksAgainSeconds`. `lamplight` is how brightly a stand-in's rooms seem lit by their
 * lamps, as the light field's luminance, and `sink` how far it sits below its chunk's floor plane, both
 * matched by eye against the chunks they stand in for.
 */
export const standInRingConfig = {
    dissolveSeconds: 1.2,
    coarseFrom: 5.5,
    atOnceWithin: 7.5,
    looksAgainSeconds: 0.5,
    lamplight: 0.5,
    sink: 0.08,
} as const;

/** A stand-in's surfaces, placed in its sector and ready to merge with the others there. */
type StandInSurfaces = {
    positions: Float32Array;
    normals: Float32Array;
    albedos: Float32Array;
    lights: Float32Array;
    /** How thick the beds each vertex's rock is laid down in are, in metres, or 0; and `burning` for a lamp, or a lit window. */
    beds: Float32Array;
    /** How much of what lies under it each vertex hides, which is all but where one ground thins out over another. */
    covers: Float32Array;
};

type StandIn = {
    coordinates: ChunkCoordinates;
    sector: Sector;
    surfaces: StandInSurfaces;
    grain: StandInGrain;
    presence: number;
    leaving: boolean;
};

/** The stand-ins in one square of the world, drawn as one mesh. */
type Sector = {
    key: string;
    origin: Vec2;
    members: Set<StandIn>;
    mesh?: Mesh<BufferGeometry, MeshBasicNodeMaterial>;
    /** Whether a stand-in came or went, so the mesh is merged again. */
    changed: boolean;
    /** Whether the change is near enough to be missed, and cannot wait for the rest of the square. */
    isUrgent: boolean;
    /** Whether a stand-in dissolved a little, so the presence of its vertices is written again. */
    dissolving: boolean;
};

/**
 * What the ring needs of the world: each chunk's plan, whether it is built for real, whether nothing is left there, and
 * whether the eye sees what comes or goes at a stroke far off do so slowly (see `rendering/Arrivals.ts`).
 */
export type StandInWorld = {
    plannedInfo: (coordinates: ChunkCoordinates) => ChunkInfo;
    isBuilt: (coordinates: ChunkCoordinates) => boolean;
    isGone: (coordinates: ChunkCoordinates) => boolean;
    isEased: () => boolean;
    /** Counts the chunks built and taken down, so that a ring with nothing on its way rests until one is. */
    builds: () => number;
};

/** What a ring of stand-ins is made of. */
export type StandInKind = {
    /** Chunks from the player the ring reaches, from the quality preset. */
    radius: number;
    /** Its stand-ins are drawn together, one draw for each square of this many chunks a side. */
    sectorChunks: number;
    /** From how many chunks off a stand-in is drawn coarsely; left out, all are drawn alike. */
    coarseFrom?: number;
    draw: (info: ChunkInfo, grain: StandInGrain) => BatchedGeometry[];
    /** Whether a chunk has a stand-in in this ring, asked once as it comes within reach; every one has without it. */
    includes?: (coordinates: ChunkCoordinates) => boolean;
    material: MeshBasicNodeMaterial;
    /** Whether it reaches past the far plane of the view, so its meshes are never left out as too far off. */
    isPastFarPlane?: boolean;
    renderOrder?: number;
    /** Compiles what draws a mesh, for a ring that may have nothing to draw until long after the world is built. */
    warm?: (mesh: Mesh) => Promise<void>;
};

/** A stand-in the ring lacks, or has only coarsely. */
type WantedStandIn = { coordinates: ChunkCoordinates; away: number; grain: StandInGrain };

/** A stand-in on its way in: planned, and then drawn too, waiting on the textures it takes its colours from. */
type HeldStandIn = { info: ChunkInfo; grain: StandInGrain; batches?: BatchedGeometry[] };

/**
 * Keeps a stand-in for every chunk of its kind within `radius` chunks of the player that is
 * not built, so the world goes on past the built chunks into the haze. It reads the plan without
 * committing anything, so a place seen from afar is still decided only when it is built. A stand-in whose
 * materials' textures are still baking is held back until they are, since its colours come from them.
 * The stand-ins of each square of `sectorChunks` chunks are merged into one mesh, so the whole ring costs a
 * handful of draws rather than one for each.
 */
export class StandInRing {
    private readonly standIns = new Map<string, StandIn>();
    private readonly sectors = new Map<string, Sector>();
    /** Stand-ins planned or drawn that do not stand yet, by chunk key. */
    private readonly held = new Map<string, HeldStandIn>();
    /** What the ring last came to rest round, and how many seconds ago, while nothing in it comes or goes. */
    private rest?: { round: string; builds: number; seconds: number };
    /** Counts the squares merged again, so others can tell when the scene changed at a stroke. */
    private strokes = 0;
    /** Every chunk within reach of the one at the origin, nearest first. */
    private readonly steps: readonly ChunkCoordinates[];
    /** The chunks in reach that have a stand-in here, nearest first, and what each in reach answered, round one chunk. */
    private reach: { key: string; chunks: ChunkCoordinates[]; answers: Map<string, boolean> } = {
        key: '',
        chunks: [],
        answers: new Map(),
    };
    /** Whether what draws the ring is compiled, so showing it does not stall a frame. */
    private isWarm: 'cold' | 'warming' | 'ready';

    constructor(
        private readonly scene: Scene,
        private readonly world: StandInWorld,
        private readonly library: MaterialLibrary,
        private readonly kind: StandInKind,
    ) {
        this.isWarm = kind.warm ? 'cold' : 'ready';
        this.steps = offsetsAround(kind.radius).map(([x, z]) => ({ x, z }));
    }

    get version(): number {
        return this.strokes;
    }

    /** Draws the nearer stand-ins at once, before the world is shown, so as not to keep the player waiting. The rest follow. */
    surround(position: Vec2): void {
        this.update(position, 0, Number.POSITIVE_INFINITY, standInRingConfig.atOnceWithin);
    }

    /**
     * Gives way to built chunks, drops what fell out of reach, dissolves what is coming or going, and draws
     * new stand-ins `within` so many chunks, nearest first, until the budget runs out.
     */
    update(position: Vec2, deltaSeconds: number, budgetMilliseconds: number, within = Number.POSITIVE_INFINITY): void {
        const center = chunkAt(position[0], position[1], worldConfig.chunkSize);
        if (this.isAtRest(center, deltaSeconds)) return;

        const wanted = this.wantedAround(center, within);
        const isEased = this.world.isEased();
        const atStroke = (coordinates: ChunkCoordinates) =>
            isEased && metersToChunk(position, coordinates) >= arrivalConfig.far[1];
        const isDissolving = this.dissolve(
            deltaSeconds,
            atStroke,
            (coordinates) => chunksBetween(coordinates, center) > this.kind.radius + 1.5,
        );
        const instant = !Number.isFinite(budgetMilliseconds);
        if (instant) this.isWarm = 'ready';
        const deadline = performance.now() + budgetMilliseconds;
        for (const one of wanted) {
            if (performance.now() > deadline) break;

            const isAtOnce = instant || one.away <= worldConfig.loadRadius + 2;
            this.add(one, isAtOnce || atStroke(one.coordinates) ? 1 : 0, !isAtOnce);
        }
        this.release(wanted);
        const isDrawn = this.redrawSquares(wanted, instant);
        const isDone = isDrawn && !wanted.length && !isDissolving && within >= this.kind.radius;
        this.rest = isDone ? { round: chunkKey(center), builds: this.world.builds(), seconds: 0 } : undefined;
    }

    /**
     * Draws the squares anew in which something came, went or dissolved. One far off is merged once for all that is on its
     * way there, and only one a frame unless all are wanted at once. Returns whether none is left to draw.
     */
    private redrawSquares(wanted: readonly WantedStandIn[], isAllAtOnce: boolean): boolean {
        const awaited = new Set(
            wanted.filter((one) => !this.stands(one)).map(({ coordinates }) => this.sectorKeyOf(coordinates)),
        );
        let isDrawn = true;
        let mayMerge = true;
        for (const sector of this.sectors.values()) {
            const isNow = isAllAtOnce || sector.isUrgent || sector.dissolving;
            if (isNow || !sector.changed || (mayMerge && !awaited.has(sector.key))) {
                mayMerge &&= isAllAtOnce || !sector.changed;
                this.redraw(sector);
            } else isDrawn = false;
        }
        return isDrawn;
    }

    /** Whether every stand-in round `center` stands as it should, and nothing was built or taken down since. */
    private isAtRest(center: ChunkCoordinates, deltaSeconds: number): boolean {
        const { rest } = this;
        if (!rest) return false;

        rest.seconds += deltaSeconds;
        return (
            rest.seconds < standInRingConfig.looksAgainSeconds &&
            rest.builds === this.world.builds() &&
            rest.round === chunkKey(center)
        );
    }

    /** Has every stand-in in reach whose chunk is built leave, and lists those that are missing or too coarse, nearest first. */
    private wantedAround(center: ChunkCoordinates, within: number): WantedStandIn[] {
        const { coarseFrom = Number.POSITIVE_INFINITY } = this.kind;
        const wanted: WantedStandIn[] = [];
        for (const coordinates of this.chunksRound(center)) {
            const away = chunksBetween(coordinates, center);
            if (away > within) break;

            const standIn = this.standIns.get(chunkKey(coordinates));
            const isUnwanted = this.world.isBuilt(coordinates) || this.world.isGone(coordinates);
            const one: WantedStandIn = { coordinates, away, grain: away > coarseFrom ? 'far' : 'near' };
            if (standIn) standIn.leaving = isUnwanted;
            if (!isUnwanted && !this.stands(one)) wanted.push(one);
        }
        return wanted;
    }

    /** Whether a stand-in stands as finely as it is wanted, or finer. */
    private stands({ coordinates, grain }: WantedStandIn): boolean {
        const standIn = this.standIns.get(chunkKey(coordinates));
        return !!standIn && (standIn.grain === 'near' || grain === 'far');
    }

    /** The chunks within reach of `center` that have a stand-in in this ring, nearest first. */
    private chunksRound(center: ChunkCoordinates): readonly ChunkCoordinates[] {
        const key = chunkKey(center);
        if (this.reach.key === key) return this.reach.chunks;

        const { includes } = this.kind;
        const known = this.reach.answers;
        const answers = new Map<string, boolean>();
        const chunks = this.steps
            .map(({ x, z }) => ({ x: center.x + x, z: center.z + z }))
            .filter((coordinates) => {
                if (!includes) return true;

                const at = chunkKey(coordinates);
                const answer = known.get(at) ?? includes(coordinates);
                answers.set(at, answer);
                return answer;
            });
        this.reach = { key, chunks, answers };
        return chunks;
    }

    /**
     * Dissolves each stand-in a step in or out, or all of it `atStroke`, and drops those gone or `beyondReach`. Returns whether
     * any is still on its way.
     */
    private dissolve(
        deltaSeconds: number,
        atStroke: (coordinates: ChunkCoordinates) => boolean,
        beyondReach: (coordinates: ChunkCoordinates) => boolean,
    ): boolean {
        let isDissolving = false;
        for (const standIn of this.standIns.values()) {
            const step = atStroke(standIn.coordinates) ? 1 : deltaSeconds / standInRingConfig.dissolveSeconds;
            const presence = Math.min(1, Math.max(0, standIn.presence + (standIn.leaving ? -step : step)));
            if (presence !== standIn.presence) standIn.sector.dissolving = true;
            standIn.presence = presence;
            const gone = standIn.leaving && standIn.presence <= 0;
            if (gone || beyondReach(standIn.coordinates)) {
                this.remove(standIn);
                standIn.sector.isUrgent ||= gone;
            } else isDissolving ||= standIn.leaving || presence < 1;
        }
        return isDissolving;
    }

    /** Lets go of held stand-ins that are no longer wanted. */
    private release(wanted: readonly WantedStandIn[]): void {
        if (!this.held.size) return;

        const keys = new Set(wanted.map(({ coordinates }) => chunkKey(coordinates)));
        for (const key of this.held.keys()) if (!keys.has(key)) this.held.delete(key);
    }

    /**
     * Takes the stand-in of a chunk all the way: planned, drawn, and set in its sector, in the place of the
     * coarser one there if there is one. Where it `isSpread` it goes only a step further, since far off nothing is missed for
     * a few frames.
     */
    private add({ coordinates, grain }: WantedStandIn, presence: number, isSpread: boolean): void {
        const key = chunkKey(coordinates);
        const size = worldConfig.chunkSize;
        const origin: Vec2 = [coordinates.x * size, coordinates.z * size];
        const held = this.held.get(key);
        const info = held?.info ?? this.world.plannedInfo(coordinates);
        if (!held && isSpread) {
            this.held.set(key, { info, grain });
            return;
        }
        const drawn = held && held.grain === grain ? held.batches : undefined;
        const batches = drawn ?? this.kind.draw(info, grain);
        if (!drawn && isSpread) {
            this.held.set(key, { info, grain, batches });
            return;
        }
        if (!this.library.prepare(batches.map((batch) => batch.slot.material))) {
            this.held.set(key, { info, grain, batches });
            return;
        }
        this.held.delete(key);
        const coarser = this.standIns.get(key);
        if (coarser) this.remove(coarser);
        const sector = this.sectorOf(coordinates);
        const offset: Vec3 = [
            origin[0] - sector.origin[0],
            info.elevation - standInRingConfig.sink,
            origin[1] - sector.origin[1],
        ];
        const surfaces = standInSurfaces(info, batches, this.library, offset);
        const standIn: StandIn = {
            coordinates,
            sector,
            surfaces,
            grain,
            presence: coarser?.presence ?? presence,
            leaving: false,
        };
        sector.members.add(standIn);
        sector.changed = true;
        sector.isUrgent ||= !isSpread;
        this.standIns.set(key, standIn);
    }

    private remove(standIn: StandIn): void {
        standIn.sector.members.delete(standIn);
        standIn.sector.changed = true;
        this.standIns.delete(chunkKey(standIn.coordinates));
    }

    private sectorKeyOf({ x, z }: ChunkCoordinates): string {
        const { sectorChunks } = this.kind;
        return chunkKey({ x: Math.floor(x / sectorChunks), z: Math.floor(z / sectorChunks) });
    }

    /** The sector a chunk's stand-in belongs to, made the first time one is needed there. */
    private sectorOf(coordinates: ChunkCoordinates): Sector {
        const key = this.sectorKeyOf(coordinates);
        const existing = this.sectors.get(key);
        if (existing) return existing;

        const corner = chunkOfKey(key);
        const reach = this.kind.sectorChunks * worldConfig.chunkSize;
        const sector: Sector = {
            key,
            origin: [corner.x * reach, corner.z * reach],
            members: new Set(),
            changed: false,
            isUrgent: false,
            dissolving: false,
        };
        this.sectors.set(key, sector);
        return sector;
    }

    /** Merges a sector's stand-ins again if one came or went, or writes their presence if one dissolved. */
    private redraw(sector: Sector): void {
        if (sector.changed) {
            this.merge(sector);
        } else if (sector.dissolving && sector.mesh) {
            writePresence(sector, sector.mesh.geometry.getAttribute('a_presence'));
        }
        sector.changed = false;
        sector.isUrgent = false;
        sector.dissolving = false;
    }

    private merge(sector: Sector): void {
        this.strokes++;
        if (sector.mesh) {
            this.scene.remove(sector.mesh);
            sector.mesh.geometry.dispose();
            // Its material is the ring's, so the mesh frees what the renderer keeps for it (see `disposeChunk`).
            sector.mesh.dispatchEvent({ type: 'dispose' });
            sector.mesh = undefined;
        }
        if (!sector.members.size) {
            this.sectors.delete(sector.key);
            return;
        }
        const { material, isPastFarPlane, renderOrder } = this.kind;
        const mesh = new Mesh(mergedGeometry(sector), material);
        mesh.position.set(sector.origin[0], 0, sector.origin[1]);
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        mesh.layers.set(standInLayer);
        mesh.frustumCulled = !isPastFarPlane;
        mesh.renderOrder = renderOrder ?? 0;
        this.scene.add(mesh);
        sector.mesh = mesh;
        this.show(mesh);
    }

    /** Shows a mesh once what draws the ring is compiled. */
    private show(mesh: Mesh): void {
        mesh.visible = this.isWarm === 'ready';
        const { warm } = this.kind;
        if (!warm || this.isWarm !== 'cold') return;

        this.isWarm = 'warming';
        void warm(mesh).then(() => {
            this.isWarm = 'ready';
            for (const { mesh: waiting } of this.sectors.values()) if (waiting) waiting.visible = true;
            this.strokes++;
        });
    }
}

/**
 * How much snow lies at a point of the land of `info`, from 0 to 1, thinning out over the borders of the north as the air
 * does. Undefined where none lies near.
 */
const snowRound = ({ zone, edges }: ChunkInfo): ((point: Vec2) => number) | undefined => {
    const own = zone.atmosphere.snowCover ?? 0;
    const size = worldConfig.chunkSize;
    const beyond = sides.map((side) => {
        const { atmosphere }: ZoneDefinition = zones[edges[side].neighbor.zone];
        return { side, more: (atmosphere.snowCover ?? 0) - own };
    });
    if (!own && beyond.every(({ more }) => more === 0)) return undefined;

    return ([x, z]) => {
        const from: Record<Side, number> = { n: z, s: size - z, w: x, e: size - x };
        const over = beyond.reduce((sum, { side, more }) => sum + more * Math.max(0, 0.5 - from[side] / size), 0);
        return clamp(own + over, 0, 1);
    };
};

/**
 * A drawn stand-in's surfaces, `offset` from its sector's corner: each vertex carries its material's colour
 * from far off, the share of its place's fill that reaches it (dimmed by the zone's darkness, as the light
 * field dims it between lamps), whether the sun reaches it: everywhere in the open air, only on the
 * roof indoors, and whether it is the outside of a building. Where snow lies, it lies on whatever faces the sky.
 */
const standInSurfaces = (
    info: ChunkInfo,
    batches: BatchedGeometry[],
    library: MaterialLibrary,
    offset: Vec3,
): StandInSurfaces => {
    const { zone } = info;
    const outdoor = zone.enclosure === 'outdoor';
    const darkness = zone.atmosphere.darkness ?? defaultDarkness(outdoor);
    const fill = ambientFactor(outdoor, 0, standInRingConfig.lamplight, 1, darkness);
    const outsideFill = ambientFactor(true, 0, standInRingConfig.lamplight, 1, defaultDarkness(true));
    const count = batches.reduce((sum, entry) => sum + entry.positions.length / 3, 0);
    const surfaces: StandInSurfaces = {
        positions: new Float32Array(count * 3),
        normals: new Float32Array(count * 3),
        albedos: new Float32Array(count * 3),
        lights: new Float32Array(count * 3),
        beds: new Float32Array(count),
        covers: new Float32Array(count).fill(1),
    };
    const { positions, normals, albedos, lights, covers } = surfaces;
    const snow = outdoor ? snowRound(info) : undefined;
    let vertex = 0;
    for (const entry of batches) {
        const color = library.distantColor(entry.slot.material);
        const spec: MaterialSpec = materialCatalog[entry.slot.material];
        const outside = spec.kind === 'standard' && !!spec.outside;
        const hold = spec.kind === 'standard' ? (spec.snow ?? 'lies') : 'never';
        normals.set(entry.normals, vertex * 3);
        const own = spec.kind === 'emissive' && !spec.daylight ? burning : spec.kind === 'standard' ? spec.beds : 0;
        if (own) surfaces.beds.fill(own, vertex, vertex + entry.positions.length / 3);
        if (entry.covers) covers.set(entry.covers, vertex);
        for (let index = 0; index < entry.positions.length; index += 3, vertex++) {
            const height = entry.positions[index + 1];
            for (let axis = 0; axis < 3; axis++)
                positions[vertex * 3 + axis] = entry.positions[index + axis] + offset[axis];
            const lies = snow && hold !== 'never' ? snow([entry.positions[index], entry.positions[index + 2]]) : 0;
            const white = lies && hold !== 'never' ? farSnowOn(entry.normals[index + 1], lies, hold) : 0;
            albedos[vertex * 3] = lerp(color.r, farSnowColor[0], white);
            albedos[vertex * 3 + 1] = lerp(color.g, farSnowColor[1], white);
            albedos[vertex * 3 + 2] = lerp(color.b, farSnowColor[2], white);
            lights[vertex * 3] = outside ? outsideFill : fill;
            lights[vertex * 3 + 1] = outdoor || outside || height >= zone.ceilingHeight - 0.01 ? 1 : 0;
            lights[vertex * 3 + 2] = outside ? 1 : 0;
        }
    }
    return surfaces;
};

/** Every stand-in of a sector as one geometry, each vertex carrying its stand-in's presence. */
const mergedGeometry = (sector: Sector): BufferGeometry => {
    const members = [...sector.members];
    const count = members.reduce((sum, { surfaces }) => sum + surfaces.positions.length / 3, 0);
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const albedos = new Float32Array(count * 3);
    const lights = new Float32Array(count * 3);
    const beds = new Float32Array(count);
    let vertex = 0;
    for (const { surfaces } of members) {
        positions.set(surfaces.positions, vertex * 3);
        normals.set(surfaces.normals, vertex * 3);
        albedos.set(surfaces.albedos, vertex * 3);
        lights.set(surfaces.lights, vertex * 3);
        beds.set(surfaces.beds, vertex);
        vertex += surfaces.positions.length / 3;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(normals, 3));
    geometry.setAttribute('a_albedo', new BufferAttribute(albedos, 3));
    geometry.setAttribute('a_light', new BufferAttribute(lights, 3));
    geometry.setAttribute('a_beds', new BufferAttribute(beds, 1));
    const presence = new BufferAttribute(new Float32Array(count), 1);
    geometry.setAttribute('a_presence', presence);
    writePresence(sector, presence);
    geometry.computeBoundingSphere();
    return geometry;
};

/** Writes each stand-in's presence, as far as each vertex covers, into its vertices, in the order the sector merged them. */
const writePresence = (sector: Sector, attribute: BufferAttribute | InterleavedBufferAttribute): void => {
    if (!(attribute instanceof BufferAttribute)) return;

    const values = attribute.array;
    let vertex = 0;
    for (const { surfaces, presence } of sector.members) {
        for (const cover of surfaces.covers) values[vertex++] = presence * cover;
    }
    attribute.needsUpdate = true;
};
