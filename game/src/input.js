// Keyboard and mouse for Thistledown Garden. The game reads movement every
// frame and consumes one-shot actions (tool use, tool picks, pause, mute)
// through takeActions(), so a held key never repeats an action.

export const ACTION_USE = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;
export const ACTION_SLEEP = 16;
export const ACTION_BUY = 32;

const MOVE_KEYS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
};

export function createInput(canvas, hooks) {
  const held = new Set();
  let actions = 0;
  let click = null;

  function isGameKey(event) {
    return event.code in MOVE_KEYS
      || event.code === 'Space'
      || event.code === 'Enter'
      || event.code.startsWith('Digit');
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      if (isGameKey(event)) event.preventDefault();
      return;
    }
    if (MOVE_KEYS[event.code]) {
      held.add(event.code);
      event.preventDefault();
      return;
    }
    switch (event.code) {
      case 'Space':
      case 'Enter':
        actions |= ACTION_USE;
        event.preventDefault();
        break;
      case 'KeyP':
      case 'Escape':
        actions |= ACTION_PAUSE;
        break;
      case 'KeyM':
        actions |= ACTION_MUTE;
        break;
      case 'KeyR':
        actions |= ACTION_RESTART;
        break;
      case 'KeyN':
        actions |= ACTION_SLEEP;
        break;
      case 'KeyB':
        actions |= ACTION_BUY;
        break;
      case 'KeyQ':
        hooks.selectTool('water');
        break;
      case 'KeyX':
        hooks.selectTool('trowel');
        break;
      case 'Digit1':
      case 'Digit2':
      case 'Digit3':
      case 'Digit4':
        hooks.selectCrop(event.code.slice(-1));
        break;
      default:
        break;
    }
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
    event.preventDefault();
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  /** Held movement keys as a -1/0/1 step in each axis. */
  function direction() {
    let dx = 0;
    let dy = 0;
    for (const code of held) {
      const step = MOVE_KEYS[code];
      if (!step) continue;
      dx += step[0];
      dy += step[1];
    }
    return { dx: Math.max(-1, Math.min(1, dx)), dy: Math.max(-1, Math.min(1, dy)) };
  }

  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  function takeClick() {
    const taken = click;
    click = null;
    return taken;
  }

  return { direction, takeActions, takeClick };
}
