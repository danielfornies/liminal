import { type Box3, HalfFloatType, LinearFilter, RenderTarget, type Scene, Vector3, Vector4 } from 'three';
import {
    cubeTexture,
    Fn,
    float,
    If,
    log2,
    luminance,
    min,
    screenCoordinate,
    uniform,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, QuadMesh, type WebGPURenderer } from 'three/webgpu';
import { worldConfig } from '../design/worldConfig';
import { foldedAt, roomLevels } from '../materials/nodes/roomSheen';
import { roomSlotsAcross, type SharedUniforms, vectorsOf } from '../materials/sharedUniforms';
import { colliderBounds } from '../shared/geometry';
import { clamp } from '../shared/math';
import type { LoadedChunk } from '../world/ChunkStreamer';

import type { Haze } from './HazeGrid';
import { RoomCapture, roomBoxFrom } from './RoomCapture';

/**
 * How rooms are captured: those within `reachChunks` of the player's, nearest first, a view every
 * `framesPerView` frames. A sheen comes in over `fadeSeconds`.
 */
const roomSheenConfig = {
    reachChunks: 2,
    framesPerView: 2,
    fadeSeconds: 2,
    /** Brightest a lamp shows, against the room's average. */
    brightest: 12,
    /** The mip level of the capture the softest copy is drawn from. */
    softest: 5,
} as const;

/** What the captures need of the world. */
export type RoomSheenWorld = {
    chunks: () => Iterable<LoadedChunk>;
    /** Whether the light of a chunk's lamps has been worked out. */
    isLit: (chunk: LoadedChunk) => boolean;
    ceilingOf: (chunk: LoadedChunk) => number;
    /** Calls `draw` with the lamps nearest `position` lit, steadily, in place of those nearest the player. */
    lampsFrom: (position: Vector3, draw: () => void) => void;
};

type Room = { chunk: LoadedChunk; slot: number; probe: Vector3; box: Box3 };

const wrap = (value: number) => ((value % roomSlotsAcross) + roomSlotsAcross) % roomSlotsAcross;

const slotOf = ({ coordinates }: LoadedChunk): number => wrap(coordinates.x) + roomSlotsAcross * wrap(coordinates.z);

/** Clear of whatever stands at eye height, by this many metres. */
const clearance = 0.5;

/**
 * The fixed point a chunk's room is seen from, at eye height: in its widest room, clear of what stands in it,
 * as near its middle as that leaves. The same chunk always gives the same point.
 */
const standingPlace = (chunk: LoadedChunk, ceiling: number): { probe: Vector3; box: Box3 } => {
    const size = worldConfig.chunkSize;
    const { x: chunkX, z: chunkZ } = chunk.coordinates;
    const height = chunk.elevation + Math.min(worldConfig.eyeHeight, ceiling - 0.4);
    const blocking = chunk.colliders
        .filter(
            ({ bottom = Number.NEGATIVE_INFINITY, top = Number.POSITIVE_INFINITY }) =>
                bottom < worldConfig.eyeHeight + clearance && top > worldConfig.eyeHeight - clearance,
        )
        .map(colliderBounds);
    const middle = new Vector3((chunkX + 0.5) * size, height, (chunkZ + 0.5) * size);
    let best = { probe: middle, box: roomBoxFrom(middle, chunk.elevation, ceiling, chunk) };
    let bestScore = Number.NEGATIVE_INFINITY;
    for (let i = 1; i < size; i++) {
        for (let j = 1; j < size; j++) {
            const probe = new Vector3(chunkX * size + i, height, chunkZ * size + j);
            const blocked = blocking.some(
                ({ x0, z0, x1, z1 }) =>
                    probe.x > x0 - clearance &&
                    probe.x < x1 + clearance &&
                    probe.z > z0 - clearance &&
                    probe.z < z1 + clearance,
            );
            if (blocked) continue;

            const box = roomBoxFrom(probe, chunk.elevation, ceiling, chunk);
            const width = Math.min(size, box.max.x - box.min.x);
            const depth = Math.min(size, box.max.z - box.min.z);
            const score = width * depth - 4 * probe.distanceTo(middle);
            if (score > bestScore) {
                bestScore = score;
                best = { probe, box };
            }
        }
    }
    return best;
};

/**
 * How each room looks to its own glossy surfaces: polished marble shows the pink walls round it, a tiled bath
 * its arches. Every chunk near the player is seen once from a fixed point in it and laid in a strip of one
 * atlas, sharp to soft. A surface reads the strip of the chunk it stands in (`materials/nodes/roomSheen.ts`),
 * wherever the player is, so nothing on it changes as they walk.
 */
export class RoomSheens {
    private readonly capture: RoomCapture;
    private readonly atlas: RenderTarget;
    private readonly quad: QuadMesh;
    private readonly corner = uniform(new Vector4());
    private readonly probes: Vector4[];
    private readonly boxesMin: Vector4[];
    private readonly boxesMax: Vector4[];
    private readonly owners = new Map<number, LoadedChunk>();
    private readonly seen = new WeakSet<LoadedChunk>();
    private current?: Room;
    private face = 0;
    private frame = 0;
    private lastSeconds?: number;

    constructor(
        private readonly renderer: WebGPURenderer,
        shared: SharedUniforms,
        haze: Haze,
        private readonly texels: number,
        layers: readonly number[],
        private readonly world: RoomSheenWorld,
    ) {
        this.probes = vectorsOf(shared.u_roomProbes);
        this.boxesMin = vectorsOf(shared.u_roomBoxesMin);
        this.boxesMax = vectorsOf(shared.u_roomBoxesMax);
        this.capture = new RoomCapture(renderer, shared, haze, texels, layers);
        this.atlas = new RenderTarget(texels * 2 * roomSlotsAcross, texels * roomSlotsAcross, {
            type: HalfFloatType,
            minFilter: LinearFilter,
            magFilter: LinearFilter,
            depthBuffer: false,
            generateMipmaps: false,
        });
        renderer.setRenderTarget(this.atlas);
        renderer.clear();
        renderer.setRenderTarget(null);
        shared.u_roomAtlas.value = this.atlas.texture;
        shared.u_roomTexels.value = texels;
        const material = new MeshBasicNodeMaterial({ depthTest: false, depthWrite: false });
        material.colorNode = this.strip();
        this.quad = new QuadMesh(material);
    }

    /** See `RoomCapture.relink`. */
    relink(): void {
        this.capture.relink();
    }

    /** Draws the next view of the next room to be seen, and brings in those that have been, at the time `seconds`. */
    update(scene: Scene, player: Vector3, seconds: number): void {
        this.fade(seconds);
        this.frame = (this.frame + 1) % roomSheenConfig.framesPerView;
        if (this.frame !== 0) return;

        if (this.current && !this.stillLoaded(this.current.chunk)) this.current = undefined;
        this.current ??= this.nextRoom(player);
        const room = this.current;
        if (!room) return;

        this.world.lampsFrom(room.probe, () => {
            this.capture.standAt(room.probe);
            this.capture.drawFace(scene, [...this.world.chunks()], this.face);
        });
        this.face++;
        if (this.face < 6) return;

        this.lay(room);
        this.current = undefined;
    }

    private stillLoaded(chunk: LoadedChunk): boolean {
        return [...this.world.chunks()].includes(chunk);
    }

    private nextRoom(player: Vector3): Room | undefined {
        const size = worldConfig.chunkSize;
        const gap = ({ coordinates: { x, z } }: LoadedChunk) =>
            Math.max(Math.abs((x + 0.5) * size - player.x), Math.abs((z + 0.5) * size - player.z));
        const [chunk] = [...this.world.chunks()]
            .filter(
                (each) =>
                    !this.seen.has(each) &&
                    gap(each) < (roomSheenConfig.reachChunks + 0.5) * size &&
                    each.group.visible &&
                    this.world.isLit(each),
            )
            .sort((a, b) => gap(a) - gap(b));
        if (!chunk) return undefined;

        this.face = 0;
        return { chunk, slot: slotOf(chunk), ...standingPlace(chunk, this.world.ceilingOf(chunk)) };
    }

    /** Lays the room just seen in its strip of the atlas, from where its surfaces take it up. */
    private lay({ chunk, slot, probe, box }: Room): void {
        const { renderer, atlas, texels } = this;
        const [x, y] = [(slot % roomSlotsAcross) * texels * 2, Math.floor(slot / roomSlotsAcross) * texels];
        this.corner.value.set(x, y, texels, 0);
        atlas.viewport.set(x, y, texels * 2, texels);
        atlas.scissor.set(x, y, texels * 2, texels);
        atlas.scissorTest = true;
        const previous = renderer.getRenderTarget();
        const { autoClear } = renderer;
        renderer.autoClear = false;
        renderer.setRenderTarget(atlas);
        this.quad.render(renderer);
        renderer.setRenderTarget(previous);
        renderer.autoClear = autoClear;
        this.seen.add(chunk);
        this.owners.set(slot, chunk);
        this.probes[slot].set(probe.x, probe.y, probe.z, 0);
        this.boxesMin[slot].set(box.min.x, box.min.y, box.min.z, 0);
        this.boxesMax[slot].set(box.max.x, box.max.y, box.max.z, 0);
    }

    /** Brings in the rooms seen lately, and lets go of those no longer built. */
    private fade(seconds: number): void {
        const step = clamp(seconds - (this.lastSeconds ?? seconds), 0, 0.1) / roomSheenConfig.fadeSeconds;
        this.lastSeconds = seconds;
        const loaded = new Set(this.world.chunks());
        for (const [slot, chunk] of this.owners) {
            const probe = this.probes[slot];
            if (loaded.has(chunk)) probe.w = Math.min(1, probe.w + step);
            else {
                probe.w = 0;
                this.owners.delete(slot);
            }
        }
    }

    /** One strip: the capture unfolded, against its average brightness, in ever smaller and softer copies. */
    private strip(): Node<'vec4'> {
        return Fn(() => {
            const map = cubeTexture(this.capture.target.texture);
            const lookUp = (direction: Node<'vec3'>, level: Node<'float'>) => map.sample(direction).level(level).rgb;
            const texel = screenCoordinate.xy.sub(this.corner.xy).toVar();
            const size = this.corner.z.toVar();
            const level = float(0).toVar();
            for (let copy = 1; copy < roomLevels; copy++) {
                If(texel.x.greaterThanEqual(size), () => {
                    texel.x.subAssign(size);
                    size.mulAssign(0.5);
                    level.assign(copy);
                });
            }
            const mip = level.mul(roomSheenConfig.softest / (roomLevels - 1)).toVar();
            // Softened over its neighbours as well, so the squares of a coarse mip do not show.
            const colour = vec3(0).toVar();
            for (const x of [-1, 0, 1]) {
                for (const y of [-1, 0, 1]) {
                    const at = texel.add(vec2(x, y).mul(0.7)).sub(1).div(size.sub(2)).mul(2).sub(1);
                    colour.addAssign(lookUp(foldedAt(at), mip).mul((2 - Math.abs(x)) * (2 - Math.abs(y))));
                }
            }
            colour.divAssign(16);
            const flat = log2(float(this.texels));
            const average = [
                vec3(1, 0, 0),
                vec3(-1, 0, 0),
                vec3(0, 1, 0),
                vec3(0, -1, 0),
                vec3(0, 0, 1),
                vec3(0, 0, -1),
            ]
                .map((direction) => luminance(lookUp(direction, flat)))
                .reduce<Node<'float'>>((sum, each) => sum.add(each), float(0))
                .div(6);
            const relative = colour.div(average.max(1e-4)).toVar();
            const tamed = min(float(1), float(roomSheenConfig.brightest).div(luminance(relative).max(1e-4)));
            return vec4(relative.mul(tamed), 1);
        })();
    }
}
