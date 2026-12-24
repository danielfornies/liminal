import { type ScanId, type ScanKind, scanIds, scans } from '../../design/scans';
import { statueLookOf, statueStream } from '../../design/statueLooks';
import { paintingMaterialOf } from '../../materials/catalog/artMaterials';
import type { MaterialKey } from '../../materials/materialCatalog';
import {
    abstractPaintingSubjects,
    firstCanvasSubjects,
    type PaintingSubject,
    paintingAspect,
} from '../../materials/textures/paintingTexture';
import { hash, SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addFloorBreach } from '../elements/breach';
import type { MeshBatcher } from '../MeshBatcher';
import { type Decay, decayed, decayKinds, drawDecayed } from '../sculpt/degenerate';
import { scanBounds } from '../sculpt/scans';
import { drawScan, type ScanVision, scanVisionOf, visionReach } from '../sculpt/scanVisions';
import {
    capsule,
    clipped,
    cylinder,
    displace,
    ellipsoid,
    intersect,
    roundBox,
    roundCone,
    type Solid,
    shell,
    smoothUnion,
    sphere,
    subtract,
    torus,
    valueNoise,
    warp,
} from '../sculpt/sdf';
import {
    drawFigure,
    drawOutfit,
    type FigureBuild,
    type FigureOutfit,
    type FigurePose,
    type FigureStyle,
    figureHeight,
    figureOutfit,
} from './figures';
import { drawMannered, localOutfit, mannerFor, type StatueManner, settledIn } from './statueManners';
import { drawTurnedFigure, turnedStatueAt } from './turnedFigures';

/**
 * Sculpture and painting: statues on plinths, busts, heads and hands at a giant's scale, abstract forms,
 * and the plain things of a life cast in plaster. Each faces +z in its frame.
 */

/** The geometry detail from which the smallest parts are drawn: see {@link ChunkContext.withDetail}. */
const fineDetail = 1;

/**
 * A bronze plaque `width` wide on a face looking +z, centred at `centre`: lines of lettering cut into it
 * and a pin at each corner.
 */
const drawPlaque = (mesh: MeshBatcher, [x, y, z]: Vec3, width: number): void => {
    const height = width * 0.45;
    mesh.box('bronze', [x - width / 2, y - height / 2, z], [x + width / 2, y + height / 2, z + 0.012], ['n']);
    if (mesh.detail < fineDetail) return;

    [0.32, 0, -0.32].forEach((row, line) => {
        const reach = width * [0.36, 0.42, 0.24][line];
        mesh.box(
            'metalDark',
            [x - reach, y + row * height - 0.004, z + 0.012],
            [x + reach, y + row * height + 0.004, z + 0.0135],
            ['n'],
        );
    });
    for (const sx of [-1, 1])
        for (const sy of [-1, 1])
            mesh.sphere('brass', [x + sx * (width / 2 - 0.012), y + sy * (height / 2 - 0.012), z + 0.013], 0.006, 4);
};

/**
 * Small stones of `material` strewn in a ring between `inner` and `outer` metres from the middle of the
 * frame, on the floor: scree at the foot of something large. Drawn from the prop's own detail stream.
 */
const scatterStones = (
    context: ChunkContext,
    part: string,
    material: MaterialKey,
    { inner, outer, count, size }: { inner: number; outer: number; count: number; size: number },
): void =>
    context.withDetail(
        part,
        () => {
            const { random, mesh } = context;
            for (let stone = random.integer(Math.ceil(count / 2), count); stone > 0; stone--) {
                const angle = random.range(0, Math.PI * 2);
                const reach = random.range(inner, outer);
                const small = size * random.range(0.35, 1);
                mesh.orientedBox(
                    material,
                    [Math.cos(angle) * reach, small * 0.3, Math.sin(angle) * reach],
                    [small * 1.4, small * 0.8, small],
                    [random.range(-0.4, 0.4), random.range(0, Math.PI), random.range(-0.4, 0.4)],
                    small * 0.25,
                );
            }
        },
        true,
    );

/** A thin band standing proud of a plinth's die, a bead of moulding `grow` out of the face. */
const drawBand = (mesh: MeshBatcher, material: MaterialKey, half: number, [y0, y1]: Vec2, grow: number): void =>
    mesh.box(material, [-half - grow, y0, -half - grow], [half + grow, y1, half + grow]);

export type PlinthStyle = 'moulded' | 'plain' | 'stepped' | 'round';

/** A plinth `half` wide each way and `height` tall: moulded, a plain block, stepped or a drum. Returns its top. */
export const drawPlinth = (
    mesh: MeshBatcher,
    material: MaterialKey,
    half: number,
    height: number,
    style: PlinthStyle = 'moulded',
): number => {
    const plaque = Math.min(0.4, half * 1.1);
    if (style === 'plain') {
        mesh.box(material, [-half, 0, -half], [half, height, half], ['bottom']);
        drawBand(mesh, material, half, [0, 0.06], 0.02);
        drawBand(mesh, material, half, [height - 0.04, height], 0.015);
        drawPlaque(mesh, [0, height * 0.38, half + 0.001], plaque);
        return height;
    }
    if (style === 'round') {
        mesh.cylinder(material, [0, 0], half * 1.12, [0, 0.1], { segments: 16 });
        mesh.cylinder(material, [0, 0], half, [0.1, height - 0.08], { segments: 16 });
        mesh.cylinder(material, [0, 0], half * 1.1, [height - 0.08, height], { segments: 16 });
        for (const y of [0.1, height - 0.08]) mesh.torus(material, [0, y, 0], half * 1.02, 0.018, { axis: 'y' });
        drawPlaque(mesh, [0, height * 0.45, half + 0.001], Math.min(0.3, half * 0.9));
        return height;
    }
    if (style === 'stepped') {
        const steps = 3;
        for (let step = 0; step < steps; step++) {
            const reach = half + 0.1 * (steps - 1 - step);
            const [y0, y1] = [(height * step) / steps, (height * (step + 1)) / steps];
            mesh.box(material, [-reach, y0, -reach], [reach, y1, reach], step ? [] : ['bottom']);
            // A dark shadow line where each step meets the one above.
            if (step)
                mesh.box(
                    'metalDark',
                    [-reach - 0.002, y0 - 0.004, -reach - 0.002],
                    [reach + 0.002, y0 + 0.002, reach + 0.002],
                    ['top', 'bottom'],
                );
        }
        drawPlaque(mesh, [0, height * 0.83, half + 0.001], Math.min(0.26, half * 0.8));
        return height;
    }
    mesh.roundedBox(material, [-half - 0.05, 0, -half - 0.05], [half + 0.05, 0.12, half + 0.05], 0.02, 1);
    mesh.box(material, [-half, 0.12, -half], [half, height - 0.1, half], ['bottom', 'top']);
    mesh.roundedBox(material, [-half - 0.04, height - 0.1, -half - 0.04], [half + 0.04, height, half + 0.04], 0.02, 1);
    drawBand(mesh, material, half, [0.12, 0.145], 0.012);
    drawBand(mesh, material, half, [height - 0.135, height - 0.1], 0.012);
    drawPlaque(mesh, [0, height * 0.5, half + 0.001], plaque);
    return height;
};

/** The kind of scanned sculpture that may stand in for a carved figure in each pose. */
const scanKindOfPose: Partial<Record<FigurePose, ScanKind>> = {
    standing: 'standing',
    walking: 'standing',
    reaching: 'standing',
    armsOpen: 'standing',
    mourning: 'standing',
    coveringEyes: 'standing',
    running: 'standing',
    throwing: 'standing',
    seated: 'seated',
    kneeling: 'seated',
    praying: 'seated',
    crouching: 'seated',
};

/** How often a plain carved figure gives way to a scanned sculpture of a fitting kind. */
const scannedShare = 0.6;

type ScanInPlace = { id: ScanId; scale: number; vision: ScanVision };

/**
 * A scanned sculpture to stand in for a plain figure in `pose`, drawn in the figure's frame on a plinth
 * `half` wide, as tall as the figure would be; or none. Drawn from a stream of its own seeded by where it
 * stands, so the room's own stream is left alone.
 */
const scanInPlaceOf = (context: ChunkContext, pose: FigurePose, half: number): ScanInPlace | undefined => {
    const kind = scanKindOfPose[pose];
    if (!kind) return undefined;

    const random = statueStream(context, 'scanned statue');
    if (!random.chance(scannedShare)) return undefined;

    const height = figureHeight[pose];
    const fitting = (statueLookOf(context).scans ?? scanIds).filter((id) => {
        if (scans[id].kind !== kind) return false;

        const [min, max] = scanBounds(id);
        const reach = Math.max(-min[0], max[0], -min[2], max[2]) * (height / max[1]);
        return reach < half * 1.3;
    });
    if (!fitting.length) return undefined;

    const id = random.pick(fitting);
    return { id, scale: height / scanBounds(id)[1][1], vision: scanVisionOf(random, id, context.fraying) };
};

const drawScanInPlace = (mesh: MeshBatcher, material: MaterialKey, { id, scale, vision }: ScanInPlace): void =>
    mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale } }, () => drawScan(mesh, material, id, vision), 0);

/**
 * A plinth with a statue of a person on it, `scale` times life size: a figure in `pose`, carved in the manner of
 * the place it stands in (`design/statueLooks.ts`). Where that is plain, a sculpture scanned in a museum
 * (`design/scans.ts`) often stands there instead, as tall. Statues standing together may murmur like a crowd far
 * off (`design/samples.ts`).
 */
export const addStatue = (
    context: ChunkContext,
    placement: PropPlacement,
    options: {
        pose: FigurePose;
        material: MaterialKey;
        style?: FigureStyle;
        decay?: Decay;
        plinth?: MaterialKey;
        plinthStyle?: PlinthStyle;
        plinthHeight?: number;
        scale?: number;
        build?: FigureBuild;
        outfit?: FigureOutfit;
        /** The manner it is carved in, in place of the room's. */
        manner?: StatueManner;
    },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const { plinths } = statueLookOf(context);
        const scale = options.scale ?? 1;
        const style = options.style ?? 'classical';
        const half = 0.38 * scale;
        // In a turned hall every statue is one of its few figures, and none of them murmurs.
        const turned = context.info.record.turned ? turnedStatueAt(context, placement) : undefined;
        const manner =
            style === 'classical' && !options.decay && !options.outfit
                ? (options.manner ?? mannerFor(context, options.pose))
                : undefined;
        const scanned = manner === 'plain' ? scanInPlaceOf(context, options.pose, 0.38) : undefined;
        const build = options.build ?? random.pick(['slight', 'average', 'average', 'broad'] as const);
        const drawn = options.outfit ?? (style === 'classical' ? figureOutfit(random, options.pose, 0.35) : {});
        const outfit = (manner === 'plain' && localOutfit(context, options.pose)) || drawn;
        const plinthStyle =
            options.plinthStyle ??
            random.weighted<PlinthStyle>(plinths ?? { moulded: 3, plain: 1.5, stepped: 1, round: 1 });
        // Now and then the plinth has settled, and the whole piece stands a hair out of true.
        const settled = options.plinth && random.chance(0.3) ? 0.035 : 0;
        const pose = { pitch: random.range(-settled, settled), roll: random.range(-settled, settled) };
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose },
            () => {
                const top = options.plinth
                    ? drawPlinth(mesh, options.plinth, half, options.plinthHeight ?? 0.9, plinthStyle)
                    : 0;
                mesh.withFrame(
                    { position: [0, 0], turns: 0, pose: { scale } },
                    () => {
                        if (turned) drawTurnedFigure(context, turned);
                        else if (scanned) drawScanInPlace(mesh, options.material, scanned);
                        else if (manner && manner !== 'plain')
                            drawMannered(mesh, options.pose, options.material, manner, { settled: settledIn(context) });
                        else {
                            drawFigure(mesh, options.pose, options.material, style, options.decay, build);
                            drawOutfit(mesh, options.material, options.pose, outfit);
                        }
                    },
                    top,
                );
            },
            0,
        );
        context.addBoxCollider({ x0: -half - 0.05, z0: -half - 0.05, x1: half + 0.05, z1: half + 0.05 });
        if (!turned)
            context.addEmitter('statue', [0, (options.plinth ? (options.plinthHeight ?? 0.9) : 0) + 1.2 * scale, 0]);
    });

/** The kinds of scan that lie or stand along a block fitted to them, being much longer than wide. */
const fittedBlocks: readonly ScanKind[] = ['reclining', 'animal'];

/** The kinds that are only a head, too small to murmur. */
const headsOnly: readonly ScanKind[] = ['bust', 'head', 'animalHead'];

/**
 * A sculpture scanned in a museum, `scale` times the size it is listed at, seen as `vision`: on a `plinth`
 * fitted to its footprint, or on the floor without one. A reclining figure or an animal goes on a long low block.
 */
export const addScannedSculpture = (
    context: ChunkContext,
    placement: PropPlacement,
    options: {
        scan: ScanId;
        material: MaterialKey;
        vision: ScanVision;
        scale: number;
        plinth?: { material: MaterialKey; height: number; style?: PlinthStyle };
    },
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const { scan, material, vision, scale, plinth } = options;
        const [across, up, along] = visionReach(scan, vision);
        const [ownX, ownZ] = scanHalf(scan, scale);
        // An echoed or mirrored animal is longer than it was carved, and its block with it.
        const [halfX, halfZ] = scans[scan].kind === 'animal' ? [ownX * across, ownZ * along] : [ownX, ownZ];
        let top = 0;
        if (plinth && fittedBlocks.includes(scans[scan].kind)) {
            mesh.roundedBox(
                plinth.material,
                [-halfX - 0.08, 0, -halfZ - 0.08],
                [halfX + 0.08, plinth.height, halfZ + 0.08],
                0.02,
                1,
            );
            top = plinth.height;
        } else if (plinth)
            top = drawPlinth(mesh, plinth.material, Math.max(halfX, halfZ) + 0.04, plinth.height, plinth.style);
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { scale } },
            () => drawScan(mesh, material, scan, vision),
            top,
        );
        const [reachX, reachZ] = plinth ? [halfX + 0.1, halfZ + 0.1] : [halfX, halfZ];
        context.addBoxCollider({ x0: -reachX, z0: -reachZ, x1: reachX, z1: reachZ });
        if (!headsOnly.includes(scans[scan].kind))
            context.addEmitter('statue', [0, top + scanBounds(scan)[1][1] * up * scale * 0.7, 0]);
    });

/** Half the floor a scan at `scale` covers, across and along its frame, about its origin. */
export const scanHalf = (scan: ScanId, scale: number): Vec2 => {
    const [min, max] = scanBounds(scan);
    return [Math.max(-min[0], max[0]) * scale, Math.max(-min[2], max[2]) * scale];
};

/** What a plinth keeps of what stood on it. */
export type PlinthRemains = 'none' | 'feet' | 'rubble' | 'cloth' | 'wreath' | 'urn' | 'sandal';

/**
 * A plinth `half` wide each way with nothing on it but what was left: a pair of feet and the stumps of
 * ankles, a scatter of broken stone, a dust sheet, or only the wear of a long standing.
 */
export const addEmptyPlinth = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { material: MaterialKey; stone?: MaterialKey; half?: number; height?: number; remains?: PlinthRemains },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = options.half ?? random.range(0.28, 0.46);
        const height = options.height ?? random.range(0.6, 1.2);
        const stone = options.stone ?? random.pick(['basalt', 'basalt', 'sandstone', 'bronze'] as const);
        const style = random.weighted<PlinthStyle>({ moulded: 3, plain: 1.5, stepped: 1, round: 1 });
        const top = drawPlinth(mesh, options.material, half, height, style);
        const remains =
            options.remains ??
            random.weighted<PlinthRemains>({ none: 2, feet: 2, rubble: 2, cloth: 1.5, wreath: 1, urn: 1, sandal: 1 });
        if (remains === 'none') {
            context.addSurface({ x0: -half + 0.04, z0: -half + 0.04, x1: half - 0.04, z1: half - 0.04 }, top, 'table');
            drawFixingMarks(context, half, top);
        } else if (remains === 'wreath') drawPlinthWreath(context, stone, half, top);
        else if (remains === 'urn') drawPlinthUrn(context, stone, top);
        else if (remains === 'sandal') drawPlinthSandals(context, stone, top);
        else if (remains === 'feet') drawPlinthFeet(context, stone, top);
        else if (remains === 'rubble') drawPlinthRubble(context, stone, half, top);
        else if (remains === 'cloth') drawPlinthDustSheet(context, half, top);
        context.addBoxCollider({ x0: -half - 0.05, z0: -half - 0.05, x1: half + 0.05, z1: half + 0.05 });
    });

/** A stone wreath laid on a plinth, its leaves along the ring and the tails of its ribbon. */
const drawPlinthWreath = (context: ChunkContext, stone: MaterialKey, half: number, top: number): void => {
    const { mesh, random } = context;
    const [wx, wz] = [random.range(-0.04, 0.04), random.range(-0.04, 0.04)];
    mesh.torus(stone, [wx, top + 0.025, wz], half * 0.6, 0.025, { axis: 'y' });
    context.withDetail('wreath', () => {
        // Leaves along the ring, and the tails of its ribbon.
        for (let leaf = 0; leaf < 12; leaf++) {
            const angle = (leaf / 12) * Math.PI * 2;
            mesh.ellipsoid(
                stone,
                [wx + Math.cos(angle) * half * 0.6, top + 0.045, wz + Math.sin(angle) * half * 0.6],
                [0.035, 0.012, 0.016],
                [0, 1, 0],
                -angle + Math.PI / 2 + (leaf % 2 ? 0.5 : -0.5),
                5,
            );
        }
        mesh.box(stone, [wx - 0.03, top, wz + half * 0.6 - 0.01], [wx + 0.03, top + 0.008, wz + half * 0.6 + 0.2]);
    });
};

/** A small urn left on a plinth, two loop handles at its shoulder. */
const drawPlinthUrn = (context: ChunkContext, stone: MaterialKey, top: number): void => {
    const { mesh, random } = context;
    const at: Vec3 = [random.range(-0.05, 0.05), top, random.range(-0.05, 0.05)];
    mesh.lathe(
        stone,
        at,
        [
            [0, 0],
            [0.07, 0],
            [0.1, 0.1],
            [0.14, 0.22],
            [0.09, 0.34],
            [0.11, 0.38],
        ],
        10,
    );
    // Two loop handles at the shoulder, and a bead round the foot.
    for (const side of [-1, 1]) mesh.torus(stone, [at[0] + side * 0.12, top + 0.27, at[2]], 0.04, 0.01, { axis: 'z' });
    mesh.torus(stone, [at[0], top + 0.01, at[2]], 0.075, 0.012, { axis: 'y' });
};

/** A pair of stone sandals left on a plinth. */
const drawPlinthSandals = (context: ChunkContext, stone: MaterialKey, top: number): void => {
    const { mesh, random } = context;
    for (const side of [-1, 1])
        mesh.orientedBox(
            stone,
            [side * 0.1 + random.range(-0.03, 0.03), top + 0.015, random.range(-0.1, 0.1)],
            [0.09, 0.03, 0.26],
            [0, random.range(-0.5, 0.5) + (random.chance(0.3) ? 2.5 : 0), 0],
            0.01,
        );
};

/** A pair of stone feet and the stumps of ankles left on a plinth. */
const drawPlinthFeet = (context: ChunkContext, stone: MaterialKey, top: number): void => {
    const { mesh, random } = context;
    const turn = random.range(-0.5, 0.5);
    mesh.withFrame(
        { position: [random.range(-0.04, 0.04), 0], turns: 0, pose: { yaw: turn } },
        () => {
            for (const x of [-0.09, 0.09]) {
                mesh.roundedBox(stone, [x - 0.05, 0, -0.14], [x + 0.05, 0.05, 0.12], 0.015, 1);
                mesh.tube(stone, [x, 0.04, -0.04], [x + random.range(-0.02, 0.02), 0.2, -0.04], 0.035, 6);
                // Toes along the front of each foot.
                context.withDetail(
                    `toes:${x}`,
                    () => {
                        for (let toe = 0; toe < 5; toe++)
                            mesh.ellipsoid(
                                stone,
                                [x - 0.04 + toe * 0.02, 0.022, 0.115 - Math.abs(toe - 1.5) * 0.008],
                                [0.011, 0.014, 0.022],
                                [0, 1, 0],
                                0,
                                5,
                            );
                    },
                    true,
                );
            }
        },
        top,
    );
};

/** Broken stone and grit scattered on a plinth. */
const drawPlinthRubble = (context: ChunkContext, stone: MaterialKey, half: number, top: number): void => {
    const { mesh, random } = context;
    for (let chunk = random.integer(2, 5); chunk > 0; chunk--) {
        const size = random.range(0.04, 0.12);
        mesh.orientedBox(
            stone,
            [random.range(-half, half) * 0.8, top + size * 0.4, random.range(-half, half) * 0.8],
            [size * 1.4, size, size * 1.1],
            [random.range(-0.5, 0.5), random.range(0, Math.PI), random.range(-0.5, 0.5)],
        );
    }
    context.withDetail(
        'dust',
        () => {
            for (let grit = context.random.integer(5, 9); grit > 0; grit--)
                mesh.orientedBox(
                    stone,
                    [context.random.range(-half, half) * 0.85, top + 0.01, context.random.range(-half, half) * 0.85],
                    [0.03, 0.015, 0.025],
                    [context.random.range(-0.5, 0.5), context.random.range(0, 3), context.random.range(-0.5, 0.5)],
                );
        },
        true,
    );
};

/** A dust sheet over a lump on a plinth, a hem hanging over its edge. */
const drawPlinthDustSheet = (context: ChunkContext, half: number, top: number): void => {
    const { mesh, random } = context;
    mesh.roundedBox('plasterCast', [-half * 0.9, top, -half * 0.8], [half * 0.9, top + 0.05, half * 0.8], 0.02, 1);
    mesh.orientedBox(
        'plasterCast',
        [random.range(-0.1, 0.1), top + 0.2, random.range(-0.1, 0.1)],
        [0.3, 0.32, 0.26],
        [0, random.range(0, Math.PI), 0],
        0.08,
    );
    context.withDetail('folds', () => {
        // A hem of the sheet hanging over the edge, and a fold lying across it.
        const drop = context.random.range(0.06, 0.14);
        mesh.box('plasterCast', [-half * 0.5, top - drop, half * 0.8], [half * 0.5, top + 0.04, half * 0.8 + 0.012]);
        mesh.orientedBox(
            'plasterCast',
            [0, top + 0.06, 0],
            [half * 1.3, 0.03, 0.05],
            [0, context.random.range(-0.6, 0.6), 0],
            0.012,
        );
    });
};

/** The marks a statue left on the top of its plinth when it was taken: four pin sockets and a ring of dust. */
const drawFixingMarks = (context: ChunkContext, half: number, top: number): void =>
    context.withDetail(
        'fixing',
        () => {
            const { mesh } = context;
            const reach = half * 0.45;
            for (const x of [-reach, reach])
                for (const z of [-reach * 0.7, reach * 0.7])
                    mesh.cylinder('metalDark', [x, z], 0.014, [top, top + 0.004], { segments: 6 });
            mesh.box(
                'plasterCast',
                [-reach - 0.05, top, -reach * 0.7 - 0.05],
                [reach + 0.05, top + 0.003, reach * 0.7 + 0.05],
            );
        },
        true,
    );

/**
 * A head 1.07 tall from the base of its neck to its crown, facing +z: a calm face with its eyes closed,
 * brow and cheekbones, lips shut, hair worn into soft curls, and a broken stump of neck.
 */
const headSolid = (): Solid => {
    const features = smoothUnion(
        0.1,
        ellipsoid([0, 0.6, -0.03], [0.37, 0.47, 0.43]),
        ellipsoid([0, 0.42, 0.1], [0.29, 0.36, 0.32]),
        ellipsoid([0, 0.27, 0.12], [0.23, 0.17, 0.27]),
        ellipsoid([0, 0.2, 0.29], [0.11, 0.085, 0.09]),
        roundCone([0, -0.1, -0.02], [0, 0.32, -0.04], 0.21, 0.19),
        ...[-1, 1].flatMap((side) => [
            ellipsoid([side * 0.19, 0.44, 0.27], [0.11, 0.075, 0.09]),
            ellipsoid([side * 0.37, 0.5, 0.0], [0.04, 0.12, 0.075], [0, 1, -0.15]),
        ]),
    );
    const brow = smoothUnion(0.06, features, capsule([-0.19, 0.625, 0.36], [0.19, 0.625, 0.36], 0.045));
    const sockets = [-1, 1].reduce(
        (solid, side) => subtract(solid, ellipsoid([side * 0.135, 0.55, 0.43], [0.085, 0.05, 0.07]), 0.05),
        brow,
    );
    const face = smoothUnion(
        0.025,
        sockets,
        ...[-1, 1].map((side) => ellipsoid([side * 0.135, 0.548, 0.375], [0.072, 0.038, 0.05], [0, 1, 0], 0)),
        roundCone([0, 0.6, 0.42], [0, 0.43, 0.5], 0.032, 0.048),
        ellipsoid([0, 0.405, 0.455], [0.068, 0.038, 0.05]),
        ellipsoid([0, 0.322, 0.425], [0.1, 0.024, 0.05]),
        ellipsoid([0, 0.287, 0.415], [0.084, 0.027, 0.048]),
    );
    const lips = subtract(face, capsule([-0.085, 0.305, 0.47], [0.085, 0.305, 0.47], 0.007), 0.01);
    // Hair over the crown and the back of the head, worn into soft curls.
    const haired = displace(
        lips,
        (x, y, z) => {
            const cover = Math.min(1, Math.max(0, (y - 0.62) * 6 + Math.max(0, -z) * 4));
            return cover * (0.012 + 0.014 * valueNoise(x * 16, y * 16, z * 16));
        },
        0.03,
    );
    return subtract(haired, roundBox([0, -0.56, 0], [1, 0.5, 1]));
};

/** What became of a colossal head: whole, cut in two and parted, a hollow mask, or a face on either side. */
export type HeadForm = 'whole' | 'split' | 'mask' | 'janus';

/** A head in `form`, from {@link headSolid}. */
const formedHead = (form: HeadForm): Solid => {
    const head = headSolid();
    switch (form) {
        case 'whole':
            return head;
        case 'split': {
            // Sliced down the middle and the halves drawn apart, the cut faces flat as glass.
            const gap = 0.09;
            return {
                field: (x, y, z) =>
                    Math.min(
                        Math.max(head.field(x + gap, y, z), x + gap),
                        Math.max(head.field(x - gap, y, z), gap - x),
                    ),
                bounds: [
                    [head.bounds[0][0] - gap, head.bounds[0][1], head.bounds[0][2]],
                    [head.bounds[1][0] + gap, head.bounds[1][1], head.bounds[1][2]],
                ],
            };
        }
        case 'mask':
            // Only the front of the face, a hand's breadth thick, hollow behind.
            return intersect(shell(head, 0.07), roundBox([0, 0.5, 0.55], [0.6, 0.7, 0.55]));
        case 'janus':
            // The same face looking both ways.
            return { field: (x, y, z) => head.field(x, y, Math.abs(z) + 0.02), bounds: head.bounds };
    }
};

const drawHead = (mesh: MeshBatcher, material: MaterialKey, form: HeadForm = 'whole', decay?: Decay): void =>
    drawDecayed(mesh, material, `head:${form}`, mesh.frameScale > 3 ? 0.034 : 0.044, () => formedHead(form), decay);

/** A decay for a colossal head: up from the cheekbones, or across from one side, drawn from `random`. */
export const headDecay = (random: SeededRandom): Decay => {
    const kind = random.pick(decayKinds);
    const seed = random.integer(0, 3);
    return random.chance(0.5)
        ? { kind, seed, from: 0.4, to: 1.05, axis: [0, 1, 0] }
        : { kind, seed, from: -0.15, to: 0.42, axis: [random.chance(0.5) ? 1 : -1, 0, 0] };
};

/** How a colossal head lies where it was left. */
export type HeadAttitude = 'upright' | 'onSide' | 'faceUp' | 'sunken';

/**
 * A head `height` metres tall from a statue too large for any room, upright on its broken neck, fallen on
 * its side, lying face up, or sunk to the lips in the floor, the floor heaved up round it as it rises.
 */
export const addColossalHead = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { height: number; material: MaterialKey; attitude: HeadAttitude; form?: HeadForm; decay?: Decay },
): void => {
    context.withFrame(placement, () => {
        const { mesh } = context;
        const s = options.height;
        const draw = () => drawHead(mesh, options.material, options.form, options.decay);
        switch (options.attitude) {
            case 'upright':
                mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale: s } }, draw, 0.05 * s);
                break;
            case 'sunken':
                mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale: s } }, draw, -0.3 * s);
                break;
            case 'onSide':
                mesh.withFrame(
                    { position: [0.56 * s, 0], turns: 0, pose: { scale: s, roll: Math.PI / 2 } },
                    draw,
                    0.37 * s,
                );
                break;
            case 'faceUp':
                mesh.withFrame(
                    { position: [0, 0.6 * s], turns: 0, pose: { scale: s, pitch: -Math.PI / 2 } },
                    draw,
                    0.4 * s,
                );
                break;
        }
        if (options.attitude !== 'sunken')
            scatterStones(context, 'headScree', options.material, {
                inner: 0.55 * s,
                outer: 0.8 * s,
                count: 8,
                size: 0.04 * Math.min(s, 3),
            });
        context.addCircleCollider([0, 0], 0.5 * s);
    });
    if (options.attitude !== 'sunken') return;

    const s = options.height;
    addFloorBreach(context, placement, {
        radii: [0.36 * s, 0.42 * s],
        reach: [0.55 * s + 0.8, 0.55 * s + 0.8],
        sense: 'bursting',
    });
};

/**
 * A colossal head `height` tall caught in a wall, its frame's z running out of the wall's face and its foot
 * at the frame's floor: its face pushing out through the wall, or driven face first into it so that only the
 * back of the skull shows. `cut` is where the wall's face crosses it, in its own size, from its middle
 * towards whatever shows.
 */
export const addHeadInWall = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { height: number; material: MaterialKey; facing: 'out' | 'in'; cut: number },
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const s = options.height;
        // Cut a little behind the wall's face, inside its thickness, so no seam shows and nothing comes through.
        const behind = options.cut - 0.05 / s;
        mesh.withFrame({ position: [0, -options.cut * s], turns: 0, pose: { scale: s } }, () =>
            mesh.sculpture(
                options.material,
                `head:wall:${options.facing}:${behind.toFixed(3)}`,
                s > 3 ? 0.034 : 0.044,
                () => {
                    const head = formedHead('whole');
                    if (options.facing === 'out') return clipped(head, behind);
                    const [[x0, y0, z0], [x1, y1, z1]] = head.bounds;
                    const turned: Solid = {
                        field: (x, y, z) => head.field(x, y, -z),
                        bounds: [
                            [x0, y0, -z1],
                            [x1, y1, -z0],
                        ],
                    };
                    return clipped(turned, behind);
                },
            ),
        );
    });

/** What a giant hand does. */
export type HandGesture = 'reaching' | 'grasping' | 'offering' | 'pointing';

/**
 * A finger from its knuckle at `base` along its three joints, leaning `spread` radians out from straight up
 * and curling towards the palm (+z) by `curl` at each joint, tapering to its tip.
 */
const fingerSolid = (
    base: Vec3,
    lengths: Vec3,
    { curl, spread, thickness }: { curl: number; spread: number; thickness: number },
): Solid => {
    const segments: Solid[] = [];
    let point = base;
    let angle = 0;
    lengths.forEach((length, joint) => {
        angle += curl * (joint === 0 ? 0.55 : 1);
        const up = Math.cos(angle) * length;
        const next: Vec3 = [
            point[0] + Math.sin(spread) * up,
            point[1] + Math.cos(spread) * up,
            point[2] + Math.sin(angle) * length,
        ];
        const radius = thickness * (1 - joint * 0.1);
        segments.push(roundCone(point, next, radius, radius * (joint === 2 ? 0.8 : 0.9)));
        point = next;
    });
    return smoothUnion(0.012, ...segments);
};

/** How far each gesture curls the fingers at each joint. */
const fingerCurls: Record<HandGesture, number> = { reaching: 0.12, grasping: 0.95, offering: 0.25, pointing: 1.05 };

/** A hand from the wrist at its origin, fingers up along +y, palm facing +z, about 0.8 long. */
const handSolid = (gesture: HandGesture): Solid => {
    // Little finger to index finger; the thumb is on the +x side.
    const fingers = (
        [
            [-0.115, 0.78],
            [-0.038, 0.96],
            [0.04, 1],
            [0.118, 0.92],
        ] as Vec2[]
    ).map(([x, length], index) =>
        fingerSolid([x, 0.36, 0.0], [0.17 * length, 0.12 * length, 0.09 * length], {
            curl: gesture === 'pointing' && index === 3 ? 0.04 : fingerCurls[gesture] * (1 + (index % 2) * 0.12),
            spread: (index - 1.5) * 0.07,
            thickness: 0.036,
        }),
    );
    const thumbCurl = gesture === 'grasping' || gesture === 'pointing' ? 0.85 : 0.25;
    return smoothUnion(
        0.03,
        roundCone([0, -0.1, -0.005], [0, 0.04, 0], 0.12, 0.11),
        roundBox([0, 0.21, 0], [0.155, 0.17, 0.05], 0.045),
        ellipsoid([0.1, 0.12, 0.035], [0.07, 0.13, 0.055], [0.3, 1, 0.2]),
        ...fingers,
        fingerSolid([0.15, 0.12, 0.03], [0.13, 0.1, 0.08], { curl: thumbCurl, spread: 0.75, thickness: 0.042 }),
    );
};

/** How high the wrist of a giant hand stands above the floor, in the hand's own size. */
const wristHeight = 0.42;

/** The hand tipped back by `pitch` at the wrist, on a forearm rising straight out of the floor. */
const giantHandSolid = (gesture: HandGesture, pitch: number): Solid => {
    const hand = handSolid(gesture);
    const [c, s] = [Math.cos(pitch), Math.sin(pitch)];
    const corners = hand.bounds.flatMap(([x0, y0, z0], index, [, [x1, y1, z1]]) =>
        index ? [] : [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z): Vec3 => [x, y, z]))),
    );
    const turned = corners.map(([x, y, z]): Vec3 => [x, y * c - z * s + wristHeight, y * s + z * c]);
    const tipped = warp(
        hand,
        ([x, y, z]) => {
            const dy = y - wristHeight;
            return [x, dy * c + z * s, -dy * s + z * c];
        },
        [
            [0, 1, 2].map((axis) => Math.min(...turned.map((point) => point[axis]))) as Vec3,
            [0, 1, 2].map((axis) => Math.max(...turned.map((point) => point[axis]))) as Vec3,
        ],
    );
    const arm = roundCone([0, -0.2, -0.01], [0, wristHeight, 0], 0.16, 0.122);
    return subtract(smoothUnion(0.05, arm, tipped), roundBox([0, -0.55, 0], [1, 0.5, 1]));
};

/**
 * A hand `height` metres tall rising out of the floor at the wrist: reaching up, clutching at nothing,
 * pointing, or held out palm up with something small left on it. One `adrift` hangs in the air, breaking no floor.
 */
export const addGiantHand = (
    context: ChunkContext,
    placement: PropPlacement,
    options: {
        height: number;
        material: MaterialKey;
        gesture: HandGesture;
        holding?: 'chair' | 'sphere' | 'house';
        adrift?: true;
    },
): void => {
    context.withFrame(placement, () => {
        const { mesh } = context;
        const s = options.height / 1.3;
        const pitch = options.gesture === 'offering' ? -1.2 : 0;
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale: s } }, () => {
            mesh.sculpture(options.material, `hand:${options.gesture}`, s > 2.5 ? 0.026 : 0.032, () =>
                giantHandSolid(options.gesture, pitch),
            );
            if (options.gesture !== 'offering' || !options.holding) return;
            const holding = options.holding;
            mesh.withFrame(
                { position: [0, 0], turns: 0, pose: { pitch } },
                () =>
                    mesh.withFrame(
                        { position: [0, 0.07], turns: 0, pose: { pitch: -pitch } },
                        () => drawHeld(context, holding, 1 / s),
                        0.26,
                    ),
                wristHeight,
            );
        });
        context.addCircleCollider([0, 0], 0.2 * s);
    });
    if (options.adrift) return;

    const s = options.height / 1.3;
    addFloorBreach(context, placement, {
        radii: [0.16 * s, 0.16 * s],
        reach: [0.42 * s + 0.8, 0.42 * s + 0.8],
        sense: 'bursting',
    });
};

/**
 * A hand `height` long reaching out of a wall, palm down, the forearm going back into it: its frame's z runs
 * out of the wall's face, and the forearm's middle meets the wall at the frame's floor. `cut` is how far up
 * the forearm, in the hand's own size, the wall's face crosses it.
 */
export const addHandFromWall = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { height: number; material: MaterialKey; gesture: HandGesture; cut: number },
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const s = options.height / 1.3;
        const behind = options.cut - 0.05 / s;
        mesh.withFrame({ position: [0, -options.cut * s], turns: 0, pose: { scale: s } }, () =>
            mesh.sculpture(
                options.material,
                `hand:wall:${options.gesture}:${behind.toFixed(3)}`,
                s > 2.5 ? 0.026 : 0.032,
                () => {
                    const hand = giantHandSolid(options.gesture, 0);
                    const [[x0, y0, z0], [x1, y1, z1]] = hand.bounds;
                    // Laid out flat: its length runs out of the wall along z, its palm turned to the floor.
                    const reaching = warp(hand, ([x, y, z]) => [x, z, -y], [
                        [x0, -z1, y0],
                        [x1, -z0, y1],
                    ]);
                    return clipped(reaching, behind);
                },
            ),
        );
    });

/**
 * A great ball `radius` across driven into a wall, `depth` of it buried: its frame's z runs out of the wall's
 * face, and its middle is at the frame's floor.
 */
export const addBallInWall = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { radius: number; depth: number; material: MaterialKey },
): void =>
    context.withFrame(placement, () => {
        const { radius, depth } = options;
        context.mesh.sculpture(
            options.material,
            `ball:wall:${radius.toFixed(2)}:${depth.toFixed(2)}`,
            Math.max(0.02, radius / 16),
            () => clipped(sphere([0, 0, radius - depth], radius), -0.05),
        );
    });

/** What an offered hand holds: an ordinary chair, a ball, a little house, at their own size whatever the hand's. */
const drawHeld = (context: ChunkContext, thing: 'chair' | 'sphere' | 'house', scale: number): void => {
    const { mesh } = context;
    if (thing === 'sphere') {
        mesh.sphere('chrome', [0, 0.25 * scale, 0], 0.25 * scale, 16);
        return;
    }
    if (thing === 'chair') {
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale } }, () => drawChairShape(mesh, 'teak'), 0);
        return;
    }
    mesh.withFrame(
        { position: [0, 0], turns: 0, pose: { scale: scale * 0.3 } },
        () => drawHouseShape(mesh, 'plasterCast', 'litWindow'),
        0,
    );
};

/** The look of a plain chair, without a collider, for scenes where it cannot be bumped into. */
export const drawChairShape = (mesh: MeshBatcher, material: MaterialKey, bare = false, style = 'board'): void => {
    for (const [x, z] of [
        [-0.19, -0.19],
        [0.19, -0.19],
        [-0.19, 0.19],
        [0.19, 0.19],
    ])
        mesh.box(material, [x - 0.02, 0, z - 0.02], [x + 0.02, 0.44, z + 0.02]);
    mesh.roundedBox(material, [-0.23, 0.43, -0.23], [0.23, 0.47, 0.23], 0.012, 1);
    // Stretchers between the legs, a hand above the floor.
    for (const x of [-0.19, 0.19]) mesh.box(material, [x - 0.012, 0.16, -0.19], [x + 0.012, 0.19, 0.19]);
    mesh.box(material, [-0.19, 0.16, 0.178], [0.19, 0.19, 0.202]);
    if (style === 'stool') return;

    for (const x of [-0.19, 0.19]) mesh.box(material, [x - 0.02, 0.47, -0.23], [x + 0.02, 0.95, -0.19]);
    if (bare) return;

    if (style === 'ladder')
        for (const y of [0.62, 0.74, 0.86]) mesh.box(material, [-0.19, y, -0.225], [0.19, y + 0.05, -0.2]);
    else if (style === 'slats')
        for (const x of [-0.1, 0, 0.1]) mesh.box(material, [x - 0.025, 0.5, -0.22], [x + 0.025, 0.9, -0.2]);
    else mesh.roundedBox(material, [-0.22, 0.78, -0.235], [0.22, 0.94, -0.195], 0.012, 1);
};

/** A small gabled house a metre wide, its door at +z, a window lit in `window`. */
const drawHouseShape = (mesh: MeshBatcher, material: MaterialKey, window: MaterialKey): void => {
    mesh.box(material, [-0.5, 0, -0.4], [0.5, 0.65, 0.4], ['bottom']);
    mesh.extrudeSide(
        material,
        [
            [-0.47, 0.63],
            [0.47, 0.63],
            [0, 1.05],
        ],
        [-0.55, 0.55],
        0.01,
    );
    mesh.box('metalDark', [-0.08, 0, 0.4], [0.08, 0.3, 0.405], ['n']);
    mesh.box(window, [0.18, 0.32, 0.4], [0.36, 0.5, 0.405], ['n']);
    mesh.box('metalDark', [-0.36, 0.32, 0.4], [-0.18, 0.5, 0.405], ['n']);
    // Window frames and mullions, a step and knob at the door, a ridge board and a barge board.
    for (const [x0, x1] of [
        [0.18, 0.36],
        [-0.36, -0.18],
    ]) {
        mesh.box('plasterCast', [x0 - 0.015, 0.31, 0.404], [x1 + 0.015, 0.32, 0.41], ['n']);
        mesh.box('plasterCast', [x0 - 0.015, 0.5, 0.404], [x1 + 0.015, 0.51, 0.41], ['n']);
        mesh.box('plasterCast', [(x0 + x1) / 2 - 0.004, 0.31, 0.404], [(x0 + x1) / 2 + 0.004, 0.51, 0.41], ['n']);
    }
    mesh.box(material, [-0.12, 0, 0.4], [0.12, 0.03, 0.5], ['n']);
    mesh.sphere('brass', [0.05, 0.15, 0.41], 0.012, 5);
    mesh.box('metalDark', [-0.01, 1.04, -0.55], [0.01, 1.06, 0.55]);
    for (const x of [-0.56, 0.56]) mesh.box(material, [x - 0.005, 0.6, -0.42], [x + 0.005, 0.64, 0.42]);
    mesh.box(material, [0.22, 0.85, -0.1], [0.34, 1.12, 0.02]);
};

/** A slab of black stone, proportioned one by four by nine, standing on end. */
export const addMonolith = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    material: MaterialKey = 'obsidian',
): void =>
    context.withFrame(placement, () => {
        // Mostly one by four by nine; now and then a little stouter, or thinner, or narrower at the top.
        const [width, depth] = [height * context.random.range(0.38, 0.5), height * context.random.range(0.09, 0.13)];
        // It has stood so long the ground under it has given a little.
        const lean = context.random.chance(0.3) ? context.random.range(-0.03, 0.03) : 0;
        context.mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { pitch: lean, roll: lean * 0.6 } },
            () => {
                const { mesh, random } = context;
                mesh.box(material, [-width / 2, 0, -depth / 2], [width / 2, height, depth / 2], ['bottom']);
                // A chip gone from a corner, or a slab laid across the top of it.
                if (random.chance(0.2))
                    mesh.orientedBox(
                        material,
                        [width / 2, height, depth / 2],
                        [0.14, 0.14, 0.14],
                        [random.range(0, 1), random.range(0, 1), random.range(0, 1)],
                    );
                else if (random.chance(0.12))
                    mesh.box(
                        material,
                        [-width / 2 - 0.05, height, -depth / 2 - 0.05],
                        [width / 2 + 0.05, height + 0.08, depth / 2 + 0.05],
                    );
            },
            0,
        );
        // Packed earth and fallen grit at its foot, where the ground has given a little.
        context.withDetail('monolithFoot', () => {
            const { mesh, random } = context;
            mesh.ellipsoid('basalt', [0, 0, 0], [width * 0.62, 0.05, depth * 1.4 + 0.1], [0, 1, 0], 0, 10);
            for (let grit = random.integer(3, 6); grit > 0; grit--)
                mesh.orientedBox(
                    'basalt',
                    [
                        random.range(-width * 0.7, width * 0.7),
                        0.02,
                        random.pick([-1, 1]) * (depth / 2 + random.range(0.04, 0.2)),
                    ],
                    [0.07, 0.04, 0.05],
                    [random.range(-0.4, 0.4), random.range(0, 3), random.range(-0.4, 0.4)],
                    0.01,
                );
        });
        context.addBoxCollider({ x0: -width / 2, z0: -depth / 2, x1: width / 2, z1: depth / 2 });
    });

/** A ring standing on its edge, `diameter` across, big enough to walk through, on two low blocks. */
export const addStandingRing = (
    context: ChunkContext,
    placement: PropPlacement,
    diameter: number,
    material: MaterialKey = 'bronze',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const radius = diameter / 2;
        const tube = Math.max(0.08, diameter * random.range(0.035, 0.07));
        const plinth = random.pick(['basalt', 'basalt', 'sandstone', 'concrete'] as const);
        const block = random.range(0.18, 0.3);
        const lean = random.chance(0.3) ? random.range(-0.04, 0.04) : 0;
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { roll: lean, yaw: random.range(-0.03, 0.03) } },
            () => {
                mesh.torus(material, [0, radius + 0.05, 0], radius, tube, { axis: 'z' });
                // Flanged joints where the cast sections were bolted together round the ring.
                for (let joint = 0; joint < 6; joint++) {
                    const angle = (joint / 6) * Math.PI * 2 + 0.3;
                    mesh.ellipsoid(
                        material,
                        [Math.cos(angle) * radius, radius + 0.05 + Math.sin(angle) * radius, 0],
                        [tube * 1.3, tube * 1.3, tube * 0.45],
                        [0, 0, 1],
                        0,
                        8,
                    );
                }
            },
            0,
        );
        const blocks = random.weighted({ pair: 4, one: 1, three: 1 });
        const at = blocks === 'one' ? [0] : blocks === 'three' ? [-0.55, 0, 0.55] : [-0.42, 0.42];
        for (const fraction of at) {
            const x = fraction * radius;
            const blockTop = random.range(0.16, 0.26);
            mesh.roundedBox(plinth, [x - block, 0, -block], [x + block, blockTop, block], 0.03, 1);
            mesh.box(
                'metalDark',
                [x - block * 0.5, blockTop, -block * 0.5],
                [x + block * 0.5, blockTop + 0.012, block * 0.5],
            );
            context.addCircleCollider([x, 0], block + 0.07);
        }
    });

/** An egg the size of a person or larger, on a low ring of stone. */
export const addGiantEgg = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    material: MaterialKey = 'marbleStatuary',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const radius = height * random.range(0.32, 0.4);
        const base = random.weighted({ ring: 3, slab: 1, nest: 1.5, none: 0.6 });
        let rest = 0.08;
        if (base === 'ring') mesh.cylinder('basalt', [0, 0], radius * 0.7, [0, 0.12], { segments: 20 });
        else if (base === 'slab') mesh.roundedBox('basalt', [-radius, 0, -radius], [radius, 0.1, radius], 0.03, 1);
        else if (base === 'nest')
            for (let stone = 0; stone < 9; stone++) {
                const angle = (stone / 9) * Math.PI * 2 + random.range(-0.2, 0.2);
                mesh.ellipsoid(
                    'basalt',
                    [Math.cos(angle) * radius * 0.62, 0.07, Math.sin(angle) * radius * 0.62],
                    [0.14, 0.07, 0.11],
                    [0, 1, 0],
                    angle,
                    7,
                );
            }
        else rest = 0.01;
        scatterStones(context, 'eggShell', 'basalt', {
            inner: radius * 1.05,
            outer: radius * 1.5,
            count: 5,
            size: 0.05,
        });
        const tilt = random.chance(0.35) ? random.range(-0.08, 0.08) : 0;
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { pitch: tilt, roll: -tilt * 0.6 } },
            () => {
                mesh.ellipsoid(material, [0, height * 0.5, 0], [radius, height * 0.5, radius], [0, 1, 0], 0, 20);
                // Cracked: a dark seam drawn round it.
                if (random.chance(0.25)) {
                    const seam = random.range(0.35, 0.6);
                    const across = Math.sqrt(1 - ((seam - 0.5) * 2) ** 2);
                    mesh.torus('basalt', [0, height * seam, 0], radius * across * 1.002, 0.008, { axis: 'y' });
                }
            },
            rest,
        );
        context.addCircleCollider([0, 0], radius);
    });

/** Flat stones balanced one on another, each a little smaller and askew, as high as `height`. */
export const addCairn = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    material: MaterialKey = 'basalt',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        let y = 0;
        let radius = Math.max(0.25, height / 6);
        for (let stone = 0; stone < 14 && y < height; stone++) {
            const round = random.chance(0.25);
            const thick = radius * (round ? random.range(0.8, 1.1) : random.range(0.45, 0.7));
            mesh.ellipsoid(
                material,
                [random.range(-0.04, 0.04) * radius, y + thick / 2, random.range(-0.04, 0.04) * radius],
                [radius * (round ? 0.8 : 1), thick / 2, radius * random.range(0.75, 1) * (round ? 0.8 : 1)],
                [random.range(-0.08, 0.08), 1, random.range(-0.08, 0.08)],
                random.range(0, Math.PI),
                12,
            );
            y += thick * 0.9;
            radius *= random.range(0.9, 0.96);
        }
        const foot = Math.max(0.25, height / 6);
        scatterStones(context, 'cairnFoot', material, { inner: foot * 0.9, outer: foot * 1.6, count: 9, size: 0.07 });
        context.addCircleCollider([0, 0], foot);
    });

/** Kitchen chairs stacked one on another, each turned and tipped, up to `height`. */
export const addChairTower = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    material: MaterialKey = 'teak',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        let y = 0;
        let level = 0;
        const styles = ['board', 'board', 'ladder', 'slats', 'stool'] as const;
        const mixed = random.chance(0.4);
        const shape = random.pick(styles);
        for (let chair = 0; chair < 16 && y + 0.95 < height; chair++) {
            const pose = {
                yaw: random.range(-Math.PI, Math.PI),
                pitch: level ? random.range(-0.35, 0.35) : 0,
                roll: level ? random.range(-0.5, 0.5) + (level % 3 === 2 ? Math.PI : 0) : 0,
            };
            const lift = pose.roll > 2 ? 0.95 : 0;
            mesh.withFrame(
                { position: [random.range(-0.08, 0.08), random.range(-0.08, 0.08)], turns: 0, pose },
                () => drawChairShape(mesh, material, random.chance(0.15), mixed ? random.pick(styles) : shape),
                y + lift,
            );
            y += random.range(0.42, 0.62);
            level++;
        }
        context.addCircleCollider([0, 0], 0.45);
    });

/**
 * A body lying propped on one elbow, worn down to its masses the way water wears a stone: the swell of the
 * legs drawn up, the torso, a small head, and a hole through the middle where the light comes through.
 * 2.4 long, its head towards -x.
 */
const recliningSolid = (): Solid =>
    subtract(
        smoothUnion(
            0.16,
            roundCone([0.15, 0.36, 0], [0.75, 0.68, 0.02], 0.3, 0.24),
            roundCone([0.75, 0.68, 0.02], [1.12, 0.26, 0.05], 0.24, 0.17),
            roundCone([-0.05, 0.4, 0], [-0.62, 0.82, -0.02], 0.36, 0.28),
            roundCone([-0.62, 0.85, 0.18], [-0.86, 0.26, 0.24], 0.11, 0.14),
            ellipsoid([-0.9, 1.22, 0.02], [0.14, 0.18, 0.15], [0.35, 1, 0]),
        ),
        capsule([-0.3, 0.62, -0.6], [-0.26, 0.58, 0.6], 0.14),
        0.09,
    );

/** Something reclining, worn smooth: a body lying propped on its elbow with a hole through it, on a low base. */
export const addRecliningForm = (
    context: ChunkContext,
    placement: PropPlacement,
    length: number,
    material: MaterialKey = 'bronze',
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const s = length / 2.4;
        const base = context.random.weighted({ slab: 3, low: 1.5, bare: 0.7 });
        if (base === 'slab') {
            mesh.roundedBox('basalt', [-1.3 * s, 0, -0.5 * s], [1.3 * s, 0.15 * s, 0.5 * s], 0.03, 1);
            drawPlaque(mesh, [0.7 * s, 0.075 * s, 0.5 * s + 0.001], 0.3 * s);
        } else if (base === 'low')
            mesh.roundedBox('sandstone', [-1.2 * s, 0, -0.45 * s], [1.2 * s, 0.07 * s, 0.45 * s], 0.03, 1);
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { scale: s } },
            () =>
                mesh.sculpture(material, 'reclining', 0.05, () =>
                    subtract(recliningSolid(), roundBox([0, -0.4, 0], [2, 0.5, 2])),
                ),
            base === 'slab' ? 0.05 * s : base === 'low' ? 0.02 * s : -0.02 * s,
        );
        context.addBoxCollider({ x0: -1.3 * s, z0: -0.5 * s, x1: 1.3 * s, z1: 0.5 * s });
    });

/** The shapes a sculptor makes when no one is meant to be in them. */
export type AbstractKind = 'twistedColumn' | 'pearls' | 'hollowCube' | 'linkedRings' | 'spire' | 'gate' | 'leaningSlab';

/** A pillar wrung about its own axis, or a cube bored through three ways, or two rings linked: one unit tall. */
const abstractSolid = (kind: 'twistedColumn' | 'hollowCube' | 'linkedRings', seed: number): Solid => {
    if (kind === 'twistedColumn') {
        const pillar = roundBox([0, 0.5, 0], [0.09, 0.5, 0.09 + seed * 0.02], 0.015);
        return decayed(pillar, { kind: 'twisted', seed, from: 0.05, to: 1, axis: [0, 1, 0] });
    }
    if (kind === 'hollowCube') {
        const block = roundBox([0, 0.5, 0], [0.5, 0.5, 0.5], 0.03);
        const bore = (a: [number, number, number], b: [number, number, number]) => cylinder(a, b, 0.27);
        return subtract(
            subtract(subtract(block, bore([-1, 0.5, 0], [1, 0.5, 0]), 0.03), bore([0, -1, 0], [0, 2, 0]), 0.03),
            bore([0, 0.5, -1], [0, 0.5, 1]),
            0.03,
        );
    }
    return smoothUnion(0.02, torus([-0.15, 0.5, 0], 0.3, 0.07, [0, 0, 1]), torus([0.15, 0.5, 0], 0.3, 0.07, [1, 0, 0]));
};

/**
 * An abstract form `height` tall: a column wrung like a rag, a heap of stone pearls, a cube bored through
 * three ways, two rings linked, a spire of discs each a little askew, a gate that leads nowhere, a slab
 * propped against a block.
 */
export const addAbstractForm = (
    context: ChunkContext,
    placement: PropPlacement,
    kind: AbstractKind,
    height: number,
    material: MaterialKey,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        switch (kind) {
            case 'twistedColumn':
            case 'hollowCube':
            case 'linkedRings': {
                const seed = random.integer(0, 2);
                // The cube's broad flat faces need no fine mesh; the thin column does, and the rings a little.
                const unit = { twistedColumn: 0.012, hollowCube: 0.028, linkedRings: 0.016 }[kind];
                mesh.withFrame(
                    { position: [0, 0], turns: 0, pose: { scale: height } },
                    () => mesh.sculpture(material, `abstract:${kind}:${seed}`, unit, () => abstractSolid(kind, seed)),
                    0,
                );
                context.addCircleCollider([0, 0], kind === 'twistedColumn' ? height * 0.14 : height * 0.5);
                break;
            }
            case 'pearls': {
                const radius = height * 0.3;
                const pearls: [number, number, number, number][] = [];
                for (let ring = 0; ring < 6; ring++) {
                    const angle = (ring / 6) * Math.PI * 2 + random.range(-0.2, 0.2);
                    const r = radius * random.range(0.55, 0.85);
                    pearls.push([Math.cos(angle) * radius * 1.1, r, Math.sin(angle) * radius * 1.1, r]);
                }
                for (let ring = 0; ring < 3; ring++) {
                    const angle = (ring / 3) * Math.PI * 2 + random.range(0, 1);
                    const r = radius * random.range(0.5, 0.7);
                    pearls.push([
                        Math.cos(angle) * radius * 0.5,
                        radius * 1.1 + r * 0.6,
                        Math.sin(angle) * radius * 0.5,
                        r,
                    ]);
                }
                pearls.push([0, radius * 1.9, 0, radius * 0.6]);
                for (const [x, y, z, r] of pearls) mesh.ellipsoid(material, [x, y, z], [r, r, r], [0, 1, 0], 0, 14);
                context.withDetail('seedPearls', () => {
                    // Small pearls in the hollows between the large ones.
                    for (let seed = 0; seed < 5; seed++) {
                        const angle = (seed / 5) * Math.PI * 2 + context.random.range(0, 1);
                        const small = radius * context.random.range(0.14, 0.24);
                        mesh.ellipsoid(
                            material,
                            [Math.cos(angle) * radius * 1.7, small, Math.sin(angle) * radius * 1.7],
                            [small, small, small],
                            [0, 1, 0],
                            0,
                            8,
                        );
                    }
                });
                context.addCircleCollider([0, 0], radius * 1.9);
                break;
            }
            case 'spire': {
                let y = 0;
                let r = height * 0.16;
                while (y < height * 0.95 && r > 0.04) {
                    const thick = Math.max(0.05, r * random.range(0.35, 0.6));
                    mesh.withFrame(
                        {
                            position: [random.range(-0.05, 0.05) * r, random.range(-0.05, 0.05) * r],
                            turns: 0,
                            pose: { yaw: random.range(-0.6, 0.6), pitch: random.range(-0.05, 0.05) },
                        },
                        () => mesh.cylinder(material, [0, 0], r, [0, thick], { segments: 14 }),
                        y,
                    );
                    y += thick;
                    r *= 0.9;
                }
                mesh.sphere(material, [0, y + 0.03, 0], Math.max(0.03, r * 0.8), 8);
                mesh.cylinder('metalDark', [0, 0], height * 0.17, [-0.004, 0.012], { segments: 14 });
                context.addCircleCollider([0, 0], height * 0.17);
                break;
            }
            case 'gate': {
                const pillar = height * 0.09;
                const gap = height * 0.32;
                mesh.box(material, [-gap - pillar, 0, -pillar], [-gap + pillar, height * 0.85, pillar]);
                mesh.box(material, [gap - pillar, 0, -pillar], [gap + pillar, height * 0.85, pillar]);
                mesh.withFrame(
                    { position: [0, 0], turns: 0, pose: { roll: random.range(-0.06, 0.06) } },
                    () =>
                        mesh.box(
                            material,
                            [-gap - pillar * 1.6, 0, -pillar * 1.2],
                            [gap + pillar * 1.6, pillar * 1.4, pillar * 1.2],
                        ),
                    height * 0.85,
                );
                for (const x of [-gap, gap]) {
                    mesh.box(
                        material,
                        [x - pillar * 1.25, height * 0.8, -pillar * 1.25],
                        [x + pillar * 1.25, height * 0.85, pillar * 1.25],
                    );
                    mesh.box(
                        material,
                        [x - pillar * 1.2, 0, -pillar * 1.2],
                        [x + pillar * 1.2, height * 0.04, pillar * 1.2],
                    );
                }
                context.addBoxCollider({ x0: -gap - pillar, z0: -pillar, x1: -gap + pillar, z1: pillar });
                context.addBoxCollider({ x0: gap - pillar, z0: -pillar, x1: gap + pillar, z1: pillar });
                break;
            }
            case 'leaningSlab': {
                const block = height * 0.3;
                mesh.roundedBox('basalt', [-block, 0, -block], [block, block * 1.2, block], 0.03, 1);
                mesh.withFrame(
                    { position: [block * 0.9, 0], turns: 0, pose: { roll: -0.38 } },
                    () => {
                        mesh.roundedBox(
                            material,
                            [-height * 0.35, 0, -height * 0.06],
                            [height * 0.35, height * 0.95, height * 0.06],
                            0.02,
                            1,
                        );
                        // Chisel marks across the slab's face, in slanting rows.
                        context.withDetail(
                            'chisel',
                            () => {
                                for (let mark = 0; mark < 12; mark++) {
                                    const [x, y] = [
                                        ((mark % 4) - 1.5) * height * 0.14,
                                        height * (0.3 + 0.15 * Math.floor(mark / 4)),
                                    ];
                                    mesh.box(
                                        'metalDark',
                                        [x - 0.04, y, height * 0.06],
                                        [x + 0.04, y + 0.014, height * 0.0615],
                                    );
                                }
                            },
                            true,
                        );
                    },
                    block * 0.3,
                );
                drawPlaque(mesh, [0, block * 0.6, block + 0.001], block * 0.9);
                context.addBoxCollider({ x0: -block, z0: -block, x1: height * 0.85, z1: block });
                break;
            }
        }
    });

/** What a rocking horse is painted and fitted with: eyes, a mane down the neck, stirrups, hoofs and rocker pegs. */
const drawHorseDetail = (context: ChunkContext, { droop, saddle }: { droop: number; saddle: MaterialKey }): void => {
    const { mesh } = context;
    for (const x of [-0.17, 0.17]) mesh.sphere('darkPaint', [x * 0.3, 0.9 - droop, 0.42], 0.014, 5);
    for (let tuft = 0; tuft < 5; tuft++)
        mesh.ellipsoid(
            'rubber',
            [0, 0.68 + tuft * 0.04 - droop * (tuft / 5), 0.2 + tuft * 0.04],
            [0.012, 0.05, 0.02],
            [0, 1, -0.5],
            0,
            5,
        );
    for (const [x, z] of [
        [-0.1, -0.28],
        [0.1, -0.28],
        [-0.1, 0.28],
        [0.1, 0.28],
    ] as Vec2[])
        mesh.cylinder('darkPaint', [x * 0.8, z * 0.75], 0.036, [0.42, 0.48], { segments: 6 });
    for (const side of [-1, 1]) {
        mesh.tube('rubber', [side * 0.13, 0.66, 0], [side * 0.15, 0.5, 0.02], 0.004, 3);
        mesh.torus('metalDark', [side * 0.15, 0.48, 0.02], 0.025, 0.004, { axis: 'x' });
    }
    context.withDetail(
        'horsePegs',
        () => {
            for (const x of [-0.17, 0.17])
                for (const z of [-0.3, 0.3]) mesh.sphere('brass', [x * 1.1, 0.065, z], 0.012, 4);
            mesh.box(saddle, [-0.14, 0.64, -0.13], [0.14, 0.66, -0.1]);
        },
        true,
    );
};

/** A rocking horse on curved rockers, its head at +z. */
export const addRockingHorse = (
    context: ChunkContext,
    placement: PropPlacement,
    material: MaterialKey = 'woodPanel',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const saddle = random.pick(['velvet', 'fabricDark', 'fabric', 'damask'] as const);
        const size = random.range(0.85, 1.12);
        const droop = random.range(-0.05, 0.08);
        const tail = random.chance(0.75);
        const bridle = random.chance(0.5);
        const rocked = random.chance(0.4) ? random.range(-0.08, 0.08) : 0;
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { scale: size, pitch: rocked } },
            () => {
                for (const x of [-0.17, 0.17])
                    mesh.torus(material, [x, 1.15, 0], 1.12, 0.022, {
                        axis: 'x',
                        arc: 0.85,
                        turn: -Math.PI / 2 - 0.425,
                    });
                for (const z of [-0.3, 0.3]) mesh.box(material, [-0.18, 0.05, z - 0.02], [0.18, 0.08, z + 0.02]);
                for (const [x, z] of [
                    [-0.1, -0.28],
                    [0.1, -0.28],
                    [-0.1, 0.28],
                    [0.1, 0.28],
                ] as Vec2[])
                    mesh.taperedTube(material, [x, 0.08, z], [x * 0.8, 0.48, z * 0.75], [0.025, 0.035], 6);
                mesh.ellipsoid(material, [0, 0.56, 0], [0.13, 0.12, 0.34], [0, 1, 0], 0, 12);
                mesh.taperedTube(material, [0, 0.6, 0.26], [0, 0.85 - droop, 0.36], [0.07, 0.055], 8);
                mesh.ellipsoid(material, [0, 0.88 - droop, 0.44], [0.055, 0.06, 0.13], [0, 1, 0], 0, 8);
                if (bridle) {
                    mesh.torus('rubber', [0, 0.88 - droop, 0.46], 0.058, 0.007, { axis: 'z' });
                    mesh.tube('rubber', [0, 0.92 - droop, 0.4], [0, 0.7, 0.2], 0.006, 4);
                }
                for (const x of [-0.03, 0.03])
                    mesh.ellipsoid(material, [x, 0.97, 0.36], [0.012, 0.04, 0.02], [0, 1, -0.2], 0, 5);
                mesh.box('rubber', [-0.012, 0.66, 0.2], [0.012, 0.94, 0.34]);
                if (tail) mesh.taperedTube('rubber', [0, 0.58, -0.32], [0, 0.35, -0.42], [0.04, 0.015], 6);
                mesh.roundedBox(saddle, [-0.13, 0.66, -0.12], [0.13, 0.7, 0.1], 0.015, 1);
                drawHorseDetail(context, { droop, saddle });
            },
            0,
        );
        context.addBoxCollider({ x0: -0.22 * size, z0: -0.55 * size, x1: 0.22 * size, z1: 0.6 * size });
    });

/** The hardware of a pram: C springs under its body, ribs in its hood, hubcaps, a brake, piping along its rim. */
const drawPramDetail = (
    context: ChunkContext,
    metal: MaterialKey,
    hood: 'up' | 'down' | 'torn',
    material: MaterialKey,
): void => {
    const { mesh } = context;
    for (const x of [-0.2, 0.2])
        for (const z of [-0.22, 0.22])
            mesh.torus(metal, [x, 0.34, z], 0.07, 0.008, { axis: 'x', arc: Math.PI * 1.5, turn: 0.8 });
    if (hood === 'up')
        for (const lean of [-0.12, 0.05, 0.2])
            mesh.torus(metal, [0, 0.68, -0.28 + lean], 0.23, 0.007, { axis: 'z', arc: Math.PI, turn: 0 });
    for (const x of [-0.27, 0.27]) for (const z of [-0.3, 0.3]) mesh.sphere(metal, [x, 0.2, z], 0.022, 6);
    mesh.tube('metalDark', [0.24, 0.1, 0.3], [0.24, 0.07, 0.4], 0.006, 4);
    context.withDetail(
        'pramPiping',
        () => {
            const rim = material === 'plasterCast' ? material : 'fabricDark';
            mesh.tube(rim, [-0.22, 0.73, -0.2], [-0.22, 0.73, 0.2], 0.008, 4);
            mesh.tube(rim, [0.22, 0.73, -0.2], [0.22, 0.73, 0.2], 0.008, 4);
        },
        true,
    );
};

/** A high old perambulator on four spoked wheels, its hood up at -z and its handle at +z. */
export const addPram = (context: ChunkContext, placement: PropPlacement, material: MaterialKey = 'fabricDark'): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const metal =
            material === 'plasterCast' ? material : random.pick(['chrome', 'chrome', 'brass', 'metalDark'] as const);
        const hood = random.weighted({ up: 3, down: 1, torn: 1 });
        const blanket = random.pick(['fabric', 'linen', 'velvet'] as const);
        for (const x of [-0.24, 0.24])
            for (const z of [-0.3, 0.3]) {
                mesh.torus(metal, [x, 0.2, z], 0.18, 0.012, { axis: 'x' });
                mesh.cylinder(metal, [x, z], 0.015, [0.19, 0.21], { segments: 6 });
                for (let spoke = 0; spoke < 4; spoke++) {
                    const angle = (spoke / 4) * Math.PI;
                    mesh.tube(
                        metal,
                        [x, 0.2 - Math.sin(angle) * 0.17, z - Math.cos(angle) * 0.17],
                        [x, 0.2 + Math.sin(angle) * 0.17, z + Math.cos(angle) * 0.17],
                        0.005,
                        4,
                    );
                }
            }
        for (const x of [-0.24, 0.24]) mesh.tube(metal, [x, 0.2, -0.3], [x, 0.2, 0.3], 0.01, 5);
        for (const z of [-0.3, 0.3]) mesh.tube(metal, [-0.24, 0.2, z], [0.24, 0.2, z], 0.01, 5);
        mesh.shapedLathe(
            material,
            [0, 0.42, 0],
            [
                [0, 0],
                [0.2, 0.02],
                [0.3, 0.12],
                [0.33, 0.3],
                [0.3, 0.32],
                [0, 0.3],
            ],
            { scale: [0.75, 1, 1.35], segments: 16 },
        );
        if (hood === 'up') mesh.ellipsoid(material, [0, 0.72, -0.24], [0.24, 0.24, 0.2], [0, 1, -0.4], 0, 10);
        else if (hood === 'down') mesh.ellipsoid(material, [0, 0.6, -0.33], [0.22, 0.1, 0.1], [0, 1, 0], 0, 8);
        else mesh.ellipsoid(material, [0.08, 0.7, -0.26], [0.18, 0.2, 0.15], [0.3, 1, -0.5], 0, 8);
        // Something is still wrapped in it, or only the blanket is left.
        if (random.chance(0.55)) mesh.ellipsoid(blanket, [0, 0.74, 0.02], [0.2, 0.07, 0.3], [0, 1, 0], 0, 8);
        drawPramDetail(context, metal, hood, material);
        mesh.tube(metal, [-0.18, 0.55, 0.3], [-0.2, 1.0, 0.6], 0.012, 5);
        mesh.tube(metal, [0.18, 0.55, 0.3], [0.2, 1.0, 0.6], 0.012, 5);
        mesh.tube(material === 'plasterCast' ? material : 'rubber', [-0.22, 1.0, 0.6], [0.22, 1.0, 0.6], 0.02, 6, true);
        context.addBoxCollider({ x0: -0.3, z0: -0.5, x1: 0.3, z1: 0.62 });
    });

/** The parts of a tricycle that make it one: fork, pedals on cranks, spokes, grips, a rear axle hub. */
const drawTricycleDetail = (context: ChunkContext, material: MaterialKey): void => {
    const { mesh } = context;
    const tyre = material === 'plasterCast' ? material : 'rubber';
    for (const x of [-0.04, 0.04]) mesh.tube(material, [x, 0.22, 0.28], [x * 1.5, 0.52, 0.2], 0.01, 5);
    for (const side of [-1, 1]) {
        mesh.tube('metalDark', [side * 0.04, 0.2, 0.26], [side * 0.04, 0.15, 0.2], 0.008, 4);
        mesh.box(tyre, [side * 0.04 - 0.03, 0.14, 0.14], [side * 0.04 + 0.03, 0.155, 0.26]);
        mesh.tube('metalDark', [side * 0.19, 0.6, 0.2], [side * 0.18, 0.6, 0.2], 0.02, 5, true);
    }
    for (const x of [-0.2, 0.2]) mesh.cylinder('metalDark', [x, -0.18], 0.02, [0.11, 0.15], { segments: 6 });
    context.withDetail(
        'trikeSpokes',
        () => {
            for (let spoke = 0; spoke < 3; spoke++) {
                const angle = (spoke / 3) * Math.PI;
                mesh.tube(
                    'metalDark',
                    [0, 0.22 - Math.sin(angle) * 0.19, 0.28 - Math.cos(angle) * 0.19],
                    [0, 0.22 + Math.sin(angle) * 0.19, 0.28 + Math.cos(angle) * 0.19],
                    0.004,
                    3,
                );
            }
        },
        true,
    );
};

/** A child's tricycle, its front wheel at +z. */
export const addTricycle = (
    context: ChunkContext,
    placement: PropPlacement,
    material: MaterialKey = 'plasticRed',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const tyre = material === 'plasterCast' ? material : 'rubber';
        const saddle = random.pick(['rubber', 'fabricDark', 'velvet'] as const);
        mesh.torus(tyre, [0, 0.22, 0.28], 0.2, 0.025, { axis: 'x' });
        for (const x of [-0.2, 0.2]) mesh.torus(tyre, [x, 0.13, -0.18], 0.12, 0.02, { axis: 'x' });
        mesh.tube(material, [-0.2, 0.13, -0.18], [0.2, 0.13, -0.18], 0.014, 6);
        mesh.tube(material, [0, 0.13, -0.18], [0, 0.42, 0.2], 0.02, 6);
        mesh.tube(material, [0, 0.22, 0.28], [0, 0.6, 0.2], 0.018, 6);
        mesh.tube(material, [-0.18, 0.6, 0.2], [0.18, 0.6, 0.2], 0.014, 6);
        mesh.roundedBox(
            material === 'plasterCast' ? material : saddle,
            [-0.09, 0.4, -0.08],
            [0.09, 0.44, 0.08],
            0.02,
            1,
        );
        // A bell, streamers from the grips, a basket over the back axle.
        if (random.chance(0.4)) mesh.sphere('brass', [0.1, 0.62, 0.2], 0.025, 6);
        if (random.chance(0.4))
            for (const x of [-0.18, 0.18]) mesh.tube('plasticRed', [x, 0.6, 0.2], [x * 1.1, 0.45, 0.16], 0.004, 3);
        if (random.chance(0.35)) {
            mesh.box('metalDark', [-0.14, 0.2, -0.3], [0.14, 0.3, -0.1], ['top']);
            mesh.box('metalDark', [-0.14, 0.3, -0.3], [0.14, 0.302, -0.1]);
        }
        drawTricycleDetail(context, material);
        context.addCircleCollider([0, 0.05], 0.32);
    });

/** A doll's house on a low table: two storeys of rooms behind a gabled front, one window lit. */
export const addDollhouse = (
    context: ChunkContext,
    placement: PropPlacement,
    material: MaterialKey = 'plasterWall',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(['teak', 'woodPanel', 'teak'] as const);
        const top = random.range(0.48, 0.58);
        mesh.roundedBox(wood, [-0.55, top, -0.4], [0.55, top + 0.04, 0.4], 0.01, 1);
        const round = random.chance(0.35);
        for (const [x, z] of [
            [-0.5, -0.35],
            [0.5, -0.35],
            [-0.5, 0.35],
            [0.5, 0.35],
        ])
            if (round) mesh.tube(wood, [x, 0, z], [x, top, z], 0.025, 6);
            else mesh.box(wood, [x - 0.025, 0, z - 0.025], [x + 0.025, top, z + 0.025]);
        if (random.chance(0.4)) mesh.box(wood, [-0.5, 0.15, -0.35], [0.5, 0.18, 0.35]);
        const size = random.range(0.7, 0.9);
        mesh.withFrame(
            {
                position: [random.range(-0.06, 0.06), random.range(-0.04, 0.04)],
                turns: 0,
                pose: { scale: size, yaw: random.range(-0.12, 0.12) },
            },
            () => {
                drawHouseShape(mesh, material, random.pick(['bulbWarm', 'litWindow'] as const));
                if (random.chance(0.5)) mesh.box('brickRed', [-0.35, 0.95, -0.2], [-0.2, 1.2, -0.05]);
            },
            top + 0.04,
        );
        context.addBoxCollider({ x0: -0.56, z0: -0.41, x1: 0.56, z1: 0.41 });
    });

/** Frames of thin plain wood or paint, as modern work wears them; a canvas may also hang `bare`. */
export const modernFrames = ['galleryBlack', 'galleryWhite', 'galleryOak'] as const satisfies MaterialKey[];

/**
 * What a painting is framed in: a material, `bare` for a canvas with nothing round it but its stretcher, or
 * `gothic` for a deep gilt frame crowned with pinnacles.
 */
export type PaintingFrame = MaterialKey | 'bare' | 'gothic';

const isModernFrame = (frame: PaintingFrame): boolean =>
    frame === 'bare' || (modernFrames as readonly string[]).includes(frame);

/** The frame of `subject` when none is asked for: gilt for a painted scene, thin black for pure colour and line. */
export const defaultPaintingFrame = (subject: PaintingSubject): PaintingFrame =>
    (abstractPaintingSubjects as readonly string[]).includes(subject) ? 'galleryBlack' : 'gold';

/** How far a `frame` reaches out of the edge of a canvas `width` wide, in metres. */
export const paintingFrameTrim = (frame: PaintingFrame, width: number): number =>
    frame === 'bare'
        ? 0.012
        : frame === 'gothic'
          ? Math.max(0.07, width * 0.1)
          : isModernFrame(frame)
            ? Math.max(0.018, width * 0.02)
            : Math.max(0.05, width * 0.06);

/**
 * Which of a subject's canvases hangs at `point` of the current frame: always the same one for the same
 * place, and the first for the subjects in {@link firstCanvasSubjects}.
 */
const variantAt = (mesh: MeshBatcher, subject: PaintingSubject, point: Vec3): number => {
    if (firstCanvasSubjects.includes(subject)) return 0;

    const [x, z] = mesh.worldPoint(point);
    return hash(subject, Math.round(x * 20), Math.round(z * 20), Math.round(point[1] * 20));
};

/**
 * A canvas `width` wide showing `subject` in a frame, hanging with its bottom at `bottom`, facing +z. Where
 * no `variant` says which of the subject's canvases it is, the place it hangs decides. Gilt frames carry a
 * nameplate, modern ones are thin and a bare canvas shows its stretcher.
 */
export const drawPainting = (
    mesh: MeshBatcher,
    subject: PaintingSubject,
    width: number,
    bottom: number,
    frame: PaintingFrame = defaultPaintingFrame(subject),
    variant: number = variantAt(mesh, subject, [0, bottom, 0]),
): number => {
    const height = width / paintingAspect[subject];
    const half = width / 2;
    const top = bottom + height;
    mesh.quad(
        paintingMaterialOf(subject, variant),
        [
            [-half, bottom, 0.035],
            [half, bottom, 0.035],
            [half, top, 0.035],
            [-half, top, 0.035],
        ],
        [0, 0, 1],
        [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
        ],
    );
    mesh.box('metalDark', [-half, bottom, 0], [half, top, 0.03], ['s']);
    const trim = paintingFrameTrim(frame, width);
    if (frame === 'bare') {
        mesh.box('linen', [-half - trim, bottom - trim, 0], [half + trim, top + trim, 0.04], ['n']);
        return height;
    }
    const material = frame === 'gothic' ? 'gold' : frame;
    mesh.roundedBox(material, [-half - trim, bottom - trim, 0], [-half, top + trim, 0.06], 0.01, 1);
    mesh.roundedBox(material, [half, bottom - trim, 0], [half + trim, top + trim, 0.06], 0.01, 1);
    mesh.roundedBox(material, [-half, top, 0], [half, top + trim, 0.06], 0.01, 1);
    mesh.roundedBox(material, [-half, bottom - trim, 0], [half, bottom, 0.06], 0.01, 1);
    if (frame === 'gothic') {
        for (const x of [-half - trim * 0.5, 0, half + trim * 0.5])
            mesh.taperedTube(
                'gold',
                [x, top + trim, 0.03],
                [x, top + trim * (x === 0 ? 4.5 : 3), 0.03],
                [trim * 0.28, 0.004],
                6,
            );
        mesh.box('gold', [-half * 0.5, top + trim, 0.02], [half * 0.5, top + trim * 1.6, 0.04], ['bottom']);
        mesh.box('gold', [-half - trim, bottom - trim * 1.6, 0.01], [half + trim, bottom - trim, 0.07], ['top']);
        return height;
    }
    if (isModernFrame(frame)) return height;

    // A slip of the frame lipping over the canvas, and a brass nameplate under the picture.
    const lip = trim * 0.2;
    mesh.box(material, [-half, top - lip, 0.045], [half, top, 0.062], ['n']);
    mesh.box(material, [-half, bottom, 0.045], [half, bottom + lip, 0.062], ['n']);
    mesh.box(material, [-half, bottom + lip, 0.045], [-half + lip, top - lip, 0.062], ['n']);
    mesh.box(material, [half - lip, bottom + lip, 0.045], [half, top - lip, 0.062], ['n']);
    if (width > 0.55)
        mesh.box('brass', [-0.07, bottom - trim * 0.65, 0.06], [0.07, bottom - trim * 0.35, 0.066], ['n']);
    return height;
};

/** A framed painting standing on a painter's easel, facing +z. */
export const addEasel = (context: ChunkContext, placement: PropPlacement, subject: PaintingSubject): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(['teak', 'teak', 'woodPanel'] as const);
        const shelf = random.range(0.7, 0.95);
        for (const x of [-0.32, 0.32]) mesh.tube(wood, [x, 0, 0.12], [x * 0.25, 1.85, -0.02], 0.022, 6);
        mesh.tube(wood, [0, 0, -0.6], [0, 1.75, -0.04], 0.02, 6);
        mesh.box(wood, [-0.42, shelf - 0.04, 0.04], [0.42, shelf, 0.14]);
        mesh.box(wood, [-0.42, shelf, 0.13], [0.42, shelf + 0.03, 0.15]);
        for (const x of [-0.32, 0.32]) mesh.cylinder('rubber', [x * 1.06, 0.12], 0.026, [0, 0.03], { segments: 6 });
        mesh.box(wood, [-0.2, 1.1, -0.0], [0.2, 1.13, 0.06]);
        const width = random.range(0.6, 1);
        mesh.withFrame(
            {
                position: [random.range(-0.03, 0.03), 0.05],
                turns: 0,
                pose: { pitch: -0.12, roll: random.range(-0.03, 0.03) },
            },
            () => drawPainting(mesh, subject, width, 0, wood),
            shelf + 0.04,
        );
        // A palette and brushes left on the shelf, a tin of turps and a rag on the floor.
        if (random.chance(0.5))
            mesh.orientedBox(
                'woodPanel',
                [0.25, shelf + 0.01, 0.1],
                [0.2, 0.012, 0.14],
                [0, random.range(-0.6, 0.6), 0],
            );
        if (random.chance(0.4))
            mesh.cylinder('metalPaint', [random.range(0.35, 0.55), random.range(0.1, 0.3)], 0.06, [0, 0.14], {
                segments: 8,
            });
        if (random.chance(0.35))
            mesh.orientedBox('linen', [-0.4, 0.015, 0.3], [0.3, 0.03, 0.25], [0, random.range(0, 3), 0], 0.01);
        context.addCircleCollider([0, -0.1], 0.45);
    });

/**
 * A heap of broken concrete `radius` across: blocks of every size thrown down any way, and here and there
 * a bent rod of rebar standing out of one.
 */
export const addRubble = (
    context: ChunkContext,
    placement: PropPlacement,
    radius = 0.8,
    material: MaterialKey = 'concrete',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const slabby = random.chance(0.3);
        for (let chunk = random.integer(4, 11); chunk > 0; chunk--) {
            const reach = radius * 0.8 * Math.sqrt(random.range(0, 1));
            const angle = random.range(0, Math.PI * 2);
            const size = radius * random.range(0.22, 0.55);
            const dims: Vec3 = slabby
                ? [size * random.range(1, 1.8), size * random.range(0.15, 0.3), size * random.range(0.8, 1.5)]
                : [size * random.range(0.7, 1.4), size * random.range(0.4, 0.9), size * random.range(0.6, 1.2)];
            const centre: Vec3 = [
                Math.cos(angle) * reach,
                dims[1] * 0.5 + (reach < radius * 0.35 ? size * 0.5 : 0),
                Math.sin(angle) * reach,
            ];
            mesh.orientedBox(
                material,
                centre,
                dims,
                [random.range(-0.6, 0.6), random.range(0, Math.PI), random.range(-0.6, 0.6)],
                0.02,
            );
            if (random.chance(0.25))
                mesh.tube(
                    'metalRust',
                    centre,
                    [
                        centre[0] + random.range(-0.3, 0.3),
                        centre[1] + random.range(0.15, 0.4),
                        centre[2] + random.range(-0.3, 0.3),
                    ],
                    0.01,
                    4,
                );
        }
        // Dust and small scree about the heap's foot.
        for (let flake = random.integer(0, 6); flake > 0; flake--) {
            const angle = random.range(0, Math.PI * 2);
            const reach = radius * random.range(0.8, 1.15);
            mesh.orientedBox(
                material,
                [Math.cos(angle) * reach, 0.02, Math.sin(angle) * reach],
                [0.06, 0.03, 0.05],
                [random.range(-0.4, 0.4), random.range(0, 3), random.range(-0.4, 0.4)],
            );
        }
        context.withDetail(
            'rubbleGrit',
            () => {
                const { random: grit } = context;
                for (let flake = grit.integer(6, 12); flake > 0; flake--) {
                    const angle = grit.range(0, Math.PI * 2);
                    const reach = radius * grit.range(0.2, 1.3);
                    const small = grit.range(0.02, 0.05);
                    mesh.orientedBox(
                        material,
                        [Math.cos(angle) * reach, small * 0.4, Math.sin(angle) * reach],
                        [small * 1.5, small, small],
                        [grit.range(-0.5, 0.5), grit.range(0, 3), grit.range(-0.5, 0.5)],
                    );
                }
                mesh.ellipsoid(
                    'metalDark',
                    [radius * 0.3, 0.004, -radius * 0.2],
                    [radius * 0.5, 0.004, radius * 0.4],
                    [0, 1, 0],
                    0,
                    8,
                );
            },
            true,
        );
        context.addCircleCollider([0, 0], radius * 0.8);
    });

/**
 * A cable drum of wood and wound cable, `radius` to the rim: standing on its rim with its axle across, or
 * lying flat on a flange; a length of cable trailing off the one, now and then.
 */
export const addCableDrum = (context: ChunkContext, placement: PropPlacement, radius = 0.5): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const width = radius * random.range(0.8, 1.2);
        const wound = radius * random.range(0.55, 0.85);
        const flange = random.pick(['woodPanel', 'teak', 'woodPanel', 'metalPaint'] as const);
        const bare = random.chance(0.25);
        if (random.chance(0.6)) {
            for (const x of [-width / 2, width / 2 - 0.04])
                mesh.tube(flange, [x, radius, 0], [x + 0.04, radius, 0], radius, 12, true);
            mesh.tube(
                'cable',
                [-width / 2 + 0.04, radius, 0],
                [width / 2 - 0.04, radius, 0],
                bare ? wound * 0.45 : wound,
                12,
            );
            mesh.tube('metalDark', [-width / 2 - 0.05, radius, 0], [width / 2 + 0.05, radius, 0], 0.035, 5, true);
            // Steel hoops round the flanges' rims, and nuts on the axle.
            for (const x of [-width / 2 + 0.02, width / 2 - 0.02])
                mesh.torus('metalDark', [x, radius, 0], radius, 0.008, { axis: 'x' });
            for (const x of [-width / 2 - 0.06, width / 2 + 0.06]) mesh.sphere('metalRust', [x, radius, 0], 0.03, 5);
            if (random.chance(0.5)) {
                const [to, out] = [random.range(0, Math.PI * 2), random.range(0.6, 1.6)];
                mesh.tube(
                    'cable',
                    [0, 0.02, radius],
                    [Math.cos(to) * out, 0.02, radius + Math.sin(to) * out],
                    0.015,
                    4,
                );
            }
            context.addBoxCollider({ x0: -width / 2 - 0.05, z0: -radius, x1: width / 2 + 0.05, z1: radius });
        } else {
            mesh.cylinder(flange, [0, 0], radius, [0, 0.04], { segments: 12 });
            mesh.cylinder('cable', [0, 0], bare ? wound * 0.45 : wound, [0.04, width], { segments: 12 });
            mesh.cylinder(flange, [0, 0], radius, [width, width + 0.04], { segments: 12 });
            mesh.cylinder('metalDark', [0, 0], radius * 1.004, [0.012, 0.028], { segments: 12 });
            mesh.cylinder('metalDark', [0, 0], 0.04, [width + 0.04, width + 0.05], { segments: 6 });
            const inner = radius * 0.62;
            context.addSurface({ x0: -inner, z0: -inner, x1: inner, z1: inner }, width + 0.04, 'table');
            context.addCircleCollider([0, 0], radius);
        }
    });

/** Crates left one on another, each a little off the one below, a lid lifted on the top one now and then. */
export const addCrateStack = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const material = random.pick(['woodPanel', 'woodPanel', 'cardboard', 'metalPaint'] as const);
        const [width, depth, height] = [random.range(0.45, 0.8), random.range(0.35, 0.6), random.range(0.28, 0.5)];
        let y = 0;
        const count = random.integer(1, 4);
        for (let level = 0; level < count; level++) {
            const lid = level === count - 1 && random.chance(0.35);
            const slide = random.range(-0.07, 0.07);
            mesh.withFrame(
                {
                    position: [slide, random.range(-0.05, 0.05)],
                    turns: 0,
                    pose: { yaw: random.range(-0.3, 0.3) },
                },
                () => {
                    mesh.box(material, [-width / 2, 0, -depth / 2], [width / 2, height, depth / 2], ['bottom']);
                    mesh.box(
                        'metalDark',
                        [-width / 2 - 0.005, height * 0.4, -0.02],
                        [width / 2 + 0.005, height * 0.55, 0.02],
                    );
                    // Battens on the long faces, and a hand hole in each end.
                    for (const z of [-depth / 2 - 0.012, depth / 2])
                        for (const x of [-width / 2 + 0.03, width / 2 - 0.06])
                            mesh.box(material, [x, 0, z], [x + 0.03, height, z + 0.012], z < 0 ? ['s'] : ['n']);
                    for (const x of [-width / 2 - 0.004, width / 2])
                        mesh.box('metalDark', [x, height * 0.55, -0.07], [x + 0.004, height * 0.8, 0.07]);
                    if (lid)
                        mesh.orientedBox(
                            material,
                            [0.1, height + 0.05, -depth / 2 + 0.05],
                            [width, 0.03, depth],
                            [random.range(0.2, 0.5), 0, 0],
                        );
                    else if (level === count - 1) {
                        const inner = {
                            x0: -width / 2 + 0.04,
                            z0: -depth / 2 + 0.04,
                            x1: width / 2 - 0.04,
                            z1: depth / 2 - 0.04,
                        };
                        context.addSurface(inner, height, 'table');
                    }
                },
                y,
            );
            y += height;
        }
        const reach = Math.hypot(width, depth) / 2 + 0.06;
        context.addCircleCollider([0, 0], reach);
    });

/** Tufting buttons in rows over a mattress, a sewn border round its top and a label at one corner. */
const drawMattressDetail = (
    context: ChunkContext,
    ticking: MaterialKey,
    { width, length, thick }: { width: number; length: number; thick: number },
): void => {
    const { mesh } = context;
    mesh.box(
        'fabricDark',
        [-width / 2 + 0.05, thick - 0.001, -length / 2 + 0.05],
        [-width / 2 + 0.06, thick + 0.002, length / 2 - 0.05],
    );
    mesh.box(
        'fabricDark',
        [width / 2 - 0.06, thick - 0.001, -length / 2 + 0.05],
        [width / 2 - 0.05, thick + 0.002, length / 2 - 0.05],
    );
    mesh.box('linen', [width / 2 - 0.2, thick, length / 2 - 0.2], [width / 2 - 0.08, thick + 0.004, length / 2 - 0.1]);
    context.withDetail(
        'tufts',
        () => {
            for (let row = 1; row <= 5; row++)
                for (const x of [-width * 0.22, width * 0.22]) {
                    mesh.sphere(ticking, [x, thick, -length / 2 + (row / 6) * length], 0.012, 4);
                }
        },
        true,
    );
};

/** A bare mattress on the floor, stained, one more on it now and then, turned a little off the first. */
export const addMattress = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [length, width] = [random.range(1.6, 2.1), random.range(0.7, 1.1)];
        const ticking = random.pick(['fabric', 'fabric', 'fabricDark', 'linen'] as const);
        let y = 0.02;
        for (let layer = random.chance(0.3) ? 2 : 1; layer > 0; layer--) {
            const thick = random.range(0.14, 0.2);
            mesh.withFrame(
                { position: [random.range(-0.05, 0.05), 0], turns: 0, pose: { yaw: random.range(-0.25, 0.25) } },
                () => {
                    mesh.roundedBox(ticking, [-width / 2, 0, -length / 2], [width / 2, thick, length / 2], 0.04, 1);
                    if (layer === 1)
                        context.addSurface(
                            {
                                x0: -width / 2 + 0.08,
                                z0: -length / 2 + 0.1,
                                x1: width / 2 - 0.08,
                                z1: length / 2 - 0.1,
                            },
                            thick,
                            'bed',
                        );
                    if (layer === 1) drawMattressDetail(context, ticking, { width, length, thick });
                    if (random.chance(0.6))
                        mesh.box(
                            'fabricDark',
                            [random.range(-0.2, 0), thick, random.range(-0.5, 0.3)],
                            [random.range(0.1, 0.3), thick + 0.002, random.range(0.4, 0.6)],
                        );
                },
                y,
            );
            y += 0.17;
        }
        context.addBoxCollider({
            x0: -width / 2 - 0.2,
            z0: -length / 2 - 0.1,
            x1: width / 2 + 0.2,
            z1: length / 2 + 0.1,
        });
    });

/** A striped barrier board and its trestle legs, thrown down where they stood. */
export const addFallenBarrier = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const length = random.range(1.4, 2.4);
        const stripes = random.pick(['plasticRed', 'plasticRed', 'plasticYellow'] as const);
        const board = random.pick(['metalPaint', 'woodPanel'] as const);
        const deep = random.range(0.1, 0.16);
        mesh.box(board, [-length / 2, 0, -deep], [length / 2, 0.04, deep]);
        for (let stripe = -length / 2 + 0.1; stripe < length / 2 - 0.2; stripe += 0.4)
            mesh.box(stripes, [stripe, 0.04, -deep], [stripe + 0.2, 0.042, deep]);
        // Two legs, three, or one only: the other lost somewhere.
        const legs = random.weighted({ two: 4, three: 1, one: 1.2 });
        const posts =
            legs === 'one'
                ? [-length * 0.38]
                : legs === 'three'
                  ? [-length * 0.38, 0, length * 0.38]
                  : [-length * 0.38, length * 0.38];
        for (const x of posts) {
            const out = random.range(-0.4, 0.4);
            mesh.tube('metalDark', [x, 0.02, 0.3], [x + out, 0.02, 0.9], 0.02, 4);
            mesh.tube('metalDark', [x, 0.02, 0.3], [x - out * 0.5, 0.02, -0.4], 0.02, 4);
        }
        for (const x of [-length / 2, length / 2])
            mesh.box('metalDark', [x - 0.015, 0, -deep], [x + 0.015, 0.045, deep]);
        for (const x of posts) mesh.sphere('metalDark', [x, 0.045, 0.02], 0.014, 5);
        context.withDetail(
            'barrierReflectors',
            () => {
                for (const x of [-length * 0.3, length * 0.3])
                    mesh.cylinder('plasticYellow', [x, deep * 0.5], 0.03, [0.04, 0.046], { segments: 8 });
            },
            true,
        );
        // A warning lamp still on it, or its bracket only.
        if (random.chance(0.3))
            mesh.cylinder('metalPaint', [random.range(-0.3, 0.3), 0], 0.05, [0.04, 0.12], { segments: 6 });
        context.addBoxCollider({ x0: -length / 2, z0: -0.45, x1: length / 2, z1: 0.95 });
    });

/** Offcuts of pipe left in a stack, two or three along the floor with another across them, all different lengths. */
export const addPipeOffcuts = (
    context: ChunkContext,
    placement: PropPlacement,
    material: MaterialKey = 'metalRust',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const radius = random.range(0.04, 0.13);
        const below = random.integer(1, 4);
        let reach = 0.5;
        for (let pipe = 0; pipe < below; pipe++) {
            const length = random.range(0.7, 2);
            const z = (pipe - (below - 1) / 2) * radius * 2.05;
            const x = random.range(-0.2, 0.2);
            reach = Math.max(reach, Math.abs(x) + length / 2);
            // A flange left on one end of some.
            if (random.chance(0.25))
                mesh.tube(
                    'metalDark',
                    [x + length / 2 - 0.03, radius, z],
                    [x + length / 2, radius, z],
                    radius * 1.6,
                    8,
                    true,
                );
            mesh.tube(
                material,
                [x - length / 2, radius, z],
                [x + length / 2, radius, z + random.range(-0.02, 0.02)],
                radius,
                8,
                true,
            );
            // The dark bore at each cut end, and a weld bead round the pipe near one of them.
            for (const end of [-1, 1])
                mesh.tube(
                    'metalDark',
                    [x + (end * length) / 2, radius, z],
                    [x + (end * length) / 2 + end * 0.004, radius, z],
                    radius * 0.78,
                    8,
                    true,
                );
            mesh.tube(
                material,
                [x - length * 0.3, radius, z],
                [x - length * 0.3 + 0.025, radius, z],
                radius * 1.08,
                8,
                true,
            );
        }
        if (random.chance(0.7)) {
            const length = random.range(0.6, 1.6);
            const [a, b] = [random.range(-0.3, 0.3), random.range(-0.15, 0.15)];
            mesh.tube(material, [a + b, radius * 2.8, -length / 2], [a - b, radius * 2.8, length / 2], radius, 8, true);
        }
        context.addBoxCollider({ x0: -reach, z0: -radius * 3, x1: reach, z1: radius * 3 });
    });

/**
 * A slab of black stone laid down on its broad face instead of stood on end, broken in two across its
 * length, the halves a little apart and out of line.
 */
export const addFallenMonolith = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    material: MaterialKey = 'obsidian',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [width, thick] = [height * random.range(0.38, 0.5), height * random.range(0.09, 0.13)];
        const cut = random.range(0.3, 0.7) * height;
        // Now and then a third piece has come away from the far end.
        if (random.chance(0.3))
            mesh.withFrame(
                {
                    position: [random.range(-0.1, 0.1), height / 2 + 0.12],
                    turns: 0,
                    pose: { yaw: random.range(-0.5, 0.5) },
                },
                () => mesh.box(material, [-width / 2, 0, 0], [width / 2, thick * 0.8, height * 0.15]),
                0,
            );
        const gap = random.range(0.04, 0.2);
        mesh.box(material, [-width / 2, 0, -height / 2], [width / 2, thick, -height / 2 + cut]);
        mesh.withFrame(
            { position: [random.range(-0.05, 0.05), gap], turns: 0, pose: { yaw: random.range(-0.12, 0.12) } },
            () => mesh.box(material, [-width / 2, 0, -height / 2 + cut], [width / 2, thick, height / 2]),
            0,
        );
        context.withDetail(
            'fracture',
            () => {
                // Chips and grit shed from the break, scattered over the floor between the halves.
                for (let chip = context.random.integer(3, 6); chip > 0; chip--) {
                    const small = context.random.range(0.025, 0.07);
                    mesh.orientedBox(
                        material,
                        [
                            context.random.range(-width * 0.6, width * 0.6),
                            small * 0.4,
                            -height / 2 + cut + context.random.range(-0.2, gap + 0.2),
                        ],
                        [small * 1.5, small, small],
                        [context.random.range(-0.5, 0.5), context.random.range(0, 3), context.random.range(-0.5, 0.5)],
                        0.01,
                    );
                }
            },
            true,
        );
        context.addBoxCollider({ x0: -width / 2 - 0.1, z0: -height / 2, x1: width / 2 + 0.1, z1: height / 2 + gap });
    });
