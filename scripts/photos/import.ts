/**
 * Fetches the photographs of real surfaces listed in src/materials/textures/photoCatalog.ts from Poly Haven
 * (src/materials/AGENTS.md § Photographs):
 *
 *   node scripts/photos/import.ts            fetches every photograph not yet in public/textures/
 *   node scripts/photos/import.ts <name>...  fetches these again
 *
 * Each becomes public/textures/<name>/ with its 1K colour, OpenGL normal and AO/roughness/metal maps, and
 * public/textures/CREDITS.md is written again to list every one. The site is nearly full (infra/AGENTS.md), so
 * the tools of `brew install jpeg-turbo` pack each image: a normal map with every pixel kept, the colour and the
 * AO/roughness/metal at quality 90, whose change is finer than the photographs' own grain. A photograph whose size on Poly Haven
 * differs from the metres the catalogue gives it is reported, for the catalogue to be put right.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { type PhotoName, photoCatalog } from '../../src/materials/textures/photoCatalog.ts';

const texturesFolder = resolve(import.meta.dirname, '../../public/textures');

/** The maps fetched, by the name Poly Haven gives each and the file it becomes. */
const maps = [
    ['Diffuse', 'color.jpg'],
    ['nor_gl', 'normal.jpg'],
    ['arm', 'arm.jpg'],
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

/** An image packed for the site, by the lossy way only where it comes out smaller. */
const pack = (map: (typeof maps)[number][0], image: Buffer): Buffer => {
    const whole = run('jpegtran', ['-copy', 'none', '-optimize', '-progressive'], image);
    if (map === 'nor_gl') return whole;

    const pixels = run('djpeg', ['-ppm'], image);
    const lossy = run('cjpeg', ['-quality', '90', '-optimize', '-progressive', '-sample', '2x2'], pixels);
    return lossy.length < whole.length ? lossy : whole;
};

const names = Object.keys(photoCatalog) as PhotoName[];
const asked = process.argv.slice(2);
for (const name of asked) if (!names.includes(name as PhotoName)) throw new Error(`No photograph ${name}`);

const credits: string[] = [];
for (const name of names) {
    const { asset, meters } = photoCatalog[name];
    const info = await fetchJson<AssetInfo>(`https://api.polyhaven.com/info/${asset}`);
    const authors = Object.keys(info.authors).join(', ');
    credits.push(`- \`${name}/\`: "${info.name}" by ${authors}, https://polyhaven.com/a/${asset}, ${meters} m across`);
    const measured = info.dimensions[0] / 1000;
    if (Math.abs(measured - meters) > 0.01) console.warn(`${name}: Poly Haven gives ${measured} m, not ${meters} m`);

    const folder = join(texturesFolder, name);
    if (existsSync(join(folder, 'arm.jpg')) && !asked.includes(name)) continue;

    const files = await fetchJson<AssetFiles>(`https://api.polyhaven.com/files/${asset}`);
    mkdirSync(folder, { recursive: true });
    for (const [map, file] of maps) {
        const response = await fetch(files[map]['1k'].jpg.url);
        if (!response.ok) throw new Error(`${asset} ${map}: ${response.status}`);

        writeFileSync(join(folder, file), pack(map, Buffer.from(await response.arrayBuffer())));
    }
    console.log(`${name}: ${asset}`);
}

writeFileSync(
    join(texturesFolder, 'CREDITS.md'),
    `# Credits

Each folder holds the 1K colour (\`color.jpg\`), OpenGL normal (\`normal.jpg\`) and AO/roughness/metal
(\`arm.jpg\`) maps of a texture from Poly Haven, released under CC0. \`scripts/photos/import.ts\` writes this
list.

${credits.join('\n')}
`,
);
