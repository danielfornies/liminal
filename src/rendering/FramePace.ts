import { clamp } from '../shared/math';

/** Milliseconds between two pictures at sixty a second, as on most screens. */
const usualPeriod = 1000 / 60;

export const paceConfig = {
    /** The share of the time between two pictures that may be filled: the rest is the browser's own, and what a guess is out by. */
    filled: 0.8,
    /** The least share of the work laid out for a frame that is done however little time there is, or rooms would never come. */
    leastWork: 0.3,
    /** Seconds of walking looked back on to tell whether pictures come late. */
    watched: 4,
    /** A picture is late this many times the screen's own time after the last, or a sixtieth of a second's where it is faster. */
    late: 1.3,
    /** The share of late pictures that is too many. Fewer are work of the page's own, which a smaller picture would not help. */
    lateShare: 0.35,
    /** The resolutions the picture may be drawn at, as shares of the preset's own. */
    sharpness: [0.7, 0.85, 1, 1.2, 1.4],
    /** Seconds of walking without a late stretch before a machine is trusted with a sharper picture next time. */
    trustedAfter: 120,
} as const;

/** A gap longer than this many milliseconds is a page put away or a machine asleep, and says nothing of its pace. */
const longestGap = 250;

/** The next sharpness from `from`, `by` steps on, or the last there is that way. */
export const sharpnessFrom = (from: number, by: number): number => {
    const { sharpness } = paceConfig;
    const nearest = sharpness.reduce(
        (best, each, index) => (Math.abs(each - from) < Math.abs(sharpness[best] - from) ? index : best),
        0,
    );
    return sharpness[clamp(nearest + by, 0, sharpness.length - 1)];
};

/**
 * Fits what a frame does to the machine it runs on, by how long its frames take rather than by what it calls itself.
 *
 * Whatever is left over once a frame is simulated and drawn goes to the work that can wait: rooms, the light in them, the
 * land far off. A machine with time to spare does all that is laid out for it, and a slower one less of it at a time.
 *
 * Where it is the graphics card that comes late, the picture is drawn smaller there and then. It is only ever made sharper
 * for the next dream, by whoever keeps `trusted`: some browsers never give back what a picture of another size took.
 */
export class FramePace {
    /** Milliseconds a frame takes besides the work that can wait. */
    private needed = 0;
    private watchedSeconds = 0;
    private frames = 0;
    private lateFrames = 0;
    private busy = 0;
    private steadySeconds = 0;
    private isTrusted = false;

    /**
     * @param period Milliseconds between two pictures on this screen with nothing else to do (see {@link screenPeriod}).
     * @param sharpness The share of the preset's resolution the picture is drawn at to begin with.
     * @param heard Hears a new sharpness to draw at from now on, and once the machine has kept up long enough to try more.
     */
    constructor(
        private readonly period: number,
        private sharpness: number,
        private readonly heard: { resharpen: (sharpness: number) => void; trusted: (sharpness: number) => void },
    ) {}

    /**
     * The share of the work laid out for a frame, `planned` milliseconds in all, that there is time for before the next
     * picture is due: on a fast screen the first the frame can make, though never past a sixtieth of a second.
     */
    share(planned: number): number {
        const { filled, leastWork } = paceConfig;
        const least = this.needed + planned * leastWork;
        let due = this.period;
        while (due * filled < least && due + this.period < usualPeriod * 1.1) due += this.period;
        return clamp((due * filled - this.needed) / planned, leastWork, 1);
    }

    /**
     * Notes a frame that came `gap` milliseconds after the last and kept the page busy for `spent`, `waiting` of them on
     * work that can wait.
     */
    note(gap: number, spent: number, waiting: number): void {
        if (gap > longestGap) return;

        this.needed += (Math.max(0, spent - waiting) - this.needed) * 0.1;
        this.watchedSeconds += gap / 1000;
        this.frames++;
        if (gap > Math.max(this.period, usualPeriod) * paceConfig.late) this.lateFrames++;
        this.busy += spent;
        if (this.watchedSeconds >= paceConfig.watched) this.lookBack();
    }

    private lookBack(): void {
        const { lateShare, trustedAfter } = paceConfig;
        const isLate = this.lateFrames > this.frames * lateShare;
        // A page busy itself most of the time would not be helped by a smaller picture.
        const isDrawing = this.busy < this.watchedSeconds * 1000 * 0.6;
        this.steadySeconds = isLate ? 0 : this.steadySeconds + this.watchedSeconds;
        this.watchedSeconds = 0;
        this.frames = 0;
        this.lateFrames = 0;
        this.busy = 0;
        const smaller = sharpnessFrom(this.sharpness, -1);
        if (isLate && isDrawing && smaller < this.sharpness) {
            this.sharpness = smaller;
            this.heard.resharpen(smaller);
        } else if (this.steadySeconds >= trustedAfter && !this.isTrusted) {
            this.isTrusted = true;
            this.heard.trusted(this.sharpness);
        }
    }
}

/** The screen's own time between pictures, in milliseconds, from the gaps between frames with little to do. */
export const periodOf = (gaps: readonly number[]): number => {
    const sorted = [...gaps].sort((a, b) => a - b);
    // The middle one: a gap now and then is long for want of the page, and the one after it short.
    return sorted.length ? clamp(sorted[sorted.length >> 1], 1000 / 144, 1000 / 30) : usualPeriod;
};

/** Times the screen over the next frames, while the page has nothing to draw. */
export const screenPeriod = (frames = 24): Promise<number> =>
    new Promise((resolve) => {
        const gaps: number[] = [];
        let last: number | undefined;
        const time = (now: number) => {
            if (last !== undefined) gaps.push(now - last);
            last = now;
            if (gaps.length < frames) requestAnimationFrame(time);
            else resolve(periodOf(gaps));
        };
        requestAnimationFrame(time);
        // A page out of sight is given no frames.
        setTimeout(() => resolve(periodOf(gaps)), 1500);
    });
