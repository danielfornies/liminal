import { type ArchetypeId, archetypes } from '../../design/archetypes';
import { frontOn } from '../../design/fronts';
import { worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import { typedKeys } from '../../shared/objects';
import { type Side, sides } from '../../types/world';
import { neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { templeRoof, terracesOver } from '../elements/templeRoof';
import type { EdgeOwner } from '../walls';
import { build } from './archetypeChecks';

const size = worldConfig.chunkSize;
const { ceilingHeight } = zones.amberHalls;

/** The sides of open ground with a hall's front on them in one dream, by the hall. */
const besideHalls = (): Map<string, { owner: EdgeOwner; side: Side }[]> => {
    // The halls stand where the walk of this edition has them.
    const layout = new WorldLayout(7, { ...emptySave(), journey: 44 });
    const halls = new Map<string, { owner: EdgeOwner; side: Side }[]>();
    for (let x = -22; x <= -12; x++)
        for (let z = -32; z <= -22; z++) {
            const info = layout.plannedInfo({ x, z });
            const { enclosure, ceilingHeight: high } = info.zone;
            const owner = {
                info,
                isOutdoor: enclosure === 'outdoor',
                ceilingHeight: high,
                size,
                groundHeight: () => 0,
            };
            for (const side of sides) {
                const { neighbor, shape } = info.edges[side];
                if (shape.kind === 'open' || frontOn(info.record.zone, neighbor.zone)?.style !== 'temple') continue;

                const hall = neighborOf({ x, z }, side);
                const key = `${hall.x},${hall.z}`;
                halls.set(key, [...(halls.get(key) ?? []), { owner, side }]);
            }
        }
    return halls;
};

test('every chunk round a hall raises the same terraces over it, over its roof and never past its middle', () => {
    const halls = besideHalls();
    expect(halls.size).toBeGreaterThan(1);
    for (const around of halls.values()) {
        const seen = around.map(({ owner, side }) => {
            const ground = owner.info.elevation;
            const { rise } = owner.info.edges[side];
            const terraces = terracesOver(owner, side);
            for (const { inset, heights } of terraces) {
                expect(inset[1]).toBeLessThan(size / 2);
                expect(heights[0]).toBeGreaterThanOrEqual(rise + ceilingHeight);
                expect(heights[1]).toBeGreaterThan(heights[0]);
            }
            return terraces.flatMap(({ inset, heights }) => [...inset, ...heights.map((height) => height + ground)]);
        });
        for (const terraces of seen)
            for (const [index, value] of terraces.entries()) expect(value).toBeCloseTo(seen[0][index], 5);
    }
});

test.each(typedKeys(archetypes).filter((id) => archetypes[id].zone === 'amberHalls'))(
    '%s keeps its ceiling under what stands over it from outside',
    (id: ArchetypeId) => {
        const limit = id === 'steppedAtrium' ? templeRoof.casing - 2 : ceilingHeight;
        for (const seed of [3, 41, 977]) {
            const layout = new WorldLayout(seed, emptySave(), { zone: 'amberHalls', archetype: id });
            expect(build(layout.commitInfo({ x: 3, z: -5 })).ceilingHeight).toBeLessThanOrEqual(limit);
        }
    },
);
