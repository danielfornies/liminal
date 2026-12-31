import { CatmullRomCurve3, Matrix4, TubeGeometry, Vector3 } from 'three';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';

/** Things that ought to be straight, and are not: bars bent smoothly through any points, and columns that give way. */

const identity = new Matrix4();

/** A round bar `radius` thick, bent smoothly through `points` in `pieces` lengths, with no joint showing in it. */
export const windThrough = (
    mesh: MeshBatcher,
    material: MaterialKey,
    points: readonly Vec3[],
    radius: number,
    { sides = 12, pieces = points.length * 4 }: { sides?: number; pieces?: number } = {},
): void => {
    const curve = new CatmullRomCurve3(
        points.map((point) => new Vector3(...point)),
        false,
        'centripetal',
    );
    const geometry = new TubeGeometry(curve, mesh.segments(pieces, 6), radius, mesh.segments(sides, 5), false);
    mesh.geometry(material, geometry, identity, 'planar');
};

/**
 * What a column does instead of standing: `plain` it stands, `aside` it leans back from the hips to let somebody by,
 * `knotted` it is tied in a knot over head height, and `stepping` it has lifted its foot.
 */
export type ColumnManner = 'plain' | 'aside' | 'knotted' | 'stepping';

/** How far up a shaft `aside` begins to give, where it is back in line, and where a knot is tied. */
const [giveFrom, giveTo] = [0.5, 3.9];

/** A knot tied in a line that runs up through the origin, `size` metres from its middle to its loops. */
const knotAbout = (height: number, size: number): Vec3[] => {
    const steps = 22;
    return Array.from({ length: steps + 1 }, (_, step): Vec3 => {
        const share = step / steps;
        // A trefoil, cut where its line runs straight up and its two ends drawn out above and below.
        const angle = share * Math.PI * 2 + 0.62;
        const [x, y] = [Math.sin(angle) + 2 * Math.sin(2 * angle), Math.cos(angle) - 2 * Math.cos(2 * angle)];
        const inward = Math.sin(share * Math.PI) ** 0.35;
        const apart = Math.cos(share * Math.PI) * 0.16;
        return [
            (x / 3) * size * inward,
            height + (y / 3) * size * inward + (share - 0.5) * size * 0.9 * (1 - inward),
            (-Math.sin(3 * angle) / 3) * size * 0.95 * inward - apart,
        ];
    });
};

/** The line a shaft runs along from `foot` to `top`, giving way by `reach` towards +x. */
const lineOf = (manner: ColumnManner, [foot, top]: Vec2, reach: number): Vec3[] => {
    if (manner === 'knotted') {
        const middle = (foot + top) / 2 + 0.6;
        return [[0, foot, 0], [0, foot + 0.6, 0], ...knotAbout(middle, 0.85), [0, top - 0.4, 0], [0, top, 0]];
    }
    const steps = 14;
    return Array.from({ length: steps + 1 }, (_, step): Vec3 => {
        const y = foot + ((top - foot) * step) / steps;
        if (manner === 'plain') return [0, y, 0];
        if (manner === 'stepping') return [reach * Math.max(0, 1 - (y - foot) / 2.4) ** 2, y, 0];

        const share = Math.min(1, Math.max(0, (y - giveFrom) / (giveTo - giveFrom)));
        return [reach * Math.sin(share * Math.PI) ** 2, y, 0];
    });
};

/**
 * A stone column `radius` round and `height` tall over its frame's origin, on a square base under a square capital. It
 * gives way by `reach` metres towards +x in its `manner`, and stops a body where it stands and where it has got to.
 */
export const addMannerlyColumn = (
    context: ChunkContext,
    placement: PropPlacement,
    {
        manner,
        height,
        radius,
        reach,
        stone,
    }: { manner: ColumnManner; height: number; radius: number; reach: number; stone: MaterialKey },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const lifted = manner === 'stepping' ? 0.5 : 0;
        const [foot, top] = [lifted + 0.34, height - 0.42];
        const drawFoot = () => {
            const half = radius * 1.45;
            mesh.roundedBox(stone, [-half, 0, -half], [half, 0.14, half], 0.012, 1);
            mesh.torus(stone, [0, 0.2, 0], radius * 1.12, 0.07);
            mesh.torus(stone, [0, 0.31, 0], radius * 1.02, 0.04);
        };
        if (lifted) mesh.withFrame({ position: [reach, 0], turns: 0, pose: { roll: 0.42 } }, drawFoot, lifted - 0.12);
        else drawFoot();
        windThrough(mesh, stone, lineOf(manner, [foot, top], reach), radius, {
            sides: 18,
            pieces: manner === 'knotted' ? 64 : 24,
        });
        mesh.torus(stone, [0, top - 0.02, 0], radius * 1.04, 0.035);
        mesh.lathe(
            stone,
            [0, top, 0],
            [
                [radius, 0],
                [radius * 1.05, 0.08],
                [radius * 1.4, 0.24],
                [0, 0.24],
            ],
            20,
        );
        const cap = radius * 1.55;
        mesh.roundedBox(stone, [-cap, top + 0.24, -cap], [cap, height, cap], 0.012, 1);

        if (manner === 'stepping') context.addCircleCollider([reach * 0.7, 0], radius * 1.5, { bottom: 0, top: 2.6 });
        else if (manner === 'aside') {
            context.addCircleCollider([0, 0], radius * 1.45, { bottom: 0, top: 0.4 });
            context.addSegmentCollider([0, 0], [reach, 0], radius, { bottom: 0.4, top: 3 });
        } else context.addCircleCollider([0, 0], radius * 1.4);
    });
