import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { DayStats } from './api.ts';
import { EMPTY_CRACKS } from './cracked.ts';
import { cleanNote, shareText } from './share.ts';
import { snowfallText, troubleSpot } from './snowfall.ts';

const stats = (over: Partial<DayStats> = {}): DayStats => ({
  players: 0,
  twins: [0, 0, 0],
  cracked: EMPTY_CRACKS,
  firstTries: { players: 0, missedByBand: [] },
  ...over,
});

describe('pinned snowfall comment', () => {
  it('is just the invitation before anyone finished', () => {
    const text = snowfallText(stats());
    assert.ok(text.startsWith('❄ **Today’s snowfall.**'));
    assert.ok(!text.includes('So far today'));
  });

  it('adds the day’s numbers once people play', () => {
    const text = snowfallText(
      stats({
        players: 10,
        twins: [2, 4, 2],
        cracked: { leak: 5, count: 3, note: 1, luck: 1 },
        firstTries: { players: 10, missedByBand: [3, 7] },
      })
    );
    assert.ok(text.includes('10 flakes grown'));
    assert.ok(text.includes('80% grew a twin'));
    assert.ok(text.includes('most cracked it with the ring after the frost'));
    assert.ok(
      text.includes('band B tripped up 70% of players on their first try')
    );
  });

  it('gives counts, not percentages, while few people played', () => {
    const text = snowfallText(
      stats({
        players: 1,
        twins: [1, 0, 0],
        firstTries: { players: 4, missedByBand: [0, 2] },
      })
    );
    assert.ok(text.includes('1 flake grown · 1 of 1 grew a twin'));
    assert.ok(text.includes('band B tripped up 2 of 4 players'));
    assert.ok(!text.includes('%'));
  });
});

describe('trouble spot', () => {
  it('waits for enough first tries and needs two bands', () => {
    assert.equal(
      troubleSpot(stats({ firstTries: { players: 2, missedByBand: [2, 1] } })),
      null
    );
    assert.equal(
      troubleSpot(stats({ firstTries: { players: 9, missedByBand: [5] } })),
      null
    );
  });

  it('names the band most often wrong', () => {
    assert.deepEqual(
      troubleSpot(stats({ firstTries: { players: 8, missedByBand: [2, 6] } })),
      { band: 'B', missed: 6, players: 8, percent: 75 }
    );
  });
});

describe('share note', () => {
  it('keeps one clean line, without spoiler markers of its own', () => {
    assert.equal(cleanNote('  the cap\n after A  '), 'the cap after A');
    assert.equal(cleanNote('>!sneaky!<'), 'sneaky');
    assert.equal(cleanNote('   '), null);
    assert.equal(cleanNote(42), null);
    assert.equal(cleanNote('x'.repeat(300))?.length, 140);
  });

  it('is shared behind a spoiler tag', () => {
    const text = shareText({
      title: 'Twinflake #3 · Thursday',
      attempts: [[1]],
      answer: [1],
      frosted: [0],
      maxTries: 3,
      streak: 0,
      username: 'c',
      note: 'the cap after A gave it away',
    });
    assert.ok(text.includes('💬 >!the cap after A gave it away!<'));
  });
});
