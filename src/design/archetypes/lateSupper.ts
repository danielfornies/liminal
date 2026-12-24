import type { ChunkContext } from '../../construction/ChunkContext';
import { addBoneChandelier } from '../../construction/props/catacombProps';
import { addGiltChair } from '../../construction/props/grandProps';
import type { Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { axisFrame, preferredAxis } from './recipes';

const table = { half: 4.4, wide: 0.62, top: 0.78 };

/** Somebody under a sheet, sat at the table facing +z: no face, no hands, only where a head and shoulders would be. */
const sheetedGuest = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const nod = random.range(-0.05, 0.12);
    mesh.shapedLathe(
        'linen',
        [0, 0, -0.02],
        [
            [0.46, 0.02],
            [0.4, 0.3],
            [0.37, 0.55],
            [0.33, 0.85],
            [0.31, 1.05],
            [0.22, 1.18],
            [0.125, 1.26],
            [0.135, 1.36],
            [0.13, 1.47],
            [0.08, 1.54],
            [0, 1.56],
        ],
        { scale: [1.05, random.range(0.94, 1.03), 0.86], rotation: [nod, 0, random.range(-0.05, 0.05)], segments: 20 },
    );
};

/** A place laid in front of a chair at (x, z): a plate, a skull or nothing on it, and a goblet. */
const placeSetting = (context: ChunkContext, [x, z]: Vec2, served: boolean): void => {
    const { mesh } = context;
    const { top } = table;
    mesh.cylinder('pewter', [x, z], 0.15, [top, top + 0.015], { segments: 16 });
    mesh.lathe(
        'pewter',
        [x + 0.24, top, z],
        [
            [0.045, 0],
            [0.012, 0.02],
            [0.012, 0.09],
            [0.045, 0.13],
            [0.05, 0.2],
        ],
        10,
    );
    if (served) {
        mesh.ellipsoid('bone', [x, top + 0.1, z], [0.075, 0.085, 0.095], [0, 1, 0], 0, 10);
        mesh.box('bone', [x - 0.045, top + 0.015, z - 0.05], [x + 0.045, top + 0.05, z + 0.06]);
    }
};

/** The table under its cloth, down the middle of the frame along x, and the candles that have burned right down it. */
const laidTable = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const { half, wide, top } = table;
    mesh.box('linen', [-half, top - 0.03, -wide], [half, top, wide]);
    for (const side of [-1, 1])
        mesh.box('linen', [-half, 0.32, side * wide], [half, top - 0.02, side * (wide - 0.02)], ['top', 'bottom']);
    for (const end of [-1, 1])
        mesh.box('linen', [end * half, 0.32, -wide], [end * (half - 0.02), top - 0.02, wide], ['top', 'bottom']);
    for (let stand = 0; stand < 5; stand++) {
        const x = -half + 0.95 + (stand / 4) * (2 * half - 1.9);
        for (const dx of [-0.13, 0, 0.13]) {
            const tall = random.range(0.09, 0.3) + (dx ? 0 : 0.08);
            mesh.cylinder('candleWax', [x + dx, 0], 0.028, [top, top + tall], { segments: 7 });
            mesh.flame('candleFlame', [x + dx, top + tall + 0.005, 0], 0.09, 8);
        }
        mesh.cylinder('candleWax', [x, 0], 0.2, [top, top + 0.012], { segments: 12 });
    }
    context.addBoxCollider({ x0: -half, z0: -wide, x1: half, z1: wide });
    for (const x of [-2.6, 2.6])
        context.addLight([x, 1.45, 0], {
            color: 0xffa552,
            candela: 9,
            behavior: { kind: 'pulse', periodSeconds: 4.7 + x * 0.3, minimum: 0.8 },
        });
};

/**
 * A long table laid for supper under the ground, candles lit all down it. Every chair but one has somebody in it under
 * a sheet. The one that is empty has been pulled out.
 */
const lateSupper: Archetype = {
    zone: 'catacombs',
    label: 'Late supper',
    weight: 1.7,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size, mesh, placement } = context;
        context.raiseCeiling(5.6);
        const axis = axisFrame(preferredAxis(context));
        const centre: Vec2 = [size / 2, size / 2];
        const { half, wide } = table;
        const seats: { at: Vec2; yaw: number }[] = [
            { at: [-half - 0.55, 0], yaw: Math.PI / 2 },
            { at: [half + 0.55, 0], yaw: -Math.PI / 2 },
            ...[-1, 1].flatMap((side) =>
                Array.from({ length: 6 }, (_, index) => ({
                    at: [-half + 0.75 + index * 1.46, side * (wide + 0.42)] as Vec2,
                    yaw: side < 0 ? 0 : Math.PI,
                })),
            ),
        ];
        const empty = random.integer(0, seats.length - 1);
        context.withFrame({ position: centre, turns: axis.axis === 'x' ? 0 : 1, decay: 'whole' }, () => {
            placement.reserve(mesh.toChunkRect({ x0: -half - 1.3, z0: -wide - 1.2, x1: half + 1.3, z1: wide + 1.2 }));
            laidTable(context);
            for (const [index, { at, yaw }] of seats.entries()) {
                const [ahead, across] = [Math.sin(yaw), Math.cos(yaw)];
                placeSetting(context, [at[0] + ahead * 0.72, at[1] + across * 0.72], index !== empty);
                const back = index === empty ? 0.35 : 0;
                const place = {
                    position: [at[0] - ahead * back, at[1] - across * back] as Vec2,
                    turns: 0 as const,
                    pose: { yaw: yaw + (index === empty ? 0.4 : 0) },
                };
                if (index === empty) addGiltChair(context, place);
                else {
                    context.withoutSeats(() => addGiltChair(context, place));
                    context.withFrame(place, () => sheetedGuest(context));
                }
            }
        });
        for (const along of [-2.4, 2.4])
            addBoneChandelier(context, axis.point(size / 2 + along, size / 2), {
                top: context.ceilingHeight,
                drop: 1.9,
                lit: false,
            });
    },
};

export const lateSupperArchetypes = { lateSupper } satisfies Record<string, Archetype>;
