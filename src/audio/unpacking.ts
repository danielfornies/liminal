let last: Promise<unknown> = Promise.resolve();

/**
 * Unpacks a sound file, after every other asked for before it. Many at once take several times the memory of one, and a
 * phone closes the page for it.
 */
export const unpacked = (context: BaseAudioContext, file: ArrayBuffer): Promise<AudioBuffer> => {
    const sound = last.then(() => context.decodeAudioData(file));
    last = sound.catch(() => undefined);
    return sound;
};
