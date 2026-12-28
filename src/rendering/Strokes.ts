/**
 * Counts what comes into the world or leaves it in a single frame, such as a room or its light, and how near the player the
 * nearest of it was, for the view to show it slowly (see `Arrivals`).
 */
export class Strokes {
    count = 0;
    private nearest = Number.POSITIVE_INFINITY;

    /** Something came or went at a stroke, `metres` from the player. */
    note(metres: number): void {
        this.count++;
        this.nearest = Math.min(this.nearest, metres);
    }

    /** How many metres off the nearest stroke was since this was last asked. */
    takeNearest(): number {
        const { nearest } = this;
        this.nearest = Number.POSITIVE_INFINITY;
        return nearest;
    }
}
