import type { MaterialKey } from '../../materials/materialCatalog';
import { turnRound } from '../../shared/math';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { addFire, addSmoke, type PlumeShape } from '../elements/plumes';
import { drawRim, type Hub } from '../elements/turnedParts';
import type { MeshBatcher } from '../MeshBatcher';
import type { Tempo } from './machineProps';

/** How every red lamp over a yard blinks: all on one beat, so a chunk's are drawn at once. */
export const yardBeacon = { kind: 'blink', periodSeconds: 2.6, duty: 0.4 } as const satisfies LightBehavior;

/** The way the smoke of every chimney leans, along x and z: one wind blows over all of them. */
const windLean: Vec2 = [0.85, 0.5];

/** A ladder of rungs up the +z side of something round, `out` from its middle, over `[from, to]`. */
const drawLadder = (mesh: MeshBatcher, out: number, [from, to]: Vec2): void => {
    for (const x of [-0.19, 0.19]) mesh.tube('rustDeep', [x, from, out], [x, to, out], 0.025, 4);
    for (let y = from + 0.2; y < to; y += 0.6)
        mesh.box('rustDeep', [-0.19, y, out - 0.012], [0.19, y + 0.025, out + 0.012]);
};

/** A gallery round something round: a grating ring with a rail, `radius` out from `at` at `height`. Out of reach. */
const drawGallery = (mesh: MeshBatcher, [x, z]: Vec2, [inner, outer]: Vec2, height: number): void => {
    const sides = 10;
    mesh.disc('grating', [x, z], [inner, outer], height, 'up');
    mesh.disc('grating', [x, z], [inner, outer], height - 0.05, 'down');
    for (let side = 0; side < sides; side++) {
        const [a, b] = [side, side + 1].map((step) => (step / sides) * turnRound);
        const at = (angle: number, y: number): Vec3 => [x + Math.cos(angle) * outer, y, z + Math.sin(angle) * outer];
        mesh.tube('rustBright', at(a, height + 1), at(b, height + 1), 0.025, 4);
        mesh.tube('rustBright', at(a, height), at(a, height + 1), 0.02, 4);
    }
};

/** Smoke from a mouth at `base`, leaning with the one wind however the frame it is drawn in is turned. */
const addLeaningSmoke = (
    context: ChunkContext,
    base: Vec3,
    shape: Omit<PlumeShape, 'lean'>,
    smoke: 'sootSmoke' | 'ashSmoke' | 'acidSmoke',
): void => {
    const { mesh } = context;
    const [x, y, z] = mesh.toChunk([0, 0, 0]);
    const blown = shape.height * 0.6;
    const lean = mesh.fromChunk([x + windLean[0] * blown, y, z + windLean[1] * blown]);
    addSmoke(context, base, { ...shape, lean: [lean[0], lean[2]] }, smoke);
};

/**
 * A works' chimney, `height` tall and `radius` across its foot: brick, concrete or steel in stays, ringed with iron
 * bands or painted in red and white, red lamps blinking round its lip, and smoke pouring out of it.
 */
export const addChimney = (
    context: ChunkContext,
    placement: PropPlacement,
    {
        height,
        radius,
        body,
        smoke,
    }: {
        height: number;
        radius: number;
        body: 'brick' | 'concrete' | 'steel';
        smoke?: 'sootSmoke' | 'ashSmoke' | 'acidSmoke';
    },
): Vec3 => {
    let lip: Vec3 = [0, 0, 0];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const material = ({ brick: 'worksBrick', concrete: 'worksConcrete', steel: 'worksPlate' } as const)[body];
        const top = radius * (body === 'steel' ? 0.9 : 0.62);
        const radiusAt = (y: number) => radius + (top - radius) * (y / height);
        mesh.cylinder(material, [0, 0], radius, [0, height], { topRadius: top, segments: 20, capped: false });
        mesh.cylinder('sootyIron', [0, 0], radius + 0.2, [0, 0.5], { segments: 20 });
        mesh.cylinder('greasyIron', [0, 0], top + 0.14, [height - 0.7, height + 0.1], { segments: 20 });
        if (body === 'concrete')
            for (const share of [0.72, 0.84]) {
                const [y0, y1] = [height * share, height * (share + 0.06)];
                mesh.cylinder('warningPaint', [0, 0], radiusAt(y0) + 0.02, [y0, y1], {
                    topRadius: radiusAt(y1) + 0.02,
                    segments: 20,
                    capped: false,
                });
            }
        else
            for (let y = 2.4; y < height - 1.5; y += body === 'brick' ? 3.2 : 4.4)
                mesh.cylinder('rustDeep', [0, 0], radiusAt(y) + 0.045, [y, y + 0.16], {
                    segments: 16,
                    capped: false,
                });
        drawLadder(mesh, radius + 0.16, [2.2, height * 0.35]);
        drawGallery(mesh, [0, 0], [top * 0.9, top + 0.95], height * 0.9);
        for (const side of [-1, 1])
            mesh.sphere(
                { material: 'warningRed', animation: yardBeacon },
                [side * (top + 0.95), height * 0.9 + 1.1, 0],
                0.12,
                4,
            );
        if (smoke) {
            const tall = height * random.range(0.8, 1.15);
            const shape = { mouth: top * 0.82, opens: random.range(3.2, 4.4), height: tall };
            addLeaningSmoke(context, [0, height, 0], shape, smoke);
        }
        lip = mesh.toChunk([0, height * 0.55, radiusAt(height * 0.55)]);
        context.addCircleCollider([0, 0], radius + 0.2);
    });
    return lip;
};

/**
 * A pier of chimneys, as many shafts to it as to a pier of a cathedral: the great one goes up until the smog has it, and
 * the lesser ones round it stop short at heights of their own, one of them smoking. Stands on a foot 4.2 m across.
 */
export const addStackPier = (context: ChunkContext, placement: PropPlacement): Vec3 => {
    let tied: Vec3 = [0, 0, 0];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const shafts = random.integer(5, 7);
        mesh.cylinder('worksConcrete', [0, 0], 2.05, [0, 0.9], { topRadius: 1.85, segments: 12 });
        mesh.cylinder('worksBrick', [0, 0], 1.25, [0.8, random.range(48, 56)], {
            topRadius: 0.8,
            segments: 14,
            capped: false,
        });
        for (let y = 5; y < 34; y += 4.8)
            mesh.cylinder('rustDeep', [0, 0], 1.95 - y * 0.012, [y, y + 0.3], { segments: 12 });
        for (let shaft = 0; shaft < shafts; shaft++) {
            const angle = (shaft / shafts) * turnRound;
            const at: Vec2 = [Math.cos(angle) * 1.5, Math.sin(angle) * 1.5];
            const [radius, top] = [random.range(0.26, 0.44), 15 + ((shaft * 3) % shafts) * 4 + random.range(0, 3)];
            const steel = random.pick(['worksPlate', 'rustDeep', 'sootyIron'] as const);
            mesh.cylinder(steel, at, radius, [0.8, top], { topRadius: radius * 0.85, segments: 8, capped: false });
            mesh.cylinder('greasyIron', at, radius + 0.08, [top - 0.4, top + 0.1], { segments: 8 });
            // Its shoulder, leaning in on the great one.
            mesh.tube('rustDeep', [at[0], top - 1.6, at[1]], [at[0] * 0.4, top + 1.4, at[1] * 0.4], 0.12, 5);
            if (shaft === 0)
                addLeaningSmoke(
                    context,
                    [at[0], top, at[1]],
                    { mouth: radius * 0.8, opens: 5, height: 17 },
                    'sootSmoke',
                );
        }
        drawLadder(mesh, 2, [1, 12]);
        tied = mesh.toChunk([0, 8.6, 1.9]);
        context.addCircleCollider([0, 0], 2.1);
    });
    return tied;
};

/**
 * A flare stack: a thin pipe held up by three legs, its mouth burning off whatever the yard cannot use, in a low
 * guttering flame that bursts into a ball of fire every few seconds.
 */
export const addFlareStack = (
    context: ChunkContext,
    placement: PropPlacement,
    { height, candela, period, phase }: { height: number; candela: number; period: number; phase: number },
): Vec3 => {
    let top: Vec3 = [0, 0, 0];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const spread = 0.95;
        mesh.cylinder('rustBright', [0, 0], 0.2, [0, height], { segments: 10, capped: false });
        mesh.cylinder('greasyIron', [0, 0], 0.34, [height - 0.7, height], { topRadius: 0.44, segments: 12 });
        const foot = (leg: number, y: number): Vec3 => {
            const angle = (leg / 3) * turnRound;
            const out = spread * (1 - (y / (height * 0.86)) * 0.75);
            return [Math.cos(angle) * out, y, Math.sin(angle) * out];
        };
        const stages = Math.max(3, Math.round(height / 2.2));
        for (let leg = 0; leg < 3; leg++) {
            mesh.tube('rustDeep', foot(leg, 0), foot(leg, height * 0.86), 0.06, 5);
            for (let stage = 0; stage < stages; stage++) {
                const [low, high] = [stage, stage + 1].map((step) => (step / stages) * height * 0.86);
                mesh.tube('rustDeep', foot(leg, low), foot(leg + 1, high), 0.028, 4);
                mesh.tube('rustDeep', foot(leg, high), foot(leg + 1, high), 0.028, 4);
            }
        }
        mesh.tube('rustBright', [0, 0.35, 0], [0, 0.35, 1.5], 0.13, 8);
        addFire(
            context,
            [0, height - 0.1, 0],
            { mouth: 0.42, opens: 2.6, height: 5.2, lean: [0.9, 0.5] },
            { behavior: { kind: 'burst', periodSeconds: period, phase }, candela },
        );
        top = mesh.toChunk([0, height * 0.8, 0.25]);
        context.addCircleCollider([0, 0], spread + 0.1);
    });
    return top;
};

/** A stack of porcelain sheds: what holds a live wire away from the iron under it. Its tip, in the current frame. */
const drawBushing = (mesh: MeshBatcher, [x, y, z]: Vec3, length: number): Vec3 => {
    const sheds = 5;
    const profile: Vec2[] = Array.from({ length: sheds }, (_, shed): Vec2[] => {
        const at = (shed / sheds) * length;
        return [
            [0.07, at],
            [0.16, at + 0.03],
            [0.07, at + (length / sheds) * 0.55],
        ];
    }).flat();
    mesh.lathe('insulatorGlaze', [x, y, z], [...profile, [0.05, length], [0, length + 0.02]], 8);
    mesh.sphere('wornSteel', [x, y + length + 0.05, z], 0.07, 6);
    return [x, y + length + 0.1, z];
};

/** Lightning jumping between two points of the current frame, crackling now and then, and the light it throws. */
export const addArc = (context: ChunkContext, from: Vec3, to: Vec3, candela = 30): void => {
    const { random } = context;
    addGlow(
        context,
        'arcBlue',
        {
            behavior: { kind: 'arc' },
            lightPosition: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
            candela,
        },
        (slot) => {
            const reach = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
            const pieces = Math.max(4, Math.round(reach * 5));
            let last = from;
            for (let piece = 1; piece <= pieces; piece++) {
                const t = piece / pieces;
                const stray = piece === pieces ? 0 : reach * 0.09;
                const next = from.map(
                    (value, axis) => value + (to[axis] - value) * t + random.range(-stray, stray),
                ) as Vec3;
                context.mesh.tube(slot, last, next, 0.018, 3);
                last = next;
            }
        },
    );
};

/**
 * A transformer the size of a van, humming in its own oil: finned flanks, a conservator drum, three bushings that
 * arc from one to the next. Returns the bushings' tips for wires.
 */
export const addTransformer = (context: ChunkContext, placement: PropPlacement, arcs: boolean): Vec3[] => {
    const tips: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        context.addEmitter('transformer', [0, 1.2, 0]);
        mesh.box('worksConcrete', [-1.75, 0, -1.15], [1.75, 0.22, 1.15], ['bottom']);
        mesh.box('machineGreen', [-1.3, 0.22, -0.62], [1.3, 2.1, 0.62], ['bottom']);
        mesh.box('sootyIron', [-1.36, 2.02, -0.68], [1.36, 2.14, 0.68]);
        for (const side of [-1, 1])
            for (let fin = 0; fin < 11; fin++) {
                const x = -1.15 + fin * 0.23;
                mesh.box('machineGreen', [x - 0.02, 0.45, side * 0.62], [x + 0.02, 1.9, side * 1.02]);
            }
        mesh.tube('sootyIron', [-1.2, 2.75, -0.35], [0.5, 2.75, -0.35], 0.27, 12, true);
        for (const x of [-0.9, 0.2]) mesh.tube('sootyIron', [x, 2.1, -0.35], [x, 2.6, -0.35], 0.05, 5);
        const heads = [-0.85, 0, 0.85].map((x) => drawBushing(mesh, [x, 2.12, 0.28], 1.05));
        tips.push(...heads.map((tip) => mesh.toChunk(tip)));
        mesh.box('hazardYellow', [-0.3, 1.1, 0.625], [0.3, 1.5, 0.64]);
        mesh.triangle(
            'greasyIron',
            [
                [-0.1, 1.2, 0.645],
                [0.1, 1.2, 0.645],
                [0, 1.42, 0.645],
            ],
            [0, 0, 1],
        );
        if (arcs) addArc(context, heads[0], heads[1]);
        context.addBoxCollider({ x0: -1.75, z0: -1.15, x1: 1.75, z1: 1.15 }, { top: 2.6 });
    });
    return tips;
};

/** The beam of a pumpjack over its post at `beam` up, a girder of plate, and the curved horse's head its rod hangs from. */
const drawWalkingBeam = (mesh: MeshBatcher, beam: number): void => {
    mesh.box('rustBright', [-2.2, beam + 0.03, -0.05], [2.25, beam + 0.31, 0.05], ['top', 'bottom']);
    for (const y of [beam - 0.02, beam + 0.31]) mesh.box('rustBright', [-2.2, y, -0.15], [2.3, y + 0.05, 0.15]);
    for (const x of [-1.5, -0.75, 0, 0.75, 1.5])
        mesh.box('rustBright', [x - 0.02, beam + 0.03, -0.13], [x + 0.02, beam + 0.31, 0.13], ['top', 'bottom']);
    // Its face keeps to a circle about the post, so that the rod under it hangs plumb however it nods.
    const reach = 2.68;
    const face = Array.from({ length: 8 }, (_, step): Vec2 => {
        const angle = 0.3 - (step / 7) * 0.62;
        return [Math.cos(angle) * reach, beam + 0.1 + Math.sin(angle) * reach];
    });
    const cheek: Vec2[] = [[2.12, beam + 0.42], ...face, [2.2, beam - 0.12]];
    // Outlines are drawn looking along x, so its frame is turned a quarter to look along z.
    mesh.withFrame({ position: [0, 0], turns: 1 }, () => {
        for (const side of [-1, 1]) mesh.extrudeSide('rustBright', cheek, [side * 0.14 - 0.025, side * 0.14 + 0.025]);
        const edge = (across: number): Vec3[] => face.map(([z, y]) => [across, y, z]);
        mesh.strip('hazardYellow', edge(-0.13), edge(0.13), [0, 0, 1]);
    });
};

/** One crank of a pumpjack about `[x, y, z]`: a flat arm, and the pear of cast iron bolted to its far end. */
const drawCounterweight = (mesh: MeshBatcher, [x, y, z]: Vec3): void => {
    const pear = Array.from({ length: 11 }, (_, step): Vec2 => {
        const angle = Math.PI * (1 + step / 10);
        return [Math.cos(angle) * 0.42, -0.62 + Math.sin(angle) * 0.4];
    });
    mesh.withFrame(
        { position: [x, z], turns: 1 },
        () => {
            mesh.extrudeSide('greasyIron', [...pear, [0.16, -0.2], [-0.16, -0.2]], [-0.12, 0.12]);
            mesh.box('sootyIron', [-0.14, -0.86, -0.1], [0.14, 0.66, 0.1]);
            mesh.tube('sootyIron', [-0.17, 0, 0], [0.17, 0, 0], 0.17, 10, true);
            mesh.tube('greasyIron', [-0.17, 0.56, 0], [0.17, 0.56, 0], 0.09, 8, true);
        },
        y,
    );
};

/** What stands still about a pumpjack: braces and a ladder to its post, its gearbox, the belt from its motor and the tree on its well. */
const finishPumpjack = (mesh: MeshBatcher, beam: number, [crankX, crankY]: Vec3): void => {
    for (const z of [-0.5, 0.5]) {
        const inwards = (height: number) => z * (1 - (0.75 * height) / beam);
        const [low, high] = [1.3, 2.7];
        for (const height of [low, high]) {
            const half = 0.7 * (1 - height / beam);
            mesh.tube('rustBright', [-half, height, inwards(height)], [half, height, inwards(height)], 0.04, 5);
        }
    }
    for (let rung = 0.55; rung < beam - 0.4; rung += 0.34) {
        const [x, half] = [0.7 * (1 - rung / beam) + 0.05, 0.5 * (1 - (0.75 * rung) / beam)];
        mesh.tube('rustBright', [x, rung, -half], [x, rung, half], 0.018, 4);
    }
    mesh.tube('greasyIron', [0, beam, -0.24], [0, beam, 0.24], 0.13, 10, true);
    mesh.box('sootyIron', [crankX - 0.5, 0.28, -0.28], [crankX + 0.45, crankY + 0.22, 0.28], ['bottom']);
    mesh.tube('greasyIron', [crankX, crankY, -0.5], [crankX, crankY, 0.5], 0.1, 8, true);
    // The guard over its belt, between the motor and the gearbox.
    mesh.withFrame({ position: [0, 0], turns: 1 }, () =>
        mesh.extrudeSide(
            'hazardYellow',
            [
                [-3.2, 0.62],
                [-2.95, 0.42],
                [crankX + 0.1, 0.5],
                [crankX + 0.3, 0.9],
                [crankX, 1.2],
                [-2.95, 0.98],
                [-3.18, 0.85],
            ],
            [-0.645, -0.56],
        ),
    );
    const well = 2.66;
    mesh.tube('rustDeep', [well - 0.42, 1.0, 0], [well + 0.42, 1.0, 0], 0.07, 8, true);
    mesh.cylinder('sootyIron', [well, 0], 0.24, [0.2, 0.32], { segments: 10 });
    mesh.cylinder('greasyIron', [well, 0], 0.09, [1.3, 1.62], { topRadius: 0.06, segments: 8 });
    for (const side of [-1, 1]) {
        const wheel: Hub = { center: [well + side * 0.3, 1.0, 0.2], axis: 'z' };
        drawRim(
            mesh,
            'warningPaint',
            wheel,
            [
                [0.12, 0],
                [0.12, 0.03],
                [0.08, 0.03],
                [0.08, 0],
            ],
            10,
        );
        mesh.tube('sootyIron', [well + side * 0.3, 1.0, 0], [well + side * 0.3, 1.0, 0.22], 0.025, 5, true);
        mesh.box('warningPaint', [well + side * 0.3 - 0.1, 0.985, 0.205], [well + side * 0.3 + 0.1, 1.015, 0.225]);
    }
};

/** An oil well's nodding pump along x: the beam rocks, its horse's head dips, the crank and its weights go round. */
export const addPumpjack = (context: ChunkContext, placement: PropPlacement, tempo: Tempo): Vec3 => {
    let head: Vec3 = [0, 0, 0];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const beam = 4.1;
        mesh.box('sootyIron', [-2.7, 0, -0.55], [2.3, 0.28, 0.55], ['bottom']);
        for (const z of [-0.5, 0.5]) {
            mesh.tube('rustBright', [-0.7, 0.25, z], [0, beam, z * 0.25], 0.08, 6);
            mesh.tube('rustBright', [0.7, 0.25, z], [0, beam, z * 0.25], 0.08, 6);
        }
        mesh.driven({ kind: 'rock', pivot: [0, beam, 0], axis: [0, 0, 1], angle: 0.3, ...tempo }, () => {
            mesh.box('greasyIron', [-2.35, beam - 0.2, -0.3], [-1.9, beam + 0.1, 0.3]);
            mesh.weighing(12 + mesh.furnitureBoxTriangles * 2, () => drawWalkingBeam(mesh, beam));
        });
        const crank: Vec3 = [-2.05, 1.25, 0];
        mesh.driven(
            { kind: 'turn', pivot: crank, axis: [0, 0, 1], rate: tempo.rate, phase: tempo.phase + 0.25 },
            () => {
                mesh.weighing(mesh.furnitureBoxTriangles * 4, () => {
                    for (const z of [-0.42, 0.42]) drawCounterweight(mesh, [crank[0], crank[1], z]);
                });
            },
        );
        // The pitman arms and the well's rod only go up and down: close enough to the arcs they follow.
        mesh.driven({ kind: 'slide', travel: [0, -0.6, 0], ...tempo }, () => {
            for (const z of [-0.34, 0.34]) mesh.tube('wornSteel', [-2.1, 1.35, z], [-2.12, beam - 0.1, z], 0.045, 5);
        });
        mesh.driven({ kind: 'slide', travel: [0, 0.68, 0], ...tempo }, () =>
            mesh.tube('wornSteel', [2.66, 1.7, 0], [2.66, beam - 0.6, 0], 0.03, 5),
        );
        mesh.cylinder('rustDeep', [2.66, 0], 0.16, [0, 1.3], { segments: 10 });
        mesh.cylinder('sootyIron', [2.66, 0], 0.26, [0.7, 0.85], { segments: 10 });
        mesh.box('machineGreen', [-3.4, 0, -0.45], [-2.6, 1.1, 0.45], ['bottom']);
        mesh.withoutHolding(() => finishPumpjack(mesh, beam, crank));
        head = mesh.toChunk([0, beam + 0.4, 0]);
        context.addBoxCollider({ x0: -3.4, z0: -0.65, x1: 2.95, z1: 0.65 });
    });
    return head;
};

/** A tank farm's tank: welded rings of rusting plate, a stair winding up its side that no one can reach, and a domed lid. */
export const addStorageTank = (
    context: ChunkContext,
    placement: PropPlacement,
    { radius, height, spill }: { radius: number; height: number; spill?: MaterialKey },
): Vec3 => {
    let top: Vec3 = [0, 0, 0];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        mesh.cylinder('worksPlate', [0, 0], radius, [0, height], { segments: 28, capped: false });
        mesh.lathe(
            'rustDeep',
            [0, height, 0],
            [
                [radius + 0.06, -0.14],
                [radius + 0.06, 0],
                [radius * 0.55, radius * 0.14],
                [0, radius * 0.2],
            ],
            24,
        );
        for (let y = 1.6; y < height; y += 1.9)
            mesh.cylinder('rustDeep', [0, 0], radius + 0.03, [y, y + 0.09], { segments: 28, capped: false });
        const steps = Math.round((height - 2.3) / 0.28);
        for (let step = 0; step < steps; step++) {
            const angle = step * (0.3 / radius) + 0.4;
            const at: Vec3 = [Math.cos(angle) * (radius + 0.32), 2.3 + step * 0.28, Math.sin(angle) * (radius + 0.32)];
            mesh.orientedBox('grating', at, [0.6, 0.04, 0.3], [0, -angle, 0]);
            if (step % 3 === 0)
                mesh.box('rustBright', [at[0] - 0.02, at[1], at[2] - 0.02], [at[0] + 0.02, at[1] + 0.95, at[2] + 0.02]);
        }
        if (spill) mesh.orientedBox(spill, [0, height * 0.42, radius + 0.005], [0.5, height * 0.84, 0.03], [0, 0, 0]);
        mesh.tube('rustBright', [0, 0.45, radius], [0, 0.45, radius + 0.7], 0.14, 8);
        top = mesh.toChunk([0, height + 0.1, radius * 0.6]);
        context.addCircleCollider([0, 0], radius + 0.06);
    });
    return top;
};

/** A refinery's column: a tall vessel in rings of galleries, pipes running down its side, venting at the top. */
export const addProcessColumn = (
    context: ChunkContext,
    placement: PropPlacement,
    { radius, height }: { radius: number; height: number },
): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        mesh.cylinder('worksConcrete', [0, 0], radius + 0.35, [0, 0.8], { segments: 14 });
        mesh.lathe(
            random.pick(['rustBright', 'sootyIron', 'machineGreen'] as const),
            [0, 0.8, 0],
            [
                [radius, 0],
                [radius, height * 0.55],
                [radius * 0.76, height * 0.6],
                [radius * 0.76, height - 1.4],
                [radius * 0.5, height - 0.95],
                [0, height - 0.8],
            ],
            18,
        );
        for (const share of [0.32, 0.58, 0.84]) {
            const y = height * share;
            drawGallery(mesh, [0, 0], [radius * 0.7, radius + 0.85], y);
            anchors.push(mesh.toChunk([radius + 0.85, y + 1, 0]));
            const lamp: Vec3 = [0, y + 1.3, radius + 0.85];
            mesh.sphere('sodiumLamp', lamp, 0.09, 6);
        }
        for (let pipe = 0; pipe < 4; pipe++) {
            const angle = 0.7 + pipe * 0.55;
            const out = radius + 0.22;
            const at: Vec2 = [Math.cos(angle) * out, Math.sin(angle) * out];
            const top = height * random.range(0.5, 0.95);
            mesh.tube('rustDeep', [at[0], 0.4, at[1]], [at[0], top, at[1]], random.range(0.06, 0.15), 7);
            mesh.tube('rustDeep', [at[0], top, at[1]], [at[0] * 0.5, top + 0.35, at[1] * 0.5], 0.09, 6);
        }
        drawLadder(mesh, radius + 0.14, [2.4, height * 0.32]);
        context.addCircleCollider([0, 0], radius + 0.4);
    });
    return anchors;
};
