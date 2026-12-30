import type { Mesh, Object3D, Scene } from 'three';
import { drawVigil, meshFrom } from '../construction/buildChunk';
import { vigilWood } from '../construction/props/vigilChair';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import type { Standing } from '../types/statue';

/**
 * The chairs that have come to stand round a bed while somebody slept in it (`design/sleeping.ts`), one mesh each and all of
 * one drawing. They come and go only while nobody sees them, which is for whoever calls this to keep to.
 */
export class VigilChairs {
    /** Counts every coming and going, so the sun's shadows can be drawn again. */
    version = 0;
    private readonly chairs: Mesh[] = [];
    private places: readonly Standing[] = [];

    constructor(
        private readonly scene: Scene,
        private readonly library: MaterialLibrary,
        private readonly warm: (mesh: Object3D) => Promise<void>,
    ) {}

    /** Where they stand now. */
    get stand(): readonly Standing[] {
        return this.places;
    }

    /** Has them made ready to come without a hitch. */
    prepare(): void {
        this.library.prepare([vigilWood]);
        void this.warm(this.chair(0));
    }

    /** Stands a chair at each of `places`, and takes away any other. */
    set(places: readonly Standing[]): void {
        for (const chair of this.chairs) this.scene.remove(chair);
        for (const [index, { feet, turn }] of places.entries()) {
            const chair = this.chair(index);
            chair.position.set(...feet);
            chair.rotation.set(0, turn, 0);
            chair.updateMatrix();
            chair.updateMatrixWorld(true);
            this.scene.add(chair);
        }
        this.places = places;
        this.version++;
    }

    /** Calls `draw` with the chairs out of the picture, for a picture that is kept. */
    without(draw: () => void): void {
        for (const chair of this.chairs) chair.visible = false;
        draw();
        for (const chair of this.chairs) chair.visible = true;
    }

    private chair(index: number): Mesh {
        this.chairs[index] ??= this.chairs[0]
            ? this.chairs[0].clone()
            : meshFrom(drawVigil(), { library: this.library, flickerSeed: 0, bySea: true }).mesh;
        return this.chairs[index];
    }
}
