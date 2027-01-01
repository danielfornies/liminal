import { WorkerPool } from '../WorkerPool';

type Posted = { id: number; request: string };

/** A worker that keeps what it is asked until the test answers for it, or breaks it. */
class HeldWorker {
    static made: HeldWorker[] = [];
    onmessage?: (event: { data: unknown }) => void;
    onerror?: (event: { message: string }) => void;
    asked: Posted[] = [];

    constructor() {
        HeldWorker.made.push(this);
    }

    postMessage(posted: Posted): void {
        this.asked.push(posted);
    }

    terminate(): void {}

    answer(): void {
        const { id, request } = this.asked[this.asked.length - 1];
        this.onmessage?.({ data: { id, response: `${request} done` } });
    }

    break(): void {
        this.onerror?.({ message: 'out of memory' });
    }
}

const poolOfOne = () => new WorkerPool<string, string>(() => new HeldWorker() as unknown as Worker, 1);
const latest = () => HeldWorker.made[HeldWorker.made.length - 1];
const requests = () => HeldWorker.made.flatMap(({ asked }) => asked.map(({ request }) => request));

describe('a pool of workers', () => {
    beforeEach(() => {
        HeldWorker.made = [];
        vi.stubGlobal('Worker', HeldWorker);
    });
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    test('lets a worker go after so many answers, and all of them once there is nothing to do', async () => {
        vi.useFakeTimers();
        const gone: HeldWorker[] = [];
        vi.spyOn(HeldWorker.prototype, 'terminate').mockImplementation(function (this: HeldWorker) {
            gone.push(this);
        });
        const create = () => new HeldWorker() as unknown as Worker;
        const pool = new WorkerPool<string, string>(create, 1, { answers: 2, idleSeconds: 5 });
        const all = ['a', 'b', 'c'].map((request) => pool.run(request));
        latest().answer();
        latest().answer();
        expect(HeldWorker.made.length).toBe(2);
        latest().answer();
        await expect(Promise.all(all)).resolves.toEqual(['a done', 'b done', 'c done']);
        vi.advanceTimersByTime(4000);
        expect(gone).toEqual([HeldWorker.made[0]]);
        vi.advanceTimersByTime(5000);
        expect(gone).toEqual(HeldWorker.made);

        const later = pool.run('later');
        expect(HeldWorker.made.length).toBe(3);
        latest().answer();
        await expect(later).resolves.toBe('later done');
        vi.useRealTimers();
    });

    test('takes what is waited on first, even where that came to be waited on after it was asked', async () => {
        const pool = poolOfOne();
        let isWanted = false;
        void pool.run('first');
        void pool.run('far', [], () => false);
        void pool.run('farther, then near', [], () => isWanted);
        void pool.run('near');
        isWanted = true;
        for (let i = 0; i < 4; i++) latest().answer();
        expect(requests()).toEqual(['first', 'farther, then near', 'near', 'far']);
    });

    test('asks again what a worker broke down over, and gives it up where the next breaks too', async () => {
        const pool = poolOfOne();
        const lucky = pool.run('lucky');
        latest().break();
        latest().answer();
        await expect(lucky).resolves.toBe('lucky done');

        const unlucky = pool.run('unlucky');
        const after = pool.run('after');
        latest().break();
        latest().break();
        await expect(unlucky).rejects.toThrow('out of memory');
        latest().answer();
        await expect(after).resolves.toBe('after done');
    });

    test('replaces a worker that broke with nothing to do only once it is missed', async () => {
        const pool = poolOfOne();
        latest().break();
        expect(HeldWorker.made).toHaveLength(1);
        const asked = pool.run('asked');
        expect(HeldWorker.made).toHaveLength(2);
        latest().answer();
        await expect(asked).resolves.toBe('asked done');
    });

    test('asks nothing more once it is closed', () => {
        const pool = poolOfOne();
        pool.terminate();
        void pool.run('late');
        expect(requests()).toEqual([]);
    });
});
