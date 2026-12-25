import {
    dot,
    exp,
    Fn,
    float,
    getViewPosition,
    If,
    length,
    max,
    min,
    normalize,
    pow,
    rtt,
    uniform,
    uv,
    vec3,
    vec4,
} from 'three/tsl';
import { HalfFloatType, type Node, type PerspectiveCamera, type TextureNode } from 'three/webgpu';
import { namedLoop } from '../materials/nodes/namedLoop';
import { sunlit } from '../materials/nodes/sunlit';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { halfView, startOfMarch, veilAt } from './halfView';

/**
 * How the air catches the sun. `reach` is how many metres off shafts are looked for, a little short of the edge of the
 * sun's shadow map; `perMeter` how much of the light a metre of air catches; `thins` how fast that light is lost again
 * on its way to the eye, a metre.
 */
const shaftConfig = { reach: 40, perMeter: 0.02, thins: 0.02 } as const;

/** The least light in the air worth drawing. */
const faintest = 0.004;

/**
 * Shafts of sun hanging in the air where a place catches it (`Atmosphere.sunShafts`), laid over the view after the scene
 * is drawn. Each pixel marches from the eye to whatever the depth says it shows, and wherever the sun's shadow map lets
 * the sun through, that air glows: so window bars, leaves and branches cut the light as they stand, and a shaft
 * passes in front of what is behind it. Looking towards the sun it is brightest.
 *
 * It is drawn at half the view's size. Where the air catches none it is not drawn, and costs one comparison a pixel.
 */
export class SunShafts {
    private drawn: ReturnType<typeof rtt> | null = null;

    constructor(
        private readonly shared: SharedUniforms,
        private readonly steps: number,
    ) {}

    /** Draws the shafts only where there are any. Their first drawing goes ahead anywhere, behind the title, to compile. */
    update(): void {
        if (this.drawn) this.drawn.autoUpdate = Math.max(...this.shared.u_sunShafts.value) > faintest;
    }

    /** The view `lit`, with the shafts of sun between the eye and what `depth` shows laid over it. */
    over(lit: Node<'vec4'>, depth: TextureNode, camera: PerspectiveCamera): Node<'vec4'> {
        const { u_sunShafts } = this.shared;
        const projectionInverse = uniform(camera.projectionMatrixInverse);
        const cameraWorld = uniform(camera.matrixWorld);
        const reachAt = (at: Node<'vec2'>) =>
            min(
                length(getViewPosition(at, depth.sample(at).level(float(0)).r, projectionInverse)),
                shaftConfig.reach,
            ).toVar();
        const airborne = max(u_sunShafts.r, max(u_sunShafts.g, u_sunShafts.b)).greaterThan(faintest);
        const glow = Fn(() => {
            const result = vec3(0).toVar();
            If(airborne, () => {
                const eye = cameraWorld.mul(vec4(0, 0, 0, 1)).xyz.toVar();
                const view = getViewPosition(uv(), float(0.5), projectionInverse);
                const direction = normalize(cameraWorld.mul(vec4(view, 0)).xyz).toVar();
                result.assign(this.march(eye, direction, reachAt(uv())));
            });
            return vec4(result, 1);
        })();
        const veil = rtt(glow, null, null, { resolutionScale: halfView, type: HalfFloatType });
        this.drawn = veil;
        return Fn(() => {
            const result = vec4(lit).toVar();
            If(airborne, () => {
                result.rgb.addAssign(veilAt(veil, reachAt(uv()), reachAt).rgb);
            });
            return result;
        })();
    }

    /** The sunlight the air throws to the eye along `direction`, out to `reach`. */
    private march(eye: Node<'vec3'>, direction: Node<'vec3'>, reach: Node<'float'>): Node<'vec3'> {
        const { shared, steps } = this;
        const start = startOfMarch().toVar();
        const caught = float(0).toVar();
        const stepLength = reach.div(steps).toVar();
        namedLoop('shaftStep', { start: 0, end: steps }, (index) => {
            const distance = float(index).add(start).mul(stepLength).toVar();
            caught.addAssign(
                sunlit(shared, eye.add(direction.mul(distance))).mul(exp(distance.mul(-shaftConfig.thins))),
            );
        });
        const facing = max(dot(direction, normalize(shared.u_sunDirection)), 0).toVar();
        const thrown = float(0.3).add(pow(facing, 4).mul(0.7)).add(pow(facing, 24).mul(1.2));
        return shared.u_sunShafts.mul(caught.mul(stepLength).mul(shaftConfig.perMeter).mul(thrown));
    }
}
