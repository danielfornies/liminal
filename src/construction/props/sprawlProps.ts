import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom } from '../../shared/random';
import type { Axis, PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { alongToFaceX, drawInWallFrame } from '../elements/facadeSite';
import { thinRing } from '../elements/fixings';
import { addBulb, addGlow, behaviorOf, type FixtureState } from '../elements/lighting';
import { drawSlabFront } from '../elements/slabFacades';
import type { BoxFace, SlotInput } from '../MeshBatcher';
import type { Quad } from '../quads';
import { neonColors } from './cityProps';
import { addWires } from './outdoorProps';

/**
 * A vertical surface to hang things on: the inner face of the edge wall at `side`, or a face parallel to it
 * standing `depth` metres into the room, such as the front of a block built inside the chunk.
 */
export type Face = { side: Side; depth: number };

/** A point on `face`, `along` it, `height` up and `off` metres out from it. */
export const facePoint = (face: Face, along: number, height: number, off = 0): Vec3 =>
    wallFacePoint(face.side, along, height, face.depth + off);

/** A box on `face` between two ranges along it and up it, from `off[0]` to `off[1]` metres out of it. */
export const faceBox = (
    context: ChunkContext,
    material: SlotInput,
    face: Face,
    along: Vec2,
    height: Vec2,
    off: Vec2,
    hidden: readonly BoxFace[] = [],
): void =>
    context.mesh.box(
        material,
        facePoint(face, along[0], height[0], off[0]),
        facePoint(face, along[1], height[1], off[1]),
        hidden,
    );

/** A flat quad lying on `face`, `off` metres out of it. */
export const faceQuad = (
    context: ChunkContext,
    material: MaterialKey,
    face: Face,
    along: Vec2,
    height: Vec2,
    off = 0.01,
): void => {
    const corners: Quad = [
        facePoint(face, along[0], height[0], off),
        facePoint(face, along[1], height[0], off),
        facePoint(face, along[1], height[1], off),
        facePoint(face, along[0], height[1], off),
    ];
    context.mesh.quad(material, corners, wallFaceNormal(face.side));
};

/** The tint a sign glows with, among the holographic adverts' own. */
export type HoloColor = 'holoCyan' | 'holoMagenta' | 'holoAmber';

const holoColors = ['holoCyan', 'holoMagenta', 'holoAmber'] as const satisfies readonly HoloColor[];

/**
 * A slab block's front up `face` over `along`: an arcade at its foot where `ground` is given, then storeys
 * from `firstFloor` to `top` of grilled windows, caged balconies and air-conditioning units (see
 * `slabFacades.ts`), mostly dark, a few lit by someone still awake.
 */
export const addWindowRows = (
    context: ChunkContext,
    face: Face,
    along: Vec2,
    options: { ground?: number; firstFloor: number; top: number; lit: number },
): void => {
    const { side, depth } = face;
    const { x, z } = context.info.coordinates;
    const random = new SeededRandom(hash(context.info.worldSeed, x, z, 'slabFront', side, Math.round(depth * 100)));
    const span = [alongToFaceX(side, along[0]), alongToFaceX(side, along[1])].sort((a, b) => a - b) as Vec2;
    drawInWallFrame(context.mesh, side, depth, () =>
        drawSlabFront({ context, mesh: context.mesh, random, isClear: () => true }, span, {
            base: 0,
            ground: options.ground ?? null,
            firstFloor: options.firstFloor,
            top: options.top,
            front: 0,
            lit: options.lit,
        }),
    );
};

/** Neon glyph pieces of one sign cell, as `[off, height]` ranges in a cell `0.5` tall and `1.05` deep. */
const glyphPieces = (context: ChunkContext): { off: Vec2; height: Vec2; hollow?: boolean }[] => {
    const kind = context.random.weighted({ bar: 3, block: 3, dots: 2, stem: 2 });
    if (kind === 'bar') return [{ off: [0.12, 1.15], height: [0.18, 0.3] }];
    if (kind === 'block') return [{ off: [0.25, 0.95], height: [0.05, 0.45], hollow: true }];
    if (kind === 'dots')
        return [0.2, 0.55, 0.9].map((start) => ({ off: [start, start + 0.18] as Vec2, height: [0.15, 0.33] as Vec2 }));
    return [
        { off: [0.3, 0.42], height: [0.02, 0.48] },
        { off: [0.42, 0.95], height: [0.2, 0.3] },
    ];
};

/**
 * A blade sign standing out from `face`: a dark spine carrying a stack of glyph cells in neon on both
 * faces, strokes and boxes in no alphabet, and a pool of coloured light thrown into the street.
 */
export const addBladeSign = (
    context: ChunkContext,
    face: Face,
    along: number,
    heights: Vec2,
    color: MaterialKey = context.random.pick(neonColors),
    state: FixtureState = 'lit',
    candela = 22,
): void => {
    const [bottom, top] = heights;
    const half = 0.07;
    faceBox(context, 'darkPaint', face, [along - half, along + half], [bottom, top], [0.04, 1.25]);
    const cells = Math.floor((top - bottom - 0.1) / 0.6);
    const behavior = state === 'dead' ? undefined : behaviorOf(state);
    const draw = (slot: SlotInput) => {
        for (let cell = 0; cell < cells; cell++) {
            const base = bottom + 0.1 + cell * 0.6;
            for (const piece of glyphPieces(context)) {
                const height: Vec2 = [base + piece.height[0], base + piece.height[1]];
                for (const sign of [-1, 1]) {
                    const skin: Vec2 =
                        sign > 0 ? [along + half, along + half + 0.02] : [along - half - 0.02, along - half];
                    faceBox(context, slot, face, skin, height, piece.off, [face.side]);
                    if (!piece.hollow) continue;

                    const inner: Vec2 =
                        sign > 0 ? [along + half, along + half + 0.03] : [along - half - 0.03, along - half];
                    faceBox(
                        context,
                        'darkPaint',
                        face,
                        inner,
                        [height[0] + 0.07, height[1] - 0.07],
                        [piece.off[0] + 0.1, piece.off[1] - 0.1],
                        [face.side],
                    );
                }
            }
        }
    };
    if (state === 'dead' || !behavior) {
        draw('metalDark');
        return;
    }
    addGlow(
        context,
        color,
        { behavior, lightPosition: facePoint(face, along, (bottom + top) / 2, 2.2), candela },
        draw,
    );
};

/** An advert's dark frame, its brackets and the trim around its slab. */
const drawAdvertFrame = (context: ChunkContext, face: Face, along: Vec2, heights: Vec2): void => {
    faceBox(
        context,
        'metalDark',
        face,
        [along[0] - 0.2, along[1] + 0.2],
        [heights[0] - 0.2, heights[1] + 0.2],
        [0, 0.5],
        [face.side],
    );
    const bracketHeights = [heights[0] - 0.12, heights[1] + 0.04];
    for (const x of [along[0] + 0.3, along[1] - 0.3])
        for (const y of bracketHeights)
            faceBox(context, 'metalDark', face, [x - 0.04, x + 0.04], [y, y + 0.08], [0, 0.5], [face.side]);
    faceBox(
        context,
        'darkPaint',
        face,
        [along[0] - 0.12, along[1] + 0.12],
        [heights[0] - 0.12, heights[0] - 0.04],
        [0.5, 0.57],
        [face.side],
    );
    faceBox(
        context,
        'darkPaint',
        face,
        [along[0] - 0.12, along[1] + 0.12],
        [heights[1] + 0.04, heights[1] + 0.12],
        [0.5, 0.57],
        [face.side],
    );
    faceBox(
        context,
        'darkPaint',
        face,
        [along[0] - 0.12, along[0] - 0.04],
        [heights[0] - 0.12, heights[1] + 0.12],
        [0.5, 0.57],
        [face.side],
    );
    faceBox(
        context,
        'darkPaint',
        face,
        [along[1] + 0.04, along[1] + 0.12],
        [heights[0] - 0.12, heights[1] + 0.12],
        [0.5, 0.57],
        [face.side],
    );
};

/**
 * A glowing advert slab on `face`: a flat holographic panel in a dark frame, darker strokes laid across it
 * in an invented script, throwing its colour out over the street.
 */
export const addAdvert = (
    context: ChunkContext,
    face: Face,
    along: Vec2,
    heights: Vec2,
    color: HoloColor = context.random.pick(holoColors),
    state: FixtureState = 'lit',
): void => {
    const { random } = context;
    const [width, height] = [along[1] - along[0], heights[1] - heights[0]];
    drawAdvertFrame(context, face, along, heights);
    const middle: Vec2 = [(along[0] + along[1]) / 2, (heights[0] + heights[1]) / 2];
    context.withDetail(
        'advertRivets',
        () => {
            for (const x of [along[0] - 0.08, along[1] + 0.08])
                for (const y of [heights[0] - 0.08, heights[1] + 0.08])
                    faceBox(
                        context,
                        'chrome',
                        face,
                        [x - 0.015, x + 0.015],
                        [y - 0.015, y + 0.015],
                        [0.57, 0.585],
                        [face.side],
                    );
        },
        true,
    );
    const behavior = state === 'dead' ? undefined : behaviorOf(state);
    const panel = (slot: SlotInput) => faceBox(context, slot, face, along, heights, [0.5, 0.54], [face.side]);
    if (behavior)
        addGlow(
            context,
            color,
            { behavior, lightPosition: facePoint(face, middle[0], middle[1], 4), candela: 14 + width * height * 0.35 },
            panel,
        );
    else panel('darkPaint');
    const strokes = random.integer(5, 9);
    for (let stroke = 0; stroke < strokes; stroke++) {
        const vertical = random.chance(0.4);
        const [length, thickness] = [random.range(0.2, 0.7), random.range(0.05, 0.12)];
        const a0 = random.range(along[0] + 0.3, along[1] - 0.3 - (vertical ? thickness * width : length * width));
        const h0 = random.range(heights[0] + 0.3, heights[1] - 0.3 - (vertical ? length * height : thickness * height));
        faceBox(
            context,
            'darkPaint',
            face,
            [a0, a0 + (vertical ? thickness * width : length * width)],
            [h0, h0 + (vertical ? length * height : thickness * height)],
            [0.54, 0.56],
            [face.side],
        );
    }
};

/** An air conditioner's side rails and feet. */
const drawAirConditionerRails = (context: ChunkContext, face: Face, along: number, height: number): void => {
    faceBox(
        context,
        'metalDark',
        face,
        [along - 0.5, along - 0.45],
        [height + 0.08, height + 0.67],
        [0.55, 0.6],
        [face.side],
    );
    faceBox(
        context,
        'metalDark',
        face,
        [along + 0.45, along + 0.5],
        [height + 0.08, height + 0.67],
        [0.55, 0.6],
        [face.side],
    );
    faceBox(
        context,
        'metalDark',
        face,
        [along - 0.58, along - 0.4],
        [height - 0.18, height - 0.02],
        [0, 0.3],
        [face.side],
    );
};

/** An air conditioner's switch plate, drip tray and drain pipe. */
const drawAirConditionerFittings = (context: ChunkContext, face: Face, along: number, height: number): void => {
    faceBox(
        context,
        'metalDark',
        face,
        [along + 0.4, along + 0.58],
        [height - 0.18, height - 0.02],
        [0, 0.3],
        [face.side],
    );
    faceBox(
        context,
        'metalDark',
        face,
        [along + 0.38, along + 0.5],
        [height + 0.4, height + 0.6],
        [0.55, 0.58],
        [face.side],
    );
    faceBox(
        context,
        'paintYellow',
        face,
        [along - 0.5, along - 0.35],
        [height + 0.76, height + 0.79],
        [0.1, 0.45],
        [face.side],
    );
    context.mesh.tube(
        'metalDark',
        facePoint(face, along + 0.1, height, 0.3),
        facePoint(face, along + 0.3, height - 0.05, 0.1),
        0.012,
        4,
    );
};

/** A wall-hung air-conditioning box, its dark grille turned into the street. */
export const addAirConditioner = (context: ChunkContext, face: Face, along: number, height: number): void => {
    faceBox(context, 'metalPaint', face, [along - 0.55, along + 0.55], [height, height + 0.75], [0, 0.55], [face.side]);
    faceQuad(context, 'darkPaint', face, [along - 0.45, along + 0.45], [height + 0.1, height + 0.65], 0.56);
    context.mesh.tube(
        'metalDark',
        facePoint(face, along + 0.3, height, 0.1),
        facePoint(face, along + 0.3, height - 1.1, 0.1),
        0.025,
        5,
    );
    for (let louvre = 0; louvre < 7; louvre++) {
        const y = height + 0.14 + louvre * 0.075;
        faceBox(context, 'metalDark', face, [along - 0.44, along + 0.44], [y, y + 0.02], [0.56, 0.6], [face.side]);
    }
    drawAirConditionerRails(context, face, along, height);
    drawAirConditionerFittings(context, face, along, height);
};

/** One pipe of a riser, with its wall brackets and collars. */
const drawRiserPipe = (context: ChunkContext, face: Face, along: number, top: number, offset: number): void => {
    const { mesh } = context;
    mesh.tube(
        'metalRust',
        facePoint(face, along + offset, 0, 0.14),
        facePoint(face, along + offset, top, 0.14),
        0.07,
        8,
    );
    for (let height = 2; height < top; height += 5)
        mesh.box(
            'metalDark',
            facePoint(face, along + offset - 0.08, height, 0),
            facePoint(face, along + offset + 0.08, height + 0.08, 0.2),
            [face.side],
        );
    for (let height = 3.5; height < top - 0.5; height += 5) {
        mesh.tube(
            'metalDark',
            facePoint(face, along + offset, height, 0.14),
            facePoint(face, along + offset, height + 0.07, 0.14),
            0.1,
            8,
            true,
        );
        mesh.tube(
            'metalDark',
            facePoint(face, along + offset, height + 0.35, 0.14),
            facePoint(face, along + offset, height + 0.42, 0.14),
            0.1,
            8,
            true,
        );
    }
    mesh.tube(
        'metalDark',
        facePoint(face, along + offset, top, 0.14),
        facePoint(face, along + offset, top + 0.05, 0.14),
        0.1,
        8,
        true,
    );
};

/** A pair of pipes climbing `face` to `top`, bracketed to it. */
export const addPipeRiser = (context: ChunkContext, face: Face, along: number, top: number): void => {
    const { mesh } = context;
    for (const offset of [0, 0.32]) {
        drawRiserPipe(context, face, along, top, offset);
    }
    const mid = Math.min(top * 0.5, 4);
    mesh.tube('metalRust', facePoint(face, along, mid, 0.14), facePoint(face, along + 0.32, mid, 0.14), 0.03, 5);
    mesh.tube(
        'metalDark',
        facePoint(face, along + 0.16, mid - 0.06, 0.14),
        facePoint(face, along + 0.16, mid + 0.08, 0.14),
        0.05,
        6,
        true,
    );
};

/**
 * A walkway of dark glass and concrete slung across the street at `height`, from one side of the chunk
 * to the other along `axis`, its windows glowing in a few places: all far above head height.
 */
export const addSkyBridge = (context: ChunkContext, axis: Axis, at: number, height: number): void => {
    const { mesh, random, size } = context;
    const point = (across: number, along: number, y: number): Vec3 =>
        axis === 'x' ? [across, y, along] : [along, y, across];
    const [a, b] = [point(0, at - 1.3, height), point(size, at + 1.3, height + 2.8)];
    mesh.box('concrete', a, b, ['top', 'bottom']);
    mesh.box('metalDark', point(0, at - 1.4, height - 0.2), point(size, at + 1.4, height + 0.05));
    mesh.box('metalDark', point(0, at - 1.4, height + 2.8), point(size, at + 1.4, height + 3));
    for (const sideOffset of [-1.3, 1.3]) {
        for (let pane = 0; pane < 8; pane++) {
            const start = 0.4 + pane * 1.9;
            const material = random.chance(0.35) ? 'litWindow' : 'darkWindow';
            const inner = point(start, at + sideOffset - 0.02, height + 0.8);
            const outer = point(start + 1.5, at + sideOffset + 0.02, height + 2.2);
            mesh.box(material, inner, outer, ['top', 'bottom']);
        }
    }
    for (let post = 0; post <= 8; post++) {
        const across = 0.4 + post * 1.9 - 0.2;
        for (const sideOffset of [-1.3, 1.3])
            mesh.box(
                'metalDark',
                point(across, at + sideOffset - 0.04, height + 0.05),
                point(across + 0.1, at + sideOffset + 0.04, height + 2.8),
            );
    }
    for (const sideOffset of [-1.3, 1.3]) {
        mesh.box(
            'metalDark',
            point(0, at + sideOffset - 0.04, height + 0.78),
            point(size, at + sideOffset + 0.04, height + 0.82),
        );
        mesh.box(
            'metalDark',
            point(0, at + sideOffset - 0.04, height + 2.18),
            point(size, at + sideOffset + 0.04, height + 2.22),
        );
    }
    for (const across of [size * 0.3, size * 0.7])
        mesh.box('metalDark', point(across - 0.4, at - 0.5, height + 3), point(across + 0.4, at + 0.5, height + 3.4));
    for (const along of [at - 1, at + 1]) {
        mesh.tube('metalDark', point(0, along, height - 0.9), point(size / 2, along, height - 0.2), 0.05, 5);
        mesh.tube('metalDark', point(size, along, height - 0.9), point(size / 2, along, height - 0.2), 0.05, 5);
    }
};

/** Cables sagging from side to side of the street at heights well above any head. */
export const addOverheadCables = (context: ChunkContext, axis: Axis, count: number, heights: Vec2): void => {
    const { random, size } = context;
    for (let cable = 0; cable < count; cable++) {
        const [along, y] = [random.range(1, size - 1), random.range(heights[0], heights[1])];
        const [from, to]: Vec3[] =
            axis === 'x'
                ? [
                      [0.2, y, along],
                      [size - 0.2, y + random.range(-2, 2), along + random.range(-1, 1)],
                  ]
                : [
                      [along, y, 0.2],
                      [along + random.range(-1, 1), y + random.range(-2, 2), size - 0.2],
                  ];
        addWires(context, [from, from], [to, to], random.range(1.5, 3.2));
    }
};

/** A vent breathing steam: a rusted stack on a grating, a column of pale vapour rising from its mouth. */
export const addSteamVent = (context: ChunkContext, position: Vec2): void => {
    const { mesh } = context;
    const [x, z] = position;
    mesh.cylinder('metalRust', [x, z], 0.34, [0, 0.07], { segments: 12 });
    mesh.cylinder('grating', [x, z], 0.3, [0.07, 0.075], { segments: 12 });
    mesh.cylinder('metalRust', [x, z], 0.16, [0.07, 0.95], { segments: 10 });
    mesh.cylinder('metalDark', [x, z], 0.2, [0.95, 1], { segments: 10 });
    mesh.cylinder('metalDark', [x, z], 0.19, [0.4, 0.45], { segments: 10 });
    mesh.cylinder('metalDark', [x, z], 0.19, [0.1, 0.15], { segments: 10 });
    mesh.cylinder('grimeConcrete', [x, z], 0.15, [0.99, 1.002], { segments: 10 });
    mesh.tube('metalDark', [x + 0.15, 0.1, z], [x + 0.3, 0.3, z + 0.1], 0.025, 5);
    for (let bolt = 0; bolt < 6; bolt++) {
        const angle = (bolt / 6) * Math.PI * 2;
        mesh.cylinder('metalDark', [x + Math.cos(angle) * 0.3, z + Math.sin(angle) * 0.3], 0.02, [0.075, 0.1], {
            segments: 5,
        });
    }
    context.addCircleCollider(position, 0.22, { top: 1 });
    const segments = 10;
    const ring = (radius: number, y: number, angle: number): Vec3 => [
        x + Math.cos(angle) * radius,
        y,
        z + Math.sin(angle) * radius,
    ];
    for (let index = 0; index < segments; index++) {
        const angles = [index, index + 1].map((step) => (step / segments) * Math.PI * 2);
        const quad: Quad = [
            ring(0.14, 1, angles[0]),
            ring(0.14, 1, angles[1]),
            ring(1.1, 4.2, angles[1]),
            ring(1.1, 4.2, angles[0]),
        ];
        const outward = (angle: number): Vec3 => [Math.cos(angle), 0, Math.sin(angle)];
        const normals: Quad = [outward(angles[0]), outward(angles[1]), outward(angles[1]), outward(angles[0])];
        mesh.smoothQuad('steamPlume', quad, normals, [
            [0.5, 1],
            [0.5, 1],
            [0.5, 0],
            [0.5, 0],
        ]);
    }
};

/** A food stall's pots, jars, shelves and floor mats. */
const drawFoodStallCounter = (context: ChunkContext): void => {
    const { mesh } = context;
    for (const x of [-0.8, 0.5]) {
        mesh.cylinder('chrome', [x, -0.15], 0.24, [1, 1.3], { segments: 12 });
        mesh.cylinder('metalDark', [x, -0.15], 0.255, [1.3, 1.34], { segments: 12 });
        mesh.cylinder('metalDark', [x, -0.15], 0.25, [1.0, 1.03], { segments: 12 });
        mesh.tube('metalDark', [x + 0.18, 1.2, -0.15], [x + 0.28, 1.22, -0.15], 0.012, 4);
        mesh.tube('metalDark', [x - 0.18, 1.2, -0.15], [x - 0.28, 1.22, -0.15], 0.012, 4);
    }
    mesh.tube('chrome', [-0.2, 1.32, -0.15], [-0.1, 1.5, 0.05], 0.01, 4);
    mesh.sphere('chrome', [-0.1, 1.5, 0.05], 0.03, 5);
    mesh.box('metalDark', [-1.4, 1.3, 0.7], [1.4, 1.34, 0.9]);
    mesh.box('metalDark', [-1.4, 1.65, 0.7], [1.4, 1.69, 0.9]);
    for (let jar = 0; jar < 9; jar++) {
        const x = -1.2 + jar * 0.3;
        mesh.cylinder(jar % 3 === 0 ? 'plasticRed' : 'glass', [x, 0.8], 0.07, [1.34, 1.48], { segments: 6 });
        mesh.cylinder('metalDark', [x, 0.8], 0.073, [1.48, 1.5], { segments: 6 });
        if (jar % 2 === 0) mesh.cylinder('cardboard', [x, 0.8], 0.06, [1.69, 1.82], { segments: 6 });
    }
    mesh.box('plasticWhite', [-0.5, 1.5, 0.89], [0.5, 1.85, 0.9], ['s']);
    for (const x of [-1.5, 1.5]) mesh.tube('metalDark', [x, 2.3, -0.5], [x * 1.1, 2.15, -0.9], 0.015, 4);
    for (const x of [-1.2, -0.4, 0.4, 1.2]) mesh.box('metalDark', [x - 0.15, 0, -0.45], [x + 0.15, 0.04, -0.47]);
    mesh.box('rubber', [-1.3, 1, -0.4], [1.3, 1.012, 0.05]);
};

/**
 * A food stall under a lit plastic awning, its back to +z: a counter with steaming pots, a strip of warm
 * bulbs, a small neon over the edge, and stools in front of it, which can be sat on.
 */
export const addFoodStall = (context: ChunkContext, placement: PropPlacement, stools = 3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('stall', [0, 1, 0.5]);
        const neon = random.pick(neonColors);
        mesh.box('metalPaint', [-1.5, 0, 0.9], [1.5, 2.3, 1], ['bottom']);
        mesh.box('metalDark', [-1.45, 0, 0.1], [1.45, 0.95, -0.45], ['bottom']);
        mesh.box('metalPaint', [-1.5, 0.95, 0.12], [1.5, 1, -0.5]);
        for (const x of [-1.5, 1.5]) mesh.box('metalDark', [x - 0.04, 0, -0.55], [x + 0.04, 2.5, -0.47]);
        const shade: Quad = [
            [-1.7, 2.55, 1],
            [1.7, 2.55, 1],
            [1.7, 2.15, -0.9],
            [-1.7, 2.15, -0.9],
        ];
        mesh.quad('stallAwning', shade, [0, 0.9, -0.3]);
        mesh.quad('stallAwning', shade, [0, -0.9, 0.3]);
        mesh.box('metalDark', [-1.72, 2.13, -0.92], [1.72, 2.17, -0.88]);
        addGlow(
            context,
            'bulbWarm',
            { behavior: behaviorOf('lit'), lightPosition: [0, 1.95, -0.2], candela: 16 },
            (slot) => {
                for (let bulb = 0; bulb < 6; bulb++) mesh.sphere(slot, [-1.25 + bulb * 0.5, 2.08, -0.85], 0.045, 6);
            },
        );
        addGlow(context, neon, { behavior: { kind: 'buzz' }, lightPosition: [0, 2.5, -1.4], candela: 8 }, (slot) =>
            mesh.box(slot, [-0.9, 2.28, -0.93], [0.9, 2.34, -0.9]),
        );
        drawFoodStallCounter(context);
        context.addBoxCollider({ x0: -1.5, z0: -0.55, x1: 1.5, z1: 1.05 });
        for (let stool = 0; stool < stools; stool++) {
            const x = (stool - (stools - 1) / 2) * 0.95 + random.range(-0.1, 0.1);
            const z = -1.3 + random.range(-0.15, 0.1);
            mesh.cylinder('plasticRed', [x, z], 0.19, [0.5, 0.55], { segments: 12 });
            mesh.cylinder('metalDark', [x, z], 0.03, [0, 0.5], { segments: 6 });
            mesh.cylinder('metalDark', [x, z], 0.15, [0, 0.02], { segments: 10 });
            context.addCircleCollider([x, z], 0.2, { top: 0.6 });
            context.addSeat([x, 0.55, z]);
        }
    });

/** A lamp-post of light: a tall pale column of glowing glass standing from the paving, a hologram's plinth. */
export const addLightColumn = (context: ChunkContext, position: Vec2, color: HoloColor, height = 3.4): void => {
    const [x, z] = position;
    context.mesh.cylinder('metalDark', [x, z], 0.4, [0, 0.35], { segments: 12 });
    addGlow(context, color, { behavior: { kind: 'buzz' }, lightPosition: [x, height * 0.6, z], candela: 20 }, (slot) =>
        context.mesh.cylinder(slot, [x, z], 0.22, [0.35, height], { segments: 12 }),
    );
    context.mesh.cylinder('metalDark', [x, z], 0.3, [height, height + 0.1], { segments: 12 });
    context.mesh.cylinder('metalDark', [x, z], 0.45, [0, 0.05], { segments: 12 });
    context.mesh.cylinder('metalDark', [x, z], 0.26, [0.35, 0.4], { segments: 12 });
    context.mesh.cylinder('metalDark', [x, z], 0.245, [height * 0.5, height * 0.5 + 0.03], { segments: 12 });
    context.mesh.cylinder('metalDark', [x, z], 0.245, [height * 0.8, height * 0.8 + 0.03], { segments: 12 });
    context.mesh.cylinder('metalDark', [x, z], 0.04, [height + 0.1, height + 0.3], { segments: 6 });
    context.mesh.sphere('chrome', [x, height + 0.32, z], 0.04, 6);
    context.mesh.box('metalDark', [x - 0.1, 0.05, z + 0.38], [x + 0.1, 0.3, z + 0.4]);
    context.addCircleCollider(position, 0.42);
};

/** A work lamp in a wire cage on a bracket off a sewer wall, amber when lit. */
export const addWorkLamp = (
    context: ChunkContext,
    side: Side,
    along: number,
    height: number,
    state: FixtureState,
): void => {
    const base = wallFacePoint(side, along, height, 0);
    const bulb = wallFacePoint(side, along, height, 0.35);
    context.mesh.tube('metalDark', base, [bulb[0], bulb[1] + 0.12, bulb[2]], 0.025, 5);
    const cage = 0.12;
    for (const angle of [0, 1, 2, 3, 4, 5].map((rib) => (rib * Math.PI) / 3))
        context.mesh.tube(
            'metalDark',
            [bulb[0] + Math.cos(angle) * cage * 0.3, bulb[1] - 0.14, bulb[2] + Math.sin(angle) * cage * 0.3],
            [bulb[0] + Math.cos(angle) * cage, bulb[1], bulb[2] + Math.sin(angle) * cage],
            0.005,
            3,
        );
    context.mesh.box(
        'metalDark',
        [bulb[0] - 0.05, bulb[1] + 0.12, bulb[2] - 0.05],
        [bulb[0] + 0.05, bulb[1] + 0.2, bulb[2] + 0.05],
    );
    context.mesh.box(
        'metalDark',
        wallFacePoint(side, along - 0.06, height - 0.08, 0),
        wallFacePoint(side, along + 0.06, height + 0.08, 0.04),
    );
    context.withDetail(`cage ${side} ${along.toFixed(2)}`, () => {
        // The guard closes over the bulb: its ribs meet a hoop at their widest and run on up to the cap.
        thinRing(context.mesh, 'metalDark', bulb, cage);
        thinRing(context.mesh, 'metalDark', [bulb[0], bulb[1] - 0.14, bulb[2]], cage * 0.3);
        for (let rib = 0; rib < 6; rib++) {
            const [x, z] = [Math.cos((rib * Math.PI) / 3), Math.sin((rib * Math.PI) / 3)];
            context.mesh.tube(
                'metalDark',
                [bulb[0] + x * cage, bulb[1], bulb[2] + z * cage],
                [bulb[0] + x * 0.05, bulb[1] + 0.125, bulb[2] + z * 0.05],
                0.005,
                3,
            );
        }
    });
    addBulb(context, bulb, { material: 'sewerLamp', candela: 8, state });
};

/** A grating of flat bars over `rect` at `height`, a hair thick: footbridge decks and street grates. */
export const addGrating = (context: ChunkContext, rect: Rect, height: number, thickness = 0.08): void => {
    const { mesh } = context;
    mesh.box('grating', [rect.x0, height - thickness, rect.z0], [rect.x1, height, rect.z1]);
    const rim = Math.min(0.04, (rect.x1 - rect.x0) / 4, (rect.z1 - rect.z0) / 4);
    mesh.box('metalDark', [rect.x0, height - thickness - 0.004, rect.z0], [rect.x1, height + 0.004, rect.z0 + rim]);
    mesh.box('metalDark', [rect.x0, height - thickness - 0.004, rect.z1 - rim], [rect.x1, height + 0.004, rect.z1]);
    mesh.box(
        'metalDark',
        [rect.x0, height - thickness - 0.004, rect.z0 + rim],
        [rect.x0 + rim, height + 0.004, rect.z1 - rim],
    );
    mesh.box(
        'metalDark',
        [rect.x1 - rim, height - thickness - 0.004, rect.z0 + rim],
        [rect.x1, height + 0.004, rect.z1 - rim],
    );
};

/** A noodle bar's stock pot, bowls, bottles and feet. */
const drawNoodleBarCounter = (context: ChunkContext, half: number, stools: number): void => {
    const { mesh } = context;
    mesh.cylinder('chrome', [-half * 0.4, -0.15], 0.22, [1.0, 1.3], { segments: 12 });
    mesh.cylinder('metalDark', [-half * 0.4, -0.15], 0.235, [1.3, 1.34], { segments: 12 });
    mesh.tube('metalDark', [-half * 0.4 + 0.2, 1.2, -0.15], [-half * 0.4 + 0.3, 1.22, -0.15], 0.012, 4);
    mesh.tube('metalDark', [-half * 0.4 - 0.2, 1.2, -0.15], [-half * 0.4 - 0.3, 1.22, -0.15], 0.012, 4);
    mesh.box('metalDark', [-half, 1.35, -0.54], [half, 1.39, -0.4]);
    for (let bowl = 0; bowl < stools; bowl++) {
        const x = (bowl - (stools - 1) / 2) * 0.9;
        mesh.lathe(
            'plasticWhite',
            [x, 1.0, 0.0],
            [
                [0, 0],
                [0.04, 0],
                [0.06, 0.02],
                [0.11, 0.1],
                [0.12, 0.11],
                [0.105, 0.11],
                [0.055, 0.04],
                [0, 0.035],
            ],
            9,
        );
        mesh.tube('teak', [x + 0.05, 1.12, -0.02], [x + 0.14, 1.0, 0.1], 0.004, 3);
    }
    for (let bottle = 0; bottle < 4; bottle++)
        mesh.cylinder(bottle % 2 ? 'bottle' : 'plasticRed', [-half + 0.2 + bottle * 0.12, -0.4], 0.03, [1.39, 1.55], {
            segments: 6,
        });
    mesh.box('metalDark', [half - 0.45, 1.0, -0.42], [half - 0.15, 1.12, -0.3]);
    for (const x of [-half - 0.05, half + 0.05]) mesh.box('metalDark', [x - 0.03, 0, -0.5], [x + 0.03, 0.12, 0.2]);
};

/**
 * A noodle bar, counter to -z and its customers on +z: an indigo or crimson curtain across the front, a
 * steaming pot, a paper lantern, and stools to sit on. Its sign is a glyph and spells nothing.
 */
export const addNoodleBar = (context: ChunkContext, placement: PropPlacement, stools = 3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('stall', [0, 1, 0]);
        const curtain = random.pick(['norenIndigo', 'norenCrimson'] as const);
        const half = stools * 0.45 + 0.3;
        mesh.box('teak', [-half, 0, -0.45], [half, 0.95, 0.15], ['bottom']);
        mesh.box('metalDark', [-half - 0.05, 0.95, -0.5], [half + 0.05, 1.0, 0.2]);
        for (const x of [-half, half]) mesh.box('metalDark', [x - 0.04, 0, -0.55], [x + 0.04, 2.5, -0.47]);
        mesh.box('metalDark', [-half - 0.04, 2.45, -0.55], [half + 0.04, 2.55, -0.47]);
        for (let strip = 0; strip < Math.floor((half * 2) / 0.45); strip++) {
            const x = -half + 0.05 + strip * 0.45;
            mesh.box(curtain, [x, 1.65, 0.0], [x + 0.4, 2.4, 0.015]);
        }
        drawNoodleBarCounter(context, half, stools);
        addGlow(
            context,
            'paperLantern',
            { behavior: { kind: 'flicker' }, lightPosition: [half - 0.3, 2.0, 0.3], candela: 6 },
            (slot) => {
                mesh.ellipsoid(slot, [half - 0.3, 2.1, 0.25], [0.18, 0.24, 0.18]);
                mesh.ellipsoid(slot, [-half + 0.3, 2.1, 0.25], [0.18, 0.24, 0.18]);
            },
        );
        addGlow(
            context,
            random.pick(neonColors),
            { behavior: { kind: 'buzz' }, lightPosition: [0, 2.7, 0.3], candela: 8 },
            (slot) => {
                mesh.box(slot, [-0.35, 2.6, -0.5], [0.35, 2.66, -0.47]);
                mesh.box(slot, [-0.05, 2.6, -0.5], [0.05, 3.0, -0.47]);
            },
        );
        for (let stool = 0; stool < stools; stool++) {
            const x = (stool - (stools - 1) / 2) * 0.9;
            mesh.cylinder('plasticRed', [x, 0.65], 0.17, [0.5, 0.55], { segments: 10 });
            mesh.cylinder('metalDark', [x, 0.65], 0.025, [0, 0.5], { segments: 5 });
            mesh.cylinder('metalDark', [x, 0.65], 0.14, [0, 0.015], { segments: 8 });
            mesh.cylinder('metalDark', [x, 0.65], 0.18, [0.47, 0.5], { segments: 10 });
            mesh.torus('chrome', [x, 0.22, 0.65], 0.13, 0.008, { axis: 'y' });
            context.addCircleCollider([x, 0.65], 0.2, { top: 0.6 });
            context.addSeat([x, 0.55, 0.65]);
        }
        context.addBoxCollider({ x0: -half, z0: -0.55, x1: half, z1: 0.2 });
    });

/** A launderette's washing machine, front to +z: a white drum with a round window and a coin box, some left open. */
export const addLaundryMachine = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('washer', [0, 0.6, 0]);
        const shell = random.pick(['machineWhite', 'machineWhite', 'machineBlue', 'metalPaint'] as const);
        mesh.roundedBox(shell, [-0.32, 0, -0.32], [0.32, 0.9, 0.32], 0.03);
        mesh.torus('chrome', [0, 0.45, 0.325], 0.2, 0.025, { axis: 'z' });
        if (random.chance(0.25)) {
            mesh.cylinder('darkPaint', [0, 0.45], 0.19, [0.45, 0.46], { segments: 12, capped: false });
            mesh.orientedBox('glass', [0.28, 0.45, 0.5], [0.02, 0.38, 0.38], [0, 1.1, 0]);
        } else mesh.cylinder('glass', [0, 0.45], 0.18, [0.449, 0.45], { segments: 12 });
        mesh.box('metalDark', [-0.2, 0.78, 0.32], [0.2, 0.86, 0.335]);
        mesh.box('brass', [0.12, 0.7, 0.32], [0.18, 0.75, 0.34]);
        mesh.torus('metalDark', [0, 0.45, 0.325], 0.235, 0.012, { axis: 'z' });
        mesh.box('metalDark', [-0.26, 0.72, 0.32], [0.26, 0.74, 0.322]);
        mesh.box('plasticWhite', [-0.28, 0.5, 0.32], [-0.24, 0.62, 0.325]);
        for (const x of [-0.1, 0.0, 0.1]) mesh.cylinder('chrome', [x, 0.33], 0.018, [0.78, 0.82], { segments: 6 });
        for (const [x, z] of [
            [-0.28, -0.28],
            [0.28, -0.28],
            [-0.28, 0.28],
            [0.28, 0.28],
        ])
            mesh.cylinder('rubber', [x, z], 0.03, [0, 0.02], { segments: 6 });
        context.addBoxCollider({ x0: -0.33, z0: -0.33, x1: 0.33, z1: 0.33 });
    });

/** A tower of sleeping capsules against the wall at +z-back, `rows` high and `columns` wide, each a lit hatch. */
export const addCapsuleStack = (context: ChunkContext, placement: PropPlacement, columns = 3, rows = 3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const shell = random.pick(['machineWhite', 'plasticBeige', 'metalPaint'] as const);
        for (let row = 0; row < rows; row++)
            for (let column = 0; column < columns; column++) {
                const x = (column - (columns - 1) / 2) * 1.05;
                const y = 0.15 + row * 0.95;
                mesh.roundedBox(shell, [x - 0.5, y, -1.0], [x + 0.5, y + 0.9, 0.0], 0.1);
                mesh.box('metalDark', [x - 0.4, y + 0.1, 0.0], [x + 0.4, y + 0.14, 0.012]);
                mesh.box('metalDark', [x - 0.4, y + 0.76, 0.0], [x + 0.4, y + 0.8, 0.012]);
                mesh.box('plasticWhite', [x + 0.3, y + 0.82, 0], [x + 0.4, y + 0.88, 0.006]);
                for (let slot = 0; slot < 3; slot++)
                    mesh.box(
                        'metalDark',
                        [x - 0.35 + slot * 0.1, y + 0.84, 0],
                        [x - 0.3 + slot * 0.1, y + 0.87, 0.006],
                    );
                const state = random.weighted({ lit: 2, dark: 3, curtain: 1.5 });
                if (state === 'lit')
                    addGlow(
                        context,
                        'paperLantern',
                        { behavior: { kind: 'buzz' }, lightPosition: [x, y + 0.45, 0.4], candela: 2.5 },
                        (slot) => mesh.box(slot, [x - 0.38, y + 0.15, 0], [x + 0.38, y + 0.75, 0.01]),
                    );
                else if (state === 'dark') mesh.box('glass', [x - 0.38, y + 0.15, 0], [x + 0.38, y + 0.75, 0.01]);
                else mesh.box('norenIndigo', [x - 0.38, y + 0.1, 0], [x + 0.38, y + 0.8, 0.01]);
            }
        for (let step = 0; step < rows; step++)
            mesh.box(
                'metalDark',
                [-columns * 0.53 - 0.1, 0.15 + step * 0.95, -0.5],
                [-columns * 0.53, 0.2 + step * 0.95, 0.15],
            );
        mesh.box('metalDark', [-columns * 0.53 - 0.1, 0, -0.5], [-columns * 0.53, 0.2, 0.15]);
        for (const z of [-0.45, 0.1])
            mesh.box(
                'metalDark',
                [-columns * 0.53 - 0.12, 0.15, z - 0.02],
                [-columns * 0.53 - 0.1, rows * 0.95 + 0.2, z + 0.02],
            );
        context.addBoxCollider({ x0: -columns * 0.53, z0: -1, x1: columns * 0.53, z1: 0.02 });
    });

/**
 * An antenna mast of lattice steel on a footing, with dishes and whips, and a red beacon blinking at the top. In a rank
 * of them only one need light the roof: the others' beacons glow without casting any (`castsLight`).
 */
export const addAntennaMast = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    castsLight = true,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('concrete', [-0.5, 0, -0.5], [0.5, 0.3, 0.5]);
        const corners = [
            [-0.2, -0.2],
            [0.2, -0.2],
            [0.2, 0.2],
            [-0.2, 0.2],
        ] as const;
        for (const [x, z] of corners) mesh.tube('metalRust', [x, 0.3, z], [x * 0.3, height, z * 0.3], 0.035, 5);
        for (let stage = 0; stage < Math.floor(height / 0.8); stage++) {
            const y = 0.6 + stage * 0.8;
            const scale = 1 - (y / height) * 0.7;
            mesh.tube('metalRust', [-0.2 * scale, y, -0.2 * scale], [0.2 * scale, y + 0.4, -0.2 * scale], 0.012, 3);
            mesh.tube('metalRust', [0.2 * scale, y, 0.2 * scale], [-0.2 * scale, y + 0.4, 0.2 * scale], 0.012, 3);
        }
        for (let dish = 0; dish < random.integer(1, 3); dish++) {
            const y = random.range(height * 0.4, height * 0.85);
            const angle = random.range(0, Math.PI * 2);
            mesh.orientedBox(
                'plasticWhite',
                [Math.cos(angle) * 0.5, y, Math.sin(angle) * 0.5],
                [0.5, 0.5, 0.05],
                [0, -angle + Math.PI / 2, 0],
                0.02,
            );
        }
        mesh.tube('chrome', [0, height, 0], [0, height + 1.2, 0], 0.01, 4);
        mesh.box('metalDark', [-0.4, 0.3, -0.4], [0.4, 0.34, 0.4]);
        mesh.box('metalDark', [0.28, 0.3, -0.2], [0.5, 1.1, 0.2]);
        for (const [x, z] of corners) mesh.cylinder('metalDark', [x * 2, z * 2], 0.025, [0.3, 0.38], { segments: 5 });
        for (let rung = 0; rung < Math.floor((height * 0.25) / 0.4); rung++)
            mesh.tube('metalRust', [0.17, 0.5 + rung * 0.4, -0.08], [0.17, 0.5 + rung * 0.4, 0.08], 0.006, 3);
        mesh.tube('metalRust', [0.17, 0.3, 0.08], [0.17, height * 0.25, 0.08], 0.008, 3);
        mesh.tube('metalRust', [0.17, 0.3, -0.08], [0.17, height * 0.25, -0.08], 0.008, 3);
        mesh.cylinder('metalDark', [0, 0], 0.06, [height - 0.06, height], { segments: 6 });
        addGlow(
            context,
            'signalRed',
            { behavior: { kind: 'flicker' }, lightPosition: [0, height + 1.3, 0], candela: castsLight ? 4 : 0 },
            (slot) => mesh.sphere(slot, [0, height + 1.25, 0], 0.07, 6),
        );
        context.addCircleCollider([0, 0], 0.5, { top: 3 });
    });

/** A rack of growing trays, face to +z, tiers of leaves under purple lamps, a gutter of nutrient at its foot. */
export const addHydroponicRack = (context: ChunkContext, placement: PropPlacement, width = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        for (const x of [-half, half]) mesh.box('metalDark', [x - 0.03, 0, -0.35], [x + 0.03, 2.4, 0.35]);
        mesh.box('metalDark', [-half, 0.05, -0.35], [half, 0.12, -0.28]);
        mesh.tube('metalDark', [-half, 0.09, 0.3], [half, 0.09, 0.3], 0.04, 6);
        mesh.tube('plasticBeige', [half - 0.03, 0.3, 0.3], [half - 0.03, 2.1, 0.3], 0.02, 5);
        for (const y of [0.3, 0.95, 1.6]) mesh.box('machineWhite', [-half, y + 0.06, 0.3], [half, y + 0.14, 0.35]);
        for (const x of [-half + 0.02, half - 0.02])
            mesh.box('metalDark', [x - 0.015, 2.4, -0.35], [x + 0.015, 2.43, 0.35]);
        for (const y of [0.3, 0.95, 1.6]) {
            mesh.box('machineWhite', [-half, y, -0.35], [half, y + 0.06, 0.35]);
            for (let plant = 0; plant < Math.floor(width * 3); plant++)
                mesh.ellipsoid(
                    'hydroponicLeaf',
                    [-half + 0.15 + plant * 0.33, y + 0.2, random.range(-0.2, 0.2)],
                    [0.13, random.range(0.1, 0.22), 0.13],
                );
            mesh.box('metalDark', [-half + 0.03, y + 0.54, -0.14], [half - 0.03, y + 0.58, 0.14]);
            for (const x of [-half + 0.1, half - 0.1])
                mesh.tube('metalDark', [x, y + 0.58, 0], [x, y + 0.64, 0], 0.008, 3);
            addGlow(
                context,
                'hydroponicLight',
                { behavior: { kind: 'buzz' }, lightPosition: [0, y + 0.55, 0], candela: 3 },
                (slot) => mesh.box(slot, [-half + 0.05, y + 0.58, -0.1], [half - 0.05, y + 0.62, 0.1]),
            );
        }
        context.addBoxCollider({ x0: -half, z0: -0.35, x1: half, z1: 0.35 });
    });

/** A valve wheel on a short run of pipe off the wall at `side`: a gate valve with a spoked hand wheel. */
export const addValveWheel = (context: ChunkContext, side: Side, along: number, height: number): void => {
    const { mesh, random } = context;
    const paint = random.pick(['metalRust', 'signalRed', 'paintYellow', 'metalDark'] as const);
    const at = (offset: number, y: number, depth: number) => wallFacePoint(side, along + offset, y, depth);
    mesh.tube('metalRust', at(-0.7, height, 0.3), at(0.7, height, 0.3), 0.1, 8);
    mesh.box('metalDark', at(-0.15, height, 0.2), at(0.15, height + 0.4, 0.4));
    for (const offset of [-0.35, 0.35])
        mesh.tube('metalDark', at(offset - 0.03, height, 0.3), at(offset + 0.03, height, 0.3), 0.14, 10, true);
    for (const offset of [-0.55, 0.55])
        mesh.tube('metalDark', at(offset - 0.02, height, 0.3), at(offset + 0.02, height, 0.3), 0.115, 10, true);
    for (const offset of [-0.7, 0.7])
        mesh.box('metalDark', at(offset - 0.03, height - 0.3, 0), at(offset + 0.03, height - 0.25, 0.3));
    mesh.tube('metalDark', at(0, height + 0.4, 0.3), at(0, height + 0.45, 0.3), 0.04, 8, true);
    mesh.tube('metalDark', at(0, height + 0.4, 0.3), at(0, height + 0.7, 0.3), 0.02, 5);
    const [wx, wy, wz] = at(0, height + 0.7, 0.3);
    mesh.torus(paint, [wx, wy, wz], 0.16, 0.014, { axis: 'y' });
    for (const angle of [0, Math.PI / 2])
        mesh.tube(
            paint,
            [wx + Math.cos(angle) * 0.16, wy, wz + Math.sin(angle) * 0.16],
            [wx - Math.cos(angle) * 0.16, wy, wz - Math.sin(angle) * 0.16],
            0.01,
            4,
        );
};

/** A pump set, motor along x: a green drum motor coupled to a volute casing with pipes rising from its two ports. */
export const addPumpUnit = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('boiler', [0, 0.6, 0]);
        const paint = random.pick(['paintGreen', 'paintBlue', 'metalPaint', 'paintYellow'] as const);
        mesh.box('concrete', [-1.0, 0, -0.45], [1.0, 0.2, 0.45]);
        mesh.tube(paint, [-0.9, 0.55, 0], [0.0, 0.55, 0], 0.32, 14, true);
        mesh.sphere('metalRust', [0.5, 0.5, 0], 0.4, 12);
        mesh.tube('metalRust', [0.5, 0.8, 0], [0.5, 2.2, 0], 0.1, 8);
        mesh.tube('metalRust', [0.7, 0.5, 0.3], [1.4, 1.2, 0.5], 0.08, 8);
        for (const x of [0.5, 1.4])
            mesh.cylinder(
                'metalDark',
                [x, x === 0.5 ? 0 : 0.5],
                0.14,
                [x === 0.5 ? 2.15 : 1.2, x === 0.5 ? 2.25 : 1.3],
                { segments: 10 },
            );
        mesh.box('metalDark', [-0.95, 0.2, -0.4], [0.95, 0.26, -0.3]);
        mesh.box('metalDark', [-0.95, 0.2, 0.3], [0.95, 0.26, 0.4]);
        mesh.cylinder('metalDark', [-0.92, 0], 0.2, [0.45, 0.65], { segments: 8, capped: false });
        mesh.box('plasticWhite', [-0.6, 0.78, -0.3], [-0.35, 0.86, -0.28], ['n']);
        mesh.box('metalDark', [-0.55, 0.88, -0.2], [-0.2, 0.98, 0.2]);
        mesh.tube('metalDark', [0.04, 0.55, 0], [0.18, 0.55, 0], 0.18, 10, true);
        mesh.tube('paintYellow', [0.08, 0.55, 0], [0.12, 0.55, 0], 0.2, 10, true);
        for (const x of [-0.8, 0.8])
            for (const z of [-0.38, 0.38]) mesh.cylinder('metalDark', [x, z], 0.03, [0.26, 0.3], { segments: 6 });
        for (const angle of [0, 1, 2, 3, 4, 5].map((bolt) => (bolt * Math.PI) / 3))
            mesh.cylinder('metalDark', [0.5 + Math.cos(angle) * 0.4, Math.sin(angle) * 0.4], 0.018, [0.5, 0.56], {
                segments: 5,
            });
        for (const rib of [-0.7, -0.5, -0.3, -0.1])
            mesh.cylinder('metalDark', [rib, 0], 0.335, [0.2, 0.9], { segments: 12, capped: false });
        context.addBoxCollider({ x0: -1.0, z0: -0.45, x1: 1.0, z1: 0.45 });
    });

/** A sluice gate across a channel along x, `width` wide: iron frame and slab, with a threaded stem and wheel above it. */
export const addSluiceGate = (context: ChunkContext, placement: PropPlacement, width = 3.2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        const raised = random.range(0, 0.6);
        for (const x of [-half, half]) mesh.box('metalRust', [x - 0.12, 0, -0.2], [x + 0.12, 3.2, 0.2]);
        mesh.box('metalRust', [-half, 3.0, -0.2], [half, 3.3, 0.2]);
        mesh.box('metalDark', [-half + 0.12, raised * 1.5 + 0.1, -0.06], [half - 0.12, raised * 1.5 + 2.2, 0.06]);
        for (const x of [-half + 0.12, half - 0.12]) mesh.box('metalDark', [x - 0.02, 0.2, -0.1], [x + 0.02, 3.0, 0.1]);
        for (let tooth = 0; tooth < 6; tooth++)
            mesh.box(
                'metalDark',
                [-0.03, raised * 1.5 + 0.35 + tooth * 0.3, 0.06],
                [0.03, raised * 1.5 + 0.45 + tooth * 0.3, 0.1],
            );
        for (const y of [raised * 1.5 + 0.7, raised * 1.5 + 1.5])
            mesh.box('metalRust', [-half + 0.12, y, 0.06], [half - 0.12, y + 0.08, 0.1]);
        mesh.box('metalDark', [-0.35, 3.3, -0.25], [0.35, 3.45, 0.25]);
        mesh.tube('metalDark', [0, 3.45, 0], [0, 3.55, 0], 0.1, 8, true);
        mesh.tube('chrome', [0, 2.3 + raised * 1.5, 0], [0, 3.6, 0], 0.03, 6);
        mesh.torus('metalRust', [0, 3.6, 0], 0.28, 0.025, { axis: 'y' });
        mesh.tube('metalRust', [-0.28, 3.6, 0], [0.28, 3.6, 0], 0.015, 4);
        mesh.tube('metalRust', [0, 3.6, -0.28], [0, 3.6, 0.28], 0.015, 4);
    });

/** A roof ventilator on its curb: a squat chimney with a spinning cowl, rust bleeding down its side. */
export const addRoofVent = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint = random.pick(['metalPaint', 'metalRust', 'machineWhite'] as const);
        mesh.box('concrete', [-0.5, 0, -0.5], [0.5, 0.3, 0.5]);
        mesh.cylinder(paint, [0, 0], 0.3, [0.3, 1.1], { segments: 12 });
        mesh.cylinder('metalDark', [0, 0], 0.34, [0.3, 0.36], { segments: 12 });
        mesh.cylinder('metalDark', [0, 0], 0.325, [1.04, 1.1], { segments: 12 });
        mesh.cylinder('metalDark', [0, 0], 0.07, [1.3, 1.36], { segments: 8 });
        mesh.box('metalDark', [-0.45, 0.3, -0.45], [0.45, 0.33, 0.45]);
        mesh.box('metalDark', [0.3, 0.3, -0.2], [0.55, 0.62, 0.2]);
        mesh.cylinder(paint, [0, 0], 0.5, [1.1, 1.3], { topRadius: 0.06, segments: 12 });
        context.addCircleCollider([0, 0], 0.5, { top: 1.3 });
    });
