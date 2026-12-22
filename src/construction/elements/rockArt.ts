import type { MaterialKey } from '../../materials/materialCatalog';
import type { SheetCell } from '../../materials/wallSheets';
import type { SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { Cave, RockSpot } from './caveHollow';

/** How many squares a picture is laid over the rock in, along each side. */
const squares = 8;

/** How far off the rock it lies: its mesh cuts corners that the field it is traced from does not. */
const lift = 0.035;

/** The rock's surface over a square `width` across round `spot`, row by row, where all of it is there and even. */
const surfaceRound = (cave: Cave, spot: RockSpot, width: number): RockSpot[][] | undefined => {
    const [nx, , nz] = spot.normal;
    const out = Math.hypot(nx, nz) || 1;
    const [tx, tz] = [nz / out, -nx / out];
    const [x, y, z] = spot.position;
    const rows: RockSpot[][] = [];
    for (let row = 0; row <= squares; row++) {
        const height = y + (row / squares - 0.5) * width;
        const points: RockSpot[] = [];
        for (let column = 0; column <= squares; column++) {
            const along = (column / squares - 0.5) * width;
            const point = cave.wallAt({ position: [x + tx * along, y, z + tz * along], normal: spot.normal }, height);
            const before = points[column - 1] ?? rows[row - 1]?.[column];
            // A crease or a mouth in the rock would stretch the picture across it.
            if (
                !point ||
                (before && Math.hypot(...point.position.map((value, axis) => value - before.position[axis])) > 0.4)
            )
                return undefined;

            points.push(point);
        }
        rows.push(points);
    }
    return rows;
};

/** Paints a picture on the bare rock of a cave at eye height, `width` across, following its every bulge. */
export const paintRock = (
    context: ChunkContext,
    cave: Cave,
    random: SeededRandom,
    material: MaterialKey,
    { u, v }: SheetCell,
    width: number,
): boolean => {
    for (const spot of cave.wallSpots(24, [1.35, 1.75], random)) {
        const rows = surfaceRound(cave, spot, width);
        if (!rows) continue;

        const corner = (row: number, column: number): Vec3 => {
            const { position, normal } = rows[row][column];
            return [position[0] + normal[0] * lift, position[1] + normal[1] * lift, position[2] + normal[2] * lift];
        };
        const at = (row: number, column: number): Vec2 => [
            u[0] + ((u[1] - u[0]) * column) / squares,
            v[0] + ((v[1] - v[0]) * row) / squares,
        ];
        for (let row = 0; row < squares; row++)
            for (let column = 0; column < squares; column++) {
                const places: [Vec2, Vec2, Vec2, Vec2] = [
                    [row, column],
                    [row, column + 1],
                    [row + 1, column + 1],
                    [row + 1, column],
                ];
                const [a, b, c, d] = places;
                context.mesh.smoothQuad(
                    material,
                    [corner(...a), corner(...b), corner(...c), corner(...d)],
                    [
                        rows[a[0]][a[1]].normal,
                        rows[b[0]][b[1]].normal,
                        rows[c[0]][c[1]].normal,
                        rows[d[0]][d[1]].normal,
                    ],
                    [at(...a), at(...b), at(...c), at(...d)],
                );
            }
        return true;
    }
    return false;
};
