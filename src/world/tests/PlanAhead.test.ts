import type { Drawing, DrawRequest } from '../../construction/chunkWorker';
import type { Drawers } from '../../construction/drawers';
import { PlanAhead } from '../PlanAhead';
import { PlanMirror } from '../planMirror';
import { WorldLayout } from '../WorldLayout';
import { emptySave } from '../worldSave';

describe('the plan ahead', () => {
    test('goes on when the worker that kept it has been let go of', async () => {
        let mirror = new PlanMirror();
        const isAwaited: boolean[] = [];
        const run = async (
            request: DrawRequest,
            _transfer?: Transferable[],
            awaited = () => true,
        ): Promise<Drawing> => {
            if (request.kind !== 'plan') throw new Error('Only the plan is asked for here');

            isAwaited.push(awaited());
            return { kind: 'plan', answer: structuredClone(mirror.answer(structuredClone(request.request))) };
        };
        const layout = new WorldLayout(7, emptySave());
        void layout.exit;
        const plans = new PlanAhead(layout, undefined, { size: 1, run, terminate: () => {} } as unknown as Drawers);
        const first = await plans.room({ x: 0, z: 0 });
        expect(first).toEqual(layout.commitInfo({ x: 0, z: 0 }));
        mirror = new PlanMirror();
        const second = await plans.room({ x: 1, z: 0 });
        expect(second).toEqual(layout.commitInfo({ x: 1, z: 0 }));
        expect(isAwaited.every(Boolean)).toBe(true);

        await plans.air({ x: 0, z: 0 });
        expect(isAwaited[isAwaited.length - 1]).toBe(false);
    });
});
