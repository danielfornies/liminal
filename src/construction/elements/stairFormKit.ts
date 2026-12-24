import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/**
 * A flight as its form draws on it: z runs along it from its foot or head, x to its left, and `rise` is signed.
 * `band` is the outline between two lines along it, clipped to the floors at its ends.
 */
export type FormFrame = {
    tread: number;
    steps: number;
    rise: number;
    climbs: boolean;
    length: number;
    low: number;
    high: number;
    half: number;
    material: MaterialKey;
    side: MaterialKey;
    trim: MaterialKey;
    nosing: (along: number) => number;
    throat: (along: number) => number;
    /** The underside of its mass `along` it, a little under the floor where it stands on one. */
    under: (along: number) => number;
    band: (upper: (along: number) => number, lower: (along: number) => number, top: number) => Vec2[];
};

/** One step of a flight, as its form draws on it. */
export type StepPlace = {
    index: number;
    /** The heights of its tread and of the tread below it. */
    top: number;
    foot: number;
    near: number;
    /** Where the riser it drops from stands, and which way along z that riser faces. */
    edge: number;
    out: 1 | -1;
    /** False for the last tread of a descent, which is the floor it lands on. */
    marked: boolean;
    /** A number from 0 to 1 of this step's own, the same each time it is built. */
    roll: (salt: string) => number;
};

/**
 * A stair form that belongs to one kind of place: whether the steps are solid mass or stand open in the air,
 * and what is drawn on each step and along the whole flight. Walking and collision keep to the plain steps, so
 * a form lies within a hair of its treads and reaches no more than {@link formReach} past the flight's sides.
 */
export type StairFormSpec = {
    body: 'solid' | 'skeletal';
    /** It marks its edges with a strip of trim, which winders and spirals carry on. */
    nosed?: true;
    /** It carries a carpet, which cannot be laid round winders. */
    carpeted?: true;
    /** It draws its own treads instead of one thin slab each. */
    ownTreads?: true;
    step?: (context: ChunkContext, frame: FormFrame, place: StepPlace) => void;
    flight?: (context: ChunkContext, frame: FormFrame) => void;
};

/** How far past a flight's sides a form may reach, in metres. */
export const formReach = 0.3;

/** A panel on a step's riser, across `x`, between the heights `y` over the tread below, `proud` of it. */
export const onRiser = (
    context: ChunkContext,
    material: MaterialKey,
    { edge, out, foot }: StepPlace,
    x: Vec2,
    y: Vec2,
    proud = 0.012,
): void => {
    const [z0, z1] = [Math.min(edge, edge + out * proud), Math.max(edge, edge + out * proud)];
    context.mesh.box(material, [x[0], foot + y[0], z0], [x[1], foot + y[1], z1]);
};

/** A strip lying on a step's tread, across `x`, from `back[0]` to `back[1]` metres behind its edge, `proud` of it. */
export const onTread = (
    context: ChunkContext,
    material: MaterialKey,
    { edge, out, top }: StepPlace,
    x: Vec2,
    back: Vec2,
    proud = 0.004,
): void => {
    const [a, b] = [edge - out * back[0], edge - out * back[1]];
    context.mesh.box(material, [x[0], top - 0.012, Math.min(a, b)], [x[1], top + proud, Math.max(a, b)], ['bottom']);
};

/** A lip along a step's edge, `reach` over the step below and `deep` thick. */
export const lipOf = (
    context: ChunkContext,
    material: MaterialKey,
    { edge, out, top }: StepPlace,
    half: number,
    { reach, deep }: { reach: number; deep: number },
): void => {
    const [a, b] = [edge - out * 0.02, edge + out * reach];
    context.mesh.box(material, [-half, top - deep, Math.min(a, b)], [half, top + 0.003, Math.max(a, b)]);
};

/** The same outline swept along both sides of a flight, from `x[0]` to `x[1]` off its middle. */
export const onBothSides = (context: ChunkContext, material: MaterialKey, outline: readonly Vec2[], x: Vec2): void => {
    context.mesh.extrudeSide(material, outline, x);
    context.mesh.extrudeSide(material, outline, [-x[1], -x[0]]);
};

/** The outline of a band from `below` to `above` a flight's nosings, the flight long. */
export const alongNosings = ({ band, nosing, high }: FormFrame, below: number, above: number): Vec2[] =>
    band(
        (along) => nosing(along) + above,
        (along) => nosing(along) + below,
        high + Math.max(0, above),
    );
