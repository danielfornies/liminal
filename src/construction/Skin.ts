import { BufferGeometry, Float32BufferAttribute, Matrix4 } from 'three';
import type { MaterialKey } from '../materials/materialCatalog';
import { cross, dot, minus, plus, times, unit } from '../shared/vectors';
import type { Vec3 } from '../types/geometry';
import type { MeshBatcher } from './MeshBatcher';

/** Triangles of one material, three corners each, with the way the surface faces at every corner. */
export type Facets = { positions: number[]; normals: number[] };

/** Rows of points over a surface, each row as long as the next. */
export type Sheet = readonly (readonly Vec3[])[];

/** What a sheet is drawn in, one cell at a time, by its row and its place in the row; nothing where it is cut away. */
type Paint = MaterialKey | ((row: number, place: number) => MaterialKey | undefined);

/**
 * How a sheet lies: closed round on itself along its rows, and facing `away` from the middle of each row or of it all, or the other way
 * where it `isHollow`, or `towards` a direction.
 */
type Lie = { isRound?: boolean } & ({ away: 'axis' | 'middle'; isHollow?: boolean } | { towards: Vec3 });

/** The shape some triangles make. */
export const shapeOf = ({ positions, normals }: Facets): BufferGeometry => {
    const shape = new BufferGeometry();
    shape.setAttribute('position', new Float32BufferAttribute(positions, 3));
    shape.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    return shape;
};

const middleOf = (points: readonly Vec3[]): Vec3 =>
    times(
        points.reduce((sum, point) => plus(sum, point), [0, 0, 0]),
        1 / points.length,
    );

/**
 * The skin of something large and smooth, laid sheet by sheet: each corner faces the way the faces round it do between them, so that no
 * facet shows but where one sheet ends and another begins.
 */
export class Skin {
    readonly parts = new Map<MaterialKey, Facets>();

    sheet(paint: Paint, rows: Sheet, lie: Lie): void {
        const [down, across] = [rows.length, rows[0].length];
        const normals: Vec3[][] = rows.map((row) => row.map(() => [0, 0, 0]));
        const cells = lie.isRound ? across : across - 1;
        const next = (place: number): number => (place + 1) % across;
        for (let row = 0; row + 1 < down; row++)
            for (let place = 0; place < cells; place++) {
                const [a, b] = [rows[row][place], rows[row][next(place)]];
                const [c, d] = [rows[row + 1][next(place)], rows[row + 1][place]];
                // As long as the cell is large, so a sliver has little say in it.
                const facing = cross(minus(c, a), minus(d, b));
                for (const [atRow, atPlace] of [
                    [row, place],
                    [row, next(place)],
                    [row + 1, next(place)],
                    [row + 1, place],
                ])
                    normals[atRow][atPlace] = plus(normals[atRow][atPlace], facing);
            }
        let agreement = 0;
        const whole = middleOf(rows.flat());
        for (const [row, points] of rows.entries()) {
            const axis = 'away' in lie && lie.away === 'axis' ? middleOf(points) : whole;
            for (const [place, point] of points.entries())
                agreement += dot(normals[row][place], 'towards' in lie ? lie.towards : minus(point, axis));
        }
        const facing = agreement < 0 !== ('away' in lie && lie.isHollow === true) ? -1 : 1;
        for (let row = 0; row + 1 < down; row++)
            for (let place = 0; place < cells; place++) {
                const material = typeof paint === 'function' ? paint(row, place) : paint;
                if (!material) continue;

                const corners = [
                    [row, place],
                    [row, next(place)],
                    [row + 1, next(place)],
                    [row + 1, place],
                ] as const;
                for (const order of facing > 0 ? turns.onward : turns.backward)
                    this.triangle(
                        material,
                        order.map((corner) => rows[corners[corner][0]][corners[corner][1]]),
                        order.map((corner) => times(normals[corners[corner][0]][corners[corner][1]], facing)),
                    );
            }
    }

    /** A flat face round its first corner, turned the way `towards` says. */
    face(material: MaterialKey, points: readonly Vec3[], towards: Vec3): void {
        for (let corner = 1; corner + 1 < points.length; corner++) {
            const [a, b, c] = [points[0], points[corner], points[corner + 1]];
            const isOnward = dot(cross(minus(b, a), minus(c, a)), towards) > 0;
            this.triangle(material, isOnward ? [a, b, c] : [a, c, b], [towards, towards, towards]);
        }
    }

    /** A box between two corners. */
    box(material: MaterialKey, [x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3): void {
        for (const [axis, at, way] of [
            [0, x0, -1],
            [0, x1, 1],
            [1, y0, -1],
            [1, y1, 1],
            [2, z0, -1],
            [2, z1, 1],
        ] as const) {
            const corners: Vec3[] = (
                [
                    [0, 0],
                    [1, 0],
                    [1, 1],
                    [0, 1],
                ] as const
            ).map(([one, other]) => {
                const point: Vec3 = [one ? x1 : x0, other ? y1 : y0, one ? z1 : z0];
                if (axis === 1) point[2] = other ? z1 : z0;
                point[axis] = at;
                return point;
            });
            const towards: Vec3 = [0, 0, 0];
            towards[axis] = way;
            this.face(material, corners, towards);
        }
    }

    /** A rod from one point to another, `radii` thick at either end, open or closed. */
    rod(material: MaterialKey, from: Vec3, to: Vec3, radii: readonly [number, number], around = 12): void {
        const along = unit(minus(to, from));
        const beside = unit(cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
        const over = cross(along, beside);
        const ring = (at: Vec3, radius: number): Vec3[] =>
            Array.from({ length: around }, (_, index) => {
                const angle = (index / around) * Math.PI * 2;
                return plus(at, plus(times(beside, Math.cos(angle) * radius), times(over, Math.sin(angle) * radius)));
            });
        const [start, end] = [ring(from, radii[0]), ring(to, radii[1])];
        this.sheet(material, [start, end], { isRound: true, away: 'axis' });
        if (radii[0] > 0.01) this.face(material, start, times(along, -1));
        if (radii[1] > 0.01) this.face(material, end, along);
    }

    /** Gives what is made of one material another, as `paints` says. */
    repaint(paints: Partial<Record<MaterialKey, MaterialKey>>): void {
        for (const [from, facets] of [...this.parts]) {
            const to = paints[from];
            if (!to) continue;

            this.parts.delete(from);
            this.parts.set(to, facets);
        }
    }

    /** Draws all of it, no finer and no coarser than it is, moved by `placed` in the mesh's own frame. What is drawn under one `name` is made once. */
    drawIn(mesh: MeshBatcher, name: string, placed = new Matrix4()): void {
        mesh.withoutRefinement(() => {
            for (const [material, facets] of this.parts)
                mesh.prepared(material, `${name}:${material}`, () => shapeOf(facets), placed);
        });
    }

    private triangle(material: MaterialKey, corners: readonly Vec3[], normals: readonly Vec3[]): void {
        const [a, b, c] = corners;
        const size = cross(minus(b, a), minus(c, a));
        if (dot(size, size) < 1e-14) return;

        let part = this.parts.get(material);
        if (!part) this.parts.set(material, (part = { positions: [], normals: [] }));
        const face = unit(size);
        for (const corner of corners) part.positions.push(...corner);
        // A point where a whole row meets has no one way to face.
        for (const normal of normals) part.normals.push(...(dot(normal, normal) < 1e-16 ? face : unit(normal)));
    }
}

/** The two triangles of a cell, wound one way or the other. */
const turns = {
    onward: [
        [0, 1, 2],
        [0, 2, 3],
    ],
    backward: [
        [0, 2, 1],
        [0, 3, 2],
    ],
} as const;
