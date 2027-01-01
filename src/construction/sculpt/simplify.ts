import { cross, dot, minus } from '../../shared/vectors';
import type { Vec3 } from '../../types/geometry';
import { weldedPoints } from '../weld';
import type { SculptedMesh } from './surfaceNets';

/** A vertex as it stands: where it is, the triangles round it, and the planes it has come to stand for. */
type Corner = { at: Vec3; normal: Vec3; triangles: Set<number>; planes: Float64Array; best: Move | undefined };

/** Moving a corner onto its neighbour `to`, and how far that takes the surface from where it was. */
type Move = { to: number; cost: number };

type Triangle = [number, number, number];

/** The face's normal, as long as twice its area. */
const faceNormal = (a: Vec3, b: Vec3, c: Vec3): Vec3 => cross(minus(b, a), minus(c, a));

/** Adds a triangle's plane to `planes`, weighed by its area: the ten numbers of a symmetric 4 × 4 quadric. */
const addPlane = (planes: Float64Array, normal: Vec3, through: Vec3): void => {
    const area = Math.hypot(...normal);
    if (!area) return;

    const [a, b, c] = normal.map((value) => value / area);
    const d = -dot([a, b, c], through);
    const terms = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (let term = 0; term < 10; term++) planes[term] += terms[term] * area;
};

/** How far `point` lies from every one of `planes`, squared and summed. */
const distanceFrom = (q: Float64Array, x: number, y: number, z: number): number =>
    q[0] * x * x +
    q[4] * y * y +
    q[7] * z * z +
    q[9] +
    2 * (q[1] * x * y + q[2] * x * z + q[3] * x + q[5] * y * z + q[6] * y + q[8] * z);

/** The triangles of `mesh` joined at the corners they share. */
const joined = ({ positions, normals }: SculptedMesh): { corners: Corner[]; triangles: Triangle[] } => {
    const corners: Corner[] = [];
    // Nought is told from nought below zero by its bits, and adding nought makes them one.
    const { indices: cornerOf } = weldedPoints(positions.map((value) => value + 0));
    const cornerAt = (offset: number): number => {
        const corner = cornerOf[offset / 3];
        // Corners are numbered in the order they are met.
        if (corner === corners.length)
            corners.push({
                at: [positions[offset], positions[offset + 1], positions[offset + 2]],
                normal: [normals[offset], normals[offset + 1], normals[offset + 2]],
                triangles: new Set(),
                planes: new Float64Array(10),
                best: undefined,
            });
        return corner;
    };
    const triangles: Triangle[] = [];
    for (let start = 0; start < positions.length; start += 9) {
        const triangle: Triangle = [cornerAt(start), cornerAt(start + 3), cornerAt(start + 6)];
        const a = corners[triangle[0]].at;
        const normal = faceNormal(a, corners[triangle[1]].at, corners[triangle[2]].at);
        for (const corner of triangle) {
            corners[corner].triangles.add(triangles.length);
            addPlane(corners[corner].planes, normal, a);
        }
        triangles.push(triangle);
    }
    return { corners, triangles };
};

/**
 * Costs in numbered places, and which place costs least, the first of them where several do. Each pair of places keeps the
 * cheaper of the two, each pair of pairs the cheaper of those, and so on up, so a new cost is settled in a few steps.
 */
class Cheapest {
    private readonly size: number;
    private readonly costs: Float64Array;
    /** The cheapest place under each pair, the pair of all of them at 1. */
    private readonly cheapest: Uint32Array;

    constructor(count: number) {
        this.size = 2 ** Math.ceil(Math.log2(Math.max(2, count)));
        this.costs = new Float64Array(this.size).fill(Number.POSITIVE_INFINITY);
        this.cheapest = new Uint32Array(this.size);
        for (let pair = this.size - 1; pair > 0; pair--) this.settle(pair);
    }

    set(place: number, cost: number): void {
        this.costs[place] = cost;
        for (let pair = (place + this.size) >> 1; pair > 0; pair >>= 1) this.settle(pair);
    }

    /** The cheapest place, or -1 where none costs anything that can be paid. */
    get place(): number {
        const place = this.cheapest[1];
        return this.costs[place] < Number.POSITIVE_INFINITY ? place : -1;
    }

    private settle(pair: number): void {
        const first = this.under(pair * 2);
        const second = this.under(pair * 2 + 1);
        this.cheapest[pair] = this.costs[second] < this.costs[first] ? second : first;
    }

    private under(pair: number): number {
        return pair >= this.size ? pair - this.size : this.cheapest[pair];
    }
}

/** A surface whose corners can be drawn onto one another. */
class Surface {
    private readonly corners: Corner[];
    private readonly triangles: Triangle[];
    private readonly left: Set<number>;
    private readonly costs: Cheapest;

    constructor(mesh: SculptedMesh) {
        const { corners, triangles } = joined(mesh);
        this.corners = corners;
        this.triangles = triangles;
        this.left = new Set(triangles.keys());
        this.costs = new Cheapest(corners.length);
        for (const corner of corners.keys()) this.consider(corner);
    }

    /** Draws corners onto their neighbours, the least missed first, until `count` triangles are left or none may go. */
    thinTo(count: number): void {
        while (this.left.size > count) {
            const from = this.costs.place;
            const to = this.corners[from]?.best?.to;
            if (to === undefined) return;

            // What lies round it may have moved since it was considered.
            if (this.holds(from, to, this.around(from))) this.draw(from, to);
            else this.consider(from);
        }
    }

    /** The triangles left, each corner where it stood and with the normal it had. */
    mesh(): SculptedMesh {
        const kept = [...this.left].flatMap((index) => this.triangles[index].map((corner) => this.corners[corner]));
        return {
            positions: new Float32Array(kept.flatMap(({ at }) => at)),
            normals: new Float32Array(kept.flatMap(({ normal }) => normal)),
        };
    }

    /** Settles on `move` as what `corner` is best drawn onto, or on leaving it be. */
    private settle(corner: number, move: Move | undefined): void {
        this.corners[corner].best = move;
        this.costs.set(corner, move?.cost ?? Number.POSITIVE_INFINITY);
    }

    private around(corner: number): Set<number> {
        const neighbours = new Set<number>();
        for (const index of this.corners[corner].triangles)
            for (const other of this.triangles[index]) if (other !== corner) neighbours.add(other);
        return neighbours;
    }

    /** Finds the neighbour `from` is best drawn onto. */
    private consider(from: number): void {
        const { planes } = this.corners[from];
        const neighbours = this.around(from);
        const moves = Array.from(neighbours, (to): Move => {
            const { at, planes: own } = this.corners[to];
            const [x, y, z] = at;
            return { to, cost: distanceFrom(planes, x, y, z) + distanceFrom(own, x, y, z) };
        });
        moves.sort((a, b) => a.cost - b.cost);
        this.settle(
            from,
            moves.find(({ to }) => this.holds(from, to, neighbours)),
        );
    }

    /** How many corners lie round both `corner` and the one `neighbours` lie round. */
    private sharedWith(corner: number, neighbours: ReadonlySet<number>): number {
        let shared = 0;
        const counted: number[] = [];
        for (const index of this.corners[corner].triangles)
            for (const other of this.triangles[index]) {
                if (other === corner || !neighbours.has(other) || counted.includes(other)) continue;

                counted.push(other);
                shared++;
            }
        return shared;
    }

    /** Whether drawing `from`, which `neighbours` lie round, onto `to` keeps the surface whole and turns no triangle over. */
    private holds(from: number, to: number, neighbours: ReadonlySet<number>): boolean {
        if (this.sharedWith(to, neighbours) !== 2) return false;

        const { corners } = this;
        for (const index of corners[from].triangles) {
            const [p, q, r] = this.triangles[index];
            if (p === to || q === to || r === to) continue;

            const before = faceNormal(corners[p].at, corners[q].at, corners[r].at);
            const after = faceNormal(
                corners[p === from ? to : p].at,
                corners[q === from ? to : q].at,
                corners[r === from ? to : r].at,
            );
            const lengths =
                0.3 * Math.hypot(before[0], before[1], before[2]) * Math.hypot(after[0], after[1], after[2]);
            if (dot(before, after) <= lengths) return false;
        }
        return true;
    }

    private draw(from: number, to: number): void {
        const [gone, stays] = [this.corners[from], this.corners[to]];
        for (const index of gone.triangles) {
            const triangle = this.triangles[index];
            if (triangle.includes(to)) {
                for (const corner of triangle) if (corner !== from) this.corners[corner].triangles.delete(index);
                this.left.delete(index);
            } else {
                triangle[triangle.indexOf(from)] = to;
                stays.triangles.add(index);
            }
        }
        for (let term = 0; term < 10; term++) stays.planes[term] += gone.planes[term];
        gone.triangles.clear();
        this.settle(from, undefined);
        this.consider(to);
        for (const corner of this.around(to)) this.consider(corner);
    }
}

/**
 * `mesh` with about `share` of its triangles: corners are drawn onto their neighbours one by one, those that change
 * the surface least first, so its flat and evenly rounded parts thin out and its hollows and edges keep their shape.
 */
export const simplified = (mesh: SculptedMesh, share: number): SculptedMesh => {
    const surface = new Surface(mesh);
    surface.thinTo((mesh.positions.length / 9) * share);
    return surface.mesh();
};
