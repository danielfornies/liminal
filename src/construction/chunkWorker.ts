import type { OddityOptions } from '../design/oddities';
import { servePool } from '../shared/WorkerPool';
import type { ChunkInfo } from '../types/chunk';
import { type DrawnChunk, drawChunk, transferablesOf } from './buildChunk';
import { fetchScans } from './sculpt/scans';

/** A chunk for a worker to lay out and draw, with what {@link drawChunk} takes besides. */
export type DrawRequest = { info: ChunkInfo; detail: number; oddities: OddityOptions };

/** What a chunk draws depends on the scanned sculptures, so a worker draws nothing until they are loaded. */
const scansLoaded = fetchScans();

servePool(async ({ info, detail, oddities }: DrawRequest): Promise<DrawnChunk> => {
    await scansLoaded;
    return drawChunk(info, detail, oddities);
}, transferablesOf);
