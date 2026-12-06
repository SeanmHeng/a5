// The cardboard Mission console (step 16f): a full mission by tap and by keyboard at 360 px,
// against real IndexedDB. Set SHOTS to a folder to save screenshots. See harness.mjs.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { browse, check, click, fill, go, overflow, run, send, sleep, text } from './harness.mjs';

const clearMissions = () =>
  run(
    `new Promise((res) => { const o = indexedDB.open('workout-buddy'); o.onsuccess = () => { const db = o.result; const tx = db.transaction(['missions','sets'], 'readwrite'); tx.objectStore('missions').clear(); tx.objectStore('sets').clear(); tx.oncomplete = () => { db.close(); res(); }; }; })`,
  );

/** Finds a control by its accessible name: aria-label, else its trimmed text. */
const find = (name) =>
  `[...document.querySelectorAll('button, input')].find((e) => (e.getAttribute('aria-label') ?? e.id ?? '') === ${JSON.stringify(name)} || e.textContent.trim() === ${JSON.stringify(name)})`;

const key = async (k, code, vk, extra = {}) => {
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: k,
    code,
    windowsVirtualKeyCode: vk,
    ...extra,
  });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk });
};

/** Taps the control's centre, as a finger would. */
async function tap(name) {
  const at = await run(
    `(() => { const e = ${find(name)}; if (!e) throw new Error('no control ' + ${JSON.stringify(name)}); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`,
  );
  const point = { ...at, button: 'left', clickCount: 1 };
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point });
  await sleep(700);
}

/** Tabs forward until the control has focus, then presses Enter. */
async function reach(name) {
  for (let i = 0; i < 60; i++) {
    if (await run(`document.activeElement === ${find(name)}`)) return;
    await key('Tab', 'Tab', 9);
  }
  throw new Error('Tab never reached ' + name);
}
async function enter(name) {
  await reach(name);
  await key('Enter', 'Enter', 13, { text: '\r' });
  await sleep(700);
}

async function type(how, id, value) {
  if (how === 'tap') await tap(id);
  else await reach(id);
  await run('document.activeElement.select()');
  await send('Input.insertText', { text: value });
  await sleep(100);
}

const screen = () => run('document.querySelector(".screen").innerText.replace(/\\s+/g, " ")');
const restLabel = () => run('document.querySelector("#rest-time").textContent.trim()');
const shots = process.env.SHOTS;
async function shot(name) {
  if (!shots) return;
  const { result } = await send('Page.captureScreenshot', {
    captureBeyondViewport: true,
    clip: {
      x: 0,
      y: 0,
      width: 360,
      height: await run('document.documentElement.scrollHeight'),
      scale: 1,
    },
  });
  writeFileSync(join(shots, `${name}.png`), Buffer.from(result.data, 'base64'));
}

async function embark() {
  await clearMissions();
  await go('/today');
  await click('Embark on mission', 1200);
}

await browse(async () => {
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await go('/today');
  await run('document.querySelectorAll("input[name=buddy]")[0].click()');
  await run('document.querySelectorAll("input[name=unit]")[0].click()');
  await click('Add preset', 200);
  await fill('#preset-name', 'Upper');
  for (const [i, name, sets] of [
    [0, 'Bench press', '2'],
    [1, 'Barbell row', '1'],
  ]) {
    await click('Add exercise', 150);
    await fill('input.name', name, i);
    await fill('input.sets', sets, i);
    await fill('input.minutes', '1', i);
    await fill('input.seconds', '0', i);
  }
  await run(
    'document.querySelectorAll("select").forEach(s => { s.selectedIndex = 1; s.dispatchEvent(new Event("change")); })',
  );
  await click('Save and start', 1200);

  for (const how of ['tap', 'keyboard']) {
    const act = how === 'tap' ? tap : enter;
    const say = (label) => `${how}: ${label}`;

    // Start, log, rest, adjust the rest, switch, then finish once every set is logged.
    await embark();
    await shot(`${how}-ready`);
    check(
      say('opens Ready on Bench press'),
      /Bench press Set 1 of 2 .*Status: Ready/.test(await screen()),
      await screen(),
    );
    await act('Start set');
    check(say('A starts the set'), (await screen()).includes('Status: Lifting'), await screen());
    check(
      say('the pad is greyed while lifting, with the reason on screen'),
      (await run(`${find('Next exercise')}.getAttribute('aria-disabled')`)) === 'true' &&
        (await screen()).includes('Log this set before switching'),
    );
    await type(how, 'reps', '8');
    await type(how, 'weight', '40');
    await act('Log set & rest');
    check(
      say('A logs the set and rests'),
      /Status: Resting 1:00|Status: Resting 0:5\d/.test(await screen()),
      await screen(),
    );
    await shot(`${how}-resting`);
    await act('Rest 15 seconds more');
    check(say('up adds 15 s'), (await restLabel()) === 'Rest 1:15', await restLabel());
    await act('Rest 15 seconds less');
    await act('Rest 15 seconds less');
    check(say('down takes 15 s off twice'), (await restLabel()) === 'Rest 0:45', await restLabel());
    await act('Next exercise');
    check(say('a partly done exercise asks first'), (await text()).includes('Switch anyway?'));
    await act('Switch');
    check(
      say('right switches to Barbell row'),
      (await screen()).startsWith('Barbell row'),
      await screen(),
    );
    check(
      say('the strip moves one panel'),
      (await run(
        'getComputedStyle(document.querySelector(".scene")).getPropertyValue("--panel").trim()',
      )) === '1',
    );
    // Log the row, then the last bench set.
    for (let i = 0; i < 2; i++) {
      await act(await run(`${find('Start set')} ? 'Start set' : 'Start next set'`));
      await type(how, 'reps', '6');
      await type(how, 'weight', '30');
      await act('Log set & rest');
    }
    check(
      say('all sets logged'),
      (await screen()).includes('All planned sets are logged'),
      await screen(),
    );
    await shot(`${how}-done`);
    await act('Finish mission');
    check(
      say('finish stamps the screen'),
      /mission complete/i.test(await screen()),
      await screen(),
    );
    check(say('the receipt is below'), (await text()).includes('Buddy 1 earned'), await text());
    check(say('no horizontal scroll on the result'), (await overflow()) <= 0);
    await shot(`${how}-result`);

    // Finish early after one set.
    await embark();
    await act('Start set');
    await type(how, 'reps', '8');
    await type(how, 'weight', '40');
    await act('Log set & rest');
    await act('Finish early');
    check(say('Start offers Finish early'), (await text()).includes('Finish the mission now?'));
    await shot(`${how}-finish-early`);
    await act('Finish mission');
    check(
      say('finish early pays out'),
      /mission complete/i.test(await screen()) &&
        (await text()).includes('1 of 3 planned sets logged'),
      await text(),
    );
    check(say('no horizontal scroll'), (await overflow()) <= 0);
  }

  // An activity uses the same console.
  await clearMissions();
  await go('/today');
  await run('document.querySelector(".add summary").click()');
  await sleep(200);
  await run('document.querySelector(\'button[aria-label="Embark on mission: Swimming"]\').click()');
  await sleep(1200);
  check(
    'activity: pad greyed',
    (await run(`${find('Previous exercise')}.getAttribute('aria-disabled')`)) === 'true',
  );
  check('activity: no horizontal scroll', (await overflow()) <= 0);
  await shot('activity');
  await tap('Back to Today');
  check(
    'B goes back to Today with the mission open',
    (await text()).includes('Resume'),
    await text(),
  );
});
