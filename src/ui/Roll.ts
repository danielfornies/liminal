/** How the credits roll: pixels a second, and the seconds they rest before they begin, after a hand moves them, and at the end. */
export const rolling = { speed: 60, before: 2.5, afterTouch: 3, atEnd: 5 } as const;

/** A frame longer than this, in seconds, rolls no further. */
const longestFrame = 0.1;

type Scrolled = Pick<HTMLElement, 'scrollTop' | 'scrollHeight' | 'clientHeight'>;

/**
 * Words that roll slowly up the view, as at the end of a film. Whoever scrolls them, by wheel, thumb, key or pad, has them in
 * hand: they roll on from there once left alone.
 */
export class Roll {
    /** How far it has rolled. The view itself keeps whole pixels only. */
    private position = 0;
    private rest: number = rolling.before;
    private last?: number;
    private frame?: number;

    /**
     * @param isHeld Whether the words stay where they are for now, as while one of them is being read.
     * @param ended Hears once that the last of them has been up for a while.
     */
    constructor(
        private readonly view: Scrolled,
        private readonly isHeld: () => boolean,
        private readonly ended: () => void,
    ) {}

    start(): void {
        this.stop();
        this.position = this.view.scrollTop;
        this.rest = rolling.before;
        this.frame = requestAnimationFrame(this.tick);
    }

    stop(): void {
        if (this.frame !== undefined) cancelAnimationFrame(this.frame);
        this.frame = undefined;
        this.last = undefined;
    }

    /** Leaves the words where they are for a moment, as a finger comes down on them. */
    pause(): void {
        this.rest = Math.max(this.rest, rolling.afterTouch);
    }

    private readonly tick = (milliseconds: number): void => {
        const seconds = Math.min(longestFrame, (milliseconds - (this.last ?? milliseconds)) / 1000);
        this.last = milliseconds;
        this.frame = requestAnimationFrame(this.tick);
        this.step(seconds);
    };

    private step(seconds: number): void {
        const { view } = this;
        const end = view.scrollHeight - view.clientHeight;
        if (Math.abs(view.scrollTop - this.position) > 1.5) {
            this.position = view.scrollTop;
            this.pause();
        }
        if (this.isHeld()) return;

        this.rest -= seconds;
        if (this.rest > 0) return;

        if (this.position >= end - 1) {
            this.stop();
            this.ended();
            return;
        }
        this.position = Math.min(end, this.position + rolling.speed * seconds);
        view.scrollTop = this.position;
        if (this.position >= end - 1) this.rest = rolling.atEnd;
    }
}
