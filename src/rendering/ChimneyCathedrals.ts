import { BufferGeometry, Matrix4, Mesh, type Scene, Vector3 } from 'three';
import { cameraPosition, dot, float, length, max, smoothstep as smoothstepNode, uniform, vec2 } from 'three/tsl';
import { drawPlume } from '../construction/elements/plumes';
import { type BatchSlot, MeshBatcher } from '../construction/MeshBatcher';
import { type Cathedral, chimneyCathedrals } from '../design/chimneyCathedrals';
import { worldConfig } from '../design/worldConfig';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import { materialCatalog } from '../materials/materialCatalog';
import { createFireMaterial, createHighSmokeMaterial } from '../materials/plumeMaterial';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { createStandInMaterial, type SkylineLook } from '../materials/standInMaterial';
import { groundDistance } from '../shared/geometry';
import { lightLevel } from '../shared/lightBehavior';
import { clamp, smoothstep } from '../shared/math';
import type { Vec2, Vec3 } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import { chunkAt, chunkKey } from '../world/chunkKeys';
import { farPlane } from './farPlane';
import { PlantInstances } from './PlantInstances';
import {
    belowClouds,
    chimneyTaper,
    drawBayAfar,
    drawChimneyAfar,
    drawFlyingPipe,
    drawFurnaceWindow,
    drawnFarOff,
    drawPipeRankAfar,
    fireBursts,
    instancedGeometry,
    mergedGeometry,
    placeRank,
    throughOpenAir,
    type Unveiler,
} from './skylinePlant';

/** How the cathedrals of chimneys past the works are drawn, in metres and seconds. */
const cathedralsConfig = {
    /** The most of each of their parts that is ever drawn. */
    most: { bays: 960, chimneys: 3000, ranks: 800, pipes: 640, windows: 60 },
    /** How thick a flying pipe is, and how deep a window. */
    thick: { pipe: 2.4, window: 4 },
    /** How near and how far any of them comes, summits and all. */
    stands: [115, 900],
    /** How deep they are drawn: past every stand-in and short of the far plane. */
    drawnWithin: [farPlane * 0.88, farPlane * 0.98],
    /** None stands in the sea, once it is in view: they go as they lie nearer the way out to it, by the cosine of the angle between. */
    givesWay: [-0.3, 0],
    /** By the same measure, from where a piece as wide as the widest is gone from side to side, and is not drawn at all. */
    leftOutFrom: 0.15,
    /** How much nearer they seem in the haze than they are, and how much of it is left high up: paler than any plant before them. */
    haze: { nearer: 0.3, left: 0.55 },
    /**
     * Where the clouds take them, and how high that lies goes by how far off they are: these are metres over the land for
     * what stands `cloudsAt` metres away.
     */
    clouds: { from: 118, to: 262, ragged: 110, billow: 75, rolls: 3 },
    cloudsAt: 270,
    /** How far their feet lie under the land where the eye is. */
    sunk: 30,
    /** How many chunks round about say whether this is the works, and the shares of them from which they come, and stand in full. */
    works: { within: 2, share: [0.25, 0.6] },
    /** How long they take to come out of the sky, or go, as the works begin and end. */
    comesSeconds: 5,
    breadth: { smoke: 16, fire: 5 },
    smoke: { opens: 17, height: 105, lean: [84, 48] },
    fire: { opens: 1.9, height: 27, lean: [6, 4] },
} as const;

type Plume = 'smoke' | 'fire';

/**
 * The cathedrals of chimneys that stand past the works on every side (`design/chimneyCathedrals.ts`). They belong to the sky:
 * they stay as far off however long the walk, and come and go with the works. Each kind of part is one draw for all of them.
 */
export class ChimneyCathedrals {
    private readonly parts: Record<PartKind, PlantInstances>;
    private readonly plumes: Record<Plume, Mesh>;
    /** How far they have come out of the sky, from 0 to 1. */
    private readonly presence = uniform(0);
    private readonly flare: (level: number) => void;
    /** How much of the works lies round the chunk the eye is in. */
    private around = { key: '', works: 0 };
    /** What is left to do before they stand, a step to a frame. */
    private readonly steps: (() => boolean)[];

    constructor(
        scene: Scene,
        /** Whether a chunk is part of the works, indoors or out. */
        private readonly isWorks: (coordinates: ChunkCoordinates) => boolean,
        private readonly library: MaterialLibrary,
        private readonly shared: SharedUniforms,
        private readonly seed: number,
        layer: number,
        private readonly unveiler: Unveiler,
    ) {
        const { most, stands, drawnWithin, givesWay, haze, clouds, cloudsAt, breadth } = cathedralsConfig;
        const below = belowClouds(shared, clouds);
        const look: SkylineLook = {
            throughAir: throughOpenAir(shared, haze.left, haze.nearer),
            remains: (position) => {
                const ray = position.sub(cameraPosition).toVar();
                const away = max(length(ray.xz), 1).toVar();
                const { x, y } = shared.u_greatWave;
                const seaward = smoothstepNode(...givesWay, dot(ray.xz.div(away), vec2(x, y)));
                return below(cameraPosition.add(ray.mul(float(cloudsAt).div(away))))
                    .mul(this.presence)
                    .mul(seaward.mul(shared.u_sea.y).oneMinus());
            },
            corners: drawnFarOff(stands, drawnWithin),
        };
        const plant = createStandInMaterial(shared, look);
        const standing = (kind: PartKind) => new PlantInstances(plant, most[kind]);
        this.parts = {
            bays: standing('bays'),
            chimneys: standing('chimneys'),
            ranks: standing('ranks'),
            pipes: standing('pipes'),
            windows: standing('windows'),
        };
        const fire = createFireMaterial(materialCatalog.flareFire, shared, 'still', { ...look, breadth: breadth.fire });
        this.flare = (level) => fire.apply(level, glowOfFire);
        this.plumes = {
            smoke: new Mesh(
                new BufferGeometry(),
                createHighSmokeMaterial(materialCatalog.sootSmoke, shared, look, breadth.smoke),
            ),
            fire: new Mesh(new BufferGeometry(), fire.material),
        };
        this.steps = this.stepsToStand();
        for (const [index, mesh] of this.meshes.entries()) {
            mesh.name = 'chimney cathedrals';
            mesh.frustumCulled = false;
            mesh.visible = false;
            mesh.layers.set(layer);
            // They lie over the sky, and under whatever else is seen through, the plant on the roofs first of all.
            mesh.renderOrder = -10 + index;
            scene.add(mesh);
        }
    }

    get meshes(): Mesh[] {
        return [...partKinds.map((kind) => this.parts[kind]), this.plumes.smoke, this.plumes.fire];
    }

    /** Keeps them round `position`, on `land`, as far out of the sky as the works lie round about. */
    update(position: Vec2, land: number, seconds: number, deltaSeconds: number, instant: boolean): void {
        const works = this.worksRound(position);
        const step = instant ? 1 : deltaSeconds / cathedralsConfig.comesSeconds;
        this.presence.value += clamp(works - this.presence.value, -step, step);
        const shows = this.presence.value > 0.002;
        const isLaid = shows && this.lay(instant);
        const isSeaInView = this.shared.u_sea.value.y > 0.999;
        for (const kind of partKinds) this.parts[kind].leaveOut(isSeaInView ? this.isInTheSea : undefined);
        for (const mesh of this.meshes) {
            mesh.position.set(position[0], land, position[1]);
            this.unveiler.show(mesh, isLaid, instant);
        }
        this.flare(lightLevel(fireBursts[0], seconds, 0));
    }

    private readonly isInTheSea = (x: number, z: number): boolean => {
        const way = this.shared.u_greatWave.value;
        return x * way.x + z * way.y > cathedralsConfig.leftOutFrom * Math.hypot(x, z);
    };

    /** How much of what lies round a point is the works, from 0 to 1: most of it is enough for all of the sky. */
    private worksRound([x, z]: Vec2): number {
        const here = chunkAt(x, z, worldConfig.chunkSize);
        const key = chunkKey(here);
        if (this.around.key !== key) {
            const { within, share } = cathedralsConfig.works;
            const steps = Array.from({ length: within * 2 + 1 }, (_, index) => index - within);
            const chunks = steps.flatMap((dx) => steps.map((dz) => ({ x: here.x + dx, z: here.z + dz })));
            const part = chunks.filter(this.isWorks).length / chunks.length;
            this.around = { key, works: smoothstep(share[0], share[1], part) };
        }
        return this.around.works;
    }

    /** Lays them out, a step at a time unless they are wanted at once. Says whether they stand. */
    private lay(instant: boolean): boolean {
        while (this.steps.length && this.steps[0]()) {
            this.steps.shift();
            if (!instant) break;
        }
        return !this.steps.length;
    }

    /** Each step says whether it is done: the first ones wait for the colours the parts are drawn in. */
    private stepsToStand(): (() => boolean)[] {
        return [
            ...partKinds.map((kind) => (): boolean => {
                const geometry = instancedGeometry(this.library, partDrawings[kind], cathedralsConfig.most[kind]);
                if (geometry) this.parts[kind].geometry = geometry;
                return !!geometry;
            }),
            ...partKinds.map((kind) => (): boolean => {
                this.layPart(kind);
                return true;
            }),
            (): boolean => {
                this.layPlumes();
                return true;
            },
        ];
    }

    /** Lays every part of a kind, the nearest first so that it hides what is behind it. */
    private layPart(kind: PartKind): void {
        const laid = chimneyCathedrals(this.seed).flatMap(({ middle, turned, cathedral }) => {
            const ground = groundOf(middle, turned);
            return partMatrices[kind](cathedral).map((matrix) => matrix.premultiply(ground));
        });
        const away = ({ elements }: Matrix4): number => Math.hypot(elements[12], elements[14]);
        laid.sort((one, other) => away(one) - away(other));
        this.parts[kind].lay((put) => {
            for (const matrix of laid) put(matrix, 1);
        });
    }

    private layPlumes(): void {
        const batchers: Record<Plume, MeshBatcher> = { smoke: new MeshBatcher([0, 0]), fire: new MeshBatcher([0, 0]) };
        for (const { middle, turned, cathedral } of chimneyCathedrals(this.seed)) {
            const ground = groundOf(middle, turned);
            for (const { at, radius, top, pours } of cathedral.chimneys)
                if (pours) {
                    const lip = new Vector3(at[0], top, at[1]).applyMatrix4(ground);
                    pourFrom(batchers[pours], pours, lip.toArray(), radius * chimneyTaper);
                }
        }
        for (const kind of ['smoke', 'fire'] as const) {
            const batches = batchers[kind].entries();
            if (batches.length) this.plumes[kind].geometry = mergedGeometry(batches);
        }
    }
}

const partKinds = ['bays', 'chimneys', 'ranks', 'pipes', 'windows'] as const;
type PartKind = (typeof partKinds)[number];

const partDrawings = {
    bays: drawBayAfar,
    chimneys: drawChimneyAfar,
    ranks: drawPipeRankAfar,
    pipes: drawFlyingPipe,
    windows: drawFurnaceWindow,
} as const satisfies Record<PartKind, (mesh: MeshBatcher) => void>;

/** Where one stands, from the eye. */
const groundOf = (middle: Vec2, turned: number): Matrix4 =>
    new Matrix4().makeRotationY(turned).setPosition(middle[0], -cathedralsConfig.sunk, middle[1]);

/** Where each part of one goes, in its own frame, and how far it is stretched. */
const partMatrices = {
    bays: ({ storeys }) =>
        storeys.map(({ at, size, from, to }) =>
            new Matrix4().makeScale(size[0], to - from, size[1]).setPosition(at[0], from, at[1]),
        ),
    chimneys: ({ chimneys }) =>
        chimneys.map(({ at, radius, foot, top }) =>
            new Matrix4().makeScale(radius, top - foot, radius).setPosition(at[0], foot, at[1]),
        ),
    ranks: ({ ranks }) => ranks.map((rank) => placeRank(new Matrix4(), rank, rank.foot)),
    pipes: ({ pipes }) =>
        pipes.map(({ from, to }) => {
            const run = groundDistance(from, to);
            return new Matrix4()
                .makeRotationY(Math.atan2(to[0] - from[0], to[2] - from[2]))
                .multiply(new Matrix4().makeScale(cathedralsConfig.thick.pipe, to[1] - from[1], run))
                .setPosition(...from);
        }),
    windows: ({ windows }) =>
        windows.map(({ at, size, facing }) =>
            new Matrix4()
                .makeRotationY(facing - Math.PI / 2)
                .multiply(new Matrix4().makeScale(cathedralsConfig.thick.window, size[1], size[0]))
                .setPosition(...at),
        ),
} as const satisfies Record<PartKind, (cathedral: Cathedral) => Matrix4[]>;

const glowOfFire = 0xff7a1c;
const slots = { smoke: { material: 'sootSmoke' }, fire: { material: 'flareFire' } } as const satisfies Record<
    Plume,
    BatchSlot
>;

const pourFrom = (mesh: MeshBatcher, kind: Plume, lip: Vec3, mouth: number): void => {
    const { opens, height, lean } = cathedralsConfig[kind];
    drawPlume(mesh, slots[kind], lip, { mouth, opens, height, lean: [...lean] });
};
