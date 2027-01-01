import type { MaterialKey } from '../../materials/materialCatalog';
import { polar } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import { minus, unit } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { glowColorOf } from '../elements/lighting';
import type { MeshBatcher, SlotInput } from '../MeshBatcher';
import { ribAt } from './patternPieces';

/**
 * Tunnels of light, along the current frame's z from its origin. Their light runs: rib after rib comes on and goes out
 * again, and the lamps that go with them do too, so that it runs over every glossy thing beside the tunnel as well.
 */

/** Into how many groups a tunnel's ribs are dealt, all of a group lit at once: each is a drawing of its own. */
const groups = 6;

/** How the light of group `group` comes round, `seconds` from one time to the next, running up the tunnel or `back` down it. */
const running = (group: number, seconds: number, back = false): LightBehavior => ({
    kind: 'blink',
    periodSeconds: seconds,
    duty: 0.5,
    phase: (back ? group : groups - 1 - group) / groups,
});

const drawLoop = (mesh: MeshBatcher, slot: SlotInput, points: readonly Vec3[], radius: number): void =>
    points.forEach((point, index) => mesh.tube(slot, point, points[(index + 1) % points.length], radius, 4));

/** The lamps that run with a tunnel's ribs, `count` of them down its `length`. */
const addRunningLamps = (
    context: ChunkContext,
    length: number,
    height: number,
    colourAt: (share: number) => MaterialKey,
    { seconds, back, candela }: { seconds: number; back?: boolean; candela: number },
): void => {
    for (let group = 0; group < groups; group++) {
        const share = (group + 0.5) / groups;
        context.addLight([0, height, share * length], {
            color: glowColorOf(colourAt(share)),
            candela,
            behavior: running(group, seconds, back),
        });
    }
};

/** What a whirl is drawn with: how far its corners are from its middle, how many it has, how far each frame is turned on. */
export type Whirl = {
    corners: number;
    reach: Vec2;
    frames: number;
    twist: number;
    /** Turns a second about the way through, one way or the other. */
    rate: number;
    colours: readonly MaterialKey[];
};

/**
 * Frames of light one behind another, each turned a little further than the last and drawing in towards the far end, and the
 * whole of it going round about whoever walks through. What of it is under the floor cannot be seen.
 */
export const addWhirl = (
    context: ChunkContext,
    length: number,
    height: number,
    { corners, reach, frames, twist, rate, colours }: Whirl,
): void => {
    const { mesh } = context;
    mesh.driven({ kind: 'turn', pivot: [0, height, 0], axis: [0, 0, 1], rate, phase: 0 }, () => {
        for (let frame = 0; frame < frames; frame++) {
            const share = frame / (frames - 1);
            const size = lerp(reach[0], reach[1], share);
            const points = Array.from({ length: corners }, (_, corner): Vec3 => {
                const [x, y] = polar([0, 0], (corner / corners) * Math.PI * 2 + frame * twist, size);
                return [x, height + y, share * length];
            });
            drawLoop(mesh, colours[Math.min(colours.length - 1, Math.floor(share * colours.length))], points, 0.02);
        }
    });
};

/**
 * A throat of looking-glass, `length` long: bands of mirror as wide as an arm is long, bent to a shape that is never round,
 * with a slit between each and the next where a rib of light burns in its turn. From inside, every light that runs past runs
 * over all the rest of it too. Its sides stop a body.
 */
export const addMirrorThroat = (context: ChunkContext, length: number, colours: readonly MaterialKey[]): void => {
    const { mesh } = context;
    const [bands, points, slit] = [15, 40, 0.13];
    const pitch = length / bands;
    const rimAt = (z: number): Vec3[] => ribAt(z / length, points).map(([x, y]): Vec3 => [x * 0.88, y, z]);
    const middle = 2.05;
    const colourAt = (share: number) => colours[Math.min(colours.length - 1, Math.floor(share * colours.length))];
    for (let band = 0; band < bands; band++) {
        const [from, to] = [band * pitch + slit / 2, (band + 1) * pitch - slit / 2];
        const [near, far] = [rimAt(from), rimAt(to)];
        const inwardAt = ([x, y]: Vec3): Vec3 => unit([-x, middle - y, 0]);
        near.forEach((corner, index) => {
            const next = (index + 1) % points;
            // What lies along the floor is left to the floor.
            if (corner[1] < 0.05 && near[next][1] < 0.05) return;

            const quad: [Vec3, Vec3, Vec3, Vec3] = [corner, near[next], far[next], far[index]];
            const normals = quad.map(inwardAt) as [Vec3, Vec3, Vec3, Vec3];
            mesh.smoothQuad('mirrorSilver', quad, normals);
            mesh.smoothQuad(
                'mirrorSilver',
                quad,
                normals.map((normal) => minus([0, 0, 0], normal)) as [Vec3, Vec3, Vec3, Vec3],
            );
        });
        const sides = near.filter(([, y]) => y > 0.2 && y < 1.7).map(([x]) => x);
        for (const x of [Math.min(...sides), Math.max(...sides)])
            context.addSegmentCollider([x, from - slit], [x, to + slit], 0.08);
    }
    for (let rib = 0; rib <= bands; rib++) {
        const share = rib / bands;
        const slot: SlotInput = { material: colourAt(share), animation: running(rib % groups, 2.6) };
        drawLoop(mesh, slot, rimAt(share * length), 0.028);
    }
    addRunningLamps(context, length, 2.2, colourAt, { seconds: 2.6, candela: 6 });
};

/**
 * Hoops of light standing across a way, `from` and `to` metres along it, that are arches where they stand on the floor. Their
 * light runs one way along it, or `back`.
 */
export const addRunningArches = (
    context: ChunkContext,
    [from, to]: Vec2,
    { wide, tall }: { wide: number; tall: number },
    colours: readonly MaterialKey[],
    back = false,
): void => {
    const { mesh } = context;
    const pitch = 0.42;
    const count = Math.max(2, Math.round((to - from) / pitch) + 1);
    const colourAt = (share: number) => colours[Math.min(colours.length - 1, Math.floor(share * colours.length))];
    for (let arch = 0; arch < count; arch++) {
        const share = arch / (count - 1);
        const z = lerp(from, to, share);
        const lean = 0.12 * Math.sin(arch * 0.9);
        const steps = 22;
        const points = Array.from({ length: steps + 1 }, (_, step): Vec3 => {
            const angle = Math.PI * (step / steps);
            const flat = Math.sign(Math.cos(angle)) * Math.abs(Math.cos(angle)) ** 0.6;
            return [flat * wide + lean * Math.sin(angle), Math.sin(angle) ** 0.75 * tall, z];
        });
        const slot: SlotInput = { material: colourAt(share), animation: running(arch % groups, 2.2, back) };
        points.slice(1).forEach((point, step) => mesh.tube(slot, points[step], point, 0.024, 5));
        for (const side of [-1, 1]) context.addCircleCollider([side * wide, z], 0.05);
    }
    context.addLight([0, tall * 0.6, lerp(from, to, 0.3)], {
        color: glowColorOf(colourAt(0.2)),
        candela: 1.4,
        behavior: running(1, 2.2, back),
    });
    context.addLight([0, tall * 0.6, lerp(from, to, 0.8)], {
        color: glowColorOf(colourAt(0.8)),
        candela: 1.4,
        behavior: running(4, 2.2, back),
    });
};
