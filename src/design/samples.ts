import { clamp } from '../shared/math';
import { hash, SeededRandom } from '../shared/random';
import type { Mood } from '../types/moods';
import type { DistantBedKind, DistantCallKind, EmitterKind, SampleKind, SoundEmitter } from '../types/samples';
import type { ZoneId } from '../types/world';
import { churchKindOf } from './churchWings';
import { type SampleId, sampleLibrary } from './sampleLibrary';

/**
 * What a place of a mood lets be heard of the recorded sounds.
 *
 * - `whispers`: whispers a minute, from somewhere close by in the room.
 * - `broadcasts`: the chance a gramophone, radio or television in the room is playing, from 0 to 1.
 * - `crowds`: the chance a group of statues murmurs like a crowd far off, from 0 to 1.
 * - `haunted`: the chance something that sounds whispers instead, from 0 to 1.
 * - `birds`: how loud the distant birds are, from 0 to 1, against the zone's own (`distant.zones`).
 * - `warp`: how worn what plays sounds, from 0 (true) to 1 (slowed, wavering and sunk in pitch).
 */
export type MoodSamples = {
    whispers: number;
    broadcasts: number;
    crowds: number;
    haunted: number;
    birds: number;
    warp: number;
};

/**
 * How something that sounds is heard: the `chance` it sounds at all, the odds of what it plays, its `level`
 * beside it, the `reach` in metres it is heard over, the band in hertz its little speaker or the distance
 * leaves, and how loud the `hiss` of its needle or its static is, against its programme. The music gives way
 * to it as far as its `presence`, from 0 to 1 (see `musicConfig.giveWay`).
 *
 * A `chance` that names a trait of the mood (see {@link MoodSamples}) sways with the place: such a thing may
 * whisper instead, and plays as worn as the mood has it. A number is the chance a thing that runs on its own
 * is running, whatever the mood, and it sounds true.
 */
export type EmitterVoice = {
    chance: 'broadcasts' | 'crowds' | number;
    plays: Partial<Record<SampleKind, number>>;
    level: number;
    reach: number;
    band: readonly [number, number];
    hiss: number;
    presence: number;
    /** The low tone, in hertz, that lands with each blow of a thing heard only as it strikes, felt more than heard. */
    weight?: number;
};

/**
 * What a zone hears from far off: each bed's level from 0 to 1, the relative odds of each call, and how many
 * calls come a minute.
 */
export type DistantSounds = {
    beds: Partial<Record<DistantBedKind, number>>;
    calls: Partial<Record<DistantCallKind, number>>;
    callsPerMinute: number;
};

/** The recorded sounds: what each mood lets be heard, how each thing sounds, and what each zone hears far off. */
export const sampleConfig = {
    moods: {
        serene: { whispers: 0, broadcasts: 0.6, crowds: 0.35, haunted: 0, birds: 1, warp: 0 },
        dreamy: { whispers: 0.2, broadcasts: 0.8, crowds: 0.7, haunted: 0.05, birds: 0.8, warp: 0.35 },
        curious: { whispers: 0, broadcasts: 0.7, crowds: 0.6, haunted: 0, birds: 0.8, warp: 0.1 },
        hopeful: { whispers: 0, broadcasts: 0.6, crowds: 0.5, haunted: 0, birds: 1, warp: 0 },
        solitary: { whispers: 0, broadcasts: 0.45, crowds: 0.3, haunted: 0, birds: 0.7, warp: 0.05 },
        lonely: { whispers: 0.1, broadcasts: 0.6, crowds: 0.55, haunted: 0, birds: 0.5, warp: 0.15 },
        melancholy: { whispers: 0.1, broadcasts: 0.85, crowds: 0.6, haunted: 0, birds: 0.6, warp: 0.3 },
        eerie: { whispers: 0.8, broadcasts: 0.7, crowds: 0.85, haunted: 0.25, birds: 0.35, warp: 0.6 },
        creepy: { whispers: 1.6, broadcasts: 0.65, crowds: 0.75, haunted: 0.5, birds: 0.2, warp: 0.8 },
        menacing: { whispers: 0.5, broadcasts: 0.4, crowds: 0.5, haunted: 0.3, birds: 0.15, warp: 0.7 },
    } satisfies Record<Mood, MoodSamples>,
    emitters: {
        gramophone: {
            chance: 'broadcasts',
            plays: { song: 1 },
            level: 0.5,
            reach: 14,
            band: [180, 4200],
            hiss: 0.5,
            presence: 1,
        },
        radio: {
            chance: 'broadcasts',
            plays: { song: 3, crowd: 1 },
            level: 0.4,
            reach: 12,
            band: [380, 3000],
            hiss: 0.8,
            presence: 1,
        },
        television: {
            chance: 'broadcasts',
            plays: { song: 2, crowd: 2 },
            level: 0.35,
            reach: 12,
            band: [280, 3600],
            hiss: 1,
            presence: 1,
        },
        statues: {
            chance: 'crowds',
            plays: { crowd: 1 },
            level: 0.32,
            reach: 18,
            band: [120, 1500],
            hiss: 0,
            presence: 0.6,
        },
        // A carousel's organ sways with the place: a tune slowed and wavering on a dark night at the fair.
        carousel: {
            chance: 'broadcasts',
            plays: { organ: 1 },
            level: 0.4,
            reach: 30,
            band: [150, 6000],
            hiss: 0,
            presence: 1,
        },
        fountain: { chance: 1, plays: { fountain: 1 }, level: 0.4, reach: 14, band: [80, 9000], hiss: 0, presence: 0 },
        spout: { chance: 1, plays: { trickle: 1 }, level: 0.28, reach: 7, band: [150, 9000], hiss: 0, presence: 0 },
        stove: { chance: 1, plays: { fire: 1 }, level: 0.35, reach: 7, band: [60, 9000], hiss: 0, presence: 0 },
        vendingMachine: {
            chance: 0.85,
            plays: { hum: 1 },
            level: 0.22,
            reach: 6,
            band: [40, 6000],
            hiss: 0,
            presence: 0,
        },
        arcadeMachine: {
            chance: 1,
            plays: { arcade: 2, hum: 1 },
            level: 0.14,
            reach: 9,
            band: [200, 7000],
            hiss: 0,
            presence: 0.3,
        },
        clock: { chance: 1, plays: { ticking: 1 }, level: 0.3, reach: 6, band: [100, 8000], hiss: 0, presence: 0 },
        boiler: {
            chance: 0.9,
            plays: { machinery: 1 },
            level: 0.32,
            reach: 10,
            band: [30, 5000],
            hiss: 0,
            presence: 0,
        },
        serverRack: { chance: 1, plays: { servers: 1 }, level: 0.22, reach: 7, band: [60, 8000], hiss: 0, presence: 0 },
        washer: { chance: 0.5, plays: { washer: 1 }, level: 0.28, reach: 8, band: [50, 6000], hiss: 0, presence: 0 },
        aquarium: { chance: 0.9, plays: { bubbles: 1 }, level: 0.2, reach: 5, band: [100, 8000], hiss: 0, presence: 0 },
        beehives: { chance: 1, plays: { bees: 1 }, level: 0.28, reach: 9, band: [100, 6000], hiss: 0, presence: 0 },
        reeds: { chance: 0.8, plays: { frogs: 1 }, level: 0.32, reach: 16, band: [150, 8000], hiss: 0, presence: 0 },
        bats: { chance: 0.6, plays: { bats: 1 }, level: 0.22, reach: 10, band: [400, 9000], hiss: 0, presence: 0 },
        // The machines of the works. A press is heard from its blows alone, each as its ram lands.
        press: {
            chance: 1,
            plays: { press: 1 },
            level: 0.95,
            reach: 30,
            band: [30, 9000],
            hiss: 0,
            presence: 0,
            weight: 38,
        },
        ram: { chance: 0.6, plays: { ram: 1 }, level: 0.3, reach: 11, band: [40, 6000], hiss: 0, presence: 0 },
        engine: { chance: 1, plays: { engine: 1 }, level: 0.62, reach: 20, band: [30, 7000], hiss: 0, presence: 0 },
        conveyor: { chance: 1, plays: { conveyor: 1 }, level: 0.45, reach: 13, band: [40, 6000], hiss: 0, presence: 0 },
        robot: { chance: 1, plays: { robot: 1 }, level: 0.42, reach: 15, band: [60, 9000], hiss: 0, presence: 0 },
        welder: { chance: 1, plays: { welding: 1 }, level: 0.4, reach: 15, band: [150, 9000], hiss: 0, presence: 0 },
        transformer: {
            chance: 1,
            plays: { transformer: 1 },
            level: 0.42,
            reach: 11,
            band: [40, 5000],
            hiss: 0,
            presence: 0,
        },
        greatFan: { chance: 1, plays: { fan: 1 }, level: 0.36, reach: 15, band: [40, 5000], hiss: 0, presence: 0 },
        steamTrap: {
            chance: 0.45,
            plays: { steam: 1 },
            level: 0.34,
            reach: 16,
            band: [200, 9000],
            hiss: 0,
            presence: 0,
        },
        hoist: { chance: 0.8, plays: { hoist: 1 }, level: 0.4, reach: 24, band: [80, 7000], hiss: 0, presence: 0 },
        stall: { chance: 0.6, plays: { sizzle: 1 }, level: 0.26, reach: 8, band: [200, 8000], hiss: 0, presence: 0 },
    } satisfies Record<EmitterKind, EmitterVoice>,
    /**
     * How a carousel's organ goes through its tunes, one at a time and never the same twice running: the seconds
     * it may stand silent before the first and between one and the next, and how often a tune comes faintly, as
     * from across the fair, this share as loud and dulled above `hertz`.
     */
    repertoire: { first: [0, 25] as const, rest: [40, 130] as const, faint: { odds: 0.6, level: 0.3, hertz: 1100 } },
    /** Statues that stand together murmur as one: at least `least` of them, each within `reach` metres of another. */
    statueGroup: { least: 2, reach: 5 },
    /** How many things are heard sounding at once, the nearest first, and how many of them of one kind. */
    voices: 9,
    ofAKind: 2,
    /** How many of one kind of thing are heard at once that sounds only as it strikes, such as a hall's presses. */
    strikingOfAKind: 4,
    /**
     * What waits while a piece of music plays, so no voice breaks into it: a whisper does not come, a set,
     * a statue group or a cabinet playing one of these falls silent until the piece is over, and a far call
     * of one of these is not heard.
     */
    heldUnderMusic: [
        'whispers',
        'crowd',
        'song',
        'organ',
        'arcade',
        'ringing',
        'laughter',
    ] as const satisfies readonly SampleKind[],
    /** Seconds a thing takes to fade in as it comes into reach, or out as it leaves. */
    fade: 1.5,
    /** What is left of what is heard `far` off, and of a `knock`, under the player's own steps and breath, and how soon. */
    covered: {
        far: { still: 1, walking: 1, jogging: 0.5, sprinting: 0.25 },
        knock: { still: 1, walking: 1, jogging: 0.75, sprinting: 0.55 },
        seconds: 1.5,
    },
    /**
     * What is heard far off. Beds loop as loud as `bedLevel` at a zone's level of 1, the birds as loud again
     * as the mood's `birds` has them, and each kind of bed is dulled above its `bedBands` hertz, as walls or
     * the distance leave it. A call comes from anywhere around, near or far: at its nearest as loud as
     * `level` and dulled above the first of `hertz`, at its farthest `faintest` as loud and dulled above
     * the second.
     */
    distant: {
        bedLevel: 0.22,
        bedBands: {
            birds: 9000,
            traffic: 2500,
            insects: 9000,
            // A workshop's whole band never lets up, and through a wall is a hairdryer: only what the floor carries comes.
            industry: 380,
            offices: 1800,
            cavern: 7000,
            torrent: 3000,
            amusements: 2400,
            funfair: 3000,
            // Felt through the ground more than heard.
            pounding: 900,
            factory: 4200,
        } satisfies Record<DistantBedKind, number>,
        call: { level: 0.2, faintest: 0.3, hertz: [6500, 1400] as const },
        /**
         * The beds that come and go rather than hold: each drifts to another of its `levels`, a share of the
         * zone's, after so many seconds, so the fair swells, falls back and now and then is hardly there, and the plant of a
         * building starts up somewhere, runs for a while and stops.
         */
        swells: {
            funfair: { seconds: [18, 55] as const, levels: [0.05, 0.25, 0.5, 1] as const },
            industry: { seconds: [20, 60] as const, levels: [0, 0, 0.4, 1] as const },
        } as Partial<Record<DistantBedKind, { seconds: readonly [number, number]; levels: readonly number[] }>>,
        /**
         * What a church fallen to ruin hears in place of the rest of the cathedral's: a crow, a stone coming down, and
         * something with weight to it that moves about where nobody is.
         */
        ruinedChurch: {
            beds: {},
            calls: { drag: 2.4, rockfall: 2, breathing: 1.6, crow: 1.6, groan: 1.2, growl: 1, knock: 0.7, scream: 0.2 },
            callsPerMinute: 1.6,
        } as DistantSounds,
        zones: {
            spa: { beds: {}, calls: { splash: 2, laughter: 1 }, callsPerMinute: 0.6 },
            service: { beds: { industry: 0.4 }, calls: { lift: 1, ringing: 1, vacuum: 1 }, callsPerMinute: 0.5 },
            nightPools: { beds: {}, calls: { splash: 2, laughter: 1 }, callsPerMinute: 0.5 },
            sauna: { beds: {}, calls: { splash: 1 }, callsPerMinute: 0.4 },
            poolrooms: { beds: {}, calls: { laughter: 2, splash: 2 }, callsPerMinute: 0.7 },
            office: { beds: { offices: 0.35 }, calls: { ringing: 3, lift: 1, vacuum: 1 }, callsPerMinute: 1 },
            hotel: { beds: {}, calls: { lift: 2, vacuum: 1, ringing: 1 }, callsPerMinute: 0.8 },
            palace: { beds: {}, calls: { strike: 2, bell: 1 }, callsPerMinute: 0.4 },
            cathedral: { beds: {}, calls: { bell: 2, strike: 1 }, callsPerMinute: 0.4 },
            celestial: { beds: {}, calls: { bell: 2, chime: 1 }, callsPerMinute: 0.3 },
            meadow: { beds: { birds: 1, insects: 0.5 }, calls: { bell: 1, chime: 1 }, callsPerMinute: 0.25 },
            skyway: { beds: {}, calls: { chime: 2, bell: 1 }, callsPerMinute: 0.2 },
            fallenSky: { beds: {}, calls: { bell: 2, rockfall: 1 }, callsPerMinute: 0.25 },
            brutalist: { beds: { traffic: 0.25 }, calls: { train: 1, siren: 1, helicopter: 1 }, callsPerMinute: 0.5 },
            amberHalls: { beds: {}, calls: { gong: 2, rockfall: 1 }, callsPerMinute: 0.3 },
            street: {
                beds: { traffic: 1, birds: 0.6 },
                calls: { siren: 2, dog: 2, horn: 2, helicopter: 1 },
                callsPerMinute: 1.2,
            },
            alley: {
                beds: { traffic: 0.5, birds: 0.4 },
                calls: { dog: 2, siren: 1, horn: 1, rats: 1 },
                callsPerMinute: 1,
            },
            // Bells from the church, whoever rings them, and a door somewhere above.
            oldTown: {
                beds: { birds: 0.3 },
                calls: { bell: 2.4, slam: 1, dog: 0.8, crow: 0.6 },
                callsPerMinute: 0.7,
            },
            flats: {
                beds: { traffic: 0.35 },
                calls: { lift: 2, dog: 1, slam: 1, ringing: 1, siren: 0.6 },
                callsPerMinute: 0.8,
            },
            houses: { beds: {}, calls: { dog: 1.4, ringing: 1, car: 0.8, slam: 0.6 }, callsPerMinute: 0.35 },
            arcade: { beds: { amusements: 0.8, traffic: 0.2 }, calls: { siren: 1 }, callsPerMinute: 0.3 },
            club: { beds: { traffic: 0.2 }, calls: { laughter: 5, slam: 1, siren: 0.5 }, callsPerMinute: 1.4 },
            school: { beds: {}, calls: { bell: 2, laughter: 1, slam: 1, ringing: 0.5 }, callsPerMinute: 0.5 },
            gallery: { beds: {}, calls: { strike: 1, slam: 0.5 }, callsPerMinute: 0.2 },
            parking: { beds: { traffic: 0.4 }, calls: { alarm: 2, slam: 2, car: 1, horn: 1 }, callsPerMinute: 1 },
            megablock: {
                beds: { traffic: 0.8, birds: 0.4 },
                calls: { siren: 2, helicopter: 2, train: 1, horn: 1, dog: 1 },
                callsPerMinute: 1.4,
            },
            sewer: { beds: { torrent: 0.6 }, calls: { splash: 1, rats: 2 }, callsPerMinute: 0.8 },
            metro: {
                beds: { industry: 0.12 },
                calls: { screech: 1.4, train: 0.6, rats: 1, slam: 1 },
                callsPerMinute: 0.9,
            },
            field: {
                beds: { birds: 1, insects: 0.6 },
                calls: { cow: 2, dog: 1, bell: 1, train: 1, crow: 1 },
                callsPerMinute: 0.8,
            },
            downs: {
                beds: { birds: 1, insects: 0.8 },
                calls: { cow: 1.5, bell: 1, train: 0.5 },
                callsPerMinute: 0.6,
            },
            cornfield: {
                beds: { insects: 1, birds: 0.3 },
                calls: { crow: 2, dog: 1, train: 1.5, bell: 0.5 },
                callsPerMinute: 1,
            },
            // The building goes on round it, behind its windows.
            courtyard: { beds: { birds: 0.3 }, calls: { slam: 1, bell: 0.6, crow: 0.6 }, callsPerMinute: 0.5 },
            cliffTerraces: {
                beds: { birds: 0.9, insects: 0.25 },
                calls: { bell: 2.2, chime: 0.6, dog: 0.4 },
                callsPerMinute: 0.6,
            },
            backyards: {
                beds: { birds: 0.8, insects: 0.2 },
                calls: { dog: 2, bell: 0.5, train: 1, crow: 0.6 },
                callsPerMinute: 1,
            },
            desert: { beds: { insects: 0.4, birds: 0.3 }, calls: { hawk: 2, coyote: 1 }, callsPerMinute: 0.5 },
            canyon: { beds: { birds: 0.5 }, calls: { hawk: 2, rockfall: 1, coyote: 1 }, callsPerMinute: 0.6 },
            forest: {
                beds: { birds: 1 },
                calls: { owl: 2, woodpecker: 2, crack: 2, crow: 1 },
                callsPerMinute: 1,
            },
            sea: { beds: {}, calls: { crow: 1.5, crack: 0.4 }, callsPerMinute: 0.35 },
            // Wolves on the ridges, crows, a bough giving under its snow, and the river ice shifting.
            winter: {
                beds: {},
                calls: { wolf: 4, crow: 2.5, crack: 1.5, iceQuake: 1.5, rockfall: 0.5 },
                callsPerMinute: 1.1,
            },
            // Nothing sings here: a crow a long way off, a dead tree giving way, something going under.
            swamp: { beds: {}, calls: { crow: 1.5, crack: 1.5, splash: 1.5, owl: 0.6 }, callsPerMinute: 0.7 },
            cemetery: {
                beds: { birds: 1, insects: 0.3 },
                calls: { crow: 3, owl: 2, bell: 1, dog: 1 },
                callsPerMinute: 0.8,
            },
            cave: { beds: { cavern: 0.6 }, calls: { rockfall: 1 }, callsPerMinute: 0.3 },
            catacombs: { beds: { cavern: 0.5 }, calls: { rats: 2, rockfall: 1, crack: 1 }, callsPerMinute: 0.4 },
            hell: { beds: { cavern: 0.8 }, calls: { rockfall: 2, crack: 2 }, callsPerMinute: 0.5 },
            megastructure: {
                beds: { industry: 0.45 },
                calls: { foghorn: 1, train: 1, groan: 1 },
                callsPerMinute: 0.6,
            },
            // A shutter going down at the other end, for the night or for good.
            mall: {
                beds: { traffic: 0.06 },
                calls: { slam: 1.4, ringing: 0.8, bell: 0.4, alarm: 0.2 },
                callsPerMinute: 0.45,
            },
            // Three notes, and then nobody says anything.
            airport: {
                beds: { traffic: 0.12 },
                calls: { bell: 1, helicopter: 0.6, slam: 0.5, ringing: 0.5 },
                callsPerMinute: 0.35,
            },
            // Something goes by on one of the other roads, always one of the others.
            viaduct: {
                beds: { traffic: 0.35 },
                calls: { car: 2.4, foghorn: 0.8, horn: 0.5, siren: 0.5 },
                callsPerMinute: 0.7,
            },
            // A telephone nobody is left to answer, and an alarm in some other hall.
            mainframe: { beds: { industry: 0.2 }, calls: { ringing: 1, alarm: 0.5, slam: 0.6 }, callsPerMinute: 0.4 },
            // Shutters, hammers and a shift bell for a shift that never comes.
            works: {
                beds: { factory: 1, industry: 0.5, pounding: 0.7 },
                calls: {
                    clang: 4,
                    groan: 2.5,
                    screech: 1.2,
                    crane: 1.5,
                    slam: 1,
                    foghorn: 0.8,
                    alarm: 0.5,
                    fallingIron: 1.5,
                },
                callsPerMinute: 3,
            },
            gasworks: {
                beds: { factory: 0.35, industry: 0.35, pounding: 1 },
                calls: { groan: 3, clang: 2, screech: 0.8, fallingIron: 2, crane: 2, foghorn: 2, siren: 0.7 },
                callsPerMinute: 2,
            },
            furnitureStore: { beds: {}, calls: { chime: 2, vacuum: 1, ringing: 1 }, callsPerMinute: 0.5 },
            fair: {
                beds: { funfair: 0.5, birds: 0.6 },
                calls: { organ: 1, laughter: 1, bell: 1 },
                callsPerMinute: 0.6,
            },
            ghostPark: {
                beds: { birds: 1, insects: 0.4 },
                calls: { crow: 2, woodpecker: 1, dog: 1, organ: 0.6 },
                callsPerMinute: 0.6,
            },
            nightFair: {
                beds: { funfair: 0.8, traffic: 0.3 },
                calls: { organ: 2, laughter: 2, siren: 1, dog: 1 },
                callsPerMinute: 0.8,
            },
            fairHall: {
                beds: { funfair: 0.6, industry: 0.3 },
                calls: { organ: 1.5, laughter: 1, slam: 1 },
                callsPerMinute: 0.5,
            },
            japaneseGarden: {
                beds: { birds: 0.7, insects: 0.7 },
                calls: { bell: 1.5, chime: 1.5, crow: 0.4 },
                callsPerMinute: 0.4,
            },
            winterGarden: {
                beds: {},
                calls: { crack: 1, slam: 0.5, woodpecker: 0.6, crow: 0.4 },
                callsPerMinute: 0.4,
            },
            bedroom: { beds: {}, calls: { train: 1, dog: 1, car: 1 }, callsPerMinute: 0.25 },
            realBedroom: { beds: {}, calls: { car: 1, dog: 1 }, callsPerMinute: 0.3 },
            house: { beds: {}, calls: { car: 1, dog: 1 }, callsPerMinute: 0.3 },
        } satisfies Record<ZoneId, DistantSounds>,
    },
    /**
     * One whisper: its loudest, how long it lasts in seconds, how far off it is in metres, and how far the
     * music gives way to it while it lasts.
     */
    whisper: { level: 0.16, seconds: [2.5, 6] as const, distance: [0.8, 5] as const, presence: 1 },
    /** At full `warp`: how far the playback slows, and how much its speed wavers, as shares of its speed. */
    warp: { slowest: 0.09, waver: 0.012 },
} as const;

/** What is heard far off in `zone` done out in `finish`. */
export const distantSoundsOf = (zone: ZoneId, finish = 0): DistantSounds =>
    zone === 'cathedral' && churchKindOf(finish) === 'ruined'
        ? sampleConfig.distant.ruinedChurch
        : sampleConfig.distant.zones[zone];

/**
 * The samples of `kind` that suit a place of `mood`: those that carry the mood if any does, otherwise those
 * kept for no mood in particular.
 */
export const samplesFor = (kind: SampleKind, mood: Mood): SampleId[] => {
    const ofKind = sampleLibrary.filter((sample) => sample.kind === kind);
    const moodsOf = (sample: (typeof ofKind)[number]): readonly Mood[] | undefined =>
        'moods' in sample ? sample.moods : undefined;
    const carrying = ofKind.filter((sample) => moodsOf(sample)?.includes(mood));
    const general = ofKind.filter((sample) => !moodsOf(sample));
    return (carrying.length > 0 ? carrying : general).map((sample) => sample.id);
};

/**
 * How much the music gives way to something of `kind` playing `distance` metres off: its full `presence`
 * within half its reach, falling to nothing at the edge of it.
 */
export const presenceOf = (kind: EmitterKind, distance: number): number => {
    const { presence, reach } = sampleConfig.emitters[kind];
    return presence * clamp(2 * (1 - distance / reach), 0, 1);
};

/** What something plays: a sample of a kind, and how worn it sounds (see {@link MoodSamples}). */
export type Programme = { sample: SampleId; kind: SampleKind; warp: number };

/**
 * What `emitter` plays in a room of `mood`, or nothing if it is silent there. Settled by where it stands,
 * so a radio left playing is still playing the same song when the player comes back.
 */
export const programmeOf = (seed: number, emitter: SoundEmitter, mood: Mood): Programme | undefined => {
    const [x, y, z] = emitter.position.map((metres) => Math.round(metres * 100));
    const random = new SeededRandom(hash(seed, 'emitter', emitter.kind, x, y, z));
    const traits = sampleConfig.moods[mood];
    const { chance, plays } = sampleConfig.emitters[emitter.kind];
    const swayed = typeof chance !== 'number';
    if (!random.chance(swayed ? traits[chance] : chance)) return undefined;

    const kind = swayed && random.chance(traits.haunted) ? 'whispers' : random.weighted(plays);
    const samples = samplesFor(kind, mood);
    return samples.length > 0 ? { sample: random.pick(samples), kind, warp: swayed ? traits.warp : 0 } : undefined;
};
