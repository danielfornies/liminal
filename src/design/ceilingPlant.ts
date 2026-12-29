import type { ChunkContext } from '../construction/ChunkContext';
import {
    addCableTray,
    addCeilingDuct,
    addConduits,
    addJetFan,
    addPipeBundle,
    addRoundDuct,
    addSprinklerLine,
    addWiring,
    type CeilingRun,
} from '../construction/elements/ceilingPlant';
import { SeededRandom } from '../shared/random';
import type { Axis, Vec2 } from '../types/geometry';
import type { Side, ZoneId } from '../types/world';
import { wingRandom } from './moods';

type PlantKind = 'duct' | 'roundDuct' | 'jetFan' | 'cableTray' | 'sprinklers' | 'pipes' | 'conduits' | 'wiring';

/** How often a zone's rooms hang something from the ceiling, how much, and the odds of each kind. */
type CeilingPlantStyle = { chance: number; most: number; kinds: Partial<Record<PlantKind, number>> };

const ceilingPlants: Partial<Record<ZoneId, CeilingPlantStyle>> = {
    parking: {
        chance: 0.95,
        most: 4,
        kinds: { duct: 3, roundDuct: 1.5, jetFan: 2.5, cableTray: 1.5, sprinklers: 1.5, pipes: 2, conduits: 1.5 },
    },
    service: {
        chance: 0.85,
        most: 3,
        kinds: { duct: 2, roundDuct: 2, cableTray: 2, sprinklers: 1, pipes: 4, conduits: 2, wiring: 1 },
    },
    brutalist: { chance: 0.45, most: 2, kinds: { duct: 2, cableTray: 1.5, jetFan: 1, pipes: 1, conduits: 2 } },
    megastructure: { chance: 0.6, most: 3, kinds: { duct: 2, roundDuct: 1, cableTray: 2, pipes: 3, wiring: 2 } },
    mainframe: { chance: 0.95, most: 3, kinds: { cableTray: 5, duct: 2, wiring: 2, sprinklers: 1, conduits: 1 } },
    works: { chance: 0.95, most: 4, kinds: { duct: 1, roundDuct: 2, cableTray: 2, pipes: 4, conduits: 1, wiring: 4 } },
    megablock: { chance: 0.6, most: 3, kinds: { duct: 1, roundDuct: 1, pipes: 2, conduits: 1, wiring: 3 } },
    office: { chance: 0.3, most: 2, kinds: { duct: 3, sprinklers: 2, cableTray: 1 } },
    school: { chance: 0.25, most: 1, kinds: { duct: 2, cableTray: 1, sprinklers: 1, conduits: 1 } },
    arcade: { chance: 0.4, most: 2, kinds: { duct: 2, roundDuct: 2, cableTray: 2, conduits: 1 } },
    furnitureStore: { chance: 0.35, most: 2, kinds: { roundDuct: 2, cableTray: 2, sprinklers: 2 } },
    club: { chance: 0.35, most: 2, kinds: { roundDuct: 2, cableTray: 1, wiring: 2 } },
    sewer: { chance: 0.4, most: 2, kinds: { roundDuct: 0.5, cableTray: 1, pipes: 3, wiring: 2 } },
    metro: { chance: 0.45, most: 2, kinds: { roundDuct: 1.5, cableTray: 2, pipes: 1, conduits: 2, wiring: 1 } },
    fairHall: { chance: 0.25, most: 1, kinds: { duct: 2, cableTray: 1 } },
};

/** The tallest ceiling anything is hung from; above it the run would float. */
const highestCeiling = 4.4;
const lampClearance = 0.55;

/**
 * The strip of ceiling a wing runs its services along: a third of the way in from one side, where no row of lamps hangs, how
 * wide it is, and what is left between two runs in it.
 */
const serviceLine = { from: [3.3, 10.6], width: 2.1, gap: 0.14 } as const;

/** How much of the strip each kind of run takes, in metres. */
const runWidth: Record<PlantKind, number> = {
    duct: 0.8,
    roundDuct: 0.6,
    jetFan: 0.76,
    cableTray: 0.44,
    sprinklers: 0.12,
    pipes: 0.6,
    conduits: 0.36,
    wiring: 0.2,
};

/** One run of a wing's services: what it is, where across the rooms it lies, and what its look is drawn from. */
type ServiceRun = { kind: PlantKind; across: number; seed: number };

/** Whether a lamp hangs close to the line `across` along `axis`. */
const lampNear = (context: ChunkContext, axis: Axis, across: number): boolean =>
    context.lights.some(({ position }) => Math.abs(position[axis === 'x' ? 2 : 0] - across) < lampClearance);

/** What a wing runs under its ceilings, side by side: the same in every room of it, so that it goes on from one to the next. */
const servicesOf = (
    context: ChunkContext,
    style: CeilingPlantStyle,
): { axis: Axis; runs: ServiceRun[] } | undefined => {
    const random = wingRandom(context.info, 'ceiling plant');
    if (!random.chance(style.chance)) return undefined;

    const axis: Axis = random.chance(0.5) ? 'x' : 'z';
    const left = { ...style.kinds };
    const runs: ServiceRun[] = [];
    let taken = 0;
    const from = random.pick(serviceLine.from);
    for (let run = random.integer(1, style.most); run > 0 && Object.keys(left).length; run--) {
        const kind = random.weighted(left as Record<PlantKind, number>);
        delete left[kind];
        const seed = random.integer(1, 2 ** 30);
        if (taken + runWidth[kind] > serviceLine.width) continue;

        runs.push({ kind, across: from + taken + runWidth[kind] / 2, seed });
        taken += runWidth[kind] + serviceLine.gap;
    }
    return { axis, runs };
};

/** How far short of a side the services stop: they go into a wall and on into the next room, but end where the place does. */
const shortOf = ({ info }: ChunkContext, side: Side): number => {
    const { shape, neighbor } = info.edges[side];
    return shape.kind === 'open' && neighbor.zone !== info.record.zone ? 0.7 : 0;
};

/**
 * Hangs ducts, pipes, cables and whatever else a zone runs under its ceilings in a room as its zone does: all of it along the
 * one line its wing keeps for it.
 */
export const hangCeilingPlant = (context: ChunkContext): void => {
    const style = ceilingPlants[context.info.record.zone];
    if (!style || context.fitsItsCeiling || context.isOutdoor || context.headroom > highestCeiling) return;

    const services = servicesOf(context, style);
    if (!services) return;

    const { axis, runs } = services;
    const [start, end]: [Side, Side] = axis === 'x' ? ['w', 'e'] : ['n', 's'];
    const span: Vec2 = [shortOf(context, start), context.size - shortOf(context, end)];
    for (const { kind, across, seed } of runs)
        if (!lampNear(context, axis, across))
            context.withRandom(new SeededRandom(seed), () => hangers[kind](context, { axis, across, span }));
};

const hangers: Record<PlantKind, (context: ChunkContext, run: CeilingRun) => void> = {
    duct: (context, run) =>
        addCeilingDuct(context, run, {
            width: context.random.range(0.5, 0.8),
            height: context.random.range(0.3, 0.45),
        }),
    roundDuct: (context, run) => addRoundDuct(context, run, context.random.range(0.16, 0.26)),
    jetFan: (context, run) => addJetFan(context, run, context.size / 2),
    cableTray: addCableTray,
    sprinklers: addSprinklerLine,
    pipes: addPipeBundle,
    conduits: addConduits,
    wiring: addWiring,
};
