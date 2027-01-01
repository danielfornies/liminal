import { Vector3 } from 'three';
import type { MaterialKey } from '../../materials/materialCatalog';
import { cornersRound } from '../../shared/geometry';
import { clamp, lerp } from '../../shared/math';
import { onCircle } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { extrudeOutline } from '../elements/facadeSite';
import { addCrownShade, addLeafClump, addLimb, addSpray, type Foliage } from '../elements/nature';
import { drawSlope, type RoofTiles } from '../elements/villas';
import { addLeafMass, type CreeperId, isCreeper } from '../elements/vines';
import type { MeshBatcher } from '../MeshBatcher';
import { drawEyeBlocks, drawPetalBlocks, drawRingBlocks } from './breezeBlocks';
import { drapeOver } from './estateTrees';

/** What stands along the streets of the estate on the hill: garden walls, umbrella pines, timber poles, signs and bins. */

export const gardenWallKinds = [
    'lattice',
    'clay',
    'boards',
    'scallop',
    'slats',
    'hedge',
    'netting',
    'panels',
    'eyes',
    'rings',
    'petals',
] as const;
/**
 * How a garden is walled off from its street: brick with pale lattice blocks along the top, stone under a band of clay
 * ones, grey blocks with weathered boards over them, white plaster rising in a curve between posts with a pyramid on each,
 * stone under grey slats, brick on a stone foot under a clipped hedge of ivy, a low white wall with green netting strung over
 * it, panels of bare concrete with a narrow band of lattice along their top, or one of the pierced blocks of `breezeBlocks.ts`:
 * eyes over crazy paving between posts of pink granite, rings over roughcast, and grey flowers framed in brick.
 */
export type GardenWallKind = (typeof gardenWallKinds)[number];

/** A way through a garden wall, in metres along it: its gate left open, or shut for good. */
export type GardenGate = {
    span: Vec2;
    isOpen: boolean;
    /** The tiles of the little roof over it, on the gates that have one. */
    roof?: RoofTiles;
    /** Whether an open gate is folded right back along its wall, where the garden behind is too narrow for it to stand out. */
    isFolded?: boolean;
};

/** Half the thickness of a wall and of its posts, and how high the solid part and the whole of it stand. */
const wallHalf = 0.1;
const postHalf = 0.17;
const [solidTop, wallTop] = [0.82, 1.52];

/** A panel of lattice blocks: squares with a diamond in each, which the garden shows through. */
const drawLattice = (mesh: MeshBatcher, clay: MaterialKey, [x0, x1]: Vec2, [y0, y1]: Vec2): void => {
    const [columns, rows] = [Math.max(1, Math.round((x1 - x0) / 0.35)), Math.max(1, Math.round((y1 - y0) / 0.35))];
    const [wide, high] = [(x1 - x0) / columns, (y1 - y0) / rows];
    for (let column = 1; column < columns; column++)
        mesh.box(
            clay,
            [x0 + column * wide - 0.018, y0, -0.05],
            [x0 + column * wide + 0.018, y1, 0.05],
            ['top', 'bottom'],
        );
    for (let row = 1; row < rows; row++)
        mesh.box(clay, [x0, y0 + row * high - 0.018, -0.05], [x1, y0 + row * high + 0.018, 0.05], ['e', 'w']);
    const bar = Math.round(Math.hypot(wide, high) * 50) / 100;
    const slope = Math.atan2(high, wide);
    for (let column = 0; column < columns; column++)
        for (let row = 0; row < rows; row++)
            for (const [across, up] of cornersRound)
                mesh.orientedBox(
                    clay,
                    [x0 + (column + 0.5 + across / 4) * wide, y0 + (row + 0.5 + up / 4) * high, 0],
                    [bar, 0.034, 0.08],
                    [0, 0, across * up > 0 ? -slope : slope],
                );
};

/** Four faces meeting in a point, on a square `half` to either side of `x`. */
const drawPyramid = (
    mesh: MeshBatcher,
    paint: MaterialKey,
    x: number,
    base: number,
    half: number,
    rise: number,
): void => {
    const apex: Vec3 = [x, base + rise, 0];
    const corners: Vec3[] = [
        [x - half, base, -half],
        [x + half, base, -half],
        [x + half, base, half],
        [x - half, base, half],
    ];
    const normals: Vec3[] = [
        [0, half, -rise],
        [rise, half, 0],
        [0, half, rise],
        [-rise, half, 0],
    ];
    corners.forEach((corner, index) => {
        const [nx, ny, nz] = normals[index];
        const length = Math.hypot(nx, ny, nz);
        mesh.triangle(paint, [corner, corners[(index + 1) % 4], apex], [nx / length, ny / length, nz / length]);
    });
};

/** What each kind of wall is built of, and how its posts and the panel between two of them are drawn. */
const wallLooks: Record<
    GardenWallKind,
    {
        base: MaterialKey;
        post: MaterialKey;
        postTop: number;
        cap: MaterialKey;
        /** What the lowest courses are faced with, where that is not its base. */
        foot?: MaterialKey;
        panel: (context: ChunkContext, span: Vec2) => void;
    }
> = {
    lattice: {
        base: 'brickRed',
        post: 'brickRed',
        postTop: wallTop + 0.14,
        cap: 'concrete',
        panel: ({ mesh }, span) => {
            drawLattice(mesh, 'limestone', span, [solidTop, wallTop - 0.06]);
            mesh.box('limestone', [span[0], wallTop - 0.06, -wallHalf], [span[1], wallTop, wallHalf], ['e', 'w']);
        },
    },
    clay: {
        base: 'estateStone',
        post: 'concrete',
        postTop: wallTop + 0.1,
        cap: 'terracotta',
        panel: ({ mesh }, span) => {
            drawLattice(mesh, 'terracotta', span, [solidTop, wallTop - 0.05]);
            mesh.box(
                'terracotta',
                [span[0], wallTop - 0.05, -wallHalf - 0.03],
                [span[1], wallTop, wallHalf + 0.03],
                ['e', 'w'],
            );
        },
    },
    boards: {
        base: 'concreteBlock',
        post: 'concreteBlock',
        postTop: wallTop + 0.12,
        cap: 'concrete',
        panel: ({ mesh, random }, [x0, x1]) => {
            const count = Math.max(1, Math.round((x1 - x0) / 0.13));
            const wide = (x1 - x0) / count;
            for (let board = 0; board < count; board++) {
                const x = x0 + board * wide;
                mesh.box(
                    'deadwood',
                    [x + 0.01, solidTop, -0.02],
                    [x + wide - 0.01, wallTop + random.range(-0.02, 0.07), 0.01],
                    ['bottom'],
                );
            }
            for (const y of [solidTop + 0.1, wallTop - 0.08])
                mesh.tube('metalPaint', [x0, y, 0.035], [x1, y, 0.035], 0.02, 6);
        },
    },
    scallop: {
        base: 'schoolPlasterWhite',
        post: 'schoolPlasterWhite',
        postTop: wallTop - 0.05,
        cap: 'brickRed',
        panel: ({ mesh }, [x0, x1]) => {
            const [low, rise, steps] = [solidTop + 0.12, 0.34, 10];
            const crest = Array.from({ length: steps + 1 }, (_, step): Vec2 => {
                const t = step / steps;
                return [lerp(x0, x1, t), low + Math.sin(t * Math.PI) * rise];
            });
            extrudeOutline(
                mesh,
                'schoolPlasterWhite',
                [[x0, solidTop - 0.01], [x1, solidTop - 0.01], ...[...crest].reverse()],
                [-wallHalf, wallHalf],
            );
            const over = crest.map(([x, y]): Vec2 => [x, y + 0.09]);
            extrudeOutline(mesh, 'brickRed', [...crest, ...over.reverse()], [-wallHalf - 0.05, wallHalf + 0.05]);
        },
    },
    slats: {
        base: 'greyRubble',
        post: 'greyRubble',
        postTop: wallTop + 0.08,
        cap: 'concrete',
        panel: ({ mesh }, [x0, x1]) => {
            for (let y = solidTop + 0.04; y < wallTop - 0.05; y += 0.14)
                mesh.box('metalPaint', [x0, y, -0.02], [x1, y + 0.11, 0.02], ['e', 'w']);
        },
    },
    hedge: {
        base: 'brickRed',
        foot: 'estateStone',
        post: 'brickRed',
        postTop: solidTop + 0.02,
        cap: 'brickRed',
        panel: (context, [x0, x1]) => {
            const { mesh, random } = context;
            const [from, to] = [x0 - postHalf, x1 + postHalf];
            const top = 1.78 + random.range(-0.03, 0.03);
            mesh.box('clippedHedge', [from, solidTop + 0.02, -0.34], [to, top, 0.2], ['e', 'w']);
            // The shoots nobody has clipped since the family left for the summer.
            for (let x = from + 0.3; x < to; x += 0.62)
                addLeafClump(
                    context,
                    'clippedHedge',
                    [x, top - random.range(0, 0.7), random.pick([0.12, -0.02])],
                    { radii: [0.34, 0.24, 0.16], cover: 0.7 },
                    [x, 1.2, -0.3],
                );
        },
    },
    netting: {
        base: 'schoolPlasterWhite',
        post: 'schoolPlasterWhite',
        postTop: solidTop + 0.12,
        cap: 'limestone',
        panel: ({ mesh }, [x0, x1]) => {
            const [from, to] = [x0 - postHalf, x1 + postHalf];
            mesh.box('gardenNetting', [from, solidTop, -0.06], [to, 1.78, -0.045], ['e', 'w', 'bottom']);
            for (const x of [from, (from + to) / 2])
                mesh.tube('metalPaint', [x, solidTop, -0.08], [x, 1.84, -0.08], 0.02, 6);
            for (const y of [solidTop + 0.04, 1.74])
                mesh.tube('metalPaint', [from, y, -0.08], [to, y, -0.08], 0.008, 4);
        },
    },
    panels: {
        base: 'concrete',
        post: 'concrete',
        postTop: wallTop + 0.16,
        cap: 'concrete',
        panel: ({ mesh }, span) => {
            mesh.box('concrete', [span[0], solidTop, -0.06], [span[1], wallTop - 0.26, 0.06], ['e', 'w', 'bottom']);
            drawLattice(mesh, 'limestone', span, [wallTop - 0.26, wallTop]);
            mesh.box('terracotta', [span[0], wallTop, -wallHalf], [span[1], wallTop + 0.06, wallHalf], ['e', 'w']);
        },
    },
    eyes: {
        base: 'crazyPaving',
        post: 'estateGranite',
        postTop: wallTop + 0.24,
        cap: 'limestone',
        panel: ({ mesh, random }, [x0, x1]) => {
            const over = wallHalf + 0.04;
            mesh.box('limestone', [x0, solidTop - 0.02, -over], [x1, solidTop + 0.05, over], ['e', 'w']);
            drawEyeBlocks(mesh, 'schoolPlasterWhite', [x0, x1], [solidTop + 0.05, wallTop - 0.04]);
            mesh.box('limestone', [x0, wallTop - 0.04, -over], [x1, wallTop + 0.03, over], ['e', 'w']);
            // A strip of hedge that came in a roll, and has never had to be watered.
            if (random.chance(0.4))
                mesh.box('clippedHedge', [x0, wallTop + 0.03, -0.09], [x1, wallTop + 0.15, 0.09], ['bottom']);
        },
    },
    rings: {
        base: 'estateRoughcast',
        post: 'estateRoughcast',
        postTop: wallTop + 0.1,
        cap: 'limestone',
        panel: ({ mesh }, [x0, x1]) => {
            const over = wallHalf + 0.03;
            mesh.box('limestone', [x0, solidTop - 0.01, -over], [x1, solidTop + 0.05, over], ['e', 'w']);
            drawRingBlocks(mesh, 'limestone', [x0, x1], [solidTop + 0.05, wallTop - 0.05]);
            mesh.box('limestone', [x0, wallTop - 0.05, -over], [x1, wallTop + 0.02, over], ['e', 'w']);
        },
    },
    petals: {
        base: 'concrete',
        post: 'estateBrick',
        postTop: wallTop + 0.16,
        cap: 'concrete',
        panel: ({ mesh }, [x0, x1]) => {
            for (const y of [solidTop, wallTop - 0.05])
                mesh.box('estateBrick', [x0, y, -wallHalf - 0.02], [x1, y + 0.09, wallHalf + 0.02], ['e', 'w']);
            drawPetalBlocks(mesh, 'concrete', [x0, x1], [solidTop + 0.09, wallTop - 0.05]);
        },
    },
};

/** A post at `x`, `lift` up a climbing wall, reaching down to the ground. */
const drawPost = ({ mesh }: ChunkContext, x: number, kind: GardenWallKind, lift: number): void => {
    const { post, postTop, cap } = wallLooks[kind];
    const top = lift + postTop;
    mesh.box(post, [x - postHalf, -0.1, -postHalf], [x + postHalf, top, postHalf], ['bottom']);
    const over = postHalf + 0.05;
    mesh.box(cap, [x - over, top, -over], [x + over, top + 0.07, over]);
    if (kind !== 'scallop') return;

    mesh.box(cap, [x - postHalf, top + 0.07, -postHalf], [x + postHalf, top + 0.17, postHalf], ['bottom']);
    drawPyramid(mesh, 'limestone', x, top + 0.17, postHalf, 0.42);
};

/** The crest of a pair of drive gates from `x0` to `x1`: a low gable of bars over them, a scroll on either side of its middle. */
const drawGateCrest = ({ mesh }: ChunkContext, sheet: MaterialKey, [x0, x1]: Vec2): void => {
    const [middle, rise] = [(x0 + x1) / 2, 0.34];
    for (const [end, side] of [
        [x0, 1],
        [x1, -1],
    ]) {
        mesh.tube(sheet, [end, wallTop, 0], [middle, wallTop + rise, 0], 0.022, 5);
        mesh.torus(sheet, [middle - side * 0.2, wallTop + 0.13, 0], 0.085, 0.01, { axis: 'z' });
        mesh.torus(sheet, [middle - side * 0.42, wallTop + 0.09, 0], 0.055, 0.01, { axis: 'z' });
    }
    mesh.tube(sheet, [middle, wallTop, 0], [middle, wallTop + rise + 0.05, 0], 0.022, 5);
};

/** Two leaves of steel sheet across a drive, shut for good: painted, or gone to rust under what is left of their paint. */
const drawShutGate = (context: ChunkContext, [x0, x1]: Vec2): void => {
    const { mesh, random } = context;
    const sheet = random.pick(['metalPaint', 'wreckBone', 'plasticWhite'] as const);
    const middle = (x0 + x1) / 2;
    const isCrested = sheet !== 'wreckBone' && random.chance(0.6);
    for (const [from, to] of [
        [x0, middle - 0.01],
        [middle + 0.01, x1],
    ]) {
        mesh.box(sheet, [from, 0.06, -0.025], [to, wallTop, 0.025]);
        if (isCrested) {
            for (let x = from + 0.1; x < to - 0.05; x += 0.2)
                mesh.box(sheet, [x, 0.1, 0.025], [x + 0.03, wallTop - 0.04, 0.045], ['n']);
            continue;
        }
        for (const y of [0.12, 0.8, wallTop - 0.08]) mesh.box(sheet, [from, y, 0.025], [to, y + 0.05, 0.045], ['n']);
        for (let x = from + 0.12; x < to - 0.05; x += 0.16)
            mesh.tube('railIron', [x, wallTop, 0], [x, wallTop + 0.13, 0], 0.008, 4);
    }
    if (isCrested) drawGateCrest(context, sheet, [x0, x1]);
    mesh.box('metalDark', [middle + 0.05, 0.92, 0.025], [middle + 0.09, 1.08, 0.05], ['n']);
    context.addBoxCollider({ x0, z0: -0.05, x1, z1: 0.05 });
};

/** A little roof over a drive gate, on two pillars and a beam, a lantern hung under the middle of it. */
const drawGateRoof = (context: ChunkContext, [x0, x1]: Vec2, pillar: MaterialKey, tiles: RoofTiles): void => {
    const { mesh } = context;
    const [beam, half, rise] = [2.36, 0.62, 0.36];
    const [from, to] = [x0 - 0.5, x1 + 0.5];
    for (const x of [x0 - 0.38, x1 + 0.02]) mesh.box(pillar, [x, -0.1, -0.2], [x + 0.36, beam, 0.2], ['bottom', 'top']);
    mesh.box('estateGranite', [from + 0.08, beam, -0.24], [to - 0.08, beam + 0.2, 0.24]);
    const top = beam + 0.2;
    for (const side of [1, -1]) {
        const eave = side * half;
        drawSlope(
            context,
            [
                [from, top - 0.06, eave],
                [to, top - 0.06, eave],
                [to, top + rise, 0],
                [from, top + rise, 0],
            ],
            { tiles },
        );
        // The ends of the tiles, one hollow and one crown after another all along the eaves.
        if (tiles === 'pantile')
            for (let x = from + 0.11; x < to; x += 0.225)
                mesh.tube('pantile', [x, top - 0.05, eave + side * 0.03], [x, top + rise - 0.02, side * 0.03], 0.06, 5);
    }
    mesh.level('plasterWall', { x0: from, z0: -half, x1: to, z1: half }, top - 0.065, 'down');
    for (const [x, facing] of [
        [from, -1],
        [to, 1],
    ])
        mesh.triangle(
            'plasterWall',
            [
                [x, top - 0.065, -half],
                [x, top - 0.065, half],
                [x, top + rise, 0],
            ],
            [facing, 0, 0],
        );
    mesh.tube(
        tiles === 'slate' ? 'metalPaint' : 'terracotta',
        [from, top + rise, 0],
        [to, top + rise, 0],
        0.075,
        6,
        true,
    );
    const middle = (x0 + x1) / 2;
    mesh.tube('railIron', [middle, beam, 0], [middle, beam - 0.12, 0], 0.012, 4);
    mesh.cylinder('railIron', [middle, 0], 0.1, [beam - 0.18, beam - 0.12], { segments: 6, topRadius: 0.02 });
    mesh.cylinder('frostedGlass', [middle, 0], 0.055, [beam - 0.4, beam - 0.18], { segments: 6, topRadius: 0.085 });
    mesh.cylinder('railIron', [middle, 0], 0.03, [beam - 0.45, beam - 0.4], { segments: 6, topRadius: 0.06 });
};

/** How a gate for people hangs: how far back its hinge lies, and how far round it is pushed into the garden, in radians. */
const gateSwings = {
    shut: { back: 0, yaw: 0 },
    open: { back: -0.05, yaw: 1.42 },
    folded: { back: -0.26, yaw: 3.09 },
} as const;
type GateSwing = keyof typeof gateSwings;

/** The least a gate is wide that a car goes in by, in metres. */
const driveFrom = 2;

/** A gate of iron bars under an arched rail, scrolls between them, hung on the post at `x0`. */
const drawIronGate = (context: ChunkContext, [x0, x1]: Vec2, swing: GateSwing): void => {
    const { mesh, random } = context;
    const iron = random.pick(['railIron', 'plasticWhite', 'metalPaint'] as const);
    const wide = x1 - x0 - 0.06;
    const crestAt = (x: number) => 1.32 + 0.24 * Math.sin((Math.PI * x) / wide);
    const { back, yaw } = gateSwings[swing];
    context.withFrame({ position: [x0 + 0.03, back], turns: 0, pose: { yaw } }, () => {
        for (const y of [0.12, 0.75]) mesh.box(iron, [0, y, -0.015], [wide, y + 0.04, 0.015]);
        mesh.box(iron, [0.02, 0.16, -0.006], [wide - 0.02, 0.42, 0.006]);
        const bars = 8;
        for (let bar = 0; bar <= bars; bar++) {
            const x = 0.015 + ((wide - 0.03) * bar) / bars;
            mesh.tube(iron, [x, 0.1, 0], [x, crestAt(x) + 0.09, 0], 0.011, 5);
            if (bar === bars) continue;

            const next = 0.015 + ((wide - 0.03) * (bar + 1)) / bars;
            mesh.tube(iron, [x, crestAt(x), 0], [next, crestAt(next), 0], 0.015, 5);
        }
        for (const [x, y] of [
            [wide * 0.3, 0.98],
            [wide * 0.7, 0.98],
        ])
            for (const side of [-1, 1]) mesh.torus(iron, [x, y + side * 0.075, 0], 0.075, 0.008, { axis: 'z' });
        context.addBoxCollider({ x0: 0, z0: -0.03, x1: wide, z1: 0.03 });
    });
};

/** The letterbox on the post beside a gate, its flap down. */
const drawLetterbox = ({ mesh, random }: ChunkContext, x: number): void => {
    const paint = random.pick(['paintGreen', 'paintGreen', 'metalPaint', 'plasticRed'] as const);
    mesh.box(paint, [x - 0.11, 0.98, postHalf], [x + 0.11, 1.24, postHalf + 0.09], ['n']);
    mesh.box(paint, [x - 0.125, 1.24, postHalf], [x + 0.125, 1.265, postHalf + 0.115]);
    mesh.box('chrome', [x - 0.08, 1.16, postHalf + 0.09], [x + 0.08, 1.18, postHalf + 0.094], ['n']);
};

const drawGate = (context: ChunkContext, { span, isOpen, roof, isFolded }: GardenGate, kind: GardenWallKind): void => {
    if (span[1] - span[0] > driveFrom) {
        drawShutGate(context, span);
        if (roof) drawGateRoof(context, span, wallLooks[kind].post, roof);
        return;
    }
    drawIronGate(context, span, isOpen ? (isFolded ? 'folded' : 'open') : 'shut');
    drawLetterbox(context, span[0] - postHalf);
};

/** What spills over a garden wall, along so much of it, in metres from its start. */
export type Drape = { span: Vec2; leaves: Parameters<typeof drapeOver>[2]['leaves'] };

/**
 * A garden wall `length` long, along x from the origin, its street towards +z, with a gate in it for each of `gates`. Beside a
 * street that climbs it goes up panel by panel, each as high up as the street's `lift` at its upper end.
 */
export const addGardenWall = (
    context: ChunkContext,
    placement: PropPlacement,
    length: number,
    {
        kind,
        gates,
        lift = () => 0,
        drape,
    }: { kind: GardenWallKind; gates: readonly GardenGate[]; lift?: (x: number) => number; drape?: Drape },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const stops = [0, ...gates.flatMap(({ span }) => span), length];
        for (let index = 0; index + 1 < stops.length; index += 2) {
            const [start, end] = [stops[index] + postHalf, stops[index + 1] - postHalf];
            const panels = Math.max(1, Math.round((end - start) / 2.1));
            const wide = (end - start) / panels;
            const liftOf = (panel: number) =>
                Math.max(lift(start + panel * wide), lift(start + Math.min(panels, panel + 1) * wide));
            for (let post = 0; post <= panels; post++)
                drawPost(
                    context,
                    start + post * wide,
                    kind,
                    Math.max(liftOf(Math.max(0, post - 1)), liftOf(Math.min(post, panels - 1))),
                );
            for (let panel = 0; panel < panels; panel++) {
                const [from, to] = [start + panel * wide, start + (panel + 1) * wide];
                const up = liftOf(panel);
                mesh.box(
                    wallLooks[kind].base,
                    [from, -0.1, -wallHalf],
                    [to, up + solidTop, wallHalf],
                    ['bottom', 'e', 'w'],
                );
                const { foot } = wallLooks[kind];
                if (foot)
                    mesh.box(
                        foot,
                        [from, -0.1, -wallHalf - 0.03],
                        [to, up + 0.36, wallHalf + 0.03],
                        ['bottom', 'e', 'w'],
                    );
                mesh.withFrame(
                    { position: [0, 0], turns: 0 },
                    () => wallLooks[kind].panel(context, [from + postHalf, to - postHalf]),
                    up,
                );
            }
            context.addBoxCollider({ x0: stops[index], z0: -postHalf, x1: stops[index + 1], z1: postHalf });
        }
        for (const gate of gates) drawGate(context, gate, kind);
        if (drape) drapeOver(context, drape.span, { top: wallTop + 0.05, leaves: drape.leaves });
    });

/**
 * An umbrella pine: a bare trunk, a few limbs reaching out near its top, and a broad flat crown on them. It leans as the wind
 * has had it, or as `leans` says, as one does that has grown out over a drop.
 */
export const addUmbrellaPine = (context: ChunkContext, placement: PropPlacement, height: number, leans?: Vec2): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { random } = context;
        const lean: Vec2 = leans ?? [random.range(-0.9, 0.9), random.range(-0.9, 0.9)];
        const spread = height * random.range(0.28, 0.36);
        const fork: Vec3 = [lean[0] * 0.8, height * 0.68, lean[1] * 0.8];
        const heart: Vec3 = [lean[0], height * 0.9, lean[1]];
        addLimb(
            context,
            'bark',
            [
                [0, -0.2, 0],
                [lean[0] * 0.12, height * 0.26, lean[1] * 0.2],
                [lean[0] * 0.42, height * 0.5, lean[1] * 0.5],
                fork,
            ],
            {
                radii: [0.24, 0.13],
                flare: 0.7,
                gnarl: 0.16,
                rings: 14,
                sides: 9,
            },
        );
        const limbs = 6;
        for (let limb = 0; limb < limbs; limb++) {
            const angle = ((limb + random.range(-0.3, 0.3)) / limbs) * Math.PI * 2;
            const reach = spread * random.range(0.6, 0.85);
            const tip: Vec3 = [
                heart[0] + Math.cos(angle) * reach,
                heart[1] + random.range(-0.25, 0.15),
                heart[2] + Math.sin(angle) * reach,
            ];
            const middle: Vec3 = [lerp(fork[0], tip[0], 0.5), lerp(fork[1], tip[1], 0.7), lerp(fork[2], tip[2], 0.5)];
            addLimb(context, 'bark', [fork, middle, tip], { radii: [0.1, 0.03], sides: 6 });
            const wide = spread * random.range(0.42, 0.55);
            addLeafMass(context, 'pine', tip, { radii: [wide, wide * 0.4, wide], sprays: 40, heart });
        }
        for (const [out, up] of [
            [0, 0.45],
            [0.4, 0.35],
            [0.4, 0.4],
        ]) {
            const angle = random.range(0, Math.PI * 2);
            const wide = spread * 0.56;
            addLeafMass(
                context,
                'pine',
                [heart[0] + Math.cos(angle) * spread * out, heart[1] + up, heart[2] + Math.sin(angle) * spread * out],
                { radii: [wide, wide * 0.42, wide], sprays: 52, heart },
            );
        }
        addCrownShade(context, heart, [spread * 1.12, spread * 0.4, spread * 1.12]);
        context.addCircleCollider([0, 0], 0.32);
    });

/** The outline of a cypress, from its foot to its tip: how far out, as a share of its girth, and how far up. */
const cypressOutline: readonly Vec2[] = [
    [0.3, 0],
    [0.75, 0.12],
    [0.9, 0.3],
    [0.78, 0.55],
    [0.45, 0.8],
    [0.18, 0.94],
    [0, 1],
];

/** A cypress: a dark flame of a tree, clump over clump, narrow from its foot to its tip. */
export const addCypress = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        mesh.cylinder('bark', [0, 0], 0.12, [0, 0.7], { segments: 7 });
        const girth = height * 0.1;
        const outAt = (share: number): number => {
            const next = cypressOutline.findIndex(([, up]) => up >= share);
            const [[from, low], [to, high]] = [
                cypressOutline[Math.max(0, next - 1)],
                cypressOutline[Math.max(1, next)],
            ];
            return girth * lerp(from, to, clamp((share - low) / (high - low), 0, 1));
        };
        // Only the dark that shows between the leaves, never an edge of the tree.
        mesh.lathe(
            'foliageDark',
            [0, 0.45, 0],
            cypressOutline.map(([out, up]): Vec2 => [girth * 0.62 * out, (height - 1) * up]),
            9,
        );
        mesh.withoutRefinement(() => {
            const sprays = Math.round(height * (mesh.detail < 0.75 ? 26 : 46));
            for (let spray = 0; spray < sprays; spray++) {
                // Closer together where the tree is thickest, and pressed upwards like the flame it is.
                const share = clamp((spray + random.next()) / sprays, 0, 0.995) ** 1.12;
                const angle = spray * 2.39996 + random.range(-0.3, 0.3);
                const out = outAt(share) * random.range(0.72, 1.04) + 0.02;
                const away = new Vector3(Math.cos(angle), 0, Math.sin(angle));
                addSpray(
                    context,
                    'cypressLeaf',
                    new Vector3(away.x * out, 0.5 + (height - 0.6) * share, away.z * out),
                    {
                        facing: away
                            .clone()
                            .add(new Vector3(random.range(-0.5, 0.5), random.range(0, 0.35), random.range(-0.5, 0.5)))
                            .normalize(),
                        lit: away.clone().setY(0.45).normalize(),
                        half: lerp(0.3, 0.17, share) * random.range(0.85, 1.2),
                        turn: Math.PI + random.range(-0.35, 0.35),
                    },
                );
            }
        });
        addCrownShade(context, [0, height * 0.5, 0], [girth * 0.95, height * 0.46, girth * 0.95], 1.4);
        context.addCircleCollider([0, 0], 0.3);
    });

/** The garden trees whose crowns are leaves through and through, with no solid heart to show between them. */
const gardenCrowns = { foliageOlive: 'olive', leaf: 'shrub', azalea: 'oleander' } as const satisfies Partial<
    Record<Foliage, CreeperId>
>;

/** A garden tree no taller than an upper window, on a short crooked trunk: an olive, a fig, or something in flower. */
export const addGardenTree = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    leaves: Foliage | CreeperId,
): void =>
    context.withFrame(placement, () => {
        const { random } = context;
        const crook: Vec2 = [random.range(-0.25, 0.25), random.range(-0.25, 0.25)];
        const heart: Vec3 = [crook[0], height * 0.68, crook[1]];
        addLimb(
            context,
            'bark',
            [
                [0, -0.1, 0],
                [-crook[0] * 0.6, height * 0.25, -crook[1] * 0.6],
                [crook[0], height * 0.62, crook[1]],
            ],
            {
                radii: [0.14, 0.08],
                gnarl: 0.2,
            },
        );
        for (let clump = 0; clump < 6; clump++) {
            const angle = (clump / 6) * Math.PI * 2 + random.range(-0.3, 0.3);
            const reach = clump ? height * 0.24 : 0;
            const wide = height * random.range(0.2, 0.26);
            const at: Vec3 = [
                heart[0] + Math.cos(angle) * reach,
                heart[1] + (clump ? random.range(-0.2, 0.25) : height * 0.16),
                heart[2] + Math.sin(angle) * reach,
            ];
            const mass = gardenCrowns[leaves as keyof typeof gardenCrowns] ?? (isCreeper(leaves) ? leaves : undefined);
            if (mass) addLeafMass(context, mass, at, { radii: [wide, wide * 0.85, wide], sprays: 30, heart });
            else addLeafClump(context, leaves as Foliage, at, { radii: [wide, wide * 0.85, wide] }, heart);
        }
        addCrownShade(context, heart, [height * 0.42, height * 0.28, height * 0.42]);
        context.addCircleCollider([0, 0], 0.2);
    });

/** A lemon tree against a wall, more lemons on it than one family could want. */
export const addLemonTree = (context: ChunkContext, placement: PropPlacement, height: number): void => {
    addGardenTree(context, placement, height, 'lemon');
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (let lemon = 0; lemon < 16; lemon++) {
            const angle = random.range(0, Math.PI * 2);
            const out = height * random.range(0.34, 0.46);
            mesh.ellipsoid(
                'lemonSkin',
                onCircle(angle, out, height * random.range(0.46, 0.8)),
                [0.045, 0.062, 0.045],
                [0, 1, 0],
                0,
                8,
            );
        }
    });
};

/** A plane tree cut back to its knuckles every winter: a pale trunk, bare limbs thrown up from it, and a fist of leaves on each. */
export const addPollardedPlane = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { random } = context;
        const fork = height * 0.42;
        addLimb(
            context,
            'limestone',
            [
                [0, -0.1, 0],
                [0.05, fork * 0.5, 0],
                [0, fork, 0],
            ],
            {
                radii: [0.2, 0.17],
                gnarl: 0.16,
                flare: 0.2,
            },
        );
        for (let limb = 0; limb < 6; limb++) {
            const angle = (limb / 6) * Math.PI * 2 + random.range(-0.3, 0.3);
            const [out, top] = [height * random.range(0.17, 0.26), height * random.range(0.78, 0.98)];
            const [c, s] = [Math.cos(angle), Math.sin(angle)];
            const knee: Vec3 = [c * out * 0.8, lerp(fork, top, 0.4), s * out * 0.8];
            const tip: Vec3 = [c * out, top, s * out];
            addLimb(context, 'limestone', [[0, fork - 0.1, 0], knee, tip], {
                radii: [0.1, 0.05],
                gnarl: 0.2,
                sides: 6,
            });
            for (const [at, wide] of [
                [tip, 0.5],
                [knee, 0.36],
            ] as [Vec3, number][])
                addLeafMass(context, 'plane', at, { radii: [wide, wide, wide], sprays: 15, heart: [0, fork, 0] });
            addCrownShade(context, tip, [0.5, 0.5, 0.5]);
        }
        context.addCircleCollider([0, 0], 0.26);
    });

/** Where the wires run off a timber pole, up it from the ground, the lowest of them a bundle to the houses. */
export const poleWires = [
    { height: 7.35, radius: 0.011 },
    { height: 7.05, radius: 0.011 },
    { height: 6.2, radius: 0.022 },
] as const;

/** An old timber pole, black with creosote, a china insulator for each wire. */
export const addTimberPole = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        mesh.cylinder('deadwood', [0, 0], 0.13, [0, 7.6], { topRadius: 0.085, segments: 10 });
        for (const { height } of poleWires) {
            mesh.cylinder('metalDark', [0, 0], 0.112, [height - 0.09, height - 0.05], { segments: 10 });
            for (const [x, z] of [
                [0.13, 0],
                [0, 0.13],
            ])
                mesh.sphere('plasticWhite', [x, height, z], 0.035, 6);
        }
        mesh.box('plasticYellow', [-0.05, 2.1, 0.115], [0.05, 2.25, 0.13], ['n']);
        context.addCircleCollider([0, 0], 0.16);
    });

/** A second pole stood up against an old one that is not to be trusted any more, and leaning worse than it does. */
export const addPropPole = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        mesh.taperedTube('deadwood', [0, -0.1, 0], [-0.22, 6.7, 0.05], [0.125, 0.09], 10);
        mesh.box('metalDark', [-0.3, 5.85, -0.15], [0.02, 5.9, 0.2]);
        context.addCircleCollider([0, 0], 0.16);
    });

/** A round mirror on a post at a blind corner, so whoever drives out of the one street sees down the other. */
export const addCornerMirror = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.tube('metalPaint', [0, 0, 0], [0, 2.9, 0], 0.035, 8);
        mesh.withFrame({ position: [0, 0.09], turns: 0, pose: { pitch: 0.2 } }, () => {
            mesh.tube('plasticRed', [0, 2.62, -0.04], [0, 2.62, 0.02], 0.42, 26, true);
            mesh.ellipsoid('chrome', [0, 2.62, 0.02], [0.37, 0.37, 0.07]);
        });
        context.addCircleCollider([0, 0], 0.08);
    });

/** A road sign that has lost its word: the red octagon of a stop, or the red disc of a street nobody may enter, a white bar across it. */
export const addRoadSign = (context: ChunkContext, placement: PropPlacement, shape: 'octagon' | 'disc'): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.tube('metalPaint', [0, 0, 0], [0, 2.75, 0], 0.03, 8);
        const [sides, turn] = shape === 'octagon' ? [8, Math.PI / 8] : [24, 0];
        const plate = (radius: number): Vec2[] =>
            Array.from({ length: sides }, (_, side): Vec2 => {
                const angle = turn + (side / sides) * Math.PI * 2;
                return [Math.cos(angle) * radius, 2.42 + Math.sin(angle) * radius];
            });
        extrudeOutline(mesh, 'plasticWhite', plate(0.34), [0.03, 0.045]);
        extrudeOutline(mesh, 'plasticRed', plate(0.31), [0.045, 0.05]);
        mesh.box('plasticWhite', [-0.21, 2.37, 0.05], [0.21, 2.47, 0.054], ['n']);
        context.addCircleCollider([0, 0], 0.08);
    });

const bins = [
    { body: 'signGreen', lid: 'plasticYellow', wide: 1.3 },
    { body: 'metalRust', lid: 'metalRust', wide: 0.75 },
    { body: 'metalPaint', lid: 'metalDark', wide: 1.4 },
] as const satisfies readonly { body: MaterialKey; lid: MaterialKey; wide: number }[];

/** The width of a whole row of {@link addRecyclingRow}. */
export const recyclingRowLength = bins.reduce((sum, { wide }) => sum + wide + 0.12, 0);

/** The bins of the street in a row along x, each of its own colour, facing +z. */
export const addRecyclingRow = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        let x = -recyclingRowLength / 2;
        for (const { body, lid, wide } of bins) {
            mesh.withFrame({ position: [x + wide / 2, 0], turns: 0 }, () => {
                mesh.extrudeSide(
                    body,
                    [
                        [-0.4, 0.14],
                        [0.4, 0.14],
                        [0.5, 1.15],
                        [-0.5, 1.15],
                    ],
                    [-wide / 2, wide / 2],
                    0.03,
                );
                mesh.extrudeSide(
                    lid,
                    [
                        [-0.53, 1.15],
                        [0.53, 1.15],
                        [0.4, 1.32],
                        [-0.1, 1.42],
                        [-0.53, 1.36],
                    ],
                    [-wide / 2 - 0.02, wide / 2 + 0.02],
                    0.03,
                );
                mesh.box('metalDark', [-wide / 2 + 0.1, 1.02, 0.49], [wide / 2 - 0.1, 1.06, 0.55]);
                for (const wheel of [-wide / 2 + 0.14, wide / 2 - 0.14])
                    for (const z of [-0.32, 0.32])
                        mesh.tube('rubber', [wheel - 0.03, 0.08, z], [wheel + 0.03, 0.08, z], 0.08, 8, true);
            });
            x += wide + 0.12;
        }
        context.addBoxCollider({ x0: -recyclingRowLength / 2, z0: -0.55, x1: recyclingRowLength / 2, z1: 0.55 });
    });
