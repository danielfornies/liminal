import { Group, Mesh, type Object3D, type Scene, SphereGeometry, type Vector3 } from 'three';
import { meshFrom } from '../construction/buildChunk';
import {
    huntingWolfEyes,
    pieceJoints,
    type WolfDraw,
    type WolfPiece,
    wolfTeeth,
} from '../construction/props/huntingWolf';
import { wolfConfig } from '../design/huntingWolf';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { HazedMaterial } from '../materials/surfaceMaterial';
import type { WolfStone } from '../types/chunk';
import type { Vec3 } from '../types/geometry';
import { type WolfPose, wolfStance } from './wolfGait';

/** Where the wolf stands: its feet, how far it is turned from +z, and how far it tips with the ground, nose down. */
export type WolfStanding = { feet: Vec3; turn: number; tilt: number };

/** How far it walks, in metres, before the sun's shadows are drawn again. */
const shadowEvery = 0.14;

/** The wolf cut from one stone: what its pieces hang from, and how far it is from ready to stand. */
type CarvedWolf = {
    wolf: Group;
    pieces: Map<WolfPiece, Group>;
    eyes: readonly Mesh[];
    state: 'carving' | 'carved' | 'compiling' | 'ready';
};

/**
 * The wolf that hunts as it is drawn: carved in a worker from the stone of the statue it was, a mesh for each piece
 * of it, and posed as it walks (`wolfGait.ts`). Its shaders are compiled before it first stands.
 */
export class WolfFigure {
    /** Counts every coming, going and stretch walked, so the sun's shadows can be drawn again. */
    version = 0;
    private readonly wolves = new Map<WolfStone, CarvedWolf>();
    private shown?: CarvedWolf;
    private readonly sphere = new SphereGeometry(1, 8, 6);
    private readonly glow: HazedMaterial;
    private walkedShown = 0;

    constructor(
        private readonly scene: Scene,
        private readonly library: MaterialLibrary,
        shared: SharedUniforms,
        private readonly carve: (stone: WolfStone) => Promise<WolfDraw[]>,
        private readonly warm: (mesh: Object3D) => Promise<void>,
    ) {
        this.glow = new HazedMaterial(shared, { color: wolfConfig.eyes.color });
    }

    /** Gets one of `stone` ready to stand, a little more each time it is asked, and says whether it is. */
    prepare(stone: WolfStone): boolean {
        const carved = this.wolves.get(stone) ?? this.begin(stone);
        // Its shaders are other ones once its stone has its textures.
        if (carved.state === 'carved' && this.library.prepare([stone, wolfTeeth])) {
            carved.state = 'compiling';
            void this.warm(carved.wolf).then(() => {
                carved.state = 'ready';
            });
        }
        return carved.state === 'ready';
    }

    show(stone: WolfStone): void {
        this.hide();
        this.shown = this.wolves.get(stone);
        if (!this.shown) return;

        this.scene.add(this.shown.wolf);
        this.version++;
    }

    hide(): void {
        if (!this.shown) return;

        this.scene.remove(this.shown.wolf);
        this.shown = undefined;
        this.version++;
    }

    /** Stands it where and as it is now, its eyes `burning` from 0 to 1, for someone looking from `eye`. */
    pose(
        { feet, turn, tilt }: WolfStanding,
        pose: WolfPose,
        { burning, isSeen, eye }: { burning: number; isSeen: boolean; eye: Vector3 },
    ): void {
        if (!this.shown) return;

        const { wolf, pieces, eyes } = this.shown;
        wolf.position.set(...feet);
        wolf.rotation.set(tilt, turn, 0);
        for (const [piece, { at, pitch, yaw = 0, roll = 0 }] of wolfStance(pose, pieceJoints.head, pieceJoints.jaw)) {
            const group = pieces.get(piece);
            group?.position.set(...at);
            group?.rotation.set(pitch, yaw, roll, 'YXZ');
        }
        const { radius, least, color, glow } = wolfConfig.eyes;
        this.glow.color.setHex(color).multiplyScalar(glow * burning);
        const size = Math.max(radius, eye.distanceTo(wolf.position) * least);
        for (const each of eyes) {
            each.visible = burning > 0;
            each.scale.setScalar(size);
        }
        wolf.updateMatrixWorld(true);
        if (!isSeen || Math.abs(pose.walked - this.walkedShown) < shadowEvery) return;

        this.walkedShown = pose.walked;
        this.version++;
    }

    /** Calls `draw` with the wolf out of the picture, for a picture that is kept. */
    without(draw: () => void): void {
        const { shown } = this;
        if (shown) shown.wolf.visible = false;
        draw();
        if (shown) shown.wolf.visible = true;
    }

    private begin(stone: WolfStone): CarvedWolf {
        const wolf = new Group();
        wolf.rotation.order = 'YXZ';
        const eyes = huntingWolfEyes.map((at) => {
            const eye = new Mesh(this.sphere, this.glow);
            eye.position.set(...at);
            return eye;
        });
        const carved: CarvedWolf = { wolf, pieces: new Map(), eyes, state: 'carving' };
        pieceOf(carved, 'head').add(...eyes);
        this.wolves.set(stone, carved);
        void this.carve(stone).then(
            (draws) => {
                for (const { piece, mesh } of draws) pieceOf(carved, piece).add(meshFrom(mesh, this.library, 0).mesh);
                carved.state = 'carved';
            },
            (error: Error) => console.error('The wolf could not be carved', error),
        );
        return carved;
    }
}

/** What a piece's meshes hang from, turned about its joint. The jaw hangs from the head. */
const pieceOf = (carved: CarvedWolf, piece: WolfPiece): Group => {
    const known = carved.pieces.get(piece);
    if (known) return known;

    const group = new Group();
    carved.pieces.set(piece, group);
    (piece === 'jaw' ? pieceOf(carved, 'head') : carved.wolf).add(group);
    return group;
};
