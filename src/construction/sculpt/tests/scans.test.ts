import { describe, expect, it } from 'vitest';
import { type ScanId, scanIds, scans } from '../../../design/scans';
import { SeededRandom } from '../../../shared/random';
import type { Vec3 } from '../../../types/geometry';
import { MeshBatcher } from '../../MeshBatcher';
import { decodeScan, encodeScan, scanBounds, scanOf, scanSolid } from '../scans';
import { drawScan, type ScanVision, scanVisionOf, visionReach } from '../scanVisions';

const triangles = (mesh: MeshBatcher): number =>
    mesh.entries().reduce((sum, { positions }) => sum + positions.length / 9, 0);

const boundsOfMesh = (mesh: MeshBatcher): [Vec3, Vec3] => {
    const min: Vec3 = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
    const max: Vec3 = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (const { positions } of mesh.entries())
        for (let i = 0; i < positions.length; i++) {
            min[i % 3] = Math.min(min[i % 3], positions[i]);
            max[i % 3] = Math.max(max[i % 3], positions[i]);
        }
    return [min, max];
};

describe('scanned sculptures', () => {
    it('keeps a scan whole through its file', () => {
        const positions = Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]);
        const fine = Uint16Array.from([0, 1, 2, 0, 2, 3, 0, 3, 1, 1, 3, 2]);
        const coarse = Uint16Array.from([0, 1, 2]);
        const distances = Float32Array.from({ length: 27 }, (_, i) => (i % 3) * 0.1 - 0.1);
        const bytes = encodeScan({
            bounds: [
                [0, 0, 0],
                [1, 1, 1],
            ],
            surface: { positions, fine, coarse },
            field: { origin: [-0.5, -0.5, -0.5], cell: 1, counts: [3, 3, 3], distances },
        });
        const read = decodeScan(Uint8Array.from(bytes).buffer);
        expect([...read.surface.fine]).toEqual([...fine]);
        expect([...read.surface.coarse]).toEqual([...coarse]);
        read.surface.positions.forEach((value, i) => {
            expect(value).toBeCloseTo(positions[i], 3);
        });
        expect(read.field.counts).toEqual([3, 3, 3]);
    });

    for (const id of scanIds)
        it(`stands ${id} as tall as it is listed, its field wrapped round its surface`, () => {
            const [min, max] = scanBounds(id);
            expect(min[1]).toBeCloseTo(0, 2);
            expect(max[1]).toBeCloseTo(scans[id].height, 2);

            const { surface, field } = scanOf(id);
            const solid = scanSolid(id);
            const step = field.cell * 0.75;
            let agree = 0;
            let tried = 0;
            for (let vertex = 0; vertex < surface.positions.length / 3; vertex += 37) {
                const at = (sign: number) =>
                    [0, 1, 2].map(
                        (axis) =>
                            surface.positions[vertex * 3 + axis] + sign * surface.normals[vertex * 3 + axis] * step,
                    );
                const [ix, iy, iz] = at(-1);
                const [ox, oy, oz] = at(1);
                const [x, y, z] = at(0);
                tried++;
                // Thin limbs are narrower than a cell, so the surface is judged by its level and slope, not by
                // finding stone a fixed depth inside it.
                const level = Math.abs(solid.field(x, y, z));
                if (level < field.cell && solid.field(ox, oy, oz) > solid.field(ix, iy, iz)) agree++;
            }
            expect(agree / tried).toBeGreaterThan(0.9);
            expect(solid.field(0, max[1] + 1, 0)).toBeGreaterThan(0.5);
        });

    it('draws every way the dream sees a scan', () => {
        const visions: ScanVision[] = [
            { kind: 'whole' },
            { kind: 'decayed', decay: { kind: 'twisted', seed: 1, from: 0.6, to: 1.4, axis: [0, 1, 0] } },
            { kind: 'morphed', into: 'mercury', amount: 0.5 },
            { kind: 'blended', with: 'transi', turn: Math.PI / 2, shift: 0.12 },
            { kind: 'glued', with: 'zenobia', cut: 0.5, turn: Math.PI, tilt: 0.12 },
            { kind: 'evolved', seed: 2 },
        ];
        for (const vision of visions) {
            const mesh = new MeshBatcher([0, 0], 0.5);
            drawScan(mesh, 'marbleStatuary', 'mars', vision);
            expect(triangles(mesh), vision.kind).toBeGreaterThan(500);
            expect(triangles(mesh), vision.kind).toBeLessThan(60_000);
        }
    });

    it('draws every way the dream sees an animal', () => {
        const visions: ScanVision[] = [
            { kind: 'morphed', into: 'glycon', amount: 0.5 },
            { kind: 'evolved', seed: 1 },
            { kind: 'mirrored', cut: 0.5 },
            { kind: 'stilted', stretch: 4 },
            { kind: 'echoed', count: 4 },
            { kind: 'unhewn', freed: 0.55, seed: 1 },
        ];
        for (const vision of visions) {
            const mesh = new MeshBatcher([0, 0], 0.5);
            drawScan(mesh, 'mossStone', 'khmerLion', vision);
            expect(triangles(mesh), vision.kind).toBeGreaterThan(500);
            expect(triangles(mesh), vision.kind).toBeLessThan(20_000);

            const [min, max] = boundsOfMesh(mesh);
            const [across, up, along] = visionReach('khmerLion', vision);
            const [, own] = scanBounds('khmerLion');
            const slack = 1.12;
            expect(max[1], vision.kind).toBeLessThan(own[1] * up * slack);
            expect(Math.max(-min[0], max[0]), vision.kind).toBeLessThan(own[0] * across * slack);
            expect(Math.max(-min[2], max[2]), vision.kind).toBeLessThan(own[2] * along * slack);
        }
    });

    it('puts animals alone on stilts, back to back or half in the rock', () => {
        const random = new SeededRandom(9);
        const kindsOf = (id: ScanId) =>
            new Set(Array.from({ length: 600 }, () => scanVisionOf(random, id, 1)).map(({ kind }) => kind));
        const ofAnimals = ['mirrored', 'stilted', 'echoed', 'unhewn'] as const;
        for (const kind of ofAnimals) {
            expect(kindsOf('khmerLion')).toContain(kind);
            expect(kindsOf('mars')).not.toContain(kind);
        }
        // Lying down, it has no legs to stand on.
        expect(kindsOf('restingGoat')).not.toContain('stilted');
    });

    it('keeps scans whole where the world is plausible, and dreams most of them where it frays', () => {
        const random = new SeededRandom(5);
        const strange = (fraying: number) =>
            Array.from({ length: 400 }, () => scanVisionOf(random, 'mars', fraying)).filter(
                ({ kind }) => kind !== 'whole',
            ).length / 400;
        expect(strange(0)).toBeLessThan(0.08);
        expect(strange(1)).toBeGreaterThan(0.6);
    });
});
