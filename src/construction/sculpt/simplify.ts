import { dot, length3 } from '../../shared/vectors';
import type { Vec3 } from '../../types/geometry';
import { weldedPoints } from '../weld';
import type { SculptedMesh } from './surfaceNets';

/** A face's normal, as long as twice its area, told into `into`. `at` has where its three corners stand. */
const faceOf = (at: Float32Array, a: number, b: number, c: number, into: Vec3): Vec3 => {
    const ax = at[a * 3];
    const ay = at[a * 3 + 1];
    const az = at[a * 3 + 2];
    const ux = at[b * 3] - ax;
    const uy = at[b * 3 + 1] - ay;
    const uz = at[b * 3 + 2] - az;
    const vx = at[c * 3] - ax;
    const vy = at[c * 3 + 1] - ay;
    const vz = at[c * 3 + 2] - az;
    into[0] = uy * vz - uz * vy;
    into[1] = uz * vx - ux * vz;
    into[2] = ux * vy - uy * vx;
    return into;
};

/** How far a point lies from every plane of `corner`, squared and summed: ten numbers each of a symmetric 4 × 4 quadric. */
const distanceFrom = (planes: Float64Array, corner: number, x: number, y: number, z: number): number => {
    const q = corner * 10;
    return (
        planes[q] * x * x +
        planes[q + 4] * y * y +
        planes[q + 7] * z * z +
        planes[q + 9] +
        2 *
            (planes[q + 1] * x * y +
                planes[q + 2] * x * z +
                planes[q + 3] * x +
                planes[q + 5] * y * z +
                planes[q + 6] * y +
                planes[q + 8] * z)
    );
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

/**
 * A surface whose corners can be drawn onto one another. A statue has tens of thousands of them and each is considered many
 * times over, so they are numbers in long arrays and nothing is made anew for any of them.
 */
class Surface {
    /** Where each corner stands, and the normal it has there. */
    private readonly at: Float32Array;
    private readonly normals: Float32Array;
    /** The planes each corner has come to stand for (see {@link distanceFrom}). */
    private readonly planes: Float64Array;
    /** The triangles round each corner, in the order they came to it. */
    private readonly round: number[][];
    /** Three corners a triangle. */
    private readonly triangles: Uint32Array;
    private readonly isLeft: Uint8Array;
    private left: number;
    /** The neighbour each corner is best drawn onto, or -1. */
    private readonly best: Int32Array;
    private readonly costs: Cheapest;
    /** The corners last found round one, and what it would cost to draw it onto each. */
    private readonly near: number[] = [];
    private readonly nearCosts: number[] = [];
    /** The search that last met each corner: round the one that moves, and round the one it would move to. */
    private readonly metNear: Uint32Array;
    private readonly metBeyond: Uint32Array;
    private search = 0;
    private pairs = 0;
    private readonly before: Vec3 = [0, 0, 0];
    private readonly after: Vec3 = [0, 0, 0];

    constructor({ positions, normals }: SculptedMesh) {
        // Nought is told from nought below zero by its bits, and adding nought makes them one.
        const welded = weldedPoints(positions.map((value) => value + 0));
        const count = welded.positions.length / 3;
        this.triangles = welded.indices;
        this.at = welded.positions;
        this.normals = new Float32Array(count * 3);
        this.planes = new Float64Array(count * 10);
        this.round = Array.from({ length: count }, () => []);
        // Corners are numbered in the order they are met, and keep the normal they are first met with.
        let met = 0;
        for (let index = 0; index < this.triangles.length; index++) {
            if (this.triangles[index] < met) continue;

            for (let axis = 0; axis < 3; axis++) this.normals[met * 3 + axis] = normals[index * 3 + axis];
            met++;
        }
        this.left = this.triangles.length / 3;
        this.isLeft = new Uint8Array(this.left).fill(1);
        for (let triangle = 0; triangle < this.left; triangle++) this.addPlane(triangle);
        this.best = new Int32Array(count).fill(-1);
        this.metNear = new Uint32Array(count);
        this.metBeyond = new Uint32Array(count);
        this.costs = new Cheapest(count);
        for (let corner = 0; corner < count; corner++) this.consider(corner);
    }

    /** Draws corners onto their neighbours, the least missed first, until `count` triangles are left or none may go. */
    thinTo(count: number): void {
        while (this.left > count) {
            const from = this.costs.place;
            if (from < 0) return;

            // What lies round it may have moved since it was considered.
            this.lookRound(from);
            if (this.holds(from, this.best[from])) this.draw(from, this.best[from]);
            else this.consider(from);
        }
    }

    /** The triangles left, each corner where it stood and with the normal it had. */
    mesh(): SculptedMesh {
        const mesh = { positions: new Float32Array(this.left * 9), normals: new Float32Array(this.left * 9) };
        let put = 0;
        for (let index = 0; index < this.triangles.length; index++) {
            if (!this.isLeft[Math.floor(index / 3)]) continue;

            const corner = this.triangles[index] * 3;
            for (let axis = 0; axis < 3; axis++) {
                mesh.positions[put] = this.at[corner + axis];
                mesh.normals[put++] = this.normals[corner + axis];
            }
        }
        return mesh;
    }

    /** Adds a triangle's plane to what each of its corners stands for, weighed by its area. */
    private addPlane(triangle: number): void {
        const { at, triangles, planes } = this;
        const first = triangles[triangle * 3];
        const across = faceOf(at, first, triangles[triangle * 3 + 1], triangles[triangle * 3 + 2], this.before);
        const area = Math.hypot(across[0], across[1], across[2]);
        const [x, y, z] = [across[0] / area, across[1] / area, across[2] / area];
        const d = -(x * at[first * 3] + y * at[first * 3 + 1] + z * at[first * 3 + 2]);
        const terms = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d];
        for (let index = triangle * 3; index < triangle * 3 + 3; index++) {
            const corner = triangles[index];
            const own = this.round[corner];
            if (own.at(-1) !== triangle) own.push(triangle);
            if (area) for (let term = 0; term < 10; term++) planes[corner * 10 + term] += terms[term] * area;
        }
    }

    /** Settles on `to` as what `corner` is best drawn onto, or on leaving it be. */
    private settle(corner: number, to: number, cost: number): void {
        this.best[corner] = to;
        this.costs.set(corner, cost);
    }

    /** Finds the corners round one, into `near`, and marks each as met by this search. */
    private lookRound(corner: number): void {
        const { triangles, near, metNear } = this;
        this.search++;
        near.length = 0;
        for (const triangle of this.round[corner])
            for (let index = triangle * 3; index < triangle * 3 + 3; index++) {
                const other = triangles[index];
                if (other === corner || metNear[other] === this.search) continue;

                metNear[other] = this.search;
                near.push(other);
            }
    }

    /** Finds the neighbour `from` is best drawn onto. */
    private consider(from: number): void {
        const { at, planes, near, nearCosts } = this;
        this.lookRound(from);
        for (let index = 0; index < near.length; index++) {
            const to = near[index];
            const x = at[to * 3];
            const y = at[to * 3 + 1];
            const z = at[to * 3 + 2];
            nearCosts[index] = distanceFrom(planes, from, x, y, z) + distanceFrom(planes, to, x, y, z);
        }
        // The cheapest that may be made, each tried in its turn: most often the first.
        for (let tries = 0; tries < near.length; tries++) {
            let least = 0;
            for (let index = 1; index < near.length; index++) if (nearCosts[index] < nearCosts[least]) least = index;
            if (this.holds(from, near[least])) {
                this.settle(from, near[least], nearCosts[least]);
                return;
            }
            nearCosts[least] = Number.POSITIVE_INFINITY;
        }
        this.settle(from, -1, Number.POSITIVE_INFINITY);
    }

    /** How many corners lie round both `corner` and the one last looked round. */
    private sharedWith(corner: number): number {
        const { triangles, metNear, metBeyond, search } = this;
        const pair = ++this.pairs;
        let shared = 0;
        for (const triangle of this.round[corner])
            for (let index = triangle * 3; index < triangle * 3 + 3; index++) {
                const other = triangles[index];
                if (other === corner || metNear[other] !== search || metBeyond[other] === pair) continue;

                metBeyond[other] = pair;
                shared++;
            }
        return shared;
    }

    /** Whether drawing `from`, last looked round, onto `to` keeps the surface whole and turns no triangle over. */
    private holds(from: number, to: number): boolean {
        if (this.sharedWith(to) !== 2) return false;

        const { triangles } = this;
        for (const triangle of this.round[from]) {
            const p = triangles[triangle * 3];
            const q = triangles[triangle * 3 + 1];
            const r = triangles[triangle * 3 + 2];
            if (p === to || q === to || r === to) continue;
            if (this.turnsOver(p, q, r, from, to)) return false;
        }
        return true;
    }

    /** Whether the triangle `p`, `q`, `r` faces another way once its corner `from` has moved to `to`. */
    private turnsOver(p: number, q: number, r: number, from: number, to: number): boolean {
        const before = faceOf(this.at, p, q, r, this.before);
        const after = faceOf(this.at, p === from ? to : p, q === from ? to : q, r === from ? to : r, this.after);
        const lengths = 0.3 * length3(before[0], before[1], before[2]) * length3(after[0], after[1], after[2]);
        return dot(before, after) <= lengths;
    }

    private draw(from: number, to: number): void {
        const { triangles, planes, round } = this;
        for (const triangle of round[from]) {
            const first = triangle * 3;
            if (triangles[first] !== to && triangles[first + 1] !== to && triangles[first + 2] !== to) {
                const moved = triangles[first] === from ? first : triangles[first + 1] === from ? first + 1 : first + 2;
                triangles[moved] = to;
                round[to].push(triangle);
                continue;
            }
            for (let index = first; index < first + 3; index++) {
                const own = round[triangles[index]];
                const place = triangles[index] === from ? -1 : own.indexOf(triangle);
                if (place >= 0) own.splice(place, 1);
            }
            this.isLeft[triangle] = 0;
            this.left--;
        }
        for (let term = 0; term < 10; term++) planes[to * 10 + term] += planes[from * 10 + term];
        round[from] = [];
        this.settle(from, -1, Number.POSITIVE_INFINITY);
        this.consider(to);
        this.lookRound(to);
        for (const corner of [...this.near]) this.consider(corner);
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
