import { quakeAt, stillGround } from '../quake';

const moments = Array.from({ length: 600 }, (_, index) => index * 0.05);

/** The most the ground moves the eye over half a minute of shaking so hard, in metres. */
const most = (force: number) => Math.max(...moments.map((seconds) => Math.hypot(...quakeAt(seconds, force).moves)));

test('the ground is still where nothing shakes it, and shakes the more the harder it is shaken', () => {
    expect(quakeAt(12, 0)).toEqual(stillGround);
    expect(most(0.5)).toBeGreaterThan(most(0.2));
    expect(most(1)).toBeGreaterThan(most(0.5));
    expect(most(1)).toBeLessThan(0.35);
});

test('its blows take some of the pace of whoever runs over it, now and then, and never all of it', () => {
    const paces = moments.map((seconds) => quakeAt(seconds, 1).pace);
    expect(Math.min(...paces)).toBeGreaterThan(0.2);
    expect(Math.max(...paces)).toBeGreaterThan(0.98);
    const steady = paces.filter((pace) => pace > 0.9).length / paces.length;
    expect(steady).toBeGreaterThan(0.4);
    expect(steady).toBeLessThan(0.95);
});
