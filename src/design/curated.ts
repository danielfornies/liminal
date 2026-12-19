import type { WorldPlan } from '../types/world';

/**
 * The curated world: one long walk from the bedroom to the exit, made by hand (`design/AGENTS.md` § The
 * curated world). `pnpm curated:freeze` writes this file again, so it holds data alone: no comments.
 */
export const curatedWorld: WorldPlan = {
    name: 'First Draft',
    seed: 20261219,
    chunks: {
        '0,-1': { zone: 'hotel', archetype: 'hotelCorridor', variant: 0, elevation: 0, finish: 1, mood: 'eerie' },
        '0,-2': { zone: 'hotel', archetype: 'lobby', variant: 0, elevation: 0, finish: 1, mood: 'eerie' },
        '1,-2': { zone: 'hotel', archetype: 'barLounge', variant: 0, elevation: 0, finish: 1, mood: 'eerie' },
        '0,-3': { zone: 'hotel', archetype: 'hotelWing', variant: 0, elevation: 0, finish: 1, mood: 'eerie' },
        '-1,-3': { zone: 'hotel', archetype: 'breakfastRoom', variant: 0, elevation: 0, finish: 2, mood: 'serene' },
        '0,-4': { zone: 'palace', archetype: 'enfilade', variant: 0, elevation: 0, finish: 2, mood: 'dreamy' },
        '1,-4': { zone: 'palace', archetype: 'library', variant: 0, elevation: 0, mood: 'eerie' },
        '1,-5': { zone: 'palace', archetype: 'mirrorGallery', variant: 0, elevation: 0, mood: 'eerie' },
        '1,-6': { zone: 'palace', elevation: 0 },
    },
    edges: {
        'h:0:-1': { kind: 'door', start: 10.96, end: 13.04 },
        'h:0:-2': { kind: 'door', start: 3.92, end: 5.66 },
        'v:1:-2': { kind: 'wide', start: 3.3, end: 11.05 },
        'h:0:-3': { kind: 'door', start: 7.24, end: 8.76 },
        'v:0:-3': { kind: 'door', start: 1.7, end: 3.3 },
        'v:1:-4': { kind: 'wide', start: 10.48, end: 14.72 },
        'h:1:-4': { kind: 'door', start: 10.92, end: 13.08 },
        'h:1:-5': { kind: 'door', start: 11.06, end: 12.95 },
    },
    exit: { x: 1, z: -6 },
};
