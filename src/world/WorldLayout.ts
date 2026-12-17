import { archetypes, isArchetypeId } from '../design/archetypes';
import { edgeRules, fixedChunks, openingConfig, regionConfig, worldConfig, zonePairKey } from '../design/worldConfig';
import { zones } from '../design/zones';
import { clamp, toCentimetres } from '../shared/math';
import { recordOf, typedEntries } from '../shared/objects';
import { hash, SeededRandom, valueNoise } from '../shared/random';
import type { ChunkEdge, ChunkInfo } from '../types/chunk';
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

const cycle = <T>(items: readonly T[], current: T, step: number): T =>
    items[(items.indexOf(current) + step + items.length) % items.length];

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
    ) {}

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
        return {
            coordinates,
            record,
            zone: zones[record.zone],
            edges: this.edgesOf(coordinates),
            worldSeed: this.seed,
        };
    }

    // ── architect edits ───────────────────────────────────────────────────────

    cycleZone(coordinates: ChunkCoordinates, step: 1 | -1): void {
        const zone = cycle(zoneIds, this.chunk(coordinates).zone, step);
        const random = new SeededRandom(hash(this.seed, coordinates.x, coordinates.z, zone, 'rezone'));
        this.update(coordinates, { zone, archetype: random.weighted(zones[zone].archetypes), variant: 0 });
    }

    /** Steps through the zone's own archetypes first, then every other one: any archetype runs in any zone. */
    cycleArchetype(coordinates: ChunkCoordinates, step: 1 | -1): void {
        const record = this.chunk(coordinates);
        const own = typedEntries(zones[record.zone].archetypes).map(([id]) => id);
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

    private proceduralZone({ x, z }: ChunkCoordinates): ZoneId {
        const { warp, pockets, spaRadius, serviceBandWidth } = regionConfig;
        const distance =
            Math.hypot(x, z) +
            valueNoise(x * warp.frequency, z * warp.frequency, hash(this.seed, 'warp')) * warp.amount;
        if (distance < spaRadius) return 'spa';
        if (distance < spaRadius + serviceBandWidth) return 'service';

        const pocket = valueNoise(x * pockets.frequency, z * pockets.frequency, hash(this.seed, 'pocket'));
        if (pocket > pockets.threshold) return 'spa';
        return pocket > pockets.threshold - pockets.serviceMargin ? 'service' : 'office';
    }

    private proceduralChunk(coordinates: ChunkCoordinates): ChunkRecord {
        const fixed = fixedChunks[chunkKey(coordinates)];
        if (fixed) return fixed;

        const zone = this.proceduralZone(coordinates);
        const random = new SeededRandom(hash(this.seed, coordinates.x, coordinates.z, 'archetype'));
        return { zone, archetype: random.weighted(zones[zone].archetypes), variant: 0 };
    }

    private proceduralEdge(key: string): EdgeShape {
        const [a, b] = chunksOfEdge(key);
        const rules = edgeRules[zonePairKey(this.chunk(a).zone, this.chunk(b).zone)] ?? { door: 1 };
        const random = new SeededRandom(hash(this.seed, key, 'edge'));
        const kind = random.weighted(rules);
        const touchesOrigin = [a, b].some((chunk) => chunk.x === 0 && chunk.z === 0);
        return this.shapeEdge(touchesOrigin && kind === 'wall' ? 'wide' : kind, random);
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
