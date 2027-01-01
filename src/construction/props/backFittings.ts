import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import type { Vec3 } from '../../types/geometry';
import { fireLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addNeonTube } from '../elements/fittings';
import { addGlow } from '../elements/lighting';
import { neonColors } from './cityProps';

/**
 * What the brick backs of the city have on them where a house of the old town has timber and flowers: iron, concrete and
 * machines. All of it is drawn against the face of a house, x along it and z out over the lane.
 */

/** A place on the face of a house: the middle of it, how wide it is, its foot, and how far the wall there stands out. */
type Place = { middle: number; wide: number; bottom: number; out: number };

/** The panes of a window, dark, or with a candle burning somewhere behind them, which throws as much light into the lane as it shows. */
export const addPane = (
    context: ChunkContext,
    { middle, wide, bottom, high, out }: Place & { high: number },
    burns: boolean,
): void => {
    const [from, to]: [Vec3, Vec3] = [
        [middle - wide / 2, bottom, out],
        [middle + wide / 2, bottom + high, out + 0.015],
    ];
    if (!burns) {
        context.mesh.box('darkWindow', from, to, ['n']);
        return;
    }
    addGlow(
        context,
        'candleWindow',
        { behavior: fireLight, lightPosition: [middle, bottom + high / 2, out + 0.25], candela: 0.7 },
        (slot) => context.mesh.box(slot, from, to, ['n']),
    );
};

/** A small sash window under a concrete lintel, and under some the box of a machine that cools whoever is behind it. */
export const addBackWindow = (
    context: ChunkContext,
    { middle, wide, bottom, high, out }: Place & { high: number },
    { warmth, burnsBehind }: { warmth: number; burnsBehind: (at: Vec3) => boolean },
): void => {
    const { mesh, random } = context;
    const [left, right, top] = [middle - wide / 2, middle + wide / 2, bottom + high];
    const isLit = random.chance(0.05 + warmth * 0.4);
    addPane(context, { middle, wide, bottom, high, out }, isLit && burnsBehind(mesh.toChunk([middle, bottom, out])));
    mesh.box('flakedConcrete', [left - 0.1, top, out], [right + 0.1, top + 0.13, out + 0.05], ['n']);
    mesh.box('flakedConcrete', [left - 0.08, bottom - 0.08, out], [right + 0.08, bottom, out + 0.1], ['n']);
    context.withDetail('backSashes', () => {
        for (const x of [left, right - 0.035])
            mesh.box('oldEnamelGrey', [x, bottom, out + 0.015], [x + 0.035, top, out + 0.04], ['n']);
        const middleRail = bottom + high * 0.5;
        mesh.box('oldEnamelGrey', [left, middleRail, out + 0.015], [right, middleRail + 0.035, out + 0.045], ['n']);
    });
    if (!random.chance(0.32)) return;

    const [foot, deep] = [bottom - 0.6, 0.3];
    mesh.box('oldEnamelGrey', [middle - 0.32, foot, out + 0.05], [middle + 0.32, foot + 0.46, out + deep]);
    context.withDetail('backCoolers', () => {
        mesh.box(
            'darkPaint',
            [middle - 0.24, foot + 0.05, out + deep],
            [middle + 0.12, foot + 0.4, out + deep + 0.01],
            ['n'],
        );
        for (const x of [middle - 0.26, middle + 0.26])
            mesh.box('metalRust', [x - 0.015, foot - 0.03, out], [x + 0.015, foot, out + deep], ['n']);
    });
};

/** A back door of sheet metal in a concrete frame, a plate worn bright where it has been kicked. */
export const addBackDoor = (context: ChunkContext, { middle, wide, bottom, out }: Place, paint: MaterialKey): void => {
    const { mesh } = context;
    const [left, right, top] = [middle - wide / 2, middle + wide / 2, bottom + 2];
    for (const [x0, y0, x1, y1] of [
        [left - 0.1, bottom, left, top + 0.12],
        [right, bottom, right + 0.1, top + 0.12],
        [left, top, right, top + 0.12],
    ])
        mesh.box('flakedConcrete', [x0, y0, out], [x1, y1, out + 0.08], ['n']);
    mesh.box(paint, [left, bottom, out], [right, top, out + 0.03], ['n']);
    mesh.box('metalRust', [left + 0.05, bottom + 0.04, out + 0.03], [right - 0.05, bottom + 0.3, out + 0.036], ['n']);
    mesh.box('metalDark', [right - 0.16, bottom + 0.92, out + 0.03], [right - 0.1, bottom + 1.12, out + 0.075], ['n']);
};

/** The landing of a fire escape before a door on an upper storey, `deep` out over the lane: a grating on brackets with a bar round it. */
export const addIronLanding = (
    context: ChunkContext,
    { middle, wide, bottom, out, deep }: Place & { deep: number },
): void => {
    const { mesh, random } = context;
    const [left, right, edge] = [middle - wide / 2, middle + wide / 2, out + deep];
    const iron = random.pick(['metalDark', 'metalRust'] as const);
    mesh.box('grating', [left, bottom - 0.05, out], [right, bottom, edge], ['n']);
    mesh.box(iron, [left, bottom - 0.11, edge - 0.04], [right, bottom, edge], []);
    for (const x of [left + 0.06, right - 0.06]) {
        mesh.tube(iron, [x, bottom - 0.6, out], [x, bottom - 0.06, edge - 0.06], 0.02, 4);
        mesh.tube(iron, [x, bottom, edge - 0.03], [x, bottom + 0.95, edge - 0.03], 0.02, 4);
    }
    for (const up of [0.5, 0.95]) {
        mesh.tube(iron, [left + 0.06, bottom + up, edge - 0.03], [right - 0.06, bottom + up, edge - 0.03], 0.016, 4);
        for (const x of [left + 0.06, right - 0.06])
            mesh.tube(iron, [x, bottom + up, out], [x, bottom + up, edge - 0.03], 0.016, 4);
    }
};

/** Pipes up the face of a storey from its foot to its head, held off it by brackets. */
export const addDownpipes = (
    context: ChunkContext,
    { at, bottom, top, out }: { at: number; bottom: number; top: number; out: number },
): void => {
    const { mesh } = context;
    for (const [offset, radius] of [
        [0, 0.05],
        [0.15, 0.032],
    ]) {
        const [x, z] = [at + offset, out + 0.08];
        mesh.tube('metalRust', [x, bottom, z], [x, top, z], radius, 6);
        mesh.box('metalDark', [x - 0.07, bottom + 1.1, out], [x + 0.07, bottom + 1.15, z + radius], ['n']);
    }
};

/** A blade sign over the lane, a bar's or a hotel's, with nothing on it but a frame of neon: the one bright thing for a long way. */
export const addBackSign = (
    context: ChunkContext,
    { at, bottom, out, deep }: { at: number; bottom: number; out: number; deep: number },
    warmth: number,
): void => {
    const { mesh, random } = context;
    const high = random.range(1.5, 2.3);
    const [near, far] = [out + 0.1, out + 0.1 + deep];
    mesh.box('darkPaint', [at - 0.05, bottom, near], [at + 0.05, bottom + high, far]);
    for (const up of [0.25, high - 0.25])
        mesh.tube('metalDark', [at, bottom + up, out - 0.02], [at, bottom + up, near + 0.02], 0.02, 4);
    const material = random.pick(neonColors);
    const isAlive = random.chance(0.35 + warmth * 0.6);
    for (const side of [-1, 1]) {
        const x = at + side * 0.075;
        const outline: Vec3[] = [
            [x, bottom + 0.1, near + 0.07],
            [x, bottom + 0.1, far - 0.07],
            [x, bottom + high - 0.1, far - 0.07],
            [x, bottom + high - 0.1, near + 0.07],
        ];
        if (isAlive)
            addNeonTube(
                context,
                outline,
                {
                    material,
                    closed: true,
                    behavior: { kind: 'buzz' },
                    candela: side > 0 ? 1.6 : undefined,
                    radius: 0.02,
                },
                [0, -0.5, 0.3],
            );
        else
            for (const [index, from] of outline.entries())
                mesh.tube('deadBulb', from, outline[(index + 1) % outline.length], 0.02, 5);
    }
};

/** What stands on a flat roof between `x` and `z`: a tank on legs, or an aerial nobody has turned in years. */
export const addRoofGear = (context: ChunkContext, [x, z]: readonly [number, number], foot: number): void => {
    const { mesh, random } = context;
    if (random.chance(0.4)) {
        for (const [dx, dz] of [
            [-0.4, -0.4],
            [0.4, -0.4],
            [0.4, 0.4],
            [-0.4, 0.4],
        ])
            mesh.tube('metalRust', [x + dx, foot, z + dz], [x + dx, foot + 0.9, z + dz], 0.04, 4);
        mesh.cylinder('plankOld', [x, z], 0.62, [foot + 0.9, foot + 2.2], { segments: 12, capped: true });
        mesh.cylinder('metalRust', [x, z], 0.66, [foot + 2.2, foot + 2.28], { segments: 12, capped: true });
        return;
    }
    const high = random.range(1.2, 2.4);
    mesh.tube('metalDark', [x, foot, z], [x, foot + high, z], 0.02, 4);
    for (let arm = 0; arm < 4; arm++) {
        const [y, reach] = [foot + high - arm * 0.16, lerp(0.22, 0.5, arm / 3)];
        mesh.tube('metalDark', [x - reach, y, z], [x + reach, y, z], 0.009, 3);
    }
};
