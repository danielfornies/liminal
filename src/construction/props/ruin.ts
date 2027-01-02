import { Matrix4 } from 'three';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import { flickeringLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { Skin } from '../Skin';

/**
 * What a building comes to when nobody looks after it: paper on the floor, a tile out of the ceiling, a strip of wallpaper hanging off the wall.
 * None of it is in anybody's way. Which of it a place has, and how much, is in `design/neglect.ts`.
 */

/** How many heaps of a kind there are, made once each. */
const heapLooks = 4;
const heaps = new Map<string, Skin>();

/** One of the few heaps called `name`, laid by `lay` the first time it is asked for. */
const heapOf = (name: string, lay: (skin: Skin, random: SeededRandom) => void): Skin => {
    const known = heaps.get(name);
    if (known) return known;

    const skin = new Skin();
    lay(skin, new SeededRandom(hash('ruin', name)));
    heaps.set(name, skin);
    return skin;
};

/** Lays one of the heaps of a `kind` at `at`, turned any way round. */
const strew = (
    { mesh }: ChunkContext,
    kind: string,
    at: Vec2,
    random: SeededRandom,
    lay: (skin: Skin, random: SeededRandom) => void,
): void => {
    const name = `${kind}:${random.integer(1, heapLooks)}`;
    const yaw = random.range(0, Math.PI * 2);
    heapOf(name, lay).drawIn(mesh, name, new Matrix4().makeRotationY(yaw).setPosition(at[0], 0, at[1]));
};

/** A point `reach` metres from the middle at most, the likelier the nearer. */
const about = (random: SeededRandom, reach: number): Vec2 => {
    const turn = random.range(0, Math.PI * 2);
    const out = random.next() ** 0.8 * reach;
    return [Math.cos(turn) * out, Math.sin(turn) * out];
};

/** Something flat on the floor round `middle`, `half` its size each way, turned by `yaw`, one of its corners lifted by `curl`. */
const layFlat = (
    skin: Skin,
    material: MaterialKey,
    {
        middle: [x, z],
        half: [w, d],
        yaw,
        high,
        curl,
    }: { middle: Vec2; half: Vec2; yaw: number; high: number; curl: number },
): void => {
    const at = (u: number, v: number, up: number): Vec3 => [
        x + Math.cos(yaw) * u * w - Math.sin(yaw) * v * d,
        high + up,
        z + Math.sin(yaw) * u * w + Math.cos(yaw) * v * d,
    ];
    const bent = (u: number, v: number): number => curl * Math.max(0, (u + v) / 2) ** 2;
    const steps = [-1, 0, 1];
    for (const way of curl > 0.012 ? [1, -1] : [1])
        skin.sheet(
            material,
            steps.map((v) => steps.map((u) => at(u, v, bent(u, v) + way * 0.0004))),
            { towards: [0, way, 0] },
        );
};

/** Sheets of paper that blew about until there was nothing left to blow them, most of them yellow. */
export const strewPapers = (context: ChunkContext, at: Vec2, random: SeededRandom): void =>
    strew(context, 'papers', at, random, (skin, heap) => {
        for (let sheet = 0; sheet < 15; sheet++)
            layFlat(skin, heap.chance(0.6) ? 'looseSheet' : 'looseSheetFoxed', {
                middle: about(heap, 1.5),
                half: [0.105, 0.148],
                yaw: heap.range(0, Math.PI * 2),
                high: 0.003 + sheet * 0.0009,
                curl: heap.chance(0.5) ? heap.range(0.01, 0.06) : 0,
            });
    });

/** Dry leaves that came in and never got out again. */
export const strewLeaves = (context: ChunkContext, at: Vec2, random: SeededRandom): void =>
    strew(context, 'leaves', at, random, (skin, heap) => {
        for (let leaf = 0; leaf < 46; leaf++)
            layFlat(skin, heap.chance(0.55) ? 'fallenLeaf' : 'fallenLeafPale', {
                middle: about(heap, 1.3),
                half: [heap.range(0.022, 0.04), heap.range(0.035, 0.065)],
                yaw: heap.range(0, Math.PI * 2),
                high: heap.range(0.002, 0.012),
                curl: heap.range(0.005, 0.03),
            });
    });

/** A lump of something broken, a box knocked out of true. */
const layLump = (skin: Skin, material: MaterialKey, at: Vec3, size: number, random: SeededRandom): void => {
    const corner = (sx: number, sy: number, sz: number): Vec3 => [
        at[0] + sx * size * random.range(0.55, 1),
        Math.max(0, at[1] + sy * size * random.range(0.3, 0.6)),
        at[2] + sz * size * random.range(0.55, 1),
    ];
    const low = [corner(-1, -1, -1), corner(1, -1, -1), corner(1, -1, 1), corner(-1, -1, 1)];
    const high = [corner(-1, 1, -1), corner(1, 1, -1), corner(1, 1, 1), corner(-1, 1, 1)];
    skin.face(material, high, [0, 1, 0]);
    for (const side of [0, 1, 2, 3]) {
        const next = (side + 1) % 4;
        const out: Vec3 = [low[side][0] + low[next][0] - at[0] * 2, 0, low[side][2] + low[next][2] - at[2] * 2];
        skin.face(material, [low[side], low[next], high[next], high[side]], out);
    }
};

/** Plaster that has come down off a ceiling, in lumps and dust. */
const dropPlaster = (context: ChunkContext, at: Vec2, random: SeededRandom): void =>
    strew(context, 'plaster', at, random, (skin, heap) => {
        for (let lump = 0; lump < 26; lump++) {
            const [x, z] = about(heap, 0.85);
            const size = heap.range(0.02, 0.09) * (1.25 - Math.hypot(x, z));
            layLump(skin, heap.chance(0.8) ? 'fallenPlaster' : 'brickDark', [x, size * 0.4, z], size, heap);
        }
        for (let fleck = 0; fleck < 40; fleck++)
            layFlat(skin, 'fallenPlaster', {
                middle: about(heap, 1.25),
                half: [heap.range(0.008, 0.03), heap.range(0.008, 0.03)],
                yaw: heap.range(0, 3),
                high: 0.003,
                curl: 0,
            });
    });

/** A ragged outline round the middle, `reach` across at most, as corners in order. */
const ragged = (random: SeededRandom, reach: number): Vec2[] => {
    const corners = random.integer(11, 15);
    return Array.from({ length: corners }, (_, corner) => {
        const turn = ((corner + random.range(-0.3, 0.3)) / corners) * Math.PI * 2;
        const out = reach * random.range(0.55, 1);
        return [Math.cos(turn) * out, Math.sin(turn) * out];
    });
};

/** A patch of a plaster ceiling that has let go at `at`, the laths bare over it, and what it was underneath. */
export const dropCeiling = (context: ChunkContext, at: Vec2, top: number, random: SeededRandom): void => {
    const name = `bareLaths:${random.integer(1, heapLooks)}`;
    const skin = heapOf(name, (laths, heap) => {
        const edge = ragged(heap, 0.85);
        laths.face(
            'boardConcrete',
            edge.map(([x, z]): Vec3 => [x, -0.004, z]),
            [0, -1, 0],
        );
        // Each lath runs as far as the hole does.
        for (let z = -0.8; z < 0.8; z += 0.052) {
            const across = edge.flatMap(([x, at2], index) => {
                const [nx, nz] = edge[(index + 1) % edge.length];
                return at2 > z === nz > z ? [] : [lerp(x, nx, (z - at2) / (nz - at2))];
            });
            if (across.length < 2) continue;

            const [from, to] = [Math.min(...across), Math.max(...across)];
            if (to - from > 0.06) laths.box('minePlank', [from + 0.02, -0.011, z], [to - 0.02, -0.005, z + 0.03]);
        }
        // The broken edge of what still holds.
        for (const [index, [x, z]] of edge.entries()) {
            const [nx, nz] = edge[(index + 1) % edge.length];
            laths.rod('fallenPlaster', [x, -0.006, z], [nx, -0.006, nz], [0.011, 0.011], 5);
        }
    });
    skin.drawIn(context.mesh, name, new Matrix4().makeRotationY(random.range(0, 6)).setPosition(at[0], top, at[1]));
    dropPlaster(context, at, random);
};

/** A tile, or two, out of a hung ceiling at `at`: the dark over it, a wire that hangs down through the gap, and the tile in pieces on the floor. */
export const dropTile = (context: ChunkContext, at: Vec2, top: number, random: SeededRandom): void => {
    const { mesh } = context;
    const [x, z] = at;
    const gaps = random.chance(0.4) ? [0, 0.6] : [0];
    for (const gap of gaps) {
        const [x0, x1, z0, z1] = [x - 0.29 + gap, x + 0.29 + gap, z - 0.29, z + 0.29];
        const y = top - 0.006;
        mesh.quad(
            'charBlack',
            [
                [x0, y, z0],
                [x1, y, z0],
                [x1, y, z1],
                [x0, y, z1],
            ],
            [0, -1, 0],
        );
        for (const [a, b, c, d] of [
            [x0 - 0.012, z0 - 0.012, x1 + 0.012, z0],
            [x0 - 0.012, z1, x1 + 0.012, z1 + 0.012],
            [x0 - 0.012, z0, x0, z1],
            [x1, z0, x1 + 0.012, z1],
        ])
            mesh.box('metalPaint', [a, top - 0.016, b], [c, top - 0.002, d]);
    }
    if (random.chance(0.6)) hangWire(context, [x + random.range(-0.2, 0.2), z + random.range(-0.2, 0.2)], top, random);
    strew(context, 'tile', at, random, (skin, heap) => {
        const cut: Vec2 = [heap.range(-0.12, 0.12), heap.range(-0.12, 0.12)];
        const h = 0.29;
        for (const [sx, sz] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ]) {
            const [dx, dz] = [sx * heap.range(0.02, 0.2), sz * heap.range(0.02, 0.2)];
            const [tilt, high] = [heap.range(0, 0.03), heap.range(0.012, 0.02)];
            const piece: Vec3[] = [
                [cut[0] + dx, high, cut[1] + dz],
                [sx * h + dx, high + tilt, cut[1] + dz],
                [sx * h + dx, high, sz * h + dz],
                [cut[0] + dx, high + tilt, sz * h + dz],
            ];
            skin.face('fallenPlaster', piece, [0, 1, 0]);
            for (const side of [0, 1, 2, 3]) {
                const [a, b] = [piece[side], piece[(side + 1) % 4]];
                skin.face(
                    'looseSheetFoxed',
                    [a, b, [b[0], 0, b[2]], [a[0], 0, a[2]]],
                    [a[0] + b[0] - piece[0][0] - piece[2][0], 0, a[2] + b[2] - piece[0][2] - piece[2][2]],
                );
            }
        }
        for (let crumb = 0; crumb < 30; crumb++) {
            const [cx, cz] = about(heap, 0.8);
            layLump(skin, 'fallenPlaster', [cx, 0.004, cz], heap.range(0.005, 0.02), heap);
        }
    });
};

/** A wire that has come down out of a ceiling as far as it could, its end bare. */
const hangWire = ({ mesh }: ChunkContext, [x, z]: Vec2, top: number, random: SeededRandom): Vec3 => {
    const length = random.range(0.35, Math.max(0.4, Math.min(1.4, top - 2)));
    const sway: Vec2 = [random.range(-0.12, 0.12), random.range(-0.12, 0.12)];
    const at = (share: number): Vec3 => [
        x + sway[0] * Math.sin(share * 3),
        top - length * share,
        z + sway[1] * Math.sin(share * 2.4),
    ];
    for (let step = 0; step < 6; step++) mesh.tube('rubber', at(step / 6), at((step + 1) / 6), 0.006, 5);
    const end = at(1);
    for (const spread of [-0.012, 0.012])
        mesh.tube('wornSteel', end, [end[0] + spread, end[1] - 0.035, end[2] + spread * 0.5], 0.0016, 3);
    return end;
};

/** Wires hanging out of a ceiling in a bunch. Where the current `isOn`, one of them spits now and then, and that is a light. */
export const dropWires = (
    context: ChunkContext,
    [x, z]: Vec2,
    top: number,
    random: SeededRandom,
    isOn: boolean,
): void => {
    const ends = Array.from({ length: random.integer(3, 5) }, () =>
        hangWire(context, [x + random.range(-0.25, 0.25), z + random.range(-0.25, 0.25)], top, random),
    );
    context.mesh.box('metalDark', [x - 0.09, top - 0.05, z - 0.09], [x + 0.09, top, z + 0.09]);
    if (!isOn) return;

    const [ex, ey, ez] = ends[0];
    addGlow(context, 'tube', { behavior: { kind: 'arc' }, lightPosition: [ex, ey - 0.12, ez], candela: 6 }, (slot) =>
        context.mesh.sphere(slot, [ex, ey - 0.035, ez], 0.008, 6),
    );
};

/** A lamp as long as an arm that hangs from its ceiling by one end. Where it `isOn` it still tries. */
export const dropLamp = (
    context: ChunkContext,
    [x, z]: Vec2,
    top: number,
    random: SeededRandom,
    isOn: boolean,
): void => {
    const { mesh } = context;
    const long = 1.22;
    const drop = Math.min(0.85, Math.asin(Math.min(1, (top - 1.98) / long)));
    const yaw = random.range(0, Math.PI * 2);
    mesh.withFrame(
        { position: [x, z], turns: 0, pose: { yaw, pitch: drop } },
        () => {
            mesh.box('metalPaint', [-0.07, -0.05, 0], [0.07, 0, long]);
            for (const z1 of [0.03, long - 0.05])
                mesh.box('plasticWhite', [-0.02, -0.085, z1], [0.02, -0.05, z1 + 0.02]);
            const tube = (slot: Parameters<typeof mesh.tube>[0]): void =>
                mesh.tube(slot, [0, -0.075, 0.05], [0, -0.075, long - 0.05], 0.013, 8);
            if (isOn)
                addGlow(
                    context,
                    'tube',
                    { behavior: flickeringLight, lightPosition: [0, -0.3, long * 0.6], candela: 7 },
                    tube,
                );
            else tube('metalPaint');
        },
        top - 0.02,
    );
    const far = Math.cos(drop) * long;
    const end: Vec3 = [x + Math.sin(yaw) * far, top - 0.02 - Math.sin(drop) * long, z + Math.cos(yaw) * far];
    mesh.tube('rubber', [end[0] * 0.97 + x * 0.03, top, end[2] * 0.97 + z * 0.03], end, 0.005, 5);
};

/** Tiles that have let go of a floor at `at`, `side` metres each: the bed they lay in, and a few of them beside it. */
export const liftTiles = ({ mesh, info }: ChunkContext, [x, z]: Vec2, side: number, random: SeededRandom): void => {
    const [cx, cz] = [x, z].map((at) => Math.round(at / side) * side);
    const gone = new Set(['0,0']);
    while (gone.size < 9) {
        const [i, j] = [...gone][random.integer(0, gone.size - 1)].split(',').map(Number);
        const [di, dj] = random.pick([
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ]);
        gone.add(`${i + di},${j + dj}`);
    }
    for (const key of gone) {
        const [i, j] = key.split(',').map(Number);
        const [x0, z0] = [cx + i * side, cz + j * side];
        mesh.level(
            'boardConcrete',
            { x0: x0 + 0.003, z0: z0 + 0.003, x1: x0 + side - 0.003, z1: z0 + side - 0.003 },
            0.004,
        );
    }
    for (let tile = 0; tile < 5; tile++) {
        const [tx, tz] = about(random, side * 3.5 + 0.2);
        mesh.orientedBox(
            info.zone.materials.floor,
            [cx + tx, 0.008 + tile * 0.001, cz + tz],
            [side - 0.006, 0.009, side - 0.006],
            [random.range(-0.03, 0.03), random.range(0, 3), random.range(-0.03, 0.03)],
        );
    }
};

/** How wide a strip of wallpaper is, and the height of wall it comes off. */
export const peelSize: Vec2 = [0.53, 1.5];

/**
 * A strip that has come off a wall from the top and folded over, in the frame of the wall: x along it, y up from the foot of what is bare, z out of
 * it. The plaster shows where it was, and the back of the paper where it hangs.
 */
export const peelStrip = ({ mesh }: ChunkContext, random: SeededRandom): void => {
    const [wide, tall] = peelSize;
    const name = `peel:${random.integer(1, heapLooks)}`;
    const skin = heapOf(name, (paper, heap) => {
        const half = wide / 2;
        const from = heap.range(0.25, 0.6);
        // Torn along the top in long tongues, and a little down either side, so that no edge of it is ruled.
        const torn = (from: number, to: number, count: number, across: (share: number) => number): Vec3[] =>
            Array.from({ length: count }, (_, step) => {
                const share = (step + 0.5) / count;
                return [across(share), from + (to - from) * share, 0.003];
            });
        const peaks = Array.from({ length: 11 }, (_, step): Vec3 => {
            const share = step / 10;
            const sag = heap.range(0.02, 0.1) + (step % 2 ? heap.range(0.05, 0.22) : 0);
            return [half * 0.94 - share * wide * 0.94 + heap.range(-0.012, 0.012), tall - sag, 0.003];
        });
        const sides = [1, -1].map((side) =>
            torn(from, tall - 0.2, 9, (share) => side * (half - heap.range(0, 0.035) - share * 0.03)),
        );
        paper.face(
            'fallenPlaster',
            [
                [0, from, 0.003],
                [half, from, 0.003],
                ...sides[0],
                ...peaks,
                ...[...sides[1]].reverse(),
                [-half, from, 0.003],
            ],
            [0, 0, 1],
        );
        // Up the wall a little, out, and down again.
        const bow = heap.range(0.07, 0.13);
        const length = tall - from;
        const line: Vec2[] = [
            [0.004, from - 0.02],
            [0.02, from + 0.06],
            ...Array.from({ length: 7 }, (_, step): Vec2 => {
                const turn = (step / 6) * Math.PI;
                return [0.02 + bow * (1 - Math.cos(turn)), from + 0.06 + Math.sin(turn) * bow * 1.2];
            }),
            [0.02 + bow * 2.1, from - length * 0.35],
            [0.02 + bow * 1.9, from - length * 0.7],
            [0.02 + bow * 2.3, from - length * 0.82],
        ];
        const twist = heap.range(-0.05, 0.05);
        // The end of it came away in tongues, and narrower than the strip.
        const ends = [-1, -0.6, -0.2, 0.2, 0.6, 1].map(() => heap.range(-0.1, 0.06));
        for (const way of [1, -1])
            paper.sheet(
                'looseSheetFoxed',
                line.map(([out, y], row) =>
                    [-1, -0.6, -0.2, 0.2, 0.6, 1].map((side, place): Vec3 => {
                        const share = row / (line.length - 1);
                        const curl = row === line.length - 1 ? ends[place] : 0;
                        return [
                            side * half * (1 - 0.12 * share) + twist * share * 2,
                            Math.max(0.02, y + curl),
                            out + way * 0.0008 + side * twist * 0.4 * share + 0.018 * share * (1 - side * side),
                        ];
                    }),
                ),
                { towards: [0, way * 0.4, way] },
            );
    });
    skin.drawIn(mesh, name);
};
