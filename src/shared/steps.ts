/** Runs work done a step at a time through to its end, for whoever has no frame to keep. */
export const finished = <T>(steps: Generator<unknown, T>): T => {
    let step = steps.next();
    while (!step.done) step = steps.next();
    return step.value;
};
