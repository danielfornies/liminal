import type { ChunkContext } from '../../construction/ChunkContext';
import { addBoneChandelier } from '../../construction/props/catacombProps';
import { addChairTower } from '../../construction/props/classroomProps';
import { addTyreTower } from '../../construction/props/outdoorProps';
import { addSaunaStove } from '../../construction/props/saunaProps';
import {
    addFallenMirrorBall,
    addGreatClaw,
    addGreatHook,
    addHandsets,
    addLampSpiral,
    addLostBalloons,
    addLowBulb,
    addPegPendulum,
    addStoppedPlanes,
    addWaterDrop,
} from '../../construction/props/stairwellProps';
import { addLiftCage, liftCage } from '../../construction/props/tenementProps';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import type { ZoneId } from '../../types/world';
import { claimNearMiddle, randomTurns } from './recipes';
import { type SchoolEra, schoolEraOf } from './schoolRooms';

/** The one thing in the open middle of a stair hall: it goes the whole way up, so it is met again from every floor. */
type Well = {
    /** Half the floor it takes, each way. */
    half: number;
    mood: Parameters<ChunkContext['addSight']>[2];
    draw: (context: ChunkContext, at: Vec2) => void;
};

const schoolWells = {
    secondary: {
        half: 0.5,
        mood: 'dreadful',
        draw: (context, position) =>
            addChairTower(context, { position, turns: randomTurns(context.random) }, context.ceilingHeight - 0.1),
    },
    infants: { half: 1, mood: 'wondrous', draw: addStoppedPlanes },
    grammar: { half: 1.85, mood: 'wondrous', draw: addPegPendulum },
    university: { half: 1.85, mood: 'wondrous', draw: addPegPendulum },
    modern: { half: 1, mood: 'wondrous', draw: addStoppedPlanes },
} satisfies Record<SchoolEra, Well>;

/** What each kind of place has in its stair halls. A place that is all bare walls and light has nothing. */
const wells: Partial<Record<ZoneId, Well>> = {
    office: { half: 1, mood: 'dreadful', draw: addHandsets },
    service: { half: 0.4, mood: 'sombre', draw: addLowBulb },
    sewer: {
        half: 1.4,
        mood: 'sombre',
        draw: (context, at) =>
            addWaterDrop(context, at, {
                pipe: 'metalRust',
                basin: 'sewerConcrete',
                water: 'sewerFall',
                surface: 'sewerWater',
                half: 0.38,
                color: 0xd8e6b8,
            }),
    },
    spa: {
        half: 0.9,
        mood: 'wondrous',
        draw: (context, at) =>
            addWaterDrop(context, at, {
                pipe: 'brass',
                basin: 'spaWall',
                water: 'bathFall',
                surface: 'water',
                half: 0.12,
                color: 0xcdf0ff,
            }),
    },
    sauna: {
        half: 0.75,
        mood: 'tender',
        draw: (context, position) => addSaunaStove(context, { position, turns: randomTurns(context.random) }),
    },
    parking: { half: 0.6, mood: 'sombre', draw: addTyreTower },
    arcade: { half: 1.6, mood: 'dreadful', draw: addGreatClaw },
    furnitureStore: { half: 1.4, mood: 'wondrous', draw: addLampSpiral },
    fairHall: { half: 1.5, mood: 'nostalgic', draw: addLostBalloons },
    club: { half: 1.15, mood: 'wondrous', draw: addFallenMirrorBall },
    works: { half: 0.9, mood: 'dreadful', draw: addGreatHook },
    flats: {
        half: liftCage.half + 0.05,
        mood: 'sombre',
        draw: (context, at) => addLiftCage(context, at, { car: context.random.range(0.5, 1.4) }),
    },
    catacombs: {
        half: 0.7,
        mood: 'dreadful',
        draw: (context, at) =>
            addBoneChandelier(context, at, {
                top: context.ceilingHeight,
                drop: context.ceilingHeight - 2.3,
                lit: true,
                candela: 14,
            }),
    },
};

/** Puts what its place has for it in the open middle of a stair hall, where the stairs leave room. */
export const fillWell = (context: ChunkContext): void => {
    const { worldSeed, coordinates, record } = context.info;
    const well = record.zone === 'school' ? schoolWells[schoolEraOf(context)] : wells[record.zone];
    const middle = well && claimNearMiddle(context, well.half, 0.8);
    if (!middle) return;

    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'stairwell'));
    context.withRandom(random, () => well.draw(context, middle));
    context.addSight(middle, 2, well.mood);
};
