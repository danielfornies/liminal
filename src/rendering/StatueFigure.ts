import { Box3, Frustum, Matrix4, type Mesh, type Object3D, type PerspectiveCamera, type Scene, Vector3 } from 'three';
import { meshFrom } from '../construction/buildChunk';
import type { DrawnMesh } from '../construction/merge';
import type { DreamerPose } from '../construction/props/dreamer/poses';
import type { DreamerState } from '../construction/props/dreamer/slips';
import { dreamerEyes, dreamerName, dreamerStone } from '../construction/props/dreamer/statue';
import { worldConfig } from '../design/worldConfig';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import type { Standing } from '../types/statue';
import type { StatueEyes } from './StatueEyes';

/** How far out the statue reaches from where it stands, with an arm held out, and how tall it is, in metres. */
export const statueReach = 1.1;
const statueHeight = 2.05;
/** How far past the edges of the view, in radians, it still counts as one that might be seen. */
const viewMargin = 0.26;
/** Where on it the eye rests, over its feet. */
const chest = 1.35;

/** The statue carved in one pose: being made, its shaders `compiling`, or ready to stand. */
type Carving = { mesh?: Mesh; compiling?: true; ready: boolean };

/** How far the sun throws the shadow of its head along the floor, `x` and `z`. */
const [sunX, sunY, sunZ] = worldConfig.sunDirection;
const shadow = { x: (-sunX / sunY) * statueHeight, z: (-sunZ / sunY) * statueHeight };

/**
 * The statue of the dreamer as it is drawn: carved ahead of time in a worker, its shaders compiled, and set down
 * whole between two frames. It keeps no more than the one that stands and those asked for.
 */
export class StatueFigure {
    /** Counts every coming and going, so the sun's shadows can be drawn again. */
    version = 0;
    /** Each carving by what `dreamerName` calls it. */
    private readonly carvings = new Map<string, Carving>();
    private shown?: string;
    private readonly frustum = new Frustum();
    private readonly matrix = new Matrix4();
    private readonly box = new Box3();
    private readonly point = new Vector3();
    private readonly look = new Vector3();
    private eyesWarmed?: Promise<void>;

    constructor(
        private readonly scene: Scene,
        private readonly library: MaterialLibrary,
        private readonly carve: (pose: DreamerPose, state?: DreamerState) => Promise<DrawnMesh>,
        private readonly warm: (mesh: Object3D) => Promise<void>,
        /** The mesh layer it is drawn on, where that is not the one everything is on. */
        private readonly layer = 0,
        /** The points of light in its face, drawn wherever it stands. */
        private readonly eyes?: StatueEyes,
    ) {}

    /** Has the statue carved in each of `poses`, as `stateOf` has it, and lets go of any other but the one that stands. */
    prepare(poses: readonly DreamerPose[], stateOf: (pose: DreamerPose) => DreamerState = () => ({})): void {
        const wanted = poses.map((pose) => ({ pose, state: stateOf(pose), name: dreamerName(pose, stateOf(pose)) }));
        for (const [other, carving] of this.carvings)
            if (other !== this.shown && !wanted.some(({ name }) => name === other)) this.drop(other, carving);
        for (const { pose, state, name } of wanted) {
            if (!this.carvings.has(name)) this.make(pose, state);
            // Its shaders are other ones once its stone has its textures, and would be compiled again at first sight.
            if (this.library.prepare([dreamerStone])) void this.compile(name);
        }
    }

    /** Has the shaders of the carving called `name` compiled, once it is made. */
    private async compile(name: string): Promise<void> {
        const carving = this.carvings.get(name);
        if (!carving?.mesh || carving.compiling) return;

        carving.compiling = true;
        if (this.eyes) this.eyesWarmed ??= this.warm(this.eyes.group);
        await this.warm(carving.mesh);
        await this.eyesWarmed;
        carving.ready = true;
    }

    /** Has the statue carved in `pose` and `state` by a worker. */
    private make(pose: DreamerPose, state?: DreamerState): void {
        const name = dreamerName(pose, state);
        const carving: Carving = { ready: false };
        this.carvings.set(name, carving);
        void this.carve(pose, state).then(
            (geometry) => {
                if (this.carvings.get(name) !== carving) return;

                carving.mesh = meshFrom(geometry, { library: this.library, flickerSeed: 0, bySea: true }).mesh;
                if (this.layer) carving.mesh.layers.set(this.layer);
            },
            (error: Error) => console.error(`The statue could not be carved ${name}`, error),
        );
    }

    isReady(pose: DreamerPose, state?: DreamerState): boolean {
        return this.carvings.get(dreamerName(pose, state))?.ready === true;
    }

    show(pose: DreamerPose, { feet, turn }: Standing, state?: DreamerState): void {
        this.hide();
        const name = dreamerName(pose, state);
        const mesh = this.carvings.get(name)?.mesh;
        if (!mesh) return;

        mesh.position.set(...feet);
        mesh.rotation.set(0, turn, 0);
        mesh.updateMatrix();
        if (this.eyes) {
            this.eyes.settle(dreamerEyes(pose, state));
            mesh.add(this.eyes.group);
        }
        mesh.updateMatrixWorld(true);
        this.scene.add(mesh);
        this.shown = name;
        this.version++;
    }

    hide(): void {
        const mesh = this.shown && this.carvings.get(this.shown)?.mesh;
        if (!mesh) return;

        this.scene.remove(mesh);
        this.shown = undefined;
        this.version++;
    }

    /** Calls `draw` with the statue out of the picture, for a picture that is kept. */
    without(draw: () => void): void {
        const mesh = this.shown && this.carvings.get(this.shown)?.mesh;
        if (mesh) mesh.visible = false;
        draw();
        if (mesh) mesh.visible = true;
    }

    /** Whether any of it, or of its shadow, standing there, would be in the view of `camera` or just past its edges. */
    nearView(camera: PerspectiveCamera, { feet: [x, y, z] }: Standing): boolean {
        const up = Math.tan(Math.min(1.45, (camera.fov * Math.PI) / 360 + viewMargin));
        const across = Math.tan(
            Math.min(1.45, Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + viewMargin),
        );
        const near = 0.05;
        this.matrix.makePerspective(-across * near, across * near, up * near, -up * near, near, 200);
        camera.updateMatrixWorld();
        this.matrix.multiply(camera.matrixWorldInverse);
        this.frustum.setFromProjectionMatrix(this.matrix);
        this.box.min.set(x - statueReach + Math.min(0, shadow.x), y - 0.2, z - statueReach + Math.min(0, shadow.z));
        this.box.max.set(
            x + statueReach + Math.max(0, shadow.x),
            y + statueHeight,
            z + statueReach + Math.max(0, shadow.z),
        );
        return this.frustum.intersectsBox(this.box);
    }

    /** How far from the middle of the view of `camera` it is `height` over its feet, in radians, or none out of view. */
    offCentre(camera: PerspectiveCamera, { feet: [x, y, z] }: Standing, height = chest): number | undefined {
        camera.updateMatrixWorld();
        this.point.set(x, y + height, z);
        const angle = this.look.copy(this.point).sub(camera.position).angleTo(camera.getWorldDirection(new Vector3()));
        this.point.project(camera);
        const inView = angle < Math.PI / 2 && Math.abs(this.point.x) < 0.97 && Math.abs(this.point.y) < 0.97;
        return inView ? angle : undefined;
    }

    private drop(name: string, { mesh }: Carving): void {
        this.carvings.delete(name);
        mesh?.geometry.dispose();
        // The renderer keeps what it drew the mesh with until the mesh says it is gone.
        mesh?.dispatchEvent({ type: 'dispose' } as never);
    }
}
