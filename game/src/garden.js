// Thistledown Garden's simulation: plots, crops, water, pests, weeds,
// seasons, coins and hearts. Pure logic — no canvas, no sound, no DOM —
// so the test suite can drive it step by step.

import {
  COLS,
  ROWS,
  PLOT_COUNT,
  DAY_SECONDS,
  DAYS_PER_SEASON,
  SEASONS,
  TOTAL_DAYS,
  START_COINS,
  START_HEARTS,
  TRIUMPH_SCORE,
  RAIN_CHANCE,
  PEST_CHANCE,
  WEED_CHANCE,
  DRY_DAYS_TO_WITHER,
  PEST_DAYS_TO_EAT,
  DRYING_PER_DAY,
  FAVOURITE_GROWTH,
  FAVOURITE_PRICE,
  CROPS,
  TOOL_SEED,
  TOOL_WATER,
  TOOL_TROWEL,
  seasonOfDay,
  cropById,
} from './config.js';

export const EVENT_NONE = 0;
export const EVENT_PLANT = 1;
export const EVENT_WATER = 2;
export const EVENT_HARVEST = 4;
export const EVENT_SQUASH = 8;
export const EVENT_CLEAR = 16;
export const EVENT_INVALID = 32;
export const EVENT_PEST = 64;
export const EVENT_WITHER = 128;
export const EVENT_RAIN = 256;
export const EVENT_DAY = 512;
export const EVENT_OVER = 1024;
export const EVENT_BUY = 2048;

/** Freshly turned soil holds a little water, so a new seed is not doomed. */
const PLANT_MOISTURE = 0.5;
/** Seeds the keeper starts the season with. */
const START_SEEDS = { radish: 3, corn: 2, pumpkin: 1, moonberry: 1 };

function emptyPlot() {
  return { crop: null, moisture: 0.3, weed: false, withered: false };
}

function emptyHarvest() {
  const counts = {};
  for (const crop of CROPS) counts[crop.id] = 0;
  return counts;
}

/** Sale price of one ripe crop on a given day. */
export function sellPrice(crop, day) {
  return crop.sellPrice * (crop.favourite === seasonOfDay(day) ? FAVOURITE_PRICE : 1);
}

/** Growth stage 0..3 of a crop: seed, sprout, growing, ripe. */
export function growthStage(crop) {
  if (crop.progress >= 1) return 3;
  if (crop.progress >= 0.5) return 2;
  if (crop.progress >= 0.2) return 1;
  return 0;
}

export function createGarden(random) {
  const state = freshState();
  const garden = { state, reset, step, plantAt, waterAt, trowelAt, harvestAt, applyToolAt, buySeed, moveGardener, selectTool, selectCrop, sleepUntilMorning };

  function freshState() {
    return {
      day: 1,
      dayTime: 0,
      coins: START_COINS,
      score: 0,
      hearts: START_HEARTS,
      plots: Array.from({ length: PLOT_COUNT }, emptyPlot),
      seeds: { ...START_SEEDS },
      harvest: emptyHarvest(),
      tool: TOOL_SEED,
      selectedCrop: 'radish',
      gardener: { col: 2, row: 1 },
      raining: false,
      over: false,
      triumph: false,
      message: '',
      stats: { planted: 0, watered: 0, harvested: 0, squashed: 0, cleared: 0, bought: 0, lost: 0 },
    };
  }

  function reset() {
    const next = freshState();
    for (const key of Object.keys(state)) {
      if (key === 'plots' || key === 'seeds' || key === 'harvest' || key === 'gardener' || key === 'stats') continue;
      state[key] = next[key];
    }
    state.plots = next.plots;
    state.seeds = next.seeds;
    state.harvest = next.harvest;
    state.gardener = next.gardener;
    state.stats = next.stats;
  }

  function plotAt(col, row) {
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return null;
    return state.plots[row * COLS + col];
  }

  function growthRate(crop) {
    const season = seasonOfDay(state.day);
    const boost = crop.favourite !== null && crop.favourite === season ? FAVOURITE_GROWTH : 1;
    return boost / crop.growDays;
  }

  /**
   * Advance the garden by dt real seconds. The work is done in short
   * sub-steps (at most one second of garden time each) so a long frame —
   * or a test stepping a whole day at once — dries the soil gradually
   * instead of all at once. Returns an event bitmask.
   */
  function step(dt) {
    if (state.over) return EVENT_NONE;
    let events = EVENT_NONE;
    let left = dt;
    while (left > 0 && !state.over) {
      const chunk = Math.min(left, 1);
      left -= chunk;
      events |= advance(chunk);
    }
    return events;
  }

  /** One short slice of garden time; never called with more than a second. */
  function advance(dt) {
    let events = EVENT_NONE;
    const dayFraction = dt / DAY_SECONDS;
    state.dayTime += dt;

    for (const plot of state.plots) {
      const crop = plot.crop;
      if (!crop) continue;
      // Wet soil dries through the day.
      plot.moisture = Math.max(0, plot.moisture - DRYING_PER_DAY * dayFraction);
      if (plot.withered) continue;
      if (crop.pest) {
        crop.pestDays += dayFraction;
        if (crop.pestDays >= PEST_DAYS_TO_EAT) {
          plot.crop = null;
          state.hearts -= 1;
          state.stats.lost += 1;
          events |= EVENT_PEST;
          if (state.hearts <= 0) return finish(events | EVENT_OVER);
        }
        continue;
      }
      if (plot.moisture > 0.05) {
        crop.dryDays = 0;
        crop.progress = Math.min(1, crop.progress + growthRate(cropById(crop.id)) * dayFraction);
      } else {
        crop.dryDays += dayFraction;
        if (crop.dryDays >= DRY_DAYS_TO_WITHER) {
          plot.withered = true;
          state.hearts -= 1;
          state.stats.lost += 1;
          events |= EVENT_WITHER;
          if (state.hearts <= 0) return finish(events | EVENT_OVER);
        }
      }
    }

    if (state.dayTime >= DAY_SECONDS) events |= endDay();
    return events;
  }

  /** Roll the garden into the next day: rain, weeds, pests. Returns events. */
  function endDay() {
    let events = EVENT_DAY;
    state.day += 1;
    state.dayTime = 0;
    if (state.day > TOTAL_DAYS) return finish(events | EVENT_OVER);

    state.raining = random.chance(RAIN_CHANCE);
    if (state.raining) {
      for (const plot of state.plots) plot.moisture = 1;
      events |= EVENT_RAIN;
    }
    for (const plot of state.plots) {
      if (!plot.crop && !plot.weed && !plot.withered && random.chance(WEED_CHANCE)) plot.weed = true;
      const crop = plot.crop;
      if (crop && !crop.pest && !plot.withered && random.chance(PEST_CHANCE)) {
        crop.pest = true;
        crop.pestDays = 0;
      }
    }
    return events;
  }

  function finish(events) {
    state.over = true;
    state.triumph = state.score >= TRIUMPH_SCORE;
    return events;
  }

  /** Sleep through to the next morning, skipping the rest of today. */
  function sleepUntilMorning() {
    if (state.over) return EVENT_NONE;
    return endDay();
  }

  function plantAt(col, row) {
    const plot = plotAt(col, row);
    if (!plot || plot.crop || plot.weed || plot.withered) return EVENT_INVALID;
    const crop = cropById(state.selectedCrop);
    if (!crop || state.seeds[crop.id] <= 0) return EVENT_INVALID;
    state.seeds[crop.id] -= 1;
    plot.crop = { id: crop.id, progress: 0, dryDays: 0, pest: false, pestDays: 0 };
    plot.moisture = PLANT_MOISTURE;
    state.stats.planted += 1;
    return EVENT_PLANT;
  }

  function waterAt(col, row) {
    const plot = plotAt(col, row);
    if (!plot || plot.withered) return EVENT_INVALID;
    plot.moisture = 1;
    if (plot.crop) plot.crop.dryDays = 0;
    state.stats.watered += 1;
    return EVENT_WATER;
  }

  function trowelAt(col, row) {
    const plot = plotAt(col, row);
    if (!plot) return EVENT_INVALID;
    if (plot.weed) {
      plot.weed = false;
      state.stats.cleared += 1;
      return EVENT_CLEAR;
    }
    if (plot.withered && plot.crop) {
      plot.crop = null;
      plot.withered = false;
      state.stats.cleared += 1;
      return EVENT_CLEAR;
    }
    return EVENT_INVALID;
  }

  function harvestAt(col, row) {
    const plot = plotAt(col, row);
    const crop = plot?.crop ? cropById(plot.crop.id) : null;
    if (!plot || !crop || growthStage(plot.crop) < 3 || plot.withered) return EVENT_INVALID;
    const price = sellPrice(crop, state.day);
    plot.crop = null;
    plot.moisture = 0.3;
    state.coins += price;
    state.score += price;
    state.harvest[crop.id] += 1;
    state.stats.harvested += 1;
    return EVENT_HARVEST;
  }

  function squashAt(col, row) {
    const plot = plotAt(col, row);
    const crop = plot?.crop;
    if (!plot || !crop || !crop.pest) return EVENT_INVALID;
    crop.pest = false;
    crop.pestDays = 0;
    state.stats.squashed += 1;
    return EVENT_SQUASH;
  }

  /** Use the selected tool on a plot; ripe crops and pests always come first. */
  function applyToolAt(col, row) {
    const plot = plotAt(col, row);
    if (!plot) return EVENT_INVALID;
    if (plot.crop && plot.crop.pest) return squashAt(col, row);
    if (plot.crop && growthStage(plot.crop) === 3 && !plot.withered) return harvestAt(col, row);
    if (state.tool === TOOL_WATER) return waterAt(col, row);
    if (state.tool === TOOL_TROWEL) return trowelAt(col, row);
    return plantAt(col, row);
  }

  /** Buy one packet of the selected seed, if the keeper can afford it. */
  function buySeed() {
    const crop = cropById(state.selectedCrop);
    if (!crop || state.coins < crop.seedCost) return EVENT_INVALID;
    state.coins -= crop.seedCost;
    state.seeds[crop.id] += 1;
    state.stats.bought += 1;
    return EVENT_BUY;
  }

  function moveGardener(dcol, drow) {
    state.gardener.col = Math.max(0, Math.min(COLS - 1, state.gardener.col + dcol));
    state.gardener.row = Math.max(0, Math.min(ROWS - 1, state.gardener.row + drow));
  }

  function selectTool(tool) {
    if (tool === TOOL_SEED || tool === TOOL_WATER || tool === TOOL_TROWEL) state.tool = tool;
  }

  function selectCrop(id) {
    if (cropById(id)) {
      state.selectedCrop = id;
      state.tool = TOOL_SEED;
    }
  }

  return garden;
}
