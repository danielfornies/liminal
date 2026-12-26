import { statueLookOf, statueMannerOf, statueStream } from '../../design/statueLooks';
import type { MaterialKey } from '../../materials/materialCatalog';
import { smoothstep } from '../../shared/math';
import { SeededRandom } from '../../shared/random';
import { cross, lerp3, minus, plus, times, unit } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';
import {
    capsule,
    cylinder,
    displace,
    ellipsoid,
    roundBox,
    roundCone,
    type Solid,
    smoothUnion,
    sphere,
    subtract,
    valueNoise,
} from '../sculpt/sdf';
import type { SculptedMesh } from '../sculpt/surfaceNets';
import { drawBrokenMachine, heldAs } from './brokenMachine';
import { type CubistPose, cubistPoses, drawCubistFigure } from './cubistFigures';
import {
    addFigure,
    drawFigure,
    drawOutfit,
    type FigureOutfit,
    type FigurePose,
    type FigureStyle,
    figureCellAt,
    figureHeight,
    figureHeightOf,
    figureSolid,
    outfitFor,
    skeletonOf,
} from './figures';

/**
 * The manners a place carves its people in (`design/statueLooks.ts` says which are whose). Where a figure's
 * style is how the dream sees a body, its manner is the trade of whoever made it:
 *
 * - `plain`: a body as it is, or a sculpture scanned in a museum;
 * - `robed`: hooded, in a robe fluted like a column, as on a church's portal;
 * - `winged`: gowned, wings folded behind; `brokenWinged` has lost most of one;
 * - `archaic`: rigid, in a pleated headcloth, striding, with arms crossed or enthroned;
 * - `worn`: blown smooth by sand, its features gone and its stone in strata;
 * - `jointed`: a lay figure of turned parts on ball joints;
 * - `bound`: wound in strips of cloth from head to foot;
 * - `dripping`: grown over by dripping water like a stalagmite;
 * - `hewn`: gouged out of a log that still stands under it;
 * - `rooted`: barked, its feet run into roots and twigs growing from its head and hands;
 * - `unfreed`: still half inside its rough block;
 * - `stacked`: built of blocks of concrete, no two alike;
 * - `pixelled`: built of equal cubes, as on an old screen;
 * - `cubist`: cut in planes with a saw;
 * - `welded`: a robot of plates and pistons, as deformed as a cubist would have it;
 * - `faceless`: smooth, an egg where the head should be;
 * - `tormented`: starved and clawed, as the damned are.
 */
export const statueManners = [
    'plain',
    'robed',
    'winged',
    'brokenWinged',
    'archaic',
    'worn',
    'jointed',
    'bound',
    'dripping',
    'hewn',
    'rooted',
    'unfreed',
    'stacked',
    'pixelled',
    'cubist',
    'welded',
    'faceless',
    'tormented',
] as const;
export type StatueManner = (typeof statueManners)[number];

type Skeleton = ReturnType<typeof skeletonOf>;

/** What of a solid stands above the floor, cut flat there so it rests on its plinth. */
const footed = (solid: Solid): Solid => subtract(solid, roundBox([0, -0.5, 0], [2, 0.5, 2]));

/** Which way a head faces, given its crown. */
const facingOf = (crown: Vec3): { up: Vec3; ahead: Vec3 } => {
    const up = unit(crown);
    return { up, ahead: unit(minus([0, 0, 1], times(up, up[2]))) };
};

/** A gown from the chest to the floor over both legs, falling in `folds` that deepen towards the hem. */
const gownOf = (body: Skeleton, folds: number, girth = 1): Solid => {
    const [px, py, pz] = body.pelvis;
    const [, knee, ankle] = body.legs[0];
    const kneels = knee[2] - ankle[2] > 0.3 && knee[1] < 0.2;
    const cloth = smoothUnion(
        0.14,
        roundCone(lerp3(body.pelvis, body.neck, 0.62), body.pelvis, 0.135 * girth, 0.155 * girth),
        ...body.legs.flatMap(([hip, knee, ankle]) => [
            roundCone(hip, knee, 0.135 * girth, 0.125 * girth),
            // Over the calves of someone kneeling the cloth lies flat, and trails.
            kneels ? roundCone(knee, ankle, 0.1, 0.045) : roundCone(knee, ankle, 0.125 * girth, 0.145 * girth),
        ]),
        ...(kneels
            ? [
                  roundCone([0, 0.1, -0.05], [0, 0.03, -0.5], 0.15, 0.05),
                  roundCone(body.pelvis, [0, 0.08, -0.34], 0.15, 0.09),
              ]
            : []),
    );
    return displace(
        cloth,
        (x, y, z) => {
            const angle = Math.atan2(z - pz, x - px);
            const fall = 1 - smoothstep(0, py + 0.25, y);
            const drift = valueNoise(x * 3, y * 2, z * 3) * 1.1;
            return fall * (0.006 + 0.026 * Math.sin(angle * folds + drift)) + fall ** 4 * 0.02;
        },
        0.06,
    );
};

const robed = (pose: FigurePose): Solid => {
    const body = skeletonOf(pose);
    const { up, ahead } = facingOf(body.crown);
    const { head, neck, pelvis } = body;
    const about = (high: number, forward: number): Vec3 => plus(head, plus(times(up, high), times(ahead, forward)));
    // The hood stands out past the brow and falls to the shoulders, the face deep in its shade.
    const hood = subtract(
        smoothUnion(
            0.05,
            ellipsoid(about(0.03, -0.01), [0.128, 0.155, 0.15], up),
            roundCone(about(0.1, 0.07), about(0.14, -0.1), 0.055, 0.035),
            roundCone(about(-0.02, -0.03), plus(neck, times(ahead, -0.02)), 0.125, 0.15),
        ),
        smoothUnion(
            0.03,
            ellipsoid(about(0.02, 0.14), [0.07, 0.1, 0.16], up),
            ellipsoid(about(-0.05, 0.15), [0.05, 0.1, 0.12], up),
        ),
        0.012,
    );
    const mantle = displace(
        smoothUnion(
            0.1,
            ...body.arms.map(([shoulder]) => roundCone(lerp3(pelvis, neck, 0.94), shoulder, 0.1, 0.088)),
            roundCone(lerp3(pelvis, neck, 0.84), lerp3(pelvis, neck, 0.3), 0.172, 0.158),
        ),
        // Cloth pulled in shallow swags from shoulder to shoulder.
        (x, y) => 0.007 * Math.sin((y + x * x * 2.2) * 62),
        0.01,
    );
    // The sleeves widen to the wrist, and hang from it.
    const sleeves = body.arms.flatMap(([shoulder, elbow, wrist]) => [
        roundCone(shoulder, elbow, 0.084, 0.074),
        roundCone(elbow, lerp3(elbow, wrist, 0.86), 0.074, 0.086),
        roundCone(lerp3(elbow, wrist, 0.8), plus(lerp3(elbow, wrist, 0.62), [0, -0.17, 0]), 0.06, 0.022),
    ]);
    return footed(
        smoothUnion(
            0.012,
            figureSolid(pose, 'classical', 'slight'),
            hood,
            smoothUnion(0.05, gownOf(body, 13), mantle, ...sleeves),
        ),
    );
};

/** Where a folded wing grows from the back, bends at its wrist and ends its bone, on `side`. */
const wingOf = (body: Skeleton, side: 1 | -1): [Vec3, Vec3, Vec3] => {
    const root = plus(lerp3(body.pelvis, body.neck, 0.82), [side * 0.07, 0, -0.1]);
    const wrist = plus(root, [side * 0.17, 0.28, -0.1]);
    return [root, wrist, plus(wrist, [side * 0.08, -0.24, -0.02])];
};

const winged = (pose: FigurePose): Solid => {
    const body = skeletonOf(pose);
    const bones = ([-1, 1] as const).flatMap((side) => {
        const [root, wrist, tip] = wingOf(body, side);
        return [roundCone(root, wrist, 0.05, 0.042), roundCone(wrist, tip, 0.042, 0.02)];
    });
    return footed(smoothUnion(0.03, figureSolid(pose, 'classical'), gownOf(body, 11, 0.92), ...bones));
};

/** Gathers flat triangles into a mesh, each facing away from the middle of the block it belongs to. */
const flatMesh = () => {
    const positions: number[] = [];
    const normals: number[] = [];
    const face = (corners: readonly [Vec3, Vec3, Vec3], inside: Vec3): void => {
        const [a, b, c] = corners;
        const facing = cross(minus(b, a), minus(c, a));
        if (Math.hypot(...facing) < 1e-9) return;

        const normal = unit(facing);
        const out = minus(a, inside);
        const outward = normal[0] * out[0] + normal[1] * out[1] + normal[2] * out[2] >= 0;
        for (const corner of outward ? [a, b, c] : [a, c, b]) positions.push(...corner);
        for (let corner = 0; corner < 3; corner++) normals.push(...(outward ? normal : times(normal, -1)));
    };
    return {
        face,
        /** A convex block through `sections`, outlines of as many corners each. */
        block: (sections: readonly (readonly Vec3[])[]): void => {
            const all = sections.flat();
            const middle = times(
                all.reduce((sum, point) => plus(sum, point), [0, 0, 0] as Vec3),
                1 / all.length,
            );
            for (let section = 0; section + 1 < sections.length; section++) {
                const [low, high] = [sections[section], sections[section + 1]];
                for (let index = 0; index < low.length; index++) {
                    const next = (index + 1) % low.length;
                    face([low[index], low[next], high[next]], middle);
                    face([low[index], high[next], high[index]], middle);
                }
            }
            for (const end of [sections[0], sections[sections.length - 1]])
                for (let index = 1; index + 1 < end.length; index++) face([end[0], end[index], end[index + 1]], middle);
        },
        done: (): SculptedMesh => ({ positions: new Float32Array(positions), normals: new Float32Array(normals) }),
    };
};

/** The rows of a wing's feathers: how many, how long the innermost and outermost are, how wide, how far off its middle. */
const featherRows = [
    { count: 9, lengths: [0.46, 0.92], width: 0.042, layers: [0] },
    { count: 8, lengths: [0.3, 0.52], width: 0.044, layers: [-0.021, 0.021] },
    { count: 7, lengths: [0.16, 0.27], width: 0.046, layers: [-0.038, 0.038] },
] as const;

/** The feathers of both folded wings of a body in `pose`; `broken` leaves hardly more than stumps of the right one. */
const feathers = (pose: FigurePose, broken: boolean): SculptedMesh => {
    const body = skeletonOf(pose);
    const random = new SeededRandom(7);
    const mesh = flatMesh();
    for (const side of [-1, 1] as const) {
        const [root, wrist, tip] = wingOf(body, side);
        for (const { count, lengths, width, layers } of featherRows)
            for (let index = 0; index < count; index++) {
                const along = (index + 0.5) / count;
                const from = along < 0.6 ? lerp3(root, wrist, along / 0.6) : lerp3(wrist, tip, (along - 0.6) / 0.4);
                const snapped = broken && side > 0 ? random.range(0.12, 0.5) : 1;
                const wanted = (lengths[0] + (lengths[1] - lengths[0]) * along) * snapped;
                const length = Math.min(wanted, from[1] - 0.06);
                const down = unit([side * (0.02 + along * 0.13), -1, -0.05 - along * 0.05]);
                const across = unit(cross(down, [0, 0, 1]));
                for (const layer of layers) {
                    const section = (share: number, half: number, thick: number): Vec3[] => {
                        const at = plus(plus(from, times(down, length * share)), [0, 0, layer]);
                        return [
                            plus(at, times(across, half)),
                            plus(at, [0, 0, thick]),
                            plus(at, times(across, -half)),
                            plus(at, [0, 0, -thick]),
                        ];
                    };
                    const cut = snapped < 1 ? 0.8 : 0.22;
                    mesh.block([
                        section(0, width * 0.7, 0.012),
                        section(0.72, width, 0.011),
                        section(1, width * cut, 0.004),
                    ]);
                }
            }
    }
    return mesh.done();
};

type ArchaicStance = 'striding' | 'crossed' | 'enthroned';

/** The one of three set attitudes an archaic sculptor gives a figure in `pose`. */
const archaicStance = (pose: FigurePose): ArchaicStance => {
    switch (pose) {
        case 'seated':
        case 'kneeling':
        case 'praying':
        case 'crouching':
            return 'enthroned';
        case 'mourning':
        case 'coveringEyes':
        case 'bowing':
            return 'crossed';
        default:
            return 'striding';
    }
};

/** A broad, still head in a striped headcloth, its lappets on the chest, a long beard under the chin. */
const archaicHead = (neck: number, ahead: number): Solid => {
    const y = neck + 0.17;
    const at = (x: number, up: number, z: number): Vec3 => [x, y + up, ahead + z];
    const cloth = subtract(
        smoothUnion(
            0.04,
            ellipsoid(at(0, 0.05, -0.03), [0.118, 0.098, 0.112]),
            // Its wings, flaring from the temples to the shoulders.
            ...[-1, 1].flatMap((side) => [
                roundCone(at(side * 0.1, 0.03, -0.035), at(side * 0.165, -0.13, -0.035), 0.035, 0.045),
                roundCone(at(side * 0.15, -0.12, 0), at(side * 0.1, -0.21, 0.07), 0.04, 0.034),
                roundCone(at(side * 0.1, -0.21, 0.07), at(side * 0.09, -0.36, 0.085), 0.034, 0.03),
            ]),
            roundCone(at(0, 0, -0.07), at(0, -0.24, -0.09), 0.09, 0.05),
        ),
        ellipsoid(at(0, -0.03, 0.12), [0.075, 0.1, 0.09]),
        0.01,
    );
    const face = smoothUnion(
        0.015,
        ellipsoid(at(0, -0.002, 0.012), [0.08, 0.108, 0.086]),
        ellipsoid(at(0, -0.062, 0.035), [0.06, 0.05, 0.06]),
        roundCone(at(0, 0.024, 0.096), at(0, -0.02, 0.112), 0.011, 0.018),
        ellipsoid(at(0, -0.055, 0.092), [0.03, 0.012, 0.012]),
        // A brow ridge and wide open eyes, level and looking at nothing.
        ...[-1, 1].flatMap((side) => [
            capsule(at(side * 0.016, 0.046, 0.094), at(side * 0.062, 0.042, 0.07), 0.009),
            ellipsoid(at(side * 0.037, 0.014, 0.079), [0.024, 0.011, 0.014]),
        ]),
        capsule(at(0, -0.09, 0), at(0, -0.22, 0), 0.066),
    );
    return smoothUnion(0.008, cloth, face, roundCone(at(0, -0.125, 0.082), at(0, -0.25, 0.115), 0.018, 0.026));
};

const archaicSolids: Record<ArchaicStance, () => Solid> = {
    striding: () => {
        const limbs = ([-1, 1] as const).flatMap((side) => {
            const step = side < 0 ? 0.2 : -0.05;
            return [
                roundCone([side * 0.27, 1.36, 0], [side * 0.275, 1.08, -0.01], 0.062, 0.05),
                roundCone([side * 0.275, 1.08, -0.01], [side * 0.255, 0.82, 0.02], 0.05, 0.04),
                roundBox([side * 0.25, 0.77, 0.03], [0.036, 0.052, 0.055], 0.025),
                roundCone([side * 0.095, 0.85, step * 0.2], [side * 0.1, 0.48, step * 0.7], 0.1, 0.068),
                roundCone([side * 0.1, 0.48, step * 0.7], [side * 0.1, 0.08, step], 0.07, 0.05),
                roundBox([side * 0.1, 0.035, step + 0.06], [0.05, 0.035, 0.13], 0.025),
            ];
        });
        const kilt = displace(
            roundBox([0, 0.72, 0.03], [0.185, 0.19, 0.135], 0.05),
            (x, y) => 0.007 * Math.sin(x * 70) + Math.max(0, 0.8 - y) * 0.12,
            0.05,
        );
        return smoothUnion(
            0.03,
            smoothUnion(
                0.08,
                capsule([-0.21, 1.37, 0], [0.21, 1.37, 0], 0.075),
                ellipsoid([0, 1.26, 0.01], [0.2, 0.17, 0.12]),
                roundCone([0, 1.15, 0], [0, 0.92, 0], 0.125, 0.135),
            ),
            kilt,
            ...limbs,
            roundBox([0, 0.74, -0.17], [0.1, 0.74, 0.05], 0.012),
            archaicHead(1.44, 0),
        );
    },
    crossed: () =>
        smoothUnion(
            0.025,
            displace(
                smoothUnion(
                    0.1,
                    capsule([-0.2, 1.36, 0], [0.2, 1.36, 0], 0.095),
                    roundCone([0, 1.25, 0], [0, 0.75, 0], 0.18, 0.165),
                    roundCone([0, 0.75, 0], [0, 0.1, 0.02], 0.17, 0.12),
                    roundBox([0, 0.05, 0.08], [0.13, 0.05, 0.17], 0.03),
                ),
                (_x, y) => 0.003 * Math.sin((y * Math.PI * 2) / 0.12) * smoothstep(1.05, 0.95, y),
                0.01,
            ),
            // Forearms crossed on the breast, a crook in one fist and a flail in the other.
            ...([-1, 1] as const).flatMap((side) => [
                roundCone([side * 0.25, 1.3, 0.03], [side * 0.22, 1.08, 0.1], 0.06, 0.05),
                roundCone([side * 0.22, 1.08, 0.1], [side * -0.08, 1.26, 0.165], 0.05, 0.038),
                sphere([side * -0.095, 1.275, 0.175], 0.048),
                capsule([side * -0.06, 1.12, 0.2], [side * -0.17, 1.46, 0.155], 0.014),
            ]),
            roundBox([0, 0.74, -0.16], [0.1, 0.74, 0.05], 0.012),
            archaicHead(1.44, 0.01),
        ),
    enthroned: () =>
        smoothUnion(
            0.025,
            smoothUnion(
                0.07,
                capsule([-0.2, 0.92, -0.08], [0.2, 0.92, -0.08], 0.075),
                ellipsoid([0, 0.8, -0.07], [0.19, 0.17, 0.12]),
                roundCone([0, 0.72, -0.07], [0, 0.55, -0.06], 0.13, 0.15),
            ),
            ...([-1, 1] as const).flatMap((side) => [
                roundCone([side * 0.26, 0.91, -0.08], [side * 0.25, 0.64, -0.06], 0.058, 0.05),
                roundCone([side * 0.25, 0.64, -0.06], [side * 0.12, 0.6, 0.22], 0.05, 0.036),
                roundBox([side * 0.11, 0.6, 0.27], [0.04, 0.018, 0.07], 0.016),
                roundCone([side * 0.1, 0.5, -0.05], [side * 0.1, 0.5, 0.28], 0.09, 0.076),
                roundCone([side * 0.1, 0.48, 0.29], [side * 0.1, 0.08, 0.27], 0.07, 0.05),
                roundBox([side * 0.1, 0.035, 0.34], [0.05, 0.035, 0.12], 0.025),
            ]),
            roundBox([0, 0.21, -0.09], [0.25, 0.21, 0.25], 0.015),
            roundBox([0, 0.4, -0.29], [0.25, 0.4, 0.05], 0.015),
            archaicHead(0.99, -0.07),
        ),
};

const worn = (pose: FigurePose): Solid => {
    const body = skeletonOf(pose);
    // Stone that thin would have gone altogether: what is left of the arms and shins is stouter.
    const stout = [...body.arms, ...body.legs].flatMap(([root, joint, end]) => [
        roundCone(root, joint, 0.066, 0.056),
        roundCone(joint, end, 0.056, 0.048),
    ]);
    return footed(
        displace(
            smoothUnion(0.09, figureSolid(pose, 'eggHead'), ...stout, ellipsoid([0, 0, 0.02], [0.34, 0.09, 0.32])),
            (x, y, z) => {
                // Some beds of the stone were softer and blew away first, all tilted alike.
                const bed = (y + x * 0.22 + valueNoise(x * 2, y * 2, z * 2) * 0.09) * 12;
                const ledge = bed - Math.floor(bed);
                const scoured = Math.max(0, valueNoise(x * 5.5, y * 3.5, z * 5.5) - 0.05) * -0.05;
                return scoured + ledge * smoothstep(1, 0.6, ledge) * 0.007 - 0.004;
            },
            0.02,
        ),
    );
};

const bound = (pose: FigurePose): Solid => {
    const body = skeletonOf(pose);
    const [px, , pz] = body.pelvis;
    const [left, right] = body.legs.map(([, , ankle]) => ankle);
    const shroud = smoothUnion(
        0.1,
        displace(figureSolid(pose, 'eggHead'), () => 0.014, 0.014),
        roundCone(body.pelvis, lerp3(body.legs[0][1], body.legs[1][1], 0.5), 0.16, 0.12),
        roundCone(lerp3(body.legs[0][1], body.legs[1][1], 0.5), lerp3(left, right, 0.5), 0.12, 0.09),
    );
    return footed(
        displace(
            shroud,
            (x, y, z) => {
                // Strips a hand wide wound round and up, each lapping the one below.
                const winding = Math.atan2(z - pz, x - px) / (Math.PI * 2);
                const strip = y / 0.115 + winding + valueNoise(x * 4, y * 4, z * 4) * 0.45;
                const lap = strip - Math.floor(strip);
                return 0.016 * lap * smoothstep(1, 0.86, lap) - 0.004;
            },
            0.02,
        ),
    );
};

const dripping = (pose: FigurePose): Solid => {
    const body = skeletonOf(pose);
    const falls = body.arms.flatMap(([, elbow, wrist]) => [
        roundCone(wrist, plus(wrist, [0, -0.3, 0]), 0.034, 0.008),
        roundCone(elbow, plus(elbow, [0, -0.2, 0]), 0.04, 0.008),
    ]);
    const grown = smoothUnion(
        0.1,
        displace(figureSolid(pose, 'classical'), () => 0.008, 0.008),
        roundCone([0, 0.02, 0], [0, body.pelvis[1] * 0.95, body.pelvis[2]], 0.33, 0.1),
    );
    return footed(
        displace(
            smoothUnion(0.03, grown, ...falls),
            (x, y, z) =>
                // Runnels down the stone, and a lip wherever the water has paused.
                Math.abs(valueNoise(x * 14, y * 1.4, z * 14)) * 0.05 -
                0.012 +
                Math.max(0, Math.sin(y * 19 + valueNoise(x * 5, y, z * 5) * 5)) ** 3 * 0.018 * smoothstep(1.2, 0.5, y),
            0.05,
        ),
    );
};

/** A body with a gouge's marks all over it: long shallow scoops running down the grain, ridges left between. */
const gouged = (solid: Solid, depth: number): Solid =>
    displace(
        solid,
        (x, y, z) => {
            const column = Math.atan2(z, x) * 4.5 + valueNoise(x * 3, y * 1.6, z * 3) * 1.3;
            const row = y * 3.6 + Math.sin(Math.floor(column / Math.PI) * 2.4) + valueNoise(x * 3, y, z * 3) * 0.3;
            const scoop = Math.abs(Math.sin(column)) * Math.sin((row - Math.floor(row)) * Math.PI) ** 0.6;
            // The face is carved finer than the rest.
            return depth * (0.45 - scoop) * smoothstep(1.62, 1.4, y);
        },
        depth,
    );

const hewn = (pose: FigurePose): Solid => {
    const body = skeletonOf(pose);
    const { head, pelvis } = body;
    const between = lerp3(body.legs[0][1], body.legs[1][1], 0.5);
    const figure = smoothUnion(
        0.035,
        figureSolid(pose, 'classical', 'broad'),
        // Wood left between the legs, where a chain saw cannot turn.
        roundCone(pelvis, [between[0], 0.05, between[2]], 0.1, 0.11),
        ellipsoid(plus(head, [0, 0.02, -0.02]), [0.105, 0.125, 0.115]),
    );
    const log = displace(
        cylinder([0, -0.1, 0], [0, 0.12, 0], 0.3),
        (x, _y, z) => Math.abs(Math.sin(Math.atan2(z, x) * 9)) * 0.012,
        0.02,
    );
    return footed(smoothUnion(0.02, gouged(figure, 0.018), log));
};

const rooted = (pose: FigurePose): Solid => {
    const body = skeletonOf(pose);
    const random = new SeededRandom(41);
    const roots = Array.from({ length: 9 }, (_, index) => {
        const angle = (index / 9) * Math.PI * 2 + random.range(-0.2, 0.2);
        const out = random.range(0.3, 0.46);
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        const shin = body.legs[index % 2][1];
        const knuckle: Vec3 = [c * out * 0.5, random.range(0.07, 0.13), s * out * 0.5];
        return smoothUnion(
            0.03,
            roundCone([shin[0] * 0.6, shin[1] * 0.75, shin[2] * 0.6], knuckle, 0.05, 0.05),
            roundCone(knuckle, [Math.cos(angle + 0.35) * out, 0.005, Math.sin(angle + 0.35) * out], 0.05, 0.02),
        );
    });
    return footed(
        displace(
            smoothUnion(0.07, figureSolid(pose, 'classical'), ...roots),
            (x, y, z) => {
                const ridge = Math.abs(valueNoise(x * 17, y * 2.6, z * 17));
                return 0.01 - ridge * 0.03 + valueNoise(x * 5, y * 5, z * 5) * 0.008;
            },
            0.02,
        ),
    );
};

const unfreed = (pose: FigurePose): Solid => {
    const height = figureHeight[pose];
    const { pelvis } = skeletonOf(pose);
    const rough = displace(
        smoothUnion(
            0.05,
            roundBox([0.02, height * 0.21, pelvis[2] - 0.02], [0.31, height * 0.21, 0.27], 0.02, [0, 0.08, 0]),
            roundBox([-0.03, height * 0.42, pelvis[2] - 0.21], [0.27, height * 0.42, 0.13], 0.02, [0.03, -0.06, 0.04]),
        ),
        (x, y, z) => valueNoise(x * 6, y * 6, z * 6) * 0.034 + Math.abs(Math.sin((x * 0.5 + y + z * 0.5) * 17)) * 0.009,
        0.04,
    );
    return footed(smoothUnion(0.05, figureSolid(pose, 'classical'), rough));
};

const blockFace = (
    mesh: ReturnType<typeof flatMesh>,
    [a, b, c, d]: readonly [Vec3, Vec3, Vec3, Vec3],
    inside: Vec3,
) => {
    mesh.face([a, b, c], inside);
    mesh.face([a, c, d], inside);
};

/** The sides of a block, by axis and which end of it. */
const blockSides = [0, 1, 2].flatMap((axis) => [-1, 1].map((end) => ({ axis, end })));

/** The four corners of one side of a block `half` its size about `center`. */
const sideOf = (center: Vec3, half: Vec3, axis: number, end: number): [Vec3, Vec3, Vec3, Vec3] => {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    const corner = (su: number, sv: number): Vec3 => {
        const point: Vec3 = [...center];
        point[axis] += half[axis] * end;
        point[u] += half[u] * su;
        point[v] += half[v] * sv;
        return point;
    };
    return [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
};

/** The least a side of a stacked block measures, in metres. */
const smallestBlock = 0.075;

/** A body cut up into upright blocks: large where it is thick, small where it thins, each a hair from the next. */
const stacked = (pose: FigurePose): SculptedMesh => {
    const { field, bounds } = figureSolid(pose, 'classical', 'broad');
    const random = new SeededRandom(19);
    const mesh = flatMesh();
    const cut = (min: Vec3, max: Vec3): void => {
        const center = lerp3(min, max, 0.5);
        const half = times(minus(max, min), 0.5);
        const [reach, distance] = [Math.hypot(...half), field(...center)];
        if (distance > reach) return;

        const longest = half.indexOf(Math.max(...half));
        const small = half[longest] * 2 < smallestBlock * 1.7;
        if (small ? distance > 0.012 : distance > -Math.min(...half) * 0.75) {
            if (small) return;

            const at = min[longest] + (max[longest] - min[longest]) * random.range(0.38, 0.62);
            cut(min, max.map((value, axis) => (axis === longest ? at : value)) as Vec3);
            cut(min.map((value, axis) => (axis === longest ? at : value)) as Vec3, max);
            return;
        }
        const standing = half.map((value) => value * 0.97 - 0.001) as Vec3;
        for (const { axis, end } of blockSides) blockFace(mesh, sideOf(center, standing, axis, end), center);
    };
    cut([bounds[0][0], 0, bounds[0][2]], bounds[1]);
    return mesh.done();
};

/** How big the cubes of a pixelled body are, in metres. */
const pixel = 0.07;

/** A body in equal cubes on one grid, only the sides that show drawn. */
const pixelled = (pose: FigurePose): SculptedMesh => {
    const { field, bounds } = figureSolid(pose, 'classical', 'broad');
    const mesh = flatMesh();
    const filled = (cell: Vec3): boolean =>
        cell[1] >= 0 && field(cell[0] * pixel, (cell[1] + 0.5) * pixel, cell[2] * pixel) < pixel * 0.22;
    const [low, high] = bounds.map((corner) => corner.map((value) => Math.round(value / pixel)));
    const half: Vec3 = [pixel / 2, pixel / 2, pixel / 2];
    for (let x = low[0]; x <= high[0]; x++)
        for (let y = 0; y <= high[1]; y++)
            for (let z = low[2]; z <= high[2]; z++) {
                if (!filled([x, y, z])) continue;

                const center: Vec3 = [x * pixel, (y + 0.5) * pixel, z * pixel];
                for (const { axis, end } of blockSides) {
                    const beside: Vec3 = [x, y, z];
                    beside[axis] += end;
                    if (!filled(beside)) blockFace(mesh, sideOf(center, half, axis, end), center);
                }
            }
    return mesh.done();
};

/** A lay figure: an egg for a head, a chest and a hip, and limbs turned like spindles between balls. */
const drawJointed = (mesh: MeshBatcher, material: MaterialKey, pose: FigurePose): void => {
    const body = skeletonOf(pose);
    const { pelvis, neck, head, crown } = body;
    const spine = unit(minus(neck, pelvis));
    const { up, ahead } = facingOf(crown);
    const spindle = (from: Vec3, to: Vec3, radius: number, gap: number): void => {
        const along = minus(to, from);
        const length = Math.hypot(...along);
        mesh.ellipsoid(material, lerp3(from, to, 0.5), [radius, length / 2 - gap, radius], unit(along), 0, 10);
    };
    mesh.ellipsoid(material, plus(head, times(up, 0.02)), [0.083, 0.125, 0.1], up, 0, 14);
    mesh.tube(material, lerp3(neck, pelvis, 0.06), minus(head, times(up, 0.08)), 0.034, 10);
    mesh.ellipsoid(material, lerp3(pelvis, neck, 0.7), [0.172, 0.19, 0.112], spine, 0, 14);
    mesh.sphere(material, lerp3(pelvis, neck, 0.29), 0.082, 12);
    mesh.ellipsoid(material, lerp3(pelvis, neck, 0.02), [0.155, 0.115, 0.112], spine, 0, 14);
    for (const [shoulder, elbow, wrist] of body.arms) {
        const reach = unit(minus(wrist, elbow));
        for (const [at, radius] of [
            [shoulder, 0.056],
            [elbow, 0.041],
            [wrist, 0.029],
        ] as const)
            mesh.sphere(material, at, radius, 10);
        spindle(shoulder, elbow, 0.05, 0.03);
        spindle(elbow, wrist, 0.041, 0.024);
        mesh.ellipsoid(material, plus(wrist, times(reach, 0.095)), [0.022, 0.078, 0.04], reach, 0, 8);
    }
    for (const [hip, knee, ankle] of body.legs) {
        for (const [at, radius] of [
            [hip, 0.078],
            [knee, 0.056],
            [ankle, 0.038],
        ] as const)
            mesh.sphere(material, at, radius, 10);
        spindle(hip, knee, 0.077, 0.045);
        spindle(knee, ankle, 0.055, 0.035);
        const [x, y, z] = ankle;
        mesh.ellipsoid(material, [x, Math.max(0.035, y - 0.045), z + 0.065], [0.044, 0.035, 0.12], [0, 1, 0], 0, 10);
    }
    // A seam down the face, where the mould's two halves met.
    if (mesh.showsFineParts)
        mesh.tube(
            material,
            plus(head, plus(times(up, 0.1), times(ahead, 0.077))),
            plus(head, plus(times(up, -0.06), times(ahead, 0.078))),
            0.004,
            4,
        );
};

/** The branches growing from the crown of a rooted figure's head like antlers, and twigs from its hands. */
const drawTwigs = (mesh: MeshBatcher, material: MaterialKey, pose: FigurePose): void => {
    const body = skeletonOf(pose);
    const { up, ahead } = facingOf(body.crown);
    const random = new SeededRandom(23);
    const branch = (from: Vec3, to: Vec3, radii: Vec2): void => mesh.taperedTube(material, from, to, radii, 6);
    for (const side of [-1, 1]) {
        const across = times(unit(cross(up, ahead)), side);
        const at = (out: number, high: number, forward: number): Vec3 =>
            plus(body.head, plus(times(across, out), plus(times(up, high), times(ahead, forward))));
        const [root, fork, bend, end] = [
            at(0.05, 0.07, 0),
            at(0.12, 0.17, 0.01),
            at(0.2, 0.25, 0.05),
            at(0.22, 0.35, 0.03),
        ];
        branch(root, fork, [0.024, 0.018]);
        branch(fork, bend, [0.018, 0.012]);
        branch(bend, end, [0.012, 0.003]);
        branch(fork, at(0.08, 0.31, 0.06), [0.012, 0.003]);
        branch(bend, at(0.29, 0.28, 0.1), [0.009, 0.002]);
    }
    for (const [, elbow, wrist] of body.arms) {
        const reach = unit(minus(wrist, elbow));
        const palm = plus(wrist, times(reach, 0.08));
        for (let twig = 0; twig < 4; twig++) {
            const spread: Vec3 = [random.range(-0.5, 0.5), random.range(-0.3, 0.5), random.range(-0.5, 0.5)];
            branch(palm, plus(palm, times(unit(plus(reach, spread)), random.range(0.13, 0.22))), [0.012, 0.002]);
        }
    }
};

/** The manners modelled as one solid, meshed like any figure. */
const sculpted = {
    robed,
    winged,
    brokenWinged: winged,
    archaic: (pose) => archaicSolids[archaicStance(pose)](),
    worn,
    bound,
    dripping,
    hewn,
    rooted,
    unfreed,
} satisfies Partial<Record<StatueManner, (pose: FigurePose) => Solid>>;

const isSculpted = (manner: StatueManner): manner is keyof typeof sculpted => manner in sculpted;

/** How much finer than a plain figure a manner is meshed, whose carving would otherwise be lost. */
const fineness: Partial<Record<StatueManner, number>> = { archaic: 0.78, robed: 0.9, worn: 0.85, hewn: 0.85 };

/** The manners rough enough to hide their facets, which gain nothing from a finer mesh on a high preset. */
const roughManners: ReadonlySet<StatueManner> = new Set(['worn', 'bound', 'dripping', 'hewn', 'rooted', 'unfreed']);

/** What a solid is remembered under: poses that come out alike share one mesh. */
const sculptedName = (manner: keyof typeof sculpted, pose: FigurePose): string => {
    if (manner === 'archaic') return `manner:archaic:${archaicStance(pose)}`;
    return `manner:${manner === 'brokenWinged' ? 'winged' : manner}:${pose}`;
};

const cubistPoseOf = (pose: FigurePose): CubistPose | undefined =>
    [...cubistPoses, 'kneeling', 'praying'].find((known) => known === pose) as CubistPose | undefined;

/** The manners that are one of the dream's own ways of seeing a body. */
const dreamtStyle = { faceless: 'eggHead', tormented: 'tormented' } as const satisfies Partial<
    Record<StatueManner, FigureStyle>
>;

const onKnees: ReadonlySet<FigurePose> = new Set(['kneeling', 'praying', 'crouching']);

/** How many times as tall as a plain figure in the same pose a manner stands, before it is fitted to it. */
const heightOf = (manner: StatueManner, pose: FigurePose): number => {
    if (manner === 'cubist') return 1.24;
    // The pipes out of its back stand over it.
    if (manner === 'welded') return 1.22;
    if (manner === 'archaic')
        return archaicStance(pose) === 'enthroned' ? 1.34 / figureHeight[pose] : 1.79 / figureHeight[pose];
    if (manner === 'faceless' || manner === 'tormented')
        return figureHeightOf(pose, dreamtStyle[manner]) / figureHeight[pose];
    if (manner === 'rooted') return 1.16;
    // Its wrappings stand proud of a head bent low.
    if (manner === 'bound') return onKnees.has(pose) ? 1.12 : 1.05;
    if (manner === 'worn') return onKnees.has(pose) ? 1.12 : 1.08;
    return manner === 'robed' || manner === 'dripping' ? 1.03 : 1;
};

/** Whether a figure in `pose` can be made in `manner`. */
export const suitsManner = (manner: StatueManner, pose: FigurePose): boolean =>
    manner === 'plain' || (pose !== 'huddled' && (manner !== 'cubist' || cubistPoseOf(pose) !== undefined));

/** How far, in a figure's own metres, moss or snow lies on whatever of it faces up. */
const settledDepth = 0.06;

/** What has settled is soft, and needs no finer cells on a giant than on anyone else. */
const settledCell = 0.046;

/** What has settled on a solid from above: the solid lifted a little, less the solid itself. */
const settledOn = (solid: Solid): Solid => {
    const [min, max] = solid.bounds;
    return {
        field: (x, y, z) =>
            Math.max(
                solid.field(x, y - settledDepth, z) + 0.012 + valueNoise(x * 9, y * 9, z * 9) * 0.02,
                -solid.field(x, y, z) - 0.012,
            ),
        bounds: [min, [max[0], max[1] + settledDepth, max[2]]],
    };
};

/** The finest any manner is meshed, on a giant whose cells would otherwise cost more than they show. */
const finestCell = 0.024;

/**
 * A figure in `pose` made in `manner`, its feet at the origin and facing +z. It stands as tall as a plain figure
 * in that pose, so whatever a plain one was fitted under or into, any manner fits. `settled` is what lies on it,
 * and `coarseness` how many times as big its cells are, for figures that stand several together.
 */
export const drawMannered = (
    mesh: MeshBatcher,
    pose: FigurePose,
    material: MaterialKey,
    manner: StatueManner,
    { settled, coarseness = 1 }: { settled?: MaterialKey; coarseness?: number } = {},
): void => {
    if (manner === 'plain' || !suitsManner(manner, pose)) {
        drawFigure(mesh, pose, material);
        return;
    }
    const cell = Math.max(finestCell, figureCellAt(mesh.frameScale) * (fineness[manner] ?? 1) * coarseness);
    mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale: 1 / heightOf(manner, pose) } }, () => {
        if (isSculpted(manner)) {
            const name = sculptedName(manner, pose);
            const drawSolid = () => {
                mesh.sculpture(material, name, cell, () => sculpted[manner](pose));
                if (settled)
                    mesh.sculpture(settled, `${name}:settled`, Math.max(settledCell, cell), () =>
                        settledOn(sculpted[manner](pose)),
                    );
            };
            if (roughManners.has(manner)) mesh.withoutRefinement(drawSolid);
            else drawSolid();
        }
        switch (manner) {
            case 'winged':
            case 'brokenWinged':
                mesh.faceted(material, `feathers:${manner}:${pose}`, () => feathers(pose, manner === 'brokenWinged'));
                return;
            case 'rooted':
                drawTwigs(mesh, material, pose);
                return;
            case 'jointed':
                drawJointed(mesh, material, pose);
                return;
            case 'stacked':
            case 'pixelled':
                mesh.faceted(material, `manner:${manner}:${pose}`, () =>
                    (manner === 'stacked' ? stacked : pixelled)(pose),
                );
                return;
            case 'cubist':
                drawCubistFigure(mesh, material, cubistPoseOf(pose) ?? 'standing', { face: 'twofold' });
                return;
            case 'welded':
                drawBrokenMachine(
                    mesh,
                    { plate: material, patch: 'rustDeep', iron: 'greasyIron', eye: 'warningRed' },
                    heldAs(pose),
                );
                return;
            case 'faceless':
            case 'tormented':
                drawFigure(mesh, pose, material, dreamtStyle[manner]);
                return;
        }
    });
};

/** The manners whose figures bring rock, roots or a throne of their own, and so cannot sit on a chair. */
const ownSeat: ReadonlySet<StatueManner> = new Set(['archaic', 'unfreed', 'rooted', 'hewn', 'dripping']);

/** The manner a room's statues are carved in, as far as a figure in `pose` can take it on a chair or a block. */
export const mannerFor = (context: ChunkContext, pose: FigurePose): StatueManner => {
    const manner = statueMannerOf(context);
    return pose === 'seated' && ownSeat.has(manner) ? 'plain' : manner;
};

/** What lies on the statues of a room: only under the open sky does anything come down on them. */
export const settledIn = (context: ChunkContext): MaterialKey | undefined =>
    context.isOutdoor ? statueLookOf(context).settled : undefined;

/** What a plain figure at the current frame's origin wears where the place dresses its people alike. */
export const localOutfit = (context: ChunkContext, pose: FigurePose): FigureOutfit | undefined => {
    const { outfits } = statueLookOf(context);
    return outfits && outfitFor(pose, statueStream(context, 'statue outfit').pick(outfits));
};

/**
 * A person of the place, one of several standing or sitting about: made in the manner of its statues, or plain
 * and dressed as its people dress. It takes the same draws from the room as {@link addFigure} does.
 */
export const addLocalFigure = (
    context: ChunkContext,
    placement: PropPlacement,
    { pose, material }: { pose: FigurePose; material: MaterialKey },
): void => {
    const manner = mannerFor(context, pose);
    if (manner === 'plain' && !statueLookOf(context).outfits) {
        addFigure(context, placement, { pose, material });
        return;
    }
    addFigure(context, placement, {
        pose,
        material,
        drawBody: () => {
            drawMannered(context.mesh, pose, material, manner, { coarseness: 1.25 });
            const outfit = manner === 'plain' ? localOutfit(context, pose) : undefined;
            if (outfit) drawOutfit(context.mesh, material, pose, outfit);
        },
    });
};
