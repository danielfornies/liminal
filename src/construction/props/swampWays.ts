import { distanceBetween, yawTo } from '../../shared/geometry';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { landWater } from '../terrain';

/** What people left in the swamps on their way through: a way laid over the mud, and marks for those who stayed. */

/** How long the planks of a causeway are, how far apart its posts stand along it, and how far out from its middle. */
const laid = { plank: 1.15, posts: [1.6, 2.1], out: 0.8 } as const;

/**
 * A causeway that sank: along `points`, posts in pairs still standing out of the water, and the planks that lay between
 * them down on the mud now, showing where it rises and gone wherever water lies.
 */
export const addSunkenCauseway = (context: ChunkContext, points: readonly Vec2[]): void => {
    const { mesh, random } = context;
    let travelled = 0;
    let nextPost = 0.6;
    for (let index = 0; index + 1 < points.length; index++) {
        const [from, to] = [points[index], points[index + 1]];
        const length = distanceBetween(from, to);
        const heading = yawTo(from, to);
        const [ux, uz] = [Math.sin(heading), Math.cos(heading)];
        for (let along = 0; along < length; along += 0.21) {
            const at: Vec2 = [from[0] + ux * along, from[1] + uz * along];
            if (travelled + along >= nextPost) {
                nextPost = travelled + along + random.range(...laid.posts);
                for (const side of [-1, 1])
                    if (random.chance(0.85))
                        addWayPost(context, [at[0] + uz * side * laid.out, at[1] - ux * side * laid.out]);
            }
            const ground = context.groundHeight(at);
            if ((landWater(context.terrain, at) ?? ground) - ground > 0.12 || random.chance(0.16)) continue;

            const edge = (side: number): number =>
                context.groundHeight([at[0] + uz * side * 0.5, at[1] - ux * side * 0.5]);
            mesh.orientedBox(
                'plankOld',
                [at[0], ground + 0.012, at[1]],
                [laid.plank * random.range(0.8, 1.05), 0.035, 0.17],
                [0, heading + random.range(-0.16, 0.16), Math.atan2(edge(1) - edge(-1), 1) + random.range(-0.05, 0.05)],
            );
        }
        travelled += length;
    }
};

/** One post of a causeway, leaning, its top rotted to a point, clear of the water however deep it stands. */
const addWayPost = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh, random } = context;
    const foot = context.groundHeight([x, z]);
    const top = Math.max(foot, landWater(context.terrain, [x, z]) ?? foot) + random.range(0.25, 0.8);
    mesh.taperedTube(
        'mireBark',
        [x, foot - 0.3, z],
        [x + random.range(-0.14, 0.14), top, z + random.range(-0.14, 0.14)],
        [0.06, 0.03],
        6,
    );
    context.addCircleCollider([x, z], 0.06);
};

/** A post driven into the mud with a bar nailed across it, out of true, and now and then a strip of cloth tied to it. */
export const addGravePost = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const height = random.range(0.75, 1.25);
        const [leanX, leanZ] = [random.range(-0.16, 0.16), random.range(-0.16, 0.16)];
        const top = (share: number): [number, number, number] => [leanX * share, height * share, leanZ * share];
        const [footX, , footZ] = top(-0.4);
        mesh.taperedTube('deadwood', [footX, -0.4 * height, footZ], top(1), [0.045, 0.032], 6);
        const [barX, barY, barZ] = top(0.76);
        const tip = random.range(-0.16, 0.16);
        const arm = random.range(0.2, 0.27);
        mesh.taperedTube(
            'deadwood',
            [barX - arm, barY - tip * arm, barZ + 0.04],
            [barX + arm, barY + tip * arm, barZ + 0.04],
            [0.03, 0.024],
            5,
        );
        if (random.chance(0.22)) {
            const drop = random.range(0.25, 0.5);
            const hangs = random.pick([-1, 1]) * arm * random.range(0.3, 0.8);
            mesh.orientedBox(
                'linen',
                [barX + hangs, barY - drop / 2 + 0.03, barZ + 0.078],
                [0.075, drop, 0.008],
                [random.range(-0.05, 0.05), 0, random.range(-0.1, 0.1)],
            );
        }
        context.addCircleCollider([0, 0], 0.1);
    });
