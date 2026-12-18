import { type MaterialKey, materialCatalog } from '../materialCatalog';
import type { MaterialSpec } from '../materialSpec';
import type { TextureSet } from './TexelCanvas';
import type { BakeRequest, BakeResponse } from './textureWorker';

type Job = { key: MaterialKey; resolve: (textures: TextureSet | undefined) => void; reject: (error: Error) => void };

const recipeOf = (key: MaterialKey) => {
    const spec: MaterialSpec = materialCatalog[key];
    return 'textures' in spec ? spec.textures : undefined;
};

/**
 * Generates procedural textures on a pool of workers, so the page stays responsive and cores work in
 * parallel. Without workers (tests, old browsers) it generates them in place.
 */
export class TextureBaker {
    private readonly workers: Worker[] = [];
    private readonly idle: Worker[] = [];
    private readonly queue: Job[] = [];
    private readonly running = new Map<number, Job>();
    private nextId = 0;

    constructor(workerCount = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 1))) {
        if (typeof Worker === 'undefined') return;

        for (let i = 0; i < workerCount; i++) {
            const worker = new Worker(new URL('./textureWorker.ts', import.meta.url), { type: 'module' });
            worker.onmessage = (event: MessageEvent<BakeResponse>) => this.settle(worker, event.data);
            this.workers.push(worker);
            this.idle.push(worker);
        }
    }

    /** Material keys whose texture recipes differ, one per recipe, so shared textures are made once. */
    static distinctTextureKeys(keys: readonly MaterialKey[]): MaterialKey[] {
        const seen = new Set<unknown>();
        return keys.filter((key) => {
            const texture = recipeOf(key);
            if (!texture || seen.has(texture)) return false;

            seen.add(texture);
            return true;
        });
    }

    /** The texture recipe a material uses, to share results between materials naming the same one. */
    static recipeOf(key: MaterialKey): unknown {
        return recipeOf(key);
    }

    bake(key: MaterialKey): Promise<TextureSet | undefined> {
        if (!this.workers.length) return Promise.resolve(recipeOf(key)?.());

        return new Promise((resolve, reject) => {
            this.queue.push({ key, resolve, reject });
            this.dispatch();
        });
    }

    dispose(): void {
        for (const worker of this.workers) worker.terminate();
    }

    private dispatch(): void {
        while (this.idle.length && this.queue.length) {
            const worker = this.idle.pop();
            const job = this.queue.shift();
            if (!worker || !job) return;

            const id = this.nextId++;
            this.running.set(id, job);
            const request: BakeRequest = { id, key: job.key };
            worker.postMessage(request);
        }
    }

    private settle(worker: Worker, response: BakeResponse): void {
        const job = this.running.get(response.id);
        this.running.delete(response.id);
        this.idle.push(worker);
        if (job) {
            if (response.error) job.reject(new Error(response.error));
            else job.resolve(response.textures);
        }
        this.dispatch();
    }
}
