import type { Mood } from '../types/moods';
import type { SampleKind } from '../types/samples';

/**
 * A recorded sound in `public/sounds/<id>.m4a`, and where it came from. Every one is in the public domain
 * or under CC0, so none needs crediting in the game. `moods` are the moods it belongs in, if it is kept
 * for some: crows for the darker places, a sad aria for the faded ones.
 */
export type Sample = {
    id: string;
    kind: SampleKind;
    moods?: readonly Mood[];
    title: string;
    author: string;
    licence: 'CC0' | 'Public domain';
    source: string;
};

/**
 * Every sample, cut from its source by hand: mono at 22.05 kHz, levelled, and encoded to AAC with macOS's
 * `afconvert`. Beds loop seamlessly, and each song fades out and runs on in silence, as a record would.
 */
export const sampleLibrary = [
    {
        id: 'whispers-ghostly',
        kind: 'whispers',
        title: 'Ghostly Whispers',
        author: 'dimbark1',
        licence: 'CC0',
        source: 'https://freesound.org/people/dimbark1/sounds/316797/',
    },
    {
        id: 'whispers-four',
        kind: 'whispers',
        title: 'Four Voices Whispering',
        author: 'geoneo0',
        licence: 'CC0',
        source: 'https://freesound.org/people/geoneo0/sounds/143902/',
    },
    {
        id: 'whispers-four-echo',
        kind: 'whispers',
        title: 'Four Voices Whispering 6',
        author: 'geoneo0',
        licence: 'CC0',
        source: 'https://freesound.org/people/geoneo0/sounds/193812/',
    },
    {
        id: 'whispers-long',
        kind: 'whispers',
        title: 'Ghostly Whispering',
        author: 'qubodup',
        licence: 'CC0',
        source: 'https://freesound.org/people/qubodup/sounds/194628/',
    },
    {
        id: 'whispers-voices',
        kind: 'whispers',
        title: 'Whispers, ghost-like voices',
        author: 'belarathbone',
        licence: 'CC0',
        source: 'https://freesound.org/people/belarathbone/sounds/423869/',
    },
    {
        id: 'whispers-ghost',
        kind: 'whispers',
        title: 'Ghost Whispers',
        author: 'Litruv',
        licence: 'CC0',
        source: 'https://freesound.org/people/Litruv/sounds/175944/',
    },
    {
        id: 'crowd-museum',
        kind: 'crowd',
        title: 'Museum crowds of children, distant',
        author: 'martian',
        licence: 'CC0',
        source: 'https://freesound.org/people/martian/sounds/49379/',
    },
    {
        id: 'crowd-murmur',
        kind: 'crowd',
        title: 'Geroezemoes',
        author: 'gecop',
        licence: 'CC0',
        source: 'https://freesound.org/people/gecop/sounds/640254/',
    },
    {
        id: 'crowd-medium',
        kind: 'crowd',
        title: 'Medium Crowd Murmuring',
        author: 'jentlemen',
        licence: 'CC0',
        source: 'https://freesound.org/people/jentlemen/sounds/432331/',
    },
    {
        id: 'crowd-talking',
        kind: 'crowd',
        title: 'Crowd talking / murmur',
        author: 'trezz77',
        licence: 'CC0',
        source: 'https://freesound.org/people/trezz77/sounds/546676/',
    },
    {
        id: 'crowd-church',
        kind: 'crowd',
        moods: ['eerie'],
        title: 'Crowd in church',
        author: 'jaava73',
        licence: 'CC0',
        source: 'https://freesound.org/people/jaava73/sounds/40626/',
    },
    {
        id: 'birds-spring',
        kind: 'birds',
        title: 'Birds In Spring (Scotland)',
        author: 'BurghRecords',
        licence: 'CC0',
        source: 'https://freesound.org/people/BurghRecords/sounds/463903/',
    },
    {
        id: 'birds-morning',
        kind: 'birds',
        title: 'Morning Birds',
        author: 'nick121087',
        licence: 'CC0',
        source: 'https://freesound.org/people/nick121087/sounds/342462/',
    },
    {
        id: 'birds-blackbirds',
        kind: 'birds',
        title: 'Blackbirds at dawn',
        author: 'squashy555',
        licence: 'CC0',
        source: 'https://freesound.org/people/squashy555/sounds/341675/',
    },
    {
        id: 'birds-crows',
        kind: 'birds',
        moods: ['eerie', 'creepy', 'menacing', 'lonely'],
        title: 'A Murder of Crows',
        author: 'Franki-01234',
        licence: 'CC0',
        source: 'https://freesound.org/people/Franki-01234/sounds/214869/',
    },
    {
        id: 'birds-breeze',
        kind: 'birds',
        title: 'Birds and breeze, Royal National Park',
        author: 'lukebacon',
        licence: 'CC0',
        source: 'https://freesound.org/people/lukebacon/sounds/169134/',
    },
    {
        id: 'song-whispering',
        kind: 'song',
        moods: ['dreamy', 'creepy', 'curious'],
        title: 'Whispering (1920)',
        author: 'Paul Whiteman and His Ambassador Orchestra',
        licence: 'Public domain',
        source: 'https://commons.wikimedia.org/wiki/File:Paul_Whiteman_and_His_Ambassador_Orchestra_-_Whispering.flac',
    },
    {
        id: 'song-bubbles',
        kind: 'song',
        moods: ['melancholy', 'lonely', 'eerie'],
        title: "I'm Forever Blowing Bubbles (1919)",
        author: 'Ben Selvin',
        licence: 'Public domain',
        source: 'https://commons.wikimedia.org/wiki/File:Ben_Selvin_-_I%27m_Forever_Blowing_Bubbles.ogg',
    },
    {
        id: 'song-apple-blossom',
        kind: 'song',
        moods: ['serene', 'hopeful', 'solitary'],
        title: "I'll Be with You in Apple Blossom Time (1920)",
        author: 'Charles Harrison',
        licence: 'Public domain',
        source: 'https://commons.wikimedia.org/wiki/File:I%27ll_be_with_you_in_apple_blossom_time_(1920_recording).mp3',
    },
    {
        id: 'song-golden-dreams',
        kind: 'song',
        moods: ['dreamy', 'serene', 'solitary'],
        title: 'My Isle of Golden Dreams (1920)',
        author: 'Marimba Azul y Blanco',
        licence: 'Public domain',
        source: 'https://commons.wikimedia.org/wiki/File:My_isle_of_golden_dreams_(1920_recording).mp3',
    },
    {
        id: 'song-oldsmobile',
        kind: 'song',
        moods: ['hopeful', 'curious', 'creepy'],
        title: 'In My Merry Oldsmobile',
        author: 'Billy Murray',
        licence: 'Public domain',
        source: 'https://commons.wikimedia.org/wiki/File:Bill_Murray_-_In_My_Merry_Oldsmobile.ogg',
    },
    {
        id: 'song-rose-room',
        kind: 'song',
        moods: ['lonely', 'curious', 'melancholy'],
        title: 'Rose Room (1918)',
        author: "Joseph C. Smith's Orchestra",
        licence: 'Public domain',
        source: 'https://commons.wikimedia.org/wiki/File:%22Rose_Room%22_-_Joseph_C._Smith%27s_Orchestra_-_Victor_18473_(B-21882-2)_6-3-1918.oga',
    },
    {
        id: 'song-ombra-mai-fu',
        kind: 'song',
        moods: ['melancholy', 'eerie', 'menacing', 'solitary'],
        title: 'Ombra mai fu',
        author: 'Enrico Caruso',
        licence: 'Public domain',
        source: 'https://commons.wikimedia.org/wiki/File:Enrico_Caruso,_George_Frideric_Handel,_Ombra_mai_fu_(Serse).ogg',
    },
] as const satisfies readonly Sample[];

export type SampleId = (typeof sampleLibrary)[number]['id'];
