import type { ChunkContext } from '../../construction/ChunkContext';
import { discKeepout, trailKeepouts } from '../../construction/elements/rock';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { cutSlot, openCourt, sunInto } from './canyon';
import { pointsOf } from './recipes';

/** The carriage in its own frame, along x: half its length and width, and its height from floor to roof. */
const carriage = { half: 9.4, wide: 1.45, tall: 2.7 };

/** Its shell: a long body in two paints, windows down both sides lit but for a few, a curved roof, doors at its ends. */
const coachwork = (context: ChunkContext, paint: MaterialKey): void => {
    const { mesh, random } = context;
    const { half, wide, tall } = carriage;
    mesh.box('rustDeep', [-half, -0.25, -wide + 0.1], [half, 0, wide - 0.1]);
    mesh.box(paint, [-half, 0, -wide], [half, 0.95, wide], ['top', 'bottom']);
    mesh.box('fairCream', [-half, 1.95, -wide], [half, tall, wide], ['top', 'bottom']);
    // The roof: a shallow vault in five slopes.
    const vault: readonly Vec2[] = [
        [-wide - 0.06, tall],
        [-wide * 0.72, tall + 0.3],
        [0, tall + 0.42],
        [wide * 0.72, tall + 0.3],
        [wide + 0.06, tall],
    ];
    mesh.extrudeSide('sootyIron', vault, [-half - 0.1, half + 0.1]);
    for (let pane = 0; pane < 11; pane++) {
        const from = -half + 0.35 + pane * 1.7;
        for (const side of [-1, 1] as const) {
            const lit = random.chance(0.78);
            mesh.box(
                lit ? 'lampWindow' : 'darkWindow',
                [from, 0.95, side * (wide - 0.08)],
                [from + 1.4, 1.95, side * (wide - 0.03)],
                ['top', 'bottom', 'e', 'w'],
            );
            mesh.box(
                paint,
                [from + 1.4, 0.95, side * (wide - 0.1)],
                [from + 1.7, 1.95, side * wide],
                ['top', 'bottom'],
            );
        }
    }
    for (const side of [-1, 1] as const) {
        mesh.box(paint, [-half, 0.95, side * (wide - 0.1)], [-half + 0.35, 1.95, side * wide], ['top', 'bottom']);
        mesh.box('gold', [-half, 0.98, side * wide], [half, 1.03, side * (wide + 0.015)], ['top', 'bottom', 'e', 'w']);
    }
    for (const end of [-1, 1]) {
        mesh.box(paint, [end * half, 0, -wide], [end * (half + 0.06), tall, wide]);
        mesh.box('darkWindow', [end * (half + 0.06), 0.1, -0.42], [end * (half + 0.09), 2.1, 0.42]);
    }
};

/** What hangs under it: two bogies, their wheels, a brake pipe and a door that swung open over the drop. */
const runningGear = (context: ChunkContext): void => {
    const { mesh } = context;
    for (const bogie of [-5.6, 5.6]) {
        mesh.box('sootyIron', [bogie - 1.35, -0.62, -0.95], [bogie + 1.35, -0.25, 0.95], ['top']);
        for (const axle of [-0.85, 0.85]) {
            mesh.tube('greasyIron', [bogie + axle, -0.72, -0.85], [bogie + axle, -0.72, 0.85], 0.07, 6);
            for (const side of [-1, 1]) {
                const [z0, z1] = [side * 0.72, side * 0.86];
                mesh.tube('rustBright', [bogie + axle, -0.72, z0], [bogie + axle, -0.72, z1], 0.46, 16, true);
            }
        }
    }
    mesh.box('sootyIron', [-2.6, -0.8, -0.8], [1.9, -0.25, 0.8], ['top']);
    mesh.tube('rustDeep', [-8.6, -0.4, 0.9], [8.6, -0.4, 0.9], 0.04, 5);
    // A length of rail came down with it.
    const rail = (z: number): [Vec3, Vec3] => [
        [-10.5, -1.22, z],
        [-2.4, -1.35, z],
    ];
    for (const z of [-0.78, 0.78]) mesh.tube('railIron', ...rail(z), 0.07, 5);
    for (let sleeper = -10; sleeper < -2.6; sleeper += 0.9)
        mesh.box('minePlank', [sleeper, -1.5, -1.2], [sleeper + 0.24, -1.32, 1.2]);
};

/**
 * A court in the canyon with a railway carriage jammed across it far overhead, from one cliff into the other, on no
 * line anybody knows. Its lamps are lit, as if it were only late.
 */
const wedgedCarriage: Archetype = {
    zone: 'canyon',
    label: 'The late train',
    weight: 1.5,
    build: (context) => {
        const { random } = context;
        const radius = random.range(5, 5.6);
        const { hub, trails } = openCourt(context, radius);
        const feet = cutSlot(context, [...trailKeepouts(trails, 1.1), discKeepout(hub, radius)]);
        const paint = random.pick(['wreckOxblood', 'machineGreen', 'carPowderBlue'] as const);
        const height = random.range(7.6, 9);
        const yaw = random.range(0, Math.PI);
        context.withFrame(
            {
                position: hub,
                turns: 0,
                elevation: height,
                pose: { yaw, roll: random.pick([-1, 1]) * random.range(0.1, 0.17) },
                decay: 'whole',
            },
            () => {
                coachwork(context, paint);
                runningGear(context);
            },
        );
        context.addLight([hub[0], height - 3.4, hub[1]], {
            color: 0xffc98a,
            candela: 20,
            behavior: { kind: 'pulse', periodSeconds: 11, minimum: 0.75 },
        });
        sunInto(context, feet, pointsOf(trails), 2);
    },
};

export const wedgedCarriageArchetypes = { wedgedCarriage } satisfies Record<string, Archetype>;
