import { wingRandom } from '../../design/moods';
import type { MaterialKey } from '../../materials/materialCatalog';
import { directionTo, distanceBetween, polarOffset } from '../../shared/geometry';
import { onCircle } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { slung } from '../elements/cables';
import { addLeafClump } from '../elements/nature';
import { drawPlate } from '../elements/turnedParts';

/** What stands in the back gardens of houses: fences, sheds, washing, a trampoline and a house up a tree. */

/** How high a garden fence stands. */
const fenceHeight = 1.85;

const fencePaints = ['plankOld', 'bleachedWood', 'deadwood'] as const satisfies readonly MaterialKey[];

/**
 * A boarded garden fence from `from` to `to`, a run along x or z, its boards on posts and rails and weathered alike all over its wing, with a gap
 * in it for each `[start, end]` of `gaps`, in metres along it: a board or two left lying by each.
 */
export const addPaling = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    gaps: readonly Vec2[] = [],
    paint: MaterialKey = wingRandom(context.info, 'fence paint').pick(fencePaints),
): void => {
    const { mesh, random } = context;
    const length = distanceBetween(from, to);
    const [dx, dz] = directionTo(from, to);
    const point = (along: number, out = 0): Vec2 => [from[0] + dx * along - dz * out, from[1] + dz * along + dx * out];
    const yaw = -Math.atan2(dz, dx);
    const inGap = (along: number) => gaps.some(([start, end]) => along > start && along < end);
    for (let along = 0.09; along < length; along += 0.19) {
        if (inGap(along) || random.chance(0.025)) continue;

        const [x, z] = point(along);
        const ground = context.groundHeight([x, z]);
        const height = fenceHeight + random.range(-0.06, 0.05);
        mesh.orientedBox(
            paint,
            [x, ground + height / 2, z],
            [0.16, height, 0.025],
            [0, yaw, random.range(-0.015, 0.015)],
        );
    }
    const stops = [0, ...gaps.flatMap(([a, b]) => [a, b]), length];
    for (let index = 0; index + 1 < stops.length; index += 2) {
        const [start, end] = [stops[index], stops[index + 1]];
        if (end - start < 0.1) continue;

        const [ax, az] = point(start);
        const [bx, bz] = point(end);
        for (const y of [0.35, 1.45]) {
            const [mx, mz] = point((start + end) / 2, 0.045);
            mesh.orientedBox(
                paint,
                [mx, context.groundHeight([mx, mz]) + y, mz],
                [end - start, 0.09, 0.05],
                [0, yaw, 0],
            );
        }
        for (
            let along = start;
            along <= end + 0.01;
            along += Math.max(0.5, (end - start) / Math.ceil((end - start) / 2.4))
        ) {
            const [x, z] = point(Math.min(end, along), 0.06);
            const ground = context.groundHeight([x, z]);
            mesh.box('deadwood', [x - 0.05, ground - 0.1, z - 0.05], [x + 0.05, ground + fenceHeight + 0.05, z + 0.05]);
        }
        context.addBoxCollider({
            x0: Math.min(ax, bx) - 0.04,
            z0: Math.min(az, bz) - 0.04,
            x1: Math.max(ax, bx) + 0.04,
            z1: Math.max(az, bz) + 0.04,
        });
        context.placement.reserve({
            x0: Math.min(ax, bx) - 0.25,
            z0: Math.min(az, bz) - 0.25,
            x1: Math.max(ax, bx) + 0.25,
            z1: Math.max(az, bz) + 0.25,
        });
    }
};

/** A garden shed with its pent roof, door ajar in a dark slot, a window, tools against its side. */
export const addGardenShed = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint = random.pick(['plankOld', 'paintGreen', 'deadwood'] as const);
        mesh.box(paint, [-1.1, 0, -0.85], [1.1, 1.95, 0.85], ['bottom']);
        mesh.orientedBox('corrugatedRust', [0, 2.13, 0], [2.45, 0.06, 2.05], [0.16, 0, 0]);
        mesh.box('darkWindow', [-0.25, 0, 0.85], [0.55, 1.75, 0.865], ['n']);
        mesh.orientedBox(paint, [0.82, 0.88, 1.1], [0.8, 1.72, 0.05], [0, -0.9, 0]);
        mesh.box(random.chance(0.15) ? 'litWindow' : 'darkWindow', [-0.92, 1, 0.85], [-0.42, 1.45, 0.868], ['n']);
        for (let tool = 0; tool < 3; tool++) {
            const x = -1.2 - tool * 0.09;
            mesh.tube('deadwood', [x - 0.22, 0, 0.2 + tool * 0.25], [x, 1.45, 0.2 + tool * 0.25], 0.022, 4);
            mesh.box('metalRust', [x - 0.3, 0, 0.12 + tool * 0.25], [x - 0.2, 0.22, 0.3 + tool * 0.25]);
        }
        context.addBoxCollider({ x0: -1.15, z0: -0.9, x1: 1.15, z1: 0.9 });
    });

/** A round garden trampoline on its legs, its net on poles sagging on one side. */
export const addTrampoline = (context: ChunkContext, placement: PropPlacement, radius = 1.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.cylinder('darkPaint', [0, 0], radius - 0.18, [0.84, 0.86], { segments: 18 });
        mesh.ring('blockPanelBlue', [0, 0], radius, [0.8, 0.9], 'outward');
        mesh.disc('blockPanelBlue', [0, 0], [radius - 0.18, radius], 0.9);
        for (let leg = 0; leg < 8; leg++) {
            const angle = (leg / 8) * Math.PI * 2;
            const [x, z] = polarOffset(angle, radius);
            const slump = leg === 2 && random.chance(0.5) ? 0.55 : 0;
            mesh.tube('metalDark', [x, 0, z], [x, 2.25 - slump, z], 0.025, 5);
            const next = ((leg + 1) / 8) * Math.PI * 2;
            mesh.tube('rope', [x, 2.2 - slump, z], onCircle(next, radius, 2.2), 0.012, 3);
        }
        context.addCircleCollider([0, 0], radius);
    });

/**
 * A sheet hung out on a line between `from` and `to`, pegged at the top and sagging between, stirring in the wind. It stops a body, so a garden hung full of them must leave its own ways.
 */
export const addSheet = (context: ChunkContext, from: Vec2, to: Vec2, cloth: MaterialKey): void => {
    const { mesh, random } = context;
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz);
    const normal: Vec3 = [-dz / length, 0, dx / length];
    const belly = random.range(-0.2, 0.2);
    const [top, foot, columns] = [2.19, 0.35, 8];
    // `down` runs from 0 at the line to 1 at the hem. The folds gather at the pegs and open out as they fall.
    const at = (t: number, down: number): Vec3 => {
        const fold = Math.sin(belly * 40 + t * Math.PI * 5) + 0.4 * Math.sin(t * Math.PI * 11);
        const bulge = belly * Math.sin(down * Math.PI * 0.55) + fold * (0.015 + 0.05 * down);
        const sag = 0.1 * Math.abs(Math.sin(t * Math.PI * 2)) * (1 - down);
        const y = top - sag - down * (top - foot - Math.sin(t * Math.PI * 2) * 0.05);
        return [from[0] + dx * t + normal[0] * bulge, y, from[1] + dz * t + normal[2] * bulge];
    };
    // It hangs in the way of whoever walks here, so it swings no further than a heavy line does.
    slung(
        mesh,
        at(0, 0),
        at(1, 0),
        0.1,
        () =>
            mesh.weighing(24, () => {
                const across = Array.from({ length: columns + 1 }, (_, column) => column / columns);
                drawPlate(
                    mesh,
                    cloth,
                    [0, 0.35, 0.7, 1].map((down) => across.map((t) => at(t, down))),
                );
            }),
        undefined,
        'hawser',
    );
    // The pegs stay on the line, which is still.
    if (mesh.showsFineParts)
        mesh.withoutHolding(() => {
            for (const t of [0.01, 0.5, 0.99]) {
                const [x, y, z] = at(t, 0);
                mesh.box('deadwood', [x - 0.012, y - 0.05, z - 0.012], [x + 0.012, y + 0.035, z + 0.012]);
            }
        });
    context.addBoxCollider({
        x0: Math.min(from[0], to[0]) - 0.05,
        z0: Math.min(from[1], to[1]) - 0.05,
        x1: Math.max(from[0], to[0]) + 0.05,
        z1: Math.max(from[1], to[1]) + 0.05,
    });
};

/** A line strung on two posts from `from` to `to`. */
export const addLinePosts = (context: ChunkContext, from: Vec2, to: Vec2): void => {
    const { mesh } = context;
    for (const [x, z] of [from, to]) {
        mesh.box('deadwood', [x - 0.05, 0, z - 0.05], [x + 0.05, 2.3, z + 0.05]);
        context.addCircleCollider([x, z], 0.08);
    }
    mesh.tube('rope', [from[0], 2.2, from[1]], [to[0], 2.2, to[1]], 0.008, 3);
};

/**
 * A house built up in the fork of a great tree: a deck on the boughs, board walls with a lit window, a roof,
 * a ladder of rungs nailed to the trunk and a rope with a tyre.
 */
export const addTreeHouse = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const floor = 3.6;
        mesh.cylinder('bark', [0, 0], 0.62, [-0.3, floor], { topRadius: 0.46, segments: 10 });
        for (const [x, z, y] of [
            [-2.6, -1.4, 7.2],
            [2.4, -1.8, 7.8],
            [2.7, 1.5, 6.9],
            [-1.9, 2.2, 7.5],
            [0.2, -0.3, 9.4],
        ]) {
            mesh.tube('bark', [0, floor - 0.6, 0], [x, y, z], 0.22, 6);
            addLeafClump(context, 'leaf', [x, y + 0.6, z], { radii: [1.9, 1.2, 1.9], roughness: 0.3, detail: 1 });
        }
        mesh.box('plankOld', [-1.7, floor, -1.4], [1.7, floor + 0.16, 1.5]);
        for (const [x, z] of [
            [-1.5, 1.3],
            [1.5, 1.3],
            [-1.5, -1.2],
            [1.5, -1.2],
        ])
            mesh.tube('deadwood', [x * 0.25, 2.1, z * 0.25], [x, floor, z], 0.07, 5);
        mesh.box('plankOld', [-1.3, floor + 0.16, -1.1], [1.3, floor + 1.95, 0.7], ['bottom']);
        for (const side of [-1, 1])
            mesh.orientedBox(
                'corrugatedRust',
                [side * 0.72, floor + 2.3, -0.2],
                [1.75, 0.06, 2.3],
                [0, 0, -side * 0.55],
            );
        mesh.box('litWindow', [0.25, floor + 0.85, 0.7], [0.95, floor + 1.5, 0.72], ['n']);
        mesh.box('deadwood', [0.57, floor + 0.85, 0.72], [0.63, floor + 1.5, 0.74]);
        mesh.box('darkWindow', [-0.95, floor + 0.16, 0.7], [-0.25, floor + 1.5, 0.715], ['n']);
        for (let x = -1.65; x <= 1.7; x += 0.42)
            mesh.box('deadwood', [x, floor + 0.16, 1.42], [x + 0.06, floor + 0.95, 1.48]);
        mesh.box('deadwood', [-1.7, floor + 0.93, 1.41], [1.7, floor + 1, 1.5]);
        for (let y = 0.35; y < floor; y += 0.36) mesh.box('deadwood', [-0.3, y, 0.55], [0.3, y + 0.07, 0.68]);
        mesh.tube('rope', [2.0, 6.4, 1.2], [2.1, 0.9, 1.3], 0.02, 4);
        mesh.ring('darkPaint', [2.1, 1.3], 0.38, [0.62, 0.86], 'outward');
        context.addLight([0.6, floor + 1.2, 1.3], { color: 0xffc070, candela: 7, behavior: steadyLight });
        context.addCircleCollider([0, 0], 0.75);
    });
