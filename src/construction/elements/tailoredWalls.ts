import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp, lerp } from '../../shared/math';
import { unit } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { stud } from './fixings';

/** Walls made the way clothes and furniture are: one buttoned like an old sofa, and one that does up with a zip. */

/** How far apart the buttons of a padded wall stand, how far it puffs between them, and the steps it is drawn in. */
const padding = { pitch: 0.96, puff: 0.15, step: 0.16 };

/** How far the padding stands out `along` and `up` a wall: full between its seams, drawn in along them and at its edges. */
const puffAt = (along: number, up: number, [from, to]: Vec2, [bottom, top]: Vec2): number => {
    const { pitch, puff } = padding;
    const [rising, falling] = [(along + up) / pitch, (along - up) / pitch];
    const between = Math.abs(Math.sin(rising * Math.PI) * Math.sin(falling * Math.PI)) ** 0.42;
    const edge = Math.min(along - from, to - along, up - bottom, top - up);
    return 0.015 + puff * between * clamp(edge / 0.16, 0, 1) ** 0.5;
};

/** Splits `[from, to]` into steps that keep to the grid of the padding's seams, the ends wherever they fall. */
const seamSteps = (from: number, to: number): number[] => {
    const { step } = padding;
    const inner = Array.from({ length: Math.ceil((to - from) / step) + 1 }, (_, index) =>
        Number(((Math.ceil(from / step) + index) * step).toFixed(4)),
    ).filter((at) => at > from + 0.02 && at < to - 0.02);
    return [from, ...inner, to];
};

/**
 * Covers the edge wall at `side`, over `span` along it and between `heights`, in deep padding buttoned in diamonds, as
 * the back of an old leather sofa is, with a piped border round it.
 */
export const padWall = (
    context: ChunkContext,
    side: Side,
    span: Vec2,
    heights: Vec2,
    { cover, button }: { cover: MaterialKey; button: MaterialKey },
): void => {
    if (span[1] - span[0] < 0.4 || heights[1] - heights[0] < 0.4) return;

    const { mesh } = context;
    const point = (along: number, up: number): Vec3 => wallFacePoint(side, along, up, puffAt(along, up, span, heights));
    const [out, small] = [wallFaceNormal(side), 0.03];
    const normal = (along: number, up: number): Vec3 => {
        const slope = (da: number, du: number) =>
            (puffAt(along + da, up + du, span, heights) - puffAt(along - da, up - du, span, heights)) / (2 * small);
        const [across, rise] = [slope(small, 0), slope(0, small)];
        return unit(out[0] === 0 ? [-across, -rise, out[2]] : [out[0], -rise, -across]);
    };
    const [alongs, ups] = [seamSteps(...span), seamSteps(...heights)];
    const draw = (corners: readonly [Vec2, Vec2, Vec2]) =>
        mesh.smoothTriangle(
            cover,
            corners.map(([along, up]) => point(along, up)) as [Vec3, Vec3, Vec3],
            corners.map(([along, up]) => normal(along, up)) as [Vec3, Vec3, Vec3],
            out,
        );
    for (let i = 0; i < alongs.length - 1; i++)
        for (let j = 0; j < ups.length - 1; j++) {
            const [a0, a1, u0, u1] = [alongs[i], alongs[i + 1], ups[j], ups[j + 1]];
            // Each square is cut along whichever seam is nearer to crossing it, so that the seams run straight.
            const middle = { rising: (a0 + a1 + u0 + u1) / 2, falling: (a0 + a1 - u0 - u1) / 2 };
            const offSeam = (at: number) => Math.abs(at / padding.pitch - Math.round(at / padding.pitch));
            if (offSeam(middle.falling) < offSeam(middle.rising)) {
                draw([
                    [a0, u0],
                    [a1, u0],
                    [a1, u1],
                ]);
                draw([
                    [a0, u0],
                    [a1, u1],
                    [a0, u1],
                ]);
            } else {
                draw([
                    [a0, u0],
                    [a1, u0],
                    [a0, u1],
                ]);
                draw([
                    [a1, u0],
                    [a1, u1],
                    [a0, u1],
                ]);
            }
        }
    const half = padding.pitch / 2;
    for (let row = Math.ceil(heights[0] / half); row * half < heights[1] - 0.1; row++)
        for (let column = Math.ceil(span[0] / half); column * half < span[1] - 0.1; column++) {
            if ((row + column) % 2 || row * half < heights[0] + 0.1 || column * half < span[0] + 0.1) continue;

            stud(mesh, button, wallFacePoint(side, column * half, row * half, 0.03), 0.05);
        }
    const border = 0.045;
    const corners: Vec2[] = [
        [span[0], heights[0]],
        [span[1], heights[0]],
        [span[1], heights[1]],
        [span[0], heights[1]],
    ];
    corners.forEach(([along, up], corner) => {
        const [nextAlong, nextUp] = corners[(corner + 1) % 4];
        mesh.tube(
            button,
            wallFacePoint(side, along, up, 0.03),
            wallFacePoint(side, nextAlong, nextUp, 0.03),
            border,
            8,
        );
    });
};

/** What shows behind a wall where it has come undone, and the light that comes through it. */
const undoneOn = {
    day: { sky: 'skyAfar', color: 0xcfe4ff, candela: 16 },
    night: { sky: 'paintedNight', color: 0x8fa6d8, candela: 4 },
} as const satisfies Record<string, { sky: MaterialKey; color: number; candela: number }>;
export type UndoneOn = keyof typeof undoneOn;

export type ZippedWall = {
    half: number;
    height: number;
    thickness: number;
    plaster: MaterialKey;
    /** What the plaster is lined with, which shows where it rolls back. */
    lining: MaterialKey;
    /** What each face has come undone on, the front first, and how high its slider has stuck; a face left out is whole. */
    faces: readonly [UndoneFace, UndoneFace?];
};
type UndoneFace = { onto: UndoneOn; slider: number; gape: number };

/** One tooth of a zip at `at`, its long way across towards `sign`. */
const tooth = (mesh: MeshBatcher, [x, y, z]: Vec3, sign: number): void =>
    mesh.box('brass', [x - 0.012 * sign, y - 0.02, z - 0.018], [x + 0.055 * sign, y + 0.02, z + 0.018]);

/** The slider, stuck, and its pull hanging down from it. */
const drawSlider = (mesh: MeshBatcher, y: number): void => {
    mesh.roundedBox('brass', [-0.13, y - 0.17, 0.03], [0.13, y + 0.12, 0.13], 0.035, 1);
    mesh.roundedBox('brass', [-0.035, y - 0.12, 0.12], [0.035, y + 0.07, 0.19], 0.02, 1);
    mesh.torus('brass', [0, y - 0.13, 0.17], 0.05, 0.014, { axis: 'x' });
    mesh.roundedBox('brass', [-0.06, y - 0.62, 0.155], [0.06, y - 0.17, 0.185], 0.012, 1);
    mesh.torus('brass', [0, y - 0.68, 0.17], 0.075, 0.022, { axis: 'z' });
};

/** One half of an undone face, on the side of `sign`: its flat plaster, the edge rolling back from the opening, and its teeth. */
const drawLapel = (
    mesh: MeshBatcher,
    { half, height, plaster, lining }: ZippedWall,
    { slider, gape }: UndoneFace,
    sign: 1 | -1,
): void => {
    const rows = 26;
    const openAt = (y: number) => gape * clamp((y - slider) / (height - slider), 0, 1) ** 0.75;
    const rollAt = (y: number) => 0.02 + 0.17 * clamp((y - slider) / 1.6, 0, 1);
    const at = (row: number) => slider + ((height - slider) * row) / rows;
    const turns = 9;
    const roll = (y: number, turn: number): { point: Vec3; normal: Vec3 } => {
        const [radius, angle] = [rollAt(y), (turn / turns) * Math.PI * 1.35];
        const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
        return {
            point: [sign * (openAt(y) + radius - radius * sin), y, radius - radius * cos],
            normal: [-sign * sin, 0, -cos],
        };
    };
    mesh.quad(
        plaster,
        [
            [sign * 0.02, 0, 0],
            [sign * half, 0, 0],
            [sign * half, slider, 0],
            [sign * 0.02, slider, 0],
        ],
        [0, 0, 1],
    );
    for (let row = 0; row < rows; row++) {
        const [y0, y1] = [at(row), at(row + 1)];
        const [x0, x1] = [y0, y1].map((y) => sign * (openAt(y) + rollAt(y)));
        mesh.quad(
            plaster,
            [
                [x0, y0, 0],
                [sign * half, y0, 0],
                [sign * half, y1, 0],
                [x1, y1, 0],
            ],
            [0, 0, 1],
        );
        for (let turn = 0; turn < turns; turn++) {
            const corners = [roll(y0, turn), roll(y0, turn + 1), roll(y1, turn + 1), roll(y1, turn)];
            const points = corners.map(({ point }) => point) as [Vec3, Vec3, Vec3, Vec3];
            const normals = corners.map(({ normal }) => normal) as [Vec3, Vec3, Vec3, Vec3];
            mesh.smoothQuad(lining, points, normals);
            mesh.smoothQuad(plaster, points, normals.map(([x, y, z]): Vec3 => [-x, -y, -z]) as typeof normals);
        }
    }
    for (let y = slider + 0.14; y < height - 0.03; y += 0.085)
        tooth(mesh, [sign * (openAt(y) + 0.01), y, rollAt(y)], -sign);
    for (let y = 0.05 + (sign > 0 ? 0.0425 : 0); y < slider - 0.1; y += 0.085)
        tooth(mesh, [sign * 0.03, y, 0.02], -sign);
};

/**
 * A wall standing free, `half` either way of its middle, that does up with a brass zip. It has come undone from the top
 * down to where the slider stuck, its plaster rolling back like cloth, and there is a sky inside it. It faces +z.
 */
export const addZippedWall = (context: ChunkContext, placement: PropPlacement, wall: ZippedWall): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const { half, height, thickness, plaster, faces } = wall;
        for (const [index, turns] of ([0, 2] as const).entries())
            mesh.withFrame({ position: [0, 0], turns }, () => {
                mesh.withFrame({ position: [0, thickness / 2], turns: 0 }, () => {
                    const face = faces[index];
                    if (!face) {
                        mesh.quad(
                            plaster,
                            [
                                [-half, 0, 0],
                                [half, 0, 0],
                                [half, height, 0],
                                [-half, height, 0],
                            ],
                            [0, 0, 1],
                        );
                        return;
                    }
                    const { sky, color, candela } = undoneOn[face.onto];
                    const behind = -thickness / 2 + 0.01;
                    mesh.quad(
                        sky,
                        [
                            [-half + 0.02, 0, behind],
                            [half - 0.02, 0, behind],
                            [half - 0.02, height, behind],
                            [-half + 0.02, height, behind],
                        ],
                        [0, 0, 1],
                    );
                    mesh.box('fabricDark', [-0.09, 0, -0.01], [0.09, face.slider, 0.012], ['n', 'top', 'bottom']);
                    for (const sign of [-1, 1] as const) drawLapel(mesh, wall, face, sign);
                    drawSlider(mesh, face.slider);
                    for (const share of [0.45, 0.8])
                        context.addLight([0, lerp(face.slider, height, share), 0.7], {
                            color,
                            candela: candela * share,
                            behavior: steadyLight,
                        });
                });
            });
        for (const sign of [-1, 1])
            mesh.quad(
                plaster,
                [
                    [sign * half, 0, -thickness / 2],
                    [sign * half, 0, thickness / 2],
                    [sign * half, height, thickness / 2],
                    [sign * half, height, -thickness / 2],
                ],
                [sign, 0, 0],
            );
        context.addWallCollider({ x0: -half, z0: -thickness / 2, x1: half, z1: thickness / 2 });
        context.addSight([0, thickness / 2], 1.6, 'wondrous');
    });
