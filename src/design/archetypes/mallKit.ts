import type { ChunkContext } from '../../construction/ChunkContext';
import { mallHall, mallLookOf, raiseConcourse } from '../../construction/elements/mallHall';
import { addMannequin } from '../../construction/props/homeProps';
import { addPlanter, type PlanterState, planterSize } from '../../construction/props/mallProps';
import { lerp } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import type { Mood } from '../../types/moods';
import { mallPlaceAt } from '../mallHalls';
import { type WearState, wearOf, wearStateOf } from '../wear';
import type { Archetype } from './archetype';
import { type AxisFrame, axisFrame, fixtureState, footprintOf } from './recipes';

/** What every room of a shopping mall shares: how far gone it is, how its concourse is raised, and who has come out of the windows. */

/** A stream of its own for what has become of a room, so that nothing else in it moves for that. */
export const mallStream = ({ info: { worldSeed, coordinates } }: ChunkContext, name: string): SeededRandom =>
    new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'mall', name));

export const mallStateOf = ({ info }: ChunkContext): WearState => wearStateOf(wearOf(info));

/** How the lamps of a mall fare by day, as it is kept and as far gone as it gets. */
const lampsOf = { kept: { flickering: 0.01, dead: 0.25 }, gone: { flickering: 0.12, dead: 0.94 } } as const;

export const mallLamps = ({ info }: ChunkContext): { flickering: number; dead: number } => {
    const wear = wearOf(info);
    const { kept, gone } = lampsOf;
    return { flickering: lerp(kept.flickering, gone.flickering, wear), dead: lerp(kept.dead, gone.dead, wear) };
};

/** How many of the mannequins stand out on the floor, all of them turned the one way, by the mood of a room. */
const outOfTheWindows: Partial<Record<Mood, Vec2>> = {
    dreamy: [0, 1],
    eerie: [0, 3],
    creepy: [2, 5],
    menacing: [3, 7],
};

/** Stands whoever has left the windows about the floor, looking back along the concourse at whoever comes. */
const letMannequinsOut = (context: ChunkContext, frame: AxisFrame): void => {
    const { mood, hold = 0 } = context.info.record;
    const range = mood && outOfTheWindows[mood];
    if (!range) return;

    const random = mallStream(context, 'mannequins');
    const facing = random.pick([1, -1] as const);
    context.withRandom(random, () => {
        for (let count = Math.round(lerp(...range, hold)); count > 0; count--) {
            const at = frame.point(random.range(1.5, 14.5), random.range(2.4, 13.6));
            if (!context.placement.claim(rectAround(at, 0.4), { borderMargin: 0.4 })) continue;

            addMannequin(
                context,
                { position: at, turns: frame.facingAlong(facing), pose: { yaw: random.range(-0.12, 0.12) } },
                'plasticWhite',
            );
        }
    });
};

/** A room of the concourse, whatever stands on its floor put there before the rest is raised round it. */
export const concourse = (
    label: string,
    weight: number,
    fill: (context: ChunkContext, frame: AxisFrame) => void,
    { counters = false }: { counters?: boolean } = {},
): Archetype => ({
    zone: 'mall',
    label,
    weight,
    takesStairs: false,
    keepsSquare: true,
    worksWalls: true,
    build: (context) => {
        const { random, info } = context;
        const frame = axisFrame(mallPlaceAt(info.worldSeed, info.coordinates).axis);
        context.raiseCeiling(info.zone.ceilingHeight);
        fill(context, frame);
        const odds = mallLamps(context);
        raiseConcourse(context, frame, {
            state: mallStateOf(context),
            random: mallStream(context, 'fronts'),
            next: (at) => fixtureState(random, odds, context.blackoutAt(at)),
            counters,
        });
        letMannequinsOut(context, frame);
    },
});

/** How the planters fare, by how far gone the place is. */
const plantings: Record<WearState, Partial<Record<PlanterState, number>>> = {
    kept: { green: 4, dry: 0.5 },
    tired: { green: 1.5, dry: 2, bare: 0.4 },
    left: { dry: 3, bare: 1.2 },
    wrecked: { dry: 2, bare: 2 },
};

/** Puts a planter with its bed `bed` at `at`, its length along the concourse, where there is floor for it. */
export const placePlanter = (context: ChunkContext, frame: AxisFrame, at: Vec2, bed: Vec2): void => {
    const placement = { position: at, turns: frame.axis === 'x' ? 0 : 1 } as const;
    if (!context.placement.claim(footprintOf(placement, planterSize(bed)), { borderMargin: 0.3 })) return;

    addPlanter(context, placement, {
        bed,
        cladding: mallLookOf(context).band,
        state: mallStream(context, `planter ${at.join()}`).weighted(plantings[mallStateOf(context)]),
    });
};

/** The middle of the floor, clear of the galleries and their columns: from where to where across the concourse. */
export const openFloor: Vec2 = [mallHall.gallery + 0.5, 16 - mallHall.gallery - 0.5];
