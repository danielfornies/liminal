import { ExtrudeGeometry, Matrix4, Path, Shape, Vector2 } from 'three';
import type { MaterialKey } from '../../materials/materialCatalog';
import { polar } from '../../shared/geometry';
import {
    type Lancet,
    pointedArch,
    type Roundel,
    type WindowDesign,
    type WindowPalette,
    windowOpenings,
} from '../../shared/windowDesign';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { archHead } from './facadeSite';

/** The glass of each palette. */
const glassOf = {
    ember: 'glassEmber',
    jewel: 'glassJewel',
    sunset: 'glassSunset',
    tide: 'glassTide',
    pearl: 'glassPearl',
    night: 'glassNight',
    verdant: 'glassVerdant',
} as const satisfies Record<WindowPalette, MaterialKey>;

/** How far the stone of a window stands out of the wall, and how far back in it the glass lies. */
const plateDepth = 0.26;
const glassDepth = 0.05;

/** Stone left round a window's openings, inside its moulding. */
const surround = 0.16;

const lancetOutline = ({ middle, half, foot, spring, head }: Lancet, segments: number): Vec2[] => [
    [middle - half, foot],
    ...archHead(head, [middle - half, middle + half], spring, segments),
    [middle + half, foot],
];

const roundelOutline = ({ center: [x, y], radius }: Roundel, segments: number): Vec2[] =>
    Array.from({ length: segments }, (_, index): Vec2 => {
        const angle = (index / segments) * Math.PI * 2;
        return polar([x, y], angle, radius);
    });

/** The outline of the stone round the window: a pointed arch over tracery, a shouldered round one over tiers. */
const frameOutline = ({ style, width, height }: WindowDesign, segments: number): Vec2[] => {
    const half = width / 2 + surround;
    const top = height + surround;
    const span: Vec2 = [-half, half];
    const head =
        style === 'tracery'
            ? archHead('pointed', span, top - half * pointedArch.rise, segments)
            : archHead('round', span, top - half, segments);
    return [[-half, -surround], ...head, [half, -surround]];
};

const pointsOf = (outline: readonly Vec2[]): Vector2[] => outline.map(([x, y]) => new Vector2(x, y));

/** A pane filling `outline`, a convex one, its glass laid over the whole window so each piece shows its own part of it. */
const drawPane = (
    context: ChunkContext,
    glass: MaterialKey,
    outline: readonly Vec2[],
    { width, height }: WindowDesign,
) => {
    // Less than a window's usual width shows less than the whole sheet, so its pieces keep their size.
    const sheet = Math.max(width, 4.4);
    const corner = ([x, y]: Vec2): Vec3 => [x, y, glassDepth];
    const uv = ([x, y]: Vec2): Vec2 => [0.5 + x / sheet, y / height];
    for (let index = 1; index + 1 < outline.length; index++) {
        const [a, b, c] = [outline[0], outline[index], outline[index + 1]];
        if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) < 1e-6) continue;

        context.mesh.triangle(glass, [corner(a), corner(b), corner(c)], [0, 0, 1], [uv(a), uv(b), uv(c)]);
    }
};

/** The spokes of a great rose, petals of glass between them, and the ring round its eye. */
const drawSpokes = (context: ChunkContext, { center: [x, y], radius }: Roundel, stone: MaterialKey): void => {
    const { mesh } = context;
    const petals = radius > 0.9 ? 12 : 6;
    const eye = radius * 0.24;
    for (let spoke = 0; spoke < petals; spoke++) {
        const angle = ((spoke + 0.5) / petals) * Math.PI * 2;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        mesh.tube(stone, [x + cos * eye, y + sin * eye, 0.12], [x + cos * radius, y + sin * radius, 0.12], 0.045, 5);
    }
    mesh.torus(stone, [x, y, 0.12], eye, 0.05, { axis: 'z' });
};

/**
 * A great window of coloured glass, the middle of its sill at the current frame's origin and its z out of the
 * wall's face: a plate of stone cut through by lancets and roundels, a roll moulding round it, the day burning
 * behind the glass. It throws its shape across the room in its colours (`ChunkContext.addWindowLight`).
 */
export const addStainedWindow = (
    context: ChunkContext,
    design: WindowDesign,
    options: { palette: WindowPalette; stone: MaterialKey; sill: number; x?: number; reach?: number },
): void => {
    const { mesh } = context;
    const { stone, sill } = options;
    const x = options.x ?? 0;
    const segments = mesh.segments(10, 6);
    const { lancets, roundels } = windowOpenings(design);
    const openings = [
        ...lancets.map((lancet) => lancetOutline(lancet, segments)),
        ...roundels.map((roundel) => roundelOutline(roundel, mesh.segments(roundel.radius > 0.5 ? 24 : 12, 8))),
    ];
    const frame = frameOutline(design, mesh.segments(18, 8));
    mesh.withFrame(
        { position: [x, 0], turns: 0 },
        () => {
            for (const outline of openings) drawPane(context, glassOf[options.palette], outline, design);
            const plate = new Shape(pointsOf(frame));
            plate.holes.push(...openings.map((outline) => new Path(pointsOf(outline))));
            mesh.geometry(
                stone,
                new ExtrudeGeometry(plate, { depth: plateDepth, bevelEnabled: false }),
                new Matrix4(),
                'planar',
            );
            for (let index = 0; index + 1 < frame.length; index++) {
                const [a, b] = [frame[index], frame[index + 1]];
                mesh.tube(stone, [a[0], a[1], plateDepth], [b[0], b[1], plateDepth], 0.1, 6);
            }
            for (const roundel of roundels) if (roundel.radius > 0.6) drawSpokes(context, roundel, stone);
            const half = design.width / 2 + surround;
            mesh.box(stone, [-half - 0.14, -surround - 0.16, 0], [half + 0.14, -surround, plateDepth + 0.16], ['n']);
            context.addWindowLight(design, [0, 0, 0.02], options.palette, options.reach);
        },
        sill,
    );
};

/** The widest `tracery` a window `height` tall can carry, its lancets still taller than its arch. */
export const widestTracery = (height: number): number => height * 0.86;

/** The glass of a wheel is cut from a sheet as tall as this, so its pieces are the size of the windows' own. */
const wheelSheet = 8;

/**
 * A wheel of coloured glass and stone spokes on the wall, its middle `height` up the current frame, whose z runs
 * out of the wall's face.
 */
export const drawGlassWheel = (context: ChunkContext, height: number, radius: number, stone: MaterialKey): void => {
    const { mesh } = context;
    const middle: Vec2 = [0, wheelSheet / 2];
    const wheel: Roundel = { center: middle, radius };
    mesh.withFrame(
        { position: [0, 0], turns: 0 },
        () => {
            const outline = roundelOutline(wheel, mesh.segments(32, 16));
            drawPane(context, 'glassJewel', outline, {
                style: 'tracery',
                width: radius * 2,
                height: wheelSheet,
                lights: 1,
            });
            drawSpokes(context, wheel, stone);
            for (const [ring, girth] of [
                [1, 0.14],
                [0.62, 0.05],
            ])
                mesh.torus(stone, [middle[0], middle[1], 0.1], radius * ring, girth, { axis: 'z' });
        },
        height - middle[1],
    );
};
