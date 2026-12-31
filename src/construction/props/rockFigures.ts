import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp } from '../../shared/math';
import type { Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import { clipped, displace, ellipsoid, placed, roundCone, type Solid, smoothUnion, valueNoise } from '../sculpt/sdf';
import { type FigurePose, type FigureStyle, figureSolid } from './figures';

/**
 * People the rock of a church has not quite let go of: grown into its walls and round its columns, cloth and
 * limbs running into the stone. Each is one sculpture, cached by name, in the frame it is drawn in.
 */

/** One body in a mass of rock: how it stands, and where. */
type Body = { pose: FigurePose; style?: FigureStyle; at: Vec3; yaw?: number; pitch?: number; scale?: number };

const bodySolid = ({ pose, style = 'classical', at, yaw = 0, pitch = 0, scale = 1 }: Body): Solid =>
    placed(figureSolid(pose, style), { at, turn: [pitch, yaw, 0], scale });

/** Rock worn by water: a surface run down in long folds, deeper towards the foot. */
const weathered = (solid: Solid, foot: number): Solid =>
    displace(
        solid,
        (x, y, z) =>
            clamp(1.3 - y / foot, 0.25, 1) * 0.02 * valueNoise(x * 13 + 3, y * 1.6, z * 13 + 7) +
            0.008 * valueNoise(x * 5, y * 5, z * 5),
        0.05,
    );

/** Raw rock behind a body: `solid` broken into crags and hung with ridges, as a cave's wall is. */
const craggy = (solid: Solid): Solid =>
    displace(
        solid,
        (x, y, z) =>
            0.11 * valueNoise(x * 3.1 + 9, y * 1.9, z * 3.1) +
            0.06 * (0.5 - Math.abs(valueNoise(x * 8 + 2, y * 1.3 + 5, z * 8))),
        0.17,
    );

/** The poses a giant stands in a wall in. */
export const giantPoses = ['mourning', 'praying', 'coveringEyes', 'armsOpen', 'reaching', 'bowing'] as const;
export type GiantPose = (typeof giantPoses)[number];

/**
 * A robed figure grown out of a wall, life size in its frame, z out of the wall's face: the back of it still
 * rock, its robe running down into a drift of stone at its feet.
 */
export const drawWallGiant = (mesh: MeshBatcher, material: MaterialKey, pose: GiantPose): void =>
    mesh.sculpture(material, `rockFigure:giant:${pose}`, 0.05, () =>
        clipped(
            weathered(
                smoothUnion(
                    0.16,
                    bodySolid({ pose, at: [0, 0.02, 0.05] }),
                    ellipsoid([0, 0.42, 0.02], [0.33, 0.62, 0.22]),
                    craggy(ellipsoid([0, 1, -0.16], [0.74, 1.35, 0.2])),
                    craggy(ellipsoid([0, -0.04, 0.05], [0.76, 0.16, 0.34])),
                ),
                1.1,
            ),
            -0.04,
        ),
    );

/** How many ways a crowd in the rock is laid out. */
export const crowdShapes = 2;

const crowds: readonly (readonly Body[])[] = [
    [
        { pose: 'armsOpen', at: [0, 1.5, 0.02], scale: 1.05 },
        { pose: 'praying', at: [-0.82, 0.62, 0.1], yaw: 0.6 },
        { pose: 'mourning', at: [0.86, 0.5, 0.08], yaw: -0.5 },
        { pose: 'huddled', at: [-0.3, 0.02, 0.22], yaw: 0.2, scale: 1.1 },
        { pose: 'kneeling', at: [0.45, 0.02, 0.2], yaw: -0.4, scale: 0.9 },
        { pose: 'reaching', at: [-1.25, 1.75, 0], yaw: 0.35, scale: 0.8 },
        { pose: 'coveringEyes', at: [1.2, 1.9, 0], yaw: -0.3, scale: 0.8 },
    ],
    [
        { pose: 'bowing', at: [-0.7, 1.55, 0.02], yaw: 0.5 },
        { pose: 'reaching', at: [0.5, 1.35, 0.03], yaw: -0.2, scale: 1.1 },
        { pose: 'armsOpen', style: 'eggHead', at: [-0.1, 0.02, 0.12], scale: 0.95 },
        { pose: 'praying', at: [-1.05, 0.05, 0.16], yaw: 0.7, scale: 1.05 },
        { pose: 'mourning', at: [1.05, 0.1, 0.1], yaw: -0.6 },
        { pose: 'huddled', at: [1.15, 2.1, 0.05], yaw: -0.3 },
    ],
];

/**
 * A crowd coming out of a wall as on the Nativity front, about three metres wide and three and a half high in its
 * frame: bodies one over another in a mass of stone that drips from them like wax.
 */
export const drawCrowdInRock = (mesh: MeshBatcher, material: MaterialKey, shape: number): void =>
    mesh.sculpture(material, `rockFigure:crowd:${shape}`, 0.088, () =>
        clipped(
            weathered(
                smoothUnion(
                    0.12,
                    ...crowds[shape].map(bodySolid),
                    craggy(ellipsoid([0, 1.6, -0.14], [1.6, 2.05, 0.22])),
                    ellipsoid([-0.5, 0.05, 0.05], [1.1, 0.3, 0.42]),
                    ellipsoid([0.6, 0.03, 0.05], [1, 0.26, 0.4]),
                    roundCone([-0.7, 3.5, 0], [-0.62, 2.75, 0.2], 0.2, 0.05),
                    roundCone([0.1, 3.7, 0], [0.12, 3.05, 0.24], 0.24, 0.06),
                    roundCone([0.8, 3.55, 0], [0.78, 2.95, 0.18], 0.18, 0.04),
                ),
                2.4,
            ),
            -0.04,
        ),
    );

const pillarPoses = ['mourning', 'praying', 'reaching', 'coveringEyes', 'bowing', 'standing', 'mourning'] as const;

/** How tall a drum of bodies is in its frame. */
export const bodyDrum = 2.9;

/**
 * A drum of a pillar made of bodies, {@link bodyDrum} tall in its frame: people winding up round a core of stone,
 * their backs grown into it. Drums stack; one far overhead is carved `rough`.
 */
export const drawBodyDrum = (mesh: MeshBatcher, material: MaterialKey, rough: boolean): void =>
    mesh.sculpture(material, 'rockFigure:drum', rough ? 0.16 : 0.068, () =>
        weathered(
            smoothUnion(
                0.08,
                roundCone([0, 0, 0], [0, bodyDrum, 0], 0.34, 0.34),
                ...pillarPoses.map((pose, index) => {
                    const yaw = index * 2.2;
                    const out = 0.41;
                    return bodySolid({ pose, at: [Math.sin(yaw) * out, index * 0.3 - 0.3, Math.cos(yaw) * out], yaw });
                }),
            ),
            2,
        ),
    );

/**
 * Someone grown into the foot of a column of `girth` (its radius in this frame), facing +z from its middle, the
 * column swelling to take them in.
 */
export const drawBodyInColumn = (
    mesh: MeshBatcher,
    material: MaterialKey,
    pose: 'mourning' | 'reaching' | 'praying',
    girth: number,
): void =>
    mesh.sculpture(material, `rockFigure:column:${pose}:${girth.toFixed(2)}`, 0.06, () =>
        weathered(
            smoothUnion(
                0.18,
                bodySolid({ pose, at: [0, 0.02, girth * 0.95] }),
                roundCone([0, 0, 0.02], [0, 2.2, -0.05], girth * 1.02, girth * 0.7),
                ellipsoid([0, 0.02, girth * 0.7], [girth * 1.3, 0.2, girth * 1.2]),
            ),
            1.2,
        ),
    );
