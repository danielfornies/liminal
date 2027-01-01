import { float } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SeaPoint } from '../../rendering/sea/swell';
import type { SharedUniforms } from '../sharedUniforms';

/** What the chart says of the sea at a world point, as the tide has it. */
export const chartAt = (shared: SharedUniforms, at: Node<'vec2'>): SeaPoint => {
    const { u_seaWindow, u_seaChart, u_seaTide } = shared;
    const texel = u_seaChart.sample(at.sub(u_seaWindow.xy).mul(u_seaWindow.z)).level(float(0)).toVar();
    return {
        depth: texel.x.sub(u_seaTide.x),
        out: texel.y.sub(u_seaTide.y),
        atRest: texel.y,
        outward: texel.zw,
    };
};
