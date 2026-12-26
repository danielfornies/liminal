/** Recordings of thunder, served from `public/sounds/thunder/`: CC0, credited in its `CREDITS.md`. */
export const thunderRecordings = {
    near: [
        'thunder-close-cannon',
        'thunder-close-clap',
        'thunder-close-tearing',
        'thunder-close-toronto',
        'thunder-close-dry',
        'thunder-close-rolling',
    ],
    far: ['thunder-far-1', 'thunder-far-2', 'thunder-far-3'],
} as const;

/** Whether a strike cracks, or is so far off that it only rumbles. */
export type ThunderDistance = keyof typeof thunderRecordings;

export type NearThunder = (typeof thunderRecordings)['near'][number];
