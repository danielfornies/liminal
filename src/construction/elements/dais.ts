import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/**
 * The outline of a dais round `center`: a superellipse of `radii`, as round as an ellipse at `squareness` 2
 * and nearly a rounded rect at 5, swelling and narrowing in `lobes` gentle bulges, `grown` metres larger all
 * round, turned `turn` radians. Star-shaped about its centre, so a larger one rings a smaller.
 */
export type DaisOutline = {
    center: Vec2;
    radii: Vec2;
    squareness: number;
    lobes: { count: number; depth: number; phase: number };
    turn: number;
};

const outlinePoints = 40;

const outlineOf = ({ center, radii, squareness, lobes, turn }: DaisOutline, grown: number): Vec2[] =>
    Array.from({ length: outlinePoints }, (_, index): Vec2 => {
        const angle = (index / outlinePoints) * Math.PI * 2;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const superellipse =
            (Math.abs(cos / radii[0]) ** squareness + Math.abs(sin / radii[1]) ** squareness) ** (-1 / squareness);
        const swell = 1 + lobes.depth * Math.sin(lobes.count * angle + lobes.phase);
        const reach = superellipse * swell + grown;
        const [x, z] = [cos * reach, sin * reach];
        return [
            center[0] + x * Math.cos(turn) - z * Math.sin(turn),
            center[1] + x * Math.sin(turn) + z * Math.cos(turn),
        ];
    });

export type DaisOptions = {
    /** How many steps up it stands, each `rise` high and each but the top `tread` deep. */
    steps: 1 | 2;
    rise: number;
    tread: number;
    /** The floor or ground at its foot, which its steps rise from, and how far below that its sides run. */
    floor: number;
    base: number;
    top: MaterialKey;
    sides: MaterialKey;
};

/**
 * A low platform a step or two up on the floor: its top along `outline`, any lower step ringing it a
 * tread wider. Each step can be walked onto from the one below it. Things set down on its top afterwards
 * stand on it. Returns the outline of its top and of its foot, and the height of its top.
 */
export const addDais = (
    context: ChunkContext,
    outline: DaisOutline,
    options: DaisOptions,
): { top: Vec2[]; footprint: Vec2[]; height: number } => {
    const rings = Array.from({ length: options.steps }, (_, step) =>
        outlineOf(outline, (options.steps - 1 - step) * options.tread),
    );
    rings.forEach((ring, step) => {
        const height = options.floor + (step + 1) * options.rise;
        const below = step === 0 ? options.base : height - options.rise - 0.02;
        context.mesh.prism(options.top, ring, [below, height], { sides: options.sides, hidden: ['bottom'] });
        context.addFloorPolygon(ring.map(([x, z]): Vec3 => [x, height, z]));
    });
    const height = options.floor + options.steps * options.rise;
    const top = rings[rings.length - 1];
    context.standOn(top, height);
    return { top, footprint: rings[0], height };
};
