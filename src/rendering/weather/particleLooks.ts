import type { Vec2, Vec3 } from '../../types/geometry';
import type { ParticleKind } from '../../types/zones';

/**
 * How a mote is drawn: a `streak` stretched along its motion (rain, blown sand), a `mote` of light, a soft
 * `puff` of steam, a `flake` tumbling as it falls (ash, leaves), or a `glow` of its own (fireflies).
 */
export type ParticleShape = 'streak' | 'mote' | 'puff' | 'flake' | 'glow';

/**
 * How one kind of particle looks and moves. The motes fill a box of air around the eye, fixed in the world
 * and wrapping round as the eye moves, so walking never drags them along; each shows only where its place
 * is thick enough with it (`Atmosphere.particles`), fading in and out at the borders between places.
 */
export type ParticleLook = {
    /** Motes in the box, all of them showing where the place's density reaches `fullDensity`. */
    count: number;
    fullDensity: number;
    /** How far the box reaches round the eye, and below and above it, in metres. */
    radius: number;
    below: number;
    above: number;
    /** Width and length (or height), in metres; each mote is between 0.6 and 1.4 times that. */
    size: Vec2;
    /** Their own motion through still air, metres a second: rain falls, steam rises. */
    velocity: Vec3;
    /** How much of the wind's speed carries them, where the wind reaches. */
    carried: number;
    /** How far each wanders about its path, in metres, and how many times a second. */
    wander: number;
    wanderHertz: number;
    shape: ParticleShape;
    /** `add` for light caught in the air (rain, motes, fireflies), `over` for matter seen against what is behind. */
    blending: 'add' | 'over';
    color: string;
    /** How opaque each is, or for `add`, how much of the light falling on it it sends to the eye. */
    opacity: number;
    /** Light of its own, in linear units, as fireflies have. */
    glow?: number;
    /** Distance from the eye, in metres, within which it fades away rather than smear across the lens. */
    near: Vec2;
    /** How much more of it the gusts lift, as a share of it in a lull: blown sand comes in streams. */
    gusting?: number;
    /** Only in the open air, as rain and blown sand: none under a roof, an awning or a ceiling (see `CoverMap`). */
    fromSky?: boolean;
};

export const particleLooks: Record<ParticleKind, ParticleLook> = {
    rain: {
        // Many fine, faint drops rather than a few bold lines: rain shows as a sheen in the light, not as
        // strokes. None is drawn close enough to the eye to look thick.
        count: 3200,
        fullDensity: 3,
        radius: 10,
        below: -4,
        above: 9,
        size: [0.0035, 0.32],
        velocity: [0, -9, 0],
        carried: 0.45,
        wander: 0,
        wanderHertz: 0,
        shape: 'streak',
        blending: 'add',
        color: '#c4d2e4',
        opacity: 0.3,
        near: [1.4, 3.2],
        fromSky: true,
    },
    sand: {
        // Fine grains in streams, as a haze along the ground more than as strokes.
        count: 1400,
        fullDensity: 0.5,
        radius: 10,
        below: -1.9,
        above: 0.5,
        size: [0.0045, 0.18],
        velocity: [0, -0.15, 0],
        carried: 1.1,
        wander: 0.25,
        wanderHertz: 0.6,
        shape: 'streak',
        blending: 'over',
        color: '#a8814f',
        opacity: 0.5,
        gusting: 1.6,
        near: [1, 2.4],
        fromSky: true,
    },
    dust: {
        count: 500,
        fullDensity: 0.4,
        radius: 5,
        below: -1.6,
        above: 2.6,
        size: [0.005, 0.005],
        velocity: [0, -0.008, 0],
        carried: 0.12,
        wander: 0.22,
        wanderHertz: 0.05,
        shape: 'mote',
        blending: 'add',
        color: '#fff2dc',
        opacity: 1.6,
        near: [0.6, 1.2],
    },
    steam: {
        count: 48,
        fullDensity: 0.8,
        radius: 4.5,
        below: -1.5,
        above: 1.4,
        size: [1.3, 1.3],
        velocity: [0, 0.22, 0],
        carried: 0.25,
        wander: 0.45,
        wanderHertz: 0.04,
        shape: 'puff',
        blending: 'over',
        color: '#e8e8e6',
        opacity: 0.075,
        near: [0.7, 1.8],
    },
    ash: {
        count: 260,
        fullDensity: 0.05,
        radius: 8,
        below: -1.6,
        above: 5,
        size: [0.022, 0.022],
        velocity: [0, -0.28, 0],
        carried: 0.3,
        wander: 0.35,
        wanderHertz: 0.11,
        shape: 'flake',
        blending: 'over',
        color: '#8d8a86',
        opacity: 0.8,
        near: [0.8, 1.6],
    },
    leaves: {
        count: 110,
        fullDensity: 0.1,
        radius: 10,
        below: -1.6,
        above: 6,
        size: [0.07, 0.05],
        velocity: [0, -0.55, 0],
        carried: 0.75,
        wander: 0.5,
        wanderHertz: 0.18,
        shape: 'flake',
        blending: 'over',
        color: '#6b5432',
        opacity: 0.95,
        near: [0.9, 1.8],
    },
    fireflies: {
        count: 40,
        fullDensity: 0.1,
        radius: 12,
        below: -1.4,
        above: 2.2,
        size: [0.022, 0.022],
        velocity: [0, 0, 0],
        carried: 0.05,
        wander: 1.1,
        wanderHertz: 0.035,
        shape: 'glow',
        blending: 'add',
        color: '#d6ff7a',
        opacity: 1,
        glow: 3.5,
        near: [1, 2.5],
    },
};
