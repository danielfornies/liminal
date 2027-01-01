/**
 * Fetches the photographs of real surfaces listed in src/materials/textures/photoCatalog.ts from Poly Haven
 * (src/materials/AGENTS.md § Photographs):
 *
 *   node scripts/photos/import.ts            fetches every photograph not yet in public/textures/
 *   node scripts/photos/import.ts <name>...  fetches these again
 *
 * Each becomes public/textures/<name>/ with its 1K colour, OpenGL normal and AO/roughness/metal maps, and
 * public/textures/CREDITS.md is written again to list every one. The site is nearly full (infra/AGENTS.md), so
 * `cwebp` (brew install webp) keeps the colour and AO/roughness/metal maps as WebP, whose change is finer than
 * the photographs' own grain, and `jpegtran` (brew install jpeg-turbo) packs the normal map with every pixel
 * kept. A photograph whose size on Poly Haven differs from the metres the catalogue gives it is reported, for
 * the catalogue to be put right.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runner, server } from '../gameModules.ts';

const { isLikeness } = await runner.import('/src/materials/textures/likenesses.ts');
const { photoCatalog } = await runner.import('/src/materials/textures/photoCatalog.ts');
await runner.close();
await server.close();

const texturesFolder = resolve(import.meta.dirname, '../../public/textures');

/** The maps fetched, by the name Poly Haven gives each and the file it becomes. */
const maps = [
    ['Diffuse', 'color.webp'],
    ['nor_gl', 'normal.jpg'],
    ['arm', 'arm.webp'],
] as const;

type AssetFiles = Record<string, Record<string, Record<string, { url: string }>>>;
type AssetInfo = { name: string; dimensions: [number, number]; authors: Record<string, string> };

const fetchJson = async <Shape>(url: string): Promise<Shape> => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);

    return (await response.json()) as Shape;
};

const run = (tool: string, options: string[], input: Buffer): Buffer =>
    execFileSync(tool, options, { input, maxBuffer: 16 * 1024 * 1024 });

/**
 * A map's image packed for the site. The normal map stays a JPEG: WebP halves its colour detail, which flattens
 * the relief, that of snow the most.
 */
const pack = (map: (typeof maps)[number][0], image: Buffer): Buffer =>
    map === 'nor_gl'
        ? run('jpegtran', ['-copy', 'none', '-optimize', '-progressive'], image)
        : run('cwebp', ['-quiet', '-m', '6', '-sharp_yuv', '-q', '85', '-o', '-', '--', '-'], image);

/** An image half as large each way, as a small thing is kept: more than that never shows on it. */
const halved = (image: Buffer): Buffer =>
    run(
        'cjpeg',
        ['-quality', '95', '-sample', '1x1', '-optimize'],
        run('djpeg', ['-scale', '1/2', '-dct', 'float'], image),
    );

const names = Object.keys(photoCatalog);
const asked = process.argv.slice(2);
for (const name of asked) if (!names.includes(name)) throw new Error(`No photograph ${name}`);

const credits: string[] = [];
for (const name of names) {
    const { asset, meters } = photoCatalog[name];
    const info = await fetchJson<AssetInfo>(`https://api.polyhaven.com/info/${asset}`);
    const authors = Object.keys(info.authors).join(', ');
    credits.push(
        `- \`${name}/\`: "${info.name}" by ${authors}, https://polyhaven.com/a/${asset}, ${isLikeness(name) ? 'wrapped round its model' : `${meters} m across`}`,
    );
    const measured = info.dimensions[0] / 1000;
    if (!isLikeness(name) && Math.abs(measured - meters) > 0.01)
        console.warn(`${name}: Poly Haven gives ${measured} m, not ${meters} m`);

    const folder = join(texturesFolder, name);
    if (existsSync(join(folder, 'arm.webp')) && !asked.includes(name)) continue;

    const files = await fetchJson<AssetFiles>(`https://api.polyhaven.com/files/${asset}`);
    mkdirSync(folder, { recursive: true });
    for (const [map, file] of maps) {
        const response = await fetch(files[map]['1k'].jpg.url);
        if (!response.ok) throw new Error(`${asset} ${map}: ${response.status}`);

        const image = Buffer.from(await response.arrayBuffer());
        writeFileSync(join(folder, file), pack(map, isLikeness(name) ? halved(image) : image));
    }
    console.log(`${name}: ${asset}`);
}

writeFileSync(
    join(texturesFolder, 'CREDITS.md'),
    `# Credits

Each folder holds the 1K colour (\`color.webp\`), OpenGL normal (\`normal.jpg\`) and AO/roughness/metal
(\`arm.webp\`) maps of a texture from Poly Haven, released under CC0. \`scripts/photos/import.ts\` writes this
list.

${credits.join('\n')}
`,
);
