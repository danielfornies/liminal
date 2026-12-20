import { describe, expect, test } from 'vitest';
import { sampleConfig } from '../../design/samples';
import type { PropPlacement } from '../../types/geometry';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { addFountain } from '../elements/structure';
import { addArcadeCabinet } from '../props/cityProps';
import { addGramophone, addTelevision } from '../props/homeProps';
import { addServerRack } from '../props/officeProps';
import { addStatue } from '../props/sculptureProps';

const layout = new WorldLayout(7, emptySave(), { zone: 'palace', archetype: 'portraitGallery' });
const info = layout.commitInfo({ x: 2, z: 1 });

/** The emitters of a chunk where `draw` puts things, in world metres. */
const emittersOf = (draw: (context: ChunkContext) => void) => {
    const context = new ChunkContext(info);
    draw(context);
    return context.contents().emitters;
};

const statue = (context: ChunkContext, placement: PropPlacement) =>
    addStatue(context, placement, { pose: 'standing', material: 'marbleWhite', plinth: 'marbleWhite' });

describe('things that sound', () => {
    test('a gramophone, and a television only while it is on', () => {
        const kinds = emittersOf((context) => {
            addGramophone(context, { position: [3, 3], turns: 0 });
            addTelevision(context, { position: [6, 3], turns: 0 }, true);
            addTelevision(context, { position: [9, 3], turns: 0 }, false);
        }).map((emitter) => emitter.kind);
        expect(kinds.sort()).toEqual(['gramophone', 'television']);
    });

    test('things that run on their own: a fountain, a rack of servers, and a cabinet only while it is on', () => {
        const kinds = emittersOf((context) => {
            addFountain(context, [4, 4], 1.4);
            addServerRack(context, { position: [9, 3], turns: 0 });
            addArcadeCabinet(context, { position: [12, 3], turns: 0 }, 'neonPink', { isOn: true });
            addArcadeCabinet(context, { position: [12, 8], turns: 0 }, 'neonPink', { isOn: false });
        }).map((emitter) => emitter.kind);
        expect(kinds.sort()).toEqual(['arcadeMachine', 'fountain', 'serverRack']);
    });

    test('statues standing together murmur as one group, and a statue alone is silent', () => {
        const emitters = emittersOf((context) => {
            for (const x of [3, 5, 7]) statue(context, { position: [x, 4], turns: 0 });
            statue(context, { position: [13, 13], turns: 0 });
        });
        expect(emitters).toHaveLength(1);
        const [group] = emitters;
        expect(group.kind).toBe('statues');
        expect(group.position[0] - 2 * 16).toBeCloseTo(5, 1);
        expect(group.position[2] - 16).toBeCloseTo(4, 1);
    });

    test('statues too far apart never group', () => {
        const apart = sampleConfig.statueGroup.reach + 0.5;
        const emitters = emittersOf((context) => {
            for (let index = 0; index < 3; index++) statue(context, { position: [2 + index * apart, 8], turns: 0 });
        });
        expect(emitters).toHaveLength(0);
    });
});
