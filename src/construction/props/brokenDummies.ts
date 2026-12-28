import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import { minus, plus, times, unit } from '../../shared/vectors';
import type { PropPlacement, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';
import { ellipsoid, roundCone, type Solid, smoothUnion, sphere, subtract } from '../sculpt/sdf';
import { type FigurePose, figureSolid, skeletonOf } from './figures';

/**
 * Shop dummies nobody has dressed in years: crazed, filthy, and come apart where dummies do, at the neck and the elbow, with
 * what came off lying by them.
 */

/** What has gone from a dummy: its head, off its peg; an arm from the elbow; or its face, stove in. */
type Damage = 'head' | 'forearm' | 'face';

const poses = ['standing', 'standing', 'reaching'] as const satisfies readonly FigurePose[];
const skins = ['dummyPlaster', 'dummyPlaster', 'dummyFlesh'] as const satisfies readonly MaterialKey[];

/** The size of the cubes they are meshed with, fine enough for a break to have an edge. */
const cell = 0.026;

/** The sides an arm may be missing from, as a skeleton lists its arms. */
type Hand = 0 | 1;

/** The body of a dummy in `pose` with its `damage` cut out of it. */
const brokenSolid = (pose: FigurePose, damage: readonly Damage[], hand: Hand): Solid => {
    const { head, neck, arms } = skeletonOf(pose);
    const [, elbow, wrist] = arms[hand];
    let solid = figureSolid(pose, 'classical');
    if (damage.includes('head'))
        solid = subtract(solid, roundCone(plus(neck, [0, 0.13, 0.01]), plus(head, [0, 0.16, 0]), 0.1, 0.2));
    if (damage.includes('forearm')) {
        const beyond = plus(wrist, times(unit(minus(wrist, elbow)), 0.2));
        solid = subtract(solid, roundCone(elbow, beyond, 0.075, 0.09));
    }
    if (damage.includes('face')) {
        const hole = smoothUnion(
            0.01,
            sphere(plus(head, [0.03, 0.02, 0.1]), 0.062),
            sphere(plus(head, [-0.02, -0.035, 0.105]), 0.045),
        );
        solid = subtract(solid, hole);
    }
    return solid;
};

/** What shows where a part is gone: the peg the head sat on, the rod out of the elbow, the dark inside a hollow face. */
const drawBreaks = (mesh: MeshBatcher, pose: FigurePose, damage: readonly Damage[], hand: Hand): void => {
    const { head, neck, arms } = skeletonOf(pose);
    const [shoulder, elbow] = arms[hand];
    if (damage.includes('head')) {
        const [x, y, z] = neck;
        mesh.cylinder('inkBlack', [x, z + 0.004], 0.047, [y - 0.02, y + 0.042], { segments: 12 });
        mesh.cylinder('metalRust', [x, z + 0.004], 0.013, [y, y + 0.13], { segments: 8 });
    }
    if (damage.includes('forearm')) {
        const along = unit(minus(elbow, shoulder));
        const at = (distance: number): Vec3 => plus(elbow, times(along, distance));
        mesh.tube('inkBlack', at(-0.12), at(-0.058), 0.034, 8, true);
        mesh.tube('metalRust', at(-0.08), at(0.03), 0.008, 6, true);
    }
    if (damage.includes('face'))
        mesh.ellipsoid('inkBlack', plus(head, [0.012, 0, 0.032]), [0.062, 0.07, 0.03], [0, 1, 0], 0, 10);
};

/** A forearm and its hand lying on the floor along x, its rod still in it. */
const drawLostForearm = (mesh: MeshBatcher, skin: MaterialKey): void => {
    mesh.sculpture(skin, 'dummy:forearm', 0.018, () =>
        smoothUnion(
            0.03,
            roundCone([-0.14, 0.045, 0], [0.12, 0.035, 0], 0.044, 0.033),
            ellipsoid([0.2, 0.034, 0], [0.034, 0.085, 0.048], [1, 0, 0]),
        ),
    );
    mesh.tube('metalRust', [-0.23, 0.045, 0], [-0.16, 0.045, 0], 0.008, 6, true);
};

/** A head lying on its cheek on the floor, the hole its peg went in showing under its jaw. */
const drawLostHead = (mesh: MeshBatcher, skin: MaterialKey, yaw: number): void =>
    mesh.withFrame(
        { position: [0, 0], turns: 0, pose: { yaw, roll: 1.45 } },
        () => {
            mesh.sculpture(skin, 'dummy:head', 0.018, () => {
                const { head, neck } = skeletonOf('standing');
                const moved = (point: Vec3): Vec3 => minus(point, head);
                const body = figureSolid('standing', 'classical');
                // The head of the whole body, and nothing below its jaw.
                const lifted: Solid = {
                    ...body,
                    field: (x, y, z) =>
                        Math.max(body.field(x + head[0], y + head[1], z + head[2]), moved(neck)[1] + 0.05 - y),
                    bounds: [
                        [-0.16, -0.12, -0.18],
                        [0.16, 0.2, 0.18],
                    ],
                };
                return lifted;
            });
            mesh.cylinder('inkBlack', [0, 0], 0.034, [-0.096, -0.086], { segments: 10 });
        },
        0.085,
    );

const damageOf = (random: SeededRandom): Damage[] => {
    const first = random.weighted({ head: 1, forearm: 1.4, face: 1.2, none: 0.5 });
    if (first === 'none') return [];

    return first !== 'forearm' && random.chance(0.45) ? [first, 'forearm'] : [first];
};

/** The body alone, whatever is left of it, its feet at the origin and facing +z. */
const drawDummy = (mesh: MeshBatcher, random: SeededRandom, skin: MaterialKey, damage: readonly Damage[]): void => {
    const pose = random.pick(poses);
    const hand = random.pick([0, 1] as const);
    mesh.sculpture(skin, `dummy:${pose}:${hand}:${damage.join('+')}`, cell, () => brokenSolid(pose, damage, hand));
    drawBreaks(mesh, pose, damage, hand);
};

/** A broken dummy standing on its rusted foot, a little out of true, what it has lost on the floor beside it. Faces +z. */
export const addBrokenDummy = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const skin = random.pick(skins);
        const damage = damageOf(random);
        mesh.cylinder('metalRust', [0, -0.12], 0.19, [0, 0.016], { segments: 16 });
        const lean = { pitch: random.range(-0.05, 0.07), roll: random.range(-0.07, 0.07) };
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: lean },
            () => {
                mesh.tube('metalRust', [0, 0.01, -0.12], [0, 0.6, -0.05], 0.01, 5);
                drawDummy(mesh, random, skin, damage);
            },
            0.012,
        );
        const beside = random.pick([-1, 1]);
        if (damage.includes('head'))
            mesh.withFrame(
                { position: [beside * 0.24, 0.16], turns: 0 },
                () => drawLostHead(mesh, skin, random.range(-0.6, 0.6)),
                0,
            );
        if (damage.includes('forearm') && random.chance(0.75))
            mesh.withFrame(
                { position: [-beside * 0.2, 0.2], turns: 0, pose: { yaw: random.range(0.6, 2.4) } },
                () => drawLostForearm(mesh, skin),
                0,
            );
        context.addCircleCollider([0, -0.06], 0.3);
    });

/** A broken dummy lying where it fell, on its back along x with its head towards +x. */
export const addFallenDummy = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const skin = random.pick(skins);
        const damage = damageOf(random);
        mesh.withFrame(
            { position: [-0.86, 0], turns: 3 },
            () =>
                mesh.withFrame(
                    { position: [0, 0], turns: 0, pose: { pitch: -Math.PI / 2, roll: random.range(-0.15, 0.15) } },
                    () => drawDummy(mesh, random, skin, damage),
                    0.13,
                ),
            0,
        );
        context.addBoxCollider({ x0: -0.86, z0: -0.26, x1: 0.92, z1: 0.26 }, { top: 0.28 });
    });
