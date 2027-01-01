import { worldConfig } from '../../design/worldConfig';
import { middleOfSpan } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side, ZoneId } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf, wallFacePoint } from '../edgeFrame';
import type { SlotInput } from '../MeshBatcher';
import { edgeDoorway, edgeOpeningLevel, edgeOpeningTop, edgeWallHeight } from '../walls';
import { casingExtent } from './casings';
import { alongToFaceX, drawInWallFrame, extrudeOutline } from './facadeSite';
import { addGlow } from './lighting';

/** The way in a sign hangs over: `span` along the wall's face, from its `foot` to the `head` of its frame. */
type Entrance = { context: ChunkContext; side: Side; span: Vec2; foot: number; head: number };

/** The panes of a fanlight. */
const fanPanes = 7;

/** How far out of the wall a sign starts, clear of whatever front the wall wears. */
const front = 0.2;

/** Lights the ground before the way in, `depth` metres out of the wall. */
const lightOf = ({ side, span, head }: Entrance, depth: number, candela: number) => {
    const middle = Math.min(worldConfig.chunkSize - 1, Math.max(1, alongToFaceX(side, middleOfSpan(span))));
    return { lightPosition: wallFacePoint(side, middle, head + 0.1, depth), candela };
};

/** Evenly spaced points from `from` to `to`, near `spacing` metres apart. */
const spaced = ([from, to]: Vec2, spacing: number): number[] => {
    const count = Math.max(1, Math.round((to - from) / spacing));
    return Array.from({ length: count + 1 }, (_, index) => from + ((to - from) * index) / count);
};

/** The points round a way in, up one jamb, along its head and down the other, `reach` metres off it. */
const roundTheWay = ({ span, foot, head }: Entrance, reach: number, spacing: number): Vec2[] => {
    const [x0, x1, top] = [span[0] - reach, span[1] + reach, head + reach];
    return [
        ...spaced([foot + 0.3, top], spacing).map((y): Vec2 => [x0, y]),
        ...spaced([x0, x1], spacing)
            .slice(1, -1)
            .map((x): Vec2 => [x, top]),
        ...spaced([top, foot + 0.3], spacing).map((y): Vec2 => [x1, y]),
    ];
};

/** A hotel's canopy: a brass-edged roof out over the pavement on two rods, its underside set with bulbs. */
const hangCanopy = (entrance: Entrance): void => {
    const { context, span, head } = entrance;
    const { mesh } = context;
    const [x0, x1] = [span[0] - 0.5, span[1] + 0.5];
    const [bottom, top, out] = [head + 0.12, head + 0.42, 1.7];
    mesh.box('darkPaint', [x0, bottom, 0], [x1, top, out]);
    for (const y of [bottom, top - 0.04]) {
        mesh.box('brass', [x0 - 0.02, y, out], [x1 + 0.02, y + 0.04, out + 0.025]);
        for (const [a, b] of [
            [x0 - 0.025, x0],
            [x1, x1 + 0.025],
        ])
            mesh.box('brass', [a, y, 0], [b, y + 0.04, out]);
    }
    for (const x of [x0 + 0.25, x1 - 0.25])
        mesh.tube(
            'brass',
            [x, top, out - 0.15],
            [x, Math.min(top + 1.1, edgeWallHeight(context, entrance.side)), 0],
            0.018,
            5,
        );
    addGlow(context, 'bulbWarm', lightOf(entrance, 1.1, 9), (slot) => {
        for (const x of spaced([x0 + 0.2, x1 - 0.2], 0.4))
            for (const z of [0.45, 0.95, 1.45]) mesh.sphere(slot, [x, bottom - 0.015, z], 0.035, 6);
    });
};

/** A club's: one red tube round the door, and nothing else. */
const traceDoor = (entrance: Entrance): void => {
    const { context } = entrance;
    const [x0, x1, top] = [entrance.span[0] - 0.14, entrance.span[1] + 0.14, entrance.head + 0.14];
    const corners: Vec2[] = [
        [x0, entrance.foot + 0.05],
        [x0, top],
        [x1, top],
        [x1, entrance.foot + 0.05],
    ];
    addGlow(context, 'neonRed', lightOf(entrance, 0.9, 7), (slot) => {
        for (let index = 0; index + 1 < corners.length; index++)
            context.mesh.tube(slot, [...corners[index], front], [...corners[index + 1], front], 0.022, 5);
    });
};

/** An arcade's: bulbs run round the way in, every fourth one lit in turn. */
const runBulbs = (entrance: Entrance): void => {
    const { context } = entrance;
    const { mesh } = context;
    const bulbs = roundTheWay(entrance, 0.16, 0.21);
    const [x0, x1, top] = [entrance.span[0] - 0.16, entrance.span[1] + 0.16, entrance.head + 0.16];
    mesh.box('darkPaint', [x0 - 0.09, entrance.foot, 0], [x0 + 0.07, top + 0.09, front]);
    mesh.box('darkPaint', [x1 - 0.07, entrance.foot, 0], [x1 + 0.09, top + 0.09, front]);
    mesh.box('darkPaint', [x0 + 0.07, top - 0.07, 0], [x1 - 0.07, top + 0.09, front]);
    for (let phase = 0; phase < 3; phase++)
        addGlow(
            context,
            'neonAmber',
            {
                behavior: { kind: 'blink', periodSeconds: 1.2, duty: 0.6, phase: 1 - phase / 3 },
                ...(phase === 0 ? { ...lightOf(entrance, 1.2, 9), behavior: steadyLight } : {}),
            },
            (slot) => {
                for (const [index, [x, y]] of bulbs.entries())
                    if (index % 3 === phase) mesh.sphere(slot, [x, y, front + 0.02], 0.055, 6);
            },
        );
};

/** A car park's: a striped bar on two chains, the height of what may pass, under a lit box with an arrow down. */
const hangHeightBar = (entrance: Entrance): void => {
    const { context, span, head } = entrance;
    const { mesh } = context;
    const middle = middleOfSpan(span);
    const [bar, out] = [head + 0.08, 0.75];
    const stripes = spaced([span[0] - 0.1, span[1] + 0.1], 0.3);
    for (let index = 0; index + 1 < stripes.length; index++)
        mesh.box(
            index % 2 ? 'darkPaint' : 'hazardYellow',
            [stripes[index], bar, out - 0.05],
            [stripes[index + 1], bar + 0.12, out + 0.05],
        );
    for (const x of [span[0] + 0.2, span[1] - 0.2]) {
        mesh.box('metalDark', [x - 0.03, bar + 0.62, 0], [x + 0.03, bar + 0.68, out + 0.05]);
        mesh.tube('metalDark', [x, bar + 0.12, out], [x, bar + 0.62, out], 0.012, 4);
    }
    const [low, half] = [bar + 0.2, 0.36];
    mesh.box('metalDark', [middle - half - 0.05, low - 0.05, 0], [middle + half + 0.05, low + 2 * half + 0.05, front]);
    addGlow(context, 'neonWhite', lightOf(entrance, 1, 6), (slot) => {
        const line = (from: Vec2, to: Vec2) => mesh.tube(slot, [...from, front + 0.02], [...to, front + 0.02], 0.03, 4);
        line([middle, low + 0.62], [middle, low + 0.1]);
        line([middle - 0.2, low + 0.3], [middle, low + 0.1]);
        line([middle + 0.2, low + 0.3], [middle, low + 0.1]);
    });
};

/** A furniture store's: its orange plate, a chair drawn on it in one white line. */
const hangChair = (entrance: Entrance): void => {
    const { context, span, head } = entrance;
    const { mesh } = context;
    const middle = middleOfSpan(span);
    const low = head + 0.12;
    mesh.box('signOrange', [middle - 0.75, low, 0], [middle + 0.75, low + 1, front]);
    const strokes: [Vec2, Vec2][] = [
        [
            [-0.22, 0.88],
            [-0.22, 0.12],
        ],
        [
            [-0.22, 0.48],
            [0.24, 0.48],
        ],
        [
            [0.24, 0.48],
            [0.24, 0.12],
        ],
    ];
    addGlow(context, 'neonWhite', lightOf(entrance, 1, 7), (slot) => {
        for (const [from, to] of strokes)
            mesh.tube(
                slot,
                [middle + from[0], low + from[1], front + 0.02],
                [middle + to[0], low + to[1], front + 0.02],
                0.028,
                4,
            );
    });
};

/** A house of flats': the fanlight over its street door, seven panes of old glass with the light of the stair behind them. */
const lightFan = (entrance: Entrance): void => {
    const { context, span, head } = entrance;
    const { mesh } = context;
    const middle = middleOfSpan(span);
    const [foot, half, rise] = [head + 0.1, 0.62, 0.5];
    const rim = (scale: number): Vec2[] =>
        Array.from({ length: fanPanes + 1 }, (_, index) => {
            const angle = Math.PI * (1 - index / fanPanes);
            return [middle + Math.cos(angle) * half * scale, foot + Math.sin(angle) * rise * scale];
        });
    extrudeOutline(mesh, 'limestone', rim(1.2), [0, front - 0.06]);
    mesh.box('limestone', [middle - half * 1.3, foot - 0.09, 0], [middle + half * 1.3, foot, front], []);
    addGlow(context, 'litWindow', lightOf(entrance, 0.9, 4.5), (slot) => {
        const points = rim(1);
        for (let pane = 0; pane < fanPanes; pane++)
            mesh.triangle(
                slot,
                [
                    [middle, foot, front - 0.05],
                    [...points[pane + 1], front - 0.05],
                    [...points[pane], front - 0.05],
                ],
                [0, 0, 1],
            );
    });
    for (const [x, y] of rim(1))
        mesh.tube('paintCream', [middle, foot + 0.01, front - 0.04], [x, y, front - 0.04], 0.014, 4);
};

/** The metro's: a white globe on an iron arm at either side of the way down, and an empty lozenge between them. */
const lightGlobes = (entrance: Entrance): void => {
    const { context, span, head } = entrance;
    const { mesh } = context;
    const middle = middleOfSpan(span);
    const y = head + 0.42;
    for (const x of [span[0] - 0.12, span[1] + 0.12])
        mesh.tube('metalDark', [x, y - 0.24, 0], [x, y - 0.24, 0.42], 0.022, 6);
    addGlow(context, 'litWindow', lightOf(entrance, 1, 9), (slot) => {
        for (const x of [span[0] - 0.12, span[1] + 0.12]) mesh.sphere(slot, [x, y - 0.04, 0.42], 0.19, 14);
    });
    for (const [material, reach, out] of [
        ['metalDark', 0.46, front],
        ['paintRed', 0.42, front + 0.006],
        ['enamelCream', 0.26, front + 0.012],
    ] as const)
        mesh.quad(
            material,
            [
                [middle - reach, y, out],
                [middle, y - reach * 0.8, out],
                [middle + reach, y, out],
                [middle, y + reach * 0.8, out],
            ],
            [0, 0, 1],
        );
};

/** The buildings that say what they are to the street, and how each does. None of them says it in words. */
const entranceSigns: Partial<Record<ZoneId, EntranceSign>> = {
    hotel: { hang: hangCanopy, rise: 1.5 },
    club: { hang: traceDoor, rise: 0.2 },
    arcade: { hang: runBulbs, rise: 0.3 },
    parking: { hang: hangHeightBar, rise: 1 },
    furnitureStore: { hang: hangChair, rise: 1.15 },
    metro: { hang: lightGlobes, rise: 0.9 },
    // Blocks of flats stand out in the waste ground too.
    flats: { hang: lightFan, rise: 0.75, also: 'field' },
};

/** A bar's: a glass drawn in light, filled nearly to the top. */
const pourGlass = (entrance: Entrance): void => {
    const { context, span, head } = entrance;
    const { mesh } = context;
    const [middle, low, out] = [middleOfSpan(span), head + 0.12, front + 0.02];
    const line = (slot: SlotInput, points: readonly Vec2[]) => {
        for (let index = 0; index + 1 < points.length; index++)
            mesh.tube(
                slot,
                [middle + points[index][0], low + points[index][1], out],
                [middle + points[index + 1][0], low + points[index + 1][1], out],
                0.02,
                5,
            );
    };
    addGlow(context, 'neonWhite', lightOf(entrance, 0.9, 5), (slot) => {
        line(slot, [
            [-0.17, 0.62],
            [-0.12, 0.02],
            [0.12, 0.02],
            [0.17, 0.62],
        ]);
        line(slot, [
            [-0.16, 0.52],
            [-0.08, 0.57],
            [0, 0.51],
            [0.08, 0.57],
            [0.16, 0.52],
        ]);
    });
    addGlow(context, 'neonAmber', {}, (slot) => {
        for (const y of [0.12, 0.24, 0.36])
            line(slot, [
                [-0.11 - y / 14, y],
                [0.11 + y / 14, y],
            ]);
    });
};

/** What lies down a stair: four steps going down, drawn in one line on a dark plate. */
const drawStepsDown = (entrance: Entrance): void => {
    const { context, span, head } = entrance;
    const { mesh } = context;
    const [middle, low] = [middleOfSpan(span), head + 0.12];
    mesh.box('metalDark', [middle - 0.44, low, 0], [middle + 0.44, low + 0.66, front]);
    addGlow(context, 'neonWhite', lightOf(entrance, 0.9, 5), (slot) => {
        const [wide, high] = [0.17, 0.12];
        for (let step = 0; step < 4; step++) {
            const [x, y] = [middle - 0.34 + step * wide, low + 0.56 - step * high];
            mesh.tube(slot, [x, y, front + 0.02], [x + wide, y, front + 0.02], 0.018, 4);
            mesh.tube(slot, [x + wide, y, front + 0.02], [x + wide, y - high, front + 0.02], 0.018, 4);
        }
    });
};

type EntranceSign = { hang: (entrance: Entrance) => void; rise: number; also?: ZoneId };

const stepsDown: EntranceSign = { hang: drawStepsDown, rise: 0.8 };

/** The signs of the buildings among the villas (`design/villaBuildings.ts`), where they are not those the same places have in town. */
const signsAmongVillas: Partial<Record<ZoneId, EntranceSign>> = {
    arcade: { hang: pourGlass, rise: 0.8 },
    club: stepsDown,
    service: stepsDown,
    poolrooms: stepsDown,
};

/** The outdoor places whose blocks hold buildings to walk through. */
const streets: ReadonlySet<ZoneId> = new Set(['street', 'alley', 'megablock']);

/** Hangs the sign of the building beyond `side` over the way into it, where the street has room for one. */
export const hangEntranceSign = (context: ChunkContext, side: Side): void => {
    const { shape, neighbor } = context.info.edges[side];
    const isAmongVillas = !!context.info.villaBuildings?.[side];
    const sign = (isAmongVillas && signsAmongVillas[neighbor.zone]) || entranceSigns[neighbor.zone];
    const { zone } = context.info.record;
    if (!sign || !(streets.has(zone) || isAmongVillas || sign.also === zone) || shape.kind === 'open') return;

    const open = openSpanOf(shape);
    if (!open || context.builtOver.has(side)) return;

    const doorway = edgeDoorway(context, side);
    const casing = doorway ? casingExtent(context, doorway) : { reach: 0, rise: 0 };
    const [a, b] = open.map((along) => alongToFaceX(side, along));
    const span: Vec2 = [Math.min(a, b) - casing.reach, Math.max(a, b) + casing.reach];
    const head = edgeOpeningTop(context, side) + casing.rise;
    if (head + sign.rise > edgeWallHeight(context, side)) return;

    drawInWallFrame(context.mesh, side, 0, () =>
        sign.hang({ context, side, span, foot: edgeOpeningLevel(context, side), head }),
    );
};
