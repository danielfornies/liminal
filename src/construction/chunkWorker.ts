import { useLandForm } from '../design/elevation';
import type { OddityOptions } from '../design/oddities';
import { servePool } from '../shared/WorkerPool';
import type { BeastStone, ChunkInfo } from '../types/chunk';
import { buffersOf, type DrawnChunk, drawChunk, drawStatue, transferablesOf } from './buildChunk';
import type { DrawnMesh } from './merge';
import type { BeastDraw } from './props/beastPieces';
import type { DreamerPose } from './props/dreamer/poses';
import type { DreamerState } from './props/dreamer/slips';
import { drawHuntingBeast } from './props/huntingBeast';
import { fetchScans, MissingScan } from './sculpt/scans';

/**
 * What a worker is asked to draw: a chunk to lay out, with what {@link drawChunk} takes besides, the statue of
 * the dreamer in a pose, or a beast that hunts, in pieces.
 */
export type DrawRequest =
    | { kind: 'chunk'; info: ChunkInfo; oddities: OddityOptions; detail: number }
    | { kind: 'statue'; pose: DreamerPose; state?: DreamerState; detail: number }
    | { kind: 'beast'; stone: BeastStone };

/** What it answers, of the same kind. */
export type Drawing =
    | { kind: 'chunk'; chunk: DrawnChunk }
    | { kind: 'statue'; statue: DrawnMesh }
    | { kind: 'beast'; beast: BeastDraw[] };

/** The arrays of a drawing, to hand over rather than copy. */
const buffersIn = (drawing: Drawing): ArrayBuffer[] => {
    switch (drawing.kind) {
        case 'chunk':
            return transferablesOf(drawing.chunk);
        case 'statue':
            return buffersOf([drawing.statue]);
        case 'beast':
            return buffersOf(drawing.beast.map(({ mesh }) => mesh));
    }
};

type ChunkRequest = Extract<DrawRequest, { kind: 'chunk' }>;

const drawn = ({ info, detail, oddities }: ChunkRequest): DrawnChunk => {
    useLandForm(info.worldSeed, info.landForm);
    return drawChunk(info, detail, oddities);
};

/**
 * The chunk drawn. Most places have none of the scanned sculptures, which take some thirty megabytes, so a worker loads them
 * for the first chunk that has one, and draws it again from the beginning.
 */
const drawnWithScans = async (request: ChunkRequest): Promise<DrawnChunk> => {
    try {
        return drawn(structuredClone(request));
    } catch (error) {
        if (!(error instanceof MissingScan)) throw error;

        await fetchScans();
        return drawn(request);
    }
};

servePool(async (request: DrawRequest): Promise<Drawing> => {
    if (request.kind === 'statue')
        return { kind: 'statue', statue: drawStatue(request.pose, request.detail, request.state) };
    if (request.kind === 'beast') return { kind: 'beast', beast: drawHuntingBeast(request.stone) };

    return { kind: 'chunk', chunk: await drawnWithScans(request) };
}, buffersIn);
