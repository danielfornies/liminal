import { sides } from '../../types/world';
import { chunkOfKey, edgeKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { landHeight } from '../elevation';
import { homeStreetsAt, journeyPlan } from '../journey';
import { villaBuildingAt, villaBuildingConfig, villaDoorOn } from '../villaBuildings';
import { bedroomConfig, worldConfig } from '../worldConfig';

/** Every plot of the buildings of a world near home, on the way out of it. */
const plotsOf = (seed: number) =>
    [...journeyPlan(seed).places.keys()].map(chunkOfKey).flatMap((plot) => {
        const building = villaBuildingAt(seed, plot);
        return building && homeStreetsAt(seed, plot) === 'leaving' ? [{ plot, building }] : [];
    });

const worlds = Array.from({ length: 6 }, (_, index) => {
    const layout = new WorldLayout(5 + index * 7919, emptySave());
    void layout.exit;
    return { seed: layout.seed, layout, plots: plotsOf(layout.seed) };
});

describe('the buildings among the villas', () => {
    test('stand in the streets of home of nearly every world, and never next to the home', () => {
        expect(worlds.filter(({ plots }) => plots.length).length).toBeGreaterThanOrEqual(worlds.length - 1);
        const { house } = bedroomConfig;
        for (const { plots } of worlds)
            for (const { plot } of plots)
                expect(Math.abs(plot.x - house.x) + Math.abs(plot.z - house.z)).toBeGreaterThanOrEqual(
                    villaBuildingConfig.fromHome,
                );
    });

    test('are gone into off one street and out of again elsewhere, and no room of one is a dead end', () => {
        for (const { seed, layout, plots } of worlds)
            for (const { plot, building } of plots) {
                const where = `${seed} ${plot.x},${plot.z}`;
                expect(layout.zoneOf(plot), where).toBe(building.zone);
                const ways = sides.filter((side) => layout.edge(edgeKey(plot, side)).kind !== 'wall');
                expect(ways.length, where).toBeGreaterThanOrEqual(2);
                for (const side of sides)
                    if (villaDoorOn(seed, plot, side) && layout.zoneOf(neighborOf(plot, side)) === 'backyards')
                        expect(layout.edge(edgeKey(plot, side)).kind, `${where} ${side}`).not.toBe('wall');
            }
    });

    test('have their floors on the street, or a storey under it where a stair goes down to them', () => {
        const { chunkSize } = worldConfig;
        for (const { seed, layout, plots } of worlds)
            for (const { plot, building } of plots) {
                const under =
                    landHeight(seed, [(plot.x + 0.5) * chunkSize, (plot.z + 0.5) * chunkSize]) - layout.elevation(plot);
                if (building.isCellar) expect(under).toBeGreaterThan(3);
                else expect(Math.abs(under)).toBeLessThan(1);
            }
    });

    test('are not there in worlds planned before there were any', () => {
        const layout = new WorldLayout(5, { ...emptySave(), journey: 49 });
        void layout.exit;
        expect(plotsOf(layout.seed)).toEqual([]);
        new WorldLayout(5, emptySave());
    });
});
