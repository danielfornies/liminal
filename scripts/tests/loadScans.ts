import { readFile } from 'node:fs/promises';
import { loadScans } from '../../src/construction/sculpt/scans';

/** Loads the scanned sculptures from `public/scans/` before any test builds a room. */
await loadScans(async (file) => {
    const bytes = await readFile(new URL(`../../public/scans/${file}`, import.meta.url));
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
});
