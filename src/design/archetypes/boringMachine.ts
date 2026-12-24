import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { finishHall, lampSpots } from './industryKit';

/** The machine in its own frame, its cutting face toward +z: how wide it is, how high its axis runs, how long its body. */
const borer = { radius: 4.35, axis: 4.15, face: 2.6, tail: -3 };
const arms = 6;

/** The cutting face: a wheel of plate with a slot by every arm, rings of steel discs that crush the rock, teeth round its rim. */
const cuttingFace = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const { radius, axis, face } = borer;
    const on = (angle: number, reach: number, z: number): Vec3 => {
        const [x, y] = polar([0, axis], angle, reach);
        return [x, y, z];
    };
    mesh.tube('machineGreen', [0, axis, face - 0.55], [0, axis, face], radius, 48, true);
    mesh.torus('wornSteel', [0, axis, face - 0.04], radius - 0.08, 0.16, { axis: 'z' });
    mesh.taperedTube('hazardYellow', [0, axis, face], [0, axis, face + 0.75], [0.95, 0.4], 18);
    for (let arm = 0; arm < arms; arm++) {
        const angle = (arm / arms) * Math.PI * 2;
        const slab = (reach: Vec2, side: number, half: number, lift: number, material: 'inkBlack' | 'hazardYellow') => {
            const corner = (along: number, across: number): Vec3 => {
                const [x, y] = polar(polar([0, axis], angle, along), angle + Math.PI / 2, side + across * half);
                return [x, y, face + lift];
            };
            mesh.quad(
                material,
                [corner(reach[0], -1), corner(reach[0], 1), corner(reach[1], 1), corner(reach[1], -1)],
                [0, 0, 1],
            );
        };
        slab([1.1, radius - 0.35], 0.52, 0.2, 0.012, 'inkBlack');
        slab([1.1, radius - 0.35], 0.8, 0.05, 0.012, 'hazardYellow');
        for (let cutter = 0; cutter < 5; cutter++) {
            const reach = 1.25 + cutter * 0.66 + (arm % 2) * 0.3;
            if (reach > radius - 0.3) continue;

            const wheel = on(angle, reach, face + 0.12);
            const [nx, ny] = [Math.cos(angle) * 0.09, Math.sin(angle) * 0.09];
            mesh.tube(
                'wornSteel',
                [wheel[0] - nx, wheel[1] - ny, wheel[2]],
                [wheel[0] + nx, wheel[1] + ny, wheel[2]],
                0.27,
                14,
                true,
            );
            mesh.tube(
                'greasyIron',
                [wheel[0] - nx * 2.4, wheel[1] - ny * 2.4, wheel[2] - 0.05],
                [wheel[0] + nx * 2.4, wheel[1] + ny * 2.4, wheel[2] - 0.05],
                0.12,
                8,
                true,
            );
        }
    }
    for (let tooth = 0; tooth < 30; tooth++) {
        const angle = ((tooth + random.range(-0.1, 0.1)) / 30) * Math.PI * 2;
        mesh.taperedTube(
            'wornSteel',
            on(angle, radius - 0.1, face - 0.1),
            on(angle + 0.05, radius + 0.1, face + 0.32),
            [0.11, 0.03],
            5,
        );
    }
};

/** The body behind it: a shield of plate in bands, rams all round its back, a ladder, a lit cab and a belt running out. */
const shield = (context: ChunkContext): void => {
    const { mesh } = context;
    const { radius, axis, face, tail } = borer;
    mesh.tube('worksPlateGreen', [0, axis, tail], [0, axis, face - 0.75], radius - 0.12, 48);
    for (const z of [tail, -1.2, 0.5]) mesh.torus('hazardYellow', [0, axis, z], radius - 0.1, 0.1, { axis: 'z' });
    mesh.tube('sootyIron', [0, axis, tail + 0.5], [0, axis, tail + 0.55], radius - 0.14, 40, true);
    for (let ram = 0; ram < 16; ram++) {
        const [x, y] = polar([0, axis], (ram / 16) * Math.PI * 2, radius - 0.55);
        mesh.tube('chrome', [x, y, tail - 0.35], [x, y, tail + 0.5], 0.11, 8, true);
        mesh.tube('machineGreen', [x, y, tail + 0.05], [x, y, tail + 0.5], 0.2, 8);
    }
    mesh.box('worksPlateGreen', [-1.5, axis + 0.4, tail - 0.5], [1.5, axis + 2.3, tail + 0.5]);
    mesh.box('lampWindow', [-1.3, axis + 1.1, tail - 0.53], [1.3, axis + 2, tail - 0.5]);
    for (const x of [-0.45, 0.45])
        mesh.box('metalDark', [x - 0.04, axis + 1.1, tail - 0.55], [x + 0.04, axis + 2, tail - 0.52]);
    for (const x of [1.75, 2.2]) mesh.tube('hazardYellow', [x, 0.2, tail - 0.1], [x, axis + 1.6, tail - 0.1], 0.03, 5);
    for (let rung = 0.5; rung < axis + 1.5; rung += 0.34)
        mesh.tube('hazardYellow', [1.75, rung, tail - 0.1], [2.2, rung, tail - 0.1], 0.02, 4);
    mesh.quad(
        'rubber',
        [
            [-1.6, 2.1, tail + 0.4],
            [-0.7, 2.1, tail + 0.4],
            [-0.7, 0.75, tail - 2.4],
            [-1.6, 0.75, tail - 2.4],
        ],
        [0, 1, 0],
    );
    for (const x of [-1.65, -0.65]) mesh.tube('machineGreen', [x, 2.05, tail + 0.4], [x, 0.7, tail - 2.4], 0.07, 6);
    mesh.box('machineGreen', [-1.6, 0, tail - 2.3], [-0.7, 0.62, tail - 2.1]);
};

/** The rock it brought with it, heaped where it came out. */
const spoil = (context: ChunkContext): void => {
    const { mesh, random } = context;
    for (let rock = 0; rock < 34; rock++) {
        const x = random.range(-4.6, 4.6);
        const radius = random.range(0.14, 0.42);
        const z = borer.face + random.range(0, 0.9);
        mesh.ellipsoid(
            rock % 3 ? 'cragRock' : 'cragDark',
            [x, radius * 0.45, z],
            [radius, radius * random.range(0.6, 0.9), radius * random.range(0.7, 1.1)],
            [random.range(-0.3, 0.3), 1, random.range(-0.3, 0.3)],
            random.range(0, 6),
            6,
        );
    }
};

/**
 * A hall of the works a tunnelling machine has come up into: a wheel of steel taller than a house, still turning,
 * with its body in the room behind it and the rock it brought heaped about its foot.
 */
const boringMachine: Archetype = {
    zone: 'works',
    label: 'The machine that came through',
    weight: 1.7,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random, mesh, placement } = context;
        context.raiseCeiling(11.5);
        const turns = random.pick([0, 1, 2, 3] as const);
        const centre: Vec2 = [size / 2, size / 2];
        const { radius, axis, face, tail } = borer;
        context.withFrame({ position: centre, turns, elevation: 0, decay: 'whole' }, () => {
            placement.reserve(mesh.toChunkRect({ x0: -4.7, z0: tail - 2.5, x1: 4.7, z1: face + 1 }));
            mesh.withoutRefinement(() => {
                mesh.driven(
                    { kind: 'turn', pivot: [0, axis, face], axis: [0, 0, 1], rate: 0.022, phase: random.next() },
                    () => cuttingFace(context),
                );
                shield(context);
                spoil(context);
            });
            // Narrower at the floor than at its middle, but nobody walks in under a machine that turns.
            context.addBoxCollider({ x0: -radius, z0: tail - 0.4, x1: radius, z1: face + 0.6 });
            context.addBoxCollider({ x0: -1.7, z0: tail - 2.4, x1: -0.6, z1: tail });
            const sweep: Vec3 = [0, axis + 0.6, face + 3.4];
            context.addLight(sweep, { color: 0xffe0b0, candela: 40, behavior: steadyLight });
        });
        finishHall(context, [], { lamps: lampSpots(context, 1), lampHeight: 9.6, cables: 20, litter: 2 });
        context.addSight(centre, radius, 'dreadful');
        placement.reserve(rectAround(centre, 1));
    },
};

export const boringMachineArchetypes = { boringMachine } satisfies Record<string, Archetype>;
