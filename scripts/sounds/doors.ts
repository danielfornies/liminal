/**
 * Cuts the sounds of the game's doors from free recordings, every one in the public domain (CC0):
 *
 *   node scripts/sounds/doors.ts [set…]
 *
 * Each source is downloaded once into a cache and decoded with macOS's `afconvert`. Every take is a stretch chosen
 * by hand from its spectrogram: a `hit` starts just before it first sounds, a `run` where it is told to. All are
 * brought to one loudness and laid `slotSeconds` apart (`src/audio/doorRecordings.ts`), one AAC file to a set in
 * `public/sounds/doors/`, and every source is credited in the `CREDITS.md` there.
 */
import { join, resolve } from 'node:path';
import { type DoorRecording, doorRecordings } from '../../src/audio/doorRecordings.ts';
import {
    ceiling,
    encodeTakes,
    type FreesoundRecording,
    fadedTake,
    freesound,
    loudestOf,
    samplesOf,
    withoutRumble,
    writeCredits,
} from './recordings.ts';

const soundFolder = join(resolve(import.meta.dirname, '../..'), 'public/sounds/doors');
const sampleRate = 44_100;
/**
 * The loudest 50 ms of a set's takes, without the notes too low for the ear to make much of, are all brought to this
 * level, in dBFS, or to the highest that leaves the peaks of every one whole. How loud each is heard is the game's to say.
 */
const takeLoudness = -16;
const hardlyHeardBelow = 500;
/** A hit first sounds where it comes within this many dB of its loudest. */
const onsetBelowPeak = 26;
/** Seconds kept before a take sounds. */
const lead = 0.02;

const recordings = {
    doorknobRattle: freesound('DrFahrts', 727791, '10249017', 'doorknob rattle'),
    hospitalLatch: freesound('alienistcog', 125297, '296888', 'hospital-door-latch.aif'),
    pushBarOpening: freesound('wlabarron', 475312, '3782735', 'Push-bar fire door opening'),
    pushBarDoor: freesound('kyles', 637479, '612689', 'door metal institutional push bar open close.flac'),
    pushBarHall: freesound('kyles', 453969, '612689', 'door push bar open nearby echo large room.flac'),
    stairwellDoors: freesound('klangfabrik', 155752, '181941', 'stairwelldoorsandpanicbar.aiff'),
    gateLatch: freesound('mhtaylor67', 126041, '2258946', 'Gate Latch'),
    shedDoor: freesound('LampEight', 277167, '706234', 'Shed Door 1'),
    shedDoorClose: freesound('LampEight', 277165, '706234', 'Shed Door Close'),
    dungeonDoor: freesound(
        'kyles',
        407305,
        '612689',
        'door wood heavy antique castle dungeon lock unlock turn key open close latch echo +bg voices.wav',
    ),
    bigWoodenDoor: freesound('Denis Chapon', 191814, '1868374', 'big wooden door open close.wav'),
    abbeyGate: freesound(
        'nickmaysoundmusic',
        460556,
        '1287465',
        'Iron_gate_courtyard_abbey_gardens_open_close_latch_mono.wav',
    ),
    rustyGate: freesound('RICHERlandTV', 824572, '3450800', 'Rusty Gate'),
    doubleLock: freesound('DesignDean', 397314, '3366726', 'double door lock'),
    vault: freesound('lezaarth', 445099, '2023214', 'Vault 2'),
    doorCreak: freesound('IENBA', 607912, '9616576', 'Door Creak'),
    shortCreak: freesound('JarredGibb', 219499, '4056007', 'Door - Creak.wav'),
    secondCreak: freesound('JarredGibb', 219492, '4056007', 'Door - Creak 02.wav'),
    longCreak: freesound('HowardV', 393801, '1654262', 'DOOR LONG CREAK 5.wav'),
    bigDoorCreak: freesound('jemburyturner', 273466, '3417777', 'Big door creak.wav'),
    woodenSqueak: freesound('RutgerMuller', 104103, '179538', 'Wooden Door Squeaking 1.aif'),
    saunaDoor: freesound('elonen', 21064, '45914', 'creaky_sauna_door.wav'),
    saunaClosing: freesound('TJA65', 250240, '3228927', 'Door of sauna closing'),
    gateSqueak: freesound('Nox_Sound', 566398, '9250976', 'Foley_Gate_Metal_Squeak_Stereo.wav'),
    graveyardGate: freesound('AGC66', 395243, '7366360', 'graveyardgate-1-120617.wav'),
    hugeMetalDoor: freesound('aryxmyth', 411573, '340881', 'Huge Heavy Metal Door Swinging.wav'),
    slidingDoor: freesound('musicandsoundyay', 452755, '6635599', 'Sliding door opening and closing.wav'),
    slidingDoorOld: freesound('craigsmith', 483195, '2524442', 'R09-06-Sliding Door.wav'),
    slidingGlass: freesound('kijjaz', 378866, '26950', '20170101 Slide Glass Door 02'),
    openSlidingDoor: freesound('sangtao', 189664, '3491884', 'Open sliding door'),
    metalTrack: freesound('wlabarron', 509114, '3782735', 'Door sliding along a metal track'),
    slidingDoors: freesound('Magnesus', 368084, '2008500', 'Sliding doors'),
    tableLifter: freesound('SoundsofTheMachine', 754342, '7602203', 'Motors_Linear_Actuator_Table_Lifter'),
    tombDoor: freesound('MPTSound', 552483, '2481400', 'Tomb_door.wav'),
    stoneSlab: freesound('NahuelMartinez', 844329, '17689204', 'Stone Slab Door Grinding - Heavy Rock Scrape (Mono)'),
    openClose: freesound('amholma', 344360, '6128004', 'Door Open Close'),
    openCloseKey: freesound('kd_jack', 261465, '1560047', 'Wooden Door opening and closing with key'),
    residentialDoor: freesound(
        'kyles',
        451139,
        '612689',
        'door wood residential turn knob open close thud with spring deadbolt leftside onmic right side offmic.flac',
    ),
    hollowDoor: freesound('SpliceSound', 153558, '1480854', 'Light Hollow Wooden Door Open Close.wav'),
    swingingDoor: freesound('kyles', 451932, '612689', 'swinging door in tight space +light electric hum.flac'),
    medievalDoor: freesound('McDrok_the_RhythmDoc', 673462, '3608182', 'Big Medieval Door - open and close'),
    bigOldDoor: freesound('lazymonk', 214307, '1175748', 'Opening and closing a big old door.wav'),
    churchDoor: freesound('BonnyOrbit', 442488, '5902878', 'Church door opening and closing'),
    fireDoor: freesound('wlabarron', 475313, '3782735', 'Fire door closing'),
    exteriorDoor: freesound('deleted_user_7146007', 383830, '7146007', 'Opening Closing Big Heavy Metal Exterior Door'),
    woodenGate: freesound('RealSquink', 788015, '12262933', 'Wooden Gate'),
    theatreDoor: freesound('LampEight', 402460, '706234', 'Door Close Heavy Metal Glass Medium Creak Seal Theatre'),
    largeMetalDoor: freesound('AudioPapkin', 814881, '8698658', 'Closing large metal door-003'),
    largeMetalDoorFirst: freesound('AudioPapkin', 814976, '8698658', 'Closing large metal door-001'),
    bunkerGate: freesound(
        'ALEFF-ATMOS',
        452784,
        '9351406',
        'Heavy Gate Metal 03 (underground bunker of civil defense, Vsetin City, Club Vesmir)',
    ),
    lockedDoor: freesound('shelbyshark', 513392, '8644110', 'Rattling Locked Door.wav'),
    ironGateRattle: freesound('launemax', 274766, '389377', 'Rattling at an iron gate'),
    rollerShutter: freesound('uniuniversal', 617980, '13601611', 'RollerShutter_IT.wav'),
} satisfies Record<string, FreesoundRecording>;

/** The stretches of one recording that are takes of a set, from and to, in seconds. */
type Cut = [recording: keyof typeof recordings, ...takes: [number, number][]];

/** What each set is cut from: a `hit` begins with a knock, a `run` goes on for as long as a leaf moves. */
const sets = {
    knob: {
        kind: 'hit',
        cuts: [['doorknobRattle', [0.28, 0.62], [1.6, 1.95], [3.55, 3.95], [8.55, 8.85], [10.5, 10.95]]],
    },
    lever: {
        kind: 'hit',
        cuts: [['hospitalLatch', [0.15, 0.85], [2.5, 3.05], [5.57, 6.2], [8.7, 9.05], [11.53, 12.2], [13.02, 13.65]]],
    },
    panicBar: {
        kind: 'hit',
        cuts: [
            ['pushBarOpening', [0.03, 0.62]],
            ['pushBarDoor', [0, 0.35]],
            ['pushBarHall', [0.38, 1.05]],
            ['stairwellDoors', [14.38, 15.05]],
        ],
    },
    hasp: {
        kind: 'hit',
        cuts: [
            ['gateLatch', [0.45, 0.78], [1.08, 1.4]],
            ['shedDoor', [1.8, 1.98], [9.27, 9.47]],
        ],
    },
    ironLatch: {
        kind: 'hit',
        cuts: [
            ['dungeonDoor', [2.75, 3.2], [5.7, 6.2]],
            ['bigWoodenDoor', [2.2, 2.7]],
        ],
    },
    gateLatch: {
        kind: 'hit',
        cuts: [
            ['abbeyGate', [0.88, 1.5], [2.2, 2.7], [12.88, 13.5], [16.52, 16.95], [20.8, 21.1]],
            ['rustyGate', [11.05, 11.4]],
        ],
    },
    bolts: {
        kind: 'hit',
        cuts: [
            ['doubleLock', [0.08, 0.55], [0.78, 1.4]],
            ['vault', [0.05, 0.8]],
        ],
    },
    softCreak: {
        kind: 'run',
        cuts: [
            ['doorCreak', [0.35, 3.1], [5.3, 6.35]],
            ['shortCreak', [0.2, 0.95]],
            ['secondCreak', [0.15, 1.35]],
        ],
    },
    oldCreak: {
        kind: 'run',
        cuts: [
            ['longCreak', [0, 1.9], [1.9, 6.1]],
            ['bigDoorCreak', [0.1, 2.3], [1.4, 4.25]],
            ['woodenSqueak', [0.14, 2], [2.35, 3.4]],
        ],
    },
    saunaCreak: { kind: 'run', cuts: [['saunaDoor', [1.55, 4.15], [11, 12.95], [13.1, 14.7]]] },
    ironSqueal: {
        kind: 'run',
        cuts: [
            ['gateSqueak', [0, 1.4], [2.5, 4.9], [6.4, 9.2], [10.5, 13.05], [14.2, 16.3]],
            ['graveyardGate', [3.9, 7.1]],
        ],
    },
    steelGroan: { kind: 'run', cuts: [['hugeMetalDoor', [0.2, 2.9], [3.1, 5.8], [5.8, 8.6], [8.8, 12.3]]] },
    rollWood: {
        kind: 'run',
        cuts: [
            ['slidingDoor', [0.1, 1.72], [2.2, 4.2]],
            ['slidingDoorOld', [0.45, 2.95]],
        ],
    },
    rollGlass: {
        kind: 'run',
        cuts: [
            ['slidingGlass', [0.6, 2.75], [3.5, 5.9]],
            ['openSlidingDoor', [0.5, 2.7]],
        ],
    },
    rollTrack: {
        kind: 'run',
        cuts: [
            ['metalTrack', [0.1, 2.8], [7, 10.05]],
            ['slidingDoors', [0.2, 2.7], [5, 7.15], [8.3, 10.6], [11.2, 13.05], [14.3, 16.25]],
        ],
    },
    motor: { kind: 'run', cuts: [['tableLifter', [0.2, 5.4], [9.95, 15.1], [20.05, 25.2]]] },
    grind: {
        kind: 'run',
        cuts: [
            ['tombDoor', [0.3, 5.4]],
            ['stoneSlab', [5, 10]],
        ],
    },
    shutWood: {
        kind: 'hit',
        cuts: [
            ['openClose', [4.86, 5.7]],
            ['openCloseKey', [4.85, 5.75]],
            ['residentialDoor', [8.1, 9]],
        ],
    },
    shutLight: {
        kind: 'hit',
        cuts: [
            ['hollowDoor', [2.23, 2.98]],
            ['residentialDoor', [12.97, 13.65]],
        ],
    },
    shutSauna: {
        kind: 'hit',
        cuts: [
            ['saunaClosing', [0.09, 0.8]],
            ['saunaDoor', [8.13, 9.1], [17.75, 18.7]],
        ],
    },
    shutSprung: { kind: 'hit', cuts: [['swingingDoor', [8.6, 9.6], [17.52, 18.5], [22.95, 23.95]]] },
    shutHeavy: {
        kind: 'hit',
        cuts: [
            ['bigWoodenDoor', [12.8, 14.2]],
            ['medievalDoor', [11.4, 13]],
            ['churchDoor', [13.23, 14.85], [38.83, 40.4]],
            ['dungeonDoor', [7.95, 9.2]],
            ['bigOldDoor', [13.7, 14.9]],
        ],
    },
    shutSteel: {
        kind: 'hit',
        cuts: [
            ['fireDoor', [0.05, 1.3]],
            ['stairwellDoors', [4.5, 6.1], [8.1, 9.7], [18.2, 19.95], [22.85, 24.5]],
            ['exteriorDoor', [6.6, 7.6]],
        ],
    },
    shutGate: {
        kind: 'hit',
        cuts: [
            ['abbeyGate', [3.95, 4.7], [5.35, 6.3], [23.4, 24.5]],
            ['graveyardGate', [8, 9.4]],
            ['rustyGate', [9.55, 10.3]],
        ],
    },
    shutPaling: {
        kind: 'hit',
        cuts: [
            ['woodenGate', [2.13, 2.7]],
            ['shedDoor', [2.38, 2.8], [4.52, 5.15], [11.17, 11.65]],
            ['shedDoorClose', [0, 0.75]],
        ],
    },
    shutGlass: {
        kind: 'hit',
        cuts: [['theatreDoor', [5.37, 5.95], [6.44, 7.1], [15.23, 15.8], [16.09, 16.7], [24.41, 25], [25.35, 25.9]]],
    },
    shutBlast: {
        kind: 'hit',
        cuts: [
            ['largeMetalDoor', [1.2, 4.8]],
            ['largeMetalDoorFirst', [0, 1.35]],
            ['bunkerGate', [4.4, 7.9]],
        ],
    },
    slideStop: {
        kind: 'hit',
        cuts: [
            ['metalTrack', [2.82, 3.35]],
            ['slidingDoors', [2.85, 3.35], [7.22, 7.85], [13.15, 13.75], [16.3, 16.95]],
        ],
    },
    rattleWood: {
        kind: 'hit',
        cuts: [['lockedDoor', [1.44, 1.74], [1.75, 2], [2.23, 2.44], [2.44, 2.75], [8.46, 8.75], [9.85, 10.1]]],
    },
    rattleGate: {
        kind: 'hit',
        cuts: [['ironGateRattle', [0.76, 1.18], [1.18, 1.6], [3.08, 3.45], [5.52, 5.9], [31.65, 32.3]]],
    },
    rattleShutter: { kind: 'hit', cuts: [['rollerShutter', [8.13, 8.65], [11.28, 12], [17.45, 18.1]]] },
} satisfies Record<DoorRecording, { kind: 'hit' | 'run'; cuts: Cut[] }>;

/** One take as it is laid down: from just before it sounds, faded at its ends, as loud as every other. */
const takeOf = (samples: Float32Array, [from, to]: [number, number], kind: 'hit' | 'run'): Float32Array => {
    const [start, end] = [from, to].map((seconds) => Math.round(seconds * sampleRate));
    const stretch = samples.subarray(start, end);
    const { peak } = loudestOf(stretch, sampleRate);
    const sounds = stretch.findIndex((sample) => Math.abs(sample) >= peak * 10 ** (-onsetBelowPeak / 20));
    const before = kind === 'hit' ? Math.max(0, start + sounds - Math.round(lead * sampleRate)) : start;
    return samples.slice(before, end);
};

/** The takes of a set brought to one loudness for the ear, their edges faded. */
const levelled = (takes: Float32Array[], kind: 'hit' | 'run'): Float32Array[] => {
    const gains = takes.map((take) => {
        const { level } = loudestOf(withoutRumble(take, sampleRate, hardlyHeardBelow), sampleRate);
        return 10 ** ((takeLoudness - level) / 20);
    });
    const loudestPeak = Math.max(...takes.map((take, index) => loudestOf(take, sampleRate).peak * gains[index]));
    const whole = Math.min(1, ceiling / loudestPeak);
    const fade = { in: lead, out: kind === 'hit' ? 0.08 : 0.15 };
    return takes.map((take, index) => fadedTake(take, sampleRate, gains[index] * whole, fade));
};

/** The sets named after the script, or every set. */
const only = process.argv.slice(2);
for (const [id, { kind, cuts }] of Object.entries(sets) as [DoorRecording, { kind: 'hit' | 'run'; cuts: Cut[] }][]) {
    if (only.length > 0 && !only.includes(id)) continue;

    const takes = cuts.flatMap(([name, ...stretches]) => {
        const samples = withoutRumble(samplesOf(recordings[name], sampleRate), sampleRate);
        return stretches.map((stretch) => takeOf(samples, stretch, kind));
    });
    encodeTakes(levelled(takes, kind), doorRecordings[id].slotSeconds, sampleRate, soundFolder, id);
    process.stdout.write(`  ${id}: ${takes.length} takes\n`);
}
writeCredits(soundFolder, 'The sounds of doors', 'doors.ts', 'single latches, creaks, rolls and slams', {
    ...Object.fromEntries(
        Object.entries(sets).map(([id, { cuts }]) => [
            id,
            cuts.map(([name]) => recordings[name as keyof typeof recordings]),
        ]),
    ),
});
