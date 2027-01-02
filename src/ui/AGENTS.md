# src/ui: the cards and what lies over the view

Plain DOM over the canvas, styled by `styles.css`. While walking there is next to nothing: a prompt under the middle of the
view, and the map when it is asked for. Everything else is on the cards.

**On the cards, asleep is out of focus and awake is plain.** What is chosen comes into focus, and the last card is daylight. The
typefaces are Spectral for what the cards offer, and Ysabeau for small print and the walk (`fonts/`).

| File | What it is |
| --- | --- |
| `TitleScreen.ts` | The title card, one for the page: *Continue*, *Your dreams*, *New world*, and the paused card |
| `cardTitle.ts`, `Backdrop.ts`, `backdrops/` | A card's title, some of its letters always soft, and the view out of focus behind it. `scripts/backdrops/` photographs the places it falls back on |
| `DreamGallery.ts`, `CustomDreamEditor.ts`, `GalleryFrame.ts` | The places of a custom dream, chosen from prints |
| `KeptDreams.ts`, `photograph.ts` | Every dream walked, each with a print of the view it was left at |
| `thumbnailPack.ts`, `packing.ts`, `thumbnails.ts` | The photographs of the rooms, a pack to each page of the gallery (`thumbnailPacks` in `vite.config.ts`) |
| `GraphicsMenu.ts` | The graphics menu, which changes nothing until *apply* is pressed |
| `EndScreen.ts` | The last card. As a dream ends the credits roll over the morning first, and make way for it |
| `Credits.ts`, `Roll.ts`, `creditsList.ts` | The credits, which roll up the view: whose game it is (`design/authorship.ts`), its music, and all that `public/THIRD_PARTY_LICENSES.md` lists |
| `Eyes.ts` | The player's eyelids, a dazzle of light, and the morning |
| `Prompt.ts`, `Toast.ts`, `Minimap.ts`, `Hud.ts` | What lies over the walk: the prompt, short messages, the map, and architect mode's words |
| `TouchControls.ts`, `PadControls.ts`, `focusTravel.ts`, `pointers/` | Thumbs, a gamepad and which choice it moves to next, and the pointers |
| `ArchitectTools.ts` | Architect mode |
| `fullScreen.ts`, `install.ts` | The whole screen, and installing the game as an app |
| `dom.ts`, `words.ts` | Making elements, and times in words |

## Rules

- **Every card works by mouse, keys, thumbs and gamepad.** A gamepad and the arrow keys find what can be chosen by where it lies
  (`focusTravel.ts`), so a new control is a real `button` or `input` and needs nothing more.
- **Key shortcuts are told only on the paused card**, and architect mode nowhere (`README.md` § Controls).
- **Nothing here holds up the walk.** What it can begin without is fetched apart from the game, such as the credits, or behind
  everything else, such as the gallery's first page of prints (`thumbnails.ts`).
- **Make elements with `element` from `dom.ts`**, and leave their look to `styles.css`.
