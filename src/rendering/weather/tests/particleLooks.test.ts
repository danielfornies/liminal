import { particleKinds } from '../../../types/zones';
import { coverConfig } from '../CoverMap';
import { particleLooks } from '../particleLooks';

describe('particle looks', () => {
    test('rain falls in fine drops, none close enough to the eye to look like a thick stroke', () => {
        const { size, near } = particleLooks.rain;
        expect(size[0]).toBeLessThanOrEqual(0.005);
        // Its width spans at most a few pixels where it starts to show (a pixel is about a milliradian).
        expect(size[0] / near[0]).toBeLessThan(0.004);
    });

    test('only rain, snow and blown sand keep to the open air, and the map of cover reaches past them', () => {
        const openAir = particleKinds.filter((kind) => particleLooks[kind].fromSky);
        expect(openAir.sort()).toEqual(['rain', 'sand', 'snow', 'spindrift']);
        for (const kind of openAir) {
            expect(particleLooks[kind].radius + coverConfig.recenter).toBeLessThan(coverConfig.size / 2);
        }
    });

    test('no mote is drawn within half a metre of the eye', () => {
        for (const kind of particleKinds) expect(particleLooks[kind].near[0]).toBeGreaterThanOrEqual(0.5);
    });
});
