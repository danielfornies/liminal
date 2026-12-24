import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, type SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';

const turnRound = Math.PI * 2;

/** The old paints wrecks still wear between their rust. */
const wreckPaints = ['wreckTeal', 'wreckOchre', 'wreckBone', 'wreckOxblood'] as const satisfies MaterialKey[];

/** The paint every wreck and torn plate of a chunk wears: one to a chunk, so all its junk is drawn at once. */
export const wreckPaintOf = ({ info: { worldSeed, coordinates } }: ChunkContext): MaterialKey =>
    wreckPaints[hash(worldSeed, coordinates.x, coordinates.z, 'wreck paint') % wreckPaints.length];

/** Draws one piece of junk in its own frame, resting on 0, in the chunk's wreck paint and bare iron. */
type JunkPiece = (mesh: MeshBatcher, random: SeededRandom, paint: MaterialKey) => void;

/** A washing machine, its porthole hanging open on a black drum. */
const drawWasher: JunkPiece = (mesh, random, paint) => {
    mesh.box(paint, [-0.3, 0, -0.29], [0.3, 0.84, 0.29]);
    mesh.box('sootyIron', [-0.27, 0.7, 0.29], [0.27, 0.8, 0.302], ['n']);
    mesh.tube('wornSteel', [0, 0.38, 0.28], [0, 0.38, 0.315], 0.2, 12, true);
    mesh.tube('greasyIron', [0, 0.38, 0.3], [0, 0.38, 0.32], 0.155, 12, true);
    for (const x of [-0.2, 0.12, 0.2])
        mesh.tube('wornSteel', [x, 0.75, 0.29], [x, 0.75, 0.325], x < 0 ? 0.035 : 0.022, 6, true);
    const swing = random.range(0.5, 1.9);
    mesh.tube(
        'rustDeep',
        [0.2 + Math.cos(swing) * 0.17, 0.38, 0.32 + Math.sin(swing) * 0.17],
        [0.2 + Math.cos(swing) * 0.17 - Math.sin(swing) * 0.03, 0.38, 0.32 + Math.sin(swing) * 0.17 + 0.02],
        0.17,
        10,
        true,
    );
};

/** An engine block torn out whole: fins, pots, a pulley at its nose and a sump gone black. */
const drawEngine: JunkPiece = (mesh, _random, _paint) => {
    mesh.box('greasyIron', [-0.2, 0, -0.34], [0.2, 0.18, 0.34]);
    mesh.box('sootyIron', [-0.26, 0.16, -0.38], [0.26, 0.46, 0.38]);
    for (const z of [-0.27, -0.09, 0.09, 0.27]) {
        mesh.cylinder('wornSteel', [0.02, z], 0.075, [0.46, 0.56], { segments: 7 });
        mesh.tube('rustBright', [-0.24, 0.36, z], [-0.38, 0.2, z * 0.7], 0.04, 5);
    }
    for (let fin = 0; fin < 6; fin++) {
        const z = -0.33 + fin * 0.13;
        mesh.box('greasyIron', [0.26, 0.2, z], [0.31, 0.42, z + 0.03]);
    }
    mesh.tube('rustDeep', [-0.38, 0.19, -0.24], [-0.38, 0.19, 0.3], 0.05, 6);
    mesh.tube('wornSteel', [0, 0.24, 0.38], [0, 0.24, 0.46], 0.14, 10, true);
    mesh.tube('greasyIron', [0.15, 0.42, 0.38], [0.15, 0.42, 0.44], 0.07, 8, true);
};

/** A car crushed to a cube: its skin folded in layers, a wheel and a run of chrome still showing in the side. */
const drawCrushedCar: JunkPiece = (mesh, random, paint) => {
    const layers = 6;
    for (let layer = 0; layer < layers; layer++) {
        const y = layer * 0.14;
        const reach = (): number => random.range(0.44, 0.56);
        mesh.orientedBox(
            layer % 3 === 2 ? random.pick(['rustDeep', 'sootyIron', 'greasyIron'] as const) : paint,
            [random.range(-0.03, 0.03), y + 0.08, random.range(-0.03, 0.03)],
            [reach() * 2, 0.15, reach() * 2],
            [random.range(-0.05, 0.05), random.range(-0.07, 0.07), random.range(-0.05, 0.05)],
        );
    }
    mesh.tube('greasyIron', [0.2, 0.36, 0.46], [0.24, 0.38, 0.58], 0.2, 10, true);
    mesh.tube('wornSteel', [0.2, 0.36, 0.57], [0.24, 0.38, 0.59], 0.11, 8, true);
    mesh.orientedBox('wornSteel', [-0.25, 0.6, 0.55], [0.55, 0.05, 0.05], [0, 0.1, 0.22]);
};

/** A great toothed wheel lying on its face. */
const drawGear: JunkPiece = (mesh, random) => {
    const radius = random.range(0.24, 0.42);
    const iron = random.pick(['rustBright', 'sootyIron', 'rustDeep'] as const);
    mesh.cylinder(iron, [0, 0], radius, [0, 0.09], { segments: 14 });
    const teeth = 11;
    for (let tooth = 0; tooth < teeth; tooth++) {
        const angle = (tooth / teeth) * turnRound;
        const at: Vec3 = [Math.cos(angle) * (radius + 0.03), 0.045, Math.sin(angle) * (radius + 0.03)];
        mesh.orientedBox(iron, at, [0.1, 0.085, 0.08], [0, -angle, 0]);
    }
    mesh.cylinder('greasyIron', [0, 0], radius * 0.32, [0.06, 0.15], { segments: 8 });
};

/** A coil spring as long as an arm, off something heavy. */
const drawSpring: JunkPiece = (mesh, random) => {
    const [coils, around, radius] = [4, 7, random.range(0.09, 0.14)];
    const at = (step: number): Vec3 => {
        const angle = (step / around) * turnRound;
        return [(step / around) * 0.13 - 0.26, radius + 0.02 + Math.cos(angle) * radius, Math.sin(angle) * radius];
    };
    for (let step = 0; step < coils * around; step++) mesh.tube('rustBright', at(step), at(step + 1), 0.018, 4);
};

/** A radiator off a wall, its ribs showing. */
const drawRadiator: JunkPiece = (mesh, _random, paint) => {
    for (let rib = 0; rib < 9; rib++) {
        const x = -0.44 + rib * 0.11;
        mesh.box(paint, [x - 0.04, 0.06, -0.06], [x + 0.04, 0.62, 0.06]);
    }
    for (const y of [0.12, 0.54]) mesh.tube('rustDeep', [-0.54, y, 0], [0.52, y, 0], 0.028, 6);
};

/** A length of pipe with a flange on each end, bolts still in one of them. */
const drawFlangedPipe: JunkPiece = (mesh, random) => {
    const [half, radius] = [random.range(0.35, 0.8), random.pick([0.09, 0.14, 0.2])];
    const steel = random.pick(['rustDeep', 'rustBright', 'machineGreen'] as const);
    mesh.tube(steel, [-half, radius + 0.05, 0], [half, radius + 0.05, 0], radius, 9);
    mesh.tube('greasyIron', [-half + 0.02, radius + 0.05, 0], [half - 0.02, radius + 0.05, 0], radius * 0.86, 9, true);
    for (const end of [-1, 1])
        mesh.tube(steel, [end * half, radius + 0.05, 0], [end * (half - 0.05), radius + 0.05, 0], radius + 0.05, 9);
    for (let bolt = 0; bolt < 6; bolt++) {
        const angle = (bolt / 6) * turnRound;
        const [y, z] = [radius + 0.05 + Math.cos(angle) * (radius + 0.025), Math.sin(angle) * (radius + 0.025)];
        mesh.tube('wornSteel', [half - 0.06, y, z], [half + 0.03, y, z], 0.012, 4);
    }
};

/** A barrel, ribbed, dented and lying where it rolled. */
const drawBarrel: JunkPiece = (mesh, _random, paint) => {
    const profile: Vec2[] = [
        [0, 0],
        [0.28, 0],
        [0.28, 0.27],
        [0.3, 0.29],
        [0.28, 0.31],
        [0.27, 0.56],
        [0.3, 0.59],
        [0.28, 0.61],
        [0.28, 0.86],
        [0.25, 0.86],
        [0.25, 0.83],
        [0, 0.83],
    ];
    mesh.lathe(paint, [0, 0, 0], profile, 11);
    mesh.cylinder('greasyIron', [0.14, 0.05], 0.035, [0.83, 0.85], { segments: 6 });
};

/** A girder cut off short, an I from its end. */
const drawGirder: JunkPiece = (mesh, random) => {
    const half = random.range(0.5, 1.1);
    const steel = random.pick(['rustDeep', 'rustBright', 'sootyIron'] as const);
    for (const y of [0, 0.2]) mesh.box(steel, [-half, y, -0.09], [half, y + 0.022, 0.09]);
    mesh.box(steel, [-half, 0.02, -0.012], [half, 0.2, 0.012]);
};

/** A wheel with its tyre rotted on it. */
const drawWheel: JunkPiece = (mesh, _random, paint) => {
    mesh.lathe(
        'greasyIron',
        [0, 0, 0],
        [
            [0.2, 0.02],
            [0.3, 0],
            [0.34, 0.06],
            [0.34, 0.14],
            [0.3, 0.2],
            [0.2, 0.18],
        ],
        12,
    );
    mesh.cylinder(paint, [0, 0], 0.2, [0.04, 0.13], { segments: 10 });
    mesh.cylinder('greasyIron', [0, 0], 0.05, [0.1, 0.17], { segments: 6 });
};

const junkPieces = {
    washer: drawWasher,
    engine: drawEngine,
    crushedCar: drawCrushedCar,
    gear: drawGear,
    spring: drawSpring,
    radiator: drawRadiator,
    pipe: drawFlangedPipe,
    barrel: drawBarrel,
    girder: drawGirder,
    wheel: drawWheel,
} satisfies Record<string, JunkPiece>;

export type JunkKind = keyof typeof junkPieces;

/** What a heap throws up, and how often: what is long or flat most. */
const heaped: Record<JunkKind, number> = {
    washer: 1.2,
    engine: 1,
    crushedCar: 1.1,
    gear: 1.4,
    spring: 0.6,
    radiator: 1,
    pipe: 2,
    barrel: 1.4,
    girder: 2,
    wheel: 2,
};

/** What lies low enough to be trodden round. */
export const strewn = { gear: 1.4, spring: 1.3, pipe: 2, girder: 1.6, wheel: 1.6 } as const satisfies Partial<
    Record<JunkKind, number>
>;

/** One piece of junk lying, leaning or half sunk as `placement` poses it, `elevation` up. */
export const drawJunk = (context: ChunkContext, placement: PropPlacement, kind: JunkKind, elevation = 0): void => {
    const { mesh, random } = context;
    const paint = wreckPaintOf(context);
    mesh.withFrame(placement, () => mesh.withoutRefinement(() => junkPieces[kind](mesh, random, paint)), elevation);
};

/**
 * A heap of scrap: torn plates, girders and whole things thrown up in a mound `radius` across, sharp all over.
 * What is on it can be told apart: washing machines, engines, cars crushed to cubes, gears, wheels.
 */
export const addScrapHeap = (context: ChunkContext, placement: PropPlacement, radius: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const paint = wreckPaintOf(context);
        const height = radius * 0.85;
        mesh.lathe(
            'rustDeep',
            [0, -0.1, 0],
            [
                [radius * 0.96, 0],
                [radius * 0.66, height * 0.42],
                [radius * 0.25, height * 0.78],
                [0, height * 0.82],
            ],
            9,
        );
        const onHeap = (out: number, angle: number): Vec3 => [
            Math.cos(angle) * out * radius,
            height * (0.92 - out * 0.88),
            Math.sin(angle) * out * radius,
        ];
        for (let plate = Math.round(radius * 22); plate > 0; plate--) {
            const at = onHeap(Math.sqrt(random.next()) * 0.95, random.range(0, turnRound));
            const tilt: Vec3 = [random.range(-0.9, 0.9), random.range(0, turnRound), random.range(-0.9, 0.9)];
            const metal = random.chance(0.55) ? paint : random.pick(['rustDeep', 'sootyIron', 'wornSteel'] as const);
            mesh.orientedBox(metal, at, [random.range(0.4, 1.2), 0.03, random.range(0.3, 0.8)], tilt);
        }
        const pieces = Math.round(radius * 9);
        for (let piece = 0; piece < pieces; piece++) {
            // Round the heap in turn, so no side of it is bare.
            const angle = ((piece + random.next()) / pieces) * turnRound * 2;
            const out = piece < pieces * 0.6 ? random.range(0.55, 0.9) : random.range(0, 0.5);
            const [x, y, z] = onHeap(out, angle);
            const pose = {
                yaw: random.range(0, turnRound),
                pitch: random.range(-0.7, 0.7),
                roll: random.range(-0.6, 0.6),
            };
            drawJunk(context, { position: [x, z], turns: 0, pose }, random.weighted(heaped), y - 0.12);
        }
        context.addCircleCollider([0, 0], radius * 0.9, { top: height });
    });
