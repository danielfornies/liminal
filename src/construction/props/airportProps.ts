import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { flickeringLight, steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';

/** What an airport is furnished with. Nothing in it has a name, a number or an arrow on it. */

/** How much floor a row of `count` seats takes, back to back, along its frame's x and z. */
export const seatRowSize = (count: number): Vec2 => [count * 0.62 + 0.2, 1.5];

/** A row of `count` seats on one beam, and as many at their backs, in black on chrome. */
export const addSeatRow = (context: ChunkContext, placement: PropPlacement, count: number, cloth: MaterialKey): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const half = (count * 0.62) / 2;
        mesh.box('metalDark', [-half, 0.3, -0.05], [half, 0.37, 0.05]);
        for (const x of [-half + 0.35, half - 0.35]) {
            mesh.box('chrome', [x - 0.03, 0.03, -0.05], [x + 0.03, 0.3, 0.05]);
            mesh.box('chrome', [x - 0.03, 0, -0.5], [x + 0.03, 0.035, 0.5]);
        }
        for (const face of [1, -1])
            for (let seat = 0; seat < count; seat++) {
                const x = -half + (seat + 0.5) * 0.62;
                const z = (value: number) => value * face;
                const box = (material: MaterialKey, [y0, y1]: Vec2, [near, far]: Vec2, wide: number) =>
                    mesh.box(
                        material,
                        [x - wide, y0, Math.min(z(near), z(far))],
                        [x + wide, y1, Math.max(z(near), z(far))],
                    );
                box(cloth, [0.38, 0.45], [0.12, 0.62], 0.27);
                mesh.orientedBox(cloth, [x, 0.7, z(0.1)], [0.27, 0.27, 0.03], [face * -0.16, 0, 0]);
            }
        for (let arm = 0; arm <= count; arm++) {
            const x = -half + arm * 0.62;
            for (const face of [1, -1]) {
                mesh.box('chrome', [x - 0.02, 0.37, face * 0.34 - 0.02], [x + 0.02, 0.62, face * 0.34 + 0.02]);
                mesh.box('rubber', [x - 0.025, 0.62, face * 0.36 - 0.17], [x + 0.025, 0.65, face * 0.36 + 0.17]);
            }
        }
        context.addBoxCollider({ x0: -half - 0.03, z0: -0.66, x1: half + 0.03, z1: 0.66 }, { bottom: 0, top: 0.95 });
    });

export const gateDeskSize: Vec2 = [2.6, 1];

/** The desk at a gate, its front at +z: a counter, two screens with nothing on them, and a board on a pole behind. One is still awake. */
export const addGateDesk = (context: ChunkContext, placement: PropPlacement, isAwake: boolean): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        mesh.box('metalPaint', [-1.2, 0, 0], [1.2, 1.02, 0.42], ['bottom']);
        mesh.box('metalDark', [-1.27, 1.02, -0.12], [1.27, 1.07, 0.47]);
        for (const x of [-0.55, 0.55]) {
            mesh.box('metalDark', [x - 0.03, 1.07, 0.14], [x + 0.03, 1.2, 0.2]);
            mesh.box('metalDark', [x - 0.25, 1.17, 0.14], [x + 0.25, 1.5, 0.18]);
        }
        const face = (slot: Parameters<typeof mesh.box>[0]) => mesh.box(slot, [0.32, 1.19, 0.132], [0.78, 1.48, 0.14]);
        if (isAwake) addGlow(context, 'screenGlow', { lightPosition: [0.55, 1.35, -0.25], candela: 1.6 }, face);
        else face('screen');
        for (const x of [-0.9, 0.9]) mesh.tube('metalDark', [x, 0, -0.45], [x, 3.1, -0.45], 0.03, 7);
        mesh.box('screen', [-1.15, 2.35, -0.5], [1.15, 3.1, -0.42]);
        if (isAwake)
            addGlow(context, 'signalAmber', { lightPosition: [0, 2.3, 0], candela: 2.2 }, (slot) =>
                mesh.box(slot, [-1.05, 2.41, -0.418], [1.05, 2.43, -0.412]),
            );
        context.addBoxCollider({ x0: -1.27, z0: -0.5, x1: 1.27, z1: 0.47 });
    });

/** A moving walkway `length` along its frame's x that has stopped: a ribbed belt between two sides of glass, a black rail over each. */
export const walkwayWidth = 1.7;
export const addWalkway = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const half = length / 2;
        const side = walkwayWidth / 2;
        mesh.level('rubberFloor', { x0: -half, z0: -side + 0.18, x1: half, z1: side - 0.18 }, 0.012);
        for (const end of [-1, 1]) {
            const [a, b] = [end * (half - 0.55), end * half];
            mesh.level(
                'wornSteel',
                { x0: Math.min(a, b), z0: -side + 0.18, x1: Math.max(a, b), z1: side - 0.18 },
                0.016,
            );
            mesh.level(
                'paintYellow',
                { x0: end * (half - 0.58) - 0.03, z0: -side + 0.18, x1: end * (half - 0.58) + 0.03, z1: side - 0.18 },
                0.018,
            );
        }
        for (const z of [-side + 0.09, side - 0.09]) {
            mesh.box('metalPaint', [-half, 0, z - 0.09], [half, 0.16, z + 0.09], ['bottom']);
            mesh.box('glass', [-half + 0.3, 0.16, z - 0.008], [half - 0.3, 0.9, z + 0.008], ['bottom']);
            const rail: Vec3[] = [
                [-half + 0.12, 0.3, z],
                [-half + 0.06, 0.62, z],
                [-half + 0.3, 0.92, z],
                [half - 0.3, 0.92, z],
                [half - 0.06, 0.62, z],
                [half - 0.12, 0.3, z],
            ];
            for (let i = 1; i < rail.length; i++) mesh.tube('rubber', rail[i - 1], rail[i], 0.045, 8, true);
            context.addBoxCollider({ x0: -half, z0: z - 0.09, x1: half, z1: z + 0.09 }, { bottom: 0, top: 1 });
        }
    });

/** The great board over the hall, hung at `bottom` from the ceiling, facing both ways: row on row of flaps, every one turned to black. */
export const addDepartureBoard = (
    context: ChunkContext,
    placement: PropPlacement,
    { width, tall, bottom }: { width: number; tall: number; bottom: number },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random, ceilingHeight } = context;
        const half = width / 2;
        mesh.box('metalDark', [-half - 0.08, bottom - 0.08, -0.16], [half + 0.08, bottom + tall + 0.08, 0.16]);
        for (const x of [-half * 0.7, half * 0.7])
            mesh.tube('metalDark', [x, bottom + tall, 0], [x, ceilingHeight, 0], 0.035, 7);
        const rows = Math.floor(tall / 0.23);
        /** From where to where each column of the board runs, as shares of its width. */
        const columns: Vec2[] = [
            [0.02, 0.14],
            [0.16, 0.58],
            [0.6, 0.7],
            [0.72, 0.98],
        ];
        const awake = random.integer(0, rows - 1);
        for (const face of [1, -1])
            for (let row = 0; row < rows; row++) {
                const y = bottom + tall - (row + 1) * (tall / rows) + 0.03;
                for (const [from, to] of columns) {
                    const [x0, x1] = [-half + from * width, -half + to * width];
                    const at = (out: number) => face * out;
                    mesh.box(
                        'screen',
                        [x0, y, Math.min(at(0.16), at(0.172))],
                        [x1, y + tall / rows - 0.06, Math.max(at(0.16), at(0.172))],
                    );
                }
                if (row !== awake) continue;

                // One lamp at the end of one row, for a flight it does not say.
                addGlow(
                    context,
                    'signalAmber',
                    { lightPosition: [half * 0.92, y - 0.2, face * 0.7], candela: 3 },
                    (slot) => mesh.sphere(slot, [half * 0.93, y + 0.08, face * 0.185], 0.045, 8),
                );
            }
    });

export const carouselRadius = 3.1;

/** A baggage carousel, a ring of black plates round a steel island, going round very slowly with one suitcase on it. */
export const addCarousel = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const [inner, outer] = [1.75, carouselRadius];
        mesh.cylinder('metalPaint', [0, 0], inner, [0, 0.62], { segments: 40 });
        mesh.cylinder('metalDark', [0, 0], 0.9, [0.62, 1.5], { topRadius: 0.55, segments: 24 });
        mesh.cylinder('metalPaint', [0, 0], outer, [0, 0.3], { segments: 48 });
        mesh.cylinder('chrome', [0, 0], outer + 0.02, [0.3, 0.34], { segments: 48 });
        const plates = 26;
        mesh.driven({ kind: 'turn', pivot: [0, 0, 0], axis: [0, 1, 0], rate: 0.011, phase: random.next() }, () => {
            for (let plate = 0; plate < plates; plate++) {
                const [a, b] = [plate, plate + 0.94].map((at) => (at / plates) * Math.PI * 2);
                const point = (angle: number, radius: number): Vec2 => [
                    Math.cos(angle) * radius,
                    Math.sin(angle) * radius,
                ];
                mesh.prism(
                    'rubber',
                    [point(a, inner), point(a, outer - 0.04), point(b, outer - 0.04), point(b, inner)],
                    [0.34, 0.37],
                    {
                        hidden: ['bottom'],
                    },
                );
            }
            const middle = (inner + outer) / 2;
            mesh.withFrame({ position: [middle, 0], turns: 0, pose: { yaw: 0.35 } }, () => {
                mesh.roundedBox('fabricDark', [-0.24, 0.38, -0.36], [0.24, 0.62, 0.36], 0.05);
                for (const z of [-0.2, 0.2])
                    mesh.box('woodPanel', [-0.246, 0.376, z - 0.025], [0.246, 0.626, z + 0.025]);
                mesh.tube('woodPanel', [0.25, 0.5, -0.1], [0.31, 0.5, -0.07], 0.014, 5);
                mesh.tube('woodPanel', [0.31, 0.5, -0.07], [0.31, 0.5, 0.07], 0.014, 5);
                mesh.tube('woodPanel', [0.31, 0.5, 0.07], [0.25, 0.5, 0.1], 0.014, 5);
                mesh.box('paintCream', [0.02, 0.622, 0.28], [0.1, 0.63, 0.42]);
            });
        });
        context.addCircleCollider([0, 0], outer + 0.04, { bottom: 0, top: 1.5 });
    });

/** A shop with its shutter down, `width` along the wall behind it, and a line of light under the shutter now and then. */
export const addShutteredShop = (
    context: ChunkContext,
    placement: PropPlacement,
    width: number,
    isLit: boolean,
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const half = width / 2;
        mesh.box('metalDark', [-half, 0, 0], [-half + 0.18, 3.3, 0.5], ['bottom']);
        mesh.box('metalDark', [half - 0.18, 0, 0], [half, 3.3, 0.5], ['bottom']);
        mesh.box('metalDark', [-half, 3.3, 0], [half, 4.1, 0.55]);
        mesh.box('shutterSteel', [-half + 0.18, 0.06, 0.2], [half - 0.18, 3.3, 0.26]);
        mesh.box('plasticWhite', [-half + 0.25, 3.42, 0.55], [half - 0.25, 3.98, 0.575], ['n']);
        if (isLit)
            addGlow(context, 'tube', { lightPosition: [0, 0.25, 0.7], candela: 5 }, (slot) =>
                mesh.box(slot, [-half + 0.2, 0.01, 0.21], [half - 0.2, 0.055, 0.25]),
            );
        context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: 0.55 });
    });

/** How high the lamps over the apron burn. */
const mastTop = 15;

/** A tall steel mast at the edge of the apron with a row of floodlights at its head, turned to +z: how many of them are `lit`, and whether the last of those flickers. */
export const addApronMast = (
    context: ChunkContext,
    placement: PropPlacement,
    { lit, flickers = false, reach = 9 }: { lit: number; flickers?: boolean; reach?: number },
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.cylinder('panelConcrete', [0, 0], 0.55, [0, 0.35], { segments: 20 });
        mesh.cylinder('metalPaint', [0, 0], 0.3, [0.35, 0.42], { segments: 16 });
        mesh.cylinder('metalPaint', [0, 0], 0.2, [0.42, mastTop], { topRadius: 0.1, segments: 16 });
        mesh.box('metalDark', [-0.13, 0.75, 0.16], [0.13, 1.45, 0.215]);
        for (let rung = 0; rung * 0.34 + 2.6 < mastTop - 0.4; rung++) {
            const y = 2.6 + rung * 0.34;
            mesh.tube('metalPaint', [-0.16, y, -0.28], [0.16, y, -0.28], 0.012, 5);
            if (rung % 6 === 0) mesh.tube('metalPaint', [0, y, -0.14], [0, y, -0.28], 0.015, 5);
        }
        for (const x of [-0.17, 0.17]) mesh.tube('metalPaint', [x, 2.45, -0.28], [x, mastTop - 0.3, -0.28], 0.018, 6);
        mesh.box('metalPaint', [-1.5, mastTop - 0.1, -0.06], [1.5, mastTop + 0.02, 0.06]);
        mesh.box('metalPaint', [-1.1, mastTop + 0.62, -0.05], [1.1, mastTop + 0.72, 0.05]);
        mesh.box('metalPaint', [-0.06, mastTop - 0.1, -0.05], [0.06, mastTop + 0.72, 0.05]);
        for (const [lamp, [x, y]] of (
            [
                [-0.45, 0],
                [0.45, 0],
                [-0.75, 0.68],
                [0.75, 0.68],
                [-1.3, 0],
                [1.3, 0],
            ] as const
        ).entries()) {
            const at = mastTop + y + 0.16;
            mesh.orientedBox('metalDark', [x, at, 0.14], [0.52, 0.34, 0.16], [0.62, 0, 0], 0.02);
            const behavior = flickers && lamp === lit - 1 ? flickeringLight : steadyLight;
            mesh.orientedBox(
                lamp < lit ? { material: 'tube', animation: behavior } : 'screen',
                [x, at - 0.05, 0.215],
                [0.46, 0.28, 0.012],
                [0.62, 0, 0],
            );
            if (lamp >= lit) continue;
            context.addFloodlight([x, at - 0.12, 0.32], [x * 1.6, 0.5, reach], {
                spread: 0.62,
                color: 0xe9f1ff,
                candela: 520 / lit,
                behavior,
                hooded: true,
            });
        }
        context.addCircleCollider([0, 0], 0.55);
    });

/** A traffic cone, orange and white, stood where something is not to be driven into. */
export const addCone = ({ mesh }: ChunkContext, [x, z]: Vec2): void => {
    mesh.orientedBox('rubber', [x, 0.02, z], [0.38, 0.04, 0.38], [0, 0.3, 0], 0.01);
    for (const [low, high, paint] of [
        [0.04, 0.28, 'signOrange'],
        [0.28, 0.42, 'plasticWhite'],
        [0.42, 0.56, 'signOrange'],
        [0.56, 0.64, 'plasticWhite'],
        [0.64, 0.74, 'signOrange'],
    ] as const) {
        const radius = (y: number): number => 0.15 - 0.16 * y;
        mesh.cylinder(paint, [x, z], radius(low), [low, high], {
            topRadius: radius(high),
            segments: 14,
            capped: high > 0.7,
        });
    }
};

/**
 * A lamp at the foot of the field, hardly higher than a hand: blue at the side of a way, white at the
 * edge of the runway, or white and let into the ground along the middle of it.
 */
export const addFieldLamp = (
    context: ChunkContext,
    [x, z]: Vec2,
    kind: 'side' | 'edge' | 'middle',
    gives: boolean,
): void => {
    const { mesh } = context;
    const material: MaterialKey = kind === 'side' ? 'signalBlue' : 'tube';
    if (kind === 'middle') {
        mesh.cylinder('metalDark', [x, z], 0.12, [0, 0.025], { segments: 10 });
        const draw = (slot: Parameters<typeof mesh.sphere>[0]) =>
            mesh.cylinder(slot, [x, z], 0.06, [0.025, 0.035], { segments: 8 });
        if (gives) addGlow(context, material, { lightPosition: [x, 0.35, z], candela: 1.6 }, draw);
        else draw(material);
        return;
    }
    mesh.cylinder('metalDark', [x, z], 0.05, [0, 0.22], { segments: 8 });
    const draw = (slot: Parameters<typeof mesh.sphere>[0]) => mesh.sphere(slot, [x, 0.27, z], 0.065, 8);
    if (gives) addGlow(context, material, { lightPosition: [x, 0.45, z], candela: 2.4 }, draw);
    else draw(material);
};
