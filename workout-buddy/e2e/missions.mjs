// Page turn, today's workout choice, rest adjustment, vibration, and extra missions (steps 9a–9d)
// at 360 px against real IndexedDB. See harness.mjs.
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
} from './harness.mjs';

const timer = () => run('document.querySelector("[role=timer]")?.textContent.trim() ?? null');
const embarking = () => run('document.documentElement.classList.contains("embarking")');
/** Counts page turns since the last load. */
const watch = () =>
  run(
    '(() => { window.turns = 0; window.buzzes = []; const turn = document.startViewTransition.bind(document); document.startViewTransition = (cb) => { window.turns++; return turn(cb); }; Object.defineProperty(navigator, "vibrate", { value: (ms) => window.buzzes.push(ms), configurable: true }); })()',
  );
const turns = () => run('window.turns');
const visit = async (to) => {
  await go(to);
  await watch();
};
const press = async (selector, ms = 700) => {
  await run(`document.querySelector(${JSON.stringify(selector)}).click()`);
  await sleep(ms);
};
const embark = (name) => press(`button[aria-label="Embark on mission: ${name}"]`, 1200);
const clearMissions = () =>
  run(
    `new Promise((res) => { const o = indexedDB.open('workout-buddy'); o.onsuccess = () => { const db = o.result; const tx = db.transaction(['missions','sets'], 'readwrite'); tx.objectStore('missions').clear(); tx.objectStore('sets').clear(); tx.oncomplete = () => { db.close(); res(); }; }; })`,
  );
async function logOne() {
  await click('Start', 700);
  await fill('#reps', '8');
  await fill('#weight', '40');
  await click('Log set', 700);
}

await browse(async () => {
  await go('/today');
  await run('document.querySelectorAll("input[name=buddy]")[0].click()');
  await run('document.querySelectorAll("input[name=unit]")[0].click()');
  for (const [name, exercise, sets, minutes] of [
    ['Upper', 'Bench press', '2', '3'],
    ['Lower', 'Squat', '4', '2'],
  ]) {
    await click('Add preset', 200);
    await fill('#preset-name', name);
    await click('Add exercise', 150);
    await fill('input.name', exercise);
    await fill('input.sets', sets);
    await fill('input.minutes', minutes);
    await fill('input.seconds', '0');
    await click(name, 150);
  }
  await run(
    'document.querySelectorAll("select").forEach(s => { s.selectedIndex = 1; s.dispatchEvent(new Event("change")); })',
  );
  await click('Save and start', 1200);

  // 9a: the page turn.
  await visit('/today');
  await click('Embark on mission', 250);
  const running = await run('document.getAnimations().map((a) => a.animationName).join()');
  check(
    'Embark plays the page turn',
    (await embarking()) && running.includes('page-turn'),
    running,
  );
  check('the buddy steps in', running.includes('step-in'), running);
  await sleep(800);
  check(
    'it lands on a started mission',
    (await path()) === '/mission' &&
      !(await embarking()) &&
      (await store('missions'))[0].status === 'active',
  );
  await visit('/today');
  await run('document.querySelector("main a[href=\'/mission\']").click()');
  await sleep(500);
  check('Resume shows no animation', (await path()) === '/mission' && (await turns()) === 0);

  for (const skip of ['Escape', 'tap']) {
    await clearMissions();
    await visit('/today');
    await click('Embark on mission', 150);
    const before = await embarking();
    if (skip === 'tap') {
      const at = { x: 180, y: 400, button: 'left', clickCount: 1 };
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at });
    } else {
      const key = { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 };
      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...key });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
    }
    await sleep(100);
    check(
      `${skip} skips the turn`,
      before && !(await embarking()) && (await path()) === '/mission',
    );
  }

  await clearMissions();
  await visit('/today');
  await click('Embark on mission', 150);
  const during = await store('missions');
  await visit('/mission');
  check(
    'a refresh during the turn keeps the mission',
    during.length === 1 && (await store('missions'))[0].id === during[0].id,
  );

  await clearMissions();
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await visit('/today');
  await click('Embark on mission');
  check(
    'reduced motion cuts straight across',
    (await turns()) === 0 && (await path()) === '/mission',
  );

  // 9b: a different workout, today only. Reduced motion stays on to keep the rest quick.
  await clearMissions();
  await visit('/today');
  await press('.swap summary', 200);
  check('no horizontal scroll while choosing', (await overflow()) <= 0);
  await press('.swap .choices button');
  check('Today swaps to Lower', (await text()).includes('Squat: 4 sets'), await text());
  await visit('/today');
  check('the choice survives a refresh', (await text()).includes('Squat: 4 sets'));
  await click('Embark on mission');
  await watch();
  check('a Lower mission starts', (await text()).includes('Lower with Buddy 1'), await text());
  const plan = async () => (await store('plans'))[0].week;
  check(
    'the weekly plan is untouched',
    (await plan()).every((d) => d.name === 'Upper'),
  );

  // 9c: rest adjustment and vibration.
  await logOne();
  check('Lower rests 2:00', /^(2:00|1:5\d)$/.test(await timer()), await timer());
  await press('[aria-label="Rest 15 seconds more"]');
  const longer = await timer();
  check('+15 s moves the countdown', /^2:1\d$/.test(longer), longer);
  await visit('/mission');
  check(
    'the adjusted rest survives a refresh',
    (await text()).includes('Rest for Squat: 2:15') && /^2:/.test(await timer()),
    await timer(),
  );
  check('the plan keeps its rest', (await plan())[0].exercises[0].restSeconds === 180);
  check('no horizontal scroll with rest buttons', (await overflow()) <= 0);
  // 15 s after the set, a rest cut to the 15 s minimum is already over.
  await sleep(12000);
  for (let i = 0; i < 8; i++) await press('[aria-label="Rest 15 seconds less"]', 150);
  await sleep(500);
  check('a deadline moved into the past is Ready', (await timer()) === null);
  check('ending early does not buzz', (await run('window.buzzes.length')) === 0);
  await logOne();
  await sleep(16000);
  check('one buzz at zero', (await run('JSON.stringify(window.buzzes)')) === '[400]');
  await logOne();
  await go('/favicon.ico');
  await sleep(16000);
  await visit('/mission');
  check('the expired rest is Ready', (await text()).includes('Ready'));
  check('no buzz returning to an expired rest', (await run('window.buzzes.length')) === 0);
  await logOne();
  await click('Finish mission', 900);
  check(
    'scheduled mission pays in full',
    (await text()).includes('earned 55 XP at 1.1×'),
    await text(),
  );

  await visit('/profile');
  await press('input[type=checkbox]');
  check('Profile confirms in text', (await text()).includes('vibration is off'), await text());
  await visit('/profile');
  check(
    'the setting survives a refresh',
    (await run('document.querySelector("input[type=checkbox]").checked')) === false,
  );
  check('no horizontal scroll on Profile', (await overflow()) <= 0);

  // 9d: extra missions and activities.
  await visit('/today');
  await press('.add summary', 200);
  check('no horizontal scroll with Add mission open', (await overflow()) <= 0);
  await embark('Swimming');
  check(
    'activity opens on Mission',
    (await text()).includes('Swimming with Buddy 1'),
    await text(),
  );
  await fill('#minutes', '30');
  await fill('#distance', '1.5');
  await sleep(300);
  await visit('/mission');
  check(
    'a refresh keeps the entries',
    (await run('[minutes.value, distance.value].join()')) === '30,1.5',
  );
  check('no horizontal scroll on an activity', (await overflow()) <= 0);
  await visit('/today');
  await press('.add summary', 200);
  check('only one mission can be active', (await text()).includes('Finish or end your current'));
  await visit('/mission');
  await click('Finish mission', 900);
  check(
    'Swimming pays 25 XP and 5 gold',
    (await text()).includes('earned 25 XP.') && /Total gold\s*5/.test(await text()),
    await text(),
  );
  await visit('/today');
  const done = await text();
  check(
    'both are listed and the streak moved once',
    /Completed today[\s\S]*Lower[\s\S]*Swimming \(extra\)/.test(done) && /Streak\s*1\b/.test(done),
    done,
  );
  await press('.done a');
  check(
    'a listed result reopens its payout',
    (await text()).includes('earned 55 XP'),
    await text(),
  );

  await clearMissions();
  await visit('/today');
  await press('.add summary', 200);
  await embark('Swimming');
  await fill('#minutes', '20');
  await click('Finish mission', 900);
  await visit('/today');
  check('a swim done first leaves the scheduled mission', (await text()).includes('Embark on'));
  await click('Embark on mission');
  await logOne();
  await click('Finish early', 200);
  await click('Finish mission', 900);
  check('the scheduled mission still pays 55', (await text()).includes('earned 55 XP'));

  // A mission started yesterday and finished today keeps a reachable result.
  await run(
    `new Promise((res) => { const o = indexedDB.open('workout-buddy'); o.onsuccess = () => { const db = o.result; const tx = db.transaction('missions', 'readwrite'); const s = tx.objectStore('missions'); s.getAll().onsuccess = (e) => { const m = e.target.result.find((x) => x.scheduledDate); const d = new Date(Date.now() - 864e5); const day = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); s.put({ ...m, scheduledDate: day, dueDate: day }); }; tx.oncomplete = () => { db.close(); res(); }; }; })`,
  );
  await visit('/mission');
  check(
    'a result from past midnight reopens',
    (await text()).includes('earned 55 XP'),
    await text(),
  );
});
