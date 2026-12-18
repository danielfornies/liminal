/** Render settings traded against frame rate. */
export type QualityPreset = {
    pixelRatioMax: number;
    /**
     * The most pixels drawn a frame, whatever the window's size: a big or dense screen renders a little softer
     * rather than paying for every one of its pixels, since the cost of a frame follows their number.
     */
    maxPixels: number;
    shadowMapSize: number;
    ambientOcclusion: boolean;
    msaaSamples: number;
    /** Reflection resolution as a fraction of the screen's. */
    reflectionScale: number;
    /** Point lights following the nearest fixtures. Changing it recompiles every material. */
    pointLights: number;
    /** Scales the segments of curved geometry: chair legs, pipes, lamps. Applies to chunks built after a change. */
    geometryDetail: number;
    /** The share of each kind of particle's motes drawn: rain, dust, steam. Applies after a reload. */
    particles: number;
};

export const qualityPresets = {
    high: {
        pixelRatioMax: 1.5,
        maxPixels: 2560 * 1440,
        shadowMapSize: 4096,
        ambientOcclusion: true,
        msaaSamples: 4,
        reflectionScale: 0.5,
        pointLights: 8,
        geometryDetail: 1,
        particles: 1,
    },
    medium: {
        pixelRatioMax: 1.25,
        maxPixels: 1920 * 1080,
        shadowMapSize: 2048,
        ambientOcclusion: true,
        msaaSamples: 2,
        reflectionScale: 0.4,
        pointLights: 6,
        geometryDetail: 0.75,
        particles: 0.75,
    },
    low: {
        pixelRatioMax: 1,
        maxPixels: 1280 * 900,
        shadowMapSize: 1024,
        ambientOcclusion: false,
        msaaSamples: 0,
        reflectionScale: 0.3,
        pointLights: 4,
        geometryDetail: 0.5,
        particles: 0.5,
    },
} as const satisfies Record<string, QualityPreset>;

export type QualityLevel = keyof typeof qualityPresets;

const qualityLevels = ['high', 'medium', 'low'] as const satisfies readonly QualityLevel[];

export const isQualityLevel = (value: string | null): value is QualityLevel =>
    qualityLevels.some((level) => level === value);

export const nextQualityLevel = (level: QualityLevel): QualityLevel =>
    qualityLevels[(qualityLevels.indexOf(level) + 1) % qualityLevels.length];

/** No coarser than this, however big the window: below it the picture breaks into blocks. */
const minimumPixelRatio = 0.5;

/** The pixel ratio to draw a `width` × `height` window at (CSS pixels): the screen's, within the preset's limits. */
export const renderPixelRatio = (
    preset: QualityPreset,
    devicePixelRatio: number,
    width: number,
    height: number,
): number => {
    const withinBudget = Math.sqrt(preset.maxPixels / Math.max(1, width * height));
    return Math.max(minimumPixelRatio, Math.min(devicePixelRatio, preset.pixelRatioMax, withinBudget));
};
