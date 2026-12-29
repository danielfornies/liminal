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
import type { BeastDraw, BeastPiece } from '../construction/props/beastPieces';
import { beastMaterials } from '../construction/props/huntingBeast';
import { huntingWolfEyes, pieceJoints } from '../construction/props/huntingWolf';
import { fromPiece, type PieceStance } from '../construction/props/jointed';
import {
    type WolfEye,
    type WolfEyePart,
    wolfEyeLong,
    wolfEyeParts,
    wolfEyeTriangles,
} from '../construction/props/wolfEyes';
import { beastOf, beasts, huntConfig } from '../design/huntingBeasts';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { HazedMaterial } from '../materials/surfaceMaterial';
import { clamp } from '../shared/math';
import { recordOf } from '../shared/objects';
import type { Beast, BeastStone } from '../types/chunk';
import type { Vec3 } from '../types/geometry';
import type { BeastPose } from './beastPose';
import { goatStanceIn } from './goatGait';
import { machineStanceIn } from './machineGait';
import { wolfStance } from './wolfGait';

/**
 * Where the beast stands: its feet, how far it is turned from +z, how far it tips with the ground, nose down, and how far
 * it has gone over on its side, from 0 to 1.
 */
export type BeastStanding = { feet: Vec3; turn: number; tilt: number; roll?: number };

/** How a beast on its side lies: how high its middle is, and how far its feet are from it, in metres. */
const fallen = { up: 0.17, aside: 0.42 } as const;

/** How far it walks, in metres, before the sun's shadows are drawn again. */
const shadowEvery = 0.14;

/** How the wolf's pieces stand, its jaw told from the ground as the rest of it is. */
const wolfStanceIn = (pose: BeastPose): Map<BeastPiece, PieceStance> => {
    const stance = new Map<BeastPiece, PieceStance>();
    for (const [piece, { at, pitch, yaw = 0, roll = 0 }] of wolfStance(pose, pieceJoints.head, pieceJoints.jaw))
        stance.set(piece, { at, turn: new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ')) });
    const [head, jaw] = [stance.get('head'), stance.get('jaw')];
    if (head && jaw) stance.set('jaw', { at: fromPiece(head, jaw.at), turn: head.turn.clone().multiply(jaw.turn) });
    return stance;
};

const stances: Record<Beast, (pose: BeastPose) => Map<BeastPiece, PieceStance>> = {
    wolf: wolfStanceIn,
    goat: goatStanceIn,
    wreck: machineStanceIn,
};

/** The beast cut from one stone: what its pieces hang from, and how far it is from ready to stand. */
type CarvedBeast = {
    kind: Beast;
    beast: Group;
    pieces: Map<BeastPiece, Group>;
    eyes: readonly Group[];
    state: 'carving' | 'carved' | 'compiling' | 'ready';
};

/**
 * The beast that hunts as it is drawn: carved in a worker from the stone of the statue it was, a mesh for each piece
 * of it, and posed as it walks (`wolfGait.ts`, `goatGait.ts`, `machineGait.ts`). Its shaders are compiled before it first stands.
 */
export class BeastFigure {
    /** Counts every coming, going and stretch walked, so the sun's shadows can be drawn again. */
    version = 0;
    private readonly beasts = new Map<BeastStone, CarvedBeast>();
    private shown?: CarvedBeast;
    /** The parts of a wolf's eye, and what each burns in. */
    private readonly eyeShapes: Record<WolfEyePart, BufferGeometry>;
    private readonly glow: HazedMaterial;
    private readonly eyeGlows: Record<WolfEyePart, HazedMaterial>;
    private walkedShown = 0;

    constructor(
        private readonly scene: Scene,
        private readonly library: MaterialLibrary,
        shared: SharedUniforms,
        private readonly carve: (stone: BeastStone) => Promise<BeastDraw[]>,
        private readonly warm: (mesh: Object3D) => Promise<void>,
    ) {
        const { color, wolf } = huntConfig.eyes;
        const glowing = (each: number) =>
            new HazedMaterial(shared, { color: each, side: DoubleSide }, { shinesInTheDark: true });
        this.glow = new HazedMaterial(shared, { color });
        this.eyeGlows = recordOf(wolfEyeParts, (part) => glowing(wolf[part].color));
        this.eyeShapes = recordOf(wolfEyeParts, (part) => shapeOf(wolfEyeTriangles()[part]));
    }

    /** Gets one of `stone` ready to stand, a little more each time it is asked, and says whether it is. */
    prepare(stone: BeastStone): boolean {
        const carved = this.beasts.get(stone) ?? this.begin(stone);
        // Its shaders are other ones once its stone has its textures.
        if (carved.state === 'carved' && this.library.prepare(beastMaterials(stone))) {
            carved.state = 'compiling';
            void this.warm(carved.beast).then(() => {
                carved.state = 'ready';
            });
        }
        return carved.state === 'ready';
    }

    show(stone: BeastStone): void {
        this.hide();
        this.shown = this.beasts.get(stone);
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

    /** Stands it where and as it is now, its eyes `burning` from 0 to 1 and their `lids` as far open, for someone looking from `eye`. */
    pose(
        { feet, turn, tilt, roll = 0 }: BeastStanding,
        pose: BeastPose,
        { burning, isSeen, eye, lids = 1 }: { burning: number; isSeen: boolean; eye: Vector3; lids?: number },
    ): void {
        if (!this.shown) return;

        const { kind, beast, pieces, eyes } = this.shown;
        const aside = roll * fallen.aside;
        beast.position.set(
            feet[0] + Math.cos(turn) * aside,
            feet[1] + roll * fallen.up,
            feet[2] - Math.sin(turn) * aside,
        );
        beast.rotation.set(tilt, turn, (roll * Math.PI) / 2);
        for (const [piece, { at, turn: turned }] of stances[kind](pose)) {
            const group = pieces.get(piece);
            group?.position.set(...at);
            group?.quaternion.copy(turned);
        }
        const stake = pieces.get('stake');
        if (stake) stake.visible = roll > 0;
        const { least, most, color, wolf } = huntConfig.eyes;
        const glow = beasts[kind].glow * burning;
        this.glow.color.setHex(color).multiplyScalar(glow);
        for (const part of wolfEyeParts)
            this.eyeGlows[part].color.setHex(wolf[part].color).multiplyScalar(wolf[part].glow * glow);
        const size = clamp((eye.distanceTo(beast.position) * least) / wolfEyeLong, 1, most);
        for (const each of eyes) {
            each.visible = burning > 0 && lids > 0.02;
            each.scale.set(Math.sign(each.position.x) * size, size * lids, size);
        }
        beast.updateMatrixWorld(true);
        if (!isSeen || Math.abs(pose.walked - this.walkedShown) < shadowEvery) return;

        this.walkedShown = pose.walked;
        this.version++;
    }

    /** Calls `draw` with the beast out of the picture, for a picture that is kept. */
    without(draw: () => void): void {
        const { shown } = this;
        if (shown) shown.beast.visible = false;
        draw();
        if (shown) shown.beast.visible = true;
    }

    /** One eye of a wolf, turned the way it looks, x to the temple of a right one and away from it in a left. */
    private eyeOf({ at, facing }: WolfEye): Group {
        const ahead = new Vector3(...facing);
        const across = new Vector3(0, 1, 0).cross(ahead).normalize();
        const eye = new Group();
        eye.position.set(...at);
        eye.quaternion.setFromRotationMatrix(
            new Matrix4().makeBasis(across, new Vector3().crossVectors(ahead, across), ahead),
        );
        for (const part of wolfEyeParts) eye.add(new Mesh(this.eyeShapes[part], this.eyeGlows[part]));
        return eye;
    }

    private begin(stone: BeastStone): CarvedBeast {
        const beast = new Group();
        beast.rotation.order = 'YXZ';
        const kind = beastOf(stone);
        // Those of the others are cut with their heads.
        const eyes = kind === 'wolf' ? huntingWolfEyes.map((eye) => this.eyeOf(eye)) : [];
        const carved: CarvedBeast = { kind, beast, pieces: new Map(), eyes, state: 'carving' };
        for (const eye of eyes) pieceOf(carved, 'head').add(eye);
        this.beasts.set(stone, carved);
        void this.carve(stone).then(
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
