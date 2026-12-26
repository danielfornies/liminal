import type { ChunkContext } from '../ChunkContext';

/**
 * A 64-bit FNV-1a hash of a value's every number, string and flag, objects by sorted key, functions skipped.
 * With a `step`, numbers are rounded to whole steps first, so differences finer than it never show.
 */
export const fingerprint = (value: unknown, step?: number): string => {
    let low = 0x811c9dc5;
    let high = 0x01000193;
    const bytes = new Uint8Array(8);
    const view = new DataView(bytes.buffer);
    const feed = (byte: number) => {
        low = Math.imul(low ^ byte, 0x01000193);
        high = Math.imul(high ^ byte ^ (low >>> 24), 0x01000193);
    };
    const text = (string: string) => {
        for (let i = 0; i < string.length; i++) feed(string.charCodeAt(i) & 0xff);
        feed(0);
    };
    const primitive = (item: number | string | boolean) => {
        if (typeof item === 'number') {
            // Plus zero turns a rounded -0 into 0.
            view.setFloat64(0, step ? Math.round(item / step) + 0 : item);
            for (const byte of bytes) feed(byte);
        } else if (typeof item === 'boolean') feed(item ? 1 : 2);
        else text(String(item));
    };
    const visit = (item: unknown): void => {
        if (item === undefined || item === null) return feed(3);
        if (typeof item === 'function') return;
        if (typeof item !== 'object') return primitive(item as number | string | boolean);
        if (ArrayBuffer.isView(item) || Array.isArray(item)) {
            feed(4);
            for (const element of Array.from(item as ArrayLike<unknown>)) visit(element);
            return feed(5);
        }
        feed(6);
        for (const key of Object.keys(item).sort()) {
            text(key);
            visit((item as Record<string, unknown>)[key]);
        }
        feed(7);
    };
    visit(value);
    return `${(high >>> 0).toString(16)}${(low >>> 0).toString(16)}`;
};

/**
 * A fingerprint of everything a chunk gives the scene and the player, as laid out in `context`. Its `walls` are left out:
 * they only say which rooms need drawing.
 */
export const chunkFingerprint = (context: ChunkContext, step?: number): string => {
    const { ground, beasts, jolts, walls: _, ...contents } = context.contents();
    const [ox, oz] = context.origin;
    const heights = [1, 5, 8, 11, 15].flatMap((x) => [1, 5, 8, 11, 15].map((z) => ground([ox + x, oz + z])));
    return fingerprint(
        {
            record: context.info.record,
            elevation: context.info.elevation,
            batches: context.mesh.entries(),
            doors: context.hungDoors,
            beams: context.beams,
            contents,
            ...(beasts.length ? { wolves: context.beasts } : {}),
            ...(jolts.length ? { jolts } : {}),
            heights,
        },
        step,
    );
};
