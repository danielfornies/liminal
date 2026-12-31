import { DoubleSide } from 'three';
import {
    attribute,
    cameraPosition,
    clamp,
    cross,
    dFdx,
    dFdy,
    dot,
    Fn,
    float,
    max,
    min,
    mix,
    normalize,
    positionGeometry,
    positionWorld,
    pow,
    reflect,
    select,
    smoothstep,
    sqrt,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { applyAtmosphericFog, luminance, sampleLightField } from './nodes/air';
import type { SharedUniforms } from './sharedUniforms';

/** The attributes of a spill: its two ends on the floor plane; the way it runs; and its crest, its foot, how hard it runs and what it falls onto. */
export const spillAttributes = { ends: 'spillEnds', way: 'spillWay', heights: 'spillHeights' } as const;

/**
 * How the sea looks where it falls out of a room by a doorway. `lip` is the share of the sheet's length that falls, the rest of it
 * running on over what it fell onto; the fall reaches further the higher it is, and what runs on spreads by `spreads`.
 */
const spillLook = {
    lip: 0.5,
    reaches: [0.07, 0.46],
    runsOn: [0.7, 2.1],
    spreads: 0.34,
    narrows: 0.05,
    paces: { fall: 1.5, run: 0.75 },
    strands: { across: 0.8, along: 2.2 },
    lace: 0.62,
    body: [0.031, 0.056, 0.046],
    foam: [0.5, 0.55, 0.5],
} as const;

/** Where each corner of the sheet is, from its place in the flat sheet (`positionGeometry`), and what the shading goes by there. */
const spillShape = () => {
    const { lip, reaches, runsOn, spreads, narrows } = spillLook;
    const ends = attribute<'vec4'>(spillAttributes.ends, 'vec4');
    const way = attribute<'vec2'>(spillAttributes.way, 'vec2');
    const heights = attribute<'vec4'>(spillAttributes.heights, 'vec4');
    const width = ends.xy.sub(ends.zw).length();
    const [across, down] = [positionGeometry.x, positionGeometry.y];
    const drop = max(heights.x.sub(heights.y), 0);
    const falls = min(down.div(lip), 1);
    const runs = max(down.sub(lip).div(1 - lip), 0);
    const reach = sqrt(drop).mul(reaches[1]).add(reaches[0]);
    const far = min(drop.mul(2.6), 1)
        .mul(heights.z)
        .mul(runsOn[1] - runsOn[0])
        .add(runsOn[0]);
    const out = falls.mul(reach).add(runs.mul(far));
    const position = Fn(() => {
        const share = across.sub(0.5).mul(runs.mul(spreads).add(1).sub(falls.mul(runs.oneMinus()).mul(narrows)));
        const along = mix(ends.xy, ends.zw, share.add(0.5)).add(way.mul(out));
        const lifts = runs.oneMinus().mul(falls).mul(0.012).add(0.004);
        return vec3(along.x, heights.x.sub(drop.mul(pow(falls, 1.9))).add(lifts), along.y);
    })();
    return {
        position,
        /** Metres across the opening, and along the sheet from its lip. */
        plane: varying(vec2(across.mul(width), out.add(drop.mul(falls))), 'v_spillPlane'),
        /** How far through its fall it is, and then how far it has run on, each from 0 to 1. */
        falling: varying(falls, 'v_spillFalls'),
        running: varying(runs, 'v_spillRuns'),
        /** Metres in from the nearer side of the opening. */
        side: varying(min(across, across.oneMinus()).mul(width), 'v_spillSide'),
        strength: varying(heights.z, 'v_spillStrength'),
        ontoSea: varying(heights.w, 'v_spillOnto'),
    };
};

/** The dark water of it at a point, as it shows the room it looks into, and how brightly that point is lit. */
const darkWater = (shared: SharedUniforms, ripples: Node<'vec2'>): { dark: Node<'vec3'>; lit: Node<'float'> } => {
    const own = normalize(cross(dFdx(positionWorld), dFdy(positionWorld))).toVar();
    const up = own.mul(select(own.y.lessThan(0), -1, 1));
    const normal = normalize(up.add(vec3(ripples.x, 0, ripples.y))).toVar();
    const look = normalize(positionWorld.sub(cameraPosition)).toVar();
    const facing = clamp(dot(normal, look.negate()).abs(), 0.03, 1);
    const mirrored = pow(facing.oneMinus(), 5).mul(0.9).add(0.065);
    const field = sampleLightField(shared, positionWorld.add(vec3(0, 0.3, 0))).toVar();
    const shows = sampleLightField(shared, positionWorld.add(reflect(look, normal).mul(1.6))).rgb;
    const lit = clamp(field.a.mul(0.6).add(dot(field.rgb, luminance)), 0.03, 1.6).toVar();
    return {
        dark: vec3(...spillLook.body)
            .mul(lit)
            .add(shows.mul(mirrored)),
        lit,
    };
};

/**
 * Water going over the lip of a doorway into a lower room: a dark sheet that bends over it, drawn out in strands as it falls, breaks
 * white at its foot and runs on in a fan until it is lost in the water there, or thins out over a dry floor.
 */
export const createSeaSpillMaterial = (shared: SharedUniforms): MeshBasicNodeMaterial => {
    const material = new MeshBasicNodeMaterial({
        name: 'seaSpill',
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
    });
    const { paces, strands, lace, foam } = spillLook;
    const { position, plane, falling, running, side, strength, ontoSea } = spillShape();
    material.positionNode = position;
    material.outputNode = Fn(() => {
        const { u_time, u_seaPattern } = shared;
        // The strands go faster down the fall than over the floor; each is laid by its own clock, so neither slides under the other.
        const gone = (rate: number) => plane.y.sub(u_time.mul(rate));
        const falls = u_seaPattern
            .sample(vec2(plane.x.div(strands.across), gone(paces.fall).div(strands.along)))
            .toVar();
        const over = u_seaPattern.sample(vec2(plane.x.div(1.1), gone(paces.run).div(1.4)).add(0.31)).toVar();
        const onFloor = smoothstep(0, 0.08, running).toVar();
        const drawn = mix(falls, over, onFloor).toVar();
        const fine = u_seaPattern.sample(vec2(plane.x, gone(paces.run * 1.3)).div(lace)).toVar();
        const { dark, lit } = darkWater(shared, drawn.zw.sub(0.5).mul(mix(float(0.75), float(0.5), onFloor)));
        // White where it lands, thinning out as it runs on.
        const lands = smoothstep(0.55, 1, falling)
            .mul(smoothstep(1, 0.05, running))
            .mul(strength)
            .toVar();
        const torn = drawn.x.mul(0.6).add(fine.x.mul(0.45)).toVar();
        const white = smoothstep(lands.mul(0.78).oneMinus(), lands.mul(0.78).oneMinus().add(0.35), torn)
            .add(smoothstep(0.5, 0.95, drawn.x).mul(falling).mul(onFloor.oneMinus()).mul(0.22))
            .clamp()
            .toVar();
        const color = mix(dark, vec3(...foam).mul(lit), white.mul(0.85));
        const edge = smoothstep(0, 0.05, side.sub(fine.y.mul(0.03)));
        // On water it is lost in it; on a floor it is a film that breaks up.
        const lost = running.oneMinus().mul(white.mul(0.75).add(0.15));
        const film = smoothstep(
            running.mul(0.9),
            running.mul(0.9).add(0.25),
            over.y.mul(0.55).add(fine.x.mul(0.3)).add(0.2),
        ).mul(0.62);
        const onward = mix(film, lost, ontoSea);
        const cover = mix(float(0.86), onward, onFloor)
            .mul(edge)
            .mul(smoothstep(0, 0.25, strength));
        return vec4(applyAtmosphericFog(shared, color, positionWorld), clamp(cover, 0, 1));
    })();
    return material;
};
