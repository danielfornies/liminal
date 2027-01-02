import { lerp } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addGlow, behaviorOf, type FixtureState } from '../elements/lighting';
import type { SlotInput } from '../MeshBatcher';
import { Skin } from '../Skin';
import { addShatteredGlass, addStruckPane, type PaneState } from './shatteredGlass';

/** What a station of the metro has where it was built lately: glass between the platform and the track, seats of bent steel, and light in lines. */

/** One length of the glass along a platform: a pane that stays, and a pair of doors. */
const gate = { each: 3, door: 1.7, sill: 0.12, head: 2.24, top: 2.58 } as const;

/** What has become of each of the panes and the doors of a platform, asked for one after another. */
export type PlatformDoorsWear = { cracked: number; broken: number; random: SeededRandom };

/**
 * The glass between a platform and the track, `long` along its frame's x round the middle, its doors shut, all but the pair at `open`, which
 * stands wide on nothing. It faces the platform, towards +z. A lamp runs along over it.
 */
export const addPlatformDoors = (
    context: ChunkContext,
    placement: PropPlacement,
    { long, open, lamps, wear }: { long: number; open?: number; lamps: FixtureState; wear: PlatformDoorsWear },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const { each, door, sill, head, top } = gate;
        const count = Math.floor(long / each);
        if (!count) return;

        const half = long / 2;
        const { cracked, broken, random } = wear;
        const pane = ([x0, x1]: Vec2, z: number): void => {
            const state = random.weighted<PaneState>({ whole: 1 - cracked - broken, cracked, broken });
            if (state !== 'broken') mesh.box('glass', [x0, sill, z - 0.006], [x1, head, z + 0.006], ['top', 'bottom']);
            if (state === 'whole') return;

            addStruckPane(context, { across: [x0 + 0.02, x1 - 0.02], up: [sill, head], out: z + 0.008, state }, random);
            if (state === 'broken') addShatteredGlass(context, [(x0 + x1) / 2, 0.55], random);
        };
        mesh.box('airframeGrey', [-half, head, -0.11], [half, top, 0.11]);
        mesh.box('metalDark', [-half, head + 0.09, 0.11], [half, top - 0.06, 0.116]);
        mesh.box('airframeGrey', [-half, 0, -0.06], [half, sill, 0.06]);
        const margin = (long - count * each) / 2;
        const solid = (x0: number, x1: number): void => {
            if (x1 - x0 > 0.02) context.addBoxCollider({ x0, z0: -0.1, x1, z1: 0.1 }, { bottom: 0, top });
        };
        for (const x of [-half + 0.03, half - 0.03])
            mesh.box('airframeGrey', [x - 0.03, 0, -0.07], [x + 0.03, head, 0.07]);
        if (margin > 0.15)
            for (const [x0, x1] of [
                [-half + 0.06, -half + margin],
                [half - margin, half - 0.06],
            ] as const)
                pane([x0, x1], 0);
        let from = -half;
        for (let module = 0; module < count; module++) {
            const start = -half + margin + module * each;
            const [a, b] = [start + (each - door) / 2, start + (each + door) / 2];
            for (const x of [a, b]) mesh.box('airframeGrey', [x - 0.035, 0, -0.08], [x + 0.035, head, 0.08]);
            pane([start, a - 0.035], 0);
            pane([b + 0.035, start + each], 0);
            const isOpen = module === open;
            const middle = (a + b) / 2;
            for (const side of [-1, 1]) {
                const slid = isOpen ? door / 2 - 0.1 : 0;
                const [near, far] = [middle + side * (0.01 + slid), middle + side * (door / 2 - 0.02 + slid)];
                const [x0, x1] = [Math.min(near, far), Math.max(near, far)];
                const z = -0.045;
                pane([x0 + 0.04, x1 - 0.04], z);
                for (const x of [x0 + 0.02, x1 - 0.02])
                    mesh.box('metalDark', [x - 0.02, sill, z - 0.014], [x + 0.02, head, z + 0.014]);
                mesh.box('metalDark', [x0, sill, z - 0.014], [x1, sill + 0.05, z + 0.014]);
            }
            if (isOpen) {
                solid(from, a + 0.1);
                from = b - 0.1;
            }
            // A lamp over each pair of doors, which would have blinked as they shut.
            mesh.box(
                isOpen ? 'signalAmber' : 'metalDark',
                [middle - 0.07, head + 0.11, 0.116],
                [middle + 0.07, head + 0.16, 0.122],
            );
        }
        solid(from, half);
        const strip = (slot: Parameters<typeof mesh.box>[0]): void =>
            mesh.box(slot, [-half, top, 0.02], [half, top + 0.03, 0.09]);
        if (lamps === 'dead') strip('metalPaint');
        else {
            const lights = Math.max(1, Math.round(long / 5));
            for (let light = 0; light < lights; light++) {
                const x = lerp(-half, half, (light + 0.5) / lights);
                context.addLight([x, top + 0.35, 0.5], { color: 0xf1f6ff, candela: 9, behavior: behaviorOf(lamps) });
            }
            strip({ material: 'tube', animation: behaviorOf(lamps) });
        }
    });

/** A column clad in steel, from a dark foot at `floor` up to `top`, with nothing else to it. */
export const addSteelColumn = (context: ChunkContext, at: Vec2, [floor, top]: Vec2): void => {
    context.mesh.cylinder('metalDark', at, 0.27, [floor, floor + 0.12], { segments: 28 });
    context.mesh.cylinder('terminalSteel', at, 0.285, [floor + 0.12, top], { segments: 28 });
    context.addCircleCollider(at, 0.32);
};

let bench: Skin | undefined;

/** Four seats of bent steel plate on one beam, full of small holes. */
const steelBench = (): Skin => {
    if (bench) return bench;

    const skin = new Skin();
    const curve: readonly Vec2[] = [
        [0.36, 0.4],
        [0.37, 0.435],
        [0.33, 0.452],
        [0.1, 0.44],
        [-0.02, 0.455],
        [-0.08, 0.52],
        [-0.13, 0.7],
        [-0.17, 0.84],
        [-0.2, 0.855],
    ];
    for (let seat = 0; seat < 4; seat++) {
        const x = (seat - 1.5) * 0.56;
        for (const [proud, way] of [
            [0.004, 1],
            [-0.004, -1],
        ])
            skin.sheet(
                'airframeBare',
                curve.map(([z, y]) => [-0.245, 0, 0.245].map((side): Vec3 => [x + side, y + proud, z])),
                { towards: [0, way, way * 0.7] },
            );
        for (let row = 0; row < 7; row++)
            for (let hole = 0; hole < 9; hole++) {
                const [hx, hz] = [x - 0.18 + hole * 0.045, 0.06 + row * 0.038];
                const y = lerp(0.44, 0.452, (hz - 0.1) / 0.23) + 0.006;
                skin.face(
                    'metalDark',
                    [
                        [hx - 0.009, y, hz - 0.009],
                        [hx + 0.009, y, hz - 0.009],
                        [hx + 0.009, y, hz + 0.009],
                        [hx - 0.009, y, hz + 0.009],
                    ],
                    [0, 1, 0],
                );
            }
        skin.box('metalDark', [x - 0.02, 0.36, -0.08], [x + 0.02, 0.43, 0.24]);
    }
    skin.rod('metalDark', [-1.1, 0.35, 0.06], [1.1, 0.35, 0.06], [0.035, 0.035], 12);
    for (const x of [-0.8, 0.8]) {
        skin.rod('metalDark', [x, 0.02, 0.06], [x, 0.35, 0.06], [0.035, 0.035], 12);
        skin.rod('metalDark', [x, 0, 0.06], [x, 0.025, 0.06], [0.1, 0.1], 16);
    }
    bench = skin;
    return skin;
};

/** A bench of four steel seats, its back to −z. */
export const addSteelBench = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        steelBench().drawIn(context.mesh, 'steelBench');
        context.addBoxCollider({ x0: -1.14, z0: -0.2, x1: 1.14, z1: 0.38 }, { bottom: 0, top: 0.85 });
        context.addSeat([0, 0.45, 0.1], { span: 0.8 });
    });

/** A long lamp hung level from the roof, `long` along its frame's x: a slim case, and light along the whole foot of it. */
export const addLineLamp = (
    context: ChunkContext,
    placement: PropPlacement,
    { long, height, roof, state }: { long: number; height: number; roof: number; state: FixtureState },
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = long / 2;
        mesh.box('metalDark', [-half, height, -0.04], [half, height + 0.07, 0.04]);
        for (const x of [-half + 0.3, half - 0.3])
            mesh.tube('metalDark', [x, height + 0.07, 0], [x, roof, 0], 0.006, 5);
        const strip = (slot: Parameters<typeof mesh.box>[0]): void =>
            mesh.box(slot, [-half + 0.01, height - 0.012, -0.03], [half - 0.01, height, 0.03], ['top']);
        if (state === 'dead') strip('metalPaint');
        else
            addGlow(
                context,
                'tube',
                { behavior: behaviorOf(state), lightPosition: [0, height - 0.25, 0], candela: 14 },
                strip,
            );
    });

/** One side of a gate in a station built lately: a slim steel cabinet with a line of light along its shoulder, its glass leaf drawn back into it. Where it has been `struck` that is mostly on the floor. */
export const addGlassGate = (
    context: ChunkContext,
    placement: PropPlacement,
    lamp: 'green' | 'red' | 'dead',
    struck?: SeededRandom,
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.roundedBox('airframeGrey', [-0.09, 0.06, -0.8], [0.09, 1, 0.8], 0.04, 1);
        mesh.box('metalDark', [-0.07, 0, -0.74], [0.07, 0.06, 0.74], ['bottom']);
        if (struck) {
            mesh.withFrame({ position: [0.106, 0], turns: 1 }, () =>
                addStruckPane(context, { across: [-0.3, 0.32], up: [0.2, 1.62], out: 0, state: 'broken' }, struck),
            );
            addShatteredGlass(context, [0.45, 0], struck);
        } else mesh.box('glass', [0.1, 0.2, -0.32], [0.112, 1.62, 0.3]);
        mesh.box('metalDark', [0.085, 0.16, 0.28], [0.13, 1.64, 0.32]);
        // Where a card was held against it, at either end.
        for (const end of [-1, 1])
            mesh.orientedBox('screen', [0, 1.005, end * 0.62], [0.13, 0.012, 0.2], [0, 0, 0], 0.004);
        const line = (slot: Parameters<typeof mesh.box>[0]): void => {
            for (const side of [-1, 1])
                mesh.box(slot, [side * 0.091 - 0.003, 0.93, -0.72], [side * 0.091 + 0.003, 0.945, 0.72]);
        };
        if (lamp === 'dead') line('metalDark');
        else
            addGlow(
                context,
                lamp === 'green' ? 'ledGreen' : 'signalRed',
                { lightPosition: [0, 1.2, 0], candela: 0.7 },
                line,
            );
        context.addBoxCollider({ x0: -0.11, z0: -0.8, x1: 0.13, z1: 0.8 }, { bottom: 0, top: 1.1 });
    });

/** A machine for tickets in a station built lately: a steel slab with one great screen in it, leaning back, and a slot under that. */
export const addTouchMachine = (context: ChunkContext, placement: PropPlacement, isAwake: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.roundedBox('metalDark', [-0.42, 0, -0.3], [0.42, 2.05, 0.18], 0.03, 1);
        mesh.roundedBox('airframeGrey', [-0.38, 0.08, 0.1], [0.38, 1.98, 0.22], 0.02, 1);
        const face = (slot: Parameters<typeof mesh.box>[0]): void =>
            mesh.box(slot, [-0.3, 1.02, 0.22], [0.3, 1.7, 0.226]);
        mesh.box('screen', [-0.33, 0.99, 0.216], [0.33, 1.73, 0.223]);
        if (isAwake) addGlow(context, 'screenGlow', { lightPosition: [0, 1.4, 0.7], candela: 2.6 }, face);
        mesh.box('metalDark', [-0.24, 0.5, 0.2], [0.24, 0.72, 0.226]);
        mesh.box('screen', [0.12, 0.82, 0.216], [0.28, 0.94, 0.228]);
        mesh.box('paintBlue', [-0.38, 1.82, 0.216], [0.38, 1.94, 0.226]);
        context.addBoxCollider({ x0: -0.42, x1: 0.42, z0: -0.3, z1: 0.24 });
    });

/** The side of an escalator in a station built lately: how high its steel stands, its glass and its black rail, and how far the rail turns out past each end. */
const balustrade = { skirt: 0.24, glass: 0.9, rail: 0.95, pane: 1.25, turn: 0.33 } as const;

/**
 * A side between two escalators from its `foot` up to its `head`: a low wall of steel, glass over it with a black rail round the edge, and
 * a line of light along under the rail. `broken` is the share of its panes that are gone. It is drawn, and stops nobody by itself.
 */
export const addGlassBalustrade = (
    context: ChunkContext,
    { foot, head }: { foot: Vec3; head: Vec3 },
    { lamps, broken, random }: { lamps: FixtureState; broken: number; random: SeededRandom },
): void => {
    const { mesh } = context;
    const { skirt, glass, rail, pane, turn } = balustrade;
    const long = Math.hypot(head[0] - foot[0], head[2] - foot[2]);
    const [alongX, alongZ] = [(head[0] - foot[0]) / long, (head[2] - foot[2]) / long];
    /** A point of its side: so far along from the foot, so high over its foot line, and so far out of its middle. */
    const at = (along: number, up: number, out = 0): Vec3 => [
        foot[0] + alongX * along - alongZ * out,
        foot[1] + Math.max(0, Math.min(1, along / long)) * (head[1] - foot[1]) + up,
        foot[2] + alongZ * along + alongX * out,
    ];
    const band = (slot: SlotInput, [from, to]: Vec2, [low, high]: Vec2, half: number): void => {
        for (const side of [-1, 1])
            mesh.quad(
                slot,
                [
                    at(from, low, side * half),
                    at(to, low, side * half),
                    at(to, high, side * half),
                    at(from, high, side * half),
                ],
                [-alongZ * side, 0, alongX * side],
            );
    };
    const top = (slot: SlotInput, high: number, half: number): void =>
        mesh.quad(
            slot,
            [at(0, high, -half), at(long, high, -half), at(long, high, half), at(0, high, half)],
            [0, 1, 0],
        );
    band('airframeGrey', [0, long], [0, skirt], 0.07);
    top('airframeGrey', skirt, 0.07);
    band('metalDark', [0, long], [0, 0.035], 0.074);
    const panes = Math.max(1, Math.round(long / pane));
    for (let index = 0; index < panes; index++) {
        const [from, to] = [(index / panes) * long + 0.006, ((index + 1) / panes) * long - 0.006];
        if (!random.chance(broken)) {
            band('glass', [from, to], [skirt, glass], 0.006);
            continue;
        }
        // What is left of it stands in the steel, like teeth.
        for (let tooth = from; tooth < to - 0.05; ) {
            const wide = Math.min(to - tooth, random.range(0.07, 0.22));
            const peak = random.range(0.03, 0.2);
            const points = [
                at(tooth, skirt),
                at(tooth + wide, skirt),
                at(tooth + wide * random.next(), skirt + peak),
            ] as const;
            for (const side of [-1, 1]) mesh.triangle('glass', points, [-alongZ * side, 0, alongX * side]);
            tooth += wide;
        }
    }
    if (lamps === 'dead') band('metalPaint', [0, long], [glass - 0.012, glass + 0.012], 0.02);
    else band({ material: 'tube', animation: behaviorOf(lamps) }, [0, long], [glass - 0.012, glass + 0.012], 0.02);
    // The rail runs on level past either end, and round down into the steel.
    const middle = (rail + 0.06) / 2;
    const round = (end: number, way: number): Vec3[] =>
        Array.from({ length: 9 }, (_, step) => {
            const angle = (step / 8) * Math.PI;
            return at(end + way * Math.sin(angle) * turn, middle + Math.cos(angle) * (rail - middle));
        });
    const line = [...round(0, -1).reverse(), ...round(long, 1)];
    for (let index = 1; index < line.length; index++) mesh.tube('rubber', line[index - 1], line[index], 0.04, 8, true);
    // The steel its rail runs back into, past either end.
    for (const [from, to] of [
        [-turn * 0.8, 0],
        [long, long + turn * 0.8],
    ] as const) {
        band('airframeGrey', [from, to], [0, skirt], 0.07);
        const corners = [at(from, skirt, -0.07), at(to, skirt, -0.07), at(to, skirt, 0.07), at(from, skirt, 0.07)];
        mesh.quad('airframeGrey', corners as [Vec3, Vec3, Vec3, Vec3], [0, 1, 0]);
    }
};

/** A hoarding in a station built lately: a flat case with light behind the whole of its face, and nothing on it. Where it is `struck` the face is mostly gone. */
export const addLightHoarding = (
    context: ChunkContext,
    placement: PropPlacement,
    {
        width,
        bottom,
        tall,
        lamps,
        struck,
    }: {
        width: number;
        bottom: number;
        tall: number;
        lamps: FixtureState;
        struck?: SeededRandom;
    },
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [half, top] = [width / 2, bottom + tall];
        mesh.box('metalDark', [-half - 0.03, bottom - 0.03, -0.14], [half + 0.03, top + 0.03, 0.03], ['n']);
        const isLit = lamps !== 'dead' && !struck;
        const face = isLit ? ({ material: 'hoardingLight', animation: behaviorOf(lamps) } as const) : 'paintCream';
        mesh.quad(
            face,
            [
                [-half, bottom, 0.033],
                [half, bottom, 0.033],
                [half, top, 0.033],
                [-half, top, 0.033],
            ],
            [0, 0, 1],
        );
        if (struck)
            addStruckPane(context, { across: [-half, half], up: [bottom, top], out: 0.045, state: 'broken' }, struck);
    });
