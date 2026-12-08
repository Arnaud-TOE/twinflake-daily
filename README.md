# Twinflake

**A daily snowflake deduction puzzle, played inline in the Reddit feed.**
Every day at 00:00 UTC a new snowflake falls. Its shape records the air it grew
in, but some rings are hidden under frost. Read the clear rings, work out the
hidden ones, and grow today's twin in three tries. One provable answer, two
minutes.

**Play:** [Twinflake #2 · Wednesday](https://www.reddit.com/r/Twinflake/comments/1yajdrt/twinflake_2_wednesday/) ·
**Community:** [r/Twinflake](https://www.reddit.com/r/Twinflake/) ·
**App:** [twinflake-daily](https://developers.reddit.com/apps/twinflake-daily) ·
**Video (57 s):** [YouTube](https://youtu.be/EPTaVD7o5NU)

Built with [Devvit Web](https://developers.reddit.com/) for Reddit's
_Game of the Day_ hackathon (December 2026).

![Twinflake playing inline in a Reddit post: today's flake and yours, side by side](https://raw.githubusercontent.com/Arnaud-TOE/twinflake-daily/main/media/feed.jpg)

## The idea in one paragraph

A snowflake grows ring by ring, and each ring grew in humid or dry air.
Twinflake draws every ring as a two-tone domino: the left half is the air of
the ring before, the right half is its own. Touching halves therefore always
match, so the first clear ring after a frost band gives the last hidden ring
away. A band label says how many humid rings the band hides, and on harder
days a ☁ note adds one fact about the whole flake. These three ideas solve
every daily flake without a guess, because the generator throws away any flake
they do not solve.

## For judges

| Criterion         | What to look at                                                                                                                                                                                                                                                                  | Where it lives                                                                                           |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Delightful UX** | Open today's post in r/Twinflake. A 30-second practice teaches the three ideas, one guided tap each. On the daily flake, band labels count as you fill, and a wrong Grow says how many rings are off in each band, never which ones.                                             | `src/client/game/SeedTutorial.tsx`, `Game.tsx`, `ResultFooter.tsx`                                       |
| **Polish**        | Crystals drawn in code and lit like Nakaya's snow photographs, a night sky with slow snowfall, a short "Twin!" celebration, glass-bell sounds with a mute switch, haptics, keyboard play and reduced motion. The whole game fits a post 320 px wide.                             | `src/client/render/flake.ts`, `src/client/audio/sound.ts`, `src/client/index.css`                        |
| **Reddit-y**      | It plays inline in the feed. Every daily post has a pinned "Today's snowfall" comment that the app refreshes every 10 minutes. **Share result** replies there with a spoiler-free grid. Everyone who finished drifts behind the game as a crystal. Streaks can be worn as flair. | `src/server/routes/cron.ts`, `src/server/routes/api.ts`, `src/shared/snowfall.ts`, `src/shared/share.ts` |
| **Daily Content** | One flake a day at 00:00 UTC from the scheduler, with a catch-up job if midnight is missed. Difficulty follows the week. Every flake is proven to have exactly one answer before it is posted.                                                                                   | `src/shared/puzzle/generate.ts`, `solver.ts`, `validate.ts`; `npm run content 2026-12-01 365`            |

## What you get

| ![The legend and the domino strip, with two touching halves outlined](https://raw.githubusercontent.com/Arnaud-TOE/twinflake-daily/main/media/domino.jpg)  |  ![Three steps of the practice flake](https://raw.githubusercontent.com/Arnaud-TOE/twinflake-daily/main/media/practice.jpg)  |
| :--------------------------------------------------------------------------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------------------------------------------: |
|                                             Every ring is a two-tone domino, so touching halves always match.                                              |                              A 30-second practice teaches the three ideas, one guided tap each.                              |
| ![After a wrong Grow: band A shows 2 wrong in red, band B a green tick](https://raw.githubusercontent.com/Arnaud-TOE/twinflake-daily/main/media/wrong.jpg) | ![The result card after a twin in one try](https://raw.githubusercontent.com/Arnaud-TOE/twinflake-daily/main/media/twin.jpg) |
|                                          A wrong try says how many rings are off in each band, never which ones.                                           |              The result card: your streak, "What cracked it?", a spoiler-free share and a step-by-step "Why?".               |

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
- Difficulty follows the week: Monday is gentle, each day adds rings, bands
  and notes, Saturday is the hardest and Sunday is relaxed.

  | Day       | Rings | Frost bands              | ☁ notes |
  | --------- | ----- | ------------------------ | ------- |
  | Monday    | 8–9   | 1                        | none    |
  | Tuesday   | 9–10  | 1–2                      | 0–1     |
  | Wednesday | 10–11 | 2                        | 1       |
  | Thursday  | 10–12 | 2                        | 1       |
  | Friday    | 11–13 | 2, one without a count   | 2       |
  | Saturday  | 12–14 | 2–3, one without a count | 2       |
  | Sunday    | 9–12  | 2                        | 0–1     |

- Each puzzle is checked before it is posted: a solver proves that it has
  **exactly one answer** and that it can be reached by reasoning, step by step,
  without guessing.
- After you finish, **Why?** shows the reasoning, one plain sentence per step.

![A new flake every day, harder through the week](https://raw.githubusercontent.com/Arnaud-TOE/twinflake-daily/main/media/week.jpg)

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

## What we measured

| What                                                 | Result                                  | How to check                              |
| ---------------------------------------------------- | --------------------------------------- | ----------------------------------------- |
| Flakes for the next 365 days with exactly one answer | 365 of 365                              | `npm run content 2026-12-01 365`          |
| Flakes that need a guess                             | 0 of 365                                | same command: every line shows `splits=0` |
| Unit tests on the puzzle core and shared logic       | 43 passing                              | `npm run test:unit`                       |
| Server time for one Grow                             | 26 to 49 ms over 10 real tries on Dec 7 | `npx devvit logs <subreddit>`             |
| Smallest post width the game fits                    | 320 px                                  | `npm run bench`, then the `320px` button  |

Player testing is small: one cold tester lost on an earlier version, the
practice was rebuilt around what he had missed, and five players then replayed
the final version, answered "What cracked it?" and shared a result.

## Limits

- English only for now.
- Tested by a handful of players, not hundreds.
- Twinflake is not published, so Reddit does not yet let it act as the player:
  shared results are posted by the app account and end with "grown by u/name",
  and the result card opens r/Twinflake instead of subscribing you.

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

### Repository map

| Path                 | What is in it                                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `src/shared/puzzle/` | The puzzle core: rules, tiered solver, validator, seeded generator and explanations, with `node:test` unit tests |
| `src/shared/`        | Share text, the snowfall comment, streaks and "What cracked it?", shared by client and server                    |
| `src/server/`        | Hono routes on Devvit: the daily post scheduler, the pinned comment, results, ranks, sharing and flair, in Redis |
| `src/client/`        | React UI, the canvas crystal renderer and Web Audio sounds                                                       |
| `bench/`             | A local page to play any date at phone and desktop sizes; `brand.html` draws the community banner and icon       |
| `scripts/`           | The content report and the Devvit upload patch                                                                   |
| `media/`             | The images in this README                                                                                        |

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
