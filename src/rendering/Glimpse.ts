import {
    BufferGeometry,
    CapsuleGeometry,
    DoubleSide,
    Float32BufferAttribute,
    Group,
    Mesh,
    MeshBasicMaterial,
    type PerspectiveCamera,
    type Scene,
    SphereGeometry,
    Vector3,
} from 'three';
import { type WolfEyePart, wolfEyeParts, wolfEyeTriangles } from '../construction/props/wolfEyes';
import type { Vec3 } from '../types/geometry';

/** How the figure comes and goes: looked at within `seen` radians, come within `near` metres, or after `seconds`. */
const glimpseConfig = { seen: 0.26, near: 4, seconds: 3.5 } as const;

/** What stands there: a person, or out in the snow a wolf. */
export type GlimpsedShape = 'person' | 'wolf';

/** A wolf side on or facing, in as few shapes as its outline needs, looking to +z. */
const burns = { heart: 0xff8a3c, embers: 0xe02412, rim: 0x6e0f0a } as const satisfies Record<WolfEyePart, number>;

const wolfShape = (dark: MeshBasicMaterial): Group => {
    const wolf = new Group();
    const limb = (from: Vec3, to: Vec3, radius: number) => {
        const [a, b] = [new Vector3(...from), new Vector3(...to)];
        const mesh = new Mesh(new CapsuleGeometry(radius, a.distanceTo(b), 3, 8), dark);
        mesh.position.copy(a).lerp(b, 0.5);
        mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), b.sub(a).normalize());
        wolf.add(mesh);
    };
    limb([0, 0.64, -0.36], [0, 0.66, 0.26], 0.15);
    limb([0, 0.7, 0.3], [0, 0.84, 0.52], 0.1);
    limb([0, 0.85, 0.54], [0, 0.8, 0.74], 0.055);
    limb([0, 0.62, -0.46], [0, 0.32, -0.66], 0.05);
    for (const x of [-0.08, 0.08]) {
        limb([x, 0.56, 0.24], [x, 0.04, 0.27], 0.035);
        limb([x, 0.56, -0.36], [x, 0.04, -0.42], 0.038);
        limb([x * 0.7, 0.9, 0.5], [x * 0.85, 1.01, 0.49], 0.018);
    }
    const triangles = wolfEyeTriangles();
    for (const part of wolfEyeParts) {
        const lit = new MeshBasicMaterial({ color: burns[part], side: DoubleSide });
        const shape = new BufferGeometry().setAttribute(
            'position',
            new Float32BufferAttribute(triangles[part].flat(2), 3),
        );
        for (const side of [-1, 1]) {
            const eye = new Mesh(shape, lit);
            eye.position.set(side * 0.036, 0.885, 0.626);
            eye.rotation.y = side * 0.4;
            eye.scale.set(side, 1, 1);
            wolf.add(eye);
        }
    }
    return wolf;
};

/** A person, as dark. */
const personShape = (dark: MeshBasicMaterial): Group => {
    const person = new Group();
    const body = new Mesh(new CapsuleGeometry(0.21, 1.05, 4, 10), dark);
    body.position.y = 0.84;
    body.scale.set(1, 1, 0.62);
    const head = new Mesh(new SphereGeometry(0.12, 12, 8), dark);
    head.position.y = 1.62;
    person.add(body, head);
    return person;
};

/**
 * A figure standing where the player can just see it: a dark shape of a person, or a wolf, at the edge of
 * sight, gone the moment it is looked at, approached, or after a few seconds, whichever comes first.
 */
export class Glimpse {
    private readonly figure = new Group();
    private readonly shapes: Record<GlimpsedShape, Group>;
    private shownFor = 0;
    private lookedAt = false;
    private readonly toFigure = new Vector3();
    private readonly look = new Vector3();

    constructor(scene: Scene) {
        const dark = new MeshBasicMaterial({ color: 0x050405 });
        this.shapes = { person: personShape(dark), wolf: wolfShape(dark) };
        this.figure.add(this.shapes.person, this.shapes.wolf);
        this.figure.visible = false;
        scene.add(this.figure);
    }

    get showing(): boolean {
        return this.figure.visible;
    }

    /** Whether the last figure to stand there was looked at, rather than come near or left unseen. */
    get wasLookedAt(): boolean {
        return this.lookedAt;
    }

    /** Stands the figure with its feet at `feet`, facing `toward`. */
    show(feet: Vec3, toward: Vec3, shape: GlimpsedShape = 'person'): void {
        this.shapes.person.visible = shape === 'person';
        this.shapes.wolf.visible = shape === 'wolf';
        this.figure.position.set(...feet);
        this.figure.rotation.set(0, Math.atan2(toward[0] - feet[0], toward[2] - feet[2]), 0);
        this.figure.visible = true;
        this.shownFor = 0;
        this.lookedAt = false;
    }

    /** Takes the figure away once it is looked at, come near, or has stood long enough. */
    update(deltaSeconds: number, camera: PerspectiveCamera): void {
        if (!this.figure.visible) return;

        this.shownFor += deltaSeconds;
        this.toFigure
            .copy(this.figure.position)
            .setY(this.figure.position.y + 1.4)
            .sub(camera.position);
        const distance = this.toFigure.length();
        const angle = this.toFigure.angleTo(camera.getWorldDirection(this.look));
        this.lookedAt = angle < glimpseConfig.seen;
        if (this.lookedAt || distance < glimpseConfig.near || this.shownFor > glimpseConfig.seconds) this.hide();
    }

    hide(): void {
        this.figure.visible = false;
    }
}
