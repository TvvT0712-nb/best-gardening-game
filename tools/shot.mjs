// Local tooling: take the screenshots in shots.json with headless Chrome
// over CDP, waiting for window.__shotReady on each staged scene, and run a
// live play smoke test (start, plant, water, sleep) checking for page errors.
// Usage: node tools/shot.mjs [port]   (serve.ts must be running on that port)
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const PORT = Number(process.argv[2] ?? 8080);
const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const SHOTS = JSON.parse(readFileSync(join(ROOT, 'shots.json'), 'utf8'));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function launchChrome(debugPort) {
  const child = spawn(CHROME, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    `--remote-debugging-port=${debugPort}`,
    '--window-size=1280,800',
    'about:blank',
  ], { stdio: 'ignore' });
  for (let i = 0; i < 50; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/version`);
      if (res.ok) return child;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('chrome did not start');
}

async function connectTarget(debugPort) {
  const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = (message) => {
    const data = JSON.parse(message.data);
    if (data.id && pending.has(data.id)) {
      pending.get(data.id)(data);
      pending.delete(data.id);
    } else if (data.method) {
      events.push(data);
    }
  };
  function send(method, params = {}) {
    return new Promise((resolve) => {
      const messageId = ++id;
      pending.set(messageId, resolve);
      ws.send(JSON.stringify({ id: messageId, method, params }));
    });
  }
  return { send, events, close: () => ws.close() };
}

async function evaluate(client, expression) {
  const res = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.result?.exceptionDetails) throw new Error(`page error evaluating ${expression}: ${JSON.stringify(res.result.exceptionDetails)}`);
  return res.result?.result?.value;
}

async function waitFor(client, expression, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (await evaluate(client, expression)) return true;
    } catch { /* page still loading */ }
    await sleep(100);
  }
  return false;
}

async function main() {
  const debugPort = 9333;
  const chrome = await launchChrome(debugPort);
  const client = await connectTarget(debugPort);
  await client.send('Runtime.enable');
  await client.send('Page.enable');
  await client.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  try {
    for (const shot of SHOTS) {
      await client.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/${shot.query}` });
      const ready = await waitFor(client, 'window.__shotReady === true');
      if (!ready) throw new Error(`${shot.name}: __shotReady never became true`);
      const shotResult = await client.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
      writeFileSync(join(ROOT, 'screenshots', shot.name), Buffer.from(shotResult.result.data, 'base64'));
      console.log(`wrote screenshots/${shot.name}`);
    }

    // Live play smoke test: start, plant, water, sleep, and watch for errors.
    await client.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/?seed=7` });
    await waitFor(client, 'document.querySelector("#game") !== null');
    await sleep(500);
    async function key(type, code, keyValue) {
      await client.send('Input.dispatchKeyEvent', { type, code, key: keyValue, windowsVirtualKeyCode: keyValue.charCodeAt(0) });
    }
    await key('keyDown', 'Space', ' ');
    await key('keyUp', 'Space', ' ');
    await sleep(300);
    await key('keyDown', 'Digit1', '1');
    await key('keyUp', 'Digit1', '1');
    await key('keyDown', 'Space', ' ');
    await key('keyUp', 'Space', ' ');
    await sleep(300);
    await key('keyDown', 'KeyQ', 'q');
    await key('keyUp', 'KeyQ', 'q');
    await key('keyDown', 'Space', ' ');
    await key('keyUp', 'Space', ' ');
    await sleep(300);
    await key('keyDown', 'KeyN', 'n');
    await key('keyUp', 'KeyN', 'n');
    await sleep(300);
    const state = await evaluate(client, `(() => { const s = window.__garden.state; return { day: s.day, planted: s.stats.planted, watered: s.stats.watered, coins: s.coins, over: s.over }; })()`);
    console.log('live play state:', JSON.stringify(state));
    if (state.planted < 1) throw new Error('live play: nothing was planted');
    if (state.watered < 1) throw new Error('live play: nothing was watered');
    if (state.day !== 2) throw new Error(`live play: expected day 2 after sleep, got ${state.day}`);
    const errors = client.events.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error'));
    if (errors.length > 0) throw new Error(`page errors: ${JSON.stringify(errors)}`);
    console.log('live play smoke test passed, no page errors');
  } finally {
    client.close();
    chrome.kill();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
