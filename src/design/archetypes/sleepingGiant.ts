import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import { addRoundPool } from '../../construction/elements/pool';
import { addSkylight } from '../../construction/elements/structure';
import { scanBounds } from '../../construction/sculpt/scans';
import { roundCone, type Solid, smoothUnion } from '../../construction/sculpt/sdf';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { darkFinish, glowFromBelow } from './nightRecipes';
import { alongHeading, axisFrame, preferredAxis } from './recipes';

/**
 * The pool the giant lies in, how long the face is, chin to brow, how far its nose stands out of the water, and how far
 * from the middle of the pool the face and the knees lie.
 */
const bath = { radius: 5, depth: 2.4, face: 3.9, shows: 1.15, back: 2.6, knees: 2.9 } as const;

/** Where the four fingers leave the water, side by side, and how long each is against the longest. */
const fingerRoots = [-0.72, -0.24, 0.24, 0.68];
const fingerLengths = [0.86, 1, 0.94, 0.72];

/** Four fingers over the edge of the bath, knuckles up, reaching out along +z from the water, as one solid. */
const fingersSolid = (): Solid =>
    smoothUnion(
        0.03,
        ...fingerRoots.flatMap((x, finger): Solid[] => {
            const long = fingerLengths[finger];
            const splay = x * 0.22;
            const joints: Vec3[] = [
                [x * 0.94, -0.75, -0.7],
                [x, 0.24, -0.46],
                [x + splay * 0.5, 0.36, 0.3 * long],
                [x + splay, 0.1, 0.95 * long],
            ];
            return [0, 1, 2].map((part) =>
                roundCone(joints[part], joints[part + 1], 0.2 - part * 0.018, 0.182 - part * 0.022),
            );
        }),
    );

/** Where each knee breaks the water, across from the middle, and how high: one drawn up further than the other. */
const kneeRoots: readonly Vec2[] = [
    [-0.98, 0.62],
    [0.86, 0.2],
];

/** Two bony knees drawn up out of the water, the legs going down from them either way, along +z from the face. */
const kneesSolid = (): Solid =>
    smoothUnion(
        0.1,
        ...kneeRoots.flatMap(([x, y]): Solid[] => [
            roundCone([x * 0.72, -1.7, bath.knees - 2], [x, y, bath.knees - 0.08], 0.62, 0.34),
            roundCone([x, y, bath.knees + 0.06], [x * 0.94, -2.1, bath.knees + 0.8], 0.31, 0.27),
            // The kneecap, standing off the bone.
            roundCone([x, y + 0.14, bath.knees + 0.14], [x, y - 0.1, bath.knees + 0.26], 0.2, 0.17),
        ]),
    );

/** The face, on its back in the water with its eyes shut, wet to the ears, and what is left of a hand on the edge beside it. */
const giant = (context: ChunkContext, centre: Vec2, heading: number): void => {
    const { mesh } = context;
    const [low, high] = scanBounds('goethe');
    const scale = bath.face / (high[1] - low[1]);
    const middle = (low[1] + high[1]) / 2;
    // Turned onto its back, its brow away from whoever comes in along `heading`.
    const yaw = Math.PI / 2 - heading;
    mesh.withFrame({ position: centre, turns: 0, pose: { yaw } }, () => {
        mesh.withFrame(
            { position: [0, middle * scale - bath.back], turns: 0, pose: { pitch: -Math.PI / 2, scale } },
            () => mesh.scan('marbleWhite', 'goethe'),
            bath.shows - high[2] * scale,
        );
        // The back of the head, under the water where the mask has none.
        mesh.ellipsoid('marbleWhite', [0, -1.12, -bath.back], [1.22, 0.95, 1.72], [0, 1, 0], 0, 24);
        mesh.sculpture('marbleWhite', 'giant:knees', 0.09, kneesSolid);
    });
    for (const [along, radius] of [
        [-1.1, 1.05],
        [0, 1.25],
        [1.1, 0.95],
    ])
        context.addCircleCollider(polar(centre, heading, along - bath.back), radius);
    for (const [across] of kneeRoots)
        context.addCircleCollider(polar(polar(centre, heading, bath.knees), heading - Math.PI / 2, across), 0.5);
    const out = heading + 1.95;
    const edge = polar(centre, out, bath.radius + 0.18);
    context.withFrame({ position: edge, turns: 0, pose: { yaw: Math.PI / 2 - out }, decay: 'whole' }, () => {
        mesh.sculpture('marbleWhite', 'giant:fingers', 0.06, fingersSolid);
        for (const [finger, x] of fingerRoots.entries())
            mesh.ellipsoid(
                'alabaster',
                [x * 1.2, 0.235, 0.9 * fingerLengths[finger]],
                [0.085, 0.03, 0.13],
                [0, 1, 0.4],
                0,
                10,
            );
        context.addBoxCollider({ x0: -1, z0: -0.2, x1: 1, z1: 1.1 }, { top: 0.5 });
    });
};

/**
 * A round bath of black water with somebody in it. All that shows is a face as long as a car, its eyes shut, two
 * knees, and four fingers over the edge. The light in the water comes and goes at the pace of breath.
 */
const sleepingGiant: Archetype = {
    zone: 'nightPools',
    label: 'The sleeper in the bath',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, placement, random } = context;
        const centre: Vec2 = [size / 2, size / 2];
        const heading = alongHeading(axisFrame(preferredAxis(context))) + (random.chance(0.5) ? Math.PI : 0);
        addRoundPool(context, centre, bath.radius, { depth: bath.depth, steps: 5, finish: darkFinish });
        placement.claim(rectAround(polar(centre, heading + 1.95, bath.radius + 0.8), 0.9));
        context.mesh.withoutRefinement(() => giant(context, centre, heading));
        addSkylight(context, rectAround(centre, 1.5), { mullionSpacing: 1, beam: 'moonShaft' });
        glowFromBelow(context, rectAround(centre, 3), 1);
        context.addSight(centre, 3, 'dreadful');
    },
};

export const sleepingGiantArchetypes = { sleepingGiant } satisfies Record<string, Archetype>;
