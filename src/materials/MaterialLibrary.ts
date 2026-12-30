import { Color, DoubleSide, type Material, type Texture } from 'three';
import { abs, clamp, dot, float, mix, normalize, normalView, positionView, pow, vec4 } from 'three/tsl';
import type { BatchSlot } from '../construction/MeshBatcher';
import { layingOrder } from '../design/soils';
import { isAnimated } from '../shared/lightBehavior';
import type { Beam } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import type { LightBehavior } from '../types/lights';
import type { Motion } from '../types/machinery';
import { createBeamMaterial } from './beamMaterial';
import { showBedroom } from './bedroomPhotograph';
import { createFallsMaterial } from './fallsMaterial';
import { createFlameMaterial } from './flameMaterial';
import { isMaterialKey, type MaterialKey, materialCatalog } from './materialCatalog';
import type { EmissiveSpec, FlameSpec, GlassSpec, MaterialSpec, StandardSpec, VolumeSpec } from './materialSpec';
import { meanColors } from './meanColors';
import { drainedPosition } from './nodes/drained';
import { filmCover, laidCover } from './nodes/laidCover';
import { standingWaterShade } from './nodes/wetness';
import { type Paint, PaintTable } from './PaintTable';
import type { PaintKind } from './paints';
import { createFireMaterial, createSmokeMaterial } from './plumeMaterial';
import type { SharedUniforms } from './sharedUniforms';
import { HazedMaterial, PaintedSurfaceMaterial, PhysicalSurfaceMaterial, SurfaceMaterial } from './surfaceMaterial';
import {
    bytesOf,
    type GpuTextures,
    shelve,
    texturesOf,
    toGpuTextures,
    toTexture,
    unshelve,
} from './textures/gpuTextures';
import { meanColor } from './textures/meanColor';
import { TextureBaker } from './textures/TextureBaker';
import { createVolumeMaterial } from './volumeMaterial';
import { createWaterMaterial, isMirror } from './waterMaterial';
import { createWindowBeamMaterial } from './windowBeamMaterial';

/**
 * A glow whose light changes over time, owned by one chunk and disposed of with it: a row of the paints, or a
 * material of its own where it has a texture. `apply` sets its brightness factor and colour, as {@link lightLevel}
 * and {@link lightColor} give them.
 */
export type AnimatedGlow = {
    dispose: () => void;
    behavior: LightBehavior;
    seed: number;
    /** The material's own colour, as an sRGB hex. */
    color: number;
    apply: (level: number, color: number) => void;
};

/** How a material's meshes take part in rendering. `air` is glowing air or fire, not a surface. */
export type MaterialRole = {
    castShadow: boolean | 'near';
    /** Left out of the floor's mirror: what mirrors in it itself, or is too small to show there. */
    reflective: boolean;
    air: boolean;
    mirror: boolean;
    /** Drawn after the pools, which would otherwise be laid over what falls into them. */
    overWater?: true;
};

/** Something that dims with the day: its full glow, and how to show it another. */
type DaylightGlow = { base: Color; show: (color: Color) => void };

const dimmed = new Color();

/** Whether a material gives light, and so may blink or flicker. */
const isLight = (spec: MaterialSpec): spec is EmissiveSpec | VolumeSpec | FlameSpec =>
    spec.kind === 'emissive' || spec.kind === 'volume' || spec.kind === 'flame';

/** What a paint's row says of a material (see `paintKindOf`). */
const paintOf = (spec: MaterialSpec): Paint => {
    const color = new Color(spec.color ?? 0xffffff);
    switch (spec.kind) {
        case 'standard':
            return { color, extra: spec.metalness ?? 0, roughness: spec.roughness ?? 1, grime: spec.grime ?? 0 };
        case 'emissive':
        case 'flame':
            return { color: color.multiplyScalar(spec.luminance), extra: 0, roughness: 1, grime: 0 };
        case 'volume':
            return {
                color: color.multiplyScalar(spec.intensity),
                extra: spec.daylight ? 1 : 0,
                roughness: 1,
                grime: 0,
            };
        default:
            throw new Error(`A ${spec.kind} is no paint`);
    }
};

/** Has a surface show what lies under it wherever its geometry says it thins out (`MeshBatcher.laidQuad`). */
const layOver = (
    material: SurfaceMaterial | PhysicalSurfaceMaterial,
    key: MaterialKey,
    shared: SharedUniforms,
): void => {
    material.opacityNode = laidCover(shared);
    material.alphaToCoverage = true;
    // Laid level with what it lies on, with no step at its edge, it is drawn a hair nearer, and the looser the nearer.
    material.polygonOffset = true;
    material.polygonOffsetUnits = -8 - 2 * layingOrder(key);
};

/** The grain's and the wear's bakes, among the materials' in {@link MaterialLibrary.baking}. */
const grainBake = Symbol('grain');
const wearBake = Symbol('wear');

/**
 * Seconds the images of a texture are kept after anything last drew it: `keepsFor`, long enough to turn back a few rooms.
 * All those kept so may take only `spare` of what is drawn, or walking on fast through one place after another would fill
 * the graphics card with rooms left behind. Past that the longest unused go first, though none before `keepsLeast`.
 */
export const textureKeeping = { keepsFor: 90, keepsLeast: 20, spare: 0.25, tidiesEvery: 5 } as const;

/** The mean colour of each texture recipe, linear, as `meanColors` tells it before the recipe is ever baked. */
const foretoldMeans = new Map<unknown, Color>(
    Object.entries(meanColors).flatMap(([key, hex]): [unknown, Color][] => {
        const recipe = isMaterialKey(key) && TextureBaker.recipeOf(key);
        return recipe ? [[recipe, new Color(`#${hex}`)]] : [];
    }),
);

/**
 * Makes each catalogue material on first use and hands it out by key. A material's textures are baked on
 * first use too, on worker threads; one made before they are baked is drawn plain until they arrive.
 */
export class MaterialLibrary {
    /** The materials made so far, by key, by the way their geometry may move, and by whether the sea reaches it. */
    private readonly materials = new Map<string, Material>();
    /** Each texture recipe baked so far, keyed by the recipe, holding nothing where it made no textures. */
    private readonly textures = new Map<unknown, GpuTextures | undefined>();
    /** Each texture's mean colour, by the same keys as `textures`. */
    private readonly textureMeans = new Map<unknown, Color>();
    /** The bakes under way, by recipe, and what waits on each: materials made before it was done. */
    private readonly baking = new Map<unknown, { done: Promise<void>; waiting: ((textures: GpuTextures) => void)[] }>();
    /** The recipes among those being baked that nobody waits on yet (see {@link prepareAfar}). */
    private readonly foreseen = new Set<unknown>();
    /** When each recipe's textures were last drawn or asked for, in the world's seconds, and the material they were first baked for. */
    private readonly used = new Map<unknown, { at: number; key: MaterialKey }>();
    /** The recipes whose images are put away until something draws them again. */
    private readonly shelved = new Set<unknown>();
    private seconds = 0;
    private readonly baker: TextureBaker;
    private readonly distantColors = new Map<MaterialKey, Color>();
    private readonly daylightGlows: DaylightGlow[] = [];
    private readonly paints = new PaintTable();
    /** The materials that draw each kind of paint, and the row of each paint that never changes. */
    private readonly paintMaterials = new Map<string, Material>();
    private readonly paintRows = new Map<MaterialKey, number>();

    constructor(
        private readonly shared: SharedUniforms,
        private readonly anisotropy: number,
        textureDetail: number,
        mostWorkers: number,
        /** Hears when a material already handed out gets its textures late, and so all it is on changes at a stroke. */
        private readonly onStroke?: () => void,
    ) {
        this.baker = new TextureBaker(textureDetail, mostWorkers);
        this.bakeGrain();
        this.bakeWear();
    }

    /** Stops the bakes, for a world left behind. */
    dispose(): void {
        this.baker.dispose();
        this.paints.dispose();
    }

    /** Starts baking whatever textures these materials need, and says whether all of them are baked. */
    prepare(keys: Iterable<MaterialKey>): boolean {
        let ready = true;
        for (const key of keys) {
            const recipe = TextureBaker.recipeOf(key);
            if (!recipe) continue;

            this.use(key, recipe);
            if (this.textures.has(recipe) && !this.shelved.has(recipe)) continue;

            ready = false;
            this.bake(key, recipe);
        }
        return ready;
    }

    /**
     * Whether what is only seen from far off can be drawn, for which it takes no more than its materials' colours. Their
     * textures are baked too, for whoever walks there, but after all that is waited on.
     */
    prepareAfar(keys: Iterable<MaterialKey>): boolean {
        let ready = true;
        for (const key of keys) {
            const recipe = TextureBaker.recipeOf(key);
            if (!recipe) continue;

            if (!this.meanOf(recipe)) {
                ready = this.prepare([key]) && ready;
                continue;
            }
            this.use(key, recipe);
            if (!this.textures.has(recipe) || this.shelved.has(recipe)) this.bake(key, recipe, false);
        }
        return ready;
    }

    /**
     * Notes that something draws a recipe's textures, or soon will. They keep the material they were first baked for,
     * under which the browser holds them, whichever material asks for them again.
     */
    private use(key: MaterialKey, recipe: unknown): void {
        this.used.set(recipe, { at: this.seconds, key: this.used.get(recipe)?.key ?? key });
    }

    /**
     * Puts away the images of every texture nothing in the world has drawn for a while, given the textures `inScene` at
     * `seconds` (see {@link textureKeeping}), and brings back any put away that something draws again.
     */
    tidy(inScene: ReadonlySet<Texture>, seconds: number): void {
        this.seconds = seconds;
        const { keepsFor, keepsLeast, spare } = textureKeeping;
        const idle: { recipe: unknown; textures: GpuTextures; since: number }[] = [];
        let drawnBytes = 0;
        for (const [recipe, textures] of this.textures) {
            const use = this.used.get(recipe);
            if (!textures || !use) continue;

            if (texturesOf(textures).some((texture) => inScene.has(texture))) {
                use.at = seconds;
                drawnBytes += bytesOf(textures);
                if (this.shelved.has(recipe)) this.bake(use.key, recipe);
            } else if (!this.shelved.has(recipe)) idle.push({ recipe, textures, since: use.at });
        }
        let room = drawnBytes * spare;
        for (const { recipe, textures, since } of idle.sort((a, b) => b.since - a.since)) {
            room -= bytesOf(textures);
            if (seconds - since <= (room < 0 ? keepsLeast : keepsFor)) continue;

            shelve(textures);
            this.shelved.add(recipe);
        }
    }

    /** Waits for every bake something waits on, and any begun meanwhile, reporting the share done from 0 to 1. */
    async settle(onProgress: (fraction: number) => void): Promise<void> {
        const awaited = () => [...this.baking].flatMap(([recipe, bake]) => (this.foreseen.has(recipe) ? [] : [bake]));
        for (let bakes = awaited(); bakes.length; bakes = awaited()) {
            let done = 0;
            await Promise.all(bakes.map((bake) => bake.done.then(() => onProgress(++done / bakes.length))));
        }
    }

    /**
     * The material for `key`, shared; its `motion` says what moves the geometry it draws, and `bySea` whether the sea
     * reaches it. Only surfaces look any different there, so everything else is the same material everywhere. One `laid`
     * over another ground shows it through wherever its geometry says.
     */
    get(key: MaterialKey, motion: Motion = 'still', bySea = false, laid = false): Material {
        const { kind } = materialCatalog[key];
        const drawnBySea = bySea && (kind === 'standard' || kind === 'glass' || kind === 'plume');
        const name = `${key}:${motion}:${drawnBySea}:${laid}`;
        let material = this.materials.get(name);
        if (!material) {
            material = this.create(key, motion, drawnBySea, laid);
            this.materials.set(name, material);
        } else this.prepare([key]);
        return material;
    }

    /** How a material reads from far off: its colour over the mean of its texture, linear. */
    distantColor(key: MaterialKey): Color {
        const cached = this.distantColors.get(key);
        if (cached) return cached;

        const color = this.distantColorOf(materialCatalog[key]);
        const recipe = TextureBaker.recipeOf(key);
        if (!recipe || this.textures.has(recipe) || this.meanOf(recipe)) this.distantColors.set(key, color);
        return color;
    }

    /** The colour light takes on bouncing off a material, linear: nothing for lamps, glass, water and haze. */
    albedo(key: MaterialKey): Color | undefined {
        return materialCatalog[key].kind === 'standard' ? this.distantColor(key) : undefined;
    }

    roleOf(key: MaterialKey): MaterialRole {
        const spec: MaterialSpec = materialCatalog[key];
        switch (spec.kind) {
            case 'standard':
                return {
                    castShadow: spec.castShadow ?? true,
                    reflective: !!spec.reflection || !!spec.unmirrored,
                    air: false,
                    mirror: !!spec.mirror,
                };
            case 'water':
                return { castShadow: false, reflective: isMirror(spec), air: false, mirror: false };
            case 'glass':
                return { castShadow: false, reflective: !!spec.reflection, air: false, mirror: false };
            case 'plume':
                return { castShadow: false, reflective: false, air: true, mirror: false };
            case 'falls':
                return { castShadow: false, reflective: false, air: false, mirror: false, overWater: true };
            default:
                return {
                    castShadow: false,
                    reflective: false,
                    air: spec.kind === 'volume' || spec.kind === 'flame',
                    mirror: false,
                };
        }
    }

    /** Dims daylight surfaces, such as skylights and windows, to `level` of their full glow. */
    setDaylight(level: number): void {
        for (const { base, show } of this.daylightGlows) show(dimmed.copy(base).multiplyScalar(level));
    }

    /**
     * The material for a batch slot whose batch moves by `motion`. An animated slot gets a fresh instance,
     * returned as `animated` too.
     */
    instantiate(
        slot: BatchSlot,
        seed: number,
        motion: Motion = 'still',
        bySea = false,
    ): { material: Material; animated?: AnimatedGlow } {
        const behavior = slot.animation;
        const spec: MaterialSpec = materialCatalog[slot.material];
        if (!behavior || !isAnimated(behavior)) return { material: this.get(slot.material, motion, bySea, slot.laid) };

        if (spec.kind === 'emissive') {
            const material = this.createEmissive(slot.material, spec, motion);
            const brightness = spec.luminance;
            const apply = (level: number, color: number) =>
                material.color.setHex(color).multiplyScalar(brightness * level);
            const color = new Color(spec.color).getHex();
            return { material, animated: { dispose: () => material.dispose(), behavior, seed, color, apply } };
        }
        if (spec.kind === 'plume' && spec.substance === 'fire') {
            const { material, apply } = createFireMaterial(spec, this.shared, motion);
            const color = new Color(spec.color).getHex();
            return { material, animated: { dispose: () => material.dispose(), behavior, seed, color, apply } };
        }
        return { material: this.get(slot.material, motion, bySea) };
    }

    /** The one material that draws every paint of a kind that moves by `motion`, with `bySea` as for {@link get}. */
    paintMaterial(kind: PaintKind, motion: Motion = 'still', bySea = false): Material {
        const drawnBySea = bySea && kind === 'surface';
        const key = `${kind}:${motion}:${drawnBySea}`;
        let material = this.paintMaterials.get(key);
        if (!material) {
            material = this.createPaintMaterial(kind, motion, drawnBySea);
            this.paintMaterials.set(key, material);
        }
        return material;
    }

    /** The row of the paints that colours a slot. An animated slot gets a row of its own, returned as `animated` too. */
    paintFor(slot: BatchSlot, seed: number): { row: number; animated?: AnimatedGlow } {
        const spec: MaterialSpec = materialCatalog[slot.material];
        const behavior = slot.animation;
        if (behavior && isAnimated(behavior) && isLight(spec)) {
            const row = this.paints.take(paintOf(spec));
            const brightness = spec.kind === 'volume' ? spec.intensity : spec.luminance;
            const shown = new Color();
            const apply = (level: number, color: number) =>
                this.paints.recolor(row, shown.setHex(color).multiplyScalar(brightness * level));
            const color = new Color(spec.color).getHex();
            return { row, animated: { dispose: () => this.paints.release(row), behavior, seed, color, apply } };
        }
        const known = this.paintRows.get(slot.material);
        if (known !== undefined) return { row: known };

        const paint = paintOf(spec);
        const row = this.paints.take(paint);
        this.paintRows.set(slot.material, row);
        if (spec.kind === 'emissive' && spec.daylight)
            this.daylightGlows.push({ base: paint.color, show: (color) => this.paints.recolor(row, color) });
        return { row };
    }

    private createPaintMaterial(kind: PaintKind, motion: Motion, bySea: boolean): Material {
        switch (kind) {
            case 'surface':
                return new PaintedSurfaceMaterial(this.paints, this.shared, motion, bySea);
            case 'glow': {
                const material = new HazedMaterial(this.shared, {}, { motion });
                material.colorNode = vec4(this.paints.read().color, 1);
                return material;
            }
            case 'air':
                return createVolumeMaterial(this.paints, this.shared, motion);
            case 'flame':
                return createFlameMaterial(this.paints, this.shared, motion === 'windborne');
        }
    }

    /** A material for one beam of light, which knows the box it fills. `origin` is its chunk's world corner. */
    createBeam(beam: Beam, origin: Vec2): Material {
        const spec: MaterialSpec = materialCatalog[beam.material];
        if (spec.kind !== 'volume') throw new Error(`Beam material ${beam.material} is not a volume`);
        return beam.kind === 'sun'
            ? createBeamMaterial(spec, this.shared, beam, origin)
            : createWindowBeamMaterial(spec, this.shared, beam, origin);
    }

    private create(key: MaterialKey, motion: Motion, bySea: boolean, laid: boolean): Material {
        const spec: MaterialSpec = materialCatalog[key];
        switch (spec.kind) {
            case 'standard':
                return this.createStandard(key, spec, { motion, bySea, laid });
            case 'emissive':
                return this.registerDaylight(spec, this.createEmissive(key, spec, motion));
            case 'glass':
                return createGlass(spec, this.shared, motion, bySea);
            case 'water':
                return createWaterMaterial(spec, this.shared);
            case 'falls':
                return createFallsMaterial(spec, this.shared);
            case 'plume':
                return spec.substance === 'smoke'
                    ? createSmokeMaterial(spec, this.shared, motion, bySea)
                    : createFireMaterial(spec, this.shared, motion).material;
            case 'volume':
            case 'flame':
                throw new Error(`Glowing air or fire such as ${key} is drawn as a paint`);
        }
    }

    private distantColorOf(spec: MaterialSpec): Color {
        switch (spec.kind) {
            case 'standard':
                return this.overMeanOf(spec.textures, new Color(spec.color ?? 0xffffff)).multiplyScalar(
                    1 - (spec.standingWater ?? 0) * standingWaterShade,
                );
            case 'emissive':
                return this.overMeanOf(spec.textures, new Color(spec.color).multiplyScalar(spec.luminance));
            default:
                return new Color(spec.color);
        }
    }

    /** The mean colour of a texture, once that is baked, or as it was foretold. */
    private meanOf(recipe: unknown): Color | undefined {
        return this.textureMeans.get(recipe) ?? foretoldMeans.get(recipe);
    }

    /** `color` over the mean of a texture, where that is known. */
    private overMeanOf(recipe: unknown, color: Color): Color {
        const mean = this.meanOf(recipe);
        return mean ? color.multiply(mean) : color;
    }

    /**
     * Bakes a texture recipe on the worker pool, then hands its textures to whatever waits on them. One not `isAwaited`
     * comes after all that are, until it is asked for again by something that waits on it.
     */
    private bake(key: MaterialKey, recipe: unknown, isAwaited = true): void {
        if (isAwaited) this.foreseen.delete(recipe);
        if (this.baking.has(recipe)) return;

        if (!isAwaited) this.foreseen.add(recipe);
        const waiting: ((textures: GpuTextures) => void)[] = [];
        const done = this.baker
            .bake(this.used.get(recipe)?.key ?? key, () => !this.foreseen.has(recipe))
            .then(
                (set) => {
                    const kept = this.textures.get(recipe);
                    if (set && kept) {
                        unshelve(kept, set);
                        this.shelved.delete(recipe);
                        for (const give of waiting) give(kept);
                        return;
                    }
                    const textures = set && toGpuTextures(set, this.anisotropy);
                    if (set) this.textureMeans.set(recipe, meanColor(set.map));
                    this.textures.set(recipe, textures);
                    if (textures) for (const give of waiting) give(textures);
                    if (textures && waiting.length) this.onStroke?.();
                },
                (error: unknown) => {
                    console.error(`The textures of ${key} failed to bake`, error);
                    if (!this.textures.has(recipe)) this.textures.set(recipe, undefined);
                    // Asked for again at every frame, they would only fail again: they stay their mean colour.
                    this.shelved.delete(recipe);
                },
            )
            .finally(() => {
                this.baking.delete(recipe);
                this.foreseen.delete(recipe);
            });
        this.baking.set(recipe, { done, waiting });
    }

    /** Bakes the grain every lit surface shares, and hands it to them once it is done. */
    private bakeGrain(): void {
        const done = this.baker
            .bakeGrain()
            .then(
                (image) => {
                    this.shared.u_grain.value = toTexture(image, this.anisotropy);
                },
                (error: unknown) => console.error('The grain failed to bake', error),
            )
            .finally(() => this.baking.delete(grainBake));
        this.baking.set(grainBake, { done, waiting: [] });
    }

    /** Bakes the wear worn surfaces share, and hands it to them once it is done. */
    private bakeWear(): void {
        const done = this.baker
            .bakeWear()
            .then(
                (image) => {
                    this.shared.u_wear.value = toTexture(image, this.anisotropy);
                },
                (error: unknown) => console.error('The wear failed to bake', error),
            )
            .finally(() => this.baking.delete(wearBake));
        this.baking.set(wearBake, { done, waiting: [] });
    }

    /** Hands a material's textures to `give`: now if they are baked, otherwise once they are. */
    private paint(key: MaterialKey, spec: StandardSpec | EmissiveSpec, give: (textures: GpuTextures) => void): void {
        const recipe = spec.textures;
        if (!recipe) return;

        this.use(key, recipe);
        if (this.shelved.has(recipe)) this.bake(key, recipe);
        if (this.textures.has(recipe)) {
            const textures = this.textures.get(recipe);
            if (textures) give(textures);
            return;
        }
        this.bake(key, recipe);
        this.baking.get(recipe)?.waiting.push(give);
    }

    private createStandard(
        key: MaterialKey,
        spec: StandardSpec,
        { motion, bySea, laid }: { motion: Motion; bySea: boolean; laid: boolean },
    ): SurfaceMaterial | PhysicalSurfaceMaterial {
        const { clearcoat, iridescence } = spec;
        const material =
            clearcoat || iridescence
                ? new PhysicalSurfaceMaterial(spec, this.shared, motion, bySea)
                : new SurfaceMaterial(spec, this.shared, motion, bySea);
        if (laid) layOver(material, key, this.shared);
        material.color.set(spec.color ?? 0xffffff);
        material.roughness = spec.roughness ?? 1;
        material.metalness = spec.metalness ?? 0;
        if (material instanceof PhysicalSurfaceMaterial) {
            if (clearcoat) {
                material.clearcoat = clearcoat.amount;
                material.clearcoatRoughness = clearcoat.roughness;
            }
            if (iridescence) {
                material.iridescence = iridescence.amount;
                [material.iridescenceThicknessMinimum, material.iridescenceThicknessMaximum] = iridescence.thickness;
            }
        }
        if (spec.thin) material.side = DoubleSide;
        if (spec.cutout) {
            material.alphaTest = 0.5;
            material.side = DoubleSide;
            material.alphaToCoverage = true;
        }
        if (spec.film) {
            material.opacityNode = filmCover();
            material.alphaToCoverage = true;
        }
        this.paint(key, spec, ({ map, normalMap, roughnessMap }) => {
            material.map = map;
            material.normalMap = normalMap ?? null;
            material.roughnessMap = roughnessMap ?? null;
            material.normalScale.setScalar(spec.normalScale ?? 1);
            material.needsUpdate = true;
        });
        return material;
    }

    private createEmissive(key: MaterialKey, spec: EmissiveSpec, motion: Motion): HazedMaterial {
        if (spec.ontoBedroom) void showBedroom(this.shared, this.anisotropy);
        const material = new HazedMaterial(
            this.shared,
            { color: new Color(spec.color).multiplyScalar(spec.luminance) },
            { fan: spec.fan, motion, lava: spec.lava, afar: spec.afar, ontoBedroom: spec.ontoBedroom },
        );
        this.paint(key, spec, ({ map }) => {
            material.map = map;
            material.needsUpdate = true;
        });
        return material;
    }

    private registerDaylight(spec: EmissiveSpec, material: HazedMaterial): HazedMaterial {
        if (spec.daylight)
            this.daylightGlows.push({ base: material.color.clone(), show: (color) => material.color.copy(color) });
        return material;
    }
}

/**
 * Glass: a glossy surface seen through, lit and hazed as every surface is. A floor of glass turns from clear
 * to a mirror as the look glances, as the light it gives back grows (Schlick's approximation).
 */
const createGlass = (spec: GlassSpec, shared: SharedUniforms, motion: Motion, bySea: boolean): SurfaceMaterial => {
    const glass = new SurfaceMaterial({ kind: 'standard', reflection: spec.reflection }, shared, motion, bySea);
    glass.color.set(spec.color);
    glass.roughness = 0.05;
    glass.metalness = 0;
    glass.transparent = true;
    glass.opacity = spec.opacity;
    if (spec.reflection) {
        const facing = clamp(abs(dot(normalView, normalize(positionView.negate()))), 0, 1);
        glass.opacityNode = mix(float(spec.opacity), float(0.92), pow(facing.oneMinus(), 5));
    }
    glass.depthWrite = spec.overSky === true;
    glass.side = DoubleSide;
    if (spec.drains) glass.positionNode = drainedPosition(shared);
    return glass;
};
