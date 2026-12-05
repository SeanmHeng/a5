// Drives the running app in headless Chrome over the DevTools protocol, against real IndexedDB.
// Run `npm start -- --port 4231` first, then `node e2e/<script>.mjs`. Set CHROME to another path
// if Chrome isn't installed in the usual Windows place.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = 'http://localhost:4231';
const profile = mkdtempSync(join(tmpdir(), 'wb-chrome-'));
const chrome = spawn(
  process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  [
    '--headless=new',
    '--remote-debugging-port=9333',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    'about:blank',
  ],
);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function target() {
  for (let i = 0; i < 100; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9333/json')).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page;
    } catch {}
    await sleep(200);
  }
  throw new Error('Chrome did not start');
}

const ws = new WebSocket((await target()).webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const waiting = new Map();
export const errors = [];
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) waiting.get(m.id)(m);
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error')
    errors.push(m.params.args.map((a) => a.description ?? a.value).join(' '));
};
export const send = (method, params = {}) =>
  new Promise((resolve) => {
    waiting.set(++id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });

export async function run(expression) {
  const { result } = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails)
    throw new Error(result.exceptionDetails.exception?.description + '\n' + expression);
  return result.result.value;
}
export async function go(path) {
  await send('Page.navigate', { url: base + path });
  await sleep(1500);
}
export const path = () => run('location.pathname');
export const text = () => run('document.querySelector("main").innerText');
export const click = async (label, ms = 700) => {
  await run(
    `(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().startsWith(${JSON.stringify(label)})); if (!b) throw new Error('no button ' + ${JSON.stringify(label)}); b.click(); })()`,
  );
  await sleep(ms);
};
export const fill = async (selector, value, index = 0) => {
  await run(
    `(() => { const i = document.querySelectorAll(${JSON.stringify(selector)})[${index}]; i.value = ${JSON.stringify(value)}; i.dispatchEvent(new Event('input', {bubbles:true})); })()`,
  );
  await sleep(80);
};
export const overflow = () =>
  run('document.documentElement.scrollWidth - document.documentElement.clientWidth');
/** Every row of one IndexedDB table. */
export const store = (name) =>
  run(
    `new Promise((res) => { const o = indexedDB.open('workout-buddy'); o.onsuccess = () => { const db = o.result; const r = db.transaction(${JSON.stringify(name)}).objectStore(${JSON.stringify(name)}).getAll(); r.onsuccess = () => { db.close(); res(r.result); }; }; })`,
  );
/** Deletes the app's database. Opens a page that doesn't hold it open first. */
export const wipe = async () => {
  await go('/favicon.ico');
  await run(
    `new Promise((res) => { indexedDB.deleteDatabase('workout-buddy').onsuccess = () => res(); })`,
  );
};

export function check(label, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label} ${detail}`);
  if (!ok) process.exitCode = 1;
}

/** Runs the checks, then closes Chrome and removes its profile. */
export async function browse(checks) {
  try {
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 360,
      height: 780,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await checks();
    check('no console errors', errors.length === 0, errors.join('\n'));
  } finally {
    ws.close();
    chrome.kill();
    await sleep(500);
    rmSync(profile, { recursive: true, force: true });
  }
}
