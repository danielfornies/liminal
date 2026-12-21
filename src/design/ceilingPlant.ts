import type { ChunkContext } from '../construction/ChunkContext';
import {
    addCableTray,
    addCeilingDuct,
    addJetFan,
    addRoundDuct,
    addSprinklerLine,
    type CeilingRun,
} from '../construction/elements/ceilingPlant';
import { hash, SeededRandom } from '../shared/random';
import type { Axis, Vec2 } from '../types/geometry';
import type { Side, ZoneId } from '../types/world';

type PlantKind = 'duct' | 'roundDuct' | 'jetFan' | 'cableTray' | 'sprinklers';

/** How often a zone's rooms hang something from the ceiling, how much, and the odds of each kind. */
type CeilingPlantStyle = { chance: number; most: number; kinds: Partial<Record<PlantKind, number>> };

const ceilingPlants: Partial<Record<ZoneId, CeilingPlantStyle>> = {
    parking: { chance: 0.9, most: 3, kinds: { duct: 3, roundDuct: 1.5, jetFan: 2.5, cableTray: 1.5, sprinklers: 1.5 } },
    service: { chance: 0.6, most: 2, kinds: { duct: 2, roundDuct: 2, cableTray: 2, sprinklers: 1 } },
    brutalist: { chance: 0.3, most: 2, kinds: { duct: 2, cableTray: 1.5, jetFan: 1 } },
    megastructure: { chance: 0.35, most: 2, kinds: { duct: 2, roundDuct: 1, cableTray: 2 } },
    office: { chance: 0.3, most: 2, kinds: { duct: 3, sprinklers: 2, cableTray: 1 } },
    school: { chance: 0.2, most: 1, kinds: { duct: 2, cableTray: 1, sprinklers: 1 } },
    arcade: { chance: 0.3, most: 2, kinds: { duct: 2, roundDuct: 2, cableTray: 2 } },
    sewer: { chance: 0.15, most: 1, kinds: { roundDuct: 1, cableTray: 1 } },
    fairHall: { chance: 0.25, most: 1, kinds: { duct: 2, cableTray: 1 } },
};

/** The tallest ceiling anything is hung from; above it the run would float. */
const highestCeiling = 4.4;
const lampClearance = 0.55;

/** Whether a lamp hangs close to the line `across` along `axis`. */
const lampNear = (context: ChunkContext, axis: Axis, across: number): boolean =>
    context.lights.some(({ position }) => Math.abs(position[axis === 'x' ? 2 : 0] - across) < lampClearance);

/** Hangs ducts, jet fans, cable trays and sprinkler lines in a room as its zone does. Draws from a stream of its own. */
export const hangCeilingPlant = (context: ChunkContext): void => {
    const { coordinates, worldSeed, record } = context.info;
    const style = ceilingPlants[record.zone];
    if (!style || context.isOutdoor || context.headroom > highestCeiling) return;

    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'ceiling plant'));
    if (!random.chance(style.chance)) return;

    const axis: Axis = random.chance(0.5) ? 'x' : 'z';
    const ends: [Side, Side] = axis === 'x' ? ['w', 'e'] : ['n', 's'];
    const reach = (side: Side) => (context.info.edges[side].shape.kind === 'wall' ? 0 : 0.7);
    const span: Vec2 = [reach(ends[0]), context.size - reach(ends[1])];
    const taken: number[] = [];
    const count = random.integer(1, style.most);
    for (let attempt = 0; attempt < count * 6 && taken.length < count; attempt++) {
        const across = random.range(1.4, context.size - 1.4);
        if (taken.some((other) => Math.abs(other - across) < 1.1) || lampNear(context, axis, across)) continue;

        taken.push(across);
        const kind = random.weighted(style.kinds);
        context.withRandom(random, () => hangRun(context, kind, { axis, across, span }));
    }
};

const hangRun = (context: ChunkContext, kind: PlantKind, run: CeilingRun): void => {
    const { random } = context;
    if (kind === 'duct')
        addCeilingDuct(context, run, { width: random.range(0.5, 0.9), height: random.range(0.3, 0.45) });
    else if (kind === 'roundDuct') addRoundDuct(context, run, random.range(0.16, 0.26));
    else if (kind === 'cableTray') addCableTray(context, run);
    else if (kind === 'sprinklers') addSprinklerLine(context, run);
    else addJetFan(context, run, random.range(run.span[0] + 2, run.span[1] - 2));
};
