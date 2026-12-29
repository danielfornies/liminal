import { type ScanId, scans } from '../../design/scans';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addScratches } from './hellProps';

/** What says that a ruin is lived in: whoever stands in the dark of it, and the marks of something that has come and gone. */

/**
 * Somebody in a dark corner of a ruin, cut in black stone, `height` tall: on no plinth and under no light, so that it is made
 * out late, and a head too tall for a person, which is made out later.
 */
export const addLurker = (context: ChunkContext, placement: PropPlacement, scan: ScanId, height: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale: height / scans[scan].height } }, () =>
            mesh.scan('basalt', scan),
        );
        context.addBoxCollider(rectAround([0, 0], 0.42), { top: height });
    });

/** A black track over the floor from `from` to `to`, half as wide as a body and wandering, where one was dragged. */
export const addDragTrail = ({ mesh, random }: ChunkContext, from: Vec2, to: Vec2): void => {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(dx, dz);
    const steps = Math.max(4, Math.round(long / 0.35));
    const [ax, az] = [-dz / long, dx / long];
    const phase = random.range(0, Math.PI * 2);
    const edges = Array.from({ length: steps + 1 }, (_, step) => {
        const share = step / steps;
        const aside = 0.16 * Math.sin(share * 7 + phase) * Math.sin(share * Math.PI);
        // It gathers at the start, smears thin, and now and then all but lifts off the floor.
        const wide = (0.14 + 0.16 * (1 - share) ** 2) * random.range(0.45, 1.15);
        return [-1, 1].map((side): [number, number, number] => {
            const out = aside + side * wide * random.range(0.8, 1.2);
            return [from[0] + dx * share + ax * out, 0.007, from[1] + dz * share + az * out];
        });
    });
    for (let step = 0; step < steps; step++) {
        if (step > 2 && random.chance(0.14)) continue;

        mesh.quad('inkBlack', [edges[step][0], edges[step][1], edges[step + 1][1], edges[step + 1][0]], [0, 1, 0]);
    }
};

/** Clawings on a wall, higher up than anyone could reach: `sets` of them about `position`, facing out along `normal`. */
export const addHighScratches = (
    context: ChunkContext,
    { position: [x, y, z], normal }: Parameters<typeof addScratches>[1],
    sets: number,
): void => {
    const { random } = context;
    for (let set = 0; set < sets; set++) {
        const along = random.range(-0.7, 0.7);
        addScratches(context, {
            position: [x - normal[2] * along, y + random.range(-0.35, 0.35), z + normal[0] * along],
            normal,
        });
    }
};
