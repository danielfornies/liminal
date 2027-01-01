import { polar } from '../../shared/geometry';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { extrudeOutline } from '../elements/facadeSite';
import type { MeshBatcher } from '../MeshBatcher';

/** What the town has put up along the streets of the estate on the hill, all of it galvanised and none of it in use. */

/** The outline of a disc or any other regular plate `radius` round `[x, y]`. */
export const plateOutline = ([x, y]: Vec2, radius: number, sides: number, turn = 0): Vec2[] =>
    Array.from({ length: sides }, (_, side): Vec2 => {
        const angle = turn + (side / sides) * Math.PI * 2;
        return polar([x, y], angle, radius);
    });

/** A bin for litter clamped to a post, a green lid over its mouth. */
const drawLitterBin = (mesh: MeshBatcher): void => {
    mesh.cylinder('plasticBeige', [0, 0.2], 0.13, [0.62, 1.12], { segments: 12, topRadius: 0.155 });
    mesh.lathe(
        'signGreen',
        [0, 1.12, 0.2],
        [
            [0.17, 0],
            [0.17, 0.07],
            [0.13, 0.15],
            [0, 0.19],
        ],
        12,
    );
    mesh.box('rubber', [-0.08, 1.02, 0.34], [0.08, 1.1, 0.358], ['n']);
    for (const y of [0.72, 1]) mesh.box('metalDark', [-0.07, y, -0.06], [0.07, y + 0.03, 0.1]);
};

/** What hangs on a lamp of the estate, besides its light: a bin for litter, the back of a round sign, or the front of one. */
export type EstateLampExtra = 'bin' | 'signBack' | 'noEntry';

/** The lamps of the estate come on among the first, when the sun is on the horizon. */
const lampBehavior = { kind: 'dusk', after: 0.1 } as const satisfies LightBehavior;

/** A slim street lamp, a flat head on one plain tapering post, reaching out over +z. It comes on at dusk, or as `behavior` has it. */
export const addEstateLamp = (
    context: ChunkContext,
    placement: PropPlacement,
    {
        height,
        extras,
        behavior = lampBehavior,
    }: { height: number; extras: readonly EstateLampExtra[]; behavior?: LightBehavior },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        mesh.cylinder('metalPaint', [0, 0], 0.075, [0, height], { segments: 12, topRadius: 0.042 });
        mesh.cylinder('metalPaint', [0, 0], 0.1, [0, 0.03], { segments: 12 });
        mesh.box('metalDark', [-0.035, 0.45, 0.066], [0.035, 0.85, 0.076], ['n']);
        mesh.tube('metalPaint', [0, height - 0.03, 0], [0, height + 0.07, 0.2], 0.035, 8);
        mesh.withFrame({ position: [0, 0.2], turns: 0, pose: { pitch: -0.1 } }, () => {
            mesh.roundedBox('metalPaint', [-0.13, height + 0.03, -0.04], [0.13, height + 0.1, 0.56], 0.03);
            mesh.box('frostedGlass', [-0.09, height + 0.022, 0.14], [0.09, height + 0.032, 0.5], ['top']);
            mesh.box(
                { material: 'estateLampLight', animation: behavior },
                [-0.075, height + 0.018, 0.18],
                [0.075, height + 0.021, 0.46],
                ['top'],
            );
        });
        context.addLight([0, height - 0.12, 0.45], { color: 0xffdcae, candela: 46, behavior });
        if (extras.includes('bin')) drawLitterBin(mesh);
        if (extras.includes('signBack')) {
            extrudeOutline(mesh, 'metalPaint', plateOutline([0, 2.55], 0.3, 24), [0.07, 0.085]);
            for (const y of [2.4, 2.66]) mesh.box('metalDark', [-0.2, y, 0.05], [0.2, y + 0.04, 0.07]);
        }
        if (extras.includes('noEntry')) {
            extrudeOutline(mesh, 'plasticRed', plateOutline([0, 2.5], 0.31, 24), [0.07, 0.088]);
            mesh.box('plasticWhite', [-0.21, 2.45, 0.088], [0.21, 2.55, 0.092], ['n']);
        }
        context.addCircleCollider([0, 0], 0.12);
    });

/** The sign of a street nobody may stop in: a blue disc in a red ring, one red bar across it from corner to corner. */
export const addNoParkingSign = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const middle: Vec2 = [0, 2.4];
        mesh.tube('metalPaint', [0, 0, 0], [0, 2.72, 0], 0.03, 8);
        extrudeOutline(mesh, 'plasticRed', plateOutline(middle, 0.3, 26), [0.032, 0.046]);
        extrudeOutline(mesh, 'paintBlue', plateOutline(middle, 0.235, 26), [0.046, 0.05]);
        mesh.orientedBox('plasticRed', [0, 2.4, 0.052], [0.48, 0.06, 0.005], [0, 0, -Math.PI / 4]);
        context.addCircleCollider([0, 0], 0.08);
    });

/** The town's grey cabinet for the wires of a street, standing with its back to a wall, its door to +z. */
export const addWireCabinet = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        mesh.box('concrete', [-0.3, 0, -0.12], [0.3, 0.14, 0.12], ['bottom']);
        mesh.box('plasticBeige', [-0.27, 0.14, -0.11], [0.27, 1.02, 0.1]);
        mesh.box('plasticBeige', [-0.3, 1.02, -0.13], [0.3, 1.07, 0.13]);
        mesh.box('metalDark', [-0.004, 0.2, 0.1], [0.004, 0.96, 0.103], ['n']);
        for (const y of [0.26, 0.31, 0.36]) mesh.box('metalDark', [0.06, y, 0.1], [0.22, y + 0.015, 0.103], ['n']);
        mesh.box('plasticYellow', [-0.2, 0.7, 0.1], [-0.08, 0.82, 0.102], ['n']);
        context.addBoxCollider({ x0: -0.3, z0: -0.13, x1: 0.3, z1: 0.13 });
    });

/** The iron cover of a drain set in a road, a ring in its frame. */
export const layManhole = ({ mesh }: ChunkContext, at: Vec2, height: number): void => {
    mesh.disc('metalDark', at, [0.27, 0.36], height);
    mesh.disc('metalRust', at, [0, 0.265], height + 0.002);
};

/** The blue disc of a roundabout on a short post, three white arrows chasing one another round it. */
export const addRoundaboutSign = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const middle: Vec2 = [0, 1.15];
        mesh.tube('metalPaint', [0, 0, 0], [0, 1.3, 0], 0.035, 8);
        extrudeOutline(mesh, 'plasticWhite', plateOutline(middle, 0.34, 26), [0.035, 0.048]);
        extrudeOutline(mesh, 'paintBlue', plateOutline(middle, 0.32, 26), [0.048, 0.052]);
        for (let arrow = 0; arrow < 3; arrow++) {
            const start = (arrow / 3) * Math.PI * 2;
            mesh.torus('plasticWhite', [0, middle[1], 0.052], 0.18, 0.022, { axis: 'z', arc: 1.3, turn: start });
            const tip = start + 1.36;
            const at = (out: number, angle: number): Vec3 => [
                Math.cos(angle) * out,
                middle[1] + Math.sin(angle) * out,
                0.076,
            ];
            mesh.triangle('plasticWhite', [at(0.115, tip), at(0.245, tip), at(0.18, tip + 0.42)], [0, 0, 1]);
        }
        context.addCircleCollider([0, 0], 0.08);
    });

/** The blue square over a crossing on foot: a white triangle in it, and in that somebody walking. */
export const addCrossingSign = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('metalPaint', [-0.05, 0, -0.04], [0.05, 3, 0.04], ['bottom']);
        mesh.box('plasticWhite', [-0.34, 2.24, 0.04], [0.34, 2.92, 0.09]);
        mesh.box('paintBlue', [-0.32, 2.26, 0.09], [0.32, 2.9, 0.094], ['n']);
        mesh.triangle(
            'plasticWhite',
            [
                [-0.28, 2.32, 0.096],
                [0.28, 2.32, 0.096],
                [0, 2.84, 0.096],
            ],
            [0, 0, 1],
        );
        // Head, body, and the two legs and arms of a stride.
        extrudeOutline(mesh, 'metalDark', plateOutline([0.005, 2.655], 0.028, 8), [0.096, 0.099]);
        for (const [from, to] of [
            [
                [0, 2.62],
                [-0.01, 2.49],
            ],
            [
                [-0.01, 2.49],
                [0.07, 2.36],
            ],
            [
                [-0.01, 2.49],
                [-0.08, 2.37],
            ],
            [
                [0, 2.59],
                [0.075, 2.51],
            ],
            [
                [0, 2.59],
                [-0.065, 2.52],
            ],
        ])
            mesh.tube('metalDark', [from[0], from[1], 0.098], [to[0], to[1], 0.098], 0.013, 4);
        context.addCircleCollider([0, 0], 0.1);
    });

/** A bench of the avenue facing +z: brown slats on legs of cast iron, an arm curling over at either end. */
export const addAvenueBench = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = 0.95;
        for (const x of [-half + 0.12, half - 0.12]) {
            mesh.tube('metalDark', [x, 0, 0.24], [x, 0.42, 0.2], 0.022, 6);
            mesh.tube('metalDark', [x, 0, -0.26], [x, 0.44, -0.17], 0.022, 6);
            mesh.tube('metalDark', [x, 0.44, -0.17], [x, 0.86, -0.3], 0.02, 6);
            mesh.tube('metalDark', [x, 0.41, -0.18], [x, 0.41, 0.22], 0.02, 6);
            mesh.tube('metalDark', [x, 0.42, 0.21], [x, 0.63, 0.17], 0.016, 6);
            mesh.tube('metalDark', [x, 0.63, 0.17], [x, 0.66, -0.23], 0.016, 6);
        }
        for (const z of [-0.12, 0, 0.12]) mesh.box('walnut', [-half, 0.43, z - 0.05], [half, 0.465, z + 0.05]);
        for (const [y, z] of [
            [0.6, -0.2],
            [0.74, -0.245],
        ])
            mesh.orientedBox('walnut', [0, y, z], [half * 2, 0.11, 0.03], [-0.3, 0, 0]);
        context.addSeat([0, 0.465, 0], { span: half - 0.3 });
        context.addSurface({ x0: -half + 0.2, z0: -0.1, x1: half - 0.2, z1: 0.15 }, 0.465, 'seat');
        context.addBoxCollider({ x0: -half, z0: -0.3, x1: half, z1: 0.26 }, { top: 0.86 });
    });
