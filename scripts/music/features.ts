import { closeSync, openSync, readSync, writeFileSync } from 'node:fs';

/** What one second of a track sounds like, measured on its mono mix. */
export type SecondFeatures = {
    /** RMS level in dBFS. */
    loudness: number;
    /** Spectral centroid in Hz: where the weight of the sound sits. */
    centroid: number;
    /** Share of the power below 250 Hz. */
    low: number;
    /** Spectral flatness from 100 Hz to 8 kHz: 0 for pure tones, 1 for noise. */
    flatness: number;
    /** How much the level swells and dips within the second (coefficient of variation of 50 ms RMS). */
    pulse: number;
    /** How much the spectrum changed since the previous second. */
    flux: number;
};

type AiffInfo = { channels: number; frames: number; bits: number; sampleRate: number; dataOffset: number };

/** An IEEE 754 80-bit extended float, as AIFF stores its sample rate. */
const extended = (bytes: Buffer, offset: number): number => {
    const exponent = ((bytes[offset] & 0x7f) << 8) | bytes[offset + 1];
    const mantissa = bytes.readUInt32BE(offset + 2) * 2 ** 32 + bytes.readUInt32BE(offset + 6);
    return mantissa * 2 ** (exponent - 16383 - 63);
};

/** Reads an AIFF's format and where its samples begin, without loading the samples. */
export const readAiffInfo = (path: string): AiffInfo => {
    const file = openSync(path, 'r');
    try {
        const header = Buffer.alloc(12);
        readSync(file, header, 0, 12, 0);
        if (header.toString('ascii', 0, 4) !== 'FORM' || header.toString('ascii', 8, 12) !== 'AIFF')
            throw new Error(`${path} is not an uncompressed AIFF`);
        let position = 12;
        let info: Partial<AiffInfo> = {};
        const chunk = Buffer.alloc(26);
        for (;;) {
            if (readSync(file, chunk, 0, 8, position) < 8) break;
            const id = chunk.toString('ascii', 0, 4);
            const size = chunk.readUInt32BE(4);
            if (id === 'COMM') {
                readSync(file, chunk, 0, 18, position + 8);
                info = {
                    ...info,
                    channels: chunk.readUInt16BE(0),
                    frames: chunk.readUInt32BE(2),
                    bits: chunk.readUInt16BE(6),
                    sampleRate: extended(chunk, 8),
                };
            } else if (id === 'SSND') {
                readSync(file, chunk, 0, 4, position + 8);
                info.dataOffset = position + 16 + chunk.readUInt32BE(0);
            }
            position += 8 + size + (size % 2);
        }
        if (info.channels === undefined || info.dataOffset === undefined) throw new Error(`${path} has no audio`);
        return info as AiffInfo;
    } finally {
        closeSync(file);
    }
};

/** In-place radix-2 FFT of `real` + i·`imaginary`. */
const fft = (real: Float64Array, imaginary: Float64Array): void => {
    const n = real.length;
    for (let i = 1, j = 0; i < n; i++) {
        let bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) {
            [real[i], real[j]] = [real[j], real[i]];
            [imaginary[i], imaginary[j]] = [imaginary[j], imaginary[i]];
        }
    }
    for (let length = 2; length <= n; length <<= 1) {
        const angle = (-2 * Math.PI) / length;
        for (let i = 0; i < n; i += length) {
            for (let k = 0; k < length / 2; k++) {
                const [cos, sin] = [Math.cos(angle * k), Math.sin(angle * k)];
                const a = i + k;
                const b = a + length / 2;
                const tr = real[b] * cos - imaginary[b] * sin;
                const ti = real[b] * sin + imaginary[b] * cos;
                real[b] = real[a] - tr;
                imaginary[b] = imaginary[a] - ti;
                real[a] += tr;
                imaginary[a] += ti;
            }
        }
    }
};

const frameSize = 4096;
const framesPerSecond = 4;
const hann = Float64Array.from({ length: frameSize }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / frameSize));

/** The averaged power spectrum of a few frames spread across `samples`. */
const powerSpectrum = (samples: Float32Array): Float64Array => {
    const power = new Float64Array(frameSize / 2);
    const step = Math.max(1, Math.floor((samples.length - frameSize) / framesPerSecond));
    for (let frame = 0; frame < framesPerSecond; frame++) {
        const real = new Float64Array(frameSize);
        const imaginary = new Float64Array(frameSize);
        for (let i = 0; i < frameSize; i++) real[i] = (samples[frame * step + i] ?? 0) * hann[i];
        fft(real, imaginary);
        for (let bin = 0; bin < power.length; bin++) power[bin] += real[bin] ** 2 + imaginary[bin] ** 2;
    }
    return power;
};

const describeSecond = (samples: Float32Array, sampleRate: number, previous?: Float64Array) => {
    let sum = 0;
    for (const sample of samples) sum += sample * sample;
    const loudness = 10 * Math.log10(sum / samples.length + 1e-12);

    const slice = Math.floor(sampleRate * 0.05);
    const levels: number[] = [];
    for (let start = 0; start + slice <= samples.length; start += slice) {
        let part = 0;
        for (let i = start; i < start + slice; i++) part += samples[i] * samples[i];
        levels.push(Math.sqrt(part / slice));
    }
    const mean = levels.reduce((a, b) => a + b, 0) / levels.length;
    const deviation = Math.sqrt(levels.reduce((a, b) => a + (b - mean) ** 2, 0) / levels.length);

    const power = powerSpectrum(samples);
    const binHz = sampleRate / frameSize;
    let [total, weighted, low, logSum, bandSum, bandCount] = [0, 0, 0, 0, 0, 0];
    for (let bin = 1; bin < power.length; bin++) {
        const hz = bin * binHz;
        total += power[bin];
        weighted += power[bin] * hz;
        if (hz < 250) low += power[bin];
        if (hz >= 100 && hz <= 8000) {
            logSum += Math.log(power[bin] + 1e-20);
            bandSum += power[bin];
            bandCount++;
        }
    }
    const normalized = power.map((value) => Math.sqrt(value / (total + 1e-20)));
    let flux = 0;
    if (previous) for (let bin = 0; bin < normalized.length; bin++) flux += (normalized[bin] - previous[bin]) ** 2;

    const features: SecondFeatures = {
        loudness,
        centroid: weighted / (total + 1e-20),
        low: low / (total + 1e-20),
        flatness: Math.exp(logSum / bandCount) / (bandSum / bandCount + 1e-20),
        pulse: deviation / (mean + 1e-9),
        flux: Math.sqrt(flux),
    };
    return { features, spectrum: normalized };
};

/** Measures every whole second of an uncompressed AIFF, streaming it from disk a second at a time. */
export const analyseAiff = (path: string): { seconds: SecondFeatures[]; duration: number } => {
    const info = readAiffInfo(path);
    if (info.bits !== 16 && info.bits !== 24) throw new Error(`${path}: ${info.bits}-bit AIFF is not supported`);
    const bytesPerSample = info.bits / 8;
    const frameBytes = bytesPerSample * info.channels;
    const secondFrames = Math.round(info.sampleRate);
    const buffer = Buffer.alloc(secondFrames * frameBytes);
    const mono = new Float32Array(secondFrames);
    const scale = 1 / (2 ** (info.bits - 1) * info.channels);
    const seconds: SecondFeatures[] = [];
    const file = openSync(path, 'r');
    try {
        let previous: Float64Array | undefined;
        for (let second = 0; (second + 1) * secondFrames <= info.frames; second++) {
            readSync(file, buffer, 0, buffer.length, info.dataOffset + second * buffer.length);
            for (let frame = 0; frame < secondFrames; frame++) {
                let value = 0;
                for (let channel = 0; channel < info.channels; channel++) {
                    const at = frame * frameBytes + channel * bytesPerSample;
                    value += bytesPerSample === 3 ? buffer.readIntBE(at, 3) : buffer.readInt16BE(at);
                }
                mono[frame] = value * scale;
            }
            const { features, spectrum } = describeSecond(mono, info.sampleRate, previous);
            seconds.push(features);
            previous = spectrum;
        }
    } finally {
        closeSync(file);
    }
    return { seconds, duration: info.frames / info.sampleRate };
};

/** `rate` as an IEEE 754 80-bit extended float, as AIFF stores its sample rate. Whole rates only. */
const toExtended = (rate: number): Buffer => {
    const bytes = Buffer.alloc(10);
    const power = Math.floor(Math.log2(rate));
    bytes.writeUInt16BE(16383 + power, 0);
    bytes.writeBigUInt64BE(BigInt(rate) << BigInt(63 - power), 2);
    return bytes;
};

/** Copies the whole seconds from `from` to `to` of an uncompressed AIFF into a new AIFF at `target`. */
export const writeAiffSlice = (path: string, from: number, to: number, target: string): void => {
    const info = readAiffInfo(path);
    const frameBytes = (info.bits / 8) * info.channels;
    const first = Math.max(0, Math.round(from * info.sampleRate));
    const frames = Math.min(info.frames, Math.round(to * info.sampleRate)) - first;
    const samples = Buffer.alloc(frames * frameBytes);
    const source = openSync(path, 'r');
    try {
        readSync(source, samples, 0, samples.length, info.dataOffset + first * frameBytes);
    } finally {
        closeSync(source);
    }
    const common = Buffer.alloc(26);
    common.write('COMM', 0, 'ascii');
    common.writeUInt32BE(18, 4);
    common.writeUInt16BE(info.channels, 8);
    common.writeUInt32BE(frames, 10);
    common.writeUInt16BE(info.bits, 14);
    toExtended(info.sampleRate).copy(common, 16);
    const sound = Buffer.alloc(16);
    sound.write('SSND', 0, 'ascii');
    sound.writeUInt32BE(8 + samples.length, 4);
    const form = Buffer.alloc(12);
    form.write('FORM', 0, 'ascii');
    form.writeUInt32BE(4 + common.length + sound.length + samples.length, 4);
    form.write('AIFF', 8, 'ascii');
    writeFileSync(target, Buffer.concat([form, common, sound, samples]));
};
