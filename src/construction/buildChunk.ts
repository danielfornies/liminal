import {
    BufferAttribute,
    BufferGeometry,
    Float32BufferAttribute,
    Group,
    InterleavedBuffer,
    InterleavedBufferAttribute,
    type Material,
    Mesh,
    Vector3,
} from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { archetypes } from '../design/archetypes';
import { fenceGreen } from '../design/archetypes/hillEstate';
import { leaveHighWater } from '../design/highWater';
import { mingle } from '../design/minglings';
import { leaveMark } from '../design/moodMarks';
import { showNeglect } from '../design/neglect';
import { addOddities, type OddityOptions } from '../design/oddities';
import { bringBack } from '../design/returning';
import { growInTheSea } from '../design/seaGrowth';
import { layingOrder } from '../design/soils';
import { workWalls } from '../design/wallWorks';
import { lightTheDark } from '../design/wayLights';
import { worldConfig } from '../design/worldConfig';
import type { AnimatedGlow, MaterialLibrary } from '../materials/MaterialLibrary';
import type { MaterialKey } from '../materials/materialCatalog';
import { driveAttributes } from '../materials/nodes/drives';
import { coverAttribute } from '../materials/nodes/laidCover';
import { paintAttribute } from '../materials/PaintTable';
import { type SurfaceSums, surfaceSums } from '../rendering/lightField/surfaces';
import { hangAttribute } from '../rendering/weather/swing';
import { drivenRadius, driveStride } from '../shared/drives';
import { lerp } from '../shared/math';
import { hash } from '../shared/random';
import { rectCorners } from '../shared/rect';
import type { Beam, ChunkContents, ChunkInfo, StandingBeast, SunBeam, WindowBeam } from '../types/chunk';
import type { Door, DoorHandle } from '../types/doors';
import type { Vec2 } from '../types/geometry';
import type { Collider } from '../types/world';
import { type LeafParts, poseLeaf } from '../world/DoorSystem';
import { FootingIndex } from '../world/FootingIndex';
import { BoxedMesh } from './BoxedMesh';
import { ChunkContext } from './ChunkContext';
import { type Casters, castersOf, castsTogether } from './casters';
import { drawLeaf } from './elements/doors';
import { putPaintedLeaf } from './elements/paintedDoors';
import { type DrawnLeaf, type HungLeaves, hangLeaves, partsOf } from './hungLeaves';
import { joinedUp } from './joinedUp';
import { MeshBatcher, type SeenAt } from './MeshBatcher';
import { type DrawnMesh, merged, motionOf } from './merge';
import type { DreamerPose } from './props/dreamer/poses';
import type { DreamerState } from './props/dreamer/slips';
import { drawDreamerStatue } from './props/dreamer/statue';
import { drawVigilChair } from './props/vigilChair';
import { MissingScan } from './sculpt/scans';
import { buildShell } from './shell';
import { type TerrainShape, worldGroundHeight, worldLandWater } from './terrain';
import { type WeldedGeometry, welded } from './weld';

/**
 * A chunk laid out and drawn, short of meshes, as plain data a worker can send: what it tells the simulation
 * (short of `ground`, which `terrain` gives again), its batches, and each leaf of each of its doors drawn in
 * its own frame, in the order of `hungDoors` and their leaves. Doors, beams and batches are in chunk
 * coordinates.
 */
export type DrawnChunk = {
    contents: Omit<ChunkContents, 'ground' | 'landWater'>;
    terrain: TerrainShape;
    hungDoors: readonly Door[];
    beams: Beam[];
    /** What it draws, and the same triangles by material, as views into it. */
    meshes: DrawnMesh[];
    batches: WeldedGeometry[];
    /** What of that throws its shadows together, if anything does. */
    casters?: Casters;
    /** Its faces summed for the light that bounces off them, worked out where it is drawn. */
    surfaces: SurfaceSums;
    leaves: DrawnLeaf[][];
    /** Each beast that may wake, drawn about its feet, in the order of `contents.beasts`. */
    beasts: DrawnLeaf[];
    flickerSeed: number;
    /** Whether the sea reaches it (`ChunkInfo.bySea`), so its surfaces are drawn as the sea leaves them. */
    bySea: boolean;
};

/** What the meshes of one chunk are made with. */
type MeshMaking = Pick<DrawnChunk, 'flickerSeed' | 'bySea'> & { library: MaterialLibrary };

/**
 * Lets go of the page's copy of a geometry nothing ever changes once the graphics card has its own: a phone's browser counts
 * both, and closes the page for too much. What drives its corners is left, as more than one attribute reads it.
 */
export const letGoOnceDrawn = ({ index, attributes }: BufferGeometry): void => {
    for (const attribute of [index, ...Object.values(attributes)])
        if (attribute instanceof BufferAttribute)
            attribute.onUpload(() => {
                attribute.array = attribute.array.slice(0, 0);
            });
};

/** A batch of which only what it is made of is known any more. */
const emptied = ({ slot }: WeldedGeometry): WeldedGeometry => ({
    slot,
    indices: new Uint32Array(0),
    corners: { positions: new Float32Array(0), normals: new Float32Array(0), uvs: new Float32Array(0) },
});

/** A beast that may wake, the collider that is its own, and what takes it out of the picture and puts it back. */
export type BuiltBeast = Omit<StandingBeast, 'collider'> & { collider: Collider; show: (isThere: boolean) => void };

/** A chunk ready for the scene. Flickering lights and flickering panels share `flickerSeed`. */
export type BuiltChunk = ChunkContents & {
    bySea: boolean;
    /** The beasts of `beasts`, as they stand. */
    beastStatues: BuiltBeast[];
    group: Group;
    animatedGlows: AnimatedGlow[];
    /** Materials made for this chunk alone, such as each beam's, disposed of with it. */
    ownedMaterials: Material[];
    flickerSeed: number;
    /** What the ground is made of underfoot, in chunk-local coordinates. */
    footing: FootingIndex;
    /** Every triangle the chunk draws, by material, in chunk-local coordinates, or the materials alone where none are kept. */
    batches: readonly WeldedGeometry[];
    surfaces: SurfaceSums;
    /** The moving parts of each leaf of each door, in the order of `doors` and their leaves. */
    doorLeaves: LeafParts[][];
    /** What stands inside its refuges, shown only from near enough to be seen. */
    indoors: Mesh[];
    /** What is drawn only while the chunk is within so many metres of the eye. */
    nearby: { mesh: Mesh; seen: SeenAt }[];
    /** What throws a shadow only while the chunk is near the eye: the leaves of the gardens. */
    nearCasters: Mesh[];
};

/** The box a beam fills, slanted: its top rect and its bottom rect slid along the sun. */
const sunBeamGeometry = ({ rect, top, bottom, shear }: SunBeam): BufferGeometry => {
    const fall = top - bottom;
    const corners: Vec2[] = rectCorners(rect);
    const positions = [
        ...corners.flatMap(([x, z]) => [x + shear[0] * fall, bottom, z + shear[1] * fall]),
        ...corners.flatMap(([x, z]) => [x, top, z]),
    ];
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    const faces = [
        [0, 1, 2, 3],
        [4, 7, 6, 5],
        [0, 4, 5, 1],
        [1, 5, 6, 2],
        [2, 6, 7, 3],
        [3, 7, 4, 0],
    ];
    geometry.setIndex(faces.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]));
    geometry.computeBoundingSphere();
    return geometry;
};

/** The part of the outline `points` above the level `bottom`, cut off flat there. */
const aboveLevel = (points: readonly Vec2[], bottom: number): Vec2[] =>
    points.flatMap((point, index) => {
        const next = points[(index + 1) % points.length];
        const kept = point[1] >= bottom ? [point] : [];
        if (point[1] >= bottom === next[1] >= bottom) return kept;

        const t = (bottom - point[1]) / (next[1] - point[1]);
        return [...kept, [lerp(point[0], next[0], t), bottom] satisfies Vec2];
    });

/** The slanting block a window's light fills, from in front of its wall down to the floor. */
const windowBeamGeometry = ({ window, bottom, reach: [near, far] }: WindowBeam): BufferGeometry => {
    const { base, facing, slant, width, height } = window;
    const heightAt = (out: number, up: number): Vec2 => [out, base[1] + up - out * slant.down];
    const section = aboveLevel(
        [heightAt(near, 0), heightAt(near, height), heightAt(far, height), heightAt(far, 0)],
        bottom,
    );
    const count = section.length;
    const positions = [-width / 2, width / 2].flatMap((side) =>
        section.flatMap(([out, y]) => {
            const along = side + out * slant.along;
            return [base[0] + facing[1] * along + facing[0] * out, y, base[2] - facing[0] * along + facing[1] * out];
        }),
    );
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    const caps = Array.from({ length: Math.max(0, count - 2) }, (_, index) => [
        [0, index + 1, index + 2],
        [count, count + index + 2, count + index + 1],
    ]);
    const flanks = section.map((_, index) => {
        const next = (index + 1) % count;
        return [index, next, count + next, index, count + next, count + index];
    });
    geometry.setIndex([...caps.flat(2), ...flanks.flat()]);
    geometry.computeBoundingSphere();
    return geometry;
};

const beamGeometry = (beam: Beam): BufferGeometry =>
    beam.kind === 'sun' ? sunBeamGeometry(beam) : windowBeamGeometry(beam);

/** The beam lifted to its chunk's elevation. */
const liftBeam = (beam: Beam, elevation: number): Beam => {
    if (beam.kind === 'sun') return { ...beam, top: beam.top + elevation, bottom: beam.bottom + elevation };

    const [x, y, z] = beam.window.base;
    return {
        ...beam,
        bottom: beam.bottom + elevation,
        window: { ...beam.window, base: [x, y + elevation, z] },
    };
};

/** The beams' meshes, in chunk coordinates; their materials see them in the world, at the chunk's elevation. */
const addBeams = (group: Group, beams: Beam[], library: MaterialLibrary, origin: Vec2, elevation: number): Material[] =>
    beams.map((beam) => {
        const material = library.createBeam(liftBeam(beam, elevation), origin);
        const mesh = new Mesh(beamGeometry(beam), material);
        mesh.layers.set(airLayer);
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
        return material;
    });

/** Mesh layer of reflective surfaces: the main camera sees them, the reflection camera does not. */
export const reflectiveLayer = 1;

/**
 * Mesh layer of glowing air, such as beams and lamp cones: the main camera sees it, but ambient occlusion
 * must not take it for solid surfaces.
 */
export const airLayer = 2;

/**
 * Mesh layer of what hangs in the air around the player, such as rain and steam: only the main camera
 * draws it, so neither ambient occlusion nor the floor's mirror spends time on it.
 */
export const weatherLayer = 3;

/**
 * Mesh layer of the stand-ins past the built chunks: only the main camera draws them, since the floor's
 * mirror reaches no farther than the next room or two (`rendering/PlanarReflection.ts`).
 */
export const standInLayer = 4;

/**
 * Mesh layer of looking-glasses: the main camera and the floor's mirror draw them, but not the capture of the
 * room they show (`rendering/MirrorProbe.ts`), which they read from.
 */
export const mirrorLayer = 5;

/** Mesh layer of who stands in a looking-glass and nowhere else: only the capture of the room it shows draws it. */
export const inGlassLayer = 6;

/** Mesh layer of what only the sun's shadows draw: a chunk's shape, in one piece (`casters.ts`). */
export const casterLayer = 7;

/** Never seen: the sun's shadows are drawn with a material of their own. */
const casterMaterial = new MeshBasicNodeMaterial();

/** The one mesh that throws the shadows of a chunk's walls, floors and furniture, drawn into the sun's shadows alone. */
const casterMesh = ({ indices, positions }: Casters): Mesh => {
    const geometry = new BufferGeometry();
    geometry.setIndex(new BufferAttribute(indices, 1));
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    const mesh = new BoxedMesh(geometry, casterMaterial);
    mesh.layers.set(casterLayer);
    mesh.castShadow = true;
    mesh.matrixAutoUpdate = false;
    return mesh;
};

/** Metres a hanging lamp may swing from where it hangs at rest: more than any wind takes it. */
const hangingReach = 2;

/** The material that draws `mesh`, and where it is a paint, the row of each corner in the table. */
const materialFor = ({ paint, parts, corners }: DrawnMesh, { library, flickerSeed, bySea }: MeshMaking) => {
    const motion = motionOf(corners);
    if (!paint) {
        const { material, animated } = library.instantiate(parts[0].slot, flickerSeed, motion, bySea);
        return { material, animated: animated ? [animated] : [] };
    }
    const rows = new Float32Array(corners.positions.length / 3);
    const animated = parts.flatMap(({ slot, from, to }) => {
        const painted = library.paintFor(slot, flickerSeed);
        rows.fill(painted.row, from, to);
        return painted.animated ? [painted.animated] : [];
    });
    return { material: library.paintMaterial(paint, motion, bySea), animated, rows };
};

/** Gives a geometry what drives its corners, and room for wherever its machines take them. */
const addDrives = (geometry: BufferGeometry, positions: Float32Array, drives: Float32Array): void => {
    const interleaved = new InterleavedBuffer(drives, driveStride);
    geometry.setAttribute(driveAttributes.pivot, new InterleavedBufferAttribute(interleaved, 4, 0));
    geometry.setAttribute(driveAttributes.along, new InterleavedBufferAttribute(interleaved, 4, 4));
    const sphere = geometry.boundingSphere;
    if (sphere) sphere.radius = drivenRadius(positions, drives, sphere.center.toArray());
};

/** Turns drawn triangles into a mesh, with the material and the layer its role asks for. */
export const meshFrom = (drawn: DrawnMesh, making: MeshMaking): { mesh: Mesh; animated: AnimatedGlow[] } => {
    const { positions, normals, uvs, hangs, drives, covers } = drawn.corners;
    const geometry = new BufferGeometry();
    geometry.setIndex(new BufferAttribute(drawn.indices, 1));
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
    if (hangs) geometry.setAttribute(hangAttribute, new BufferAttribute(hangs, 4));
    geometry.computeBoundingSphere();
    // A swinging lamp reaches past where it hangs at rest.
    if (hangs && geometry.boundingSphere) geometry.boundingSphere.radius += hangingReach;
    if (drives) addDrives(geometry, positions, drives);
    if (covers) geometry.setAttribute(coverAttribute, new BufferAttribute(covers, 1));
    const { material, animated, rows } = materialFor(drawn, making);
    if (rows) geometry.setAttribute(paintAttribute, new BufferAttribute(rows, 1));
    const { slot } = drawn.parts[0];
    const role = making.library.roleOf(slot.material);
    // What its shader moves may leave the box it is at rest in.
    if (!('positionNode' in material && material.positionNode)) geometry.computeBoundingBox();
    const mesh = new BoxedMesh(geometry, material);
    mesh.castShadow = role.castShadow === true && !slot.laid && slot.seen?.kind !== 'within';
    mesh.receiveShadow = true;
    if (role.reflective) mesh.layers.set(reflectiveLayer);
    if (role.air) mesh.layers.set(airLayer);
    if (role.mirror) mesh.layers.set(mirrorLayer);
    if (role.overWater) mesh.renderOrder = 1;
    mesh.matrixAutoUpdate = false;
    return { mesh, animated };
};

/** How many grounds may lie under what a mesh draws. Those of a chunk are drawn the uppermost first, so no light is worked out for what they hide. */
const laidOver = ({ parts: [{ slot }] }: DrawnMesh): number => (slot.laid ? layingOrder(slot.material) + 2 : 0);

/**
 * Turns drawn triangles into meshes on `group`, and says which of them stand indoors and which show only from near by.
 * Where the chunk `castsAsOne`, those that throw their shadows together leave it to that one shape.
 */
const addMeshes = (
    group: Group,
    meshes: DrawnMesh[],
    making: MeshMaking,
    castsAsOne: boolean,
): { animated: AnimatedGlow[] } & Pick<BuiltChunk, 'indoors' | 'nearby' | 'nearCasters'> => {
    const built = meshes
        .filter(({ parts: [{ slot }] }) => slot.seen?.metres !== Number.POSITIVE_INFINITY)
        .sort((a, b) => laidOver(b) - laidOver(a))
        .map((drawn) => ({ drawn, ...meshFrom(drawn, making) }));
    for (const { drawn, mesh } of built) {
        if (castsAsOne && castsTogether(drawn)) mesh.castShadow = false;
        group.add(mesh);
    }
    return {
        animated: built.flatMap(({ animated }) => animated),
        indoors: built.filter(({ drawn }) => drawn.parts[0].slot.indoors).map(({ mesh }) => mesh),
        nearby: built.flatMap(({ drawn, mesh }) => {
            const { seen } = drawn.parts[0].slot;
            return seen ? [{ mesh, seen }] : [];
        }),
        nearCasters: built
            .filter(({ drawn }) => making.library.roleOf(drawn.parts[0].slot.material).castShadow === 'near')
            .map(({ mesh }) => mesh),
    };
};

/** Hangs the leaves of the chunk's doors, given in chunk coordinates, each standing as it does until it is moved. */
const addDoorLeaves = (
    group: Group,
    doors: readonly Door[],
    drawnLeaves: DrawnLeaf[][],
    making: MeshMaking,
): { leaves: LeafParts[][] } & Pick<HungLeaves, 'animated' | 'nearby'> => {
    const hung = doors.map((door, doorIndex) =>
        door.leaves.map((leaf, leafIndex) => {
            const drawn = drawnLeaves[doorIndex][leafIndex];
            const parts = partsOf(drawn, new Vector3(leaf.hinge[0], door.bottom, leaf.hinge[1]));
            poseLeaf(parts, door, leaf, door.initial);
            group.add(parts.turn);
            return { drawn, parts };
        }),
    );
    const { meshes, animated, nearby } = hangLeaves(hung.flat(), making.library, (drawn) => meshFrom(drawn, making));
    for (const mesh of meshes) group.add(mesh);
    return { leaves: hung.map((leaves) => leaves.map(({ parts }) => parts)), animated, nearby };
};

/** Stands the chunk's beasts, all in as few draws as its doors are, each of which can be taken out of them. */
const addBeasts = (
    group: Group,
    { contents: { beasts, colliders }, beasts: drawnBeasts }: DrawnChunk,
    making: MeshMaking,
): { statues: BuiltBeast[]; animated: AnimatedGlow[] } => {
    const stood = drawnBeasts.map((drawn, index) => ({
        drawn,
        parts: partsOf(drawn, new Vector3(...beasts[index].feet).sub(group.position)),
    }));
    const { meshes, animated } = hangLeaves(stood, making.library, (drawn) => meshFrom(drawn, making));
    for (const mesh of meshes) group.add(mesh);
    return {
        animated,
        statues: beasts.map((beast, index) => ({
            ...beast,
            collider: colliders[beast.collider],
            show: (isThere) => {
                const { parts } = stood[index];
                parts.turn.scale.setScalar(isThere ? 1 : 0);
                parts.follow?.();
            },
        })),
    };
};

/** Says that part of a room could not be laid, which goes without it. A missing scan is no fault: the whole is drawn again with it. */
const noteFailure = (part: string, { coordinates: { x, z } }: ChunkInfo, error: unknown): void => {
    if (error instanceof MissingScan) throw error;

    console.error(`${part} failed at ${x},${z}`, error);
};

/** Lays a chunk out once, its stairs having been laid `climbsFailed` times already (see {@link joinedUp}). */
const layOut = (info: ChunkInfo, detail: number, oddities: OddityOptions, climbsFailed: number): ChunkContext => {
    const context = new ChunkContext(info, detail, climbsFailed);
    try {
        archetypes[info.record.archetype].build(context);
        fenceGreen(context);
    } catch (error) {
        noteFailure(`Archetype ${info.record.archetype}`, info, error);
    }
    if (context.turnRefused) {
        const { turned, wayIn, ...record } = info.record;
        return layOut({ ...info, record }, detail, oddities, climbsFailed);
    }
    // Nothing the dream brings in besides stands in a turned hall, or between a room and its view of the sea.
    const keepsToItself = info.record.turned !== undefined || archetypes[info.record.archetype].seafront === true;
    if (!keepsToItself) {
        try {
            bringBack(context);
        } catch (error) {
            noteFailure('Returning', info, error);
        }
        try {
            if (!addOddities(context, oddities).length) leaveMark(context);
        } catch (error) {
            noteFailure('Oddities', info, error);
        }
    }
    try {
        leaveHighWater(context);
    } catch (error) {
        noteFailure('High water', info, error);
    }
    try {
        growInTheSea(context);
    } catch (error) {
        noteFailure('Sea growth', info, error);
    }
    try {
        workWalls(context);
    } catch (error) {
        noteFailure('Wall works', info, error);
    }
    try {
        showNeglect(context);
    } catch (error) {
        noteFailure('Neglect', info, error);
    }
    if (!keepsToItself) {
        try {
            mingle(context);
        } catch (error) {
            noteFailure('Mingling', info, error);
        }
    }
    buildShell(context);
    try {
        lightTheDark(context);
    } catch (error) {
        noteFailure('Lighting the dark', info, error);
    }
    return context;
};

/**
 * Lays out everything in a chunk, short of meshes: runs its archetype, lets in whatever oddity it holds and
 * wraps it in its shell, its doorways all joined on foot (see {@link joinedUp}). What it lays out comes from
 * `info` alone, so a chunk is the same each time it is built.
 */
export const assembleChunk = (info: ChunkInfo, detail = 1, oddities: OddityOptions = {}): ChunkContext =>
    joinedUp(info, (climbsFailed) => layOut(info, detail, oddities, climbsFailed));

/** Lays out the chunk (see {@link assembleChunk}) and draws it, ready for {@link buildChunk}. */
export const drawChunk = (info: ChunkInfo, detail = 1, oddities: OddityOptions = {}): DrawnChunk => {
    const context = assembleChunk(info, detail, oddities);
    const leaves = context.hungDoors.map((door) =>
        door.leaves.map((leaf): DrawnLeaf => {
            const meshesOf = (mesh: MeshBatcher) => merged(mesh.entries().map(welded)).meshes;
            const mesh = new MeshBatcher([0, 0], detail);
            const moving = new Map<string, { handle: DoorHandle; mesh: MeshBatcher }>();
            const partFor = (handle: DoorHandle) => {
                const key = JSON.stringify(handle);
                const part = moving.get(key) ?? { handle, mesh: new MeshBatcher([0, 0], detail) };
                moving.set(key, part);
                return part.mesh;
            };
            const painted = context.paintedLeaves.get(door);
            if (painted) putPaintedLeaf(mesh, painted, partFor);
            else drawLeaf(mesh, door, leaf, partFor);
            const handles = [...moving.values()].map((part) => ({ handle: part.handle, meshes: meshesOf(part.mesh) }));
            return { meshes: meshesOf(mesh), handles };
        }),
    );
    const { ground, ...contents } = context.contents();
    const loose = context.mesh.entries();
    const { meshes, batches } = merged(loose.map(welded));
    const casters = castersOf(meshes);
    return {
        contents,
        terrain: context.terrain,
        hungDoors: context.standingDoors,
        beams: context.beams,
        meshes,
        batches,
        ...(casters ? { casters } : {}),
        // What stands in far off for something finer would throw its light back twice.
        surfaces: surfaceSums(loose.filter(({ slot }) => slot.seen?.kind !== 'beyond')),
        leaves,
        beasts: context.beasts.map(({ drawn: { parts, aboutFeet } }): DrawnLeaf => {
            const mesh = new MeshBatcher([0, 0], detail);
            mesh.put(parts, aboutFeet);
            return { meshes: merged(mesh.entries().map(welded)).meshes, handles: [] };
        }),
        flickerSeed: hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'flicker'),
        bySea: info.bySea === true,
    };
};

/**
 * The statue of the dreamer by itself in `pose` and `state`, to stand outside any chunk. It takes far longer
 * than a frame, so it is made in a worker.
 */
export const drawStatue = (pose: DreamerPose, detail: number, state?: DreamerState): DrawnMesh => {
    const mesh = new MeshBatcher([0, 0], Math.min(1, detail));
    drawDreamerStatue(mesh, pose, state);
    return merged(mesh.entries().map(welded)).meshes[0];
};

/** One of the chairs that come to stand round a bed, by itself, to stand outside any chunk. */
export const drawVigil = (): DrawnMesh => {
    const mesh = new MeshBatcher([0, 0], 1);
    mesh.withFrame({ position: [0, 0], turns: 0 }, () => drawVigilChair(mesh));
    return merged(mesh.entries().map(welded)).meshes[0];
};

/** The arrays of `meshes`, and of `others`, to hand to another thread rather than copy. */
export const buffersOf = (meshes: readonly DrawnMesh[], ...others: ArrayBufferView[]): ArrayBuffer[] => [
    ...new Set(
        meshes
            .flatMap(({ indices, corners: { positions, normals, uvs, hangs, drives, covers } }) => [
                indices.buffer,
                positions.buffer,
                normals.buffer,
                uvs.buffer,
                ...(hangs ? [hangs.buffer] : []),
                ...(drives ? [drives.buffer] : []),
                ...(covers ? [covers.buffer] : []),
            ])
            .concat(others.map(({ buffer }) => buffer))
            .flatMap((buffer) => (buffer instanceof ArrayBuffer ? [buffer] : [])),
    ),
];

/** Every draw a drawn chunk's doors and beasts are made of. */
const leafMeshesOf = ({ leaves, beasts }: DrawnChunk): DrawnMesh[] =>
    [...leaves.flat(), ...beasts].flatMap(({ meshes, handles }) => [
        ...meshes,
        ...handles.flatMap((part) => part.meshes),
    ]);

/** The arrays of a drawn chunk's geometry. */
export const transferablesOf = (drawn: DrawnChunk): ArrayBuffer[] =>
    buffersOf(
        [...drawn.meshes, ...leafMeshesOf(drawn)],
        drawn.surfaces.records,
        ...(drawn.casters ? [drawn.casters.indices, drawn.casters.positions] : []),
    );

/** Every material a drawn chunk shows. */
export const materialsOf = (drawn: DrawnChunk): Set<MaterialKey> =>
    new Set([
        ...[...drawn.meshes, ...leafMeshesOf(drawn)].flatMap(({ parts }) => parts.map(({ slot }) => slot.material)),
        ...drawn.beams.map((beam) => beam.material),
    ]);

/**
 * Turns a drawn chunk's batches into meshes. Unless it `keepsTriangles`, for what looks at them on the page, only the graphics
 * card has them from then on.
 */
export const buildChunk = (drawn: DrawnChunk, library: MaterialLibrary, keepsTriangles = true): BuiltChunk => {
    const { contents, terrain, batches, surfaces, flickerSeed, bySea } = drawn;
    const making = { library, flickerSeed, bySea };
    const group = new Group();
    group.position.set(terrain.origin[0], contents.elevation, terrain.origin[1]);
    const built = addMeshes(group, drawn.meshes, making, !!drawn.casters);
    const { animated: animatedGlows, indoors, nearby, nearCasters } = built;
    if (drawn.casters) group.add(casterMesh(drawn.casters));
    if (!keepsTriangles) for (const child of group.children) if (child instanceof Mesh) letGoOnceDrawn(child.geometry);
    const doors = addDoorLeaves(group, drawn.hungDoors, drawn.leaves, making);
    const { statues: beastStatues, animated: beastGlows } = addBeasts(group, drawn, making);
    animatedGlows.push(...doors.animated, ...beastGlows);
    const ownedMaterials = addBeams(group, drawn.beams, library, terrain.origin, contents.elevation);
    group.updateMatrixWorld(true);
    const footing = new FootingIndex(batches, worldConfig.chunkSize);
    return {
        bySea,
        group,
        animatedGlows,
        ownedMaterials,
        flickerSeed,
        footing,
        batches: keepsTriangles ? batches : batches.map(emptied),
        surfaces,
        doorLeaves: doors.leaves,
        indoors,
        nearby: [...nearby, ...doors.nearby],
        nearCasters,
        beastStatues,
        ...contents,
        ground: (position) => worldGroundHeight(terrain, position),
        landWater: (position) => worldLandWater(terrain, position),
    };
};

export const disposeChunk = (chunk: BuiltChunk): void => {
    // The renderer keeps what it drew each object with, GPU buffers and all, until the object, or its material,
    // says it is disposed. Most materials are shared and outlive every chunk, so each object says so itself.
    chunk.group.traverse((object) => {
        if (object instanceof Mesh) object.geometry.dispose();
        object.dispatchEvent({ type: 'dispose' });
    });
    for (const { dispose } of chunk.animatedGlows) dispose();
    for (const material of chunk.ownedMaterials) material.dispose();
};
