import { archetypes } from '../../design/archetypes';
import { seaProfiles } from '../../design/coastLand';
import { placeOf } from '../../design/journey';
import { ownRooms, washedUpConfig } from '../../design/washedUp';
import { worldConfig } from '../../design/worldConfig';
import { distanceBetween } from '../../shared/geometry';
import type { Vec3 } from '../../types/geometry';
import { sides } from '../../types/world';
import { chunkAt, edgeKey, neighborOf, sideFacing } from '../chunkKeys';
import { bedToComeRoundOn, bedToWakeIn, floorToWakeOn } from '../placesToWake';
import { WorldLayout } from '../WorldLayout';
import { emptySave, parseSave } from '../worldSave';
import { builtDream } from './builtDream';

/** Dreams that end by the sea off places of different kinds, walked as far as the beach of their last bay. */
const bySea = [
    [3, 'hotel,metro,street,hotel,cathedral'],
    [8, 'forest,swamp,forest,forest,forest'],
    [5, 'works,fair,street,street,megastructure'],
    [12, 'cathedral,catacombs,cemetery,cathedral,cemetery'],
] as const;

const walkedAshore = ([seed, words]: (typeof bySea)[number]) => {
    const dream = builtDream(seed, words);
    const { layout, rooms, enter } = dream;
    const { journey } = layout;
    const last = journey?.bays?.bays.at(-1);
    if (!journey || !last) throw new Error(`The dream ${words} has no sea`);

    const from = rooms.find((room) => (placeOf(journey, room)?.along ?? 0) >= (last.from + last.to) / 2);
    if (!from) throw new Error(`The dream ${words} never comes to its last bay`);

    enter(from);
    return { ...dream, from, journey };
};

const ashore = bySea.map(walkedAshore);

test('it leaves someone at the edge of the abyss, and not over it', () => {
    for (const { layout, from } of ashore) {
        const left = layout.leftOnBed(from, 'lip');
        expect(left).toBeDefined();
        if (!left) continue;

        const chunk = chunkAt(...left.position, worldConfig.chunkSize);
        const { out } = layout.seaAt(left.position, layout.seaLevelNear(chunk) ?? 0);
        const short = seaProfiles[layout.seaProfile].lip - out;
        expect(short).toBeGreaterThan(0);
        expect(short).toBeLessThanOrEqual(washedUpConfig.shortOfLip);
        expect(left.room).toBeUndefined();
    }
});

test('it leaves someone among the people of stone, or in what the shore has, and they can walk up out of it', () => {
    for (const { layout, physics, from, enter, chunkOf, wayFrom } of ashore)
        for (const place of ['descent', 'shore'] as const) {
            const left = layout.leftOnBed(from, place);
            expect(left).toBeDefined();
            if (!left?.room) continue;

            const { position, outward, room } = left;
            const chunk = chunkAt(...position, worldConfig.chunkSize);
            if (place === 'shore') expect(Object.values(ownRooms)).toContain(room);
            else expect(room).toBe('seaProcession');
            expect(layout.commitInfo(chunk).record).toMatchObject({ zone: 'sea', archetype: room });
            const [least, most] = archetypes[room].offshore?.[layout.seaProfile] ?? [0, 0];
            const { out } = layout.seaAt(position, layout.seaLevelNear(chunk) ?? 0);
            expect(out).toBeGreaterThan(least - 9);
            expect(out).toBeLessThan(most + 9);

            enter(chunk);
            const upwards = sideFacing([-outward[0], -outward[1]]);
            const leadsOut = (feet: Vec3) => wayFrom(feet, upwards) !== undefined;
            const { ground, seats } = chunkOf(position);
            const woken =
                bedToWakeIn(seats, physics, leadsOut, true) ?? bedToComeRoundOn(position, ground, physics, leadsOut);
            expect(woken, `${room} at ${position}`).toBeDefined();
            if (woken?.kind === 'floor')
                expect(distanceBetween([woken.feet[0], woken.feet[2]], position)).toBeLessThan(10);
            // The same again from the same place, now that it is built.
            expect(layout.leftOnBed(from, place)?.position).toEqual(position);
            expect(neighborOf(chunk, upwards)).toBeDefined();
        }
});

test('off a creepy shore lamps lead up from there, through nothing already built, and off a menacing one none do', () => {
    for (const { layout, from } of ashore) {
        const { save } = layout;
        const bays = layout.journey?.bays?.bays ?? [];
        const kept = JSON.parse(JSON.stringify(save));
        for (const mood of ['creepy', 'menacing'] as const) {
            Object.assign(save, JSON.parse(JSON.stringify(kept)), { lampsHome: undefined });
            save.bayMoods = { ...save.bayMoods, [bays.length - 1]: mood };
            const before = new Set(Object.keys(save.edges));
            const left = layout.leftOnBed(from, 'lip');
            if (!left) continue;

            const { lampsHome } = save;
            if (mood === 'menacing') {
                expect(lampsHome).toBeUndefined();
                continue;
            }
            expect(lampsHome).toBeDefined();
            if (!lampsHome) continue;

            const middle = ({ x, z }: { x: number; z: number }) => [(x + 0.5) * 16, (z + 0.5) * 16] as const;
            expect(distanceBetween([...middle(lampsHome.shore)], [...middle(lampsHome.bed)])).toBeGreaterThan(40);
            const lit = { ...layout.plannedInfo(lampsHome.shore) };
            expect(lit.lampsOut).toBeDefined();
            expect(sides.every((side) => before.has(edgeKey(lampsHome.shore, side)))).toBe(false);
        }
    }
});

test('whoever it throws inland from the beach lands past the shore, in a room the sea stands in wherever one is near', () => {
    for (const { layout, from, journey, enter, physics, wayFrom } of ashore) {
        const here = placeOf(journey, from)?.along ?? 0;
        layout.comeToLastShore();
        layout.save.waveTook = true;
        const beach = layout.beachNear(from);
        const rooms = beach ? layout.roomsThrownInto(chunkAt(...beach.position, worldConfig.chunkSize)) : [];
        expect(rooms.length).toBeGreaterThan(0);
        const records = rooms.map((room) => {
            const { elevation } = enter(room);
            expect((placeOf(journey, room)?.along ?? 0) - here).toBeGreaterThan(0);
            const leadsOut = (feet: Vec3) => wayFrom(feet) !== undefined;
            return { place: floorToWakeOn(room, elevation, physics, leadsOut, true), record: layout.chunk(room) };
        });
        expect(records.some(({ place }) => place)).toBe(true);
        const floods = records.map(({ record }) => record.drowned !== undefined);
        // Those that hold the sea come first.
        expect(floods.lastIndexOf(true)).toBe(floods.filter(Boolean).length - 1);
        for (const { record } of records) if (record.drowned) expect(record.steeped).toBe(true);
    }
});

test('where it left them is kept until they are ashore', () => {
    const washedUp = { position: [4, -60, 9] as Vec3, yaw: 1 };
    const kept = parseSave(JSON.parse(JSON.stringify({ ...emptySave(), waveOver: true, washedUp })));
    expect(kept).toMatchObject({ waveOver: true, washedUp });
    expect(
        parseSave(JSON.parse(JSON.stringify({ ...emptySave(), washedUp: { position: 'x' } }))).washedUp,
    ).toBeUndefined();
});

test('only the beach it came in over is strewn with what it had with it, and only once it has', () => {
    for (const { layout, from, rooms, journey } of ashore) {
        const beach = layout.beachNear(from);
        expect(beach).toBeDefined();
        if (!beach) continue;

        const chunk = chunkAt(...beach.position, worldConfig.chunkSize);
        layout.save.struck = undefined;
        expect(layout.isStruck(chunk)).toBe(false);
        layout.save.struck = true;
        expect(layout.isStruck(chunk)).toBe(true);
        expect(layout.isStruck(from)).toBe(layout.zoneOf(from) === 'sea');
        const bays = journey.bays?.bays ?? [];
        const early = rooms.find((room) => (placeOf(journey, room)?.along ?? 0) >= bays[0].from);
        const other = early && bays.length > 1 ? layout.beachNear(early) : undefined;
        if (other) expect(layout.isStruck(chunkAt(...other.position, worldConfig.chunkSize))).toBe(false);
        expect(parseSave(JSON.parse(JSON.stringify(layout.save))).struck).toBe(true);
    }
});

test('a walk that set off down the streets of the estate comes round in one of them, under the sea', () => {
    const { layout, rooms, enter, physics, chunkOf, wayFrom } = builtDream(6, 'backyards,street,hotel,forest,metro');
    const last = layout.journey?.bays?.bays.at(-1);
    const from = rooms.find((room) => {
        const along = layout.journey && placeOf(layout.journey, room)?.along;
        return last && along !== undefined && along >= (last.from + last.to) / 2;
    });
    expect(from).toBeDefined();
    if (!from) return;

    enter(from);
    const left = layout.leftOnBed(from, 'shore');
    expect(left?.room).toBe('drownedStreet');
    if (!left) return;

    const chunk = chunkAt(...left.position, worldConfig.chunkSize);
    enter(chunk);
    const upwards = sideFacing([-left.outward[0], -left.outward[1]]);
    const leadsOut = (feet: Vec3) => wayFrom(feet, upwards) !== undefined;
    const woken = bedToComeRoundOn(left.position, chunkOf(left.position).ground, physics, leadsOut);
    expect(woken?.kind).toBe('floor');
});

test('it leaves someone by the bell, by a door, in their own bed or halfway up, with floor to stand on and what held their eye beside them', () => {
    for (const [index, place] of (['bell', 'door', 'bed', 'slope', 'lion'] as const).entries()) {
        const { layout, physics, from, enter, chunkOf, wayFrom } = walkedAshore(bySea[index % bySea.length]);
        layout.save.dreamer = {
            knocks: [],
            ways: [],
            stared: [{ motif: { kind: 'animal', species: 'lion' }, seconds: 40 }],
            looked: {},
            beheld: {},
            rushing: 0,
            lingering: 0,
        };
        const left = layout.leftOnBed(from, place);
        expect(left, place).toBeDefined();
        if (!left) continue;

        const { position, outward } = left;
        const chunk = chunkAt(...position, worldConfig.chunkSize);
        enter(chunk);
        const upwards = sideFacing([-outward[0], -outward[1]]);
        const leadsOut = (feet: Vec3) => wayFrom(feet, upwards) !== undefined;
        const { ground, seats } = chunkOf(position);
        const woken =
            bedToWakeIn(seats, physics, leadsOut, true) ?? bedToComeRoundOn(position, ground, physics, leadsOut);
        expect(woken, `${place} at ${position}`).toBeDefined();
        if (place === 'bed') expect(woken?.kind, JSON.stringify({ at: position, seats })).toBe('bed');
        const settled = Object.values(layout.save.chunks).filter(({ returns }) => returns?.kind === 'animal');
        expect(settled.length).toBeGreaterThan(0);
    }
});

test('the lion waits under the sea only in a dream whose hall nobody came to or will, and then it has no hall', () => {
    const { layout, from, rooms, journey } = walkedAshore(bySea[1]);
    const { save } = layout;
    const awaiting = Array.from(
        { length: 60 },
        (_, seed) => new WorldLayout(seed, emptySave(), { zone: 'sea' }),
    ).filter((sea) => sea.awaitsLion({ x: 0, z: 0 }));
    expect(awaiting.length).toBeGreaterThan(8);
    expect(awaiting.length).toBeLessThan(35);

    const [sea] = awaiting;
    sea.save.chunks['4,4'] = { ...sea.chunk({ x: 4, z: 4 }), archetype: 'lionHall' };
    expect(sea.awaitsLion({ x: 0, z: 0 })).toBe(true);
    sea.save.discovered = ['4,4'];
    expect(sea.awaitsLion({ x: 0, z: 0 })).toBe(false);

    const along = (room: { x: number; z: number }) => placeOf(journey, room)?.along ?? 0;
    const further = [...rooms].sort((a, b) => along(b) - along(a))[0];
    save.once = { lionHall: further };
    expect(along(further)).toBeGreaterThan(along(from));
    expect(layout.awaitsLion(from)).toBe(false);

    save.once = undefined;
    const left = layout.leftOnBed(from, 'lion');
    expect(left?.room).toBe('seaLion');
    if (!left) return;

    const chunk = chunkAt(...left.position, worldConfig.chunkSize);
    expect(save.once).toEqual({ lionHall: chunk });
    for (const room of rooms.slice(-12)) layout.commitInfo(room);
    expect(layout.save.once?.lionHall).toEqual(chunk);
});
