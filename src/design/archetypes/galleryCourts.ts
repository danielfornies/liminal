import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addSunkenFloor } from '../../construction/elements/platforms';
import { addAnimal, animalPoses } from '../../construction/props/animals';
import { addGalleryBench } from '../../construction/props/galleryProps';
import { addOrangeTree } from '../../construction/props/salonProps';
import { addStatue } from '../../construction/props/sculptureProps';
import { rectAround, rectOf } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { sides } from '../../types/world';
import type { Archetype } from './archetype';
import { dressFloor, dressWalls } from './galleryKit';
import { addTier } from './grandKit';
import { claimFreeSpot } from './recipes';

/**
 * A sculpture court under a glass roof on a steel lattice: the floor climbs in two broad steps to a
 * terrace in the middle, a bronze horse or a marble figure on a plinth at its heart and more round its
 * corners, orange trees in tubs and benches on the paving about it.
 */
const sculptureCourt: Archetype = {
    zone: 'gallery',
    label: 'Sculpture court',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([11, 13]));
        const ceiling = context.ceilingHeight;
        dressFloor(context, random.pick(['marbleWhite', 'hallTerrazzo', 'grandParquetPale']));
        dressWalls(context, random.pick(['galleryWhite', 'palaceWall', 'galleryOchre', 'galleryLilac']));
        addBacklitCeiling(context, rectOf(2.4, 2.4, size - 2.4, size - 2.4), ceiling, {
            glass: 'backlitPanes',
            frame: 'metalDark',
            strength: 3,
        });
        const centre: Vec2 = [size / 2, size / 2];
        const outer = rectAround(centre, 4.6);
        const inner = rectAround(centre, 2.6);
        const stepped = addTier(context, outer, 0.4, 'marbleWhite', 0.5);
        const raised = stepped && addTier(context, inner, 0.8, 'marbleWhite', 0.5);
        const lift = raised ? 0.8 : stepped ? 0.4 : 0;
        const heart = raised
            ? centre
            : stepped
              ? ([centre[0], centre[1] + 3.2] as Vec2)
              : claimFreeSpot(context, random, [1, 1]);
        if (heart && (raised || stepped || context.placement.claim(rectAround(heart, 1.2)))) {
            if (random.chance(0.55)) {
                const species = random.pick(['horse', 'horse', 'lion', 'bull', 'stag'] as const);
                addAnimal(
                    context,
                    { position: heart, turns: random.pick([0, 1, 2, 3] as const), elevation: lift },
                    {
                        species,
                        pose: random.pick(animalPoses[species]),
                        material: random.pick(['bronze', 'marbleStatuary', 'verdigris'] as const),
                        plinth: 'marbleBlack',
                        plinthHeight: 0.9,
                        scale: 1.5,
                    },
                );
            } else
                addStatue(
                    context,
                    { position: heart, turns: 0, elevation: lift },
                    {
                        pose: random.pick(['armsOpen', 'reaching', 'standing'] as const),
                        material: random.pick(['marbleStatuary', 'bronze'] as const),
                        plinth: 'marbleWhite',
                        plinthStyle: 'round',
                        plinthHeight: 1.1,
                        scale: 1.8,
                    },
                );
        }
        for (const corner of [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
        ] as const) {
            const at: Vec2 = [centre[0] + corner[0] * 3.4, centre[1] + corner[1] * 3.4];
            if (!raised || !random.chance(0.7) || !context.placement.claim(rectAround(at, 0.7))) continue;

            addStatue(
                context,
                { position: at, turns: random.pick([0, 1, 2, 3] as const), elevation: 0.4 },
                {
                    pose: random.pick(['standing', 'mourning', 'walking'] as const),
                    material: random.pick(['marbleStatuary', 'alabaster', 'bronze'] as const),
                    plinth: 'marbleWhite',
                    plinthHeight: 0.7,
                },
            );
        }
        for (let tree = 0; tree < 4; tree++) {
            const spot = claimFreeSpot(context, random, [0.8, 0.8], { clearance: 0.8, margin: 1 });
            if (spot) addOrangeTree(context, { position: spot, turns: 0 }, random.range(2.4, 3.2));
        }
        for (let seat = 0; seat < 2; seat++) {
            const spot = claimFreeSpot(context, random, [1.2, 0.4], { clearance: 0.6 });
            if (spot) addGalleryBench(context, { position: spot, turns: random.pick([0, 1, 2, 3] as const) }, 2.4);
        }
    },
};

/**
 * A hall under a glass pyramid: a floor of pale stone with a square pit sunk in the middle, stairs down
 * into it on every side, and over it all a pyramid of glass in a lattice of steel rising out of the roof.
 * A winged figure on a plinth stands at the foot of the pit.
 */
const pyramidHall: Archetype = {
    zone: 'gallery',
    label: 'Pyramid hall',
    weight: 1,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(8);
        const ceiling = context.ceilingHeight;
        const centre: Vec2 = [size / 2, size / 2];
        dressFloor(context, 'marbleWhite');
        dressWalls(context, random.pick(['galleryWhite', 'galleryGrey', 'limestone']));
        const base = rectAround(centre, 7.2);
        const apex: Vec3 = [centre[0], ceiling + 7.5, centre[1]];
        const corners: Vec3[] = [
            [base.x0, ceiling, base.z0],
            [base.x1, ceiling, base.z0],
            [base.x1, ceiling, base.z1],
            [base.x0, ceiling, base.z1],
        ];
        context.ceilingHoles.push(base);
        const lattice = 7;
        for (let face = 0; face < 4; face++) {
            const [a, b] = [corners[face], corners[(face + 1) % 4]];
            const middle: Vec3 = [
                (a[0] + b[0] + apex[0] * 2) / 4,
                (a[1] + b[1] + apex[1] * 2) / 4,
                (a[2] + b[2] + apex[2] * 2) / 4,
            ];
            const inward: Vec3 = [centre[0] - middle[0], -2, centre[1] - middle[2]];
            const length = Math.hypot(...inward);
            context.mesh.quad(
                'backlitPanes',
                [a, b, apex, apex],
                [inward[0] / length, inward[1] / length, inward[2] / length],
            );
            const lerp = (from: Vec3, to: Vec3, amount: number): Vec3 => [
                from[0] + (to[0] - from[0]) * amount,
                from[1] + (to[1] - from[1]) * amount,
                from[2] + (to[2] - from[2]) * amount,
            ];
            for (let line = 0; line <= lattice; line++) {
                const foot = lerp(a, b, line / lattice);
                context.mesh.tube('metalDark', foot, apex, 0.035, 5);
                const height = line / lattice;
                if (line < lattice)
                    context.mesh.tube('metalDark', lerp(a, apex, height), lerp(b, apex, height), 0.03, 5);
            }
        }
        context.addDaylight(rectAround(centre, 6), ceiling + 3);
        context.addDaylight(rectAround(centre, 3), ceiling + 3);
        const pit = rectAround(centre, 3);
        addSunkenFloor(context, pit, { depth: 0.9, floor: 'marbleWhite', wall: 'limestone', stairs: [...sides] });
        context.placement.reserve(rectAround(centre, 5));
        addStatue(
            context,
            { position: centre, turns: random.pick([0, 1, 2, 3] as const), elevation: -0.9 },
            {
                pose: random.pick(['armsOpen', 'reaching'] as const),
                material: random.pick(['marbleStatuary', 'bronze'] as const),
                plinth: 'marbleWhite',
                plinthStyle: 'stepped',
                plinthHeight: 1.6,
                scale: 1.7,
            },
        );
    },
};

export const galleryCourtArchetypes = { sculptureCourt, pyramidHall } satisfies Record<string, Archetype>;
