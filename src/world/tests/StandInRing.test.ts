import { Color, Mesh, Scene } from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { MeshBatcher } from '../../construction/MeshBatcher';
import type { StandInGrain } from '../../construction/standIn';
import type { MaterialLibrary } from '../../materials/MaterialLibrary';
import { chunkKey, chunkOfKey, chunksBetween, offsetsAround } from '../chunkKeys';
import { StandInRing, type StandInWorld, standInRingConfig } from '../StandInRing';
import { WorldLayout } from '../WorldLayout';
import { emptySave } from '../worldSave';

const radius = 8;

/** How many chunks a chunk lies from the one at the origin. */
const awayOf = (key: string): number => chunksBetween(chunkOfKey(key), { x: 0, z: 0 });

/** A ring over a plain world, with what it drew, in which chunks are built by naming them. */
const ringOver = (planAfar?: StandInWorld['planAfar']) => {
    const layout = new WorldLayout(5, emptySave(), { zone: 'downs' });
    const built = new Set<string>();
    const drawn: { key: string; grain: StandInGrain }[] = [];
    let builds = 0;
    let looks = 0;
    const scene = new Scene();
    const library = { prepareAfar: () => true, distantColor: () => new Color(1, 1, 1) } as unknown as MaterialLibrary;
    const ring = new StandInRing(
        scene,
        {
            plannedInfo: (coordinates) => layout.plannedInfo(coordinates),
            planAfar,
            isBuilt: (coordinates) => {
                looks++;
                return built.has(chunkKey(coordinates));
            },
            isGone: () => false,
            builds: () => builds,
        },
        library,
        {
            radius,
            sectorChunks: 6,
            coarseFrom: standInRingConfig.coarseFrom,
            draw: ({ coordinates }, grain) => {
                drawn.push({ key: chunkKey(coordinates), grain });
                const mesh = new MeshBatcher([0, 0]);
                mesh.level('grass', { x0: 0, z0: 0, x1: 16, z1: 16 }, 0);
                return mesh.entries();
            },
            material: new MeshBasicNodeMaterial(),
        },
    );
    const settle = (at: [number, number], frames = 1200) => {
        for (let frame = 0; frame < frames; frame++) ring.update(at, 1 / 60, 50);
    };
    return {
        ring,
        scene,
        drawn,
        settle,
        looks: () => looks,
        build: (key: string) => {
            built.add(key);
            builds++;
        },
    };
};

/** How many corners are drawn. Those of what was taken off a sheet all lie in one point. */
const cornersIn = (scene: Scene): number =>
    scene.children.reduce((sum, child) => {
        if (!(child instanceof Mesh)) return sum;

        const { array } = child.geometry.getAttribute('position');
        let corners = 0;
        for (let at = 0; at < child.geometry.drawRange.count; at++) if (array[at * 3 + 1] !== 0) corners++;
        return sum + corners;
    }, 0);

describe('the ring of stand-ins', () => {
    test('only the nearer stand-ins are drawn before the world is shown, and the rest follow', () => {
        const { ring, drawn, settle } = ringOver();
        ring.surround([8, 8]);
        const atOnce = drawn.length;
        expect(drawn.every(({ key }) => awayOf(key) <= standInRingConfig.atOnceWithin)).toBe(true);
        settle([8, 8]);
        expect(drawn.length).toBeGreaterThan(atOnce);
    });

    test('at rest it does not look over the world every frame, and wakes when a chunk is built', () => {
        const { ring, scene, settle, looks, build } = ringOver();
        settle([8, 8]);
        // A ring at rest looks again now and then, and a slow machine shifts when. The rest is counted from one such look.
        const settled = looks();
        for (let frame = 0; frame < 60 && looks() === settled; frame++) ring.update([8, 8], 1 / 60, 50);
        const before = looks();
        expect(before).toBeGreaterThan(settled);
        const corners = cornersIn(scene);
        for (let frame = 0; frame < 10; frame++) ring.update([8, 8], 1 / 600, 50);
        expect(looks()).toBe(before);

        build('4,0');
        ring.update([8, 8], 1 / 60, 50);
        expect(cornersIn(scene)).toBeLessThan(corners);
    });

    test('a coarse stand-in gives way to a fine one as it comes nearer, and never stands twice', () => {
        const { scene, drawn, settle } = ringOver();
        settle([8, 8]);
        const of = (key: string) => drawn.filter((one) => one.key === key).map(({ grain }) => grain);
        expect(of('7,0')).toEqual(['far']);

        settle([8 + 16 * 3, 8]);
        expect(of('7,0')).toEqual(['far', 'near']);
        settle([8, 8]);
        expect(of('7,0')).toEqual(['far', 'near']);
        // Those a little past the rim are kept, should the player turn back.
        const kept = new Set(drawn.map(({ key }) => key).filter((key) => awayOf(key) <= radius + 1.5));
        expect(cornersIn(scene)).toBe(kept.size * 6);
    });

    test('a square far off is drawn anew once for all that comes into it', () => {
        const { ring, settle } = ringOver();
        settle([8, 8]);
        const before = ring.version;
        settle([8 + 16, 8]);
        // Seventeen or so come in along the rim and as many go, in a handful of squares.
        expect(ring.version - before).toBeLessThanOrEqual(12);
    });

    test('a mesh is filled again rather than thrown away, and its shader with it', () => {
        const { ring, scene, settle } = ringOver();
        ring.surround([8, 8]);
        settle([8, 8]);
        const first = new Set(scene.children);
        let thrownAway = 0;
        for (const mesh of first) mesh.addEventListener('dispose' as never, () => thrownAway++);
        settle([8 + 16 * 40, 8]);
        expect(thrownAway).toBe(0);
        expect(scene.children.filter((mesh) => first.has(mesh)).length).toBeGreaterThan(0);
        expect(cornersIn(scene)).toBeGreaterThan(0);
    });

    test('the far ones stand once they are planned off the page, and are asked for again where that came to nothing', async () => {
        const layout = new WorldLayout(5, emptySave(), { zone: 'downs' });
        const asked: number[] = [];
        const offThePage: string[] = [];
        const { ring, drawn, settle } = ringOver(async (wanted) => {
            asked.push(wanted.length);
            if (asked.length === 1) return undefined;

            offThePage.push(...wanted.map(({ coordinates }) => chunkKey(coordinates)));
            return wanted.map(({ coordinates }) => ({ info: layout.plannedInfo(coordinates), batches: [] }));
        });
        ring.surround([8, 8]);
        const atOnce = drawn.length;
        for (let turn = 0; turn < 60; turn++) {
            settle([8, 8], 4);
            await Promise.resolve();
            await Promise.resolve();
        }
        expect(Math.max(...asked)).toBeLessThanOrEqual(standInRingConfig.plannedAtOnce);
        // None of those is drawn again on the page.
        expect(drawn.length).toBe(atOnce);
        const standing = new Set([...drawn.map(({ key }) => key), ...offThePage]);
        const reached = offsetsAround(radius).map(([x, z]) => chunkKey({ x, z }));
        expect(reached.filter((key) => !standing.has(key))).toEqual([]);
    });
});
