import type { MaterialKey } from '../../materials/materialCatalog';
import { distanceToSegment, groundDistance, pointInPolygon } from '../../shared/geometry';
import { clamp, smoothstep } from '../../shared/math';
import { cross, lerp3, minus, unit } from '../../shared/vectors';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import type { Quad } from '../quads';
import type { Field } from '../sculpt/sdf';
import { valueNoise } from '../sculpt/sdf';
import type { SoilLayer } from '../soilLayers';
import { floorRelief, floorRolling, type RockGrain } from './rockRelief';

/**
 * The floor of a cave: the same rock as its walls, rising to meet them, never level for long, with grit lying where it
 * gathers. It is a {@link Relief} of the chunk's ground, so whatever stands or walks on it does so as on open land.
 */

/** How a cave's floor lies. */
export type FloorLie = {
    /** How much of its rise and fall it has: 1, if not said, and less where people levelled it or ice did. */
    strength?: number;
    /** The highest it stands over the floor plane, in metres. */
    highest?: number;
    /** A ground of its own lying over the rest within `outline`, as sand does round a lake, and low there. */
    shore?: { soil: MaterialKey; outline: readonly Vec2[] };
};

/** What the floor of a cave is drawn of, at the points and in the squares of a grid `count` cells a side, row by row. */
export type RockFloor = {
    count: number;
    layers: readonly SoilLayer[];
    /** The squares that lie wholly in the rock of the walls, where nobody sees them. */
    buried: readonly boolean[];
};

/** A side's opening through which a cave's floor runs on into the next: its middle and half its width along the edge. */
export type FloorMouth = { side: Side; middle: number; half: number };

/** Cells of a cave's floor along each side of a chunk: as fine as its rock is meshed. */
const floorCells = 64;

/** The lowest and the highest the floor of a cave lies from the floor plane, in metres. */
const lowest = -0.3;
const highest = 0.48;

/** How far in from an edge the floor is level, in metres, and how far in it has its whole lie: further by a door, for its leaf to swing over. */
const settling = { wall: [0, 0.8], mouth: [0, 1.8], opening: [1.2, 2.8] } as const;

/** How near the corner of a chunk, in metres, no floor runs on across its edge. */
const cornerMeters: Vec2 = [1.8, 2.8];

/** The height of the floor where it runs on over an edge, at a point of the world: never under the floor plane, as there may be a flood there. */
const runsOn = (wx: number, wz: number): number => Math.max(0, 0.08 + 0.6 * floorRolling(wx, wz));

/** How far from the rock the floor begins to rise to it, in metres, and how high it has risen there. */
const bank = { from: 1.1, height: 0.3 } as const;

/** How high a body's head is, and how close the rock over it may come before the floor stays down. */
const headroom = { height: 2, least: 0.05 } as const;

/** How far into the rock a corner of the floor lies before nobody can see it: a cell and a bit. */
const buriedBy = 0.3;

/** How far either side of its outline a shore thins out, in metres. */
const shoreMeters = 0.5;

/** How far a point lies inside `outline`, in metres, negative outside it. */
const insideBy = (outline: readonly Vec2[], point: Vec2): number => {
    const nearest = outline.reduce(
        (least, from, index) => Math.min(least, distanceToSegment(point, from, outline[(index + 1) % outline.length])),
        Number.POSITIVE_INFINITY,
    );
    return pointInPolygon(point, outline) ? nearest : -nearest;
};

/** `heights` on a grid `row` wide, each rounded off into those beside it, for no crease is sharper than its cells; the outermost stay. */
const rounded = (heights: readonly number[], row: number): number[] =>
    heights.map((height, index) => {
        const [i, j] = [index % row, Math.floor(index / row)];
        if (i === 0 || j === 0 || i === row - 1 || j === row - 1) return height;

        const beside = heights[index - 1] + heights[index + 1] + heights[index - row] + heights[index + row];
        const across =
            heights[index - row - 1] + heights[index - row + 1] + heights[index + row - 1] + heights[index + row + 1];
        return height / 4 + beside / 8 + across / 16;
    });

/** How much of a room's floor at an edge is the floor of the cave beyond as well, `along` that edge. */
const sharedAt = ({ middle, half }: FloorMouth, along: number, size: number): number =>
    smoothstep(half + 0.4, half - 0.8, Math.abs(along - middle)) *
    smoothstep(...cornerMeters, Math.min(along, size - along));

/**
 * Gives a cave the floor its `air` stands on: `grain` says what shaped it, `mouths` where it runs on into the next cave, as
 * the two work out alike from the world, and `rock` what it is. The zone's own floor lies in its hollows. It is level round
 * `level`, such as stairs.
 */
export const layRockFloor = (
    context: ChunkContext,
    air: Field,
    {
        grain,
        mouths,
        rock,
        level,
        lie,
    }: { grain: RockGrain; mouths: readonly FloorMouth[]; rock: MaterialKey; level: readonly Rect[]; lie: FloorLie },
): void => {
    const { size, info } = context;
    const [ox, oz] = context.origin;
    const shift = (info.worldSeed % 997) * 3.17;
    const strength = lie.strength ?? 1;
    const top = Math.min(highest, lie.highest ?? highest);
    // Under water it only rises, for a flood is as deep as anybody may stand in.
    const deepest = info.record.flood ? 0 : lowest;
    const step = size / floorCells;
    const row = floorCells + 1;
    const depthFrom = (side: Side, x: number, z: number) =>
        side === 'n' ? z : side === 's' ? size - z : side === 'w' ? x : size - x;
    const points = Array.from(
        { length: row * row },
        (_, index): Vec2 => [(index % row) * step, Math.floor(index / row) * step],
    );
    /** How far each point is from the rock at the height of a knee, negative in it. */
    const opens = points.map(([x, z]) => -air(x, 0.5, z));
    const { shore } = lie;
    const ashore = (point: Vec2): number =>
        shore ? smoothstep(-shoreMeters, shoreMeters, insideBy(shore.outline, point)) : 0;
    const heightAt = ([x, z]: Vec2, index: number): number => {
        const [wx, wz] = [x + ox + shift, z + oz];
        const open = opens[index];
        const risen =
            bank.height * smoothstep(bank.from, 0.05, open) * (0.75 + 0.5 * valueNoise(wx * 0.6, 4.4, wz * 0.6));
        const lain = (floorRelief(grain, wx, wz) + risen) * strength * (1 - 0.75 * ashore([x, z]));
        // Only where it would rise is there need to ask how close the rock hangs over it.
        const over = open > 0 && lain > headroom.least ? Math.max(0, -air(x, headroom.height, z)) : top;
        const own = clamp(lain, deepest, Math.min(top, headroom.least + over));
        let inward = 1;
        let shared = 0;
        for (const side of sides) {
            const depth = depthFrom(side, x, z);
            if (depth > settling.opening[1]) continue;

            const mouth = mouths.find((each) => each.side === side);
            const { kind } = info.edges[side].shape;
            const [from, to] = mouth ? settling.mouth : kind === 'wall' ? settling.wall : settling.opening;
            inward *= smoothstep(from, to, depth);
            if (mouth)
                shared = Math.max(
                    shared,
                    sharedAt(mouth, side === 'n' || side === 's' ? x : z, size) * (1 - smoothstep(from, to, depth)),
                );
        }
        // On the edge itself only what both caves work out alike is left.
        return own * inward + runsOn(wx, wz) * shared * (1 - inward);
    };
    for (const rect of level) context.flatten(rect);
    context.shapeGround(rounded(points.map(heightAt), row));
    const heights = points.map((point) => context.groundHeight(point));
    const inRock = points.map(([x, z], index) => opens[index] < 0 && air(x, heights[index] + 0.1, z) > buriedBy);
    const { floor } = info.zone.materials;
    const steepness = (index: number): number => {
        const [i, j] = [index % row, Math.floor(index / row)];
        const at = (column: number, line: number) =>
            heights[clamp(line, 0, floorCells) * row + clamp(column, 0, floorCells)];
        return Math.hypot(at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)) / (step * 2);
    };
    const grit = Float32Array.from(points, ([x, z], index) => {
        const patch = valueNoise((x + ox + shift) * 0.55 + 2.9, 6.1, (z + oz) * 0.55);
        return smoothstep(0.25, 0.75, 0.47 - heights[index] * 3.2 - steepness(index) * 1.5 + patch * 0.8);
    });
    const sand = Float32Array.from(points, ashore);
    const count = context.mesh.detail < 0.75 ? floorCells / 2 : floorCells;
    const stride = floorCells / count;
    const coarse = (index: number) => Math.floor(index / (count + 1)) * stride * row + (index % (count + 1)) * stride;
    const sampled = (covers: Float32Array) =>
        Float32Array.from({ length: (count + 1) ** 2 }, (_, index) => covers[coarse(index)]);
    context.rockFloor = {
        count,
        layers: [
            { soil: rock, covers: new Float32Array((count + 1) ** 2).fill(1) },
            ...(rock === floor ? [] : [{ soil: floor, covers: sampled(grit) }]),
            ...(shore ? [{ soil: shore.soil, covers: sampled(sand) }] : []),
        ],
        buried: Array.from({ length: count * count }, (_, index) => {
            const first = Math.floor(index / count) * (count + 1) + (index % count);
            return [first, first + 1, first + count + 1, first + count + 2].every((corner) => inRock[coarse(corner)]);
        }),
    };
};

/** How much of a floor's rise and fall a narrow way shows, how far at most, and how wide the squares it is drawn in are. */
const roughWay = { share: 0.5, most: 0.11, cell: 0.34, fades: 0.3 } as const;

/**
 * Draws the top of a narrow way over a drop as rock: `top` broken or swollen as its `grain` is, by a hand at most, so that
 * it is walked as the flat piece it stands for. It comes level at its `sides`, the first and third of its edges being
 * where the next piece goes on, or all `round`.
 */
export const layRoughRock = (
    context: ChunkContext,
    material: MaterialKey,
    top: Quad,
    grain: RockGrain,
    level: 'sides' | 'round' = 'sides',
): void => {
    const [ox, oz] = context.origin;
    const shift = (context.info.worldSeed % 997) * 3.17;
    const [a, b, c, d] = top;
    const [wide, long] = [Math.max(groundDistance(a, b), groundDistance(d, c)), groundDistance(a, d)];
    const [columns, rows] = [wide, long].map((length) => Math.max(1, Math.round(length / roughWay.cell)));
    const near = (share: number, length: number) =>
        smoothstep(0, Math.min(0.5, roughWay.fades / Math.max(length, 0.01)), Math.min(share, 1 - share));
    const at = (u: number, v: number): Vec3 => {
        const [x, y, z] = lerp3(lerp3(a, b, u), lerp3(d, c, u), v);
        const held = near(u, wide) * (level === 'round' ? near(v, long) : 1);
        const lift = floorRelief(grain, x + ox + shift, z + oz + y * 0.7) * roughWay.share;
        return [x, y + clamp(lift, -roughWay.most / 2, roughWay.most) * held, z];
    };
    const e = 0.04;
    const normalAt = (u: number, v: number): Vec3 => {
        const [u0, u1, v0, v1] = [Math.max(0, u - e), Math.min(1, u + e), Math.max(0, v - e), Math.min(1, v + e)];
        const normal = unit(cross(minus(at(u, v1), at(u, v0)), minus(at(u1, v), at(u0, v))));
        return normal[1] < 0 ? [-normal[0], -normal[1], -normal[2]] : normal;
    };
    for (let row = 0; row < rows; row++)
        for (let column = 0; column < columns; column++) {
            const corners = [
                [column, row],
                [column + 1, row],
                [column + 1, row + 1],
                [column, row + 1],
            ].map(([i, j]): Vec2 => [i / columns, j / rows]);
            context.mesh.smoothQuad(
                material,
                corners.map(([u, v]) => at(u, v)) as Quad,
                corners.map(([u, v]) => normalAt(u, v)) as Quad,
            );
        }
};
