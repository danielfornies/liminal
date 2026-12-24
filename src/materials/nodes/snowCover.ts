import {
    clamp,
    dot,
    Fn,
    float,
    floor,
    fract,
    fwidth,
    If,
    length,
    max,
    mix,
    normalize,
    smoothstep,
    vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { channels } from '../../rendering/atmosphere/atmosphereBlend';
import { openSkyAt } from '../../rendering/weather/CoverMap';
import type { SharedUniforms } from '../sharedUniforms';
import { airChannel } from './air';
import { dryOver, seaSoaked } from './sea';
import { viewToWorld, worldToView } from './wetness';

/**
 * How snow lies on the world: `windward` is the way the wind that plastered it blew, which is not the wind now;
 * `lies` how steep a face it still lies on, as the height of its normal, thinly and then deep; `sheds` how much
 * of a surface it is blown off (ice) still holds it.
 */
const snowConfig = {
    windward: [-0.86, 0.12, -0.5],
    lies: [0.34, 0.62],
    sheds: [0.55, 0.72],
    roughness: 0.82,
} as const;

const snowHash = Fn(
    ([cell]: [Node<'vec3'>]) => {
        const p = fract(cell.mul(vec3(0.1031, 0.103, 0.0973))).toVar();
        p.addAssign(dot(p, p.yxz.add(33.33)));
        return fract(p.xxy.add(p.yzz).mul(p.zyx));
    },
    { cell: 'vec3', return: 'vec3' },
);

/** Smooth noise from 0 to 1 through space, so snow breaks up the same way down every side of a thing. */
const snowNoise = Fn(
    ([point]: [Node<'vec3'>]) => {
        const cell = floor(point).toVar();
        const f = fract(point).toVar();
        const eased = f.mul(f).mul(f.mul(-2).add(3)).toVar();
        const corner = (x: number, y: number, z: number) => snowHash(cell.add(vec3(x, y, z))).x;
        const low = mix(
            mix(corner(0, 0, 0), corner(1, 0, 0), eased.x),
            mix(corner(0, 0, 1), corner(1, 0, 1), eased.x),
            eased.z,
        );
        const high = mix(
            mix(corner(0, 1, 0), corner(1, 1, 0), eased.x),
            mix(corner(0, 1, 1), corner(1, 1, 1), eased.x),
            eased.z,
        );
        return mix(low, high, eased.y);
    },
    { point: 'vec3', return: 'float' },
);

/** How a surface takes snow: `lies` as anything does, or blown `thin`, as off ice. */
export type SnowHold = 'lies' | 'thin';

/** The snow on a surface: how much of it hides what is under it, from 0 to 1, and its colour, normal and roughness. */
export type Snow = { amount: Node<'float'>; color: Node<'vec3'>; normal: Node<'vec3'>; roughness: Node<'float'> };

/**
 * Snow lying on whatever faces the sky, and plastered thinly on what faced the wind that brought it, as thick as
 * the place's `snowCover` says and nowhere under a roof (`CoverMap`). Its edge is ragged, it rounds off what it
 * covers, and close to, a crystal glints here and there. `normal` is the surface's with its bumps, in view space.
 * Costs nothing where no snow lies near (`u_snowNear`). Reads derivatives, so it is called outside any branch.
 */
export const snowOn = (
    shared: SharedUniforms,
    {
        position,
        surfaceNormal,
        normal,
        hold,
        bySea,
    }: {
        position: Node<'vec3'>;
        surfaceNormal: Node<'vec3'>;
        normal: Node<'vec3'>;
        hold: SnowHold;
        /** Whether the sea reaches it. */
        bySea: boolean;
    },
): Snow => {
    const footprint = length(fwidth(position)).toVar();
    const amount = float(0).toVar();
    const color = vec3(0.8, 0.86, 0.94).toVar();
    const settled = vec3(normal).toVar();
    const roughness = float(snowConfig.roughness).toVar();
    If(shared.u_snowNear.greaterThan(0.001), () => {
        const lying = airChannel(shared, position.xz, channels.snowCover)
            .mul(clamp(shared.u_snowNear.mul(8), 0, 1))
            .toVar();
        // None lies under the sea, nor where it has just run.
        if (bySea)
            If(shared.u_sea.y.greaterThan(0).and(position.y.lessThan(dryOver(shared))), () => {
                lying.mulAssign(seaSoaked(shared, position, airChannel(shared, position.xz, channels.sea)).oneMinus());
            });
        amount.assign(lying);
        // What faces down or lies under a roof takes none: most of a room or a wood is spared the rest.
        If(lying.greaterThan(0.01).and(surfaceNormal.y.greaterThan(-0.35)), () => {
            const bumped = viewToWorld(normal).toVar();
            const broad = snowNoise(position.mul(1.7)).toVar();
            const fine = snowNoise(position.mul(vec3(9, 13, 9))).toVar();
            const ragged = broad.mul(0.6).add(fine.mul(0.4)).sub(0.5).toVar();
            const facing = mix(surfaceNormal.y, bumped.y, 0.4).add(ragged.mul(0.45)).toVar();
            const { lies, windward, sheds } = snowConfig;
            const level = smoothstep(lies[0], lies[1], facing).toVar();
            if (hold === 'thin') {
                const drifts = snowNoise(vec3(position.x.mul(0.34), 3.1, position.z.mul(0.34)).add(broad.mul(0.35)));
                level.mulAssign(smoothstep(sheds[0], sheds[1], drifts.add(fine.sub(0.5).mul(0.16))));
            }
            // Rime on what stood in the wind, in crusts that follow the bumps under them.
            const intoWind = dot(mix(surfaceNormal, bumped, 0.45), normalize(vec3(...windward)));
            const crust = broad.mul(0.8).add(fine.mul(0.2)).sub(0.5);
            const rime = smoothstep(0.7, 1.15, intoWind.add(crust.mul(1.1))).mul(hold === 'thin' ? 0 : 0.7);
            const thinning = smoothstep(0, 0.55, lying.add(ragged.mul(0.5).mul(lying.oneMinus())));
            const open = openSkyAt(shared, position.add(vec3(surfaceNormal.x, 0, surfaceNormal.z).mul(0.3)));
            amount.assign(max(level, rime).mul(thinning).mul(open));
            const sunk = broad.mul(0.1).add(fine.mul(0.07)).add(0.86);
            color.assign(vec3(0.8, 0.86, 0.94).mul(sunk));
            // Snow rounds off what it lies on, and settles towards level.
            const rounded = normalize(mix(bumped, mix(surfaceNormal, vec3(0, 1, 0), 0.25), 0.7));
            const glinting = smoothstep(0.0012, 0.006, footprint).oneMinus().toVar();
            const tilt = vec3(0).toVar();
            If(glinting.greaterThan(0), () => {
                const crystal = snowHash(floor(position.mul(140))).toVar();
                const lit = smoothstep(0.985, 0.99, crystal.x).mul(glinting);
                tilt.assign(vec3(crystal.y.sub(0.5), 0, crystal.z.sub(0.5)).mul(lit.mul(1.6)));
                roughness.assign(mix(roughness, 0.22, lit));
            });
            settled.assign(worldToView(normalize(rounded.add(tilt))));
        }).Else(() => {
            amount.assign(0);
        });
    });
    return { amount, color, normal: normalize(mix(normal, settled, amount)), roughness };
};
