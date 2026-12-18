/** Render settings traded against frame rate. */
export type QualityPreset = {
    pixelRatioMax: number;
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
