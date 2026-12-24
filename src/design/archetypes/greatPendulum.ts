import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { coldBulb, hangingCables } from './megastructureParts';

const swing = { pivot: 41, tip: 2.75, radius: 2.3, reach: 4.7, periodSeconds: 13 };
const posts = { count: 20, ring: 5.3, height: 2.1 };

/** The weight on its rod: plate riveted on plate, a brass point under it and a red lamp in its belly. */
const weight = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh } = context;
    const { tip, radius, pivot } = swing;
    mesh.lathe(
        'brass',
        [x, tip, z],
        [
            [0, 0],
            [0.16, 0.5],
            [0.5, 1],
            [0.62, 1.15],
        ],
        20,
    );
    mesh.lathe(
        'megaRivetedPlate',
        [x, tip + 1.1, z],
        [
            [0.5, 0],
            [1.5, 0.5],
            [radius, 1.5],
            [radius, 3.6],
            [1.6, 4.5],
            [0.4, 5],
            [0.34, 5.6],
        ],
        32,
    );
    for (const height of [2.6, 3.65, 4.7]) mesh.torus('megaPlate', [x, tip + height, z], radius + 0.02, 0.09);
    mesh.torus('beaconRed', [x, tip + 1.25, z], 0.78, 0.05);
    mesh.tube('megaPlate', [x, tip + 6.5, z], [x, pivot, z], 0.17, 10);
};

/** The dial it swings over: marks cut in the floor all round, a groove worn along the line it keeps, and a ring of posts. */
const dial = (context: ChunkContext, centre: Vec2, line: number, fallen: number): void => {
    const { mesh } = context;
    mesh.disc('megaPlate', centre, [6.1, 6.25], 0.01);
    mesh.disc('megaPlate', centre, [4.55, 4.62], 0.01);
    const bar = (angle: number, [from, to]: Vec2, half: number, height: number, lit: boolean) => {
        const corner = (reach: number, side: number): Vec3 => {
            const [x, z] = polar(polar(centre, angle, reach), angle + Math.PI / 2, side * half);
            return [x, height, z];
        };
        mesh.quad(
            lit ? 'stripLight' : 'inkBlack',
            [corner(from, -1), corner(from, 1), corner(to, 1), corner(to, -1)],
            [0, 1, 0],
        );
    };
    bar(line, [-swing.reach, swing.reach], 0.07, 0.012, false);
    for (let mark = 0; mark < 60; mark++)
        bar((mark / 60) * Math.PI * 2, [mark % 5 ? 5.85 : 5.6, 6.05], mark % 5 ? 0.015 : 0.035, 0.014, mark % 15 === 0);
    for (let post = 0; post < posts.count; post++) {
        const angle = line + ((post + 0.5) / posts.count) * Math.PI * 2;
        const foot = polar(centre, angle, posts.ring);
        // The last few it has come to are down, each lying the way it was struck.
        if (post < fallen) {
            const end = polar(foot, angle + 0.3, 1.5);
            mesh.tube('megaPlate', [foot[0], 0.07, foot[1]], [end[0], 0.07, end[1]], 0.06, 8, true);
            continue;
        }
        mesh.cylinder('megaPlate', foot, 0.06, [0, posts.height], { segments: 8 });
        mesh.sphere('beaconRed', [foot[0], posts.height + 0.05, foot[1]], 0.07, 8);
        context.addCircleCollider(foot, 0.1);
    }
};

/**
 * A weight as big as a house on a rod that goes up out of sight, swinging slowly from one side of a hall to the other
 * a little over your head. Somebody stood posts round it to see which way it is turning; it has begun to knock them down.
 */
const greatPendulum: Archetype = {
    zone: 'megastructure',
    label: 'The pendulum',
    weight: 1.7,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random, mesh, placement } = context;
        context.raiseCeiling(44);
        const centre: Vec2 = [size / 2, size / 2];
        const alongX = random.chance(0.5);
        placement.reserve(rectAround(centre, 5.6));
        mesh.withoutRefinement(() => {
            dial(context, centre, alongX ? 0 : Math.PI / 2, random.integer(2, 4));
            mesh.driven(
                {
                    kind: 'rock',
                    pivot: [centre[0], swing.pivot, centre[1]],
                    axis: alongX ? [0, 0, 1] : [1, 0, 0],
                    angle: Math.asin(swing.reach / (swing.pivot - swing.tip)),
                    rate: 1 / swing.periodSeconds,
                    phase: random.next(),
                },
                () => weight(context, centre),
            );
        });
        const [x, z] = centre;
        mesh.box('megaConcrete', [0, swing.pivot, z - 0.9], [size, swing.pivot + 2, z + 0.9], ['e', 'w']);
        mesh.box('megaPlate', [x - 0.7, swing.pivot - 0.5, z - 0.7], [x + 0.7, swing.pivot, z + 0.7]);
        hangingCables(context, { x0: 0.8, z0: 0.8, x1: 2.2, z1: size - 1 }, 2, 4, 44);
        coldBulb(context, [2.2, 4.4, size - 2.2], 44);
        coldBulb(context, [size - 2.2, 4.4, 2.2], 44);
        context.addLight([x, 1.7, z], {
            color: 0xff8a6a,
            candela: 26,
            behavior: { kind: 'pulse', periodSeconds: swing.periodSeconds / 2, minimum: 0.35 },
        });
        context.addSight(centre, 3, 'wondrous');
    },
};

export const greatPendulumArchetypes = { greatPendulum } satisfies Record<string, Archetype>;
