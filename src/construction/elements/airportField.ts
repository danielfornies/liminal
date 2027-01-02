import { airportPlaceAt, standOf } from '../../design/airportHalls';
import { type AxisFrame, axisFrame } from '../../design/archetypes/recipes';
import { journeyEditionOf, laysWideField } from '../../design/journey';
import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { floorMod } from '../../shared/math';
import type { ChunkInfo } from '../../types/chunk';
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { MeshBatcher } from '../MeshBatcher';
import { jetliner } from '../props/jetliner/form';
import { drawJetliner, noseBefore, standPlacement, withinCell } from '../props/jetliner/stand';
import { wallFrame } from './levels';

/**
 * The field of the airport as it is marked and lit, for the room that is walked in (`design/archetypes/airport.ts`) and for the same
 * room from too far off to build, so that its lamps run on in line as far as the haze lets them be seen.
 */

const size = worldConfig.chunkSize;

/** The ground of a room of the field. */
export const fieldGroundOf = ({ record }: ChunkInfo): MaterialKey =>
    record.archetype === 'airportVerge' ? 'grass' : 'wetAsphalt';

/** A lamp at the foot of the field: blue at the side of a way, white at the edge of the runway, or white along the middle of it. */
export type FieldLamp = { at: Vec2; kind: 'side' | 'edge' | 'middle' };

/** How far in from the side of the apron the blue lamps stand. */
const lampsIn = 1.1;

const isWide = ({ worldSeed }: ChunkInfo): boolean => laysWideField(journeyEditionOf(worldSeed));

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
    if (isWide(info)) {
        const { row: lies, deep } = airportPlaceAt(info.worldSeed, info.coordinates);
        const isOut = deep > 0;
        switch (info.record.archetype) {
            case 'airportRunway':
                return [
                    { at: frame.point(8, across(isOut ? size - 0.9 : 0.9)), kind: 'edge' },
                    ...(isOut ? [] : row(size - 0.75, 'middle')),
                ];
            case 'airportVerge':
                return [];
            default:
                return deep === 2 || lies !== 'apron' ? row(size - lampsIn, 'side') : [];
        }
    }
    switch (info.record.archetype) {
        case 'airportRunway':
            return row(size / 2, 'middle');
        case 'airportVerge':
            return row(lampsIn, 'side');
        default:
            return row(size - lampsIn, 'side');
    }
};

/**
 * A runway two rooms wide, as the paint on a real one goes: a white line down either edge of it, and along its middle, where the two rooms
 * meet, dashes thirty metres long with eighteen between them.
 */
const paintWideRunway = (mesh: MeshBatcher, info: ChunkInfo): void => {
    const { frame, across } = acrossFrom(info);
    const isFar = airportPlaceAt(info.worldSeed, info.coordinates).deep > 0;
    const strip = (along: Vec2, [from, to]: Vec2): void => {
        const [a, b] = [from, to].map(across);
        mesh.level('roadPaint', frame.rect(along, [Math.min(a, b), Math.max(a, b)]), 0.012);
    };
    strip([0, size], isFar ? [size - 2.5, size - 1.6] : [1.6, 2.5]);
    const { x, z } = info.coordinates;
    const start = floorMod(frame.axis === 'x' ? x : z, 3) * size;
    const [from, to] = [Math.max(0, -start), Math.min(size, 30 - start)];
    if (to > from) strip([from, to], isFar ? [0, 0.45] : [size - 0.45, size]);
};

/**
 * What is painted on a stand for an airliner: the yellow line its nose follows in, with a bar across it where the wheel under the nose
 * stops, a red line round what its wings sweep over, and a white one that the carts keep behind.
 */
const paintStand = (mesh: MeshBatcher, info: ChunkInfo): void => {
    const stand = standOf(info);
    if (!stand) return;

    mesh.withFrame(standPlacement(info, stand), () => {
        const line = (paint: MaterialKey, x: Vec2, z: Vec2): void => {
            const kept = withinCell({ x0: x[0], z0: z[0], x1: x[1], z1: z[1] }, stand.cell);
            if (kept) mesh.level(paint, kept, 0.012);
        };
        const stop = jetliner.noseWheel.at - noseBefore;
        line('paintYellow', [-0.08, 0.08], [stop, 24]);
        line('paintYellow', [-1.1, 1.1], [stop - 0.1, stop + 0.1]);
        for (const way of [-1, 1]) {
            const beside = (from: number, to: number): Vec2 => (way > 0 ? [from, to] : [-to, -from]);
            line('paintRed', beside(21, 21.15), [-20.6, 21]);
            line('paintRed', beside(4.2, 21.15), [-20.75, -20.6]);
            line('roadPaint', beside(23.9, 24), [-24, 24]);
            line('roadPaint', beside(21.15, 23.9), [20.9, 21]);
        }
    });
    if (stand.cell[1] !== 1) return;

    // Out past the stands runs the line the planes come in by.
    const { frame, across } = acrossFrom(info);
    const at = across(size - 3.4);
    mesh.level('paintYellow', frame.rect([0, size], [at - 0.08, at + 0.08]), 0.0125);
};

/** What is painted on the ground: one yellow line along the apron, a white one down either side of the runway and dashes along its middle. */
export const paintField = (mesh: MeshBatcher, info: ChunkInfo): void => {
    const { frame, across } = acrossFrom(info);
    const line = (along: Vec2, out: number, wide: number, paint: MaterialKey): void => {
        const middle = across(out);
        mesh.level(paint, frame.rect(along, [middle - wide / 2, middle + wide / 2]), 0.012);
    };
    if (info.record.archetype === 'airportVerge') return;
    if (isWide(info)) {
        if (info.record.archetype === 'airportRunway') paintWideRunway(mesh, info);
        else paintStand(mesh, info);
        return;
    }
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
    const stand = info.record.archetype === 'airportPlane' ? standOf(info) : undefined;
    if (stand) mesh.withFrame(standPlacement(info, stand), () => drawJetliner(mesh, stand.cell, 'far'));
    for (const { at, kind } of fieldLampsOf(info))
        mesh.sphere(kind === 'side' ? 'signalBlue' : 'tube', [at[0], kind === 'middle' ? 0.06 : 0.27, at[1]], 0.08, 4);
};
