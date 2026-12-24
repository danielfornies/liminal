import type { OddityOptions } from '../design/oddities';
import { servePool } from '../shared/WorkerPool';
import type { ChunkInfo, WolfStone } from '../types/chunk';
import { buffersOf, type DrawnChunk, drawChunk, drawStatue, transferablesOf } from './buildChunk';
import type { DrawnMesh } from './merge';
import type { DreamerPose } from './props/dreamer/poses';
import type { DreamerState } from './props/dreamer/slips';
import { drawHuntingWolf, type WolfDraw } from './props/huntingWolf';
import { fetchScans } from './sculpt/scans';

/**
 * What a worker is asked to draw: a chunk to lay out, with what {@link drawChunk} takes besides, the statue of
 * the dreamer in a pose, or the wolf that hunts, in pieces.
 */
export type DrawRequest =
    | { kind: 'chunk'; info: ChunkInfo; oddities: OddityOptions; detail: number }
    | { kind: 'statue'; pose: DreamerPose; state?: DreamerState; detail: number }
    | { kind: 'wolf'; stone: WolfStone };

/** What it answers, of the same kind. */
export type Drawing =
    { kind: 'chunk'; chunk: DrawnChunk } | { kind: 'statue'; statue: DrawnMesh } | { kind: 'wolf'; wolf: WolfDraw[] };

/** The arrays of a drawing, to hand over rather than copy. */
const buffersIn = (drawing: Drawing): ArrayBuffer[] => {
    switch (drawing.kind) {
        case 'chunk':
            return transferablesOf(drawing.chunk);
        case 'statue':
            return buffersOf([drawing.statue]);
        case 'wolf':
            return buffersOf(drawing.wolf.map(({ mesh }) => mesh));
    }
};

/** What a chunk draws depends on the scanned sculptures, so a worker draws nothing until they are loaded. */
const scansLoaded = fetchScans();

servePool(async (request: DrawRequest): Promise<Drawing> => {
    if (request.kind === 'statue')
        return { kind: 'statue', statue: drawStatue(request.pose, request.detail, request.state) };
    if (request.kind === 'wolf') return { kind: 'wolf', wolf: drawHuntingWolf(request.stone) };

    await scansLoaded;
    return { kind: 'chunk', chunk: drawChunk(request.info, request.detail, request.oddities) };
}, buffersIn);
