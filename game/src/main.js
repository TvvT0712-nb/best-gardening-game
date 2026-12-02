// Boot and the one loop: input is read every frame, the garden advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and game over.
//
// ?seed=N fixes the rain, weeds and pests. ?shot=start|play|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createGarden, EVENT_HARVEST, EVENT_OVER, EVENT_PEST, EVENT_WITHER, EVENT_DAY, EVENT_RAIN, EVENT_PLANT, EVENT_WATER, EVENT_SQUASH, EVENT_CLEAR } from './garden.js';
import { ACTION_BUY, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_SLEEP, ACTION_USE, createInput } from './input.js';
import { createRenderer, plotAtPoint, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot, plantSpread } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;
/** Seconds between gardener steps while a movement key is held. */
const MOVE_REPEAT = 0.16;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const garden = createGarden(createRandom(seed));
// A read-only handle for local play-testing from the console.
window.__garden = garden;
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, garden);
  let painted = 0;
  function paint() {
    renderer.draw(garden.state, scene.screen, scene.best, performance.now());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, {
    selectTool(tool) {
      garden.selectTool(tool);
    },
    selectCrop(key) {
      const crop = ['radish', 'corn', 'pumpkin', 'moonberry'][Number(key) - 1];
      if (crop) garden.selectCrop(crop);
    },
  });
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let moveTimer = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    garden.reset();
    accumulator = 0;
    moveTimer = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.startMusic();
    announce('Playing. Plant seeds, water the beds, pick what ripens.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.stopMusic();
    if (garden.state.score > best) {
      best = garden.state.score;
      saveBest(best);
    }
    announce(`Season over. Final score ${garden.state.score}. Best ${best}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_HARVEST) audio.harvest();
    else if (events & EVENT_PEST) audio.wither();
    else if (events & EVENT_WITHER) audio.wither();
    if (events & EVENT_DAY) {
      audio.bell();
      if (events & EVENT_RAIN) announce(`Day ${garden.state.day}. Rain waters every bed.`);
      else announce(`Day ${garden.state.day}.`);
    }
    if (events & EVENT_OVER) endGame();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && screen === SCREEN_OVER) {
      startGame();
      return;
    }
    if (actions & ACTION_USE && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_USE) {
      const g = garden.state.gardener;
      const events = garden.applyToolAt(g.col, g.row);
      if (events & EVENT_PLANT) audio.plant();
      else if (events & EVENT_WATER) audio.water();
      else if (events & EVENT_HARVEST) audio.harvest();
      else if (events & EVENT_SQUASH) audio.squash();
      else if (events & EVENT_CLEAR) audio.clear();
      else audio.bad();
    }
    if (actions & ACTION_BUY) {
      const events = garden.buySeed();
      if (events) audio.buy();
      else audio.bad();
    }
    if (actions & ACTION_SLEEP) {
      handleEvents(garden.sleepUntilMorning());
    }
  }

  function handleClick() {
    const click = input.takeClick();
    if (!click) return;
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      startGame();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const plot = plotAtPoint(click.x, click.y);
    if (!plot) return;
    const events = garden.applyToolAt(plot.col, plot.row);
    garden.state.gardener.col = plot.col;
    garden.state.gardener.row = plot.row;
    if (events & EVENT_PLANT) audio.plant();
    else if (events & EVENT_WATER) audio.water();
    else if (events & EVENT_HARVEST) audio.harvest();
    else if (events & EVENT_SQUASH) audio.squash();
    else if (events & EVENT_CLEAR) audio.clear();
    else audio.bad();
  }

  function stepWorld(dt) {
    if (screen === SCREEN_TITLE) return; // the backdrop beds hold still
    handleEvents(garden.step(dt));
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, MAX_FRAME);
    accumulator += frameDt;
    last = now;
    handleActions();
    handleClick();
    if (screen === SCREEN_PLAY) {
      // Walk the gardener, repeating while a key is held.
      const move = input.direction();
      moveTimer -= frameDt;
      if ((move.dx !== 0 || move.dy !== 0) && moveTimer <= 0) {
        garden.moveGardener(move.dx, move.dy);
        moveTimer = MOVE_REPEAT;
      }
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        stepWorld(STEP);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(garden.state, screen, best, now);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A planted backdrop for the title screen: crops at every stage, set by
  // hand so the title shows the garden at its best. startGame() resets it.
  plantSpread(garden);
  {
    const stages = [0.1, 0.45, 0.8, 1, 0.3, 0.65];
    let i = 0;
    for (const plot of garden.state.plots) {
      if (plot.crop) {
        plot.crop.progress = stages[i % stages.length];
        plot.moisture = 0.9;
        i += 1;
      }
    }
    garden.state.seeds = { radish: 3, corn: 2, pumpkin: 1, moonberry: 1 };
  }

  announce('Thistledown Garden. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
