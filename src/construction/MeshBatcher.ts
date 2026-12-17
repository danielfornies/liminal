import { type BufferGeometry, CylinderGeometry, Matrix3, Matrix4, Quaternion, SphereGeometry, Vector3 } from 'three';
import { type MaterialKey, repeatMetersOf } from '../materials/materialCatalog';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../types/geometry';
import type { Side } from '../types/world';
import { axisQuad, levelQuad, type Quad } from './quads';

/** A material plus how its instance animates. Animated slots get their own material clone per chunk. */
export type BatchSlot = { material: MaterialKey; animation?: 'flicker' };

/** A material key, or a full slot when the geometry animates. */
export type SlotInput = MaterialKey | BatchSlot;

export type BoxFace = Side | 'top' | 'bottom';

export type BatchedGeometry = { slot: BatchSlot; positions: Float32Array; normals: Float32Array; uvs: Float32Array };

type Bucket = { slot: BatchSlot; positions: number[]; normals: number[]; uvs: number[] };

const slotOf = (input: SlotInput): BatchSlot => (typeof input === 'string' ? { material: input } : input);

const slotKey = ({ material, animation }: BatchSlot) => (animation ? `${material}:${animation}` : material);

const scratchVector = new Vector3();
const scratchNormalMatrix = new Matrix3();

/** Texture coordinates from the plane a face lies in, so textures keep their real-world size. */
const planarUv = ([x, y, z]: Vec3, [nx, ny, nz]: Vec3, [repeatU, repeatV]: Vec2): Vec2 => {
    const ax = Math.abs(nx);
    const ay = Math.abs(ny);
    const az = Math.abs(nz);
    if (ay >= ax && ay >= az) return [x / repeatU, z / repeatV];
    if (ax >= az) return [z / repeatU, y / repeatV];
    return [x / repeatU, y / repeatV];
};

const isClockwiseAgainst = (a: Vec3, b: Vec3, c: Vec3, normal: Vec3) => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cross = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    return cross[0] * normal[0] + cross[1] * normal[1] + cross[2] * normal[2] < 0;
};

/**
 * Collects a chunk's geometry into one vertex buffer per material slot. Coordinates are chunk-local,
 * UVs world-space, so textures flow across chunk borders. A prop frame (see {@link withFrame}) moves
 * and turns everything drawn inside it.
 */
export class MeshBatcher {
    private readonly buckets = new Map<string, Bucket>();
    private frame: Matrix4 | null = null;

    /** @param origin The chunk's corner in world metres. */
    constructor(private readonly origin: Vec2) {}

    /** Draws with `placement` as the local frame: +z is the prop's front. Frames nest. */
    withFrame(placement: PropPlacement, draw: () => void): void {
        const previous = this.frame;
        const [x, z] = placement.position;
        const local = new Matrix4().makeRotationY((placement.turns * Math.PI) / 2).setPosition(x, 0, z);
        this.frame = previous ? previous.clone().multiply(local) : local;
        try {
            draw();
        } finally {
            this.frame = previous;
        }
    }

    /** A point of the current frame, in chunk coordinates. */
    toChunk(point: Vec3): Vec3 {
        if (!this.frame) return point;

        scratchVector.set(...point).applyMatrix4(this.frame);
        return [scratchVector.x, scratchVector.y, scratchVector.z];
    }

    /** A rect of the current frame, in chunk coordinates. Exact, since frames only turn by quarters. */
    toChunkRect(rect: Rect): Rect {
        const [ax, , az] = this.toChunk([rect.x0, 0, rect.z0]);
        const [bx, , bz] = this.toChunk([rect.x1, 0, rect.z1]);
        return { x0: Math.min(ax, bx), z0: Math.min(az, bz), x1: Math.max(ax, bx), z1: Math.max(az, bz) };
    }

    /** A flat quad. Corner order does not matter: winding follows `normal`. UVs default to planar. */
    quad(input: SlotInput, corners: Quad, normal: Vec3, uvs?: [Vec2, Vec2, Vec2, Vec2]): void {
        const slot = slotOf(input);
        let [a, b, c, d] = corners;
        let [ua, ub, uc, ud] = uvs ?? corners.map((corner) => this.planarUvOf(slot, corner, normal));
        if (isClockwiseAgainst(a, b, c, normal)) {
            [b, d] = [d, b];
            [ub, ud] = [ud, ub];
        }
        const n = this.toChunkDirection(normal);
        const [pa, pb, pc, pd] = [a, b, c, d].map((corner) => this.toChunk(corner));
        this.appendChunkSpace(slot, [pa, pb, pc, pa, pc, pd], [n, n, n, n, n, n], [ua, ub, uc, ua, uc, ud]);
    }

    /** A horizontal rectangle at `height`, facing up or down. */
    level(input: SlotInput, rect: Rect, height: number, facing: 'up' | 'down' = 'up'): void {
        this.quad(input, levelQuad(rect, height), [0, facing === 'up' ? 1 : -1, 0]);
    }

    /** An axis-aligned box between any two opposite corners. */
    box(input: SlotInput, cornerA: Vec3, cornerB: Vec3, hidden: readonly BoxFace[] = []): void {
        const [x0, y0, z0] = cornerA.map((value, axis) => Math.min(value, cornerB[axis]));
        const [x1, y1, z1] = cornerA.map((value, axis) => Math.max(value, cornerB[axis]));
        const min: Vec3 = [x0, y0, z0];
        const max: Vec3 = [x1, y1, z1];
        const faces: [BoxFace, Quad, Vec3][] = [
            ['top', axisQuad('y', y1, min, max), [0, 1, 0]],
            ['bottom', axisQuad('y', y0, min, max), [0, -1, 0]],
            ['e', axisQuad('x', x1, min, max), [1, 0, 0]],
            ['w', axisQuad('x', x0, min, max), [-1, 0, 0]],
            ['s', axisQuad('z', z1, min, max), [0, 0, 1]],
            ['n', axisQuad('z', z0, min, max), [0, 0, -1]],
        ];
        for (const [face, corners, normal] of faces) {
            if (!hidden.includes(face)) this.quad(input, corners, normal);
        }
    }

    /** Appends a three.js geometry placed by `matrix` (in the current frame), then disposes of it. */
    geometry(input: SlotInput, geometry: BufferGeometry, matrix: Matrix4, uvFactor: Vec2 = [1, 1]): void {
        const flat = geometry.index ? geometry.toNonIndexed() : geometry;
        const transform = this.frame ? this.frame.clone().multiply(matrix) : matrix;
        scratchNormalMatrix.getNormalMatrix(transform);
        const { position, normal, uv } = flat.attributes;
        const positions: Vec3[] = [];
        const normals: Vec3[] = [];
        const uvs: Vec2[] = [];
        for (let i = 0; i < position.count; i++) {
            scratchVector.fromBufferAttribute(position, i).applyMatrix4(transform);
            positions.push([scratchVector.x, scratchVector.y, scratchVector.z]);
            scratchVector.fromBufferAttribute(normal, i).applyMatrix3(scratchNormalMatrix).normalize();
            normals.push([scratchVector.x, scratchVector.y, scratchVector.z]);
            uvs.push(uv ? [uv.getX(i) * uvFactor[0], uv.getY(i) * uvFactor[1]] : [0, 0]);
        }
        this.appendChunkSpace(slotOf(input), positions, normals, uvs);
        flat.dispose();
        geometry.dispose();
    }

    /** A vertical cylinder standing on `heightRange[0]`. UVs wrap at the material's real-world scale. */
    cylinder(
        input: SlotInput,
        center: Vec2,
        radius: number,
        heightRange: Vec2,
        options: { segments?: number; topRadius?: number; capped?: boolean } = {},
    ): void {
        const [y0, y1] = heightRange;
        const topRadius = options.topRadius ?? radius;
        const height = y1 - y0;
        const [repeatU, repeatV] = repeatMetersOf(slotOf(input).material);
        const shape = new CylinderGeometry(
            topRadius,
            radius,
            height,
            options.segments ?? 20,
            1,
            options.capped === false,
        );
        const matrix = new Matrix4().makeTranslation(center[0], y0 + height / 2, center[1]);
        this.geometry(input, shape, matrix, [(Math.PI * 2 * Math.max(radius, topRadius)) / repeatU, height / repeatV]);
    }

    tube(input: SlotInput, from: Vec3, to: Vec3, radius: number, segments = 10): void {
        const start = new Vector3(...from);
        const direction = new Vector3(...to).sub(start);
        const length = direction.length();
        const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize());
        const middle = start.addScaledVector(direction, length / 2);
        const matrix = new Matrix4().compose(middle, rotation, new Vector3(1, 1, 1));
        this.geometry(input, new CylinderGeometry(radius, radius, length, segments, 1, true), matrix);
    }

    sphere(input: SlotInput, center: Vec3, radius: number, segments = 16): void {
        const matrix = new Matrix4().makeTranslation(...center);
        this.geometry(input, new SphereGeometry(radius, segments, Math.ceil(segments * 0.75)), matrix);
    }

    /** The side of a vertical cylinder, facing out of or into it, without caps. */
    ring(input: SlotInput, center: Vec2, radius: number, heightRange: Vec2, facing: 'outward' | 'inward'): void {
        const segments = 40;
        const sign = facing === 'outward' ? 1 : -1;
        const [y0, y1] = heightRange;
        const slot = slotOf(input);
        const [repeatU, repeatV] = repeatMetersOf(slot.material);
        for (let i = 0; i < segments; i++) {
            const angles = [i, i + 1].map((step) => (step / segments) * Math.PI * 2);
            const [c0, c1] = angles.map(Math.cos);
            const [s0, s1] = angles.map(Math.sin);
            const corners: Quad = [
                [center[0] + c0 * radius, y0, center[1] + s0 * radius],
                [center[0] + c1 * radius, y0, center[1] + s1 * radius],
                [center[0] + c1 * radius, y1, center[1] + s1 * radius],
                [center[0] + c0 * radius, y1, center[1] + s0 * radius],
            ];
            const [u0, u1] = angles.map((angle) => (angle * radius) / repeatU);
            const uvs: [Vec2, Vec2, Vec2, Vec2] = [
                [u0, y0 / repeatV],
                [u1, y0 / repeatV],
                [u1, y1 / repeatV],
                [u0, y1 / repeatV],
            ];
            const middle = (angles[0] + angles[1]) / 2;
            this.quad(slot, corners, [Math.cos(middle) * sign, 0, Math.sin(middle) * sign], uvs);
        }
    }

    /** A horizontal disc, or an annulus when `radii[0] > 0`. */
    disc(input: SlotInput, center: Vec2, radii: Vec2, height: number, facing: 'up' | 'down' = 'up'): void {
        const segments = 40;
        const normal: Vec3 = facing === 'up' ? [0, 1, 0] : [0, -1, 0];
        const [inner, outer] = radii;
        const point = (radius: number, angle: number): Vec3 => [
            center[0] + Math.cos(angle) * radius,
            height,
            center[1] + Math.sin(angle) * radius,
        ];
        for (let i = 0; i < segments; i++) {
            const a0 = (i / segments) * Math.PI * 2;
            const a1 = ((i + 1) / segments) * Math.PI * 2;
            this.quad(input, [point(inner, a0), point(outer, a0), point(outer, a1), point(inner, a1)], normal);
        }
    }

    entries(): BatchedGeometry[] {
        return [...this.buckets.values()]
            .filter((bucket) => bucket.positions.length)
            .map((bucket) => ({
                slot: bucket.slot,
                positions: new Float32Array(bucket.positions),
                normals: new Float32Array(bucket.normals),
                uvs: new Float32Array(bucket.uvs),
            }));
    }

    private planarUvOf(slot: BatchSlot, point: Vec3, normal: Vec3): Vec2 {
        const local = !!this.frame;
        const world: Vec3 = local ? point : [point[0] + this.origin[0], point[1], point[2] + this.origin[1]];
        return planarUv(world, normal, repeatMetersOf(slot.material));
    }

    private toChunkDirection(direction: Vec3): Vec3 {
        if (!this.frame) return direction;

        scratchVector.set(...direction).transformDirection(this.frame);
        return [scratchVector.x, scratchVector.y, scratchVector.z];
    }

    private appendChunkSpace(slot: BatchSlot, positions: Vec3[], normals: Vec3[], uvs: Vec2[]): void {
        const key = slotKey(slot);
        let bucket = this.buckets.get(key);
        if (!bucket) {
            bucket = { slot, positions: [], normals: [], uvs: [] };
            this.buckets.set(key, bucket);
        }
        for (let i = 0; i < positions.length; i++) {
            bucket.positions.push(...positions[i]);
            bucket.normals.push(...normals[i]);
            bucket.uvs.push(...uvs[i]);
        }
    }
}
