import { drawChunk } from '../../construction/buildChunk';
import { type ArchetypeId, archetypes } from '../../design/archetypes';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { acousticsOf } from '../roomAcoustics';
import { echoConfig, tailShares } from '../roomEcho';

const answerOf = (archetype: ArchetypeId) => {
    const layout = new WorldLayout(41, emptySave(), { zone: archetypes[archetype].zone, archetype });
    return acousticsOf(drawChunk(layout.commitInfo({ x: 3, z: -5 })).surfaces);
};

describe('how a room answers', () => {
    test('goes on for seconds in a church or a bath, and hardly at all in a flat or out of doors', () => {
        const [church, bath, flat, meadow] = (['nave', 'grandPool', 'throughFlat', 'loneTree'] as const).map(answerOf);
        expect(church.seconds).toBeGreaterThan(3);
        expect(bath.seconds).toBeGreaterThan(2);
        expect(flat.seconds).toBeLessThan(1.3);
        expect(meadow.seconds).toBeLessThan(0.6);
        expect(church.reach).toBeGreaterThan(flat.reach * 1.5);
    });

    test('is duller where there is carpet underfoot', () => {
        expect(answerOf('hotelCorridor').brightness).toBeLessThan(answerOf('officeWing').brightness - 0.2);
    });

    test('is nothing in a place with nothing in it', () => {
        const { seconds } = acousticsOf({ materials: [], records: new Float64Array() });
        expect(seconds).toBeLessThan(0.5);
    });
});

describe('the echoes a room is heard through', () => {
    test('are the two its own lies between, and together as loud as one', () => {
        for (const seconds of [0.1, 0.35, 0.6, 1.3, 2, 5, 8, 20]) {
            const shares = tailShares(seconds);
            expect(shares.reduce((sum, share) => sum + share)).toBeCloseTo(1);
            expect(shares.filter((share) => share > 0).length).toBeLessThanOrEqual(2);
        }
        expect(tailShares(echoConfig.tails[2])[2]).toBe(1);
        expect(tailShares(3)[2]).toBeGreaterThan(0);
        expect(tailShares(3)[3]).toBeGreaterThan(0);
    });
});
