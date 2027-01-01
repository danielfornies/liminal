import type { Drawers } from '../construction/drawers';
import type { FarChunk, FarDrawing } from '../construction/standIn';
import type { BakedAir } from '../rendering/atmosphere/AirBake';
import type { ChunkInfo } from '../types/chunk';
import type { ChunkCoordinates } from '../types/world';
import { othersOf, type PlanAnswer, type PlanQuestion } from './planMirror';
import type { PlannedStandIn } from './StandInRing';
import type { LayoutOverrides, WorldLayout } from './WorldLayout';

/** How often choosing the way on may come to nothing before the page chooses it after all. */
const mostTries = 3;

/**
 * Has the plan ahead worked out by a worker, which keeps a mirror of it (`planMirror.ts`), so that no frame waits for it.
 * The page tells it of every change it makes itself, and takes over what it settles. An answer the page's own changes
 * have overtaken is let go: it may be wrong by now.
 */
export class PlanAhead {
    /** The layout's revision the mirror is in step with; undefined where it has to be told the whole world. */
    private inStepWith?: number;
    private lastAsked: Promise<unknown> = Promise.resolve();

    constructor(
        private readonly layout: WorldLayout,
        private readonly overrides: LayoutOverrides | undefined,
        /**
         * One worker at most, since it keeps the plan: another that takes its place is told the whole of it. On a phone it is
         * the one that draws the chunks too.
         */
        private readonly planners: Drawers,
    ) {}

    /** Whether there is a worker to ask; otherwise the page plans for itself. */
    get isThere(): boolean {
        return this.planners.size > 0;
    }

    dispose(): void {
        this.planners.terminate();
    }

    /** What a builder needs for a chunk, which is settled by it; undefined where it has to be asked again. */
    async room(coordinates: ChunkCoordinates): Promise<ChunkInfo | undefined> {
        const answer = await this.ask({ kind: 'room', coordinates });
        return answer?.kind === 'room' ? answer.info : undefined;
    }

    /** Lets the dreamer choose the way on from `here`, if it is time to. */
    async chooseAhead(here: ChunkCoordinates): Promise<void> {
        for (let tries = 0; this.isThere && tries < mostTries; tries++)
            if (await this.ask({ kind: 'stretch', here })) return;

        this.layout.dreamAhead(here);
    }

    /** What chunks would be built as, settling nothing, each drawn as it looks from afar; undefined where it has to be asked again. */
    async glimpse(wanted: readonly FarChunk[], drawing: FarDrawing): Promise<PlannedStandIn[] | undefined> {
        const answer = await this.ask({ kind: 'glimpse', wanted, drawing });
        return answer?.kind === 'glimpse' ? answer.standIns : undefined;
    }

    /** The air round a chunk, baked; undefined where it has to be asked again. */
    async air(center: ChunkCoordinates): Promise<BakedAir | undefined> {
        const answer = await this.ask({ kind: 'air', center });
        return answer?.kind === 'air' ? answer.air : undefined;
    }

    /** Asks once all asked before is answered and taken over, so that the mirror is told of the plan as it then stands. */
    private ask(question: PlanQuestion): Promise<PlanAnswer | undefined> {
        const answered = this.lastAsked.then(() => this.askNow(question));
        this.lastAsked = answered;
        return answered;
    }

    private async askNow(question: PlanQuestion): Promise<PlanAnswer | undefined> {
        const { layout } = this;
        const { revision } = layout;
        try {
            let answer = await this.put(question);
            // Another worker took the last one's place, and knows of no world yet.
            if (answer.kind === 'lost') {
                this.inStepWith = undefined;
                answer = await this.put(question);
            }
            // Changed on the page meanwhile, the plan is no longer the one that was asked of.
            if (layout.revision !== revision) return undefined;

            if ('change' in answer) layout.adopt(answer.change);
            return answer;
        } catch (error) {
            console.error('The plan could not be worked out ahead', error);
            this.inStepWith = undefined;
            return undefined;
        }
    }

    /** Puts a question to the worker, with whatever of the plan it does not know of yet. */
    private async put(question: PlanQuestion): Promise<PlanAnswer> {
        const { layout, overrides = {} } = this;
        const { save, seed, revision } = layout;
        const whole = this.inStepWith === revision ? {} : { whole: { seed, overrides, ...wholeOf(save) } };
        this.inStepWith = revision;
        const request = { question, others: othersOf(save), ...whole };
        // What lies far off and the air wait their turn behind the chunks to draw; a room's plan goes before them.
        const isPressing = question.kind === 'room' || question.kind === 'stretch';
        const drawing = await this.planners.run({ kind: 'plan', request }, [], () => isPressing);
        if (drawing.kind !== 'plan') throw new Error('A worker drew something where the plan was asked for');
        return drawing.answer;
    }
}

const wholeOf = ({ chunks, edges, discovered }: WorldLayout['save']) => ({ chunks, edges, discovered });
