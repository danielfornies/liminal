import { type BufferGeometry, Vector3 } from 'three';
import { describe, expect, test } from 'vitest';
import { jaws, leviathanGeometry } from '../sea/leviathan';
import { eyeshine } from '../sea/swimmerParts';
import { fishGeometry, sharkGeometry } from '../sea/swimmers';
import { humpbackGeometry, spermWhaleGeometry } from '../sea/whales';

const swimmers = {
    shark: sharkGeometry,
    fish: fishGeometry,
    humpback: humpbackGeometry,
    spermWhale: spermWhaleGeometry,
    leviathan: leviathanGeometry,
};

const trianglesOf = (geometry: BufferGeometry): number => (geometry.index?.count ?? 0) / 3;

/** The room a shape takes up: below nothing if it is drawn inside out. */
const volumeOf = (geometry: BufferGeometry): number => {
    const { position } = geometry.attributes;
    const corner = (index: number) => new Vector3().fromBufferAttribute(position, geometry.index?.getX(index) ?? 0);
    return Array.from({ length: trianglesOf(geometry) }, (_, triangle) =>
        corner(triangle * 3)
            .cross(corner(triangle * 3 + 1))
            .dot(corner(triangle * 3 + 2)),
    ).reduce((sum, volume) => sum + volume / 6, 0);
};

describe.each(Object.entries(swimmers))('the %s', (_, draw) => {
    const geometry = draw();

    test('is about a metre long, within the sphere it is culled by', () => {
        geometry.computeBoundingBox();
        const { min, max } = geometry.boundingBox ?? { min: new Vector3(), max: new Vector3() };
        expect(max.z).toBeCloseTo(0.5, 2);
        expect(max.z - min.z).toBeGreaterThan(0.95);
        expect(max.z - min.z).toBeLessThan(1.1);
        expect(Math.max(min.length(), max.length())).toBeLessThan(geometry.boundingSphere?.radius ?? 0);
    });

    test('faces outwards, with every point lit', () => {
        expect(volumeOf(geometry)).toBeGreaterThan(0);
        const { normal } = geometry.attributes;
        expect([...normal.array].every(Number.isFinite)).toBe(true);
    });

    test('is alike on either side', () => {
        const { position } = geometry.attributes;
        const xs = Array.from({ length: position.count }, (_, index) => position.getX(index));
        expect(Math.max(...xs) + Math.min(...xs)).toBeCloseTo(0, 5);
    });
});

test('only paddles beat', () => {
    const reachOf = (geometry: BufferGeometry) =>
        Math.max(...Array.from({ length: geometry.attributes.skin.count }, (_, i) => geometry.attributes.skin.getY(i)));
    expect(reachOf(fishGeometry())).toBe(0);
    expect(reachOf(sharkGeometry())).toBeGreaterThan(0.15);
    expect(reachOf(humpbackGeometry())).toBeGreaterThan(0.25);
    expect(reachOf(leviathanGeometry())).toBeGreaterThan(0.15);
});

test('hundreds of fish cost less than a room, and one great thing far less', () => {
    expect(trianglesOf(fishGeometry())).toBeLessThan(200);
    expect(trianglesOf(sharkGeometry())).toBeLessThan(16_000);
    for (const draw of [humpbackGeometry, spermWhaleGeometry, leviathanGeometry])
        expect(trianglesOf(draw())).toBeLessThan(20_000);
});

test('only the great thing has eyes that shine, the same on either side', () => {
    const shiningIn = (geometry: BufferGeometry) => {
        const { skin, position } = geometry.attributes;
        return Array.from({ length: skin.count }, (_, index) => index)
            .filter((index) => skin.getX(index) === eyeshine)
            .map((index) => position.getX(index));
    };
    for (const draw of [sharkGeometry, humpbackGeometry, spermWhaleGeometry]) expect(shiningIn(draw())).toEqual([]);
    const shining = shiningIn(leviathanGeometry());
    expect(shining.filter((x) => x > 0).length).toBeGreaterThan(0);
    expect(shining.filter((x) => x > 0).length).toBe(shining.filter((x) => x < 0).length);
});

test('only the great thing opens its jaws, the lower one, from its hinge to its tip', () => {
    const jawsOf = (geometry: BufferGeometry) => {
        const { skin, position } = geometry.attributes;
        return Array.from({ length: skin.count }, (_, index) => ({
            opens: -skin.getY(index),
            along: position.getZ(index),
        })).filter(({ opens }) => opens > 0);
    };
    for (const draw of [sharkGeometry, humpbackGeometry, spermWhaleGeometry]) expect(jawsOf(draw())).toEqual([]);
    const jaw = jawsOf(leviathanGeometry());
    expect(jaw.length).toBeGreaterThan(100);
    for (const { opens, along } of jaw) expect(opens).toBeCloseTo(along - jaws.hinge, 5);
});
