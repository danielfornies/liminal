import { BufferGeometry, Matrix4, Mesh, type Scene } from 'three';
import { InstancedMesh } from 'three/webgpu';
import { drawPlume } from '../construction/elements/plumes';
import { type BatchedGeometry, type BatchSlot, MeshBatcher } from '../construction/MeshBatcher';
import { type Roofscape, roofscapeOf } from '../design/roofChimneys';
import { worldConfig } from '../design/worldConfig';
import type { AnimatedGlow, MaterialLibrary } from '../materials/MaterialLibrary';
import { materialCatalog } from '../materials/materialCatalog';
import { createHighSmokeMaterial } from '../materials/plumeMaterial';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { createStandInMaterial, type SkylineLook } from '../materials/standInMaterial';
import { lightColor, lightLevel } from '../shared/lightBehavior';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import { chunkAt, chunkKey, chunkOfKey } from '../world/chunkKeys';
import {
    belowClouds,
    chimneyTaper,
    drawChimney,
    drawPipeRank,
    drawStorey,
    fireBursts,
    instancedGeometry,
    layInstances,
    mergedGeometry,
    placeRank,
    throughOpenAir,
    type Unveiler,
} from './skylinePlant';

/** How the skyline of the works is drawn, in metres and seconds. */
const skylineConfig = {
    /** The most storeys of plant, chimneys and ranks of pipes that are ever drawn. */
    most: { storeys: 700, chimneys: 1800, ranks: 1400 },
    /** How long what stands on a roof takes to come out of the haze at the far rim. */
    appearsSeconds: 1.2,
    /** How far under a roof or a ledge the feet of the chimneys go, and how far over a roof that stands high their lips stay. */
    sunk: 0.4,
    /** How much of the haze is left before them high up. */
    hazeAloft: 0.3,
    clear: 12,
    /** Where the clouds take what climbs into them. */
    clouds: { from: 72, to: 138, ragged: 52, billow: 28, rolls: 1.1 },
    /** How much broader the billows of the smoke are than near by. */
    breadth: 6,
    /** How a plume rises off a lip: how much wider it gets, how tall it is and how far one wind over all of them pushes it. */
    smoke: { opens: 11, height: 48, lean: [24, 14] },
    fire: { opens: 2.1, height: 17, lean: [4.4, 2.5] },
} as const;

/** What stands on one roof. */
type Roof = {
    coordinates: ChunkCoordinates;
    /** The world height of the roof the plan gives it, and of the one it has. */
    planned: number;
    height: number;
    scape: Roofscape;
    plumes: BatchedGeometry[];
    presence: number;
};

/** What the skyline needs of the world: the height of a chunk's roof by the plan, if anything stands there, and of the one it was built with. */
export type SkylineWorld = {
    plannedRoof: (coordinates: ChunkCoordinates) => number | undefined;
    builtRoof: (coordinates: ChunkCoordinates) => number | undefined;
};

/** Pale, since soot would be lost against a dark sky. */
const smokeSlot = { material: 'ashSmoke' } as const satisfies BatchSlot;
const plumeSlots: readonly BatchSlot[] = [
    smokeSlot,
    ...fireBursts.map((animation) => ({ material: 'flareFire', animation }) as const),
];

/** Which of {@link plumeSlots} a plume was drawn in. */
const slotIndex = ({ material, animation }: BatchSlot): number =>
    material === smokeSlot.material ? 0 : 1 + fireBursts.findIndex((burst) => burst === animation);

/**
 * What stands on the roofs of the works (`design/roofChimneys.ts`), near and far: towers of plant, and chimneys
 * climbing from its ledges into the clouds, with the smoke and the fire they pour out. They belong to no chunk: they are drawn alike over rooms that are built and rooms that are only stood in for, so nothing
 * about them changes as one gives way to the other, and a room hidden from the eye never takes its chimneys with it. The
 * plant is one draw, the chimneys another, their smoke a third and their fires two.
 */
export class Skyline {
    /** The roofs in reach, by chunk key: undefined where nothing stands. */
    private readonly roofs = new Map<string, Roof | undefined>();
    private readonly plumes: { mesh: Mesh; slot: BatchSlot; animated?: AnimatedGlow }[];
    private readonly storeys: InstancedMesh;
    private readonly chimneys: InstancedMesh;
    private readonly ranks: InstancedMesh;
    /** Whether the roofs in reach wait for the textures the plant takes its colours from. */
    private isWaiting = false;
    private center?: ChunkCoordinates;

    constructor(
        scene: Scene,
        private readonly world: SkylineWorld,
        private readonly library: MaterialLibrary,
        shared: SharedUniforms,
        private readonly seed: number,
        /** Chunks from the player it reaches, as the stand-ins do, whose roofs these stand on. */
        private readonly radius: number,
        layer: number,
        private readonly unveiler: Unveiler,
    ) {
        const look: SkylineLook = {
            throughAir: throughOpenAir(shared, skylineConfig.hazeAloft),
            remains: belowClouds(shared, skylineConfig.clouds),
        };
        const material = createStandInMaterial(shared, look);
        const standing = (name: string, most: number): InstancedMesh => {
            const mesh = new InstancedMesh(new BufferGeometry(), material, most);
            mesh.name = name;
            mesh.count = 0;
            // They fade into the sky, so they are drawn after it, and before the smoke that drifts past them.
            mesh.renderOrder = -1;
            return mesh;
        };
        this.storeys = standing('roof plant', skylineConfig.most.storeys);
        this.chimneys = standing('chimneys', skylineConfig.most.chimneys);
        this.ranks = standing('pipe ranks', skylineConfig.most.ranks);
        this.plumes = plumeSlots.map((slot, index) => {
            const { material, animated } = slot.animation
                ? library.instantiate(slot, index)
                : {
                      material: createHighSmokeMaterial(materialCatalog.ashSmoke, shared, look, skylineConfig.breadth),
                      animated: undefined,
                  };
            const mesh = new Mesh(new BufferGeometry(), material);
            mesh.name = 'chimney plumes';
            return { mesh, slot, animated };
        });
        for (const mesh of this.meshes) {
            // It lies all round the eye, so some of it is always in view.
            mesh.frustumCulled = false;
            mesh.visible = false;
            mesh.layers.set(layer);
            scene.add(mesh);
        }
    }

    get meshes(): Mesh[] {
        return [this.storeys, this.chimneys, this.ranks, ...this.plumes.map(({ mesh }) => mesh)];
    }

    /**
     * Takes in the roofs that came within reach of `position`, nearest first, until the budget runs out, lets go of those
     * left behind, and has the fires leap at `seconds`.
     */
    update(position: Vec2, seconds: number, deltaSeconds: number, budgetMilliseconds: number): void {
        const center = chunkAt(position[0], position[1], worldConfig.chunkSize);
        const instant = !Number.isFinite(budgetMilliseconds);
        const pours = this.takeIn(center, budgetMilliseconds);
        let changed = pours || this.isWaiting;
        for (const roof of this.roofs.values()) {
            if (!roof) continue;

            const built = this.world.builtRoof(roof.coordinates);
            if (built !== undefined && Math.abs(built - roof.height) > 0.01) {
                roof.height = built;
                changed = true;
            }
            if (roof.presence >= 1) continue;

            roof.presence = instant ? 1 : Math.min(1, roof.presence + deltaSeconds / skylineConfig.appearsSeconds);
            changed = true;
        }
        const standing = changed ? [...this.roofs.values()].filter((roof) => roof !== undefined) : [];
        if (changed) this.stand(standing, instant);
        if (pours) this.pour(standing, instant);
        for (const { animated } of this.plumes)
            animated?.apply(
                lightLevel(animated.behavior, seconds, animated.seed),
                lightColor(animated.behavior, animated.color, seconds, animated.seed),
            );
    }

    /** Whether any roof with chimneys came into reach or fell out of it. */
    private takeIn(center: ChunkCoordinates, budgetMilliseconds: number): boolean {
        const { radius } = this;
        if (this.center && this.center.x === center.x && this.center.z === center.z) return false;

        let changed = false;
        const away = ({ x, z }: ChunkCoordinates): number => Math.hypot(x - center.x, z - center.z);
        for (const [key, roof] of this.roofs) {
            if (away(chunkOfKey(key)) <= radius + 1.5) continue;

            this.roofs.delete(key);
            changed ||= !!roof;
        }
        const deadline = performance.now() + budgetMilliseconds;
        for (const [dx, dz] of this.offsets) {
            const coordinates = { x: center.x + dx, z: center.z + dz };
            const key = chunkKey(coordinates);
            if (this.roofs.has(key)) continue;

            if (performance.now() > deadline) return changed;

            const roof = this.roofOver(coordinates);
            this.roofs.set(key, roof);
            changed ||= !!roof;
        }
        this.center = center;
        return changed;
    }

    /** Every chunk in reach of one, as steps from it, the nearest first. */
    private readonly offsets: readonly Vec2[] = (() => {
        const steps = Array.from({ length: this.radius * 2 + 1 }, (_, index) => index - this.radius);
        return steps
            .flatMap((dx) => steps.map((dz): Vec2 => [dx, dz]))
            .filter(([dx, dz]) => Math.hypot(dx, dz) <= this.radius + 0.5)
            .sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
    })();

    private roofOver(coordinates: ChunkCoordinates): Roof | undefined {
        const planned = this.world.plannedRoof(coordinates);
        if (planned === undefined) return undefined;

        const scape = roofscapeOf(this.seed, coordinates);
        if (!scape.chimneys.length) return undefined;

        const height = this.world.builtRoof(coordinates) ?? planned;
        const batcher = new MeshBatcher([0, 0]);
        const size = worldConfig.chunkSize;
        for (const [index, { at, radius, top, pours }] of scape.chimneys.entries()) {
            if (!pours) continue;

            const { opens, height: rises, lean } = skylineConfig[pours];
            // Every fire of a roof keeps one of the two times.
            const burst = Math.abs(coordinates.x + coordinates.z * 3 + index) % fireBursts.length;
            const mouth = radius * chimneyTaper * (pours === 'fire' ? 1.1 : 0.9);
            const stature = 0.7 + radius * 0.35;
            drawPlume(
                batcher,
                pours === 'smoke' ? smokeSlot : plumeSlots[burst + 1],
                [
                    coordinates.x * size + at[0],
                    Math.max(planned + top, height + skylineConfig.clear),
                    coordinates.z * size + at[1],
                ],
                { mouth, opens, height: rises * stature, lean: [lean[0] * stature, lean[1] * stature] },
            );
        }
        return { coordinates, planned, height, scape, plumes: batcher.entries(), presence: 0 };
    }

    /** Stands every storey and every chimney where it belongs again. */
    private stand(standing: readonly Roof[], instant: boolean): void {
        this.isWaiting = standing.length > 0 && !this.isDrawn();
        if (this.isWaiting || !this.chimneys.geometry.getAttribute('position')) return;

        const { sunk, clear } = skylineConfig;
        const chunk = worldConfig.chunkSize;
        const matrix = new Matrix4();
        const quarter = new Matrix4();
        const hasStoreys = layInstances(this.storeys, (put) => {
            for (const { coordinates, planned, height, scape, presence } of standing)
                for (const { at, size, from, to, turns } of scape.storeys) {
                    // A roof built higher than the plan had it takes the place of the storeys it reaches.
                    const [low, high] = [Math.max(planned + from, height), planned + to];
                    if (high - low < 1) continue;

                    const [wide, deep] = turns % 2 ? [size[1], size[0]] : size;
                    matrix.makeScale(wide, high - low, deep).premultiply(quarter.makeRotationY((turns * Math.PI) / 2));
                    matrix.setPosition(coordinates.x * chunk + at[0], low, coordinates.z * chunk + at[1]);
                    put(matrix, presence);
                }
        });
        this.unveiler.show(this.storeys, hasStoreys, instant);
        const hasChimneys = layInstances(this.chimneys, (put) => {
            for (const { coordinates, planned, height, scape, presence } of standing)
                for (const { at, radius, foot, top } of scape.chimneys) {
                    const low = Math.max(planned + foot, height) - sunk;
                    const lip = Math.max(planned + top, height + clear);
                    matrix.makeScale(radius, lip - low, radius);
                    matrix.setPosition(coordinates.x * chunk + at[0], low, coordinates.z * chunk + at[1]);
                    put(matrix, presence);
                }
        });
        this.unveiler.show(this.chimneys, hasChimneys, instant);
        const hasRanks = layInstances(this.ranks, (put) => {
            for (const { coordinates, planned, height, scape, presence } of standing)
                for (const rank of scape.ranks) {
                    // A roof built higher than the plan had it leaves less of them to see.
                    const foot = Math.max(planned + rank.foot, height) - sunk;
                    const tall = planned + rank.foot + rank.tall - foot;
                    if (tall < 4) continue;

                    placeRank(matrix, { ...rank, tall }, foot);
                    put(
                        matrix.premultiply(quarter.makeTranslation(coordinates.x * chunk, 0, coordinates.z * chunk)),
                        presence,
                    );
                }
        });
        this.unveiler.show(this.ranks, hasRanks, instant);
    }

    /** Whether the storey and the chimney are drawn, drawing them if their colours are ready. */
    private isDrawn(): boolean {
        const { most } = skylineConfig;
        for (const [mesh, draw, count] of [
            [this.storeys, drawStorey, most.storeys],
            [this.chimneys, drawChimney, most.chimneys],
            [this.ranks, drawPipeRank, most.ranks],
        ] as const) {
            if (mesh.geometry.getAttribute('position')) continue;

            const geometry = instancedGeometry(this.library, draw, count);
            if (!geometry) return false;

            mesh.geometry = geometry;
        }
        return true;
    }

    /** Gathers the smoke and the fires over every roof again. */
    private pour(standing: readonly Roof[], instant: boolean): void {
        for (const [index, { mesh }] of this.plumes.entries()) {
            const batches = standing.flatMap(({ plumes }) => plumes.filter(({ slot }) => slotIndex(slot) === index));
            if (batches.length) {
                mesh.geometry.dispose();
                mesh.geometry = mergedGeometry(batches);
            }
            this.unveiler.show(mesh, batches.length > 0, instant);
        }
    }
}
