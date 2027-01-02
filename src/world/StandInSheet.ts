import { Box3, BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';

/** What each corner of a stand-in carries, and in how many numbers, as the material of stand-ins reads it (`materials/standInMaterial.ts`). */
const channels = {
    position: 3,
    normal: 3,
    /** The colour of its material from far off. */
    a_albedo: 3,
    /** See `standInSurfaces` in `StandInRing.ts`. */
    a_light: 3,
    /** How thick the beds each corner's rock is laid down in are, in metres, or 0; and `burning` for what glows, as a lamp or a window does. */
    a_beds: 1,
    /** How much of what lies under it each corner hides, which is all but where one ground thins out over another. */
    a_presence: 1,
} as const;

type Channel = keyof typeof channels;
const channelNames = Object.keys(channels) as Channel[];

export type StandInSurfaces = Record<Channel, Float32Array>;

/** Arrays for the surfaces of something with `corners` corners. */
export const surfacesFor = (corners: number): StandInSurfaces => {
    const of = (channel: Channel) => new Float32Array(corners * channels[channel]);
    return {
        position: of('position'),
        normal: of('normal'),
        a_albedo: of('a_albedo'),
        a_light: of('a_light'),
        a_beds: of('a_beds'),
        a_presence: of('a_presence'),
    };
};

const geometryOf = (surfaces: StandInSurfaces): BufferGeometry => {
    const geometry = new BufferGeometry();
    for (const channel of channelNames)
        geometry.setAttribute(channel, new BufferAttribute(surfaces[channel], channels[channel]));
    return geometry;
};

/** A stretch of a sheet's corners. */
type Stretch = { start: number; count: number };

/** Where on its sheet something lies. Only the sheet moves it. */
export type SheetPlace = Readonly<Stretch>;

/** How many times as large as what is to lie on it a sheet is made, so that the next few things find room on it. */
const roomToSpare = 1.3;

/**
 * The stand-ins of one square in one mesh, each on a stretch of its own. One that comes or goes touches only that stretch, here
 * and on the graphics card. Only where there is no room left is the whole sheet laid out anew, larger.
 */
export class StandInSheet {
    private surfaces = surfacesFor(0);
    geometry = geometryOf(this.surfaces);
    private readonly laid = new Set<Stretch>();
    private free: Stretch[] = [];
    /** How many corners are drawn, those of what was taken off among them. */
    private used = 0;
    private readonly bounds = new Box3();

    /** Takes off what left and lays down what came. Returns where each of those lies, in the same order. */
    change(left: readonly SheetPlace[], came: readonly StandInSurfaces[]): SheetPlace[] {
        const touched: Stretch[] = [];
        for (const place of left) {
            // Every corner in one point, its triangles are not there.
            this.surfaces.position.fill(0, place.start * 3, (place.start + place.count) * 3);
            this.laid.delete(place);
            this.free.push(place);
            touched.push(place);
        }
        this.joinFree();
        const counts = came.map(({ position }) => position.length / 3);
        let hasGrown = false;
        const places = came.map((surfaces, index) => {
            let place = this.take(counts[index]);
            if (!place) {
                hasGrown = true;
                this.grow(counts.slice(index).reduce((sum, count) => sum + count, 0));
                place = this.take(counts[index]) ?? { start: 0, count: 0 };
            }
            this.lay(place, surfaces);
            touched.push(place);
            return place;
        });
        if (!hasGrown) this.send(touched);
        this.geometry.setDrawRange(0, this.used);
        this.geometry.boundingSphere = this.bounds.getBoundingSphere(new Sphere());
        return places;
    }

    dispose(): void {
        this.geometry.dispose();
    }

    private lay(place: Stretch, surfaces: StandInSurfaces): void {
        for (const channel of channelNames)
            this.surfaces[channel].set(surfaces[channel], place.start * channels[channel]);
        this.laid.add(place);
        const corner = new Vector3();
        for (let at = 0; at < surfaces.position.length; at += 3)
            this.bounds.expandByPoint(corner.fromArray(surfaces.position, at));
    }

    /** A stretch for `count` corners, where something was before or after all that is there. Undefined where there is none. */
    private take(count: number): Stretch | undefined {
        const index = this.free.findIndex((stretch) => stretch.count >= count);
        const hole = this.free[index];
        if (hole) {
            this.free.splice(index, 1);
            const over = hole.count - count;
            if (over) this.free.push({ start: hole.start + count, count: over });
            return { start: hole.start, count };
        }
        if (this.used + count > this.surfaces.a_beds.length) return undefined;

        const start = this.used;
        this.used += count;
        return { start, count };
    }

    /** Joins free stretches that touch, and gives back the one after all that is laid. */
    private joinFree(): void {
        const joined: Stretch[] = [];
        for (const { start, count } of this.free.sort((a, b) => a.start - b.start)) {
            const last = joined[joined.length - 1];
            if (last && last.start + last.count === start) last.count += count;
            else joined.push({ start, count });
        }
        const last = joined[joined.length - 1];
        if (last && last.start + last.count === this.used) {
            this.used = last.start;
            joined.pop();
        }
        this.free = joined;
    }

    /** Lays all that is there close together on a larger sheet, with room for `more` corners. */
    private grow(more: number): void {
        const kept = [...this.laid].reduce((sum, { count }) => sum + count, 0);
        const before = this.surfaces;
        this.surfaces = surfacesFor(Math.ceil((kept + more) * roomToSpare));
        let start = 0;
        for (const place of this.laid) {
            for (const channel of channelNames) {
                const size = channels[channel];
                const from = place.start * size;
                this.surfaces[channel].set(before[channel].subarray(from, from + place.count * size), start * size);
            }
            place.start = start;
            start += place.count;
        }
        this.used = start;
        this.free = [];
        this.geometry.dispose();
        this.geometry = geometryOf(this.surfaces);
    }

    /** Has the graphics card take in only the stretches that changed. */
    private send(stretches: readonly Stretch[]): void {
        if (!stretches.length) return;

        for (const channel of channelNames) {
            const attribute = this.geometry.getAttribute(channel) as BufferAttribute;
            const size = channels[channel];
            for (const { start, count } of stretches) attribute.addUpdateRange(start * size, count * size);
            attribute.needsUpdate = true;
        }
    }
}
