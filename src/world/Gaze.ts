import { dreamerConfig } from '../design/dreamer';
import type { Motif, Sight, Tone } from '../types/dreamer';
import type { Vec2 } from '../types/geometry';

/** Where the eyes are and which way they look: `yaw` 0 looks down -z, `pitch` above the horizon. */
export type Look = { eye: Vec2; yaw: number; pitch: number };

/** The difference between two headings, in radians from 0 to pi. */
const turnBetween = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/**
 * What holds the dreamer's eye: the sight with a tone nearest the middle of the view, close enough to see
 * well and not behind a wall. Once it has been held for `dreamerConfig.gaze.settleSeconds`, every moment
 * more counts as time spent looking at its tone. A passing glance counts for nothing.
 */
export class Gaze {
    private held?: { sight: Sight; seconds: number };

    /**
     * @param inSight Whether nothing solid stands between the eye and a point on the floor plane: asked once
     * for each sight the eye comes to rest on.
     */
    constructor(private readonly inSight: (from: Vec2, to: Vec2) => boolean) {}

    /**
     * What is looked at these `deltaSeconds`, its tone, what it is and for how many seconds it has counted, once
     * the eye has rested on it long enough; otherwise nothing.
     */
    update(
        deltaSeconds: number,
        look: Look,
        sights: Iterable<Sight>,
    ): { tone: Tone; motif?: Motif; seconds: number } | undefined {
        const sight = this.aimedAt(look, sights);
        if (!sight) {
            this.held = undefined;
            return undefined;
        }
        if (this.held?.sight !== sight) {
            this.held = this.inSight(look.eye, sight.position) ? { sight, seconds: 0 } : undefined;
            return undefined;
        }
        this.held.seconds += deltaSeconds;
        const { tone, motif } = sight;
        const seconds = this.held.seconds - dreamerConfig.gaze.settleSeconds;
        return tone && seconds >= 0 ? { tone, motif, seconds } : undefined;
    }

    /** The sight with a tone the eye is turned to, the one nearest the middle of the view. */
    private aimedAt({ eye, yaw, pitch }: Look, sights: Iterable<Sight>): Sight | undefined {
        const { nearest, furthest, slack, steepest } = dreamerConfig.gaze;
        if (Math.abs(pitch) > steepest) return undefined;

        let best: Sight | undefined;
        let bestTurn = Number.POSITIVE_INFINITY;
        for (const sight of sights) {
            if (!sight.tone) continue;

            const [dx, dz] = [sight.position[0] - eye[0], sight.position[1] - eye[1]];
            const distance = Math.hypot(dx, dz);
            if (distance < nearest || distance > furthest + sight.radius) continue;

            const turn = turnBetween(Math.atan2(-dx, -dz), yaw);
            if (turn < Math.atan2(sight.radius + slack, distance) && turn < bestTurn) {
                best = sight;
                bestTurn = turn;
            }
        }
        return best;
    }
}
