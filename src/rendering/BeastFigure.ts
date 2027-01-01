import {
    BufferGeometry,
    DoubleSide,
    Euler,
    Float32BufferAttribute,
    Group,
    Matrix4,
    Mesh,
    type Object3D,
    Quaternion,
    type Scene,
    Vector3,
} from 'three';
import { meshFrom } from '../construction/buildChunk';
import type { BeastDraw, BeastEye, BeastPiece } from '../construction/props/beastPieces';
import { huntingGoatEyes } from '../construction/props/cubistGoat';
import { goatEyeLong, goatEyeParts, goatEyeTriangles } from '../construction/props/goatEyes';
import { beastMaterials } from '../construction/props/huntingBeast';
import { huntingWolves } from '../construction/props/huntingWolf';
import { fromPiece, leaning, type PieceStance } from '../construction/props/jointed';
import { wolfBuilds } from '../construction/props/wolfBuilds';
import { wolfEyeParts, wolfEyeTriangles } from '../construction/props/wolfEyes';
import { beastOf, beasts, huntConfig } from '../design/huntingBeasts';
import { breedOf } from '../design/wolfBreeds';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { HazedMaterial } from '../materials/surfaceMaterial';
import { clamp, lerp } from '../shared/math';
import type { Beast, BeastCut, WolfBreed } from '../types/chunk';
import type { Vec3 } from '../types/geometry';
import type { BeastPose } from './beastPose';
import { goatStanceIn } from './goatGait';
import { machineStanceIn } from './machineGait';
import { wolfStance } from './wolfGait';
import type { Paw } from './wolfTread';

/**
 * Where the beast stands: its feet, how far it is turned from +z, how far it tips with the ground, nose down, how far
 * it has gone over on its side, from 0 to 1, and how many times life size it is. A wolf on its feet stands on its `paws`,
 * wherever in the world each of them is.
 */
export type BeastStanding = {
    feet: Vec3;
    turn: number;
    tilt: number;
    roll?: number;
    size?: number;
    paws?: readonly Paw[];
};

/** How a beast on its side lies: how high its middle is, and how far its feet are from it, in metres. */
const fallen = { up: 0.22, aside: 0.42 } as const;

/** How far it walks, in metres, before the sun's shadows are drawn again. */
const shadowEvery = 0.14;
/** The share of a leap after which they are, whatever it has walked. */
const shadowEveryLeap = 0.2;

/** How the pieces of a wolf of `breed` stand, its jaw told from the ground as the rest of it is. */
const wolfStanceIn = (breed: WolfBreed, pose: BeastPose, paws?: readonly Paw[]): Map<BeastPiece, PieceStance> => {
    const stance = new Map<BeastPiece, PieceStance>();
    for (const [piece, { at, pitch, yaw = 0, roll = 0, splay = 0 }] of wolfStance(pose, breed, paws)) {
        const turn = new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ'));
        stance.set(piece, { at, turn: splay ? turn.premultiply(leaning(0, splay)) : turn });
    }
    const [head, jaw] = [stance.get('head'), stance.get('jaw')];
    if (head && jaw) stance.set('jaw', { at: fromPiece(head, jaw.at), turn: head.turn.clone().multiply(jaw.turn) });
    return stance;
};

/** `paws` as told from a wolf that stands as `beast` does, its nose down by `tilt`. */
export const pawsFrom = (beast: Group, tilt: number, paws: readonly Paw[]): Paw[] => {
    const inverse = beast.matrixWorld.clone().invert();
    const point = new Vector3();
    return paws.map(({ at: [x, y, z], ground, slope, fold }) => {
        const level = point.set(x, ground, z).applyMatrix4(inverse).y;
        const sole = point.set(x, y, z).applyMatrix4(inverse);
        return { at: [sole.x, sole.y, sole.z], ground: level, slope: slope - tilt, fold };
    });
};

/** How the pieces of a beast cut so stand in `pose`, a wolf over its `paws`. */
const stanceIn = (cut: BeastCut, pose: BeastPose, paws?: readonly Paw[]): Map<BeastPiece, PieceStance> => {
    if ('breed' in cut) return wolfStanceIn(cut.breed, pose, paws);

    return beastOf(cut.stone) === 'goat' ? goatStanceIn(pose) : machineStanceIn(pose);
};

/** One part of an eye by its name, and what it burns in. */
type EyePart = { name: string; triangles: readonly (readonly Vec3[])[]; color: number; glow: number };

/**
 * The eyes of a beast that has more in them than a glow: where they are, how `long` half of one is, and its parts. One
 * that is `level` keeps so with the ground however the head is tipped, as a goat's pupils do.
 */
type EyeSet = {
    eyes: readonly BeastEye[];
    long: number;
    least: number;
    most: number;
    level: boolean;
    parts: readonly EyePart[];
};

const partsOf = <Part extends string>(
    parts: readonly Part[],
    triangles: Record<Part, EyePart['triangles']>,
    burns: Record<Part, { color: number; glow: number }>,
): EyePart[] => parts.map((part) => ({ name: part, triangles: triangles[part], ...burns[part] }));

/** The eyes of a beast cut so, if they are not cut with its head. */
const eyeSetOf = (cut: BeastCut): EyeSet | undefined => {
    const { wolf, goat } = huntConfig.eyes;
    if ('breed' in cut) {
        const { eye } = wolfBuilds[cut.breed];
        return {
            ...wolf,
            eyes: huntingWolves[cut.breed].eyes,
            long: eye.long,
            level: false,
            parts: partsOf(wolfEyeParts, wolfEyeTriangles(eye), wolf.parts),
        };
    }
    if (beastOf(cut.stone) !== 'goat') return undefined;

    return {
        ...goat,
        eyes: huntingGoatEyes,
        long: goatEyeLong,
        level: true,
        parts: partsOf(goatEyeParts, goatEyeTriangles(), goat.parts),
    };
};

/** An eye as it is drawn, the way it looks from the head that carries it, and how far to one side of the middle of that it is. */
type DrawnEye = { group: Group; facing: Vector3; aside: number };

/** One beast, as it is `cut`: what its pieces hang from, and how far it is from ready to stand. */
type CarvedBeast = {
    kind: Beast;
    cut: BeastCut;
    beast: Group;
    pieces: Map<BeastPiece, Group>;
    eyes: readonly DrawnEye[];
    eyeSet?: EyeSet;
    /** What each part of its eyes burns in, as `eyeSet` lists them. */
    eyeGlows: readonly HazedMaterial[];
    state: 'carving' | 'carved' | 'compiling' | 'ready';
};

/**
 * The beast that hunts as it is drawn: carved in a worker from the stone of the statue it was, a mesh for each piece
 * of it, and posed as it walks (`wolfGait.ts`, `goatGait.ts`, `machineGait.ts`). Its shaders are compiled before it first stands.
 */
export class BeastFigure {
    /** Counts every coming, going and stretch walked, so the sun's shadows can be drawn again. */
    version = 0;
    /** Those carved so far, by how they are cut (`keyOf`). */
    private readonly beasts = new Map<string, CarvedBeast>();
    private shown?: CarvedBeast;
    /** What burns in one whose eyes are cut with its head. */
    private readonly glow: HazedMaterial;
    private walkedShown = 0;
    private leapShown = 0;

    constructor(
        private readonly scene: Scene,
        private readonly library: MaterialLibrary,
        private readonly shared: SharedUniforms,
        private readonly carve: (cut: BeastCut) => Promise<BeastDraw[]>,
        private readonly warm: (mesh: Object3D) => Promise<void>,
    ) {
        this.glow = new HazedMaterial(shared, { color: huntConfig.eyes.color });
    }

    /** Gets one cut so ready to stand, a little more each time it is asked, and says whether it is. */
    prepare(cut: BeastCut): boolean {
        const carved = this.beasts.get(keyOf(cut)) ?? this.begin(cut);
        // Its shaders are other ones once its stone has its textures.
        if (carved.state === 'carved' && this.library.prepare(beastMaterials(cut.stone))) {
            carved.state = 'compiling';
            void this.warm(carved.beast).then(() => {
                carved.state = 'ready';
            });
        }
        return carved.state === 'ready';
    }

    show(cut: BeastCut): void {
        this.hide();
        this.shown = this.beasts.get(keyOf(cut));
        if (!this.shown) return;

        this.scene.add(this.shown.beast);
        this.version++;
    }

    hide(): void {
        if (!this.shown) return;

        this.scene.remove(this.shown.beast);
        this.shown = undefined;
        this.version++;
    }

    /**
     * Stands it where and as it is now, for someone looking from `eye`: its eyes `burning`, 1 as they do while it hunts, their
     * `lids` open from 0 to 1, and `looming` as far, each part of them in its own of `colors` where one is given.
     */
    pose(
        { feet, turn, tilt, roll = 0, size = 1, paws }: BeastStanding,
        pose: BeastPose,
        {
            burning,
            isSeen,
            eye,
            lids = 1,
            looming = 0,
            colors = {},
        }: {
            burning: number;
            isSeen: boolean;
            eye: Vector3;
            lids?: number;
            looming?: number;
            colors?: Readonly<Record<string, number>>;
        },
    ): void {
        if (!this.shown) return;

        const { kind, cut, beast, pieces } = this.shown;
        const aside = roll * fallen.aside * size;
        beast.position.set(
            feet[0] + Math.cos(turn) * aside,
            feet[1] + roll * fallen.up * size,
            feet[2] - Math.sin(turn) * aside,
        );
        beast.scale.setScalar(size);
        beast.rotation.set(tilt, turn, (roll * Math.PI) / 2);
        if (paws) beast.updateMatrixWorld(true);
        for (const [piece, { at, turn: turned }] of stanceIn(cut, pose, paws && pawsFrom(beast, tilt, paws))) {
            const group = pieces.get(piece);
            group?.position.set(...at);
            group?.quaternion.copy(turned);
        }
        const stake = pieces.get('stake');
        if (stake) stake.visible = roll > 0;
        beast.updateMatrixWorld(true);
        const glow = beasts[kind].glow * burning;
        this.glow.color.setHex(huntConfig.eyes.color).multiplyScalar(glow);
        this.openEyes(this.shown, { glow, eye, lids, looming, colors, size });
        const isStill =
            Math.abs(pose.walked - this.walkedShown) < shadowEvery &&
            Math.abs(pose.leap - this.leapShown) < shadowEveryLeap;
        if (!isSeen || isStill) return;

        this.walkedShown = pose.walked;
        this.leapShown = pose.leap;
        this.version++;
    }

    /** Calls `draw` with the beast out of the picture, for a picture that is kept. */
    without(draw: () => void): void {
        const { shown } = this;
        if (shown) shown.beast.visible = false;
        draw();
        if (shown) shown.beast.visible = true;
    }

    /** Lights the eyes of `carved`, their `lids` so far open and `looming` so far, for someone looking from `eye`, and levels those that keep level. */
    private openEyes(
        { eyeSet: set, beast, eyes, eyeGlows }: CarvedBeast,
        {
            glow,
            eye,
            lids,
            looming,
            colors,
            size: larger,
        }: {
            glow: number;
            eye: Vector3;
            lids: number;
            looming: number;
            colors: Readonly<Record<string, number>>;
            size: number;
        },
    ): void {
        if (!set) return;

        for (const [index, part] of set.parts.entries())
            eyeGlows[index].color.setHex(colors[part.name] ?? part.color).multiplyScalar(part.glow * glow);
        const looms = lerp(1, huntConfig.eyes.looming, looming);
        const size = clamp(
            (eye.distanceTo(beast.position) * set.least * looms) / (set.long * larger),
            1,
            set.most * looms,
        );
        for (const { group, facing, aside } of eyes) {
            group.position.x = aside * Math.max(1, size / set.most);
            group.visible = glow > 0 && lids > 0.02;
            group.scale.set(Math.sign(group.position.x) * size, size * lids, size);
            if (set.level && group.parent) {
                const head = group.parent.getWorldQuaternion(new Quaternion());
                const looking = turnedTo(facing.clone().applyQuaternion(head));
                group.quaternion.copy(head.invert().multiply(looking));
            }
            group.updateMatrixWorld(true);
        }
    }

    /** The eyes of a beast cut so, and what each part of them burns in. */
    private eyesOf(cut: BeastCut): Pick<CarvedBeast, 'eyes' | 'eyeSet' | 'eyeGlows'> {
        const eyeSet = eyeSetOf(cut);
        const { eyes = [], parts = [] } = eyeSet ?? {};
        const drawn = parts.map(({ triangles, color }) => ({
            shape: shapeOf(triangles),
            glow: new HazedMaterial(this.shared, { color, side: DoubleSide }, { shinesInTheDark: true }),
        }));
        return {
            eyeSet,
            eyes: eyes.map(({ at, facing }) => {
                const group = new Group();
                group.position.set(...at);
                const ahead = new Vector3(...facing);
                group.quaternion.copy(turnedTo(ahead));
                for (const { shape, glow } of drawn) group.add(new Mesh(shape, glow));
                return { group, facing: ahead, aside: at[0] };
            }),
            eyeGlows: drawn.map(({ glow }) => glow),
        };
    }

    private begin(cut: BeastCut): CarvedBeast {
        const beast = new Group();
        beast.rotation.order = 'YXZ';
        const kind = beastOf(cut.stone);
        const carved: CarvedBeast = { kind, cut, beast, pieces: new Map(), ...this.eyesOf(cut), state: 'carving' };
        for (const { group } of carved.eyes) pieceOf(carved, 'head').add(group);
        this.beasts.set(keyOf(cut), carved);
        void this.carve(cut).then(
            (draws) => {
                for (const { piece, mesh, burns } of draws) {
                    const drawn = meshFrom(mesh, { library: this.library, flickerSeed: 0, bySea: true }).mesh;
                    if (burns) drawn.material = this.glow;
                    pieceOf(carved, piece).add(drawn);
                }
                carved.state = 'carved';
            },
            (error: Error) => console.error('The beast could not be carved', error),
        );
        return carved;
    }
}

/** What tells a beast cut so from every other. */
const keyOf = (cut: BeastCut): string => `${cut.stone}:${breedOf(cut) ?? ''}`;

/** Turned to look along `ahead`, x level with the ground: to the temple of a right eye and away from it in a left. */
const turnedTo = (ahead: Vector3): Quaternion => {
    const across = new Vector3(0, 1, 0).cross(ahead).normalize();
    return new Quaternion().setFromRotationMatrix(
        new Matrix4().makeBasis(across, new Vector3().crossVectors(ahead, across), ahead),
    );
};

const shapeOf = (triangles: readonly (readonly Vec3[])[]): BufferGeometry =>
    new BufferGeometry().setAttribute('position', new Float32BufferAttribute(triangles.flat(2), 3));

/** What a piece's meshes hang from, turned about its joint. */
const pieceOf = (carved: CarvedBeast, piece: BeastPiece): Group => {
    const known = carved.pieces.get(piece);
    if (known) return known;

    const group = new Group();
    carved.pieces.set(piece, group);
    carved.beast.add(group);
    return group;
};
