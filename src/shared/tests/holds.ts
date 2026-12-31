/** Whether `wanted` is kept alive by anything `from` holds. What is held weakly keeps nothing alive. */
export const holds = (from: object, wanted: object): boolean => {
    const seen = new Set<unknown>();
    const look = (value: unknown): boolean => {
        if (value === wanted) return true;
        if (typeof value !== 'object' || value === null || seen.has(value)) return false;

        seen.add(value);
        const inside = value instanceof Map || value instanceof Set ? [...value.entries()].flat() : [];
        return [...Object.values(value), ...inside].some(look);
    };
    return look(from);
};
