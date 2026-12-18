import {
    AgXToneMapping,
    PCFShadowMap,
    PerspectiveCamera,
    PMREMGenerator,
    Scene,
    SRGBColorSpace,
    Vector3,
    WebGLRenderer,
} from 'three';

import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AudioEngine } from './audio/AudioEngine';
import { airLayer, reflectiveLayer } from './construction/buildChunk';
import type { OddityId } from './design/oddities';
import { strangenessAt } from './design/strangeness';
import { worldConfig } from './design/worldConfig';
import { zones } from './design/zones';
import { MaterialLibrary } from './materials/MaterialLibrary';
import { createSharedUniforms } from './materials/sharedUniforms';
import { PlayerController } from './player/PlayerController';
import { PlayerInput } from './player/PlayerInput';
import { type EyePose, WakeUp } from './player/WakeUp';
import { AtmosphereRig } from './rendering/AtmosphereRig';
import { FixtureLights } from './rendering/FixtureLights';
import { LightField } from './rendering/lightField/LightField';
import { PlanarReflection } from './rendering/PlanarReflection';
import { PostProcessing } from './rendering/PostProcessing';
import { nextQualityLevel, type QualityLevel, qualityPresets } from './rendering/quality';
import { WaterRipples } from './rendering/WaterRipples';
import { randomSeed, seedFromText } from './shared/random';
import type { Vec2 } from './types/geometry';
import type { Bed, FootstepSurface, Spawn, ZoneId } from './types/world';
import { ArchitectTools } from './ui/ArchitectTools';
import { EndScreen } from './ui/EndScreen';
import { Eyelids } from './ui/Eyelids';
import { Hud } from './ui/Hud';
import { Minimap } from './ui/Minimap';
import { Prompt } from './ui/Prompt';
import { TitleScreen } from './ui/TitleScreen';
import { Toast } from './ui/Toast';
import { ChunkStreamer } from './world/ChunkStreamer';
import { chunkAt, edgeKey } from './world/chunkKeys';
import { type DoorEvent, DoorSystem, doorSeconds } from './world/DoorSystem';
import { type LayoutOverrides, WorldLayout } from './world/WorldLayout';
import { WorldPhysics } from './world/WorldPhysics';
import { emptySave, loadSave, storeSave, type WorldExport } from './world/worldSave';

/** A fixed camera for screenshots and tests, skipping the title screen. Angles in radians. */
/** A pinned camera: where the player stands, on the floor at `height`, and where they look. */
export type DebugView = { position: Vec2; height: number; yaw: number; pitch: number };

/**
 * `overrides` previews one zone or archetype everywhere; such a world is never saved. `oddity` lets that
 * oddity into every room, to look at it.
 */
export type AppOptions = {
    seed: number;
    quality: QualityLevel;
    debugView?: DebugView;
    overrides?: LayoutOverrides;
    oddity?: OddityId;
    /** Leaves the light field unbaked, for comparing with flat ambient light. */
    flatLight?: boolean;
};

const qualityStorageKey = 'liminal.quality';
/** The player's radius, as doors see it when they swing towards them. */
const playerRadius = 0.3;
const musicStorageKey = 'liminal.music';
const saveIntervalSeconds = 5;

/** Builds every system, wires them together and runs the frame loop. */
export class App {
    private readonly renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    private readonly scene = new Scene();
    private readonly camera = new PerspectiveCamera(72, 1, 0.05, 140);
    private readonly shared = createSharedUniforms();
    private readonly ripples = new WaterRipples(this.shared);
    private readonly lookDirection = new Vector3();
    /** The deepest the player has waded since stepping in, for how much water runs off them coming out. */
    private deepestWade = 0;
    private readonly layout: WorldLayout;
    private readonly library: MaterialLibrary;
    private readonly streamer: ChunkStreamer;
    private readonly input: PlayerInput;
    private readonly player: PlayerController;
    private readonly atmosphere: AtmosphereRig;
    private readonly fixtureLights: FixtureLights;
    private readonly lightField: LightField;
    private readonly reflection: PlanarReflection;
    private readonly post: PostProcessing;
    private readonly audio = new AudioEngine();
    private readonly eyelids: Eyelids;
    private readonly toast: Toast;
    private readonly hud: Hud;
    private readonly minimap: Minimap;
    private readonly title: TitleScreen;
    private readonly ending: EndScreen;
    private readonly architect: ArchitectTools;
    private readonly doors: DoorSystem;
    private readonly prompt: Prompt;
    private quality: QualityLevel;
    private seconds = 0;
    private lastFrameMilliseconds = performance.now();
    private lastSaveSeconds = 0;
    private lastOverlaySeconds = 0;
    private zone: ZoneId = 'spa';
    /** The streamer's version when the sun's shadows last heard of it. */
    private castersVersion = -1;
    /** Off while the player stands in the exit's light, so stepping back out and in again is needed. */
    private exitArmed = false;
    /** Getting out of bed at the start of a game, until the player stands; the eye moves on its own. */
    private waking?: WakeUp;

    private constructor(
        private readonly root: HTMLElement,
        private readonly options: AppOptions,
    ) {
        this.quality = options.quality;
        this.audio.musicEnabled = localStorage.getItem(musicStorageKey) !== 'off';
        const preset = qualityPresets[this.quality];
        this.configureRenderer();
        this.camera.layers.enable(reflectiveLayer);
        this.camera.layers.enable(airLayer);
        this.layout = new WorldLayout(
            options.seed,
            this.previewing ? emptySave() : loadSave(options.seed),
            options.overrides,
        );
        this.layout.save.doors ??= {};
        this.doors = new DoorSystem(this.layout.save.doors);
        this.doors.onEvent = (event) => this.hearDoor(event);
        this.library = new MaterialLibrary(this.shared, this.renderer.capabilities.getMaxAnisotropy());
        this.streamer = new ChunkStreamer(this.scene, this.layout, this.library, preset.geometryDetail, options.oddity);
        this.input = new PlayerInput(this.renderer.domElement);
        this.player = this.createPlayer();
        this.listenToFeet();
        this.atmosphere = this.createAtmosphere(preset.shadowMapSize);
        this.fixtureLights = new FixtureLights(this.scene, preset.pointLights);
        this.lightField = new LightField(this.renderer, this.shared, options.seed, {
            chunks: () => this.streamer.chunks,
            chunk: (coordinates) => this.streamer.chunk(coordinates),
            isOutdoor: (coordinates) => zones[this.layout.chunk(coordinates).zone].enclosure === 'outdoor',
        });
        this.reflection = new PlanarReflection(this.renderer, this.shared, preset.reflectionScale, 0, airLayer);
        this.post = new PostProcessing(this.renderer, this.scene, this.camera, preset, airLayer);
        this.eyelids = new Eyelids(root);
        this.toast = new Toast(root);
        this.prompt = new Prompt(root);
        this.hud = new Hud(root);
        this.minimap = new Minimap(root, this.layout);
        this.title = new TitleScreen(root, options.seed, {
            enter: () => this.enter(),
            newWorld: (text) => this.openSeed(text.trim() === String(options.seed) ? randomSeed() : seedFromText(text)),
        });
        this.ending = new EndScreen(root, {
            newWorld: () => this.openSeed(randomSeed()),
            keepWandering: () => {
                this.ending.hide();
                this.enter();
            },
        });
        this.architect = new ArchitectTools(root, {
            layout: this.layout,
            streamer: this.streamer,
            toast: this.toast,
            focus: () => ({ position: [this.player.position.x, this.player.position.z], yaw: this.player.yaw }),
            save: () => {
                this.atmosphere.invalidate();
                this.save();
            },
            openWorld: (world) => this.openWorld(world),
        });
        this.bindEvents();
    }

    /** Whether this world previews one zone or archetype everywhere: such a world is never saved. */
    private get previewing(): boolean {
        return !!(this.options.overrides?.zone || this.options.overrides?.archetype);
    }

    /** The player, walking the floors and colliders of the loaded chunks. */
    private createPlayer(): PlayerController {
        const physics = new WorldPhysics({
            around: (position, radius) => this.streamer.around(position, radius),
            chunkAt: (position) => this.streamer.chunkAt(position),
            moving: (position) => this.doors.colliders(this.streamer.around(position).flatMap((chunk) => chunk.doors)),
        });
        return new PlayerController(this.camera, this.input, physics, (position, feet) =>
            this.surfaceUnderfoot(position, feet),
        );
    }

    /** The light and air of the world, read from the plan; the sky and glowing air share a layer. */
    private createAtmosphere(shadowMapSize: number): AtmosphereRig {
        return new AtmosphereRig(
            this.scene,
            this.renderer,
            this.shared,
            shadowMapSize,
            {
                zoneOf: (coordinates) => this.layout.chunk(coordinates).zone,
                edgeOf: (coordinates, side) => this.layout.edge(edgeKey(coordinates, side)),
            },
            airLayer,
        );
    }

    static async create(root: HTMLElement, options: AppOptions): Promise<App> {
        const app = new App(root, options);
        await app.load();
        return app;
    }

    private configureRenderer(): void {
        const { renderer } = this;
        renderer.toneMapping = AgXToneMapping;
        renderer.outputColorSpace = SRGBColorSpace;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = PCFShadowMap;
        this.root.append(renderer.domElement);
        const environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04);
        this.scene.environment = environment.texture;
    }

    private async load(): Promise<void> {
        this.resize();
        await this.library.build((fraction) => this.title.showProgress(fraction * 0.8, 'Generating surfaces…'));
        this.title.showProgress(0.85, 'Laying out the halls…');
        void this.layout.exit;
        const resumed = this.placePlayer();
        this.streamer.update([this.player.position.x, this.player.position.z], Number.POSITIVE_INFINITY);
        this.title.showProgress(0.95, 'Spreading the light…');
        if (!this.options.flatLight)
            this.lightField.update([this.player.position.x, this.player.position.z], Number.POSITIVE_INFINITY);
        this.atmosphere.update(0, this.camera, Number.POSITIVE_INFINITY);
        this.renderer.compile(this.scene, this.camera);
        this.title.showReady(resumed, !!this.layout.save.escaped);
        if (this.options.debugView) this.title.visible = false;
        requestAnimationFrame(this.frame);
    }

    /** Puts the player where they left off, at the debug view, or asleep in bed at the start of a game. */
    private placePlayer(): boolean {
        const { debugView } = this.options;
        const saved = this.layout.save.player;
        if (debugView) {
            const [x, z] = debugView.position;
            this.streamer.ensure(chunkAt(x, z, worldConfig.chunkSize));
            this.player.teleport([x, debugView.height, z], debugView.yaw, debugView.pitch);
            return false;
        }
        if (saved) {
            this.player.teleport(saved.position, saved.yaw);
            return true;
        }
        const spawn = this.streamer.ensure({ x: 0, z: 0 }).spawn ?? { position: [8, 8], yaw: 0 };
        this.player.teleport([spawn.position[0], 0, spawn.position[1]], spawn.yaw);
        if (spawn.bed) this.lieInBed(spawn.bed, spawn);
        return false;
    }

    /**
     * Lays the player in bed with their eyes shut, to wake once they enter. They already stand where they
     * will get up, so the world loads and lights around the bedroom.
     */
    private lieInBed(bed: Bed, spawn: Spawn): void {
        this.waking = new WakeUp(bed, spawn);
        this.eyelids.openness = 0;
        this.showEye(this.waking.pose);
    }

    /** Moves the eye through getting out of bed, then hands the player the pose it ends in. */
    private wake(deltaSeconds: number): void {
        const { waking } = this;
        if (!waking) return;

        this.input.consumeLook();
        waking.advance(deltaSeconds);
        this.eyelids.openness = waking.eyesOpen;
        if (!waking.done) {
            this.showEye(waking.pose);
            return;
        }
        const { position, yaw, pitch } = waking.standing;
        this.player.teleport([position[0], 0, position[2]], yaw, pitch);
        this.waking = undefined;
    }

    private showEye({ position, yaw, pitch }: EyePose): void {
        this.camera.position.set(...position);
        this.camera.rotation.set(pitch, yaw, 0, 'YXZ');
    }

    private bindEvents(): void {
        window.addEventListener('resize', () => this.resize());
        this.renderer.domElement.addEventListener('click', () => this.enter());
        document.addEventListener('pointerlockchange', () => {
            if (!this.options.debugView) this.title.visible = !this.input.locked && !this.ending.visible;
        });
        window.addEventListener('keydown', (event) => {
            if (event.code === 'KeyM') this.minimap.visible = !this.minimap.visible;
            if (event.code === 'KeyG') this.cycleQuality();
            if (event.code === 'KeyE' && !event.repeat) this.useDoor();
            if (event.code === 'KeyN') this.toggleMusic();
        });
        window.addEventListener('beforeunload', () => this.save());
    }

    private enter(): void {
        this.audio.start();
        this.input.requestLock();
    }

    private resize(): void {
        const pixelRatio = Math.min(devicePixelRatio, qualityPresets[this.quality].pixelRatioMax);
        const [width, height] = [window.innerWidth, window.innerHeight];
        this.renderer.setPixelRatio(pixelRatio);
        this.renderer.setSize(width, height);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.post.setSize(width, height, pixelRatio);
        this.reflection.setSize(width * pixelRatio, height * pixelRatio, qualityPresets[this.quality].reflectionScale);
    }

    private toggleMusic(): void {
        this.audio.musicEnabled = !this.audio.musicEnabled;
        localStorage.setItem(musicStorageKey, this.audio.musicEnabled ? 'on' : 'off');
        this.toast.show(`Music ${this.audio.musicEnabled ? 'on' : 'off'}.`);
    }

    private cycleQuality(): void {
        this.quality = nextQualityLevel(this.quality);
        localStorage.setItem(qualityStorageKey, this.quality);
        this.post.ambientOcclusionVisible = qualityPresets[this.quality].ambientOcclusion;
        this.resize();
        this.toast.show(`Graphics: ${this.quality}. Shadows and lights follow on reload.`);
    }

    private readonly frame = (milliseconds: number): void => {
        const deltaSeconds = Math.min(0.05, (milliseconds - this.lastFrameMilliseconds) / 1000);
        this.lastFrameMilliseconds = milliseconds;
        this.seconds += deltaSeconds;
        this.shared.u_time.value = this.seconds;
        if (this.input.locked) {
            if (this.waking) this.wake(deltaSeconds);
            else this.player.update(deltaSeconds);
            this.layout.save.playSeconds = (this.layout.save.playSeconds ?? 0) + deltaSeconds;
        }
        this.simulate(deltaSeconds);
        this.updatePrompt();
        this.draw();
        this.updateOverlays();
        requestAnimationFrame(this.frame);
    };

    private simulate(deltaSeconds: number): void {
        const focus: Vec2 = [this.player.position.x, this.player.position.z];
        this.streamer.update(focus, this.options.debugView ? Number.POSITIVE_INFINITY : 6);
        this.streamer.animate(this.seconds);
        if (!this.options.flatLight)
            this.lightField.update(focus, this.options.debugView ? Number.POSITIVE_INFINITY : 2.5);
        const zone = this.zoneAt(focus);
        if (zone !== this.zone) {
            this.zone = zone;
            this.audio.setZone(zone);
        }
        this.audio.update(zone, strangenessAt(this.layout.seed, focus));
        this.wade(deltaSeconds);
        const doorsTurned = this.doors.update(deltaSeconds, this.streamer.hungDoors(), {
            position: focus,
            radius: playerRadius,
            feet: this.player.position.y,
        });
        const castersMoved = doorsTurned || this.streamer.version !== this.castersVersion;
        this.castersVersion = this.streamer.version;
        const atmosphereBudget = this.options.debugView ? Number.POSITIVE_INFINITY : 3;
        this.atmosphere.update(deltaSeconds, this.camera, atmosphereBudget, castersMoved);
        const fixtures = this.streamer
            .around(focus)
            .flatMap((chunk) => chunk.fixtures.map((fixture) => ({ fixture, seed: chunk.flickerSeed })));
        this.fixtureLights.update(this.camera.position, fixtures, this.seconds);
        this.checkExit(focus);
        if (this.seconds - this.lastSaveSeconds > saveIntervalSeconds) this.save();
    }

    private draw(): void {
        this.reflection.update(this.scene, this.camera, this.atmosphere.reflectionIntensity);
        this.post.render({
            seconds: this.seconds,
            tint: this.atmosphere.tint,
            underwaterIntensity: this.player.isUnderwater ? 1 : 0,
        });
        document.body.dataset.frames = String(Number(document.body.dataset.frames ?? 0) + 1);
    }

    private updateOverlays(): void {
        if (this.seconds - this.lastOverlaySeconds < 0.2) return;

        this.lastOverlaySeconds = this.seconds;
        const position: Vec2 = [this.player.position.x, this.player.position.z];
        const coordinates = chunkAt(position[0], position[1], worldConfig.chunkSize);
        const record = this.layout.chunk(coordinates);
        this.hud.update({
            zone: zones[record.zone],
            coordinates,
            record,
            seed: this.layout.seed,
            architect: this.architect.isActive,
        });
        this.minimap.draw({ position, yaw: this.player.yaw, targetEdge: this.architect.targetEdge() });
    }

    /** The door the player looks at within reach, when they can use one. */
    private aimedDoor() {
        if (!this.input.locked || this.architect.isActive || this.waking) return undefined;

        const eye = this.camera.position;
        const direction = this.camera.getWorldDirection(this.lookDirection);
        const nearby = this.streamer.around([eye.x, eye.z]).flatMap((chunk) => chunk.doors);
        return this.doors.aimed([eye.x, eye.y, eye.z], [direction.x, direction.y, direction.z], nearby);
    }

    /** Opens or closes the door in front of the player; in architect mode, E edits edges instead. */
    private useDoor(): void {
        const door = this.aimedDoor();
        if (door) this.doors.toggle(door);
    }

    /** Shows what E would do to the door in view. */
    private updatePrompt(): void {
        const door = this.aimedDoor();
        this.prompt.show(door ? (this.doors.isOpening(door) ? 'close' : 'open') : undefined);
    }

    /** Plays a door's sound from where it stands relative to the player. */
    private hearDoor({ door, kind }: DoorEvent): void {
        const [dx, dz] = [door.center[0] - this.player.position.x, door.center[1] - this.player.position.z];
        const distance = Math.hypot(dx, dz);
        const right = [Math.cos(this.player.yaw), -Math.sin(this.player.yaw)];
        const pan = distance > 0.01 ? ((dx * right[0] + dz * right[1]) / distance) * 0.8 : 0;
        const level = 1 / (1 + distance * 0.3);
        this.audio.door(door.style, door.motion, kind, { pan, level }, doorSeconds(door));
    }

    /** Ends the game when the player walks into the exit's light. */
    private checkExit(focus: Vec2): void {
        const exit = this.streamer.chunkAt(focus)?.exit;
        const inside = !!exit && Math.hypot(focus[0] - exit.position[0], focus[1] - exit.position[1]) < exit.radius;
        if (!inside) {
            this.exitArmed = true;
            return;
        }
        if (!this.exitArmed || this.options.debugView || !this.input.locked) return;

        this.exitArmed = false;
        const { save } = this.layout;
        save.escaped ??= { seconds: save.playSeconds ?? 0, places: Object.keys(save.chunks).length };
        this.save();
        this.ending.show(save.escaped);
        document.exitPointerLock();
        this.audio.exitReached();
    }

    /** Footfalls and splashes: heard, and rippling the water where the feet break it. */
    private listenToFeet(): void {
        this.player.onFootstep = ({ surface, intensity, position, waterDepth }) => {
            this.audio.footstep(surface, intensity, waterDepth);
            if (waterDepth > 0) this.ripples.add(position, this.seconds, 0.5 + 0.6 * intensity);
        };
        this.player.onWaterCrossing = ({ entering, strength, position }) => {
            this.audio.waterCrossing(entering, strength, this.deepestWade);
            if (entering) this.ripples.add(position, this.seconds, strength);
            this.deepestWade = 0;
        };
    }

    /** Lets the water and the sound follow the player through pools. */
    private wade(deltaSeconds: number): void {
        const depth = this.player.waterDepth;
        this.deepestWade = Math.max(this.deepestWade, depth);
        this.ripples.update(
            { position: [this.player.position.x, this.player.position.z], velocity: this.player.planarVelocity, depth },
            this.seconds,
            deltaSeconds,
        );
        this.audio.wade({
            depth,
            speed: this.player.speed,
            stride: this.player.stride,
            underwater: this.player.isUnderwater,
        });
    }

    /** What the player steps on: the material of the ground there, or the zone's usual floor. */
    private surfaceUnderfoot(position: Vec2, feet: number): FootstepSurface {
        const chunk = this.streamer.chunkAt(position);
        const { chunkSize } = worldConfig;
        const local: Vec2 | undefined = chunk && [
            position[0] - chunk.coordinates.x * chunkSize,
            position[1] - chunk.coordinates.z * chunkSize,
        ];
        return (local && chunk?.footing.surfaceAt(local, feet)) ?? zones[this.zoneAt(position)].footsteps;
    }

    private zoneAt(position: Vec2): ZoneId {
        const chunk = this.streamer.chunkAt(position);
        return chunk ? this.layout.chunk(chunk.coordinates).zone : this.zone;
    }

    private save(): void {
        this.lastSaveSeconds = this.seconds;
        if (this.options.debugView || this.previewing) return;

        const { x, y, z } = this.player.position;
        this.layout.save.player = { position: [x, y, z], yaw: this.player.yaw };
        storeSave(this.layout.seed, this.layout.save);
        this.layout.dirty = false;
    }

    private openSeed(seed: number): void {
        const url = new URL(location.href);
        url.searchParams.set('seed', String(seed));
        location.assign(url);
    }

    private openWorld(world: WorldExport): void {
        const { seed, ...save } = world;
        storeSave(seed, save);
        this.openSeed(seed);
    }
}

export const storedQuality = (): string | null => localStorage.getItem(qualityStorageKey);
