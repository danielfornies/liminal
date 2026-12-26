/**
 * This file's share of `items`, dealt out in turn between the numbered files of a suite. The runner spreads
 * files over its workers, not tests, so a long suite is several files, each named `<suite>.<number>.test.ts`.
 * Add a file for more shares.
 */
export const dealt = <Item>(items: readonly Item[], fileUrl: string, files: readonly string[]): Item[] => {
    const share = Number(/\.(\d+)\.test\.ts$/.exec(fileUrl)?.[1]);
    if (!(share >= 1 && share <= files.length))
        throw new Error(`${fileUrl}: number the files of its suite 1 to ${files.length}`);

    return items.filter((_, index) => index % files.length === share - 1);
};
