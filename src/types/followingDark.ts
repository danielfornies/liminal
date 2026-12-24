/**
 * How the dark that follows takes the player, for whoever else answers to it: it is `coming`, `withdrawing`, or has
 * `caught` them. `noticedIn` is how many seconds are left until it is near enough to be noticed, if they keep moving.
 * `faced` is whether they drove it off by walking into it.
 */
export type DarkAdvance = { state: 'coming' | 'withdrawing' | 'caught'; noticedIn: number; faced?: true };
