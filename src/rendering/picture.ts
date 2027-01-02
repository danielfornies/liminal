import { typedKeys } from '../shared/objects';
import type { Drawing } from './OpeningWatch';
import {
    defaultEdges,
    defaultFieldOfView,
    defaultLampShadows,
    defaultResolution,
    type EdgeLevel,
    type FieldOfView,
    fieldsOfView,
    isEdgeLevel,
    isLampShadowLevel,
    isQualityLevel,
    isResolutionLevel,
    type LampShadowLevel,
    type QualityLevel,
    type ResolutionLevel,
} from './quality';

/** How the player has the picture drawn, chosen in the graphics menu (`ui/GraphicsMenu.ts`). */
export type PictureSettings = {
    quality: QualityLevel;
    /** The most pixels drawn a frame, apart from quality. */
    resolution: ResolutionLevel;
    edges: EdgeLevel;
    lampShadows: LampShadowLevel;
    /** What a phone or a tablet is drawn to with. A computer always has the fast one. */
    engine: Engine;
    /** Whether what is out of focus, and the edges of the view, go soft (`LensBlur.ts`, `filmGrade.ts`). */
    blur: boolean;
    /** Whether the view bends as through the dreamer's own eye (`DreamLens.ts`). */
    lens: boolean;
    fieldOfView: FieldOfView;
};

/**
 * The ways a phone or a tablet can be drawn to, by what the player calls them. Each takes more memory than the one before.
 * WebGPU takes about half the time WebGL does.
 */
export const engines = { light: 'plain', steady: 'webgl', fast: 'webgpu' } as const satisfies Record<string, Drawing>;

export type Engine = keyof typeof engines;

const isEngine = (value: string | null): value is Engine => typedKeys(engines).some((engine) => engine === value);

export const engineOf = (drawing: Drawing): Engine =>
    typedKeys(engines).find((engine) => engines[engine] === drawing) ?? 'light';

const storageKeys = {
    quality: 'liminal.quality',
    resolution: 'liminal.resolution',
    edges: 'liminal.edges',
    lampShadows: 'liminal.lampShadows',
    engine: 'liminal.engine',
    blur: 'liminal.blur',
    lens: 'liminal.lens',
    fieldOfView: 'liminal.fieldOfView',
} as const satisfies Partial<Record<keyof PictureSettings, string>>;

/**
 * The picture as the player last had it. Only a phone or a tablet, whose screen is always the same, keeps its resolution: on a
 * computer every visit starts at the default one.
 */
export const storedPicture = (
    usualQuality: QualityLevel,
    keepsResolution: boolean,
    usualEngine: Engine,
): PictureSettings => {
    const quality = localStorage.getItem(storageKeys.quality);
    const resolution = localStorage.getItem(storageKeys.resolution);
    const edges = localStorage.getItem(storageKeys.edges);
    const lampShadows = localStorage.getItem(storageKeys.lampShadows);
    const engine = localStorage.getItem(storageKeys.engine);
    const fieldOfView = localStorage.getItem(storageKeys.fieldOfView);
    return {
        quality: isQualityLevel(quality) ? quality : usualQuality,
        resolution: keepsResolution && isResolutionLevel(resolution) ? resolution : defaultResolution,
        edges: isEdgeLevel(edges) ? edges : defaultEdges,
        lampShadows: isLampShadowLevel(lampShadows) ? lampShadows : defaultLampShadows,
        engine: isEngine(engine) ? engine : usualEngine,
        blur: localStorage.getItem(storageKeys.blur) !== 'off',
        lens: localStorage.getItem(storageKeys.lens) !== 'off',
        fieldOfView: fieldsOfView.find((degrees) => String(degrees) === fieldOfView) ?? defaultFieldOfView,
    };
};

/** Remembers the picture for the next visit. */
export const keepPicture = ({
    quality,
    resolution,
    edges,
    lampShadows,
    engine,
    blur,
    lens,
    fieldOfView,
}: PictureSettings): void => {
    localStorage.setItem(storageKeys.quality, quality);
    localStorage.setItem(storageKeys.resolution, resolution);
    localStorage.setItem(storageKeys.edges, edges);
    localStorage.setItem(storageKeys.lampShadows, lampShadows);
    localStorage.setItem(storageKeys.engine, engine);
    localStorage.setItem(storageKeys.blur, blur ? 'on' : 'off');
    localStorage.setItem(storageKeys.lens, lens ? 'on' : 'off');
    localStorage.setItem(storageKeys.fieldOfView, String(fieldOfView));
};
