import { AdditiveBlending, BackSide, Mesh, SphereGeometry, Vector3 } from 'three';
import { cameraPosition, dot, max, normalize, positionWorld, smoothstep, uniform, vec3, vec4 } from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { abyssConfig } from '../../design/abyss';
import { spaceNoise } from '../../materials/nodes/spaceNoise';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { clamp, dampFactor, lerp, smoothstep as step } from '../../shared/math';
import { anyWithin } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';

/**
 * How the light down in the abyss looks. It lies all round the eye, `far` metres off, so that it is behind whatever is
 * down there, and is seen `down` radians under the way out to sea, or under someone who falls. `strength` is under 1,
 * since the eyes are wide open there, and `behind` how bright it stands behind the great thing as that comes.
 */
const glowConfig = { far: 126, down: 0.3, falling: 0.95, strength: 0.15, behind: 2.2 } as const;

/** The colour of light that living water gives where something stirs it. */
export const stirredWater: Vec3 = [0.1, 0.62, 0.72];

/** How strongly the light burns, `at` seconds into a glow that `lasts` so long: it wells up, wavers, and dies away. */
const wellingAt = (at: number, lasts: number): number => {
    const waver = 0.82 + 0.18 * Math.sin(at * 3.1 + Math.sin(at * 7.3));
    return step(0, 1.5, at) * (1 - step(lasts * 0.5, lasts, at)) * waver;
};

/** The cold light that wells up far down past the lip now and then, and shows the shapes of what lies before it. */
export class AbyssGlow {
    readonly mesh: Mesh;
    private readonly strength = uniform(0);
    private readonly towards = uniform(new Vector3(0, -0.3, 1));
    private readonly wanted = new Vector3();
    private until = 0;
    private lasts = 0;
    private at = 0;
    private wasThere = false;
    private wasFalling = false;

    constructor(
        private readonly shared: SharedUniforms,
        layer: number,
    ) {
        const material = new MeshBasicNodeMaterial({
            name: 'abyssGlow',
            fog: false,
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            side: BackSide,
        });
        material.outputNode = vec4(this.lightAlong(normalize(positionWorld.sub(cameraPosition))), 1);
        this.mesh = new Mesh(new SphereGeometry(glowConfig.far, 32, 20), material);
        this.mesh.name = 'abyssGlow';
        this.mesh.frustumCulled = false;
        this.mesh.visible = false;
        this.mesh.layers.set(layer);
    }

    /** Its light as seen along `look`, a unit vector from the eye: broad drifts of it, brightest at its heart. */
    lightAlong(look: Node<'vec3'>): Node<'vec3'> {
        const time = this.shared.u_time;
        const drifts = spaceNoise(look.mul(vec3(2.6, 4.2, 2.6)).add(vec3(0, time.mul(-0.05), time.mul(0.03))))
            .mul(0.75)
            .add(spaceNoise(look.mul(9).add(vec3(time.mul(0.04), time.mul(-0.09), 0))).mul(0.25));
        const heart = smoothstep(0.52, 1, max(dot(look, normalize(this.towards)), 0)).pow(2);
        return vec3(...stirredWater)
            .mul(heart.mul(smoothstep(0.1, 0.9, drifts).mul(0.75).add(0.25)))
            .mul(this.strength);
    }

    /** How strongly it burns now, from 0 to about 1. */
    get now(): number {
        return this.strength.value / glowConfig.strength;
    }

    hide(): void {
        this.mesh.visible = false;
        this.strength.value = 0;
        this.wasThere = false;
    }

    /**
     * Burns about `eye`, `outward` being the way out to sea, and lower the more of `falling` there is, from 0 to 1.
     * Where something comes, it burns `behind` that, as far as it has come.
     */
    update(
        deltaSeconds: number,
        eye: Vector3,
        outward: Vec2,
        falling: number,
        behind?: { way: Vec3; come: number },
    ): void {
        const { every, first } = abyssConfig.glow;
        if (!this.wasThere) this.until = first;
        this.wasThere = true;
        this.at += deltaSeconds;
        this.until -= deltaSeconds;
        // Whoever is let go sees soon what they are falling towards.
        if (falling > 0 && !this.wasFalling && this.at > this.lasts) this.until = Math.min(this.until, 0.6);
        this.wasFalling = falling > 0;
        if (this.until <= 0) {
            this.lasts = anyWithin(abyssConfig.glow.lasts);
            this.at = 0;
            this.until = this.lasts + anyWithin(every) * (1 - 0.7 * falling);
        }
        const welling = this.at < this.lasts ? wellingAt(this.at, this.lasts) : 0;
        const come = behind ? behind.come * glowConfig.behind : 0;
        this.strength.value = clamp(Math.max(welling, come), 0, glowConfig.behind) * glowConfig.strength;
        const down = lerp(glowConfig.down, glowConfig.falling, falling);
        const [x, y, z] = behind?.way ?? [outward[0] * Math.cos(down), -Math.sin(down), outward[1] * Math.cos(down)];
        this.towards.value.lerp(this.wanted.set(x, y, z), behind ? dampFactor(3, deltaSeconds) : 1);
        this.mesh.position.copy(eye);
        this.mesh.visible = this.strength.value > 0;
    }
}
