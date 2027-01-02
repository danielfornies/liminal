import { spareCores, type Tenure, WorkerPool } from '../shared/WorkerPool';
import type { Drawing, DrawRequest } from './chunkWorker';

/** Workers that draw chunks and plan what is ahead (`chunkWorker.ts`). */
export type Drawers = WorkerPool<DrawRequest, Drawing>;

/** Hires `count` of them at most, where there are cores to spare. */
export const hireDrawers = (count: number, tenure?: Tenure): Drawers =>
    new WorkerPool(
        () => new Worker(new URL('./chunkWorker.ts', import.meta.url), { type: 'module' }),
        spareCores(count),
        tenure,
    );
