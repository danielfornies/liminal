/** A request as a pool posts it to a worker, and the worker's answer to it, by the same id. */
type PoolRequest<Request> = { id: number; request: Request };
type PoolReply<Response> = { id: number } & ({ response: Response } | { error: string });

type Job<Request, Response> = {
    request: Request;
    transfer: Transferable[];
    /** Whether anyone waits on it by now; one nobody waits on goes after all that are waited on. */
    isAwaited: () => boolean;
    /** Whether a worker already broke down over it, and so it is not tried again. */
    hasFailed: boolean;
    resolve: (response: Response) => void;
    reject: (error: Error) => void;
};

/**
 * How long a worker stays: for so many `answers`, or until it has had nothing to do for `idleSeconds`. Safari gives back what a
 * worker's work has left behind only once the worker is gone.
 */
export type Tenure = { answers: number; idleSeconds: number };

/** Seconds a worker let go of is left to finish what it does after its last answer, such as keeping it for the next visit. */
export const graceSeconds = 3;

/** How many workers a pool may take, up to `most`, leaving a core for the page itself. */
export const spareCores = (most: number): number =>
    Math.max(1, Math.min(most, (globalThis.navigator?.hardwareConcurrency || 4) - 1));

/**
 * A pool of module workers, each answering one request at a time, in the order they were asked, those nobody waits on
 * last. The pool lasts as long as the world it works for. Where there are no workers, as in the tests, it is empty:
 * `size` is 0 and the caller does the work in place.
 *
 * With a `tenure`, workers are let go of in turn, and others hired as there is work again. A worker that breaks down, as where a phone has no memory for it, is replaced, and what it was at is asked once more.
 */
export class WorkerPool<Request, Response> {
    readonly size: number;
    private readonly workers = new Set<Worker>();
    private idle: Worker[] = [];
    private readonly queue: Job<Request, Response>[] = [];
    private readonly running = new Map<number, { by: Worker; job: Job<Request, Response> }>();
    private nextId = 0;
    private isClosed = false;
    private readonly answered = new WeakMap<Worker, number>();
    private resting?: ReturnType<typeof setTimeout>;

    constructor(
        private readonly create: () => Worker,
        count: number,
        private readonly tenure?: Tenure,
        /** Seconds a worker let go of is left for what it does after its last answer, where it does anything. */
        private readonly grace = 0,
    ) {
        this.size = typeof Worker === 'undefined' ? 0 : count;
        for (let i = 0; i < this.size; i++) this.hire();
    }

    /** Stops every worker. A request still waiting is never answered. */
    terminate(): void {
        clearTimeout(this.resting);
        for (const worker of this.workers) worker.terminate();
        this.workers.clear();
        this.idle = [];
        this.isClosed = true;
        this.queue.length = 0;
        this.running.clear();
    }

    /** Asks the next free worker, handing over `transfer` rather than copying it. */
    run(request: Request, transfer: Transferable[] = [], isAwaited: () => boolean = () => true): Promise<Response> {
        clearTimeout(this.resting);
        return new Promise((resolve, reject) => {
            this.queue.push({ request, transfer, isAwaited, hasFailed: false, resolve, reject });
            if (!this.workers.size && !this.isClosed) this.hire();
            this.dispatch();
        });
    }

    private hire(): void {
        const worker = this.create();
        worker.onmessage = (event: MessageEvent<PoolReply<Response>>) => this.settle(worker, event.data);
        worker.onerror = (event) => this.replace(worker, event.message);
        this.workers.add(worker);
        this.idle.push(worker);
    }

    /** Lets a worker go that has answered as many as it may, and any at all once there has been nothing to do for a while. */
    private relieve(worker: Worker, { answers, idleSeconds }: Tenure): void {
        const count = (this.answered.get(worker) ?? 0) + 1;
        this.answered.set(worker, count);
        if (count >= answers) {
            this.letGo(worker);
            if (this.queue.length) this.hire();
        }
        clearTimeout(this.resting);
        if (this.queue.length || this.running.size) return;

        this.resting = setTimeout(() => {
            for (const each of [...this.idle]) this.letGo(each);
        }, idleSeconds * 1000);
    }

    private letGo(worker: Worker): void {
        this.workers.delete(worker);
        this.idle = this.idle.filter((other) => other !== worker);
        if (this.grace) setTimeout(() => worker.terminate(), this.grace * 1000);
        else worker.terminate();
    }

    /** Takes a broken worker away. What it was at is asked again of another, first of all, unless it broke one before. */
    private replace(worker: Worker, reason = 'no reason given'): void {
        if (!this.workers.has(worker)) return;

        worker.terminate();
        this.workers.delete(worker);
        // One that breaks with nothing to do is replaced only once it is missed, or one that cannot load would be for ever.
        this.idle = this.idle.filter((other) => other !== worker);
        for (const [id, { by, job }] of this.running) {
            if (by !== worker) continue;

            this.running.delete(id);
            // What was handed over with a request is gone with the worker.
            if (job.hasFailed || job.transfer.length) job.reject(new Error(`A worker broke down: ${reason}`));
            else this.queue.unshift({ ...job, hasFailed: true });
            this.hire();
        }
        this.dispatch();
    }

    /** The first request waited on, or else the first of all. */
    private takeNext(): Job<Request, Response> | undefined {
        const awaited = this.queue.findIndex(({ isAwaited }) => isAwaited());
        return this.queue.splice(Math.max(0, awaited), 1)[0];
    }

    private dispatch(): void {
        while (this.idle.length && this.queue.length) {
            const worker = this.idle.pop();
            const job = this.takeNext();
            if (!worker || !job) return;

            const id = this.nextId++;
            this.running.set(id, { by: worker, job });
            const posted: PoolRequest<Request> = { id, request: job.request };
            worker.postMessage(posted, job.transfer);
        }
    }

    private settle(worker: Worker, reply: PoolReply<Response>): void {
        const job = this.running.get(reply.id)?.job;
        this.running.delete(reply.id);
        this.idle.push(worker);
        if (job) {
            if ('error' in reply) job.reject(new Error(reply.error));
            else job.resolve(reply.response);
        }
        if (this.tenure) this.relieve(worker, this.tenure);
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
