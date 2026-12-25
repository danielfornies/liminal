import type { Act } from '../../types/world';

/**
 * An act of the curated world (`design/AGENTS.md` § The curated world). `pnpm curated:freeze` writes this
 * file again, so it holds data alone: what it is meant to be goes in its `note`.
 */
export const arrival: Act = {
    name: 'Arrival',
    note: 'Out of the bedroom, through the house at night and out of its front door into the hallway of home again, too long and turning where no house could, into a hotel at night: the lobby with a bar off it, a guest wing and a breakfast room laid for no one.',
    chunks: {
        '0,-1': { zone: 'bedroom', archetype: 'house', variant: 0, elevation: 0, mood: 'serene' },
        '-1,-1': { zone: 'bedroom', archetype: 'homeHallway', variant: 0, elevation: 0, mood: 'serene' },
        '-1,-2': { zone: 'bedroom', archetype: 'homeHallway', variant: 0, elevation: 0, mood: 'serene' },
        '0,-2': { zone: 'hotel', archetype: 'lobby', variant: 0, elevation: 0, finish: 1, mood: 'eerie' },
        '1,-2': { zone: 'hotel', archetype: 'barLounge', variant: 0, elevation: 0, finish: 1, mood: 'eerie' },
        '0,-3': { zone: 'hotel', archetype: 'hotelWing', variant: 0, elevation: 0, finish: 1, mood: 'eerie' },
        '-1,-3': { zone: 'hotel', archetype: 'breakfastRoom', variant: 0, elevation: 0, finish: 2, mood: 'serene' },
    },
    edges: {
        'h:0:-1': 'wall',
        'v:0:-1': { kind: 'door', start: 8.4, end: 9.4 },
        'h:-1:-1': 'open',
        'h:-1:-2': 'wall',
        'v:0:-2': { kind: 'door', start: 7.3, end: 8.7 },
        'h:0:-2': { kind: 'door', start: 3.92, end: 5.66 },
        'v:1:-2': { kind: 'wide', start: 3.3, end: 11.05 },
        'v:0:-3': { kind: 'door', start: 1.7, end: 3.3 },
    },
};
