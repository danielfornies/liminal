import type { MaterialKey } from '../../materials/materialCatalog';
import { smoothstep } from '../../shared/math';
import { cross, minus, plus, times, unit } from '../../shared/vectors';
import type { Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addCarving } from '../elements/carving';
import type { RockSpot } from '../elements/caveHollow';
import type { MeshBatcher } from '../MeshBatcher';
import { inPlanes } from '../sculpt/planes';
import { scanSolid } from '../sculpt/scans';
import { clipped, ellipsoid, type Solid, smoothUnion, subtract } from '../sculpt/sdf';
import { meshSolid, type SculptedMesh } from '../sculpt/surfaceNets';

/**
 * A human face in agony, twice as tall as whoever stands before it: a real man's life mask, its jaw hauled down as far
 * as a jaw goes and further, its brows wrung up, a goat's horn breaking out of one temple. It is modelled life size
 * and drawn this many times as large.
 */
const giant = 17;

/** Where the mask's lips meet, and how far its lower jaw has been dragged down from there. */
const [lips, gape] = [0.052, 0.095];

/** The level its chin rests at, below which it is lost in the floor. */
const chin = -0.115;

/** How it is turned up towards the roof, in radians. */
const thrownBack = 0.32;

/** The face life size, screaming, its lips at a level just above the origin and its brow to +z. */
export const screamingFace = (): Solid => {
    const mask = scanSolid('goethe');
    const dragged: Solid = {
        bounds: [
            [-0.13, -0.13, -0.12],
            [0.13, 0.27, 0.1],
        ],
        field: (x, y, z) => {
            // The jaw has swung aside as it dropped.
            const across = x - 0.012 * smoothstep(0.05, -0.08, y);
            const out = Math.abs(across);
            const inMask = y < lips - gape ? y + gape : Math.max(y, y < lips ? lips : y);
            const inBrow = smoothstep(0.11, 0.14, y) * smoothstep(0.2, 0.15, y);
            const wrung = inBrow * (0.007 * smoothstep(0.02, 0.07, out) - 0.012 * smoothstep(0.05, 0, out));
            const drawn = across * (1 + 0.16 * smoothstep(lips + 0.03, lips - 0.05, y));
            return mask.field(drawn, inMask + wrung, z) * 0.7;
        },
    };
    const skull = ellipsoid([0, 0.13, -0.045], [0.084, 0.125, 0.075]);
    const throat = ellipsoid([0.006, -0.02, -0.06], [0.06, 0.09, 0.05]);
    const mouth = ellipsoid([0.005, -0.006, 0.03], [0.035, 0.062, 0.09]);
    const sockets = [-1, 1].map((side) =>
        ellipsoid([side * 0.034, 0.124, 0.05], [0.02, 0.0135, 0.036], [side * -0.42, 1, 0]),
    );
    return subtract(smoothUnion(0.02, dragged, skull, throat), smoothUnion(0.006, mouth, ...sockets), 0.004);
};

/** The face as it was when it was cast, asleep, or as it is now. */
export type Expression = 'asleep' | 'screaming';

/** How broad the planes of the face are: great ones over the skull and the jaw, small ones where the pain is. */
export const planeSize = (x: number, y: number, z: number): number =>
    z > 0 && Math.abs(x) < 0.064 && y > 0.045 && y < 0.162 ? 0.0105 : y < 0.045 && z > 0 ? 0.015 : 0.03;

/** The curve of its horn, life size, with how thick the horn is at each step. */
const horn: readonly [Vec3, number][] = [
    [[0.045, 0.205, 0.012], 0.026],
    [[0.072, 0.243, 0.004], 0.024],
    [[0.1, 0.268, -0.014], 0.0215],
    [[0.128, 0.274, -0.036], 0.0185],
    [[0.148, 0.26, -0.054], 0.0155],
    [[0.156, 0.235, -0.058], 0.0125],
    [[0.153, 0.21, -0.046], 0.009],
    [[0.143, 0.19, -0.028], 0.0055],
    [[0.131, 0.178, -0.006], 0.001],
];

/** The horn in ridged lengths, each flaring over the foot of the next as a goat's does. */
const hornStones = (): Vec3[][] =>
    horn.slice(1).map(([to, thinner], length) => {
        const [from, thick] = horn[length];
        const along = unit(minus(to, from));
        const side = unit(cross(along, [0, 0, 1]));
        const front = cross(side, along);
        const ring = (middle: Vec3, radius: number): Vec3[] =>
            [0.35, 1.5, 2.8, 3.9, 5.1].map((angle) =>
                plus(
                    middle,
                    plus(times(side, Math.cos(angle) * radius), times(front, Math.sin(angle) * radius * 0.72)),
                ),
            );
        const stone = [...ring(from, thick * 0.8), ...ring(plus(from, times(minus(to, from), 1.12)), thinner * 1.06)];
        return stone.map((corner) => times(corner, giant));
    });

/** Lava running down `face` along `course`, each point of it across, up and half as wide as it is there. */
const threadOn = (face: Solid, course: readonly Vec3[]): number[] => {
    const laid = course.map(([x, y, half]) => {
        let z = 0.13;
        while (z > -0.05 && face.field(x, y, z) > 0.0008) z -= 0.0015;
        return { at: [x, y, z + 0.0028] satisfies Vec3, half };
    });
    return laid.slice(1).flatMap((lower, index) => {
        const upper = laid[index];
        if (Math.abs(upper.at[2] - lower.at[2]) > 0.02) return [];

        const corner = ({ at: [x, y, z], half }: (typeof laid)[number], out: number): Vec3 => [x + out * half, y, z];
        return [
            corner(upper, -1),
            corner(lower, -1),
            corner(lower, 1),
            corner(upper, -1),
            corner(lower, 1),
            corner(upper, 1),
        ].flat();
    });
};

/** The lava in it: lying in its open mouth, spilling over the lip and down the chin, and a thread from each eye. */
const weeping = (): SculptedMesh => {
    const face = screamingFace();
    const tears = [-1, 1].map((side) =>
        Array.from(
            { length: 11 },
            (_, step): Vec3 => [
                side * (0.034 + 0.006 * Math.sin(step * 0.55)),
                0.119 - step * 0.0068,
                0.0024 * (1 - step / 16) + (step % 5 === 2 ? 0.0012 : 0),
            ],
        ),
    );
    const spill = Array.from(
        { length: 9 },
        (_, step): Vec3 => [
            0.008 + 0.004 * Math.sin(step * 0.8),
            -0.052 - step * 0.0085,
            0.0062 - step * 0.0004 + (step % 3 === 1 ? 0.0016 : 0),
        ],
    );
    const lying: number[] = [];
    const [level, middle, back] = [-0.052, 0.006, 0.008];
    for (let step = 0; step < 12; step++) {
        const rim = (at: number): Vec3 => {
            const angle = (at / 12) * Math.PI * 2;
            return [middle + Math.sin(angle) * 0.025, level, back + Math.cos(angle) * 0.03];
        };
        lying.push(
            middle,
            level,
            back,
            ...rim(step),
            ...rim(step + 1),
            middle,
            level,
            back,
            ...rim(step + 1),
            ...rim(step),
        );
    }
    const threads = [...tears, spill].flatMap((course) => threadOn(face, course));
    return {
        positions: new Float32Array([...threads, ...lying]),
        normals: new Float32Array([
            ...threads.map((_, index) => (index % 3 === 2 ? 1 : 0)),
            ...lying.map((_, index) => (index % 3 === 1 ? 1 : 0)),
        ]),
    };
};

/** The face alone, life size in the current frame, cut in `material`. */
const drawFace = (mesh: MeshBatcher, material: MaterialKey): void =>
    mesh.faceted(material, 'screamingHead', () => inPlanes(meshSolid(screamingFace(), 0.004), planeSize));

/** The screaming head at the origin of the current frame, its face to +z and thrown back, its chin on the floor. */
export const drawScreamingHead = (mesh: MeshBatcher): void =>
    mesh.withFrame(
        { position: [0, 0], turns: 0, pose: { pitch: -thrownBack } },
        () => {
            mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale: giant } }, () => {
                drawFace(mesh, 'hellBone');
                mesh.faceted('lavaRill', 'screamingHead:weeping', weeping);
            });
            addCarving(mesh, 'hellBone', 'screamingHead:horn', hornStones);
        },
        -chin * giant,
    );

/**
 * A face pressing through a board from behind, life size in the current frame, looking along +z from the middle of its
 * brow, with nothing of it on the board's other side.
 */
export const drawPressedFace = (mesh: MeshBatcher, material: MaterialKey, expression: Expression): void =>
    mesh.withFrame(
        { position: [0, 0], turns: 0 },
        () =>
            mesh.faceted(material, `pressedFace:${expression}`, () => {
                const face = expression === 'asleep' ? scanSolid('goethe') : screamingFace();
                return inPlanes(meshSolid(clipped(face, -0.012), 0.004), (x, y, z) => planeSize(x, y, z) * 0.9);
            }),
        -0.13,
    );

/** The same face `scale` times life size, pressing out of the rock at `spot` with the lava still running off it. */
export const addFaceInRock = ({ mesh, random }: ChunkContext, { position, normal }: RockSpot, scale: number): void => {
    const out = Math.hypot(normal[0], normal[2]) || 1;
    const [ux, uz] = [normal[0] / out, normal[2] / out];
    mesh.withFrame(
        {
            position: [position[0] + ux * 0.01 * scale, position[2] + uz * 0.01 * scale],
            turns: 0,
            pose: { yaw: Math.atan2(ux, uz) + random.range(-0.3, 0.3), pitch: random.range(-0.3, 0.15), scale },
        },
        () => {
            drawFace(mesh, 'hellMolten');
            mesh.faceted('lavaRill', 'screamingHead:weeping', weeping);
        },
        position[1] - 0.07 * scale,
    );
};
