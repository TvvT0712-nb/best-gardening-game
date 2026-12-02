// Thistledown Garden's painting: one canvas, flat colours, everything drawn
// from the garden state — beds, crops at every stage, the gardener with her
// watering can, the HUD, the season calendar and the side panels.

import {
  COLS,
  ROWS,
  TOTAL_DAYS,
  DAYS_PER_SEASON,
  SEASONS,
  DAY_SECONDS,
  CROPS,
  TOOL_SEED,
  TOOL_WATER,
  TOOL_TROWEL,
  seasonOfDay,
  dayInSeason,
  cropById,
} from './config.js';
import { growthStage, sellPrice } from './garden.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const WIDTH = 1280;
const HEIGHT = 800;
const GARDEN_X = 24;
const GARDEN_Y = 116;
const GARDEN_W = 856;
const GARDEN_H = 620;
const PLOT_GAP = 8;
const PLOT_W = (GARDEN_W - (COLS - 1) * PLOT_GAP) / COLS;
const PLOT_H = (GARDEN_H - (ROWS - 1) * PLOT_GAP) / ROWS;
const SIDE_X = 896;
const SIDE_W = 360;

const SKY = '#bfe3c0';
const GRASS = '#8fce7e';
const SOIL_DRY = '#a9805a';
const SOIL_WET = '#6f4f33';
const PANEL = '#fff8e7';
const INK = '#2e3b2a';
const MUTED = '#6b7a63';
const GOLD = '#e8a13c';

const SEASON_COLORS = { Spring: '#7ec850', Summer: '#f2b234', Autumn: '#d97b2f' };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function plotRect(col, row) {
  return {
    x: GARDEN_X + col * (PLOT_W + PLOT_GAP),
    y: GARDEN_Y + row * (PLOT_H + PLOT_GAP),
    w: PLOT_W,
    h: PLOT_H,
  };
}

/** Which plot, if any, a canvas point falls on. */
export function plotAtPoint(x, y) {
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const rect = plotRect(col, row);
      if (x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h) return { col, row };
    }
  }
  return null;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function drawBackground(now) {
    ctx.fillStyle = SKY;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    // Rolling hills behind the beds.
    ctx.fillStyle = GRASS;
    ctx.beginPath();
    ctx.moveTo(0, 120);
    ctx.quadraticCurveTo(320, 70, 640, 112);
    ctx.quadraticCurveTo(960, 150, WIDTH, 100);
    ctx.lineTo(WIDTH, HEIGHT);
    ctx.lineTo(0, HEIGHT);
    ctx.closePath();
    ctx.fill();
    // A lazy sun.
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(1180, 62, 30, 0, Math.PI * 2);
    ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const drift = (now / 24000) % 1.4;
    for (const [cx, cy, s] of [[180, 46, 1], [640, 34, 0.8], [1010, 52, 1.1]]) {
      const x = ((cx + drift * 300) % 1400) - 60;
      ctx.beginPath();
      ctx.ellipse(x, cy, 46 * s, 14 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 28 * s, cy + 4, 30 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHud(state) {
    ctx.fillStyle = 'rgba(46,59,42,0.92)';
    roundRect(ctx, 12, 10, WIDTH - 24, 46, 10);
    ctx.fill();
    ctx.fillStyle = '#fff8e7';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Score  ${state.score}`, 28, 34);
    ctx.fillStyle = GOLD;
    ctx.fillText(`Coins  ${state.coins}`, 250, 34);
    ctx.fillStyle = '#fff8e7';
    ctx.textAlign = 'center';
    const season = seasonOfDay(state.day);
    const displayDay = Math.min(state.day, TOTAL_DAYS);
    ctx.fillText(`Day ${displayDay} of ${TOTAL_DAYS} · ${season}`, WIDTH / 2, 26);
    // The day's own clock, draining as the sun crosses the sky.
    const fraction = state.dayTime / DAY_SECONDS;
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    roundRect(ctx, WIDTH / 2 - 130, 40, 260, 8, 4);
    ctx.fill();
    ctx.fillStyle = '#ffd94d';
    roundRect(ctx, WIDTH / 2 - 130, 40, 260 * Math.min(1, fraction), 8, 4);
    ctx.fill();
    // Hearts live in the top-right corner.
    ctx.textAlign = 'right';
    ctx.font = '26px sans-serif';
    let hearts = '';
    for (let i = 0; i < 3; i += 1) hearts += i < state.hearts ? '♥' : '♡';
    ctx.fillStyle = '#ff6b81';
    ctx.fillText(hearts, WIDTH - 28, 34);
  }

  function drawCalendar(state) {
    const cellW = 34;
    const cellH = 26;
    const x0 = (WIDTH - TOTAL_DAYS * cellW) / 2;
    const y0 = 66;
    const displayDay = Math.min(state.day, TOTAL_DAYS);
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let day = 1; day <= TOTAL_DAYS; day += 1) {
      const x = x0 + (day - 1) * cellW;
      const season = seasonOfDay(day);
      ctx.fillStyle = SEASON_COLORS[season];
      ctx.globalAlpha = day < displayDay ? 0.35 : 1;
      roundRect(ctx, x + 1, y0, cellW - 2, cellH, 5);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#2e3b2a';
      ctx.fillText(String(day), x + cellW / 2, y0 + cellH / 2 + 1);
      if (day === displayDay) {
        ctx.strokeStyle = '#fff8e7';
        ctx.lineWidth = 3;
        roundRect(ctx, x, y0 - 1, cellW, cellH + 2, 6);
        ctx.stroke();
      }
    }
    ctx.fillStyle = INK;
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Season calendar', 24, y0 + cellH / 2);
    ctx.textAlign = 'right';
    ctx.fillText(`${seasonOfDay(displayDay)} · day ${dayInSeason(displayDay)} of ${DAYS_PER_SEASON}`, WIDTH - 24, y0 + cellH / 2);
  }

  function drawCrop(ctx2, crop, rect, now) {
    const def = cropById(crop.id);
    const cx = rect.x + rect.w / 2;
    const base = rect.y + rect.h - 22;
    const stage = growthStage(crop);
    if (stage === 0) {
      // Seeds: three little dots in the soil.
      ctx2.fillStyle = '#5a4632';
      for (const dx of [-14, 0, 14]) {
        ctx2.beginPath();
        ctx2.arc(cx + dx, base - 4, 4, 0, Math.PI * 2);
        ctx2.fill();
      }
      return;
    }
    const sway = Math.sin(now / 500 + rect.x) * 2;
    const height = stage === 1 ? 26 : stage === 2 ? 52 : 74;
    // Stem.
    ctx2.strokeStyle = '#3f7a2e';
    ctx2.lineWidth = 5;
    ctx2.beginPath();
    ctx2.moveTo(cx, base);
    ctx2.quadraticCurveTo(cx + sway, base - height / 2, cx + sway * 1.5, base - height);
    ctx2.stroke();
    // Leaves.
    ctx2.fillStyle = def.sproutColor;
    for (const side of [-1, 1]) {
      ctx2.beginPath();
      ctx2.ellipse(cx + side * 14, base - height * 0.55, 15, 8, side * 0.5, 0, Math.PI * 2);
      ctx2.fill();
    }
    if (stage === 2) {
      // A bud, not yet fruit.
      ctx2.fillStyle = '#f7e9a0';
      ctx2.beginPath();
      ctx2.arc(cx + sway * 1.5, base - height - 4, 7, 0, Math.PI * 2);
      ctx2.fill();
    }
    if (stage === 3) {
      // Ripe fruit, glowing softly so the keeper spots it.
      const pulse = 0.5 + 0.5 * Math.sin(now / 300);
      ctx2.fillStyle = def.ripeColor;
      ctx2.globalAlpha = 0.85 + 0.15 * pulse;
      for (const [dx, dy, r] of [[-14, -height + 6, 11], [12, -height - 2, 12], [0, -height - 14, 10]]) {
        ctx2.beginPath();
        ctx2.arc(cx + dx, base + dy, r, 0, Math.PI * 2);
        ctx2.fill();
      }
      ctx2.globalAlpha = 1;
      ctx2.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx2.lineWidth = 2;
      ctx2.beginPath();
      ctx2.arc(cx, base - height - 4, 26 + pulse * 4, 0, Math.PI * 2);
      ctx2.stroke();
    }
  }

  function drawPest(ctx2, rect, now) {
    const cx = rect.x + rect.w / 2 + Math.sin(now / 200) * 6;
    const cy = rect.y + 30;
    ctx2.fillStyle = '#3a2b2b';
    ctx2.beginPath();
    ctx2.ellipse(cx, cy, 13, 9, 0, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.strokeStyle = '#3a2b2b';
    ctx2.lineWidth = 2;
    for (const side of [-1, 1]) {
      for (const leg of [-5, 0, 5]) {
        ctx2.beginPath();
        ctx2.moveTo(cx + side * 8, cy + leg * 0.6);
        ctx2.lineTo(cx + side * 18, cy + leg + 6);
        ctx2.stroke();
      }
    }
    ctx2.fillStyle = '#ff5d5d';
    ctx2.beginPath();
    ctx2.arc(cx - 4, cy - 3, 2, 0, Math.PI * 2);
    ctx2.arc(cx + 4, cy - 3, 2, 0, Math.PI * 2);
    ctx2.fill();
  }

  function drawWeeds(ctx2, rect) {
    ctx2.strokeStyle = '#4c8a2f';
    ctx2.lineWidth = 3;
    const cx = rect.x + rect.w / 2;
    const base = rect.y + rect.h - 22;
    for (const [dx, h] of [[-18, 30], [-6, 42], [8, 34], [20, 26]]) {
      ctx2.beginPath();
      ctx2.moveTo(cx + dx, base);
      ctx2.quadraticCurveTo(cx + dx + 6, base - h / 2, cx + dx + 10, base - h);
      ctx2.stroke();
    }
  }

  function drawWithered(ctx2, rect) {
    const cx = rect.x + rect.w / 2;
    const base = rect.y + rect.h - 22;
    ctx2.strokeStyle = '#8a6a3b';
    ctx2.lineWidth = 4;
    ctx2.beginPath();
    ctx2.moveTo(cx, base);
    ctx2.quadraticCurveTo(cx - 10, base - 20, cx - 18, base - 28);
    ctx2.stroke();
    ctx2.beginPath();
    ctx2.moveTo(cx, base);
    ctx2.quadraticCurveTo(cx + 12, base - 16, cx + 20, base - 22);
    ctx2.stroke();
    ctx2.fillStyle = '#a8874f';
    ctx2.font = 'bold 13px sans-serif';
    ctx2.textAlign = 'center';
    ctx2.fillText('withered', cx, rect.y + 20);
  }

  function drawPlot(plot, col, row, state, now) {
    const rect = plotRect(col, row);
    // Soil: darker and glossier the wetter it is.
    const wet = plot.moisture;
    ctx.fillStyle = wet > 0.5 ? SOIL_WET : SOIL_DRY;
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12);
    ctx.fill();
    if (wet > 0.05) {
      ctx.fillStyle = `rgba(80,140,220,${0.12 + wet * 0.25})`;
      roundRect(ctx, rect.x + 4, rect.y + rect.h - 16, rect.w - 8, 10, 5);
      ctx.fill();
    }
    // Furrows.
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 2;
    for (const fy of [rect.y + 34, rect.y + 68, rect.y + 102]) {
      ctx.beginPath();
      ctx.moveTo(rect.x + 10, fy);
      ctx.lineTo(rect.x + rect.w - 10, fy);
      ctx.stroke();
    }
    if (plot.weed) drawWeeds(ctx, rect);
    if (plot.crop && plot.withered) drawWithered(ctx, rect);
    else if (plot.crop) drawCrop(ctx, plot.crop, rect, now);
    if (plot.crop && plot.crop.pest) drawPest(ctx, rect, now);
    // The gardener's plot gets a bright frame.
    const g = state.gardener;
    if (g.col === col && g.row === row) {
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 4;
      roundRect(ctx, rect.x - 2, rect.y - 2, rect.w + 4, rect.h + 4, 14);
      ctx.stroke();
    }
  }

  function drawGardener(state, now) {
    const rect = plotRect(state.gardener.col, state.gardener.row);
    const cx = rect.x + rect.w / 2;
    const base = rect.y + rect.h - 18;
    const bob = Math.sin(now / 350) * 2;
    // Body: a green apron over a cream shirt.
    ctx.fillStyle = '#f2e3c6';
    ctx.beginPath();
    ctx.arc(cx, base - 34 + bob, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4c8a2f';
    roundRect(ctx, cx - 13, base - 26 + bob, 26, 24, 8);
    ctx.fill();
    // Straw hat.
    ctx.fillStyle = '#e8c96a';
    ctx.beginPath();
    ctx.ellipse(cx, base - 44 + bob, 20, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, base - 46 + bob, 10, Math.PI, 0);
    ctx.fill();
    // The watering can, held out when watering is the chosen tool.
    if (state.tool === TOOL_WATER) {
      ctx.fillStyle = '#5b8fd6';
      roundRect(ctx, cx + 12, base - 30 + bob, 20, 14, 4);
      ctx.fill();
      ctx.strokeStyle = '#5b8fd6';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + 32, base - 26 + bob);
      ctx.quadraticCurveTo(cx + 44, base - 30 + bob, cx + 44, base - 18 + bob);
      ctx.stroke();
      // Droplets.
      ctx.fillStyle = 'rgba(120,180,255,0.9)';
      const drop = (now / 300) % 1;
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.arc(cx + 44, base - 14 + bob + ((drop + i * 0.33) % 1) * 14, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (state.tool === TOOL_TROWEL) {
      ctx.strokeStyle = '#8a6a3b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + 14, base - 28 + bob);
      ctx.lineTo(cx + 26, base - 10 + bob);
      ctx.stroke();
      ctx.fillStyle = '#b9c4cc';
      ctx.beginPath();
      ctx.moveTo(cx + 26, base - 10 + bob);
      ctx.lineTo(cx + 34, base - 2 + bob);
      ctx.lineTo(cx + 30, base + 2 + bob);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawDayBanner(state) {
    if (state.dayTime > 3 || state.day <= 1) return;
    const displayDay = Math.min(state.day, TOTAL_DAYS);
    ctx.fillStyle = 'rgba(46,59,42,0.85)';
    roundRect(ctx, WIDTH / 2 - 190, 200, 380, 64, 12);
    ctx.fill();
    ctx.fillStyle = '#fff8e7';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Day ${displayDay} · ${seasonOfDay(displayDay)}`, WIDTH / 2, 220);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(state.raining ? 'Rain! Every bed is watered.' : 'A fresh morning in the garden.', WIDTH / 2, 248);
  }

  function drawRain(state, now) {
    if (!state.raining) return;
    ctx.strokeStyle = 'rgba(120,170,255,0.7)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 40; i += 1) {
      const x = (i * 97 + (now / 12) % 1400) % WIDTH;
      const y = (i * 173 + now / 3) % HEIGHT;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 6, y + 16);
      ctx.stroke();
    }
  }

  function drawSidebar(state) {
    ctx.fillStyle = PANEL;
    roundRect(ctx, SIDE_X, GARDEN_Y, SIDE_W, GARDEN_H, 14);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    let y = GARDEN_Y + 34;
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('Seed packets', SIDE_X + 18, y);
    y += 30;
    for (const crop of CROPS) {
      const selected = state.selectedCrop === crop.id && state.tool === TOOL_SEED;
      if (selected) {
        ctx.fillStyle = '#e6f3d8';
        roundRect(ctx, SIDE_X + 10, y - 22, SIDE_W - 20, 52, 8);
        ctx.fill();
      }
      ctx.fillStyle = crop.ripeColor;
      ctx.beginPath();
      ctx.arc(SIDE_X + 30, y - 6, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(`${crop.key}  ${crop.name}`, SIDE_X + 48, y);
      ctx.font = '14px sans-serif';
      ctx.fillStyle = MUTED;
      ctx.fillText(`${crop.growDays}d · ${crop.seedCost} coins · sells ${crop.sellPrice}${crop.favourite ? ` (${crop.favourite} ×2)` : ''}`, SIDE_X + 48, y + 18);
      ctx.fillStyle = INK;
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`×${state.seeds[crop.id]}`, SIDE_X + SIDE_W - 20, y + 2);
      ctx.textAlign = 'left';
      y += 58;
    }
    y += 6;
    ctx.fillStyle = INK;
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('Harvest basket', SIDE_X + 18, y);
    y += 30;
    ctx.font = '15px sans-serif';
    let any = false;
    for (const crop of CROPS) {
      const count = state.harvest[crop.id];
      if (count === 0) continue;
      any = true;
      ctx.fillStyle = crop.ripeColor;
      ctx.beginPath();
      ctx.arc(SIDE_X + 30, y - 5, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.fillText(`${crop.name} ×${count}`, SIDE_X + 48, y);
      y += 26;
    }
    if (!any) {
      ctx.fillStyle = MUTED;
      ctx.fillText('Nothing picked yet — ripe crops glow.', SIDE_X + 18, y);
      y += 26;
    }
    y += 10;
    ctx.strokeStyle = 'rgba(46,59,42,0.2)';
    ctx.beginPath();
    ctx.moveTo(SIDE_X + 18, y);
    ctx.lineTo(SIDE_X + SIDE_W - 18, y);
    ctx.stroke();
    y += 34;
    ctx.font = 'bold 18px sans-serif';
    ctx.fillStyle = INK;
    const toolName = state.tool === TOOL_WATER ? 'Watering can (Q)' : state.tool === TOOL_TROWEL ? 'Trowel (X)' : `${cropById(state.selectedCrop).name} seeds`;
    ctx.fillText(`Tool: ${toolName}`, SIDE_X + 18, y);
    y += 28;
    ctx.font = '14px sans-serif';
    ctx.fillStyle = MUTED;
    const lines = [
      'Click a bed, or Space on the one you stand on.',
      'Ripe crops and beetles are handled first.',
      'B — buy a packet of the chosen seed.',
      'N — sleep until morning.  P — pause.  M — mute.',
    ];
    for (const line of lines) {
      ctx.fillText(line, SIDE_X + 18, y);
      y += 22;
    }
    const selected = cropById(state.selectedCrop);
    y += 8;
    ctx.fillStyle = INK;
    ctx.font = 'italic 14px sans-serif';
    ctx.fillText(selected.blurb, SIDE_X + 18, y);
  }

  function drawControlsHint() {
    ctx.fillStyle = MUTED;
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WASD / arrows — walk   ·   1–4 — seeds   ·   Q — watering can   ·   X — trowel   ·   B — buy seeds   ·   N — sleep', WIDTH / 2, HEIGHT - 14);
  }

  function overlayPanel(title, lines, accent) {
    ctx.fillStyle = 'rgba(30,40,28,0.55)';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = PANEL;
    roundRect(ctx, WIDTH / 2 - 330, 150, 660, 460, 18);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    roundRect(ctx, WIDTH / 2 - 330, 150, 660, 460, 18);
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(title, WIDTH / 2, 220);
    ctx.font = '18px sans-serif';
    let y = 268;
    for (const line of lines) {
      ctx.fillText(line, WIDTH / 2, y);
      y += 32;
    }
  }

  function drawTitle(state) {
    overlayPanel('Thistledown Garden', [
      'You keep a hillside garden through Spring, Summer and Autumn —',
      '21 days to grow a fortune from the soil.',
      '',
      'Plant seeds, keep the beds wet, squash the beetles,',
      'and pick each crop when it glows ripe. Crops sell for',
      'double in their favourite season, so plant with the calendar.',
      '',
      'Lose all three hearts and the season ends early.',
      'Score 600 by the last day for a triumph.',
      '',
      'Press Space or click to start',
    ], '#4c8a2f');
  }

  function drawPaused() {
    overlayPanel('Paused', ['The garden waits for you.', '', 'P or Space — keep gardening'], '#e8a13c');
  }

  function drawOver(state, best) {
    const harvested = Object.values(state.harvest).reduce((a, b) => a + b, 0);
    overlayPanel(state.triumph ? 'A Triumph of a Season!' : 'The Season Ends', [
      `Final score: ${state.score} coins earned`,
      `Best score: ${best}`,
      `Harvests picked: ${harvested}   ·   Days tended: ${Math.min(state.day, TOTAL_DAYS)}`,
      state.triumph
        ? '600 coins or more — the valley will talk about this garden.'
        : 'Under 600 — the soil will be kinder next season.',
      '',
      'Press R to start a new season',
    ], state.triumph ? '#e8a13c' : '#4c8a2f');
  }

  function draw(state, screen, best, now) {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    drawBackground(now);
    drawHud(state);
    drawCalendar(state);
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        drawPlot(state.plots[row * COLS + col], col, row, state, now);
      }
    }
    drawGardener(state, now);
    drawSidebar(state);
    drawControlsHint();
    drawDayBanner(state);
    drawRain(state, now);
    if (screen === SCREEN_TITLE) drawTitle(state);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
  }

  return { draw, plotAtPoint, width: WIDTH, height: HEIGHT };
}
