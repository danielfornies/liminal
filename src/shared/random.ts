import { smoothFraction } from './math';
import { typedEntries } from './objects';

const hashText = (text: string): number => {
    let hashValue = 2166136261 >>> 0;
    for (let i = 0; i < text.length; i++) {
        hashValue ^= text.charCodeAt(i);
        hashValue = Math.imul(hashValue, 16777619);
    }
    return hashValue >>> 0;
};

/** Mixes integers and strings into one uint32 (murmur3 finalizer). Same parts, same hash, on every machine. */
export const hash = (...parts: (number | string)[]): number => {
    let hashValue = 0x811c9dc5 ^ parts.length;
    for (const part of parts) {
        let value = typeof part === 'number' ? part | 0 : hashText(part);
        value = Math.imul(value, 0xcc9e2d51);
        value = (value << 15) | (value >>> 17);
        value = Math.imul(value, 0x1b873593);
        hashValue ^= value;
        hashValue = (hashValue << 13) | (hashValue >>> 19);
        hashValue = (Math.imul(hashValue, 5) + 0xe6546b64) | 0;
    }
    hashValue ^= hashValue >>> 16;
    hashValue = Math.imul(hashValue, 0x85ebca6b);
    hashValue ^= hashValue >>> 13;
    hashValue = Math.imul(hashValue, 0xc2b2ae35);
    hashValue ^= hashValue >>> 16;
    return hashValue >>> 0;
};

/** {@link hash} scaled to `[0, 1)`. */
export const hashUnit = (...parts: (number | string)[]): number => hash(...parts) / 4294967296;

/** Turns any text into a world seed; numeric text is taken as is. */
export const seedFromText = (text: string): number => {
    const trimmed = text.trim();
    return /^\d+$/.test(trimmed) ? Number(trimmed) >>> 0 : hash(trimmed);
};

/** A mulberry32 stream. Every generator decision draws from one seeded by what it decides about. */
export class SeededRandom {
    private state: number;

    constructor(seed: number) {
        this.state = seed >>> 0 || 1;
    }

    next(): number {
        this.state = (this.state + 0x6d2b79f5) >>> 0;
        let value = this.state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    }

    range(min: number, max: number): number {
        return min + (max - min) * this.next();
    }

    /** An integer in `[min, max]`, both included. */
    integer(min: number, max: number): number {
        return min + Math.floor(this.next() * (max - min + 1));
    }

    chance(probability: number): boolean {
        return this.next() < probability;
    }

    pick<T>(items: readonly T[]): T {
        return items[Math.floor(this.next() * items.length)];
    }

    /** Picks a key with probability proportional to its weight; keys weighing 0 or less never come up. */
    weighted<K extends string>(weights: Partial<Record<K, number>>): K {
        const entries = typedEntries(weights).filter((entry): entry is [K, number] => (entry[1] ?? 0) > 0);
        const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
        let remaining = this.next() * total;
        for (const [key, weight] of entries) {
            remaining -= weight;
            if (remaining <= 0) return key;
        }
        return this.pick(entries)[0];
    }

    shuffle<T>(items: T[]): T[] {
        for (let i = items.length - 1; i > 0; i--) {
            const j = Math.floor(this.next() * (i + 1));
            [items[i], items[j]] = [items[j], items[i]];
        }
        return items;
    }
}

const mixInto = (hashValue: number, part: number): number => {
    let value = Math.imul(part | 0, 0xcc9e2d51);
    value = (value << 15) | (value >>> 17);
    const mixed = hashValue ^ Math.imul(value, 0x1b873593);
    return (Math.imul((mixed << 13) | (mixed >>> 19), 5) + 0xe6546b64) | 0;
};

const unitOf = (mixed: number): number => {
    let hashValue = mixed ^ (mixed >>> 16);
    hashValue = Math.imul(hashValue, 0x85ebca6b);
    hashValue ^= hashValue >>> 13;
    hashValue = Math.imul(hashValue, 0xc2b2ae35);
    hashValue ^= hashValue >>> 16;
    return (hashValue >>> 0) / 4294967296;
};

/** The same as `hashUnit(seed, i, j)`, without its lists: noise asks for it a great many times. */
export const latticeUnit = (seed: number, i: number, j: number): number =>
    unitOf(mixInto(mixInto(mixInto(0x811c9dc5 ^ 3, seed), i), j));

/** The same as `hashUnit(i, j, k, draw)`, without its lists: `draw` of several for a cell of a grid in space. */
export const cellUnit = (i: number, j: number, k: number, draw: number): number =>
    unitOf(mixInto(mixInto(mixInto(mixInto(0x811c9dc5 ^ 4, i), j), k), draw));

/** Smooth value noise in `[-1, 1]` with one lattice point per unit. */
export const valueNoise = (x: number, z: number, seed: number): number => {
    const xi = Math.floor(x);
    const zi = Math.floor(z);
    const u = smoothFraction(x - xi);
    const v = smoothFraction(z - zi);
    const a = latticeUnit(seed, xi, zi) * 2 - 1;
    const b = latticeUnit(seed, xi + 1, zi) * 2 - 1;
    const c = latticeUnit(seed, xi, zi + 1) * 2 - 1;
    const d = latticeUnit(seed, xi + 1, zi + 1) * 2 - 1;
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

export const randomSeed = () => Math.floor(Math.random() * 2 ** 32) >>> 0;

/** Any number from `low` to `high`, never the same twice: only for passing moments, which leave nothing behind. */
export const anyBetween = (low: number, high: number): number => low + Math.random() * (high - low);

/** {@link anyBetween} the ends of a range. */
export const anyWithin = ([low, high]: readonly [number, number]): number => anyBetween(low, high);
