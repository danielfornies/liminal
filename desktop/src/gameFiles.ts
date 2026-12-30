import { open, readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const types: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json',
    '.webmanifest': 'application/manifest+json',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
    '.m4a': 'audio/mp4',
};

/** The first and last byte a request asks for, of a file `size` bytes long, or undefined where it asks for them all. */
const rangeOf = (header: string | null, size: number): [number, number] | undefined => {
    const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(header ?? '') ?? [];
    if (!from && !to) return undefined;

    const last = from && to ? Math.min(Number(to), size - 1) : size - 1;
    return [from ? Number(from) : Math.max(0, size - Number(to)), last];
};

const readPart = async (path: string, first: number, last: number): Promise<Uint8Array<ArrayBuffer>> => {
    const file = await open(path);
    try {
        const part = new Uint8Array(last - first + 1);
        await file.read(part, 0, part.length, first);
        return part;
    } finally {
        await file.close();
    }
};

/**
 * Answers the page's requests from the built game in `folder`, as a server would. Music is asked for in parts, so that a
 * clip can begin in its middle.
 */
export const serveGame =
    (folder: string) =>
    async (request: Request): Promise<Response> => {
        const { pathname } = new URL(request.url);
        const path = resolve(folder, `.${decodeURIComponent(pathname === '/' ? '/index.html' : pathname)}`);
        if (!path.startsWith(folder + sep)) return new Response(null, { status: 403 });

        const size = await stat(path).then(
            (file) => (file.isFile() ? file.size : undefined),
            () => undefined,
        );
        if (size === undefined) return new Response(null, { status: 404 });

        const headers = {
            'Content-Type': types[extname(path)] ?? 'application/octet-stream',
            'Accept-Ranges': 'bytes',
        };
        const range = rangeOf(request.headers.get('Range'), size);
        if (!range) return new Response(await readFile(path), { headers: { ...headers, 'Content-Length': `${size}` } });

        const [first, last] = range;
        if (first > last) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });

        return new Response(await readPart(path, first, last), {
            status: 206,
            headers: {
                ...headers,
                'Content-Length': `${last - first + 1}`,
                'Content-Range': `bytes ${first}-${last}/${size}`,
            },
        });
    };
