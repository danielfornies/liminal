import type { Vec2 } from '../types/geometry';

/** A labyrinth's measures in metres: how far its outermost round reaches, from one round to the next, and the open round at its heart. */
export type LabyrinthSize = { radius: number; pitch: number; heart: number };

/**
 * The way through a labyrinth of seven rounds about its heart, in from its mouth: `[off the axis, out along it]`. It is
 * the old Cretan pattern, in which no two turnings cross.
 */
export const labyrinthWay = ({ radius: reach, pitch, heart }: LabyrinthSize): Vec2[] => {
    const [inner, outer] = [pitch / 2, pitch * 1.5];
    // The rounds in the order they are walked, 1 the outermost, and how far off the axis each is left for the next.
    const rounds = [
        { round: 3, from: -inner, to: outer },
        { round: 2, from: outer, to: -outer },
        { round: 1, from: -outer, to: inner },
        { round: 4, from: inner, to: -inner },
        { round: 7, from: -inner, to: outer },
        { round: 6, from: outer, to: -outer },
        { round: 5, from: -outer, to: inner },
    ];
    const steps = 56;
    const way: Vec2[] = [[-inner, reach + 0.1]];
    for (const { round, from, to } of rounds) {
        const radius = reach - (round - 0.5) * pitch;
        // The long way round, from one side of the axis to the other.
        const angle = (offset: number) => (Math.asin(offset / radius) + Math.PI * 2) % (Math.PI * 2);
        const [start, end] = [angle(from), angle(to)];
        for (let step = 0; step <= steps; step++) {
            const at = start + ((end - start) * step) / steps;
            way.push([Math.sin(at) * radius, Math.cos(at) * radius]);
        }
    }
    way.push([inner, heart * 0.8]);
    return way;
};
