import { abs, cos, Fn, float, Loop, length, mod, pow, sin, vec2 } from 'three/tsl';
import type { Node } from 'three/webgpu';

/** Tileable water caustics after Dave Hoskins' "Tileable Water Caustic"; tiles every unit of `position`. */
export const causticPattern = Fn(
    ([position, time]: [Node<'vec2'>, Node<'float'>]) => {
        const p = mod(position.mul(6.28318), 6.28318).sub(250).toVar();
        const wander = vec2(p).toVar();
        const brightness = float(1).toVar();
        Loop(4, ({ i }) => {
            const t = time.mul(float(3.5).div(float(i).add(1)).oneMinus()).toVar();
            wander.assign(
                p.add(
                    vec2(
                        cos(t.sub(wander.x)).add(sin(t.add(wander.y))),
                        sin(t.sub(wander.y)).add(cos(t.add(wander.x))),
                    ),
                ),
            );
            brightness.addAssign(
                float(1).div(
                    length(vec2(p.x.div(sin(wander.x.add(t)).div(0.005)), p.y.div(cos(wander.y.add(t)).div(0.005)))),
                ),
            );
        });
        const spread = float(1.17).sub(pow(brightness.div(4), 1.4));
        return pow(abs(spread), 8);
    },
    { position: 'vec2', time: 'float', return: 'float' },
);
