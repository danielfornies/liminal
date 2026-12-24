import type { ZoneId } from '../types/world';
import type { ArchetypeId } from './archetypes';

/**
 * The rooms of each place that may stand at the end of the hallway out of the bedroom, the first of the dream:
 * large, and read at a glance from the door. The places a preset may start in are here; anywhere else, and in
 * streets and yards that are open whatever is built in them, the first room is any of its place's.
 */
export const firstRooms: Partial<Record<ZoneId, readonly ArchetypeId[]>> = {
    spa: ['grandPool', 'spaColonnade', 'fountainHall', 'domedRotunda', 'swimHall', 'hangingColonnade', 'indoorBeach'],
    nightPools: ['nightLagoon', 'vaultedBaths', 'pierHall', 'moonCistern'],
    hotel: ['lobby', 'spiralGallery', 'ballroomGallery', 'diningRoom', 'conservatory'],
    palace: ['throneHall', 'orangery', 'portraitGallery', 'grandStair', 'templeHall'],
    arcade: ['gameHall', 'pachinkoHall', 'foodCourt', 'bowlingAlley'],
    amberHalls: ['waterHall', 'steppedAtrium', 'cistern', 'sunChapel'],
    office: ['atrium', 'voidOffice', 'callCentre', 'receptionLobby'],
    brutalist: ['civicConcourse', 'pillarHall', 'galleryAtrium', 'exhibitionHall', 'waffleHall', 'sunkenForum'],
    parking: ['parkingDeck', 'bayHall', 'rooftopDeck'],
    megastructure: ['colonnade', 'voidCrossing', 'archChasm', 'conveyorHall'],
    works: ['pressHall', 'engineHall', 'pistonForest', 'endlessWarehouse'],
    school: ['sportsHall', 'assemblyHall', 'examHall', 'greatHall'],
    club: ['clubWarehouse', 'clubMainRoom', 'clubLaserHall', 'clubArena'],
    cathedral: ['nave', 'crossing', 'choir', 'stoneForest', 'ruinedNave'],
    catacombs: ['ossuaryChapel', 'effigyHall'],
    cave: ['cavern', 'lakeShore', 'fallenRoof', 'chasm'],
    alley: ['neonCourt', 'washingCourt', 'loadingBay', 'tenementDecks'],
};
