import type { OddityOptions } from '../design/oddities';
import { servePool } from '../shared/WorkerPool';
import type { ChunkInfo } from '../types/chunk';
import { buffersOf, type DrawnChunk, drawChunk, drawStatue, transferablesOf } from './buildChunk';
import type { DrawnMesh } from './merge';
import type { DreamerPose } from './props/dreamer/poses';
import type { DreamerState } from './props/dreamer/statue';
import { fetchScans } from './sculpt/scans';

/**
 * What a worker is asked to draw: a chunk to lay out, with what {@link drawChunk} takes besides, or the statue of
 * the dreamer in a pose.
 */
export type DrawRequest = { detail: number } & (
    | { kind: 'chunk'; info: ChunkInfo; oddities: OddityOptions }
    | { kind: 'statue'; pose: DreamerPose; state?: DreamerState }
);

/** What it answers, of the same kind. */
export type Drawing = { kind: 'chunk'; chunk: DrawnChunk } | { kind: 'statue'; statue: DrawnMesh };

/** What a chunk draws depends on the scanned sculptures, so a worker draws nothing until they are loaded. */
const scansLoaded = fetchScans();

servePool(
    async (request: DrawRequest): Promise<Drawing> => {
        if (request.kind === 'statue')
            return { kind: 'statue', statue: drawStatue(request.pose, request.detail, request.state) };

        await scansLoaded;
        return { kind: 'chunk', chunk: drawChunk(request.info, request.detail, request.oddities) };
    },
    (drawing) => (drawing.kind === 'chunk' ? transferablesOf(drawing.chunk) : buffersOf([drawing.statue])),
);
