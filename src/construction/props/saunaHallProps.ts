import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** What the great rooms of the saunas are each made of: a roof of drying birch, pillars of salt, a trench of embers. */

/**
 * A bundle of birch twigs hung by its handle from a pole at `hangs` to dry, its leaves down. Hung by the hundred, so
 * each leaf is one still blade that casts no shadow.
 */
const addBirchBundle = ({ mesh, random }: ChunkContext, [x, z]: Vec2, hangs: number): void => {
    const [length, wide] = [random.range(0.62, 0.82), random.range(0.16, 0.22)];
    const leaves = random.weighted({ birchDried: 3, birchFresh: 2 });
    const turn = random.range(0, Math.PI);
    const count = 12;
    for (let index = 0; index < count; index++) {
        // Round and down the bundle by the golden angle, so that no two rows of leaves line up.
        const angle = turn + index * 2.4;
        const down = index / (count - 1);
        const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
        const at = (out: number, y: number, aside: number): Vec3 => [
            x + dx * out - dz * aside,
            hangs - 0.1 - length + Math.max(0, y),
            z + dz * out + dx * aside,
        ];
        const top = length * (0.95 - down * 0.55);
        const reach = wide * (0.45 + 0.6 * Math.sin(Math.PI * (0.2 + down * 0.75)));
        const blade: [Vec3, Vec3, Vec3, Vec3] = [
            at(0.01, top, 0),
            at(reach * 0.7, top - 0.15, -0.055),
            at(reach * 1.15, top - 0.4, 0),
            at(reach * 0.7, top - 0.15, 0.055),
        ];
        mesh.quad(leaves, blade, [dx * 0.9, 0.44, dz * 0.9]);
        mesh.quad(leaves, blade, [-dx * 0.9, -0.44, -dz * 0.9]);
    }
    mesh.cylinder('birchTwigs', [x, z], 0.024, [hangs - 0.24, hangs + 0.05], { segments: 5 });
};

/** A pole from wall to wall at `hangs` along `x`, birch bundles hung close along it. */
export const addBirchPole = (context: ChunkContext, x: number, hangs: number): void => {
    const { mesh, random, size } = context;
    mesh.tube('birchTwigs', [x, hangs, 0.1], [x, hangs, size - 0.1], 0.035, 6);
    for (let z = 0.6; z < size - 0.4; z += random.range(0.5, 0.62))
        if (context.clearOfStairs(rectAround([x, z], 0.3))) addBirchBundle(context, [x, z], hangs);
};

/** A square pillar of salt blocks `half` either side of its middle, laid course on course up to `top`, lit from inside through every joint. */
export const addSaltPillar = (context: ChunkContext, placement: PropPlacement, half: number, top: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const joint = 0.035;
        mesh.box('saltGlow', [-half + 0.06, 0, -half + 0.06], [half - 0.06, top, half - 0.06], ['top', 'bottom']);
        for (let base = 0; base < top - 0.05; ) {
            const course = Math.min(random.range(0.34, 0.52), top - base);
            const split = random.range(-0.4, 0.4) * half;
            const out = random.range(0, 0.03);
            for (const [x0, x1] of [
                [-half - out, split - joint / 2],
                [split + joint / 2, half + out],
            ])
                mesh.box('saltBrick', [x0, base, -half - out], [x1, base + course - joint, half + out]);
            base += course;
        }
        context.addBoxCollider({ x0: -half - 0.03, z0: -half - 0.03, x1: half + 0.03, z1: half + 0.03 });
    });

/** A trench of live coals `length` along x between two kerbs of black stone, too hot to step over. */
export const addEmberTrench = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const half = length / 2;
        mesh.box('ember', [-half + 0.1, 0.02, -0.42], [half - 0.1, 0.2, 0.42], ['bottom', 'n', 's', 'e', 'w']);
        for (const side of [-1, 1])
            mesh.box('stoveStone', [-half, 0, side * 0.52 - 0.11], [half, 0.34, side * 0.52 + 0.11], ['bottom']);
        for (const end of [-1, 1])
            mesh.box('stoveStone', [end * half - 0.12, 0, -0.63], [end * half + 0.12, 0.34, 0.63], ['bottom']);
        context.addBoxCollider({ x0: -half - 0.12, z0: -0.63, x1: half + 0.12, z1: 0.63 }, { top: 1.2 });
        context.addEmitter('stove', [0, 0.3, 0]);
    });
