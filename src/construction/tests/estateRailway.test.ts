import { parseSteps } from '../../design/dreamSteps';
import { railwayMiddle } from '../../design/estateRailway';
import { estateAxis, isRailRoom, isStreetRoom, liesOnEstate } from '../../design/hillEstate';
import { latestJourney, useJourneyEdition } from '../../design/journey';
import { recordOf } from '../../shared/objects';
import type { ChunkInfo } from '../../types/chunk';
import { type Side, sides } from '../../types/world';
import { chunkKey, chunkOfKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import type { ChunkContext } from '../ChunkContext';
import { flood, isEntered, openingCells } from '../walkGraph';
import { build, walkGraph } from './archetypeChecks';

const steps = parseSteps('backyards,backyards,backyards').steps;

/** Every room of the estates along the walk of a dream of nothing but gardens. */
const estate = [1, 3, 7, 11].flatMap((seed) => {
    const layout = new WorldLayout(seed, { ...emptySave(), steps });
    return [...(layout.journey?.places ?? [])]
        .map(([key]) => chunkOfKey(key))
        .filter((chunk) => liesOnEstate(seed, chunk))
        .map((chunk) => layout.plannedInfo(chunk));
});

const lines = estate.filter(({ record }) => isRailRoom(record.archetype));
const endsOf = ({ worldSeed }: ChunkInfo): readonly Side[] => (estateAxis(worldSeed) === 'x' ? ['w', 'e'] : ['n', 's']);
const runsOver = ({ edges }: ChunkInfo, side: Side): boolean =>
    edges[side].shape.kind === 'open' && isRailRoom(edges[side].neighbor.archetype);
const nameOf = ({ worldSeed, coordinates, record }: ChunkInfo): string =>
    `${record.archetype} ${chunkKey(coordinates)} of seed ${worldSeed}`;

describe('the railway through the estate on the hill', () => {
    it('runs on from room to room in one line, bend for bend', () => {
        expect(lines.length).toBeGreaterThan(30);
        for (const info of lines) {
            const [, end] = endsOf(info);
            if (!runsOver(info, end)) continue;

            const { worldSeed, coordinates } = info;
            const next = railwayMiddle(worldSeed, neighborOf(coordinates, end), 0);
            expect(railwayMiddle(worldSeed, coordinates, 16), nameOf(info)).toBeCloseTo(next, 6);
        }
    });

    it('goes into the dark of a tunnel wherever it does not run on', () => {
        for (const info of lines) {
            const drawn = new Set<string>();
            build(info).mesh.eachTriangle((_positions, _start, material) => drawn.add(material));
            const runsOn = endsOf(info).every((side) => runsOver(info, side));
            expect(drawn.has('tunnelDark'), nameOf(info)).toBe(!runsOn);
        }
    });

    it('is come to at a crossing, and shut off from the streets down both sides of it', () => {
        const isCrossing = ({ record }: ChunkInfo) => record.archetype === 'levelCrossing';
        expect(lines.filter(isCrossing).length).toBeGreaterThan(3);
        for (const info of lines) {
            if (isCrossing(info)) continue;

            for (const side of sides) {
                if (endsOf(info).includes(side)) continue;

                const { isFenced, shape } = info.edges[side];
                expect(isFenced || shape.kind === 'wall', nameOf(info)).toBe(true);
            }
        }
    });

    it('is walked over at a crossing, along between two, and round a tunnel to whatever lies behind', () => {
        for (const info of lines) {
            const context = build(info);
            const graph = walkGraph(context);
            const [first, ...others] = openingCells(context, graph);
            if (!first) continue;

            const reached = flood(graph, first.cells);
            for (const { side, cells } of others)
                expect(isEntered(graph, reached, cells), `${nameOf(info)}, ${side}`).toBe(true);
        }
    });

    it('keeps whoever walks beside it behind its fence, and whoever walks along it on their own side', () => {
        const isBeside = ({ record, edges }: ChunkInfo) =>
            isRailRoom(record.archetype) ||
            (isStreetRoom(record.archetype) && sides.some((side) => isRailRoom(edges[side].neighbor.archetype)));
        for (const info of estate.filter(isBeside)) {
            const context = build(info);
            const graph = walkGraph(context);
            const [way] = openingCells(context, graph);
            if (!way) continue;

            const { cells } = way;
            const reached = flood(graph, cells.slice(Math.floor(cells.length * 0.45), Math.ceil(cells.length * 0.55)));
            const looked = {
                ...info,
                edges: recordOf(sides, (side) => ({ ...info.edges[side], isFenced: undefined })),
            };
            for (const { side, cells: gate } of openingCells(
                { info: looked, raisedWays: [] as ChunkContext['raisedWays'] } as ChunkContext,
                graph,
            ))
                if (info.edges[side].isFenced)
                    expect(isEntered(graph, reached, gate), `${nameOf(info)}, ${side}`).toBe(false);
        }
    });

    it('has the hut of an emergency stair beside a crossing now and then, up from the metro and back', () => {
        const heads = [0, 9].flatMap((seed) => {
            const save = { ...emptySave(), steps: parseSteps('metro,backyards,metro,backyards').steps };
            const layout = new WorldLayout(seed, save);
            const ahead = [...(layout.journey?.places ?? [])].sort(([, a], [, b]) => a.along - b.along);
            for (const [key] of ahead) layout.commitInfo(chunkOfKey(key));
            return Object.keys(save.lifts ?? {})
                .map((key) => layout.plannedInfo(chunkOfKey(key)))
                .filter(({ record }) => record.archetype === 'railwayStairHead');
        });
        expect(heads.length).toBeGreaterThan(0);
        for (const info of heads) {
            expect(build(info).contents().stair, nameOf(info)).toMatchObject({ end: 'head' });
            const isByCrossing = endsOf(info).some(
                (side) => runsOver(info, side) && info.edges[side].neighbor.archetype === 'levelCrossing',
            );
            expect(isByCrossing, nameOf(info)).toBe(true);
        }
    }, 120_000);

    it('is not in worlds begun before there was one', () => {
        useJourneyEdition(1, 38);
        const layout = new WorldLayout(1, { ...emptySave(), steps, journey: 38 });
        const older = [...(layout.journey?.places ?? [])].map(([key]) => layout.chunk(chunkOfKey(key)));
        useJourneyEdition(1, latestJourney);
        expect(older.some(({ archetype }) => isRailRoom(archetype))).toBe(false);
    });
});
