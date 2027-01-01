import { RecordedTakes } from '../recordedTakes';
import { Thunder } from '../thunder';
import { thunderRecordings } from '../thunderRecordings';

/** An audio context that notes how many files it unpacks at once, each taking a moment. */
const unpacking = () => {
    const seen = { now: 0, most: 0, files: 0 };
    const context = {
        currentTime: 0,
        createBuffer: () => ({ copyToChannel: () => undefined }),
        decodeAudioData: async () => {
            seen.files++;
            seen.most = Math.max(seen.most, ++seen.now);
            await new Promise((resolve) => setTimeout(resolve, 1));
            seen.now--;
            return { sampleRate: 100, getChannelData: () => new Float32Array(100).fill(0.5) };
        },
    };
    return { seen, context: context as unknown as AudioContext };
};

const sets = { knob: { slotSeconds: 0.5 }, lever: { slotSeconds: 0.5 }, hasp: { slotSeconds: 0.5 } };

describe('the recordings a dream unpacks as it is entered', () => {
    beforeEach(() => vi.stubGlobal('fetch', async () => new Response(new ArrayBuffer(8))));
    afterEach(() => vi.unstubAllGlobals());

    it('are only those wanted, each once', async () => {
        const { seen, context } = unpacking();
        const takes = new RecordedTakes(context, 'doors', sets);
        expect(takes.pick('knob')).toBeUndefined();
        takes.ready('knob');
        await vi.waitFor(() => expect(takes.pick('knob')).toBeDefined());
        expect(seen.files).toBe(1);
    });

    it('are unpacked one at a time, whatever asks for them', async () => {
        const { seen, context } = unpacking();
        const takes = [new RecordedTakes(context, 'doors', sets), new RecordedTakes(context, 'player', sets)];
        for (const each of takes) for (const id of ['knob', 'lever', 'hasp'] as const) each.ready(id);
        await vi.waitFor(() => expect(seen.files).toBe(6));
        expect(seen.most).toBe(1);
    });

    it('come in turn when all are wanted some time, but for one asked for at once', async () => {
        vi.useFakeTimers();
        const { seen, context } = unpacking();
        const takes = new RecordedTakes(context, 'player', sets);
        takes.readyInTurn(2);
        await vi.advanceTimersByTimeAsync(1000);
        expect(seen.files).toBe(1);
        takes.pick('hasp');
        await vi.advanceTimersByTimeAsync(500);
        expect(seen.files).toBe(2);
        await vi.advanceTimersByTimeAsync(10_000);
        expect(seen.files).toBe(3);
        vi.useRealTimers();
    });

    it('leave the thunder out until there is a strike to hear', async () => {
        const { seen, context } = unpacking();
        const thunder = new Thunder(context, () => undefined, {} as never);
        await new Promise((resolve) => setTimeout(resolve, 5));
        expect(seen.files).toBe(0);
        await thunder.ready('far');
        expect(thunder.any('far')).toBeDefined();
        await vi.waitFor(() => expect(seen.files).toBe(thunderRecordings.far.length));
    });
});
