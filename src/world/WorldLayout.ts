import {
    type ArchetypeId,
    archetypes,
    archetypeWeights,
    climbsIn,
    connectorWeights,
    descenderWeights,
    isArchetypeId,
} from '../design/archetypes';
import type { Archetype } from '../design/archetypes/archetype';
import { elevationConfig, isLand, landHeight, proceduralElevation } from '../design/elevation';
import { chunkStrangeness } from '../design/strangeness';
import { enclosuresOf, kinship, transitionConfig } from '../design/transitions';
import {
    bedroomConfig,
    type EdgeOdds,
    edgeOverrides,
    enclosureEdgeRules,
    fixedChunks,
    openingConfig,
    worldConfig,
    zonePairKey,
} from '../design/worldConfig';
import { zones } from '../design/zones';
import { clamp, toCentimetres } from '../shared/math';
import { recordOf, typedEntries } from '../shared/objects';
import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { ChunkEdge, ChunkInfo, CornerAmplitudes, GroundAnchor, GroundInfo } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import {
    type ChunkCoordinates,
    type ChunkRecord,
    type EdgeKind,
    type EdgeShape,
    edgeKinds,
    type Side,
    sides,
    type ZoneId,
    zoneIds,
} from '../types/world';
import { chunkKey, chunksOfEdge, edgeKey, neighborOf } from './chunkKeys';
import type { WorldSave } from './worldSave';
import { proceduralZone } from './zoneMap';

/** The edge between two neighbouring chunks as a line in world metres, from its lower end. */
const edgeSegment = (a: ChunkCoordinates, b: ChunkCoordinates): [Vec2, Vec2] => {
    const size = worldConfig.chunkSize;
    if (a.x === b.x) {
        const z = Math.max(a.z, b.z) * size;
        return [
            [a.x * size, z],
            [(a.x + 1) * size, z],
        ];
    }
    const x = Math.max(a.x, b.x) * size;
    return [
        [x, a.z * size],
        [x, (a.z + 1) * size],
    ];
};

/** The doorway at the foot of a shaft: a door in the middle of the edge, where every shaft meets it. */
export const sunkDoor = (): EdgeShape => {
    const width = (openingConfig.door.widthRange[0] + openingConfig.door.widthRange[1]) / 2;
    const start = toCentimetres((worldConfig.chunkSize - width) / 2);
    return { kind: 'door', start, end: toCentimetres(start + width) };
};

const cycle = <T>(items: readonly T[], current: T, step: number): T =>
    items[(items.indexOf(current) + step + items.length) % items.length];

/**
 * How an edge can be walked across: `level` is the world height of the floor in its opening. Between
 * two built floors it is the higher; the lower room climbs to it, and `raised` says it must. Between open
 * ground and a floor, the floor's level, the ground settling to it; between two stretches of open
 * ground, just below the lowest ground along the edge. Where the higher room descends to the lower
 * through a shaft instead, it is the lower, and `sunk`: it opens at the foot of the shaft.
 */
export type Crossing = { level: number; raised: boolean; sunk?: boolean };

/** Previews: every chunk built from rules that know only this zone, or only this archetype. */
export type LayoutOverrides = { zone?: ZoneId; archetype?: ArchetypeId };

/**
 * The world's plan: which zone and archetype each chunk has and what each edge between chunks is,
 * without building anything. Every answer comes from, in order: the save, the fixed chunks, the seeded rules.
 * Building a chunk commits its answers to the save, so later rule changes never alter visited places.
 */
export class WorldLayout {
    /** True when the save changed since it was last stored. */
    dirty = false;
    private readonly discovered: Set<string>;

    constructor(
        readonly seed: number,
        readonly save: WorldSave,
        private readonly overrides: LayoutOverrides = {},
    ) {
        this.discovered = new Set(save.discovered);
    }

    /**
     * The chunk holding this world's way out: chosen the first time it is asked for, on ground not yet
     * visited, then kept in the save. Worlds previewing a zone or archetype have none.
     */
    get exit(): ChunkCoordinates | undefined {
        if (this.overrides.zone || this.overrides.archetype) return undefined;
        if (!this.save.exit) {
            this.save.exit = this.chooseExit();
            this.dirty = true;
        }
        return this.save.exit;
    }

    isExit(coordinates: ChunkCoordinates): boolean {
        const { exit } = this;
        return !!exit && exit.x === coordinates.x && exit.z === coordinates.z;
    }

    chunk(coordinates: ChunkCoordinates): ChunkRecord {
        return this.save.chunks[chunkKey(coordinates)] ?? this.proceduralChunk(coordinates);
    }

    isCommitted(coordinates: ChunkCoordinates): boolean {
        return chunkKey(coordinates) in this.save.chunks;
    }

    /** Whether the player has stood in this chunk. */
    isDiscovered(coordinates: ChunkCoordinates): boolean {
        return this.discovered.has(chunkKey(coordinates));
    }

    /** How many chunks the player has stood in. */
    get discoveredCount(): number {
        return this.discovered.size;
    }

    /** Remembers that the player has stood in this chunk, so the map shows it from now on. */
    discover(coordinates: ChunkCoordinates): void {
        const key = chunkKey(coordinates);
        if (this.discovered.has(key)) return;

        this.discovered.add(key);
        (this.save.discovered ??= []).push(key);
        this.dirty = true;
    }

    /**
     * What the edge is: as saved or by the rules, but walled wherever the floors on its two sides cannot
     * meet, and never open across a change of level indoors.
     */
    edge(key: string): EdgeShape {
        const shape = this.save.edges[key] ?? this.proceduralEdge(key);
        if (shape.kind === 'wall') return shape;

        const [a, b] = chunksOfEdge(key);
        const crossing = this.crossing(a, b);
        if (!crossing) return { kind: 'wall' };
        if (crossing.sunk) return sunkDoor();
        if (crossing.raised && shape.kind === 'open' && enclosuresOf(this.zoneOf(a), this.zoneOf(b)) !== 'outdoor')
            return this.shapeEdge('wide', new SeededRandom(hash(this.seed, key, 'raised')));
        return shape;
    }

    edgesOf(coordinates: ChunkCoordinates): Record<Side, ChunkEdge> {
        const elevation = this.elevation(coordinates);
        return recordOf(sides, (side) => {
            const key = edgeKey(coordinates, side);
            const neighbor = neighborOf(coordinates, side);
            const crossing = this.crossing(coordinates, neighbor);
            return {
                key,
                shape: this.edge(key),
                neighbor: this.chunk(neighbor),
                rise: this.elevation(neighbor) - elevation,
                level: crossing ? crossing.level - elevation : 0,
            };
        });
    }

    /** What a builder needs for this chunk. Commits the chunk, so it stays as built. */
    commitInfo(coordinates: ChunkCoordinates): ChunkInfo {
        this.commit(coordinates);
        const record = this.chunk(coordinates);
        const archetype: Archetype = archetypes[record.archetype];
        return {
            coordinates,
            record,
            zone: zones[record.zone],
            edges: this.edgesOf(coordinates),
            elevation: this.elevation(coordinates),
            ...(isLand(record.zone) ? { ground: this.groundInfo(coordinates) } : {}),
            worldSeed: this.seed,
            sameInEveryWorld: archetype.sameInEveryWorld,
        };
    }

    /** World height of a chunk's floor plane: as saved (0 for chunks saved before levels), or by the rules. */
    elevation(coordinates: ChunkCoordinates): number {
        const saved = this.save.chunks[chunkKey(coordinates)];
        if (saved) return saved.elevation ?? 0;

        return this.proceduralElevation(coordinates, this.zoneOf(coordinates));
    }

    /** The zone of a chunk, without choosing its archetype. */
    zoneOf(coordinates: ChunkCoordinates): ZoneId {
        const saved = this.save.chunks[chunkKey(coordinates)];
        if (saved) return saved.zone;
        if (this.overrides.archetype) return archetypes[this.overrides.archetype].zone;
        if (this.overrides.zone) return this.overrides.zone;

        return fixedChunks[chunkKey(coordinates)]?.zone ?? proceduralZone(this.seed, coordinates);
    }

    /**
     * How the edge between two neighbouring chunks can be walked across, or `undefined` where their
     * floors cannot meet: different levels, unless the lower room climbs and the rise is not too great.
     */
    crossing(a: ChunkCoordinates, b: ChunkCoordinates): Crossing | undefined {
        const [landA, landB] = [isLand(this.zoneOf(a)), isLand(this.zoneOf(b))];
        const [from, to] = edgeSegment(a, b);
        if (landA && landB) {
            const lowest = Math.min(
                ...Array.from({ length: 9 }, (_, index) =>
                    landHeight(this.seed, [
                        from[0] + ((to[0] - from[0]) * index) / 8,
                        from[1] + ((to[1] - from[1]) * index) / 8,
                    ]),
                ),
            );
            return { level: Math.floor((lowest - 0.4) * 100) / 100, raised: false };
        }
        const { maximumRise, groundReach } = elevationConfig;
        if (landA || landB) {
            const built = landA ? b : a;
            const floor = this.elevation(built);
            const ground = landHeight(this.seed, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]);
            const rise = ground - floor;
            if (Math.abs(rise) <= groundReach) return { level: floor, raised: false };
            if (rise > 0 && rise <= maximumRise && this.climbs(built))
                return { level: floor + Math.round(rise * 2) / 2, raised: true };
            return undefined;
        }
        const [levelA, levelB] = [this.elevation(a), this.elevation(b)];
        if (Math.abs(levelA - levelB) < 0.05) return { level: Math.max(levelA, levelB), raised: false };
        const [low, high] = levelA < levelB ? [a, b] : [b, a];
        const climbed = Math.abs(levelA - levelB) <= maximumRise && this.climbs(low);
        // A room already built to climb keeps its stair; otherwise a shaft above that descends to it wins.
        if (!(climbed && this.isCommitted(low)) && this.descendsTo(high, low))
            return { level: Math.min(levelA, levelB), raised: false, sunk: true };
        return climbed ? { level: Math.max(levelA, levelB), raised: true } : undefined;
    }

    /** The side a chunk's room descends by through its shaft, if it is built to and a neighbour lies at a drop it takes. */
    descentSide(coordinates: ChunkCoordinates): Side | undefined {
        const { descender } = archetypes[this.chunk(coordinates).archetype];
        return descender && this.sideDropping(coordinates, this.elevation(coordinates), descender.drops);
    }

    /** Whether the room of `high` descends to its neighbour `low`. */
    private descendsTo(high: ChunkCoordinates, low: ChunkCoordinates): boolean {
        const side = this.descentSide(high);
        if (!side) return false;
        const neighbor = neighborOf(high, side);
        return neighbor.x === low.x && neighbor.z === low.z;
    }

    /** The first side of a chunk at `elevation` whose built neighbour lies between `drops` below it. */
    private sideDropping(coordinates: ChunkCoordinates, elevation: number, [least, most]: [number, number]) {
        return sides.find((side) => {
            const neighbor = neighborOf(coordinates, side);
            if (isLand(this.zoneOf(neighbor))) return false;
            const drop = elevation - this.elevation(neighbor);
            return drop > least - 0.05 && drop < most + 0.05;
        });
    }

    /** Whether a chunk's room climbs to openings above its floor. */
    climbs(coordinates: ChunkCoordinates): boolean {
        const { archetype, zone } = this.chunk(coordinates);
        return climbsIn(archetype, zone);
    }

    /** Ground amplitude at each corner: the lowest of the four chunks meeting there, so flat zones stay flat. */
    terrainCorners({ x, z }: ChunkCoordinates): CornerAmplitudes {
        const amplitudeOf = (coordinates: ChunkCoordinates) => zones[this.zoneOf(coordinates)].terrain?.amplitude ?? 0;
        const corner = (cornerX: number, cornerZ: number) =>
            Math.min(
                amplitudeOf({ x: cornerX - 1, z: cornerZ - 1 }),
                amplitudeOf({ x: cornerX, z: cornerZ - 1 }),
                amplitudeOf({ x: cornerX - 1, z: cornerZ }),
                amplitudeOf({ x: cornerX, z: cornerZ }),
            );
        return [corner(x, z), corner(x + 1, z), corner(x, z + 1), corner(x + 1, z + 1)];
    }

    /**
     * What shapes the open ground of a chunk: its dunes, and every opening between open ground and a
     * built floor near enough to bend it, so neighbouring chunks of ground work out the same slopes.
     */
    groundInfo(coordinates: ChunkCoordinates): GroundInfo {
        const anchors: GroundAnchor[] = [];
        const seen = new Set<string>();
        for (let dx = -1; dx <= 1; dx++) {
            for (let dz = -1; dz <= 1; dz++) {
                const chunk = { x: coordinates.x + dx, z: coordinates.z + dz };
                for (const side of sides) {
                    const key = edgeKey(chunk, side);
                    if (seen.has(key)) continue;
                    seen.add(key);
                    const [a, b] = chunksOfEdge(key);
                    if (isLand(this.zoneOf(a)) === isLand(this.zoneOf(b))) continue;
                    const shape = this.edge(key);
                    const crossing = shape.kind !== 'wall' && this.crossing(a, b);
                    if (!crossing) continue;

                    const [from, to] = edgeSegment(a, b);
                    const length = worldConfig.chunkSize;
                    const [start, end] =
                        shape.kind === 'open'
                            ? [0, length]
                            : [Math.max(0, shape.start - 1.5), Math.min(length, shape.end + 1.5)];
                    const at = (along: number): Vec2 => [
                        from[0] + ((to[0] - from[0]) * along) / length,
                        from[1] + ((to[1] - from[1]) * along) / length,
                    ];
                    anchors.push({ from: at(start), to: at(end), height: crossing.level });
                }
            }
        }
        return { dunes: this.terrainCorners(coordinates), anchors };
    }

    // ── architect edits ───────────────────────────────────────────────────────

    cycleZone(coordinates: ChunkCoordinates, step: 1 | -1): void {
        const zone = cycle(zoneIds, this.chunk(coordinates).zone, step);
        const random = new SeededRandom(hash(this.seed, coordinates.x, coordinates.z, zone, 'rezone'));
        this.update(coordinates, { zone, archetype: random.weighted(archetypeWeights(zone)), variant: 0 });
    }

    /** Steps through the zone's own archetypes first, then every other one: any archetype runs in any zone. */
    cycleArchetype(coordinates: ChunkCoordinates, step: 1 | -1): void {
        const record = this.chunk(coordinates);
        const own = typedEntries(archetypeWeights(record.zone)).map(([id]) => id);
        const all = Object.keys(archetypes).filter(isArchetypeId);
        const ordered = [...all.filter((id) => own.includes(id)), ...all.filter((id) => !own.includes(id))];
        this.update(coordinates, { archetype: cycle(ordered, record.archetype, step) });
    }

    reroll(coordinates: ChunkCoordinates): void {
        this.update(coordinates, { variant: this.chunk(coordinates).variant + 1 });
    }

    cycleEdge(key: string, step: 1 | -1): void {
        const kind = cycle(edgeKinds, this.edge(key).kind, step);
        this.save.edges[key] = this.shapeEdge(kind, new SeededRandom(hash(this.seed, key, kind, 'edit')));
        this.dirty = true;
    }

    /**
     * Makes the bedroom the real one, as found on coming home through the exit. Returns whether anything
     * changed: not where it already is, nor where the origin holds something other than the bedroom.
     */
    wakeBedroom(): boolean {
        const { chunk } = bedroomConfig;
        const record = this.chunk(chunk);
        if (record.archetype !== 'bedroom' || record.zone === 'realBedroom') return false;

        this.update(chunk, { zone: 'realBedroom' });
        return true;
    }

    /** Forgets a chunk and its edges: they come from the rules again. */
    reset(coordinates: ChunkCoordinates): void {
        delete this.save.chunks[chunkKey(coordinates)];
        for (const side of sides) delete this.save.edges[edgeKey(coordinates, side)];
        this.dirty = true;
    }

    // ── rules ─────────────────────────────────────────────────────────────────

    private commit(coordinates: ChunkCoordinates): void {
        const key = chunkKey(coordinates);
        if (!this.save.chunks[key]) {
            this.save.chunks[key] = this.proceduralChunk(coordinates);
            this.dirty = true;
        }
        for (const side of sides) {
            const edge = edgeKey(coordinates, side);
            if (this.save.edges[edge]) continue;

            this.save.edges[edge] = this.proceduralEdge(edge);
            this.dirty = true;
        }
    }

    private update(coordinates: ChunkCoordinates, patch: Partial<ChunkRecord>): void {
        this.commit(coordinates);
        const key = chunkKey(coordinates);
        this.save.chunks[key] = { ...this.save.chunks[key], ...patch };
        this.dirty = true;
    }

    /**
     * A chunk `distanceChunks` from the origin in a seeded direction, moving further out while the chunk, or
     * any edge around it, is already decided: the exit must not turn up somewhere already seen or edited.
     */
    private chooseExit(): ChunkCoordinates {
        const random = new SeededRandom(hash(this.seed, 'exit'));
        const [nearest, farthest] = worldConfig.exit.distanceChunks;
        let distance = random.range(nearest, farthest);
        for (let attempt = 0; ; attempt++) {
            // Anywhere within its range first, where the levels vary enough to leave few places level all round.
            if (attempt < 96) distance = random.range(nearest, farthest);
            const angle = random.range(0, Math.PI * 2);
            const candidate = { x: Math.round(Math.cos(angle) * distance), z: Math.round(Math.sin(angle) * distance) };
            const decided =
                this.isCommitted(candidate) ||
                chunkKey(candidate) in fixedChunks ||
                sides.some((side) => edgeKey(candidate, side) in this.save.edges);
            if ((!decided && this.levelNeighbors(candidate) === sides.length) || attempt > 300) return candidate;
            if (attempt >= 96 && attempt % 8 === 7) distance += 1;
        }
    }

    /** How many of a chunk's neighbours stand at its own level, or are ground that meets it. */
    private levelNeighbors(coordinates: ChunkCoordinates): number {
        const zone = this.zoneOf(coordinates);
        const elevation = this.proceduralElevation(coordinates, zone);
        return sides.filter((side) => {
            const neighbor = neighborOf(coordinates, side);
            if (isLand(zone) && isLand(this.zoneOf(neighbor))) return true;
            if (isLand(this.zoneOf(neighbor)) || isLand(zone)) {
                const [from, to] = edgeSegment(coordinates, neighbor);
                const ground = landHeight(this.seed, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]);
                const floor = isLand(zone) ? this.elevation(neighbor) : elevation;
                return Math.abs(ground - floor) <= elevationConfig.groundReach;
            }
            return Math.abs(this.elevation(neighbor) - elevation) < 0.05;
        }).length;
    }

    private proceduralChunk(coordinates: ChunkCoordinates): ChunkRecord {
        const { overrides } = this;
        if (overrides.archetype) {
            const zone = archetypes[overrides.archetype].zone;
            const elevation = this.proceduralElevation(coordinates, zone);
            return { zone, archetype: overrides.archetype, variant: 0, elevation };
        }
        const fixed = overrides.zone ? undefined : fixedChunks[chunkKey(coordinates)];
        if (fixed) return { ...fixed, elevation: fixed.elevation ?? this.proceduralElevation(coordinates, fixed.zone) };

        const zone = overrides.zone ?? proceduralZone(this.seed, coordinates);
        const elevation = this.proceduralElevation(coordinates, zone);
        if (this.isExit(coordinates)) return { zone, archetype: 'exitDoor', variant: 0, elevation };

        const random = new SeededRandom(hash(this.seed, coordinates.x, coordinates.z, 'archetype'));
        return {
            zone,
            archetype: random.weighted(this.archetypeOdds(coordinates, zone, elevation)),
            variant: 0,
            elevation,
        };
    }

    /**
     * The odds of each room for a new chunk. Below a higher neighbour, only rooms that climb to it: now and
     * then one built for it, otherwise any of the zone's rooms with space for a stair, or where there are
     * none, one built for it after all.
     */
    private archetypeOdds(coordinates: ChunkCoordinates, zone: ZoneId, elevation: number) {
        if (!this.liesBelowNeighbor(coordinates, elevation)) {
            const descending = isLand(zone)
                ? []
                : descenderWeights(zone).filter(({ drops }) => this.sideDropping(coordinates, elevation, drops));
            const descends =
                hashUnit(this.seed, coordinates.x, coordinates.z, 'descent') < elevationConfig.descentChance;
            if (descending.length && descends)
                return Object.fromEntries(descending.map(({ id, weight }) => [id, weight]));
            return archetypeWeights(zone);
        }
        if (hashUnit(this.seed, coordinates.x, coordinates.z, 'connector') < elevationConfig.connectorChance)
            return connectorWeights(zone);

        const climbing = typedEntries(archetypeWeights(zone)).filter(
            ([id, weight]) => (weight ?? 0) > 0 && climbsIn(id, zone),
        );
        return climbing.length ? Object.fromEntries(climbing) : connectorWeights(zone);
    }

    /** A chunk's level by the rules; previews of one archetype stay on one floor, or on the lie of the land. */
    private proceduralElevation(coordinates: ChunkCoordinates, zone: ZoneId): number {
        if (this.overrides.archetype && !isLand(zone)) return 0;
        if (chunkKey(coordinates) in fixedChunks && fixedChunks[chunkKey(coordinates)].elevation !== undefined)
            return fixedChunks[chunkKey(coordinates)].elevation ?? 0;
        const level = proceduralElevation(this.seed, coordinates, zone);
        return isLand(zone) ? level : (this.committedLevel(coordinates, level) ?? level);
    }

    /**
     * The level a chunk must take to keep a visited neighbour's plan, as when the rules change after a
     * visit: where a committed neighbour opens onto it through a saved edge and `level` would not meet it.
     * Beside open ground, the storey nearest the ground at the edge; beside a built floor, that floor,
     * unless the neighbour climbs to `level` or descends to it.
     */
    private committedLevel(coordinates: ChunkCoordinates, level: number): number | undefined {
        const { maximumRise, groundReach, storey } = elevationConfig;
        for (const side of sides) {
            const neighbor = neighborOf(coordinates, side);
            const record = this.save.chunks[chunkKey(neighbor)];
            const saved = this.save.edges[edgeKey(coordinates, side)];
            if (!record || !saved || saved.kind === 'wall') continue;

            if (isLand(record.zone)) {
                const [from, to] = edgeSegment(coordinates, neighbor);
                const ground = landHeight(this.seed, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]);
                if (Math.abs(ground - level) > groundReach) return Math.round(ground / storey) * storey;
                continue;
            }
            const theirs = record.elevation ?? 0;
            const rise = level - theirs;
            const drops = archetypes[record.archetype].descender?.drops;
            const met =
                Math.abs(rise) < 0.05 ||
                (rise > 0 && rise <= maximumRise && climbsIn(record.archetype, record.zone)) ||
                (drops !== undefined && -rise > drops[0] - 0.05 && -rise < drops[1] + 0.05);
            if (!met) return theirs;
        }
        return undefined;
    }

    /**
     * Whether a built chunk at `elevation` stands below a neighbour's floor, or the ground beside it, by
     * more than it can meet on the level and no more than a room can climb.
     */
    private liesBelowNeighbor(coordinates: ChunkCoordinates, elevation: number): boolean {
        if (isLand(this.zoneOf(coordinates))) return false;
        const { maximumRise, groundReach } = elevationConfig;
        return sides.some((side) => {
            const neighbor = neighborOf(coordinates, side);
            if (isLand(this.zoneOf(neighbor))) {
                const [from, to] = edgeSegment(coordinates, neighbor);
                const rise = landHeight(this.seed, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]) - elevation;
                return rise > groundReach && rise <= maximumRise;
            }
            const rise = this.elevation(neighbor) - elevation;
            return rise > 0.05 && rise <= maximumRise;
        });
    }

    private proceduralEdge(key: string): EdgeShape {
        const bedroom = this.bedroomEdge(key);
        if (bedroom) return bedroom;

        const [a, b] = chunksOfEdge(key);
        const crossing = this.crossing(a, b);
        if (!crossing) return { kind: 'wall' };

        if (crossing.sunk) return sunkDoor();
        const odds = this.edgeOdds(this.chunk(a).zone, this.chunk(b).zone, [a, b]);
        // A room that climbs to its neighbour never turns its back on it, where the zones meet at all: its
        // stair leads somewhere.
        const opens = typedEntries(odds).some(([kind, weight]) => kind !== 'wall' && (weight ?? 0) > 0);
        const rules = crossing.raised && opens ? { ...odds, wall: 0 } : odds;
        const random = new SeededRandom(hash(this.seed, key, 'edge'));
        const kind = random.weighted(rules);
        const neverWalled = [a, b].some((chunk) => (chunk.x === 0 && chunk.z === 0) || this.isExit(chunk));
        return this.shapeEdge(neverWalled && kind === 'wall' ? 'wide' : kind, random);
    }

    /**
     * An edge of the bedroom, where it stands at its place: its door on the side the world lies, walls on
     * every other. Undefined for any other edge, and where the origin holds something else, as in a world
     * first played before there was a bedroom.
     */
    private bedroomEdge(key: string): EdgeShape | undefined {
        const { chunk, door } = bedroomConfig;
        const touches = chunksOfEdge(key).some((each) => each.x === chunk.x && each.z === chunk.z);
        if (!touches || this.chunk(chunk).archetype !== 'bedroom') return undefined;
        if (key !== edgeKey(chunk, door.side)) return { kind: 'wall' };

        const [start, end] = door.span;
        return { kind: 'door', start, end };
    }

    /**
     * Same-zone edges follow the zone, hand-designed pairs their design. Related zones meet as their
     * enclosures allow; unrelated ones through a door or not at all, unless the world frays there.
     */
    private edgeOdds(a: ZoneId, b: ZoneId, chunks: [ChunkCoordinates, ChunkCoordinates]): EdgeOdds {
        if (a === b) return zones[a].edges;

        const override = edgeOverrides[zonePairKey(a, b)];
        if (override) return override;

        const enclosures = enclosuresOf(a, b);
        if (kinship(a, b) !== 'foreign') return enclosureEdgeRules[enclosures];

        const strangeness = Math.max(...chunks.map((chunk) => chunkStrangeness(this.seed, chunk)));
        const surreal = strangeness >= transitionConfig.surrealFrom;
        return (surreal ? transitionConfig.surrealEdges : transitionConfig.foreignEdges)[enclosures];
    }

    private shapeEdge(kind: EdgeKind, random: SeededRandom): EdgeShape {
        if (kind === 'wall' || kind === 'open') return { kind };

        const size = worldConfig.chunkSize;
        const { widthRange, sideMargin } = openingConfig[kind];
        const width = random.range(widthRange[0], widthRange[1]);
        const thirds = [size * 0.25, size * 0.5, size * 0.75];
        const middle =
            kind === 'wide' || !random.chance(0.6)
                ? random.range(sideMargin + width / 2, size - sideMargin - width / 2)
                : random.pick(thirds);
        const start = toCentimetres(clamp(middle - width / 2, sideMargin, size - sideMargin - width));
        return { kind, start, end: toCentimetres(start + width) };
    }
}
