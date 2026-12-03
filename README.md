# Twinflake

**A daily snowflake logic puzzle for Reddit.** Every day a new snowflake falls.
Part of its story is hidden under frost. Read the shapes it grew, work out the
weather it lived through, and grow its twin in three tries or fewer.

Built with [Devvit Web](https://developers.reddit.com/) for Reddit's
_Game of the Day_ hackathon. It plays inline in the feed, at 320 px wide or
larger.

---

## How to play

A snowflake grows ring by ring, from the centre outwards. Each ring formed in
**humid** air or **dry** air, and the shape of a ring tells you about two
things: the air of that ring and the air of the ring before it.

| Shape  | Ring before | This ring |
| ------ | ----------- | --------- |
| Branch | dry         | humid     |
| Fern   | humid       | humid     |
| Cap    | humid       | dry       |
| Plate  | dry         | dry       |

- Clear rings are filled in for you. You only decide the **frosted** rings:
  Humid or Dry.
- A frost band shows how many humid rings it hides (`❄ A · 2 humid`).
- **The trick:** the first visible ring after a frost band gives away the last
  frosted ring. A fern or a cap means it was humid; a branch or a plate means
  it was dry.
- On harder days, ☁ weather notes add facts about the whole flake, for
  example "Longest dry spell: 3 rings in a row".
- Tap **Grow ❄** to check. You learn how many rings are wrong in each band,
  never which ones. Three tries.

The **?** button in the game shows the same rules. The first time you play,
a short seed flake walks you through one move.

## Daily content

- A new puzzle every day at 00:00 UTC, posted automatically by the app's
  scheduler. Everyone plays the same flake.
- Difficulty follows the week: Monday is gentle (one band, no notes), each day
  adds rings, bands and notes, and Saturday is the hardest (up to 14 rings,
  three bands, a band that hides its count, two notes). Sunday is relaxed.
- Puzzles come from a seeded generator. Each one is checked before it can be
  posted: a solver proves that it has **exactly one answer** and that it can
  be reached by reasoning, step by step, with no guessing. The generator also
  avoids repeating recent days.
- After you finish, **Why?** shows the reasoning, one plain sentence per step.

## Made for a community

- **Today's snowfall:** every daily post gets a pinned thread. **Share** adds
  your result there as a comment that gives nothing away: only the frosted
  rings, 🧊 for right and ⬛ for wrong, one row per try.

  ```text
  Twinflake #3 · Thursday — Twin in 2/3 ❄
  ⬛🧊🧊
  🧊🧊🧊
  🔥 4-day streak · grown by u/you
  ```

- **Streaks** with a freeze: you earn one freeze every 7 days, which covers a
  single missed day.
- **Streak flair** (opt-in): one tap shows `❄ N-day streak` next to your name.
- **Today's results:** your rank ("2nd of 37"), the number of players and how
  many grew a twin.

## Polish

- A crystal renderer drawn in code (canvas): sectored plates, ferns, dendrite
  branches and caps, lit like the snow crystal photographs of Ukichiro
  Nakaya. Your flake grows next to today's flake, ring by ring.
- A night sky with slow snowfall, frosted-glass panels, a short "Twin!"
  celebration, soft glass-bell sounds (with a mute switch) and light haptics on
  phones.
- Keyboard play on desktop (`H`, `D`, `Backspace`, `Enter`), reduced-motion
  support, and a text description for every ring shape.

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
- `src/server/`: Hono routes on Devvit: the daily post scheduler, results,
  ranks, streaks, sharing and flair, stored in Redis.
- `src/client/`: React UI, canvas renderer, Web Audio sounds.
- `bench/`: a local page to play any date at phone and desktop sizes.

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
