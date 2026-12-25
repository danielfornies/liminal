import type { PropPlacement, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { cabinetPlinth } from './officeHallProps';

/** What the halls of the school that are each made of one thing are made of: lockers, gilt names, one table, dinner. */

/** One locker, front on: how wide, and how high. */
export const lockerFace: Vec2 = [0.4, 2];

/** A locker standing open in the face of a block of them, facing +z: its door swung back, and light coming out of it. */
export const addLitLocker = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [half, foot, top] = [
            lockerFace[0] / 2 - 0.015,
            cabinetPlinth + 0.04,
            cabinetPlinth + lockerFace[1] - 0.04,
        ];
        mesh.box('bulbWarm', [-half, foot, 0.002], [half, top, 0.006], ['bottom']);
        mesh.box('metalDark', [-half, 1.62, 0.006], [half, 1.635, 0.02]);
        for (const side of [-1, 1])
            mesh.box('metalDark', [side * half - 0.012, foot, 0], [side * half + 0.012, top, 0.022]);
        const swing = 1.25;
        mesh.orientedBox(
            'locker',
            [-half - Math.cos(swing) * half, (foot + top) / 2, Math.sin(swing) * half + 0.02],
            [half * 2, top - foot, 0.02],
            [0, swing, 0],
        );
        context.addLight([0, 1.2, 0.35], { color: 0xffd08a, candela: 9, behavior: steadyLight });
    });

/** One honours board: how wide, and how high. */
export const boardFace: Vec2 = [2.4, 1.6];

/** An honours board flat on its wall at `height`, facing +z, in a frame of oak: names in gilt, or nobody's yet. */
export const addHonoursBoard = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    { blank = false }: { blank?: boolean } = {},
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [wide, high] = boardFace;
        mesh.withFrame(
            { position: [-wide / 2, 0], turns: 0 },
            () => {
                mesh.box(blank ? 'deskWalnut' : 'honoursBoard', [0, 0, 0], [wide, high, 0.04], ['n']);
                for (const y of [0, high - 0.05]) mesh.box('deskOak', [0, y, 0.04], [wide, y + 0.05, 0.065], ['n']);
                for (const x of [0, wide - 0.05])
                    mesh.box('deskOak', [x, 0.05, 0.04], [x + 0.05, high - 0.05, 0.065], ['n']);
            },
            height,
        );
    });

/** One stretch of a table that runs in a ring round `center`: between `radii`, and from one angle to another. */
export const addRingTable = (context: ChunkContext, center: Vec2, radii: Vec2, [from, to]: Vec2): void => {
    const { mesh } = context;
    const steps = Math.max(3, Math.ceil((to - from) * 9));
    const angles = Array.from({ length: steps + 1 }, (_, step) => from + ((to - from) * step) / steps);
    const at = (radius: number, angle: number): Vec2 => [
        center[0] + Math.cos(angle) * radius,
        center[1] + Math.sin(angle) * radius,
    ];
    const outline = [
        ...angles.map((angle) => at(radii[1], angle)),
        ...[...angles].reverse().map((angle) => at(radii[0], angle)),
    ];
    mesh.prism('laminate', outline, [0.72, 0.76]);
    for (const angle of angles.filter((_, step) => step % 3 === 1))
        for (const radius of [radii[0] + 0.12, radii[1] - 0.12]) {
            const [x, z] = at(radius, angle);
            mesh.tube('chrome', [x, 0, z], [x, 0.72, z], 0.022, 8);
        }
    for (let step = 0; step < steps; step++)
        context.addPolygonCollider(
            [
                at(radii[0], angles[step]),
                at(radii[1], angles[step]),
                at(radii[1], angles[step + 1]),
                at(radii[0], angles[step + 1]),
            ],
            { top: 0.76 },
        );
};

/** A dinner on its tray, at `position` on a table `height` high: a plate, a cup, a fork, and something round. */
export const addDinnerTray = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.mesh.withFrame(
        placement,
        () => {
            const { mesh } = context;
            mesh.box('plasticYellow', [-0.2, 0, -0.14], [0.2, 0.014, 0.14], ['bottom']);
            mesh.cylinder('porcelain', [-0.03, 0], 0.075, [0.014, 0.03], { segments: 14, topRadius: 0.11 });
            mesh.cylinder('leaf', [-0.03, 0], 0.05, [0.03, 0.05], { segments: 10, topRadius: 0.02 });
            mesh.cylinder('porcelain', [0.14, -0.07], 0.035, [0.014, 0.095], { segments: 9 });
            mesh.box('chrome', [0.115, 0.014, 0], [0.127, 0.019, 0.12], ['bottom']);
        },
        height,
    );
