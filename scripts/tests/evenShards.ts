import { BaseSequencer, type TestSpecification } from 'vitest/node';

/**
 * Roughly how many seconds the slow test files take on GitHub's runners, by the end of their paths. Only the
 * balance between machines rests on it, never what runs, so it need not be exact. Vitest prints what each file took
 * in the log of a run. A file must end well before a machine does, so one that nears six minutes wants splitting.
 */
const slowSuites: [path: RegExp, seconds: number][] = [
    [/chunkWorker\.test\.ts$/, 370],
    [/(FootingIndex|world\/tests\/exit|house)\.test\.ts$/, 310],
    [/(archetypes\.\d+|budget\.\d+|wayLights)\.test\.ts$/, 235],
    [/(elevation|coast)\.test\.ts$/, 170],
    [/(leanedWorlds\.\d+|dreamtWalk\.\d+|exitAgain\.\d+|exitPlace|groundUnderfoot)\.test\.ts$/, 130],
    [/(WorldLayout|floods|hallways|borderRooms|revisiting|enclosedShore|crags)\.test\.ts$/, 90],
    [/(oldTown|homeHill|clifftop|minglings|drowned|caveWays|journey)\.test\.ts$/, 65],
    [/(homeHallways|pockets|thresholds|villaBuildings|hotelHorrors|carvedCliff|returning)\.test\.ts$/, 45],
    [/(homeStreets|deadEnds|washedUp|greatClimb|doorsLetPast|homeRailway|overgrowth)\.test\.ts$/, 40],
];
const otherSeconds = 5;

const secondsOf = ({ moduleId }: TestSpecification): number =>
    slowSuites.find(([path]) => path.test(moduleId))?.[1] ?? otherSeconds;

/** The files, slowest first, and by path where they take as long, so every machine lists them alike. */
const slowestFirst = (files: TestSpecification[]): TestSpecification[] =>
    [...files].sort((a, b) => secondsOf(b) - secondsOf(a) || (a.moduleId < b.moduleId ? -1 : 1));

/**
 * Deals the test files out over `--shard` machines so that each takes about as long: every file, slowest
 * first, goes to the machine with the least to do. Vitest itself deals them by a hash of their paths, which
 * may leave one machine with most of the slow ones.
 */
export class EvenShards extends BaseSequencer {
    override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
        const { shard } = this.ctx.config;
        if (!shard) return files;

        const machines = Array.from({ length: shard.count }, () => ({ seconds: 0, files: [] as TestSpecification[] }));
        for (const file of slowestFirst(files)) {
            const idlest = machines.reduce((least, machine) => (machine.seconds < least.seconds ? machine : least));
            idlest.seconds += secondsOf(file);
            idlest.files.push(file);
        }
        return machines[shard.index - 1].files;
    }

    /** A machine starts on its slowest files, so none is left to run alone at the end. */
    override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
        return this.ctx.config.shard ? slowestFirst(files) : super.sort(files);
    }
}
