import {
    CapsuleGeometry,
    Group,
    Mesh,
    MeshBasicMaterial,
    type PerspectiveCamera,
    type Scene,
    SphereGeometry,
    Vector3,
} from 'three';
import type { Vec3 } from '../types/geometry';

/** How the figure comes and goes: looked at within `seen` radians, come within `near` metres, or after `seconds`. */
const glimpseConfig = { seen: 0.26, near: 4, seconds: 3.5 } as const;

/**
 * A figure standing where the player can just see it: a dark shape of a person, at the edge of sight,
 * gone the moment it is looked at, approached, or after a few seconds, whichever comes first.
 */
export class Glimpse {
    private readonly figure = new Group();
    private shownFor = 0;
    private lookedAt = false;
    private readonly toFigure = new Vector3();
    private readonly look = new Vector3();

    constructor(scene: Scene) {
        const dark = new MeshBasicMaterial({ color: 0x050405 });
        const body = new Mesh(new CapsuleGeometry(0.21, 1.05, 4, 10), dark);
        body.position.y = 0.84;
        body.scale.set(1, 1, 0.62);
        const head = new Mesh(new SphereGeometry(0.12, 12, 8), dark);
        head.position.y = 1.62;
        this.figure.add(body, head);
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
    show(feet: Vec3, toward: Vec3): void {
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
