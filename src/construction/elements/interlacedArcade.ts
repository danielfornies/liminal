import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp } from '../../shared/math';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import type { Quad } from '../quads';

/**
 * The arcade of a cloister on the coast of Amalfi, Arab as much as Norman: twin columns on a low wall, and over them bands
 * of plaster that spring from every pair, cross one another and go on crossing, so that the arches between the columns come
 * to a point and the wall over them is a net of sunk lozenges.
 */

/** Metres from one pair of columns to the next. */
export const arcadePitch = 1.25;

const shape = {
    /** The low wall the columns stand on, and how high the bands spring. */
    wall: 0.62,
    spring: 2.2,
    /** How thick the wall over the columns is, with its bands and in its lozenges, either way from its middle. */
    band: 0.3,
    sunk: 0.17,
    /** How wide a band is, and how far apart a pair's two columns stand from the arcade's middle. */
    width: 0.2,
    pair: 0.17,
    radius: 0.085,
} as const;

/** How far out from its columns a band climbs as an arc, before it runs on at a slant, as a share of the pitch. */
const arcShare = 2 * (1 - Math.SQRT1_2);

/** How high over its springing a band stands, so many metres out from the pair of columns it sprang from. */
const climb = (out: number): number => {
    const radius = 2 * arcadePitch;
    const arc = arcShare * arcadePitch;
    if (out <= arc) return Math.sqrt(Math.max(0, radius ** 2 - (radius - out) ** 2));
    return radius * Math.SQRT1_2 + (out - arc);
};

/** How high over the springing the bands cross for the third time, where the net is closed off. */
export const arcadeNet = climb(arcadePitch * 1.5);

/** How high over the floor the point of an arch stands. */
export const arcadeCrown = shape.spring + climb(arcadePitch / 2);

export type InterlacedArcadeOptions = {
    /** How many arches. */
    bays: number;
    /** The arches with no low wall under them, to walk in by. */
    ways?: readonly number[];
    /** How high the wall goes on over the net; without it the net's own zigzag is its top. */
    top?: number;
    /** What is left of it: the height it stands to at a point along it, where it has come down. */
    left?: (along: number) => number;
    material?: MaterialKey;
    column?: MaterialKey;
    /** Strings of small bulbs wound up the columns on this side of it. */
    strung?: 1 | -1;
};

/** The two faces of a wall and what closes it underneath, between two points of its lower edge and two of its upper. */
const drawPiece = (
    { mesh }: ChunkContext,
    material: MaterialKey,
    [from, to]: Vec2,
    { low, high, half }: { low: Vec2; high: Vec2; half: number },
): void => {
    if (high[0] - low[0] < 0.01 && high[1] - low[1] < 0.01) return;

    const point = (at: 0 | 1, up: number, side: number): Vec3 => [at ? to : from, up, side * half];
    for (const side of [1, -1])
        mesh.quad(
            material,
            [point(0, low[0], side), point(1, low[1], side), point(1, high[1], side), point(0, high[0], side)],
            [0, 0, side],
        );
    const run = to - from;
    for (const [[start, end], up] of [
        [low, -1],
        [high, 1],
    ] as const) {
        const fall = end - start;
        const length = Math.hypot(run, fall) || 1;
        const quad: Quad = [point(0, start, 1), point(1, end, 1), point(1, end, -1), point(0, start, -1)];
        mesh.quad(material, quad, [(-fall / length) * up, (run / length) * up, 0]);
    }
};

/** One column of a pair on its base, under a cushion of a capital, with a string of lights wound up it or not. */
const drawColumn = (context: ChunkContext, material: MaterialKey, [x, z]: Vec2, strung: boolean): void => {
    const { mesh } = context;
    const { wall, spring, radius } = shape;
    const top = spring - 0.24;
    mesh.lathe(
        material,
        [x, wall, z],
        [
            [radius * 1.55, 0],
            [radius * 1.55, 0.07],
            [radius * 1.15, 0.12],
            [radius, 0.18],
            [radius * 0.94, top - wall - 0.06],
            [radius * 1.15, top - wall - 0.02],
            [radius * 1.7, top - wall + 0.13],
            [radius * 1.75, top - wall + 0.24],
        ],
        10,
    );
    if (!strung) return;

    const turns = 7;
    const steps = turns * 5;
    const at = (step: number): Vec3 => {
        const angle = (step / steps) * turns * Math.PI * 2;
        return [
            x + Math.cos(angle) * (radius + 0.012),
            wall + 0.2 + (step / steps) * (top - wall - 0.3),
            z + Math.sin(angle) * (radius + 0.012),
        ];
    };
    for (let step = 0; step < steps; step++) mesh.tube('paintCream', at(step), at(step + 1), 0.005, 3);
    for (let step = 1; step < steps; step += 3)
        mesh.sphere({ material: 'bulbWarm', animation: steadyLight }, at(step), 0.012, 4);
};

/**
 * Raises an interlaced arcade along x from the placement's own origin, `bays` arches long. Its low wall stops a body but
 * where a way goes through, and its columns stop one everywhere.
 */
export const addInterlacedArcade = (
    context: ChunkContext,
    placement: PropPlacement,
    {
        bays,
        ways = [],
        top,
        left = () => Number.POSITIVE_INFINITY,
        material = 'conventStone',
        column = 'limestone',
        strung,
    }: InterlacedArcadeOptions,
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const { wall, spring, band, sunk, width, pair, radius } = shape;
        const length = bays * arcadePitch;
        const steps = mesh.detail < 0.75 ? 6 : 10;
        const step = arcadePitch / 2 / steps;
        /** How high the net stands at a point along it: a point over every pair of columns. */
        const net = (along: number): number => {
            const off = Math.abs(along / arcadePitch - Math.round(along / arcadePitch)) * arcadePitch;
            return spring + arcadeNet + arcadePitch / 2 - off + width * 0.6;
        };
        const whole = (along: number): number => Math.min(top ?? net(along), left(along));
        const rounds = bays * 2 * steps;
        for (let piece = 0; piece < rounds; piece++) {
            const [from, to] = [piece * step, (piece + 1) * step];
            const opens = (along: number) => {
                const past = along % arcadePitch;
                return spring + climb(Math.min(past, arcadePitch - past));
            };
            // Read just inside the piece, so that the last point of an arch is not the first of the next.
            const low: Vec2 = [opens(from + 1e-4), opens(to - 1e-4)];
            const high: Vec2 = [whole(from), whole(to)];
            if (high[0] <= low[0] || high[1] <= low[1]) continue;

            const isOver = top !== undefined && low[0] > spring + arcadeNet;
            drawPiece(context, material, [from, to], { low, high, half: isOver ? band : sunk });
        }
        // The wall over the net stands out as far as its bands do.
        if (top !== undefined)
            for (let piece = 0; piece < bays * 2; piece++) {
                const [from, to] = [(piece * arcadePitch) / 2, ((piece + 1) * arcadePitch) / 2];
                const start: Vec2 = [net(from), net(to)];
                const end: Vec2 = [Math.min(top, left(from)), Math.min(top, left(to))];
                if (end[0] > start[0] && end[1] > start[1])
                    drawPiece(context, material, [from, to], { low: start, high: end, half: band });
            }
        for (let foot = 0; foot <= bays; foot++)
            for (const way of [1, -1]) {
                const reach = arcadePitch * 2;
                const count = steps * 4;
                for (let piece = 0; piece < count; piece++) {
                    const outs = [(piece / count) * reach, ((piece + 1) / count) * reach];
                    const [from, to] = outs.map((out) => foot * arcadePitch + way * out);
                    if (Math.min(from, to) < -1e-6 || Math.max(from, to) > length + 1e-6) break;

                    const lows = outs.map((out) => spring + climb(out));
                    const highs = outs.map((out) => spring + climb(out + width * 1.15));
                    const limit = [from, to].map((along) => Math.min(net(along), left(along)));
                    const [low, high]: [Vec2, Vec2] = [
                        [Math.min(lows[0], limit[0]), Math.min(lows[1], limit[1])],
                        [Math.min(highs[0], limit[0]), Math.min(highs[1], limit[1])],
                    ];
                    if (way > 0) drawPiece(context, material, [from, to], { low, high, half: band });
                    else
                        drawPiece(context, material, [to, from], {
                            low: [low[1], low[0]],
                            high: [high[1], high[0]],
                            half: band,
                        });
                }
            }
        for (let foot = 0; foot <= bays; foot++) {
            const along = foot * arcadePitch;
            if (left(along) < spring) {
                // Where the arch has gone, what is left of its column.
                const stump = clamp(left(along), wall + 0.15, spring - 0.3);
                mesh.cylinder(column, [along, -pair], radius, [wall, stump], { segments: 9, capped: true });
                continue;
            }
            for (const side of [-1, 1] as const) drawColumn(context, column, [along, side * pair], strung === side);
            mesh.box(
                material,
                [Math.max(0, along - 0.2), spring - 0.02, -band],
                [Math.min(length, along + 0.2), spring + 0.1, band],
            );
        }
        for (let foot = 0; foot <= bays; foot++) context.addCircleCollider([foot * arcadePitch, 0], pair + radius);
        let start = 0;
        for (const end of [...[...ways].sort((a, b) => a - b), bays]) {
            const [from, to] = [start * arcadePitch - (start ? 0.24 : 0), end * arcadePitch + (end < bays ? 0.24 : 0)];
            start = end + 1;
            if (to - from < 0.3) continue;

            mesh.box(material, [from, -0.3, -band - 0.02], [to, wall - 0.08, band + 0.02], ['bottom']);
            mesh.box('limestone', [from, wall - 0.08, -band - 0.07], [to, wall, band + 0.07]);
            context.addBoxCollider({ x0: from, z0: -band, x1: to, z1: band });
        }
    });
