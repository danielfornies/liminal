import { type MaterialKey, materialCatalog } from '../../materials/materialCatalog';
import type { MaterialSpec } from '../../materials/materialSpec';
import { buildOccupancy, castsLightShadow, isBlocked, type Occupancy } from '../../rendering/lightField/occupancy';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Spot } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { buildWalkGraph, cellMeters, flood, openingCells, type WalkGraph } from '../walkGraph';

/** What can be seen of a finished room's lights from its floors. Everything here is in world coordinates. */

/** A place to stand: the floor under the feet, and its cell in the walk graph. */
export type Standing = { position: Vec3; cell: number };

/** Something that shows in the dark, and how many metres off it still guides. */
export type Glimmer = { position: Vec3; range: number };

const eyeHeight = 1.6;

/** Every how many cells of the walk graph somewhere to stand is looked at: a crawl is two cells wide. */
const stride = 2;

/** How far a lamp shows through the haze of a cave, and how far a glowing thing that lights nothing round it. */
export const lampRange = 12;
const glowRange = 8;

/** A lamp or a glowing surface fainter than this shows nothing. */
const faintestCandela = 0.3;
const faintestLuminance = 1;

/** Metres next to an eye or a lamp left out of the search for walls between, since lamps hang on walls. */
const sightMargin = 0.4;

const isGlowing = (material: MaterialKey): boolean => {
    const spec: MaterialSpec = materialCatalog[material];
    return (spec.kind === 'emissive' || spec.kind === 'flame') && spec.luminance >= faintestLuminance;
};

/** Where a shape of light is seen to come from; none for one that is out. */
export const sourceOf = (spot: Spot): Vec3 | undefined => {
    if (spot.kind === 'shaft')
        return [(spot.rect.x0 + spot.rect.x1) / 2, spot.bottom + 1, (spot.rect.z0 + spot.rect.z1) / 2];

    if (spot.kind === 'window') {
        const { base, facing, height } = spot.window;
        return [base[0] + facing[0], base[1] + height / 2, base[2] + facing[1]];
    }

    if (spot.candela < faintestCandela) return undefined;

    switch (spot.kind) {
        case 'cone':
        case 'flood':
        case 'lustre':
            return spot.apex;
        case 'fan':
            return spot.center;
        case 'lava':
            return [(spot.rect.x0 + spot.rect.x1) / 2, spot.surface, (spot.rect.z0 + spot.rect.z1) / 2];
        case 'pool':
            return [(spot.rect.x0 + spot.rect.x1) / 2, spot.water, (spot.rect.z0 + spot.rect.z1) / 2];
    }
};

/** Glowing surfaces, one glimmer for every metre of the room that holds any. */
const glowsOf = (context: ChunkContext): Glimmer[] => {
    const [ox, oz] = context.origin;
    const { elevation } = context.info;
    const glows = new Map<string, Glimmer>();
    context.mesh.eachTriangle((positions, start, material) => {
        if (!isGlowing(material)) return;

        const middle = (axis: number) =>
            (positions[start + axis] + positions[start + 3 + axis] + positions[start + 6 + axis]) / 3;
        const position: Vec3 = [middle(0) + ox, middle(1) + elevation, middle(2) + oz];
        const key = position.map(Math.floor).join();
        if (!glows.has(key)) glows.set(key, { position, range: glowRange });
    });
    return [...glows.values()];
};

const glimmersOf = (context: ChunkContext): Glimmer[] => {
    const { fixtures, spots } = context.contents();
    return [
        ...fixtures.flatMap(({ position, candela }) => (candela < faintestCandela ? [] : [position])),
        ...spots.map(sourceOf).filter((source) => source !== undefined),
    ]
        .map((position): Glimmer => ({ position, range: lampRange }))
        .concat(glowsOf(context));
};

/** Everywhere a player gets to on foot from the openings. */
const standingsIn = (context: ChunkContext, graph: WalkGraph): Standing[] => {
    const reached = flood(
        graph,
        openingCells(context, graph).flatMap(({ cells }) => cells),
    );
    const [ox, oz] = context.origin;
    const standings: Standing[] = [];
    for (let row = 0; row < graph.count; row += stride)
        for (let column = 0; column < graph.count; column += stride) {
            const cell = row * graph.count + column;
            const [x, z] = [(column + 0.5) * cellMeters + ox, (row + 0.5) * cellMeters + oz];
            for (const surface of graph.surfaces[cell])
                if (reached.has(surface)) standings.push({ position: [x, surface.height, z], cell });
        }
    return standings;
};

export type Sight = {
    /** Everywhere a player gets to in the room. */
    standings: readonly Standing[];
    /** What shows in the dark there already. */
    glimmers: readonly Glimmer[];
    /** Whether someone standing at `from` sees `glimmer`, with no wall and no floor between. */
    sees: (from: Standing, glimmer: Glimmer) => boolean;
};

/** Finds what can be seen in a finished room, its shell up. */
export const sightIn = (context: ChunkContext): Sight => {
    const graph = buildWalkGraph(context);
    const { colliders } = context.contents();
    const [ox, oz] = context.origin;
    const wallsAt = new Map<number, Occupancy>();
    /** The walls that stand on the floor at `height`, which a room on several storeys has a set of for each. */
    const wallsOn = (height: number): Occupancy => {
        const storey = Math.round(height);
        let walls = wallsAt.get(storey);
        if (!walls) {
            const standing = colliders.filter((collider) => castsLightShadow(collider, storey));
            walls = buildOccupancy(standing, context.origin, [context.size, context.size], 0.1, 0.06);
            wallsAt.set(storey, walls);
        }
        return walls;
    };
    const cellAt = (value: number) => Math.min(graph.count - 1, Math.max(0, Math.floor(value / cellMeters)));
    const floorBetween = (cell: number, low: number, high: number) =>
        graph.surfaces[cell].some(({ height }) => height > low + 0.2 && height < high - 0.2);

    const sees = ({ position: [x, floor, z], cell }: Standing, { position, range }: Glimmer): boolean => {
        const [lx, ly, lz] = position;
        const eye = floor + eyeHeight;
        if (Math.hypot(lx - x, ly - eye, lz - z) > range) return false;

        const [low, high] = [Math.min(eye, ly), Math.max(eye, ly)];
        const under: Vec2 = [cellAt(lx - ox), cellAt(lz - oz)];
        if (floorBetween(under[1] * graph.count + under[0], low, high)) return false;

        return !floorBetween(cell, eye, high) && !isBlocked(wallsOn(floor), [x, z], [lx, lz], sightMargin);
    };
    return { standings: standingsIn(context, graph), glimmers: glimmersOf(context), sees };
};

/** The places to stand from which none of the room's lights is seen. */
export const blindSpots = ({ standings, glimmers, sees }: Sight): Standing[] =>
    standings.filter((standing) => !glimmers.some((glimmer) => sees(standing, glimmer)));
