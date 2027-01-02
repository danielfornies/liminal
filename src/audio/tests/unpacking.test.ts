import { afterEach, describe, expect, it, vi } from 'vitest';

const unpackedAt = async (isHandheld: boolean): Promise<number> => {
    vi.resetModules();
    vi.doMock('../../player/touch', () => ({ isHandheld }));
    const decodingAt = (sampleRate: number) => ({ sampleRate, decodeAudioData: async () => ({ sampleRate }) });
    vi.stubGlobal(
        'OfflineAudioContext',
        vi.fn(function offline(_channels: number, _length: number, sampleRate: number) {
            return decodingAt(sampleRate);
        }),
    );
    const { unpacked } = await import('../unpacking');
    const context = decodingAt(48000) as unknown as BaseAudioContext;
    return (await unpacked(context, new ArrayBuffer(1))).sampleRate;
};

describe('a sound unpacked', () => {
    afterEach(() => {
        vi.doUnmock('../../player/touch');
        vi.unstubAllGlobals();
    });

    it('takes about half the room on a phone', async () => {
        expect(await unpackedAt(true)).toBe(24000);
    });

    it('is as recorded anywhere else', async () => {
        expect(await unpackedAt(false)).toBe(48000);
    });
});
