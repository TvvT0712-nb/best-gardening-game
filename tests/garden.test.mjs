// Tests for the Thistledown Garden simulation: planting, watering, growth,
// pests, weeds, seasons, money and game over. Run with `node --test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRandom } from '../game/src/random.js';
import {
  createGarden,
  sellPrice,
  growthStage,
  EVENT_PLANT,
  EVENT_WATER,
  EVENT_HARVEST,
  EVENT_SQUASH,
  EVENT_CLEAR,
  EVENT_INVALID,
  EVENT_PEST,
  EVENT_WITHER,
  EVENT_DAY,
  EVENT_OVER,
  EVENT_BUY,
} from '../game/src/garden.js';
import { CROPS, DAY_SECONDS, TOTAL_DAYS, seasonOfDay, cropById } from '../game/src/config.js';

/** A garden whose random source never rains, weeds or pests. */
function calmGarden() {
  const random = { next: () => 0.99, int: () => 0, chance: () => false, pick: (list) => list[0] };
  return createGarden(random);
}

function stepDays(garden, days) {
  let events = 0;
  for (let i = 0; i < days; i += 1) events |= garden.step(DAY_SECONDS);
  return events;
}

test('seasonOfDay maps the 21 days to Spring, Summer, Autumn', () => {
  assert.equal(seasonOfDay(1), 'Spring');
  assert.equal(seasonOfDay(7), 'Spring');
  assert.equal(seasonOfDay(8), 'Summer');
  assert.equal(seasonOfDay(14), 'Summer');
  assert.equal(seasonOfDay(15), 'Autumn');
  assert.equal(seasonOfDay(21), 'Autumn');
});

test('planting spends a seed and fills the plot', () => {
  const garden = calmGarden();
  const before = garden.state.seeds.radish;
  assert.equal(garden.plantAt(0, 0), EVENT_PLANT);
  assert.equal(garden.state.seeds.radish, before - 1);
  assert.equal(garden.state.plots[0].crop.id, 'radish');
  // A second seed on the same plot is refused.
  assert.equal(garden.plantAt(0, 0), EVENT_INVALID);
});

test('planting with no seeds left is refused', () => {
  const garden = calmGarden();
  garden.state.seeds.radish = 0;
  assert.equal(garden.plantAt(0, 0), EVENT_INVALID);
  assert.equal(garden.state.plots[0].crop, null);
});

test('a crop only grows while its soil is wet', () => {
  const garden = calmGarden();
  garden.selectCrop('moonberry');
  garden.plantAt(0, 0);
  garden.step(DAY_SECONDS); // planted with moisture 0.5, dries 0.55/day
  const wetProgress = garden.state.plots[0].crop.progress;
  assert.ok(wetProgress > 0.1, `expected growth, got ${wetProgress}`);
  // One watering keeps it going for a while, then the soil dries out and
  // the thirsty crop withers instead of ripening.
  garden.waterAt(0, 0);
  garden.step(DAY_SECONDS * 2);
  const midProgress = garden.state.plots[0].crop.progress;
  assert.ok(midProgress > wetProgress, 'watered soil should keep growing the crop');
  garden.step(DAY_SECONDS * 3);
  const plot = garden.state.plots[0];
  assert.ok(plot.withered, 'a crop left dry must wither');
  assert.ok(plot.crop.progress < 1, 'a thirsty crop must not ripen');
});

test('watering refills moisture and clears dry time', () => {
  const garden = calmGarden();
  garden.plantAt(0, 0);
  garden.state.plots[0].moisture = 0.01;
  assert.equal(garden.waterAt(0, 0), EVENT_WATER);
  assert.equal(garden.state.plots[0].moisture, 1);
});

test('a crop left dry withers and costs a heart', () => {
  const garden = calmGarden();
  garden.plantAt(0, 0);
  garden.state.plots[0].moisture = 0;
  garden.state.plots[0].crop.dryDays = 0.99;
  const hearts = garden.state.hearts;
  const events = garden.step(DAY_SECONDS * 0.1);
  assert.ok(events & EVENT_WITHER);
  assert.equal(garden.state.hearts, hearts - 1);
  assert.equal(garden.state.plots[0].withered, true);
});

test('harvest pays the sale price and counts the score', () => {
  const garden = calmGarden();
  garden.plantAt(0, 0);
  const plot = garden.state.plots[0];
  plot.crop.progress = 1;
  const coins = garden.state.coins;
  const score = garden.state.score;
  assert.equal(garden.harvestAt(0, 0), EVENT_HARVEST);
  assert.equal(garden.state.coins, coins + 18); // radish 9, doubled in Spring
  assert.equal(garden.state.score, score + 18);
  assert.equal(garden.state.harvest.radish, 1);
  assert.equal(plot.crop, null);
});

test('harvest before ripeness is refused', () => {
  const garden = calmGarden();
  garden.plantAt(0, 0);
  assert.equal(garden.harvestAt(0, 0), EVENT_INVALID);
});

test('favourite season doubles the price, other seasons pay base', () => {
  const radish = cropById('radish');
  assert.equal(sellPrice(radish, 3), 18); // Spring
  assert.equal(sellPrice(radish, 10), 9); // Summer
  const moonberry = cropById('moonberry');
  assert.equal(sellPrice(moonberry, 3), 38); // no favourite season
  assert.equal(sellPrice(moonberry, 18), 38);
});

test('growth stages climb from seed to ripe', () => {
  assert.equal(growthStage({ progress: 0 }), 0);
  assert.equal(growthStage({ progress: 0.3 }), 1);
  assert.equal(growthStage({ progress: 0.7 }), 2);
  assert.equal(growthStage({ progress: 1 }), 3);
});

test('a pest stalls growth until squashed, then eats the crop', () => {
  const garden = calmGarden();
  garden.plantAt(0, 0);
  garden.waterAt(0, 0);
  const plot = garden.state.plots[0];
  plot.crop.pest = true;
  plot.crop.pestDays = 0;
  const before = plot.crop.progress;
  garden.step(DAY_SECONDS * 0.5);
  assert.equal(plot.crop.progress, before, 'a pest must stall growth');
  assert.equal(garden.applyToolAt(0, 0), EVENT_SQUASH);
  assert.equal(plot.crop.pest, false);
  // A pest left alone eats the crop and costs a heart.
  plot.crop.pest = true;
  plot.crop.pestDays = 0.99;
  const hearts = garden.state.hearts;
  const events = garden.step(DAY_SECONDS * 0.1);
  assert.ok(events & EVENT_PEST);
  assert.equal(garden.state.hearts, hearts - 1);
  assert.equal(plot.crop, null);
});

test('weeds block planting until the trowel clears them', () => {
  const garden = calmGarden();
  garden.state.plots[0].weed = true;
  assert.equal(garden.plantAt(0, 0), EVENT_INVALID);
  assert.equal(garden.trowelAt(0, 0), EVENT_CLEAR);
  assert.equal(garden.state.plots[0].weed, false);
  assert.equal(garden.plantAt(0, 0), EVENT_PLANT);
});

test('the trowel clears a withered crop', () => {
  const garden = calmGarden();
  garden.plantAt(0, 0);
  garden.state.plots[0].withered = true;
  assert.equal(garden.trowelAt(0, 0), EVENT_CLEAR);
  assert.equal(garden.state.plots[0].crop, null);
  assert.equal(garden.state.plots[0].withered, false);
});

test('day rollover advances the day and can end the season', () => {
  const garden = calmGarden();
  const events = stepDays(garden, 1);
  assert.ok(events & EVENT_DAY);
  assert.equal(garden.state.day, 2);
  const endEvents = stepDays(garden, TOTAL_DAYS - 1);
  assert.ok(endEvents & EVENT_OVER);
  assert.equal(garden.state.over, true);
});

test('losing the last heart ends the game at once', () => {
  const garden = calmGarden();
  garden.state.hearts = 1;
  garden.plantAt(0, 0);
  garden.state.plots[0].moisture = 0;
  garden.state.plots[0].crop.dryDays = 0.99;
  const events = garden.step(DAY_SECONDS * 0.1);
  assert.ok(events & EVENT_OVER);
  assert.equal(garden.state.over, true);
});

test('buying a seed spends coins and adds to the packet count', () => {
  const garden = calmGarden();
  garden.selectCrop('pumpkin');
  const coins = garden.state.coins;
  assert.equal(garden.buySeed(), EVENT_BUY);
  assert.equal(garden.state.coins, coins - 10);
  assert.equal(garden.state.seeds.pumpkin, 2);
  garden.state.coins = 0;
  assert.equal(garden.buySeed(), EVENT_INVALID);
});

test('sleeping skips to the next morning', () => {
  const garden = calmGarden();
  garden.sleepUntilMorning();
  assert.equal(garden.state.day, 2);
  assert.equal(garden.state.dayTime, 0);
});

test('the gardener stays inside the beds', () => {
  const garden = calmGarden();
  garden.moveGardener(-10, -10);
  assert.deepEqual(garden.state.gardener, { col: 0, row: 0 });
  garden.moveGardener(99, 99);
  assert.deepEqual(garden.state.gardener, { col: 5, row: 3 });
});

test('rain waters every plot', () => {
  const rainy = createGarden({ next: () => 0.01, int: () => 0, chance: () => true, pick: (l) => l[0] });
  rainy.state.plots[0].moisture = 0;
  rainy.step(DAY_SECONDS);
  assert.equal(rainy.state.plots[0].moisture, 1);
});

test('the seeded random source replays the same sequence', () => {
  const a = createRandom(42);
  const b = createRandom(42);
  for (let i = 0; i < 20; i += 1) assert.equal(a.next(), b.next());
  assert.notEqual(createRandom(42).next(), createRandom(43).next());
});

test('reset starts a fresh season', () => {
  const garden = calmGarden();
  garden.plantAt(0, 0);
  garden.state.score = 55;
  garden.reset();
  assert.equal(garden.state.day, 1);
  assert.equal(garden.state.score, 0);
  assert.equal(garden.state.plots[0].crop, null);
  assert.equal(garden.state.hearts, 3);
});

test('every crop in the catalogue is distinct and priced', () => {
  assert.equal(CROPS.length, 4);
  const ids = new Set(CROPS.map((c) => c.id));
  assert.equal(ids.size, 4);
  for (const crop of CROPS) {
    assert.ok(crop.seedCost > 0 && crop.sellPrice > crop.seedCost);
    assert.ok(crop.growDays >= 2);
  }
});
