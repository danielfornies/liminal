import { BufferAttribute, BufferGeometry, Mesh, type Scene } from 'three';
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
import { ambientFactor, defaultDarkness } from '../rendering/lightField/bake';
import { clamp, lerp } from '../shared/math';
import type { ChunkInfo } from '../types/chunk';
import type { Vec2, Vec3 } from '../types/geometry';
import { type ChunkCoordinates, type Side, sides } from '../types/world';
import type { ZoneDefinition } from '../types/zones';
import { chunkAt, chunkKey, chunkOfKey, chunksBetween, offsetsAround } from './chunkKeys';

/**
 * How the ring of stand-ins behaves. A stand-in comes and goes at a stroke, as its chunk does, and the view shows it
 * slowly (see `rendering/Arrivals.ts`). Further than
 * `coarseFrom` chunks off its ground is drawn coarsely, until it comes nearer. Before the world is shown the ring is
 * drawn within `atOnceWithin` chunks. A ring at rest looks
 * for places gone every `looksAgainSeconds`. `lamplight` is how brightly a stand-in's rooms seem lit by their
 * lamps, as a factor on their place's fill, in a place of no `darkness` and in the darkest, and `sink` how far it sits below its chunk's floor plane, both
 * matched by eye against the chunks they stand in for.
 */
export const standInRingConfig = {
    coarseFrom: 5.5,
    atOnceWithin: 7.5,
    looksAgainSeconds: 0.5,
    plannedAtOnce: 6,
    lamplight: { bright: 0.7, dark: 0.3 },
    sink: 0.08,
} as const;

/** A stand-in's surfaces, placed in its sector and ready to merge with the others there. */
type StandInSurfaces = {
    positions: Float32Array;
    normals: Float32Array;
    albedos: Float32Array;
    lights: Float32Array;
    /** How thick the beds each vertex's rock is laid down in are, in metres, or 0; and `burning` for what glows, as a lamp or a window does. */
    beds: Float32Array;
    /** How much of what lies under it each vertex hides, which is all but where one ground thins out over another. */
    covers: Float32Array;
};

type StandIn = {
    coordinates: ChunkCoordinates;
    sector: Sector;
    surfaces: StandInSurfaces;
    grain: StandInGrain;
};

type SectorMesh = Mesh<BufferGeometry, MeshBasicNodeMaterial>;

/** The stand-ins in one square of the world, drawn as one mesh. */
type Sector = {
    key: string;
    origin: Vec2;
    members: Set<StandIn>;
    mesh?: SectorMesh;
    /** Whether a stand-in came or went, so the mesh is merged again. */
    changed: boolean;
    /** Whether the change is near enough to be missed, and cannot wait for the rest of the square. */
    isUrgent: boolean;
};

/**
 * What the ring needs of the world: each chunk's plan, whether it is built for real, and whether nothing is left there.
 */
export type StandInWorld = {
    plannedInfo: (coordinates: ChunkCoordinates) => ChunkInfo;
    /** The same of several chunks at once, worked out off the page where something can; undefined where it has to be asked again. */
    planAfar?: (chunks: readonly ChunkCoordinates[]) => Promise<ChunkInfo[] | undefined>;
    isBuilt: (coordinates: ChunkCoordinates) => boolean;
    isGone: (coordinates: ChunkCoordinates) => boolean;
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

/** A stand-in on its way in: planned, and then drawn too, waiting on the colours it is drawn in. */
type HeldStandIn = { info: ChunkInfo; grain: StandInGrain; batches?: BatchedGeometry[] };

/**
 * Keeps a stand-in for every chunk of its kind within `radius` chunks of the player that is
 * not built, so the world goes on past the built chunks into the haze. It reads the plan without
 * committing anything, so a place seen from afar is still decided only when it is built. A stand-in is drawn in its
 * materials' colours alone, so it is not held back while their textures are baking.
 * The stand-ins of each square of `sectorChunks` chunks are merged into one mesh, so the whole ring costs a
 * handful of draws rather than one for each.
 */
export class StandInRing {
    private readonly standIns = new Map<string, StandIn>();
    private readonly sectors = new Map<string, Sector>();
    /**
     * Meshes whose square emptied, for the next squares. three.js throws a shader away with the last mesh it drew, and would
     * hold up a frame to make it again, so a mesh once made is filled again and never let go of.
     */
    private readonly spares: SectorMesh[] = [];
    /** Stand-ins planned or drawn that do not stand yet, by chunk key. */
    private readonly held = new Map<string, HeldStandIn>();
    /** Whether stand-ins are being planned off the page, a few at a time. */
    private isPlanning = false;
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
     * Gives way to built chunks, drops what fell out of reach, and draws new stand-ins `within` so many chunks, nearest first, until the budget runs out.
     */
    update(position: Vec2, deltaSeconds: number, budgetMilliseconds: number, within = Number.POSITIVE_INFINITY): void {
        const center = chunkAt(position[0], position[1], worldConfig.chunkSize);
        if (this.isAtRest(center, deltaSeconds)) return;

        const wanted = this.wantedAround(center, within);
        for (const standIn of this.standIns.values())
            if (chunksBetween(standIn.coordinates, center) > this.kind.radius + 1.5) this.remove(standIn);
        const instant = !Number.isFinite(budgetMilliseconds);
        if (instant) this.isWarm = 'ready';
        const deadline = performance.now() + budgetMilliseconds;
        for (const one of instant ? wanted : this.planned(wanted)) {
            if (performance.now() > deadline) break;

            this.add(one, !instant && one.away > worldConfig.loadRadius + 2);
        }
        this.release(wanted);
        const isDrawn = this.redrawSquares(wanted, instant);
        const isDone = isDrawn && !wanted.length && within >= this.kind.radius;
        this.rest = isDone ? { round: chunkKey(center), builds: this.world.builds(), seconds: 0 } : undefined;
    }

    /**
     * Those of the stand-ins `wanted` that are planned, or are missed so near that they are planned here and now. Has the
     * next few of the others planned off the page, where it can be.
     */
    private planned(wanted: readonly WantedStandIn[]): readonly WantedStandIn[] {
        const { planAfar } = this.world;
        if (!planAfar) return wanted;

        const isMissed = ({ coordinates, away }: WantedStandIn) =>
            away <= worldConfig.loadRadius && !this.standIns.has(chunkKey(coordinates));
        const isReady = (one: WantedStandIn) => this.held.has(chunkKey(one.coordinates)) || isMissed(one);
        const unplanned = wanted.filter((one) => !isReady(one)).slice(0, standInRingConfig.plannedAtOnce);
        if (unplanned.length && !this.isPlanning) void this.planAhead(unplanned, planAfar);
        return wanted.filter(isReady);
    }

    private async planAhead(
        unplanned: readonly WantedStandIn[],
        planAfar: NonNullable<StandInWorld['planAfar']>,
    ): Promise<void> {
        this.isPlanning = true;
        const infos = await planAfar(unplanned.map(({ coordinates }) => coordinates));
        this.isPlanning = false;
        for (const [index, info] of infos?.entries() ?? []) {
            const { coordinates, grain } = unplanned[index];
            const key = chunkKey(coordinates);
            if (!this.held.has(key)) this.held.set(key, { info, grain });
        }
    }

    /**
     * Draws the squares anew in which something came or went. One far off is merged once for all that is on its
     * way there, and only one a frame unless all are wanted at once. Returns whether none is left to draw.
     */
    private redrawSquares(wanted: readonly WantedStandIn[], isAllAtOnce: boolean): boolean {
        const awaited = new Set(
            wanted.filter((one) => !this.stands(one)).map(({ coordinates }) => this.sectorKeyOf(coordinates)),
        );
        let isDrawn = true;
        let mayMerge = true;
        for (const sector of this.sectors.values()) {
            const isNow = isAllAtOnce || sector.isUrgent;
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

    /** Takes away every stand-in in reach whose chunk is built, and lists those that are missing or too coarse, nearest first. */
    private wantedAround(center: ChunkCoordinates, within: number): WantedStandIn[] {
        const { coarseFrom = Number.POSITIVE_INFINITY } = this.kind;
        const wanted: WantedStandIn[] = [];
        for (const coordinates of this.chunksRound(center)) {
            const away = chunksBetween(coordinates, center);
            if (away > within) break;

            const standIn = this.standIns.get(chunkKey(coordinates));
            const isUnwanted = this.world.isBuilt(coordinates) || this.world.isGone(coordinates);
            const one: WantedStandIn = { coordinates, away, grain: away > coarseFrom ? 'far' : 'near' };
            if (standIn && isUnwanted) {
                this.remove(standIn);
                standIn.sector.isUrgent = true;
            }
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
    private add({ coordinates, grain }: WantedStandIn, isSpread: boolean): void {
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
        if (!this.library.prepareAfar(batches.map((batch) => batch.slot.material))) {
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
        const standIn: StandIn = { coordinates, sector, surfaces, grain };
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
        };
        this.sectors.set(key, sector);
        return sector;
    }

    /** Merges a sector's stand-ins again if one came or went. */
    private redraw(sector: Sector): void {
        if (sector.changed) this.merge(sector);
        sector.changed = false;
        sector.isUrgent = false;
    }

    private merge(sector: Sector): void {
        this.strokes++;
        sector.mesh?.geometry.dispose();
        if (!sector.members.size) {
            if (sector.mesh) this.putBy(sector.mesh);
            this.sectors.delete(sector.key);
            return;
        }
        const mesh = sector.mesh ?? this.meshFor(sector);
        mesh.geometry = mergedGeometry(sector);
        sector.mesh = mesh;
        this.show(mesh);
    }

    /** A mesh standing where the sector does, one put by where there is one. */
    private meshFor(sector: Sector): SectorMesh {
        const { material, isPastFarPlane, renderOrder } = this.kind;
        const mesh = this.spares.pop() ?? new Mesh(new BufferGeometry(), material);
        mesh.position.set(sector.origin[0], 0, sector.origin[1]);
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        mesh.layers.set(standInLayer);
        mesh.frustumCulled = !isPastFarPlane;
        mesh.renderOrder = renderOrder ?? 0;
        this.scene.add(mesh);
        return mesh;
    }

    private putBy(mesh: SectorMesh): void {
        this.scene.remove(mesh);
        mesh.geometry = new BufferGeometry();
        this.spares.push(mesh);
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
    const { bright, dark } = standInRingConfig.lamplight;
    const fill = outdoor ? ambientFactor(true, 0, 0, 1, darkness) : lerp(bright, dark, darkness);
    const outsideFill = ambientFactor(true, 0, 0, 1, defaultDarkness(true));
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
        const own = spec.kind === 'emissive' ? burning : spec.kind === 'standard' ? spec.beds : 0;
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

/** Every stand-in of a sector as one geometry, each vertex carrying how much of it is there. */
const mergedGeometry = (sector: Sector): BufferGeometry => {
    const members = [...sector.members];
    const count = members.reduce((sum, { surfaces }) => sum + surfaces.positions.length / 3, 0);
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const albedos = new Float32Array(count * 3);
    const lights = new Float32Array(count * 3);
    const beds = new Float32Array(count);
    const presence = new Float32Array(count);
    let vertex = 0;
    for (const { surfaces } of members) {
        positions.set(surfaces.positions, vertex * 3);
        normals.set(surfaces.normals, vertex * 3);
        albedos.set(surfaces.albedos, vertex * 3);
        lights.set(surfaces.lights, vertex * 3);
        beds.set(surfaces.beds, vertex);
        presence.set(surfaces.covers, vertex);
        vertex += surfaces.positions.length / 3;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(normals, 3));
    geometry.setAttribute('a_albedo', new BufferAttribute(albedos, 3));
    geometry.setAttribute('a_light', new BufferAttribute(lights, 3));
    geometry.setAttribute('a_beds', new BufferAttribute(beds, 1));
    geometry.setAttribute('a_presence', new BufferAttribute(presence, 1));
    geometry.computeBoundingSphere();
    return geometry;
};
