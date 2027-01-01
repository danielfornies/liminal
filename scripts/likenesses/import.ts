/**
 * Writes the shapes of the small things in src/materials/textures/likenesses.ts to
 * src/construction/props/likenessShapes.ts (src/construction/props/AGENTS.md § Likenesses):
 *
 *   node scripts/likenesses/import.ts
 *
 * Each model is downloaded once from Poly Haven into a cache, stood on its feet at the height the table gives, and simplified
 * to a fine and a coarse level with its photograph still in place. `scripts/photos/import.ts` fetches the photographs.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { root, runner, server } from '../gameModules.ts';
import { gltfFileOf } from '../scans/download.ts';
import { boundsOf, readWrapped, stoodUp, wrappedLevel } from '../scans/meshes.ts';

const { likenesses } = await runner.import('/src/materials/textures/likenesses.ts');
const { encodeLikeness } = await runner.import('/src/construction/props/likenessShape.ts');

type Likeness = { asset: string; height: number; triangles: number };

const shapesFile = join(root, 'src/construction/props/likenessShapes.ts');

/** A coarse level's share of the fine one's triangles. */
const coarseShare = 0.3;

/** `values`, `stride` to a vertex, kept only for the vertices in `kept`, in that order. */
const keptOf = (values: Float32Array, stride: number, kept: number[]): number[] =>
    kept.flatMap((vertex) => Array.from(values.subarray(vertex * stride, vertex * stride + stride)));

const shapeOf = async ({ asset, height, triangles }: Likeness): Promise<Uint8Array> => {
    const url = `https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/${asset}/${asset}_1k.gltf`;
    const model = readWrapped(gltfFileOf(url, join(root, 'node_modules/.cache/liminal-likenesses', asset)));
    const { positions } = stoodUp(model, [0, 0, 0], height);
    const fine = await wrappedLevel({ ...model, positions }, triangles);
    const coarse = await wrappedLevel({ ...model, positions, indices: fine }, Math.round(triangles * coarseShare));
    const kept = [...new Set(fine)];
    const places = new Map(kept.map((vertex, place) => [vertex, place]));
    const placed = (corners: Uint32Array) => Array.from(corners, (vertex) => places.get(vertex) ?? 0);
    const outside = keptOf(model.uvs, 2, kept).filter((place) => place < -0.001 || place > 1.001);
    if (outside.length) throw new Error(`${asset} repeats its photograph, which a likeness may not`);

    return encodeLikeness({
        bounds: boundsOf(positions),
        positions: keptOf(positions, 3, kept),
        normals: keptOf(model.normals, 3, kept),
        uvs: keptOf(model.uvs, 2, kept),
        fine: placed(fine),
        coarse: placed(coarse),
    });
};

try {
    const lines: string[] = [];
    for (const [id, likeness] of Object.entries<Likeness>(likenesses)) {
        const bytes = await shapeOf(likeness);
        lines.push(`    ${id}: '${Buffer.from(bytes).toString('base64')}',`);
        console.log(`${id}: ${(bytes.length / 1024).toFixed(1)} KB`);
    }
    writeFileSync(
        shapesFile,
        `import type { Likeness } from '../../materials/textures/likenesses';

/** The shape of each likeness (\`likenessShape.ts\`), in base 64. \`scripts/likenesses/import.ts\` writes it. */
export const likenessShapes: Record<Likeness, string> = {
${lines.join('\n')}
};
`,
    );
    execFileSync(join(root, 'node_modules/.bin/biome'), ['format', '--write', shapesFile]);
} finally {
    await runner.close();
    await server.close();
}
