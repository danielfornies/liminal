/** Bytes at the head of a pack that say how long its list of contents is. */
const lengthBytes = 4;

/** Several files as one: the length of a list of their names and sizes, the list, then the files, end to end. */
export const packed = (files: ReadonlyMap<string, Uint8Array>): Uint8Array<ArrayBuffer> => {
    const list = new TextEncoder().encode(JSON.stringify([...files].map(([name, { length }]) => [name, length])));
    const contents = [...files.values()];
    const pack = new Uint8Array(contents.reduce((sum, { length }) => sum + length, lengthBytes + list.length));
    new DataView(pack.buffer).setUint32(0, list.length);
    pack.set(list, lengthBytes);
    let at = lengthBytes + list.length;
    for (const file of contents) {
        pack.set(file, at);
        at += file.length;
    }
    return pack;
};

/** The files of a pack, by name. They share its memory. */
export const unpacked = (pack: ArrayBuffer): Map<string, Uint8Array<ArrayBuffer>> => {
    const listLength = new DataView(pack).getUint32(0);
    const list: [string, number][] = JSON.parse(
        new TextDecoder().decode(new Uint8Array(pack, lengthBytes, listLength)),
    );
    let at = lengthBytes + listLength;
    return new Map(
        list.map(([name, length]) => {
            const file = new Uint8Array(pack, at, length);
            at += length;
            return [name, file];
        }),
    );
};
