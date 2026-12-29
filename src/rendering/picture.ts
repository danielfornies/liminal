import {
    defaultFieldOfView,
    defaultResolution,
    type FieldOfView,
    fieldsOfView,
    isQualityLevel,
    type QualityLevel,
    type ResolutionLevel,
} from './quality';

/** How the player has the picture drawn, chosen in the graphics menu (`ui/GraphicsMenu.ts`). */
export type PictureSettings = {
    quality: QualityLevel;
    /** The most pixels drawn a frame, apart from quality. */
    resolution: ResolutionLevel;
    /** Whether what is out of focus, and the edges of the view, go soft (`LensBlur.ts`, `filmGrade.ts`). */
    blur: boolean;
    fieldOfView: FieldOfView;
};

const storageKeys = {
    quality: 'liminal.quality',
    blur: 'liminal.blur',
    fieldOfView: 'liminal.fieldOfView',
} as const satisfies Partial<Record<keyof PictureSettings, string>>;

/** The picture as the player last had it, but for the resolution: every visit starts at the default one. */
export const storedPicture = (usualQuality: QualityLevel): PictureSettings => {
    const quality = localStorage.getItem(storageKeys.quality);
    const fieldOfView = localStorage.getItem(storageKeys.fieldOfView);
    return {
        quality: isQualityLevel(quality) ? quality : usualQuality,
        resolution: defaultResolution,
        blur: localStorage.getItem(storageKeys.blur) !== 'off',
        fieldOfView: fieldsOfView.find((degrees) => String(degrees) === fieldOfView) ?? defaultFieldOfView,
    };
};

/** Remembers the picture for the next visit. */
export const keepPicture = ({ quality, blur, fieldOfView }: PictureSettings): void => {
    localStorage.setItem(storageKeys.quality, quality);
    localStorage.setItem(storageKeys.blur, blur ? 'on' : 'off');
    localStorage.setItem(storageKeys.fieldOfView, String(fieldOfView));
};
