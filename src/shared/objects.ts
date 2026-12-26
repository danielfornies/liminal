/** `Object.entries` keeping the key type, which TypeScript widens to `string`. */
export const typedEntries = <K extends string, V>(record: Partial<Record<K, V>>) =>
    Object.entries(record) as [K, V | undefined][];

/** A record with one entry per key. */
export const recordOf = <K extends string, V>(keys: readonly K[], valueOf: (key: K) => V): Record<K, V> =>
    Object.fromEntries(keys.map((key) => [key, valueOf(key)])) as Record<K, V>;

/** `Object.keys` keeping the key type. */
export const typedKeys = <K extends string>(record: Record<K, unknown>) => Object.keys(record) as K[];

export const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;
