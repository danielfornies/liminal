import { expect, test } from 'vitest';
import { type DecodedImage, fittedTo, MissingPhoto, photo, photoTexel, SurfacePhoto } from '../surfacePhotos';

/** A 4×4 image whose every pixel is `rgb`, or what `at` gives for its column. */
const image = (at: (column: number) => [number, number, number]): DecodedImage => ({
    columns: 4,
    rows: 4,
    pixels: Uint8ClampedArray.from({ length: 64 }, (_, i) => (i % 4 === 3 ? 255 : at(Math.floor(i / 4) % 4)[i % 4])),
});

/** A photograph 2 m across, brighter to the east, its relief sloping down towards +x everywhere. */
const testPhoto = () =>
    SurfacePhoto.fromImages(2, [
        image((column) => [column * 60, column * 60, column * 60]),
        image(() => [218, 128, 218]),
        image(() => [255, 128, 0]),
    ]);

test('a photograph repeats every its own metres', () => {
    const surface = testPhoto();
    const [here, there] = [surface.sample(0.3, 0.7, photoTexel()), surface.sample(2.3, -1.3, photoTexel())];
    expect(there.color[0]).toBeCloseTo(here.color[0]);
});

test('a turned photograph tilts along the turned axes', () => {
    const surface = testPhoto();
    const straight = surface.sample(0.5, 0.5, photoTexel());
    expect(straight.tilt[0]).toBeGreaterThan(0.5);
    expect(straight.tilt[1]).toBeCloseTo(0, 1);
    const turned = surface.sample(0.5, 0.5, photoTexel(), Math.PI / 2);
    expect(turned.tilt[0]).toBeCloseTo(0, 1);
    expect(Math.abs(turned.tilt[1])).toBeCloseTo(straight.tilt[0], 1);
});

test('a photograph knows its mean, to be toned by', () => {
    expect(testPhoto().mean.color[0]).toBeCloseTo(90 / 255);
    expect(testPhoto().mean.roughness).toBeCloseTo(128 / 255);
});

test('a photograph not yet loaded is asked for', () => {
    expect(() => photo('oak')).toThrow(MissingPhoto);
});

test('a photograph is fitted so whole repeats span the texture', () => {
    const surface = testPhoto();
    expect(fittedTo(3, surface) * 3).toBeCloseTo(4);
    expect(fittedTo(1, surface)).toBeCloseTo(2);
});
