import type { Act } from '../../types/world';

/**
 * An act of the curated world (`design/AGENTS.md` § The curated world). `pnpm curated:freeze` writes this
 * file again, so it holds data alone: what it is meant to be goes in its `note`.
 */
export const gildedRooms: Act = {
    name: 'The Gilded Rooms',
    note: 'Through a door at the end of the guest wing into a palace: an enfilade, the library off it, and the hall of mirrors. The other way round from the enfilade to the mirrors goes through a vast dark hall, where a lion of black marble lies in a faint light.',
    chunks: {
        '0,-4': { zone: 'palace', archetype: 'enfilade', variant: 0, elevation: 0, finish: 2, mood: 'dreamy' },
        '1,-4': { zone: 'palace', archetype: 'library', variant: 0, elevation: 0, mood: 'eerie' },
        '-2,-7': { zone: 'palace', archetype: 'lionHall', variant: 6, elevation: 0, finish: 2, mood: 'solitary' },
        '-1,-7': { zone: 'palace', archetype: 'lionHall', variant: 10, elevation: 0, finish: 2, mood: 'solitary' },
        '0,-7': { zone: 'palace', archetype: 'lionHall', variant: 14, elevation: 0, finish: 2, mood: 'solitary' },
        '-2,-6': { zone: 'palace', archetype: 'lionHall', variant: 18, elevation: 0, finish: 2, mood: 'solitary' },
        '-1,-6': { zone: 'palace', archetype: 'lionHall', variant: 22, elevation: 0, finish: 2, mood: 'solitary' },
        '0,-6': { zone: 'palace', archetype: 'lionHall', variant: 26, elevation: 0, finish: 2, mood: 'solitary' },
        '-2,-5': { zone: 'palace', archetype: 'lionHall', variant: 30, elevation: 0, finish: 2, mood: 'solitary' },
        '-1,-5': { zone: 'palace', archetype: 'lionHall', variant: 34, elevation: 0, finish: 2, mood: 'solitary' },
        '0,-5': { zone: 'palace', archetype: 'lionHall', variant: 38, elevation: 0, finish: 2, mood: 'solitary' },
        '1,-5': { zone: 'palace', archetype: 'mirrorGallery', variant: 0, elevation: 0, mood: 'eerie' },
    },
    edges: {
        'h:0:-3': { kind: 'door', start: 7.24, end: 8.76 },
        'h:0:-4': { kind: 'door', start: 1.4, end: 3.1 },
        'v:1:-4': { kind: 'wide', start: 10.48, end: 14.72 },
        'h:1:-4': { kind: 'door', start: 10.92, end: 13.08 },
        'v:-1:-7': 'open',
        'v:0:-7': 'open',
        'v:-1:-6': 'open',
        'v:0:-6': 'open',
        'v:-1:-5': 'open',
        'v:0:-5': 'open',
        'h:-2:-6': 'open',
        'h:-1:-6': 'open',
        'h:0:-6': 'open',
        'h:-2:-5': 'open',
        'h:-1:-5': 'open',
        'h:0:-5': 'open',
        'v:1:-5': { kind: 'door', start: 7.28, end: 8.71 },
    },
};
