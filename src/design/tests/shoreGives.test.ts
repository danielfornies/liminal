import { boardHolds, boatDrawn, holdsOut, shoreGivesConfig, strikesAt, windBefore } from '../shoreGives';
import { waveFallConfig } from '../waveFall';

const seconds = Array.from({ length: Math.ceil(strikesAt * 10) }, (_, index) => index / 10);

test('the wind gets up as the wave comes in, and has dropped before it strikes', () => {
    const blown = seconds.map((at) => windBefore(1.2, at));
    expect(blown[0]).toBe(1.2);
    const most = blown.indexOf(Math.max(...blown));
    expect(blown[most]).toBeCloseTo(shoreGivesConfig.wind.blows, 5);
    for (let index = 1; index < blown.length; index++) {
        const climbs = blown[index] - blown[index - 1];
        expect(climbs * (index <= most ? 1 : -1)).toBeGreaterThanOrEqual(0);
    }
    expect(windBefore(1.2, strikesAt - waveFallConfig.quiet * 4)).toBeLessThan(0.05);
});

test('a wind already harder than that is not calmed by it until it drops, and a still one never gets up again', () => {
    expect(windBefore(4, 20)).toBe(4);
    expect(windBefore(0.01, strikesAt)).toBeCloseTo(0.01, 9);
});

test('a boat lies where it is until it is drawn out, and then goes ever faster', () => {
    expect(boatDrawn(0)).toBe(0);
    expect(boatDrawn(shoreGivesConfig.boat.goes)).toBe(0);
    const steps = [12, 16, 20, 24, 28].map((at) => boatDrawn(at + 1) - boatDrawn(at));
    expect(steps).toEqual(steps.toSorted((a, b) => a - b));
    expect(boatDrawn(strikesAt)).toBeLessThan(waveFallConfig.over.away);
});

test('a jetty goes from its far end in to the shore, all of it before it is struck but what holds out', () => {
    for (const luck of [0, 0.5, 1]) {
        const deck = [1, 0.75, 0.5, 0.25, 0].map((along) => boardHolds(along, luck));
        expect(deck).toEqual(deck.toSorted((a, b) => a - b));
        expect(boardHolds(1.1, luck)).toBeLessThan(boardHolds(0.5, luck));
        expect(Math.max(...deck)).toBeLessThan(holdsOut);
    }
    expect(boardHolds(0, 0.5)).toBeLessThan(strikesAt);
    expect(holdsOut).toBeGreaterThan(strikesAt);
});
