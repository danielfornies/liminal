import type { MaterialKey } from '../../materials/materialCatalog';
import type { Axis, PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { addBareBulb, addGlow, behaviorOf, type FixtureState } from '../elements/lighting';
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
const faceQuad = (context: ChunkContext, material: MaterialKey, face: Face, along: Vec2, height: Vec2, off = 0.01) => {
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

/** Rows of windows up `face` from `firstFloor` to `top`, mostly dark, a few lit by someone still awake. */
export const addWindowRows = (
    context: ChunkContext,
    face: Face,
    along: Vec2,
    options: { firstFloor: number; top: number; lit: number },
): void => {
    const { random } = context;
    const spacing = 2.1;
    const columns = Math.max(1, Math.floor((along[1] - along[0]) / spacing));
    const margin = (along[1] - along[0] - (columns - 1) * spacing) / 2;
    for (let bottom = options.firstFloor; bottom + 1.8 < options.top; bottom += 3.2) {
        for (let column = 0; column < columns; column++) {
            const middle = along[0] + margin + column * spacing;
            const material = random.chance(options.lit) ? 'litWindow' : 'darkWindow';
            faceQuad(context, material, face, [middle - 0.5, middle + 0.5], [bottom, bottom + 1.4]);
        }
        // A ledge every few storeys catches the rain and breaks the façade's long climb.
        if (Math.round((bottom - options.firstFloor) / 3.2) % 3 === 0)
            faceBox(context, 'concrete', face, along, [bottom - 0.45, bottom - 0.2], [0, 0.22], [face.side]);
    }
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
    faceBox(
        context,
        'metalDark',
        face,
        [along[0] - 0.2, along[1] + 0.2],
        [heights[0] - 0.2, heights[1] + 0.2],
        [0, 0.5],
        [face.side],
    );
    const middle: Vec2 = [(along[0] + along[1]) / 2, (heights[0] + heights[1]) / 2];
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
};

/** A pair of pipes climbing `face` to `top`, bracketed to it. */
export const addPipeRiser = (context: ChunkContext, face: Face, along: number, top: number): void => {
    const { mesh } = context;
    for (const offset of [0, 0.32]) {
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
    }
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

/** An irregular sheet of rainwater on the paving: a puddle that mirrors whatever glows above it. */
export const addPuddle = (context: ChunkContext, center: Vec2, radius: number): void => {
    const { random, mesh } = context;
    const points = 9;
    const turn = random.range(0, Math.PI);
    const outline = Array.from({ length: points }, (_, index): Vec2 => {
        const angle = turn + (index / points) * Math.PI * 2;
        const reach = radius * random.range(0.65, 1.15);
        return [center[0] + Math.cos(angle) * reach, center[1] + Math.sin(angle) * reach * 0.7];
    });
    mesh.polygon('puddle', outline, 0.006);
};

/** A vent breathing steam: a rusted stack on a grating, a column of pale vapour rising from its mouth. */
export const addSteamVent = (context: ChunkContext, position: Vec2): void => {
    const { mesh } = context;
    const [x, z] = position;
    mesh.cylinder('metalRust', [x, z], 0.34, [0, 0.07], { segments: 12 });
    mesh.cylinder('grating', [x, z], 0.3, [0.07, 0.075], { segments: 12 });
    mesh.cylinder('metalRust', [x, z], 0.16, [0.07, 0.95], { segments: 10 });
    mesh.cylinder('metalDark', [x, z], 0.2, [0.95, 1], { segments: 10 });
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

/**
 * A food stall under a lit plastic awning, its back to +z: a counter with steaming pots, a strip of warm
 * bulbs, a small neon over the edge, and stools in front of it, which can be sat on.
 */
export const addFoodStall = (context: ChunkContext, placement: PropPlacement, stools = 3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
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
        for (const x of [-0.8, 0.5]) {
            mesh.cylinder('chrome', [x, -0.15], 0.24, [1, 1.3], { segments: 12 });
            mesh.cylinder('metalDark', [x, -0.15], 0.255, [1.3, 1.34], { segments: 12 });
        }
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
    addBareBulb(context, bulb, { material: 'sewerLamp', candela: 8, state });
};

/** A grating of flat bars over `rect` at `height`, a hair thick: footbridge decks and street grates. */
export const addGrating = (context: ChunkContext, rect: Rect, height: number, thickness = 0.08): void => {
    context.mesh.box('grating', [rect.x0, height - thickness, rect.z0], [rect.x1, height, rect.z1]);
};
