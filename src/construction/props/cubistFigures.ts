import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import { cross, type FigurePose, lerp3, minus, plus, skeletonOf, times, unit } from './figures';

/**
 * People cut from stone with a saw, after Subirachs' Passion front of the Sagrada Família and Picasso's heads:
 * drawn out tall, all planes and hard arrises, a robe a sheaf of folded slabs, a face seen from the front and
 * from the side at once. Every plane is shaded flat, so the edges stay as sharp as they were cut.
 */

/** What a cut figure has for a face: two faces in one, a helm with a slit, or a hollow where a face should be. */
export type CubistFace = 'twofold' | 'helm' | 'hollow';

/** The poses that suit being cut: upright ones in a robe, and two that kneel. */
export const cubistPoses = [
    'standing',
    'walking',
    'reaching',
    'mourning',
    'coveringEyes',
    'bowing',
    'armsOpen',
] as const;
export type CubistPose = (typeof cubistPoses)[number] | 'kneeling' | 'praying';

/** How much taller than life they are drawn. */
const drawnOut = 1.2;

/** One flat triangle, facing away from `inside`. */
const cutTriangle = (mesh: MeshBatcher, material: MaterialKey, corners: readonly [Vec3, Vec3, Vec3], inside: Vec3) => {
    const facing = cross(minus(corners[1], corners[0]), minus(corners[2], corners[0]));
    if (Math.hypot(...facing) < 1e-7) return;

    const normal = unit(facing);
    const out = minus(times(plus(plus(corners[0], corners[1]), corners[2]), 1 / 3), inside);
    const away = normal[0] * out[0] + normal[1] * out[1] + normal[2] * out[2] >= 0;
    mesh.triangle(material, corners, away ? normal : times(normal, -1));
};

const middleOf = (points: readonly Vec3[]): Vec3 =>
    times(
        points.reduce((sum, point) => plus(sum, point), [0, 0, 0] as Vec3),
        1 / points.length,
    );

/** A block with flat faces between `sections`, outlines of as many corners each, closed at both ends. */
export const drawBlock = (mesh: MeshBatcher, material: MaterialKey, sections: readonly (readonly Vec3[])[]): void => {
    for (let section = 0; section + 1 < sections.length; section++) {
        const [low, high] = [sections[section], sections[section + 1]];
        const inside = middleOf([...low, ...high]);
        for (const [index, corner] of low.entries()) {
            const next = (index + 1) % low.length;
            cutTriangle(mesh, material, [corner, low[next], high[next]], inside);
            cutTriangle(mesh, material, [corner, high[next], high[index]], inside);
        }
    }
    const whole = middleOf(sections.flat());
    for (const end of [sections[0], sections[sections.length - 1]])
        for (let index = 1; index + 1 < end.length; index++)
            cutTriangle(mesh, material, [end[0], end[index], end[index + 1]], whole);
};

/** The section of a limb: a keel in front, one flank broader than the other. */
const keeled: readonly Vec2[] = [
    [0.1, 1],
    [1, 0.1],
    [0.55, -0.85],
    [-0.6, -0.8],
    [-0.9, 0.25],
];

/** A tapering bar of stone from `from` to `to`, its keel turned to the front. */
export const drawBar = (
    mesh: MeshBatcher,
    material: MaterialKey,
    from: Vec3,
    to: Vec3,
    [foot, head]: readonly [Vec2, Vec2],
    hand = 1,
): void => {
    const along = unit(minus(to, from));
    const ahead: Vec3 = Math.abs(along[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
    const side = unit(cross(ahead, along));
    const front = cross(along, side);
    const section = (at: Vec3, [wide, deep]: Vec2) =>
        keeled.map(([x, z]) => plus(at, plus(times(side, x * wide * hand), times(front, z * deep))));
    drawBlock(mesh, material, [section(from, foot), section(to, head)]);
};

/** A robe as a sheaf of slabs folded against each other, from the hips down to a hem cut on the slant. */
const drawRobe = (mesh: MeshBatcher, material: MaterialKey, hips: Vec3, hand: number): void => {
    const pleats = 14;
    const section = (up: number, reach: number, fold: number, slant: number): Vec3[] =>
        Array.from({ length: pleats }, (_, index) => {
            const angle = (index / pleats) * Math.PI * 2;
            // No two folds alike: some deep, some hardly there.
            const depth = index % 2 ? fold * (index % 3 ? 1 : 0.4) : 0;
            const out = reach - depth;
            const at = hips[0] * up + Math.sin(angle) * out * hand;
            return [at, hips[1] * up + slant * Math.sin(angle), hips[2] * up + Math.cos(angle) * out * 0.72];
        });
    drawBlock(mesh, material, [
        section(0, 0.33, 0.1, 0),
        section(0.42, 0.25, 0.08, 0.03),
        section(0.8, 0.19, 0.03, 0.04),
        section(1.08, 0.15, 0, 0.05),
    ]);
    // One slab of cloth thrown across the front, its edge on the slant.
    const [x, y, z] = hips;
    drawBlock(mesh, material, [
        [
            [x - 0.17 * hand, y * 1.06, z + 0.06],
            [x + 0.16 * hand, y * 0.98, z + 0.06],
            [x + 0.2 * hand, y * 0.3, z + 0.12],
            [x + 0.02 * hand, y * 0.52, z + 0.16],
        ],
        [
            [x - 0.15 * hand, y * 1.05, z + 0.12],
            [x + 0.14 * hand, y * 0.96, z + 0.13],
            [x + 0.17 * hand, y * 0.33, z + 0.24],
            [x + 0.03 * hand, y * 0.54, z + 0.23],
        ],
    ]);
};

/** The chest as two blocks that do not quite meet, one standing before the other, wedge-shaped down to the waist. */
const drawChest = (mesh: MeshBatcher, material: MaterialKey, pelvis: Vec3, neck: Vec3, hand: number): void => {
    const half = (side: 1 | -1, ahead: number, drop: number): void => {
        const section = (up: number, wide: number, front: number, back: number): Vec3[] => {
            const [x, y, z] = lerp3(pelvis, neck, up);
            return [
                [x - side * 0.012, y - drop, z + front + ahead],
                [x + side * wide * 0.7, y - drop * 0.5, z + front * 0.7 + ahead],
                [x + side * wide, y, z],
                [x + side * wide * 0.7, y, z - back],
                [x - side * 0.012, y, z - back],
            ];
        };
        drawBlock(mesh, material, [
            section(-0.02, 0.13, 0.1, 0.09),
            section(0.55, 0.19, 0.15, 0.1),
            section(0.9, 0.225, 0.09, 0.09),
            section(1.02, 0.06, 0.05, 0.05),
        ]);
    };
    half(hand > 0 ? 1 : -1, 0.035, 0.03);
    half(hand > 0 ? -1 : 1, 0, 0);
};

/** Turns points given to the right, up and ahead of a head into the figure's own frame. */
export type HeadFrame = (right: number, up: number, ahead: number) => Vec3;

export const headFrame = (center: Vec3, crown: Vec3, hand: number): HeadFrame => {
    const up = unit(crown);
    const ahead = unit(minus([0, 0, 1], times(up, up[2])));
    const right = times(cross(up, ahead), hand);
    return (x, y, z) => plus(center, plus(times(right, x), plus(times(up, y), times(ahead, z))));
};

/**
 * A face from the front and in profile at once: the skull a wedge, one cheek a plane set back, and down its
 * middle a plate cut to the profile of somebody looking sideways. One eye looks out, large and high; the other
 * lies lower on its side.
 */
const drawTwofoldFace = (mesh: MeshBatcher, stone: MaterialKey, at: HeadFrame): void => {
    const ring = (y: number, wide: number, front: number, back: number, skew: number): Vec3[] => [
        at(skew, y, front),
        at(wide, y + 0.012, front * 0.35),
        at(wide * 0.7, y, -back),
        at(-wide * 0.6, y, -back),
        at(-wide * 1.08, y - 0.012, front * 0.2),
    ];
    drawBlock(mesh, stone, [
        ring(-0.17, 0.035, 0.09, 0, 0.01),
        ring(-0.07, 0.082, 0.105, 0.06, 0.015),
        ring(0.06, 0.098, 0.1, 0.1, 0),
        ring(0.15, 0.075, 0.05, 0.1, -0.02),
        ring(0.19, 0.03, 0, 0.06, -0.03),
    ]);
    const profile: readonly Vec2[] = [
        [0.17, 0.05],
        [0.075, 0.115],
        [0.055, 0.1],
        [-0.045, 0.185],
        [-0.06, 0.12],
        [-0.085, 0.14],
        [-0.1, 0.112],
        [-0.12, 0.134],
        [-0.135, 0.105],
        [-0.175, 0.125],
        [-0.185, 0.07],
    ];
    // Cut in strips from its edge back into the skull, since the outline is not convex.
    for (let index = 0; index + 1 < profile.length; index++) {
        const [[upperY, upperZ], [lowerY, lowerZ]] = [profile[index], profile[index + 1]];
        const slice = (x: number, taper: number): Vec3[] => [
            at(x, upperY, 0.02),
            at(x * taper, upperY, upperZ),
            at(x * taper, lowerY, lowerZ),
            at(x, lowerY, 0.02),
        ];
        drawBlock(mesh, stone, [slice(-0.024, 0.45), slice(0.03, 0.4)]);
    }
    // Brows: two ledges that do not line up, a hollow of shadow under each.
    const ledge = (from: Vec2, to: Vec2, out: number): void =>
        drawBlock(mesh, stone, [
            [at(from[0], from[1], out), at(from[0], from[1] + 0.028, out - 0.03), at(from[0], from[1], 0.02)],
            [at(to[0], to[1], out - 0.04), at(to[0], to[1] + 0.022, out - 0.06), at(to[0], to[1], 0)],
        ]);
    ledge([0.018, 0.068], [0.1, 0.05], 0.125);
    ledge([-0.016, 0.03], [-0.108, 0.052], 0.115);
    const eye = (x: number, y: number, half: Vec2, tilt: number, out: number): void => {
        const lozenge = (depth: number, scale: number): Vec3[] =>
            [0, 1, 2, 3].map((corner) => {
                const angle = (corner / 4) * Math.PI * 2;
                const [along, over] = [Math.cos(angle) * half[0] * scale, Math.sin(angle) * half[1] * scale];
                const across = x + along * Math.cos(tilt) - over * Math.sin(tilt);
                // The face falls away to either side of its keel, and the eye with it.
                return at(across, y + along * Math.sin(tilt) + over * Math.cos(tilt), depth - Math.abs(across) * 0.6);
            });
        drawBlock(mesh, 'basalt', [lozenge(out - 0.03, 1), lozenge(out, 1)]);
        drawBlock(mesh, stone, [lozenge(out, 0.42), lozenge(out + 0.008, 0.3)]);
    };
    eye(0.056, 0.03, [0.034, 0.021], 0.1, 0.112);
    eye(-0.058, -0.012, [0.019, 0.034], 0.35, 0.106);
};

/** A tall faceted helm with a slit across it and a keel down the front, like the chimneys of the Casa Milà. */
const drawHelm = (mesh: MeshBatcher, stone: MaterialKey, at: HeadFrame): void => {
    const ring = (y: number, wide: number, front: number, back: number): Vec3[] => [
        at(0, y, front),
        at(wide, y, front * 0.25),
        at(wide * 0.75, y, -back),
        at(-wide * 0.75, y, -back),
        at(-wide, y, front * 0.25),
    ];
    drawBlock(mesh, stone, [ring(-0.17, 0.1, 0.13, 0.1), ring(-0.02, 0.125, 0.17, 0.12)]);
    drawBlock(mesh, 'basalt', [ring(-0.02, 0.1, 0.135, 0.09), ring(0.035, 0.1, 0.135, 0.09)]);
    drawBlock(mesh, stone, [ring(0.035, 0.13, 0.175, 0.12), ring(0.16, 0.1, 0.1, 0.11), ring(0.27, 0.02, 0, 0.05)]);
    drawBlock(mesh, stone, [
        [at(-0.012, -0.12, 0.1), at(0.012, -0.12, 0.1), at(0, -0.12, 0.165)],
        [at(-0.012, 0.12, 0.09), at(0.012, 0.12, 0.09), at(0, 0.12, 0.17)],
    ]);
};

/** A hood of slabs round nothing: a hollow in the shape of a face, dark all the way in. */
const drawHollowFace = (mesh: MeshBatcher, stone: MaterialKey, at: HeadFrame): void => {
    const rim: readonly Vec2[] = [
        [0, 0.17],
        [0.085, 0.09],
        [0.09, -0.04],
        [0.02, -0.17],
        [-0.075, -0.06],
        [-0.095, 0.07],
    ];
    const ring = (scale: number, ahead: number): Vec3[] => rim.map(([x, y]) => at(x * scale, y * scale, ahead));
    const [outer, lip, inner, back] = [ring(1.25, 0), ring(1.05, 0.12), ring(0.8, 0.1), ring(0.7, -0.11)];
    drawBlock(mesh, stone, [back, outer]);
    for (const [index] of rim.entries()) {
        const next = (index + 1) % rim.length;
        drawBlock(mesh, stone, [
            [outer[index], lip[index], inner[index]],
            [outer[next], lip[next], inner[next]],
        ]);
    }
    drawBlock(mesh, 'basalt', [ring(0.95, 0.002), ring(0.9, 0.012)]);
};

const drawHead = (mesh: MeshBatcher, stone: MaterialKey, face: CubistFace, at: HeadFrame): void => {
    switch (face) {
        case 'twofold':
            return drawTwofoldFace(mesh, stone, at);
        case 'helm':
            return drawHelm(mesh, stone, at);
        case 'hollow':
            return drawHollowFace(mesh, stone, at);
    }
};

/** An arm in two bars, its hand a flat blade with two fingers split from it and a thumb. */
const drawArm = (mesh: MeshBatcher, stone: MaterialKey, [shoulder, elbow, wrist]: readonly Vec3[], hand: number) => {
    drawBar(
        mesh,
        stone,
        shoulder,
        elbow,
        [
            [0.068, 0.07],
            [0.05, 0.056],
        ],
        hand,
    );
    drawBar(
        mesh,
        stone,
        lerp3(elbow, shoulder, 0.12),
        wrist,
        [
            [0.062, 0.066],
            [0.03, 0.036],
        ],
        hand,
    );
    const along = unit(minus(wrist, elbow));
    const palm = plus(wrist, times(along, 0.1));
    drawBar(
        mesh,
        stone,
        wrist,
        palm,
        [
            [0.026, 0.034],
            [0.02, 0.05],
        ],
        hand,
    );
    for (const [spread, reach] of [
        [0.03, 0.1],
        [-0.004, 0.12],
        [-0.036, 0.085],
    ]) {
        const root = plus(palm, [0, 0, spread * 0.8]);
        drawBar(mesh, stone, root, plus(root, plus(times(along, reach), [0, 0, spread * 0.5])), [
            [0.014, 0.017],
            [0.006, 0.008],
        ]);
    }
};

/**
 * A figure cut in planes, life size and a fifth more in its frame, its feet at the origin and facing +z. `hand`
 * turns it left for right, so two of a kind side by side differ. A few hundred triangles, whatever its size.
 */
export const drawCubistFigure = (
    mesh: MeshBatcher,
    stone: MaterialKey,
    pose: CubistPose,
    options: { face: CubistFace; hand?: 1 | -1 },
): void => {
    const hand = options.hand ?? 1;
    const flip = ([x, y, z]: Vec3): Vec3 => [x * hand, y, z];
    const body = skeletonOf(pose satisfies FigurePose, drawnOut);
    const [pelvis, neck, head] = [body.pelvis, body.neck, body.head].map(flip);
    if (pose === 'kneeling' || pose === 'praying')
        for (const leg of body.legs) {
            const [hip, knee, ankle] = leg.map(flip);
            drawBar(
                mesh,
                stone,
                hip,
                knee,
                [
                    [0.11, 0.12],
                    [0.08, 0.09],
                ],
                hand,
            );
            drawBar(
                mesh,
                stone,
                knee,
                ankle,
                [
                    [0.08, 0.08],
                    [0.045, 0.05],
                ],
                hand,
            );
        }
    else {
        drawRobe(mesh, stone, pelvis, hand);
        for (const leg of body.legs) {
            const ankle = flip(leg[2]);
            const toe: Vec3 = [ankle[0] * 1.2, 0.03, ankle[2] + 0.26];
            drawBar(mesh, stone, [ankle[0], 0.05, ankle[2]], toe, [
                [0.045, 0.05],
                [0.05, 0.02],
            ]);
        }
    }
    drawChest(mesh, stone, pelvis, neck, hand);
    const crown = flip(body.crown);
    drawBar(mesh, stone, lerp3(neck, pelvis, 0.05), minus(head, times(unit(crown), 0.06)), [
        [0.06, 0.06],
        [0.046, 0.05],
    ]);
    for (const arm of body.arms) drawArm(mesh, stone, arm.map(flip), hand);
    drawHead(mesh, stone, options.face, headFrame(head, crown, hand));
};

/** The shards a cut giant stands out of a wall before: how far along, how wide, how tall and how proud each is. */
const shards: readonly (readonly [number, number, number, number])[] = [
    [-0.44, 0.24, 2.2, 0.14],
    [-0.14, 0.26, 2.75, 0.1],
    [0.2, 0.24, 2.5, 0.16],
    [0.48, 0.2, 1.75, 0.2],
];

/**
 * A figure cut in planes standing out of a wall, z out of the wall's face, before shards of the rock it was sawn
 * from, on a wedge of a step. Drawn at a scale of two or three it is a giant.
 */
export const drawCubistGiant = (
    mesh: MeshBatcher,
    stone: MaterialKey,
    pose: CubistPose,
    options: { face: CubistFace; hand?: 1 | -1 },
): void => {
    const hand = options.hand ?? 1;
    for (const [middle, half, top, proud] of shards) {
        const x = middle * hand;
        const section = (y: number, scale: number, lean: number): Vec3[] => [
            [x - half * scale, y - lean, -0.04],
            [x + half * scale, y + lean, -0.04],
            [x + half * 0.5 * scale, y + lean * 0.5, proud * scale],
            [x - half * 0.7 * scale, y - lean * 0.7, proud * 0.6 * scale],
        ];
        drawBlock(mesh, stone, [section(0, 1.05, 0), section(top * 0.6, 0.95, 0.08), section(top, 0.55, 0.16)]);
    }
    drawBlock(mesh, stone, [
        [
            [-0.66, 0, -0.04],
            [0.66, 0, -0.04],
            [0.5, 0, 0.46],
            [-0.36, 0, 0.42],
        ],
        [
            [-0.62, 0.12, -0.04],
            [0.62, 0.12, -0.04],
            [0.44, 0.1, 0.4],
            [-0.32, 0.1, 0.38],
        ],
    ]);
    mesh.withFrame({ position: [0, 0.12], turns: 0 }, () => drawCubistFigure(mesh, stone, pose, options), 0.08);
};

/**
 * A strut as those that prop the porch of the Passion front: a long bone of stone from `from` to `to`, waisted in
 * its middle and splayed at both ends, all planes.
 */
export const drawBoneStrut = (mesh: MeshBatcher, stone: MaterialKey, from: Vec3, to: Vec3, girth: number): void => {
    const joints: readonly Vec2[] = [
        [0, 1.5],
        [0.1, 0.95],
        [0.5, 0.68],
        [0.88, 0.95],
        [1, 1.7],
    ];
    const along = unit(minus(to, from));
    const side = unit(cross([0, 0, 1], along));
    const front = cross(along, side);
    drawBlock(
        mesh,
        stone,
        joints.map(([up, wide], joint) =>
            [0, 1, 2, 3, 4, 5].map((corner) => {
                // Every other joint is turned half a face, so its planes run on as long triangles.
                const angle = ((corner + (joint % 2) / 2) / 6) * Math.PI * 2;
                const out = girth * wide;
                return plus(
                    lerp3(from, to, up),
                    plus(times(side, Math.cos(angle) * out), times(front, Math.sin(angle) * out)),
                );
            }),
        ),
    );
};
