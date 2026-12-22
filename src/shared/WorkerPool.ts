/** A request as a pool posts it to a worker, and the worker's answer to it, by the same id. */
type PoolRequest<Request> = { id: number; request: Request };
type PoolReply<Response> = { id: number } & ({ response: Response } | { error: string });

type Job<Request, Response> = {
    request: Request;
    transfer: Transferable[];
    resolve: (response: Response) => void;
    reject: (error: Error) => void;
};

/** How many workers a pool may take, up to `most`, leaving a core for the page itself. */
export const spareCores = (most: number): number =>
    Math.max(1, Math.min(most, (globalThis.navigator?.hardwareConcurrency || 4) - 1));

/**
 * A pool of module workers, each answering one request at a time, in the order they were asked. The pool
 * lasts as long as the world it works for. Where there are no workers, as in the tests, it is empty: `size`
 * is 0 and the caller does the work in place.
 */
export class WorkerPool<Request, Response> {
    readonly size: number;
    private readonly workers: Worker[] = [];
    private readonly idle: Worker[] = [];
    private readonly queue: Job<Request, Response>[] = [];
    private readonly running = new Map<number, Job<Request, Response>>();
    private nextId = 0;

    constructor(create: () => Worker, count: number) {
        this.size = typeof Worker === 'undefined' ? 0 : count;
        for (let i = 0; i < this.size; i++) {
            const worker = create();
            worker.onmessage = (event: MessageEvent<PoolReply<Response>>) => this.settle(worker, event.data);
            this.workers.push(worker);
            this.idle.push(worker);
        }
    }

    /** Stops every worker. A request still waiting is never answered. */
    terminate(): void {
        for (const worker of this.workers) worker.terminate();
        this.queue.length = 0;
        this.running.clear();
    }

    /** Asks the next free worker, handing over `transfer` rather than copying it. */
    run(request: Request, transfer: Transferable[] = []): Promise<Response> {
        return new Promise((resolve, reject) => {
            this.queue.push({ request, transfer, resolve, reject });
            this.dispatch();
        });
    }

    private dispatch(): void {
        while (this.idle.length && this.queue.length) {
            const worker = this.idle.pop();
            const job = this.queue.shift();
            if (!worker || !job) return;

            const id = this.nextId++;
            this.running.set(id, job);
            const posted: PoolRequest<Request> = { id, request: job.request };
            worker.postMessage(posted, job.transfer);
        }
    }

    private settle(worker: Worker, reply: PoolReply<Response>): void {
        const job = this.running.get(reply.id);
        this.running.delete(reply.id);
        this.idle.push(worker);
        if (job) {
            if ('error' in reply) job.reject(new Error(reply.error));
            else job.resolve(reply.response);
        }
        this.dispatch();
    }
}

/**
 * Answers a {@link WorkerPool}'s requests from inside its worker with `answer`, at once or once it resolves,
 * handing back what `transferOf` picks of each response rather than copying it.
 */
export const servePool = <Request, Response>(
    answer: (request: Request) => Response | Promise<Response>,
    transferOf: (response: Response) => Transferable[],
): void => {
    self.onmessage = async (event: MessageEvent<PoolRequest<Request>>) => {
        const { id, request } = event.data;
        try {
            const response = await answer(request);
            const reply: PoolReply<Response> = { id, response };
            self.postMessage(reply, { transfer: transferOf(response) });
        } catch (error) {
            const reply: PoolReply<Response> = { id, error: String(error) };
            self.postMessage(reply);
        }
    };
};
