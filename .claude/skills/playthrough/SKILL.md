---
name: playthrough
description: Have Wake Up play itself from the bed to the front door, photograph the rooms and uneasy moments on the way, look at the photographs and write notes on them into a report anyone can step through. Use when asked to play the game, for a long playtest, to debug a whole walk, its pacing or its look over many rooms, or to share a playthrough. For one room or one oddity use view-in-game instead.
---

A playthrough shows what no test does: how one room follows another over an hour. The game walks itself, a script
photographs it, and you look and say what you see. README → Playthroughs lists the flags and the files.

## 1. Play

```sh
pnpm develop                                                  # in the background, unless one runs already
pnpm playthrough --world "seed=7&preset=lastTrain" --every 2  # in the background too: a whole walk is long
```

After a change to the start of the walk, try `--minutes 5` first. The report is written again every 20 photographs.

## 2. Look

- Read `playthrough.json` for the order of things. Then look at **every photograph**, a contact sheet of a dozen at a
  time, and open full size whichever looks wrong.
- Ask of each: does it read as the place it is, is there a way on to be seen, is anything floating, cut open, black,
  washed out or drawn twice? Ask of the sheet: do rooms repeat, and does the walk change often enough?
- The walker takes the shortest way on, runs from nothing, answers no knock and strays down no dead end. Say nothing
  from its walk of what those are like.
- **A walker who is stuck may be at fault itself.** Walk the spot before calling it a bug.

## 3. Write the notes

Write `notes.json` beside the report, in the voice of [`CODING_GUIDELINES.md`](../../../CODING_GUIDELINES.md) § 9:

```json
[
  { "moment": 12, "kind": "problem", "text": "The lamp by the stair hangs a metre off the wall." },
  { "kind": "good", "text": "The baths give way to the sewers over three rooms." }
]
```

Say only what a photograph or the record shows, and leave out what the rules already found. Then
`pnpm playthrough --report playthroughs/<name>` writes the report again with the notes in it.

## 4. Share it

The folder is a page of its own: open `index.html`, or publish the folder wherever this session can publish.
