import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { extrudeOutline } from '../elements/facadeSite';
import type { MeshBatcher } from '../MeshBatcher';

/** What the town has put up along the streets of the estate on the hill, all of it galvanised and none of it in use. */

/** The outline of a disc or any other regular plate `radius` round `[x, y]`. */
export const plateOutline = ([x, y]: Vec2, radius: number, sides: number, turn = 0): Vec2[] =>
    Array.from({ length: sides }, (_, side): Vec2 => {
        const angle = turn + (side / sides) * Math.PI * 2;
        return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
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

/** What hangs on a lamp of the estate, besides its light: a bin for litter, or the back of a round sign. */
export type EstateLampExtra = 'bin' | 'signBack';

/** A slim street lamp, a flat head on one plain tapering post, reaching out over +z. It is out: it is the middle of the day. */
export const addEstateLamp = (
    context: ChunkContext,
    placement: PropPlacement,
    { height, extras }: { height: number; extras: readonly EstateLampExtra[] },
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
        });
        if (extras.includes('bin')) drawLitterBin(mesh);
        if (extras.includes('signBack')) {
            extrudeOutline(mesh, 'metalPaint', plateOutline([0, 2.55], 0.3, 24), [0.07, 0.085]);
            for (const y of [2.4, 2.66]) mesh.box('metalDark', [-0.2, y, 0.05], [0.2, y + 0.04, 0.07]);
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
