import { useLandForm } from '../design/elevation';
import { useWorldRules, type WorldRules } from '../design/journey';
import type { OddityOptions } from '../design/oddities';
import { servePool } from '../shared/WorkerPool';
import type { BeastStone, ChunkInfo } from '../types/chunk';
import { type PlanAnswer, PlanMirror, type PlanRequest } from '../world/planMirror';
import { buffersOf, type DrawnChunk, drawChunk, drawStatue, transferablesOf } from './buildChunk';
import type { BatchedGeometry } from './MeshBatcher';
import type { DrawnMesh } from './merge';
import type { BeastDraw } from './props/beastPieces';
import type { DreamerPose } from './props/dreamer/poses';
import type { DreamerState } from './props/dreamer/slips';
import { drawHuntingBeast } from './props/huntingBeast';
import { fetchScans, MissingScan } from './sculpt/scans';

/**
 * What a worker is asked for: a chunk to lay out, with the rules its world is laid by and what {@link drawChunk} takes
 * besides, the statue of the dreamer in a pose, a beast that hunts, in pieces, or an answer of the plan ahead. Planning takes
 * the same rules and recipes as drawing, so it shares the script rather than have a phone fetch and hold another, but a
 * worker of its own (`world/PlanAhead.ts`).
 */
export type DrawRequest =
    | { kind: 'chunk'; info: ChunkInfo; rules: WorldRules; oddities: OddityOptions; detail: number }
    | { kind: 'statue'; pose: DreamerPose; state?: DreamerState; detail: number }
    | { kind: 'beast'; stone: BeastStone }
    | { kind: 'plan'; request: PlanRequest };

/** What it answers, of the same kind. */
export type Drawing =
    | { kind: 'chunk'; chunk: DrawnChunk }
    | { kind: 'statue'; statue: DrawnMesh }
    | { kind: 'beast'; beast: BeastDraw[] }
    | { kind: 'plan'; answer: PlanAnswer };

const arraysOf = ({ positions, normals, uvs, hangs, drives, covers }: BatchedGeometry): ArrayBuffer[] =>
    [positions, normals, uvs, hangs, drives, covers].flatMap((array) => (array ? [array.buffer as ArrayBuffer] : []));

/** The arrays of a drawing, to hand over rather than copy. */
const buffersIn = (drawing: Drawing): ArrayBuffer[] => {
    switch (drawing.kind) {
        case 'chunk':
            return transferablesOf(drawing.chunk);
        case 'statue':
            return buffersOf([drawing.statue]);
        case 'beast':
            return buffersOf(drawing.beast.map(({ mesh }) => mesh));
        case 'plan': {
            const { answer } = drawing;
            if (answer.kind === 'air') return [answer.air.data.buffer, answer.air.sky.buffer];

            return answer.kind === 'glimpse' ? answer.standIns.flatMap(({ batches }) => batches.flatMap(arraysOf)) : [];
        }
    }
};

type ChunkRequest = Extract<DrawRequest, { kind: 'chunk' }>;

const drawn = ({ info, rules, detail, oddities }: ChunkRequest): DrawnChunk => {
    useWorldRules(info.worldSeed, rules);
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

const mirror = new PlanMirror();

servePool(async (request: DrawRequest): Promise<Drawing> => {
    if (request.kind === 'statue')
        return { kind: 'statue', statue: drawStatue(request.pose, request.detail, request.state) };
    if (request.kind === 'plan') return { kind: 'plan', answer: mirror.answer(request.request) };
    if (request.kind === 'beast') return { kind: 'beast', beast: drawHuntingBeast(request.stone) };

    return { kind: 'chunk', chunk: await drawnWithScans(request) };
}, buffersIn);
