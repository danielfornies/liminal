import type { SampleId } from '../../design/sampleLibrary';
import { RecordedSounds, recordingKeeping } from '../RecordedSounds';

/** Stands in for any part of the audio graph: whatever is asked of it gives another like it. */
const anything = (): never =>
    new Proxy(() => {}, {
        get: (_, name) => (name === Symbol.toPrimitive ? () => 1 : anything()),
        apply: () => anything(),
        set: () => true,
    }) as never;

const soundsAt = () => {
    const clock = { currentTime: 0, decodeAudioData: vi.fn(async () => ({ duration: 10 })) };
    const context = new Proxy(clock, { get: (own, name) => Reflect.get(own, name) ?? anything() });
    const sounds = new RecordedSounds(context as never, anything(), () => {}, anything());
    return { clock, sounds };
};

const loaded = () => new Promise((resolve) => setTimeout(resolve));

describe('the recordings kept unpacked', () => {
    const fetched = vi.fn<() => Promise<Response>>();
    beforeEach(() => {
        fetched.mockReset().mockImplementation(async () => new Response(new ArrayBuffer(8)));
        vi.stubGlobal('fetch', fetched);
        vi.stubGlobal('window', globalThis);
        // A bed takes any recording that suits the place, so it is held to the same one each time.
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        vi.stubGlobal('PannerNode', function pannerNode() {
            return anything();
        });
    });
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    const kept = (sounds: RecordedSounds) => (sounds as unknown as { buffers: Map<SampleId, unknown> }).buffers;

    it('are those of the place, let go a while after it is left and unpacked again without a download', async () => {
        const { clock, sounds } = soundsAt();
        sounds.update('street', 'serene', false, 1);
        await loaded();
        const ofStreet = [...kept(sounds).keys()].filter((id) => id !== 'knock-bedroom-door');
        expect(ofStreet.length).toBeGreaterThan(0);

        clock.currentTime = recordingKeeping.keepsFor * 3;
        sounds.update('street', 'serene', false, 1);
        expect([...kept(sounds).keys()]).toEqual(expect.arrayContaining(ofStreet));

        sounds.update('bedroom', 'serene', false, 1);
        clock.currentTime += recordingKeeping.keepsFor + recordingKeeping.tidiesEvery + 1;
        sounds.update('bedroom', 'serene', false, 1);
        const left = ofStreet.filter((id) => !kept(sounds).has(id));
        expect(left.length).toBeGreaterThan(0);

        fetched.mockClear();
        sounds.update('street', 'serene', false, 1);
        await loaded();
        expect([...kept(sounds).keys()]).toEqual(expect.arrayContaining(left));
        expect(fetched).not.toHaveBeenCalled();
    });

    it('stay for good where something else asked for them ahead of time', async () => {
        const { clock, sounds } = soundsAt();
        const id = 'song-rose-room' as SampleId;
        sounds.buffer(id);
        await loaded();
        clock.currentTime = recordingKeeping.keepsFor * 9;
        sounds.update('bedroom', 'serene', false, 1);
        expect(kept(sounds).has(id)).toBe(true);
    });
});
