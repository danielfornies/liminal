import { cornersRound } from '../../shared/geometry';
import { hashUnit, type SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { fireLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addSlackCable } from '../elements/cables';
import { addGlow } from '../elements/lighting';
import type { MeshBatcher } from '../MeshBatcher';
import { drawHose, drawPolyps, drawTumour, drawValve } from './machineOrgans';
import { drawGear, drawGreatFan, gearTrain, type Tempo } from './machineProps';

/** What a block of plant has at the height of a body: see {@link addPlantBlock}. */
export const plantBlockKinds = ['gears', 'rams', 'boiler', 'manifold', 'cabinets', 'blower'] as const;
export type PlantBlockKind = (typeof plantBlockKinds)[number];

/** The heights between which a block stands open, showing what runs in it. */
const [sill, lintel] = [0.4, 2.5];

const paints = ['worksPlate', 'worksPlateGreen'] as const;

type Bay = { half: Vec2; tempo: Tempo; random: SeededRandom };

/** Small gears biting into one another, seen from both sides. */
const drawGearBay = (mesh: MeshBatcher, { half: [x], random }: Bay): void => {
    const pitch = 0.17;
    const reach = Math.min(x - 0.2, 1.4);
    if (reach < 0.7) return;

    for (const [index, gear] of gearTrain(random, reach, [sill + 0.05, lintel - 0.05], {
        most: 5,
        first: [22, 27],
        pitch,
    }).entries())
        drawGear(
            mesh,
            { ...gear, rate: gear.rate * 3 },
            pitch,
            index % 2 ? [-0.16, 0.1] : [-0.1, 0.16],
            random.pick(['wornSteel', 'rustBright', 'greasyIron'] as const),
        );
};

/** Rods side by side hauled up and let fall at the height of a face, one after the next. */
const drawRamBay = (mesh: MeshBatcher, { half: [x, z], tempo }: Bay): void => {
    const count = Math.max(2, Math.floor((x * 2 - 0.4) / 0.42));
    for (let rod = 0; rod < count; rod++) {
        const at = -x + 0.2 + ((x * 2 - 0.4) * (rod + 0.5)) / count;
        for (const side of [-1, 1]) {
            const across = side * z * 0.55;
            mesh.cylinder('sootyIron', [at, across], 0.17, [sill, sill + 0.34], { segments: 10 });
            mesh.driven({ kind: 'labour', travel: [0, 0.85, 0], ...tempo, phase: tempo.phase + rod / count }, () => {
                mesh.cylinder('wornSteel', [at, across], 0.075, [0.9, lintel + 0.05], { segments: 8 });
                mesh.cylinder('greasyIron', [at, across], 0.15, [0.75, 1.05], { segments: 10 });
            });
        }
    }
};

/** A boiler on its side with a fire in it that shows through the slots of its door. */
const drawBoilerBay = (context: ChunkContext, { half: [x, z], random }: Bay): void => {
    const { mesh } = context;
    const radius = Math.min((lintel - sill) / 2, z) - 0.04;
    const middle = (sill + lintel) / 2;
    mesh.tube('sootyIron', [-x + 0.1, middle, 0], [x - 0.1, middle, 0], radius, 18);
    for (let band = -x + 0.4; band < x - 0.2; band += 0.8)
        mesh.tube('rustDeep', [band - 0.05, middle, 0], [band + 0.05, middle, 0], radius + 0.03, 18, true);
    const door = random.range(-x * 0.4, x * 0.4);
    for (const side of [-1, 1]) {
        const face = side * (radius + 0.02);
        mesh.box('greasyIron', [door - 0.34, middle - 0.3, face - 0.06], [door + 0.34, middle + 0.3, face + 0.05]);
        addGlow(
            context,
            'furnaceMouth',
            {
                behavior: fireLight,
                ...(side > 0 ? { lightPosition: [door, middle, z + 0.4], candela: 9 } : {}),
            },
            (slot) => {
                for (const slit of [-0.15, 0, 0.15])
                    mesh.box(
                        slot,
                        [door - 0.24, middle + slit - 0.025, face + side * 0.03],
                        [door + 0.24, middle + slit + 0.025, face + side * 0.056],
                    );
            },
        );
    }
};

/** Pipes standing as close as reeds, a wheel on every third of them. */
const drawManifold = (mesh: MeshBatcher, { half: [x, z], random }: Bay): void => {
    mesh.box('greasyIron', [-x + 0.08, sill, -z * 0.35], [x - 0.08, lintel, z * 0.35], ['top', 'bottom']);
    for (const side of [-1, 1])
        for (let at = -x + 0.22; at < x - 0.16; at += random.range(0.2, 0.34)) {
            const radius = random.pick([0.045, 0.07, 0.1]);
            const across = side * (z - radius - 0.03);
            const metal = random.pick(['rustDeep', 'rustBright', 'sootyIron', 'wornSteel'] as const);
            mesh.tube(metal, [at, sill, across], [at, lintel, across], radius, 7);
            const joint = random.range(0.7, 2.2);
            mesh.tube('sootyIron', [at, joint, across], [at, joint + 0.08, across], radius + 0.035, 7, true);
            if (random.chance(0.28))
                drawValve(mesh, 'rustBright', [at, random.range(1, 1.7), side * (z - 0.02)], [0, 0, side], 0.07, 0.12);
        }
};

/** Steel doors with a lamp or two over each, most of them red. */
const drawCabinetBay = (context: ChunkContext, { half: [x, z], random }: Bay): void => {
    const { mesh } = context;
    mesh.box('machineGreen', [-x + 0.06, sill, -z + 0.06], [x - 0.06, lintel, z - 0.06], ['top', 'bottom']);
    const doors = Math.max(1, Math.round((x * 2) / 0.75));
    for (const side of [-1, 1])
        for (let door = 0; door < doors; door++) {
            const [a, b] = [door, door + 1].map((at) => -x + 0.12 + ((x * 2 - 0.24) * at) / doors);
            const face = side * (z - 0.05);
            mesh.box('sootyIron', [a + 0.04, sill + 0.08, face], [b - 0.04, 1.75, face + side * 0.03]);
            mesh.box('greasyIron', [b - 0.14, 1, face], [b - 0.1, 1.3, face + side * 0.08]);
            for (let lamp = 0; lamp < 3; lamp++) {
                const at = a + 0.16 + lamp * 0.14;
                const slot = {
                    material: random.pick(['warningAmber', 'furnaceMouth', 'screenGreen'] as const),
                    animation: {
                        kind: 'blink',
                        periodSeconds: random.pick([1.1, 2.3]),
                        duty: 0.6,
                        phase: random.pick([0, 0.4]),
                    },
                } as const;
                mesh.box(slot, [at, 2, face], [at + 0.045, 2.045, face + side * 0.03]);
            }
        }
};

/** What has grown out over the bay of a block on the face `side` of it, over the head of whoever passes: `x` and `z` are half its size. */
const drawOutgrowth = (context: ChunkContext, [x, z]: Vec2, side: 1 | -1, height: number): void =>
    context.withDetail(`outgrowth:${side}`, () => {
        const { mesh, random } = context;
        const reach = Math.max(0, x - 0.5);
        const [at, up] = [
            random.range(-reach, reach),
            random.range(lintel + 0.7, Math.max(lintel + 0.8, height - 1.2)),
        ];
        const swell = random.range(0.26, 0.42);
        drawTumour(
            mesh,
            random.pick(['machineGreen', 'sootyIron'] as const),
            [at, up, side * (z + 0.04)],
            [swell, swell * 1.35, swell * 0.7],
            [random.range(-0.5, 0.5), 1, side * 0.1],
        );
        drawPolyps(mesh, ['rustDeep', 'sootyIron'], [at + swell * 0.7, up + swell, side * z], [0.3, 0.5, side], {
            count: random.integer(4, 6),
            girth: 0.075,
            spread: 0.24,
            seed: random.integer(0, 999),
        });
        for (let hose = 0; hose < 2; hose++) {
            const to = random.range(-x * 0.9, x * 0.9);
            const low = lintel + random.range(0.02, 0.3);
            drawHose(
                mesh,
                [
                    [at, up, side * (z + 0.1)],
                    [(at + to) / 2, up + random.range(0.1, 0.4), side * (z + 0.3)],
                    [to, low + 0.2, side * (z + 0.24)],
                    [to, low, side * z],
                ],
                random.range(0.035, 0.06),
                'rubber',
            );
        }
    });

/**
 * A block of plant `size` across and deep that fills its floor from wall to wall and stands `height` high, over anyone:
 * a riveted casing on corner posts, open at the height of a body on both long sides, behind bars, onto what runs in it
 * without rest. Nothing reaches past the bars. Returns points along the edges of its casing for cables.
 */
export const addPlantBlock = (
    context: ChunkContext,
    placement: PropPlacement,
    { size: [wide, deep], height, kind, tempo }: { size: Vec2; height: number; kind: PlantBlockKind; tempo: Tempo },
): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const [x, z] = [wide / 2, deep / 2];
        const paint = random.pick(paints);
        const bay: Bay = { half: [x, z], tempo, random };
        mesh.box('sootyIron', [-x, 0, -z], [x, sill, z], ['bottom']);
        for (const [px, pz] of cornersRound)
            mesh.box(
                'sootyIron',
                [px * x, sill, pz * z],
                [px * (x - 0.13), lintel, pz * (z - 0.13)],
                ['top', 'bottom'],
            );
        for (const end of [-1, 1])
            mesh.box(
                paint,
                [end * (x - 0.02), sill, -z + 0.13],
                [end * (x - 0.07), lintel, z - 0.13],
                ['top', 'bottom'],
            );
        mesh.box(paint, [-x, lintel, -z], [x, height, z]);
        for (let y = lintel; y < height; y += random.range(1.1, 1.7))
            mesh.box('sootyIron', [-x - 0.05, y, -z - 0.05], [x + 0.05, y + 0.12, z + 0.05]);

        if (kind === 'gears') drawGearBay(mesh, bay);
        else if (kind === 'rams') drawRamBay(mesh, bay);
        else if (kind === 'boiler') drawBoilerBay(context, bay);
        else if (kind === 'manifold') drawManifold(mesh, bay);
        else if (kind === 'cabinets') drawCabinetBay(context, bay);
        else {
            const radius = Math.min(x - 0.2, (lintel - sill) / 2 - 0.08);
            mesh.box('greasyIron', [-x + 0.08, sill, -z + 0.5], [x - 0.08, lintel, z - 0.5], ['top', 'bottom']);
            for (const facing of [0, 2] as const)
                mesh.withFrame({ position: [0, (facing ? -1 : 1) * (z - 0.52)], turns: facing }, () =>
                    drawGreatFan(mesh, [0, (sill + lintel) / 2], radius, { ...tempo, rate: tempo.rate * 3 }),
                );
        }

        const isBarred = kind === 'gears' || kind === 'rams' || kind === 'boiler';
        if (isBarred)
            for (const side of [-1, 1]) {
                for (let at = -x + 0.3; at < x - 0.2; at += 0.21)
                    mesh.box(
                        'greasyIron',
                        [at - 0.014, sill, side * z],
                        [at + 0.014, lintel, side * (z - 0.028)],
                        ['top', 'bottom'],
                    );
                mesh.box('greasyIron', [-x, 1.38, side * z], [x, 1.43, side * (z - 0.035)]);
            }
        // What feeds it, along both faces over the bay, and cables out of one box and into the next.
        for (const side of [-1, 1] as const) {
            let y = lintel + 0.35;
            for (let pipe = random.integer(1, 3); pipe > 0 && y < height - 0.3; pipe--) {
                const radius = random.pick([0.05, 0.08, 0.12]);
                const metal = random.pick(['rustDeep', 'rustBright', 'machineGreen'] as const);
                const across = side * (z + radius + 0.04);
                mesh.tube(metal, [-x, y, across], [x, y, across], radius, 7);
                y += radius * 2 + random.range(0.15, 0.5);
            }
            context.withDetail(`block-cables:${side}`, () => {
                const loose = context.random;
                for (let cable = loose.integer(2, 4); cable > 0; cable--) {
                    const [a, b] = [loose.range(-x, x), loose.range(-x, x)];
                    const from: Vec3 = [a, loose.range(lintel + 0.2, height - 0.2), side * (z + 0.08)];
                    const to: Vec3 = [b, loose.range(lintel + 0.05, lintel + 1), side * (z + 0.08)];
                    addSlackCable(mesh, from, to, {
                        sag: loose.range(0.2, 0.6),
                        radius: loose.range(0.012, 0.03),
                        line: 'hawser',
                    });
                }
            });
            for (const at of [-x * 0.7, x * 0.7]) anchors.push(mesh.toChunk([at, height - 0.3, side * (z + 0.05)]));
        }
        // Only one face of it is so far gone, so that it still tells as a growth.
        drawOutgrowth(context, [x, z], hashUnit(...placement.position) < 0.5 ? 1 : -1, height);
        const sounds = {
            gears: 'conveyor',
            rams: 'ram',
            boiler: 'stove',
            manifold: 'steamTrap',
            cabinets: 'transformer',
            blower: 'greatFan',
        } as const satisfies Record<PlantBlockKind, string>;
        context.addEmitter(sounds[kind], [0, 1.5, 0]);
        if (kind === 'rams') context.addBeat([0, sill, 0], tempo);
        // It stops the light of whatever burns behind it as a wall does.
        context.addWallCollider({ x0: -x, z0: -z, x1: x, z1: z });
    });
    return anchors;
};
