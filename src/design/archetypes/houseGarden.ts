import type { ChunkContext } from '../../construction/ChunkContext';
import { drawWindowFrame } from '../../construction/elements/surreal';
import type { DreamerPose } from '../../construction/props/dreamer/poses';
import { drawDreamerStatue } from '../../construction/props/dreamer/statue';
import { type Solid, valueNoise } from '../../construction/sculpt/sdf';
import { hedgeFringeAspect } from '../../materials/textures/wildTextures';
import { lerp } from '../../shared/math';
import { rectOf } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';

/**
 * The garden behind the house, seen only through the kitchen window and only by someone who ran from the statue of
 * the dreamer all the way: a lawn inside a clipped hedge, and the statue on it in its coat, looking in at the table
 * laid for breakfast. It fills the sealed strip between the house's east wall and the chunk's edge.
 */

/** The window: along the wall, and sill to head. Its rail runs above the eye, so it never crosses the statue's head. */
export const gardenWindow = { span: [7.8, 9.4] as Vec2, heights: [0.95, 2.12] as Vec2, panes: 3, rail: 0.84 };

/** Where the statue stands and which way it looks, in radians from +z: at the table, and the doorway past it. */
const watcher = { position: [11.9, 7.8] as Vec2, yaw: -1.22, pose: 'waiting' as DreamerPose };

const edge = 15.88;
const hedge = { thick: 0.85, height: 1.98 };
/** The shoots along the hedge's top: how tall they stand, rooted a little inside it, and how far behind its face. */
const shoots = { height: 0.136, sunk: 0.05, behind: [0.03, 0.14, 0.28] };
const lawnHeight = 0.02;
const skyInset = 0.3;
/** How the sky curves down: over how far in, by how much, how round its corners are, and in how many steps. */
const skyCurve = { run: 0.95, drop: 0.44, round: 1, steps: 10 };

/** How far the hedge has grown out past where it was clipped, at a point. */
const grownAt = (x: number, y: number, z: number): number =>
    0.09 * valueNoise(x * 1.6, y * 1.6, z * 1.6) + 0.03 * valueNoise(x * 5 + 3, y * 5, z * 5 + 5);

/** A clipped hedge along the garden's far side and both its ends, its faces uneven where it has grown out. */
const hedgeSolid = (west: number): Solid => {
    const { thick, height } = hedge;
    return {
        field: (x, y, z) => {
            const inward = Math.min(edge - x, z - (16 - edge), edge - z);
            return Math.max(inward - thick, y - height) * 0.9 - grownAt(x, y, z);
        },
        bounds: [
            [west, -0.1, 16 - edge],
            [edge, height + 0.2, edge],
        ],
    };
};

/** Shoots standing ragged along the hedge's top, in rows that rise and dip with it, so it ends in leaves. */
const addShoots = ({ mesh }: ChunkContext, west: number): void => {
    const rootAt = ([x, z]: Vec2) => hedge.height + grownAt(x, hedge.height, z) / 0.9 - shoots.sunk;
    const card = (from: Vec2, to: Vec2, facing: Vec3, along: Vec2) => {
        const [y0, y1] = [rootAt(from), rootAt(to)];
        const [u0, u1] = along.map((metres) => metres / (shoots.height * hedgeFringeAspect));
        mesh.quad(
            'hedgeFringe',
            [
                [from[0], y0, from[1]],
                [to[0], y1, to[1]],
                [to[0], y1 + shoots.height, to[1]],
                [from[0], y0 + shoots.height, from[1]],
            ],
            facing,
            [
                [u0, 0],
                [u1, 0],
                [u1, 1],
                [u0, 1],
            ],
        );
    };
    const row = (from: Vec2, to: Vec2, facing: Vec3, start: number) => {
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const cards = Math.ceil(length / 0.3);
        const at = (index: number): Vec2 => [lerp(from[0], to[0], index / cards), lerp(from[1], to[1], index / cards)];
        const along = (index: number) => start + (index / cards) * length;
        for (let i = 0; i < cards; i++) card(at(i), at(i + 1), facing, [along(i), along(i + 1)]);
    };
    for (const [index, behind] of shoots.behind.entries()) {
        const inset = 16 - edge + hedge.thick - behind;
        const [x, z0, z1] = [16 - inset, inset, 16 - inset];
        const start = index * 0.37;
        row([x, z0], [x, z1], [-1, 0, 0], start);
        row([west, z0], [x, z0], [0, 0, 1], start);
        row([west, z1], [x, z1], [0, 0, -1], start);
    }
};

/**
 * The sky over the garden: a ceiling that curves down behind the hedge on its three far sides, and round their
 * corners. A crease anywhere in it would gather shade and show as a line across the sky.
 */
const addSky = ({ mesh, ceilingHeight }: ChunkContext, west: number): void => {
    // It looks as far off wherever it stands, so it stands just inside the edge walls' mouldings.
    const [top, far, near] = [ceilingHeight - 0.02, edge - skyInset, 16 - edge + skyInset];
    mesh.level('skyAfar', rectOf(west, near, far, far), top, 'down');
    const { round, run, drop, steps } = skyCurve;
    /** The line round the three sides at one height, `inset` from them. */
    const lineAt = (inset: number): Vec2[] => {
        const corner = (centre: Vec2, start: number) =>
            Array.from({ length: steps + 1 }, (_, step): Vec2 => {
                const angle = start + (step / steps) * (Math.PI / 2);
                return [centre[0] + Math.cos(angle) * (round - inset), centre[1] + Math.sin(angle) * (round - inset)];
            });
        return [
            [west, near + inset],
            ...corner([far - round, near + round], -Math.PI / 2),
            ...corner([far - round, far - round], 0),
            [west, far - inset],
        ];
    };
    const levels = Array.from({ length: steps + 1 }, (_, step) => {
        const angle = (step / steps) * (Math.PI / 2);
        return { height: top - drop * (1 - Math.sin(angle)), line: lineAt(run * (1 - Math.cos(angle))) };
    });
    const [foot] = levels;
    const middle: Vec2 = [west, 8];
    for (const [below, above] of [
        [{ ...foot, height: 1 }, foot],
        ...levels.slice(1).map((level, i) => [levels[i], level]),
    ]) {
        for (let i = 0; i + 1 < below.line.length; i++) {
            const [[ax, az], [bx, bz]] = [below.line[i], below.line[i + 1]];
            const [[cx, cz], [dx, dz]] = [above.line[i + 1], above.line[i]];
            mesh.quad(
                'skyAfar',
                [
                    [ax, below.height, az],
                    [bx, below.height, bz],
                    [cx, above.height, cz],
                    [dx, above.height, dz],
                ],
                [middle[0] - ax, -1, middle[1] - az],
            );
        }
    }
};

/** The window itself, in the hole the wall leaves for it: its lining, its frame and the day it lets in. */
const addWindow = (context: ChunkContext, wall: number, half: number): void => {
    const { mesh } = context;
    const { span, heights } = gardenWindow;
    const [z0, z1] = span;
    const [y0, y1] = heights;
    const [inner, outer] = [wall - half, wall + half];
    const lining = 0.02;
    mesh.box('doorFrame', [inner, y0, z0], [outer, y1, z0 + lining]);
    mesh.box('doorFrame', [inner, y0, z1 - lining], [outer, y1, z1]);
    mesh.box('doorFrame', [inner, y1 - lining, z0], [outer, y1, z1]);
    mesh.box('doorFrame', [inner, y0, z0], [outer, y0 + lining, z1]);
    drawWindowFrame(mesh, (along, height, depth) => [inner - depth, height, along], gardenWindow);
    // No pane is drawn: a lamp's glint on one would sit in the middle of the garden and give it away as a picture.
    // The window still stops a body, and no lamp's light passes it, so each side has its own.
    context.addSegmentCollider([wall, z0], [wall, z1], half, { bottom: 0, top: context.ceilingHeight });
    context.addLight([inner - 1.2, (y0 + y1) / 2, (z0 + z1) / 2], {
        color: 0xd6e6ff,
        candela: (z1 - z0) * (y1 - y0) * 2,
        behavior: steadyLight,
    });
};

/** The garden and the window onto it, in the house's east wall at `wall`, `half` as thick each way. */
export const addGarden = (context: ChunkContext, wall: number, half: number): void => {
    const { mesh, ceilingHeight } = context;
    const { echo } = context.info;
    const west = wall + half;
    addWindow(context, wall, half);
    const garden = rectOf(west, 16 - edge, edge, edge);
    mesh.level('grass', garden, lawnHeight);
    addSky(context, west);
    // Neither the hedge nor the figure is ever nearer than across the glass, so neither is drawn finer for it.
    mesh.withoutRefinement(() => {
        addShoots(context, west);
        mesh.sculpture('clippedHedge', 'houseGarden:hedge', 0.16, () => hedgeSolid(west));
        mesh.withFrame(
            { position: watcher.position, turns: 0, pose: { yaw: watcher.yaw } },
            () => drawDreamerStatue(mesh, watcher.pose, { wear: echo?.worn, split: echo?.split, gone: echo?.gone }),
            lawnHeight,
        );
    });
    context.addDaylight(rectOf(west + 0.6, 3.5, edge - 1.2, 13), ceilingHeight);
    // Daylight alone comes from everywhere, so the sun shines in from one side to give the figure its shape.
    const [x, z] = watcher.position;
    context.addFloodlight([x + 0.4, ceilingHeight - 0.1, z - 5.4], [x, 1.1, z], {
        spread: 1.1,
        color: 0xfff0d2,
        candela: 130,
        behavior: steadyLight,
    });
};
