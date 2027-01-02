import { dealt } from '../../../scripts/tests/dealt';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkOfKey } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { leaningOf, strangeningOf, tintOf } from '../dreamer';
import { homeStreetsAt, journeyPlan } from '../journey';
import { fleeing } from './dreamtWalk';

const shareFiles = Object.keys(import.meta.glob('./leanedWorlds.*.test.ts'));

/** Plans the worlds dealt to the file at `fileUrl` twice over, as first dreamt and as one who flees has them lean. */
export const checkLeanedWorlds = (fileUrl: string): void => {
    describe('the worlds a dreamer leans', () => {
        test.each(dealt([4242, 17, 90210, 3], fileUrl, shareFiles))(
            'however world %i is walked, every room meets its neighbours as planned',
            (seed) => {
                const plain = new WorldLayout(seed, emptySave());
                const dreamt = new WorldLayout(seed, emptySave());
                dreamt.save.dreamer = fleeing();
                const band = [...journeyPlan(seed).places.entries()]
                    .filter(([, place]) => place.along > 8 && place.along < 70)
                    .map(([key]) => chunkOfKey(key));
                const meeting = (layout: WorldLayout, chunk: ChunkCoordinates) =>
                    sides.map((side) => {
                        const { key, shape, level, rise } = layout.edgesOf(chunk)[side];
                        return { key, shape, level, rise };
                    });
                let turned = 0;
                let redrawn = 0;
                for (const chunk of band) {
                    expect(meeting(dreamt, chunk)).toEqual(meeting(plain, chunk));
                    expect(dreamt.chunk(chunk).elevation).toBe(plain.chunk(chunk).elevation);
                    if (dreamt.chunk(chunk).mood !== plain.chunk(chunk).mood) turned++;
                    if (dreamt.chunk(chunk).archetype !== plain.chunk(chunk).archetype) redrawn++;
                    // Nothing turns the streets of home on the way out.
                    if (homeStreetsAt(seed, chunk) === 'leaving') {
                        expect(dreamt.chunk(chunk)).toEqual(plain.chunk(chunk));
                        continue;
                    }
                    expect(dreamt.chunk(chunk)).toMatchObject({
                        stranger: strangeningOf(fleeing()).odds,
                        held: 'dreadful',
                    });
                    expect(plain.chunk(chunk).stranger).toBeUndefined();
                    expect(dreamt.chunk(chunk).tint).toEqual(tintOf(leaningOf(fleeing())));
                    expect(plain.chunk(chunk).tint).toBeUndefined();
                }
                expect(turned).toBeGreaterThan(0);
                expect(redrawn).toBeGreaterThan(0);
            },
            300_000,
        );
    });
};
