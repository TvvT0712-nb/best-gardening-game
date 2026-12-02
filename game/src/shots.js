// The screenshot scenes behind ?shot=start|play|end. Each one plays the
// real rules forward from a fresh garden for a fixed number of days, steered
// by a simple autopilot — plant a spread of crops, keep the beds wet, squash
// beetles, pick what ripens — so the frame is what a real season looks like
// and the same seed always gives the same frame.

import { DAY_SECONDS, TOTAL_DAYS, CROPS } from './config.js';
import { EVENT_OVER } from './garden.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_DAYS = 9;
const END_DAYS = TOTAL_DAYS;
const SAMPLE = 1 / 30;
/** Growth stages the title scene sets by hand, so no day has passed. */
const TITLE_STAGES = [0.1, 0.45, 0.8, 1, 0.3, 0.65];

/** Plant a mixed spread across the beds, cheapest first. */
export function plantSpread(garden) {
  const order = ['radish', 'corn', 'pumpkin', 'moonberry'];
  let index = 0;
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 6; col += 1) {
      if ((col + row) % 3 === 0) continue; // leave gaps for the eye
      garden.selectCrop(order[index % order.length]);
      garden.plantAt(col, row);
      index += 1;
    }
  }
}

/** One autopilot pass over the beds: water the thirsty, squash beetles, pick the ripe. */
function tendBeds(garden) {
  const state = garden.state;
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 6; col += 1) {
      garden.applyToolAt(col, row);
      const plot = state.plots[row * 6 + col];
      if (plot.crop && plot.moisture < 0.9 && !plot.withered) garden.waterAt(col, row);
    }
  }
  // Top up the seed packets so the planting never runs dry.
  for (const crop of CROPS) {
    if (state.seeds[crop.id] < 2 && state.coins >= crop.seedCost) {
      garden.selectCrop(crop.id);
      garden.buySeed();
    }
  }
}

/** Play `days` of garden time, tending the beds every few seconds. */
function playDays(garden, days) {
  plantSpread(garden);
  let over = false;
  for (let day = 0; day < days && !over; day += 1) {
    for (let t = 0; t < DAY_SECONDS; t += SAMPLE) {
      if (Math.round(t * 10) % 50 === 0) tendBeds(garden);
      const events = garden.step(SAMPLE);
      if (events & EVENT_OVER) {
        over = true;
        break;
      }
    }
    if (!over) tendBeds(garden);
  }
  return over;
}

/**
 * Set `garden` to the named scene (start, play or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, garden) {
  garden.reset();
  if (name !== 'play' && name !== 'end') {
    // The title scene: a planted garden at every growth stage, still on
    // Day 1 with a zero score — nothing has been played yet.
    plantSpread(garden);
    let i = 0;
    for (const plot of garden.state.plots) {
      if (plot.crop) {
        plot.crop.progress = TITLE_STAGES[i % TITLE_STAGES.length];
        plot.moisture = 0.9;
        i += 1;
      }
    }
    // Restock the packets the planting spent, so the shelf reads as a start.
    garden.state.seeds = { radish: 3, corn: 2, pumpkin: 1, moonberry: 1 };
    garden.selectTool('water');
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const days = name === 'end' ? END_DAYS : PLAY_DAYS;
  const over = playDays(garden, days);
  if (name === 'play' && !over) {
    // A few seconds into the morning, past the day banner, with the
    // watering can in hand so the frame shows the keeper at work.
    garden.step(10);
    garden.selectTool('water');
  }
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: garden.state.score };
}
