import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { drawCapital } from '../../construction/elements/grandOrders';
import { addDome, addDomeRibs, openCeilingOverCircle } from '../../construction/elements/rotunda';
import {
    addArcade,
    addBarrelVault,
    addDropCeiling,
    addVaultCoffers,
    addVaultLunettes,
    addVaultPictures,
    addVaultRib,
    type VaultSurface,
} from '../../construction/elements/vaults';
import type { MeshBatcher } from '../../construction/MeshBatcher';
import {
    addAltarpiece,
    addCanopy,
    addConfessional,
    addGreatCandlestick,
    addHighAltar,
    addSaintPlinth,
    addSanctuaryLamp,
    altarpieceSize,
    confessionalSize,
    drawGilded,
} from '../../construction/props/basilicaProps';
import { edgeOpeningTop } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { ceilingPictureCells } from '../../materials/wallSheets';
import { rectAround } from '../../shared/rect';
import type { QuarterTurns, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import { wingRandom } from '../moods';
import type { ScanId } from '../scans';
import type { Archetype } from './archetype';
import { buildInsetWall, doorwayOf, type InsetHall, insetFaceOffset } from './grandKit';
import {
    type AxisFrame,
    axisFrame,
    claimAcrossWays,
    claimNearMiddle,
    forwardOf,
    preferredAxis,
    twinsIn,
} from './recipes';

const sunlit = 0xffe2ae;
/** What the piers, the arcades and the cornices are cut from, against walls of gold. */
const stone: MaterialKey = 'basilicaMarble';

/** Warm light with no lamp to it, at `points`: what the gold and the marble hand on of the day. */
const goldenFill = (context: ChunkContext, points: readonly Vec3[], candela: number): void => {
    for (const point of points) context.addLight(point, { color: sunlit, candela, fill: true, behavior: steadyLight });
};

/** Who stands about a basilica in gold: gods and queens, mostly, whom somebody has taken for saints. */
const robedFigures = ['minerva', 'zenobia'] as const satisfies readonly ScanId[];
const gildedFigures: readonly ScanId[] = [...robedFigures, 'apolloBelvedere', 'youth'];

/** A roundel of the lower wall's marble let into the floor at `center`, ringed in gold. */
const layRoundel = (context: ChunkContext, center: Vec2, radius: number): void => {
    const { mesh } = context;
    mesh.disc(context.info.zone.materials.wallLower, center, [0, radius], 0.01);
    mesh.disc('basilicaGold', center, [radius, radius + 0.07], 0.012);
    mesh.disc('basilicaGold', center, [radius * 0.55, radius * 0.55 + 0.04], 0.014);
};

/**
 * Gilds the arches of a wall in the current frame, whose x runs along it and z out of its face: a double ring round each of
 * `middles`, `radius` wide and springing at `spring`, and between two of them a gilt boss in a ring.
 */
const gildArches = (
    { mesh }: ChunkContext,
    { middles, radius, spring }: { middles: readonly number[]; radius: number; spring: number },
): void => {
    for (const [index, x] of middles.entries()) {
        for (const [out, tube] of [
            [0.1, 0.09],
            [0.34, 0.05],
        ])
            mesh.torus('basilicaGold', [x, spring, 0.02], radius + out, tube, { axis: 'z', arc: Math.PI });
        if (index === 0) continue;

        const between = (x + middles[index - 1]) / 2;
        const height = spring + radius * 0.8;
        mesh.torus('basilicaGold', [between, height, 0.24], 0.42, 0.07, { axis: 'z' });
        mesh.ellipsoid('basilicaLeaf', [between, height, 0.2], [0.4, 0.4, 0.09], [0, 1, 0], 0, 14);
    }
};

/** One of the frescoes, `half` its width either side of `x` and between `heights`, on a wall whose face is at z 0, in a gilt frame. */
const drawFresco = (
    mesh: MeshBatcher,
    picture: number,
    { x = 0, half, heights: [low, high] }: { x?: number; half: number; heights: Vec2 },
): void => {
    const { u, v } = ceilingPictureCells[picture % ceilingPictureCells.length];
    const border = 0.06 + half * 0.07;
    mesh.quad(
        'ceilingPictures',
        [
            [x - half, low, 0.02],
            [x + half, low, 0.02],
            [x + half, high, 0.02],
            [x - half, high, 0.02],
        ],
        [0, 0, 1],
        [
            [u[0], v[0]],
            [u[1], v[0]],
            [u[1], v[1]],
            [u[0], v[1]],
        ],
    );
    for (const y of [low - border, high])
        mesh.box('basilicaGold', [x - half - border, y, 0], [x + half + border, y + border, 0.09], ['n']);
    for (const side of [x - half - border, x + half])
        mesh.box('basilicaGold', [side, low, 0], [side + border, high, 0.09], ['n']);
};

/** Frescoes on the edge wall at `side`, one over each of `alongs`, wherever the wall is there to take it. */
const frescoWall = (
    context: ChunkContext,
    side: Side,
    alongs: readonly number[],
    { half, heights }: { half: number; heights: Vec2 },
): void => {
    const first = wingRandom(context.info, 'ceiling pictures').integer(0, 3) + sides.indexOf(side);
    if (context.info.edges[side].shape.kind === 'open') return;

    const [nx, , nz] = wallFaceNormal(side);
    for (const [index, along] of alongs.entries()) {
        if (edgeOpeningBlocks(context, side, [along - half - 0.3, along + half + 0.3], heights[0] - 0.4)) continue;
        if (!context.mountOnWall(side, [along - half - 0.2, along + half + 0.2], [heights[0] - 0.2, heights[1] + 0.2]))
            continue;

        const [x, , z] = wallFacePoint(side, along, 0, 0);
        context.mesh.withFrame({ position: [x, z], turns: 0, pose: { yaw: Math.atan2(nx, nz) } }, () =>
            drawFresco(context.mesh, first + index, { half, heights }),
        );
    }
};

/** Whether the way through the wall at `side` stands higher than `height` anywhere over `along`. */
const edgeOpeningBlocks = (context: ChunkContext, side: Side, along: Vec2, height: number): boolean => {
    const span = openSpanOf(context.info.edges[side].shape);
    return !!span && along[1] > span[0] && along[0] < span[1] && edgeOpeningTop(context, side) > height;
};

/** A slab of `stone` in a gilt frame on a face at z 0 of the current frame, `half` its width either side of the middle. */
const drawSlab = (mesh: MeshBatcher, stone: MaterialKey, half: number, [low, high]: Vec2): void => {
    mesh.box(stone, [-half, low, 0], [half, high, 0.03], ['n']);
    for (const y of [low - 0.08, high])
        mesh.box('basilicaGold', [-half - 0.08, y, 0], [half + 0.08, y + 0.08, 0.06], ['n']);
    for (const x of [-half - 0.08, half]) mesh.box('basilicaGold', [x, low, 0], [x + 0.08, high, 0.06], ['n']);
};

/** The great nave: how wide its aisles are and how thick its piers, how high its arches spring and end, and its vault springs. */
const greatNave = { aisle: 3.3, pier: 1.5, thick: 1, spring: 7.1, arcade: 10.6, vault: 12 } as const;

/** A flat pilaster up the face of a pier of the nave, at `along` on the side `sign` of the middle, and `figure` in gold before it. */
const facePier = (context: ChunkContext, frame: AxisFrame, along: number, sign: 1 | -1, figure: ScanId): void => {
    const { mesh, size } = context;
    const { aisle, thick, arcade } = greatNave;
    const across = sign === 1 ? aisle + thick / 2 : size - aisle - thick / 2;
    const { wallLower } = context.info.zone.materials;
    context.withFrame({ position: frame.point(along, across), turns: frame.facingAcross(sign), decay: 'whole' }, () => {
        // Its foot stands far enough out to be a plinth, with somebody in gold on it.
        const out = 1.12;
        mesh.box(stone, [-0.68, 0, 0], [0.68, 0.2, out + 0.06], ['n']);
        mesh.box(wallLower, [-0.6, 0.2, 0], [0.6, 1.4, out], ['n']);
        mesh.box(stone, [-0.66, 1.4, 0], [0.66, 1.52, out + 0.05], ['n']);
        mesh.box('basilicaGold', [-0.69, 1.52, 0], [0.69, 1.58, out + 0.08], ['n']);
        mesh.withFrame({ position: [0, out], turns: 0 }, () => drawSlab(mesh, 'basilicaLeaf', 0.4, [0.42, 1.18]));
        mesh.withFrame({ position: [0, 0.62], turns: 0 }, () => drawGilded(mesh, figure, 2.8), 1.58);
        context.addBoxCollider({ x0: -0.68, z0: 0, x1: 0.68, z1: out + 0.06 }, { top: 1.6 });
        mesh.box(stone, [-0.5, 1.58, 0], [0.5, arcade - 1.1, 0.18], ['n']);
        mesh.box(wallLower, [-0.32, 2, 0], [0.32, arcade - 1.5, 0.19], ['n']);
        for (const x of [-0.34, 0.32]) mesh.box('basilicaGold', [x, 2, 0], [x + 0.02, arcade - 1.5, 0.2], ['n']);
        drawCapital(mesh, 0, [arcade - 1.1, arcade], 1.8);
    });
};

/** The wall over an arcade of the nave up to its vault: a gilt frieze between two mouldings, under a cornice. */
const crownArcade = (context: ChunkContext, frame: AxisFrame, sign: 1 | -1): void => {
    const { mesh, size, ceilingHeight } = context;
    const { aisle, thick, arcade, vault } = greatNave;
    const line = sign === 1 ? aisle : size - aisle;
    const face = line + (sign * thick) / 2;
    const band = (material: MaterialKey, [low, high]: Vec2, out: number) => {
        const { x0, z0, x1, z1 } = frame.rect(
            [0, size],
            [Math.min(face, face + sign * out), Math.max(face, face + sign * out)],
        );
        mesh.box(material, [x0, low, z0], [x1, high, z1]);
    };
    const wall = frame.rect([0, size], [line - thick / 2, line + thick / 2]);
    mesh.box(stone, [wall.x0, arcade, wall.z0], [wall.x1, ceilingHeight, wall.z1]);
    band(stone, [arcade, arcade + 0.35], 0.28);
    band('basilicaLeaf', [arcade + 0.35, vault - 0.5], 0.2);
    band('basilicaGold', [arcade + 0.35, arcade + 0.41], 0.31);
    band(stone, [vault - 0.5, vault - 0.26], 0.42);
    band(stone, [vault - 0.26, vault - 0.06], 0.6);
    band('basilicaGold', [vault - 0.06, vault], 0.62);
};

/**
 * The nave of a basilica: a hall like a street between two arcades of round arches, too tall for any service that was ever
 * held in it, its barrel vault coffered in gold and the sun coming in at one side of it. There is nothing in it at all.
 */
const basilicaNave: Archetype = {
    zone: 'cathedral',
    label: 'Great nave',
    weight: 2.4,
    takesStairs: false,
    worksWalls: true,
    build: (context) => {
        const { size } = context;
        const frame = axisFrame(preferredAxis(context));
        const { aisle, pier, thick, spring, arcade, vault } = greatNave;
        const radius = size / 2 - aisle - thick / 2;
        context.raiseCeiling(vault + radius + 0.2);
        const { wallLower, ceiling } = context.info.zone.materials;
        const bays = 3;
        const figures = wingRandom(context.info, 'saints').shuffle([...gildedFigures]);
        for (const sign of [1, -1] as const) {
            const line = sign === 1 ? aisle : size - aisle;
            context.placement.reserve(frame.rect([0, size], [line - thick / 2 - 0.2, line + thick / 2 + 0.35]));
            for (let bay = 0; bay < bays; bay++) {
                const [x, z] = frame.point(((bay + 0.5) * size) / bays, line);
                addSanctuaryLamp(context, [x, spring + (size / bays - pier) / 2, z], 4.4);
            }
            addArcade(context, frame.point(0, line), frame.point(size, line), {
                bays,
                springHeight: spring,
                top: arcade,
                thickness: thick,
                pierWidth: pier,
                material: stone,
                segments: 20,
            });
            addDropCeiling(
                context,
                frame.rect([0, size], sign === 1 ? [0, aisle] : [size - aisle, size]),
                arcade + 0.1,
                ceiling,
            );
            crownArcade(context, frame, sign);
            context.mesh.withFrame(
                { position: frame.point(size / 2, line + (sign * thick) / 2), turns: frame.facingAcross(sign) },
                () =>
                    gildArches(context, {
                        middles: [-size / bays, 0, size / bays],
                        radius: (size / bays - pier) / 2,
                        spring,
                    }),
            );
            for (let index = 1; index < bays; index++) {
                const along = (index * size) / bays;
                facePier(context, frame, along, sign, figures[(index + (sign === 1 ? 0 : 2)) % figures.length]);
                for (const way of [1, -1] as const)
                    context.mesh.withFrame(
                        { position: frame.point(along + (way * pier) / 2, line), turns: frame.facingAlong(way) },
                        () => drawSlab(context.mesh, wallLower, thick * 0.28, [0.5, spring - 0.6]),
                    );
            }
        }
        for (const side of [frame.startSide, frame.endSide])
            frescoWall(context, side, [size / 2], { half: 2.5, heights: [6.4, 11.2] });
        for (const side of frame.acrossSides)
            frescoWall(context, side, [2.7, 8, 13.3], { half: 1.55, heights: [2.4, 5.5] });
        const surface: VaultSurface = { springHeight: vault, radius, centre: size / 2 };
        addBarrelVault(context, frame.rect([0, size], [size / 2 - radius, size / 2 + radius]), frame.axis, {
            springHeight: vault,
            material: 'basilicaLeaf',
        });
        const middles = Array.from({ length: bays }, (_, bay) => ((bay + 0.5) * size) / bays);
        addVaultLunettes(context, frame.axis, surface, {
            centres: middles,
            halfWidth: 1.5,
            material: 'backlitPanesWarm',
            angles: [0.12, 0.72],
        });
        for (let bay = 0; bay <= bays; bay++)
            addVaultRib(context, frame.axis, {
                ...surface,
                along: (bay * size) / bays,
                width: 0.9,
                drop: 0.22,
                material: stone,
            });
        context.withDetail('coffers', () =>
            addVaultCoffers(context, frame.axis, surface, {
                along: [0, size],
                material: 'basilicaGold',
                skylights: [],
                spacing: size / bays / 5,
                lines: 9,
            }),
        );
        for (const along of middles) {
            layRoundel(context, frame.point(along, size / 2), 1.5);
            context.addBeam(
                frame.rect([along - 0.9, along + 0.9], [size / 2 - 1.6, size / 2 + 0.6]),
                vault + 2,
                'sunShaft',
            );
        }
        goldenFill(
            context,
            middles.flatMap((along): Vec3[] =>
                [8.4, vault + 0.6].map((height) => {
                    const [x, z] = frame.point(along, size / 2);
                    return [x, height, z];
                }),
            ),
            11,
        );
        goldenFill(
            context,
            [aisle / 2, size - aisle / 2].flatMap((across) =>
                [size / 4, (size * 3) / 4].map((along): Vec3 => {
                    const [x, z] = frame.point(along, across);
                    return [x, 8.4, z];
                }),
            ),
            6,
        );
    },
};

/** The domed crossing's measures: the line of its four arches, where they spring and end, the drum's top and the dome's rise. */
const crossing = { inset: 2.6, pier: 2.2, spring: 7.2, arches: 13, drum: 16.4, radius: 5.1, rise: 5.4 } as const;

/** Somebody in gold on a bracket up the face of the crossing's pier at `pier` that looks along x to the middle. */
const standOnBracket = (context: ChunkContext, [x, z]: Vec2, figures: readonly ScanId[]): void => {
    const { mesh, size } = context;
    const inward = x < size / 2 ? 1 : -1;
    const which = (x < size / 2 ? 0 : 1) + (z < size / 2 ? 0 : 2);
    const at: Vec2 = [x + inward * (crossing.pier / 2 + 0.4), z];
    mesh.withFrame({ position: at, turns: inward === 1 ? 1 : 3 }, () => {
        mesh.lathe(
            'basilicaGold',
            [0, 2.35, 0],
            [
                [0, 0],
                [0.08, 0.02],
                [0.16, 0.2],
                [0.34, 0.42],
                [0.44, 0.5],
                [0.44, 0.6],
                [0, 0.6],
            ],
            14,
        );
        mesh.box('basilicaGold', [-0.42, 2.7, -0.4], [0.42, 2.95, 0]);
        mesh.withFrame(
            { position: [0, 0], turns: 0 },
            () => drawGilded(mesh, figures[which % figures.length], 2.5, true),
            2.95,
        );
    });
};

/** The windows of the drum, all the way round it between flat gilt piers, and the light each lets in. */
const glazeDrum = (context: ChunkContext): void => {
    const { mesh, size } = context;
    const middle = size / 2;
    const { arches, drum, radius } = crossing;
    const windows = 12;
    for (let window = 0; window < windows; window++) {
        const angle = ((window + 0.5) / windows) * Math.PI * 2;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const out = radius * Math.cos(Math.PI / windows) - 0.12;
        const at = (across: number, height: number): Vec3 => [
            middle + cos * out - sin * across,
            height,
            middle + sin * out + cos * across,
        ];
        const [half, low, high] = [0.72, arches + 0.75, drum - 0.55];
        mesh.quad(
            'backlitPanesWarm',
            [at(-half, low), at(half, low), at(half, high), at(-half, high)],
            [-cos, 0, -sin],
            [
                [0, 0],
                [1, 0],
                [1, 1.6],
                [0, 1.6],
            ],
        );
        const pier = ((window + 1) / windows) * Math.PI * 2;
        const [px, pz] = [middle + Math.cos(pier) * (radius - 0.06), middle + Math.sin(pier) * (radius - 0.06)];
        mesh.cylinder('basilicaGold', [px, pz], 0.16, [arches + 0.4, drum - 0.2], { segments: 8 });
    }
    for (const [height, reach] of [
        [arches + 0.2, 0.24],
        [drum, 0.2],
    ])
        mesh.torus('basilicaGold', [middle, height, middle], radius - 0.08, reach, { axis: 'y' });
};

/**
 * The crossing of a basilica: four great arches on four piers, and over them a drum of windows and a dome painted with
 * hundreds of people looking in. A canopy stands under it on columns of twisted bronze, and under the canopy, nothing.
 */
const domedCrossing: Archetype = {
    zone: 'cathedral',
    label: 'Domed crossing',
    weight: 1.6,
    takesStairs: false,
    worksWalls: true,
    build: (context) => {
        const { size, mesh } = context;
        const middle = size / 2;
        const centre: Vec2 = [middle, middle];
        const { inset, pier, spring, arches, drum, radius, rise } = crossing;
        const { wallLower } = context.info.zone.materials;
        const figures = wingRandom(context.info, 'saints').shuffle([...gildedFigures]);
        context.raiseCeiling(arches);
        const [near, far] = [inset, size - inset];
        const lines: [Vec2, Vec2][] = [
            [
                [near - pier / 2, near],
                [far + pier / 2, near],
            ],
            [
                [near - pier / 2, far],
                [far + pier / 2, far],
            ],
            [
                [near, near - pier / 2],
                [near, far + pier / 2],
            ],
            [
                [far, near - pier / 2],
                [far, far + pier / 2],
            ],
        ];
        for (const [from, to] of lines)
            addArcade(context, from, to, {
                bays: 1,
                springHeight: spring,
                top: arches,
                thickness: 1.2,
                pierWidth: pier * 2,
                material: stone,
                segments: 24,
            });
        for (const x of [near, far])
            for (const z of [near, far]) {
                context.placement.reserve(rectAround([x, z], pier / 2 + 0.3));
                for (const turns of [0, 1, 2, 3] as const) {
                    const [dx, dz] = forwardOf(turns);
                    mesh.withFrame({ position: [x + (dx * pier) / 2, z + (dz * pier) / 2], turns }, () =>
                        drawSlab(mesh, wallLower, pier * 0.27, [2.1, spring - 0.8]),
                    );
                }
                mesh.box(
                    wallLower,
                    [x - pier / 2 - 0.06, 0, z - pier / 2 - 0.06],
                    [x + pier / 2 + 0.06, 1.5, z + pier / 2 + 0.06],
                    ['bottom'],
                );
                mesh.box(
                    'basilicaGold',
                    [x - pier / 2 - 0.1, 1.5, z - pier / 2 - 0.1],
                    [x + pier / 2 + 0.1, 1.58, z + pier / 2 + 0.1],
                );
                standOnBracket(context, [x, z], figures);
                mesh.box(
                    'basilicaGold',
                    [x - pier / 2 - 0.08, spring - 0.3, z - pier / 2 - 0.08],
                    [x + pier / 2 + 0.08, spring, z + pier / 2 + 0.08],
                );
            }
        const faces: { position: Vec2; turns: QuarterTurns }[] = [
            { position: [middle, near + 0.6], turns: 0 },
            { position: [far - 0.6, middle], turns: 3 },
            { position: [middle, far - 0.6], turns: 2 },
            { position: [near + 0.6, middle], turns: 1 },
        ];
        for (const face of faces)
            mesh.withFrame(face, () => gildArches(context, { middles: [0], radius: (far - near - pier) / 2, spring }));
        for (const side of sides) frescoWall(context, side, [middle], { half: 2.2, heights: [6.2, 10.4] });
        openCeilingOverCircle(context, radius, arches, 'basilicaLeaf');
        mesh.ring('basilicaLeaf', centre, radius, [arches, drum + 0.05], 'inward');
        glazeDrum(context);
        addDome(context, centre, radius, [drum, rise], { rings: 12, material: 'paintedDome', isPicture: true });
        context.withDetail('domeRibs', () =>
            addDomeRibs(context, centre, radius, [drum, rise], {
                oculus: 0.9,
                meridians: 12,
                hoops: 0,
                material: 'basilicaGold',
            }),
        );
        layRoundel(context, centre, 3.4);
        if (claimAcrossWays(context, rectAround(centre, 2.1)))
            addCanopy(context, { position: centre, turns: 0 }, 1.6, 8.6);
        context.addSight(centre, 2, 'wondrous');
        goldenFill(
            context,
            [
                [middle, drum + 1.6, middle],
                [middle, drum - 2, middle],
                [middle, 11, middle],
                [middle - 6.4, 9, middle],
                [middle + 6.4, 9, middle],
            ],
            14,
        );
    },
};

/** The painted gallery: a passage under one long vault. */
const gallery: InsetHall = { inset: 3, springing: 4.6 };
const galleryBays = 6;

/** Frescoes in gilt frames along both walls of the gallery, one to a bay, but where the doorway through the wall is. */
const paintWalls = (context: ChunkContext, frame: AxisFrame, doorways: readonly Vec2[]): void => {
    const { size, mesh } = context;
    const shown = wingRandom(context.info, 'ceiling pictures');
    const first = shown.integer(0, 3);
    for (const [index, sign] of ([1, -1] as const).entries()) {
        const across = index === 0 ? gallery.inset + insetFaceOffset : size - gallery.inset - insetFaceOffset;
        for (let bay = 0; bay < galleryBays; bay++) {
            const along = ((bay + 0.5) * size) / galleryBays;
            const [half, low, high] = [1.02, 1.75, 3.85];
            if (along + half > doorways[index][0] - 0.2 && along - half < doorways[index][1] + 0.2) continue;

            mesh.withFrame({ position: frame.point(along, across), turns: frame.facingAcross(sign) }, () =>
                drawFresco(mesh, first + bay + index * 2, { half, heights: [low, high] }),
            );
        }
    }
};

/** Golden heads on slender pillars between one fresco and the next. */
const standHeads = (context: ChunkContext, frame: AxisFrame, doorways: readonly Vec2[]): void => {
    const { size, mesh } = context;
    const heads = ['plato', 'aphrodite', 'socratesSeneca', 'thucydidesHerodotus'] as const satisfies readonly ScanId[];
    const { wallLower } = context.info.zone.materials;
    for (const [index, sign] of ([1, -1] as const).entries())
        for (let joint = 1; joint < galleryBays; joint++) {
            const along = (joint * size) / galleryBays;
            const across =
                index === 0 ? gallery.inset + insetFaceOffset + 0.26 : size - gallery.inset - insetFaceOffset - 0.26;
            if (along + 0.4 > doorways[index][0] && along - 0.4 < doorways[index][1]) continue;
            context.withFrame(
                { position: frame.point(along, across), turns: frame.facingAcross(sign), decay: 'whole' },
                () => {
                    mesh.box(stone, [-0.24, 0, -0.24], [0.24, 0.12, 0.24]);
                    mesh.box(wallLower, [-0.17, 0.12, -0.17], [0.17, 1.2, 0.17]);
                    for (const [low, half] of [
                        [0.12, 0.2],
                        [1.12, 0.2],
                        [1.2, 0.25],
                    ])
                        mesh.box('basilicaGold', [-half, low, -half], [half, low + 0.07, half]);
                    mesh.withFrame(
                        { position: [0, 0], turns: 0 },
                        () => drawGilded(mesh, heads[(joint + index * 2) % heads.length], 0.6, true),
                        1.27,
                    );
                    context.addBoxCollider({ x0: -0.25, z0: -0.25, x1: 0.25, z1: 0.25 }, { top: 1.9 });
                },
            );
        }
};

/**
 * A gallery under a painted vault: a long low passage with every hand's breadth of it a picture in a gold frame, clouds and
 * robes and lifted arms from the walls to the crown. Nobody in any of them has a face, and in one picture in four they have left.
 */
const frescoGallery: Archetype = {
    zone: 'cathedral',
    label: 'Fresco gallery',
    weight: 2,
    takesStairs: false,
    worksWalls: true,
    build: (context) => {
        const { size } = context;
        const frame = axisFrame(preferredAxis(context));
        const { inset, springing } = gallery;
        const radius = size / 2 - inset;
        context.raiseCeiling(springing + radius + 0.15);
        const { wallLower, wallUpper } = context.info.zone.materials;
        const doorways = ([0, 1] as const).map((index) => {
            const doorway = doorwayOf(context, frame, index);
            buildInsetWall(context, frame, gallery, index, {
                doorway,
                doorHeight: 3.4,
                finish: { lower: wallLower, upper: wallUpper, wainscotHeight: 1.4 },
            });
            return doorway;
        });
        paintWalls(context, frame, doorways);
        standHeads(context, frame, doorways);
        const surface: VaultSurface = { springHeight: springing, radius, centre: size / 2 };
        addBarrelVault(context, frame.rect([0, size], [inset, size - inset]), frame.axis, {
            springHeight: springing,
            material: 'basilicaLeaf',
        });
        const first = wingRandom(context.info, 'ceiling pictures').integer(0, 3);
        const isWindow = (bay: number) => bay % 3 === 1;
        addVaultPictures(context, frame.axis, surface, {
            along: [0, size],
            bays: galleryBays,
            material: 'ceilingPictures',
            gilt: 'basilicaGold',
            picture: (bay, row) =>
                row !== 1 && isWindow(bay)
                    ? undefined
                    : ceilingPictureCells[(first + bay * 3 + row) % ceilingPictureCells.length],
        });
        const windows = Array.from({ length: galleryBays }, (_, bay) => bay).filter(isWindow);
        const middles = windows.map((bay) => ((bay + 0.5) * size) / galleryBays);
        addVaultLunettes(context, frame.axis, surface, {
            centres: middles,
            halfWidth: 1,
            material: 'backlitPanesWarm',
            angles: [0.42, 1.08],
        });
        for (let bay = 0; bay < galleryBays; bay += 2)
            layRoundel(context, frame.point(((bay + 1) * size) / galleryBays, size / 2), 0.95);
        for (const along of middles) {
            const [x, z] = frame.point(along, size / 2);
            context.addBeam(
                frame.rect([along - 0.7, along + 0.7], [size / 2 + 0.6, size / 2 + 2]),
                springing + 3,
                'sunShaft',
            );
            goldenFill(context, [[x, 7.4, z]], 13);
        }
        goldenFill(
            context,
            [0.06, 0.5, 0.94].map((share): Vec3 => {
                const [x, z] = frame.point(size * share, size / 2);
                return [x, 6.6, z];
            }),
            7,
        );
    },
};

/** How tall the saints are, and how high they stand. */
const saints = { height: 3.1, plinth: 1.35 } as const;

/**
 * A hall of saints: plinths in two ranks down a hall far too tall for them, and on each somebody robed, in gold, twice life
 * size. One plinth is empty, with the light on it. All the others have turned to look at it.
 */
const hallOfSaints: Archetype = {
    zone: 'cathedral',
    label: 'Hall of saints',
    weight: 1.8,
    holdsOddities: false,
    build: (context) => {
        context.standAlone();
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const { height, plinth } = saints;
        const spots = [3, 8, 13]
            .flatMap((along) => [3.5, size - 3.5].map((across) => frame.point(along, across)))
            .filter((spot) => context.placement.claim(rectAround(spot, 0.95), { ignoreCorners: true }));
        if (spots.length < 2) return;

        const empty = spots[random.integer(0, spots.length - 1)];
        const { wallLower } = context.info.zone.materials;
        for (const [index, spot] of spots.entries()) {
            addSaintPlinth(context, { position: spot, turns: 0 }, plinth, wallLower);
            if (spot === empty) continue;

            const yaw = Math.atan2(empty[0] - spot[0], empty[1] - spot[1]);
            context.mesh.withFrame(
                { position: spot, turns: 0, pose: { yaw } },
                () => drawGilded(context.mesh, robedFigures[index % robedFigures.length], height),
                plinth,
            );
        }
        for (const along of [5.5, 10.5]) {
            const [lampX, lampZ] = frame.point(along, size / 2);
            addSanctuaryLamp(context, [lampX, context.ceilingHeight, lampZ], 5.2);
        }
        const [x, z] = empty;
        context.addBeam(rectAround([x, z], 0.7), context.ceilingHeight - 6, 'spireShaft');
        context.addLight([x, plinth + 2.6, z], { color: 0xffe9bc, candela: 26, behavior: steadyLight });
        context.addSight(empty, 0.9, 'wondrous');
        goldenFill(
            context,
            [4, 12].map((along): Vec3 => {
                const [fx, fz] = frame.point(along, size / 2);
                return [fx, 11, fz];
            }),
            13,
        );
    },
};

/**
 * Confessionals in two ranks facing each other across a bare floor, every curtain drawn. Under one of them there is a light,
 * and a small red lamp burns over it.
 */
const confessionals: Archetype = {
    zone: 'cathedral',
    label: 'Confessionals',
    weight: 1.5,
    build: (context) => {
        context.standAlone();
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const { width, depth } = confessionalSize;
        const booths = [2.3, 5.15, 8, 10.85, 13.7].flatMap((along) =>
            ([1, -1] as const).flatMap((sign) => {
                const across = sign === 1 ? 3.1 : size - 3.1;
                const footprint = frame.rect(
                    [along - width / 2 - 0.1, along + width / 2 + 0.1],
                    [across - depth / 2 - 0.25, across + depth / 2 + 0.25],
                );
                return context.placement.claim(footprint, { borderMargin: 0.4, ignoreCorners: true })
                    ? [{ position: frame.point(along, across), turns: frame.facingAcross(sign) }]
                    : [];
            }),
        );
        const occupied = random.integer(0, Math.max(0, booths.length - 1));
        const alike = twinsIn(context);
        for (const [index, placement] of booths.entries())
            alike(() => addConfessional(context, { ...placement, decay: 'whole' }, index === occupied));
        const middle = claimNearMiddle(context, 0.4);
        if (middle) layRoundel(context, [size / 2, size / 2], 1.7);
        goldenFill(
            context,
            [4, 12].map((along): Vec3 => {
                const [x, z] = frame.point(along, size / 2);
                return [x, 11, z];
            }),
            13,
        );
    },
};

/**
 * The end of a basilica: an altarpiece of gold as tall as a house, a burst of rays at the head of it and daylight in the middle
 * of them, an altar before it with its candles lit, and nobody to have lit them. It can be walked round, and has a back.
 */
const goldenAltar: Archetype = {
    zone: 'cathedral',
    label: 'Golden altar',
    weight: 1.8,
    holdsOddities: false,
    build: (context) => {
        context.standAlone();
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        // It backs onto a wall with no way through it where there is one.
        const isShut = (side: Side) => context.info.edges[side].shape.kind === 'wall';
        const toward =
            isShut(frame.endSide) === isShut(frame.startSide)
                ? random.pick([1, -1] as const)
                : isShut(frame.endSide)
                  ? 1
                  : -1;
        const from = (out: number) => (toward === 1 ? size - out : out);
        const turns = frame.facingAlong(-toward as 1 | -1);
        const { half, back, front } = altarpieceSize;
        const spot = 2.75;
        const reach = (outs: Vec2): Vec2 => [
            Math.min(from(outs[0]), from(outs[1])),
            Math.max(from(outs[0]), from(outs[1])),
        ];
        const footprint = frame.rect(reach([spot - back, spot + front]), [middle - half, middle + half]);
        if (
            !claimAcrossWays(context, footprint, {
                round: 0.9,
                borderMargin: 0.4,
                ignoreCorners: true,
                ignoreDoorways: true,
                ignoreOpenEdges: true,
            })
        )
            return;

        const figures = wingRandom(context.info, 'saints').shuffle([...robedFigures]);
        addAltarpiece(context, { position: frame.point(from(spot), middle), turns, decay: 'whole' }, [
            figures[0],
            figures[1],
        ]);
        const altar = 5.5;
        if (
            claimAcrossWays(context, frame.rect(reach([altar - 0.8, altar + 0.9]), [middle - 1.7, middle + 1.7]), {
                round: 0.8,
            })
        )
            addHighAltar(context, { position: frame.point(from(altar), middle), turns, decay: 'whole' }, 2.7);
        for (const [out, across] of [
            [6.4, 2.9],
            [8.2, 3.3],
            [10, 3.7],
        ])
            for (const side of [-1, 1]) {
                const at = frame.point(from(out), middle + side * across);
                if (context.placement.claim(rectAround(at, 0.35)))
                    addGreatCandlestick(context, { position: at, turns }, 2);
            }
        for (const [out, across, bottom] of [
            [6.2, 0, 5.4],
            [8.4, -2.2, 4.6],
            [8.4, 2.2, 4.6],
        ]) {
            const [x, z] = frame.point(from(out), middle + across);
            addSanctuaryLamp(context, [x, context.ceilingHeight, z], bottom);
        }
        layRoundel(context, frame.point(from(9.4), middle), 1.9);
        for (const side of [-1, 1]) {
            const [x, z] = frame.point(from(8.2), middle + side * 3.3);
            context.addLight([x, 2.9, z], { color: 0xffc070, candela: 7, behavior: { kind: 'fire' } });
        }
        context.addSight(frame.point(from(spot), middle), 3, 'wondrous');
        goldenFill(
            context,
            [6, 11].map((out): Vec3 => {
                const [x, z] = frame.point(from(out), middle);
                return [x, 9.5, z];
            }),
            8,
        );
    },
};

export const basilicaArchetypes = {
    basilicaNave,
    domedCrossing,
    frescoGallery,
    hallOfSaints,
    confessionals,
    goldenAltar,
} satisfies Record<string, Archetype>;
