/**
 * The older rides of the fair under the roof: a carousel with a glass dome of its own over it, a penny arcade, and dodgems laid down in
 * a ballroom.
 */

import type { ChunkContext } from '../../construction/ChunkContext';
import { addGlazedRoof } from '../../construction/elements/glasshouse';
import { addCarousel, addFestoon, fairStripes } from '../../construction/props/fairProps';
import { addParkBench } from '../../construction/props/outdoorProps';
import { addBench } from '../../construction/props/spaProps';
import { polar } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { sides } from '../../types/world';
import type { Archetype } from './archetype';
import { dodgems, type FairStyle, fairPaint, festoonPole, lightsOf, stringFestoons } from './fair';
import { slideSteps } from './fairSteps';
import { footprintOf, palmInTub, turnsToward } from './recipes';

/** The old part of the fair: its bulbs mostly still warm, its paint kept from the weather. */
const ballroomFair: FairStyle = {
    zone: 'fairHall',
    lit: 0.7,
    glow: () => 'bulbs',
    stripes: fairStripes,
    deck: 'floorboards',
    rusted: false,
    roofed: true,
};

/** A bench on a free spot turned to face `hub`. */
const benchFacing = (context: ChunkContext, position: Vec2, hub: Vec2): void => {
    const placement: PropPlacement = { position, turns: turnsToward([hub[0] - position[0], hub[1] - position[1]]) };
    if (!context.placement.claim(footprintOf(placement, [1.9, 0.7]))) return;

    if (context.random.chance(0.6)) addParkBench(context, placement, 1.7);
    else addBench(context, placement, 1.7);
};

/** A carousel under glass, iron ribs rising to a lantern over it and palms in tubs round the edges. */
const domeCarousel: Archetype = {
    zone: 'fairHall',
    label: 'Carousel under glass',
    weight: 1.1,
    takesStairs: false,
    build: (context) => {
        addGlazedRoof(context, { paint: 'fairGreen', light: { color: 0xffe2c0, candela: 30 } });
        const { size, random, mesh, ceilingHeight } = context;
        const centre: Vec2 = [size / 2, size / 2];
        const radius = random.range(3.5, 4);
        context.placement.reserve(rectAround(centre, radius + 0.9));
        addCarousel(context, centre, radius, {
            stripe: fairPaint(context, fairStripes),
            lights: lightsOf(context, ballroomFair),
        });
        // The dome's ribs, from eight iron columns up to the lantern.
        const lantern: Vec3 = [centre[0], ceilingHeight + 3.4, centre[1]];
        for (let rib = 0; rib < 8; rib++) {
            const angle = ((rib + 0.5) / 8) * Math.PI * 2;
            const foot = polar(centre, angle, 6);
            context.placement.claim(rectAround(foot, 0.25));
            context.addCircleCollider(foot, 0.14);
            mesh.tube('fairGreen', [foot[0], 0, foot[1]], [foot[0], 5.6, foot[1]], 0.11, 6);
            let previous: Vec3 = [foot[0], 5.6, foot[1]];
            for (let step = 1; step <= 6; step++) {
                const t = step / 6;
                const reach = 6 * Math.cos((t * Math.PI) / 2);
                const next: Vec3 = [
                    centre[0] + Math.cos(angle) * reach,
                    lerp(5.6, lantern[1], Math.sin((t * Math.PI) / 2)),
                    centre[1] + Math.sin(angle) * reach,
                ];
                mesh.tube('fairGreen', previous, next, 0.07, 4);
                previous = next;
            }
            addFestoon(
                context,
                [foot[0], 4.6, foot[1]],
                [centre[0], 3.9, centre[1]],
                0.6,
                lightsOf(context, ballroomFair),
            );
        }
        mesh.sphere('gold', lantern, 0.35, 8);
        for (const z of [2, size - 2]) for (const x of [2, size - 2]) palmInTub(context, [x, z]);
        for (const [px, pz] of [
            [size / 2, 1.6],
            [size / 2, size - 1.6],
            [1.6, size / 2],
        ])
            if (random.chance(0.6)) benchFacing(context, [px + random.range(-1.5, 1.5), pz], centre);
    },
};

/** An old penny cabinet on its stand, a lit marquee over the glass and a little scene behind it, faced +z. */
const addPennyCabinet = (
    context: ChunkContext,
    placement: PropPlacement,
    paint: 'fairRed' | 'fairTeal' | 'fairBlue' | 'fairPlum',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const lit = random.chance(0.6);
        mesh.box('oakBeam', [-0.3, 0, -0.25], [0.3, 0.85, 0.25], ['bottom']);
        mesh.box(paint, [-0.38, 0.85, -0.3], [0.38, 1.75, 0.22]);
        mesh.box(lit ? 'litWindow' : 'darkWindow', [-0.28, 1.02, 0.22], [0.28, 1.6, 0.235]);
        for (const x of [-0.32, 0.32]) mesh.box('brass', [x - 0.04, 0.95, 0.22], [x + 0.04, 1.68, 0.26]);
        mesh.box('brass', [-0.36, 1.6, 0.22], [0.36, 1.68, 0.26]);
        mesh.extrudeSide(
            'fairCream',
            [
                [-0.3, 1.75],
                [0.24, 1.75],
                [0.14, 2.05],
                [-0.2, 2.05],
            ],
            [-0.34, 0.34],
        );
        mesh.sphere(lit ? 'globe' : 'deadBulb', [0, 2.12, 0], 0.07, 6);
        mesh.sphere('fairBone', [random.range(-0.15, 0.15), 1.18, 0.24], 0.06, 5);
        mesh.box('gold', [-0.05, 0.9, 0.25], [0.05, 0.97, 0.28]);
        mesh.tube('chrome', [0.38, 1.3, 0], [0.5, 1.45, 0.05], 0.015, 4);
        mesh.sphere('clownRed', [0.5, 1.45, 0.05], 0.04, 5);
        context.addBoxCollider({ x0: -0.38, z0: -0.3, x1: 0.38, z1: 0.26 });
    });

/** The orchestrion at the end of the arcade: a carved organ front with its pipes, which still plays. */
const addOrchestrion = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        context.addEmitter('carousel', [0, 1.6, 0.3]);
        mesh.box('oakBeam', [-1.6, 0, -0.45], [1.6, 1.1, 0.35], ['bottom']);
        mesh.box('fairCream', [-1.7, 1.1, -0.45], [1.7, 1.25, 0.4]);
        for (let pipe = -7; pipe <= 7; pipe++) {
            const tall = 2.9 - Math.abs(pipe) * 0.1 + (Math.abs(pipe) % 3) * 0.12;
            mesh.cylinder('brass', [pipe * 0.19, 0], 0.075, [1.25, tall], { segments: 7 });
        }
        for (const x of [-1.6, 1.6]) mesh.box('fairRed', [x - 0.12, 1.25, -0.3], [x + 0.12, 3.1, 0.3]);
        mesh.box('gold', [-1.75, 3.1, -0.35], [1.75, 3.25, 0.35]);
        mesh.ellipsoid('fairCream', [0, 3.5, 0], [0.9, 0.35, 0.1], [0, 1, 0], 0, 10);
        context.addBoxCollider({ x0: -1.75, z0: -0.45, x1: 1.75, z1: 0.4 });
    });

/**
 * The penny arcade: aisles of old cabinets that turn back on one another, cranks and little scenes under
 * glass, and at the far end of the last the orchestrion.
 */
const pennyArcade: Archetype = {
    zone: 'fairHall',
    label: 'Penny arcade',
    weight: 1.3,
    build: (context) => {
        const { random } = context;
        const paints = ['fairRed', 'fairTeal', 'fairBlue', 'fairPlum'] as const;
        const flip = random.chance(0.5);
        for (const [row, z] of [4.2, 8, 11.8].entries()) {
            const paint = random.pick(paints);
            // Each row leaves its gap at the other end from the last.
            const left = (row % 2 === 0) === flip;
            for (let x = left ? 2 : 5.6; x < (left ? 10.6 : 14.4); x += 0.9)
                for (const [turns, offset] of [
                    [0, 0.3],
                    [2, -0.3],
                ] as const) {
                    const placement: PropPlacement = { position: [x, z + offset], turns };
                    if (context.placement.claim(footprintOf(placement, [0.82, 0.6])))
                        addPennyCabinet(context, placement, paint);
                }
        }
        // Lit down each aisle from the cabinets either side of it.
        for (const z of [2.3, 6.1, 9.9, 13.5])
            for (const x of [4.4, 11.6])
                context.addLight([x, 2.4, z], { color: 0xffc88c, candela: 9, behavior: steadyLight });
        const organ: PropPlacement = { position: [flip ? 12 : 4, 14.6], turns: 2 };
        if (context.placement.claim(footprintOf(organ, [3.6, 0.9]))) addOrchestrion(context, organ);
        const poles: (Vec3 | undefined)[] = [];
        for (const [x, z] of [
            [1.4, 2],
            [14.6, 6],
            [1.4, 10],
            [14.6, 14],
        ])
            poles.push(festoonPole(context, [x, z], 3.2, paints[0]));
        stringFestoons(context, ballroomFair, poles);
    },
};

/** Dodgems laid down in an old ballroom: chandeliers still hung over them and a stage curtained at one end. */
const ballroomDodgems: Archetype = {
    ...dodgems(ballroomFair),
    label: 'Dodgems in the ballroom',
    weight: 1,
    takesStairs: false,
    build: (context) => {
        dodgems(ballroomFair).build(context);
        const { size, random, mesh, ceilingHeight } = context;
        for (const [x, z] of [
            [4, 4],
            [12, 4],
            [4, 12],
            [12, 12],
        ]) {
            const drop = ceilingHeight - 3.4;
            mesh.tube('brass', [x, ceilingHeight + 1.2, z], [x, drop + 0.5, z], 0.015, 3);
            mesh.torus('brass', [x, drop, z], 0.7, 0.035, { axis: 'y' });
            mesh.torus('brass', [x, drop + 0.4, z], 0.35, 0.03, { axis: 'y' });
            for (let drip = 0; drip < 10; drip++) {
                const angle = (drip / 10) * Math.PI * 2;
                const at: Vec3 = [x + Math.cos(angle) * 0.7, drop, z + Math.sin(angle) * 0.7];
                mesh.sphere(random.chance(0.85) ? 'globe' : 'deadBulb', [at[0], at[1] + 0.12, at[2]], 0.05, 5);
                mesh.tube('chrome', at, [at[0], at[1] - random.range(0.15, 0.4), at[2]], 0.008, 3);
            }
            context.addLight([x, drop - 0.2, z], { color: 0xffdcae, candela: 10, behavior: steadyLight });
        }
        // The stage's velvet, swagged along whichever side is closed.
        const closed = sides.find((side) => context.edgeKind(side) === 'wall');
        if (!closed) return;

        for (let along = 0.6; along < size - 0.6; along += 0.7) {
            const deep = 0.3 + (Math.round(along / 0.7) % 2) * 0.14;
            const [x, z] =
                closed === 'n'
                    ? [along, deep]
                    : closed === 's'
                      ? [along, size - deep]
                      : closed === 'w'
                        ? [deep, along]
                        : [size - deep, along];
            mesh.cylinder('velvet', [x, z], 0.34, [1.2 + (Math.abs(along - size / 2) < 2.5 ? 2 : 0), 5.6], {
                segments: 7,
            });
        }
    },
};

export const hallRideArchetypes = { domeCarousel, pennyArcade, ballroomDodgems, slideSteps } satisfies Record<
    string,
    Archetype
>;
