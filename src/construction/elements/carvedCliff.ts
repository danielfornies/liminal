import { isWound, pastBrink } from '../../design/coastLand';
import {
    betweenTurns,
    type CliffWay,
    cliffWays,
    downBy,
    faceOf,
    gardensAcross,
    legAcross,
    turnAlong,
    type WoundEnd,
} from '../../design/windingWay';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp, lerp, smoothstep } from '../../shared/math';
import { hash, hashUnit } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { type Field, smoothMin, valueNoise } from '../sculpt/sdf';
import { meshField } from '../sculpt/surfaceNets';
import { landBehindShore, outFrom } from '../terrain';
import { splitAt } from './crags';
import { layRock } from './rockFace';

/**
 * The rock of a cliff with a way down it (`design/windingWay.ts`). The ground under it has the shape of the way already; this
 * is the living rock that stands over it: walls that lean out over the heads of whoever goes down, buttresses the stair goes
 * through, and a lip left standing along its outer edge.
 *
 * It is one field over the world, meshed on a lattice set in the world, as the crags are, so the rooms either side of a
 * border draw the same rock and each its own half.
 */

/** A place on the face: how far along the shore it is, and how far out past the brink. */
export type OnFace = { along: number; across: number };

/** What the face of a cliff is to a room of it. */
export type CliffFace = {
    end: WoundEnd;
    way: CliffWay;
    /** The seed all that is laid along the face is drawn from, alike in every room of it. */
    seed: number;
    /** Where a point of the room lies on the face. */
    onFace: (at: Vec2) => OnFace;
    /** How high the land behind the brink stands over the room's floor. */
    land: number;
    /** How high a leg stands at a place along the shore, over the room's floor. */
    legHeight: (leg: number, along: number) => number;
};

/** How far a leg must stand under what is over it for rock to be raised between them, in metres. */
export const leastDrop = 0.45;

/** The face of the cliff a room lies on, or undefined where the land does not end in one with a way down. */
export const faceOn = (context: ChunkContext): CliffFace | undefined => {
    const { terrain, info, origin } = context;
    const coast = terrain.ground?.coast;
    if (!coast || !isWound(coast.end)) return undefined;

    const { end, outward, level } = coast;
    const way: CliffWay = cliffWays[end];
    const middle: Vec2 = [context.size / 2, context.size / 2];
    // Over ledges of garden the land comes to one height all along the brink.
    const land = way.gardens ? level + way.top - info.elevation : (landBehindShore(terrain, middle) ?? 0);
    const lowest = level + way.lowest - info.elevation;
    return {
        end,
        way,
        land,
        seed: hash(info.worldSeed, 'cliff face'),
        onFace: (at) => {
            const along = (at[1] + origin[1]) * outward[0] - (at[0] + origin[0]) * outward[1];
            return { along, across: pastBrink(end, along, outFrom(terrain, at) ?? -1e3) };
        },
        legHeight: (leg, along) => lerp(land, lowest, downBy(way, leg, along)),
    };
};

/** How far a leg lies under the one over it, or under the brink, at a place along the shore. */
export const dropTo = ({ way, legHeight }: CliffFace, leg: number, along: number): number =>
    // The first leg begins at the brink, at every second turn.
    (leg ? legHeight(leg - 1, along) : legHeight(0, turnAlong(way, 0))) - legHeight(leg, along);

/** What a run of a leg between two turns goes through or along, by the number of the turn before it. */
export type Stretch = {
    turn: number;
    leg: number;
    /** `gate`, a passage through a buttress of the rock; `green`, under a roof of leaves; `open`, with nothing over it. */
    over: 'gate' | 'green' | 'open';
    /** Where along the shore what is over it begins and ends. */
    from: number;
    to: number;
    /** What stands along its outer edge: a lip of the rock, iron and rope, or poles. */
    edge: 'lip' | 'rope' | 'poles';
};

/** A run of a leg as it is laid, alike in every room that has a part of it. */
export const stretchOf = (face: CliffFace, turn: number, leg: number): Stretch => {
    const { seed, way } = face;
    const roll = (what: string) => hashUnit(seed, what, turn, leg);
    const [start, end] = [turnAlong(way, turn) + way.level, turnAlong(way, turn + 1) - way.level];
    const long = end - start;
    const middle = start + long * lerp(0.4, 0.6, roll('where'));
    const isDeep = dropTo(face, leg, middle) > 4.9;
    // No two runs in a column are alike: what one has, the one under it does not.
    const kind = (Math.floor(hashUnit(seed, 'over', turn) * 3) + leg) % 3;
    const over = kind === 0 && isDeep ? 'gate' : kind === 1 || (kind === 0 && !isDeep) ? 'green' : 'open';
    const half = over === 'gate' ? lerp(1.5, 2.5, roll('half')) : lerp(0.36, 0.47, roll('half')) * long;
    const edge = (['lip', 'rope', 'poles'] as const)[(Math.floor(hashUnit(seed, 'edge', turn) * 3) + leg * 2) % 3];
    return { turn, leg, over, from: Math.max(start, middle - half), to: Math.min(end, middle + half), edge };
};

/** Every run of every leg that comes within a room. */
export const stretchesIn = (context: ChunkContext, face: CliffFace): Stretch[] => {
    const { size } = context;
    const corners = [
        [0, 0],
        [size, 0],
        [0, size],
        [size, size],
    ].map((at) => face.onFace(at as Vec2).along);
    const [first, last] = [Math.min(...corners), Math.max(...corners)].map(
        (along) => betweenTurns(face.way, along).turn,
    );
    return Array.from({ length: last - first + 1 }, (_, index) => first + index).flatMap((turn) =>
        Array.from({ length: face.way.legs }, (_, leg) => stretchOf(face, turn, leg)),
    );
};

/** How far the rock stands out over the ground under it: at the least, up to the height of a head over a leg, and over that. */
const stands = { least: 0.42, body: 0.66, most: 2.5, headroom: 2.25 } as const;

/** Where the steps of a leg lie, in from its edge towards the rock, and half how wide they are. */
export const lane = { middle: 1.36, half: 0.66 } as const;

/** The passage through a buttress: half its width, how high it is in the middle, and how far the buttress stands out and up. */
const passage = { half: 0.86, high: 2.5, out: 0.95, over: 1.9 } as const;

/** What is worked out for each column of the lattice, once. */
type Columns = {
    count: number;
    cell: number;
    along: Float32Array;
    across: Float32Array;
    land: Float32Array;
    steep: Float32Array;
    legs: Float32Array[];
};

/** The legs of a way alone, as if they went down from the brink: the rock is worked out from the last ledge of garden over them. */
const legsOf = ({ gardens: _, ...way }: CliffWay): CliffWay => way;

const surveyFace = (context: ChunkContext, face: CliffFace, cell: number): Columns => {
    const count = Math.round(context.size / cell) + 5;
    const values = () => new Float32Array(count * count);
    const { terrain, info } = context;
    const { way } = face;
    const columns: Columns = {
        count,
        cell,
        along: values(),
        across: values(),
        land: values(),
        steep: values(),
        legs: Array.from({ length: way.legs }, values),
    };
    const lowest = (terrain.ground?.coast?.level ?? 0) + way.lowest - info.elevation;
    for (let index = 0; index < count * count; index++) {
        const at: Vec2 = [((index % count) - 2) * cell, (Math.floor(index / count) - 2) * cell];
        const { along, across } = face.onFace(at);
        const land = way.gardens ? face.land : (landBehindShore(terrain, at) ?? 0);
        columns.along[index] = along;
        columns.across[index] = across - gardensAcross(way);
        columns.land[index] = land - (way.gardens ? way.gardens.count * way.gardens.fall : 0);
        const { past, long } = betweenTurns(way, along);
        columns.steep[index] = smoothstep(0.1, 1.4, Math.min(past, long - past) - way.level);
        for (let leg = 0; leg < way.legs; leg++) columns.legs[leg][index] = lerp(land, lowest, downBy(way, leg, along));
    }
    return columns;
};

/** The rock at a point of the face, before anything is cut in it or left standing on it: how high it reaches there. */
const profileOf = (way: CliffWay, water: number) => {
    const { legs, rock, wide } = way;
    const pitch = wide + rock.between;
    const outer = legAcross(way, legs - 1)[1];
    return (across: number, land: number, heights: readonly number[]): number => {
        if (across <= 0) return land;
        if (across < rock.first) return lerp(land, heights[0], across / rock.first);
        if (across >= outer) return lerp(heights[legs - 1], water - 2.5, Math.min(1, (across - outer) / rock.last));

        const leg = Math.min(legs - 1, Math.floor((across - rock.first) / pitch));
        const over = across - rock.first - leg * pitch - wide;
        return over <= 0 ? heights[leg] : lerp(heights[leg], heights[leg + 1], over / rock.between);
    };
};

/**
 * The field of the rock, below 0 inside it: the profile of the face pushed out by the relief of the rock at each height, so
 * that it leans out and draws back, with its passages cut and its lips left standing.
 */
const cliffField = (context: ChunkContext, face: CliffFace, columns: Columns, stretches: readonly Stretch[]): Field => {
    const { origin, info, terrain } = context;
    const way = legsOf(face.way);
    const { count, cell } = columns;
    const water = (terrain.ground?.coast?.level ?? 0) - info.elevation;
    const heightAt = profileOf(way, water);
    const pitch = way.wide + way.rock.between;
    const heights = new Array<number>(way.legs).fill(0);
    const gates = stretches.filter(({ over }) => over === 'gate');
    const lips = stretches.filter(({ edge }) => edge === 'lip');
    const wholeFace = faceOf(way);
    const lastOuter = legAcross(way, way.legs - 1)[1];
    return (x, y, z) => {
        const [u, v] = [clamp(x / cell + 2, 0, count - 1.001), clamp(z / cell + 2, 0, count - 1.001)];
        const [i, j] = [Math.floor(u), Math.floor(v)];
        const [s, t] = [u - i, v - j];
        const at = j * count + i;
        const [w00, w10, w01, w11] = [(1 - s) * (1 - t), s * (1 - t), (1 - s) * t, s * t];
        const read = (values: Float32Array) =>
            values[at] * w00 + values[at + 1] * w10 + values[at + count] * w01 + values[at + count + 1] * w11;
        const across = read(columns.across);
        if (across < -3) return 3;

        const land = read(columns.land);
        if (y > land + 1.2) return y - land;
        if (across > wholeFace + 3) return 3;

        const along = read(columns.along);
        for (let leg = 0; leg < way.legs; leg++) heights[leg] = read(columns.legs[leg]);
        // Where even the rock that stands out furthest comes nowhere near, or lies deep inside, no relief is worked out.
        const furthest = heightAt(across - stands.most - 0.3, land, heights);
        const nearest = heightAt(across + 0.6, land, heights);
        const isBuilt = gates.length > 0 || lips.length > 0;
        if (y > furthest + (isBuilt ? 5 : 0.8)) return y - furthest;
        if (y < nearest - 0.8) return y - nearest;

        const [wx, wy, wz] = [x + origin[0], y + info.elevation, z + origin[1]];
        // The leg that the rock here stands over or beside: up to the height of a head, the one that is walked on here.
        const above = clamp(
            Math.floor((across - way.rock.first + way.rock.between + way.wide * 0.6) / pitch),
            0,
            way.legs - 1,
        );
        const isBesideWay =
            above > 0 && across < legAcross(way, above - 1)[1] + 0.3 && y < heights[above - 1] + stands.headroom;
        const leg = isBesideWay ? above - 1 : above;
        const over = y - heights[leg];
        const drop = (leg ? heights[leg - 1] : land) - heights[leg];
        // Under the last leg nobody walks, and the rock does as it likes all the way down.
        const isUnder = across > lastOuter && over < 0;
        const high = isUnder
            ? smoothstep(-0.4, -1.8, over)
            : smoothstep(stands.headroom - 0.2, stands.headroom + 1.5, over);
        const swell = valueNoise(wx * 0.2, wy * 0.16, wz * 0.2);
        const coarse = valueNoise(wx * 0.46, wy * 0.34, wz * 0.46);
        const middle = valueNoise(wx * 1.05 + 31.7, wy * 0.8, wz * 1.05);
        // Beds that dip and swell along the cliff, deep where the sea has found them and worn away to nothing elsewhere.
        const bed = (wy + coarse * 1.1 + swell * 2.6 + along * 0.13) / 1.7;
        const bedded = smoothstep(-0.25, 0.45, valueNoise(wx * 0.11 + 3.7, wy * 0.1, wz * 0.11));
        const ledge = smoothstep(0.3, 0.92, bed - Math.floor(bed));
        // Buttresses that run the whole height of the cliff, and the clefts between them.
        const buttress = valueNoise(wx * 0.15 + 11.3, wy * 0.028, wz * 0.15);
        const gully = smoothstep(0.22, 0, Math.abs(valueNoise(wx * 0.4 + 7.1, wy * 0.07, wz * 0.4)));
        const relief =
            0.5 +
            high * (0.65 + 1.3 * buttress + 0.75 * swell + 0.7 * coarse - 0.62 * ledge * bedded - 0.9 * gully) +
            (0.07 + 0.16 * high) * middle +
            splitAt(wx, wy, wz) * (0.12 + 0.55 * high);
        const furthestOut = Math.min(stands.body + (stands.most - stands.body) * high, 0.5 + Math.max(0, drop) * 0.3);
        const reach = clamp(
            relief,
            stands.least,
            Math.max(stands.least, isUnder ? stands.body + 2.2 * high : furthestOut),
        );
        const top = heightAt(across - reach, land, heights);
        // On a leg the ground itself is walked on, and the rock keeps just under it.
        let solid = (y - top + (across < 0.4 ? 0.3 : 0.14)) * 0.5;

        // The stair is let into the rock: a shoulder of it is left standing either side, but where the way lies level.
        const [legInner, legOuter] = legAcross(way, leg);
        const beside = Math.abs(across - legInner - lane.middle) - lane.half;
        if (beside > -0.1 && across > legInner - 0.3 && across < legOuter + 0.45 && over < 1.2) {
            const shoulder =
                (0.3 + 0.16 * middle + 0.14 * coarse) * smoothstep(-0.06, 0.2, beside) * read(columns.steep);
            if (shoulder > 0.03) solid = smoothMin(solid, (over - shoulder) * 0.6, 0.08);
        }
        for (const gate of gates) {
            const length = Math.max(gate.from - along, along - gate.to);
            if (length > 1.6) continue;

            const [inner, outer] = legAcross(way, gate.leg);
            if (across < inner - 1.5 || across > outer + passage.out + 1.5) continue;

            const up = y - heights[gate.leg];
            if (up > passage.high + passage.over + 2) continue;

            const rough = 0.3 * coarse + 0.16 * middle + splitAt(wx, wy, wz) * 0.5;
            const round = passage.high + passage.over - 0.32 * Math.max(0, across - inner - 0.5) ** 2;
            const mass = Math.max(length + rough * 0.8, across - outer - passage.out + rough * 0.7, up - round + rough);
            solid = smoothMin(solid, mass, 0.5);
        }
        for (const lip of lips) {
            const length = Math.max(lip.from - 1.2 - along, along - lip.to - 1.2);
            if (length > 0.8) continue;

            const outer = legAcross(way, lip.leg)[1];
            if (across < outer - 1 || across > outer + 1.4) continue;

            const up = y - heights[lip.leg];
            const crown = 0.66 + 0.2 * middle + 0.16 * coarse;
            const wall = Math.max(
                Math.abs(across - outer - 0.12) - 0.24 - 0.08 * middle,
                up - crown,
                length + 0.3 * middle,
            );
            solid = smoothMin(solid, wall, 0.22);
        }
        // Whatever bulges, juts or stands beside it, the stair itself is cut clear to over the height of a head.
        const clear = Math.max(
            Math.abs(across - legInner - lane.middle) - lane.half - 0.05 - 0.05 * middle,
            -0.05 - over,
            over - 2.3 - 0.2 * coarse,
        );
        if (clear < 0.4) solid = -smoothMin(-solid, clear, 0.12);
        for (const gate of gates) {
            const length = Math.max(gate.from - along, along - gate.to);
            if (length > 2.4) continue;

            const [inner] = legAcross(way, gate.leg);
            const up = y - heights[gate.leg];
            const centre = inner + lane.middle;
            const side = Math.abs(across - centre) / passage.half;
            const crown = Math.max(0, up - 0.2) / (passage.high + 0.12 * middle);
            const hollow = (Math.cbrt(side ** 3 + crown ** 3) - 1) * passage.half - 0.05 * middle;
            solid = -smoothMin(-solid, hollow, 0.18);
            // A window on the sea, worn through its outer side.
            const away = Math.hypot((along - (gate.from + gate.to) / 2) / 0.62, (up - 1.5) / 0.68) - 1;
            if (across > centre) solid = -smoothMin(-solid, away * 0.62 + 0.06 * coarse, 0.2);
        }
        return solid;
    };
};

/** The rock as it stands: the point of it furthest out to sea, level with `from` and straight out or in from it, if any lies near. */
export type StandingRock = (from: Vec3) => Vec3 | undefined;

/** Raises the rock of the face in a room, of `rock`, finer the finer the room is drawn. */
export const raiseCliff = (context: ChunkContext, face: CliffFace, rock: MaterialKey): StandingRock => {
    const { mesh, size, info, terrain } = context;
    const cells = mesh.detail < 0.75 ? 32 : 50;
    const cell = size / cells;
    const columns = surveyFace(context, face, cell);
    const isOnIt = columns.across.some((across) => across > -1.5 && across < faceOf(legsOf(face.way)) + 2.5);
    if (!isOnIt) return () => undefined;

    const water = (terrain.ground?.coast?.level ?? 0) - info.elevation;
    const lattice = (height: number) => Math.floor((height + info.elevation) / cell) * cell - info.elevation;
    const [lowest, highest] = [lattice(water - 1.6), Math.max(...columns.land) + 1.4];
    const slack = cell * 0.01;
    const keeps = (at: number) => at > -slack && at < size - slack;
    const field = cliffField(context, face, columns, stretchesIn(context, face));
    const sculpted = meshField(field, {
        origin: [-cell, lowest, -cell],
        counts: [cells + 3, Math.ceil((highest - lowest) / cell) + 1, cells + 3],
        cell,
        keeps: ([x, , z]) => keeps(x) && keeps(z),
    });
    layRock(context, sculpted, rock, ([x, y, z]) => y < context.groundHeight([x, z]) - 0.3, {
        isBare: true,
        ...(rock === 'cliffRock' ? { wet: { rock: 'cliffWet', upTo: water + 1.9 } } : {}),
    });
    return ([x, y, z]) => {
        const [ox, oz] = lookOf(face, [x, z]);
        for (let out = 2.6; out > -1.6; out -= 0.14)
            if (field(x + ox * out, y, z + oz * out) < 0) return [x + ox * out, y, z + oz * out];
        return undefined;
    };
};

/** Which way the face looks at a point of the room, as a unit vector. */
export const lookOf = ({ onFace }: CliffFace, [x, z]: Vec2): Vec2 => {
    const step = 0.8;
    const [dx, dz] = [
        onFace([x + step, z]).across - onFace([x - step, z]).across,
        onFace([x, z + step]).across - onFace([x, z - step]).across,
    ];
    const long = Math.hypot(dx, dz) || 1;
    return [dx / long, dz / long];
};
