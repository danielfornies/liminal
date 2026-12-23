import chunkWorkerUrl from '../construction/chunkWorker?worker&url';
import { scanFile } from '../construction/sculpt/scans';
import { scanIds } from '../design/scans';
import textureWorkerUrl from '../materials/textures/textureWorker?worker&url';

/**
 * Downloads what every world needs before its first room into the browser's cache, one file at a time and
 * behind anything else the page asks for, while the player is still choosing on the title card. A file that
 * fails is left for the world to ask for itself.
 */
export const fetchWorldFiles = async (): Promise<void> => {
    const scans = scanIds.map((id) => `${import.meta.env.BASE_URL}scans/${scanFile(id)}`);
    for (const url of [chunkWorkerUrl, textureWorkerUrl, ...scans]) {
        const response = await fetch(url, { priority: 'low' }).catch(() => undefined);
        await response?.arrayBuffer().catch(() => undefined);
    }
};
