import { describe, expect, test } from 'vitest';
import { driveKinds, drivenRadius, driveStride } from '../../shared/drives';
import { slung } from '../elements/cables';
import { MeshBatcher } from '../MeshBatcher';
import { merged } from '../merge';
import { welded } from '../weld';

const box = (mesh: MeshBatcher) => mesh.box('metalDark', [-0.5, 0, -0.5], [0.5, 1, 0.5]);

describe('parts a machine drives', () => {
    test('carry their drive placed by the frame they are drawn in, corner by corner', () => {
        const mesh = new MeshBatcher([0, 0]);
        mesh.withFrame({ position: [4, 6], turns: 1 }, () =>
            mesh.driven({ kind: 'turn', pivot: [1, 2, 0], axis: [0, 0, 1], rate: 0.5, phase: 0.25 }, () => box(mesh)),
        );
        const [entry] = mesh.entries();
        expect(entry.drives?.length).toBe((entry.positions.length / 3) * driveStride);
        const drive = [...(entry.drives ?? [])].slice(0, driveStride);
        for (const [index, value] of [4, 2, 5, 0.25, 1, 0, 0, 0.5].entries())
            expect(drive[index]).toBeCloseTo(value, 5);
    });

    test('are drawn apart from what stands still, each keeping its own drive', () => {
        const mesh = new MeshBatcher([0, 0]);
        box(mesh);
        for (const phase of [0, 0.5])
            mesh.driven({ kind: 'slam', travel: [0, -1, 0], rate: 0.2, phase }, () => box(mesh));
        const { meshes } = merged(mesh.entries().map(welded));
        expect(meshes.map(({ corners }) => !!corners.drives).sort()).toEqual([false, true]);
        const drives = meshes.find(({ corners }) => corners.drives)?.corners.drives ?? new Float32Array();
        const phases = new Set(Array.from(drives).filter((_, index) => index % driveStride === 3));
        expect([...phases]).toEqual([3, 3.5]);
    });

    test('stand still once they are reworked, as a prop gone to ruin does', () => {
        const mesh = new MeshBatcher([0, 0]);
        mesh.rework(
            () => mesh.driven({ kind: 'slide', travel: [1, 0, 0], rate: 1, phase: 0 }, () => box(mesh)),
            (drawn) => drawn,
        );
        expect(mesh.entries().every(({ drives }) => !drives)).toBe(true);
    });

    test('stay within the radius they are drawn with', () => {
        const mesh = new MeshBatcher([0, 0]);
        mesh.driven({ kind: 'turn', pivot: [3, 0.5, 0], axis: [0, 0, 1], rate: 1, phase: 0 }, () => box(mesh));
        const [{ positions, drives }] = mesh.entries();
        // The far corner of the box is 3.5 m from the pivot, which is 3 m from the centre.
        expect(drivenRadius(positions, drives ?? new Float32Array(), [0, 0.5, 0])).toBeGreaterThan(6.5);
    });

    test('say how deep a slung cable hangs in the scale it is drawn at, and which way it runs', () => {
        const mesh = new MeshBatcher([0, 0]);
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale: 2 } }, () =>
            slung(mesh, [0, 3, 0], [4, 3, 0], 0.5, () => box(mesh), { rate: 0.2, phase: 0.25 }),
        );
        const [{ drives }] = mesh.entries();
        const drive = [...(drives ?? [])].slice(0, driveStride);
        for (const [index, value] of [0, 6, 0, driveKinds.indexOf('strung') + 0.25, 1, 0, 0, 0.2].entries())
            expect(drive[index]).toBeCloseTo(value, 5);
    });
});
