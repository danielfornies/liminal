/**
 * The recorded sounds doors are heard by. Each set is a file in `public/sounds/doors/` of takes laid `slotSeconds`
 * apart, cut from free recordings by `scripts/sounds/doors.ts`:
 *
 * - what a hand works: a knob, a lever, a panic bar, a hasp, an iron latch, a gate's, a bolt drawn back;
 * - what is heard while a leaf moves: hinges that creak, squeal or groan, rollers, a motor, stone on stone;
 * - what it meets: its frame as it shuts, or the end of its track;
 * - how it knocks against its lock when it is tried.
 */
export const doorRecordings = {
    knob: { slotSeconds: 0.6 },
    lever: { slotSeconds: 0.9 },
    panicBar: { slotSeconds: 0.8 },
    hasp: { slotSeconds: 0.5 },
    ironLatch: { slotSeconds: 0.7 },
    gateLatch: { slotSeconds: 0.8 },
    bolts: { slotSeconds: 0.9 },
    softCreak: { slotSeconds: 3 },
    oldCreak: { slotSeconds: 4.4 },
    saunaCreak: { slotSeconds: 2.8 },
    ironSqueal: { slotSeconds: 3.4 },
    steelGroan: { slotSeconds: 3.7 },
    rollWood: { slotSeconds: 2.7 },
    rollGlass: { slotSeconds: 2.7 },
    rollTrack: { slotSeconds: 3.2 },
    motor: { slotSeconds: 5.4 },
    grind: { slotSeconds: 5.3 },
    shutWood: { slotSeconds: 1.1 },
    shutLight: { slotSeconds: 1.1 },
    shutSauna: { slotSeconds: 1.1 },
    shutSprung: { slotSeconds: 1.2 },
    shutHeavy: { slotSeconds: 1.8 },
    shutSteel: { slotSeconds: 1.9 },
    shutGate: { slotSeconds: 1.5 },
    shutPaling: { slotSeconds: 0.9 },
    shutGlass: { slotSeconds: 0.9 },
    shutBlast: { slotSeconds: 3.8 },
    slideStop: { slotSeconds: 0.8 },
    rattleWood: { slotSeconds: 0.5 },
    rattleGate: { slotSeconds: 0.8 },
    rattleShutter: { slotSeconds: 0.9 },
} as const;

export type DoorRecording = keyof typeof doorRecordings;
