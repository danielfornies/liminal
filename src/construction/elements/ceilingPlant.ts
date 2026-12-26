import type { MaterialKey } from '../../materials/materialCatalog';
import type { Axis, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { slung } from './cables';

/**
 * What runs under a ceiling: ducts, jet fans, cable trays, sprinkler lines, pipes, conduits and loose wiring. Each is a run along `axis` at
 * `across` metres over the span `[from, to]`, hung from the underside of the ceiling the room shows
 * (`context.headroom`). None of them collides: they hang above head height.
 */
export type CeilingRun = { axis: Axis; across: number; span: Vec2 };

/** Where a point `along` the run and `offset` across it lies at height `y`. */
const pointOf = ({ axis }: CeilingRun, along: number, offset: number, y: number, across: number): Vec3 =>
    axis === 'x' ? [along, y, across + offset] : [across + offset, y, along];

const boxOn = (
    context: ChunkContext,
    run: CeilingRun,
    material: MaterialKey,
    along: Vec2,
    offset: Vec2,
    height: Vec2,
    hidden: readonly ('top' | 'bottom')[] = [],
): void => {
    const a = pointOf(run, along[0], offset[0], height[0], run.across);
    const b = pointOf(run, along[1], offset[1], height[1], run.across);
    context.mesh.box(
        material,
        [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])],
        [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])],
        hidden,
    );
};

/** Threaded rods from the ceiling to a run's underside, every `spacing` metres along it. */
const hangRods = (context: ChunkContext, run: CeilingRun, spacing: number, width: number, bottom: number): void => {
    const top = context.headroom;
    const [start, end] = run.span;
    const count = Math.max(1, Math.floor((end - start) / spacing));
    for (let index = 1; index <= count; index++) {
        const along = start + ((end - start) * index) / (count + 1);
        for (const side of [-1, 1]) {
            const base = pointOf(run, along, (side * width) / 2, bottom, run.across);
            context.mesh.tube('metalDark', base, [base[0], top, base[2]], 0.009, 4);
        }
    }
};

export type DuctOptions = {
    /** Width across the run and height of the duct, in metres. */
    width: number;
    height: number;
    material?: MaterialKey;
};

/**
 * A rectangular sheet-metal duct hung from the ceiling on rods, a flanged seam every couple of metres and a
 * slatted grille breathing out of its underside here and there.
 */
export const addCeilingDuct = (context: ChunkContext, run: CeilingRun, options: DuctOptions): void => {
    const { random } = context;
    const material = options.material ?? 'metalPaint';
    const top = context.headroom - 0.12;
    const bottom = top - options.height;
    const half = options.width / 2;
    const [start, end] = run.span;
    boxOn(context, run, material, [start, end], [-half, half], [bottom, top]);
    hangRods(context, run, 2.2, options.width, bottom);
    for (let along = start + 1.1; along < end - 0.4; along += random.range(1.8, 2.6)) {
        boxOn(
            context,
            run,
            'metalDark',
            [along - 0.025, along + 0.025],
            [-half - 0.03, half + 0.03],
            [bottom - 0.03, top + 0.03],
        );
        if (random.chance(0.18)) addGrille(context, run, along + 0.7, options.width * 0.7, bottom);
    }
};

/** A grille set in the underside of a duct: a dark frame, pale slats across it. */
const addGrille = (context: ChunkContext, run: CeilingRun, along: number, width: number, bottom: number): void => {
    const half = width / 2;
    boxOn(context, run, 'metalDark', [along - 0.3, along + 0.3], [-half, half], [bottom - 0.02, bottom + 0.01]);
    for (let slat = -2; slat <= 2; slat++)
        boxOn(
            context,
            run,
            'metalPaint',
            [along - 0.26 + (slat + 2) * 0.13, along - 0.2 + (slat + 2) * 0.13],
            [-half + 0.03, half - 0.03],
            [bottom - 0.04, bottom - 0.02],
        );
};

/**
 * A round spiral-seamed duct hung low on rods, a collar ring at every joint and a branch stub dropping to a
 * round diffuser here and there.
 */
export const addRoundDuct = (context: ChunkContext, run: CeilingRun, radius: number): void => {
    const { random } = context;
    const y = context.headroom - 0.15 - radius;
    const [start, end] = run.span;
    context.mesh.tube(
        'metalPaint',
        pointOf(run, start, 0, y, run.across),
        pointOf(run, end, 0, y, run.across),
        radius,
        12,
        true,
    );
    hangRods(context, run, 2.4, radius * 2, y - radius);
    for (let along = start + 0.9; along < end - 0.3; along += random.range(1.4, 2.2)) {
        context.mesh.tube(
            'metalDark',
            pointOf(run, along - 0.03, 0, y, run.across),
            pointOf(run, along + 0.03, 0, y, run.across),
            radius * 1.14,
            12,
            true,
        );
        if (!random.chance(0.2)) continue;

        const base = pointOf(run, along + 0.5, 0, y - radius, run.across);
        context.mesh.tube('metalPaint', base, [base[0], base[1] - 0.2, base[2]], radius * 0.4, 8, true);
        context.mesh.cylinder('metalPaint', [base[0], base[2]], radius * 0.85, [base[1] - 0.26, base[1] - 0.2], {
            segments: 12,
        });
    }
};

/**
 * A jet fan of a car park's smoke-clearing system: a steel drum on two straps, a silencer at either end, a
 * dark mouth at each.
 */
export const addJetFan = (context: ChunkContext, run: CeilingRun, along: number, radius = 0.32): void => {
    const y = context.headroom - 0.1 - radius;
    const length = 1.7;
    const at = (offset: number): Vec3 => pointOf(run, along + offset, 0, y, run.across);
    context.mesh.tube('metalPaint', at(-length / 2), at(length / 2), radius, 14, true);
    for (const end of [-1, 1]) {
        context.mesh.tube(
            'metalDark',
            at(end * (length / 2 - 0.02)),
            at(end * (length / 2 + 0.06)),
            radius * 0.86,
            14,
            true,
        );
        context.mesh.tube(
            'metalDark',
            at(end * (length / 2 - 0.02)),
            at(end * (length / 2 + 0.01)),
            radius * 1.06,
            14,
            true,
        );
    }
    context.mesh.tube('metalDark', at(-0.1), at(0.1), radius * 1.12, 14, true);
    for (const offset of [-0.5, 0.5]) {
        const [x, , z] = at(offset);
        context.mesh.tube('metalDark', [x, y + radius * 0.8, z], [x, context.headroom, z], 0.03, 5);
    }
};

/** A ladder tray of cables: two rails with rungs between, a loom of black cable lying along it. */
export const addCableTray = (context: ChunkContext, run: CeilingRun): void => {
    const top = context.headroom - 0.2;
    const [start, end] = run.span;
    for (const side of [-0.2, 0.2])
        boxOn(context, run, 'metalDark', [start, end], [side - 0.01, side + 0.01], [top - 0.05, top]);
    for (let along = start + 0.2; along < end; along += 0.45)
        boxOn(context, run, 'metalDark', [along - 0.008, along + 0.008], [-0.2, 0.2], [top - 0.012, top - 0.004]);
    for (const [offset, radius] of [
        [-0.1, 0.022],
        [0.02, 0.03],
        [0.12, 0.018],
    ] as const)
        context.mesh.tube(
            'rubber',
            pointOf(run, start, offset, top - 0.02 - radius, run.across),
            pointOf(run, end, offset, top - 0.02 - radius, run.across),
            radius,
            6,
        );
    hangRods(context, run, 2.4, 0.4, top - 0.05);
};

/** A red sprinkler main with a glass-bulb head dropping from it every couple of metres. */
export const addSprinklerLine = (context: ChunkContext, run: CeilingRun): void => {
    const y = context.headroom - 0.16;
    const [start, end] = run.span;
    context.mesh.tube(
        'paintRed',
        pointOf(run, start, 0, y, run.across),
        pointOf(run, end, 0, y, run.across),
        0.04,
        8,
        true,
    );
    hangRods(context, run, 2.4, 0.1, y - 0.04);
    for (let along = start + 0.8; along < end - 0.3; along += 2) {
        const [x, , z] = pointOf(run, along, 0, y, run.across);
        context.mesh.tube('brass', [x, y, z], [x, y - 0.1, z], 0.012, 6);
        context.mesh.cylinder('brass', [x, z], 0.035, [y - 0.13, y - 0.1], { segments: 8 });
        context.mesh.sphere('paintRed', [x, y - 0.16, z], 0.014, 5);
    }
};

/** Pipes of every gauge side by side on trapeze hangers, each with its joints and now and then a valve's wheel. */
export const addPipeBundle = (context: ChunkContext, run: CeilingRun): void => {
    const { mesh, random } = context;
    const [start, end] = run.span;
    const pipes = Array.from({ length: random.integer(2, 4) }, () => ({
        radius: random.pick([0.03, 0.045, 0.06, 0.09]),
        material: random.pick(['metalPaint', 'metalRust', 'copper', 'metalDark', 'paintRed', 'paintGreen'] as const),
    }));
    const width = pipes.reduce((sum, { radius }) => sum + radius * 2 + 0.07, 0);
    const bed = context.headroom - 0.4;
    let offset = -width / 2;
    for (const { radius, material } of pipes) {
        offset += radius + 0.035;
        const at = (along: number, y = bed + radius) => pointOf(run, along, offset, y, run.across);
        mesh.tube(material, at(start), at(end), radius, 9, true);
        for (let along = start + random.range(0.6, 2); along < end - 0.3; along += random.range(2.4, 3.6)) {
            mesh.tube(material, at(along - 0.04), at(along + 0.04), radius * 1.25, 9, true);
            if (!random.chance(0.12)) continue;

            const under = bed - 0.12;
            mesh.tube('metalDark', at(along), at(along, under), 0.011, 5);
            mesh.tube('paintRed', at(along, under), at(along, under - 0.018), 0.07, 12, true);
        }
        offset += radius + 0.035;
    }
    const count = Math.max(1, Math.floor((end - start) / 2.2));
    for (let index = 1; index <= count; index++) {
        const along = start + ((end - start) * index) / (count + 1);
        boxOn(context, run, 'metalDark', [along - 0.02, along + 0.02], [-width / 2, width / 2], [bed - 0.03, bed]);
    }
    hangRods(context, run, 2.2, width, bed - 0.03);
};

/** Thin steel conduits clipped tight to the ceiling, a junction box where one of them ends. */
export const addConduits = (context: ChunkContext, run: CeilingRun): void => {
    const { mesh, random } = context;
    const [start, end] = run.span;
    const y = context.headroom - 0.035;
    const count = random.integer(2, 5);
    for (let conduit = 0; conduit < count; conduit++) {
        const offset = (conduit - (count - 1) / 2) * 0.065;
        const stops = random.chance(0.4) ? random.range(start + 2, end - 1) : end;
        const at = (along: number) => pointOf(run, along, offset, y, run.across);
        mesh.tube('metalPaint', at(start), at(stops), 0.014, 6);
        if (stops < end)
            boxOn(
                context,
                run,
                'metalPaint',
                [stops - 0.02, stops + 0.14],
                [offset - 0.07, offset + 0.07],
                [context.headroom - 0.09, context.headroom],
            );
    }
    const half = (count * 0.065) / 2;
    for (let along = start + 0.5; along < end; along += 1.3)
        boxOn(context, run, 'metalDark', [along - 0.012, along + 0.012], [-half, half], [y - 0.02, context.headroom]);
};

/** Loose black cables strung from hook to hook, each sagging as it likes between them. */
export const addWiring = (context: ChunkContext, run: CeilingRun): void => {
    const { mesh, random } = context;
    const [start, end] = run.span;
    const bays = Math.max(1, Math.round((end - start) / 1.5));
    const hook = (index: number) => start + ((end - start) * index) / bays;
    const y = context.headroom - 0.08;
    for (let index = 1; index < bays; index++)
        mesh.tube(
            'metalDark',
            pointOf(run, hook(index), 0, y - 0.02, run.across),
            pointOf(run, hook(index), 0, context.headroom, run.across),
            0.01,
            4,
        );
    const cables = random.integer(3, 5);
    for (let cable = 0; cable < cables; cable++) {
        const radius = random.range(0.008, 0.018);
        const offset = (cable - (cables - 1) / 2) * 0.03;
        for (let bay = 0; bay < bays; bay++) {
            const sag = random.range(0.03, 0.2);
            const at = (share: number): Vec3 =>
                pointOf(
                    run,
                    hook(bay) + (hook(bay + 1) - hook(bay)) * share,
                    offset * (1 + 4 * share * (1 - share)),
                    y - sag * 4 * share * (1 - share),
                    run.across,
                );
            slung(mesh, at(0), at(1), sag, () => {
                for (const [from, to] of [
                    [0, 0.25],
                    [0.25, 0.5],
                    [0.5, 0.75],
                    [0.75, 1],
                ])
                    mesh.tube('rubber', at(from), at(to), radius, 5);
            });
        }
    }
};
