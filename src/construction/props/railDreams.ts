import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addLimb } from '../elements/nature';
import { addAnimal, animalExtent } from './animals';
import { type Curio, drawCurio } from './curios';

/**
 * What the dream has left along the rails of the ways over the clouds: clocks melted over them, hands holding on
 * from outside, birds in a row that all look the same way.
 */

/** A place on a rail: a point on it, the way out over the edge there, and how high its top is. */
export type RailSpot = { point: Vec2; outward: Vec2; top: number };

/** Draws `draw` in a frame on the rail's top, x along it and z out over the edge. */
const onRail = (context: ChunkContext, { point, outward, top }: RailSpot, draw: () => void): void =>
    context.withFrame(
        {
            position: point,
            turns: 0,
            elevation: top,
            pose: { yaw: Math.atan2(outward[0], outward[1]) },
            decay: 'whole',
        },
        draw,
    );

/** Where a cloth laid over a rail hangs, `across` metres over it from its middle: over the top, then down. */
const draped = (across: number, sag: number): Vec2 => {
    const bend = 0.07;
    const side = Math.sign(across);
    const over = Math.abs(across);
    if (over < bend) return [across, 0.03 - (over / bend) ** 2 * 0.02];
    return [side * (bend + (over - bend) * 0.12), 0.01 - (over - bend) * sag];
};

/** A clock gone soft, hung over the rail and running down the inside of it, `radius` across its face, its gilt rim sagging. */
const addMeltedClock = (context: ChunkContext, spot: RailSpot, radius: number): void =>
    onRail(context, spot, () => {
        const { mesh, random } = context;
        const slump = random.range(0.3, 0.6) * radius;
        /** A point of the clock at `angle` and `reach` out from the middle of its face, `lift` off the rail's side of it. */
        const at = (angle: number, reach: number, lift = 0): Vec3 => {
            const across = Math.sin(angle) * reach + slump;
            // What hangs lowest has run the furthest.
            const run = 1 + Math.max(0, (across - radius * 0.6) / radius) * 0.5;
            const [out, y] = draped(across, run);
            const hangs = Math.min(1, Math.abs(across) / 0.09);
            return [Math.cos(angle) * reach, y + lift * (1 - hangs), -(out + Math.sign(across) * lift * hangs)];
        };
        /** The way the cloth of it looks at an angle and reach: up over the rail, else out from its side. */
        const facing = (angle: number, reach: number): Vec3 => {
            const across = Math.sin(angle) * reach + slump;
            return Math.abs(across) < 0.06 ? [0, 1, 0] : [0, 0.12, across > 0 ? -0.99 : 0.99];
        };
        const [segments, rings] = [28, 14];
        for (let ring = 0; ring < rings; ring++)
            for (let segment = 0; segment < segments; segment++) {
                const [a, b] = [segment, segment + 1].map((index) => (index / segments) * Math.PI * 2);
                const [near, far] = [(ring / rings) * radius, ((ring + 1) / rings) * radius];
                const corners = (lift: number): [Vec3, Vec3, Vec3, Vec3] => [
                    at(a, near, lift),
                    at(a, far, lift),
                    at(b, far, lift),
                    at(b, near, lift),
                ];
                const [x, y, z] = facing((a + b) / 2, (near + far) / 2);
                mesh.quad('heavenWhite', corners(0.014), [x, y, z]);
                mesh.quad('spireGold', corners(0), [-x, -y, -z]);
            }
        for (let segment = 0; segment < segments; segment++) {
            const [a, b] = [segment, segment + 1].map((index) => (index / segments) * Math.PI * 2);
            mesh.tube('spireGold', at(a, radius, 0.007), at(b, radius, 0.007), 0.016, 5);
        }
        const face = 0.02;
        for (let hour = 0; hour < 12; hour++) {
            const angle = (hour / 12) * Math.PI * 2;
            mesh.tube('dreamInk', at(angle, radius * 0.76, face), at(angle, radius * 0.9, face), 0.007, 4);
        }
        for (const reach of [0.45, 0.68]) {
            const angle = random.range(0, Math.PI * 2);
            const points = [0, 0.33, 0.66, 1].map((t) => at(angle + t * 0.25, reach * radius * t, face + 0.004));
            points.slice(1).forEach((point, index) => {
                mesh.tube('dreamInk', points[index], point, 0.009, 4);
            });
        }
    });

/** A hand holding on to the rail from outside, its forearm hanging down into the air and ending there. */
const addGrippingHand = (context: ChunkContext, spot: RailSpot, material: MaterialKey): void =>
    onRail(context, spot, () => {
        const { random } = context;
        const turn = random.range(-0.16, 0.16);
        const hold = random.chance(0.5) ? 1 : -1;
        for (let finger = 0; finger < 4; finger++) {
            const x = (finger - 1.5) * 0.024 + turn * 0.05;
            const length = [0.9, 1, 0.96, 0.78][finger];
            addLimb(
                context,
                material,
                [
                    [x + turn * 0.1, -0.035, 0.075],
                    [x, 0.026, 0.045],
                    [x, 0.034, -0.012],
                    [x - turn * 0.05, -0.012 * length, -0.052 * length],
                    [x - turn * 0.05, -0.05 * length, -0.05 * length],
                ],
                { radii: [0.0125, 0.0085], sides: 6, rings: 7, caps: { start: true, end: true } },
            );
        }
        addLimb(
            context,
            material,
            [
                [hold * 0.035, -0.08, 0.085],
                [hold * 0.066, -0.035, 0.066],
                [hold * 0.06, -0.015, 0.032],
            ],
            { radii: [0.016, 0.011], sides: 6, rings: 5, caps: { start: true, end: true } },
        );
        addLimb(
            context,
            material,
            [
                [0, -0.015, 0.075],
                [0, -0.09, 0.09],
                [turn * 0.2, -0.17, 0.095],
                [turn * 0.6, -0.42, 0.12],
                [turn, -random.range(0.6, 0.95), 0.16],
            ],
            { radii: [0.05, 0.036], sides: 8, rings: 9, caps: { start: true, end: true } },
        );
    });

/** A small bird on the rail, looking in over the way at whoever comes, or all of a row out over the edge. */
const addRailBird = (context: ChunkContext, spot: RailSpot, facesIn: boolean, material: MaterialKey): void => {
    const pose = 'sitting';
    const { height } = animalExtent('owl', pose);
    const [x, z] = facesIn ? [-spot.outward[0], -spot.outward[1]] : spot.outward;
    addAnimal(
        context,
        {
            position: spot.point,
            turns: 0,
            elevation: spot.top + 0.02,
            pose: { yaw: Math.atan2(x, z) + context.random.range(-0.12, 0.12) },
            decay: 'whole',
        },
        { species: 'owl', pose, material, plinthHeight: 0, scale: context.random.range(0.2, 0.26) / height },
    );
};

/** An eye the size of a fist resting on the rail, its iris of `iris` turned in to the way. */
const addRailEye = (context: ChunkContext, spot: RailSpot, iris: MaterialKey): void =>
    onRail(context, spot, () => {
        const { mesh, random } = context;
        const radius = random.range(0.055, 0.095);
        const yaw = random.range(-0.35, 0.35);
        const look: Vec3 = [Math.sin(yaw) * 0.95, 0.3, -Math.cos(yaw) * 0.95];
        const reach = Math.hypot(...look);
        const out = (by: number): Vec3 => [
            (look[0] / reach) * by,
            radius + 0.02 + (look[1] / reach) * by,
            (look[2] / reach) * by,
        ];
        mesh.sphere('heavenWhite', [0, radius + 0.02, 0], radius, 16);
        mesh.ellipsoid(iris, out(radius * 0.8), [radius * 0.52, radius * 0.24, radius * 0.52], look, 0, 14);
        mesh.ellipsoid('dreamInk', out(radius * 0.92), [radius * 0.25, radius * 0.14, radius * 0.25], look, 0, 10);
    });

/** A candle burnt down on the rail, its wax run over the edge, its flame still lit. */
const addRailCandle = (context: ChunkContext, spot: RailSpot, flame: MaterialKey): void =>
    onRail(context, spot, () => {
        const { mesh, random } = context;
        const height = random.range(0.05, 0.24);
        mesh.cylinder('heavenWhite', [0, 0], 0.028, [0, height], { segments: 9 });
        for (let run = 0; run < 3; run++) {
            const side = random.chance(0.5) ? 1 : -1;
            const x = random.range(-0.03, 0.03);
            mesh.taperedTube(
                'heavenWhite',
                [x, 0.015, side * 0.035],
                [x, -random.range(0.06, 0.2), side * 0.045],
                [0.012, 0.005],
                5,
            );
        }
        mesh.flame({ material: flame, animation: { kind: 'fire' } }, [0, height, 0], 0.07, 56);
    });

/** Small things set along a rail as if on a shelf, by whoever has not come back for them. */
const keepsakes = [
    'hourglass',
    'teapot',
    'metronome',
    'snowGlobe',
    'fishBowl',
    'matryoshka',
    'wineGlass',
    'shoes',
] as const satisfies readonly Curio[];

const addRailKeepsake = (context: ChunkContext, spot: RailSpot, curio: Curio): void =>
    onRail(context, spot, () => {
        // Too broad for the rail, each stands on a little gilt tray.
        context.mesh.cylinder('spireGold', [0, 0], 0.15, [0, 0.012], { segments: 18 });
        context.mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { yaw: context.random.range(-0.5, 0.5) } },
            () => drawCurio(context.mesh, curio, context.random),
            0.012,
        );
    });

/** The ways a rail may be dreamt, and how far apart, in metres, what stands along it is. */
export const railDreams = {
    clocks: { spacing: 2.6, share: 0.75 },
    hands: { spacing: 0.5, share: 0.55 },
    birds: { spacing: 0.3, share: 0.72 },
    eyes: { spacing: 0.42, share: 0.6 },
    candles: { spacing: 0.36, share: 0.7 },
    keepsakes: { spacing: 0.9, share: 0.7 },
} as const satisfies Record<string, { spacing: number; share: number }>;

export type RailDream = keyof typeof railDreams;

/** Lays `dream` along the `spots` of a rail, in the pale stone of heaven, or the black of hell where `fallen`. */
export const addRailDream = (
    context: ChunkContext,
    dream: RailDream,
    spots: readonly RailSpot[],
    fallen: boolean,
): void => {
    const { random } = context;
    const facesIn = random.chance(0.7);
    const keepsake = random.pick(keepsakes);
    for (const spot of spots) {
        if (!random.chance(railDreams[dream].share)) continue;
        switch (dream) {
            case 'clocks':
                addMeltedClock(context, spot, random.range(0.26, 0.42));
                break;
            case 'hands':
                addGrippingHand(context, spot, fallen ? 'dreamInk' : 'heavenWhite');
                break;
            case 'birds':
                addRailBird(context, spot, facesIn, fallen ? 'dreamInk' : 'heavenWhite');
                break;
            case 'eyes':
                addRailEye(context, spot, fallen ? 'bloodGlow' : 'dreamIris');
                break;
            case 'candles':
                addRailCandle(context, spot, fallen ? 'bloodFlame' : 'heavenFlame');
                break;
            case 'keepsakes':
                addRailKeepsake(context, spot, keepsake);
                break;
        }
    }
};
