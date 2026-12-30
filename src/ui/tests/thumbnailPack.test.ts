import { pictureOf, roomsOfPlace, stepPlaces } from '../../design/dreamSteps';
import { packOf } from '../thumbnailPack';

describe('the packs of photographs', () => {
    test('show every place from one pack', () => {
        for (const zone of stepPlaces) expect(packOf(pictureOf({ zone }))).toBe('places');
    });

    test('show the rooms of a place from that pack and one more', () => {
        for (const zone of stepPlaces)
            for (const room of roomsOfPlace(zone)) expect(['places', zone]).toContain(packOf(room));
    });

    test('leave out a photograph that outlasted its room', () => {
        expect(packOf('noSuchRoom')).toBeUndefined();
    });
});
