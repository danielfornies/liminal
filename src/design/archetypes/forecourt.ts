import type { ChunkContext } from '../../construction/ChunkContext';
import { addClayPot } from '../../construction/props/conventProps';
import { addPlasticTable, addWhiteChair } from '../../construction/props/outdoorProps';
import { addBicycle } from '../../construction/props/streetProps';
import { middleOfSpan } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import type { Side, ZoneId } from '../../types/world';
import { type AxisFrame, randomTurns } from './recipes';

/** A forecourt: how much of the street it lies `along`, from the wall of the building to the pavement (`across`), and which way the street lies. */
type Forecourt = { side: Side; along: Vec2; across: Vec2; door?: Vec2; towards: 1 | -1 };

type Furnish = (context: ChunkContext, frame: AxisFrame, forecourt: Forecourt) => void;

/** Places along a forecourt `apart` metres from each other, clear of the way to its door. */
const placesAlong = ({ along, door }: Forecourt, apart: number): number[] => {
    const count = Math.floor((along[1] - along[0] - 1.6) / apart);
    const first = middleOfSpan(along) - ((count - 1) * apart) / 2;
    return Array.from({ length: count }, (_, index) => first + index * apart).filter(
        (at) => !door || Math.abs(at - middleOfSpan(door)) > 2,
    );
};

/** How far out from the building something stands. */
const out = ({ across, towards }: Forecourt, metres: number): number =>
    towards === 1 ? across[0] + metres : across[1] - metres;

/** The terrace of a bar: white tables with the chairs as people left them. */
const setTables: Furnish = (context, frame, forecourt) => {
    const { random } = context;
    for (const at of placesAlong(forecourt, 2.9)) {
        if (random.chance(0.2)) continue;

        const middle = out(forecourt, 1.75);
        addPlasticTable(context, { position: frame.point(at, middle), turns: randomTurns(random) });
        for (const way of random.shuffle([-1, 1]).slice(0, random.integer(1, 2)))
            addWhiteChair(context, {
                position: frame.point(at + way * 0.82, middle + random.range(-0.2, 0.2)),
                turns: frame.facingAlong(way === 1 ? -1 : 1),
            });
    }
};

/** One chair from the shop, out in the sun, turned to the street. */
const putOutChair: Furnish = (context, frame, forecourt) => {
    const places = placesAlong(forecourt, 3.4);
    if (!places.length) return;

    addWhiteChair(context, {
        position: frame.point(context.random.pick(places), out(forecourt, 1.3)),
        turns: frame.facingAcross(forecourt.towards),
    });
};

/** A pot either side of the door, and sometimes a bicycle whose owner is still down there. */
const mindDoor: Furnish = (context, frame, forecourt) => {
    const { door } = forecourt;
    if (!door) return;

    for (const at of [door[0] - 0.75, door[1] + 0.75])
        addClayPot(
            context,
            { position: frame.point(at, out(forecourt, 0.4)), turns: 0, elevation: 0.012 },
            { leaves: 'azalea', size: 0.22 },
        );
    const places = placesAlong(forecourt, 3.2);
    if (places.length && context.random.chance(0.5))
        addBicycle(context, {
            position: frame.point(context.random.pick(places), out(forecourt, 0.55)),
            turns: frame.facingAcross(forecourt.towards),
        });
};

/** What stands before each building. Before a garage nobody leaves anything. */
const furnishings: Partial<Record<ZoneId, Furnish>> = {
    arcade: setTables,
    furnitureStore: putOutChair,
    club: mindDoor,
    service: mindDoor,
    poolrooms: mindDoor,
};

/**
 * The ground before a building among the villas (`design/villaBuildings.ts`): where a house has its garden and its wall, paved
 * right up to the door, so that anyone may walk in off the pavement.
 */
export const layForecourt = (context: ChunkContext, frame: AxisFrame, forecourt: Forecourt): void => {
    const rect = frame.rect(forecourt.along, forecourt.across);
    context.mesh.level('estatePaving', rect, 0.012);
    furnishings[context.info.edges[forecourt.side].neighbor.zone]?.(context, frame, forecourt);
    context.keptClear.push(rect);
    context.placement.reserve(rect);
};
