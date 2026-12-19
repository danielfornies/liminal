import { hash } from '../shared/random';
import type { WorldPlan } from '../types/world';
import { edgeKey } from '../world/chunkKeys';

/**
 * The world the game is played through, made by hand rather than drawn from a seed: out of the bedroom
 * into a hotel, along its corridors past a bar and a breakfast room, through into a palace and on through
 * its library and its hall of mirrors to the exit. Every room stands on one floor.
 */
export const curatedWorld: WorldPlan = {
    name: 'First Draft',
    seed: 20261219,
    chunks: {
        '0,-1': { zone: 'hotel', archetype: 'hotelCorridor', elevation: 0 },
        '0,-2': { zone: 'hotel', archetype: 'lobby', elevation: 0 },
        '1,-2': { zone: 'hotel', archetype: 'barLounge', elevation: 0 },
        '0,-3': { zone: 'hotel', archetype: 'hotelWing', elevation: 0 },
        '-1,-3': { zone: 'hotel', archetype: 'breakfastRoom', elevation: 0 },
        '0,-4': { zone: 'palace', archetype: 'enfilade', elevation: 0 },
        '1,-4': { zone: 'palace', archetype: 'library', elevation: 0 },
        '1,-5': { zone: 'palace', archetype: 'mirrorGallery', elevation: 0 },
        '1,-6': { zone: 'palace', elevation: 0 },
    },
    edges: {
        [edgeKey({ x: 0, z: -1 }, 'n')]: 'door',
        [edgeKey({ x: 0, z: -2 }, 'e')]: 'wide',
        [edgeKey({ x: 0, z: -2 }, 'n')]: 'door',
        [edgeKey({ x: 0, z: -3 }, 'w')]: 'door',
        [edgeKey({ x: 0, z: -3 }, 'n')]: 'door',
        [edgeKey({ x: 0, z: -4 }, 'e')]: 'wide',
        [edgeKey({ x: 1, z: -4 }, 'n')]: 'door',
        [edgeKey({ x: 1, z: -5 }, 'n')]: 'door',
    },
    exit: { x: 1, z: -6 },
};

/**
 * Which edition of the curated world a save was laid by. Any change to the plan makes a new one, and a save
 * of an older edition takes the plan's answers again (see `WorldLayout`).
 */
export const curatedVersion = hash(JSON.stringify(curatedWorld));
