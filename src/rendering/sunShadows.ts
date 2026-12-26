import { type DepthTexture, DirectionalLight, type Scene } from 'three';
import { cos, Fn, float, If, interleavedGradientNoise, screenCoordinate, sin, texture, vec2 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { turnedDisc } from '../materials/nodes/turnedDisc';

/** What three.js hands a shadow filter: the map, and where in it the surface lies, in x and y, and how deep, in z. */
type ShadowRead = { depthTexture: DepthTexture; shadowCoord: Node<'vec3'> };

/**
 * three.js's own soft shadow (`PCFShadowFilter`), pixel for pixel: five reads over a disc `radius` texels wide,
 * turned anew at each pixel. It works out one angle for all five, and reads nothing outside the map.
 */
export const sunShadowFilter =
    (radius: number, mapSize: number) =>
    ({ depthTexture, shadowCoord }: ShadowRead): Node<'float'> =>
        Fn(() => {
            const at = shadowCoord.toVar();
            const lit = float(1).toVar();
            If(at.greaterThanEqual(0).all().and(at.lessThanEqual(1).all()), () => {
                const angle = interleavedGradientNoise(screenCoordinate.xy)
                    .mul(2 * Math.PI)
                    .toVar();
                const turn = vec2(cos(angle), sin(angle))
                    .mul(radius / mapSize)
                    .toVar();
                lit.assign(0);
                for (const way of turnedDisc(turn, 5)) {
                    lit.addAssign(
                        texture(depthTexture, at.xy.add(way))
                            .compare(at.z)
                            .mul(1 / 5),
                    );
                }
            });
            return lit;
        })();

/**
 * Calls `draw`, which leaves part of `scene` out, without letting it draw the sun's shadows, should they be due:
 * they would miss the walls left out, and the sun would shine through them. The next whole view draws them.
 */
export const withoutSunShadows = (scene: Scene, draw: () => void): void => {
    const due = scene.children.filter(
        (child): child is DirectionalLight => child instanceof DirectionalLight && child.shadow.needsUpdate,
    );
    for (const sun of due) sun.shadow.needsUpdate = false;
    draw();
    for (const sun of due) sun.shadow.needsUpdate = true;
};
