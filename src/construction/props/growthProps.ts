import { turnRound } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { plus } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { fireLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { dangling } from '../elements/cables';
import { addFire } from '../elements/plumes';
import type { MeshBatcher } from '../MeshBatcher';
import { drawTornCable } from './brokenMachine';
import { aimed, drawBurst, drawFlange, drawHose, drawMotor, drawPolyps, drawTumour, drawValve } from './machineOrgans';
import type { Tempo } from './machineProps';

/** The works' disease where it has come up out of the ground: plant nobody built, still pumping. */

/**
 * A lung of `folds` hoops on the ground at `at`, up to `height`, each lifted a little further than the last as it fills. It
 * has slumped to one side, some of its hoops have given, and what is left of its frame no longer holds it.
 */
export const drawLung = (
    mesh: MeshBatcher,
    [x, y, z]: Vec3,
    { radius, height, folds, tempo }: { radius: number; height: number; folds: number; tempo: Tempo },
): void => {
    const step = height / folds;
    const rises = height * 0.28;
    const slump = (level: number): Vec2 => [
        x + radius * (0.34 * (level / folds) ** 2 + 0.16 * (hashUnit(level, folds, 1) - 0.5)),
        z + radius * 0.26 * (hashUnit(level, folds, 2) - 0.5),
    ];
    for (let fold = 0; fold < folds; fold++) {
        const low = y + fold * step;
        const [[x0, z0], [x1, z1]] = [slump(fold), slump(fold + 1)];
        const out = radius * (0.84 + 0.24 * hashUnit(fold, folds, 3));
        const neck = radius * 0.72;
        const middle: Vec3 = [(x0 + x1) / 2, low + step * (0.42 + 0.24 * hashUnit(fold, folds, 4)), (z0 + z1) / 2];
        mesh.driven({ kind: 'slide', travel: [0, (rises * (fold + 0.5)) / folds, 0], ...tempo }, () => {
            mesh.taperedTube('greasyIron', [x0, low - step * 0.12, z0], middle, [neck, out], 10);
            mesh.taperedTube('greasyIron', middle, [x1, low + step * 1.12, z1], [out, neck], 10);
            if (fold % 2 === 0)
                mesh.tube('rustDeep', plus(middle, [0, -0.02, 0]), plus(middle, [0.01, 0.02, 0]), out * 1.03, 10);
        });
    }
    const [topX, topZ] = slump(folds);
    mesh.driven({ kind: 'slide', travel: [0, rises, 0], ...tempo }, () => {
        const crown: Vec3 = [topX, y + height, topZ];
        mesh.tube('sootyIron', crown, plus(crown, [radius * 0.05, height * 0.09, 0]), radius * 0.95, 9, true);
        mesh.tube('wornSteel', crown, plus(crown, [radius * 0.2, height * 0.95, 0]), radius * 0.16, 7);
    });
    for (const [side, long] of [
        [0.6, 1.25],
        [2.9, 0.8],
        [4.7, 1.05],
    ]) {
        const [fx, fz] = [x + Math.cos(side) * radius * 1.3, z + Math.sin(side) * radius * 1.3];
        mesh.tube('sootyIron', [fx, y - 0.1, fz], [fx + radius * 0.14, y + height * long, fz], radius * 0.07, 5, true);
    }
};

/**
 * A growth of plant up out of the ground, `height` metres tall: mains that rise and turn back down into the earth they came
 * from, a vessel swollen where they cross, cut pipes crowding over it, and a lung at its foot that still fills. Returns
 * points on it for cables.
 */
export const addGrowth = (context: ChunkContext, placement: PropPlacement, height = 3): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const girth = height * 0.045;
        const loops = 4;
        for (let loop = 0; loop < loops; loop++) {
            const angle = (loop / loops) * turnRound + random.range(-0.4, 0.4);
            const [x, z] = [Math.cos(angle), Math.sin(angle)];
            const high = height * random.range(0.62, 1);
            const over = random.range(-0.5, -0.2);
            const thick = girth * random.range(0.55, 1.15);
            const arch: Vec3[] = [
                [x * 0.62, -0.3, z * 0.62],
                [x * 0.5, high * 0.5, z * 0.5],
                [x * 0.2, high, z * 0.2],
                [x * over, high * 0.8, z * over + 0.2],
                [x * over * 1.3, high * 0.2, z * over * 1.2],
            ];
            drawHose(mesh, arch, thick, random.pick(['rustDeep', 'sootyIron', 'greasyIron'] as const), 8);
            drawFlange(mesh, 'sootyIron', arch[1], [0, 1, 0], thick * 1.6, 5);
            if (loop < 2) anchors.push(mesh.toChunk(arch[2]));
        }
        const belly = height * random.range(0.42, 0.55);
        const side = random.pick([-1, 1]);
        drawTumour(
            mesh,
            'machineGreen',
            [side * 0.16, belly, 0.1],
            [height * 0.14, height * 0.2, height * 0.15],
            [side * 0.3, 1, 0.15],
        );
        drawTumour(mesh, 'sootyIron', [-side * 0.3, belly * 0.6, 0.15], [0.26, 0.34, 0.28], [-side * 0.5, 1, 0]);
        drawPolyps(mesh, ['rustDeep', 'sootyIron'], [side * 0.34, belly + height * 0.12, 0.2], [side, 0.8, 0.5], {
            count: 7,
            girth: girth * 0.7,
            spread: height * 0.09,
            seed: random.integer(0, 999),
        });
        drawValve(mesh, 'rustBright', [-side * 0.45, belly * 1.1, 0.2], [-side, 0.2, 0.7], 0.3, 0.17);
        const tempo = { rate: random.range(0.14, 0.24), phase: random.next() };
        drawLung(mesh, [side * -0.28, 0, 0.52], { radius: 0.27, height: 0.62, folds: 4, tempo });
        context.addCircleCollider([0, 0], 0.8);
    });
    return anchors;
};

/** Torn hoses hanging from the knot over a way `gap` metres wide, stirring in the wind. */
const hangTorn = (context: ChunkContext, gap: number): void => {
    const { mesh, random } = context;
    for (let hose = 0; hose < 6; hose++) {
        const from: Vec3 = [random.range(-gap * 0.42, gap * 0.42), random.range(5, 6), random.range(-0.6, 0.6)];
        const long = random.range(0.8, 2.3);
        const sway = random.range(-0.2, 0.2);
        dangling(
            mesh,
            from,
            long,
            () =>
                drawTornCable(
                    mesh,
                    [from, [from[0] + sway, from[1] - long * 0.5, from[2]], [from[0], from[1] - long, from[2] + sway]],
                    0.035,
                ),
            'hawser',
        );
    }
};

/**
 * Mains that have grown over a way along z, `gap` metres clear between the two thickets of plant they come up out of: they
 * knot overhead, drip with torn hose, and one has burst and burns. Returns points on them for cables.
 */
export const addMainsArch = (context: ChunkContext, placement: PropPlacement, gap: number): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const middle = gap / 2 + 0.95;
        const mains = 7;
        for (let main = 0; main < mains; main++) {
            const z = -0.62 + (main / (mains - 1)) * 1.24;
            const [left, right] = [-1, 1].map((side) => side * (middle + random.range(-0.62, 0.62)));
            const top = random.range(5, 7.4);
            const girth = random.range(0.09, 0.25);
            const arch: Vec3[] = [
                [left, -0.3, z],
                [left * random.range(0.94, 1.06), top * 0.55, z * 1.1],
                [left * 0.72, top, z + random.range(-0.3, 0.3)],
                [right * 0.7, top + random.range(-0.5, 0.5), z + random.range(-0.3, 0.3)],
                [right * random.range(0.94, 1.06), top * 0.5, z],
                [right, -0.3, z * 1.05],
            ];
            const metal = random.pick(['rustDeep', 'sootyIron', 'machineGreen', 'greasyIron'] as const);
            drawHose(mesh, arch, girth, metal, 11);
            for (const at of [1, 4]) drawFlange(mesh, 'sootyIron', arch[at], [0, 1, 0], girth * 1.55, main % 2 ? 6 : 0);
            if (main % 3 === 0) anchors.push(mesh.toChunk(arch[2]), mesh.toChunk(arch[3]));
        }
        for (const side of [-1, 1]) {
            const x = side * middle;
            drawTumour(mesh, 'machineGreen', [x, 2.1, 0.1], [0.72, 1.05, 0.8], [side * -0.2, 1, 0.1]);
            drawTumour(mesh, 'sootyIron', [x * 1.05, 3.9, -0.15], [0.55, 0.7, 0.6], [side * 0.4, 1, 0.2]);
            drawMotor(mesh, 'rustDeep', 'sootyIron', [x - 0.55, 0.62, 0.45], [x + 0.6, 0.55, 0.5], 0.42);
            drawPolyps(mesh, ['rustDeep', 'sootyIron'], [x - side * 0.3, 4.5, 0.4], [-side * 0.6, 0.8, 0.7], {
                count: 7,
                girth: 0.15,
                spread: 0.45,
                seed: random.integer(0, 999),
            });
            drawValve(mesh, 'rustDeep', [x, 2.6, 0.85], [side * 0.2, 0.1, 1], 0.4, 0.32);
            context.addBoxCollider({ x0: x - 1, z0: -0.95, x1: x + 1, z1: 0.95 });
        }
        hangTorn(context, gap);
        // The burst one stands up out of a flank of it, and burns.
        const burst: Vec3 = [middle * random.pick([-1, 1]), 5.4, 0];
        aimed(mesh, burst, [0.12, 1, 0.1], () =>
            drawBurst(mesh, 'rustDeep', 'furnaceMouth', { radius: 0.34, long: 1.5, strips: 9, seed: 12 }),
        );
        addFire(
            context,
            [burst[0] + 0.08, burst[1] + 0.7, 0.06],
            { mouth: 0.3, opens: 1.6, height: 2.6, lean: [0.5, 0.3] },
            { behavior: fireLight, candela: 60 },
        );
    });
    return anchors;
};
