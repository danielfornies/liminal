import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';

/** A prize's stuffing sewn into one of these. */
export const plushKinds = ['bear', 'rabbit', 'duck', 'elephant'] as const;
export type PlushKind = (typeof plushKinds)[number];

/** A soft lump of a toy at `at`, the same again across its middle where `mirrored`. */
const lump = (mesh: MeshBatcher, cloth: MaterialKey, at: Vec3, radii: Vec3, mirrored = false, up?: Vec3): void => {
    for (const side of mirrored ? [-1, 1] : [1])
        mesh.ellipsoid(
            cloth,
            [at[0] * side, at[1], at[2]],
            radii,
            up ? [up[0] * side, up[1], up[2]] : undefined,
            0,
            Math.max(...radii) > 0.15 ? 12 : 8,
        );
};

/** Each kind's head about the neck, facing +z: its muzzle, its ears, and the two black beads it looks with. */
const heads: Record<PlushKind, (mesh: MeshBatcher, cloth: MaterialKey, pale: MaterialKey) => void> = {
    bear: (mesh, cloth, pale) => {
        lump(mesh, cloth, [0, 0.2, 0], [0.26, 0.24, 0.23]);
        lump(mesh, cloth, [0.19, 0.39, -0.02], [0.09, 0.1, 0.05], true);
        lump(mesh, pale, [0.19, 0.385, 0.02], [0.055, 0.065, 0.03], true);
        lump(mesh, pale, [0, 0.13, 0.2], [0.12, 0.09, 0.09]);
        lump(mesh, 'inkBlack', [0, 0.18, 0.28], [0.045, 0.032, 0.025]);
    },
    rabbit: (mesh, cloth, pale) => {
        lump(mesh, cloth, [0, 0.19, 0], [0.22, 0.22, 0.21]);
        lump(mesh, cloth, [0.13, 0.58, -0.05], [0.065, 0.27, 0.04], true, [0.28, 1, -0.1]);
        lump(mesh, pale, [0.13, 0.57, -0.015], [0.036, 0.21, 0.025], true, [0.28, 1, -0.1]);
        lump(mesh, pale, [0.05, 0.12, 0.18], [0.07, 0.06, 0.06], true);
        lump(mesh, 'clownRed', [0, 0.16, 0.235], [0.026, 0.02, 0.02]);
    },
    duck: (mesh, cloth) => {
        lump(mesh, cloth, [0, 0.2, 0], [0.23, 0.23, 0.22]);
        lump(mesh, cloth, [0, 0.45, -0.03], [0.04, 0.08, 0.05], false, [0, 1, -0.5]);
        lump(mesh, 'plasticYellow', [0, 0.17, 0.26], [0.13, 0.035, 0.14]);
        lump(mesh, 'paintYellow', [0, 0.12, 0.23], [0.1, 0.025, 0.1]);
    },
    elephant: (mesh, cloth, pale) => {
        lump(mesh, cloth, [0, 0.2, 0], [0.24, 0.24, 0.22]);
        lump(mesh, cloth, [0.33, 0.2, -0.03], [0.19, 0.22, 0.035], true, [0.15, 1, 0]);
        lump(mesh, pale, [0.33, 0.2, 0], [0.14, 0.17, 0.025], true, [0.15, 1, 0]);
        const trunk: Vec3[] = [
            [0, 0.16, 0.18],
            [0, 0.05, 0.31],
            [0, -0.08, 0.36],
            [0, -0.17, 0.44],
            [0, -0.15, 0.53],
        ];
        for (let part = 0; part + 1 < trunk.length; part++) {
            const fat = 0.085 - part * 0.011;
            mesh.taperedTube(cloth, trunk[part], trunk[part + 1], [fat, fat - 0.011], 10);
            mesh.sphere(cloth, trunk[part + 1], fat - 0.011, 10);
        }
    },
};

/** How far a toy's head tips back when it looks up, in radians. */
const lookingUp = 0.75;

/**
 * A prize off a grabbing machine, sitting with its legs out before it: a metre tall at scale 1 and facing +z. One that
 * `looksUp` has its head tipped back, its beads on what hangs over it.
 */
export const addPlushToy = (
    context: ChunkContext,
    placement: PropPlacement,
    look: { kind: PlushKind; cloth: MaterialKey; pale: MaterialKey; looksUp: boolean },
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const { kind, cloth, pale, looksUp } = look;
        lump(mesh, cloth, [0, 0.3, 0], [0.29, 0.31, 0.26]);
        lump(mesh, pale, [0, 0.3, 0.07], [0.21, 0.23, 0.22]);
        lump(mesh, cloth, [0.17, 0.11, 0.3], [0.11, 0.23, 0.11], true, [0.25, 0.05, 1]);
        lump(mesh, pale, [0.225, 0.12, 0.5], [0.08, 0.08, 0.03], true);
        lump(mesh, cloth, [0.3, 0.36, 0.1], [0.08, 0.2, 0.08], true, [-0.55, 1, -0.5]);
        // The seam down its front, and the tag nobody cut off.
        for (let stitch = 0; stitch < 6; stitch++)
            mesh.box(
                'inkBlack',
                [-0.018, 0.2 + stitch * 0.05, 0.284 - Math.abs(stitch - 2) * 0.006],
                [0.018, 0.206 + stitch * 0.05, 0.292 - Math.abs(stitch - 2) * 0.006],
            );
        mesh.quad(
            'plasticWhite',
            [
                [0.27, 0.12, -0.12],
                [0.4, 0.1, -0.16],
                [0.4, 0.02, -0.16],
                [0.27, 0.04, -0.12],
            ],
            [0.3, 0, 1],
        );
        const pose = { pitch: looksUp ? -lookingUp : 0.08 };
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose },
            () => {
                heads[kind](mesh, cloth, pale);
                const bead: Vec3 = kind === 'bear' ? [0.1, 0.25, 0.205] : [0.1, 0.25, 0.18];
                lump(mesh, 'grandLeatherBlack', bead, [0.03, 0.034, 0.022], true);
            },
            0.55,
        );
        context.addCircleCollider([0, 0.12], 0.4, { top: 1 });
    });
