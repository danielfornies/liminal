import { describe, expect, it } from 'vitest';
import {
    defaultResolution,
    edgeLevels,
    fieldOfViewAt,
    fieldsOfView,
    inHand,
    isResolutionLevel,
    lampShadowsFor,
    qualityPresets,
    type ResolutionLevel,
    renderPixelRatio,
    resolutionBudgets,
    samplesFor,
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

describe('inHand', () => {
    it('draws a phone finer than a pixel for each CSS pixel, and a large tablet no larger than the preset allows', () => {
        expect(renderPixelRatio(inHand('low'), '1080p', 3, 844, 390)).toBe(1.5);
        const tablet = drawn(renderPixelRatio(inHand('low'), '1080p', 2, 1366, 1024), 1366, 1024);
        expect(tablet).toBeLessThanOrEqual(qualityPresets.low.maxPixels * 1.0001);
    });

    it('draws a finer picture where the player asks for one, but never for a phone that closed a dream at the lightest', () => {
        const ratio = (resolution: ResolutionLevel, isPlain = false) =>
            renderPixelRatio(inHand('low', isPlain ? 'plain' : 'webgpu', resolution), resolution, 3, 852, 393);
        expect(ratio('1440p')).toBe(2);
        expect(ratio('full')).toBe(3);
        for (const resolution of ['1080p', '1440p', 'full'] as const) {
            expect(ratio(resolution, true)).toBeGreaterThan(1.3);
            expect(drawn(ratio(resolution, true), 852, 393)).toBeLessThanOrEqual(640 * 1000 * 1.0001);
        }
    });

    it('smooths edges by samples on WebGPU, where they cost a phone little, and in the finished picture elsewhere', () => {
        const samples = (['webgpu', 'webgl', 'plain'] as const).map((drawing) => inHand('low', drawing).msaaSamples);
        expect(samples).toEqual([4, 0, 0]);
    });

    it('keeps to a worker of each kind at every level, since a phone closes a page that takes too much memory', () => {
        for (const level of ['high', 'medium', 'low'] as const)
            expect(inHand(level).workers).toMatchObject({ textures: 1, chunks: 1 });
    });
});

describe('samplesFor', () => {
    it('goes by the quality unless the player has chosen', () => {
        for (const preset of Object.values(qualityPresets))
            expect(edgeLevels.map((edges) => samplesFor(preset, edges))).toEqual([preset.msaaSamples, 0, 0, 4]);
    });
});

describe('fieldOfViewAt', () => {
    it('leaves a wide window as it is and never narrows to a tube on a phone held upright', () => {
        expect(fieldOfViewAt(16 / 9)).toBeCloseTo(72);
        expect(fieldOfViewAt(1)).toBeCloseTo(72);
        const aspect = 390 / 760;
        const across = 2 * Math.atan(Math.tan((fieldOfViewAt(aspect) * Math.PI) / 360) * aspect);
        expect((across * 180) / Math.PI).toBeCloseTo(60);
    });

    it('gives a wide window the view chosen, and widens a phone held upright as well', () => {
        for (const degrees of fieldsOfView) expect(fieldOfViewAt(16 / 9, degrees)).toBeCloseTo(degrees);
        const upright = fieldsOfView.map((degrees) => fieldOfViewAt(390 / 844, degrees));
        expect(upright).toEqual([...upright].sort((a, b) => a - b));
        expect(new Set(upright).size).toBe(fieldsOfView.length);
        expect(upright[upright.length - 1]).toBeLessThan(130);
    });
});

describe('resolution levels', () => {
    it('are told apart from anything else a URL may say', () => {
        expect(isResolutionLevel('1440p')).toBe(true);
        expect(isResolutionLevel('4k')).toBe(false);
    });
});

describe('lampShadowsFor', () => {
    it('follows the quality unless somebody has chosen, and gives one lamp at least to whoever asks', () => {
        expect(lampShadowsFor(qualityPresets.high, 'auto')).toBe(2);
        expect(lampShadowsFor(qualityPresets.high, 'off')).toBe(0);
        expect(lampShadowsFor(qualityPresets.low, 'auto')).toBe(0);
        expect(lampShadowsFor(qualityPresets.low, 'on')).toBe(1);
    });

    it('leaves a phone without them until somebody asks', () => {
        for (const level of ['high', 'medium', 'low'] as const) expect(inHand(level).lampShadows).toBe(0);
    });
});
