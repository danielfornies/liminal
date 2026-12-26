/**
 * Cuts the thunder of near strikes from free recordings made close to them, every one in the public domain (CC0):
 *
 *   node scripts/sounds/thunder.ts
 *
 * Each source is downloaded once into a cache and decoded with macOS's `afconvert`. Every peal is a stretch chosen by
 * hand from its spectrogram, starting just before it cracks. It keeps both its channels, its lows and its highs, and
 * its peaks are never pressed down, since they are what makes a strike sound near. The thunder of far strikes was cut
 * by hand, and is not here.
 */
import { execFileSync } from 'node:child_process';
import { rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { NearThunder } from '../../src/audio/thunderRecordings.ts';
import {
    cacheFolder,
    ceiling,
    type FreesoundRecording,
    fadedTake,
    freesound,
    loudestOf,
    stereoSamplesOf,
    withoutRumble,
    writeWave,
} from './recordings.ts';

const soundFolder = join(resolve(import.meta.dirname, '../..'), 'public/sounds/thunder');
const sampleRate = 44_100;
/** The loudest 50 ms of each peal is brought to this level, in dBFS, or as near it as `ceiling` leaves its peak whole. */
const peakLoudness = -9;
/** Below this, in hertz, there is only the wind on the microphone. */
const windBelow = 22;
/** Seconds a peal fades in and out over. The long fade takes the rain behind the last of the rolling with it. */
const fade = { in: 0.01, out: 5 };
/** The quality of the variable-rate AAC, out of 127. */
const encodeQuality = 90;

/** A peal's source, and the stretch of it used, in seconds. */
type Cut = { source: FreesoundRecording; from: number; to: number };

const cuts = {
    'thunder-close-cannon': {
        source: freesound('Rowy101', 186907, '3466279', 'Lightning_direct_hit-Rowy101.wav'),
        from: 5.22,
        to: 19.2,
    },
    'thunder-close-clap': { source: freesound('Pingel', 2689, '2211', 'th_loud.wav'), from: 0.45, to: 14.4 },
    'thunder-close-tearing': {
        source: freesound('captainbenwick', 635121, '12070288', 'Thunder Clap in May.wav'),
        from: 2.05,
        to: 17,
    },
    'thunder-close-toronto': {
        source: freesound('TRP', 717909, '97550', '230724 Thunder, close crack light rain, mixpreroof, Toronto 5pm'),
        from: 3.4,
        to: 15,
    },
    'thunder-close-dry': {
        source: freesound('cognito perceptu', 721072, '57789', 'thunder sharp dry crack 2'),
        from: 0.75,
        to: 14,
    },
    'thunder-close-rolling': {
        source: freesound('Robo9418', 863459, '15176424', 'Thunder Strike'),
        from: 0.02,
        to: 13.5,
    },
} satisfies Record<NearThunder, Cut>;

/** The peal of a cut, its two sides interleaved and as loud beside one another as they were recorded. */
const pealOf = ({ source, from, to }: Cut): Float32Array => {
    const [start, end] = [from, to].map((seconds) => Math.round(seconds * sampleRate));
    const sides = stereoSamplesOf(source, sampleRate).map((side) =>
        withoutRumble(side, sampleRate, windBelow).slice(start, end),
    );
    const loudest = sides.map((side) => loudestOf(side, sampleRate));
    const level = Math.max(...loudest.map((side) => side.level));
    const peak = Math.max(...loudest.map((side) => side.peak));
    const gain = Math.min(10 ** ((peakLoudness - level) / 20), ceiling / peak);
    const [left, right] = sides.map((side) => fadedTake(side, sampleRate, gain, fade));
    return new Float32Array(2 * left.length).map((_, i) => (i % 2 ? right : left)[i >> 1]);
};

for (const [id, cut] of Object.entries(cuts)) {
    const wave = join(cacheFolder, `${id}.wav`);
    const target = join(soundFolder, `${id}.m4a`);
    const peal = pealOf(cut);
    writeWave(peal, sampleRate, wave, 2);
    try {
        const quality = ['-s', '3', '-u', 'vbrq', String(encodeQuality), '-q', '127'];
        execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', ...quality, wave, target]);
    } finally {
        rmSync(wave, { force: true });
    }
    process.stdout.write(
        `  ${id}: ${(cut.to - cut.from).toFixed(1)} s, ${Math.round(statSync(target).size / 1024)} KB\n`,
    );
}
