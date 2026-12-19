import { musicConfig, musicMoments } from '../../design/music';
import type { MusicPlace } from '../musicChoice';
import { MusicMoments } from '../musicMoments';

const office: MusicPlace = { zone: 'office', strangeness: 0, mood: 'curious' };
const hotel: MusicPlace = { zone: 'hotel', strangeness: 0, mood: 'serene' };

/** The moments that come while the player is at `place` from `from` to `to`, checked every second. */
const walk = (moments: MusicMoments, place: MusicPlace, from: number, to: number, resting = false) => {
    const heard: string[] = [];
    for (let now = from; now < to; now++) {
        const moment = moments.observe(place, resting, now);
        if (moment) heard.push(moment);
    }
    return heard;
};

describe('music moments', () => {
    const { settle } = musicConfig;

    test('the first place is no moment, a zone first reached is, and a zone reached again is not', () => {
        const moments = new MusicMoments();
        expect(walk(moments, office, 0, 60)).toEqual([]);
        expect(walk(moments, hotel, 60, 60 + settle + 1)).toEqual(['newZone']);
        expect(walk(moments, office, 200, 200 + settle + 1)).toEqual([]);
    });

    test('passing through a doorway reaches nothing', () => {
        const moments = new MusicMoments();
        walk(moments, office, 0, 60);
        expect(walk(moments, hotel, 60, 60 + settle - 2)).toEqual([]);
        expect(walk(moments, office, 100, 140)).toEqual([]);
    });

    test('a zone turning to a far mood is a moment, one turning to a near mood is not', () => {
        const moments = new MusicMoments();
        walk(moments, office, 0, 60);
        expect(walk(moments, { ...office, mood: 'menacing' }, 60, 60 + settle + 1)).toEqual(['moodShift']);
        expect(walk(moments, { ...office, mood: 'creepy' }, 100, 100 + settle + 1)).toEqual([]);
    });

    test('resting a while is one moment, however long it lasts', () => {
        const moments = new MusicMoments();
        walk(moments, office, 0, 60);
        const after = musicMoments.resting.after;
        expect(walk(moments, office, 60, 60 + after - 1, true)).toEqual([]);
        expect(walk(moments, office, 60 + after - 1, 60 + after * 4, true)).toEqual(['resting']);
        walk(moments, office, 60 + after * 4, 60 + after * 4 + 2);
        expect(walk(moments, office, 200, 200 + after + 1, true)).toEqual(['resting']);
    });

    test('wandering one zone long without music is a moment, and music heard starts the count again', () => {
        const moments = new MusicMoments();
        const { after } = musicMoments.lingering;
        expect(walk(moments, office, 0, after + 1)).toEqual(['lingering']);
        moments.heard(after + 1);
        expect(walk(moments, office, after + 1, after * 2)).toEqual([]);
        expect(walk(moments, office, after * 2, after * 2 + 2)).toEqual(['lingering']);
    });
});
