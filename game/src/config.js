// Thistledown Garden: every number the garden runs on.
// One file, one job: the constants and the crop catalogue. Nothing here
// touches the canvas or the network.

export const COLS = 6;
export const ROWS = 4;
export const PLOT_COUNT = COLS * ROWS;

/** Real seconds in one garden day. */
export const DAY_SECONDS = 50;
/** Fixed simulation step, in seconds. */
export const STEP = 1 / 60;
/** localStorage key for the best score. */
export const BEST_KEY = 'thistledown-garden-best';
/** Days in each season, and the seasons in order. */
export const DAYS_PER_SEASON = 7;
export const SEASONS = ['Spring', 'Summer', 'Autumn'];
export const TOTAL_DAYS = DAYS_PER_SEASON * SEASONS.length;

export const START_COINS = 40;
export const START_HEARTS = 3;
/** Score a season needs to count as a triumph on the game-over screen. */
export const TRIUMPH_SCORE = 600;

/** A day's chance of rain, which waters every plot to full. */
export const RAIN_CHANCE = 0.25;
/** Chance, per growing crop per day, that a beetle lands on it. */
export const PEST_CHANCE = 0.22;
/** Chance, per empty plot per day, that a weed sprouts on it. */
export const WEED_CHANCE = 0.18;
/** Days a thirsty crop survives on dry soil before it withers. */
export const DRY_DAYS_TO_WITHER = 1;
/** Days a beetle chews before it eats the whole crop. */
export const PEST_DAYS_TO_EAT = 1;
/** How fast wet soil dries: moisture lost per day. */
export const DRYING_PER_DAY = 0.55;

/** Growth stages a crop is drawn in: 0 seed, 1 sprout, 2 growing, 3 ripe. */
export const STAGE_COUNT = 4;

export const TOOL_SEED = 'seed';
export const TOOL_WATER = 'water';
export const TOOL_TROWEL = 'trowel';

/**
 * The four crops. `growDays` is how many watered days a crop needs to ripen
 * in a neutral season; `favourite` is the season that doubles its sale price
 * and speeds its growth; `favourite: null` means it likes every season the
 * same and is never doubled.
 */
export const CROPS = [
  {
    id: 'radish',
    name: 'Dew Radish',
    key: '1',
    seedCost: 4,
    sellPrice: 9,
    growDays: 2,
    favourite: 'Spring',
    sproutColor: '#7ed957',
    ripeColor: '#ff5d8f',
    blurb: 'Quick and pink, happiest in Spring.',
  },
  {
    id: 'corn',
    name: 'Sun Corn',
    key: '2',
    seedCost: 7,
    sellPrice: 16,
    growDays: 3,
    favourite: 'Summer',
    sproutColor: '#8fd14f',
    ripeColor: '#ffc93c',
    blurb: 'Tall gold stalks, loves the Summer sun.',
  },
  {
    id: 'pumpkin',
    name: 'Ember Pumpkin',
    key: '3',
    seedCost: 10,
    sellPrice: 26,
    growDays: 4,
    favourite: 'Autumn',
    sproutColor: '#6abe30',
    ripeColor: '#ff7b24',
    blurb: 'Slow and round, ripens as Autumn cools.',
  },
  {
    id: 'moonberry',
    name: 'Moonberry',
    key: '4',
    seedCost: 14,
    sellPrice: 38,
    growDays: 5,
    favourite: null,
    sproutColor: '#9b7ede',
    ripeColor: '#c9a7ff',
    blurb: 'Rare night berries; slow in every season.',
  },
];

/** Growth multiplier for a crop in its favourite season. */
export const FAVOURITE_GROWTH = 1.5;
/** Sale multiplier for a crop in its favourite season. */
export const FAVOURITE_PRICE = 2;

/** Season of a 1-based day number. */
export function seasonOfDay(day) {
  const index = Math.min(SEASONS.length - 1, Math.floor((day - 1) / DAYS_PER_SEASON));
  return SEASONS[index];
}

/** Day (1-based) inside its season, for the calendar. */
export function dayInSeason(day) {
  return ((day - 1) % DAYS_PER_SEASON) + 1;
}

export function cropById(id) {
  return CROPS.find((crop) => crop.id === id) ?? null;
}
