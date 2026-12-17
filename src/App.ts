import {
    AgXToneMapping,
    PCFShadowMap,
    PerspectiveCamera,
    PMREMGenerator,
    Scene,
    SRGBColorSpace,
    WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AudioEngine } from './audio/AudioEngine';
import { reflectiveLayer } from './construction/buildChunk';
import { worldConfig } from './design/worldConfig';
import { zones } from './design/zones';
import { MaterialLibrary } from './materials/MaterialLibrary';
import { createSharedUniforms } from './materials/sharedUniforms';
import { PlayerController } from './player/PlayerController';
import { PlayerInput } from './player/PlayerInput';
import { AtmosphereRig } from './rendering/AtmosphereRig';
import { FixtureLights } from './rendering/FixtureLights';
import { PlanarReflection } from './rendering/PlanarReflection';
import { PostProcessing } from './rendering/PostProcessing';
import { nextQualityLevel, type QualityLevel, qualityPresets } from './rendering/quality';
import { randomSeed, seedFromText } from './shared/random';
import type { Vec2 } from './types/geometry';
import type { ZoneId } from './types/world';
import { ArchitectTools } from './ui/ArchitectTools';
import { Hud } from './ui/Hud';
import { Minimap } from './ui/Minimap';
import { TitleScreen } from './ui/TitleScreen';
import { Toast } from './ui/Toast';
import { ChunkStreamer } from './world/ChunkStreamer';
import { WorldLayout } from './world/WorldLayout';
import { WorldPhysics } from './world/WorldPhysics';
import { loadSave, storeSave, type WorldExport } from './world/worldSave';

/** A fixed camera for screenshots and tests, skipping the title screen. Angles in radians. */
export type DebugView = { position: Vec2; yaw: number; pitch: number };

export type AppOptions = { seed: number; quality: QualityLevel; debugView?: DebugView };

const qualityStorageKey = 'liminal.quality';
const saveIntervalSeconds = 5;

/** Builds every system, wires them together and runs the frame loop. */
export class App {
    private readonly renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    private readonly scene = new Scene();
    private readonly camera = new PerspectiveCamera(72, 1, 0.05, 140);
    private readonly shared = createSharedUniforms();
    private readonly layout: WorldLayout;
    private readonly library: MaterialLibrary;
    private readonly streamer: ChunkStreamer;
    private readonly input: PlayerInput;
    private readonly player: PlayerController;
    private readonly atmosphere: AtmosphereRig;
    private readonly fixtureLights: FixtureLights;
    private readonly reflection: PlanarReflection;
    private readonly post: PostProcessing;
    private readonly audio = new AudioEngine();
    private readonly toast: Toast;
    private readonly hud: Hud;
    private readonly minimap: Minimap;
    private readonly title: TitleScreen;
    private readonly architect: ArchitectTools;
    private quality: QualityLevel;
    private seconds = 0;
    private lastFrameMilliseconds = performance.now();
    private lastSaveSeconds = 0;
    private lastOverlaySeconds = 0;
    private zone: ZoneId = 'spa';

    private constructor(
        private readonly root: HTMLElement,
        private readonly options: AppOptions,
    ) {
        this.quality = options.quality;
        const preset = qualityPresets[this.quality];
        this.configureRenderer();
        this.camera.layers.enable(reflectiveLayer);
        this.layout = new WorldLayout(options.seed, loadSave(options.seed));
        this.library = new MaterialLibrary(this.shared, this.renderer.capabilities.getMaxAnisotropy());
        this.streamer = new ChunkStreamer(this.scene, this.layout, this.library);
        const physics = new WorldPhysics({
            around: (position, radius) => this.streamer.around(position, radius),
            chunkAt: (position) => this.streamer.chunkAt(position),
        });
        this.input = new PlayerInput(this.renderer.domElement);
        this.player = new PlayerController(
            this.camera,
            this.input,
            physics,
            (position) => zones[this.zoneAt(position)].footsteps,
        );
        this.player.onFootstep = ({ surface, intensity }) => this.audio.footstep(surface, intensity);
        this.atmosphere = new AtmosphereRig(this.scene, this.renderer, preset.shadowMapSize, zones.spa.atmosphere);
        this.fixtureLights = new FixtureLights(this.scene, preset.pointLights);
        this.reflection = new PlanarReflection(this.renderer, this.shared, preset.reflectionScale);
        this.post = new PostProcessing(this.renderer, this.scene, this.camera, preset);
        this.toast = new Toast(root);
        this.hud = new Hud(root);
        this.minimap = new Minimap(root, this.layout);
        this.title = new TitleScreen(root, options.seed, {
            enter: () => this.enter(),
            newWorld: (text) => this.openSeed(text.trim() === String(options.seed) ? randomSeed() : seedFromText(text)),
        });
        this.architect = new ArchitectTools(root, {
            layout: this.layout,
            streamer: this.streamer,
            toast: this.toast,
            focus: () => ({ position: [this.player.position.x, this.player.position.z], yaw: this.player.yaw }),
            save: () => this.save(),
            openWorld: (world) => this.openWorld(world),
        });
        this.bindEvents();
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
        const resumed = this.placePlayer();
        this.streamer.update([this.player.position.x, this.player.position.z], Number.POSITIVE_INFINITY);
        this.renderer.compile(this.scene, this.camera);
        this.title.showReady(resumed);
        if (this.options.debugView) this.title.visible = false;
        requestAnimationFrame(this.frame);
    }

    /** Puts the player where they left off, at the debug view, or at the origin hall's spawn. */
    private placePlayer(): boolean {
        const { debugView } = this.options;
        const saved = this.layout.save.player;
        if (debugView) {
            this.streamer.ensure({
                x: Math.floor(debugView.position[0] / worldConfig.chunkSize),
                z: Math.floor(debugView.position[1] / worldConfig.chunkSize),
            });
            this.player.teleport([debugView.position[0], 0, debugView.position[1]], debugView.yaw);
            this.player.pitch = debugView.pitch;
            return false;
        }
        if (saved) {
            this.player.teleport(saved.position, saved.yaw);
            return true;
        }
        const spawn = this.streamer.ensure({ x: 0, z: 0 }).spawn ?? { position: [8, 8], yaw: 0 };
        this.player.teleport([spawn.position[0], 0, spawn.position[1]], spawn.yaw);
        return false;
    }

    private bindEvents(): void {
        window.addEventListener('resize', () => this.resize());
        this.renderer.domElement.addEventListener('click', () => this.enter());
        document.addEventListener('pointerlockchange', () => {
            if (!this.options.debugView) this.title.visible = !this.input.locked;
        });
        window.addEventListener('keydown', (event) => {
            if (event.code === 'KeyM') this.minimap.visible = !this.minimap.visible;
            if (event.code === 'KeyG') this.cycleQuality();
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
        if (this.input.locked) this.player.update(deltaSeconds);
        this.simulate(deltaSeconds);
        this.draw();
        this.updateOverlays();
        requestAnimationFrame(this.frame);
    };

    private simulate(deltaSeconds: number): void {
        const focus: Vec2 = [this.player.position.x, this.player.position.z];
        this.streamer.update(focus, this.options.debugView ? Number.POSITIVE_INFINITY : 6);
        this.streamer.animate(this.seconds);
        const zone = this.zoneAt(focus);
        if (zone !== this.zone) {
            this.zone = zone;
            this.audio.setZone(zone);
        }
        this.audio.update(zone);
        this.atmosphere.update(deltaSeconds, zones[zone].atmosphere, this.player.position);
        const fixtures = this.streamer
            .around(focus)
            .flatMap((chunk) => chunk.fixtures.map((fixture) => ({ fixture, flickerSeed: chunk.flickerSeed })));
        this.fixtureLights.update(this.camera.position, fixtures, this.seconds);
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
        const coordinates = {
            x: Math.floor(position[0] / worldConfig.chunkSize),
            z: Math.floor(position[1] / worldConfig.chunkSize),
        };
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

    private zoneAt(position: Vec2): ZoneId {
        const chunk = this.streamer.chunkAt(position);
        return chunk ? this.layout.chunk(chunk.coordinates).zone : this.zone;
    }

    private save(): void {
        this.lastSaveSeconds = this.seconds;
        if (this.options.debugView) return;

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
