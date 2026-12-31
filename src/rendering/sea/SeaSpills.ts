import {
    DynamicDrawUsage,
    InstancedBufferAttribute,
    InstancedBufferGeometry,
    Mesh,
    PlaneGeometry,
    type Scene,
} from 'three';
import { createSeaSpillMaterial, spillAttributes } from '../../materials/seaSpillMaterial';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { distanceBetween } from '../../shared/geometry';
import { clamp, smoothstep } from '../../shared/math';
import { anyBetween } from '../../shared/random';
import type { SeaSill } from '../../types/chunk';
import type { Vec2 } from '../../types/geometry';

/**
 * - `most` spills are drawn at once, the nearest, none further off than `sight` metres.
 * - `full` is the drop over which one runs as hard as it does, in metres.
 * - `throws` is within how many metres one throws up drops and stirs the water it falls into, and how often, in seconds.
 */
const spillConfig = { most: 16, sight: 44, full: 0.14, throws: { within: 6.5, every: 0.12, drops: 0.42 } } as const;

/** What the sea falling out of a doorway does to the water it lands in: a dip there, or drops flying off it. */
export type SpillSplash = { at: Vec2; level: number; strength: number; hasDrops: boolean };

/** The sea falling out of rooms by their doorways into lower ones, as far as each door stands open. */
export class SeaSpills {
    readonly mesh: Mesh;
    private readonly geometry = new InstancedBufferGeometry();
    private readonly ends = new InstancedBufferAttribute(new Float32Array(spillConfig.most * 4), 4);
    private readonly ways = new InstancedBufferAttribute(new Float32Array(spillConfig.most * 2), 2);
    private readonly heights = new InstancedBufferAttribute(new Float32Array(spillConfig.most * 4), 4);
    private sinceSplash = 0;
    private sinceDrops = 0;
    /** How loud the spills are where the player is, from 0 to 1, and where the loudest is. */
    heard: { level: number; at?: Vec2 } = { level: 0 };

    constructor(
        scene: Scene,
        shared: SharedUniforms,
        layer: number,
        /** How far open the opening at a point of the floor plane stands, from 0 to 1. */
        private readonly opennessAt: (at: Vec2) => number,
        private readonly splash: (splash: SpillSplash) => void,
    ) {
        const sheet = new PlaneGeometry(1, 1, 10, 28).translate(0.5, 0.5, 0);
        this.geometry.index = sheet.index;
        this.geometry.setAttribute('position', sheet.getAttribute('position'));
        for (const [name, values] of [
            [spillAttributes.ends, this.ends],
            [spillAttributes.way, this.ways],
            [spillAttributes.heights, this.heights],
        ] as const)
            this.geometry.setAttribute(name, values.setUsage(DynamicDrawUsage));
        this.geometry.instanceCount = 0;
        this.mesh = new Mesh(this.geometry, createSeaSpillMaterial(shared));
        this.mesh.frustumCulled = false;
        this.mesh.visible = false;
        this.mesh.layers.set(layer);
        // Over the water it falls into.
        this.mesh.renderOrder = 1;
        scene.add(this.mesh);
    }

    /** Follows the spills round the player at `here`: `sills` are those of the rooms about, whose sea has sunk by `sunk` metres. */
    update(deltaSeconds: number, here: Vec2, sills: readonly SeaSill[], sunk: number): void {
        const near = sills
            .map((sill) => {
                const [[ax, az], [bx, bz]] = sill.ends;
                const middle: Vec2 = [(ax + bx) / 2, (az + bz) / 2];
                return { sill, middle, away: distanceBetween(here, middle) };
            })
            .filter(({ away }) => away < spillConfig.sight)
            .sort((a, b) => a.away - b.away)
            .slice(0, spillConfig.most);
        this.heard = { level: 0 };
        this.sinceSplash += deltaSeconds;
        this.sinceDrops += deltaSeconds;
        const { throws, full } = spillConfig;
        let count = 0;
        for (const { sill, middle, away } of near) {
            const { ends, way, level, beyond, floor, ontoSea } = sill;
            const crest = level - sunk;
            const foot = ontoSea ? Math.max(floor, beyond - sunk) : beyond;
            const drop = crest - foot;
            const strength = this.opennessAt(middle) * smoothstep(0, full, drop);
            if (strength < 0.02) continue;

            this.ends.setXYZW(count, ends[0][0], ends[0][1], ends[1][0], ends[1][1]);
            this.ways.setXY(count, way[0], way[1]);
            this.heights.setXYZW(count, crest, foot, strength, ontoSea ? 1 : 0);
            count++;
            const loud = strength * clamp(1 - away / 14, 0, 1) ** 2;
            if (loud > this.heard.level) this.heard = { level: loud, at: middle };
            if (count === 1 && away < throws.within && this.sinceSplash > throws.every)
                this.throwUp(sill, foot, strength, drop);
        }
        this.geometry.instanceCount = count;
        this.mesh.visible = count > 0;
        if (count) for (const values of [this.ends, this.ways, this.heights]) values.needsUpdate = true;
    }

    /** Has the water fallen into dip somewhere along the foot of a spill, and now and then throw up drops. */
    private throwUp({ ends: [from, to], way, ontoSea }: SeaSill, level: number, strength: number, drop: number): void {
        this.sinceSplash = 0;
        const share = anyBetween(0.08, 0.92);
        const out = 0.07 + 0.46 * Math.sqrt(drop) + anyBetween(-0.05, 0.12);
        const at: Vec2 = [
            from[0] + (to[0] - from[0]) * share + way[0] * out,
            from[1] + (to[1] - from[1]) * share + way[1] * out,
        ];
        const hasDrops = this.sinceDrops > spillConfig.throws.drops;
        if (hasDrops) this.sinceDrops = 0;
        if (ontoSea || hasDrops) this.splash({ at, level, strength, hasDrops });
    }
}
