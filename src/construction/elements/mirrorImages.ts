import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp3 } from '../../shared/vectors';
import type { Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import type { Soup } from '../sculpt/propDecay';

/**
 * Illusions built rather than rendered: the picture a glass would show, set up behind it, and the shadow a lamp would
 * throw, laid on the wall. A real mirror (`mirror` in a material) shows the room from one place, softly, and never another
 * mirror; these are as sharp as the room and can disagree with it.
 */

const cornerOf = (values: readonly number[], corner: number): Vec3 => [
    values[corner * 3],
    values[corner * 3 + 1],
    values[corner * 3 + 2],
];

/** The corners of each triangle of a soup, the second and third changed over, as a mirror winds them. */
const rewound = (soup: Soup): number[] =>
    Array.from({ length: soup.positions.length / 3 }, (_, corner) => corner + [0, 1, -1][corner % 3]);

/** Draws `draw` as a glass across the current frame's x would show it: left for right, everything else as it is. */
export const drawMirrored = (mesh: MeshBatcher, draw: () => void): void =>
    mesh.rework(draw, (drawn) =>
        drawn.map(({ slot, soup }) => {
            const order = rewound(soup);
            const flipped = (values: readonly number[]) =>
                order.flatMap((corner) => {
                    const [x, y, z] = cornerOf(values, corner);
                    return [-x, y, z];
                });
            return {
                slot,
                soup: {
                    positions: flipped(soup.positions),
                    normals: flipped(soup.normals),
                    uvs: order.flatMap((corner) => [soup.uvs[corner * 2], soup.uvs[corner * 2 + 1]]),
                },
            };
        }),
    );

/** How far off the wall a shadow is laid. */
const shadowProud = 0.004;

/**
 * Draws not `draw` but the shadow it would throw from a lamp at `lamp` on a wall across the current frame's z at 0, which
 * the lamp faces from +z. Whatever is drawn stands between the two.
 */
export const drawShadowOf = (mesh: MeshBatcher, material: MaterialKey, lamp: Vec3, draw: () => void): void =>
    mesh.rework(draw, (drawn) => {
        const soup: Soup = { positions: [], normals: [], uvs: [] };
        const thrown = (point: Vec3): Vec3 => {
            const [x, y] = lerp3(lamp, point, lamp[2] / (lamp[2] - point[2]));
            return [x, y, shadowProud];
        };
        for (const part of drawn)
            for (let corner = 0; corner < part.soup.positions.length / 3; corner += 3) {
                const [a, b, c] = [0, 1, 2].map((offset) => thrown(cornerOf(part.soup.positions, corner + offset)));
                const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
                // The far side of a thing falls where its near side does, and is left out.
                if (area < 1e-6) continue;

                for (const [x, y, z] of [a, b, c]) {
                    soup.positions.push(x, y, z);
                    soup.normals.push(0, 0, 1);
                    soup.uvs.push(x, y);
                }
            }
        return [{ slot: { material }, soup }];
    });

/**
 * Draws a frame and its reflections between two facing mirrors, `layers` of them, each `shrink` times the last and as much
 * further off, all within `depth` metres: from in front it goes on for ever. `drawLayer` is handed each layer's scale and
 * how far back it is.
 */
export const drawReceding = (
    { layers, shrink, depth }: { layers: number; shrink: number; depth: number },
    drawLayer: (scale: number, back: number, layer: number) => void,
): void => {
    for (let layer = 0; layer < layers; layer++) {
        const scale = shrink ** layer;
        drawLayer(scale, depth * (1 - scale), layer);
    }
};
