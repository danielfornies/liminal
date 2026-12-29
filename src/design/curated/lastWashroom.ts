import type { Act } from '../../types/world';

/**
 * An act of the curated world (`design/AGENTS.md` § The curated world). `pnpm curated:freeze` writes this
 * file again, so it holds data alone: what it is meant to be goes in its `note`.
 */
export const lastWashroom: Act = {
    name: 'The Last Washroom',
    note: 'Out of the hall of mirrors and back in the hotel for one small room: a lobby shut off by a wall, a washroom to walk through, its glass facing whoever comes in, and someone in it who is not in the room. Beyond it lies the hallway of home again, bare and browned with age, straight to the exit.',
    chunks: {
        '1,-6': { zone: 'hotel', archetype: 'hotelWashroom', variant: 0, elevation: 0, finish: 1, mood: 'eerie' },
        '1,-7': { zone: 'bedroom', archetype: 'homeHallway', variant: 0, elevation: 0, finish: 1, mood: 'serene' },
        '1,-8': { zone: 'bedroom', archetype: 'homeHallway', variant: 0, elevation: 0, finish: 1, mood: 'serene' },
        '1,-9': { zone: 'bedroom', elevation: 0, finish: 1 },
    },
    edges: {
        'v:1:-6': 'wall',
        'v:1:-7': 'wall',
        'h:1:-5': { kind: 'door', start: 11.06, end: 12.95 },
        'h:1:-6': { kind: 'door', start: 7.3, end: 8.7 },
        'h:1:-7': 'open',
        'h:1:-8': 'open',
    },
};
