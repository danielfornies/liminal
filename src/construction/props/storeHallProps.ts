import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { drawPlainChair } from '../elements/surreal';

/** What the halls of the furniture store are each made of, one thing to a hall: too big, too long or too many of it. */

/** The size of the giant nursery set: its table's top, its chair's seat and back, all in metres off the floor. */
const giant = { table: 3.7, seat: 2.35, back: 4.9, thick: 0.26 } as const;

/** Four round legs of the giant set, `reach` from its middle, up to `top`, each solid to walk round. */
const drawGiantLegs = (context: ChunkContext, [x, z]: Vec2, top: number, material: MaterialKey): void => {
    for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
            const leg: Vec2 = [sx * x, sz * z];
            context.mesh.cylinder(material, leg, 0.17, [0, top], { topRadius: 0.24, segments: 14, capped: false });
            context.addCircleCollider(leg, 0.22, { top });
        }
};

/** A nursery table for a child ten metres tall, its top far over your head: you walk about between its legs. */
export const addGiantTable = (context: ChunkContext, placement: PropPlacement, [wide, deep]: Vec2): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [x, z] = [wide / 2, deep / 2];
        mesh.roundedBox('storePine', [-x, giant.table - giant.thick, -z], [x, giant.table, z], 0.1, 2);
        for (const side of [-1, 1]) {
            mesh.box(
                'storePine',
                [-x + 0.5, giant.table - 0.75, side * (z - 0.42) - 0.06],
                [x - 0.5, giant.table - giant.thick, side * (z - 0.42) + 0.06],
                ['top'],
            );
            mesh.box(
                'storePine',
                [side * (x - 0.42) - 0.06, giant.table - 0.75, -z + 0.5],
                [side * (x - 0.42) + 0.06, giant.table - giant.thick, z - 0.5],
                ['top'],
            );
        }
        drawGiantLegs(context, [x - 0.42, z - 0.42], giant.table - giant.thick, 'storePine');
    });

/** The chair to it, facing +z: a painted seat you can stand under, and a back of three slats going up to the lamps. */
export const addGiantChair = (context: ChunkContext, placement: PropPlacement, paint: MaterialKey): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const half = 1.15;
        mesh.roundedBox(paint, [-half, giant.seat - 0.2, -half], [half, giant.seat, half], 0.09, 2);
        drawGiantLegs(context, [half - 0.24, half - 0.24], giant.seat - 0.2, 'storePine');
        for (const side of [-1, 1])
            mesh.cylinder('storePine', [side * (half - 0.24), -half + 0.2], 0.13, [giant.seat, giant.back], {
                topRadius: 0.1,
                segments: 12,
            });
        for (const y of [3.05, 3.75, 4.4])
            mesh.roundedBox(paint, [-half + 0.28, y, -half + 0.13], [half - 0.28, y + 0.38, -half + 0.27], 0.05, 1);
    });

/** A paper lamp round as a moon on a long cord, its lowest point at `bottom`; the light it gives is the hall's own. */
export const addPaperLamp = (
    { mesh, ceilingHeight }: ChunkContext,
    [x, z]: Vec2,
    bottom: number,
    lit: boolean,
): void => {
    const radius = 0.3;
    mesh.sphere(lit ? 'paperLamp' : 'lampShadeLinen', [x, bottom + radius, z], radius, 14);
    mesh.tube('metalDark', [x, bottom + radius * 1.96, z], [x, ceilingHeight, z], 0.006, 3);
};

/** A carpet hung from a rail near the ceiling almost to the floor, along x, its two faces falling in shallow folds. */
export const addHungCarpet = (
    context: ChunkContext,
    placement: PropPlacement,
    [wide, top]: Vec2,
    pile: MaterialKey,
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random, ceilingHeight } = context;
        const half = wide / 2;
        const [turn, folds] = [random.range(0, 6), 14];
        const foldAt = (x: number, y: number) => Math.sin(x * 2.6 + turn) * 0.05 * (1.15 - y / top);
        const at = (index: number, y: number, face: number): Vec3 => {
            const x = -half + (index / folds) * wide;
            return [x, y, foldAt(x, y) + face * 0.018];
        };
        // One carpet to a repeat of its pattern, the border at its edges, seen from either side.
        for (const face of [-1, 1])
            for (let index = 0; index < folds; index++) {
                const [u0, u1] = [index / folds, (index + 1) / folds];
                mesh.quad(
                    pile,
                    [at(index, 0.04, face), at(index + 1, 0.04, face), at(index + 1, top, face), at(index, top, face)],
                    [0, 0, face],
                    [
                        [u0, 0],
                        [u1, 0],
                        [u1, 1],
                        [u0, 1],
                    ],
                );
            }
        mesh.tube('brass', [-half - 0.1, top, 0], [half + 0.1, top, 0], 0.03, 7, true);
        for (const x of [-half + 0.3, half - 0.3]) mesh.tube('metalDark', [x, top, 0], [x, ceilingHeight, 0], 0.01, 4);
        context.addBoxCollider({ x0: -half, z0: -0.07, x1: half, z1: 0.07 });
    });

/** A stretch of a queue along x: chrome posts and one flat orange belt from each to the next. */
export const addQueueBelt = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const half = length / 2;
        const gaps = Math.max(1, Math.round(length / 1.7));
        for (let post = 0; post <= gaps; post++) {
            const x = -half + (post / gaps) * length;
            mesh.cylinder('chrome', [x, 0], 0.17, [0, 0.02], { segments: 12 });
            mesh.cylinder('chrome', [x, 0], 0.03, [0.02, 0.98], { segments: 8 });
        }
        mesh.box('signOrange', [-half, 0.87, -0.003], [half, 0.93, 0.003]);
        context.addSegmentCollider([-half, 0], [half, 0], 0.06, { top: 1 });
    });

/** What a clock is painted: its face, and the hands and hours on it. */
type ClockPaint = { face: MaterialKey; hands: MaterialKey };

/** The dial of a clock flat on its wall, facing +z, black or as it is painted. */
const drawDial = (context: ChunkContext, radius: number, face: MaterialKey): void => {
    const { mesh } = context;
    mesh.withFrame({ position: [0, 0], turns: 0, pose: { pitch: Math.PI / 2 } }, () => {
        const segments = radius > 1 ? 48 : 18;
        mesh.cylinder('chrome', [0, 0], radius, [0, 0.05], { segments, capped: false });
        mesh.cylinder(face, [0, 0], radius - 0.008, [0.03, 0.036], { segments });
    });
};

/** One hand of a clock `length` long, pointing up at twelve, `out` from the wall. */
const drawHand = ({ mesh }: ChunkContext, paint: MaterialKey, [wide, length]: Vec2, out: number, angle: number): void =>
    mesh.orientedBox(
        paint,
        [Math.sin(angle) * length * 0.42, Math.cos(angle) * length * 0.42, out],
        [wide, length, 0.004],
        [0, 0, -angle],
    );

/** The twelve hours of a clock of `radius`, a stroke to each, the quarters' longer. */
const drawHours = ({ mesh }: ChunkContext, radius: number, paint: MaterialKey): void => {
    for (let hour = 0; hour < 12; hour++) {
        const angle = (hour / 12) * Math.PI * 2;
        const long = radius * (hour % 3 ? 0.1 : 0.2);
        const out = radius * 0.94 - long / 2;
        mesh.orientedBox(
            paint,
            [Math.sin(angle) * out, Math.cos(angle) * out, 0.038],
            [radius * 0.035, long, 0.004],
            [0, 0, -angle],
        );
    }
};

/** How many times wider than a small clock's the hands of one of `radius` are. */
const handWidth = (radius: number): number => Math.max(1, radius * 2.6);

/** A wall clock of `radius` stopped at `hour`, a number from 0 to 12, or `running`, its hands going round. With `paint` its hours are marked. */
export const addStoreClock = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    { radius, hour, running = false, paint }: { radius: number; hour: number; running?: boolean; paint?: ClockPaint },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const minute = (hour % 1) * Math.PI * 2;
        const { face, hands } = paint ?? { face: 'inkBlack', hands: 'plasticWhite' };
        const wide = handWidth(radius);
        const minuteHand = () => drawHand(context, hands, [0.014 * wide, radius * 0.86], 0.047, minute);
        mesh.withFrame(
            { position: [0, 0], turns: 0 },
            () => {
                drawDial(context, radius, face);
                if (paint) drawHours(context, radius, hands);
                drawHand(context, hands, [0.02 * wide, radius * 0.6], 0.042, (hour / 12) * Math.PI * 2);
                if (!running) minuteHand();
                else
                    mesh.driven(
                        { kind: 'turn', pivot: [0, 0, 0.047], axis: [0, 0, -1], rate: 1 / 20, phase: 0 },
                        minuteHand,
                    );
            },
            height,
        );
        if (running) context.addEmitter('clock', [0, height, 0.1]);
    });

/** A long table with its chairs put up on it for the night, seats down, their backs hanging over its edges. */
export const addTableChairsUp = (context: ChunkContext, placement: PropPlacement, pairs: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [half, deep, high] = [pairs * 0.35, 0.42, 0.74];
        mesh.roundedBox('birch', [-half, high - 0.04, -deep], [half, high, deep], 0.01, 1);
        for (const x of [-half + 0.25, half - 0.25])
            mesh.box('chrome', [x - 0.03, 0, -deep + 0.08], [x + 0.03, high - 0.04, deep - 0.08]);
        for (let pair = 0; pair < pairs; pair++)
            for (const side of [0, 2] as const) {
                const x = -half + (pair + 0.5) * 0.7;
                mesh.withFrame(
                    { position: [x, side ? 0.2 : -0.2], turns: side, pose: { roll: Math.PI } },
                    () => context.withoutSeats(() => drawPlainChair(context, 'birch')),
                    high + 0.48,
                );
            }
        context.addBoxCollider({ x0: -half, z0: -deep - 0.1, x1: half, z1: deep + 0.1 });
    });

/** A kitchen island `length` along x under a row of brass lamps all alike, with a stool to every metre of its far side. */
export const addLongIsland = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, ceilingHeight } = context;
        const half = length / 2;
        mesh.box('darkPaint', [-half + 0.06, 0, -0.4], [half - 0.06, 0.1, 0.4]);
        mesh.box('kitchenBlack', [-half, 0.1, -0.45], [half, 0.9, 0.45]);
        mesh.roundedBox('marbleWhite', [-half - 0.05, 0.9, -0.55], [half + 0.05, 0.95, 0.75], 0.01, 1);
        for (let x = -half + 0.5; x < half; x += 1) {
            mesh.cylinder('metalDark', [x, 0.95], 0.025, [0, 0.66], { segments: 6 });
            mesh.cylinder('metalDark', [x, 0.95], 0.16, [0, 0.015], { segments: 10 });
            mesh.cylinder('birch', [x, 0.95], 0.17, [0.66, 0.7], { segments: 12 });
            context.addSeat([x, 0.7, 0.95], { backless: true });
            mesh.tube('rubber', [x, 2.24, 0.1], [x, ceilingHeight, 0.1], 0.006, 3);
            mesh.cylinder('brass', [x, 0.1], 0.2, [2.02, 2.24], { topRadius: 0.03, segments: 14, capped: false });
            mesh.sphere('bulbWarm', [x, 2.06, 0.1], 0.05, 8);
        }
        context.addSurface({ x0: -half + 0.1, z0: -0.45, x1: half - 0.1, z1: 0.6 }, 0.95, 'counter');
        context.addBoxCollider({ x0: -half - 0.05, z0: -0.55, x1: half + 0.05, z1: 1.1 });
    });
