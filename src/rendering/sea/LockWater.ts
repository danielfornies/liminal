import {
    CatmullRomCurve3,
    DataTexture,
    DataUtils,
    Group,
    HalfFloatType,
    LinearFilter,
    Mesh,
    PlaneGeometry,
    RGBAFormat,
    type Scene,
    TubeGeometry,
    Vector3,
} from 'three';
import { seaLockConfig } from '../../design/seaLock';
import type { LockSignSettings } from '../../materials/lockSignsMaterial';
import { createLockJetMaterial, createLockWaterMaterial, type JetSettings } from '../../materials/lockWaterMaterial';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { lerp } from '../../shared/math';
import type { LockPlace } from '../../types/chunk';
import type { Vec2 } from '../../types/geometry';
import { type BasinFlow, type LockBasin, landsAt } from '../../world/LockBasin';

/** How soon the pipes run full and run dry, a second, and how often a jet throws up a splash, in seconds. */
const jets = { comes: 1.6, splashes: 0.17 } as const;

/** Metres from the wall that the mouths of the pipes open, and how far under where they come through it. */
const mouth = { out: 0.36, down: 0.06 } as const;

/** The way a jet falls from its pipe to the floor. */
const jetGeometry = ([x, y, z]: readonly [number, number, number]): TubeGeometry => {
    const from = x - Math.sign(x) * mouth.out;
    const lands = landsAt(x);
    const points = Array.from({ length: 9 }, (_, step) => {
        const share = step / 8;
        return new Vector3(lerp(from, lands, share ** 0.55), (y - mouth.down) * (1 - share), z);
    });
    return new TubeGeometry(new CatmullRomCurve3(points), 28, 0.075, 12);
};

/** What the water in a lock is doing, for it to be drawn. */
export type LockWaterNow = { place: LockPlace; basin: LockBasin; flow: BasinFlow };

/** The water in the chamber of a lock at the bottom of the sea, drawn as its simulation has it, and what its pipes pour in. */
export class LockWater {
    private readonly group = new Group();
    private readonly data: Uint16Array;
    private readonly texture: DataTexture;
    private readonly falls: Mesh[];
    private readonly surface: Mesh;
    private readonly jet: JetSettings;
    private untilSplash = 0;
    private nextFall = 0;

    /** `splash` is told of each splash a jet throws up: where, in the world, and how high the water stands there. */
    constructor(
        scene: Scene,
        shared: SharedUniforms,
        basin: Pick<LockBasin, 'columns' | 'rows'>,
        layer: number,
        signs: LockSignSettings,
        private readonly splash: (at: Vec2, level: number) => void,
    ) {
        const { columns, rows } = basin;
        const [wide, deep] = seaLockConfig.half;
        this.data = new Uint16Array(columns * rows * 4);
        this.texture = new DataTexture(this.data, columns, rows, RGBAFormat, HalfFloatType);
        this.texture.minFilter = LinearFilter;
        this.texture.magFilter = LinearFilter;
        this.texture.needsUpdate = true;
        const plane = new PlaneGeometry(wide * 2, deep * 2, columns, rows).rotateX(-Math.PI / 2);
        this.surface = new Mesh(plane, createLockWaterMaterial(shared, this.texture, signs));
        const { material, settings } = createLockJetMaterial(shared);
        this.jet = settings;
        this.falls = seaLockConfig.inlets.map((inlet) => new Mesh(jetGeometry(inlet), material));
        this.group.name = 'lockWater';
        this.group.visible = false;
        for (const mesh of this.meshes) {
            mesh.frustumCulled = false;
            mesh.layers.set(layer);
            this.group.add(mesh);
        }
        this.surface.renderOrder = -9;
        scene.add(this.group);
    }

    /** Everything of it there is to compile a shader for. */
    get meshes(): Mesh[] {
        return [this.surface, ...this.falls];
    }

    hide(): void {
        this.group.visible = false;
        this.jet.flows.value = 0;
    }

    update(deltaSeconds: number, { place, basin, flow }: LockWaterNow): void {
        const { middle, turns } = place;
        this.group.visible = true;
        this.group.position.set(...middle);
        this.group.rotation.y = (turns * Math.PI) / 2;
        const { depth, alongX, alongZ, foam } = basin;
        for (let cell = 0; cell < depth.length; cell++) {
            this.data[cell * 4] = DataUtils.toHalfFloat(depth[cell]);
            this.data[cell * 4 + 1] = DataUtils.toHalfFloat(alongX[cell]);
            this.data[cell * 4 + 2] = DataUtils.toHalfFloat(alongZ[cell]);
            this.data[cell * 4 + 3] = DataUtils.toHalfFloat(foam[cell]);
        }
        this.texture.needsUpdate = true;
        const { flows, level } = this.jet;
        const wanted = flow === 'filling' ? 1 : 0;
        const step = jets.comes * deltaSeconds;
        flows.value += Math.min(step, Math.max(-step, wanted - flows.value));
        level.value = basin.level;
        for (const fall of this.falls) fall.visible = flows.value > 0;
        this.throwUp(deltaSeconds, basin, wanted > 0);
    }

    /** Splashes where the jets come down, one after the other. */
    private throwUp(deltaSeconds: number, basin: LockBasin, isPouring: boolean): void {
        this.untilSplash -= deltaSeconds;
        const { inlets } = seaLockConfig;
        const [x, y, z] = inlets[this.nextFall % inlets.length];
        if (!isPouring || this.untilSplash > 0 || basin.level > y - 0.3) return;

        this.untilSplash = jets.splashes;
        this.nextFall++;
        const at = new Vector3(landsAt(x), basin.level, z).applyMatrix4(this.group.matrixWorld);
        this.splash([at.x, at.z], at.y);
    }
}
