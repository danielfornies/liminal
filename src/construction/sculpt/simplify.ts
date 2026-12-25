import type { Vec3 } from '../../types/geometry';
import type { SculptedMesh } from './surfaceNets';

/** A vertex as it stands: where it is, the triangles round it, and the planes it has come to stand for. */
type Corner = { at: Vec3; normal: Vec3; triangles: Set<number>; planes: Float64Array; best: Move | undefined };

/** Moving a corner onto its neighbour `to`, and how far that takes the surface from where it was. */
type Move = { to: number; cost: number };

type Triangle = [number, number, number];

/** The face's normal, as long as twice its area. */
const faceNormal = (a: Vec3, b: Vec3, c: Vec3): Vec3 => {
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
};

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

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
const distanceFrom = (q: Float64Array, [x, y, z]: Vec3): number =>
    q[0] * x * x +
    q[4] * y * y +
    q[7] * z * z +
    q[9] +
    2 * (q[1] * x * y + q[2] * x * z + q[3] * x + q[5] * y * z + q[6] * y + q[8] * z);

/** The triangles of `mesh` joined at the corners they share. */
const joined = ({ positions, normals }: SculptedMesh): { corners: Corner[]; triangles: Triangle[] } => {
    const corners: Corner[] = [];
    const known = new Map<string, number>();
    const cornerAt = (offset: number): number => {
        const at: Vec3 = [positions[offset], positions[offset + 1], positions[offset + 2]];
        const key = at.join();
        const found = known.get(key);
        if (found !== undefined) return found;

        const normal: Vec3 = [normals[offset], normals[offset + 1], normals[offset + 2]];
        known.set(key, corners.length);
        return corners.push({ at, normal, triangles: new Set(), planes: new Float64Array(10), best: undefined }) - 1;
    };
    const triangles: Triangle[] = [];
    for (let start = 0; start < positions.length; start += 9) {
        const triangle: Triangle = [cornerAt(start), cornerAt(start + 3), cornerAt(start + 6)];
        const [a, b, c] = triangle.map((corner) => corners[corner].at);
        for (const corner of triangle) {
            corners[corner].triangles.add(triangles.length);
            addPlane(corners[corner].planes, faceNormal(a, b, c), a);
        }
        triangles.push(triangle);
    }
    return { corners, triangles };
};

/** A surface whose corners can be drawn onto one another. */
class Surface {
    private readonly corners: Corner[];
    private readonly triangles: Triangle[];
    private readonly left: Set<number>;

    constructor(mesh: SculptedMesh) {
        const { corners, triangles } = joined(mesh);
        this.corners = corners;
        this.triangles = triangles;
        this.left = new Set(triangles.keys());
        for (const corner of corners.keys()) this.consider(corner);
    }

    /** Draws corners onto their neighbours, the least missed first, until `count` triangles are left or none may go. */
    thinTo(count: number): void {
        while (this.left.size > count) {
            const from = this.leastMissed();
            const to = this.corners[from]?.best?.to;
            if (to === undefined) return;

            // What lies round it may have moved since it was considered.
            if (this.holds(from, to)) this.draw(from, to);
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

    private leastMissed(): number {
        let from = -1;
        let least = Number.POSITIVE_INFINITY;
        for (let corner = 0; corner < this.corners.length; corner++) {
            const { best } = this.corners[corner];
            if (best && best.cost < least) [from, least] = [corner, best.cost];
        }
        return from;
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
        const moves = [...this.around(from)].map((to): Move => {
            const other = this.corners[to];
            return { to, cost: distanceFrom(planes, other.at) + distanceFrom(other.planes, other.at) };
        });
        moves.sort((a, b) => a.cost - b.cost);
        this.corners[from].best = moves.find(({ to }) => this.holds(from, to));
    }

    /** Whether drawing `from` onto `to` keeps the surface whole and turns no triangle over. */
    private holds(from: number, to: number): boolean {
        const others = this.around(to);
        let shared = 0;
        for (const corner of this.around(from)) if (others.has(corner)) shared++;
        if (shared !== 2) return false;

        for (const index of this.corners[from].triangles) {
            const triangle = this.triangles[index];
            if (triangle.includes(to)) continue;

            const [a, b, c] = triangle.map((corner) => this.corners[corner].at);
            const [d, e, f] = triangle.map((corner) => this.corners[corner === from ? to : corner].at);
            const [before, after] = [faceNormal(a, b, c), faceNormal(d, e, f)];
            if (dot(before, after) <= 0.3 * Math.hypot(...before) * Math.hypot(...after)) return false;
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
        gone.best = undefined;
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
