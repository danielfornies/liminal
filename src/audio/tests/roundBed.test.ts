import { roundBed } from '../roundBed';
import { workOut } from '../rounds';

/** An audio context that notes how many samples long each sound it plays is. */
const playing = () => {
    const played: number[] = [];
    const context = {
        sampleRate: 400,
        currentTime: 0,
        createGain: () => ({ gain: { value: 1, setTargetAtTime: () => undefined } }),
        createBuffer: (_channels: number, length: number, rate: number) => ({
            length,
            duration: length / rate,
            copyToChannel: () => undefined,
        }),
        createBufferSource: () => ({
            buffer: undefined as AudioBuffer | undefined,
            connect: () => undefined,
            start() {
                played.push(this.buffer?.length ?? 0);
            },
        }),
    };
    return { played, context: context as unknown as AudioContext };
};

test('a sound worked out here is not begun before the first place that sounds so, and then once', async () => {
    const { played, context } = playing();
    const surf = { kind: 'surf', seed: 1 } as const;
    const bed = roundBed(context, surf, 1);
    await Promise.resolve();
    expect(played).toEqual([]);
    bed.begin();
    bed.begin();
    await vi.waitFor(() => expect(played).toEqual([workOut(surf, context.sampleRate).length]));
});
