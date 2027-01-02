import type { WearState } from '../../design/wear';
import { lerp } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { Skin } from '../Skin';

/** What is between the door of an airport and its gates: the desks, the line before them, and where everything goes through the machine. Nothing in it says anything. */

/** One desk of a rank with the belt beside it, and how far a rank reaches back from its front, its own belt along behind included. */
export const checkIn = { each: 1.72, deep: 2.6, head: 2.75 } as const;

const ranks = new Map<number, Skin>();

const drawDesk = (skin: Skin, x: number): void => {
    const desk = x - 0.33;
    // The desk, its front drawn in at the foot, a shelf to lean on, and a screen for whoever sat behind it.
    skin.sheet(
        'terminalSteel',
        [
            [0.02, -0.1],
            [0.12, -0.02],
            [0.92, 0],
            [1.1, -0.02],
        ].map(([y, z]) => [-0.48, 0.48].map((side): Vec3 => [desk + side, y, z])),
        { towards: [0, 0, 1] },
    );
    for (const side of [-1, 1])
        skin.box('terminalSteel', [desk + side * 0.48 - 0.015, 0.02, -0.68], [desk + side * 0.48 + 0.015, 1.1, -0.02]);
    skin.box('gateSeat', [desk - 0.52, 1.1, -0.34], [desk + 0.52, 1.135, 0.05]);
    skin.box('metalPaint', [desk - 0.48, 0.74, -0.7], [desk + 0.48, 0.775, -0.3]);
    skin.rod('metalDark', [desk + 0.2, 0.77, -0.46], [desk + 0.2, 0.9, -0.46], [0.02, 0.02], 8);
    skin.box('screen', [desk - 0.03, 0.88, -0.45], [desk + 0.43, 1.16, -0.42]);
    // The chair, pushed back from it.
    skin.rod('metalDark', [desk, 0.05, -1.05], [desk, 0.44, -1.05], [0.025, 0.025], 8);
    for (let leg = 0; leg < 5; leg++) {
        const angle = (leg / 5) * Math.PI * 2;
        skin.rod(
            'metalDark',
            [desk, 0.08, -1.05],
            [desk + Math.cos(angle) * 0.25, 0.04, -1.05 + Math.sin(angle) * 0.25],
            [0.018, 0.014],
            6,
        );
    }
    skin.box('gateSeat', [desk - 0.21, 0.44, -1.26], [desk + 0.21, 0.5, -0.86]);
    skin.box('gateSeat', [desk - 0.19, 0.58, -1.3], [desk + 0.19, 0.95, -1.25]);

    // The scale, and the belt that takes what is put on it through to the one behind.
    const belt = x + 0.52;
    skin.box('terminalSteel', [belt - 0.32, 0.02, -1.5], [belt + 0.32, 0.26, 0.12]);
    skin.box('rubber', [belt - 0.27, 0.26, -1.5], [belt + 0.27, 0.285, 0.08]);
    for (const z of [-0.62, -0.06])
        skin.box('metalPaint', [belt - 0.27, 0.285, z - 0.012], [belt + 0.27, 0.29, z + 0.012]);
    for (const side of [-1, 1])
        skin.box('terminalSteel', [belt + side * 0.3 - 0.02, 0.26, -1.5], [belt + side * 0.3 + 0.02, 0.42, -0.62]);
};

/** A rank of `count` desks facing +z, their belts, the long belt behind them that runs away through a curtain, and the beam over them with a screen to each. */
const checkInRank = (count: number): Skin => {
    const known = ranks.get(count);
    if (known) return known;

    const skin = new Skin();
    const half = (count * checkIn.each) / 2;
    for (let desk = 0; desk < count; desk++) drawDesk(skin, -half + (desk + 0.5) * checkIn.each);
    const [near, far] = [-1.56, -2.46];
    skin.box('terminalSteel', [-half, 0.05, far], [half, 0.3, near]);
    skin.box('rubber', [-half, 0.3, far + 0.08], [half, 0.325, near - 0.08]);
    skin.box('terminalSteel', [-half, 0.3, far], [half, 0.62, far + 0.05]);
    // The hatch everything went through, its flaps hanging still.
    skin.box('terminalSteel', [half - 0.5, 0.3, far - 0.04], [half, 1.15, far + 0.06]);
    skin.box('terminalSteel', [half - 0.5, 0.3, near - 0.06], [half, 1.15, near + 0.04]);
    skin.box('terminalSteel', [half - 0.5, 1.1, far - 0.04], [half, 1.18, near + 0.04]);
    for (let flap = 0; flap < 7; flap++) {
        const [a, b] = [flap, flap + 0.94].map((share) => lerp(far + 0.08, near - 0.08, share / 7));
        skin.box('rubber', [half - 0.5, 0.34, a], [half - 0.485, 1.1, b]);
    }
    for (const x of [-half + 0.06, half - 0.06])
        skin.rod('terminalSteel', [x, 0, -0.84], [x, checkIn.head + 0.2, -0.84], [0.05, 0.05], 16);
    skin.box('metalDark', [-half, checkIn.head - 0.28, -0.94], [half, checkIn.head + 0.22, -0.76]);
    for (let desk = 0; desk < count; desk++) {
        const x = -half + (desk + 0.5) * checkIn.each;
        skin.box('screen', [x - 0.72, checkIn.head - 0.2, -0.765], [x + 0.72, checkIn.head + 0.14, -0.75]);
    }
    ranks.set(count, skin);
    return skin;
};

/** A rank of desks where bags were handed over, facing +z. One screen may have been left `awake`, with nothing on it. */
export const addCheckIn = (
    context: ChunkContext,
    placement: PropPlacement,
    { count, awake }: { count: number; awake?: number },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        checkInRank(count).drawIn(mesh, `checkIn:${count}`);
        const half = (count * checkIn.each) / 2;
        if (awake !== undefined) {
            const x = -half + (awake + 0.5) * checkIn.each;
            addGlow(context, 'screenGlow', { lightPosition: [x, checkIn.head - 0.1, -0.2], candela: 3.4 }, (slot) =>
                mesh.box(slot, [x - 0.7, checkIn.head - 0.18, -0.752], [x + 0.7, checkIn.head + 0.12, -0.745]),
            );
        }
        for (let desk = 0; desk < count; desk++) {
            const x = -half + (desk + 0.5) * checkIn.each;
            context.addBoxCollider({ x0: x - 0.84, z0: -0.7, x1: x + 0.18, z1: 0.05 }, { bottom: 0, top: 1.15 });
            context.addBoxCollider({ x0: x + 0.2, z0: -1.55, x1: x + 0.84, z1: 0.12 }, { bottom: 0, top: 0.45 });
        }
        context.addBoxCollider({ x0: -half, z0: -2.5, x1: half, z1: -1.5 }, { bottom: 0, top: 0.65 });
    });

const post: readonly [number, number] = [0.032, 0.94];

/** A post with a belt drawn out of its head from each of `points` to the next. Where the belt is down, the post it came from still stands. */
export const addStanchions = (
    context: ChunkContext,
    points: readonly Vec2[],
    { state, random }: { state: WearState; random: SeededRandom },
): void => {
    const { mesh } = context;
    const [radius, high] = post;
    const down = { kept: 0, tired: 0.06, left: 0.25, wrecked: 0.5 }[state];
    for (const [index, at] of points.entries()) {
        mesh.cylinder('metalDark', at, 0.17, [0, 0.03], { segments: 20 });
        mesh.cylinder('metalDark', at, radius, [0.03, high], { segments: 12 });
        mesh.cylinder('rubber', at, 0.042, [high, high + 0.045], { segments: 12 });
        context.addCircleCollider(at, 0.06, { bottom: 0, top: 1 });
        const next = points[index + 1];
        if (!next || random.chance(down)) continue;

        const length = Math.hypot(next[0] - at[0], next[1] - at[1]);
        const yaw = Math.atan2(next[0] - at[0], next[1] - at[1]);
        mesh.orientedBox(
            'queueBelt',
            [(at[0] + next[0]) / 2, high - 0.035, (at[1] + next[1]) / 2],
            [0.003, 0.05, length],
            [0, yaw, 0],
        );
        context.addSegmentCollider(at, next, 0.03, { bottom: 0.6, top: 1 });
    }
};

/** How much floor a machine takes: its width and its length along z, tables and all. */
export const screeningSize: Vec2 = [1, 7.2];

let screeningSkin: Skin | undefined;

/** The machine that looked into every bag, its tunnel along z: tables of rollers before and after it, flaps at both its mouths and a screen on its shoulder. */
const screening = (): Skin => {
    if (screeningSkin) return screeningSkin;

    const skin = new Skin();
    const [half, long] = [0.44, 1.1];
    skin.box('terminalSteel', [-half, 0.12, -long], [half, 0.72, long]);
    skin.box('terminalSteel', [-half, 1.28, -long], [half, 1.52, long]);
    for (const side of [-1, 1]) {
        const [a, b] = [side * (half - 0.07), side * half];
        skin.box('terminalSteel', [Math.min(a, b), 0.72, -long], [Math.max(a, b), 1.28, long]);
        skin.box(
            'gateSeat',
            [Math.min(side * half, side * (half + 0.006)), 0.2, -long + 0.1],
            [Math.max(side * half, side * (half + 0.006)), 0.62, long - 0.1],
        );
    }
    for (const end of [-1, 1])
        for (let flap = 0; flap < 6; flap++) {
            const [x0, x1] = [flap, flap + 0.93].map((share) => lerp(-half + 0.08, half - 0.08, share / 6));
            skin.box('rubber', [x0, 0.75, end * (long - 0.06) - 0.006], [x1, 1.28, end * (long - 0.06) + 0.006]);
        }
    skin.rod('metalDark', [half - 0.1, 1.5, 0.3], [half - 0.1, 1.72, 0.3], [0.025, 0.025], 8);
    skin.box('metalDark', [half - 0.13, 1.62, 0.02], [half - 0.07, 1.98, 0.58]);
    for (const [from, to] of [
        [-3.5, -long],
        [long, 3.6],
    ]) {
        for (const x of [-0.4, 0.4]) skin.box('terminalSteel', [x - 0.02, 0.62, from], [x + 0.02, 0.76, to]);
        for (let z = from + 0.08; z < to - 0.03; z += 0.14)
            skin.rod('airframeBare', [-0.38, 0.71, z], [0.38, 0.71, z], [0.03, 0.03], 8);
        for (const z of [from + 0.25, to - 0.25])
            for (const x of [-0.36, 0.36]) skin.rod('terminalSteel', [x, 0, z], [x, 0.63, z], [0.025, 0.025], 8);
    }
    screeningSkin = skin;
    return skin;
};

/** A grey tray, as they come out of the machine, at `z` along the rollers. A few stand in a stack. */
const addTrays = ({ mesh }: ChunkContext, z: number, count: number, random: SeededRandom): void => {
    for (let tray = 0; tray < count; tray++) {
        const y = 0.745 + tray * 0.045;
        const yaw = random.range(-0.06, 0.06);
        mesh.withFrame({ position: [0, z], turns: 0, pose: { yaw } }, () => {
            mesh.box('screeningTray', [-0.3, y, -0.21], [0.3, y + 0.012, 0.21]);
            for (const side of [-1, 1]) {
                mesh.box('screeningTray', [side * 0.3 - 0.008, y, -0.21], [side * 0.3 + 0.008, y + 0.1, 0.21]);
                mesh.box('screeningTray', [-0.3, y, side * 0.21 - 0.008], [0.3, y + 0.1, side * 0.21 + 0.008]);
            }
        });
    }
};

/** A machine for bags, with trays on its rollers, one of them still holding what somebody took off to go through: a pair of shoes. */
export const addScreening = (
    context: ChunkContext,
    placement: PropPlacement,
    { isAwake, random }: { isAwake: boolean; random: SeededRandom },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        screening().drawIn(mesh, 'screening');
        const face = (slot: Parameters<typeof mesh.box>[0]): void =>
            mesh.box(slot, [0.37, 1.65, 0.05], [0.376, 1.95, 0.55]);
        const other = (slot: Parameters<typeof mesh.box>[0]): void =>
            mesh.box(slot, [0.304, 1.65, 0.05], [0.31, 1.95, 0.55]);
        if (isAwake) addGlow(context, 'screenGlow', { lightPosition: [0.9, 1.7, 0.3], candela: 2 }, face);
        else face('screen');
        other('screen');
        addTrays(context, -2.9, random.integer(3, 7), random);
        addTrays(context, 2.1, 1, random);
        for (const side of [-0.09, 0.09]) {
            mesh.roundedBox('grandLeatherBlack', [side - 0.045, 0.765, 1.97], [side + 0.045, 0.8, 2.25], 0.02, 1);
            mesh.roundedBox('grandLeatherBlack', [side - 0.04, 0.79, 1.97], [side + 0.04, 0.85, 2.1], 0.02, 1);
        }
        context.addBoxCollider({ x0: -0.46, z0: -3.5, x1: 0.46, z1: 3.6 }, { bottom: 0, top: 1.55 });
    });

/** The arch people walked through one at a time, across x: two slabs and a beam over a way `wide` enough for one. Its lamp is still green. */
export const archWide = 0.86;
export const addArch = (context: ChunkContext, placement: PropPlacement, isAwake: boolean): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const half = archWide / 2;
        for (const side of [-1, 1]) {
            const [a, b] = [side * half, side * (half + 0.13)];
            mesh.roundedBox('terminalSteel', [Math.min(a, b), 0, -0.3], [Math.max(a, b), 2.12, 0.3], 0.03, 1);
            context.addBoxCollider({ x0: Math.min(a, b), z0: -0.3, x1: Math.max(a, b), z1: 0.3 });
        }
        mesh.roundedBox('terminalSteel', [-half - 0.13, 2.1, -0.3], [half + 0.13, 2.34, 0.3], 0.03, 1);
        mesh.box('rubberFloor', [-half, 0, -0.3], [half, 0.012, 0.3]);
        const lamp = (slot: Parameters<typeof mesh.box>[0]): void =>
            mesh.box(slot, [-0.16, 2.2, 0.3], [0.16, 2.235, 0.306]);
        if (isAwake) addGlow(context, 'signalGreen', { lightPosition: [0, 2.1, 0.6], candela: 1.4 }, lamp);
        else lamp('screen');
    });

/** A screen of milky glass from `from` to `to` along x, higher than a head, in steel. */
export const addScreen = (context: ChunkContext, from: number, to: number): void => {
    if (to - from < 0.3) return;

    const { mesh } = context;
    const bays = Math.max(1, Math.round((to - from) / 1.5));
    for (let bay = 0; bay < bays; bay++) {
        const [a, b] = [bay, bay + 1].map((share) => lerp(from, to, share / bays));
        mesh.box('frostedGlass', [a + 0.02, 0.12, -0.012], [b - 0.02, 2.2, 0.012]);
        for (const x of [a, b]) mesh.box('terminalSteel', [x - 0.02, 0, -0.03], [x + 0.02, 2.22, 0.03]);
    }
    mesh.box('terminalSteel', [from, 2.2, -0.03], [to, 2.24, 0.03]);
    context.addBoxCollider({ x0: from, z0: -0.05, x1: to, z1: 0.05 });
};

/** A machine to do it all yourself at: a slim post with a screen leaning back at the height of a chest, facing +z, mostly asleep. */
export const addKiosk = (context: ChunkContext, placement: PropPlacement, isAwake: boolean): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        mesh.roundedBox('metalDark', [-0.24, 0, -0.22], [0.24, 0.03, 0.2], 0.01, 1);
        mesh.roundedBox('terminalSteel', [-0.2, 0.03, -0.14], [0.2, 1.12, 0.08], 0.03, 1);
        mesh.orientedBox('metalDark', [0, 1.34, -0.03], [0.46, 0.5, 0.06], [-0.32, 0, 0], 0.02);
        const face = (slot: Parameters<typeof mesh.orientedBox>[0]): void =>
            mesh.orientedBox(slot, [0, 1.35, 0.001], [0.4, 0.43, 0.006], [-0.32, 0, 0]);
        if (isAwake) addGlow(context, 'screenGlow', { lightPosition: [0, 1.45, 0.45], candela: 1.8 }, face);
        else face('screen');
        mesh.box('metalDark', [-0.11, 0.86, 0.08], [0.11, 0.875, 0.12]);
        context.addBoxCollider({ x0: -0.24, z0: -0.22, x1: 0.24, z1: 0.2 }, { bottom: 0, top: 1.6 });
    });
