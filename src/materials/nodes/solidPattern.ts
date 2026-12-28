import {
    abs,
    clamp,
    dot,
    Fn,
    float,
    floor,
    fract,
    If,
    Loop,
    length,
    mix,
    normalLocal,
    pow,
    sin,
    smoothstep,
    vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SolidPattern } from '../materialSpec';
import { namedLoop } from './namedLoop';

/** A value from 0 to 1 for each point of a lattice, and only a rough one between them. */
export const solidHash = Fn(
    ([point]: [Node<'vec3'>]) => {
        const p = fract(point.mul(0.3183099).add(0.1)).mul(17).toVar();
        return fract(p.x.mul(p.y).mul(p.z).mul(p.x.add(p.y).add(p.z)));
    },
    { point: 'vec3', return: 'float' },
);

/** Smooth noise from 0 to 1 at every point of space, a value to a metre. */
export const solidNoise = Fn(
    ([x]: [Node<'vec3'>]) => {
        const i = floor(x).toVar();
        const f = fract(x).toVar();
        const u = f.mul(f).mul(f.mul(-2).add(3)).toVar();
        const corner = (cx: number, cy: number, cz: number) => solidHash(i.add(vec3(cx, cy, cz)));
        return mix(
            mix(mix(corner(0, 0, 0), corner(1, 0, 0), u.x), mix(corner(0, 1, 0), corner(1, 1, 0), u.x), u.y),
            mix(mix(corner(0, 0, 1), corner(1, 0, 1), u.x), mix(corner(0, 1, 1), corner(1, 1, 1), u.x), u.y),
            u.z,
        );
    },
    { x: 'vec3', return: 'float' },
);

export const solidFbm = Fn(
    ([point]: [Node<'vec3'>]) => {
        const p = vec3(point).toVar();
        const sum = float(0).toVar();
        const amplitude = float(0.5).toVar();
        Loop(4, () => {
            sum.addAssign(amplitude.mul(solidNoise(p)));
            p.assign(p.mul(2.03).add(1.7));
            amplitude.mulAssign(0.5);
        });
        return sum;
    },
    { point: 'vec3', return: 'float' },
);

/** Marble: thin dark veins wandering through a cloudy ground. */
const veins = Fn(
    ([p]: [Node<'vec3'>]) => {
        const turbulence = solidFbm(p.mul(0.7)).toVar();
        const vein = abs(
            sin(
                dot(p, vec3(0.55, 1.1, 0.35))
                    .mul(1.3)
                    .add(turbulence.mul(7)),
            ),
        );
        const second = abs(
            sin(
                dot(p, vec3(-0.9, 0.4, 0.8))
                    .mul(2.1)
                    .add(solidFbm(p.mul(1.3).add(4)).mul(6)),
            ),
        );
        return clamp(
            pow(vein.oneMinus(), 14).add(pow(second.oneMinus(), 22).mul(0.45)).add(turbulence.sub(0.45).mul(0.18)),
            0,
            1,
        );
    },
    { p: 'vec3', return: 'float' },
);

/** Crackle glaze: the edges of irregular cells, as a glaze crazes when it cools. */
const crackle = Fn(
    ([p]: [Node<'vec3'>]) => {
        const cell = floor(p).toVar();
        const local = fract(p).toVar();
        const nearest = float(8).toVar();
        const second = float(8).toVar();
        const near = { start: -1, end: 1, inclusive: true };
        namedLoop('x', near, (i) => {
            namedLoop('y', near, (j) => {
                namedLoop('z', near, (k) => {
                    const offset = vec3(float(i), float(j), float(k)).toVar();
                    const at = cell.add(offset).toVar();
                    const seed = offset.add(vec3(solidHash(at), solidHash(at.add(7.1)), solidHash(at.add(13.7))));
                    const distance = length(seed.sub(local)).toVar();
                    If(distance.lessThan(nearest), () => {
                        second.assign(nearest);
                        nearest.assign(distance);
                    }).ElseIf(distance.lessThan(second), () => {
                        second.assign(distance);
                    });
                });
            });
        });
        return smoothstep(0, 0.06, second.sub(nearest)).oneMinus();
    },
    { p: 'vec3', return: 'float' },
);

/** Patina: blotches gathering and running down, as weather leaves them on bronze. */
const patina = Fn(
    ([p]: [Node<'vec3'>]) => {
        const blotch = solidFbm(p.mul(vec3(1, 0.45, 1)));
        return smoothstep(0.48, 0.62, blotch.add(solidNoise(p.mul(6)).mul(0.08)));
    },
    { p: 'vec3', return: 'float' },
);

/**
 * What centuries of rain leave on a statue standing on a floor at 0: dark runs down its sides, a crust over whatever faces `up`, blotches where
 * the damp stays, and pits gone black.
 */
const runs = Fn(
    ([p, up]: [Node<'vec3'>, Node<'float'>]) => {
        const run = smoothstep(0.4, 0.56, solidFbm(p.mul(vec3(17, 0.8, 17)))).toVar();
        const damp = smoothstep(0.42, 0.6, solidFbm(p.mul(3.6).add(5))).toVar();
        const crust = smoothstep(0.15, 0.75, up).mul(damp.mul(0.5).add(0.45));
        const pit = smoothstep(0.7, 0.8, solidNoise(p.mul(42)));
        // They start from the head and shoulders, and thin out on their way to the feet.
        const fed = smoothstep(0.1, 1.35, p.y).mul(0.55).add(0.45);
        return clamp(run.mul(fed).mul(damp.mul(0.15).add(0.85)).add(crust.mul(0.7)).add(pit.mul(0.45)), 0, 1);
    },
    { p: 'vec3', up: 'float', return: 'float' },
);

const patterns = { veins, crackle, patina, runs } satisfies Record<SolidPattern, unknown>;

/** How much of `pattern`'s colour shows at a point, from 0 to 1. */
export const solidPattern = (pattern: SolidPattern, point: Node<'vec3'>): Node<'float'> =>
    pattern === 'runs' ? runs(point, normalLocal.y) : patterns[pattern](point);
