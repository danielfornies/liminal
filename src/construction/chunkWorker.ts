import type { OddityOptions } from '../design/oddities';
import { servePool } from '../shared/WorkerPool';
import type { ChunkInfo } from '../types/chunk';
import { type DrawnChunk, drawChunk, transferablesOf } from './buildChunk';

/** A chunk for a worker to lay out and draw, with what {@link drawChunk} takes besides. */
export type DrawRequest = { info: ChunkInfo; detail: number; oddities: OddityOptions };

servePool(({ info, detail, oddities }: DrawRequest): DrawnChunk => drawChunk(info, detail, oddities), transferablesOf);
