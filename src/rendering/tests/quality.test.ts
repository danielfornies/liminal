import { describe, expect, it } from 'vitest';
import {
    defaultResolution,
    isResolutionLevel,
    nextResolutionLevel,
    qualityPresets,
    type ResolutionLevel,
    renderPixelRatio,
    resolutionBudgets,
} from '../quality';

const drawn = (ratio: number, width: number, height: number) => width * ratio * height * ratio;

const windows = [
    [2560, 1440, 2],
    [3840, 2160, 1],
    [1920, 1080, 2],
    [1440, 900, 2],
    [1280, 720, 1],
] as const;

describe('renderPixelRatio', () => {
    it("keeps the screen's own ratio where the window fits the budget", () => {
        expect(renderPixelRatio(qualityPresets.high, '1080p', 1, 1600, 900)).toBe(1);
        expect(renderPixelRatio(qualityPresets.high, 'full', 2, 1280, 720)).toBe(1.5);
    });

    it('never draws more pixels than the quality and the resolution allow, unless under half the CSS pixels', () => {
        for (const preset of Object.values(qualityPresets))
            for (const resolution of ['1080p', '1440p', 'full'] as const)
                for (const [width, height, dpr] of windows) {
                    const budget = Math.min(preset.maxPixels, resolutionBudgets[resolution]);
                    const ratio = renderPixelRatio(preset, resolution, dpr, width, height);
                    expect(drawn(ratio, width, height)).toBeLessThanOrEqual(
                        Math.max(budget, drawn(0.5, width, height)) * 1.0001,
                    );
                }
    });

    it('draws a big dense screen at 1080p by default, and higher only when asked', () => {
        const at = (resolution: ResolutionLevel) =>
            drawn(renderPixelRatio(qualityPresets.high, resolution, 2, 2560, 1440), 2560, 1440);
        expect(at(defaultResolution)).toBeCloseTo(1920 * 1080);
        expect(at('1440p')).toBeCloseTo(2560 * 1440);
        expect(at('full')).toBeCloseTo(2560 * 1.5 * 1440 * 1.5);
        expect(renderPixelRatio(qualityPresets.low, 'full', 2, 7680, 4320)).toBe(0.5);
    });
});

describe('resolution levels', () => {
    it('cycle through every level and back', () => {
        const seen: ResolutionLevel[] = [defaultResolution];
        for (let step = 0; step < 3; step++) seen.push(nextResolutionLevel(seen[seen.length - 1]));
        expect(seen).toEqual(['1080p', '1440p', 'full', '1080p']);
        expect(isResolutionLevel('1440p')).toBe(true);
        expect(isResolutionLevel('4k')).toBe(false);
    });
});
