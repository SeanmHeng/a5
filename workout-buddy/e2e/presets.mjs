// The step 8 upgrade, then presets by drag, touch, and keyboard alone. See harness.mjs.
import {
  browse,
  check,
  click,
  fill,
  go,
  overflow,
  path,
  run,
  send,
  sleep,
  store,
  text,
  wipe,
} from './harness.mjs';

const mouse = (type, x, y) =>
  send('Input.dispatchMouseEvent', {
    type,
    x,
    y,
    button: 'left',
    buttons: type === 'mouseReleased' ? 0 : 1,
    clickCount: 1,
  });
const touch = (type, x, y) =>
  send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
const centre = (selector, index = 0) =>
  run(
    `(() => { const r = document.querySelectorAll(${JSON.stringify(selector)})[${index}].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`,
  );
const week = () =>
  run('[...document.querySelectorAll("select")].map(s => s.selectedOptions[0].textContent.trim())');
let widest = 0,
  scrolled = 0;
async function drag(kind, tag, dest) {
  await run('document.querySelector(".tags").scrollIntoView({block: "start"})');
  await sleep(200);
  const from = await centre('.tags > .tag', tag);
  const to = typeof dest === 'number' ? await centre('li.day', dest) : dest;
  const move =
    kind === 'mouse' ? (x, y) => mouse('mouseMoved', x, y) : (x, y) => touch('touchMove', x, y);
  if (kind === 'mouse') await mouse('mousePressed', from.x, from.y);
  else await touch('touchStart', from.x, from.y);
  await sleep(100);
  for (let i = 1; i <= 12; i++) {
    await move(from.x + ((to.x - from.x) * i) / 12, from.y + ((to.y - from.y) * i) / 12);
    await sleep(40);
    widest = Math.max(widest, await overflow());
    scrolled = Math.max(scrolled, await run('Math.abs(window.scrollX)'));
  }
  if (kind === 'mouse') await mouse('mouseReleased', to.x, to.y);
  else await touch('touchEnd');
  await sleep(600);
}
const KEYS = { Tab: 9, Enter: 13, ' ': 32, ArrowDown: 40, ArrowUp: 38 };
async function key(name, shift = false) {
  const base = {
    key: name,
    code: name === ' ' ? 'Space' : name,
    windowsVirtualKeyCode: KEYS[name],
    modifiers: shift ? 8 : 0,
  };
  const chars = name === 'Enter' ? '\r' : name === ' ' ? ' ' : undefined;
  await send('Input.dispatchKeyEvent', {
    ...base,
    type: chars ? 'keyDown' : 'rawKeyDown',
    text: chars,
  });
  await send('Input.dispatchKeyEvent', { ...base, type: 'keyUp' });
  await sleep(120);
}
const type = async (value) => {
  await send('Input.insertText', { text: value });
  await sleep(100);
};
const focused = () =>
  run(
    '(() => { const e = document.activeElement; return [e.tagName, e.id, e.getAttribute("name"), e.className, e.getAttribute("aria-label") || e.textContent.trim()].join("|"); })()',
  );
async function tabTo(test, shift = false) {
  for (let i = 0; i < 60; i++) {
    if (await run(`(() => { const e = document.activeElement; return !!(${test}); })()`)) return;
    await key('Tab', shift);
  }
  throw new Error('could not tab to ' + test + ', stuck at ' + (await focused()));
}
const button = (label) =>
  `e.tagName === 'BUTTON' && (e.getAttribute('aria-label') || e.textContent.trim()).startsWith(${JSON.stringify(label)})`;

await browse(async () => {
  await send('Emulation.setDeviceMetricsOverride', {
    width: 360,
    height: 780,
    deviceScaleFactor: 1,
    mobile: false,
  });

  // A profile saved by step 8: Dexie version 1 is IndexedDB version 10.
  await go('/favicon.ico');
  await run(
    `new Promise((res, rej) => { const o = indexedDB.open('workout-buddy', 10); o.onupgradeneeded = () => { const db = o.result; const make = (n, keyPath, auto, ix = []) => { const s = db.createObjectStore(n, { keyPath, autoIncrement: auto }); ix.forEach(([i, unique]) => s.createIndex(i, i, { unique })); }; make('profile','id'); make('exercises','id',true,[['nameKey',true]]); make('plans','effectiveFrom'); make('missions','id',true,[['scheduledDate',true],['dueDate',false],['status',false]]); make('sets','id',true,[['missionId',false],['exerciseId',false]]); make('buddies','buddyId'); make('purchases','itemId'); }; o.onsuccess = () => { const db = o.result; const tx = db.transaction(['profile','exercises','plans'], 'readwrite'); tx.objectStore('profile').add({ id: 'player', unit: 'lb', equippedBuddyId: 'buddy-1', trackingStart: '2026-12-01' }); tx.objectStore('exercises').add({ id: 1, name: 'Squat', nameKey: 'squat' }); const day = { name: 'Legs', exercises: [{ exerciseId: 1, sets: 3, restSeconds: 120 }] }; tx.objectStore('plans').add({ effectiveFrom: '2026-12-01', week: Array(7).fill(day) }); tx.oncomplete = () => { db.close(); res(); }; tx.onerror = () => rej(tx.error); }; })`,
  );
  await go('/mission');
  const oldPresets = await store('presets');
  const oldPlan = (await store('plans'))[0];
  check(
    'step 8 profile upgrades to one shared preset',
    oldPresets.length === 1 && oldPlan.week.every((d) => d.presetId === 1),
    JSON.stringify(oldPresets),
  );
  await click('Embark on mission');
  check(
    'upgraded profile still opens its mission',
    (await text()).includes('Legs with Buddy 1'),
    await text(),
  );

  // Drag and select.
  await wipe();
  await go('/today');
  check('new user lands on setup', (await path()) === '/setup', await path());
  await run('document.querySelectorAll("input[name=buddy]")[0].click()');
  await run('document.querySelectorAll("input[name=unit]")[0].click()');
  for (const name of ['Upper', 'Lower']) {
    await click('Add preset', 200);
    await fill('#preset-name', name);
    await click('Add exercise', 150);
    await fill('input.name', name === 'Upper' ? 'Bench press' : 'Squat');
    await fill('input.sets', '3');
    await click(name, 150);
  }
  await drag('mouse', 0, 0);
  check(
    'mouse drag places Upper on Monday',
    (await week())[0] === 'Upper',
    JSON.stringify(await week()),
  );
  await drag('mouse', 0, 3);
  check(
    'same tag goes on Thursday too',
    (await week())[3] === 'Upper',
    JSON.stringify(await week()),
  );
  await drag('mouse', 1, 3);
  check(
    'dropping on a filled day replaces it',
    (await week())[3] === 'Lower',
    JSON.stringify(await week()),
  );
  const before = JSON.stringify(await week());
  await drag('mouse', 0, { x: 5, y: 5 });
  check(
    'letting go outside the days changes nothing',
    JSON.stringify(await week()) === before,
    JSON.stringify(await week()),
  );
  await drag('mouse', 0, 6);
  check(
    'last day is hit accurately',
    (await week())[6] === 'Upper' && (await week())[5] === 'Rest day',
    JSON.stringify(await week()),
  );
  await click('Clear', 200);
  check('Clear makes a rest day', (await week())[0] === 'Rest day');

  await send('Emulation.setDeviceMetricsOverride', {
    width: 360,
    height: 780,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await drag('touch', 0, 1);
  check(
    'touch drag places Upper on Tuesday',
    (await week())[1] === 'Upper' && (await week())[0] === 'Rest day',
    JSON.stringify(await week()),
  );
  await drag('touch', 1, { x: 355, y: 400 });
  check(
    'no sideways scroll while dragging at 360px',
    widest <= 0 && scrolled === 0,
    `overflow ${widest}, scrollX ${scrolled}`,
  );
  await send('Emulation.setTouchEmulationEnabled', { enabled: false });

  // Keyboard only, from a clean start.
  await wipe();
  await go('/setup');
  await tabTo("e.name === 'buddy'");
  await key(' ');
  await tabTo("e.name === 'unit'");
  await key(' ');
  await tabTo(button('Add preset'));
  await key('Enter');
  check(
    'adding a preset focuses its name',
    (await focused()).includes('preset-name'),
    await focused(),
  );
  await type('Upper');
  await tabTo(button('Add exercise'));
  await key('Enter');
  await tabTo("e.className.includes('name')", true);
  await type('Bench press');
  await tabTo("e.className.includes('sets')");
  await type('3');
  await tabTo(button('Add preset'));
  await key('Enter');
  await type('upper');
  await tabTo(button('Add exercise'));
  await key('Enter');
  await tabTo("e.className.includes('name')", true);
  await type('Squat');
  await tabTo("e.className.includes('sets')");
  await type('2');
  for (const day of ['day-0', 'day-3']) {
    await tabTo(`e.id === '${day}'`);
    await key('ArrowDown');
  }
  await tabTo(button('Save and start'));
  await key('Enter');
  await sleep(500);
  check(
    'duplicate preset name is refused',
    (await path()) === '/setup' && (await text()).includes('Another preset already has this name.'),
    await focused(),
  );
  check(
    'focus moves to the name to fix',
    (await focused()).includes('preset-name'),
    await focused(),
  );
  await run('document.activeElement.select()');
  await type('Lower');
  await tabTo(button('Save and start'));
  await key('Enter');
  await sleep(1200);
  check('keyboard-only setup reaches Today', (await path()) === '/today', await path());
  const presets = await store('presets');
  const plan = (await store('plans'))[0];
  check(
    'Upper stored once, on Monday and Thursday',
    presets.map((p) => p.name).join() === 'Upper,Lower' &&
      plan.week[0]?.presetId === 1 &&
      plan.week[3]?.presetId === 1 &&
      plan.week.filter(Boolean).length === 2,
    JSON.stringify(plan.week.map((d) => d?.name ?? null)),
  );
});
