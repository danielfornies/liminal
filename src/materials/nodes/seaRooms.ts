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
    log2,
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
import { worldConfig } from '../../design/worldConfig';
import { noSea, type SharedUniforms } from '../sharedUniforms';
import { chunkSlot, lightFieldLevel, sampleLightField } from './air';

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
 * How the water runs at a point, in metres a second along `x` and `z`: out by its room's own way, turning into the next
 * room's across their border, and to or from the door it is let out or comes in by, while it is.
 */
export const seaFlowAt = (shared: SharedUniforms, position: Node<'vec2'>): Node<'vec2'> =>
    Fn(() => {
        const { u_seaDraw } = shared;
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
        const drawn = u_seaDraw.xy.sub(position).toVar();
        const far = max(length(drawn), 0.3).toVar();
        flow.addAssign(
            drawn
                .div(far)
                .mul(u_seaDraw.z)
                .mul(smoothstep(u_seaDraw.w, u_seaDraw.w.mul(0.35), far)),
        );
        return flow;
    })();

/**
 * What the sea's pattern (`seaPattern.ts`) holds at a point, repeating every so many `meters` and carried along by a `flow` for
 * `carried` seconds before it is laid afresh, two rounds of it taking turns.
 */
export const carriedPattern = (
    shared: SharedUniforms,
    at: Node<'vec2'>,
    flow: Node<'vec2'>,
    { meters, carried }: { meters: number; carried: number },
): Node<'vec4'> => {
    const time = shared.u_time.div(carried).toVar();
    const round = (shift: number) => {
        const gone = fract(time.add(shift)).toVar();
        const from = at.sub(flow.mul(gone.sub(0.5).mul(carried)));
        return { read: shared.u_seaPattern.sample(from.div(meters).add(shift * 0.37)), gone };
    };
    const [one, other] = [round(0), round(0.5)];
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

/** Mip level of the sea's pattern, repeating every so many `meters`, for a pixel `footprint` metres across. */
const patternLevel = (footprint: Node<'float'>, meters: number): Node<'float'> =>
    max(log2(max(footprint, 1e-5).mul(256 / meters)), 0);

/** How the wet looks on a wall: how far the damp climbs over the water, in metres, and how large its tongues are. */
const damp = { climbs: [0.05, 0.3], tongues: 0.85, runs: { across: 0.42, down: 2.3, pace: 0.045 } } as const;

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
            const read = shared.u_seaPattern
                .sample(plane.div(damp.tongues))
                .level(patternLevel(footprint, damp.tongues))
                .toVar();
            const [least, most] = damp.climbs;
            const climbs = stood
                .add(mix(float(least), float(most), read.y))
                .add(read.z.sub(0.5).mul(0.05))
                .toVar();
            soaked.assign(smoothstep(climbs, climbs.mul(0.6).sub(0.01), over));
            const fresh = smoothstep(0.004, 0.05, stood)
                .mul(smoothstep(stood.add(0.03), stood.mul(0.7), over))
                .toVar();
            const { across, down, pace } = damp.runs;
            const runs = shared.u_seaPattern
                .sample(vec2(along.div(across), position.y.div(down).add(u_time.mul(pace))))
                .level(patternLevel(footprint, across))
                .toVar();
            const runnels = smoothstep(0.35, 0.8, runs.x).toVar();
            const upright = isLevel.oneMinus();
            running.assign(
                fresh
                    .mul(mix(0.45, 1, runnels))
                    .mul(upright)
                    .mul(isOver(over)),
            );
            slope.assign(runs.z.sub(0.5).mul(fresh).mul(upright).mul(1.6));
            puddled.assign(
                isLevel
                    .mul(isOver(over))
                    .mul(smoothstep(0.62, 0.42, read.y))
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
 * and `under` the water, the mip level it is no sharper than, and from how far it is seen.
 */
const play = { meters: 3.1, pace: 0.02, reaches: 1.7, strength: 1.9, under: 0.45, soft: 2.4, seen: 26 } as const;

/** The net of light water throws, how bright it is at a point of a wall, a ceiling or a floor. */
const netOfLight = (
    { u_seaPattern, u_time }: SharedUniforms,
    position: Node<'vec3'>,
    normal: Node<'vec3'>,
    footprint: Node<'float'>,
): Node<'float'> => {
    // Up a wall, whichever way that faces, and along a ceiling.
    const at = position.xz.add(abs(normal.xz).mul(position.y)).div(play.meters).toVar();
    const time = u_time.mul(play.pace).toVar();
    // Thrown light is never sharp.
    const mip = max(patternLevel(footprint, play.meters), play.soft).toVar();
    const read = (from: Node<'vec2'>) => u_seaPattern.sample(from).level(mip);
    const one = read(at.add(vec2(time, time.mul(0.6)))).toVar();
    const bent = one.zw.sub(0.5).mul(0.22);
    const drifts = vec2(time.mul(-0.8), time.mul(1.1)).add(0.37);
    const net = min(one.x, read(at.mul(0.83).add(bent).add(drifts)).x).toVar();
    // Now one part of the wall takes it and now another, as the water turns.
    const comes = sin(dot(position.xz, vec2(0.9, 0.7)).add(u_time.mul(0.33)))
        .mul(0.3)
        .add(0.7);
    return net.mul(net).mul(2.6).add(net.mul(0.25)).mul(comes);
};

/**
 * The light the water throws back up on walls and ceilings, a net of it that wavers, as bright as the lamps over the water and
 * brighter once the water is stirred; and the same net let down to the floor through shallow water.
 */
export const lightOffSea = (
    shared: SharedUniforms,
    position: Node<'vec3'>,
    normal: Node<'vec3'>,
    footprint: Node<'float'>,
): Node<'vec3'> =>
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
                const stirred = u_seaIndoors.z.mul(0.9).add(1);
                light.assign(
                    sampleLightField(shared, from)
                        .rgb.mul(netOfLight(shared, position, normal, footprint))
                        .mul(near.mul(faces).mul(stirred).mul(play.strength)),
                );
            });
        });
        return light;
    })();
