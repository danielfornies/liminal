import {
    abs,
    Continue,
    clamp,
    cos,
    dot,
    exp,
    Fn,
    float,
    If,
    length,
    max,
    min,
    select,
    sin,
    smoothstep,
    sqrt,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { rippleCount, type SharedUniforms } from '../sharedUniforms';
import { namedLoop } from './namedLoop';

const gravity = 9.81;
/** About how wide what breaks the surface is (a foot, a leg), in metres: the rings it raises are near 1 / size. */
const rippleSize = 0.045;

/**
 * Rings spreading from where something broke the surface. Water waves disperse: long waves outrun short ones,
 * so at distance d and age t the crests passing have wavenumber k = g t^2 / (4 d^2) and phase g t^2 / (4 d).
 * A disturbance about `rippleSize` across mostly raises waves near k = 1 / size, so each splash leaves a
 * train of rings, longer at the front and finer behind, that runs outwards while its centre falls calm.
 */
const rippleDisturbance = (shared: SharedUniforms, position: Node<'vec2'>): Node<'vec3'> =>
    Fn(() => {
        const disturbance = vec3(0).toVar();
        namedLoop('ripple', { start: 0, end: rippleCount }, (i) => {
            const ripple = shared.u_ripples.element(i).toVar();
            const age = shared.u_time.sub(ripple.z).toVar();
            If(age.lessThanEqual(0).or(age.greaterThan(4)).or(ripple.w.lessThanEqual(0)), () => {
                Continue();
            });
            const offset = position.sub(ripple.xy).toVar();
            const distanceToCenter = length(offset).add(0.02).toVar();
            // Beyond about 0.9 m for each second of age only the faint long front of the train has arrived: let it
            // thin out to nothing there rather than pay for the rest of it.
            const front = smoothstep(age.mul(0.7).add(0.2), age.mul(0.95).add(0.3), distanceToCenter)
                .oneMinus()
                .toVar();
            If(front.lessThanEqual(0), () => {
                Continue();
            });
            const wavenumber = age.mul(age).mul(gravity).div(distanceToCenter.mul(distanceToCenter).mul(4)).toVar();
            const scaled = wavenumber.mul(rippleSize).toVar();
            const band = scaled
                .mul(scaled)
                .mul(exp(scaled.mul(scaled).negate()))
                .toVar();
            const phase = wavenumber.mul(distanceToCenter).toVar();
            const fade = ripple.w
                .mul(front)
                .mul(exp(age.mul(-0.55)))
                .div(sqrt(distanceToCenter.mul(5).add(1)))
                .toVar();
            // Height goes as cos(phase) / k: its slope as sin(phase), its curvature, which focuses light, as -k cos(phase).
            disturbance.addAssign(
                vec3(
                    offset.div(distanceToCenter).mul(sin(phase).mul(band).mul(fade).mul(0.42)),
                    cos(phase).mul(scaled).mul(band).mul(fade).mul(-2.4),
                ),
            );
        });
        return disturbance;
    })();

/**
 * How far those same rings lift the water at `position`, in metres: the height whose slope `rippleDisturbance`
 * gives, cos(phase) / k of it, which is size * scaled * exp(-scaled^2) and so stays small where k does.
 */
export const rippleHeight = (shared: SharedUniforms, position: Node<'vec2'>): Node<'float'> =>
    Fn(() => {
        const height = float(0).toVar();
        namedLoop('ripple', { start: 0, end: rippleCount }, (i) => {
            const ripple = shared.u_ripples.element(i).toVar();
            const age = shared.u_time.sub(ripple.z).toVar();
            If(age.lessThanEqual(0).or(age.greaterThan(4)).or(ripple.w.lessThanEqual(0)), () => {
                Continue();
            });
            const distanceToCenter = length(position.sub(ripple.xy)).add(0.02).toVar();
            const wavenumber = age.mul(age).mul(gravity).div(distanceToCenter.mul(distanceToCenter).mul(4)).toVar();
            const scaled = wavenumber.mul(rippleSize).toVar();
            const fade = ripple.w.mul(exp(age.mul(-0.55))).div(sqrt(distanceToCenter.mul(5).add(1)));
            height.addAssign(
                cos(wavenumber.mul(distanceToCenter))
                    .mul(scaled.mul(rippleSize))
                    .mul(exp(scaled.mul(scaled).negate()))
                    .mul(fade)
                    .mul(0.42),
            );
        });
        return height;
    })();

/**
 * A smooth mound of water `shape.w` metres high (a hollow if negative), centred `shape.x` metres ahead of a body
 * heading along `heading`, `shape.y` along that by `shape.z` across: h = shape.w exp(-x^2 - y^2). Gives its
 * slope, the gradient of h, and as `z` how it focuses light, -0.08 times its Laplacian, as `waterDisturbance` does.
 */
const waterMound = Fn(
    ([ahead, across, heading, side, shape]: [
        Node<'float'>,
        Node<'float'>,
        Node<'vec2'>,
        Node<'vec2'>,
        Node<'vec4'>,
    ]) => {
        const x = ahead.sub(shape.x).div(shape.y).toVar();
        const y = across.div(shape.z).toVar();
        const h = shape.w.mul(exp(x.mul(x).add(y.mul(y)).negate())).toVar();
        const slope = heading
            .mul(x.mul(-2).div(shape.y))
            .sub(side.mul(y.mul(2).div(shape.z)))
            .mul(h);
        const laplacian = h.mul(
            x
                .mul(x)
                .mul(4)
                .sub(2)
                .div(shape.y.mul(shape.y))
                .add(y.mul(y).mul(4).sub(2).div(shape.z.mul(shape.z))),
        );
        return vec3(slope, laplacian.mul(-0.08));
    },
    { ahead: 'float', across: 'float', heading: 'vec2', side: 'vec2', shape: 'vec4', return: 'vec3' },
);

/** Where a point of water lies from a body wading through it, in the frame of the way its water flows. */
type WaderFrame = {
    distanceToBody: Node<'float'>;
    radial: Node<'vec2'>;
    speed: Node<'float'>;
    moving: Node<'float'>;
    heading: Node<'vec2'>;
    side: Node<'vec2'>;
    ahead: Node<'float'>;
    across: Node<'float'>;
    behind: Node<'float'>;
};

const waderFrame = (shared: SharedUniforms, offset: Node<'vec2'>, distanceToBody: Node<'float'>): WaderFrame => {
    const flow = shared.u_waderFlow.xy;
    const speed = length(flow).toVar();
    const heading = flow.div(max(speed, 1e-3)).toVar();
    const side = vec2(heading.y.negate(), heading.x).toVar();
    const ahead = dot(offset, heading).toVar();
    return {
        distanceToBody,
        radial: offset.div(distanceToBody),
        speed,
        moving: clamp(speed.div(0.85), 0, 1.4).mul(shared.u_waderFlow.z).toVar(),
        heading,
        side,
        ahead,
        across: dot(offset, side).toVar(),
        behind: ahead.negate().toVar(),
    };
};

/** Choppy crossing wavelets, as strong as `churn`. */
const waderChop = (shared: SharedUniforms, position: Node<'vec2'>, churn: Node<'float'>): Node<'vec3'> => {
    const p = position.mul(11).toVar();
    const t = shared.u_time;
    const chop = vec2(
        sin(
            p.x
                .mul(1.3)
                .add(t.mul(6.1))
                .add(sin(p.y.mul(0.9).sub(t.mul(4.3))).mul(2)),
        ).add(
            sin(
                p.y
                    .mul(2.3)
                    .sub(t.mul(7.7))
                    .add(sin(p.x.mul(1.7).add(t.mul(3.1))).mul(1.5)),
            ),
        ),
        cos(
            p.y
                .mul(1.1)
                .sub(t.mul(5.3))
                .add(sin(p.x.mul(1.4).add(t.mul(3.7))).mul(2)),
        ).add(
            cos(
                p.x
                    .mul(2.1)
                    .add(t.mul(6.9))
                    .add(sin(p.y.mul(1.9).sub(t.mul(2.9))).mul(1.5)),
            ),
        ),
    ).toVar();
    return vec3(chop.mul(0.035), chop.x.mul(chop.y).mul(0.35)).mul(churn);
};

/**
 * Water heaped against the legs all round, higher and nearer in front as they push on: h = a exp(-((r - r0) s)^2),
 * whose slope runs along the radius as -2 s^2 (r - r0) h and whose curvature is (4 s^4 (r - r0)^2 - 2 s^2) h.
 */
const waderHeap = (frame: WaderFrame, agitation: Node<'float'>): Node<'vec3'> => {
    const facing = frame.ahead.div(frame.distanceToBody);
    const rim = float(0.24)
        .sub(facing.mul(0.05).mul(min(frame.moving, 1)))
        .toVar();
    const fromRim = frame.distanceToBody.sub(rim).toVar();
    const scaledFromRim = fromRim.mul(9);
    const heap = agitation
        .mul(0.011)
        .mul(max(facing, 0).mul(frame.moving).mul(1.2).add(1))
        .mul(exp(scaledFromRim.mul(scaledFromRim).negate()))
        .toVar();
    return vec3(frame.radial.mul(fromRim.mul(-162).mul(heap)), heap.mul(float(13).sub(fromRim.mul(fromRim).mul(2100))));
};

/**
 * The V of a Kelvin wake behind a moving body: crests across the track, of wavelength 2 pi v^2 / g, filling a
 * wedge whose arms spread at 19.5 degrees either side, where shorter crests run obliquely outwards.
 */
const kelvinWake = (frame: WaderFrame): Node<'vec3'> => {
    const { speed, moving, heading, side, across, behind, distanceToBody } = frame;
    const wake = vec3(0).toVar();
    const wavenumber = clamp(float(gravity).div(max(speed.mul(speed), 1e-3)), 8, 32).toVar();
    const reach = smoothstep(0.1, 0.5, behind)
        .mul(exp(behind.div(-1.5)))
        .mul(smoothstep(2.8, 3.6, distanceToBody).oneMinus())
        .mul(moving)
        .toVar();
    const spread = abs(across).toVar();
    const edge = behind.mul(0.354).toVar();
    // Crests across the track, filling the wedge: h = a cos(k behind), its slope a k sin(k behind) along the heading.
    const transverse = reach
        .mul(0.035)
        .mul(smoothstep(edge.sub(0.05), edge.add(0.08), spread).oneMinus())
        .toVar();
    const phase = wavenumber.mul(behind).toVar();
    wake.addAssign(vec3(heading.mul(sin(phase).mul(transverse)), cos(phase).mul(transverse).mul(wavenumber).mul(0.08)));
    // Shorter crests along each arm, running outwards and back.
    const fromArm = spread.sub(edge).div(behind.mul(0.12).add(0.06));
    const divergent = reach
        .mul(0.05)
        .mul(exp(fromArm.mul(fromArm).negate()))
        .toVar();
    If(divergent.greaterThan(1e-4), () => {
        const outward = select(across.lessThan(0), float(-1), float(1));
        const shorter = wavenumber.mul(1.8).toVar();
        const armPhase = shorter.mul(behind.mul(0.5).add(spread.mul(0.866))).toVar();
        wake.addAssign(
            vec3(
                heading
                    .mul(0.5)
                    .sub(side.mul(outward.mul(0.866)))
                    .mul(sin(armPhase).mul(divergent)),
                cos(armPhase).mul(divergent).mul(shorter).mul(0.08),
            ),
        );
    });
    return wake;
};

/**
 * Water moved by a body wading through it. Around the legs, choppy crossing wavelets and a swell heaped against
 * them. Moving, a bow wave pushed up in front, a hollow drawn down behind, rougher water churned up in its lee,
 * and a Kelvin wake. All of it stands still around the body as it goes, as a wake does. `u_waderFlow.xy` is the
 * water's own momentum, which lags the body's, so the wake swings round late on a turn and dies away a moment after
 * stopping.
 */
const waderDisturbance = (shared: SharedUniforms, position: Node<'vec2'>): Node<'vec3'> =>
    Fn(() => {
        const disturbance = vec3(0).toVar();
        const agitation = shared.u_wader.z;
        const offset = position.sub(shared.u_wader.xy).toVar();
        const distanceToBody = length(offset).add(1e-3).toVar();
        If(agitation.greaterThan(0).and(distanceToBody.lessThanEqual(3.6)), () => {
            const frame = waderFrame(shared, offset, distanceToBody);
            const { ahead, across, behind, heading, side, moving } = frame;
            // Chop around the legs, rougher in the water churned up behind them.
            const near = smoothstep(0.2, 0.9, distanceToBody).oneMinus();
            const lee = exp(across.mul(across).mul(-14))
                .mul(smoothstep(0, 0.35, behind))
                .mul(exp(behind.div(-1.3)));
            const churn = near.mul(agitation).add(lee.mul(moving).mul(0.7)).toVar();
            If(churn.greaterThan(0.002), () => {
                disturbance.addAssign(waderChop(shared, position, churn));
            });
            disturbance.addAssign(waderHeap(frame, agitation));
            If(moving.greaterThan(0.02), () => {
                // The bow wave pushed up ahead, and the hollow left behind before the water closes in again.
                disturbance.addAssign(
                    waterMound(ahead, across, heading, side, vec4(0.3, 0.14, 0.32, moving.mul(0.018))),
                );
                disturbance.addAssign(
                    waterMound(ahead, across, heading, side, vec4(-0.42, 0.3, 0.2, moving.mul(-0.011))),
                );
                If(behind.greaterThanEqual(0.1), () => {
                    disturbance.addAssign(kelvinWake(frame));
                });
            });
        });
        return disturbance;
    })();

/**
 * How the water at `position` is disturbed: `xy` its slope, `z` how much it focuses the light passing through it
 * onto whatever lies below, positive under a lens of water, negative where it spreads the light thin.
 */
export const waterDisturbance = (shared: SharedUniforms, position: Node<'vec2'>): Node<'vec3'> =>
    rippleDisturbance(shared, position).add(waderDisturbance(shared, position));
