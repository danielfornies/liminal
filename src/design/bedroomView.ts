/**
 * How the real bedroom is seen through the exit's doorway (`materials/nodes/bedroomBeyond.ts`): a photograph of
 * it with the depth of every pixel, which `scripts/bedroom/photograph.ts` takes in the running game. The camera
 * stands outside the bedroom door, looking square through it, the wall round the door cut away. Metres.
 */
export const bedroomView = {
    /** How far outside the doorway the camera stood, and how high its eye. */
    standOff: 1,
    eye: 1.5,
    /** How far into the room the doorway's plane lies, clear of the casing and the knob of the bedroom door. */
    inset: 0.26,
    /** How far to each side, up and down it sees, for each metre ahead. */
    spread: 1.6,
    /** The depth behind the doorway's plane that the depth picture's white stands for. */
    farthest: 5,
    /** The light that the photograph's white stands for. */
    brightest: 4,
    /** Pixels along each side. */
    texels: 1536,
} as const;
