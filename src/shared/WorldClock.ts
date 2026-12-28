import { clamp } from './math';

/** The longest step the world is ever taken on at once: any longer and the player could pass through a wall. */
const longestStep = 0.05;
/** The most steps between two pictures. Slower than this many can make up for, the world slows down with the pictures. */
const mostSteps = 4;
/** How many frames are looked back on for the usual gap between two, and how many times that a frame may make up for. */
const watchedFrames = 5;
const leeway = 1.5;

/**
 * Keeps the world to its own time however slowly its pictures come: a gap between two that is too long for one step is
 * taken in several. Only a machine that is slow frame after frame is made up for. After a single long frame, as when a
 * tab comes back or a shader is compiled, the world goes on from where it was, and nobody is thrown forward.
 */
export class WorldClock {
    private gaps: number[] = [];

    /** The steps, in seconds, to take the world on by at a frame that comes `gap` seconds after the last. */
    stepsOver(gap: number): number[] {
        this.gaps = [...this.gaps, gap].slice(-watchedFrames);
        const usual = [...this.gaps].sort((a, b) => a - b)[(this.gaps.length - 1) >> 1];
        const seconds = Math.min(gap, clamp(usual * leeway, longestStep, longestStep * mostSteps));
        const steps = Math.max(1, Math.ceil(seconds / longestStep - 1e-9));
        return new Array<number>(steps).fill(seconds / steps);
    }
}
