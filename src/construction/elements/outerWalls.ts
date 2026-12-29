import { worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { ChunkInfo } from '../../types/chunk';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides, type ZoneId } from '../../types/world';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { type EdgeOwner, edgeOpeningHeight, edgeOpeningLevel, facadeOver } from '../walls';
import { raiseWing } from './courtRoofs';

/** The windows of a building, in metres: their size, how far apart they stand, and how far under the eaves the first row begins. */
const outerWindows = {
    rooms: { wide: 1.6, high: 1.3, every: 3.2, storey: 3.2, head: 0.75 },
    lantern: { wide: 0.6, high: 3, every: 2, storey: 7.5, head: 1.1 },
} as const;

/**
 * What a building of a zone is on its outside, and the glass of its windows, if it has any there: those of its rooms, storey over
 * storey, or a `lantern`, a row of tall narrow ones under the eaves of a hall.
 */
type Outside = { facing: MaterialKey; glass?: MaterialKey; windows?: keyof typeof outerWindows };

const outsides: Partial<Record<ZoneId, Outside>> = {
    office: { facing: 'outerConcrete', glass: 'outerWindow' },
    hotel: { facing: 'outerStone', glass: 'outerWindow' },
    palace: { facing: 'outerStone', glass: 'outerWindow' },
    gallery: { facing: 'outerStone', glass: 'outerWindow', windows: 'lantern' },
    brutalist: { facing: 'outerConcrete', glass: 'outerWindow', windows: 'lantern' },
    megastructure: { facing: 'outerConcrete', glass: 'outerWindow' },
    mainframe: { facing: 'outerConcrete' },
    parking: { facing: 'outerConcrete' },
    furnitureStore: { facing: 'outerConcrete' },
    spa: { facing: 'outerStone', glass: 'outerWindow', windows: 'lantern' },
    nightPools: { facing: 'outerConcrete', glass: 'outerWindow' },
    poolrooms: { facing: 'outerStone', glass: 'outerWindow', windows: 'lantern' },
    flats: { facing: 'outerBrick', glass: 'outerGlass' },
    houses: { facing: 'outerBrick', glass: 'outerGlass' },
    school: { facing: 'outerRedBrick', glass: 'outerGlass' },
    arcade: { facing: 'outerBrick' },
    club: { facing: 'outerBrick' },
    service: { facing: 'outerBrick' },
    cathedral: { facing: 'outerStone' },
};

/** What the building of `info` is on its outside: rock, where the land lies over it. */
const outsideOf = ({ record, landOver }: ChunkInfo): Outside | undefined =>
    landOver ? { facing: 'outerRock' } : outsides[record.zone];

/** What the roof of the building of `info` is laid with, as seen from far off. */
export const farRoofOf = (info: ChunkInfo): MaterialKey =>
    outsideOf(info) ? 'outerRoof' : info.zone.materials.wallUpper;

/**
 * How an outer wall is drawn, in metres: how much higher than the roof beside it one must stand, its parapet over its own
 * roof, and how far its face and its windows stand out from it.
 */
const outerConfig = {
    least: 0.8,
    parapet: 0.45,
    proud: { face: 0.02, window: 0.06 },
} as const;

/**
 * The outside of a building on every side where it stands over the roof of the room beside it, or over the front an open
 * place gives it, which is seen from any open place over the walls round it. Without it the room's wall shows its back
 * there, papered as it is inside.
 */
export const drawOuterWalls = (owner: EdgeOwner, mesh: MeshBatcher): void => {
    const { info, size, ceilingHeight } = owner;
    const outside = outsideOf(info);
    if (!outside) return;

    const { least, parapet, proud } = outerConfig;
    const window = outerWindows[outside.windows ?? 'rooms'];
    for (const side of sides) {
        const { neighbor, rise, shape } = info.edges[side];
        const beyond = zones[neighbor.zone];
        // An open place walls off a room as high as its zone's are, and no more of a taller one.
        const beside =
            beyond.enclosure === 'indoor' ? rise + beyond.ceilingHeight : info.zone.ceilingHeight + facadeOver;
        // A way in from higher ground stays open.
        const roofBeside =
            shape.kind === 'wall'
                ? beside
                : Math.max(beside, edgeOpeningLevel(owner, side) + edgeOpeningHeight(owner, side));
        if (beyond.aloft) continue;

        raiseWing(owner, mesh, side, outside.facing);
        if (ceilingHeight - roofBeside < least) continue;

        const face = faceOn(mesh, side);
        const top = ceilingHeight + parapet;
        face(outside.facing, [0, size], [roofBeside - 0.05, top], proud.face);
        if (!outside.glass) continue;

        const count = Math.round(size / window.every);
        for (let head = ceilingHeight - window.head; head - window.high > roofBeside + 0.4; head -= window.storey)
            for (let index = 0; index < count; index++) {
                const middle = ((index + 0.5) / count) * size;
                face(
                    outside.glass,
                    [middle - window.wide / 2, middle + window.wide / 2],
                    [head - window.high, head],
                    proud.window,
                );
            }
    }
};

/** What the building of a zone is faced with where a wing of it goes on up behind the wall of its court. */
export const wingFacing = (zone: ZoneId): MaterialKey => outsides[zone]?.facing ?? 'outerBrick';

/** Draws upright faces on the outside of the wall at `side`, `out` metres before it. */
const faceOn = (mesh: MeshBatcher, side: Side) => {
    const [nx, , nz] = wallFaceNormal(side);
    const outward: Vec3 = [-nx, 0, -nz];
    return (material: MaterialKey, [from, to]: Vec2, [low, high]: Vec2, out: number): void => {
        const depth = -worldConfig.wallHalfThickness - out;
        mesh.quad(
            material,
            [
                wallFacePoint(side, from, low, depth),
                wallFacePoint(side, to, low, depth),
                wallFacePoint(side, to, high, depth),
                wallFacePoint(side, from, high, depth),
            ],
            outward,
        );
    };
};
