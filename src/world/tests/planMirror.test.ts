import { worldConfig } from '../../design/worldConfig';
import { AirBake, KeptPlan } from '../../rendering/atmosphere/AirBake';
import type { ChunkCoordinates } from '../../types/world';
import { airPlanOf } from '../airPlan';
import { chunkKey, neighborOf } from '../chunkKeys';
import { othersOf, type PlanAnswer, PlanMirror, type PlanQuestion } from '../planMirror';
import { WorldLayout } from '../WorldLayout';
import { emptySave } from '../worldSave';

/** A mirror as a worker holds one: whatever it is told and answers is copied on the way. */
const mirrorOf = (layout: WorldLayout) => {
    const mirror = new PlanMirror();
    let inStepWith: number | undefined;
    return (question: PlanQuestion): PlanAnswer => {
        const { seed, save, revision } = layout;
        const { chunks, edges, discovered } = save;
        const whole = inStepWith === revision ? {} : { whole: { seed, overrides: {}, chunks, edges, discovered } };
        inStepWith = revision;
        const answer = structuredClone(mirror.answer(structuredClone({ question, others: othersOf(save), ...whole })));
        if (answer.kind === 'room' || answer.kind === 'stretch') layout.adopt(answer.change);
        return answer;
    };
};

/** The rooms of a walk from the bedroom, each through the door that leads on, as far as `rooms` of them. */
const walkOf = (layout: WorldLayout, rooms: number, settle: (here: ChunkCoordinates) => void): ChunkCoordinates[] => {
    const walked: ChunkCoordinates[] = [{ x: 0, z: 0 }];
    const been = new Set([chunkKey(walked[0])]);
    for (let here = walked[0]; walked.length < rooms; ) {
        settle(here);
        const side = layout.wayOn(here);
        const next = side && neighborOf(here, side);
        if (!next || been.has(chunkKey(next))) break;

        been.add(chunkKey(next));
        walked.push(next);
        here = next;
    }
    return walked;
};

describe('a mirror of the plan', () => {
    test.each([7, 11])('settles every room and every turn of world %i as the page would', (seed) => {
        // Worked out in two worlds of the same seed, one at a time, since the rules keep the stretches chosen by seed.
        const walkThrough = (isMirrored: boolean) => {
            const layout = new WorldLayout(seed, emptySave());
            void layout.exit;
            const ask = mirrorOf(layout);
            const infos: unknown[] = [];
            const walked = walkOf(layout, 24, (here) => {
                if (isMirrored) ask({ kind: 'stretch', here });
                else layout.dreamAhead(here);
                for (const coordinates of [
                    here,
                    ...(['n', 'e', 's', 'w'] as const).map((side) => neighborOf(here, side)),
                ]) {
                    const answer = isMirrored ? ask({ kind: 'room', coordinates }) : undefined;
                    // A record goes on being written to in the save it is part of.
                    infos.push(structuredClone(answer?.kind === 'room' ? answer.info : layout.commitInfo(coordinates)));
                }
            });
            return { walked, infos, save: layout.save };
        };
        const plain = structuredClone(walkThrough(false));
        const mirrored = walkThrough(true);
        expect(plain.walked.length).toBe(24);
        expect(mirrored.walked).toEqual(plain.walked);
        // The dreamer chose the way on at least once.
        expect(plain.save.stretches?.length).toBeGreaterThan(0);
        expect(mirrored.infos).toEqual(plain.infos);
        expect(mirrored.save).toEqual(plain.save);
    });

    test('bakes the air the page would', () => {
        const layout = new WorldLayout(7, emptySave());
        void layout.exit;
        const center = { x: 1, z: 0 };
        const answer = mirrorOf(layout)({ kind: 'air', center });
        const bake = new AirBake(new KeptPlan(airPlanOf(layout)), (point) => layout.landAt(point), center);
        while (!bake.isDone) bake.step();
        const here = bake.finish();
        expect(answer.kind === 'air' && answer.air.data).toEqual(here.data);
        expect(answer.kind === 'air' && answer.air.sky).toEqual(here.sky);
        expect(here.data.length % worldConfig.chunkSize).toBe(0);
    });

    test('asks to be told of a world it was never told of', () => {
        const question = { kind: 'room', coordinates: { x: 0, z: 0 } } as const;
        expect(new PlanMirror().answer({ question, others: {} }).kind).toBe('lost');
    });
});
