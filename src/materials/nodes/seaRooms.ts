import {
    abs,
    cameraPosition,
    dot,
    exp,
    Fn,
    float,
    floor,
    fract,
    If,
    length,
    max,
    min,
    mix,
    select,
    sin,
    smoothstep,
    vec2,
    vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { drawConfig } from '../../design/seaCurrents';
import { worldConfig } from '../../design/worldConfig';
import { noSea, type SharedUniforms } from '../sharedUniforms';
import { chunkSlot, lightFieldLevel, sampleLightField } from './air';
import { wetNoise } from './wetness';

/**
 * The dark water standing in rooms, as every surface and the water itself read it: how high it stands in each, and which
 * way it runs (`rendering/sea/SeaRooms.ts` lays both out, a slot a chunk as the light field has them).
 */

/** The room a point lies in: where its water drains to in `xy`, how fast in `z`, below 0 for water that never sinks, and its level as built in `w`. */
const roomAt = (shared: SharedUniforms, position: Node<'vec2'>): Node<'vec4'> =>
    shared.u_seaRooms.element(chunkSlot(shared, position));

/** The world height the water stands at in a room now. */
const levelOf = (shared: SharedUniforms, room: Node<'vec4'>): Node<'float'> =>
    room.w.sub(select(room.z.lessThan(0), 0, shared.u_drained));

/** The world height the water stands at now over a point: far below everything where none does. */
export const seaLevelAt = (shared: SharedUniforms, position: Node<'vec2'>): Node<'float'> =>
    levelOf(shared, roomAt(shared, position).toVar());

/**
 * How deep it stands over the floor of the room at a point. Water that never sinks lies over a bed of its own, and is taken to be
 * as deep there as it mostly is.
 */
export const seaDepthIn = (shared: SharedUniforms, position: Node<'vec2'>): Node<'float'> => {
    const room = roomAt(shared, position).toVar();
    return select(room.z.lessThan(0), 0.8, max(levelOf(shared, room).sub(lightFieldLevel(shared, position)), 0));
};

/** How wide the seam is over which one room's current turns into the next one's, as a share of a chunk. */
const seam = 0.09;

/**
 * How the water of a room always runs at a point, in metres a second along `x` and `z`: out by its room's own way, turning into the
 * next room's across their border.
 */
export const seaFlowAt = (shared: SharedUniforms, position: Node<'vec2'>): Node<'vec2'> =>
    Fn(() => {
        const runs = (from: Node<'vec2'>): Node<'vec2'> => {
            const room = roomAt(shared, from).toVar();
            const way = room.xy.sub(position).toVar();
            const away = max(length(way), 0.3).toVar();
            // It hurries as it narrows towards the opening.
            return way
                .div(away)
                .mul(max(room.z, 0))
                .mul(exp(away.mul(-0.5)).mul(1.3).add(0.75));
        };
        const size = worldConfig.chunkSize;
        const flow = runs(position).toVar();
        const cell = position.div(size).sub(0.5).toVar();
        const between = abs(fract(cell).sub(0.5));
        If(min(between.x, between.y).lessThan(seam), () => {
            const corner = floor(cell).add(0.5).toVar();
            const share = smoothstep(0.5 - seam, 0.5 + seam, fract(cell)).toVar();
            const at = (x: number, z: number) => runs(corner.add(vec2(x, z)).mul(size));
            flow.assign(mix(mix(at(0, 0), at(1, 0), share.x), mix(at(0, 1), at(1, 1), share.x), share.y));
        });
        return flow;
    })();

/** The way to the door the sea is let out or comes in by, as long as the draw of it is felt at a point: `drawFelt` in `seaCurrents.ts`. */
export const seaDrawAt = ({ u_seaDraw, u_seaDrawRooms }: SharedUniforms, position: Node<'vec2'>): Node<'vec2'> => {
    const { whole, edge } = drawConfig;
    const way = u_seaDraw.xy.sub(position).toVar();
    const away = max(length(way), 0.3).toVar();
    const inside = min(position.sub(u_seaDrawRooms.xy), u_seaDrawRooms.zw.sub(position)).toVar();
    const felt = smoothstep(u_seaDraw.w.mul(whole), u_seaDraw.w.add(1e-3), away).oneMinus();
    return way
        .div(away)
        .mul(felt)
        .mul(smoothstep(0, edge, min(inside.x, inside.y)));
};

/** How many seconds what lies on dark water is carried before it is laid afresh: its broad drifts, and the fine of it. */
export const seaCarries = { broad: 6, fine: 2.6 } as const;

/**
 * What the sea's pattern (`seaPattern.ts`) holds at a point, repeating every so many `meters` and carried along by a `flow` for
 * `carried` seconds before it is laid afresh, two rounds of it taking turns. Each round may lie `moved` besides, by whatever has
 * drawn it since it was laid: a `flow` that changes would have all of it jump.
 */
export const carriedPattern = (
    shared: SharedUniforms,
    at: Node<'vec2'>,
    flow: Node<'vec2'>,
    { meters, carried }: { meters: number; carried: number },
    moved?: readonly [Node<'vec2'>, Node<'vec2'>],
): Node<'vec4'> => {
    const time = shared.u_time.div(carried).toVar();
    const round = (shift: number, by?: Node<'vec2'>) => {
        const gone = fract(time.add(shift)).toVar();
        const steady = at.sub(flow.mul(gone.sub(0.5).mul(carried)));
        const from = by ? steady.sub(by) : steady;
        return { read: shared.u_seaPattern.sample(from.div(meters).add(shift * 0.37)), gone };
    };
    const [one, other] = [round(0, moved?.[0]), round(0.5, moved?.[1])];
    return mix(one.read, other.read, abs(one.gone.mul(2).sub(1)));
};

/** What standing water has done to a surface that rises out of it: see {@link seaOnSurface}. */
export type SeaOnSurface = {
    /** How soaked it is, from 0 to 1, and how much of that still runs with water, as it does where the level has just sunk. */
    soaked: Node<'float'>;
    running: Node<'float'>;
    /** How much it is a puddle left on the floor. */
    puddled: Node<'float'>;
    /** The slope what runs down it gives it, along the wall. */
    slope: Node<'float'>;
    /** How much of the thin bright line lies here where the water clings to it. */
    clings: Node<'float'>;
};

/**
 * How the wet looks: how far the damp climbs over the water, in metres; how large its tongues on a wall are, and the puddles left on a
 * floor, the coarse of each and the fine over it; and how wide, how long and how fast the runnels are.
 *
 * All of it is worked out rather than read from a texture: the surfaces read as many as WebGPU lets a shader (`HazeGrid.ts`).
 */
const damp = {
    climbs: [0.05, 0.3],
    tongues: 0.3,
    puddles: 1.15,
    fine: 3.1,
    runs: { across: 0.03, down: 0.7, pace: 0.16 },
} as const;

/** The point a surface's room is looked for at: a little out from it, so that a wall belongs to the room it faces. */
const facedRoom = (position: Node<'vec3'>, normal: Node<'vec3'>): Node<'vec2'> => position.xz.add(normal.xz.mul(0.14));

/**
 * The wet a room's water leaves on whatever stands in it: soaked as high as the water ever stood of late, with damp climbing out
 * of it in tongues, runnels where the level has just gone down, and puddles on a floor it has left. Costs nothing where
 * no water stands near (`u_seaIndoors`).
 */
export const seaOnSurface = (
    shared: SharedUniforms,
    position: Node<'vec3'>,
    normal: Node<'vec3'>,
    footprint: Node<'float'>,
): SeaOnSurface => {
    const { u_seaIndoors, u_time } = shared;
    const [soaked, running, puddled, slope, clings] = Array.from({ length: 5 }, () => float(0).toVar());
    If(u_seaIndoors.x.greaterThan(0), () => {
        const over = position.y.sub(seaLevelAt(shared, facedRoom(position, normal))).toVar();
        // How high over the water it stood within the last minute or so.
        const stood = u_seaIndoors.y;
        // Well under the water it is soaked, and that is all there is to it.
        If(over.lessThan(-0.08), () => {
            soaked.assign(1);
        }).ElseIf(over.lessThan(stood.add(0.36)), () => {
            const along = select(abs(normal.x).greaterThan(abs(normal.z)), position.z, position.x).toVar();
            const isLevel = smoothstep(0.7, 0.92, normal.y).toVar();
            const plane = mix(vec2(along, position.y), position.xz, isLevel).toVar();
            const spot = plane.div(mix(float(damp.tongues), float(damp.puddles), isLevel)).toVar();
            const uneven = wetNoise(spot)
                .mul(0.7)
                .add(wetNoise(spot.mul(damp.fine)).mul(0.3))
                .toVar();
            const [least, most] = damp.climbs;
            const climbs = stood.add(mix(float(least), float(most), uneven)).toVar();
            soaked.assign(smoothstep(climbs, climbs.mul(0.6).sub(0.01), over));
            const fresh = smoothstep(0.004, 0.05, stood)
                .mul(smoothstep(stood.add(0.03), stood.mul(0.7), over))
                .toVar();
            const { across, down, pace } = damp.runs;
            const runs = wetNoise(vec2(along.div(across), position.y.div(down).add(u_time.mul(pace)))).toVar();
            const runnels = smoothstep(0.45, 0.8, runs);
            const upright = isLevel.oneMinus();
            running.assign(
                fresh
                    .mul(mix(0.45, 1, runnels))
                    .mul(upright)
                    .mul(isOver(over)),
            );
            slope.assign(runs.sub(0.5).mul(fresh).mul(upright).mul(0.8));
            // It lies there already under the last film of water, which uncovers it.
            puddled.assign(
                isLevel
                    .mul(smoothstep(-0.03, -0.006, over))
                    .mul(smoothstep(0.5, 0.43, uneven))
                    .mul(soaked),
            );
            clings.assign(exp(abs(over.sub(0.004)).div(footprint.mul(0.8).add(0.004)).negate()).mul(upright));
        });
    });
    return { soaked, running, puddled, slope, clings };
};

/** 1 over the water, 0 under it. */
const isOver = (over: Node<'float'>): Node<'float'> => smoothstep(-0.004, 0.004, over);

/**
 * How the light off the water plays over a room: how large its net is, how fast it goes, how high it reaches, how bright it is, there
 * and `under` the water, and from how far it is seen.
 */
const play = { meters: 1.5, pace: 0.55, reaches: 1.7, strength: 1.5, under: 0.45, seen: 26 } as const;

/** The net of light water throws, how bright it is at a point of a wall, a ceiling or a floor: soft lines that bend, meet and part. */
const netOfLight = ({ u_time }: SharedUniforms, position: Node<'vec3'>, normal: Node<'vec3'>): Node<'float'> => {
    const time = u_time.mul(play.pace).toVar();
    // Up a wall, whichever way that faces, and along a ceiling.
    const at = position.xz
        .add(abs(normal.xz).mul(position.y))
        .mul((Math.PI * 2) / play.meters)
        .toVar();
    const one = at.add(vec2(sin(at.y.mul(0.83).add(time)), sin(at.x.mul(0.71).sub(time.mul(1.2)))).mul(1.15)).toVar();
    const other = one.yx
        .mul(0.62)
        .add(vec2(sin(one.x.mul(0.57).sub(time.mul(0.8))), sin(one.y.mul(0.93).add(time.mul(0.7)))).mul(1.4))
        .toVar();
    const lines = vec2(sin(one.x.add(one.y.mul(0.35))), sin(other.y.sub(other.x.mul(0.4))))
        .abs()
        .oneMinus()
        .toVar();
    const net = lines.mul(lines).toVar();
    // Now one part of the wall takes it and now another, as the water turns.
    const comes = sin(dot(position.xz, vec2(0.9, 0.7)).add(u_time.mul(0.33)))
        .mul(0.3)
        .add(0.7);
    return net.x.mul(net.x).add(net.y.mul(net.y)).mul(0.3).add(net.x.mul(net.y)).mul(comes);
};

/**
 * The light the water throws back up on walls and ceilings, a net of it that wavers, as bright as the lamps over the water and
 * brighter once the water is stirred; and the same net let down to the floor through shallow water.
 */
export const lightOffSea = (shared: SharedUniforms, position: Node<'vec3'>, normal: Node<'vec3'>): Node<'vec3'> =>
    Fn(() => {
        const { u_seaIndoors } = shared;
        const light = vec3(0).toVar();
        If(u_seaIndoors.x.greaterThan(0), () => {
            const level = seaLevelAt(shared, facedRoom(position, normal)).toVar();
            const over = position.y.sub(level).toVar();
            const stands = level.greaterThan(noSea + 1);
            const faces = select(over.greaterThan(0), smoothstep(0.75, 0.3, normal.y), smoothstep(0.2, 0.8, normal.y));
            const isSeen = length(position.sub(cameraPosition)).lessThan(play.seen);
            const isReached = over.greaterThan(-0.45).and(over.lessThan(play.reaches * 2.6));
            If(stands.and(isSeen).and(isReached).and(faces.greaterThan(0)), () => {
                const high = exp(over.div(-play.reaches)).sub(Math.exp(-2.6));
                const near = select(over.greaterThan(0), high, exp(over.mul(3.2)).mul(play.under));
                const from = vec3(position.x, level.add(0.35), position.z).add(normal.mul(0.45));
                const stirred = length(seaDrawAt(shared, position.xz)).mul(u_seaIndoors.z).mul(0.9).add(1);
                light.assign(
                    sampleLightField(shared, from)
                        .rgb.mul(netOfLight(shared, position, normal))
                        .mul(near.mul(faces).mul(stirred).mul(play.strength)),
                );
            });
        });
        return light;
    })();
