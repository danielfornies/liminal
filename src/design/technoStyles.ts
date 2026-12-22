import type { Vec2 } from '../types/geometry';

/**
 * The kinds of techno the clubs play, and what each is made of. A track draws its tempo, key, sounds and
 * patterns from its style's odds (`audio/technoTrack.ts`), so two tracks of one style are still two tracks.
 */

/** Semitones over the root each scale allows. */
export const technoScales = {
    minor: [0, 2, 3, 5, 7, 8, 10],
    phrygian: [0, 1, 3, 5, 7, 8, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    blues: [0, 3, 5, 6, 7, 10],
    /** Hardly a tune: the root, its fifth and the note that sours them. */
    bare: [0, 1, 7],
} as const satisfies Record<string, readonly number[]>;

export type TechnoScale = keyof typeof technoScales;

export type KickSound = 'round' | 'deep' | 'hard' | 'tight';
/** What the bottom end does between the kicks. */
export type LowSound = 'rumble' | 'offbeat' | 'rolling' | 'syncopated' | 'sub';
export type HatPattern = 'offbeat' | 'sixteenths' | 'shuffle' | 'ride' | 'sparse';
export type BackbeatSound = 'clap' | 'snare' | 'rim';
export type PercussionSound = 'toms' | 'congas' | 'metal' | 'shaker' | 'clave';
export type LeadSound = 'acid' | 'bleep' | 'hoover' | 'pluck' | 'bell' | 'chant';
export type ChordSound = 'dub' | 'detroit' | 'rave';
export type AtmosphereSound = 'wash' | 'drone' | 'strings' | 'siren';

type Odds<Sound extends string> = Partial<Record<Sound, number>>;

export type TechnoStyle = {
    /** Beats a minute, slowest and fastest. */
    tempo: Vec2;
    /** How late every other sixteenth falls, as a share of a sixteenth, least and most. */
    swing: Vec2;
    /** Whether the kick falls on every beat, or breaks up over the bar. */
    beat: 'four' | 'broken';
    scales: Odds<TechnoScale>;
    kick: Odds<KickSound>;
    low: Odds<LowSound>;
    hat: Odds<HatPattern>;
    backbeat: Odds<BackbeatSound | 'none'>;
    percussion: Odds<PercussionSound | 'none'>;
    lead: Odds<LeadSound | 'none'>;
    chord: Odds<ChordSound | 'none'>;
    atmosphere: Odds<AtmosphereSound>;
};

export const technoStyles = {
    /** A concrete hall at three in the morning: a kick with a rumble rolling after it. */
    warehouse: {
        tempo: [130, 137],
        swing: [0, 0.08],
        beat: 'four',
        scales: { phrygian: 2, minor: 1, bare: 2 },
        kick: { hard: 1, deep: 2 },
        low: { rumble: 1 },
        hat: { offbeat: 2, ride: 2, sixteenths: 1 },
        backbeat: { clap: 2, none: 1 },
        percussion: { metal: 2, toms: 1, shaker: 1 },
        lead: { chant: 1, bleep: 1, hoover: 1 },
        chord: { rave: 1, dub: 1, none: 1 },
        atmosphere: { drone: 2, wash: 1, siren: 1 },
    },
    /** One squelching line that opens and closes, and will not let go. */
    acid: {
        tempo: [128, 139],
        swing: [0, 0.15],
        beat: 'four',
        scales: { phrygian: 1, blues: 2, minor: 1 },
        kick: { round: 2, tight: 1 },
        low: { sub: 2, offbeat: 1 },
        hat: { offbeat: 2, sixteenths: 2 },
        backbeat: { clap: 2, snare: 1 },
        percussion: { congas: 1, clave: 1, none: 1 },
        lead: { acid: 1 },
        chord: { rave: 1, none: 3 },
        atmosphere: { wash: 2, siren: 1 },
    },
    /** Chords sinking away through echoes, under water. */
    dub: {
        tempo: [120, 127],
        swing: [0.05, 0.22],
        beat: 'four',
        scales: { minor: 2, dorian: 2 },
        kick: { deep: 1, round: 2 },
        low: { sub: 2, syncopated: 2 },
        hat: { offbeat: 1, sparse: 2, shuffle: 2 },
        backbeat: { rim: 2, none: 1 },
        percussion: { shaker: 2, clave: 1, congas: 1 },
        lead: { bell: 1, none: 3 },
        chord: { dub: 1 },
        atmosphere: { wash: 3, strings: 1 },
    },
    /** Hardly anything: clicks, a short bass, a bleep that answers it. */
    minimal: {
        tempo: [123, 129],
        swing: [0.08, 0.28],
        beat: 'four',
        scales: { blues: 2, dorian: 1, bare: 1 },
        kick: { tight: 3, round: 1 },
        low: { syncopated: 3, offbeat: 1 },
        hat: { sparse: 2, shuffle: 2 },
        backbeat: { rim: 1, clap: 1 },
        percussion: { clave: 2, metal: 1, congas: 2 },
        lead: { bleep: 2, pluck: 2 },
        chord: { none: 3, dub: 1 },
        atmosphere: { wash: 1, drone: 1 },
    },
    /** Too fast and too loud: a kick driven till it tears. */
    hard: {
        tempo: [142, 151],
        swing: [0, 0.04],
        beat: 'four',
        scales: { phrygian: 3, bare: 1 },
        kick: { hard: 1 },
        low: { rolling: 2, offbeat: 2, rumble: 1 },
        hat: { offbeat: 2, ride: 1 },
        backbeat: { clap: 1, snare: 1 },
        percussion: { metal: 2, toms: 1 },
        lead: { hoover: 3, acid: 1, chant: 1 },
        chord: { rave: 1, none: 2 },
        atmosphere: { siren: 2, drone: 1 },
    },
    /** Strings and warm chords over a machine that swings, from a city that emptied. */
    detroit: {
        tempo: [125, 133],
        swing: [0.08, 0.24],
        beat: 'four',
        scales: { dorian: 2, minor: 2 },
        kick: { round: 1 },
        low: { syncopated: 2, rolling: 1 },
        hat: { shuffle: 2, sixteenths: 1, ride: 1 },
        backbeat: { clap: 2, snare: 1 },
        percussion: { congas: 2, clave: 1, toms: 1 },
        lead: { pluck: 2, bell: 2, none: 1 },
        chord: { detroit: 1 },
        atmosphere: { strings: 1 },
    },
    /** Short figures of odd lengths turning over one another, so the bar never quite comes round. */
    hypnotic: {
        tempo: [130, 140],
        swing: [0, 0.12],
        beat: 'four',
        scales: { bare: 3, phrygian: 1 },
        kick: { deep: 2, tight: 1 },
        low: { rolling: 2, rumble: 2 },
        hat: { sixteenths: 2, ride: 1, sparse: 1 },
        backbeat: { none: 3, rim: 1 },
        percussion: { toms: 3, congas: 1, metal: 1 },
        lead: { bleep: 3, chant: 1, bell: 1 },
        chord: { none: 4, dub: 1 },
        atmosphere: { drone: 3, wash: 1 },
    },
    /** A kick that stumbles, a snare that cracks, and machines talking. */
    electro: {
        tempo: [126, 136],
        swing: [0, 0.1],
        beat: 'broken',
        scales: { minor: 2, phrygian: 2 },
        kick: { tight: 1, round: 1 },
        low: { syncopated: 2, rolling: 1 },
        hat: { sixteenths: 2, sparse: 1 },
        backbeat: { snare: 2, clap: 1 },
        percussion: { clave: 1, metal: 2 },
        lead: { pluck: 2, acid: 1, chant: 1, bleep: 1 },
        chord: { detroit: 1, none: 1 },
        atmosphere: { strings: 1, drone: 1 },
    },
    /** Hands in the air in a field in 1991: stabs, sirens and a breakbeat's limp. */
    rave: {
        tempo: [134, 145],
        swing: [0, 0.12],
        beat: 'four',
        scales: { minor: 3, blues: 1 },
        kick: { round: 1, hard: 1 },
        low: { offbeat: 2, syncopated: 1 },
        hat: { offbeat: 2, sixteenths: 2 },
        backbeat: { snare: 1, clap: 2 },
        percussion: { shaker: 1, congas: 1, toms: 1 },
        lead: { hoover: 2, pluck: 1, none: 1 },
        chord: { rave: 1 },
        atmosphere: { siren: 1, strings: 1, wash: 1 },
    },
} as const satisfies Record<string, TechnoStyle>;

export type TechnoStyleId = keyof typeof technoStyles;
