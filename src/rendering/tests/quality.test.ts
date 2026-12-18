import { describe, expect, it } from 'vitest';
import { qualityPresets, renderPixelRatio } from '../quality';

const drawn = (ratio: number, width: number, height: number) => width * ratio * height * ratio;

describe('renderPixelRatio', () => {
    it("keeps the screen's own ratio where the window fits the budget", () => {
        expect(renderPixelRatio(qualityPresets.high, 1, 1600, 900)).toBe(1);
        expect(renderPixelRatio(qualityPresets.high, 2, 1280, 720)).toBe(1.5);
    });

    it('never draws more pixels than the preset allows, unless that would mean under half the CSS pixels', () => {
        for (const preset of Object.values(qualityPresets))
            for (const [width, height, dpr] of [
                [2560, 1440, 2],
                [3840, 2160, 1],
                [1920, 1080, 2],
                [1440, 900, 2],
            ])
                expect(drawn(renderPixelRatio(preset, dpr, width, height), width, height)).toBeLessThanOrEqual(
                    Math.max(preset.maxPixels, drawn(0.5, width, height)) * 1.0001,
                );
    });

    it('softens a big dense screen to the budget, but no further than half its CSS pixels', () => {
        const ratio = renderPixelRatio(qualityPresets.high, 2, 2560, 1440);
        expect(drawn(ratio, 2560, 1440)).toBeCloseTo(qualityPresets.high.maxPixels);
        expect(renderPixelRatio(qualityPresets.low, 2, 7680, 4320)).toBe(0.5);
    });
});
