import type { Vec3 } from './geometry';

/**
 * What things in a room play or make, each looping: voices whispering, a crowd murmuring far off, an old song
 * on a worn record, and the sounds of things that run on their own, such as a fountain splashing, a machine
 * humming.
 */
export const nearKinds = [
    'whispers',
    'crowd',
    'song',
    'fountain',
    'trickle',
    'fire',
    'hum',
    'arcade',
    'organ',
    'ticking',
    'machinery',
    'servers',
    'washer',
    'bubbles',
    'bees',
    'frogs',
    'bats',
    'sizzle',
    'press',
    'ram',
    'engine',
    'conveyor',
    'robot',
    'welding',
    'transformer',
    'fan',
    'steam',
    'hoist',
] as const;

/** What a place hears from far off all the time, looping: birds, traffic, insects, a factory, a fair. */
export const distantBedKinds = [
    'birds',
    'traffic',
    'insects',
    'industry',
    'offices',
    'cavern',
    'torrent',
    'amusements',
    'funfair',
    'pounding',
    'factory',
] as const;
export type DistantBedKind = (typeof distantBedKinds)[number];

/** What a place hears from far off now and then, once: a siren, a dog, a lift arriving, a hawk. */
export const distantCallKinds = [
    'siren',
    'dog',
    'horn',
    'train',
    'bell',
    'strike',
    'gong',
    'owl',
    'woodpecker',
    'crow',
    'hawk',
    'coyote',
    'cow',
    'lift',
    'vacuum',
    'ringing',
    'chime',
    'laughter',
    'splash',
    'rockfall',
    'alarm',
    'slam',
    'helicopter',
    'foghorn',
    'car',
    'rats',
    'crack',
    'knock',
    'growl',
    'snarl',
    'breathing',
    'mutter',
    'scream',
    'gasp',
    'attack',
    'wolf',
    'iceQuake',
    'groan',
    'crane',
    'fallingIron',
    'clang',
    'screech',
    'stomp',
    'drag',
    'motor',
    'roar',
    'grinder',
    /** A fairground organ playing a whole tune somewhere far off. */
    'organ',
] as const;
export type DistantCallKind = (typeof distantCallKinds)[number];

/** What a lock at the bottom of the sea is heard by at its work (`audio/lockSound.ts`). */
export const lockKinds = ['pumping', 'draining', 'filling', 'gurgle', 'bolt', 'buzzer', 'release'] as const;

/** What the thing in the abyss is heard by, besides its roars (`audio/abyssVoice.ts`). */
export const abyssKinds = ['shriek', 'squeal', 'chitter', 'clicks', 'cracks', 'undertow'] as const;

/** A kind of recorded sound, against the procedural ones. An organ is heard both near and far. */
export type SampleKind =
    | (typeof nearKinds)[number]
    | DistantBedKind
    | DistantCallKind
    | (typeof lockKinds)[number]
    | (typeof abyssKinds)[number];
export const sampleKinds: readonly SampleKind[] = [
    ...new Set([...nearKinds, ...distantBedKinds, ...distantCallKinds, ...lockKinds, ...abyssKinds]),
];

export const emitterKinds = [
    'gramophone',
    'radio',
    'television',
    'statues',
    'fountain',
    'spout',
    'stove',
    'vendingMachine',
    'arcadeMachine',
    'carousel',
    'clock',
    'boiler',
    'serverRack',
    'washer',
    'aquarium',
    'beehives',
    'reeds',
    'bats',
    'stall',
    'press',
    'ram',
    'engine',
    'conveyor',
    'robot',
    'welder',
    'transformer',
    'greatFan',
    'steamTrap',
    'hoist',
] as const;
/**
 * Something in a room that may sound: a gramophone, a radio or a television left playing, a group of
 * statues murmuring like a crowd far away, or a thing that runs on its own, such as a fountain, a boiler
 * or a ticking clock. **No telephone in a room ever rings**: nobody could pick it up. One is only heard far off
 * (`DistantCallKind`).
 */
export type EmitterKind = (typeof emitterKinds)[number];

/** When a machine strikes: how many times a second, and where in its turn it is at the start, from 0 to 1, a blow landing at 0. */
export type Blows = { rate: number; phase: number };

/** Where something may sound, in world metres, and when, if it is heard only as it strikes. */
export type SoundEmitter = { kind: EmitterKind; position: Vec3; blows?: Blows };
