import type { MaterialKey } from '../materials/materialCatalog';
import type { Vec2 } from './geometry';

export const doorStyles = [
    'panel',
    'grand',
    'flush',
    'glass',
    'metal',
    'sauna',
    'gate',
    'dream',
    'blast',
    'boarded',
    'bronze',
    'plank',
    'paling',
    'security',
    'porthole',
    'padded',
    'oak',
] as const;
/** What a door is made of and how it is hung: it sets its leaf, its handles and, unless it says otherwise, its manner. */
export type DoorStyle = (typeof doorStyles)[number];

/**
 * How a door moves and sounds: as its style does, or as one drawn as part of something else: a toilet or shower
 * `stall`'s light partition, a roller `shutter`, a `lift`'s doors.
 */
export type DoorManner = DoorStyle | 'stall' | 'shutter' | 'lift';

export const doorMotions = ['swing', 'slide', 'sink'] as const;
/**
 * How a door's leaves open: turning on hinges into the room, sliding sideways into a pocket in the wall
 * beside the opening, or sinking straight down into the floor.
 */
export type DoorMotion = (typeof doorMotions)[number];

/**
 * What a door does. A hand opens or closes it (`open`, `close`), working whatever holds it shut (`unlatch`). Its leaf
 * begins to move, `seconds` from the end of its way (`opening`, `closing`), and waits for someone standing in it
 * (`held`) or comes to rest, wide open (`opened`) or in its frame (`shut`). Locked, it rattles.
 */
export type DoorDeed =
    | { kind: 'open' | 'close' | 'unlatch' | 'held' | 'opened' | 'shut' | 'rattle' }
    | { kind: 'opening' | 'closing'; seconds: number };

/**
 * A part of a leaf that gives to the hand: a lever, a knob, a ring, a latch or a push bar. `pivot` is its spindle
 * on the leaf, metres along it and up it. Worked all the way it has turned `turn` radians about the spindle and
 * gone `press` metres along the leaf's own z.
 */
export type DoorHandle = { pivot: Vec2; turn: number; press: number };

/**
 * One leaf. Shut, it runs `width` metres from `hinge` (on the floor plane, at its room-side face) along
 * the unit vector `closed`; its body lies behind that face, away from the room. A swinging leaf turns
 * about `hinge` by `swing` (1 or -1) times its angle, up to `maxAngle` radians. A sliding leaf has no
 * hinge: `hinge` is its edge on the pocket side, and it slides back along `closed` by `travel` metres. A
 * sinking leaf drops `travel` metres. `swing` still says which side of the face its body lies.
 */
export type DoorLeaf = { hinge: Vec2; closed: Vec2; width: number; swing: 1 | -1; maxAngle: number; travel: number };

/**
 * A door: one leaf or a pair, `height` tall and `thickness` thick, standing on the floor at `bottom`,
 * opening by `motion`. `center` is the middle of the doorway, `normal` points into the room that owns it
 * (the one its leaves swing into), and `halfWidth` is half the doorway's width. `initial` is how open it
 * stands until someone moves it, from 0 (shut) to 1 (fully open). `key` names it in the save.
 */
export type Door = {
    key: string;
    style: DoorStyle;
    /** How it moves and sounds, where that is not as its style does. */
    manner?: DoorManner;
    motion: DoorMotion;
    leaves: DoorLeaf[];
    height: number;
    thickness: number;
    bottom: number;
    center: Vec2;
    normal: Vec2;
    halfWidth: number;
    initial: number;
    /** A card hung on the handle of its first leaf, on the side away from the room it opens into. */
    sign?: 'doNotDisturb';
    /** Never opens: what lies behind it is not there. Tried, it gives a little and rattles. */
    sealed?: true;
    /**
     * Painted on a front with something solid behind it, which stops a body without its help. It is always `sealed`,
     * and tried only from the front.
     */
    painted?: true;
    /** Part of a prop, as a stall's, a hut's or a gate's is: it opens like any other, but nobody waits behind it. */
    ofProp?: true;
    /** What its body is painted, on a style that is painted, in place of the style's own. */
    paint?: MaterialKey;
    /** The front door of the player's real home: opening it is going out, and the end of the game. */
    leadsOut?: true;
};
