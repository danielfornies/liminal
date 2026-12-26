import { turnRound } from '../../shared/math';
import { rectOf } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { addFire, addSmoke } from '../elements/plumes';

/**
 * A cooling tower to walk through: a waisted shell of stained concrete `radius` across its foot, held off the ground
 * on a ring of slanting legs with room to pass between them, open to the sky at the top and steaming.
 */
export const addCoolingShell = (context: ChunkContext, [x, z]: Vec2, radius: number, height: number): Vec3[] => {
    const { mesh } = context;
    const lift = 3.3;
    const profile = Array.from({ length: 9 }, (_, step): Vec2 => {
        const t = step / 8;
        // Narrowest three quarters of the way up, and opening a little again to its lip.
        const waist = 0.6 + 0.4 * ((t - 0.76) / 0.76) ** 2;
        return [radius * waist, lift + (height - lift) * t];
    });
    mesh.lathe('worksConcrete', [x, 0, z], profile, 32);
    mesh.lathe('worksConcrete', [x, 0, z], profile.map(([r, y]): Vec2 => [r - 0.22, y]).reverse(), 28);
    const [foot, lip] = [profile[0][0], profile[8][0]];
    mesh.disc('worksConcrete', [x, z], [foot - 0.24, foot + 0.02], lift, 'down');
    mesh.disc('worksConcrete', [x, z], [lip - 0.24, lip + 0.02], height, 'up');
    for (const y of [0.45, 0.72]) {
        const index = Math.round(y * 8);
        const [r, at] = profile[index];
        mesh.cylinder('warningPaint', [x, z], r + 0.03, [at, at + 0.5], { segments: 32, capped: false });
    }
    const legs = 12;
    for (let leg = 0; leg < legs; leg++) {
        const angle = ((leg + 0.5) / legs) * turnRound;
        const base: Vec2 = [x + Math.cos(angle) * (radius + 0.25), z + Math.sin(angle) * (radius + 0.25)];
        mesh.cylinder('worksConcrete', base, 0.42, [0, 0.35], { segments: 10 });
        for (const side of [-1, 1]) {
            const head = angle + (side * turnRound) / legs / 2;
            mesh.tube(
                'worksConcrete',
                [base[0], 0.2, base[1]],
                [x + Math.cos(head) * (foot - 0.1), lift + 0.15, z + Math.sin(head) * (foot - 0.1)],
                0.17,
                7,
            );
        }
        context.addCircleCollider(base, 0.45);
    }
    addSmoke(
        context,
        [x, height + 0.3, z],
        { mouth: lip * 0.9, opens: 1.8, height: height * 0.75, lean: [5, 3] },
        'ashSmoke',
    );
    for (const [y, candela] of [
        [5, 34],
        [height * 0.7, 60],
    ])
        context.addLight([x, y, z], { color: 0xd8b48a, candela, behavior: steadyLight });
    return [0.5, 2.1, 3.7, 5.2].map((angle) => [x + Math.cos(angle) * foot, lift + 0.6, z + Math.sin(angle) * foot]);
};

/** How far a reactor's ruin reaches from its middle: across its front, and back. */
export const reactorFootprint: Vec2 = [9.6, 7.4];

/**
 * What is left of a reactor's hall: a blank block of stained concrete as big as a church, one corner of it blown
 * out, its floors hanging in rebar round a core that still burns, smoke going up through where the roof was, and the
 * striped vent stack in its cage still standing. The front, along x, faces +z.
 */
export const addReactorRuin = (context: ChunkContext, placement: PropPlacement): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const [half, deep, tall] = [reactorFootprint[0] / 2, reactorFootprint[1] / 2, 12.5];
        // The whole part: blank walls, a band of blind windows, a parapet.
        mesh.box('worksConcrete', [-half, 0, -deep], [-0.4, tall, deep - 0.6], ['bottom']);
        mesh.box('sootyIron', [-half - 0.08, tall - 0.5, -deep - 0.08], [-0.3, tall + 0.15, deep - 0.52]);
        for (let bay = 0; bay < 4; bay++) {
            const a = -half + 0.45 + bay * 1.02;
            mesh.box('greasyIron', [a, 7.4, deep - 0.6], [a + 0.62, 10.4, deep - 0.57], ['n']);
            mesh.box('worksConcrete', [a + 0.62, 0, deep - 0.6], [a + 0.86, tall - 0.5, deep - 0.35], ['n', 'bottom']);
        }
        mesh.box('worksPlateGreen', [-half + 0.8, 0, deep - 0.6], [-half + 3, 3, deep - 0.52], ['n', 'bottom']);
        // The low walls still standing round the pit.
        mesh.box('worksConcrete', [-0.4, 0, -deep], [half, 5.2, -deep + 0.6], ['bottom']);
        mesh.box('worksConcrete', [half - 0.6, 0, -deep + 0.6], [half, 3.1, 1.2], ['bottom']);
        mesh.box('worksConcrete', [-0.4, 0, deep - 1.2], [half - 1.6, 1.5, deep - 0.6], ['bottom']);
        // Floors torn off, one over another, hanging in their bars.
        for (const [y, reach, tilt] of [
            [3.6, 2.6, -0.16],
            [6.6, 1.9, -0.3],
            [9.6, 1.3, -0.5],
        ]) {
            mesh.orientedBox(
                'worksConcrete',
                [-0.4 + reach / 2, y - reach * 0.12, -0.6],
                [reach, 0.32, 4.6],
                [0, 0, tilt],
            );
            for (let bar = 0; bar < 7; bar++) {
                const z = -2.7 + bar * 0.72;
                const from: Vec3 = [-0.4 + reach * 0.95, y + reach * Math.sin(tilt) * 0.6, z];
                const long = random.range(0.4, 1.2);
                mesh.tube(
                    'rustBright',
                    from,
                    [from[0] + long * 0.6, from[1] - long, z + random.range(-0.3, 0.3)],
                    0.022,
                    4,
                );
            }
        }
        for (let slab = 0; slab < 16; slab++) {
            const at: Vec3 = [
                random.range(0.3, half - 0.8),
                random.range(0.2, 1.1),
                random.range(-deep + 0.9, deep - 1.6),
            ];
            const size: Vec3 = [random.range(0.5, 1.7), random.range(0.16, 0.4), random.range(0.4, 1.3)];
            mesh.orientedBox(random.chance(0.75) ? 'worksConcrete' : 'rustDeep', at, size, [
                random.range(-0.7, 0.7),
                random.range(0, 3),
                random.range(-0.7, 0.7),
            ]);
        }
        const core: Vec2 = [half * 0.46, -0.5];
        addGlow(
            context,
            'furnaceMouth',
            {
                behavior: { kind: 'pulse', periodSeconds: 7, minimum: 0.55 },
                lightPosition: [core[0], 3, core[1]],
                candela: 70,
            },
            (slot) => {
                mesh.disc(slot, core, [0, 1.25], 1.3);
                for (let rod = 0; rod < 11; rod++) {
                    const angle = rod * 2.4;
                    const out = 0.3 + (rod % 3) * 0.32;
                    const at: Vec3 = [core[0] + Math.cos(angle) * out, 1.2, core[1] + Math.sin(angle) * out];
                    mesh.tube(
                        slot,
                        at,
                        [at[0] + random.range(-0.4, 0.4), random.range(1.7, 2.9), at[2] + random.range(-0.4, 0.4)],
                        0.05,
                        5,
                    );
                }
            },
        );
        mesh.lathe(
            'greasyIron',
            [core[0], 0, core[1]],
            [
                [2, 0],
                [1.85, 1.1],
                [1.5, 1.55],
                [1.2, 1.5],
                [1.1, 1.25],
            ],
            14,
        );
        addSmoke(context, [core[0], 2.4, core[1]], { mouth: 1.1, opens: 3.6, height: 15, lean: [4, 2.4] }, 'sootSmoke');
        // The vent stack, in red and white, caged in scaffolding.
        const [sx, sz, high] = [-half + 1.9, -1.2, 25];
        for (let band = 0; band < 7; band++) {
            const [y0, y1] = [tall + (band / 7) * (high - tall), tall + ((band + 1) / 7) * (high - tall)];
            mesh.cylinder(band % 2 ? 'warningPaint' : 'worksConcrete', [sx, sz], 0.8, [y0, y1], {
                segments: 16,
                capped: band === 6,
            });
        }
        for (let leg = 0; leg < 4; leg++) {
            const [a, b] = [leg, leg + 1].map((step) => ((step + 0.5) / 4) * turnRound);
            const at = (angle: number, y: number): Vec3 => [sx + Math.cos(angle) * 1.5, y, sz + Math.sin(angle) * 1.5];
            mesh.tube('rustDeep', at(a, tall), at(a, high - 2), 0.06, 5);
            for (let y = tall; y < high - 3.5; y += 2.6) {
                mesh.tube('rustDeep', at(a, y), at(b, y + 2.6), 0.03, 4);
                mesh.tube('rustDeep', at(a, y + 2.6), at(b, y + 2.6), 0.03, 4);
            }
        }
        mesh.sphere(
            { material: 'warningRed', animation: { kind: 'blink', periodSeconds: 3, duty: 0.4, phase: 0 } },
            [sx, high + 0.2, sz],
            0.16,
            6,
        );
        anchors.push(
            mesh.toChunk([-half, tall, deep - 0.6]),
            mesh.toChunk([-0.5, tall, deep - 0.6]),
            mesh.toChunk([half, 5, -deep]),
        );
        context.addBoxCollider({ x0: -half - 0.1, z0: -deep - 0.1, x1: half + 0.05, z1: deep - 0.3 });
    });
    return anchors;
};

/**
 * A rack of pipes on steel trestles along x in its frame, `length` long: two decks of pipes of every size over the
 * way under it, some lagged, some steaming, one burning at a joint. Passes over heads: only its legs stand in the way.
 */
export const addPipeRack = (
    context: ChunkContext,
    placement: PropPlacement,
    {
        length,
        width,
        legs,
        leaks,
    }: { length: number; width: number; legs: readonly number[]; leaks: 'steam' | 'fire' | 'none' },
): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const [half, side] = [length / 2, width / 2];
        const decks = [3.7, 5.3];
        for (const x of legs) {
            for (const z of [-side, side]) {
                mesh.box('sootyIron', [x - 0.13, 0, z - 0.13], [x + 0.13, decks[1] + 0.9, z + 0.13], ['bottom']);
                mesh.box('worksConcrete', [x - 0.3, 0, z - 0.3], [x + 0.3, 0.3, z + 0.3], ['bottom']);
                context.addBoxCollider(rectOf(x - 0.3, z - 0.3, x + 0.3, z + 0.3));
                anchors.push(mesh.toChunk([x, decks[1] + 0.9, z]));
            }
            for (const y of decks) mesh.box('rustDeep', [x - 0.1, y - 0.24, -side - 0.35], [x + 0.1, y, side + 0.35]);
            mesh.tube('rustDeep', [x, decks[0], -side], [x, decks[1] - 0.2, side], 0.045, 4);
        }
        const metals = ['rustDeep', 'rustBright', 'sootyIron', 'machineGreen', 'wornSteel', 'hazardYellow'] as const;
        for (const y of decks) {
            let z = -side + 0.05;
            while (z < side - 0.1) {
                const radius = random.pick([0.07, 0.1, 0.16, 0.24, 0.32]);
                if (z + radius * 2 > side + 0.1) break;

                const [metal, at] = [random.pick(metals), z + radius];
                mesh.tube(metal, [-half, y + radius, at], [half, y + radius, at], radius, 8);
                if (radius > 0.09)
                    for (let x = -half + random.range(0.5, 2.5); x < half - 0.3; x += random.range(2.6, 4.4))
                        mesh.tube(
                            'greasyIron',
                            [x - 0.05, y + radius, at],
                            [x + 0.05, y + radius, at],
                            radius + 0.055,
                            8,
                            true,
                        );
                z = at + radius + random.range(0.05, 0.2);
            }
        }
        if (leaks !== 'none') {
            const at: Vec3 = [random.range(-half * 0.5, half * 0.5), decks[1] + 0.35, side * 0.4];
            const shape = { mouth: 0.16, opens: 5, height: 3, lean: [0.5, 0.3] satisfies Vec2 as Vec2 };
            if (leaks === 'steam') addSmoke(context, at, shape, 'ashSmoke');
            else
                addFire(
                    context,
                    at,
                    { ...shape, opens: 2.6, height: 2.2 },
                    { behavior: { kind: 'fire' }, candela: 40 },
                );
        }
    });
    return anchors;
};

/**
 * A gate of scrap across a way along x, `gap` metres clear between its towers: car wrecks and tanks welded into
 * towers, spiked, a beam across the top hung with chains, plates and a grinning radiator, and fire either side.
 */
export const addScrapGate = (context: ChunkContext, placement: PropPlacement, gap: number): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const [inner, tall] = [gap / 2, 6.8];
        for (const side of [-1, 1]) {
            const middle = side * (inner + 0.95);
            for (const x of [-0.8, 0.8])
                for (const z of [-0.7, 0.7])
                    mesh.tube(
                        'rustDeep',
                        [middle + x, 0, z],
                        [middle + x * 0.75, tall + random.range(-0.4, 0.8), z * 0.75],
                        0.09,
                        6,
                    );
            for (let plate = 0; plate < 26; plate++) {
                const y = 0.35 + (plate / 26) * (tall - 0.8);
                const [x, z] = [random.range(-0.6, 0.6), random.range(-0.55, 0.55)];
                mesh.orientedBox(
                    random.pick(['rustDeep', 'rustBright', 'sootyIron', 'machineGreen', 'hazardYellow'] as const),
                    [middle + x, y, z],
                    [random.range(0.7, 1.5), random.range(0.4, 1), random.range(0.04, 0.3)],
                    [random.range(-0.25, 0.25), random.range(-0.9, 0.9), random.range(-0.3, 0.3)],
                );
            }
            for (const y of [1.2, 3.4]) mesh.torus('greasyIron', [middle, y, 0.92], 0.42, 0.14, { axis: 'z' });
            for (let spike = 0; spike < 9; spike++) {
                const y = 1.4 + spike * 0.55;
                mesh.taperedTube(
                    'wornSteel',
                    [middle + random.range(-0.7, 0.7), y, 0.6],
                    [middle + random.range(-1, 1), y + 0.35, 1.5],
                    [0.05, 0.004],
                    5,
                );
            }
            addFire(
                context,
                [middle, tall + 0.35, 0],
                { mouth: 0.5, opens: 1.9, height: 2.6, lean: [0.5, 0.3] },
                { behavior: { kind: 'fire' }, candela: 55 },
            );
            mesh.cylinder('sootyIron', [middle, 0], 0.42, [tall - 0.2, tall + 0.45], { topRadius: 0.62, segments: 10 });
            anchors.push(mesh.toChunk([middle, tall, 0]));
            context.addBoxCollider(rectOf(middle - 1, -0.95, middle + 1, 0.95));
        }
        mesh.box('rustDeep', [-inner - 0.8, 5.1, -0.25], [inner + 0.8, 5.5, 0.25]);
        mesh.box('sootyIron', [-inner - 0.5, 5.9, -0.15], [inner + 0.5, 6.1, 0.15]);
        for (let tooth = 0; tooth < 9; tooth++) {
            const x = -inner + ((tooth + 0.5) / 9) * gap;
            mesh.taperedTube('wornSteel', [x, 5.15, 0], [x, 4.4 - (tooth % 2) * 0.3, 0.1], [0.09, 0.006], 5);
            mesh.orientedBox(
                'rustBright',
                [x, 5.75, random.range(-0.1, 0.1)],
                [gap / 9.5, random.range(0.35, 0.8), 0.05],
                [0, 0, random.range(-0.2, 0.2)],
            );
        }
    });
    return anchors;
};

/**
 * A block of factory `width` by `depth`: soot-black brick under a saw-toothed roof, rows of filthy windows with some
 * furnace still lit behind a few, pipes and ducts crawling up it, and a stack of its own smoking on the roof.
 */
export const addFactoryBlock = (
    context: ChunkContext,
    placement: PropPlacement,
    { width, depth, height }: { width: number; depth: number; height: number },
): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const [x, z] = [width / 2, depth / 2];
        mesh.box('worksBrick', [-x, 0, -z], [x, height, z], ['bottom', 'top']);
        mesh.box('worksConcrete', [-x - 0.06, 0, -z - 0.06], [x + 0.06, 0.5, z + 0.06], ['bottom']);
        mesh.box('rustDeep', [-x - 0.08, height - 0.3, -z - 0.08], [x + 0.08, height, z + 0.08]);
        const teeth = Math.max(2, Math.round(width / 2.1));
        const step = width / teeth;
        for (let tooth = 0; tooth < teeth; tooth++) {
            const [a, b, rise] = [-x + tooth * step, -x + (tooth + 1) * step, 1.5];
            const [low, high] = [height, height + rise];
            mesh.quad(
                'worksSheeting',
                [
                    [a, high, -z],
                    [b, low, -z],
                    [b, low, z],
                    [a, high, z],
                ],
                [rise, step, 0].map((part) => part / Math.hypot(rise, step)) as Vec3,
            );
            mesh.quad(
                tooth % 2 ? 'greasyIron' : 'sodiumLamp',
                [
                    [a, low + 0.3, -z + 0.2],
                    [a, low + 0.3, z - 0.2],
                    [a, high - 0.2, z - 0.2],
                    [a, high - 0.2, -z + 0.2],
                ],
                [-1, 0, 0],
            );
            mesh.quad(
                'rustDeep',
                [
                    [a + 0.01, low, -z],
                    [a + 0.01, low, z],
                    [a + 0.01, high, z],
                    [a + 0.01, high, -z],
                ],
                [-1, 0, 0],
            );
            for (const side of [-1, 1])
                mesh.triangle(
                    'worksBrick',
                    [
                        [a, low, side * z],
                        [b, low, side * z],
                        [a, high, side * z],
                    ],
                    [0, 0, side],
                );
        }
        for (const side of [-1, 1])
            for (let bay = 0; bay < Math.floor(width / 1.25); bay++)
                for (let storey = 0; storey < Math.floor((height - 1.6) / 2.1); storey++) {
                    const [from, base] = [-x + 0.35 + bay * 1.25, 1.5 + storey * 2.1];
                    const face = side * (z + 0.012);
                    const pane = random.chance(0.16) ? 'furnaceMouth' : 'greasyIron';
                    mesh.quad(
                        pane,
                        [
                            [from, base, face],
                            [from + 0.75, base, face],
                            [from + 0.75, base + 1.35, face],
                            [from, base + 1.35, face],
                        ],
                        [0, 0, side],
                    );
                    for (const share of [0, 0.5, 1])
                        mesh.box(
                            'rustDeep',
                            [from + share * 0.75 - 0.025, base, side * z],
                            [from + share * 0.75 + 0.025, base + 1.35, side * (z + 0.04)],
                        );
                    for (const share of [0, 0.34, 0.67, 1])
                        mesh.box(
                            'rustDeep',
                            [from, base + share * 1.35 - 0.02, side * z],
                            [from + 0.75, base + share * 1.35 + 0.02, side * (z + 0.04)],
                        );
                }
        for (let riser = 0; riser < 4; riser++) {
            const [side, at, radius] = [
                random.pick([-1, 1]),
                random.range(-x + 0.4, x - 0.4),
                random.pick([0.09, 0.15, 0.26]),
            ];
            const out = side * (z + radius + 0.06);
            mesh.tube(
                random.pick(['rustBright', 'sootyIron', 'machineGreen'] as const),
                [at, 0, out],
                [at, height + 0.4, out],
                radius,
                8,
                true,
            );
            for (let y = 1.2; y < height; y += 2)
                mesh.tube('greasyIron', [at, y - 0.05, out], [at, y + 0.05, out], radius + 0.05, 8, true);
        }
        const stack: Vec2 = [random.range(-x * 0.5, x * 0.5), -z * 0.4];
        mesh.cylinder('worksPlate', stack, 0.42, [height, height + 6], { topRadius: 0.36, segments: 12 });
        mesh.cylinder('greasyIron', stack, 0.48, [height + 5.5, height + 6.05], { segments: 12 });
        addSmoke(
            context,
            [stack[0], height + 6, stack[1]],
            { mouth: 0.36, opens: 5, height: 7, lean: [2.6, 1.5] },
            'sootSmoke',
        );
        context.addLight([0, 2.6, z + 0.6], { color: 0xff7a2a, candela: 16, behavior: { kind: 'fire' } });
        for (const side of [-x, x])
            anchors.push(mesh.toChunk([side, height - 0.2, z]), mesh.toChunk([side, height - 0.2, -z]));
        context.addBoxCollider({ x0: -x - 0.1, z0: -z - 0.1, x1: x + 0.1, z1: z + 0.1 });
    });
    return anchors;
};
