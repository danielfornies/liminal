import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitCeiling, addBacklitPanel, letDaylightIn } from '../../construction/elements/backlit';
import { addPendant } from '../../construction/elements/lighting';
import { addPathWall } from '../../construction/elements/organic';
import { addPool } from '../../construction/elements/pool';
import { addFlight } from '../../construction/elements/stairs';
import { addDoorToNowhere } from '../../construction/elements/surreal';
import { addArmchair, addChandelier, addFlushLight } from '../../construction/props/grandProps';
import {
    addDiningTable,
    addFloorLamp,
    addGrandfatherClock,
    addSofa,
    addWardrobe,
} from '../../construction/props/homeProps';
import { addDesk, addOfficeChair } from '../../construction/props/officeProps';
import { addLounger } from '../../construction/props/spaProps';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { sides } from '../../types/world';
import type { Archetype } from './archetype';
import { axisFrame, axisFrameTowards, gridCenters, preferredAxis, twinsIn } from './recipes';

/**
 * A room of nothing but doors: the same empty frame in ranks from wall to wall, so that looking through one is looking
 * through them all. One of them, somewhere in the middle, opens on a sky.
 */
const doorRoom: Archetype = {
    zone: 'hotel',
    label: 'Room of doors',
    weight: 0.7,
    takesStairs: false,
    build: (context) => {
        const { size, random } = context;
        context.standAlone();
        context.raiseCeiling(4.8);
        const frame = axisFrame(preferredAxis(context));
        const pitch = 2.5;
        const ranks = [-2, -1, 0, 1, 2];
        const open: Vec2 = [random.integer(-1, 1), random.integer(-1, 1)];
        const alike = twinsIn(context, 0.6);
        for (const rank of ranks)
            for (const file of ranks) {
                const [along, across] = [size / 2 + rank * pitch, size / 2 + file * pitch];
                if (!context.placement.claim(frame.rect([along - 0.15, along + 0.15], [across - 0.6, across + 0.6])))
                    continue;

                alike(() =>
                    addDoorToNowhere(
                        context,
                        { position: frame.point(along, across), turns: frame.facingAlong(1), decay: 'whole' },
                        {
                            fill: rank === open[0] && file === open[1] ? 'sky' : 'empty',
                            height: 2.2,
                            width: 1,
                            leaf: false,
                        },
                    ),
                );
            }
        for (const at of [2.6, size - 2.6]) addFlushLight(context, [at, at], 6);
    },
};

/** How high the flights of a stair forest rise, file by file across the room. */
const forestRises = [1.6, 2.5, 3.4, 4.3];

/**
 * Four flights side by side, each higher than the last, all climbing the same way to nothing. Over each hangs its
 * reflection, the same flight upside down from the ceiling, so the tallest all but touches itself.
 */
const stairForest: Archetype = {
    zone: 'brutalist',
    label: 'Stair forest',
    weight: 0.7,
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh } = context;
        context.standAlone();
        context.raiseCeiling(2 * Math.max(...forestRises) + 2.3);
        const ceiling = context.ceilingHeight;
        const frame = axisFrameTowards(random.pick(sides));
        const [originX, originZ] = frame.point(0, 0);
        const [aheadX, aheadZ] = frame.point(1, 0);
        const heading = Math.atan2(aheadZ - originZ, aheadX - originX);
        const treads = random.pick(['concrete', 'boardConcrete', 'polishedConcrete'] as const);
        const [width, tread] = [1.2, 0.3];
        for (const [file, rise] of random.chance(0.5) ? forestRises.entries() : [...forestRises].reverse().entries()) {
            const across = 3.2 + file * 3.2;
            const steps = Math.round(rise / 0.18);
            const from = (size - steps * tread) / 2;
            const footprint = frame.rect([from, from + steps * tread], [across - width / 2, across + width / 2]);
            if (!context.placement.claim(footprint, { ignoreCorners: true })) continue;

            addFlight(context, {
                start: frame.point(from, across),
                heading,
                width,
                from: 0,
                to: rise,
                steps,
                material: treads,
                sideMaterial: 'boardConcrete',
                support: { kind: 'solid', base: 0 },
                left: false,
                right: false,
            });
            for (let step = 0; step < steps; step++) {
                const { x0, z0, x1, z1 } = frame.rect(
                    [from + step * tread, from + (step + 1) * tread],
                    [across - width / 2, across + width / 2],
                );
                mesh.box(treads, [x0, ceiling - ((step + 1) * rise) / steps, z0], [x1, ceiling, z1], ['top']);
            }
        }
        // The light falls between the hanging flights, so that they stand dark against it.
        for (const across of [4.8, size / 2, size - 4.8])
            addBacklitCeiling(context, frame.rect([2, size - 2], [across - 0.35, across + 0.35]), ceiling, {
                glass: 'backlitMilk',
                frame: 'concrete',
                strength: 3.2,
            });
    },
};

/** An office that has begun to slide: every desk, chair and cabinet leaning the same way, papers heaped in a corner. */
const listingOffice: Archetype = {
    zone: 'office',
    label: 'Listing office',
    weight: 0.7,
    build: (context) => {
        context.standAlone();
        const { size, random } = context;
        const lean = random.range(0.28, 0.5) * (random.chance(0.5) ? 1 : -1);
        const alike = twinsIn(context);
        for (const x of gridCenters(size - 2, 2.8))
            for (const z of gridCenters(size - 2, 2.8)) {
                const at: Vec2 = [x + 1, z + 1];
                if (!context.placement.claim(rectAround(at, 0.95, 1.2))) continue;

                alike(() => addDesk(context, { position: at, turns: 0, pose: { roll: lean } }, 1.5));
                alike(() =>
                    addOfficeChair(
                        context,
                        { position: [at[0], at[1] + 0.8], turns: 2, pose: { roll: -lean } },
                        'wooden',
                    ),
                );
            }
        letDaylightIn(context, random, { walls: 1, layout: 'ribbon', glass: 'backlitPanes', frame: 'metalPaint' });
    },
};

/**
 * A shore laid on the floor of a hall: sand, a pool for a sea, a ceiling lit like a fair day, and one row of loungers
 * along the water, each under a parasol of the same cloth.
 */
const indoorBeach: Archetype = {
    zone: 'spa',
    label: 'Indoor beach',
    takesStairs: false,
    weight: 0.7,
    build: (context) => {
        const { size, random, mesh, ceilingHeight } = context;
        context.standAlone();
        const cloth = random.pick(['velvet', 'fabric', 'fairCream'] as const);
        mesh.level('sand', rectOf(0, 0, size, size), 0.012);
        const frame = axisFrame(preferredAxis(context));
        const sea = frame.rect([3.4, size - 3.4], [size / 2 + 1.4, size / 2 + 4.6]);
        addPool(context, sea, {
            depth: random.range(1, 1.4),
            stepsFrom: frame.acrossSides[0],
            underwaterLights: false,
        });
        addBacklitCeiling(context, rectOf(1.6, 1.6, size - 1.6, size - 1.6), ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'metalPaint',
            strength: 1.5,
        });
        const alike = twinsIn(context);
        const strand = size / 2 - 0.6;
        for (let along = 2.6; along < size - 1.8; along += 2.1) {
            if (!context.placement.claim(frame.rect([along - 0.4, along + 1.2], [strand - 1.1, strand + 1.1])))
                continue;

            alike(() =>
                addLounger(context, {
                    position: frame.point(along, strand),
                    turns: frame.facingAcross(1),
                    decay: 'whole',
                }),
            );
            // A parasol is only a pole and a cone of cloth, but it throws no shade here.
            const pole = frame.point(along + 0.85, strand - 0.7);
            mesh.tube('metalPaint', [pole[0], 0, pole[1]], [pole[0], 2.3, pole[1]], 0.025, 6);
            mesh.cylinder(cloth, pole, 0.95, [2.05, 2.35], { segments: 12, topRadius: 0.03 });
            context.addCircleCollider(pole, 0.1);
        }
    },
};

/** Where furniture is buried: the same wardrobe over and over in ranks, each a headstone with its mound of earth before it. */
const furnitureGraveyard: Archetype = {
    zone: 'furnitureStore',
    label: 'Furniture graveyard',
    weight: 0.8,
    takesStairs: false,
    build: (context) => {
        const { random, mesh } = context;
        context.standAlone();
        const frame = axisFrame(preferredAxis(context));
        const alike = twinsIn(context);
        for (const along of [3.4, 7.2, 11])
            for (const across of [2.6, 5.3, 8, 10.7, 13.4]) {
                const plot = frame.rect([along - 0.4, along + 2.3], [across - 0.7, across + 0.7]);
                if (!context.placement.claim(plot, { ignoreCorners: true })) continue;

                // Old headstones lean, each its own way.
                const pose = { pitch: random.range(-0.05, 0.09), roll: random.range(-0.05, 0.05) };
                const turns = frame.facingAlong(1);
                alike(() =>
                    addWardrobe(context, { position: frame.point(along, across), turns, pose, decay: 'whole' }),
                );
                const [x, z] = frame.point(along + 1.3, across);
                mesh.ellipsoid('plotSoil', [x, 0, z], frame.axis === 'x' ? [0.95, 0.2, 0.5] : [0.5, 0.2, 0.95]);
            }
        letDaylightIn(context, random, { walls: 1, layout: 'squares', glass: 'backlitPaper' });
        // Lamps over two of the lanes, hung low like lamps over a path.
        for (const along of [6.4, 13.6])
            for (const across of [4, 12]) addPendant(context, frame.point(along, across), 3);
    },
};

/** A pocket in a hall whose walls close to a point: a way in six metres deep and two wide at the mouth, a hand wide at the end. */
const narrowing: Archetype = {
    zone: 'hotel',
    label: 'Narrowing corridor',
    takesStairs: false,
    weight: 0.7,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        context.standAlone();
        const frame = axisFrame(preferredAxis(context));
        const across = random.range(4, size - 4);
        const mouth = 1.4;
        const deep = size / 2 - 1;
        const wall = {
            height: Math.min(ceilingHeight, 3.2),
            thickness: 0.18,
            material: 'wallpaper',
            wainscot: { material: 'woodPanel', height: 0.9 },
        } as const;
        const [a0, a1] = [frame.point(size / 2 - 0.5, across - mouth), frame.point(size / 2 + deep, across - 0.08)];
        const [b0, b1] = [frame.point(size / 2 - 0.5, across + mouth), frame.point(size / 2 + deep, across + 0.08)];
        addPathWall(context, [a0, a1], wall);
        addPathWall(context, [b0, b1], wall);
        addPathWall(context, [a1, b1], wall);
        context.placement.reserve(
            expandRect(frame.rect([size / 2 - 0.5, size / 2 + deep], [across - mouth, across + mouth]), 0.3),
        );
        const end = frame.point(size / 2 + deep - 0.4, across);
        context.mesh.level(
            'hotelCarpet',
            frame.rect([size / 2 - 0.5, size / 2 + deep], [across - mouth, across + mouth]),
            0.012,
        );
        context.addLight([end[0], 1.2, end[1]], { color: 0xffe2b0, candela: 3, behavior: steadyLight });
        addBacklitPanel(
            context,
            frame.point(size / 2 + deep - 0.05, across + 0.07),
            frame.point(size / 2 + deep - 0.05, across - 0.07),
            [0.1, 2.9],
            { glass: 'backlitMilk', strength: 0.6 },
        );
        letDaylightIn(context, random, { walls: 1, layout: 'tall', glass: 'backlitPanesWarm', frame: 'doorFrame' });
    },
};

/**
 * Floor overhead: the ceiling is carpeted and a dinner is laid on it, a long table with every chair drawn up, hanging
 * head down. The slab underfoot is bare, and out of the middle of it grows the chandelier.
 */
const floorOverhead: Archetype = {
    zone: 'hotel',
    label: 'Floor overhead',
    weight: 0.7,
    takesStairs: false,
    build: (context) => {
        const { size, random, mesh } = context;
        const middle = size / 2;
        context.standAlone();
        context.raiseCeiling(4.6);
        const { ceilingHeight } = context;
        mesh.level(
            random.pick(['hotelCarpet', 'carpet'] as const),
            rectOf(0, 0, size, size),
            ceilingHeight - 0.01,
            'down',
        );
        mesh.level('concrete', rectOf(0, 0, size, size), 0.012);
        const overturned = {
            position: [middle, middle] as Vec2,
            turns: preferredAxis(context) === 'x' ? 0 : 1,
            elevation: ceilingHeight,
            pose: { roll: Math.PI },
            decay: 'whole',
        } as const;
        context.withFrame(overturned, () => {
            mesh.withoutRefinement(
                () => addDiningTable(context, { position: [0, 0], turns: 0 }, { seats: 14, material: 'woodPanel' }),
                0.7,
            );
            addChandelier(context, [0, 0], ceilingHeight - 1.9, 1.1, ceilingHeight);
        });
        context.placement.reserve(rectAround([middle, middle], 1.2));
        context.addCircleCollider([middle, middle], 0.9, { top: 2 });
        letDaylightIn(context, random, { walls: 1, layout: 'wall', glass: 'backlitMilk' });
    },
};

/** The sofa of a salon, whatever its room, in velvet. */
const addVelvetSofa = (context: ChunkContext, placement: PropPlacement): void => addSofa(context, placement, 'velvet');

/**
 * A salon laid out twice: sofa, armchairs, lamp and clock on this side of a tall gilt frame, and on the other side the
 * same again the other way about, as if the frame held a looking-glass. It holds nothing, and you can step through.
 */
const doubledSalon: Archetype = {
    zone: 'palace',
    label: 'Doubled salon',
    weight: 0.7,
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh } = context;
        context.standAlone();
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        context.withFrame({ position: [middle, middle], turns: frame.facingAlong(1), decay: 'whole' }, () => {
            for (const x of [-1.6, 1.6]) {
                mesh.roundedBox('gold', [x - 0.16, 0, -0.14], [x + 0.16, 3.3, 0.14], 0.05, 1);
                context.addBoxCollider(rectOf(x - 0.16, -0.14, x + 0.16, 0.14));
            }
            mesh.roundedBox('gold', [-1.76, 3.1, -0.14], [1.76, 3.42, 0.14], 0.05, 1);
            mesh.roundedBox('gold', [-1.44, 0, -0.1], [1.44, 0.05, 0.1], 0.02, 1);
        });
        const salon = [
            { along: 4.3, across: 0, half: [0.6, 1.2], facing: 'glass', draw: addVelvetSofa },
            { along: 2.6, across: 2.9, half: [0.55, 0.55], facing: 'middle', draw: addArmchair },
            { along: 2.6, across: -2.9, half: [0.55, 0.55], facing: 'middle', draw: addArmchair },
            { along: 4.5, across: 1.9, half: [0.3, 0.3], facing: 'glass', draw: addFloorLamp },
            { along: 4.5, across: -1.9, half: [0.3, 0.3], facing: 'glass', draw: addGrandfatherClock },
        ] as const;
        const twin = twinsIn(context);
        for (const { along, across, half, facing, draw } of salon)
            for (const side of [-1, 1] as const) {
                const at: Vec2 = [middle + side * along, middle + across];
                const plot = frame.rect([at[0] - half[0], at[0] + half[0]], [at[1] - half[1], at[1] + half[1]]);
                if (!context.placement.claim(plot, { ignoreCorners: true })) continue;

                const turns =
                    facing === 'glass' ? frame.facingAlong(side < 0 ? 1 : -1) : frame.facingAcross(across < 0 ? 1 : -1);
                twin(() => draw(context, { position: frame.point(...at), turns, decay: 'whole' }));
            }
        letDaylightIn(context, random, { walls: 2, layout: 'tall', glass: 'backlitLeaded', frame: 'gold' });
    },
};

export const surrealDreams = {
    doorRoom,
    stairForest,
    listingOffice,
    indoorBeach,
    furnitureGraveyard,
    narrowing,
    floorOverhead,
    doubledSalon,
} satisfies Record<string, Archetype>;
