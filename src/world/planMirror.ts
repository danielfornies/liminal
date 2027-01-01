import { type FarChunk, type FarDrawing, farDrawings } from '../construction/standIn';
import { AirBake, type BakedAir, KeptPlan } from '../rendering/atmosphere/AirBake';
import type { ChunkInfo } from '../types/chunk';
import type { ChunkCoordinates, ChunkRecord, EdgeShape } from '../types/world';
import { airPlanOf } from './airPlan';
import type { PlannedStandIn } from './StandInRing';
import { type LayoutOverrides, WorldLayout } from './WorldLayout';
import type { WorldSave } from './worldSave';

/** What the plan never reads of a save, or a mirror need not be told: what only the page keeps, and it is told of apart. */
type KeptFromMirror = 'chunks' | 'edges' | 'discovered' | 'player' | 'playSeconds' | 'left' | 'doors';

/** What a save holds besides its rooms and edges, small enough to be told with every question. */
export type OtherAnswers = Omit<WorldSave, KeptFromMirror>;

export const othersOf = ({
    chunks: _chunks,
    edges: _edges,
    discovered: _discovered,
    player: _player,
    playSeconds: _playSeconds,
    left: _left,
    doors: _doors,
    ...others
}: WorldSave): OtherAnswers => others;

/** What answering a question settled in the save. What is undefined, or `gone`, was taken out of it. */
export type SaveChange = {
    chunks: [string, ChunkRecord | undefined][];
    edges: [string, EdgeShape | undefined][];
    others: { changed: Partial<OtherAnswers>; gone: (keyof OtherAnswers)[] };
};

export type PlanQuestion =
    /** Settles a room to be built, as `WorldLayout.commitInfo` does. */
    | { kind: 'room'; coordinates: ChunkCoordinates }
    /** Lets the dreamer choose the way on, as `WorldLayout.dreamAhead` does. */
    | { kind: 'stretch'; here: ChunkCoordinates }
    /** Plans chunks as they would be built, settling nothing, as `WorldLayout.plannedInfo` does, and draws them as they look from afar. */
    | { kind: 'glimpse'; wanted: readonly FarChunk[]; drawing: FarDrawing }
    /** Bakes the air round a chunk (see `AtmosphereMap`). */
    | { kind: 'air'; center: ChunkCoordinates };

/** A world as a mirror takes it up, whole. */
export type WholeWorld = { seed: number; overrides: LayoutOverrides } & Pick<
    WorldSave,
    'chunks' | 'edges' | 'discovered'
>;

export type PlanRequest = { question: PlanQuestion; others: OtherAnswers; whole?: WholeWorld };

export type PlanAnswer =
    | { kind: 'room'; info: ChunkInfo; change: SaveChange }
    | { kind: 'stretch'; change: SaveChange }
    | { kind: 'glimpse'; standIns: PlannedStandIn[] }
    | { kind: 'air'; air: BakedAir }
    /** The mirror holds no world, as in a worker that took a broken one's place, and has to be told it whole. */
    | { kind: 'lost' };

/** A save's answers as text, by key, to tell later which of them changed. */
type Written = { chunks: Map<string, string>; edges: Map<string, string>; others: Map<keyof OtherAnswers, string> };

const write = (save: WorldSave): Written => {
    const others = othersOf(save);
    const isSet = (key: keyof OtherAnswers) => others[key] !== undefined;
    return {
        chunks: new Map(Object.entries(save.chunks).map(([key, each]) => [key, JSON.stringify(each)])),
        edges: new Map(Object.entries(save.edges).map(([key, each]) => [key, JSON.stringify(each)])),
        others: new Map(
            (Object.keys(others) as (keyof OtherAnswers)[])
                .filter(isSet)
                .map((key) => [key, JSON.stringify(others[key])]),
        ),
    };
};

/** The keys that differ between two writings of the same answers. */
const changedKeys = <K>(before: Map<K, string>, after: Map<K, string>): K[] => [
    ...[...after].flatMap(([key, text]) => (before.get(key) === text ? [] : [key])),
    ...[...before.keys()].filter((key) => !after.has(key)),
];

/**
 * A second copy of the world's plan, kept in step with the page's by what it is told with every question, which settles
 * what the page then takes over (`WorldLayout.adopt`). Planning a room goes through hundreds of others, and choosing the
 * way on through thousands, for longer than a frame lasts, so a worker does both here (`construction/chunkWorker.ts`).
 */
export class PlanMirror {
    private world?: { layout: WorldLayout; air: KeptPlan; written: Written };

    answer({ question, others, whole }: PlanRequest): PlanAnswer {
        if (whole) this.takeUp(whole, others);
        const { world } = this;
        if (!world) return { kind: 'lost' };

        const { layout, air } = world;
        this.hear(others);
        switch (question.kind) {
            case 'room': {
                const info = layout.commitInfo(question.coordinates);
                return { kind: 'room', info, change: this.settled() };
            }
            case 'stretch':
                // What is ahead may be another place by now than the air was read as.
                if (layout.dreamAhead(question.here)) air.forget(true);
                return { kind: 'stretch', change: this.settled() };
            case 'glimpse':
                return {
                    kind: 'glimpse',
                    standIns: question.wanted.map(({ coordinates, grain }) => {
                        const info = layout.plannedInfo(coordinates);
                        return { info, batches: farDrawings[question.drawing](info, grain) };
                    }),
                };
            case 'air': {
                air.forget();
                const bake = new AirBake(air, (point) => layout.landAt(point), question.center);
                while (!bake.isDone) bake.step();
                return { kind: 'air', air: bake.finish() };
            }
        }
    }

    private takeUp({ seed, overrides, chunks, edges, discovered }: WholeWorld, others: OtherAnswers): void {
        const save: WorldSave = { ...others, chunks, edges, discovered };
        const layout = new WorldLayout(seed, save, overrides);
        this.world = { layout, air: new KeptPlan(airPlanOf(layout)), written: write(save) };
    }

    /** Takes in what changed on the page besides rooms and edges. What did not stays the very same, as what is kept of it relies on. */
    private hear(others: OtherAnswers): void {
        const { world } = this;
        if (!world) return;

        const { save } = world.layout;
        const told = write({ ...others, chunks: {}, edges: {} }).others;
        for (const key of changedKeys(world.written.others, told))
            if (told.has(key)) Object.assign(save, { [key]: others[key] });
            else delete save[key];
        world.written.others = told;
    }

    /** What the last answer settled. */
    private settled(): SaveChange {
        const { world } = this;
        if (!world) throw new Error('A mirror with no world settled something');

        const { save } = world.layout;
        const before = world.written;
        const after = write(save);
        world.written = after;
        const changed = changedKeys(before.others, after.others);
        const kept = changed.filter((key) => after.others.has(key));
        const others = othersOf(save);
        return {
            chunks: changedKeys(before.chunks, after.chunks).map((key) => [key, save.chunks[key]]),
            edges: changedKeys(before.edges, after.edges).map((key) => [key, save.edges[key]]),
            others: {
                changed: Object.fromEntries(kept.map((key) => [key, others[key]])),
                gone: changed.filter((key) => !after.others.has(key)),
            },
        };
    }
}
