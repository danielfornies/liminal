import { Euler, Group, Mesh, type Object3D, Quaternion, type Scene, SphereGeometry, type Vector3 } from 'three';
import { meshFrom } from '../construction/buildChunk';
import type { BeastDraw, BeastPiece } from '../construction/props/beastPieces';
import { beastMaterials } from '../construction/props/huntingBeast';
import { huntingWolfEyes, pieceJoints } from '../construction/props/huntingWolf';
import { fromPiece, type PieceStance } from '../construction/props/jointed';
import { beastOf, beasts, huntConfig } from '../design/huntingBeasts';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { HazedMaterial } from '../materials/surfaceMaterial';
import type { Beast, BeastStone } from '../types/chunk';
import type { Vec3 } from '../types/geometry';
import type { BeastPose } from './beastPose';
import { goatStanceIn } from './goatGait';
import { machineStanceIn } from './machineGait';
import { wolfStance } from './wolfGait';

/** Where the beast stands: its feet, how far it is turned from +z, and how far it tips with the ground, nose down. */
export type BeastStanding = { feet: Vec3; turn: number; tilt: number };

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
    eyes: readonly Mesh[];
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
    private readonly sphere = new SphereGeometry(1, 8, 6);
    private readonly glow: HazedMaterial;
    private walkedShown = 0;

    constructor(
        private readonly scene: Scene,
        private readonly library: MaterialLibrary,
        shared: SharedUniforms,
        private readonly carve: (stone: BeastStone) => Promise<BeastDraw[]>,
        private readonly warm: (mesh: Object3D) => Promise<void>,
    ) {
        this.glow = new HazedMaterial(shared, { color: huntConfig.eyes.color });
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

    /** Stands it where and as it is now, its eyes `burning` from 0 to 1, for someone looking from `eye`. */
    pose(
        { feet, turn, tilt }: BeastStanding,
        pose: BeastPose,
        { burning, isSeen, eye }: { burning: number; isSeen: boolean; eye: Vector3 },
    ): void {
        if (!this.shown) return;

        const { kind, beast, pieces, eyes } = this.shown;
        beast.position.set(...feet);
        beast.rotation.set(tilt, turn, 0);
        for (const [piece, { at, turn: turned }] of stances[kind](pose)) {
            const group = pieces.get(piece);
            group?.position.set(...at);
            group?.quaternion.copy(turned);
        }
        const { radius, least, color } = huntConfig.eyes;
        this.glow.color.setHex(color).multiplyScalar(beasts[kind].glow * burning);
        const size = Math.max(radius, eye.distanceTo(beast.position) * least);
        for (const each of eyes) {
            each.visible = burning > 0;
            each.scale.setScalar(size);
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

    private begin(stone: BeastStone): CarvedBeast {
        const beast = new Group();
        beast.rotation.order = 'YXZ';
        const kind = beastOf(stone);
        // Those of the others are cut with their heads.
        const eyes = (kind === 'wolf' ? huntingWolfEyes : []).map((at) => {
            const eye = new Mesh(this.sphere, this.glow);
            eye.position.set(...at);
            return eye;
        });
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

/** What a piece's meshes hang from, turned about its joint. */
const pieceOf = (carved: CarvedBeast, piece: BeastPiece): Group => {
    const known = carved.pieces.get(piece);
    if (known) return known;

    const group = new Group();
    carved.pieces.set(piece, group);
    carved.beast.add(group);
    return group;
};
