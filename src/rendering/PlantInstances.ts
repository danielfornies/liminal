import { type Box3, BufferGeometry, type Camera, type Material, Matrix4 } from 'three';
import { InstancedMesh } from 'three/webgpu';

/** The four sides of what a camera sees, each the four numbers of a plane whose near side is in view. */
const sides = 4;

/**
 * Many of one piece of plant in one draw, wherever they stand round the eye, of which only those in view are handed to
 * the GPU. Their order never changes, since the clouds make some of them half seen through. How far off they lie is
 * not looked at: the cathedrals of chimneys stand past the far plane.
 */
export class PlantInstances extends InstancedMesh {
    /** Where every one of them stands, and how far it has come out of the haze, in view or not. */
    private readonly matrices: Float32Array;
    private readonly presences: Float32Array;
    private laid = 0;
    /** What the ones handed over were chosen for: undefined once they are laid out anew. */
    private seenBy: Matrix4 | undefined;
    /** Whether what stands at `x` and `z` is left out, in view or not: undefined while everything stands. */
    private leftOut: ((x: number, z: number) => boolean) | undefined;
    private readonly toView = new Matrix4();
    private readonly planes = new Float32Array(sides * 4);

    constructor(material: Material, most: number) {
        super(new BufferGeometry(), material, most);
        this.matrices = new Float32Array(most * 16);
        this.presences = new Float32Array(most);
        this.count = 0;
        // They stand all round the eye, so some of them are always in view.
        this.frustumCulled = false;
    }

    /** Lays them out again, as many as `lay` puts down and there is room for. Says whether there are any. */
    lay(lay: (put: (matrix: Matrix4, presence: number) => void) => void): boolean {
        this.laid = 0;
        lay((matrix, presence) => {
            if (this.laid >= this.presences.length) return;

            matrix.toArray(this.matrices, this.laid * 16);
            this.presences[this.laid++] = presence;
        });
        this.seenBy = undefined;
        this.hand(() => true);
        return this.laid > 0;
    }

    /**
     * Leaves out whatever stands where `isGone` says, from the middle of them all. What a shader discards still costs its
     * pixels, and hides nothing behind it.
     */
    leaveOut(isGone: ((x: number, z: number) => boolean) | undefined): void {
        if (isGone === this.leftOut) return;

        this.leftOut = isGone;
        this.seenBy = undefined;
    }

    /** Picks out those in view of `camera` as they are about to be drawn. */
    override onBeforeRender(_renderer: unknown, _scene: unknown, camera: Camera): void {
        const box = this.geometry.boundingBox;
        if (!box) return;

        this.toView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.matrixWorld);
        if (this.seenBy?.equals(this.toView)) return;

        this.seenBy = (this.seenBy ?? new Matrix4()).copy(this.toView);
        this.placeSides();
        const { leftOut, matrices } = this;
        this.hand(
            (index) => !leftOut?.(matrices[index * 16 + 12], matrices[index * 16 + 14]) && this.isInView(index, box),
        );
    }

    private hand(isWanted: (index: number) => boolean): void {
        const presences = this.geometry.getAttribute('a_presence');
        const handed = this.instanceMatrix.array;
        let count = 0;
        for (let index = 0; index < this.laid; index++) {
            if (!isWanted(index)) continue;

            const from = index * 16;
            for (let at = 0; at < 16; at++) handed[count * 16 + at] = this.matrices[from + at];
            presences.setX(count++, this.presences[index]);
        }
        this.count = count;
        for (const [attribute, size] of [
            [this.instanceMatrix, 16],
            [presences, 1],
        ] as const) {
            if (!count || !('addUpdateRange' in attribute)) continue;

            attribute.clearUpdateRanges();
            attribute.addUpdateRange(0, count * size);
            attribute.needsUpdate = true;
        }
    }

    private placeSides(): void {
        const { elements } = this.toView;
        for (let side = 0; side < sides; side++) {
            const [axis, sign] = [side >> 1, side % 2 ? -1 : 1];
            for (let at = 0; at < 4; at++)
                this.planes[side * 4 + at] = elements[at * 4 + 3] + sign * elements[at * 4 + axis];
        }
    }

    /**
     * Whether any of `box`, as the instance at `index` stretches and turns it, may lie within every side of the view.
     * It is asked thousands of times a frame, so it makes nothing.
     */
    private isInView(index: number, { min, max }: Box3): boolean {
        const { matrices, planes } = this;
        const from = index * 16;
        for (let side = 0; side < planes.length; side += 4) {
            const a = planes[side];
            const b = planes[side + 1];
            const c = planes[side + 2];
            // The side as the instance's own frame has it, then the corner of the box furthest within it.
            const x = a * matrices[from] + b * matrices[from + 1] + c * matrices[from + 2];
            const y = a * matrices[from + 4] + b * matrices[from + 5] + c * matrices[from + 6];
            const z = a * matrices[from + 8] + b * matrices[from + 9] + c * matrices[from + 10];
            const middle =
                a * matrices[from + 12] + b * matrices[from + 13] + c * matrices[from + 14] + planes[side + 3];
            const furthest =
                middle + x * (x > 0 ? max.x : min.x) + y * (y > 0 ? max.y : min.y) + z * (z > 0 ? max.z : min.z);
            if (furthest < -1e-3) return false;
        }
        return true;
    }
}
