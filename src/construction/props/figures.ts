import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';

/**
 * Human figures for statues and casts: a smooth, faceless body built of ellipsoids and tapered limbs, in
 * one of a few poses. A figure stands 1.75 m tall with its feet at its origin, facing +z; a placement's
 * pose scales it up to a colossus or lays it down.
 */

/** A limb from its root (shoulder or hip) through its joint (elbow or knee) to its end (wrist or ankle). */
type Limb = [Vec3, Vec3, Vec3];

type Skeleton = {
    pelvis: Vec3;
    /** The top of the spine, where the neck starts. */
    neck: Vec3;
    head: Vec3;
    /** Which way the crown of the head points: tipped forwards to bow it, back to look up. */
    crown: Vec3;
    /** Left (-x) then right (+x). */
    arms: [Limb, Limb];
    legs: [Limb, Limb];
};

export type FigurePose =
    | 'standing'
    | 'walking'
    | 'reaching'
    | 'armsOpen'
    | 'mourning'
    | 'coveringEyes'
    | 'kneeling'
    | 'praying'
    | 'seated'
    | 'huddled';

const mirrored = ([x, y, z]: Vec3): Vec3 => [-x, y, z];

/** A limb on each side, mirrored from the right one. */
const pair = (right: Limb): [Limb, Limb] => [right.map(mirrored) as Limb, right];

const legsStanding = pair([
    [0.1, 0.95, 0],
    [0.11, 0.52, 0.02],
    [0.12, 0.08, 0],
]);

const shoulders: Vec3 = [0.19, 1.42, 0];

const upright = {
    pelvis: [0, 0.98, 0],
    neck: [0, 1.47, 0],
    head: [0, 1.61, 0.01],
    crown: [0, 1, 0],
} satisfies Partial<Skeleton>;

const skeletons: Record<FigurePose, Skeleton> = {
    standing: {
        ...upright,
        arms: pair([shoulders, [0.22, 1.13, -0.02], [0.23, 0.86, 0.03]]),
        legs: legsStanding,
    },
    walking: {
        ...upright,
        arms: [
            [mirrored(shoulders), [-0.21, 1.14, 0.1], [-0.22, 0.9, 0.2]],
            [shoulders, [0.21, 1.14, -0.1], [0.22, 0.88, -0.17]],
        ],
        legs: [
            [
                [-0.1, 0.95, 0],
                [-0.11, 0.53, 0.16],
                [-0.12, 0.08, 0.26],
            ],
            [
                [0.1, 0.95, 0],
                [0.11, 0.5, -0.06],
                [0.12, 0.16, -0.32],
            ],
        ],
    },
    reaching: {
        ...upright,
        crown: [0, 1, -0.3],
        arms: [
            [mirrored(shoulders), [-0.22, 1.13, -0.02], [-0.23, 0.86, 0.03]],
            [shoulders, [0.21, 1.52, 0.26], [0.2, 1.7, 0.5]],
        ],
        legs: legsStanding,
    },
    armsOpen: {
        ...upright,
        crown: [0, 1, -0.15],
        arms: pair([shoulders, [0.47, 1.38, 0.03], [0.74, 1.33, 0.06]]),
        legs: legsStanding,
    },
    mourning: {
        pelvis: [0, 0.98, 0],
        neck: [0, 1.45, 0.06],
        head: [0, 1.56, 0.1],
        crown: [0, 1, 0.65],
        arms: pair([
            [0.19, 1.4, 0.04],
            [0.17, 1.2, 0.24],
            [0.05, 1.5, 0.19],
        ]),
        legs: legsStanding,
    },
    coveringEyes: {
        ...upright,
        arms: pair([shoulders, [0.22, 1.26, 0.16], [0.05, 1.6, 0.12]]),
        legs: legsStanding,
    },
    kneeling: {
        pelvis: [0, 0.6, -0.02],
        neck: [0, 1.08, 0.04],
        head: [0, 1.2, 0.09],
        crown: [0, 1, 0.45],
        arms: pair([
            [0.19, 1.03, 0.03],
            [0.22, 0.76, 0.05],
            [0.18, 0.55, 0.22],
        ]),
        legs: pair([
            [0.1, 0.57, -0.02],
            [0.12, 0.07, 0.06],
            [0.12, 0.08, -0.4],
        ]),
    },
    praying: {
        pelvis: [0, 0.6, -0.02],
        neck: [0, 1.09, 0.02],
        head: [0, 1.22, 0.05],
        crown: [0, 1, 0.25],
        arms: pair([
            [0.19, 1.04, 0.02],
            [0.21, 0.82, 0.14],
            [0.03, 0.95, 0.26],
        ]),
        legs: pair([
            [0.1, 0.57, -0.02],
            [0.12, 0.07, 0.06],
            [0.12, 0.08, -0.4],
        ]),
    },
    seated: {
        pelvis: [0, 0.52, -0.06],
        neck: [0, 1.0, -0.08],
        head: [0, 1.14, -0.06],
        crown: [0, 1, 0.1],
        arms: pair([
            [0.19, 0.95, -0.07],
            [0.22, 0.7, 0.02],
            [0.15, 0.55, 0.28],
        ]),
        legs: pair([
            [0.1, 0.5, -0.06],
            [0.11, 0.52, 0.38],
            [0.12, 0.08, 0.42],
        ]),
    },
    huddled: {
        pelvis: [0, 0.14, -0.12],
        neck: [0, 0.6, -0.03],
        head: [0, 0.66, 0.11],
        crown: [0, 0.55, 1],
        arms: pair([
            [0.19, 0.56, -0.04],
            [0.25, 0.42, 0.28],
            [0.05, 0.4, 0.38],
        ]),
        legs: pair([
            [0.1, 0.12, -0.1],
            [0.1, 0.5, 0.2],
            [0.11, 0.07, 0.3],
        ]),
    },
};

/** Floor each pose stands on, `[x, z, radius]` circles, for its colliders. */
const footprints: Record<FigurePose, [number, number, number][]> = {
    standing: [[0, 0, 0.28]],
    walking: [[0, 0, 0.32]],
    reaching: [[0, 0.1, 0.32]],
    armsOpen: [[0, 0, 0.32]],
    mourning: [[0, 0.05, 0.28]],
    coveringEyes: [[0, 0, 0.28]],
    kneeling: [[0, -0.12, 0.34]],
    praying: [[0, -0.12, 0.34]],
    seated: [[0, 0.12, 0.34]],
    huddled: [[0, 0.06, 0.34]],
};

/** How tall each pose stands, for fitting under a ceiling. */
export const figureHeight: Record<FigurePose, number> = {
    standing: 1.75,
    walking: 1.75,
    reaching: 1.8,
    armsOpen: 1.75,
    mourning: 1.7,
    coveringEyes: 1.75,
    kneeling: 1.33,
    praying: 1.35,
    seated: 1.27,
    huddled: 0.78,
};

const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
];

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

const unit = (v: Vec3): Vec3 => {
    const length = Math.hypot(...v) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
};

/** One limb: a tapered upper part, a rounded joint, a tapered lower part and a hand or a foot. */
const drawLimb = (mesh: MeshBatcher, material: MaterialKey, [root, joint, end]: Limb, radii: Vec3, isLeg: boolean) => {
    const [upper, middle, lower] = radii;
    mesh.sphere(material, root, upper * 1.05, 8);
    mesh.taperedTube(material, root, joint, [upper, middle], 9);
    mesh.sphere(material, joint, middle * 1.02, 8);
    mesh.taperedTube(material, joint, end, [middle, lower], 9);
    if (isLeg) {
        mesh.ellipsoid(material, [end[0], end[1] - 0.035, end[2] + 0.06], [0.045, 0.12, 0.04], [0, 0, 1], 0, 9);
        return;
    }
    const along = unit(minus(end, joint));
    mesh.ellipsoid(
        material,
        lerp3(end, [end[0] + along[0], end[1] + along[1], end[2] + along[2]], 0.07),
        [0.032, 0.085, 0.045],
        along,
        0,
        8,
    );
};

/** The body of a figure in `pose`, without colliders. */
export const drawFigure = (mesh: MeshBatcher, pose: FigurePose, material: MaterialKey): void => {
    const body = skeletons[pose];
    const spine = minus(body.neck, body.pelvis);
    mesh.ellipsoid(material, lerp3(body.pelvis, body.neck, 0.72), [0.19, 0.19, 0.115], spine, 0, 12);
    mesh.ellipsoid(material, lerp3(body.pelvis, body.neck, 0.38), [0.145, 0.2, 0.105], spine, 0, 10);
    mesh.ellipsoid(material, lerp3(body.pelvis, body.neck, 0.04), [0.165, 0.12, 0.115], spine, 0, 10);
    const crown = unit(body.crown);
    const chin: Vec3 = [body.head[0] - crown[0] * 0.09, body.head[1] - crown[1] * 0.09, body.head[2] - crown[2] * 0.09];
    mesh.taperedTube(material, body.neck, chin, [0.055, 0.045], 8);
    mesh.ellipsoid(material, body.head, [0.083, 0.112, 0.098], crown, 0, 12);
    for (const arm of body.arms) drawLimb(mesh, material, arm, [0.048, 0.037, 0.028], false);
    for (const leg of body.legs) drawLimb(mesh, material, leg, [0.078, 0.052, 0.034], true);
};

/** The circles a figure in `pose` stands on, in its frame. */
export const figureFootprint = (pose: FigurePose): readonly [number, number, number][] => footprints[pose];

/** A statue of a person in `pose`, life size unless its placement scales it, with colliders round its feet. */
export const addFigure = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { pose: FigurePose; material: MaterialKey },
): void =>
    context.withFrame(placement, () => {
        drawFigure(context.mesh, options.pose, options.material);
        for (const [x, z, radius] of footprints[options.pose]) context.addCircleCollider([x, z], radius);
    });

/** A sheet falling from the crown of a head to the floor, `[radius, height]`, bottom to top. */
const drapeProfile: Vec2[] = [
    [0, 0],
    [0.36, 0],
    [0.33, 0.12],
    [0.27, 0.6],
    [0.235, 1.0],
    [0.245, 1.28],
    [0.21, 1.44],
    [0.11, 1.52],
    [0.125, 1.6],
    [0.13, 1.7],
    [0.1, 1.79],
    [0.05, 1.83],
    [0, 1.84],
];

/**
 * A figure standing under a sheet: the shape of shoulders and a head under cloth falling in folds to the
 * floor, the bump of a nose where the cloth lies over the face.
 */
export const addVeiledFigure = (
    context: ChunkContext,
    placement: PropPlacement,
    material: MaterialKey = 'linen',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.shapedLathe(material, [0, 0, 0], drapeProfile, { scale: [1, 1, 0.78], segments: 22 });
        mesh.ellipsoid(material, [0, 1.66, 0.095], [0.02, 0.035, 0.03], [0, 1, 0.3], 0, 6);
        const folds = random.integer(5, 8);
        for (let fold = 0; fold < folds; fold++) {
            const angle = (fold / folds) * Math.PI * 2 + random.range(-0.2, 0.2);
            const [cos, sin] = [Math.cos(angle), Math.sin(angle) * 0.78];
            const top = random.range(1.2, 1.42);
            mesh.taperedTube(
                material,
                [cos * 0.21, top, sin * 0.21],
                [cos * 0.33, 0.02, sin * 0.33],
                [0.012, random.range(0.03, 0.05)],
                6,
            );
        }
        if (random.chance(0.5)) {
            const side = random.chance(0.5) ? 1 : -1;
            mesh.ellipsoid(material, [side * 0.26, 0.9, 0.08], [0.06, 0.16, 0.06], [0, 1, 0.2], 0, 8);
        }
        context.addCircleCollider([0, 0], 0.34);
    });
