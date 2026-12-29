/**
 * Turns the museum scans listed in src/design/scans.ts into the game's files (src/design/AGENTS.md § Scanned
 * sculptures):
 *
 *   node scripts/scans/import.ts               imports every scan not yet in public/scans/
 *   node scripts/scans/import.ts <id>...       imports these scans again
 *   node scripts/scans/import.ts --look <id>... draws each as it stands once turned `upright`, without importing
 *
 * Each archive is downloaded once into a cache. Its mesh is stood upright at the height the table gives,
 * simplified to its fine and coarse levels, and measured for its distance field, then written gzipped to
 * public/scans/<id>.scan (construction/sculpt/scans.ts reads it). The credits there list every source.
 * A look is a picture of the front, the right side and the top, in the cache's `looks` folder.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createServer, createServerModuleRunner } from 'vite';
import { lookingAhead } from './lookingAhead.ts';
import { boundsOf, distanceGrid, drawLook, facingOut, levels, readMesh, reduced, stoodUp, welded } from './meshes.ts';

const root = resolve(import.meta.dirname, '../..');
const cacheFolder = join(root, 'node_modules/.cache/liminal-scans');
const looksFolder = join(cacheFolder, 'looks');
const scansFolder = join(root, 'public/scans');

/** Triangles kept of a scan before it is measured: enough for its field, few enough to measure quickly. */
const workingTriangles = 400_000;
/** Grid points along a scan's longest side for its field. */
const fieldResolution = 80;

const server = await createServer({
    root,
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, watch: null },
});
const runner = createServerModuleRunner(server.environments.ssr, { hmr: false });
const { scans, scanIds } = await runner.import('/src/design/scans.ts');
const { encodeScan, scanFile } = await runner.import('/src/construction/sculpt/scans.ts');

type Vec3 = [number, number, number];
type Scan = { title: string; artist?: string; made: string; museum: string; page: string; archive: string };
type Imported = Scan & { height: number; upright?: Vec3; looksAhead?: true; triangles: number };

/** Fetches `url` into `file`, unless an earlier run left it there. */
const downloaded = (url: string, file: string): void => {
    if (existsSync(file)) return;

    console.log(`Downloading ${url}`);
    mkdirSync(dirname(file), { recursive: true });
    execFileSync('curl', ['-sSfL', '-A', 'Mozilla/5.0', '-o', file, url]);
};

/** A glTF model and the buffers it names beside it, downloaded into `folder`. */
const gltfFileOf = (url: string, folder: string): string => {
    mkdirSync(folder, { recursive: true });
    const file = join(folder, basename(url));
    downloaded(url, file);
    const { buffers } = JSON.parse(readFileSync(file, 'utf8')) as { buffers: { uri: string }[] };
    for (const { uri } of buffers) downloaded(new URL(uri, url).href, join(folder, basename(uri)));
    return file;
};

/** The scan's mesh file, downloaded and unpacked into the cache if it is not there yet. */
const meshFileOf = (id: string, { archive, page }: Scan): string => {
    const folder = join(cacheFolder, id);
    if (!archive.includes('://')) {
        const file = join(cacheFolder, archive);
        if (existsSync(file)) return file;

        throw new Error(`Download ${archive} by hand from ${page}, and put it in ${cacheFolder}`);
    }
    if (archive.endsWith('.gltf')) return gltfFileOf(archive, folder);

    const download = join(cacheFolder, basename(decodeURIComponent(archive)));
    downloaded(archive, download);
    if (/\.(fbx|glb)$/i.test(archive)) return download;

    if (!existsSync(folder)) {
        mkdirSync(folder, { recursive: true });
        execFileSync('unzip', ['-qq', '-o', download, '-d', folder]);
    }
    const files = (readdirSync(folder, { recursive: true }) as string[])
        .filter((file) => /\.(obj|stl)$/i.test(file) && !file.includes('__MACOSX'))
        .map((file) => join(folder, file))
        .sort((a, b) => statSync(b).size - statSync(a).size);
    if (!files.length) throw new Error(`No OBJ or STL in ${download}`);
    return files[0];
};

const standing = async (id: string, scan: Imported) => {
    const mesh = await reduced(await welded(await readMesh(meshFileOf(id, scan))), workingTriangles);
    const stood = facingOut(stoodUp(mesh, scan.upright ?? [0, 0, 0], scan.height));
    return scan.looksAhead ? stoodUp(lookingAhead(stood), [0, 0, 0], scan.height) : stood;
};

const look = async (id: string, scan: Imported) => {
    mkdirSync(looksFolder, { recursive: true });
    const file = join(looksFolder, `${id}.bmp`);
    drawLook(await standing(id, scan), file);
    execFileSync('sips', ['-s', 'format', 'png', file, '--out', file.replace(/bmp$/, 'png')], { stdio: 'ignore' });
    console.log(`${id}: ${file.replace(/bmp$/, 'png')}`);
};

const importScan = async (id: string, scan: Imported) => {
    const mesh = await standing(id, scan);
    const { positions, fine, coarse } = await levels(mesh, scan.triangles);
    const [min, max] = boundsOf(positions);
    const cell = Math.max(...max.map((value, axis) => value - min[axis])) / fieldResolution;
    const field = distanceGrid(mesh, cell, cell * 4);
    const bytes = gzipSync(encodeScan({ bounds: [min, max], surface: { positions, fine, coarse }, field }), {
        level: 9,
    });
    writeFileSync(join(scansFolder, scanFile(id)), bytes);
    console.log(
        `${id}: ${fine.length / 3} triangles, ${field.counts.join('×')} field, ${(bytes.length / 1024).toFixed(0)} KB`,
    );
};

const writeCredits = () => {
    const rows = scanIds.map((id: string) => {
        const { title, artist, made, museum, page } = scans[id] as Scan;
        return `| \`${scanFile(id)}\` | ${title} | ${artist ?? 'Unknown'}, ${made} | ${museum} | ${page} |`;
    });
    writeFileSync(
        join(scansFolder, 'CREDITS.md'),
        [
            '# Scanned sculptures',
            '',
            'These are free to use, from four archives. Those with a page on Three D Scans (https://threedscans.com), an',
            'archive of free scans begun by Oliver Laric, are scans he claims no copyright in, of works in the public',
            'domain. Those with a page on Poly Haven (https://polyhaven.com) are models given to the public domain under',
            'CC0. Those with a page on SMK Open (https://open.smk.dk) are scans of plaster casts in the National Gallery of',
            'Denmark, marked as public domain. Those with a page on MyMiniFactory (https://www.myminifactory.com) are scans by',
            'Thorvaldsens Museum of its own sculptures, given away under CC0. `scripts/scans/import.ts` stands each upright, simplifies it and measures its distance field.',
            '',
            '| File | Work | By | Held by | Source |',
            '| --- | --- | --- | --- | --- |',
            ...rows,
            '',
        ].join('\n'),
    );
};

try {
    const args = process.argv.slice(2);
    const looking = args[0] === '--look';
    const named = looking ? args.slice(1) : args;
    const unknown = named.filter((id) => !(id in scans));
    if (unknown.length) throw new Error(`No scan named ${unknown.join(', ')}`);

    mkdirSync(scansFolder, { recursive: true });
    const chosen: string[] = named.length
        ? named
        : looking
          ? scanIds
          : scanIds.filter((id: string) => !existsSync(join(scansFolder, scanFile(id))));
    for (const id of chosen) await (looking ? look : importScan)(id, scans[id] as Imported);
    if (!looking) writeCredits();
} finally {
    await runner.close();
    await server.close();
}
