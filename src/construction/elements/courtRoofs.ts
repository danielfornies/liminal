import type { ArchetypeId } from '../../design/archetypes';
import { standingHeight } from '../../design/standingHeights';
import { worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec3 } from '../../types/geometry';
import type { Side, ZoneId } from '../../types/world';
import type { FacadeStyle } from '../../types/zones';
import { endSides, wallFaceNormal, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { type EdgeOwner, edgeWallHeight, facadeOver } from '../walls';
import { wingFacing } from './outerWalls';

/**
 * The wings of a building round its own court, in metres. The wall of a court is taller than the rooms behind it, so a wing
 * so `deep` goes on up behind it: without one it stands against the sky as a sheet of card. The room behind raises the wing
 * over its own roof, which only it knows the height of ({@link raiseWing}), and the court lays the slates on it
 * ({@link drawCourtRoof}), all of them over the top of its wall, where they never come down into a room.
 */
const wing = {
    deep: 3.6,
    /** How high its ridge stands over the wall. */
    rise: 2.6,
    /** How far behind the face of the wall its slates begin. */
    behindCoping: 0.12,
    /** How much of it there must be over the roof of the room behind it to be worth raising. */
    least: 0.4,
    chimney: { odds: 0.55, wide: 0.9, over: 1.3 },
} as const;

/** The buildings old enough for slates, by the court they lie round, or by what they are where their front is on open country. */
const slated: { courts: ReadonlySet<ArchetypeId>; buildings: ReadonlySet<ZoneId> } = {
    courts: new Set(['schoolYard', 'examField', 'cloisterGarth', 'poolCourt', 'parterre', 'springCourt']),
    buildings: new Set(['school', 'palace', 'hotel', 'spa']),
};

/** Whether the front on `side` is that of a building with a slate roof. */
const isSlated = ({ info }: EdgeOwner, side: Side): boolean => {
    const { neighbor, shape } = info.edges[side];
    if (shape.kind === 'open' || zones[neighbor.zone].enclosure !== 'indoor') return false;

    const { record } = info;
    return record.zone === 'courtyard' ? slated.courts.has(record.archetype) : slated.buildings.has(neighbor.zone);
};

/**
 * Lays a slate roof over the front on `side`, where it is that of a school, a palace or the like: up from behind the coping to
 * a ridge and down the other side, with a chimney on it now and then. Where two such fronts meet in a corner of a court
 * their roofs do too, and anywhere else it ends in a gable. Seen from afar it stands `behind` the wall's face by so many metres.
 */
export const drawCourtRoof = (
    owner: EdgeOwner,
    mesh: MeshBatcher,
    side: Side,
    style: FacadeStyle | undefined,
    behind = 0,
): void => {
    if (style !== 'court' || !isSlated(owner, side)) return;

    const { info, size } = owner;
    const { deep, rise, behindCoping, chimney } = wing;
    const top = edgeWallHeight(owner, side);
    const meets = endSides[side].map(
        (end) => isSlated(owner, end) && Math.abs(edgeWallHeight(owner, end) - top) < 0.05,
    );
    const at = (end: 0 | 1, depth: number, up: number): Vec3 => {
        const corner = meets[end] ? worldConfig.wallHalfThickness - depth : 0;
        return wallFacePoint(side, end ? size - corner : corner, up, -depth);
    };
    const [front, ridge, back] = [behindCoping, deep / 2, deep].map((depth) => depth + behind);
    const peak = top + rise;
    const [nx, , nz] = wallFaceNormal(side);
    const lean = (ridge - front) / rise;
    mesh.quad(
        'outerSlate',
        [at(0, front, top), at(1, front, top), at(1, ridge, peak), at(0, ridge, peak)],
        [nx, lean, nz],
    );
    mesh.quad(
        'outerSlate',
        [at(0, back, top), at(1, back, top), at(1, ridge, peak), at(0, ridge, peak)],
        [-nx, lean, -nz],
    );
    const facing = wingFacing(info.edges[side].neighbor.zone);
    for (const end of [0, 1] as const)
        if (!meets[end])
            mesh.triangle(
                facing,
                [at(end, front, top), at(end, back, top), at(end, ridge, peak)],
                wallFaceNormal(endSides[side][end]).map((axis) => -axis) as Vec3,
            );

    const random = new SeededRandom(hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'court roof', side));
    if (!random.chance(chimney.odds)) return;

    const from = random.range(2, size - 2 - chimney.wide);
    const [a, b] = [
        wallFacePoint(side, from, top + rise * 0.5, -ridge + 0.3),
        wallFacePoint(side, from + chimney.wide, peak + chimney.over, -ridge - 0.3),
    ];
    mesh.box(
        facing,
        [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2])],
        [Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])],
        ['bottom'],
    );
};

/**
 * Raises the wing that goes on up behind the wall of the court on `side`, over the roof of the room of `owner`: its back, its
 * two ends and a flat roof, which the slates of an old building hide.
 */
export const raiseWing = (owner: EdgeOwner, mesh: MeshBatcher, side: Side, facing: MaterialKey): void => {
    const { info, size, ceilingHeight } = owner;
    const { neighbor, rise, shape } = info.edges[side];
    if (neighbor.zone !== 'courtyard' || shape.kind === 'open') return;

    // As high as the court makes the wall between them (`edgeWallHeight`).
    const court = standingHeight({ record: neighbor, zone: zones.courtyard });
    const top = Math.max(rise + court, info.zone.ceilingHeight + facadeOver);
    if (top - ceilingHeight < wing.least) return;

    // The wall between them is the court's half and this room's.
    const deep = wing.deep - 2 * worldConfig.wallHalfThickness;
    const at = (along: number, up: number, depth: number): Vec3 => wallFacePoint(side, along, up, depth);
    const [low, wall] = [ceilingHeight, -worldConfig.wallHalfThickness];
    mesh.quad(
        facing,
        [at(0, low, deep), at(size, low, deep), at(size, top, deep), at(0, top, deep)],
        wallFaceNormal(side),
    );
    mesh.quad('outerRoof', [at(0, top, wall), at(size, top, wall), at(size, top, deep), at(0, top, deep)], [0, 1, 0]);
    for (const end of [0, 1] as const) {
        const along = end * size;
        mesh.quad(
            facing,
            [at(along, low, wall), at(along, low, deep), at(along, top, deep), at(along, top, wall)],
            wallFaceNormal(endSides[side][end]).map((axis) => -axis) as Vec3,
        );
    }
};
