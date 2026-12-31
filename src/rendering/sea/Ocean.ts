import { BufferAttribute, BufferGeometry, type Camera, Mesh, type Scene, Vector3 } from 'three';
import { abyssUnwatched } from '../../design/abyss';
import { bedDepth, seaProfiles } from '../../design/coastLand';
import { waveEbb, waveOmen } from '../../design/greatWave';
import { beamsUnder, type SeaWater, stirredBy, waterBetween, waterOff } from '../../design/seaWaters';
import { murkIn, seenWithin, surge } from '../../materials/nodes/sea';
import { createOceanMaterial } from '../../materials/oceanMaterial';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { dampFactor, smoothstep } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { HeldWater } from '../../world/LockPassage';
import { AbyssGlow } from './AbyssGlow';
import { Breaker } from './Breaker';
import { DeepShapes } from './DeepShapes';
import { Deluge } from './Deluge';
import { Jellies } from './Jellies';
import { Lures } from './Lures';
import { MarineSnow } from './MarineSnow';
import { SeaChart, type SeaWorld } from './SeaChart';
import { SurfSpray } from './SurfSpray';
import { SeaPattern } from './seaPattern';
import { seaHeight } from './swell';
import { Tide } from './Tide';
import { Tsunami } from './Tsunami';

/** The rings the sea's mesh is made of, from under the eye to past any horizon, in metres, and how many points in each. */
const meshConfig = { nearest: 0.4, farthest: 6000, growth: 1.062, around: 168 } as const;

/** How the sea comes into view, in seconds, once a bay of it is charted. */
const comesInSeconds = 2.5;

/** How much of its own colour the light in the water keeps to an eye over it: the silt that scatters it is grey. */
const siltGrey = 0.6;

/** How fast, a second, the water changes about someone who walks from one shore's into the next. */
const waterTurns = 0.5;

/** How fast, a second, an eye gone under finds the light the weather lets down there. */
const goesUnder = 3;

/** The least light there is in the water, however dark the place ashore: enough to make out the bed one walks on. */
const dimmest = 0.04;

/** How far under the sea's level the eye must be, in metres, for no wave to bring it up again. */
const wellUnder = 0.6;

/** How far the surge under the swell carries the eye, in metres, and leans it, in radians, at the surface. */
const rocking = { carries: 0.07, leans: 0.011 } as const;

/** From how far inland of the waterline the great wave begins to be felt, and from where all of it is, in metres. */
const waveFelt = { from: 135, all: 25 } as const;

/** How much of the wave must be felt for whoever feels it to be within its reach: from some 45 metres inland on, a run from the water. */
const exposedFrom = 0.9;

/** How far off anything is drawn from within a lock that is shut, in metres: no further than its own ends. */
const lockSight = 6;

/** What the chart says of a point, as the tide has it, and how far `atRest` it lies from the waterline: see `SeaPoint`. */
type SeaHere = NonNullable<ReturnType<SeaChart['at']>> & { atRest: number };

/** What the sea takes from the air where the eye is. */
export type SeaAir = {
    /** The colour of its water, linear; none where no sea is near enough to have one. */
    color?: Vec3;
    /** The daylight that falls on it, linear. */
    daylight: Vec3;
    /**
     * What the weather lets down into it: the `daylight`, a `flash` of lightning over it, both linear, and how much of that
     * daylight is the sun's own, or the moon's, from 0 to 1.
     */
    beneath: { daylight: Vec3; flash: Vec3; sunlit: number };
    /** How hard the wind blows, 1 as usual. */
    wind: number;
};

/** Rings of points about the eye, close together near it and ever further apart, joined into a disc. */
const discGeometry = (): BufferGeometry => {
    const { nearest, farthest, growth, around } = meshConfig;
    const rings = Math.ceil(Math.log(farthest / nearest) / Math.log(growth));
    const positions = new Float32Array((rings * around + 1) * 3);
    const indices: number[] = [];
    for (let ring = 0; ring < rings; ring++) {
        const radius = nearest * growth ** ring;
        for (let step = 0; step < around; step++) {
            // Every other ring is turned by half a step, so its triangles are even.
            const angle = ((step + (ring % 2) / 2) / around) * Math.PI * 2;
            const index = 1 + ring * around + step;
            positions[index * 3] = Math.cos(angle) * radius;
            positions[index * 3 + 2] = Math.sin(angle) * radius;
            const next = 1 + ring * around + ((step + 1) % around);
            if (ring === 0) {
                indices.push(0, next, index);
                continue;
            }
            const [inner, innerNext] = [index - around, next - around];
            if (ring % 2) indices.push(inner, innerNext, index, innerNext, next, index);
            else indices.push(inner, next, index, inner, innerNext, next);
        }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    return geometry;
};

/**
 * The sea, wherever a bay of it lies near: one surface that follows the eye out to the horizon, rolling, breaking on
 * the beach and closing overhead of whoever walks down into it. It knows the shore from a chart of it (`SeaChart`), and
 * everything else in the world knows the sea from the shared uniforms it keeps (`u_sea*`).
 */
export class Ocean {
    readonly mesh: Mesh;
    private readonly chart: SeaChart;
    readonly shapes: DeepShapes;
    readonly tsunami: Tsunami;
    /** What falls off its crest on whoever it comes down on. */
    readonly deluge: Deluge;
    /** The white water that runs in before it. */
    readonly breaker: Breaker;
    /** How much of the sea it drew out has come back, from 0 to 1, how high the feet of whoever is there are, and how deep it gets round them. */
    surge = { come: 0, feet: 0, deep: 0 };
    /** Drawn out the further the nearer the great wave has come. */
    readonly tide: Tide;
    /** How much of the great wave is felt where the eye is, from 0 inland and under the sea to 1 on the shore. */
    private felt = 0;
    /** How far off the surf breaks from where the eye is, in metres; none where no sea is near. */
    surfOff?: number;
    private readonly snow: MarineSnow;
    private readonly jellies: Jellies;
    private readonly spray: SurfSpray;
    private readonly lures: Lures;
    private readonly glow: AbyssGlow;
    /** What goes on at the lip of the abyss (`world/Abyss.ts`), to be drawn. */
    abyss = abyssUnwatched();
    /** How far out from the waterline the eye is, while it is under the sea. */
    private under?: number;
    private readonly pattern = new SeaPattern();
    /** Set where dark water stands in the rooms about, which is drawn with the sea's pattern too. */
    isPatternWanted = false;
    private patterned = false;
    /** The lock the player is in, if any, whose water parts from the sea once its door is shut. */
    lock?: HeldWater;
    private readonly eye = new Vector3();
    /** What the water is like where the eye is: its shore's own, or the deep's. */
    private water?: SeaWater;
    /** How far the eye has gone over to the light under the water, from 0 to 1. */
    private submerged = 0;
    /** How much murk hangs in the water where the eye is (`murkIn`). */
    private murk = 1;
    /** How many times as murky all of it is with what the great wave tore up. */
    clouded = 1;
    private readonly light = new Vector3();
    private readonly lightBeneath = new Vector3();
    private readonly flash = new Vector3();
    private readonly wanted = new Vector3();
    private readonly lit = new Vector3();

    /**
     * `layer` keeps the sea out of passes that take it for a solid surface, such as the floor's mirror, and `particles` is the
     * share of its spray that is drawn.
     */
    constructor(
        scene: Scene,
        private readonly shared: SharedUniforms,
        private readonly world: SeaWorld,
        layer: number,
        particles: number,
    ) {
        this.chart = new SeaChart(shared, world);
        this.tsunami = new Tsunami(scene, shared, layer, world.outToSea, world.waveNear);
        this.deluge = new Deluge(scene, shared, layer);
        this.breaker = new Breaker(scene, shared, layer, world.outToSea);
        this.tide = new Tide(shared);
        shared.u_seaTide.value.z = this.lip;
        this.snow = new MarineSnow(shared, layer);
        this.jellies = new Jellies(shared, layer);
        this.spray = new SurfSpray(shared, layer, particles);
        this.lures = new Lures(shared, layer);
        this.glow = new AbyssGlow(shared, layer);
        this.shapes = new DeepShapes(scene, shared, layer, this.glow);
        scene.add(this.snow.mesh, this.jellies.mesh, this.spray.mesh, this.lures.mesh, this.glow.mesh);
        this.mesh = new Mesh(discGeometry(), createOceanMaterial(shared));
        this.mesh.frustumCulled = false;
        this.mesh.visible = false;
        this.mesh.layers.set(layer);
        // Before anything else that lets light through, so rain and spray fall over it.
        this.mesh.renderOrder = -10;
        scene.add(this.mesh);
    }

    /** Everything of the sea there is to compile a shader for. */
    get meshes(): Mesh[] {
        return [
            this.mesh,
            this.snow.mesh,
            this.jellies.mesh,
            this.spray.mesh,
            this.lures.mesh,
            this.glow.mesh,
            ...this.tsunami.meshes,
            ...this.deluge.meshes,
            ...this.breaker.meshes,
            ...this.shapes.meshes,
        ];
    }

    /** How near the great wave is heard to be from where the eye is, from 0 where there is none to 1. */
    get dread(): number {
        const { hasRisen, near, moves } = this.tsunami;
        return hasRisen ? near * this.felt * moves : 0;
    }

    /** How far the shore the eye is on tells that the great wave is over it, from 0 to 1. */
    get omen(): number {
        return waveOmen(this.tsunami.near) * this.felt;
    }

    /** Whether the eye is on a shore or out in its sea, with nothing between it and whatever comes in from there. */
    get isExposed(): boolean {
        return this.lock?.level === undefined && (this.felt > exposedFrom || this.under !== undefined);
    }

    /** Whether the eye is under the sea. */
    get isOverhead(): boolean {
        return this.shared.u_sea.value.z > 0;
    }

    /** How far out from the waterline the eye is, in metres; none out of the sea or shut in a lock. */
    get out(): number | undefined {
        return this.under;
    }

    /** The way out to sea from where the eye is, a unit vector along `x` and `z`. */
    get outward(): Vec2 {
        const { x, y } = this.shared.u_seaOutward.value;
        const length = Math.hypot(x, y) || 1;
        return [x / length, y / length];
    }

    /** How far out the lip of its abyss lies. */
    get lip(): number {
        return seaProfiles[this.world.profile].lip;
    }

    /** How many metres under it at rest the brink of its abyss lies. */
    get brink(): number {
        return bedDepth(this.lip, this.world.profile);
    }

    /** How far off the eye can make anything out, in metres: without end, unless it is well under the sea. */
    get sight(): number {
        if (this.lock?.shut === 1) return lockSight;

        const isUnder = this.isOverhead && this.shared.u_sea.value.x - this.eye.y > wellUnder;
        return isUnder ? seenWithin(this.murk) : Number.POSITIVE_INFINITY;
    }

    /** Metres the water the player is in lies under the sea's level at rest: the tide's, or as a lock has drained. */
    get low(): number {
        const { chart, lock, tide } = this;
        return lock?.level !== undefined && chart.level !== undefined ? chart.level - lock.level : tide.low;
    }

    /** The world height of the sea at rest, while it is in view. */
    get level(): number | undefined {
        return this.chart.level !== undefined && this.shared.u_sea.value.y > 0 ? this.shared.u_sea.value.x : undefined;
    }

    /** Rocks an eye under the sea as the swell goes over it: it is carried in and out with the rest, and leans. */
    rock(camera: Camera, seconds: number): void {
        const { u_sea, u_seaOutward } = this.shared;
        if (u_sea.value.z === 0) return;

        const { x, y } = u_seaOutward.value;
        const deep = Math.max(0, u_sea.value.x - camera.position.y);
        const along = (camera.position.x * x + camera.position.z * y) * surge.perMeter;
        const swing =
            Math.sin(seconds * surge.rate + along) + Math.sin(seconds * surge.rate * 0.61 + along * 1.7) * 0.5;
        const pull = swing * u_sea.value.w * Math.exp(-deep * surge.fades);
        camera.position.x += x * pull * rocking.carries;
        camera.position.z += y * pull * rocking.carries;
        camera.rotation.z += pull * rocking.leans * (x * Math.cos(camera.rotation.y) - y * Math.sin(camera.rotation.y));
    }

    /** The plan changed under the player: chart the shore again. */
    invalidate(): void {
        this.chart.invalidate();
    }

    /** Moves the sea on, about the eye; `whole` charts all of it at once, for a world still loading. */
    update(deltaSeconds: number, seconds: number, camera: Camera, air: SeaAir, whole = false): void {
        this.eye.setFromMatrixPosition(camera.matrixWorld);
        const { x, y, z } = this.eye;
        this.chart.update([x, z], whole);
        if (this.isPatternWanted || this.world.levelAt([x, z]) !== undefined) this.finishPattern(whole);
        this.shared.u_seaOutward.value.w = this.lock?.shut ?? 0;
        this.felt = 0;
        this.under = undefined;
        this.surfOff = undefined;
        this.tide.update(
            deltaSeconds,
            this.chart.level === undefined ? undefined : waveEbb(this.tsunami.near),
            this.surgeTo(this.chart.level),
        );
        const sea = this.shared.u_sea.value;
        if (this.chart.level === undefined) {
            sea.y = Math.max(0, sea.y - deltaSeconds / comesInSeconds);
            sea.z = 0;
            this.mesh.visible = sea.y > 0;
            this.shapes.hide();
            this.tsunami.hide();
            this.lures.hide();
            this.glow.hide();
            this.spray.hide();
            this.snow.mesh.visible = false;
            this.jellies.hide();
            return;
        }

        this.shedLight(deltaSeconds, air, whole);
        if (this.lock?.level !== undefined) {
            this.surfOff = 0;
            this.keepOut(this.chart.level, this.lock.level);
            return;
        }
        const level = this.chart.level - this.tide.low;
        sea.x = level;
        if (this.patterned) sea.y = whole ? 1 : Math.min(1, sea.y + deltaSeconds / comesInSeconds);
        sea.w += (0.55 + 0.45 * air.wind - sea.w) * dampFactor(0.3, deltaSeconds);
        // From far enough down there is no surface to be seen, only the dark.
        this.mesh.visible = sea.y > 0 && (sea.z === 0 || level - y < this.sight);
        this.mesh.position.set(x, level, z);
        this.mesh.updateMatrixWorld();
        const here = this.at([x, z]);
        const covered = here !== undefined && here.depth > 0 && y < level + seaHeight([x, z], here, seconds, sea.w);
        sea.z = covered && sea.y > 0 ? 1 : 0;
        this.snow.mesh.visible = sea.z > 0;
        if (here) {
            const outward = this.shared.u_seaOutward.value;
            const turn = whole ? 1 : dampFactor(1.2, deltaSeconds);
            outward.x += (here.outward[0] - outward.x) * turn;
            outward.y += (here.outward[1] - outward.y) * turn;
            outward.z = here.out + this.tide.out;
        }
        this.settleWater(deltaSeconds, [x, z], level, air, whole);
        if (here) this.surfOff = sea.z > 0 ? 0 : Math.hypot(Math.min(0, here.out + this.tide.out), y - level);
        this.spray.update(this.surfOff, sea.z > 0);
        if (here && sea.z > 0) {
            this.under = here.out;
            this.lures.update(deltaSeconds, this.eye, here, this.lip);
            this.jellies.update(deltaSeconds, this.eye, this.water?.jellies ?? 0);
        } else {
            this.lures.hide();
            this.jellies.hide();
        }
        this.shapes.update(deltaSeconds, this.eye, level, (point) => this.at(point), this.abyss.state !== 'away');
        this.lookDown(deltaSeconds, camera, here?.outward);
        this.tsunami.update(deltaSeconds, camera, level, this.world.waveAt([x, z]));
        if (here && sea.z === 0) this.felt = smoothstep(-waveFelt.from, -waveFelt.all, here.out + this.tide.out);
    }

    /** How far the sea comes back up the beach before the great wave, which lies `level` high at rest: over the feet of whoever is on it. */
    private surgeTo(level: number | undefined): { come: number; height: number } | undefined {
        const { come, feet, deep } = this.surge;
        return level === undefined || come <= 0 ? undefined : { come, height: Math.max(0, feet - level) + deep };
    }

    /** Keeps the sea, which lies at `rest`, out of a lock whose own water stands at `level`: nothing of it is seen there. */
    private keepOut(rest: number, level: number): void {
        const sea = this.shared.u_sea.value;
        [sea.x, sea.y, sea.z] = [level, 1, this.eye.y < level ? 1 : 0];
        // Its walls were under the sea a moment ago, and are as wet as whatever the tide bares.
        this.shared.u_seaTide.value.x = rest - level;
        this.mesh.visible = false;
        this.spray.hide();
        this.snow.mesh.visible = false;
        this.jellies.hide();
        this.shapes.hide();
        this.tsunami.hide();
        this.lures.hide();
        this.glow.hide();
    }

    /** Shows whoever stands at the lip, or falls past it, what is down there; `outward` is the way out to sea. */
    private lookDown(deltaSeconds: number, camera: Camera, outward?: Vec2): void {
        const { abyss, glow, shapes, eye } = this;
        if (!outward || this.under === undefined || abyss.state === 'away') {
            glow.hide();
            shapes.great.hide();
            return;
        }
        const falling = abyss.state === 'falling' ? smoothstep(0, 5, abyss.seconds) : Number(abyss.fell);
        const [x, y, z] = camera.matrixWorld.elements.slice(8, 11);
        const look = { yaw: Math.atan2(x, z), pitch: Math.asin(-y) };
        shapes.great.update(deltaSeconds, eye, { ...abyss, ...look, outward, glow: glow.now });
        glow.update(deltaSeconds, eye, outward, falling, shapes.great.coming);
    }

    /** Has the water about the eye be what it is off this shore, so far out, under the weather there. */
    private settleWater(deltaSeconds: number, point: Vec2, level: number, { beneath }: SeaAir, whole: boolean): void {
        const { u_sea, u_seaSky, u_seaMotes, u_seaMotesFall, u_seaOutward, u_weather } = this.shared;
        const out = u_seaOutward.value.z;
        const here = waterOff(this.world.shoresAt(point), out);
        this.water = this.water && !whole ? waterBetween(this.water, here, dampFactor(waterTurns, deltaSeconds)) : here;
        const { murk, shafts, swallows, motes } = this.water;
        this.murk = murkIn(out, this.clouded * murk * stirredBy(u_sea.value.w, level - this.eye.y));
        u_seaSky.value.set(shafts * beamsUnder(beneath.sunlit), this.murk, u_weather.value.z);
        this.shared.u_seaSwallows.value.set(...swallows);
        u_seaMotes.value.set(...motes.color, motes.shine);
        const { x: fallen } = u_seaMotesFall.value;
        u_seaMotesFall.value.set(fallen + motes.sinks * deltaSeconds, motes.size, motes.share);
    }

    /** The light water of `color` scatters under `daylight`, into `into`: `own` is how much of the colour is left in it. */
    private scatter(color: Vec3, daylight: Vec3, own: number, into: Vector3): Vector3 {
        const lit = new Vector3(...color).multiply(new Vector3(...daylight));
        const grey = (lit.x + lit.y + lit.z) / 3;
        return into.setScalar(grey).lerp(lit, own);
    }

    /** Lights the water by the day over it, as far as no door is shut on it, and to an eye under it by what the weather lets down. */
    private shedLight(deltaSeconds: number, { color, daylight, beneath }: SeaAir, whole: boolean): void {
        const { u_sea, u_seaLight, u_seaOutward } = this.shared;
        if (color) {
            const { own = siltGrey, tint = [1, 1, 1] } = this.water ?? {};
            const steeped = color.map((value, index) => value * tint[index]) as Vec3;
            const { light, lightBeneath } = this;
            for (const each of [
                this.scatter(color, daylight, siltGrey, light),
                this.scatter(steeped, beneath.daylight, own, lightBeneath),
            ]) {
                const grey = (each.x + each.y + each.z) / 3;
                each.multiplyScalar(Math.hypot(grey, dimmest) / Math.max(grey, 1e-4));
            }
            this.scatter(steeped, beneath.flash, own, this.flash);
        }
        this.submerged += (u_sea.value.z - this.submerged) * (whole ? 1 : dampFactor(goesUnder, deltaSeconds));
        const { submerged } = this;
        this.wanted.copy(this.light).lerp(this.lightBeneath, submerged);
        this.lit.lerp(this.wanted, whole ? 1 : dampFactor(1.5, deltaSeconds));
        // Lightning is there and gone, faster than anything eased would show.
        u_seaLight.value
            .copy(this.lit)
            .addScaledVector(this.flash, submerged)
            .multiplyScalar(1 - u_seaOutward.value.w);
    }

    /** The sea at a point as the tide has it; undefined off the chart. */
    private at(point: Vec2): SeaHere | undefined {
        const at = this.chart.at(point);
        return at && { ...at, depth: at.depth - this.tide.low, out: at.out - this.tide.out, atRest: at.out };
    }

    private finishPattern(whole: boolean): void {
        if (this.patterned) return;

        let pattern = this.pattern.advance();
        while (whole && !pattern) pattern = this.pattern.advance();
        if (!pattern) return;

        this.shared.u_seaPattern.value = pattern;
        this.patterned = true;
    }
}
