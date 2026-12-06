// Setup, then a mission's rest timers, at 360 px against real IndexedDB. See harness.mjs.
import {
  browse,
  check,
  click,
  fill,
  go,
  overflow,
  path,
  run,
  sleep,
  store,
  text,
} from './harness.mjs';

/** Empties tables in the app's database, then makes today a rest day if asked. */
const clear = (tables, restToday = false) =>
  run(
    `new Promise((res) => { const open = indexedDB.open('workout-buddy'); open.onsuccess = () => { const db = open.result; const tx = db.transaction(${JSON.stringify([...tables, 'plans'])}, 'readwrite'); ${JSON.stringify(tables)}.forEach((n) => tx.objectStore(n).clear()); if (${restToday}) { const plans = tx.objectStore('plans'); plans.getAll().onsuccess = (e) => { const p = e.target.result[0]; p.week[(new Date().getDay() + 6) % 7] = null; plans.put(p); }; } tx.oncomplete = () => { db.close(); res(); }; }; })`,
  );
const timer = () => run('document.querySelector("[role=timer]")?.textContent.trim() ?? null');
async function logOne() {
  await click('Start', 700);
  await fill('#reps', '8');
  await fill('#weight', '40');
  await click('Log set', 700);
}

await browse(async () => {
  await go('/today');
  check('new user lands on setup', (await path()) === '/setup', await path());
  check('no nav during setup', await run('!document.querySelector("nav")'));

  await click('Save and start', 300);
  check('empty save is refused', (await text()).includes('Add at least one workout preset.'));

  await run('document.querySelectorAll("input[name=buddy]")[1].click()');
  await run('document.querySelectorAll("input[name=unit]")[1].click()');
  await click('Add preset', 200);
  await fill('#preset-name', 'Upper');
  for (const [i, name, sets, min] of [
    [0, 'Bench press', '2', '3'],
    [1, 'Barbell row', '1', '1'],
  ]) {
    await click('Add exercise', 150);
    await fill('input.name', name, i);
    await fill('input.sets', sets, i);
    await fill('input.minutes', min, i);
    await fill('input.seconds', '0', i);
  }
  check('no horizontal scroll with an open preset at 360px', (await overflow()) <= 0);
  await run(
    'document.querySelectorAll("select").forEach(s => { s.selectedIndex = 1; s.dispatchEvent(new Event("change")); })',
  );
  await click('Save and start', 1200);
  check('save goes to Today', (await path()) === '/today', await path());
  check('nav appears after setup', await run('!!document.querySelector("nav")'));
  check('two exercises stored', (await store('exercises')).length === 2);

  await go('/');
  check('returning user lands on Today', (await path()) === '/today', await path());
  await go('/setup');
  check('returning user cannot reopen setup', (await path()) === '/today', await path());

  await go('/mission');
  check('opening Mission starts nothing', (await store('missions')).length === 0);
  await go('/today');
  check('Today lists the workout', (await text()).includes('Bench press: 2 sets'), await text());
  check('no horizontal scroll on Today', (await overflow()) <= 0);
  await click('Embark on mission');
  check('Embark opens Mission', (await path()) === '/mission', await path());
  check(
    'mission shows saved buddy and unit',
    /Buddy 2/.test(await text()) && /Weight \(kg\)/.test(await text()),
  );
  await logOne();
  const first = await timer();
  check('bench rests from 3:00', /^(3:00|2:5\d)$/.test(first), first);
  await sleep(2000);
  await go('/mission');
  const resumed = await timer();
  check('refresh keeps the 3:00 countdown', /^2:5\d$/.test(resumed), resumed);
  check('no horizontal scroll on mission', (await overflow()) <= 0);
  await logOne();
  const second = await timer();
  check('last bench set still rests 3:00', /^(3:00|2:5\d)$/.test(second), second);
  await logOne();
  check(
    'no wait after the final set',
    (await timer()) === null && (await text()).includes('All planned sets are logged'),
  );
  await click('Finish mission', 1000);
  check('mission finishes', (await text()).includes('Buddy 2 earned 55 XP'));

  // Start again, to see the 1:00 exercise count down.
  await clear(['missions', 'sets']);
  await go('/today');
  await click('Embark on mission');
  await click('Exercises', 200);
  await run('[...document.querySelectorAll(".exercises button")][1].click()');
  await sleep(700);
  await logOne();
  const row = await timer();
  check('row rests from 1:00', /^(1:00|0:5\d)$/.test(row), row);

  await clear(['missions', 'sets'], true);
  await go('/today');
  const rest = await text();
  check(
    'rest day shows the next workout',
    /Rest day[\s\S]*Next workout: Upper on \w+day/.test(rest),
    rest,
  );
  check(
    'rest day offers no scheduled Embark',
    await run('!document.querySelector("button.scheduled")'),
  );
  check('no horizontal scroll on a rest day', (await overflow()) <= 0);
  await run(`document.querySelector('button[aria-label="Embark on mission: Walking"]').click()`);
  await sleep(1200);
  const started = await store('missions');
  check(
    'a rest day can only start an extra mission',
    started.length === 1 && !('scheduledDate' in started[0]),
    JSON.stringify(started),
  );
});
