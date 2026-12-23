import { describe, expect, test } from 'vitest';
import { archetypes } from '../../design/archetypes';
import { typedKeys } from '../../shared/objects';
import type { Vec3 } from '../../types/geometry';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { assembleChunk } from '../buildChunk';

const size = 16;
const block = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((z) => ({ x, z })));

type Edge = { from: Vec3; to: Vec3; count: number };

/** How far apart two edges may lie, in metres, and still show no light between them. */
const hairline = 0.05;

const apart = (a: Edge, b: Edge): number =>
    Math.max(
        Math.hypot(a.from[0] - b.from[0], a.from[1] - b.from[1], a.from[2] - b.from[2]),
        Math.hypot(a.to[0] - b.to[0], a.to[1] - b.to[1], a.to[2] - b.to[2]),
    );

const turned = ({ from, to, count }: Edge): Edge => ({ from: to, to: from, count });

/** The edges only one triangle of rock has, over the ground and well inside the nine chunks round the origin. */
const openEdges = (seed: number, archetype: keyof typeof archetypes): Vec3[] => {
    const layout = new WorldLayout(seed, emptySave(), { zone: 'forest', archetype });
    const edges = new Map<string, Edge>();
    const grounds = new Map<string, (x: number, z: number) => number>();
    for (const at of block) {
        const info = layout.commitInfo(at);
        const context = assembleChunk(info);
        grounds.set(`${at.x},${at.z}`, (x, z) => context.groundHeight([x, z]) + info.elevation);
        for (const { slot, positions } of context.mesh.entries()) {
            if (!slot.material.startsWith('crag')) continue;

            for (let v = 0; v < positions.length; v += 9) {
                const corners = [0, 3, 6].map(
                    (offset): Vec3 => [
                        positions[v + offset] + at.x * size,
                        positions[v + offset + 1] + info.elevation,
                        positions[v + offset + 2] + at.z * size,
                    ],
                );
                corners.forEach((from, index) => {
                    const to = corners[(index + 1) % 3];
                    const key = [from, to]
                        .map((point) => point.map((value) => Math.round(value * 50)).join())
                        .sort()
                        .join('|');
                    const edge = edges.get(key);
                    if (edge) edge.count++;
                    else edges.set(key, { from, to, count: 1 });
                });
            }
        }
    }
    const single = [...edges.values()].filter(({ count }) => count === 1);
    return single.flatMap((edge) => {
        const { from, to } = edge;
        if (Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2]) < 0.1) return [];

        const [x, y, z] = [0, 1, 2].map((axis) => (from[axis] + to[axis]) / 2);
        const [cx, cz] = [Math.floor(x / size), Math.floor(z / size)];
        const ground = grounds.get(`${cx},${cz}`)?.(x - cx * size, z - cz * size);
        const isInside = x > -4 && z > -4 && x < size + 4 && z < size + 4;
        if (!isInside || ground === undefined || y < ground + 0.15) return [];

        const isMet = single.some(
            (other) => other !== edge && (apart(edge, other) < hairline || apart(edge, turned(other)) < hairline),
        );
        return isMet ? [] : [[x, y, z]];
    });
};

describe('crags', () => {
    const rooms = typedKeys(archetypes).filter((id) => archetypes[id].zone === 'forest');

    test.each(rooms)('the rock of %s closes on itself, across every border', (archetype) => {
        const open = openEdges(7, archetype);
        expect(open).toEqual([]);
    });
});
