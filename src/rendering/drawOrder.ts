import type { Material } from 'three';

/** What three.js knows of a thing it is about to draw. `z` is how far off its origin lies, in metres. */
type Drawn = {
    groupOrder: number | null;
    renderOrder: number | null;
    z: number | null;
    id: number | null;
    material: Pick<Material, 'id' | 'alphaTest' | 'alphaToCoverage'> | null;
};

/** The distances, in metres, that part what is near from the middle distance, and that from what is far. */
const bandEnds = [24, 72] as const;

const apart = (a: number | null | undefined, b: number | null | undefined): number => (a ?? 0) - (b ?? 0);

const bandOf = ({ z }: Drawn): number => bandEnds.filter((end) => (z ?? 0) >= end).length;

/** Whether a surface has holes or thinned edges, as leaves, grilles and laid grounds do. */
const isCutOut = ({ material }: Drawn): number =>
    material && (material.alphaToCoverage || material.alphaTest > 0) ? 1 : 0;

/**
 * The order solid things are drawn in: what is cut out after all that is whole, near bands before far ones, and
 * within a band one material after another. A graphics card leaves out what whole surfaces hide, but has to work
 * out what lies behind a leaf before it knows, so leaves drawn in between cost a forest up to a tenth of its view.
 * The picture is the same in any order.
 */
export const drawOrder = (a: Drawn, b: Drawn): number =>
    apart(a.groupOrder, b.groupOrder) ||
    apart(a.renderOrder, b.renderOrder) ||
    isCutOut(a) - isCutOut(b) ||
    bandOf(a) - bandOf(b) ||
    apart(a.material?.id, b.material?.id) ||
    apart(a.z, b.z) ||
    apart(a.id, b.id);
