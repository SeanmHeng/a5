// Planner edits against real IndexedDB: next week changes, this week doesn't. See harness.mjs.
import {
  browse,
  check,
  click,
  fill,
  go,
  overflow,
  run,
  sleep,
  store,
  text,
  wipe,
} from './harness.mjs';

const choose = async (day, label) => {
  await run(
    `(() => { const s = document.querySelector('#day-${day}'); s.selectedIndex = [...s.options].findIndex(o => o.textContent.trim() === ${JSON.stringify(label)}); s.dispatchEvent(new Event('change', {bubbles:true})); })()`,
  );
  await sleep(100);
};
const addPreset = async (name, exercise) => {
  await click('Add preset', 200);
  await fill('#preset-name', name);
  await click('Add exercise', 150);
  await fill('input.name', exercise);
  await fill('input.sets', '3');
  await click(name, 150);
};
const names = (plan) => plan.week.map((d) => d?.name ?? '-').join();

await browse(async () => {
  await wipe();
  await go('/setup');
  await run('document.querySelectorAll("input[name=buddy]")[0].click()');
  await run('document.querySelectorAll("input[name=unit]")[0].click()');
  await addPreset('Upper', 'Bench press');
  await addPreset('Lower', 'Squat');
  await choose(0, 'Upper');
  await choose(3, 'Upper');
  await choose(1, 'Lower');
  await click('Save and start', 1200);
  const first = (await store('plans'))[0];

  await go('/planner');
  check('shows the effective date', /start \w+day, \w+ \d+/.test(await text()), await text());
  await click('Upper', 200);
  await click('Remove preset', 200);
  check(
    'refuses to delete a preset in use, naming its days',
    (await text()).includes("Can't remove Upper. It's on Monday and Thursday this week") &&
      (await store('presets')).length === 2,
    await text(),
  );

  // The two names trade places, which the unique index must allow.
  await fill('#preset-name', 'Temp');
  await fill('input.sets', '5');
  await click('Temp', 150);
  await click('Lower', 150);
  await fill('#preset-name', 'Upper');
  await click('Upper', 150);
  await click('Temp', 150);
  await fill('#preset-name', 'Lower');
  await addPreset('Arms', 'Curl');
  await choose(5, 'Arms');
  await click('Save changes', 800);
  check('confirms the save', (await text()).includes('Saved. Your new week starts'), await text());

  let plans = await store('plans');
  check(
    'this week is unchanged',
    JSON.stringify(plans[0]) === JSON.stringify(first),
    JSON.stringify(plans[0]),
  );
  check(
    'next week shows the edit on Monday and Thursday',
    plans.length === 2 &&
      names(plans[1]) === 'Lower,Upper,-,Lower,-,Arms,-' &&
      [0, 3].every((d) => plans[1].week[d].exercises[0].sets === 5),
    JSON.stringify(plans[1]),
  );
  const ids = async () => (await store('presets')).map((p) => p.id).join();
  check('presets keep their IDs', (await ids()) === '1,2,3', await ids());

  await click('Save changes', 800);
  plans = await store('plans');
  check('saving again adds nothing', plans.length === 2 && (await ids()) === '1,2,3', await ids());
  check('no sideways scroll at 360px', (await overflow()) <= 0);

  await go('/planner');
  check(
    'reopening shows the saved next week',
    (await run('document.querySelector("#day-5").selectedOptions[0].textContent.trim()')) ===
      'Arms',
  );
});
