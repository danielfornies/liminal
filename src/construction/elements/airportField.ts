import { airportPlaceAt } from '../../design/airportHalls';
import { type AxisFrame, axisFrame } from '../../design/archetypes/recipes';
import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { ChunkInfo } from '../../types/chunk';
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { MeshBatcher } from '../MeshBatcher';
import { wallFrame } from './levels';

/**
 * The field of the airport as it is marked and lit, for the room that is walked in (`design/archetypes/airport.ts`) and for the same
 * room from too far off to build, so that its lamps run on in line as far as the haze lets them be seen.
 */

const size = worldConfig.chunkSize;

/** The ground of a room of the field. */
export const fieldGroundOf = ({ record }: ChunkInfo): MaterialKey =>
    record.archetype === 'airportVerge' ? 'grass' : 'wetAsphalt';

/** A lamp at the foot of the field: blue at the side of a way, or white along the middle of the runway. */
export type FieldLamp = { at: Vec2; kind: 'side' | 'middle' };

/** How far in from the side of the apron the blue lamps stand. */
const lampsIn = 1.1;

/** Across a room from the halls: how far from the side nearest to them, as its own frame has it. */
const acrossFrom = (info: ChunkInfo): { frame: AxisFrame; across: (out: number) => number } => {
    const { axis, ahead } = airportPlaceAt(info.worldSeed, info.coordinates);
    const isGrowing = ahead === 'e' || ahead === 's';
    return { frame: axisFrame(axis), across: (out) => (isGrowing ? out : size - out) };
};

export const fieldLampsOf = (info: ChunkInfo): FieldLamp[] => {
    const { frame, across } = acrossFrom(info);
    const row = (out: number, kind: FieldLamp['kind']): FieldLamp[] =>
        [4, 12].map((along) => ({ at: frame.point(along, across(out)), kind }));
    switch (info.record.archetype) {
        case 'airportRunway':
            return row(size / 2, 'middle');
        case 'airportVerge':
            return row(lampsIn, 'side');
        default:
            return row(size - lampsIn, 'side');
    }
};

/** What is painted on the ground: one yellow line along the apron, a white one down either side of the runway and dashes along its middle. */
export const paintField = (mesh: MeshBatcher, info: ChunkInfo): void => {
    const { frame, across } = acrossFrom(info);
    const line = (along: Vec2, out: number, wide: number, paint: MaterialKey): void => {
        const middle = across(out);
        mesh.level(paint, frame.rect(along, [middle - wide / 2, middle + wide / 2]), 0.012);
    };
    if (info.record.archetype === 'airportVerge') return;
    if (info.record.archetype !== 'airportRunway') {
        line([0, size], 10.5, 0.16, 'paintYellow');
        return;
    }
    line([0, size], 1.2, 0.5, 'roadPaint');
    line([0, size], size - 1.2, 0.5, 'roadPaint');
    line([5.2, 10.8], size / 2, 0.6, 'roadPaint');
};

/** The height of the glass before the field, how far in from the side of the hall it stands, and how far apart its posts are. */
export const glassWall = { top: 5.1, depth: 0.14, post: 2, rail: 2.55 } as const;

/** The posts, the rails and the band over the glass along a `side` of a hall `height` tall, which both the hall and the field see. */
export const frameGlass = (mesh: MeshBatcher, side: Side, height: number): void => {
    const frame = wallFrame(side);
    const { top, depth, post, rail } = glassWall;
    const bar = (along: Vec2, deep: Vec2, [low, high]: Vec2): void => {
        const rect = frame.rect(along, deep);
        mesh.box('metalDark', [rect.x0, low, rect.z0], [rect.x1, high, rect.z1]);
    };
    for (let along = 0; along <= size; along += post)
        bar([Math.max(0, along - 0.05), Math.min(size, along + 0.05)], [depth - 0.09, depth + 0.09], [0, top]);
    for (const y of [rail, top]) bar([0, size], [depth - 0.07, depth + 0.07], [y - 0.05, y + 0.05]);
    const band = frame.rect([0, size], [-0.12, depth + 0.12]);
    mesh.box('metalPaint', [band.x0, top + 0.05, band.z0], [band.x1, height + 0.02, band.z1]);
};

/** The lamps of the field from too far off to build. */
export const drawFarField = (mesh: MeshBatcher, info: ChunkInfo): void => {
    paintField(mesh, info);
    for (const { at, kind } of fieldLampsOf(info))
        mesh.sphere(kind === 'side' ? 'signalBlue' : 'tube', [at[0], kind === 'side' ? 0.27 : 0.06, at[1]], 0.08, 4);
};
