import type { Act } from '../../types/world';

/**
 * An act of the curated world (`design/AGENTS.md` § The curated world). `pnpm curated:freeze` writes this
 * file again, so it holds data alone: what it is meant to be goes in its `note`.
 */
export const gildedRooms: Act = {
    name: 'The Gilded Rooms',
    note: 'Through a door at the end of the guest wing into a palace: an enfilade, the library off it, the hall of mirrors, and the exit beyond.',
    chunks: {
        '0,-4': { zone: 'palace', archetype: 'enfilade', variant: 0, elevation: 0, finish: 2, mood: 'dreamy' },
        '1,-4': { zone: 'palace', archetype: 'library', variant: 0, elevation: 0, mood: 'eerie' },
        '1,-5': { zone: 'palace', archetype: 'mirrorGallery', variant: 0, elevation: 0, mood: 'eerie' },
        '1,-6': { zone: 'palace', elevation: 0 },
    },
    edges: {
        'h:0:-3': { kind: 'door', start: 7.24, end: 8.76 },
        'v:1:-4': { kind: 'wide', start: 10.48, end: 14.72 },
        'h:1:-4': { kind: 'door', start: 10.92, end: 13.08 },
        'h:1:-5': { kind: 'door', start: 11.06, end: 12.95 },
    },
};
