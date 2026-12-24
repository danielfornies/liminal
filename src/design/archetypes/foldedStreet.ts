import type { ChunkContext } from '../../construction/ChunkContext';
import { addCar, carPaints } from '../../construction/props/car';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { claimClear } from './schoolKit';

/** The road: where it leaves the ground, the radius it bends on, how far round it goes, and half its width. */
const road = { from: -3.2, radius: 8.2, turns: 2.05, half: 2.9, kerb: 0.95 };

/** A point of the road `angle` round its bend, `aside` across it and `lift` off its surface, towards the bend's middle. */
const onRoad = (angle: number, aside: number, lift = 0): Vec3 => {
    const reach = road.radius - lift;
    return [road.from + Math.sin(angle) * reach, road.radius - Math.cos(angle) * reach, aside];
};

/** A strip along the bend between two lines across the road, seen from its upper side or from under it. */
const strip = (
    context: ChunkContext,
    material: MaterialKey,
    [near, far]: Vec2,
    [from, to]: Vec2,
    { lift = 0, under = false }: { lift?: number; under?: boolean } = {},
): void => {
    const steps = Math.max(1, Math.ceil((to - from) / 0.085));
    const way = under ? -1 : 1;
    const normal = (angle: number): Vec3 => [-Math.sin(angle) * way, Math.cos(angle) * way, 0];
    for (let step = 0; step < steps; step++) {
        const [a, b] = [step, step + 1].map((each) => from + ((to - from) * each) / steps);
        context.mesh.smoothQuad(
            material,
            [onRoad(a, near, lift), onRoad(b, near, lift), onRoad(b, far, lift), onRoad(a, far, lift)],
            [normal(a), normal(b), normal(b), normal(a)],
        );
    }
};

/** The road and its pavements going up, over and back: lanes, kerbs, the torn edge, and the earth it took with it. */
const carriageway = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const { half, kerb, turns } = road;
    const outer = half + kerb;
    strip(context, 'wetAsphalt', [-half, half], [0, turns], { lift: 0.02 });
    strip(context, 'rootBank', [-outer, outer], [0.06, turns], { lift: -0.34, under: true });
    for (const side of [-1, 1]) {
        strip(context, 'blockPaving', [side * half, side * outer], [0, turns], { lift: 0.14 });
        for (const [line, at] of [
            [half, -1],
            [outer, 1],
        ] as const) {
            const steps = 24;
            for (let step = 0; step < steps; step++) {
                const [a, b] = [step, step + 1].map((each) => (turns * each) / steps);
                const low = at < 0 ? 0 : -0.34;
                mesh.quad(
                    at < 0 ? 'curb' : 'grimeConcrete',
                    [
                        onRoad(a, side * line, low),
                        onRoad(b, side * line, low),
                        onRoad(b, side * line, 0.14),
                        onRoad(a, side * line, 0.14),
                    ],
                    [0, 0, side * at],
                );
            }
        }
    }
    for (let dash = 0; dash < 9; dash++) {
        const from = 0.05 + dash * 0.23;
        if (from + 0.12 < turns) strip(context, 'roadPaint', [-0.07, 0.07], [from, from + 0.12], { lift: 0.03 });
    }
    // Where it breaks off, lumps of road and a pipe or two stick out over nothing.
    for (let lump = 0; lump < 16; lump++) {
        const size = random.range(0.25, 0.7);
        mesh.orientedBox(
            random.pick(['wetAsphalt', 'grimeConcrete', 'rootBank'] as const),
            onRoad(turns + random.range(-0.01, 0.05), random.range(-outer, outer), random.range(-0.3, 0)),
            [size, size * 0.4, size * 0.8],
            [random.range(0, 3), random.range(0, 3), random.range(0, 3)],
        );
    }
    for (const aside of [-1.7, 2.1])
        mesh.tube('rustDeep', onRoad(turns - 0.05, aside, -0.2), onRoad(turns + 0.11, aside, -0.25), 0.13, 8);
};

/** What went up with it: parked cars that have not slid, and lamps standing square to the road, still lit. */
const standingOnIt = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const { half } = road;
    const paints = random.shuffle([...carPaints]);
    for (const [index, [angle, side]] of (
        [
            [0.62, 1],
            [1.12, -1],
            [1.5, 1],
            [1.86, -1],
        ] as const
    ).entries()) {
        const [x, y, z] = onRoad(angle, side * (half - 1), 0.02);
        mesh.withoutRefinement(() =>
            context.outOfReach(() =>
                context.withFrame(
                    { position: [x, z], turns: 0, elevation: y, pose: { roll: angle }, decay: 'whole' },
                    () => addCar(context, { position: [0, 0], turns: side > 0 ? 1 : 3 }, paints[index % paints.length]),
                ),
            ),
        );
    }
    for (const [angle, side] of [
        [0.36, -1],
        [0.86, 1],
        [1.34, -1],
        [1.8, 1],
    ] as const) {
        const aside = side * (half + 0.55);
        const [foot, head] = [onRoad(angle, aside, 0.14), onRoad(angle, aside, 4.3)];
        const lamp = onRoad(angle, aside - side * 1.1, 4.45);
        mesh.taperedTube('metalDark', foot, head, [0.09, 0.05], 8);
        mesh.tube('metalDark', head, lamp, 0.04, 6);
        mesh.sphere('sodium', lamp, 0.16, 10);
        if (angle < 0.4 || angle > 1.7) context.addLight(lamp, { color: 0xffb25e, candela: 16, behavior: steadyLight });
    }
};

/** Keeps a walker from under the bend, where it is lower than a head, and off the first of its slope. */
const standInWay = (context: ChunkContext): void => {
    const outer = road.half + road.kerb;
    const risesAt = (height: number) => road.from + Math.sqrt(2 * road.radius * height - height ** 2);
    context.addBoxCollider({ x0: risesAt(0.3), z0: -outer, x1: road.from + road.radius + 0.4, z1: outer });
};

/** The quarter turns that bring the road's foot, at -x in its frame, to each side. */
const footTurns: Record<Side, 0 | 1 | 2 | 3> = { w: 0, s: 1, e: 2, n: 3 };

/**
 * A street that goes on level for a few paces and then bends up off the ground, straight up past the roofs and over on
 * itself, with the lamps standing out of it sideways and the cars still parked along the kerb.
 */
const foldedStreet: Archetype = {
    zone: 'street',
    label: 'The street that goes up',
    streetPlace: 'square',
    weight: 1.7,
    build: (context) => {
        const { random, size, mesh, placement } = context;
        const open = sides.filter((side) => context.info.edges[side].shape.kind !== 'wall');
        const turns = footTurns[random.pick(open.length ? open : [...sides])];
        const outer = road.half + road.kerb;
        context.withFrame({ position: [size / 2, size / 2], turns, decay: 'whole' }, () => {
            // The level stretch it starts from.
            mesh.level('wetAsphalt', { x0: -7.8, z0: -road.half, x1: road.from, z1: road.half }, 0.02);
            for (const side of [-1, 1]) {
                const [a, b] = [side * road.half, side * outer].sort((p, q) => p - q);
                mesh.level('blockPaving', { x0: -7.8, z0: a, x1: road.from, z1: b }, 0.024);
            }
            for (const x of [-7.2, -5.4]) mesh.level('roadPaint', { x0: x, z0: -0.07, x1: x + 1, z1: 0.07 }, 0.03);
            placement.reserve(mesh.toChunkRect({ x0: -7.8, z0: -outer, x1: 5.6, z1: outer }));
            carriageway(context);
            standingOnIt(context);
            standInWay(context);
        });
        for (const corner of [
            [1.6, 1.6],
            [size - 1.6, 1.6],
            [1.6, size - 1.6],
            [size - 1.6, size - 1.6],
        ] as Vec2[]) {
            if (!random.chance(0.6) || !claimClear(context, rectAround(corner, 0.35), 0.4)) continue;

            const [x, z] = corner;
            mesh.cylinder('metalDark', corner, 0.09, [0, 0.95], { segments: 10 });
            mesh.sphere('metalDark', [x, 1, z], 0.13, 10);
            context.addCircleCollider(corner, 0.14);
        }
    },
};

export const foldedStreetArchetypes = { foldedStreet } satisfies Record<string, Archetype>;
