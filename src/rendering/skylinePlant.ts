import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, type Matrix4, type Mesh, Vector3 } from 'three';
import {
    cameraPosition,
    cameraProjectionMatrix,
    cameraViewMatrix,
    clamp,
    Fn,
    float,
    If,
    length,
    mix,
    normalize,
    positionWorld,
    smoothstep,
    vec3,
    vec4,
} from 'three/tsl';
import type { InstancedMesh, Node } from 'three/webgpu';
import { type BatchedGeometry, type BatchSlot, MeshBatcher } from '../construction/MeshBatcher';
import type { PipeRank } from '../design/roofChimneys';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import type { MaterialKey } from '../materials/materialCatalog';
import { throughSmog } from '../materials/nodes/smog';
import type { SharedUniforms } from '../materials/sharedUniforms';
import type { SkylineLook, ThroughAir } from '../materials/standInMaterial';
import { dustNoise } from '../materials/volumeMaterial';
import type { Vec2 } from '../types/geometry';
import { ambientFactor, defaultDarkness } from './lightField/bake';
import { clearThrough, skyAir } from './skyAir';

/** What the plant on the roofs of the works (`Skyline.ts`) and the cathedrals of it past them (`ChimneyCathedrals.ts`) share. */
const plantConfig = {
    /** How brightly they seem lit, as the light field's luminance: the same as the stand-ins beside them. */
    lamplight: 0.5,
    /** How many times as bright as that whatever burns is, so that it glows through the haze. */
    glows: 9,
    /** How much of the smog hangs before them: the rest of it is behind, before the sky alone. */
    smogBefore: 0.4,
    /** How far over the eye the haze begins to thin and where it is thinnest, in metres. */
    clears: { from: 10, to: 42 },
} as const;

/** The two times the fires leap up to, so that they never burn as one. */
export const fireBursts = [
    { kind: 'burst', periodSeconds: 7.3, phase: 0 },
    { kind: 'burst', periodSeconds: 10.9, phase: 0.4 },
] as const;

/**
 * Where the clouds take what climbs into them, in metres over the land: from where it begins to go, to where nothing is left.
 * `ragged` is how many metres deeper they hang in some places than in others, `billow` how many metres across those are,
 * and `rolls` how many metres a second they drift by.
 */
export type CloudLine = { from: number; to: number; ragged: number; billow: number; rolls: number };

/**
 * The air before the chimneys: that of the open sky they stand against, and never that of the halls under them, with the
 * smog that hangs over the yards. High up only `left` of it is left, so that they stand dark against the clouds. A thing
 * far off is seen as if it stood `nearer` times as far away as it does, or nothing of it would show.
 */
export const throughOpenAir =
    (shared: SharedUniforms, left: number, nearer = 1): ThroughAir =>
    (color, position) => {
        const ray = position.sub(cameraPosition).mul(nearer).toVar();
        const at = cameraPosition.add(ray).toVar();
        const haze = skyAir(shared, cameraPosition.xz.add(ray.xz.mul(0.4)), 0).toVar();
        const { from, to } = plantConfig.clears;
        const thinned = mix(float(1), left, smoothstep(from, to, ray.y));
        const clear = clearThrough(shared, length(ray), at.y, haze.a.mul(thinned));
        return mix(
            haze.rgb,
            throughSmog(shared, color, at, () => float(plantConfig.smogBefore)),
            clear,
        );
    };

/** What is left of a thing at a point up in the clouds: it goes into them raggedly, and they drift across it. */
export const belowClouds =
    (shared: SharedUniforms, { from, to, ragged, billow, rolls }: CloudLine): SkylineLook['remains'] =>
    (position) =>
        Fn(() => {
            const left = float(1).toVar();
            const height = position.y.sub(shared.u_smog.y).toVar();
            // Nothing hangs lower than this, so the bellies of the clouds are only looked up where there may be any.
            If(height.greaterThan(from - ragged / 2), () => {
                const drift = shared.u_time.mul(rolls / billow);
                const at = position.div(billow).add(vec3(drift, 0, drift.mul(0.6)));
                const hangs = dustNoise(at)
                    .mul(0.7)
                    .add(dustNoise(at.mul(2.7)).mul(0.3))
                    .sub(0.5)
                    .mul(ragged);
                left.assign(smoothstep(from, to, height.add(hangs)).oneMinus());
            });
            return left;
        })();

/**
 * Where a corner `from` to `to` metres from the eye goes on the screen: where it would, but as deep as if it lay `within`
 * other metres, so that what is past the far plane still shows, behind everything nearer.
 */
export const drawnFarOff = ([from, to]: Readonly<Vec2>, within: Readonly<Vec2>): Node<'vec4'> =>
    Fn(() => {
        const ray = positionWorld.sub(cameraPosition).toVar();
        const pressed = mix(
            float(within[0]),
            within[1],
            clamp(
                length(ray)
                    .sub(from)
                    .div(to - from),
                0,
                1,
            ),
        );
        const seen = cameraProjectionMatrix.mul(cameraViewMatrix);
        const clip = seen.mul(vec4(positionWorld, 1)).toVar();
        const nearer = seen.mul(vec4(cameraPosition.add(normalize(ray).mul(pressed)), 1)).toVar();
        return vec4(clip.xy, nearer.z.div(nearer.w).mul(clip.w), clip.w);
    })();

/** How much narrower a chimney is at its lip. */
export const chimneyTaper = 0.8;

/** A chimney a metre wide either way and a metre tall, stretched to each one's size: a shaft in three lengths, a band at every joint and a heavy collar. */
export const drawChimney = (mesh: MeshBatcher): void => {
    const radiusAt = (y: number): number => 1 - (1 - chimneyTaper) * y;
    const lengths = 5;
    for (let length = 0; length < lengths; length++) {
        const [low, high] = [length / lengths, (length + 1) / lengths];
        // Black with its own soot from half way up.
        const body: MaterialKey = length < 3 ? 'worksBrick' : 'sootyIron';
        mesh.cylinder(body, [0, 0], radiusAt(low), [low, high], {
            topRadius: radiusAt(high),
            segments: 9,
            capped: false,
        });
        if (length) {
            const wide = radiusAt(low) + 0.07;
            mesh.cylinder('rustDeep', [0, 0], wide, [low - 0.004, low + 0.004], { segments: 9 });
        }
    }
    const lip = radiusAt(1);
    mesh.cylinder('sootyIron', [0, 0], lip + 0.08, [0.965, 1.002], { topRadius: lip + 0.22, segments: 9 });
};

/**
 * A storey of plant a metre wide each way and a metre tall, stretched to each one's size: decks standing proud of it at
 * its head and its middle, uprights between them, and on each side something else.
 */
export const drawStorey = (mesh: MeshBatcher): void => {
    const [body, deck] = [0.455, 0.5];
    mesh.box('worksPlate', [-body, 0, -body], [body, 0.96, body], ['bottom', 'top']);
    mesh.box('sootyIron', [-deck, 0.94, -deck], [deck, 1, deck]);
    mesh.box('rustDeep', [-0.485, 0.46, -0.485], [0.485, 0.5, 0.485]);
    for (const x of [-1, 1])
        for (const z of [-1, 1]) {
            const [ax, az] = [x * 0.49, z * 0.49];
            mesh.box('sootyIron', [ax, 0, az], [ax - x * 0.05, 0.94, az - z * 0.05], ['bottom', 'top']);
        }
    // Pipes and flues up every side, thick and thin, so that it is plant and never a house.
    for (const [index, along] of [-0.38, -0.29, -0.22, -0.04, 0.07, 0.25, 0.36].entries()) {
        const thick = 0.026 + ((index * 5) % 7) * 0.0065;
        const material: MaterialKey = index % 3 ? (index % 2 ? 'rustDeep' : 'sootyIron') : 'worksBrick';
        const top = index % 4 === 1 ? 0.46 : 0.94;
        mesh.cylinder(material, [along, body], thick, [0, top], { segments: 6, capped: false });
        mesh.cylinder(material, [-along, -body], thick, [0.94 - top, 0.94], { segments: 6, capped: false });
        if (index % 2) mesh.cylinder(material, [-body, along], thick, [0, 0.94], { segments: 6, capped: false });
    }
    // Vessels and a trunk against the next.
    for (const z of [-0.24, 0.1])
        mesh.cylinder('worksConcrete', [body, z], 0.13, [0.06, 0.42], { topRadius: 0.1, segments: 8 });
    mesh.box('worksConcrete', [body, 0.56, -0.36], [body + 0.035, 0.84, 0.34], ['w']);
    // A duct as thick as a room up the last, and a shed let into the deck over it.
    mesh.box('rustDeep', [-body - 0.04, 0, -0.1], [-body, 0.94, 0.16], ['e', 'top', 'bottom']);
    mesh.box('worksBrick', [-body - 0.035, 0.6, -0.4], [-body, 0.9, -0.16], ['e']);
};

/** A chimney as {@link drawChimney} draws it, from too far off for more than its outline and its bands. */
export const drawChimneyAfar = (mesh: MeshBatcher): void => {
    const segments = 6;
    mesh.cylinder('sootyIron', [0, 0], 1, [0, 1], { topRadius: chimneyTaper, segments, capped: false });
    for (const y of [0.4, 0.7]) {
        const wide = 1 - (1 - chimneyTaper) * y + 0.1;
        mesh.cylinder('rustDeep', [0, 0], wide, [y - 0.012, y + 0.012], { segments, capped: false });
    }
    mesh.cylinder('sootyIron', [0, 0], chimneyTaper + 0.1, [0.955, 1.002], {
        topRadius: chimneyTaper + 0.24,
        segments,
    });
};

/**
 * A bay of a cathedral of chimneys a metre each way: flues up every side, as thick as houses and graded like the pipes of
 * an organ, so that each side has the outline of a pointed arch, under a heavy cornice.
 */
export const drawBayAfar = (mesh: MeshBatcher): void => {
    mesh.box('sootyIron', [-0.44, 0, -0.44], [0.44, 1, 0.44], ['bottom']);
    mesh.box('worksConcrete', [-0.49, 0.965, -0.49], [0.49, 1, 0.49]);
    const graded = [0.7, 0.85, 0.955, 0.85, 0.7];
    for (const [index, top] of graded.entries()) {
        const along = (index - 2) * 0.18;
        const material: MaterialKey = index % 2 ? 'rustDeep' : 'sootyIron';
        for (const out of [-0.44, 0.44])
            for (const at of [
                [along, out],
                [out, along],
            ] satisfies Vec2[])
                mesh.cylinder(material, at, 0.055, [0, top], { segments: 5, capped: false });
    }
};

/** A flying buttress made of pipe, a metre wide, rising a metre over the metre it runs along z, its underside an arch. */
export const drawFlyingPipe = (mesh: MeshBatcher): void =>
    mesh.extrudeSide(
        'rustDeep',
        [
            [0, -0.12],
            [0.13, -0.12],
            [0.26, 0.16],
            [0.6, 0.55],
            [1, 0.78],
            [1, 1],
            [0.5, 0.7],
            [0, 0.12],
        ],
        [-0.5, 0.5],
    );

/** The outline of a pointed light from `low` to `high`, `wide` across, its middle at `middle`. */
const lancet = (middle: number, wide: number, low: number, high: number): Vec2[] => {
    const springs = high - (high - low) * 0.24;
    const half = wide / 2;
    return [
        [middle - half, low],
        [middle + half, low],
        [middle + half, springs],
        [middle + half * 0.62, springs + (high - springs) * 0.6],
        [middle, high],
        [middle - half * 0.62, springs + (high - springs) * 0.6],
        [middle - half, springs],
    ];
};

/** A great window with a furnace behind it, a metre wide along z, a metre tall and facing x: three lights under a rose. */
export const drawFurnaceWindow = (mesh: MeshBatcher): void => {
    mesh.extrudeSide('sootyIron', lancet(0, 1, 0, 1), [0, 0.4]);
    const fire: Vec2 = [0.6, 0.8];
    for (const [middle, high] of [
        [-0.29, 0.56],
        [0, 0.64],
        [0.29, 0.56],
    ])
        mesh.extrudeSide('furnaceMouth', lancet(middle, 0.21, 0.05, high), fire);
    // Six petals round a boss. The window is some three times as tall as it is wide.
    for (let petal = 0; petal < 6; petal++) {
        const corner = (turn: number, away: number): Vec2 => {
            const angle = ((petal + turn) / 6) * Math.PI * 2;
            return [Math.cos(angle) * away, 0.765 + (Math.sin(angle) * away) / 3.4];
        };
        mesh.extrudeSide(
            'furnaceMouth',
            [corner(0.1, 0.09), corner(0.18, 0.25), corner(0.5, 0.29), corner(0.82, 0.25), corner(0.9, 0.09)],
            fire,
        );
    }
};

/** The pipes of a rank, as shares of the tallest, from one end to the other: they sweep down to the middle and up again. */
const rankSweep = [1, 0.86, 0.75, 0.7, 0.75, 0.86, 1] as const;

/**
 * A rank of pipes such as an organ has, a metre wide and deep and a metre tall, facing z: each stands on a pointed foot over
 * a heavy beam, with a mouth over the foot under a pale lip. The mouths sweep up where the pipes sweep down.
 */
const drawRank = (mesh: MeshBatcher, segments: number, isFine: boolean): void => {
    const pitch = 1 / rankSweep.length;
    mesh.box('sootyIron', [-0.5, 0, -0.09], [0.5, 0.045, 0.09]);
    for (const [index, top] of rankSweep.entries()) {
        const x = (index + 0.5) * pitch - 0.5;
        const radius = pitch * 0.43;
        const mouth = 0.3 + (1 - top) * 0.32;
        const material: MaterialKey = index % 3 === 1 ? 'rustDeep' : 'worksPlate';
        mesh.cylinder(material, [x, 0], radius * 0.3, [0.04, mouth], { topRadius: radius, segments, capped: false });
        mesh.cylinder(material, [x, 0], radius, [mouth, top], { segments, capped: false });
        const front = radius * 0.98;
        mesh.box('sootyIron', [x - radius * 0.66, mouth, 0], [x + radius * 0.66, mouth + 0.026, front], ['bottom']);
        mesh.box(
            'worksConcrete',
            [x - radius * 0.7, mouth + 0.026, 0],
            [x + radius * 0.7, mouth + 0.062, front * 1.08],
        );
        if (!isFine) continue;

        mesh.cylinder('sootyIron', [x, 0], radius + 0.004, [top - 0.012, top], { segments });
        mesh.cylinder('worksConcrete', [x, 0], radius + 0.004, [mouth - 0.008, mouth], { segments, capped: false });
    }
    // The rail that holds them, half way up the lowest.
    mesh.box('sootyIron', [-0.5, 0.55, -0.07], [0.5, 0.565, 0.07]);
};

/** A rank as it is seen on the roofs near by. */
export const drawPipeRank = (mesh: MeshBatcher): void => drawRank(mesh, 8, true);

/** A rank as it is seen on the cathedrals, from too far off for its finer parts. */
export const drawPipeRankAfar = (mesh: MeshBatcher): void => drawRank(mesh, 5, false);

/** Where a rank goes, on the `foot` it is given, and how far it is stretched. */
export const placeRank = (matrix: Matrix4, { at, wide, tall, facing }: PipeRank, foot: number): Matrix4 =>
    matrix
        .makeRotationY(facing)
        .scale(rankStretch.set(wide, tall, wide))
        .setPosition(at[0], foot, at[1]);

const rankStretch = new Vector3();

/** What `draw` draws as one geometry for `most` instances, or undefined while the textures its colours come from are baked. */
export const instancedGeometry = (
    library: MaterialLibrary,
    draw: (mesh: MeshBatcher) => void,
    most: number,
): BufferGeometry | undefined => {
    const batcher = new MeshBatcher([0, 0]);
    draw(batcher);
    const batches = batcher.entries();
    if (!library.prepare(batches.map(({ slot }) => slot.material))) return undefined;

    const fill = ambientFactor(true, 0, plantConfig.lamplight, 1, defaultDarkness(true));
    const geometry = mergedGeometry(batches);
    const each = (values: (slot: BatchSlot) => readonly number[]): Float32Array =>
        new Float32Array(
            batches.flatMap(({ slot, positions }) => {
                const own = values(slot);
                return Array.from({ length: positions.length / 3 }, () => own).flat();
            }),
        );
    const albedoOf = ({ material }: BatchSlot): readonly number[] => {
        const { r, g, b } = library.distantColor(material);
        return [r, g, b];
    };
    geometry.setAttribute('a_albedo', new BufferAttribute(each(albedoOf), 3));
    geometry.setAttribute(
        'a_light',
        new BufferAttribute(
            each(({ material }) => [library.albedo(material) ? fill : fill * plantConfig.glows, 1, 1]),
            3,
        ),
    );
    geometry.setAttribute('a_presence', new InstancedBufferAttribute(new Float32Array(most), 1));
    return geometry;
};

const joined = (arrays: readonly Float32Array[]): Float32Array<ArrayBuffer> => {
    const whole = new Float32Array(arrays.reduce((sum, { length }) => sum + length, 0));
    let offset = 0;
    for (const array of arrays) {
        whole.set(array, offset);
        offset += array.length;
    }
    return whole;
};

export const mergedGeometry = (batches: readonly BatchedGeometry[]): BufferGeometry => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(joined(batches.map(({ positions }) => positions)), 3));
    geometry.setAttribute('normal', new BufferAttribute(joined(batches.map(({ normals }) => normals)), 3));
    geometry.setAttribute('uv', new BufferAttribute(joined(batches.map(({ uvs }) => uvs)), 2));
    return geometry;
};

/** Lays the instances of `mesh` out again, as many as `lay` puts down and there is room for. Says whether there are any. */
export const layInstances = (
    mesh: InstancedMesh,
    lay: (put: (matrix: Matrix4, presence: number) => void) => void,
): boolean => {
    const presences = mesh.geometry.getAttribute('a_presence');
    let count = 0;
    lay((matrix, presence) => {
        if (count >= presences.count) return;

        mesh.setMatrixAt(count, matrix);
        presences.setX(count++, presence);
    });
    mesh.count = count;
    if (!count) return false;

    mesh.instanceMatrix.needsUpdate = true;
    presences.needsUpdate = true;
    return true;
};

/**
 * Shows meshes and hides them. One wanted for the first time waits out of sight until `warm` has compiled its shaders off
 * the frame, so that it never freezes the view, unless it is wanted at once.
 */
export class Unveiler {
    private readonly warmed = new Map<Mesh, 'compiling' | 'ready'>();
    private readonly wanted = new Set<Mesh>();

    constructor(private readonly warm: (mesh: Mesh) => Promise<void>) {}

    show(mesh: Mesh, isWanted: boolean, instant: boolean): void {
        if (isWanted) this.wanted.add(mesh);
        else this.wanted.delete(mesh);
        if (instant && isWanted) this.warmed.set(mesh, 'ready');
        mesh.visible = isWanted && this.warmed.get(mesh) === 'ready';
        if (!isWanted || this.warmed.has(mesh)) return;

        this.warmed.set(mesh, 'compiling');
        void this.warm(mesh).then(() => {
            this.warmed.set(mesh, 'ready');
            mesh.visible = this.wanted.has(mesh);
        });
    }
}
