# Twinflake

**A daily snowflake deduction puzzle, played inline in the Reddit feed.**
Every day at 00:00 UTC a new snowflake falls. Its shape records the air it grew
in, but some rings are hidden under frost. Read the clear rings, work out the
hidden ones, and grow today's twin in three tries.

- Demo post: [Twinflake #2 · Wednesday](https://www.reddit.com/r/Twinflake/comments/1yajdrt/twinflake_2_wednesday/)
- Community: [r/Twinflake](https://www.reddit.com/r/Twinflake/)
- App: [developers.reddit.com/apps/twinflake-daily](https://developers.reddit.com/apps/twinflake-daily)

Built with [Devvit Web](https://developers.reddit.com/) for Reddit's
_Game of the Day_ hackathon. It plays inline from 320 px wide.

---

## How to play

A snowflake grows ring by ring, from the centre outwards. Each ring grew in
**humid** air (blue) or **dry** air (gold).

- **Each ring is a domino.** Its left half is the air of the ring before, its
  right half is its own air, so touching halves always match. The crystal
  shape says the same thing:

  | Shape  | Ring before | This ring |
  | ------ | ----------- | --------- |
  | Branch | dry         | humid     |
  | Fern   | humid       | humid     |
  | Cap    | humid       | dry       |
  | Plate  | dry         | dry       |

- Clear rings are filled in for you. You decide only the **hidden** rings (the
  ones under frost): tap **Dry** or **Humid**.
- **Idea 1, touching halves always match:** the first clear ring after a frost
  band gives away the last hidden ring, because its left half is that ring's
  air.
- **Idea 2, the band count:** a frost band says how many humid rings it hides,
  and counts as you fill. `A · 1/2 humid` means band A hides 2 humid rings and
  you have placed 1. The label turns green when the count is met and red when
  it cannot be met any more.
- **Idea 3, the weather notes:** on harder days, ☁ notes add one fact about the
  whole flake, for example "Most dry rings in a row: 4".
- Tap **Grow ❄**. Each band shows how many of its rings are wrong, never which
  ones, and a red line marks two halves that cannot touch. Three tries.

The **?** button shows the same rules. On a first visit, a 30-second practice
flake teaches the three ideas, one guided tap each. Then, until a player's
first twin, a coach line on the daily flake names the next idea to use (never
an answer) and the cursor starts on a ring the first idea gives away. Nothing
is checked for you before Grow except the band counts that are printed anyway.

## Daily content

- One new puzzle every day at 00:00 UTC, posted by the app's scheduler.
  Everyone plays the same flake. If the midnight job is ever missed, a
  10-minute job notices and creates the day's post.
- Difficulty follows the week: Monday is gentle (one band, no notes), each day
  adds rings, bands and notes, Saturday is the hardest (up to 14 rings and
  three bands) and Sunday is relaxed.
- Each puzzle is checked before it is posted: a solver proves that it has
  **exactly one answer** and that it can be reached by reasoning, step by step,
  without guessing.
- After you finish, **Why?** shows the reasoning, one plain sentence per step.

## Made for the thread

- **Today's snowfall.** The app pins a comment under every daily post and
  refreshes it every 10 minutes with the day so far: flakes grown, how many
  grew a twin, how most people cracked it, and the band that tripped people
  up. Under 10 players it gives counts ("2 of 4"), not percentages.
- **Share result** replies there with a result that gives nothing away: only
  the frosted rings, 🧊 right and ⬛ wrong, one row per try, plus an optional
  note hidden behind a spoiler tag.

  ```text
  Twinflake #3 · Thursday — Twin in 2/3 ❄
  ⬛🧊🧊
  🧊🧊🧊
  🔥 4-day streak · grown by u/you
  ```

- **What cracked it?** One tap after you finish (the ring after the frost, a
  band count, a weather note, or luck). The card then shows what most players
  answered.
- **Today's sky.** Everyone who finished today drifts behind the game as a
  small crystal.
- **Streaks** with a freeze earned every 7 days, which covers one missed day;
  opt-in **streak flair**; your rank of the day.
- **Visit r/Twinflake** from the result card, with a countdown to the next
  flake.

## Polish

- Crystals drawn in code on a canvas (plates, ferns, branches and caps), lit
  like the snow crystal photographs of Ukichiro Nakaya. Your flake grows next
  to today's flake, ring by ring.
- A night sky with slow snowfall, a short "Twin!" celebration, soft glass-bell
  sounds with a mute switch, and light haptics on phones.
- Keyboard play on desktop (`H`, `D`, `Backspace`, `Enter`), reduced-motion
  support, and a text label for every ring.

## Before Reddit reviews the app

Twinflake is not published, so Reddit does not yet let it act as the player:

- shared results are posted by the app account and end with "grown by u/name";
- the result card opens r/Twinflake instead of subscribing you.

## For moderators

Install the app in your community. It creates today's post on install, then a
new post every day at 00:00 UTC. The subreddit menu has:

- **Twinflake: today's post**: create today's post now if it is missing.
- **Twinflake: extra test post** and **Twinflake: reset my play (test)**: for
  testing only.

## Development

Requirements: Node 24.18 or newer.

```bash
npm install          # also applies scripts/patch-devvit-upload.mjs (see below)
npm run check        # type check, lint and unit tests
npm run bench        # local bench at http://localhost:5199, no Reddit needed
npm run dev          # playtest on your test subreddit
npm run deploy       # checks, then uploads a new version
```

- `src/shared/puzzle/`: the puzzle core (rules, tiered solver, validator,
  generator, explanations), shared by client and server and covered by
  `node:test` unit tests.
- `src/server/`: Hono routes on Devvit: the daily post scheduler, the pinned
  snowfall comment, results, ranks, streaks, sharing and flair, stored in
  Redis.
- `src/client/`: React UI, canvas renderer, Web Audio sounds.
- `bench/`: a local page to play any date at phone and desktop sizes, and
  `brand.html`, which draws the community banner and icon with the game's
  renderer.

### Upload fix for slow connections

On a slow uplink, `devvit upload` failed with "You must be logged in to upload
a new app version" ([devvit#302](https://github.com/reddit/devvit/issues/302)).
The real cause was a timeout: the CLI sent a 7.8 MB request.
`scripts/patch-devvit-upload.mjs` runs after `npm install`. It minifies the
CLI's internal bundle, drops its source map and gzips large requests, which
brings the upload down to about 0.5 MB.

## Credits

- Fonts: [Instrument Serif](https://fonts.google.com/specimen/Instrument+Serif)
  and [Figtree](https://fonts.google.com/specimen/Figtree), SIL Open Font
  License, self-hosted through Fontsource.
- Built on the Devvit React starter (BSD-3-Clause, see `LICENSE`).
