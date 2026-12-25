import { vi } from 'vitest';

/** Stands in for the browser's `localStorage`, which node has none of, holding at most `room` characters. */
export const stubStorage = (room = Number.POSITIVE_INFINITY): Map<string, string> => {
    const items = new Map<string, string>();
    vi.stubGlobal('localStorage', {
        get length() {
            return items.size;
        },
        key: (index: number) => [...items.keys()][index] ?? null,
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => {
            const others = [...items].filter(([name]) => name !== key).map(([, text]) => text.length);
            if (others.reduce((sum, length) => sum + length, value.length) > room) throw new Error('No room left');
            items.set(key, value);
        },
        removeItem: (key: string) => items.delete(key),
    });
    return items;
};
