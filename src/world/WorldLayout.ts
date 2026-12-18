import { type ArchetypeId, archetypes, archetypeWeights, isArchetypeId } from '../design/archetypes';
import type { Archetype } from '../design/archetypes/archetype';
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
import { hash, SeededRandom } from '../shared/random';
import type { ChunkEdge, ChunkInfo, CornerAmplitudes } from '../types/chunk';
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

const cycle = <T>(items: readonly T[], current: T, step: number): T =>
    items[(items.indexOf(current) + step + items.length) % items.length];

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

    constructor(
        readonly seed: number,
        readonly save: WorldSave,
        private readonly overrides: LayoutOverrides = {},
    ) {}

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

    edge(key: string): EdgeShape {
        return this.save.edges[key] ?? this.proceduralEdge(key);
    }

    edgesOf(coordinates: ChunkCoordinates): Record<Side, ChunkEdge> {
        return recordOf(sides, (side) => {
            const key = edgeKey(coordinates, side);
            return { key, shape: this.edge(key), neighbor: this.chunk(neighborOf(coordinates, side)) };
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
            terrainCorners: this.terrainCorners(coordinates),
            worldSeed: this.seed,
            sameInEveryWorld: archetype.sameInEveryWorld,
        };
    }

    /** Ground amplitude at each corner: the lowest of the four chunks meeting there, so flat zones stay flat. */
    terrainCorners({ x, z }: ChunkCoordinates): CornerAmplitudes {
        const amplitudeOf = (coordinates: ChunkCoordinates) =>
            zones[this.chunk(coordinates).zone].terrain?.amplitude ?? 0;
        const corner = (cornerX: number, cornerZ: number) =>
            Math.min(
                amplitudeOf({ x: cornerX - 1, z: cornerZ - 1 }),
                amplitudeOf({ x: cornerX, z: cornerZ - 1 }),
                amplitudeOf({ x: cornerX - 1, z: cornerZ }),
                amplitudeOf({ x: cornerX, z: cornerZ }),
            );
        return [corner(x, z), corner(x + 1, z), corner(x, z + 1), corner(x + 1, z + 1)];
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
            const angle = random.range(0, Math.PI * 2);
            const candidate = { x: Math.round(Math.cos(angle) * distance), z: Math.round(Math.sin(angle) * distance) };
            const decided =
                this.isCommitted(candidate) ||
                chunkKey(candidate) in fixedChunks ||
                sides.some((side) => edgeKey(candidate, side) in this.save.edges);
            if (!decided || attempt > 200) return candidate;
            if (attempt % 8 === 7) distance += 1;
        }
    }

    private proceduralChunk(coordinates: ChunkCoordinates): ChunkRecord {
        const { overrides } = this;
        if (overrides.archetype) {
            return { zone: archetypes[overrides.archetype].zone, archetype: overrides.archetype, variant: 0 };
        }
        const fixed = overrides.zone ? undefined : fixedChunks[chunkKey(coordinates)];
        if (fixed) return fixed;

        const zone = overrides.zone ?? proceduralZone(this.seed, coordinates);
        if (this.isExit(coordinates)) return { zone, archetype: 'exitDoor', variant: 0 };

        const random = new SeededRandom(hash(this.seed, coordinates.x, coordinates.z, 'archetype'));
        return { zone, archetype: random.weighted(archetypeWeights(zone)), variant: 0 };
    }

    private proceduralEdge(key: string): EdgeShape {
        const bedroom = this.bedroomEdge(key);
        if (bedroom) return bedroom;

        const [a, b] = chunksOfEdge(key);
        const rules = this.edgeOdds(this.chunk(a).zone, this.chunk(b).zone, [a, b]);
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
