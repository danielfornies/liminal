import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';
import { inPlanes } from '../sculpt/planes';
import { capsule, ellipsoid, type Solid, smoothUnion, subtract } from '../sculpt/sdf';
import { meshSolid } from '../sculpt/surfaceNets';
import { drawHumanSkull } from './skulls';

const bone: MaterialKey = 'grandIvory';

/** How far behind the front of the body its spine lies at height `y`, in its double curve. */
const spineAt = (y: number): number => -0.035 - 0.028 * Math.sin(((y - 0.98) / 0.52) * Math.PI * 1.6 - 1);

/** The pelvis: two broad wings, open in the middle, joined at the front and on the sacrum. */
const pelvis = (): Solid => {
    const wings = ([-1, 1] as const).flatMap((side) => [
        ellipsoid([side * 0.082, 0.965, -0.015], [0.024, 0.062, 0.066], [side * 0.55, 1, 0.1]),
        capsule([side * 0.08, 0.905, 0.01], [side * 0.012, 0.88, 0.05], 0.013),
        capsule([side * 0.075, 0.9, -0.01], [side * 0.045, 0.842, 0.006], 0.013),
    ]);
    const joined = smoothUnion(0.018, ...wings, ellipsoid([0, 0.945, -0.05], [0.036, 0.055, 0.018], [0, 1, -0.25]));
    return subtract(joined, ellipsoid([0, 0.915, 0.005], [0.046, 0.075, 0.042]), 0.008);
};

/** Twelve pairs of ribs hung from the spine and drawn together on the breastbone, the last two short of it. */
const drawRibs = (mesh: MeshBatcher): void => {
    for (let pair = 0; pair < 11; pair++) {
        const share = pair / 10;
        const top = 1.475 - share * 0.27;
        const [wide, deep] = [0.075 + 0.06 * Math.sin((0.2 + share * 0.62) * Math.PI), 0.075 + 0.02 * share];
        const reach = pair > 8 ? 0.55 : 1;
        for (const side of [-1, 1]) {
            const at = (step: number): Vec3 => {
                const angle = step * reach * Math.PI * 0.94;
                return [
                    side * wide * Math.sin(angle) + side * 0.012,
                    top - 0.055 * Math.sin(step * reach * Math.PI * 0.62),
                    spineAt(top) + 0.01 + deep * (1 - Math.cos(angle)),
                ];
            };
            for (let step = 0; step < 6; step++)
                mesh.tube(bone, at(step / 6), at((step + 1) / 6), 0.0065 - share * 0.001, 3);
        }
    }
    mesh.box(bone, [-0.016, 1.27, 0.108], [0.016, 1.45, 0.12]);
};

/** A long bone knuckled at both ends. */
const drawBone = (mesh: MeshBatcher, from: Vec3, to: Vec3, thick: number): void => {
    mesh.tube(bone, from, to, thick, 5);
    for (const end of [from, to]) mesh.sphere(bone, end, thick * 1.75, 5);
};

/** An arm hanging at `side`, two bones below the elbow, its fingers half curled. */
const drawArm = (mesh: MeshBatcher, side: number): void => {
    const [shoulder, elbow, wrist]: Vec3[] = [
        [side * 0.172, 1.45, -0.03],
        [side * 0.2, 1.16, -0.035],
        [side * 0.215, 0.925, 0.03],
    ];
    mesh.tube(bone, [side * 0.015, 1.465, 0.105], [side * 0.165, 1.485, -0.01], 0.0085, 4);
    mesh.orientedBox(bone, [side * 0.11, 1.4, -0.105], [0.075, 0.13, 0.008], [0.12, side * -0.35, side * 0.3]);
    drawBone(mesh, shoulder, elbow, 0.0125);
    for (const split of [-0.011, 0.011])
        mesh.tube(bone, [elbow[0] + split, elbow[1], elbow[2]], [wrist[0] + split, wrist[1], wrist[2]], 0.007, 4);
    for (let finger = 0; finger < 5; finger++) {
        const z = wrist[2] + (finger - 1.6) * 0.0165;
        const knuckle: Vec3 = [wrist[0] + side * 0.004, wrist[1] - (finger === 4 ? 0.05 : 0.082), z + 0.008];
        mesh.tube(bone, [wrist[0], wrist[1] - 0.012, wrist[2]], knuckle, 0.0045, 3);
        mesh.tube(bone, knuckle, [knuckle[0] - side * 0.02, knuckle[1] - 0.07, z + 0.022], 0.004, 3);
    }
};

/** A leg at `side`, hanging just clear of the stand, its toes let down. */
const drawLeg = (mesh: MeshBatcher, side: number): void => {
    const [hip, knee, ankle]: Vec3[] = [
        [side * 0.098, 0.905, 0.005],
        [side * 0.075, 0.5, 0.025],
        [side * 0.08, 0.125, -0.01],
    ];
    mesh.sphere(bone, [side * 0.075, 0.925, 0.005], 0.022, 6);
    drawBone(mesh, hip, knee, 0.0155);
    mesh.sphere(bone, [knee[0], knee[1] + 0.005, knee[2] + 0.027], 0.018, 5);
    drawBone(mesh, [knee[0], knee[1] - 0.028, knee[2]], ankle, 0.0135);
    mesh.tube(bone, [side * 0.1, knee[1] - 0.04, 0], [side * 0.1, 0.125, -0.02], 0.006, 4);
    mesh.ellipsoid(bone, [ankle[0], 0.09, ankle[2] - 0.03], [0.02, 0.022, 0.032], [0, 1, 0], 0, 5);
    for (let toe = 0; toe < 5; toe++) {
        const x = ankle[0] + side * (toe - 1.6) * 0.014;
        mesh.tube(bone, [ankle[0], 0.095, ankle[2]], [x, 0.05, ankle[2] + 0.15 - toe * 0.012], 0.005, 3);
    }
};

/**
 * A teaching skeleton hung by its crown from a stand on castors, every bone of cream plastic: a hollow-eyed skull, ribs you
 * can see through, arms that hang a little forward as if about to be used.
 */
export const addModelSkeleton = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.weighing(1067.48, () => {
            for (const angle of [0.6, 2.2, 3.8, 5.4])
                mesh.tube('metalDark', [0, 0.05, 0], [Math.cos(angle) * 0.3, 0.03, Math.sin(angle) * 0.3], 0.015, 4);
            mesh.tube('metalDark', [0, 0.05, -0.14], [0, 1.84, -0.14], 0.012, 5);
            mesh.tube('metalDark', [0, 0.05, 0], [0, 0.05, -0.14], 0.012, 5);
            mesh.tube('metalDark', [0, 1.84, -0.14], [0, 1.84, -0.01], 0.01, 4);
            mesh.tube('metalDark', [0, 1.84, -0.01], [0, 1.76, -0.01], 0.004, 3);
            for (let vertebra = 0; vertebra < 20; vertebra++) {
                const y = 0.975 + vertebra * 0.0315;
                const wide = 0.021 - vertebra * 0.0005;
                mesh.box(bone, [-wide, y, spineAt(y) - 0.018], [wide, y + 0.024, spineAt(y) + 0.016]);
            }
            mesh.faceted(bone, 'modelSkeleton:pelvis', () => inPlanes(meshSolid(pelvis(), 0.008), () => 0.02));
            drawRibs(mesh);
            for (const side of [-1, 1]) {
                drawArm(mesh, side);
                drawLeg(mesh, side);
            }
            mesh.withFrame(
                { position: [0, -0.005], turns: 0, pose: { pitch: 0.12, yaw: 0.2 } },
                () => drawHumanSkull(mesh, bone, 0.01),
                1.57,
            );
        });
        context.addCircleCollider([0, 0], 0.32, { top: 1.9 });
    });
