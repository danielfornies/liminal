import type { Tenure } from '../shared/WorkerPool';
import type { Drawing } from './OpeningWatch';

/** Render settings traded against frame rate. */
export type QualityPreset = {
    pixelRatioMax: number;
    /** The most pixels the preset draws a frame, whatever the resolution chosen (see {@link resolutionBudgets}). */
    maxPixels: number;
    shadowMapSize: number;
    ambientOcclusion: boolean;
    /** Whether the strongest lamps throw small shadows past furniture (see `ContactShadows`). */
    contactShadows: boolean;
    /** How many of the strongest lamps throw soft shadows across their room (see `LampShadows`). Applies after a reload. */
    lampShadows: 0 | 1 | 2;
    /**
     * The samples each pixel of the scene is drawn in, or 0 for one and no more (see {@link EdgeLevel}). WebGPU knows only
     * four. Applies after a reload.
     */
    msaaSamples: number;
    /** Reflection resolution as a fraction of the screen's. */
    reflectionScale: number;
    /** Point lights following the nearest fixtures, `lampCount` at most. Applies after a reload. */
    pointLights: number;
    /**
     * Scales the segments of curved geometry (chair legs, pipes, lamps) and the fineness of sculpted forms.
     * From 1 up, props also draw their finest parts: screws, seams, labels. Applies to chunks built after a
     * change.
     */
    geometryDetail: number;
    /**
     * How many times finer than its recipe's own size each material's textures are baked, up to 1024 texels a
     * side: walls, floors and woods stay sharp close to. The bake takes, and the textures hold, about its square
     * as much. Below 1, they are halved once baked. Applies after a reload.
     */
    textureDetail: number;
    /** The share of each kind of particle's motes drawn: rain, dust, steam. Applies after a reload. */
    particles: number;
    /**
     * How far, in chunks, rough stand-ins carry the world on past the built chunks into the haze. Applies
     * after a reload.
     */
    standInRadius: number;
    /** Chunks from the player the ways over the clouds are drawn out to, past everything else. */
    farWayRadius: number;
    /** Texels across the pools' simulated water round the player, 6 cm each. Applies after a reload. */
    waterTexels: number;
    /** Steps each ray takes through a sea of cloud (see `CloudSea`). Applies after a reload. */
    cloudSteps: number;
    /** Steps each ray takes through air that catches the sun (see `SunShafts`). Applies after a reload. */
    shaftSteps: number;
    /**
     * Texels along each side of the capture of the room the nearest mirror shows (see `MirrorProbe`); 0 leaves
     * mirrors showing nothing. Applies after a reload.
     */
    mirrorTexels: number;
    /**
     * Texels along each side of the capture each room's glossy surfaces mirror (see `RoomSheens`); 0 leaves them
     * three.js's studio. Applies after a reload.
     */
    sheenTexels: number;
    /**
     * The most workers that bake textures, and that draw chunks, at once. Each holds the code and what it works on, tens
     * of megabytes and more, so fewer take longer to open a dream and leave it more room. They stay as long as the
     * dream unless they have a `tenure`. Another plans what is ahead (`world/PlanAhead.ts`), or where it does not plan
     * `apart`, the one that draws chunks. Applies after a reload.
     */
    workers: { textures: number; chunks: number; plansApart: boolean; tenure?: Record<'textures' | 'chunks', Tenure> };
};

export const qualityPresets = {
    high: {
        pixelRatioMax: 1.5,
        maxPixels: Number.POSITIVE_INFINITY,
        shadowMapSize: 4096,
        ambientOcclusion: true,
        contactShadows: true,
        lampShadows: 2,
        msaaSamples: 4,
        reflectionScale: 0.5,
        pointLights: 8,
        geometryDetail: 1.5,
        textureDetail: 1.5,
        particles: 1,
        standInRadius: 10,
        farWayRadius: 16,
        waterTexels: 256,
        cloudSteps: 72,
        shaftSteps: 20,
        mirrorTexels: 128,
        sheenTexels: 128,
        workers: { textures: 6, chunks: 3, plansApart: true },
    },
    medium: {
        pixelRatioMax: 1.25,
        maxPixels: 1920 * 1080,
        shadowMapSize: 2048,
        ambientOcclusion: true,
        contactShadows: true,
        lampShadows: 2,
        msaaSamples: 2,
        reflectionScale: 0.4,
        pointLights: 6,
        geometryDetail: 1,
        textureDetail: 1,
        particles: 0.75,
        standInRadius: 8,
        farWayRadius: 14,
        waterTexels: 256,
        cloudSteps: 48,
        shaftSteps: 16,
        mirrorTexels: 96,
        sheenTexels: 64,
        workers: { textures: 6, chunks: 3, plansApart: true },
    },
    low: {
        pixelRatioMax: 1,
        maxPixels: 1280 * 900,
        shadowMapSize: 1024,
        ambientOcclusion: false,
        contactShadows: false,
        lampShadows: 0,
        msaaSamples: 0,
        reflectionScale: 0.3,
        pointLights: 4,
        geometryDetail: 0.5,
        textureDetail: 1,
        particles: 0.5,
        standInRadius: 8,
        farWayRadius: 11,
        waterTexels: 192,
        cloudSteps: 28,
        shaftSteps: 10,
        mirrorTexels: 0,
        sheenTexels: 0,
        workers: { textures: 6, chunks: 3, plansApart: true },
    },
} as const satisfies Record<string, QualityPreset>;

export type QualityLevel = keyof typeof qualityPresets;

export const qualityLevels = ['high', 'medium', 'low'] as const satisfies readonly QualityLevel[];

export const isQualityLevel = (value: string | null): value is QualityLevel =>
    qualityLevels.some((level) => level === value);

/**
 * The most pixels drawn a frame at each resolution, whatever the window's size. A frame's cost follows the
 * number of its pixels, so a big or dense screen renders a little softer and the browser scales it up; the
 * film grade's soft lens and dither hide most of the difference. `full` leaves it to the quality's own limits.
 */
export const resolutionBudgets = {
    '1080p': 1920 * 1080,
    '1440p': 2560 * 1440,
    full: Number.POSITIVE_INFINITY,
} as const satisfies Record<string, number>;

export type ResolutionLevel = keyof typeof resolutionBudgets;

export const defaultResolution: ResolutionLevel = '1080p';

export const resolutionLevels = ['1080p', '1440p', 'full'] as const satisfies readonly ResolutionLevel[];

export const isResolutionLevel = (value: string | null): value is ResolutionLevel =>
    resolutionLevels.some((level) => level === value);

/** No coarser than this, however big the window: below it the picture breaks into blocks. */
const minimumPixelRatio = 0.5;

/**
 * How the stair-steps along edges are smoothed: as the quality has it, not at all, in the finished picture (`light`), or by
 * drawing the scene in four samples a pixel (`fine`), which alone keeps what is thinner than a pixel whole.
 */
export const edgeLevels = ['auto', 'off', 'light', 'fine'] as const;

export type EdgeLevel = (typeof edgeLevels)[number];

export const defaultEdges = 'auto' satisfies EdgeLevel;

export const isEdgeLevel = (value: string | null): value is EdgeLevel => edgeLevels.some((level) => level === value);

/** The samples a pixel the scene is drawn in, for someone who wants edges so. */
export const samplesFor = ({ msaaSamples }: Pick<QualityPreset, 'msaaSamples'>, edges: EdgeLevel): number =>
    ({ auto: msaaSamples, off: 0, light: 0, fine: 4 })[edges];

/**
 * The pixel ratio a phone or a tablet is drawn at, at most, at each resolution: its screen is dense, and a pixel for each CSS
 * pixel is a blur.
 */
const handheldPixelRatios = {
    '1080p': 1.5,
    '1440p': 2,
    full: Number.POSITIVE_INFINITY,
} as const satisfies Record<ResolutionLevel, number>;

/**
 * A phone's browser closes a page whose workers hold too much together, which happens as a dream opens. In Safari one that
 * bakes all a dream opens with is left holding up to 200 MB, and one that draws or plans takes near a hundred before it has
 * done anything.
 */
const handheldWorkers = {
    textures: 1,
    chunks: 1,
    plansApart: false,
    // One that draws and plans is slow until it has warmed up, and is told the whole plan, so it stays for more.
    tenure: { textures: { answers: 8, idleSeconds: 5 }, chunks: { answers: 40, idleSeconds: 5 } },
} as const satisfies QualityPreset['workers'];

/** For a phone that cannot hold even the lowest level: half the texels along each side, and as little else as goes. */
const plain: QualityPreset = {
    ...qualityPresets.low,
    pixelRatioMax: handheldPixelRatios[defaultResolution],
    maxPixels: 640 * 1000,
    shadowMapSize: 512,
    textureDetail: 0.5,
    particles: 0.25,
    standInRadius: 4,
    workers: handheldWorkers,
};

/**
 * The preset of a level on a phone or a tablet. Its `maxPixels` still holds unless the player asks for a finer `resolution`, so
 * a large tablet draws no more than a desktop does. At the lowest, textures are halved, since a phone's browser closes a page that holds as many as a desktop's may.
 * One that lost its dreams all the same is drawn to `plain`, whatever the level (`OpeningWatch.ts`).
 *
 * On WebGPU four samples a pixel cost a phone next to no time, so it has them even at the lowest.
 */
export const inHand = (
    level: QualityLevel,
    drawing: Drawing = 'webgpu',
    resolution: ResolutionLevel = defaultResolution,
): QualityPreset => {
    if (drawing === 'plain') return plain;

    const preset = qualityPresets[level];
    return {
        ...preset,
        pixelRatioMax: Math.max(preset.pixelRatioMax, handheldPixelRatios[resolution]),
        maxPixels:
            resolution === defaultResolution
                ? preset.maxPixels
                : Math.max(preset.maxPixels, resolutionBudgets[resolution]),
        msaaSamples: drawing === 'webgpu' ? 4 : preset.msaaSamples,
        textureDetail: level === 'low' ? 0.5 : preset.textureDetail,
        // What they cost a phone is not known yet, so they wait to be asked for.
        lampShadows: 0,
        workers: handheldWorkers,
    };
};

/** Whether the strongest lamps throw soft shadows across their room: as the quality has it, always or never. */
export const lampShadowLevels = ['auto', 'on', 'off'] as const;

export type LampShadowLevel = (typeof lampShadowLevels)[number];

export const defaultLampShadows = 'auto' satisfies LampShadowLevel;

export const isLampShadowLevel = (value: string | null): value is LampShadowLevel =>
    lampShadowLevels.some((level) => level === value);

/** How many lamps throw such shadows, for someone who wants them so: one at least where they are asked for. */
export const lampShadowsFor = (
    { lampShadows }: Pick<QualityPreset, 'lampShadows'>,
    chosen: LampShadowLevel,
): QualityPreset['lampShadows'] => {
    if (chosen === 'auto') return lampShadows;

    return chosen === 'off' ? 0 : lampShadows || 1;
};

/** The vertical fields of view to choose from, in degrees. On a wide screen 72 takes in about 104 from side to side. */
export const fieldsOfView = [60, 66, 72, 78, 84, 90] as const;

export type FieldOfView = (typeof fieldsOfView)[number];

export const defaultFieldOfView = 72 satisfies FieldOfView;

/** The least the view takes in from side to side, in degrees. */
const narrowestView = 60;

/** The tangent of half an angle of so many degrees. */
const halfTangent = (degrees: number): number => Math.tan((degrees * Math.PI) / 360);

/**
 * The vertical field of view, in degrees, of a phone or a tablet at an `aspect` of width to height: taller held upright, or it
 * looks down a tube. The one `chosen` widens or narrows it as much as it does a wide window's.
 */
export const fieldOfViewAt = (aspect: number, chosen: FieldOfView = defaultFieldOfView): number => {
    const usual = Math.max(halfTangent(defaultFieldOfView), halfTangent(narrowestView) / aspect);
    const wider = halfTangent(chosen) / halfTangent(defaultFieldOfView);
    return (Math.atan(usual * wider) * 360) / Math.PI;
};

/**
 * The pixel ratio to draw a `width` × `height` window at (CSS pixels): the screen's, within the preset's
 * limits and the resolution's budget.
 */
export const renderPixelRatio = (
    preset: QualityPreset,
    resolution: ResolutionLevel,
    devicePixelRatio: number,
    width: number,
    height: number,
    sharpness = 1,
): number => {
    const finer = Math.max(1, sharpness);
    const budget = Math.min(preset.maxPixels * finer ** 2, resolutionBudgets[resolution]);
    const withinBudget = Math.sqrt(budget / Math.max(1, width * height));
    return Math.max(
        minimumPixelRatio,
        Math.min(devicePixelRatio, preset.pixelRatioMax * finer, withinBudget) * Math.min(1, sharpness),
    );
};
