import { isHandheld } from '../player/touch';

let last: Promise<unknown> = Promise.resolve();

/**
 * The rate a phone unpacks sounds at, in hertz: nearly half of what they are recorded at, so they take nearly half the memory,
 * and still all a phone's speaker gives of a whisper or a far-off siren.
 */
const handheldRate = 24000;

/** Sounds unpack to the rate of the context that unpacks them, and play in any other. */
const unpackerFor = (context: BaseAudioContext): BaseAudioContext => {
    if (!isHandheld || context.sampleRate <= handheldRate) return context;

    return new OfflineAudioContext(1, 1, handheldRate);
};

/**
 * Unpacks a sound file, after every other asked for before it. Many at once take several times the memory of one, and a
 * phone closes the page for it.
 */
export const unpacked = (context: BaseAudioContext, file: ArrayBuffer): Promise<AudioBuffer> => {
    const sound = last.then(() => unpackerFor(context).decodeAudioData(file));
    last = sound.catch(() => undefined);
    return sound;
};
