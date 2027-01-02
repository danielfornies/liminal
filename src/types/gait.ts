/** How the legs are asked to go. */
export type Gait = 'walking' | 'jogging' | 'sprinting';

/** What the body does with its legs: a crouched walk is a walk, and sitting is standing still. */
export type Effort = Gait | 'still';
